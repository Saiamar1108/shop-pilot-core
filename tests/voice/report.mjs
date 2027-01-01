// "fresh" and "final" were each written after the work before them was done and scored
// before anything was changed: 74% and 84% right on that first try. Later scores are higher
// because what they showed was fixed, so only a new set can say how unseen orders fare.
// node tests/voice/report.mjs [--show]   prints how well spoken orders are understood
import { loadApp } from "../helpers.mjs";
import { exam } from "./exam.mjs";
import { final } from "./final.mjs";
import { fresh } from "./fresh.mjs";
import { practice } from "./practice.mjs";
import { score } from "./score.mjs";

const app = await loadApp("http://127.0.0.1:1");
const { parseVoiceInvoice } = await app.load("/src/lib/voice-invoice.ts");
const share = (part, all) => `${((part / all) * 100).toFixed(0)}%`.padStart(4);

for (const [name, groups] of Object.entries({ practice, exam, fresh, final })) {
  const result = score(parseVoiceInvoice, groups);
  console.log(`\n${name}: ${result.total} orders`);
  for (const row of [...result.rows, { group: "ALL", ...result }]) {
    console.log(
      `${row.group.padEnd(28)} right ${share(row.right, row.total)}  asked ${share(row.asked, row.total)}  wrong ${share(row.wrong, row.total)}  (${row.total})`,
    );
  }
  // The exam's own sentences are never printed, so nobody tunes for them by accident.
  if (name === "practice" && process.argv.includes("--show")) {
    for (const row of result.rows)
      for (const { heard, result: kind } of row.results)
        if (kind !== "right") console.log(`  ${kind}: ${heard}`);
  }
}
await app.close();
