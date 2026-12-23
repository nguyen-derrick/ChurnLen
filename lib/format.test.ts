import { describe, expect, it } from "vitest";
import { titleCase } from "./format";

describe("titleCase", () => {
  it("capitalises headings and leaves small words and figures alone", () => {
    expect(titleCase("71% of the revenue at risk sits in 3 accounts")).toBe("71% of the Revenue at Risk Sits in 3 Accounts");
    expect(titleCase("$71.3k a month is within 5 points of becoming at risk")).toBe("$71.3k a Month Is Within 5 Points of Becoming at Risk");
    expect(titleCase("No at-risk account recovers from one fix alone")).toBe("No At-Risk Account Recovers from One Fix Alone");
  });
});
