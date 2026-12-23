import { describe, expect, it } from "vitest";
import { accountsToCsv, atRiskToCsv, parseAccountsCsv } from "./csv";
import { generateBook } from "./generate";
import { saveFirst, scoreBook, usageScore } from "./score";
import { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS } from "./types";

describe("account import", () => {
  it("reads a Salesforce-style report export, footer included", () => {
    const { accounts, errors } = parseAccountsCsv(
      [
        '\uFEFF"Account Name","Plan Tier","MRR__c","Seat Count","NPS Score","Account Owner"',
        '"Halcyon, Inc.","Enterprise","USD 28,020.00","485","4","A. Rep"',
        '"Veldt Robotics","Growth","$18,500","361","6","B. Rep"',
        "",
        '"Grand Totals (2 records)"',
        '"Confidential Information - Do Not Distribute"',
      ].join("\n"),
    );
    expect(errors).toEqual([]);
    expect(accounts.map((a) => [a.name, a.tier, a.mrr, a.seats, a.nps])).toEqual([
      ["Halcyon, Inc.", "Enterprise", 28020, 485, 4],
      ["Veldt Robotics", "Growth", 18500, 361, 6],
    ]);
  });

  it("treats missing columns and empty cells as unknown, not as the worst answer", () => {
    const { accounts } = parseAccountsCsv(
      ["Account Name,MRR,Seats,NPS,Payment Failures", "Partial Co,2000,20,,"].join("\n"),
    );
    expect(accounts[0].nps).toBe(7);
    expect(accounts[0].paymentFailures).toBe(0);
    expect(accounts[0].lastQbrDays).toBe(90);
    expect(usageScore(accounts[0])).toBe(50);
  });

  it("says so when an account has no revenue figure", () => {
    const { accounts, errors } = parseAccountsCsv("name,mrr\nNo Money Ltd,\nFine Ltd,900");
    expect(accounts.map((a) => a.mrr)).toEqual([0, 900]);
    expect(errors).toEqual(["No Money Ltd has no monthly revenue, so it counts as $0."]);
  });

  it("exports the save-first list in page order, and can read it back", () => {
    const scored = scoreBook(generateBook(), DEFAULT_WEIGHTS, DEFAULT_THRESHOLDS);
    const csv = atRiskToCsv(scored);
    expect(csv.split("\n")[1]).toMatch(/^Halcyon Legal,Enterprise,28020,36,-18%,"Low product use/);
    const { accounts, errors } = parseAccountsCsv(csv);
    expect(errors).toEqual([]);
    expect(accounts.map((a) => a.name)).toEqual(saveFirst(scored).map((a) => a.name));
  });

  it("reads back its own export", () => {
    const book = generateBook().slice(0, 5);
    const { accounts, errors } = parseAccountsCsv(accountsToCsv(book));
    expect(errors).toEqual([]);
    expect(accounts.map((a) => a.name)).toEqual(book.map((a) => a.name));
    expect(accounts.map((a) => a.seats)).toEqual(book.map((a) => a.seats));
  });
});
