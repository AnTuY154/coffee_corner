// Vocabulary dataset: exactly 3,600 words = 2,520 general English (A1–B2)
// + 1,080 IT/workplace, learned 10/day (7 general + 3 IT) over 360 days.
// Days 1–15 are the original hand-written set, preserved in order so saved
// progress/day mapping never breaks.
//
// Performance: this module only bundles the lightweight index (word names
// + metadata, word-index.ts). Full entries live in data/chunk-01..12.ts
// (30 days / 300 words each) and are lazy-loaded on demand — the current
// day, review queue and distractor pool — then cached in memory. In the
// standalone PWA the service worker runtime-caches each chunk after its
// first load, so previously seen chunks work offline.
import { WORD_INDEX } from "./word-index";
import type { WordTuple } from "./data/chunk-01";

export type WordCategory = "general" | "it";

export interface WordEntry {
  word: string;
  ipa: string;
  pos: string;
  meaning: string;
  example: string;
  exampleVi: string;
  collocation: string;
  mnemonic: string;
  category: WordCategory;
  day: number; // 1-indexed learning day
  level: string;
  topic: string;
  icon: string;
}

export const TOTAL_WORDS = 3600;
export const TOTAL_DAYS = 360;
export const TARGET_WORDS = 3600;
export const TARGET_GENERAL = 2520;
export const TARGET_IT = 1080;
export const GENERAL_COUNT = WORD_INDEX.filter((w) => w[1] === "general").length;
export const IT_COUNT = WORD_INDEX.filter((w) => w[1] === "it").length;
export const WORD_NAMES: string[] = WORD_INDEX.map((w) => w[0]);

const indexByName = new Map(WORD_INDEX.map((row) => [row[0], row]));

export function categoryOf(word: string): WordCategory {
  return indexByName.get(word)?.[1] ?? "general";
}
export function dayOf(word: string): number {
  return indexByName.get(word)?.[2] ?? 1;
}
export function wordsOfDayNames(day: number): string[] {
  return WORD_INDEX.filter((w) => w[2] === day).map((w) => w[0]);
}
export function isKnownWord(word: string): boolean {
  return indexByName.has(word);
}

/** Plausible distractor names: same category, spread across the index. */
export function distractorNames(word: string, count: number): string[] {
  const category = categoryOf(word);
  const pool = WORD_INDEX.filter((w) => w[1] === category && w[0] !== word);
  const picks: string[] = [];
  const start = Math.floor(Math.random() * pool.length);
  for (let i = 0; picks.length < count && i < pool.length; i++) {
    const row = pool[(start + i * 37) % pool.length];
    if (row && !picks.includes(row[0])) picks.push(row[0]);
  }
  return picks;
}

// --- lazy chunk loading ---
const CHUNK_LOADERS: Array<() => Promise<{ CHUNK: WordTuple[] }>> = [
  () => import("./data/chunk-01"),
  () => import("./data/chunk-02"),
  () => import("./data/chunk-03"),
  () => import("./data/chunk-04"),
  () => import("./data/chunk-05"),
  () => import("./data/chunk-06"),
  () => import("./data/chunk-07"),
  () => import("./data/chunk-08"),
  () => import("./data/chunk-09"),
  () => import("./data/chunk-10"),
  () => import("./data/chunk-11"),
  () => import("./data/chunk-12"),
];

const entryCache = new Map<string, WordEntry>();
const loadedChunks = new Set<number>();
const chunkPromises = new Map<number, Promise<void>>();

function chunkOfDay(day: number): number {
  return Math.min(Math.max(Math.floor((day - 1) / 30), 0), 11);
}

export function loadChunk(chunkIndex: number): Promise<void> {
  if (loadedChunks.has(chunkIndex)) return Promise.resolve();
  const existing = chunkPromises.get(chunkIndex);
  if (existing) return existing;
  const loader = CHUNK_LOADERS[chunkIndex];
  if (!loader) return Promise.resolve();
  const promise = loader().then(({ CHUNK }) => {
    for (const tuple of CHUNK) {
      const [word, ipa, pos, meaning, example, exampleVi, collocation, mnemonic, category, level, topic, icon] = tuple;
      entryCache.set(word, {
        word, ipa, pos, meaning, example, exampleVi, collocation, mnemonic,
        category, day: dayOf(word), level, topic, icon,
      });
    }
    loadedChunks.add(chunkIndex);
  });
  chunkPromises.set(chunkIndex, promise);
  return promise;
}

/** Load (and cache) full entries for the given words, chunk by chunk. */
export async function loadWords(names: string[]): Promise<WordEntry[]> {
  const chunks = new Set<number>();
  for (const name of names) {
    if (!entryCache.has(name)) chunks.add(chunkOfDay(dayOf(name)));
  }
  await Promise.all(Array.from(chunks).map((c) => loadChunk(c)));
  return names
    .map((name) => entryCache.get(name))
    .filter((entry): entry is WordEntry => entry !== undefined);
}

export function loadDay(day: number): Promise<WordEntry[]> {
  return loadWords(wordsOfDayNames(day));
}

/** Prefetch the chunk holding `day` (e.g. tomorrow) during idle time. */
export function prefetchDay(day: number): void {
  if (day < 1 || day > TOTAL_DAYS) return;
  const run = () => void loadChunk(chunkOfDay(day)).catch(() => undefined);
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 4000 });
  } else {
    setTimeout(run, 1500);
  }
}

/** Cached entry only — call loadWords first. Undefined if not loaded yet. */
export function wordByName(name: string): WordEntry | undefined {
  return entryCache.get(name);
}
export function isWordLoaded(name: string): boolean {
  return entryCache.has(name);
}
export function cachedEntries(): WordEntry[] {
  return Array.from(entryCache.values());
}
