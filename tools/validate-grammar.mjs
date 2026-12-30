// Validates the bundled 90-lesson grammar curriculum (A1 27 · A2 31 ·
// B1 18 · B2 14) in client/src/game/grammar-*.ts (or src/game/ standalone).
// Usage: node tools/validate-grammar.mjs
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const roots = ["client/src/game", "src/game"];
const dir = roots.find((r) => existsSync(join(r, "grammar-a1.ts")));
if (!dir) { console.error("grammar data dir not found"); process.exit(1); }

const entries = [];
for (const file of ["grammar-a1.ts", "grammar-a2.ts", "grammar-b.ts"]) {
  const text = readFileSync(join(dir, file), "utf8");
  // Lesson tuples are JSON arrays spanning multiple lines; extract each
  // top-level ["A1", ...] block by bracket balancing outside strings.
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf('["', i);
    if (start === -1) break;
    let depth = 0, inStr = false, esc = false, j = start;
    for (; j < text.length; j++) {
      const ch = text[j];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === "[") depth++;
      else if (ch === "]" && --depth === 0) break;
    }
    try { entries.push(JSON.parse(text.slice(start, j + 1))); } catch { /* not a lesson tuple */ }
    i = j + 1;
  }
}

const fails = [];
const chk = (cond, msg) => { if (!cond) fails.push(msg); };
const count = (level) => entries.filter((e) => e[0] === level).length;
chk(entries.length === 90, `total=${entries.length}, expected 90`);
chk(count("A1") === 27, `A1=${count("A1")}, expected 27`);
chk(count("A2") === 31, `A2=${count("A2")}, expected 31`);
chk(count("B1") === 18, `B1=${count("B1")}, expected 18`);
chk(count("B2") === 14, `B2=${count("B2")}, expected 14`);
entries.forEach((e, idx) => {
  chk(e.length === 18, `lesson ${idx}: ${e.length} fields, expected 18`);
  chk(e.slice(1, 17).every((f) => typeof f === "string" && f.trim()), `lesson ${idx}: empty field`);
  const options = e[13].split("|").map((o) => o.trim());
  chk(options.includes(e[14]), `lesson ${idx}: MC answer not in options`);
  chk(new Set(options).size === options.length, `lesson ${idx}: duplicate MC options`);
  chk(e[15].includes("_____"), `lesson ${idx}: fill prompt has no blank`);
});
const titles = new Set(entries.map((e) => e[1]));
chk(titles.size === entries.length, "duplicate lesson titles");

console.log(`grammar total=${entries.length} A1=${count("A1")} A2=${count("A2")} B1=${count("B1")} B2=${count("B2")}`);
if (fails.length) { console.error("FAIL\n" + fails.join("\n")); process.exit(1); }
console.log("grammar OK: 90 lessons, all fields present, MC answers valid");
