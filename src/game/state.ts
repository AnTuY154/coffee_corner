import { TOTAL_DAYS, wordByName, wordsOfDayNames, type WordEntry } from "./words";
import { SPECIES, rollSpecies } from "./species";
import type { GrammarLesson } from "./grammar";
import {
  grammarFixQuestion,
  grammarFreeQuestion,
  type GrammarFreeQuestion,
} from "./grammar-questions";

export type Phase =
  | "home"
  | "review"
  | "reviewDefeat"
  | "relearn"
  // New-word flow: learn pass (10 cards) → ALL trắc nghiệm → transition
  // banner → ALL tự luận (grammar theory embedded) → synthesis lesson →
  // grammar final boss. Legacy "grammar"/"newBattle" saves are mapped in
  // storage.ts; the two names stay in the union for that migration only.
  | "newLearn"
  | "grammar"
  | "newBattle"
  | "newMc"
  | "newTransition"
  | "newFree"
  | "grammarSynthesis"
  | "grammarBoss"
  | "newDefeat"
  | "complete";

export interface WordStat {
  seen: number;
  correct: number;
  wrong: number;
  lastSeen: string | null;
  // Per-format accuracy (trắc nghiệm vs tự luận); older saves default to 0.
  mcSeen: number;
  mcCorrect: number;
  freeSeen: number;
  freeCorrect: number;
  hints: number; // total hints opened for this word (weak-word signal)
}

export interface FormatCount {
  seen: number;
  correct: number;
}
export interface SessionFormatStats {
  mc: FormatCount;
  free: FormatCount;
}
export function emptyFormatStats(): SessionFormatStats {
  return { mc: { seen: 0, correct: 0 }, free: { seen: 0, correct: 0 } };
}

export interface PetState {
  id: string;
  name: string;
  speciesId: string; // one of 20 species, rolled when the egg is received
  stage: number; // 0 egg … 4 legend
  meals: number;
  xp: number; // XP this individual has earned alongside the party
  generation: number;
  bornDate: string;
  alive: boolean;
  location: "party" | "box"; // active party (max 3) or storage box
}

/** An egg dropped by a defeated monster, waiting in the nest. */
export interface EggItem {
  id: string;
  speciesId: string; // rolled at drop time, hidden in UI until hatch if undiscovered
  droppedDate: string;
  source: "normal" | "boss" | "pity";
}

export const PARTY_MAX = 3;
export const EGG_DROP_RATE_NORMAL = 0.08;
export const EGG_DROP_RATE_BOSS = 0.25;
export const EGG_PITY_LIMIT = 30; // guaranteed egg after this many defeats without a drop

export function makeId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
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
  battleId: number; // changes each time a battle (re)starts
  lastDropRollKey: string | null; // monster whose egg drop was already rolled (reload-safe)
  formatStats: SessionFormatStats; // trắc nghiệm / tự luận counts this session
  requeued: string[]; // review words already sent to the back of the queue once
  bossIndex: number; // queue index of the Boss (fixed even if queue grows)
  // Learn-first flow (new words): card position + words marked seen, so a
  // reload mid-learn resumes exactly where Anh left off.
  learnIndex: number;
  learnSeen: string[];
  grammarDone: boolean; // today's grammar card completed (unlocks battle)
  grammarCorrect: boolean | null; // mini-check first-attempt result today
  learnReturn: "battle" | null; // re-opened learn pass from battle
  // New-word monsters have 2 HP, but the blocks are separated: the whole
  // trắc nghiệm block (hpStage 0) runs first, then the whole tự luận
  // block (hpStage 1) against the same weakened monsters.
  hpStage: number;
  combo: number; // consecutive correct answers (escalating attack FX)
  bossStage: number; // grammar final boss HP segment 0..2
  bossWrong: number; // wrong answers during the grammar boss
  grammarBossDone: boolean;
  theorySeen: boolean; // theory block has been shown at least once
  theoryOpen: boolean | null; // null = chưa từng bấm (mặc định mở ở câu
  // tự luận đầu tiên); sau đó nhớ đúng lựa chọn mở/thu gọn của Anh
}

/** Long-term grammar progress across the 90-lesson curriculum. */
export interface GrammarProgress {
  doneLessons: number[]; // lesson indices (0..89) completed at least once
  seen: number; // mini-checks attempted (first attempts)
  correct: number; // mini-checks correct on first attempt
}
export function emptyGrammarProgress(): GrammarProgress {
  return { doneLessons: [], seen: 0, correct: 0 };
}

export interface GameState {
  version: 2;
  pets: PetState[]; // party (max 3) + box, raised in parallel
  mainPetId: string; // battle-front pet, always a party member
  eggs: EggItem[]; // egg nest: dropped eggs not yet hatched
  incubatingEggId: string | null; // egg being warmed; hatches at next daily feeding
  pityCounter: number; // monsters defeated since the last egg drop (0..29)
  lastFedDate: string | null; // party shares one daily meal / hunger clock
  discoveredSpecies: string[]; // species ids seen across all lives (album)
  nextDay: number;
  lastSessionDay: number | null;
  learned: string[];
  stats: Record<string, WordStat>;
  totalXp: number;
  streak: number;
  lastCompletedDate: string | null;
  pendingMeal: boolean;
  grammar: GrammarProgress;
  session: SessionState;
  settings: { voiceURI: string | null; rate: number; sfxMuted: boolean };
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
    const previous = wordsOfDayNames(state.lastSessionDay);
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
    battleId: 0,
    lastDropRollKey: null,
    formatStats: emptyFormatStats(),
    requeued: [],
    bossIndex: -1,
    learnIndex: 0,
    learnSeen: [],
    grammarDone: false,
    grammarCorrect: null,
    learnReturn: null,
    hpStage: 0,
    combo: 0,
    bossStage: 0,
    bossWrong: 0,
    grammarBossDone: false,
    theorySeen: false,
    theoryOpen: null,
  };
}

export function partyPets(state: GameState): PetState[] {
  return state.pets.filter((p) => p.location === "party");
}
export function boxPets(state: GameState): PetState[] {
  return state.pets.filter((p) => p.location === "box");
}
export function mainPet(state: GameState): PetState {
  return (
    state.pets.find((p) => p.id === state.mainPetId) ??
    partyPets(state)[0] ??
    state.pets[0]!
  );
}
export function companionPets(state: GameState): PetState[] {
  const main = mainPet(state);
  return partyPets(state).filter((p) => p.id !== main.id && p.alive);
}

export function initialState(today: string): GameState {
  const species = rollSpecies();
  const starter: PetState = {
    id: makeId("pet"),
    name: "Mochi",
    speciesId: species.id,
    stage: 0,
    meals: 0,
    xp: 0,
    generation: 1,
    bornDate: today,
    alive: true,
    location: "party",
  };
  const base: Omit<GameState, "session"> = {
    version: 2,
    pets: [starter],
    mainPetId: starter.id,
    eggs: [],
    incubatingEggId: null,
    pityCounter: 0,
    lastFedDate: null,
    discoveredSpecies: [species.id],
    nextDay: 1,
    lastSessionDay: null,
    learned: [],
    stats: {},
    totalXp: 0,
    streak: 0,
    lastCompletedDate: null,
    pendingMeal: false,
    grammar: emptyGrammarProgress(),
    settings: { voiceURI: null, rate: 0.92, sfxMuted: false },
  };
  return { ...base, session: buildSession(base, today) };
}

/**
 * Normalize a v2 state: every pet/egg gets a valid species, the album covers
 * owned species, main pet is a living party member when one exists, party
 * size is capped (overflow goes to the box), and the incubating egg exists.
 * (v1 single-pet saves are converted in storage.ts before this runs.)
 */
export function migrateState(state: GameState): GameState {
  const validIds = new Set(SPECIES.map((s) => s.id));
  let pets = state.pets.map((pet) =>
    pet.speciesId && validIds.has(pet.speciesId)
      ? pet
      : { ...pet, speciesId: rollSpecies().id },
  );
  if (pets.length === 0) return state;
  // Cap the party at PARTY_MAX; extra party pets move to the box.
  let partyCount = 0;
  pets = pets.map((pet) => {
    if (pet.location !== "party") return pet;
    partyCount++;
    return partyCount > PARTY_MAX ? { ...pet, location: "box" as const } : pet;
  });
  if (!pets.some((pet) => pet.location === "party")) {
    pets = pets.map((pet, i) => (i === 0 ? { ...pet, location: "party" as const } : pet));
  }
  let mainPetId = state.mainPetId;
  const main = pets.find((pet) => pet.id === mainPetId);
  if (!main || main.location !== "party") {
    mainPetId = (pets.find((pet) => pet.location === "party") ?? pets[0]!).id;
  }
  const eggs = state.eggs.filter((egg) => validIds.has(egg.speciesId));
  const incubatingEggId =
    state.incubatingEggId && eggs.some((egg) => egg.id === state.incubatingEggId)
      ? state.incubatingEggId
      : null;
  const discovered = new Set(
    (Array.isArray(state.discoveredSpecies) ? state.discoveredSpecies : []).filter((id) =>
      validIds.has(id),
    ),
  );
  // Owned pets are discovered; unhatched dropped eggs stay secret until hatch.
  for (const pet of pets) discovered.add(pet.speciesId);
  return {
    ...state,
    pets,
    mainPetId,
    eggs,
    incubatingEggId,
    pityCounter: Math.min(Math.max(state.pityCounter || 0, 0), EGG_PITY_LIMIT - 1),
    discoveredSpecies: Array.from(discovered),
  };
}

/**
 * Roll the egg drop for one defeated monster. 8% normal / 25% boss, with a
 * pity guarantee on the 30th defeat without a drop. Species is rolled now
 * (existing rarity weights) so the persisted egg can never reroll on reload.
 */
export function rollEggDrop(
  state: GameState,
  isBoss: boolean,
  today: string,
  force?: "normal" | "boss" | "pity",
  rateOverride?: number,
): { egg: EggItem | null; pityCounter: number } {
  const defeatsSinceDrop = state.pityCounter + 1;
  const guaranteed = force === "pity" || defeatsSinceDrop >= EGG_PITY_LIMIT;
  const rate = rateOverride ?? (isBoss || force === "boss" ? EGG_DROP_RATE_BOSS : EGG_DROP_RATE_NORMAL);
  const dropped = force !== undefined || guaranteed || Math.random() < rate;
  if (!dropped) return { egg: null, pityCounter: defeatsSinceDrop };
  return {
    egg: {
      id: makeId("egg"),
      speciesId: rollSpecies().id,
      droppedDate: today,
      source: guaranteed && force !== "boss" && force !== "normal" ? "pity" : isBoss || force === "boss" ? "boss" : "normal",
    },
    pityCounter: 0,
  };
}

/**
 * Hatch the incubating egg (called when the party is fed). The new pet joins
 * the party if there is room, otherwise the box. Its species joins the album.
 */
export function hatchIncubatingEgg(
  state: GameState,
  today: string,
): { state: GameState; hatched: PetState | null } {
  const egg = state.eggs.find((e) => e.id === state.incubatingEggId);
  if (!egg) return { state, hatched: null };
  const species = SPECIES.find((s) => s.id === egg.speciesId) ?? SPECIES[0]!;
  const sameSpecies = state.pets.filter((p) => p.speciesId === species.id).length;
  const inParty = partyPets(state).length < PARTY_MAX;
  const hatched: PetState = {
    id: makeId("pet"),
    name: sameSpecies > 0 ? `${species.name} ${sameSpecies + 1}` : species.name,
    speciesId: species.id,
    stage: 1,
    meals: 1,
    xp: 0,
    generation: mainPet(state).generation,
    bornDate: today,
    alive: true,
    location: inParty ? "party" : "box",
  };
  return {
    hatched,
    state: {
      ...state,
      pets: [...state.pets, hatched],
      eggs: state.eggs.filter((e) => e.id !== egg.id),
      incubatingEggId: null,
      discoveredSpecies: state.discoveredSpecies.includes(species.id)
        ? state.discoveredSpecies
        : [...state.discoveredSpecies, species.id],
    },
  };
}

/** New starter egg after the party dies: fresh species (avoiding an immediate
 *  repeat of the old main). Box pets, nest eggs, album and vocabulary stay. */
export function newEggState(state: GameState, today: string): GameState {
  const oldMain = mainPet(state);
  const species = rollSpecies(oldMain.speciesId);
  const discovered = state.discoveredSpecies.includes(species.id)
    ? state.discoveredSpecies
    : [...state.discoveredSpecies, species.id];
  const starter: PetState = {
    id: makeId("pet"),
    name: oldMain.name,
    speciesId: species.id,
    stage: 0,
    meals: 0,
    xp: 0,
    generation: oldMain.generation + 1,
    bornDate: today,
    alive: true,
    location: "party",
  };
  return {
    ...state,
    discoveredSpecies: discovered,
    // Dead party members are gone; box pets rest safely and stay.
    pets: [...state.pets.filter((p) => p.location === "box"), starter],
    mainPetId: starter.id,
    lastFedDate: null,
    session: { ...state.session, phase: "home" },
  };
}

/** Roll the session over to today and apply the shared hunger/death rule:
 *  if the party goes >4 days without the daily meal, party pets die.
 *  Nest eggs, box pets, album and vocabulary progress are kept. */
export function ensureToday(state: GameState, today: string): GameState {
  let next = state;
  if (next.session.date !== today) {
    next = { ...next, session: buildSession(next, today) };
  }
  const main = mainPet(next);
  const lastFed = next.lastFedDate ?? main.bornDate;
  if (main.alive && daysBetween(lastFed, today) > 4) {
    next = {
      ...next,
      pets: next.pets.map((p) => (p.location === "party" ? { ...p, alive: false } : p)),
      pendingMeal: false,
    };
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
  const main = mainPet(state);
  if (!main.alive) {
    return { daysSinceFed: 99, daysLeft: 0, label: "Đội pet đã chết vì đói", mood: "dead" };
  }
  const lastFed = state.lastFedDate ?? main.bornDate;
  const days = Math.max(daysBetween(lastFed, today), 0);
  const labels = [
    "Cả đội no bụng, vui vẻ",
    "Cả đội hơi đói rồi",
    "Đói — học xong cho cả đội ăn nhé",
    "Rất đói!",
    "Nguy hiểm: hôm nay không ăn cả đội sẽ chết (trứng trong tổ và pet trong hộp vẫn an toàn)",
  ];
  return {
    daysSinceFed: days,
    daysLeft: Math.max(4 - days, 0),
    label: labels[Math.min(days, 4)] ?? "",
    mood: days >= 2 ? "hungry" : "idle",
  };
}

// --- Questions: trắc nghiệm (MC) + tự luận (free-response), ~50/50 ---
export type QuestionFormat = "mc" | "free";
export type QuestionType =
  // Trắc nghiệm
  | "meaning" // word -> choose meaning
  | "reverse" // meaning -> choose word
  | "fill" // blank in example -> choose word
  | "collocation" // complete the collocation -> choose word
  | "listenChoose" // hear word -> choose word
  | "grammarMc" // today's grammar lesson -> choose the correct form (Boss HP1)
  // Tự luận
  | "translate" // Vietnamese meaning -> type English word
  | "listenWrite" // hear word -> type it
  | "fillWrite" // blank in example -> type missing word
  | "collocationWrite" // blank in collocation -> type missing word
  | "grammarFill" // legacy: typed fill of the lesson exercise (no longer generated)
  | "grammarFree" // tự luận: blank is the GRAMMAR form, today's word is context
  | "grammarFix" // tự luận: error correction, type the corrected grammar form
  | "sentence"; // legacy write-your-own-sentence (no longer generated)

export interface Question {
  type: QuestionType;
  format: QuestionFormat;
  entry: WordEntry;
  options: string[]; // empty for tự luận
  answer: string;
  xp: number; // XP for a fully correct answer (boss pays more)
  isBoss: boolean;
  /** Grammar-forcing tự luận payload (grammarFree / grammarFix). */
  grammar?: GrammarFreeQuestion & { wrongSentence?: string };
}

export const MC_TYPES: QuestionType[] = ["meaning", "reverse", "fill", "collocation", "listenChoose"];
export const FREE_TYPES: QuestionType[] = ["translate", "listenWrite", "fillWrite", "collocationWrite", "grammarFill", "grammarFree", "grammarFix", "sentence"];

export function formatOfType(type: QuestionType): QuestionFormat {
  return FREE_TYPES.includes(type) ? "free" : "mc";
}

/**
 * Pick the question type for one monster. Sessions alternate trắc nghiệm /
 * tự luận roughly 50/50; the Boss (last monster) is always tự luận, first
 * as a write-a-sentence challenge. In review, words previously answered
 * wrong or hinted flip some would-be MC slots to tự luận. Retries
 * (attempt > 0) keep the format and rotate the type within it.
 */
export function questionTypeFor(
  _kind: "review" | "new",
  index: number,
  attempt: number,
  queueLength: number,
  stat?: WordStat,
  bossIndex?: number,
): QuestionType {
  const bossAt = bossIndex !== undefined && bossIndex >= 0 ? bossIndex : queueLength - 1;
  const isBoss = queueLength > 1 && index === bossAt;
  if (isBoss) {
    // Review Boss: error correction on today's grammar lesson; retries
    // alternate with a grammar-form fill so the revealed answer differs.
    return attempt % 2 === 0 ? "grammarFix" : "grammarFree";
  }
  // Review order: the whole trắc nghiệm block first, then the whole
  // tự luận block (weak words already sit later via requeue).
  const mcCount = Math.ceil(queueLength / 2);
  const free = index >= mcCount;
  void stat;
  const ordinal = free ? index - mcCount : index;
  if (free) {
    // Every review tự luận question forces today's grammar form; the
    // reviewed word is the sentence context, never the blank.
    return "grammarFree";
  }
  return MC_TYPES[(ordinal + attempt) % MC_TYPES.length] ?? "meaning";
}

/**
 * New-word battle: every monster has 2 HP.
 * HP1 (hpStage 0) = trắc nghiệm; HP2 (hpStage 1) = tự luận điền vào chỗ
 * trống trong một câu. The Boss differs: HP1 is a trắc nghiệm on today's
 * grammar lesson, HP2 is đặt câu tự luận. A wrong answer keeps the HP
 * segment and retries with a different variant (attempt rotates the type).
 */
export function newBattleQuestionType(
  isBoss: boolean,
  hpStage: number,
  index: number,
  attempt: number,
): QuestionType {
  void isBoss;
  if (hpStage === 0) {
    // Trắc nghiệm block: every monster's first HP, in sequence.
    return MC_TYPES[(index + attempt) % MC_TYPES.length] ?? "meaning";
  }
  // Tự luận block: the blank is the GRAMMAR form of today's lesson and
  // today's word is the sentence context; retries rotate the pattern
  // (different subject / time marker / answer).
  void index;
  void attempt;
  return "grammarFree";
}

/**
 * Grammar final boss: HP1 MC grammar, HP2 grammar-form fill (today's
 * word as context), HP3 error correction typed against accepted
 * variants. Retries rotate pattern / correction so a revealed answer
 * is never simply re-asked.
 */
export function grammarBossQuestionType(bossStage: number, attempt: number): QuestionType {
  if (bossStage === 0) return "grammarMc";
  if (bossStage === 1) return "grammarFree";
  return attempt % 2 === 0 ? "grammarFix" : "grammarFree";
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

export function makeQuestion(
  entry: WordEntry,
  type: QuestionType,
  pool: WordEntry[],
  isBoss = false,
  grammarLesson?: GrammarLesson | null,
  attempt = 0,
  seed = 0,
): Question {
  const format = formatOfType(type);
  const xp =
    type === "grammarMc"
      ? 10
      : type === "grammarFill"
        ? 14
        : (type === "sentence" ? 16 : format === "free" ? 12 : 10) + (isBoss ? 6 : 0);
  if (type === "grammarMc" && grammarLesson) {
    // Retry variant: the lesson's fill-blank exercise as a choice question,
    // so a wrong first try never just repeats the revealed answer.
    if (attempt > 0) {
      const wrongOptions = grammarLesson.mc.options
        .filter((o) => o !== grammarLesson.mc.answer && o !== grammarLesson.fill.answer)
        .slice(0, 3);
      return {
        type, format, entry,
        options: shuffle([grammarLesson.fill.answer, ...wrongOptions]),
        answer: grammarLesson.fill.answer, xp, isBoss,
      };
    }
    return {
      type, format, entry,
      options: shuffle(grammarLesson.mc.options),
      answer: grammarLesson.mc.answer, xp, isBoss,
    };
  }
  if (type === "grammarFill" && grammarLesson) {
    return { type, format, entry, options: [], answer: grammarLesson.fill.answer, xp, isBoss };
  }
  if ((type === "grammarFree" || type === "grammarFix") && grammarLesson) {
    const grammar =
      type === "grammarFix"
        ? grammarFixQuestion(grammarLesson, entry.word)
        : grammarFreeQuestion(grammarLesson, entry.word, seed + attempt * 7);
    return {
      type, format, entry, options: [],
      answer: grammar.answer,
      xp: type === "grammarFix" ? 16 + (isBoss ? 6 : 0) : xp,
      isBoss, grammar,
    };
  }
  if (format === "free") {
    return { type, format, entry, options: [], answer: entry.word, xp, isBoss };
  }
  const picks = distractors(entry, pool, 3);
  if (type === "meaning") {
    return {
      type, format, entry,
      options: shuffle([entry.meaning, ...picks.map((p) => p.meaning)]),
      answer: entry.meaning, xp, isBoss,
    };
  }
  return {
    type, format, entry,
    options: shuffle([entry.word, ...picks.map((p) => p.word)]),
    answer: entry.word, xp, isBoss,
  };
}

// --- Tự luận grading (transparent local rules, no fake AI grammar check) ---
export function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Common inflections accepted as the target word (supports, increased…). */
export function wordVariants(word: string): string[] {
  const w = word.toLowerCase();
  const variants = new Set<string>([w, `${w}s`, `${w}es`, `${w}ed`, `${w}ing`, `${w}d`]);
  if (w.endsWith("e")) {
    variants.add(`${w.slice(0, -1)}ing`);
    variants.add(`${w.slice(0, -1)}ed`);
  }
  if (w.endsWith("y") && !/[aeiou]y$/.test(w)) {
    variants.add(`${w.slice(0, -1)}ies`);
    variants.add(`${w.slice(0, -1)}ied`);
  }
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(w)) {
    const doubled = w + w[w.length - 1];
    variants.add(`${doubled}ed`);
    variants.add(`${doubled}ing`);
  }
  return Array.from(variants);
}

function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  let prev = Array.from({ length: cols }, (_, j) => j);
  for (let i = 1; i < rows; i++) {
    const curr = [i];
    for (let j = 1; j < cols; j++) {
      curr[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (curr[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = curr;
  }
  return prev[cols - 1] ?? 99;
}

export type WordGrade = "correct" | "near" | "wrong";

/** Grade a typed word: exact/inflected = correct; one typo (same first
 *  letter) = "gần đúng" — no heart loss, reduced XP, spelling shown. */
export function gradeWordAnswer(input: string, entry: WordEntry): WordGrade {
  const typed = normalizeAnswer(input).replace(/[\s-]/g, "");
  if (!typed) return "wrong";
  const variants = wordVariants(entry.word).map((v) => v.replace(/[\s-]/g, ""));
  if (variants.includes(typed)) return "correct";
  const near = variants.some(
    (v) => typed.length >= 3 && typed[0] === v[0] && editDistance(typed, v) === 1,
  );
  return near ? "near" : "wrong";
}

/** The exact accepted form the player typed (e.g. "supports" for support),
 *  so fill-blank feedback can explain the inflection grammar required. */
export function matchedVariant(input: string, entry: WordEntry): string | null {
  const typed = normalizeAnswer(input).replace(/[\s-]/g, "");
  if (!typed) return null;
  for (const variant of wordVariants(entry.word)) {
    if (variant.replace(/[\s-]/g, "") === typed) return variant;
  }
  return null;
}

export interface SentenceGrade {
  ok: boolean;
  /** Hard problems (sentence rejected) in Vietnamese. */
  problems: string[];
  /** Soft notes (accepted, but worth fixing): capital / punctuation. */
  notes: string[];
  wordCount: number;
}

/**
 * Grade a write-your-own-sentence answer with explicit rules only:
 * at least 5 words, contains the target word (or an inflection), and is
 * not the model example copied back. Capital letter and final
 * punctuation are soft notes, not failures.
 */
export function gradeSentence(input: string, entry: WordEntry): SentenceGrade {
  const trimmed = input.trim();
  const tokens = normalizeAnswer(trimmed).split(" ").filter(Boolean);
  const problems: string[] = [];
  const notes: string[] = [];
  if (tokens.length < 5) {
    problems.push(`Câu quá ngắn (${tokens.length}/5 từ tối thiểu) — viết dài hơn một chút nhé.`);
  }
  const variants = new Set(wordVariants(entry.word));
  if (!tokens.some((t) => variants.has(t))) {
    problems.push(`Câu chưa chứa từ đích “${entry.word}”.`);
  }
  const normalizedInput = normalizeAnswer(trimmed);
  const normalizedExample = normalizeAnswer(entry.example);
  if (normalizedInput === normalizedExample || normalizedInput.includes(normalizedExample)) {
    problems.push("Câu này trùng với câu mẫu — Anh tự đặt một câu khác nhé.");
  }
  if (trimmed && !/^[A-Z]/.test(trimmed)) {
    notes.push("Nhớ viết hoa chữ cái đầu câu.");
  }
  if (trimmed && !/[.!?]$/.test(trimmed)) {
    notes.push("Nhớ thêm dấu chấm cuối câu.");
  }
  return { ok: problems.length === 0, problems, notes, wordCount: tokens.length };
}

export function entryOf(word: string): WordEntry {
  const entry = wordByName(word);
  if (!entry) throw new Error(`Unknown word in saved state: ${word}`);
  return entry;
}
