import { describe, expect, it } from "vitest";
import { itemCountProblem, restrictedTerm, storeProblem } from "@/lib/rules";

describe("order rules", () => {
  it("limits orders to 5 items", () => {
    expect(itemCountProblem(1)).toBeNull();
    expect(itemCountProblem(5)).toBeNull();
    expect(itemCountProblem(6)).toMatch(/5 items/);
    expect(itemCountProblem(0)).toMatch(/at least 1/);
  });

  it("blocks membership and restricted stores", () => {
    for (const s of ["Costco", "Sam's Club", "BJ's Wholesale Club", "Total Wine & More", "Joe's Liquor", "Smoke Shop", "Green Leaf Dispensary", "Gun Store"]) {
      expect(storeProblem(s), s).not.toBeNull();
    }
    for (const s of ["Target", "Walmart", "CVS", "Publix", "Trader Joe's", "Chipotle", "Applebee's Grill + Bar"]) {
      expect(storeProblem(s), s).toBeNull();
    }
  });

  it("finds restricted items but not look-alikes", () => {
    for (const t of ["Bud Light 12 pack", "White Claw variety", "Marlboro Red", "Zyn pouches", "Powerball ticket", "scratch-off", "9mm ammo", "Elf Bar vape", "Tito's vodka"]) {
      expect(restrictedTerm(t), t).not.toBeNull();
    }
    for (const t of ["A&W Root Beer 12 pack", "Canada Dry Ginger Ale", "Gingerbread mix", "Rubbing alcohol 70%", "Hot glue gun", "Chips and dip", "Tide Pods 42ct", "Nerf blaster"]) {
      expect(restrictedTerm(t), t).toBeNull();
    }
  });
});
