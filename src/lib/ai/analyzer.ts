/**
 * Screenshot analysis.
 *  - Store: OCR the product screenshot, identify the product, check current online pricing,
 *    estimate a market range. The spending cap itself is computed in code (pricing.ts).
 *  - Restaurant: read the order confirmation (restaurant, order number, pickup name, items).
 *
 * ClaudeAnalyzer is used when ANTHROPIC_API_KEY (or another Anthropic credential) is set;
 * HeuristicAnalyzer keeps the flow usable offline and in tests.
 */
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

export const ProductAnalysisSchema = z.object({
  productName: z.string(),
  brand: z.string().nullable(),
  size: z.string().nullable(),
  screenshotPriceCents: z.number().int().nullable(),
  expectedLowCents: z.number().int(),
  expectedHighCents: z.number().int(),
  confidence: z.enum(["high", "medium", "low"]),
  reasoning: z.string(),
  /** Age- or legally-restricted (alcohol, tobacco/nicotine, cannabis, weapons, lottery...). Not sold on Piggyback. */
  restricted: z.boolean().optional(),
});
export type ProductAnalysis = z.infer<typeof ProductAnalysisSchema> & { source: "claude" | "heuristic" };

export const OrderConfirmationSchema = z.object({
  restaurantName: z.string().nullable(),
  orderNumber: z.string().nullable(),
  pickupName: z.string().nullable(),
  itemSummary: z.string().nullable(),
  itemCount: z.number().int().nullable(),
  /** PAID: payment visibly completed in the app. PAY_AT_PICKUP: pay in store / balance due. UNCLEAR: can't tell. */
  paymentStatus: z.enum(["PAID", "PAY_AT_PICKUP", "UNCLEAR"]),
  paymentEvidence: z.string().nullable(),
  confidence: z.enum(["high", "medium", "low"]),
});
export type OrderConfirmation = z.infer<typeof OrderConfirmationSchema> & { source: "claude" | "heuristic" };

export interface ImageInput {
  base64: string;
  mediaType: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
}

/** Product and order screenshots: Sonnet 5.5 ($2 / $10 per million tokens), half the price of Opus 5.5. */
const MODEL = "claude-sonnet-5-5";
/** Cheapest vision model ($0.10 / $0.50 per million tokens): receipts and other plain reading jobs. */
export const CHEAP_MODEL = "claude-haiku-5-5";

const productJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["productName", "brand", "size", "screenshotPriceCents", "expectedLowCents", "expectedHighCents", "confidence", "reasoning", "restricted"],
  properties: {
    productName: { type: "string", description: "Full product name incl. variant and count, e.g. 'Tide PODS Original Laundry Detergent, 42 Count'" },
    brand: { type: ["string", "null"] },
    size: { type: ["string", "null"] },
    screenshotPriceCents: { type: ["integer", "null"], description: "Price shown in the screenshot, in cents" },
    expectedLowCents: { type: "integer", description: "Low end of the current shelf price at this store, in cents, before tax" },
    expectedHighCents: { type: "integer", description: "High end of the current shelf price at this store, in cents, before tax" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    reasoning: { type: "string", description: "One or two sentences on how the range was determined" },
    restricted: { type: "boolean", description: "true if buying it needs an ID or is legally restricted: alcohol, tobacco, vapes or nicotine, cannabis/THC, firearms or ammunition, lottery tickets, fireworks, prescription or behind-the-counter medicine" },
  },
} as const;

const orderJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["restaurantName", "orderNumber", "pickupName", "itemSummary", "itemCount", "paymentStatus", "paymentEvidence", "confidence"],
  properties: {
    restaurantName: { type: ["string", "null"] },
    orderNumber: { type: ["string", "null"] },
    pickupName: { type: ["string", "null"] },
    itemSummary: { type: ["string", "null"], description: "Short list of the items ordered" },
    itemCount: { type: ["integer", "null"] },
    paymentStatus: {
      type: "string",
      enum: ["PAID", "PAY_AT_PICKUP", "UNCLEAR"],
      description: "PAID only if the screenshot clearly shows the order was already paid in the app. PAY_AT_PICKUP if it says to pay at the restaurant/counter/in store, or shows an amount or balance still due. UNCLEAR if no payment information is visible.",
    },
    paymentEvidence: { type: ["string", "null"], description: "The exact text in the screenshot that shows the payment status, e.g. 'Paid with Visa •••• 4242' or 'Pay at restaurant'" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
} as const;

export function hasAnthropicCredentials() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/**
 * The structured answer is the LAST text block. With web search on, Claude may write a short note
 * ("Let me look that up…") before searching, so the first text block isn't the JSON.
 */
export function answerText(content: Array<{ type: string; text?: string }>): string {
  const texts = content.filter((b) => b.type === "text").map((b) => (b as { type: "text"; text: string }).text.trim()).filter(Boolean);
  const last = texts.at(-1) ?? "";
  return last.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
}

/** Anthropic rejects images over 5 MB; keep a margin. The browser shrinks photos before upload, so this is a backstop. */
export const MAX_AI_IMAGE_BYTES = 4.5 * 1024 * 1024;
export function imageTooLargeForAI(image: ImageInput): boolean {
  return Math.floor((image.base64.length * 3) / 4) > MAX_AI_IMAGE_BYTES;
}

export async function callClaude(params: { image: ImageInput; prompt: string; schema: object; webSearch: boolean; cheap?: boolean }): Promise<unknown> {
  if (imageTooLargeForAI(params.image)) throw new Error("Image is over the 5 MB AI limit");
  const client = new Anthropic();
  const request = {
    model: params.cheap ? CHEAP_MODEL : MODEL,
    max_tokens: params.cheap ? 4000 : 16000,
    // Server-side fallback exists for Sonnet/Opus only; Haiku calls go without it.
    ...(params.cheap ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }),
    output_config: params.cheap ? { format: { type: "json_schema", schema: params.schema } } : { effort: "medium", format: { type: "json_schema", schema: params.schema } },
    tools: params.webSearch ? [{ type: "web_search_20260209", name: "web_search", max_uses: 1 }] : undefined,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: params.image.mediaType, data: params.image.base64 } },
          { type: "text", text: params.prompt },
        ],
      },
    ],
  };
  // Long-running (web search) — stream and wait for the final message.
  const stream = client.beta.messages.stream(request as unknown as Parameters<typeof client.beta.messages.stream>[0]);
  const message = await stream.finalMessage();
  if (message.stop_reason === "refusal") throw new Error("Analysis was declined for this image");
  if (message.stop_reason === "max_tokens") throw new Error("Analysis ran out of room before answering");
  const text = answerText(message.content as Array<{ type: string }>);
  return JSON.parse(text);
}

export async function analyzeProduct(input: { image: ImageInput | null; store: string; productUrl?: string | null; notes?: string | null }): Promise<ProductAnalysis> {
  if (input.image && hasAnthropicCredentials()) {
    try {
      const raw = await callClaude({
        image: input.image,
        webSearch: true,
        schema: productJsonSchema,
        prompt: [
          `This is a screenshot of a product a member wants picked up at ${input.store}.`,
          input.productUrl ? `Product URL they supplied: ${input.productUrl}` : "",
          input.notes ? `Their notes: ${input.notes}` : "",
          `Read the product name, size/count and the price shown. If the screenshot shows a price at ${input.store} or a similar store, base the range on that and do not search. Only if no price is visible, or it is clearly from a different kind of store, search once for this product's current price at ${input.store}. Give a realistic shelf price range for an in-store purchase there, before tax.`,
          "If the screenshot is not a product, set confidence to low and explain in reasoning.",
        ].filter(Boolean).join("\n"),
      });
      return { ...ProductAnalysisSchema.parse(raw), source: "claude" };
    } catch (err) {
      console.error("[analyzer] Claude product analysis failed, using heuristic:", err);
    }
  }
  return heuristicProduct(input);
}

export async function analyzeOrderConfirmation(input: { image: ImageInput | null; restaurant: string; typedOrderNumber?: string | null; typedPickupName?: string | null }): Promise<OrderConfirmation> {
  if (input.image && hasAnthropicCredentials()) {
    try {
      const raw = await callClaude({
        image: input.image,
        webSearch: false,
        schema: orderJsonSchema,
        prompt: [
          `This should be a mobile-order confirmation from ${input.restaurant}. Extract the restaurant name, order number, the name the order is under for pickup, and a short item summary. Use null for anything not visible.`,
          "Most importantly, decide whether the food is ALREADY PAID FOR. A runner will pick this order up and must never pay for it.",
          "PAID only with clear evidence of completed payment: 'Paid', 'Payment method: Visa •••• 1234', 'Charged to', Apple Pay / Google Pay / gift card / rewards applied, or a receipt showing $0.00 due.",
          "PAY_AT_PICKUP if it says pay at the restaurant, pay in store, pay at the counter or window, cash, or shows an amount/balance due. A total by itself is NOT proof of payment.",
          "UNCLEAR if you cannot see payment information. When in doubt, do not say PAID. Quote the text you relied on in paymentEvidence.",
        ].join("\n"),
      });
      return { ...OrderConfirmationSchema.parse(raw), source: "claude" };
    } catch (err) {
      console.error("[analyzer] Claude order analysis failed, using typed values:", err);
    }
  }
  return {
    restaurantName: input.restaurant,
    orderNumber: input.typedOrderNumber ?? null,
    pickupName: input.typedPickupName ?? null,
    itemSummary: null,
    itemCount: null,
    paymentStatus: "UNCLEAR", // can't read the image offline — the requester's own confirmation is used instead
    paymentEvidence: null,
    confidence: "low",
    source: "heuristic",
  };
}

export type FoodPaymentCheck = "VERIFIED" | "SELF_CONFIRMED";

/**
 * Restaurant orders must be prepaid so the runner never pays for food.
 *  - The requester must always confirm they prepaid.
 *  - When the screenshot was read by Claude, it must show payment was completed.
 *  - Offline (no API key / analysis failed) the requester's confirmation stands, and the runner
 *    is shown that it was not checked automatically.
 */
export function checkFoodPayment(parsed: Pick<OrderConfirmation, "paymentStatus" | "paymentEvidence" | "source">, requesterConfirmedPrepaid: boolean, restaurant: string): FoodPaymentCheck {
  if (!requesterConfirmedPrepaid) {
    throw new FoodPaymentError(`Pay for your food in the ${restaurant} app first, then check “I already paid”. Runners never pay for food.`);
  }
  if (parsed.source !== "claude") return "SELF_CONFIRMED";
  if (parsed.paymentStatus === "PAID") return "VERIFIED";
  if (parsed.paymentStatus === "PAY_AT_PICKUP") {
    throw new FoodPaymentError(
      `This order isn't paid yet${parsed.paymentEvidence ? ` (“${parsed.paymentEvidence}”)` : ""}. Runners never pay for food — change the payment to pay in the ${restaurant} app now, then upload the new confirmation.`,
    );
  }
  throw new FoodPaymentError(
    "We couldn't see that this order is paid. Upload a screenshot that shows the payment, e.g. “Paid with Visa •••• 1234” or the receipt.",
  );
}

export class FoodPaymentError extends Error {}

/** Offline fallback: reads a "$12.34" price and product name from notes/URL. */
export function heuristicProduct(input: { store: string; productUrl?: string | null; notes?: string | null }): ProductAnalysis {
  const text = `${input.notes ?? ""} ${input.productUrl ?? ""}`;
  const priceMatch = text.match(/\$\s?(\d{1,4}(?:\.\d{2})?)/);
  const screenshotPriceCents = priceMatch ? Math.round(parseFloat(priceMatch[1]) * 100) : null;
  let productName = (input.notes ?? "").replace(/\$\s?\d+(\.\d{2})?/g, "").trim();
  if (!productName && input.productUrl) {
    try {
      const slug = new URL(input.productUrl).pathname.split("/").filter(Boolean).find((s) => s.includes("-")) ?? "";
      productName = slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    } catch {
      /* ignore bad URL */
    }
  }
  const base = screenshotPriceCents ?? 1500;
  return {
    productName: productName.slice(0, 120) || "Item from screenshot",
    brand: null,
    size: null,
    screenshotPriceCents,
    expectedLowCents: Math.round(base * 0.9),
    expectedHighCents: Math.round(base * 1.1),
    confidence: screenshotPriceCents ? "medium" : "low",
    reasoning: hasAnthropicCredentials()
      ? screenshotPriceCents
        ? "We couldn't read the screenshot automatically, so this estimate uses the price in your notes (±10%)."
        : "We couldn't read the screenshot automatically — default $15 estimate. Add the price in notes (e.g. \"$17.99\") for a better limit."
      : screenshotPriceCents
        ? "Offline estimate from the price you entered (±10%). Connect an Anthropic API key for screenshot OCR and live price search."
        : "No price found — default $15 estimate. Add the price in notes (e.g. \"$17.99\") or connect an Anthropic API key.",
    source: "heuristic",
  };
}
