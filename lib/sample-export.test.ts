import { expect, it } from "vitest";
import { accountsToCsv } from "./csv";
import { generateBook } from "./generate";

// The Python check in analysis/ reads this file, so it has to stay equal to
// the sample accounts the app opens on.
it("keeps the Python check's data equal to the app's sample accounts", async () => {
  await expect(accountsToCsv(generateBook())).toMatchFileSnapshot("../analysis/sample-accounts.csv");
});
