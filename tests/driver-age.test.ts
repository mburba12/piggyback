import { describe, expect, it } from "vitest";
import { ageOn, driverAgeProblem } from "@/lib/account";

describe("driver age", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  it("counts whole years", () => {
    expect(ageOn(new Date("2008-12-05T00:00:00Z"), now)).toBe(18);
    expect(ageOn(new Date("2008-12-06T00:00:00Z"), now)).toBe(17);
  });
  it("needs a birth date, then 18+", () => {
    expect(driverAgeProblem({ birthDate: null })).toBe("NEEDS_BIRTHDATE");
    expect(driverAgeProblem({ birthDate: new Date("2000-01-01T00:00:00Z") })).toBeNull();
    expect(driverAgeProblem({ birthDate: new Date(Date.now() - 17 * 365.25 * 86_400_000) })).toBe("UNDER_18");
  });
});
