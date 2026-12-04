/**
 * Marketplace rules (decisions 118–120):
 *  - at most 5 items per order,
 *  - no stores that need a paid membership to shop (Costco, Sam's Club, BJ's...),
 *  - no legally restricted items (alcohol, tobacco/nicotine, cannabis, firearms, lottery, ...),
 *    and no stores that mainly sell them (liquor stores, smoke shops, gun shops, dispensaries).
 */

export const MAX_ITEMS_PER_ORDER = 5;

export function itemCountProblem(n: number): string | null {
  if (!Number.isFinite(n) || n < 1) return "Quantity must be at least 1";
  if (n > MAX_ITEMS_PER_ORDER) return `Orders are limited to ${MAX_ITEMS_PER_ORDER} items`;
  return null;
}

const norm = (s: string) =>
  ` ${s.toLowerCase().replace(/[’']/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()} `;

const MEMBERSHIP_STORES = ["costco", "sams club", "sam s club", "bjs", "bjs wholesale", "bj s wholesale", "pricesmart", "costco business center"];

const RESTRICTED_STORES = [
  "liquor", "wine and spirits", "spirits", "total wine", "binnys", "bevmo", "abc store", "abc fine wine", "specs wine", "package store",
  "brewery", "winery", "distillery",
  "smoke shop", "vape", "tobacco", "cigar", "head shop", "hookah",
  "dispensary", "cannabis", "marijuana",
  "gun shop", "gun store", "guns", "firearms", "armory", "shooting range", "ammo", "pawn",
  "casino", "lottery",
];

/** Why a destination isn't allowed, or null if it's fine. */
export function storeProblem(destination: string): string | null {
  const d = norm(destination);
  if (MEMBERSHIP_STORES.some((w) => d.includes(` ${w} `))) {
    return `${destination.trim()} needs a membership to shop, so it can't be used on Piggyback`;
  }
  if (RESTRICTED_STORES.some((w) => d.includes(` ${w} `))) {
    return `${destination.trim()} mainly sells age- or legally-restricted items, so it can't be used on Piggyback`;
  }
  return null;
}

// Harmless phrases that contain a restricted word.
const SAFE_PHRASES = [
  "root beer", "ginger beer", "birch beer", "butterbeer", "ginger ale", "wine vinegar", "cooking wine", "wine gums", "rum extract",
  "rum flavored", "beer bread", "non alcoholic", "alcohol free", "rubbing alcohol", "isopropyl alcohol", "alcohol wipes",
  "alcohol prep", "hand sanitizer", "glue gun", "hot glue", "nerf", "water gun", "squirt gun", "toy gun", "massage gun", "nail gun",
  "gun oil", "chocolate cigar", "candy cigarette", "bubble gum cigar", "sparkling water", "sparkling juice", "juul case",
];

const RESTRICTED_WORDS = [
  // alcohol
  "beer", "beers", "ipa", "lager", "ale", "stout", "wine", "wines", "champagne", "prosecco", "liquor", "vodka", "whiskey", "whisky",
  "bourbon", "tequila", "rum", "gin", "brandy", "cognac", "mezcal", "soju", "hard seltzer", "hard cider", "hard lemonade",
  "white claw", "truly hard", "high noon", "twisted tea", "mikes hard", "smirnoff", "bud light", "budweiser", "coors", "miller lite",
  "michelob", "corona extra", "modelo", "heineken", "stella artois", "fireball", "jack daniels", "bacardi", "everclear", "alcohol",
  "alcoholic", "four loko",
  // tobacco and nicotine
  "cigarette", "cigarettes", "cigar", "cigars", "cigarillo", "tobacco", "vape", "vapes", "vaping", "e cig", "e cigarette", "juul",
  "elf bar", "puff bar", "geek bar", "nicotine", "zyn", "snus", "chewing tobacco", "skoal",
  "marlboro", "newport cigarettes", "camel cigarettes", "black and mild", "swisher", "backwoods", "hookah", "shisha", "rolling papers",
  // cannabis and other drugs
  "cannabis", "marijuana", "weed", "thc", "delta 8", "delta 9", "delta8", "delta9", "edibles", "kratom", "kava shot", "poppers", "nitrous", "whippets",
  // weapons
  "firearm", "firearms", "gun", "guns", "pistol", "handgun", "rifle", "shotgun", "ammo", "ammunition", "bullets", "cartridges",
  "magazine clip", "pepper spray", "taser", "stun gun", "switchblade", "brass knuckles",
  // gambling
  "lottery", "lotto", "scratch off", "scratch offs", "scratcher", "scratchers", "powerball", "mega millions", "keno",
  // other restricted sales
  "fireworks", "prescription", "rx only", "pseudoephedrine", "sudafed", "dextromethorphan", "dxm",
];

/** The restricted word found in this text, or null. */
export function restrictedTerm(...texts: (string | null | undefined)[]): string | null {
  let t = norm(texts.filter(Boolean).join(" "));
  for (const safe of SAFE_PHRASES) t = t.split(` ${safe} `).join("  ");
  return RESTRICTED_WORDS.find((w) => t.includes(` ${w} `)) ?? null;
}

export const RESTRICTED_MESSAGE =
  "Piggyback can't buy age- or legally-restricted items (alcohol, tobacco and vapes, cannabis, weapons, lottery tickets, and similar).";

export function restrictedItemProblem(...texts: (string | null | undefined)[]): string | null {
  const hit = restrictedTerm(...texts);
  return hit
    ? `${RESTRICTED_MESSAGE} This looks like one ("${hit}").`
    : null;
}
