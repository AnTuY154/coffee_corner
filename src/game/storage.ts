// Local-only persistence. This game has NO database and makes NO server
// calls for progress: the whole game state (pet species, album, XP, learned
// words, hunger, streak, voice settings) lives in the browser's
// localStorage on this device, under one versioned key. The only other key
// caches dictionary-audio URL choices. Export/import JSON in Settings is
// the way to move progress to another device or browser.

import { WORDS } from "./words";
import {
  ensureToday,
  initialState,
  migrateState,
  type GameState,
  type Phase,
} from "./state";

export const STORAGE_KEY = "wordquest-pet:v1";
export const AUDIO_STORAGE_KEY = "wordquest-pet:audio:v1";
// Keys used by the previous build (which also mirrored state to a server
// DB). Read once for migration, then removed; never written again.
export const LEGACY_STORAGE_KEY = "pet-vocab-game-state-v1";
export const LEGACY_AUDIO_STORAGE_KEY = "pet-vocab-audio-cache-v1";

const SCHEMA_VERSION = 1;
const APP_ID = "wordquest-pet";

interface BackupEnvelope {
  app: typeof APP_ID;
  schemaVersion: typeof SCHEMA_VERSION;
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
const KNOWN_WORDS = new Set(WORDS.map((w) => w.word));
const PHASES: Phase[] = [
  "home",
  "review",
  "reviewDefeat",
  "relearn",
  "newIntro",
  "newBattle",
  "newDefeat",
  "complete",
];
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

/**
 * Validate an unknown value as a GameState and rebuild a clean copy with
 * only known fields. Lenient about pet.speciesId / discoveredSpecies so
 * saves from before species existed still migrate (migrateState assigns a
 * species once). Returns null when the shape is not a usable game state.
 */
function validateGameState(value: unknown): GameState | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const pet = value.pet;
  const session = value.session;
  const settings = value.settings;
  if (!isRecord(pet) || !isRecord(session) || !isRecord(settings)) return null;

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
  if (
    typeof session.date !== "string" ||
    !DATE_RE.test(session.date) ||
    !isWordList(session.reviewWords) ||
    !(session.newDay === null || (isNonNegInt(session.newDay) && session.newDay >= 1)) ||
    typeof session.reviewDone !== "boolean" ||
    typeof session.newDone !== "boolean" ||
    typeof session.phase !== "string" ||
    !PHASES.includes(session.phase as Phase) ||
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
      stats[word] = {
        seen: stat.seen,
        correct: stat.correct,
        wrong: stat.wrong,
        lastSeen: stat.lastSeen,
      };
    }
  }

  const discovered = Array.isArray(value.discoveredSpecies)
    ? value.discoveredSpecies.filter((id): id is string => typeof id === "string")
    : [];

  return {
    version: 1,
    pet: {
      name: pet.name.slice(0, 20),
      speciesId: typeof pet.speciesId === "string" ? pet.speciesId : "",
      stage: pet.stage,
      meals: pet.meals,
      generation: pet.generation,
      bornDate: pet.bornDate,
      lastFedDate: pet.lastFedDate,
      alive: pet.alive,
    },
    discoveredSpecies: discovered,
    nextDay: value.nextDay,
    lastSessionDay: value.lastSessionDay,
    learned: Array.from(new Set(value.learned)),
    stats,
    totalXp: value.totalXp,
    streak: value.streak,
    lastCompletedDate: value.lastCompletedDate,
    pendingMeal: value.pendingMeal,
    session: {
      date: session.date,
      reviewWords: session.reviewWords,
      newDay: session.newDay,
      reviewDone: session.reviewDone,
      newDone: session.newDone,
      phase: session.phase as Phase,
      queue: session.queue,
      index: session.index,
      hearts: session.hearts,
      missed: session.missed,
      sessionXp: session.sessionXp,
      attempt: session.attempt,
      relearnIndex: session.relearnIndex,
      relearnReturn: session.relearnReturn,
    },
    settings: {
      voiceURI: typeof settings.voiceURI === "string" ? settings.voiceURI : null,
      rate: settings.rate,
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
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      return {
        kind: "mismatch",
        message: `Bản sao lưu dùng phiên bản dữ liệu ${String(parsed.schemaVersion)}, game này chỉ đọc được phiên bản ${SCHEMA_VERSION}.`,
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
