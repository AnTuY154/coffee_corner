// Pronunciation: HUMAN recordings first, device voice only as last resort.
//
// Why this changed (user complaint, twice: "voice vẫn AI quá"): the old
// build used a single source (Free Dictionary API). Measured 2026-12-30
// on a 120-word sample of this dataset (60 general + 60 IT), that source
// has a recording for only 70% of words — 80% general, 60% IT — and it
// misses day-1 words like "deploy" and "server", so the robotic device
// TTS was heard constantly. Adding Wiktionary / Wikimedia Commons
// pronunciation files as a second human source raises coverage to 95%
// on the same sample (general 98%, IT 92%). Remaining words (mostly IT
// coinages like "flexbox") fall back to the best-ranked device voice.
//
// No commercial dictionary audio (Cambridge/Oxford) is used. Resolved
// URLs are cached per word in localStorage; in the standalone PWA the
// service worker also runtime-caches the audio files themselves.

import { AUDIO_STORAGE_KEY, AUDIO_V1_STORAGE_KEY, LEGACY_AUDIO_STORAGE_KEY } from "./storage";

export type RecordingSource = "dictionary" | "wiktionary";
export interface Recording {
  url: string;
  source: RecordingSource;
}
type AudioCache = Record<string, Recording | null>;

function parseCache(raw: string | null): AudioCache | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const cache: AudioCache = {};
    for (const [word, value] of Object.entries(parsed)) {
      if (value === null) cache[word] = null;
      else if (typeof value === "string") cache[word] = { url: value, source: "dictionary" };
      else if (
        typeof value === "object" &&
        typeof (value as Recording).url === "string" &&
        ((value as Recording).source === "dictionary" ||
          (value as Recording).source === "wiktionary")
      ) {
        cache[word] = value as Recording;
      }
    }
    return cache;
  } catch {
    return null;
  }
}

function readCache(): AudioCache {
  try {
    const current = parseCache(localStorage.getItem(AUDIO_STORAGE_KEY));
    if (current) return current;
    // Migrate only POSITIVE hits from older caches. Their nulls mean
    // "the old single source had nothing" — with Wiktionary added those
    // words usually DO have a human recording, so nulls are dropped.
    const migrated: AudioCache = {};
    for (const key of [AUDIO_V1_STORAGE_KEY, LEGACY_AUDIO_STORAGE_KEY]) {
      const old = parseCache(localStorage.getItem(key));
      if (old) {
        for (const [word, rec] of Object.entries(old)) {
          if (rec) migrated[word] = rec;
        }
      }
    }
    if (Object.keys(migrated).length > 0) writeCache(migrated);
    return migrated;
  } catch {
    // storage blocked: pronunciation still works uncached
  }
  return {};
}

function writeCache(cache: AudioCache) {
  try {
    localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // storage full/blocked: pronunciation still works uncached
  }
}

// --- Source 1: Free Dictionary API (prefer US, then UK) ---
async function fromDictionary(word: string): Promise<Recording | null> {
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ phonetics?: Array<{ audio?: string }> }>;
    const audios = data
      .flatMap((entry) => entry.phonetics ?? [])
      .map((p) => p.audio ?? "")
      .filter((a) => a.length > 0);
    const url =
      audios.find((a) => a.endsWith("-us.mp3")) ??
      audios.find((a) => a.endsWith("-uk.mp3")) ??
      audios[0];
    return url ? { url, source: "dictionary" } : null;
  } catch {
    return null;
  }
}

// --- Source 2: Wiktionary / Wikimedia Commons human recordings ---
// File titles look like "File:En-us-deploy.oga", "File:En-uk-cache.ogg"
// or "File:LL-Q1860_(eng)-Vealhurl-server.wav" (Q1860 = English).
// Other-language files on the same page (Nl-, Fr-, LL-Q… other codes)
// are rejected. Rank: US > CA > UK > AU > other en > Lingua Libre eng.
function wiktionaryRank(title: string, word: string): number {
  const name = title.replace(/^File:/i, "");
  const lower = name.toLowerCase();
  const stem = lower.replace(/\.[a-z0-9]+$/, "");
  const exact = stem.endsWith(`-${word.toLowerCase()}`) || stem === word.toLowerCase();
  let rank = -1;
  if (/^en-us[-_]/.test(lower)) rank = 100;
  else if (/^en-ca[-_]/.test(lower)) rank = 90;
  else if (/^en-uk[-_]/.test(lower) || /^en-gb[-_]/.test(lower)) rank = 85;
  else if (/^en-au[-_]/.test(lower)) rank = 80;
  else if (/^en[-_]/.test(lower)) rank = 70;
  else if (/^ll-q1860_\(eng\)/.test(lower)) rank = 60;
  if (rank < 0) return -1;
  return rank + (exact ? 10 : 0);
}

async function fromWiktionary(word: string): Promise<Recording | null> {
  try {
    const res = await fetch(
      `https://en.wiktionary.org/api/rest_v1/page/media-list/${encodeURIComponent(word)}`,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      items?: Array<{ title?: string; type?: string }>;
    };
    const candidates = (data.items ?? [])
      .filter((item) => item.type === "audio" && typeof item.title === "string")
      .map((item) => ({ title: item.title as string, rank: wiktionaryRank(item.title as string, word) }))
      .filter((c) => c.rank >= 0)
      .sort((a, b) => b.rank - a.rank);
    const best = candidates[0];
    if (!best) return null;
    const fileName = best.title.replace(/^File:/i, "");
    return {
      url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}`,
      source: "wiktionary",
    };
  } catch {
    return null;
  }
}

const inFlight = new Map<string, Promise<Recording | null>>();

export function recordedAudio(word: string): Promise<Recording | null> {
  const cache = readCache();
  if (word in cache) return Promise.resolve(cache[word] ?? null);
  const existing = inFlight.get(word);
  if (existing) return existing;
  const promise = (async () => {
    const recording = (await fromDictionary(word)) ?? (await fromWiktionary(word));
    const fresh = readCache();
    fresh[word] = recording;
    writeCache(fresh);
    inFlight.delete(word);
    return recording;
  })();
  inFlight.set(word, promise);
  return promise;
}

/**
 * Warm the cache for a session's words (resolve URL + fetch the file so
 * the HTTP/service-worker cache holds it). Skipped on data-saver or
 * very slow connections.
 */
export function prefetchAudio(words: string[]): void {
  try {
    const conn = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (conn?.saveData) return;
    if (conn?.effectiveType === "slow-2g" || conn?.effectiveType === "2g") return;
  } catch {
    // no connection info: prefetch anyway, it is a handful of small files
  }
  const queue = Array.from(new Set(words)).slice(0, 40);
  let index = 0;
  const worker = async () => {
    while (index < queue.length) {
      const word = queue[index++] ?? "";
      const recording = await recordedAudio(word).catch(() => null);
      if (recording) {
        // Warm the file cache; ignore failures (playback refetches).
        await fetch(recording.url, { mode: "no-cors" }).catch(() => undefined);
      }
    }
  };
  void Promise.all([worker(), worker(), worker(), worker()]);
}

// --- Device voice fallback (only when no human recording exists) ---
export function englishVoices(): SpeechSynthesisVoice[] {
  if (!("speechSynthesis" in window)) return [];
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith("en"))
    .sort((a, b) => voiceScore(b) - voiceScore(a));
}

// Prefer natural/neural/online voices; avoid the robotic defaults.
function voiceScore(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  let score = 0;
  if (voice.lang.toLowerCase() === "en-us") score += 40;
  else if (voice.lang.toLowerCase().startsWith("en")) score += 20;
  if (/natural|neural|premium|enhanced/.test(name)) score += 60;
  if (/online/.test(name)) score += 35; // Microsoft "... Online (Natural)"
  if (/aria|jenny|guy|ana|christopher|eric|michelle|roger|steffan/.test(name)) score += 30;
  if (/google us english/.test(name)) score += 30;
  if (/samantha|ava|allison|susan|tom|alex/.test(name)) score += 20;
  if (/zira|david|mark|fred|albert|bad news|bells|boing|bubbles|cellos|deranged|good news|hysterical|pipe organ|trinoids|whisper|zarvox|espeak|festival/.test(name)) score -= 80;
  if (!voice.localService) score += 10; // cloud voices are usually neural
  return score;
}

export interface SpeakOptions {
  voiceURI: string | null;
  rate: number; // ~0.75 slow, 0.92 natural
}

export type SpeakResult =
  | { kind: "recorded"; source: RecordingSource }
  | { kind: "voice" }
  | { kind: "none" };

function speakWithDeviceVoice(text: string, opts: SpeakOptions, voiceURI?: string | null): boolean {
  if (!("speechSynthesis" in window)) return false;
  const voices = englishVoices();
  const wanted = voiceURI !== undefined ? voiceURI : opts.voiceURI;
  const chosen = voices.find((v) => v.voiceURI === wanted) ?? voices[0] ?? null;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = chosen?.lang ?? "en-US";
  utterance.rate = opts.rate;
  utterance.pitch = 1.0;
  if (chosen) utterance.voice = chosen;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}

export async function speakWord(word: string, opts: SpeakOptions): Promise<SpeakResult> {
  const recording = await recordedAudio(word);
  if (recording) {
    try {
      const audio = new Audio(recording.url);
      audio.playbackRate = opts.rate < 0.85 ? 0.8 : 1;
      await audio.play();
      return { kind: "recorded", source: recording.source };
    } catch {
      // file unreachable: fall through to device voice
    }
  }
  return speakWithDeviceVoice(word, opts) ? { kind: "voice" } : { kind: "none" };
}

/** Example sentences have no human recording; best device voice reads them. */
export async function speakSentence(
  sentence: string,
  opts: SpeakOptions,
): Promise<"voice" | "none"> {
  return speakWithDeviceVoice(sentence, opts) ? "voice" : "none";
}

/** Preview one specific device voice in Settings. */
export function previewVoice(voiceURI: string, rate: number): void {
  speakWithDeviceVoice(
    "Hello! Let's learn English together, one word at a time.",
    { voiceURI, rate },
    voiceURI,
  );
}
