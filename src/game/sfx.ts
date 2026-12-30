// Lightweight WebAudio synth SFX — no external audio files. Sounds are
// tiny oscillator/noise envelopes (slash, hit, pop, roar-ish, fanfare),
// created lazily on first user-gesture-driven call. Mute is persisted in
// game settings and pushed in via setSfxMuted.

export type SfxName =
  | "slash"
  | "hit"
  | "hurt"
  | "pop"
  | "roar"
  | "fanfare"
  | "egg"
  | "phase"
  | "combo";

let ctx: AudioContext | null = null;
let muted = false;

export function setSfxMuted(value: boolean) {
  muted = value;
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  ac: AudioContext,
  freqFrom: number,
  freqTo: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
) {
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function noise(ac: AudioContext, duration: number, filterFrom: number, filterTo: number, gainPeak: number, delay = 0) {
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * duration), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(filterFrom, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(filterTo, 40), t0 + duration);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(t0);
}

export function playSfx(name: SfxName) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  switch (name) {
    case "slash":
      noise(ac, 0.16, 3200, 700, 0.16);
      tone(ac, 880, 320, 0.12, "triangle", 0.05);
      break;
    case "hit":
      tone(ac, 220, 70, 0.18, "square", 0.1);
      noise(ac, 0.12, 900, 300, 0.12);
      break;
    case "hurt":
      tone(ac, 340, 140, 0.24, "sawtooth", 0.08);
      break;
    case "pop":
      tone(ac, 420, 760, 0.11, "sine", 0.12);
      break;
    case "roar":
      tone(ac, 110, 55, 0.55, "sawtooth", 0.14);
      tone(ac, 165, 82, 0.5, "square", 0.07, 0.03);
      noise(ac, 0.45, 500, 180, 0.1);
      break;
    case "fanfare":
      [523, 659, 784, 1046].forEach((f, i) => tone(ac, f, f, 0.22, "triangle", 0.11, i * 0.11));
      break;
    case "egg":
      tone(ac, 660, 990, 0.14, "sine", 0.12);
      tone(ac, 990, 1320, 0.18, "sine", 0.1, 0.1);
      break;
    case "phase":
      tone(ac, 392, 392, 0.16, "triangle", 0.1);
      tone(ac, 587, 587, 0.2, "triangle", 0.1, 0.13);
      noise(ac, 0.3, 1200, 2600, 0.05);
      break;
    case "combo":
      tone(ac, 784, 1175, 0.13, "triangle", 0.1);
      tone(ac, 1175, 1568, 0.16, "triangle", 0.09, 0.07);
      break;
  }
}
