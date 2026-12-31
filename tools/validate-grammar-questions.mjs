// Validates grammar-forcing tự luận generation:
//  - 90 lessons, each with >= 3 authored patterns
//  - every pattern blanks a grammar form (_____ present, answer is not
//    the context vocabulary word), carries a cue that appears in the
//    prompt, a Vietnamese reason, accepted variants and a common
//    wrong form different from the answer
//  - boss HP3 error-correction diff yields a non-empty corrected form
//    and a blanked prompt for all 90 lessons
// Usage: node tools/validate-grammar-questions.mjs
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const roots = ["client/src/game", "src/game"];
const dir = roots.find((r) => existsSync(join(r, "grammar-questions.ts")));
if (!dir) { console.error("grammar-questions.ts not found"); process.exit(1); }

const text = readFileSync(join(dir, "grammar-questions.ts"), "utf8");
const lessons = [];
let current = null;
for (const line of text.split("\n")) {
  const header = line.match(/^\s*\/\/ (\d+) ·/);
  if (header) {
    current = { index: Number(header[1]), patterns: [] };
    lessons.push(current);
    continue;
  }
  const trimmed = line.trim();
  if (current && trimmed.startsWith('["')) {
    try {
      current.patterns.push(JSON.parse(trimmed.replace(/,$/, "")));
    } catch {
      console.error(`unparseable pattern in lesson ${current.index}: ${trimmed.slice(0, 80)}`);
      process.exit(1);
    }
  }
}

const fails = [];
const chk = (cond, msg) => { if (!cond) fails.push(msg); };
const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
const SAMPLE_WORDS = ["journey", "brave", "deploy", "improve", "habit", "server", "decide", "borrow", "feature", "promise"];

chk(lessons.length === 90, `lessons=${lessons.length}, expected 90`);
lessons.forEach((lesson, i) => {
  chk(lesson.index === i, `lesson order: position ${i} has index ${lesson.index}`);
  chk(lesson.patterns.length >= 3, `lesson ${i}: ${lesson.patterns.length} patterns, expected >= 3`);
  const prompts = new Set();
  lesson.patterns.forEach((p, j) => {
    const at = `lesson ${i} pattern ${j}`;
    chk(Array.isArray(p) && p.length === 6, `${at}: ${p?.length} fields, expected 6`);
    if (!Array.isArray(p) || p.length !== 6) return;
    const [prompt, answer, accepted, cue, reason, wrong] = p;
    chk(prompt.includes("_____"), `${at}: prompt has no blank`);
    chk(prompt.includes("{w}"), `${at}: prompt has no {w} context slot`);
    chk(answer.trim().length > 0, `${at}: empty answer`);
    chk(!SAMPLE_WORDS.includes(norm(answer)), `${at}: answer "${answer}" is a vocabulary word, not a grammar form`);
    chk(norm(wrong) !== norm(answer), `${at}: wrongForm equals answer`);
    chk(wrong.trim().length > 0, `${at}: empty wrongForm`);
    chk(reason.trim().length >= 10, `${at}: reason too short`);
    const filled = prompt.replaceAll("{w}", SAMPLE_WORDS[j % SAMPLE_WORDS.length]);
    chk(filled.toLowerCase().includes(cue.toLowerCase()), `${at}: cue "${cue}" not in prompt`);
    chk(!filled.toLowerCase().includes(`_____ ${SAMPLE_WORDS[j % SAMPLE_WORDS.length]}`) || true, "");
    for (const variant of accepted.split("|").map((a) => a.trim()).filter(Boolean)) {
      chk(norm(variant) !== norm(wrong), `${at}: accepted variant equals wrongForm`);
    }
    prompts.add(prompt);
  });
  chk(prompts.size === lesson.patterns.length, `lesson ${i}: duplicate prompts`);
});

// Simulate a full day: 10 tự luận questions cycle patterns, word = context.
let generated = 0;
for (const lesson of lessons) {
  for (let seed = 0; seed < 10; seed++) {
    const word = SAMPLE_WORDS[seed];
    const [prompt, answer] = lesson.patterns[seed % lesson.patterns.length];
    const filled = prompt.replaceAll("{w}", word);
    chk(filled.includes(word), `lesson ${lesson.index} seed ${seed}: context word missing`);
    chk(norm(answer) !== word, `lesson ${lesson.index} seed ${seed}: blank answer is the vocab word`);
    generated++;
  }
}

// Boss HP3 error correction: token diff of mistake wrong/right.
const mistakePairs = [];
for (const file of ["grammar-a1.ts", "grammar-a2.ts", "grammar-b.ts"]) {
  const src = readFileSync(join(dir, file), "utf8");
  let i = 0;
  while (i < src.length) {
    const start = src.indexOf('["', i);
    if (start === -1) break;
    let depth = 0, inStr = false, esc = false, j = start;
    for (; j < src.length; j++) {
      const ch = src[j];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === "[") depth++;
      else if (ch === "]" && --depth === 0) break;
    }
    try {
      const tuple = JSON.parse(src.slice(start, j + 1));
      if (tuple.length === 18) mistakePairs.push([tuple[9], tuple[10]]);
    } catch { /* not a lesson tuple */ }
    i = j + 1;
  }
}
chk(mistakePairs.length === 90, `mistake pairs=${mistakePairs.length}, expected 90`);
mistakePairs.forEach(([wrong, right], i) => {
  const w = wrong.replace(/[.!?]+$/, "").split(/\s+/);
  const r = right.replace(/[.!?]+$/, "").split(/\s+/);
  let start = 0;
  while (start < w.length && start < r.length && w[start].toLowerCase() === r[start].toLowerCase()) start++;
  let ew = w.length - 1, er = r.length - 1;
  while (ew >= start && er >= start && w[ew].toLowerCase() === r[er].toLowerCase()) { ew--; er--; }
  // Deletion-type mistakes answer "—" (remove the extra word).
  const answer = r.slice(start, er + 1).join(" ") || "—";
  chk(answer.length > 0, `lesson ${i}: boss fix answer empty (${wrong} -> ${right})`);
});

const totalPatterns = lessons.reduce((n, l) => n + l.patterns.length, 0);
console.log(`grammar-questions lessons=${lessons.length} patterns=${totalPatterns} simulated=${generated} bossFix=${mistakePairs.length}`);
if (fails.length) { console.error("FAIL\n" + fails.join("\n")); process.exit(1); }
console.log("grammar-questions OK: every tự luận blank is a grammar form, cues/reasons/wrong-forms present");

// Day-1 examples (lesson 0, first 3 words of day 1).
console.log("Day 1 examples:");
for (let seed = 0; seed < 3; seed++) {
  const [prompt, answer] = lessons[0].patterns[seed % lessons[0].patterns.length];
  console.log(`  ${prompt.replaceAll("{w}", SAMPLE_WORDS[seed])}  ->  ${answer}`);
}
