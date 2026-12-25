// Validates the bundled 3,600-word dataset in client/src/game/data/chunk-*.ts
// Usage: node tools/validate-vocab.mjs   (from the artifact or standalone root)
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const roots = ["client/src/game/data", "src/game/data"];
const dataDir = roots.find((r) => existsSync(r));
if (!dataDir) { console.error("data dir not found"); process.exit(1); }

const entries = [];
for (const file of readdirSync(dataDir).filter((f) => /^chunk-\d+\.ts$/.test(f)).sort()) {
  const text = readFileSync(join(dataDir, file), "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim().replace(/,$/, "");
    if (trimmed.startsWith('["')) entries.push(JSON.parse(trimmed));
  }
}
const fails = [];
const chk = (cond, msg) => { if (!cond) fails.push(msg); };
const count = (fn) => entries.filter(fn).length;

chk(entries.length === 3600, `total=${entries.length}`);
chk(count((e) => e[8] === "general") === 2520, `general=${count((e) => e[8] === "general")}`);
chk(count((e) => e[8] === "it") === 1080, `it=${count((e) => e[8] === "it")}`);
const words = entries.map((e) => e[0].toLowerCase());
chk(new Set(words).size === 3600, `unique=${new Set(words).size}`);
for (let day = 0; day < 360; day++) {
  const slice = entries.slice(day * 10, day * 10 + 10);
  chk(slice.length === 10, `day ${day + 1} len=${slice.length}`);
  chk(slice.filter((e) => e[8] === "general").length === 7, `day ${day + 1} general split`);
  chk(slice.filter((e) => e[8] === "it").length === 3, `day ${day + 1} it split`);
}
for (const e of entries) {
  chk(e.length === 12, `${e[0]} fields=${e.length}`);
  e.forEach((f, i) => chk(typeof f === "string" && f.trim() !== "", `${e[0]} empty field ${i}`));
  chk(e[1].startsWith("/") && e[1].endsWith("/"), `${e[0]} ipa=${e[1]}`);
  chk(new RegExp(`\\b${e[0]}[a-z]*\\b`, "i").test(e[4]), `${e[0]} example missing word`);
  chk(!/TODO|lorem|XXX/i.test(e.join(" ")), `${e[0]} placeholder`);
}
console.log(`total=${entries.length} general=${count((e) => e[8] === "general")} it=${count((e) => e[8] === "it")} unique=${new Set(words).size} days=360`);
if (fails.length) { console.error(`FAILURES ${fails.length}\n` + fails.slice(0, 30).join("\n")); process.exit(1); }
console.log("VALIDATION PASS: 3600 words, 2520 general + 1080 IT, 0 duplicates, 0 missing fields, IPA for all, every example contains its word, 360 days x (7+3).");
