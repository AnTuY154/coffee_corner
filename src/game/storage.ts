// Local-only persistence. This game has NO database and makes NO server
// calls for progress: the whole game state (pet species, album, XP, learned
// words, hunger, streak, voice settings) lives in the browser's
// localStorage on this device, under one versioned key. The only other key
// caches dictionary-audio URL choices. Export/import JSON in Settings is
// the way to move progress to another device or browser.

import { WORD_NAMES } from "./words";
import {
  emptyFormatStats,
  emptyGrammarProgress,
  ensureToday,
  initialState,
  migrateState,
  type EggItem,
  type GameState,
  type PetState,
  type Phase,
} from "./state";
import { SPECIES } from "./species";

export const STORAGE_KEY = "wordquest-pet:v1";
// v2: human recordings from Free Dictionary API + Wiktionary/Commons.
// The v1 cache stored null for words the old single source missed
// (deploy, server…), which forced the robotic device voice — those
// nulls must not carry over, so the key changed.
export const AUDIO_STORAGE_KEY = "wordquest-pet:audio:v2";
export const AUDIO_V1_STORAGE_KEY = "wordquest-pet:audio:v1";
// Keys used by the previous build (which also mirrored state to a server
// DB). Read once for migration, then removed; never written again.
export const LEGACY_STORAGE_KEY = "pet-vocab-game-state-v1";
export const LEGACY_AUDIO_STORAGE_KEY = "pet-vocab-audio-cache-v1";

const SCHEMA_VERSION = 2; // v1 = single pet; v2 = party + egg nest (v1 still readable)
const APP_ID = "wordquest-pet";

interface BackupEnvelope {
  app: typeof APP_ID;
  schemaVersion: number;
  savedAt: string;
  state: GameState;
}

export interface LoadResult {
  state: GameState;
  /** Vietnamese notice to show once (migration, corruption, …). */
  notice: string | null;
  /**
   * True when existing saved data could not be read (corrupted or from a
   * newer schema). Saving stays blocked so the unreadable data is not
   * overwritten until the player resets or imports a backup in Settings.
   */
  blocked: boolean;
  migratedFromLegacy: boolean;
}

export type SaveResult = { ok: true } | { ok: false; message: string };

const SAVE_ERROR_MESSAGE =
  "Không lưu được tiến độ trên máy này — bộ nhớ trình duyệt có thể đã đầy hoặc đang chặn lưu trữ (chế độ riêng tư). Hãy xuất file sao lưu trong Cài đặt để không mất tiến độ.";

// ---------- validation ----------
const KNOWN_WORDS = new Set(WORD_NAMES);
const PHASES: Phase[] = [
  "home",
  "review",
  "reviewDefeat",
  "relearn",
  "newLearn",
  "newMc",
  "newTransition",
  "newFree",
  "grammarSynthesis",
  "grammarBoss",
  "newDefeat",
  "complete",
];
// Older saves used "newIntro" (one monster intro at a time); it maps onto
// the learn pass so a mid-session save resumes learning, not battling.
// Legacy phases from the previous order (grammar card before battle,
// interleaved 2-HP monsters). "grammar" meant learn was done and battle
// had not started -> start the trắc nghiệm block. "newBattle" maps by
// hpStage below. Both names stay readable so mid-session saves resume.
const LEGACY_PHASES: Record<string, Phase> = {
  newIntro: "newLearn",
  grammar: "newMc",
  newBattle: "newMc",
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isNonNegInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}
function isDateOrNull(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && DATE_RE.test(value));
}
function isWordList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((w) => typeof w === "string" && KNOWN_WORDS.has(w))
  );
}

const KNOWN_SPECIES = new Set(SPECIES.map((sp) => sp.id));

function validatePet(value: unknown): PetState | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    value.id.length === 0 ||
    typeof value.name !== "string" ||
    value.name.trim().length === 0 ||
    !isNonNegInt(value.stage) ||
    value.stage > 4 ||
    !isNonNegInt(value.meals) ||
    !isNonNegInt(value.generation) ||
    value.generation < 1 ||
    typeof value.bornDate !== "string" ||
    !DATE_RE.test(value.bornDate) ||
    typeof value.alive !== "boolean" ||
    (value.location !== "party" && value.location !== "box")
  ) {
    return null;
  }
  return {
    id: value.id.slice(0, 80),
    name: value.name.slice(0, 24),
    speciesId: typeof value.speciesId === "string" ? value.speciesId : "",
    stage: value.stage,
    meals: value.meals,
    xp:
      typeof value.xp === "number" && Number.isFinite(value.xp) && value.xp >= 0
        ? value.xp
        : 0,
    generation: value.generation,
    bornDate: value.bornDate,
    alive: value.alive,
    location: value.location,
  };
}

function validateEgg(value: unknown): EggItem | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    value.id.length === 0 ||
    typeof value.speciesId !== "string" ||
    !KNOWN_SPECIES.has(value.speciesId) ||
    typeof value.droppedDate !== "string" ||
    !DATE_RE.test(value.droppedDate) ||
    (value.source !== "normal" && value.source !== "boss" && value.source !== "pity")
  ) {
    return null;
  }
  return {
    id: value.id.slice(0, 80),
    speciesId: value.speciesId,
    droppedDate: value.droppedDate,
    source: value.source,
  };
}

function parseGrammarProgress(value: unknown): GameState["grammar"] {
  const empty = emptyGrammarProgress();
  if (!isRecord(value)) return empty;
  const doneLessons = Array.isArray(value.doneLessons)
    ? Array.from(
        new Set(
          value.doneLessons.filter(
            (n): n is number => isNonNegInt(n) && n < 90,
          ),
        ),
      )
    : [];
  return {
    doneLessons,
    seen: isNonNegInt(value.seen) ? value.seen : 0,
    correct: isNonNegInt(value.correct) ? value.correct : 0,
  };
}

function parseFormatStats(value: unknown): GameState["session"]["formatStats"] {
  const empty = emptyFormatStats();
  if (!isRecord(value)) return empty;
  const count = (v: unknown) =>
    isRecord(v)
      ? {
          seen: isNonNegInt(v.seen) ? v.seen : 0,
          correct: isNonNegInt(v.correct) ? v.correct : 0,
        }
      : { seen: 0, correct: 0 };
  return { mc: count(value.mc), free: count(value.free) };
}

/**
 * Validate an unknown value as a GameState and rebuild a clean copy with
 * only known fields. Accepts v2 (party + egg nest) and v1 (single pet,
 * converted to a one-pet party keeping species/stage/meals and seeding the
 * pet's XP from total XP). Lenient about speciesId / discoveredSpecies so
 * saves from before species existed still migrate. Returns null when the
 * shape is not a usable game state.
 */
function validateGameState(value: unknown): GameState | null {
  if (!isRecord(value) || (value.version !== 1 && value.version !== 2)) return null;
  const session = value.session;
  const settings = value.settings;
  if (!isRecord(session) || !isRecord(settings)) return null;

  // --- pets / eggs / party fields (v2 native, v1 converted) ---
  let pets: PetState[];
  let mainPetId: string;
  let eggs: EggItem[] = [];
  let incubatingEggId: string | null = null;
  let pityCounter = 0;
  let lastFedDate: string | null = null;
  if (value.version === 2) {
    if (!Array.isArray(value.pets) || value.pets.length === 0) return null;
    const parsedPets = value.pets.map(validatePet);
    if (parsedPets.some((pet) => pet === null)) return null;
    pets = parsedPets as PetState[];
    if (new Set(pets.map((pet) => pet.id)).size !== pets.length) return null;
    if (!pets.some((pet) => pet.location === "party")) return null;
    if (typeof value.mainPetId !== "string") return null;
    mainPetId = value.mainPetId;
    if (!Array.isArray(value.eggs)) return null;
    const parsedEggs = value.eggs.map(validateEgg);
    if (parsedEggs.some((egg) => egg === null)) return null;
    eggs = parsedEggs as EggItem[];
    if (new Set(eggs.map((egg) => egg.id)).size !== eggs.length) return null;
    if (
      !(
        value.incubatingEggId === null ||
        (typeof value.incubatingEggId === "string" &&
          eggs.some((egg) => egg.id === value.incubatingEggId))
      )
    ) {
      return null;
    }
    incubatingEggId = value.incubatingEggId as string | null;
    if (!isNonNegInt(value.pityCounter) || value.pityCounter > 29) return null;
    pityCounter = value.pityCounter;
    if (!isDateOrNull(value.lastFedDate)) return null;
    lastFedDate = value.lastFedDate;
  } else {
    const pet = value.pet;
    if (!isRecord(pet)) return null;
    if (
      typeof pet.name !== "string" ||
      pet.name.trim().length === 0 ||
      !isNonNegInt(pet.stage) ||
      pet.stage > 4 ||
      !isNonNegInt(pet.meals) ||
      !isNonNegInt(pet.generation) ||
      pet.generation < 1 ||
      typeof pet.bornDate !== "string" ||
      !DATE_RE.test(pet.bornDate) ||
      !isDateOrNull(pet.lastFedDate) ||
      typeof pet.alive !== "boolean"
    ) {
      return null;
    }
    const converted: PetState = {
      id: "pet-migrated-main",
      name: pet.name.slice(0, 24),
      speciesId: typeof pet.speciesId === "string" ? pet.speciesId : "",
      stage: pet.stage,
      meals: pet.meals,
      xp:
        typeof value.totalXp === "number" && Number.isFinite(value.totalXp) && value.totalXp >= 0
          ? value.totalXp
          : 0,
      generation: pet.generation,
      bornDate: pet.bornDate,
      alive: pet.alive,
      location: "party",
    };
    pets = [converted];
    mainPetId = converted.id;
    lastFedDate = pet.lastFedDate;
  }

  if (
    typeof session.date !== "string" ||
    !DATE_RE.test(session.date) ||
    !isWordList(session.reviewWords) ||
    !(session.newDay === null || (isNonNegInt(session.newDay) && session.newDay >= 1)) ||
    typeof session.reviewDone !== "boolean" ||
    typeof session.newDone !== "boolean" ||
    typeof session.phase !== "string" ||
    (!PHASES.includes(session.phase as Phase) && !(session.phase in LEGACY_PHASES)) ||
    !isWordList(session.queue) ||
    !isNonNegInt(session.index) ||
    !isNonNegInt(session.hearts) ||
    session.hearts > 5 ||
    !isWordList(session.missed) ||
    typeof session.sessionXp !== "number" ||
    !Number.isFinite(session.sessionXp) ||
    session.sessionXp < 0 ||
    !isNonNegInt(session.attempt) ||
    !isNonNegInt(session.relearnIndex) ||
    (session.relearnReturn !== "review" && session.relearnReturn !== "new")
  ) {
    return null;
  }
  if (
    !(settings.voiceURI === null ||
      settings.voiceURI === undefined ||
      typeof settings.voiceURI === "string") ||
    typeof settings.rate !== "number" ||
    !Number.isFinite(settings.rate) ||
    settings.rate < 0.5 ||
    settings.rate > 1.5
  ) {
    return null;
  }
  if (
    !isNonNegInt(value.nextDay) ||
    value.nextDay < 1 ||
    !(value.lastSessionDay === null ||
      (isNonNegInt(value.lastSessionDay) && value.lastSessionDay >= 1)) ||
    !isWordList(value.learned) ||
    typeof value.totalXp !== "number" ||
    !Number.isFinite(value.totalXp) ||
    value.totalXp < 0 ||
    !isNonNegInt(value.streak) ||
    !isDateOrNull(value.lastCompletedDate) ||
    typeof value.pendingMeal !== "boolean" ||
    !isRecord(value.stats)
  ) {
    return null;
  }

  const stats: GameState["stats"] = {};
  for (const [word, stat] of Object.entries(value.stats)) {
    if (!KNOWN_WORDS.has(word) || !isRecord(stat)) continue;
    if (
      isNonNegInt(stat.seen) &&
      isNonNegInt(stat.correct) &&
      isNonNegInt(stat.wrong) &&
      isDateOrNull(stat.lastSeen)
    ) {
      const num = (v: unknown) => (isNonNegInt(v) ? v : 0);
      stats[word] = {
        seen: stat.seen,
        correct: stat.correct,
        wrong: stat.wrong,
        lastSeen: stat.lastSeen,
        mcSeen: num(stat.mcSeen),
        mcCorrect: num(stat.mcCorrect),
        freeSeen: num(stat.freeSeen),
        freeCorrect: num(stat.freeCorrect),
        hints: num(stat.hints),
      };
    }
  }

  const discovered = Array.isArray(value.discoveredSpecies)
    ? value.discoveredSpecies.filter((id): id is string => typeof id === "string")
    : [];

  return {
    version: 2,
    pets,
    mainPetId,
    eggs,
    incubatingEggId,
    pityCounter,
    lastFedDate,
    discoveredSpecies: discovered,
    nextDay: value.nextDay,
    lastSessionDay: value.lastSessionDay,
    learned: Array.from(new Set(value.learned)),
    stats,
    totalXp: value.totalXp,
    streak: value.streak,
    lastCompletedDate: value.lastCompletedDate,
    pendingMeal: value.pendingMeal,
    grammar: parseGrammarProgress(value.grammar),
    session: {
      date: session.date,
      reviewWords: session.reviewWords,
      newDay: session.newDay,
      reviewDone: session.reviewDone,
      newDone: session.newDone,
      phase:
        session.phase === "newBattle"
          ? session.hpStage === 1
            ? "newFree"
            : "newMc"
          : (LEGACY_PHASES[session.phase as string] ?? (session.phase as Phase)),
      queue: session.queue,
      index: session.index,
      hearts: session.hearts,
      missed: session.missed,
      sessionXp: session.sessionXp,
      attempt: session.attempt,
      relearnIndex: session.relearnIndex,
      relearnReturn: session.relearnReturn,
      battleId: isNonNegInt(session.battleId) ? session.battleId : 0,
      lastDropRollKey:
        typeof session.lastDropRollKey === "string" ? session.lastDropRollKey : null,
      formatStats: parseFormatStats(session.formatStats),
      requeued: isWordList(session.requeued) ? session.requeued : [],
      bossIndex: isNonNegInt(session.bossIndex) ? session.bossIndex : -1,
      // Learn-first flow fields; older saves default to a fresh learn pass.
      // A legacy "newIntro" save resumes the learn pass at its old index.
      learnIndex: isNonNegInt(session.learnIndex)
        ? Math.min(session.learnIndex, 9)
        : session.phase === "newIntro" && isNonNegInt(session.index)
          ? Math.min(session.index, 9)
          : 0,
      learnSeen: isWordList(session.learnSeen) ? session.learnSeen : [],
      grammarDone: session.grammarDone === true,
      grammarCorrect:
        session.grammarCorrect === true || session.grammarCorrect === false
          ? session.grammarCorrect
          : null,
      learnReturn: session.learnReturn === "battle" ? "battle" : null,
      hpStage: session.hpStage === 1 ? 1 : 0,
      combo: isNonNegInt(session.combo) ? Math.min(session.combo, 99) : 0,
      bossStage:
        session.bossStage === 1 || session.bossStage === 2 ? session.bossStage : 0,
      bossWrong: isNonNegInt(session.bossWrong) ? session.bossWrong : 0,
      grammarBossDone: session.grammarBossDone === true,
      theorySeen: session.theorySeen === true,
      theoryOpen:
        session.theoryOpen === true || session.theoryOpen === false
          ? session.theoryOpen
          : null,
    },
    settings: {
      voiceURI: typeof settings.voiceURI === "string" ? settings.voiceURI : null,
      rate: settings.rate,
      sfxMuted: settings.sfxMuted === true,
    },
  };
}

type ParseResult =
  | { kind: "ok"; state: GameState; savedAt: string | null }
  | { kind: "corrupt" | "mismatch" | "invalid"; message: string };

/** Parse stored/backup JSON: either our envelope or a raw legacy state. */
function parseStoredJson(raw: string): ParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: "corrupt", message: "Dữ liệu không phải JSON hợp lệ." };
  }
  if (isRecord(parsed) && ("state" in parsed || "schemaVersion" in parsed || "app" in parsed)) {
    if (parsed.app !== undefined && parsed.app !== APP_ID) {
      return { kind: "invalid", message: "File này không phải bản sao lưu của game nuôi pet." };
    }
    if (parsed.schemaVersion !== 1 && parsed.schemaVersion !== SCHEMA_VERSION) {
      return {
        kind: "mismatch",
        message: `Bản sao lưu dùng phiên bản dữ liệu ${String(parsed.schemaVersion)}, game này chỉ đọc được phiên bản 1–${SCHEMA_VERSION}.`,
      };
    }
    const state = validateGameState(parsed.state);
    if (!state) return { kind: "invalid", message: "Nội dung tiến độ trong file không hợp lệ." };
    return {
      kind: "ok",
      state,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : null,
    };
  }
  const state = validateGameState(parsed);
  if (!state) return { kind: "invalid", message: "Nội dung tiến độ không hợp lệ." };
  return { kind: "ok", state, savedAt: null };
}

function prepare(state: GameState, today: string): GameState {
  return ensureToday(migrateState(state), today);
}

// ---------- load / save / clear ----------
export function loadGameState(today: string): LoadResult {
  let raw: string | null = null;
  let legacyRaw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return {
      state: initialState(today),
      notice:
        "Trình duyệt đang chặn đọc bộ nhớ local, nên game chưa khôi phục được tiến độ cũ. Tiến độ chơi trong phiên này có thể không được lưu.",
      blocked: false,
      migratedFromLegacy: false,
    };
  }

  if (raw !== null) {
    const parsed = parseStoredJson(raw);
    if (parsed.kind === "ok") {
      return { state: prepare(parsed.state, today), notice: null, blocked: false, migratedFromLegacy: false };
    }
    return {
      state: initialState(today),
      notice: `Dữ liệu lưu trên máy này không đọc được (${parsed.message}) Game tạm bắt đầu mới và chưa ghi đè dữ liệu cũ — vào Cài đặt để nhập bản sao lưu hoặc xóa tiến độ local rồi chơi lại.`,
      blocked: true,
      migratedFromLegacy: false,
    };
  }

  if (legacyRaw !== null) {
    const parsed = parseStoredJson(legacyRaw);
    if (parsed.kind === "ok") {
      const state = prepare(parsed.state, today);
      // Move the old local mirror to the new key, then drop the old key.
      const saved = saveGameState(state);
      if (saved.ok) {
        try {
          localStorage.removeItem(LEGACY_STORAGE_KEY);
        } catch {
          // harmless if the old key lingers; the new key wins on load
        }
      }
      return {
        state,
        notice:
          "Đã chuyển tiến độ cũ sang bộ nhớ local của trình duyệt này. Từ giờ game không dùng máy chủ hay database — dữ liệu chỉ nằm trên máy này.",
        blocked: false,
        migratedFromLegacy: true,
      };
    }
    return {
      state: initialState(today),
      notice: `Tiến độ cũ trên máy này không đọc được (${parsed.message}) Game tạm bắt đầu mới và chưa ghi đè dữ liệu cũ — vào Cài đặt để nhập bản sao lưu hoặc xóa tiến độ local rồi chơi lại.`,
      blocked: true,
      migratedFromLegacy: false,
    };
  }

  // No local data at all. Any progress that only ever existed on the old
  // server DB is intentionally not read back; the player starts fresh.
  return { state: initialState(today), notice: null, blocked: false, migratedFromLegacy: false };
}

export function saveGameState(state: GameState): SaveResult {
  const envelope: BackupEnvelope = {
    app: APP_ID,
    schemaVersion: SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    state,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
    return { ok: true };
  } catch {
    return { ok: false, message: SAVE_ERROR_MESSAGE };
  }
}

/** Remove every local key this game owns (progress + audio cache + legacy). */
export function clearLocalGameData(): SaveResult {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(AUDIO_STORAGE_KEY);
    localStorage.removeItem(AUDIO_V1_STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.removeItem(LEGACY_AUDIO_STORAGE_KEY);
    return { ok: true };
  } catch {
    return { ok: false, message: SAVE_ERROR_MESSAGE };
  }
}

// ---------- export / import ----------
export function serializeBackup(state: GameState): string {
  const envelope: BackupEnvelope = {
    app: APP_ID,
    schemaVersion: SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    state,
  };
  return JSON.stringify(envelope, null, 2);
}

export type ImportResult =
  | { ok: true; state: GameState; savedAt: string | null }
  | { ok: false; message: string };

export function parseBackup(text: string, today: string): ImportResult {
  if (!text.trim()) return { ok: false, message: "Chưa có nội dung sao lưu nào để nhập." };
  const parsed = parseStoredJson(text);
  if (parsed.kind !== "ok") {
    return { ok: false, message: `Không nhập được bản sao lưu: ${parsed.message}` };
  }
  return { ok: true, state: prepare(parsed.state, today), savedAt: parsed.savedAt };
}
