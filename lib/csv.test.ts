import { describe, expect, it } from "vitest";
import { accountsToCsv, parseAccountsCsv } from "./csv";
import { generateBook } from "./generate";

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

  it("reads back its own export", () => {
    const book = generateBook().slice(0, 5);
    const { accounts, errors } = parseAccountsCsv(accountsToCsv(book));
    expect(errors).toEqual([]);
    expect(accounts.map((a) => a.name)).toEqual(book.map((a) => a.name));
    expect(accounts.map((a) => a.seats)).toEqual(book.map((a) => a.seats));
  });
});
