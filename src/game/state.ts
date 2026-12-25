import { TOTAL_DAYS, WORDS, wordByName, wordsOfDay, type WordEntry } from "./words";
import { SPECIES, rollSpecies } from "./species";

export type Phase =
  | "home"
  | "review"
  | "reviewDefeat"
  | "relearn"
  | "newIntro"
  | "newBattle"
  | "newDefeat"
  | "complete";

export interface WordStat {
  seen: number;
  correct: number;
  wrong: number;
  lastSeen: string | null;
}

export interface PetState {
  name: string;
  speciesId: string; // one of 20 species, rolled when the egg is received
  stage: number; // 0 egg … 4 legend
  meals: number;
  generation: number;
  bornDate: string;
  lastFedDate: string | null;
  alive: boolean;
}

export interface SessionState {
  date: string;
  reviewWords: string[];
  newDay: number | null;
  reviewDone: boolean;
  newDone: boolean;
  phase: Phase;
  queue: string[];
  index: number;
  hearts: number;
  missed: string[];
  sessionXp: number;
  attempt: number;
  relearnIndex: number;
  relearnReturn: "review" | "new";
}

export interface GameState {
  version: 1;
  pet: PetState;
  discoveredSpecies: string[]; // species ids seen across all lives (album)
  nextDay: number;
  lastSessionDay: number | null;
  learned: string[];
  stats: Record<string, WordStat>;
  totalXp: number;
  streak: number;
  lastCompletedDate: string | null;
  pendingMeal: boolean;
  session: SessionState;
  settings: { voiceURI: string | null; rate: number };
}

export const STAGE_NAMES = ["Trứng", "Bé con", "Nhóc tì", "Thiếu niên", "Huyền thoại"];
const MEALS_FOR_STAGE = [0, 1, 3, 7, 14];

export function stageForMeals(meals: number): number {
  let stage = 0;
  MEALS_FOR_STAGE.forEach((needed, i) => {
    if (meals >= needed) stage = i;
  });
  return stage;
}

export function mealsToNextStage(meals: number): number | null {
  const next = MEALS_FOR_STAGE[stageForMeals(meals) + 1];
  return next === undefined ? null : next - meals;
}

// --- Dates (Asia/Bangkok, the player's timezone) ---
export function todayBangkok(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export function addDays(date: string, days: number): string {
  const d = new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

// --- Session construction ---
function weightedSample(pool: string[], count: number, stats: Record<string, WordStat>, today: string): string[] {
  const weighted = pool.map((word) => {
    const stat = stats[word];
    const wrong = stat?.wrong ?? 0;
    const unseenDays = stat?.lastSeen ? Math.min(daysBetween(stat.lastSeen, today), 30) : 15;
    // Mistakes and long-unseen words surface more often.
    const weight = 1 + wrong * 2.5 + unseenDays * 0.15;
    return { word, key: Math.pow(Math.random(), 1 / weight) };
  });
  return weighted
    .sort((a, b) => b.key - a.key)
    .slice(0, count)
    .map((x) => x.word);
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j] as T;
    arr[j] = tmp as T;
  }
  return arr;
}

export function buildSession(state: Omit<GameState, "session">, today: string): SessionState {
  let reviewWords: string[] = [];
  if (state.lastSessionDay !== null) {
    const previous = wordsOfDay(state.lastSessionDay).map((w) => w.word);
    const olderPool = state.learned.filter((w) => !previous.includes(w));
    const randomOlder = weightedSample(olderPool, 10, state.stats, today);
    reviewWords = shuffle([...previous, ...randomOlder]);
  }
  const newDay = state.nextDay <= TOTAL_DAYS ? state.nextDay : null;
  return {
    date: today,
    reviewWords,
    newDay,
    reviewDone: reviewWords.length === 0,
    newDone: newDay === null,
    phase: "home",
    queue: [],
    index: 0,
    hearts: 5,
    missed: [],
    sessionXp: 0,
    attempt: 0,
    relearnIndex: 0,
    relearnReturn: "review",
  };
}

export function initialState(today: string): GameState {
  const species = rollSpecies();
  const base: Omit<GameState, "session"> = {
    version: 1,
    discoveredSpecies: [species.id],
    pet: {
      name: "Mochi",
      speciesId: species.id,
      stage: 0,
      meals: 0,
      generation: 1,
      bornDate: today,
      lastFedDate: null,
      alive: true,
    },
    nextDay: 1,
    lastSessionDay: null,
    learned: [],
    stats: {},
    totalXp: 0,
    streak: 0,
    lastCompletedDate: null,
    pendingMeal: false,
    settings: { voiceURI: null, rate: 0.95 },
  };
  return { ...base, session: buildSession(base, today) };
}

/**
 * Migrate a saved state from before species existed: assign one random
 * species once (persisted from then on, never rerolled on reload) and seed
 * the album, without touching vocabulary progress or pet stage.
 */
export function migrateState(state: GameState): GameState {
  const validIds = new Set(SPECIES.map((s) => s.id));
  let next = state;
  if (!next.pet.speciesId || !validIds.has(next.pet.speciesId)) {
    next = { ...next, pet: { ...next.pet, speciesId: rollSpecies().id } };
  }
  const discovered = Array.isArray(next.discoveredSpecies)
    ? next.discoveredSpecies.filter((id) => validIds.has(id))
    : [];
  if (!discovered.includes(next.pet.speciesId)) discovered.push(next.pet.speciesId);
  if (discovered !== next.discoveredSpecies) next = { ...next, discoveredSpecies: discovered };
  return next;
}

/** New egg after death: roll a fresh species (avoiding an immediate repeat)
 *  and record it in the album. Vocabulary progress is untouched. */
export function newEggState(state: GameState, today: string): GameState {
  const species = rollSpecies(state.pet.speciesId);
  const discovered = state.discoveredSpecies.includes(species.id)
    ? state.discoveredSpecies
    : [...state.discoveredSpecies, species.id];
  return {
    ...state,
    discoveredSpecies: discovered,
    pet: {
      name: state.pet.name,
      speciesId: species.id,
      stage: 0,
      meals: 0,
      generation: state.pet.generation + 1,
      bornDate: today,
      lastFedDate: null,
      alive: true,
    },
    session: { ...state.session, phase: "home" },
  };
}

/** Roll the session over to today and apply the hunger/death rule. */
export function ensureToday(state: GameState, today: string): GameState {
  let next = state;
  if (next.session.date !== today) {
    next = { ...next, session: buildSession(next, today) };
  }
  const lastFed = next.pet.lastFedDate ?? next.pet.bornDate;
  if (next.pet.alive && daysBetween(lastFed, today) > 4) {
    next = { ...next, pet: { ...next.pet, alive: false }, pendingMeal: false };
  }
  return next;
}

export interface HungerInfo {
  daysSinceFed: number;
  daysLeft: number; // full days remaining before death (death when >4 unfed)
  label: string;
  mood: "idle" | "hungry" | "dead";
}

export function hungerInfo(state: GameState, today: string): HungerInfo {
  if (!state.pet.alive) {
    return { daysSinceFed: 99, daysLeft: 0, label: "Pet đã chết vì đói", mood: "dead" };
  }
  const lastFed = state.pet.lastFedDate ?? state.pet.bornDate;
  const days = Math.max(daysBetween(lastFed, today), 0);
  const labels = [
    "No bụng, vui vẻ",
    "Hơi đói rồi",
    "Đói — học xong cho ăn nhé",
    "Rất đói!",
    "Nguy hiểm: hôm nay không ăn sẽ chết",
  ];
  return {
    daysSinceFed: days,
    daysLeft: Math.max(4 - days, 0),
    label: labels[Math.min(days, 4)] ?? "",
    mood: days >= 2 ? "hungry" : "idle",
  };
}

// --- Questions ---
export type QuestionType = "meaning" | "reverse" | "fill" | "listen" | "collocation";

export interface Question {
  type: QuestionType;
  entry: WordEntry;
  options: string[]; // empty for listen/type
  answer: string;
}

const REVIEW_TYPES: QuestionType[] = ["meaning", "fill", "reverse", "listen", "collocation"];
const NEW_TYPES: QuestionType[] = ["meaning", "fill", "reverse"];

export function questionTypeFor(kind: "review" | "new", index: number, attempt: number): QuestionType {
  const types = kind === "review" ? REVIEW_TYPES : NEW_TYPES;
  return types[(index + attempt) % types.length] ?? "meaning";
}

function distractors(entry: WordEntry, pool: WordEntry[], count: number): WordEntry[] {
  const sameCategory = pool.filter((w) => w.word !== entry.word && w.category === entry.category);
  const others = pool.filter((w) => w.word !== entry.word && w.category !== entry.category);
  return shuffle([...shuffle(sameCategory), ...shuffle(others)]).slice(0, count);
}

export function blankOut(sentence: string, word: string): string {
  const idx = sentence.toLowerCase().indexOf(word.toLowerCase());
  if (idx === -1) return sentence;
  // Blank the word plus a trailing inflection (increased, supports…).
  let end = idx + word.length;
  while (end < sentence.length && /[a-z]/i.test(sentence[end] ?? "")) end++;
  return `${sentence.slice(0, idx)}_____${sentence.slice(end)}`;
}

export function makeQuestion(entry: WordEntry, type: QuestionType, pool: WordEntry[]): Question {
  const fullPool = pool.length >= 8 ? pool : WORDS;
  if (type === "listen") {
    return { type, entry, options: [], answer: entry.word };
  }
  const picks = distractors(entry, fullPool, 3);
  if (type === "meaning") {
    return {
      type,
      entry,
      options: shuffle([entry.meaning, ...picks.map((p) => p.meaning)]),
      answer: entry.meaning,
    };
  }
  return {
    type,
    entry,
    options: shuffle([entry.word, ...picks.map((p) => p.word)]),
    answer: entry.word,
  };
}

export function entryOf(word: string): WordEntry {
  const entry = wordByName(word);
  if (!entry) throw new Error(`Unknown word in saved state: ${word}`);
  return entry;
}
