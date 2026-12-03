/**
 * Receipt reading (OCR + structured extraction) in one Claude Haiku vision call (~$0.0005 per
 * receipt). Without an API key the runner types the total and tax by hand.
 */
import { z } from "zod";
import { callClaude, hasAnthropicCredentials, type ImageInput } from "./analyzer";

export const ReceiptSchema = z.object({
  merchant: z.string(),
  purchasedAt: z.string().describe("ISO 8601 date-time printed on the receipt, or empty"),
  lines: z.array(z.object({ text: z.string(), cents: z.number().int() })),
  subtotalCents: z.number().int(),
  taxCents: z.number().int(),
  totalCents: z.number().int(),
});
export type ReceiptRead = z.infer<typeof ReceiptSchema>;

const jsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["merchant", "purchasedAt", "lines", "subtotalCents", "taxCents", "totalCents"],
  properties: {
    merchant: { type: "string" },
    purchasedAt: { type: "string" },
    lines: { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "cents"], properties: { text: { type: "string" }, cents: { type: "integer" } } } },
    subtotalCents: { type: "integer" },
    taxCents: { type: "integer" },
    totalCents: { type: "integer" },
  },
};

export async function readReceipt(image: ImageInput): Promise<ReceiptRead | null> {
  if (!hasAnthropicCredentials()) return null;
  try {
    const raw = await callClaude({
      image,
      cheap: true,
      webSearch: false,
      schema: jsonSchema,
      prompt: "This is a photo of a store receipt. Read the store name, the purchase date and time, every item line with its price in cents, the subtotal, tax and total in cents. Use 0 for anything you can't read.",
    });
    return ReceiptSchema.parse(raw);
  } catch (err) {
    console.error("[receipt] Claude receipt read failed, falling back to manual entry:", err);
    return null;
  }
}

/** Match receipt lines to the trip's orders by words in the product name (no AI needed). */
export function matchLines(lines: { text: string; cents: number }[], orders: { id: string; productName: string | null }[]) {
  const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
  return lines.map((l) => {
    const lw = words(l.text);
    let best: { id: string; score: number } | null = null;
    for (const o of orders) {
      const ow = words(o.productName ?? "");
      const score = [...lw].filter((w) => ow.has(w)).length;
      if (score > 0 && (!best || score > best.score)) best = { id: o.id, score };
    }
    return { ...l, orderId: best?.id ?? null };
  });
}
