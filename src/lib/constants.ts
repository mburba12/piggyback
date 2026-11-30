export type TripKind = "STORE" | "RESTAURANT";

/** Known store destinations → card merchant controls (Stripe Issuing category names). */
export const STORES: Record<string, { categories: string[] }> = {
  Walmart: { categories: ["grocery_stores_supermarkets", "discount_stores", "department_stores"] },
  Target: { categories: ["discount_stores", "department_stores", "grocery_stores_supermarkets"] },
  Costco: { categories: ["wholesale_clubs"] },
  Walgreens: { categories: ["drug_stores_and_pharmacies"] },
  CVS: { categories: ["drug_stores_and_pharmacies"] },
  Aldi: { categories: ["grocery_stores_supermarkets"] },
  Meijer: { categories: ["grocery_stores_supermarkets", "discount_stores"] },
  "Home Depot": { categories: ["hardware_stores", "home_supply_warehouse_stores"] },
  Menards: { categories: ["hardware_stores", "home_supply_warehouse_stores"] },
};

export const RESTAURANTS = [
  "Chick-fil-A",
  "Chipotle",
  "Starbucks",
  "McDonald's",
  "Taco Bell",
  "Culver's",
  "Panera Bread",
  "Jimmy John's",
];

export const COMMUNITY_KINDS = ["UNIVERSITY", "APARTMENT", "NEIGHBORHOOD", "HOA", "MILITARY", "OFFICE", "OTHER"] as const;

export const ORDER_STATUS = {
  PENDING_ANALYSIS: "PENDING_ANALYSIS",
  AWAITING_PAYMENT: "AWAITING_PAYMENT",
  PAID: "PAID",
  SHOPPING: "SHOPPING",
  FOUND: "FOUND",
  NOT_FOUND: "NOT_FOUND",
  ALT_PROPOSED: "ALT_PROPOSED",
  ALT_APPROVED: "ALT_APPROVED",
  PICKED_UP: "PICKED_UP",
  RETURNING: "RETURNING",
  DELIVERED: "DELIVERED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
  REFUNDED: "REFUNDED",
  DISPUTED: "DISPUTED",
} as const;
export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS];

export const ACTIVE_ORDER_STATUSES: string[] = [
  "AWAITING_PAYMENT", "PAID", "SHOPPING", "FOUND", "ALT_PROPOSED", "ALT_APPROVED", "PICKED_UP", "RETURNING",
];

export const STATUS_LABEL: Record<string, string> = {
  PENDING_ANALYSIS: "Analyzing screenshot",
  AWAITING_PAYMENT: "Awaiting payment",
  PAID: "Paid — waiting for trip",
  SHOPPING: "Runner is shopping",
  FOUND: "Item found",
  NOT_FOUND: "Not found — refunded",
  ALT_PROPOSED: "Alternative proposed",
  ALT_APPROVED: "Alternative approved",
  PICKED_UP: "Picked up",
  RETURNING: "Back and ready",
  DELIVERED: "Delivered",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
  DISPUTED: "In dispute",
};

/** How long after departure a store card stays usable. */
export const CARD_TTL_HOURS_AFTER_DEPARTURE = 4;
/** QR handoff token lifetime. */
export const QR_TTL_MINUTES = 10;
