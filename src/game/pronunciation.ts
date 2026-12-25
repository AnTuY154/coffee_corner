// Pronunciation: recorded dictionary audio first (Free Dictionary API,
// prefer US), cached per word in localStorage; speechSynthesis only as
// fallback, with the best-sounding English voice available and a user
// voice picker. The dictionary fetch is the game's only network use —
// nothing about progress is ever sent anywhere.

import { AUDIO_STORAGE_KEY, LEGACY_AUDIO_STORAGE_KEY } from "./storage";

type AudioCache = Record<string, string | null>;

function parseCache(raw: string | null): AudioCache | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const cache: AudioCache = {};
    for (const [word, url] of Object.entries(parsed)) {
      if (url === null || typeof url === "string") cache[word] = url;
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
    // One-time migration from the previous build's cache key.
    const legacy = parseCache(localStorage.getItem(LEGACY_AUDIO_STORAGE_KEY));
    if (legacy) {
      writeCache(legacy);
      try {
        localStorage.removeItem(LEGACY_AUDIO_STORAGE_KEY);
      } catch {
        // harmless if the old key lingers; the new key wins on read
      }
      return legacy;
    }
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

export async function recordedAudioUrl(word: string): Promise<string | null> {
  const cache = readCache();
  if (word in cache) return cache[word] ?? null;
  let url: string | null = null;
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
    );
    if (res.ok) {
      const data = (await res.json()) as Array<{
        phonetics?: Array<{ audio?: string }>;
      }>;
      const audios = data
        .flatMap((entry) => entry.phonetics ?? [])
        .map((p) => p.audio ?? "")
        .filter((a) => a.length > 0);
      url =
        audios.find((a) => a.endsWith("-us.mp3")) ??
        audios.find((a) => a.endsWith("-uk.mp3")) ??
        audios[0] ??
        null;
    }
  } catch {
    url = null;
  }
  cache[word] = url;
  writeCache(cache);
  return url;
}

export function englishVoices(): SpeechSynthesisVoice[] {
  if (!("speechSynthesis" in window)) return [];
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith("en"))
    .sort((a, b) => voiceScore(b) - voiceScore(a));
}

// Prefer natural/neural voices; avoid the robotic defaults the user disliked.
function voiceScore(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  let score = 0;
  if (voice.lang.toLowerCase() === "en-us") score += 40;
  else if (voice.lang.toLowerCase().startsWith("en")) score += 20;
  if (/natural|neural|premium|enhanced/.test(name)) score += 50;
  if (/aria|jenny|guy|samantha|google us english|microsoft.*online/.test(name)) score += 30;
  if (/zira|david|fred|albert|bad news|bells|boing|bubbles|cellos|deranged|good news|hysterical|pipe organ|trinoids|whisper|zarvox/.test(name)) score -= 60;
  if (voice.localService) score += 5;
  return score;
}

export interface SpeakOptions {
  voiceURI: string | null;
  rate: number; // 0.75 slow, 0.95 natural
}

export async function speakWord(
  word: string,
  opts: SpeakOptions,
): Promise<"recorded" | "voice" | "none"> {
  const url = await recordedAudioUrl(word);
  if (url) {
    try {
      const audio = new Audio(url);
      audio.playbackRate = opts.rate < 0.85 ? 0.8 : 1;
      await audio.play();
      return "recorded";
    } catch {
      // fall through to voice
    }
  }
  if (!("speechSynthesis" in window)) return "none";
  const voices = englishVoices();
  const chosen =
    voices.find((v) => v.voiceURI === opts.voiceURI) ?? voices[0] ?? null;
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = "en-US";
  utterance.rate = opts.rate;
  if (chosen) utterance.voice = chosen;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return "voice";
}

export async function speakSentence(
  sentence: string,
  opts: SpeakOptions,
): Promise<"voice" | "none"> {
  if (!("speechSynthesis" in window)) return "none";
  const voices = englishVoices();
  const chosen =
    voices.find((v) => v.voiceURI === opts.voiceURI) ?? voices[0] ?? null;
  const utterance = new SpeechSynthesisUtterance(sentence);
  utterance.lang = "en-US";
  utterance.rate = opts.rate;
  if (chosen) utterance.voice = chosen;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return "voice";
}
