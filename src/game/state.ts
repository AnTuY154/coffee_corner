import { TOTAL_DAYS, wordByName, wordsOfDayNames, type WordEntry } from "./words";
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
    settings: { voiceURI: null, rate: 0.95 },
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
): { egg: EggItem | null; pityCounter: number } {
  const defeatsSinceDrop = state.pityCounter + 1;
  const guaranteed = force === "pity" || defeatsSinceDrop >= EGG_PITY_LIMIT;
  const rate = isBoss || force === "boss" ? EGG_DROP_RATE_BOSS : EGG_DROP_RATE_NORMAL;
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
  const fullPool = pool;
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
