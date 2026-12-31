import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { speciesById, type SpeciesDef } from "./species";
import { categoryOf } from "./words";

// Phaser arena: one of 20 pet species (egg → legend) vs word monsters drawn
// from 36 archetypes. Characters are drawn once into supersampled canvas
// textures (768px, displayed at ~190px) with layered gradient shading, rim
// light, material detail (fur/feather/scale/metal/leaf/bubble), rarity
// auras and evolution accessories, then animated as Phaser sprites with
// anticipation/lunge attacks, slash trails, hit-stop shake, floating
// damage/XP text, particles and a parallax themed arena (night aurora,
// forest, ocean, ice, volcano boss, cyber for IT words). The same drawing
// code renders the pet album portraits (PetPortrait). All art is original
// procedural drawing — no external assets.

export type ArenaEffect =
  | "none"
  | "petAttack"
  | "petHit"
  | "monsterDie"
  | "monsterWeaken"
  | "phaseShift"
  | "bossRoar"
  | "feed"
  | "evolve"
  | "eggWobble"
  | "eggDrop";

export type PetMood = "idle" | "hungry" | "happy" | "dead";

export interface ArenaProps {
  petSpecies: string; // main pet species id from species.ts
  petStage: number; // 0 egg, 1 baby, 2 child, 3 teen, 4 legend
  petMood: PetMood;
  companions?: Array<{ speciesId: string; stage: number }>; // up to 2 party companions
  monsterSeed: string | null; // word the monster embodies
  monsterBoss?: boolean; // larger crowned variant (final monster of a part)
  monsterDamaged?: boolean; // tự luận block: bandaged, cracked, sweating
  monsterKind?: "normal" | "boss" | "grammarBoss";
  combo?: number; // consecutive correct answers (escalating FX)
  effect: { type: ArenaEffect; nonce: number };
}

const OUTLINE = "rgba(38,20,66,0.88)";
const INK = "#2a1a4a";

function hashCode(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

type Ctx = CanvasRenderingContext2D;

function fillStroke(ctx: Ctx, fill: string | CanvasGradient, lw = 4.5) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUTLINE;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function star(ctx: Ctx, x: number, y: number, r: number, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = rot + (i / 10) * Math.PI * 2;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function heartPath(ctx: Ctx, x: number, y: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.9);
  ctx.bezierCurveTo(x - size * 1.4, y, x - size * 0.7, y - size * 1.1, x, y - size * 0.35);
  ctx.bezierCurveTo(x + size * 0.7, y - size * 1.1, x + size * 1.4, y, x, y + size * 0.9);
  ctx.closePath();
}

function bodyGradient(ctx: Ctx, top: number, bottom: number, main: string, dark: string) {
  const grad = ctx.createLinearGradient(0, top, 0, bottom);
  grad.addColorStop(0, main);
  grad.addColorStop(1, dark);
  return grad;
}

function gloss(ctx: Ctx, x: number, y: number, rx: number, ry: number) {
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = "#ffffff";
  ellipse(ctx, x, y, rx, ry, -0.5);
  ctx.fill();
  ctx.restore();
}

function cheeks(ctx: Ctx, size: number, cy: number, spread = 0.62) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = "#ff8fab";
  for (const dir of [-1, 1]) {
    ellipse(ctx, dir * size * spread, cy + size * 0.16, size * 0.17, size * 0.1);
    ctx.fill();
  }
  ctx.restore();
}

/** "#rrggbb" + alpha -> rgba() string for glows/auras. */
function hexA(hex: string, alpha: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  if (Number.isNaN(n)) return `rgba(255,255,255,${alpha})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * Premium form shading clipped to the body silhouette: key light from the
 * top-left, soft bounce/occlusion at the base, a bright rim on the lit side
 * and a colored rim on the shadow side, plus a glossy specular streak.
 */
function premiumShading(
  ctx: Ctx,
  clipPath: () => void,
  rx: number,
  ry: number,
  cy: number,
  accent: string,
) {
  ctx.save();
  clipPath();
  ctx.clip();
  const key = ctx.createLinearGradient(-rx, cy - ry, rx * 0.4, cy + ry * 0.4);
  key.addColorStop(0, "rgba(255,255,255,0.34)");
  key.addColorStop(0.45, "rgba(255,255,255,0.05)");
  key.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = key;
  ctx.fillRect(-rx - 4, cy - ry - 4, rx * 2 + 8, ry * 2 + 8);
  const shade = ctx.createLinearGradient(0, cy + ry * 0.25, 0, cy + ry);
  shade.addColorStop(0, "rgba(24,10,54,0)");
  shade.addColorStop(1, "rgba(24,10,54,0.3)");
  ctx.fillStyle = shade;
  ctx.fillRect(-rx - 4, cy - ry - 4, rx * 2 + 8, ry * 2 + 8);
  // lit rim (top-left) + colored bounce rim (bottom-right)
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, cy, rx - 2.5, ry - 2.5, 0, Math.PI * 0.95, Math.PI * 1.55);
  ctx.stroke();
  ctx.strokeStyle = hexA(accent, 0.55);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, cy, rx - 2.5, ry - 2.5, 0, Math.PI * 0.05, Math.PI * 0.5);
  ctx.stroke();
  // specular streak
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = "#ffffff";
  ellipse(ctx, -rx * 0.44, cy - ry * 0.58, rx * 0.22, ry * 0.12, -0.55);
  ctx.fill();
  ctx.globalAlpha = 0.85;
  circle(ctx, -rx * 0.52, cy - ry * 0.68, Math.max(rx * 0.045, 2));
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

type MaterialKind = "fur" | "feather" | "scale" | "metal" | "leaf" | "bubble" | "crystal" | "none";

/** Deterministic material micro-detail clipped to the body. */
function materialDetail(
  ctx: Ctx,
  clipPath: () => void,
  kind: MaterialKind,
  rx: number,
  ry: number,
  cy: number,
  dark: string,
  accent: string,
  seed: number,
) {
  if (kind === "none") return;
  ctx.save();
  clipPath();
  ctx.clip();
  ctx.lineCap = "round";
  const rand = (i: number, salt: number) => {
    const v = Math.sin(seed * 0.37 + i * 127.1 + salt * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  if (kind === "fur") {
    ctx.strokeStyle = hexA(dark, 0.35);
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 26; i++) {
      const fx = (rand(i, 1) * 1.7 - 0.85) * rx;
      const fy = cy + (rand(i, 2) * 1.5 - 0.75) * ry;
      const len = 6 + rand(i, 3) * 7;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo(fx + 2, fy + len * 0.6, fx + (fx > 0 ? 3.5 : -3.5), fy + len);
      ctx.stroke();
    }
  } else if (kind === "feather" || kind === "scale") {
    ctx.strokeStyle = kind === "feather" ? "rgba(255,255,255,0.4)" : hexA(dark, 0.4);
    ctx.lineWidth = 2.4;
    const rows = 5;
    for (let row = 0; row < rows; row++) {
      const fy = cy - ry * 0.55 + (row / rows) * ry * 1.35;
      const offset = row % 2 === 0 ? 0 : rx * 0.18;
      for (let col = -2; col <= 2; col++) {
        ctx.beginPath();
        ctx.arc(col * rx * 0.36 + offset, fy, rx * 0.19, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
    }
  } else if (kind === "metal") {
    ctx.strokeStyle = "rgba(255,255,255,0.4)";
    ctx.lineWidth = 2.2;
    for (const fy of [-0.45, 0.05, 0.55]) {
      ctx.beginPath();
      ctx.moveTo(-rx, cy + ry * fy);
      ctx.lineTo(rx, cy + ry * fy);
      ctx.stroke();
    }
    ctx.fillStyle = hexA(accent, 0.9);
    for (let i = 0; i < 8; i++) {
      const fx = (i % 2 === 0 ? -0.82 : 0.82) * rx;
      const fy = cy + (-0.7 + Math.floor(i / 2) * 0.45) * ry;
      circle(ctx, fx, fy, 3);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillRect(-rx * 0.7, cy - ry * 0.85, rx * 0.16, ry * 1.5);
  } else if (kind === "leaf") {
    for (let i = 0; i < 14; i++) {
      const fx = (rand(i, 4) * 1.6 - 0.8) * rx;
      const fy = cy + (rand(i, 5) * 1.5 - 0.75) * ry;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(rand(i, 6) * Math.PI);
      ctx.fillStyle = hexA(accent, 0.4);
      ellipse(ctx, 0, 0, 8, 4.5);
      ctx.fill();
      ctx.restore();
    }
  } else if (kind === "bubble") {
    for (let i = 0; i < 12; i++) {
      const fx = (rand(i, 7) * 1.6 - 0.8) * rx;
      const fy = cy + (rand(i, 8) * 1.5 - 0.75) * ry;
      const r = 3 + rand(i, 9) * 6;
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 1.8;
      circle(ctx, fx, fy, r);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      circle(ctx, fx - r * 0.35, fy - r * 0.35, Math.max(r * 0.22, 1.2));
      ctx.fill();
    }
  } else if (kind === "crystal") {
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const fx = (rand(i, 10) * 1.5 - 0.75) * rx;
      ctx.beginPath();
      ctx.moveTo(fx, cy - ry);
      ctx.lineTo(fx + (rand(i, 11) - 0.5) * rx * 0.7, cy + ry);
      ctx.stroke();
    }
    ctx.fillStyle = hexA(accent, 0.35);
    ctx.beginPath();
    ctx.moveTo(-rx, cy + ry);
    ctx.lineTo(-rx * 0.1, cy - ry);
    ctx.lineTo(rx * 0.45, cy + ry);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Rarity / boss aura: radial glow, orbit sparkles and a ground ring. */
function rarityAura(
  ctx: Ctx,
  cy: number,
  size: number,
  color: string,
  strength: number,
) {
  ctx.save();
  const glow = ctx.createRadialGradient(0, cy, size * 0.3, 0, cy, size * 2.15);
  glow.addColorStop(0, hexA(color, 0.34 * strength));
  glow.addColorStop(0.55, hexA(color, 0.14 * strength));
  glow.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = glow;
  circle(ctx, 0, cy, size * 2.15);
  ctx.fill();
  ctx.fillStyle = hexA(color, 0.95);
  const sparkles = Math.round(6 + strength * 5);
  for (let i = 0; i < sparkles; i++) {
    const a = (i / sparkles) * Math.PI * 2 + 0.5;
    star(ctx, Math.cos(a) * size * 1.5, cy + Math.sin(a) * size * 1.28, 4.5 + (i % 3) * 1.8);
    ctx.fill();
  }
  ctx.strokeStyle = hexA(color, 0.85);
  ctx.lineWidth = 3.2;
  ctx.setLineDash([11, 8]);
  ellipse(ctx, 0, -4, size * 1.42, size * 0.32);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function crown(ctx: Ctx, x: number, y: number, w: number) {
  ctx.beginPath();
  ctx.moveTo(x - w, y + w * 0.55);
  ctx.lineTo(x - w, y - w * 0.25);
  ctx.lineTo(x - w * 0.45, y + w * 0.12);
  ctx.lineTo(x, y - w * 0.62);
  ctx.lineTo(x + w * 0.45, y + w * 0.12);
  ctx.lineTo(x + w, y - w * 0.25);
  ctx.lineTo(x + w, y + w * 0.55);
  ctx.closePath();
  fillStroke(ctx, "#ffd23f", 3.5);
  circle(ctx, x, y + w * 0.22, w * 0.16);
  fillStroke(ctx, "#ff5d73", 2.5);
  for (const dir of [-1, 1]) {
    circle(ctx, x + dir * w * 0.62, y + w * 0.28, w * 0.11);
    fillStroke(ctx, "#4cc9f0", 2);
  }
}

function bow(ctx: Ctx, x: number, y: number, s: number, color: string) {
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dir * s * 1.15, y - s * 0.85, x + dir * s * 1.2, y);
    ctx.quadraticCurveTo(x + dir * s * 1.15, y + s * 0.85, x, y);
    ctx.closePath();
    fillStroke(ctx, color, 3);
  }
  circle(ctx, x, y, s * 0.42);
  fillStroke(ctx, color, 3);
}

// ---------------------------------------------------------------------------
// PET DRAWING
// ---------------------------------------------------------------------------

interface Palette {
  body: string;
  dark: string;
  belly: string;
  accent: string;
  accent2: string;
}

function petPalette(sp: SpeciesDef, mood: PetMood, silhouette: boolean): Palette {
  if (silhouette) {
    const c = "#332a52";
    return { body: c, dark: c, belly: c, accent: c, accent2: c };
  }
  if (mood === "dead") {
    return { body: "#9a95ad", dark: "#6d6884", belly: "#c9c5d8", accent: "#8b87a3", accent2: "#7d7894" };
  }
  return sp.colors;
}

const STAGE_SIZE = [0, 34, 41, 47, 53];
const FEATURE_SCALE = [0, 0.72, 0.9, 1, 1.1];
const WING_SCALE = [0, 0.55, 0.85, 1, 1.14];

function drawEgg(ctx: Ctx, sp: SpeciesDef, mood: PetMood, silhouette: boolean) {
  const C = petPalette(sp, mood, silhouette);
  const rx = 42;
  const ry = 54;
  const cy = -ry - 2;
  // soft shadow handled by scene; egg body
  if (!silhouette && mood !== "dead" && (sp.rarity === "epic" || sp.rarity === "legendary")) {
    rarityAura(ctx, cy, 46, sp.rarity === "legendary" ? "#ffb340" : C.accent, sp.rarity === "legendary" ? 1.15 : 0.8);
  }
  if (!silhouette) {
    // Cozy nest: layered twig arcs + grass blades cradling the egg.
    ctx.lineCap = "round";
    for (const [ny, nw, col, lw] of [[-8, 52, "#8a5a2e", 6], [-3, 58, "#a9713a", 6], [2, 62, "#7c4f24", 7]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(0, ny - 14, nw, 20, 0, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(52,180,120,0.9)";
    ctx.lineWidth = 4;
    for (const gx of [-52, -38, 40, 54]) {
      ctx.beginPath();
      ctx.moveTo(gx, 4);
      ctx.quadraticCurveTo(gx + (gx < 0 ? -5 : 5), -14, gx + (gx < 0 ? -11 : 11), -24);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffe9a8";
    for (const [sx, sy, sr] of [[-58, -52, 5], [56, -70, 6], [48, -26, 4]] as const) {
      star(ctx, sx, sy, sr);
      ctx.fill();
    }
  }
  const grad = bodyGradient(ctx, cy - ry, 0, silhouette || mood === "dead" ? C.body : C.belly, C.body);
  ellipse(ctx, 0, cy, rx, ry);
  fillStroke(ctx, grad, 5);
  if (!silhouette) {
    ctx.save();
    ellipse(ctx, 0, cy, rx - 3, ry - 3);
    ctx.clip();
    ctx.globalAlpha = mood === "dead" ? 0.5 : 0.9;
    if (sp.eggPattern === "spots") {
      ctx.fillStyle = C.accent;
      for (const [sx, sy, r] of [[-20, -84, 9], [16, -96, 7], [24, -44, 10], [-26, -36, 7], [0, -64, 6], [-8, -18, 8]] as const) {
        circle(ctx, sx, sy, r);
        ctx.fill();
      }
      ctx.fillStyle = C.dark;
      for (const [sx, sy, r] of [[8, -80, 5], [-30, -60, 5], [30, -70, 5]] as const) {
        circle(ctx, sx, sy, r);
        ctx.fill();
      }
    } else if (sp.eggPattern === "stripes") {
      ctx.fillStyle = C.accent;
      for (let i = -2; i < 3; i++) {
        ctx.save();
        ctx.translate(0, cy + i * 26);
        ctx.rotate(-0.32);
        ctx.fillRect(-rx - 6, -7, rx * 2 + 12, 13);
        ctx.restore();
      }
    } else if (sp.eggPattern === "stars") {
      ctx.fillStyle = C.accent;
      for (const [sx, sy, r] of [[-18, -82, 10], [18, -92, 8], [22, -40, 11], [-24, -34, 8], [2, -60, 7]] as const) {
        star(ctx, sx, sy, r);
        ctx.fill();
      }
    } else if (sp.eggPattern === "zigzag") {
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 9;
      ctx.lineJoin = "round";
      for (const baseY of [-78, -44]) {
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) {
          const px = -rx + (i / 6) * rx * 2;
          const py = baseY + (i % 2 === 0 ? 0 : 13);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    } else {
      // swirl
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      for (const [sx, sy, r] of [[-14, -76, 15], [20, -42, 12]] as const) {
        ctx.beginPath();
        for (let a = 0; a <= Math.PI * 4.2; a += 0.25) {
          const rr = (a / (Math.PI * 4.2)) * r;
          const px = sx + Math.cos(a) * rr;
          const py = sy + Math.sin(a) * rr * 0.85;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
    premiumShading(ctx, () => ellipse(ctx, 0, cy, rx - 2, ry - 2), rx, ry, cy, C.accent);
    gloss(ctx, -16, cy - 26, 12, 20);
    // sleepy face
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    for (const ex of [-14, 14]) {
      ctx.beginPath();
      ctx.arc(ex, cy + 2, 7, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
    ctx.beginPath();
    if (mood === "dead") {
      ctx.moveTo(-6, cy + 18);
      ctx.lineTo(6, cy + 18);
    } else {
      ctx.arc(0, cy + 13, 6, Math.PI * 0.1, Math.PI * 0.9);
    }
    ctx.stroke();
    if (mood !== "dead") cheeks(ctx, 40, cy + 4, 0.66);
    if (mood === "dead") {
      ctx.strokeStyle = "#45415c";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-26, cy - 42);
      ctx.lineTo(-11, cy - 24);
      ctx.lineTo(-21, cy - 8);
      ctx.lineTo(-7, cy + 8);
      ctx.stroke();
    }
  }
}

function drawPetEars(ctx: Ctx, sp: SpeciesDef, C: Palette, size: number, cy: number, ry: number, fs: number, detail: boolean) {
  const top = cy - ry;
  switch (sp.ears) {
    case "cat":
    case "fox":
    case "wolf": {
      const h = (sp.ears === "fox" ? 34 : 28) * fs;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.62, top + size * 0.34);
        ctx.quadraticCurveTo(dir * size * 0.78, top - h * 0.55, dir * size * 0.52, top - h);
        ctx.quadraticCurveTo(dir * size * 0.3, top - h * 0.4, dir * size * 0.16, top + size * 0.22);
        ctx.closePath();
        fillStroke(ctx, C.body);
        if (detail) {
          ctx.beginPath();
          ctx.moveTo(dir * size * 0.52, top + size * 0.18);
          ctx.quadraticCurveTo(dir * size * 0.6, top - h * 0.45, dir * size * 0.5, top - h * 0.72);
          ctx.quadraticCurveTo(dir * size * 0.36, top - h * 0.3, dir * size * 0.3, top + size * 0.1);
          ctx.closePath();
          ctx.fillStyle = sp.ears === "cat" ? C.accent : C.belly;
          ctx.fill();
        }
      }
      break;
    }
    case "rabbit": {
      const h = 52 * fs;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(dir * size * 0.34, top + 8);
        ctx.rotate(dir * 0.16);
        ellipse(ctx, 0, -h / 2, 12 * fs + 3, h / 2 + 6);
        fillStroke(ctx, C.body);
        if (detail) {
          ellipse(ctx, 0, -h / 2, 6 * fs + 1.5, h / 2 - 4);
          ctx.fillStyle = C.accent;
          ctx.fill();
        }
        ctx.restore();
      }
      break;
    }
    case "owlTuft": {
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.72, top + size * 0.3);
        ctx.quadraticCurveTo(dir * size * 0.95, top - 22 * fs, dir * size * 0.6, top - 8 * fs);
        ctx.quadraticCurveTo(dir * size * 0.42, top + size * 0.12, dir * size * 0.34, top + size * 0.24);
        ctx.closePath();
        fillStroke(ctx, C.dark);
      }
      break;
    }
    case "pandaRound": {
      for (const dir of [-1, 1]) {
        circle(ctx, dir * size * 0.72, top + size * 0.18, 17 * fs + 4);
        fillStroke(ctx, C.dark);
        if (detail) {
          circle(ctx, dir * size * 0.72, top + size * 0.18, 8 * fs + 2);
          ctx.fillStyle = "#4a4a66";
          ctx.fill();
        }
      }
      break;
    }
    case "bat": {
      const h = 40 * fs;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.66, top + size * 0.36);
        ctx.quadraticCurveTo(dir * size * 0.92, top - h * 0.5, dir * size * 0.58, top - h);
        ctx.quadraticCurveTo(dir * size * 0.4, top - h * 0.45, dir * size * 0.2, top + size * 0.2);
        ctx.closePath();
        fillStroke(ctx, C.body);
        if (detail) {
          ctx.beginPath();
          ctx.moveTo(dir * size * 0.56, top + size * 0.2);
          ctx.quadraticCurveTo(dir * size * 0.7, top - h * 0.42, dir * size * 0.56, top - h * 0.74);
          ctx.quadraticCurveTo(dir * size * 0.42, top - h * 0.36, dir * size * 0.34, top + size * 0.1);
          ctx.closePath();
          ctx.fillStyle = C.accent;
          ctx.fill();
        }
      }
      break;
    }
    case "horns": {
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.58, top + size * 0.3);
        ctx.quadraticCurveTo(dir * size * 1.02, top - 16 * fs, dir * size * 0.86, top - 38 * fs);
        ctx.quadraticCurveTo(dir * size * 0.62, top - 18 * fs, dir * size * 0.3, top + size * 0.14);
        ctx.closePath();
        fillStroke(ctx, C.accent);
      }
      // back spikes
      ctx.fillStyle = C.accent;
      for (let i = 0; i < 3; i++) {
        const sx = (i - 1) * size * 0.34;
        ctx.beginPath();
        ctx.moveTo(sx - 8, top + 8 - Math.abs(i - 1) * -4);
        ctx.lineTo(sx, top - 15 * fs - (i === 1 ? 5 : 0));
        ctx.lineTo(sx + 8, top + 8);
        ctx.closePath();
        fillStroke(ctx, C.accent, 3.5);
      }
      break;
    }
    case "antlers": {
      // deer ears
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(dir * size * 0.78, top + size * 0.34);
        ctx.rotate(dir * 0.7);
        ellipse(ctx, 0, 0, 10 * fs + 3, 20 * fs + 4);
        fillStroke(ctx, C.body);
        if (detail) {
          ellipse(ctx, 0, 0, 5 * fs + 1.5, 12 * fs + 2);
          ctx.fillStyle = C.belly;
          ctx.fill();
        }
        ctx.restore();
      }
      // antlers
      ctx.strokeStyle = C.accent;
      ctx.lineCap = "round";
      for (const dir of [-1, 1]) {
        ctx.lineWidth = 7 * fs + 2;
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.4, top + 10);
        ctx.quadraticCurveTo(dir * size * 0.62, top - 26 * fs, dir * size * 0.58, top - 46 * fs);
        ctx.stroke();
        ctx.lineWidth = 5 * fs + 1.5;
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.55, top - 22 * fs);
        ctx.quadraticCurveTo(dir * size * 0.82, top - 30 * fs, dir * size * 0.88, top - 44 * fs);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.5, top - 12 * fs);
        ctx.quadraticCurveTo(dir * size * 0.34, top - 24 * fs, dir * size * 0.3, top - 36 * fs);
        ctx.stroke();
      }
      break;
    }
    case "antennae": {
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.3, top + 6);
        ctx.quadraticCurveTo(dir * size * 0.55, top - 24 * fs, dir * size * 0.72, top - 28 * fs);
        ctx.stroke();
        circle(ctx, dir * size * 0.74, top - 29 * fs, 7 * fs + 2);
        fillStroke(ctx, C.accent, 3);
      }
      break;
    }
    case "gills": {
      // axolotl feathery gills
      for (const dir of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ctx.save();
          ctx.translate(dir * size * 0.98, cy - size * 0.34 + i * size * 0.3);
          ctx.rotate(dir * (-0.55 + i * 0.5));
          ellipse(ctx, dir * 13 * fs, 0, 17 * fs + 3, 8 * fs + 2);
          fillStroke(ctx, C.accent, 3.5);
          ctx.restore();
        }
      }
      break;
    }
    case "crest": {
      // phoenix flame crest
      const cols = [C.dark, C.body, C.accent];
      for (let i = -2; i <= 2; i++) {
        const h = (46 - Math.abs(i) * 9) * fs;
        ctx.beginPath();
        ctx.moveTo(i * size * 0.22 - 9, top + 14);
        ctx.quadraticCurveTo(i * size * 0.3 - 4, top - h * 0.6, i * size * 0.38 + (i === 0 ? 6 : 0), top - h);
        ctx.quadraticCurveTo(i * size * 0.22 + 11, top - h * 0.45, i * size * 0.22 + 9, top + 14);
        ctx.closePath();
        fillStroke(ctx, cols[Math.abs(i) % 3] ?? C.body, 3.5);
      }
      break;
    }
    case "mane": {
      // unicorn ears + horn (mane locks drawn behind body separately)
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.6, top + size * 0.3);
        ctx.quadraticCurveTo(dir * size * 0.8, top - 20 * fs, dir * size * 0.52, top - 26 * fs);
        ctx.quadraticCurveTo(dir * size * 0.34, top - 8 * fs, dir * size * 0.2, top + size * 0.2);
        ctx.closePath();
        fillStroke(ctx, C.body);
        if (detail) {
          ellipse(ctx, dir * size * 0.48, top - 2 * fs, 5, 10 * fs);
          ctx.fillStyle = C.accent2;
          ctx.fill();
        }
      }
      // golden spiral horn
      ctx.beginPath();
      ctx.moveTo(-10, top + 12);
      ctx.quadraticCurveTo(-3, top - 26 * fs, 7, top - 48 * fs);
      ctx.quadraticCurveTo(10, top - 22 * fs, 11, top + 12);
      ctx.closePath();
      fillStroke(ctx, C.accent);
      if (detail) {
        ctx.strokeStyle = "#d9a514";
        ctx.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(-7 + i * 2, top + 2 - i * 13 * fs);
          ctx.quadraticCurveTo(2, top - 4 - i * 13 * fs, 10 - i, top - 1 - i * 13 * fs);
          ctx.stroke();
        }
      }
      break;
    }
    case "boltEars": {
      // robot: side bolts + antenna
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(dir > 0 ? size * 0.88 : -size * 0.88 - 13, cy - size * 0.42, 13, size * 0.55, 5);
        fillStroke(ctx, C.dark, 3.5);
        if (detail) {
          circle(ctx, dir * (size * 0.88 + 6.5), cy - size * 0.15, 4);
          ctx.fillStyle = C.accent;
          ctx.fill();
        }
      }
      ctx.strokeStyle = C.dark;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, top + 4);
      ctx.lineTo(0, top - 26 * fs);
      ctx.stroke();
      circle(ctx, 0, top - 33 * fs, 9 * fs + 2);
      fillStroke(ctx, C.accent2, 3.5);
      if (detail) gloss(ctx, -3, top - 37 * fs, 3, 4);
      break;
    }
    case "eyeStalks":
    case "deer":
    case "none":
      break;
  }
}

function drawPetTail(ctx: Ctx, sp: SpeciesDef, C: Palette, size: number, cy: number, fs: number, detail: boolean) {
  switch (sp.tail) {
    case "curl": {
      ctx.strokeStyle = C.dark;
      ctx.lineWidth = 11;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-size * 0.82, cy + size * 0.55);
      ctx.quadraticCurveTo(-size * 1.5, cy + size * 0.5, -size * 1.42, cy - size * 0.25);
      ctx.stroke();
      ctx.strokeStyle = C.body;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-size * 0.82, cy + size * 0.55);
      ctx.quadraticCurveTo(-size * 1.5, cy + size * 0.5, -size * 1.42, cy - size * 0.25);
      ctx.stroke();
      if (detail) {
        ctx.strokeStyle = C.dark;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-size * 1.47, cy + size * 0.05);
        ctx.lineTo(-size * 1.36, cy + size * 0.02);
        ctx.stroke();
      }
      break;
    }
    case "fluffy": {
      // fox / wolf big fluffy tail with pale tip
      ctx.beginPath();
      ctx.moveTo(-size * 0.7, cy + size * 0.75);
      ctx.quadraticCurveTo(-size * 1.75, cy + size * 0.85, -size * 1.62, cy - size * 0.15);
      ctx.quadraticCurveTo(-size * 1.55, cy - size * 0.62, -size * 1.05, cy - size * 0.5);
      ctx.quadraticCurveTo(-size * 0.78, cy - size * 0.1, -size * 0.72, cy + size * 0.4);
      ctx.closePath();
      fillStroke(ctx, C.body);
      if (detail) {
        ctx.beginPath();
        ctx.moveTo(-size * 1.62, cy - size * 0.15);
        ctx.quadraticCurveTo(-size * 1.55, cy - size * 0.62, -size * 1.05, cy - size * 0.5);
        ctx.quadraticCurveTo(-size * 1.2, cy - size * 0.18, -size * 1.32, cy + size * 0.12);
        ctx.quadraticCurveTo(-size * 1.5, cy + size * 0.05, -size * 1.62, cy - size * 0.15);
        ctx.closePath();
        ctx.fillStyle = C.belly;
        ctx.fill();
      }
      break;
    }
    case "puff": {
      circle(ctx, -size * 0.95, cy + size * 0.62, 15 * fs + 4);
      fillStroke(ctx, C.belly);
      break;
    }
    case "spade": {
      ctx.strokeStyle = C.dark;
      ctx.lineWidth = 12;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-size * 0.8, cy + size * 0.6);
      ctx.quadraticCurveTo(-size * 1.5, cy + size * 0.72, -size * 1.48, cy + size * 0.05);
      ctx.stroke();
      ctx.strokeStyle = C.body;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-size * 0.8, cy + size * 0.6);
      ctx.quadraticCurveTo(-size * 1.5, cy + size * 0.72, -size * 1.48, cy + size * 0.05);
      ctx.stroke();
      // spade tip
      ctx.beginPath();
      ctx.moveTo(-size * 1.48, cy - size * 0.32);
      ctx.quadraticCurveTo(-size * 1.78, cy + size * 0.02, -size * 1.48, cy + size * 0.16);
      ctx.quadraticCurveTo(-size * 1.18, cy + size * 0.02, -size * 1.48, cy - size * 0.32);
      ctx.closePath();
      fillStroke(ctx, C.accent, 3.5);
      break;
    }
    case "fin": {
      ctx.beginPath();
      ctx.moveTo(-size * 0.85, cy + size * 0.45);
      ctx.quadraticCurveTo(-size * 1.6, cy + size * 0.15, -size * 1.72, cy + size * 0.62);
      ctx.quadraticCurveTo(-size * 1.35, cy + size * 0.95, -size * 0.85, cy + size * 0.8);
      ctx.closePath();
      fillStroke(ctx, C.accent2);
      break;
    }
    case "feathers": {
      const cols = [C.dark, C.accent2, C.accent];
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const spread = (i - 1) * 0.5;
        ctx.moveTo(-size * 0.55, cy + size * 0.7);
        ctx.quadraticCurveTo(
          -size * (1.5 + Math.abs(spread) * 0.3),
          cy + size * (0.55 + spread),
          -size * 1.85,
          cy + size * (0.95 + spread * 1.15),
        );
        ctx.quadraticCurveTo(-size * 1.25, cy + size * (0.95 + spread * 0.6), -size * 0.5, cy + size * 0.9);
        ctx.closePath();
        fillStroke(ctx, cols[i] ?? C.body, 3.5);
      }
      break;
    }
    case "mane": {
      const cols = ["#ff8fab", "#b388ff", "#7dd8f0"];
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-size * 0.72, cy + size * (0.25 + i * 0.22));
        ctx.quadraticCurveTo(-size * 1.45, cy + size * (0.35 + i * 0.26), -size * 1.3, cy + size * (0.95 + i * 0.12));
        ctx.quadraticCurveTo(-size * 0.95, cy + size * (0.8 + i * 0.16), -size * 0.68, cy + size * (0.55 + i * 0.2));
        ctx.closePath();
        fillStroke(ctx, detail ? (cols[i] ?? C.accent2) : C.body, 3.5);
      }
      break;
    }
    case "stinger": {
      ctx.beginPath();
      ctx.moveTo(-size * 0.88, cy + size * 0.42);
      ctx.lineTo(-size * 1.3, cy + size * 0.62);
      ctx.lineTo(-size * 0.88, cy + size * 0.82);
      ctx.closePath();
      fillStroke(ctx, C.accent, 3.5);
      break;
    }
    case "cord": {
      ctx.strokeStyle = C.dark;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-size * 0.85, cy + size * 0.6);
      ctx.quadraticCurveTo(-size * 1.45, cy + size * 0.85, -size * 1.4, cy + size * 0.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-size * 1.52, cy + size * 0.12, 15, 17, 4);
      fillStroke(ctx, C.accent2, 3);
      break;
    }
    case "small": {
      circle(ctx, -size * 0.92, cy + size * 0.68, 10 * fs + 3);
      fillStroke(ctx, C.dark, 3.5);
      break;
    }
    case "none":
      break;
  }
}

function drawPetWings(ctx: Ctx, sp: SpeciesDef, C: Palette, size: number, cy: number, ws: number, detail: boolean) {
  if (sp.wings === "none" || sp.wings === "side") return;
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(dir * size * 0.72, cy - size * 0.28);
    ctx.scale(dir * ws, ws);
    if (sp.wings === "dragon") {
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.quadraticCurveTo(size * 0.55, -size * 0.72, size * 1.05, -size * 0.78);
      ctx.quadraticCurveTo(size * 0.82, -size * 0.3, size * 0.95, -size * 0.08);
      ctx.quadraticCurveTo(size * 0.62, -size * 0.16, size * 0.6, size * 0.18);
      ctx.quadraticCurveTo(size * 0.3, size * 0.05, 0, size * 0.3);
      ctx.closePath();
      fillStroke(ctx, C.accent2);
      if (detail) {
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(4, 2);
        ctx.quadraticCurveTo(size * 0.5, -size * 0.4, size * 0.92, -size * 0.66);
        ctx.stroke();
      }
    } else if (sp.wings === "bat") {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(size * 0.6, -size * 0.62, size * 1.12, -size * 0.55);
      ctx.quadraticCurveTo(size * 0.95, -size * 0.18, size * 1.02, size * 0.12);
      ctx.quadraticCurveTo(size * 0.72, -size * 0.05, size * 0.62, size * 0.3);
      ctx.quadraticCurveTo(size * 0.38, size * 0.08, size * 0.28, size * 0.42);
      ctx.quadraticCurveTo(size * 0.12, size * 0.2, 0, size * 0.3);
      ctx.closePath();
      fillStroke(ctx, C.accent2);
    } else if (sp.wings === "bee") {
      ctx.save();
      ctx.globalAlpha = detail ? 0.75 : 1;
      ellipse(ctx, size * 0.42, -size * 0.52, size * 0.52, size * 0.26, -0.55);
      fillStroke(ctx, detail ? "#dff4ff" : C.body, 3.5);
      ellipse(ctx, size * 0.3, -size * 0.18, size * 0.4, size * 0.2, -0.25);
      fillStroke(ctx, detail ? "#cdeffb" : C.body, 3.5);
      ctx.restore();
    } else if (sp.wings === "feather") {
      const cols = [C.dark, C.body, C.accent];
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(0, size * 0.1);
        ctx.quadraticCurveTo(size * (0.55 + i * 0.16), -size * (0.72 - i * 0.2), size * (1.08 - i * 0.1), -size * (0.62 - i * 0.3));
        ctx.quadraticCurveTo(size * (0.72 - i * 0.08), -size * (0.18 - i * 0.16), size * 0.18, size * (0.22 + i * 0.1));
        ctx.closePath();
        fillStroke(ctx, cols[i] ?? C.body, 3.5);
      }
    }
    ctx.restore();
  }
}

function petBodyPath(ctx: Ctx, sp: SpeciesDef, rx: number, ry: number, cy: number) {
  ctx.beginPath();
  if (sp.shape === "square") {
    ctx.roundRect(-rx, cy - ry, rx * 2, ry * 2, rx * 0.42);
  } else if (sp.shape === "pear") {
    ctx.moveTo(0, cy - ry);
    ctx.bezierCurveTo(rx * 0.78, cy - ry, rx * 1.08, cy - ry * 0.1, rx * 1.02, cy + ry * 0.45);
    ctx.bezierCurveTo(rx * 0.96, cy + ry * 0.95, rx * 0.5, cy + ry, 0, cy + ry);
    ctx.bezierCurveTo(-rx * 0.5, cy + ry, -rx * 0.96, cy + ry * 0.95, -rx * 1.02, cy + ry * 0.45);
    ctx.bezierCurveTo(-rx * 1.08, cy - ry * 0.1, -rx * 0.78, cy - ry, 0, cy - ry);
    ctx.closePath();
  } else if (sp.shape === "dome") {
    ctx.moveTo(-rx, cy + ry * 0.72);
    ctx.bezierCurveTo(-rx, cy - ry * 0.55, -rx * 0.55, cy - ry, 0, cy - ry);
    ctx.bezierCurveTo(rx * 0.55, cy - ry, rx, cy - ry * 0.55, rx, cy + ry * 0.72);
    // wavy bottom edge
    const bumps = 4;
    for (let i = 0; i < bumps; i++) {
      const x1 = rx - ((i + 0.5) / bumps) * rx * 2;
      const x2 = rx - ((i + 1) / bumps) * rx * 2;
      ctx.quadraticCurveTo(x1, cy + ry * 0.98, x2, cy + ry * 0.72);
    }
    ctx.closePath();
  } else {
    ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
  }
}

function drawPetFace(
  ctx: Ctx,
  sp: SpeciesDef,
  C: Palette,
  size: number,
  cy: number,
  ry: number,
  mood: PetMood,
  blink: boolean,
) {
  const eyeY = cy - size * 0.18;
  const closed = blink || mood === "happy";
  const droopy = mood === "hungry";

  if (sp.face === "robot") {
    // LED screen face
    ctx.beginPath();
    ctx.roundRect(-size * 0.62, cy - size * 0.52, size * 1.24, size * 0.78, size * 0.3);
    fillStroke(ctx, C.belly, 4);
    for (const dir of [-1, 1]) {
      const ex = dir * size * 0.3;
      if (mood === "dead") {
        ctx.strokeStyle = "#8b87a3";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ex - 7, eyeY - 7);
        ctx.lineTo(ex + 7, eyeY + 7);
        ctx.moveTo(ex + 7, eyeY - 7);
        ctx.lineTo(ex - 7, eyeY + 7);
        ctx.stroke();
      } else if (closed || droopy) {
        ctx.strokeStyle = C.accent;
        ctx.lineWidth = 4.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(ex, eyeY + 2, 9, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.shadowColor = C.accent;
        ctx.shadowBlur = 10;
        circle(ctx, ex, eyeY, size * 0.13);
        ctx.fillStyle = C.accent;
        ctx.fill();
        ctx.restore();
        circle(ctx, ex + 3, eyeY - 4, size * 0.045);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      }
    }
    // mouth: equalizer bars / flat line
    if (mood === "happy") {
      ctx.fillStyle = C.accent;
      const heights = [7, 13, 17, 13, 7];
      heights.forEach((h, i) => {
        ctx.beginPath();
        ctx.roundRect(-22 + i * 11, cy + size * 0.16 - h / 2, 7, h, 3);
        ctx.fill();
      });
    } else {
      ctx.strokeStyle = mood === "dead" ? "#8b87a3" : C.accent;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-13, cy + size * 0.16);
      ctx.lineTo(13, cy + size * 0.16);
      ctx.stroke();
    }
    return;
  }

  // eye positions
  const frogEyes = sp.id === "frog";
  const eyeSpread = sp.face === "owl" ? 0.36 : frogEyes ? 0.44 : 0.37;
  const eyeBaseY = frogEyes ? cy - ry + size * 0.1 : eyeY;

  if (sp.marking === "pandaPatches") {
    for (const dir of [-1, 1]) {
      ellipse(ctx, dir * size * 0.37, eyeY, size * 0.24, size * 0.32, dir * -0.35);
      ctx.fillStyle = C.dark;
      ctx.fill();
    }
  }
  if (sp.face === "owl") {
    for (const dir of [-1, 1]) {
      circle(ctx, dir * size * eyeSpread, eyeY, size * 0.31);
      fillStroke(ctx, "#fff8ea", 3.5);
    }
  }

  for (const dir of [-1, 1]) {
    const ex = dir * size * eyeSpread;
    const ey = eyeBaseY;
    if (mood === "dead") {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - 7, ey - 7);
      ctx.lineTo(ex + 7, ey + 7);
      ctx.moveTo(ex + 7, ey - 7);
      ctx.lineTo(ex - 7, ey + 7);
      ctx.stroke();
    } else if (closed) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, ey + 3, size * 0.15, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (droopy) {
      // half-lidded hungry eyes
      ellipse(ctx, ex, ey, size * 0.17, size * 0.2);
      fillStroke(ctx, "#ffffff", 3);
      circle(ctx, ex + 2, ey + 3, size * 0.09);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - size * 0.17, ey - size * 0.1);
      ctx.quadraticCurveTo(ex, ey - size * 0.02, ex + size * 0.17, ey - size * 0.1);
      ctx.stroke();
    } else {
      const er = sp.face === "owl" ? size * 0.17 : size * 0.115;
      if (sp.face !== "owl" && sp.marking !== "pandaPatches") {
        ellipse(ctx, ex, ey, size * 0.19, size * 0.23);
        fillStroke(ctx, "#ffffff", 3);
      }
      circle(ctx, ex + 2.5, ey + 1.5, er);
      ctx.fillStyle = sp.marking === "pandaPatches" ? "#ffffff" : INK;
      ctx.fill();
      if (sp.marking === "pandaPatches") {
        circle(ctx, ex + 2.5, ey + 1.5, er * 0.62);
        ctx.fillStyle = INK;
        ctx.fill();
      }
      circle(ctx, ex + 2.5 + er * 0.38, ey + 1.5 - er * 0.42, er * 0.34);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      // eyelash flick
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex + dir * size * 0.16, ey - size * 0.16);
      ctx.quadraticCurveTo(ex + dir * size * 0.24, ey - size * 0.22, ex + dir * size * 0.27, ey - size * 0.15);
      ctx.stroke();
    }
  }

  // muzzle / beak / nose
  const mouthY = cy + size * 0.2;
  if (sp.face === "snout") {
    ellipse(ctx, 0, cy + size * 0.22, size * 0.36, size * 0.27);
    fillStroke(ctx, C.belly, 3.5);
    ellipse(ctx, 0, cy + size * 0.1, size * 0.13, size * 0.09);
    fillStroke(ctx, sp.id === "dragon" ? C.dark : INK, 2.5);
    if (sp.id === "dragon") {
      for (const dir of [-1, 1]) {
        circle(ctx, dir * size * 0.07, cy + size * 0.1, 2.6);
        ctx.fillStyle = INK;
        ctx.fill();
      }
    }
  } else if (sp.face === "beak") {
    const beakY = sp.face === "beak" && sp.id === "penguin" ? cy + size * 0.02 : cy + size * 0.08;
    ctx.beginPath();
    ctx.moveTo(-size * 0.17, beakY);
    ctx.quadraticCurveTo(0, beakY - size * 0.1, size * 0.17, beakY);
    ctx.quadraticCurveTo(0, beakY + size * 0.3, -size * 0.17, beakY);
    ctx.closePath();
    fillStroke(ctx, C.accent, 3.5);
    ctx.strokeStyle = "rgba(38,20,66,0.5)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-size * 0.13, beakY + size * 0.05);
    ctx.quadraticCurveTo(0, beakY + size * 0.12, size * 0.13, beakY + size * 0.05);
    ctx.stroke();
  } else if (sp.face === "cat" || sp.face === "bunny") {
    ctx.beginPath();
    ctx.moveTo(-6, cy + size * 0.08);
    ctx.lineTo(6, cy + size * 0.08);
    ctx.lineTo(0, cy + size * 0.08 + 8);
    ctx.closePath();
    fillStroke(ctx, "#ff8fab", 2.5);
    if (sp.face === "cat") {
      ctx.strokeStyle = "rgba(42,26,74,0.55)";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      for (const dir of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(dir * size * 0.34, cy + size * (0.1 + i * 0.09));
          ctx.lineTo(dir * size * 0.78, cy + size * (0.02 + i * 0.13));
          ctx.stroke();
        }
      }
    }
  } else if (sp.face === "owl") {
    ctx.beginPath();
    ctx.moveTo(-size * 0.12, cy + size * 0.12);
    ctx.lineTo(size * 0.12, cy + size * 0.12);
    ctx.lineTo(0, cy + size * 0.3);
    ctx.closePath();
    fillStroke(ctx, C.accent, 3);
  }

  // mouth
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  if (sp.face === "beak" || sp.face === "owl") {
    // beak already drawn
  } else if (mood === "happy") {
    ctx.beginPath();
    ctx.ellipse(0, mouthY, size * 0.2, size * 0.17, 0, 0, Math.PI);
    ctx.closePath();
    fillStroke(ctx, "#7a2b3a", 3.5);
    ctx.beginPath();
    ctx.ellipse(0, mouthY + size * 0.09, size * 0.11, size * 0.07, 0, 0, Math.PI);
    ctx.fillStyle = "#ff8fab";
    ctx.fill();
  } else if (mood === "hungry") {
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const px = -size * 0.18 + (i / 4) * size * 0.36;
      const py = mouthY + size * 0.08 + (i % 2 === 0 ? 0 : 5);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else if (mood === "dead") {
    ctx.beginPath();
    ctx.moveTo(-size * 0.12, mouthY + size * 0.06);
    ctx.lineTo(size * 0.12, mouthY + size * 0.06);
    ctx.stroke();
  } else if (sp.face === "cat" || sp.face === "bunny") {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * size * 0.11, mouthY - size * 0.04, size * 0.11, Math.PI * 0.15, Math.PI * 0.95);
      ctx.stroke();
    }
    if (sp.face === "bunny") {
      ctx.beginPath();
      ctx.roundRect(-7, mouthY + size * 0.05, 14, 13, 3);
      fillStroke(ctx, "#ffffff", 2.5);
      ctx.strokeStyle = "rgba(42,26,74,0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, mouthY + size * 0.05);
      ctx.lineTo(0, mouthY + size * 0.05 + 13);
      ctx.stroke();
    }
  } else if (sp.face === "frog") {
    ctx.beginPath();
    ctx.arc(0, cy + size * 0.02, size * 0.42, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, mouthY - size * 0.08, size * 0.18, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
    if (sp.id === "bat") {
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * size * 0.14 - 4, mouthY + size * 0.02);
        ctx.lineTo(dir * size * 0.14, mouthY + size * 0.16);
        ctx.lineTo(dir * size * 0.14 + 4, mouthY + size * 0.02);
        ctx.closePath();
        fillStroke(ctx, "#ffffff", 2);
      }
    }
  }

  if (mood !== "dead" && sp.id !== "panda") cheeks(ctx, size, cy, sp.face === "frog" ? 0.72 : 0.64);
}

function drawPet(
  ctx: Ctx,
  x: number,
  groundY: number,
  sp: SpeciesDef,
  stage: number,
  mood: PetMood,
  scale: number,
  blink: boolean,
  silhouette: boolean,
) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);
  const detail = !silhouette;
  const C = petPalette(sp, mood, silhouette);

  if (stage === 0) {
    drawEgg(ctx, sp, mood, silhouette);
    ctx.restore();
    return;
  }

  const size = STAGE_SIZE[stage] ?? 41;
  const fs = FEATURE_SCALE[stage] ?? 1;
  const ws = WING_SCALE[stage] ?? 1;
  const dims =
    sp.shape === "tall"
      ? { rx: size * 0.9, ry: size * 1.1 }
      : sp.shape === "wide"
        ? { rx: size * 1.14, ry: size * 0.94 }
        : sp.shape === "dome"
          ? { rx: size * 1.04, ry: size * 1.0 }
          : sp.shape === "square"
            ? { rx: size * 0.97, ry: size * 0.99 }
            : sp.shape === "pear"
              ? { rx: size * 0.94, ry: size * 1.06 }
              : { rx: size, ry: size * 1.02 };
  const { rx, ry } = dims;
  const feetH = sp.shape === "dome" ? 16 : 9;
  const cy = -ry - feetH;

  // rarity aura (epic/legendary shine from baby stage) + evolution ring
  if (detail && mood !== "dead" && (sp.rarity === "epic" || sp.rarity === "legendary")) {
    rarityAura(
      ctx,
      cy,
      size,
      sp.rarity === "legendary" ? "#ffb340" : C.accent,
      (sp.rarity === "legendary" ? 1.1 : 0.75) + stage * 0.08,
    );
  }
  if (detail && stage >= 3 && mood !== "dead") {
    ctx.save();
    if (stage >= 4) {
      const glow = ctx.createRadialGradient(0, cy, 10, 0, cy, size * 2.1);
      glow.addColorStop(0, "rgba(255,210,63,0.4)");
      glow.addColorStop(1, "rgba(255,210,63,0)");
      ctx.fillStyle = glow;
      circle(ctx, 0, cy, size * 2.1);
      ctx.fill();
      ctx.fillStyle = "#ffe66d";
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        star(ctx, Math.cos(a) * size * 1.55, cy + Math.sin(a) * size * 1.35, 7);
        ctx.fill();
      }
    }
    ctx.strokeStyle = stage >= 4 ? "rgba(255,210,63,0.85)" : "rgba(255,255,255,0.4)";
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 8]);
    ellipse(ctx, 0, -4, size * 1.35, size * 0.3);
    ctx.stroke();
    ctx.restore();
  }

  // legend cape flowing behind the body
  if (detail && stage >= 4 && mood !== "dead") {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.35, cy - ry * 0.55);
      ctx.bezierCurveTo(dir * rx * 1.5, cy - ry * 0.35, dir * rx * 1.55, cy + ry * 0.55, dir * rx * 1.18, -2);
      ctx.bezierCurveTo(dir * rx * 0.8, cy + ry * 0.6, dir * rx * 0.55, cy + ry * 0.1, dir * rx * 0.42, cy - ry * 0.2);
      ctx.closePath();
      fillStroke(ctx, bodyGradient(ctx, cy - ry, 0, C.accent, C.dark), 3.5);
      ctx.strokeStyle = "rgba(255,210,63,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(dir * rx * 1.18, -2);
      ctx.bezierCurveTo(dir * rx * 1.5, cy + ry * 0.5, dir * rx * 1.48, cy - ry * 0.3, dir * rx * 0.4, cy - ry * 0.52);
      ctx.stroke();
    }
  }

  drawPetTail(ctx, sp, C, size, cy, fs, detail);
  drawPetWings(ctx, sp, C, size, cy, ws, detail);

  // unicorn mane locks behind body
  if (sp.ears === "mane") {
    const cols = ["#ff8fab", "#b388ff", "#7dd8f0"];
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(dir * size * (0.52 + i * 0.14), cy - ry * 0.82 + i * 6);
        ctx.quadraticCurveTo(dir * size * (1.12 + i * 0.08), cy - ry * 0.2, dir * size * (0.98 - i * 0.06), cy + ry * (0.55 + i * 0.14));
        ctx.quadraticCurveTo(dir * size * 0.72, cy + ry * 0.1, dir * size * (0.55 + i * 0.1), cy - ry * 0.4);
        ctx.closePath();
        fillStroke(ctx, detail ? (cols[(i + (dir > 0 ? 1 : 0)) % 3] ?? C.accent2) : C.body, 3.5);
      }
    }
  }

  // turtle shell behind body
  if (sp.marking === "shell") {
    ellipse(ctx, 0, cy + size * 0.1, rx * 1.24, ry * 1.14);
    fillStroke(ctx, C.accent);
    if (detail) {
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 3.5;
      for (const [hx, hy, hr] of [[-rx * 0.95, cy - ry * 0.4, 15], [rx * 0.95, cy - ry * 0.4, 15], [-rx * 1.05, cy + ry * 0.35, 13], [rx * 1.05, cy + ry * 0.35, 13], [0, cy - ry * 1.02, 14]] as const) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = hx + Math.cos(a) * hr;
          const py = hy + Math.sin(a) * hr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  drawPetEars(ctx, sp, C, size, cy, ry, fs, detail);

  // feet / flippers
  if (sp.shape !== "dome") {
    const footColor = sp.id === "penguin" || sp.id === "owl" ? C.accent : sp.id === "panda" ? C.dark : C.dark;
    for (const dir of [-1, 1]) {
      ellipse(ctx, dir * rx * 0.46, -5, rx * 0.3, 9);
      fillStroke(ctx, footColor, 3.5);
      if (detail && sp.id !== "penguin" && sp.id !== "owl") {
        ctx.strokeStyle = "rgba(38,20,66,0.45)";
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        for (const toe of [-0.12, 0.05]) {
          ctx.beginPath();
          ctx.moveTo(dir * rx * 0.46 + toe * rx, -11);
          ctx.lineTo(dir * rx * 0.46 + toe * rx, -4);
          ctx.stroke();
        }
      }
    }
  }

  // body
  petBodyPath(ctx, sp, rx, ry, cy);
  fillStroke(ctx, bodyGradient(ctx, cy - ry, cy + ry, C.body, C.dark), 5);

  // markings clipped to body
  if (detail) {
    ctx.save();
    petBodyPath(ctx, sp, rx - 2, ry - 2, cy);
    ctx.clip();
    if (sp.marking === "beeStripes") {
      ctx.fillStyle = C.accent;
      for (const yy of [cy + ry * 0.08, cy + ry * 0.52]) {
        ctx.beginPath();
        ctx.ellipse(0, yy, rx * 1.05, ry * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sp.marking === "stripes") {
      ctx.strokeStyle = C.dark;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.globalAlpha = 0.75;
      for (const sx of [-0.4, 0, 0.4]) {
        ctx.beginPath();
        ctx.moveTo(sx * rx * 1.4, cy - ry * 1.02);
        ctx.quadraticCurveTo(sx * rx * 1.5, cy - ry * 0.72, sx * rx * 1.35, cy - ry * 0.55);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (sp.marking === "spots") {
      ctx.fillStyle = C.dark;
      ctx.globalAlpha = 0.4;
      for (const [sx, sy, r] of [[-0.62, -0.5, 8], [0.66, -0.34, 7], [-0.72, 0.28, 7], [0.6, 0.5, 8], [0.1, -0.78, 6]] as const) {
        circle(ctx, sx * rx, cy + sy * ry, r);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (sp.id === "deer") {
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = 0.85;
        for (const [sx, sy] of [[-0.55, 0.42], [0.5, 0.3], [-0.3, 0.66], [0.34, 0.64]] as const) {
          circle(ctx, sx * rx, cy + sy * ry, 5.5);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      if (sp.id === "jellyfish") {
        ctx.fillStyle = "#ffffff";
        for (const [sx, sy, r] of [[-0.4, -0.55, 5], [0.35, -0.7, 4], [0.62, -0.15, 4.5]] as const) {
          star(ctx, sx * rx, cy + sy * ry, r + 3);
          ctx.fill();
        }
      }
    } else if (sp.marking === "penguinFace") {
      ellipse(ctx, 0, cy - ry * 0.28, rx * 0.72, ry * 0.55);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    } else if (sp.marking === "cheekFluff") {
      ctx.fillStyle = C.belly;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * rx * 0.98, cy - ry * 0.05);
        ctx.quadraticCurveTo(dir * rx * 0.55, cy + ry * 0.28, dir * rx * 0.62, cy + ry * 0.62);
        ctx.quadraticCurveTo(dir * rx * 0.92, cy + ry * 0.55, dir * rx * 0.98, cy + ry * 0.3);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // belly
  if (sp.marking !== "screen" && sp.id !== "panda" && sp.shape !== "dome") {
    ellipse(ctx, 0, cy + ry * 0.48, rx * 0.54, ry * 0.42);
    fillStroke(ctx, C.belly, 3);
    if (detail && sp.marking === "bellyScales") {
      ctx.strokeStyle = "rgba(217,165,20,0.65)";
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, cy + ry * (0.3 + i * 0.24), rx * (0.4 - i * 0.05), Math.PI * 0.2, Math.PI * 0.8);
        ctx.stroke();
      }
    }
    if (detail && sp.marking === "bellyFeathers") {
      ctx.strokeStyle = "rgba(124,79,51,0.45)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      for (let row = 0; row < 3; row++) {
        for (const fx of [-0.26, 0, 0.26]) {
          ctx.beginPath();
          ctx.arc(fx * rx, cy + ry * (0.34 + row * 0.22), rx * 0.15, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
        }
      }
    }
    if (detail && sp.marking === "shell") {
      ctx.strokeStyle = "rgba(160,120,40,0.6)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, cy + ry * 0.12);
      ctx.lineTo(0, cy + ry * 0.86);
      ctx.stroke();
      for (const yy of [0.36, 0.6]) {
        ctx.beginPath();
        ctx.moveTo(-rx * 0.44, cy + ry * yy);
        ctx.quadraticCurveTo(0, cy + ry * (yy + 0.1), rx * 0.44, cy + ry * yy);
        ctx.stroke();
      }
    }
  }
  if (sp.marking === "screen" && detail) {
    // robot chest panel with heart meter
    ctx.beginPath();
    ctx.roundRect(-rx * 0.42, cy + ry * 0.3, rx * 0.84, ry * 0.52, 12);
    fillStroke(ctx, C.belly, 3.5);
    heartPath(ctx, 0, cy + ry * 0.52, 11);
    ctx.fillStyle = "#ff5d73";
    ctx.fill();
    ctx.fillStyle = C.accent;
    for (let i = 0; i < 3; i++) {
      circle(ctx, -16 + i * 16, cy + ry * 0.74, 4);
      ctx.fill();
    }
  }

  // tentacles (octopus / jellyfish)
  if (sp.shape === "dome") {
    const tentacleColor = C.dark;
    const count = sp.id === "jellyfish" ? 5 : 4;
    for (let i = 0; i < count; i++) {
      const tx = -rx * 0.72 + (i / (count - 1)) * rx * 1.44;
      ctx.strokeStyle = tentacleColor;
      ctx.lineWidth = sp.id === "jellyfish" ? 8 : 13;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tx, cy + ry * 0.66);
      ctx.quadraticCurveTo(tx + (i % 2 === 0 ? 9 : -9), cy + ry * 0.95, tx + (i % 2 === 0 ? -4 : 4), -3);
      ctx.stroke();
      if (detail && sp.id === "octopus") {
        ctx.fillStyle = C.belly;
        circle(ctx, tx + 3, cy + ry * 0.92, 3.5);
        ctx.fill();
      }
    }
    // dome rim highlight band
    if (detail) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, cy + ry * 0.6, rx * 0.9, ry * 0.24, 0, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.restore();
    }
  }

  // mushroom cap
  if (sp.marking === "cap") {
    ctx.beginPath();
    ctx.moveTo(-rx * 1.28, cy - ry * 0.52);
    ctx.bezierCurveTo(-rx * 1.24, cy - ry * 1.42, -rx * 0.5, cy - ry * 1.62, 0, cy - ry * 1.62);
    ctx.bezierCurveTo(rx * 0.5, cy - ry * 1.62, rx * 1.24, cy - ry * 1.42, rx * 1.28, cy - ry * 0.52);
    ctx.quadraticCurveTo(0, cy - ry * 0.3, -rx * 1.28, cy - ry * 0.52);
    ctx.closePath();
    fillStroke(ctx, C.accent, 5);
    if (detail) {
      ctx.fillStyle = "#ffffff";
      for (const [sx, sy, r] of [[-0.62, -1.18, 11], [0.3, -1.34, 13], [0.78, -0.95, 9], [-0.15, -0.92, 8]] as const) {
        ellipse(ctx, sx * rx, cy + sy * ry, r, r * 0.78);
        ctx.fill();
      }
      gloss(ctx, -rx * 0.55, cy - ry * 1.32, 14, 8);
    }
  }

  // frog eye bumps (behind face pupils)
  if (sp.id === "frog") {
    for (const dir of [-1, 1]) {
      circle(ctx, dir * size * 0.44, cy - ry + size * 0.1, size * 0.27);
      fillStroke(ctx, C.body, 4);
    }
  }

  // arms / side wings / flippers
  if (sp.wings === "side") {
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * rx * 0.92, cy + ry * 0.05);
      ctx.rotate(dir * 0.5);
      ellipse(ctx, 0, ry * 0.28, rx * 0.24, ry * 0.5);
      fillStroke(ctx, C.dark, 4);
      ctx.restore();
    }
  } else if (sp.shape !== "dome" && sp.id !== "turtle") {
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * rx * 0.94, cy + ry * 0.32);
      ctx.rotate(dir * 0.65);
      ellipse(ctx, 0, ry * 0.2, rx * 0.2, ry * 0.34);
      fillStroke(ctx, sp.id === "panda" ? C.dark : C.body, 3.5);
      ctx.restore();
    }
  } else if (sp.id === "turtle") {
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * rx * 1.02, cy + ry * 0.42);
      ctx.rotate(dir * 0.9);
      ellipse(ctx, 0, ry * 0.16, rx * 0.18, ry * 0.36);
      fillStroke(ctx, C.body, 3.5);
      ctx.restore();
    }
  }

  if (detail) {
    const material: MaterialKind =
      sp.id === "robot"
        ? "metal"
        : sp.id === "owl" || sp.id === "penguin" || sp.id === "phoenix"
          ? "feather"
          : sp.id === "dragon" || sp.id === "turtle" || sp.id === "frog" || sp.id === "axolotl"
            ? "scale"
            : sp.id === "mushroom" || sp.id === "deer"
              ? "leaf"
              : sp.id === "jellyfish" || sp.id === "octopus"
                ? "bubble"
                : sp.id === "unicorn"
                  ? "crystal"
                  : "fur";
    materialDetail(ctx, () => petBodyPath(ctx, sp, rx - 2, ry - 2, cy), material, rx, ry, cy, C.dark, C.accent, hashCode(sp.id));
    premiumShading(ctx, () => petBodyPath(ctx, sp, rx - 2, ry - 2, cy), rx, ry, cy, C.accent);
    drawPetFace(ctx, sp, C, size, cy, ry, mood, blink);
    if (sp.marking === "star") {
      star(ctx, -rx * 0.58, cy - ry * 0.42, 9);
      fillStroke(ctx, C.accent, 2.5);
    }
    gloss(ctx, -rx * 0.48, cy - ry * 0.62, rx * 0.2, ry * 0.13);
  }

  // evolution accessories — each stage visibly gains gear, not just size
  if (detail && mood !== "dead" && sp.marking !== "cap") {
    if (stage === 1) {
      // baby sprout
      ctx.strokeStyle = "#2f8f3e";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, cy - ry * 0.98);
      ctx.quadraticCurveTo(2, cy - ry * 1.14, 7, cy - ry * 1.2);
      ctx.stroke();
      ellipse(ctx, 14, cy - ry * 1.22, 11, 6, -0.5);
      fillStroke(ctx, "#57cc99", 2.5);
      ellipse(ctx, -7, cy - ry * 1.17, 9, 5, 0.5);
      fillStroke(ctx, "#7ed957", 2.5);
    } else if (stage === 2) {
      // child collar with gem
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.ellipse(0, cy + ry * 0.62, rx * 0.52, ry * 0.3, 0, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      star(ctx, 0, cy + ry * 0.92, 9);
      fillStroke(ctx, "#ffd23f", 2.5);
    } else if (stage === 3) {
      // teen gem pendant
      ctx.strokeStyle = "rgba(255,210,63,0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, cy + ry * 0.55, rx * 0.46, ry * 0.34, 0, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, cy + ry * 0.82);
      ctx.lineTo(10, cy + ry * 0.97);
      ctx.lineTo(0, cy + ry * 1.12);
      ctx.lineTo(-10, cy + ry * 0.97);
      ctx.closePath();
      fillStroke(ctx, C.accent, 2.5);
      gloss(ctx, -3, cy + ry * 0.92, 3.5, 5);
    } else if (stage >= 4) {
      // legend halo
      ctx.save();
      ctx.shadowColor = "#ffd23f";
      ctx.shadowBlur = 12;
      ctx.strokeStyle = "#ffd23f";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, cy - ry * 1.34, rx * 0.52, ry * 0.14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // teen bow accessory / legend crown
  if (detail && stage === 3 && mood !== "dead") {
    const bowY = sp.marking === "cap" ? cy - ry * 1.5 : cy - ry * 0.92;
    bow(ctx, rx * 0.62, bowY, 10, sp.id === "robot" ? C.accent2 : "#ff5d73");
  }
  if (detail && stage >= 4 && mood !== "dead") {
    const crownY = sp.marking === "cap" ? cy - ry * 1.66 : sp.ears === "crest" || sp.ears === "mane" ? cy - ry - 34 * fs : cy - ry - 8;
    crown(ctx, 0, crownY, size * 0.42);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// MONSTER DRAWING — 34 archetypes, deterministic per word.
// IT words map to the cyber set (robot/bug/server/drone/virus/chip/...);
// general words map to the fantasy set. Palette/eyes/accessory vary by hash
// so even repeated archetypes look different, and a 10-monster session
// feels varied while the same word always keeps the same monster.
// ---------------------------------------------------------------------------

type MonsterShape = "round" | "square" | "dome" | "wide" | "tall" | "ghost" | "rock" | "pumpkin" | "skull" | "server" | "chip" | "pear";
type MonsterMouth = "teeth" | "fangs" | "grin" | "o" | "beak" | "none";

interface MonsterArchetype {
  id: string;
  cyber?: boolean;
  shape: MonsterShape;
  eyes: 1 | 2 | 3;
  horns: "none" | "one" | "two" | "curved";
  wings: "none" | "bat" | "feather" | "bee";
  mouth: MonsterMouth;
  extra: string;
  palettes: Array<[string, string, string]>; // main, dark, accent
}

const MONSTER_ARCHETYPES: MonsterArchetype[] = [
  // --- cyber / IT set ---
  { id: "robot", cyber: true, shape: "square", eyes: 2, horns: "none", wings: "none", mouth: "grin", extra: "antennaPanel",
    palettes: [["#8fa3c7", "#5a6f99", "#35e0c8"], ["#b388ff", "#7c4dff", "#ffe66d"], ["#7dd8f0", "#3a8fb7", "#ff8fab"]] },
  { id: "bug", cyber: true, shape: "wide", eyes: 2, horns: "none", wings: "bee", mouth: "teeth", extra: "beetle",
    palettes: [["#5ec962", "#2f8f3e", "#1d5c28"], ["#ff8a5c", "#d1542a", "#7a2b12"], ["#4cc9f0", "#2b7fd4", "#173f6e"]] },
  { id: "server", cyber: true, shape: "server", eyes: 2, horns: "none", wings: "none", mouth: "grin", extra: "serverLights",
    palettes: [["#4a5578", "#2e3654", "#35e0c8"], ["#5b4a8a", "#3a2d63", "#ffb340"], ["#33555e", "#1e363d", "#7dd8f0"]] },
  { id: "drone", cyber: true, shape: "round", eyes: 1, horns: "none", wings: "none", mouth: "none", extra: "propellers",
    palettes: [["#aab6cc", "#6d7d9c", "#ff5d73"], ["#ffd93d", "#d9a514", "#4a3520"], ["#8affd1", "#3aa97e", "#1d5c44"]] },
  { id: "virus", cyber: true, shape: "round", eyes: 3, horns: "none", wings: "none", mouth: "teeth", extra: "spikes",
    palettes: [["#9be15d", "#5da83a", "#2f6b1d"], ["#f15bb5", "#b5179e", "#6e0f5e"], ["#ffb340", "#e07a1f", "#8a4a0f"]] },
  { id: "chip", cyber: true, shape: "chip", eyes: 2, horns: "none", wings: "none", mouth: "grin", extra: "chipPins",
    palettes: [["#2f9e6e", "#1d6b48", "#ffe66d"], ["#3d5a99", "#273d6e", "#7dd8f0"], ["#7c3aed", "#5325a8", "#ff8fab"]] },
  { id: "cyberCat", cyber: true, shape: "round", eyes: 2, horns: "none", wings: "none", mouth: "fangs", extra: "catEarsBell",
    palettes: [["#3d3d5c", "#262640", "#35e0c8"], ["#6d4bd8", "#4c2fd6", "#ffe66d"], ["#b8456e", "#8a2c4f", "#7dd8f0"]] },
  { id: "golemBot", cyber: true, shape: "rock", eyes: 2, horns: "none", wings: "none", mouth: "teeth", extra: "crystalCore",
    palettes: [["#8d99ae", "#5c677d", "#4cc9f0"], ["#a98a6d", "#7a5f45", "#ffb340"], ["#7a8a99", "#4f5e6b", "#8affd1"]] },
  // --- fantasy / general set ---
  { id: "slime", shape: "dome", eyes: 2, horns: "none", wings: "none", mouth: "o", extra: "slimeDrip",
    palettes: [["#6ee7a0", "#34b96b", "#d8ffe8"], ["#7dd8f0", "#3aa7c9", "#e0f7ff"], ["#ffb3d9", "#f278b8", "#ffe5f2"]] },
  { id: "ghost", shape: "ghost", eyes: 2, horns: "none", wings: "none", mouth: "o", extra: "ghostArms",
    palettes: [["#eef2ff", "#b9c4e8", "#7c8fd6"], ["#d8fff2", "#93d8c2", "#3aa97e"], ["#ffe5f2", "#f2a9c9", "#d65c96"]] },
  { id: "mushroom", shape: "pear", eyes: 2, horns: "none", wings: "none", mouth: "teeth", extra: "mushroomCap",
    palettes: [["#ffe0bd", "#e0aa72", "#e5486c"], ["#e8f6d8", "#a9cf8a", "#5da83a"], ["#e6dbff", "#b39ddb", "#7c4dff"]] },
  { id: "crab", shape: "wide", eyes: 2, horns: "none", wings: "none", mouth: "teeth", extra: "crabClaws",
    palettes: [["#ff7a59", "#d14d2e", "#ffd9c9"], ["#ff9f43", "#e06f1f", "#fff0dd"], ["#4cc9f0", "#2b7fd4", "#dff4ff"]] },
  { id: "bat", shape: "round", eyes: 2, horns: "none", wings: "bat", mouth: "fangs", extra: "batEars",
    palettes: [["#6d4bd8", "#4c2fd6", "#ff8fab"], ["#3d3d5c", "#262640", "#b388ff"], ["#8a4a6e", "#63334e", "#ffb3d9"]] },
  { id: "golem", shape: "rock", eyes: 2, horns: "none", wings: "none", mouth: "teeth", extra: "rockCracks",
    palettes: [["#9a8a7a", "#6e5f4f", "#ffb340"], ["#8d99ae", "#5c677d", "#4cc9f0"], ["#a9744f", "#7c4f33", "#ffd166"]] },
  { id: "serpent", shape: "dome", eyes: 2, horns: "two", wings: "none", mouth: "fangs", extra: "serpentCoil",
    palettes: [["#57cc99", "#2a9d6e", "#ffe66d"], ["#7c5cff", "#5536c9", "#8affd1"], ["#ff8a5c", "#d1542a", "#ffe9b8"]] },
  { id: "imp", shape: "round", eyes: 2, horns: "curved", wings: "bat", mouth: "grin", extra: "impTail",
    palettes: [["#ff5d73", "#c9184a", "#ffd23f"], ["#b388ff", "#7c4dff", "#ffe66d"], ["#ff9f43", "#e06f1f", "#7a2b12"]] },
  { id: "spider", shape: "round", eyes: 3, horns: "none", wings: "none", mouth: "fangs", extra: "spiderLegs",
    palettes: [["#4a3a5c", "#2e2340", "#ff5d73"], ["#5c3a3a", "#3d2626", "#ffb340"], ["#33555e", "#1e363d", "#8affd1"]] },
  { id: "jellyfish", shape: "dome", eyes: 2, horns: "none", wings: "none", mouth: "o", extra: "jellyTentacles",
    palettes: [["#ffb3d9", "#f278b8", "#fff0f7"], ["#7dd8f0", "#3aa7c9", "#e0f7ff"], ["#c3a6ff", "#8b6cf0", "#f0e8ff"]] },
  { id: "plant", shape: "round", eyes: 2, horns: "none", wings: "none", mouth: "teeth", extra: "plantFlower",
    palettes: [["#6abf4b", "#42852c", "#ff8fab"], ["#3aa97e", "#24735a", "#ffe66d"], ["#9be15d", "#5da83a", "#ff5d73"]] },
  { id: "crystal", shape: "rock", eyes: 1, horns: "none", wings: "none", mouth: "grin", extra: "crystalShards",
    palettes: [["#7dd8f0", "#3aa7c9", "#e0f7ff"], ["#c3a6ff", "#8b6cf0", "#f0e8ff"], ["#8affd1", "#3aa97e", "#eafff5"]] },
  { id: "pirate", shape: "round", eyes: 2, horns: "none", wings: "none", mouth: "grin", extra: "pirateHat",
    palettes: [["#ffb98a", "#e08a52", "#2b2f4a"], ["#a9d6a5", "#6fae6a", "#7a2b12"], ["#d9c2a3", "#b3946e", "#33555e"]] },
  { id: "ninja", shape: "round", eyes: 2, horns: "none", wings: "none", mouth: "none", extra: "ninjaMask",
    palettes: [["#3d3d5c", "#262640", "#ff5d73"], ["#5c2e3e", "#3d1e2a", "#ffb340"], ["#274156", "#182a3a", "#7dd8f0"]] },
  { id: "mage", shape: "tall", eyes: 2, horns: "none", wings: "none", mouth: "grin", extra: "wizardHat",
    palettes: [["#7c5cff", "#5536c9", "#ffe66d"], ["#3d5a99", "#2b3f6e", "#ffd23f"], ["#8a4a8e", "#633463", "#8affd1"]] },
  { id: "knight", shape: "square", eyes: 2, horns: "none", wings: "none", mouth: "none", extra: "knightHelmet",
    palettes: [["#b9c4d8", "#7d8fb3", "#ff5d73"], ["#d8c9a3", "#ab9464", "#7c5cff"], ["#9ad1c8", "#5ea89c", "#ffb340"]] },
  { id: "dragonWhelp", shape: "round", eyes: 2, horns: "two", wings: "feather", mouth: "teeth", extra: "dragonTail",
    palettes: [["#ff7a59", "#d14d2e", "#ffe9b8"], ["#57cc99", "#2a9d6e", "#fff1c9"], ["#b388ff", "#7c4dff", "#ffe5f2"]] },
  { id: "cyclops", shape: "tall", eyes: 1, horns: "one", wings: "none", mouth: "teeth", extra: "cyclopsBrow",
    palettes: [["#f2b880", "#d18a4a", "#7a4a1f"], ["#a9d6a5", "#6fae6a", "#2f5c2a"], ["#c3a6ff", "#8b6cf0", "#4c2fd6"]] },
  { id: "pumpkin", shape: "pumpkin", eyes: 2, horns: "none", wings: "none", mouth: "grin", extra: "pumpkinFace",
    palettes: [["#ff9f43", "#e06f1f", "#3a7d2c"], ["#ffb340", "#e07a1f", "#5da83a"], ["#f2784b", "#c24e24", "#42852c"]] },
  { id: "snowman", shape: "round", eyes: 2, horns: "none", wings: "none", mouth: "grin", extra: "snowman",
    palettes: [["#f4f9ff", "#c4d8ee", "#ff8a3d"], ["#e0f7ff", "#a9d4ee", "#e5486c"], ["#eef2ff", "#b9c4e8", "#7c5cff"]] },
  { id: "lava", shape: "rock", eyes: 2, horns: "two", wings: "none", mouth: "teeth", extra: "lavaCracks",
    palettes: [["#4a3436", "#2e1f21", "#ff7a2e"], ["#5c3a2e", "#3d2620", "#ffb340"], ["#3d2b4a", "#271b33", "#ff5d73"]] },
  { id: "squid", shape: "dome", eyes: 2, horns: "none", wings: "none", mouth: "o", extra: "squidFins",
    palettes: [["#ff8fab", "#e5486c", "#ffe5ee"], ["#4cc9f0", "#2b7fd4", "#dff4ff"], ["#b388ff", "#7c4dff", "#f0e8ff"]] },
  { id: "wasp", shape: "round", eyes: 2, horns: "none", wings: "bee", mouth: "teeth", extra: "waspStripes",
    palettes: [["#ffd93d", "#e0a81f", "#4a3520"], ["#ff9f43", "#e06f1f", "#5b3a29"], ["#c3e86b", "#8ab83a", "#33511a"]] },
  { id: "skull", shape: "skull", eyes: 2, horns: "none", wings: "none", mouth: "teeth", extra: "skullFace",
    palettes: [["#f7f3e8", "#d8cfb8", "#8a7a5c"], ["#e8f6f0", "#bcd8cc", "#4a7a66"], ["#f2e8ff", "#cfbce8", "#6d4bd8"]] },
  { id: "frogMonster", shape: "wide", eyes: 2, horns: "none", wings: "none", mouth: "grin", extra: "frogStalks",
    palettes: [["#5ec962", "#2f8f3e", "#ffe66d"], ["#3aa97e", "#24735a", "#ffb3d9"], ["#9be15d", "#5da83a", "#fff3c4"]] },
  { id: "owlMonster", shape: "tall", eyes: 2, horns: "none", wings: "feather", mouth: "beak", extra: "owlTufts",
    palettes: [["#8a6a9e", "#5f4770", "#ffb340"], ["#6d7d9c", "#47536b", "#ffe66d"], ["#a9744f", "#7c4f33", "#ffd166"]] },
  { id: "catYokai", shape: "round", eyes: 2, horns: "none", wings: "none", mouth: "fangs", extra: "catEarsBell",
    palettes: [["#ffb98a", "#e08a52", "#e5486c"], ["#d8d8e8", "#a3a3c2", "#7c5cff"], ["#8affd1", "#3aa97e", "#ffe66d"]] },
  { id: "flowerFairy", shape: "round", eyes: 2, horns: "none", wings: "bee", mouth: "grin", extra: "flowerCrown",
    palettes: [["#ffb3d9", "#f278b8", "#ffe66d"], ["#c3a6ff", "#8b6cf0", "#8affd1"], ["#ffd9a3", "#e8a85c", "#ff8fab"]] },
];

export const MONSTER_ARCHETYPE_COUNT = MONSTER_ARCHETYPES.length;

export function monsterArchetypeFor(word: string, category: "general" | "it"): MonsterArchetype {
  const pool = MONSTER_ARCHETYPES.filter((a) => (category === "it" ? a.cyber : !a.cyber));
  const hash = hashCode(word);
  return pool[hash % pool.length] ?? MONSTER_ARCHETYPES[0]!;
}

function monsterBodyPath(ctx: Ctx, shape: MonsterShape, rx: number, ry: number, cy: number) {
  ctx.beginPath();
  switch (shape) {
    case "square":
    case "chip":
      ctx.roundRect(-rx, cy - ry, rx * 2, ry * 2, shape === "chip" ? 14 : rx * 0.4);
      break;
    case "server":
      ctx.roundRect(-rx * 0.82, cy - ry * 1.18, rx * 1.64, ry * 2.3, 16);
      break;
    case "dome":
      ctx.moveTo(-rx, cy + ry * 0.78);
      ctx.bezierCurveTo(-rx, cy - ry * 0.5, -rx * 0.55, cy - ry, 0, cy - ry);
      ctx.bezierCurveTo(rx * 0.55, cy - ry, rx, cy - ry * 0.5, rx, cy + ry * 0.78);
      for (let i = 0; i < 4; i++) {
        const x1 = rx - ((i + 0.5) / 4) * rx * 2;
        const x2 = rx - ((i + 1) / 4) * rx * 2;
        ctx.quadraticCurveTo(x1, cy + ry * 1.02, x2, cy + ry * 0.78);
      }
      ctx.closePath();
      break;
    case "ghost":
      ctx.moveTo(-rx, cy + ry * 0.85);
      ctx.bezierCurveTo(-rx, cy - ry * 0.6, -rx * 0.55, cy - ry, 0, cy - ry);
      ctx.bezierCurveTo(rx * 0.55, cy - ry, rx, cy - ry * 0.6, rx, cy + ry * 0.85);
      for (let i = 0; i < 3; i++) {
        const x1 = rx - ((i + 0.5) / 3) * rx * 2;
        const x2 = rx - ((i + 1) / 3) * rx * 2;
        ctx.quadraticCurveTo(x1, cy + ry * 0.55, x2, cy + ry * 0.85);
      }
      ctx.closePath();
      break;
    case "rock": {
      const pts: Array<[number, number]> = [
        [-0.72, -0.78], [-0.25, -1.0], [0.38, -0.94], [0.82, -0.6], [0.98, -0.05],
        [0.85, 0.62], [0.4, 0.98], [-0.35, 1.0], [-0.85, 0.6], [-0.98, -0.1],
      ];
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px * rx, cy + py * ry);
        else ctx.lineTo(px * rx, cy + py * ry);
      });
      ctx.closePath();
      break;
    }
    case "pumpkin":
      ctx.ellipse(0, cy, rx * 1.12, ry * 0.94, 0, 0, Math.PI * 2);
      break;
    case "skull":
      ctx.moveTo(-rx * 0.92, cy + ry * 0.3);
      ctx.bezierCurveTo(-rx * 0.98, cy - ry * 0.7, -rx * 0.5, cy - ry, 0, cy - ry);
      ctx.bezierCurveTo(rx * 0.5, cy - ry, rx * 0.98, cy - ry * 0.7, rx * 0.92, cy + ry * 0.3);
      ctx.lineTo(rx * 0.55, cy + ry * 0.42);
      ctx.lineTo(rx * 0.55, cy + ry * 0.95);
      ctx.lineTo(-rx * 0.55, cy + ry * 0.95);
      ctx.lineTo(-rx * 0.55, cy + ry * 0.42);
      ctx.closePath();
      break;
    default:
      ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
  }
}

function drawGrammarBoss(ctx: Ctx, x: number, groundY: number, scale: number, blink: boolean) {
  // Trùm cuối ngữ pháp: a living grimoire — book body, crown, glasses,
  // orbiting rune letters, bookmark tongue. Distinct from every word monster.
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);
  rarityAura(ctx, -52, 52, "#8b6cf0", 1.35);
  rarityAura(ctx, -52, 52, "#ffd23f", 0.6);
  // orbiting runes
  ctx.font = "800 17px 'Baloo 2', sans-serif";
  ctx.textAlign = "center";
  const runes = ["A", "?", "S", "!", "V", "ED", "ING", "THE"];
  runes.forEach((r, i) => {
    const a = (i / runes.length) * Math.PI * 2 + 0.4;
    ctx.fillStyle = i % 2 ? "#ffd23f" : "#b8f3ff";
    ctx.fillText(r, Math.cos(a) * 74, -56 + Math.sin(a) * 58);
  });
  // book cover
  const cover = ctx.createLinearGradient(0, -118, 0, -4);
  cover.addColorStop(0, "#5b3df0");
  cover.addColorStop(1, "#341b8f");
  ctx.beginPath();
  ctx.roundRect(-56, -118, 112, 112, 14);
  fillStroke(ctx, cover, 5);
  // pages
  const page = ctx.createLinearGradient(0, -108, 0, -14);
  page.addColorStop(0, "#fff8e6");
  page.addColorStop(1, "#f3e3bd");
  ctx.beginPath();
  ctx.roundRect(-46, -108, 92, 94, 9);
  fillStroke(ctx, page, 3.5);
  ctx.strokeStyle = "rgba(120,90,40,0.55)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -106);
  ctx.lineTo(0, -16);
  ctx.stroke();
  // text lines
  ctx.strokeStyle = "rgba(90,70,140,0.5)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (const [lx, ly, lw] of [[-38, -92, 30], [-38, -80, 24], [8, -92, 30], [8, -80, 22]] as const) {
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + lw, ly); ctx.stroke();
  }
  // eyes behind glasses
  for (const dir of [-1, 1]) {
    circle(ctx, dir * 21, -58, 13);
    fillStroke(ctx, "rgba(255,255,255,0.25)", 3.5);
    if (blink) {
      ctx.strokeStyle = INK; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(dir * 21 - 6, -58); ctx.lineTo(dir * 21 + 6, -58); ctx.stroke();
    } else {
      circle(ctx, dir * 21, -58, 5.5);
      ctx.fillStyle = INK; ctx.fill();
      circle(ctx, dir * 21 - 2, -61, 1.9);
      ctx.fillStyle = "#ffffff"; ctx.fill();
    }
    // angry brow
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(dir * 32, -76);
    ctx.lineTo(dir * 11, -69);
    ctx.stroke();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-8, -58); ctx.lineTo(8, -58); ctx.stroke();
  // toothy grin + bookmark tongue
  ctx.beginPath();
  ctx.ellipse(0, -32, 22, 11, 0, 0, Math.PI);
  fillStroke(ctx, "#3d1030", 3.5);
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 5; i++) {
    const tx = -16 + i * 8;
    ctx.beginPath();
    ctx.moveTo(tx - 3.4, -32); ctx.lineTo(tx, -23); ctx.lineTo(tx + 3.4, -32);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "#ff5d73";
  ctx.beginPath();
  ctx.moveTo(26, -14); ctx.lineTo(40, -14); ctx.lineTo(40, 8); ctx.lineTo(33, 1); ctx.lineTo(26, 8);
  ctx.closePath(); ctx.fill();
  // arms: quill sword + shield of letters
  ctx.strokeStyle = "#341b8f"; ctx.lineWidth = 9; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-54, -52); ctx.quadraticCurveTo(-78, -44, -84, -66); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(54, -52); ctx.quadraticCurveTo(78, -44, 84, -66); ctx.stroke();
  ctx.save();
  ctx.translate(-88, -84); ctx.rotate(-0.5);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, -34); ctx.quadraticCurveTo(20, -8, 4, 22); ctx.quadraticCurveTo(-8, -4, 0, -34);
  ctx.fill();
  ctx.strokeStyle = "#8b6cf0"; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(1, 24); ctx.stroke();
  ctx.restore();
  crown(ctx, 0, -128, 30);
  gloss(ctx, -30, -100, 16, 9);
  ctx.restore();
}

function drawMonster(
  ctx: Ctx,
  x: number,
  groundY: number,
  seed: string,
  boss: boolean,
  scale: number,
  blink: boolean,
  damaged = false,
) {
  if (seed.startsWith("__grammar")) {
    drawGrammarBoss(ctx, x, groundY, scale, blink);
    return;
  }
  const category = categoryOf(seed);
  const arch = monsterArchetypeFor(seed, category);
  const hash = hashCode(seed);
  const palette = arch.palettes[Math.floor(hash / 11) % arch.palettes.length] ?? arch.palettes[0]!;
  const [main, dark, accent] = palette;
  const size = 46;
  const rx = arch.shape === "wide" ? size * 1.16 : arch.shape === "tall" ? size * 0.9 : size;
  const ry = arch.shape === "wide" ? size * 0.92 : arch.shape === "tall" ? size * 1.1 : size * 1.02;
  const floating = ["ghost", "jellyfish", "squid", "drone"].includes(arch.id);
  const cy = -ry - (floating ? 20 : 9);

  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);

  if (boss) {
    rarityAura(ctx, cy, size, "#ff5d73", 1.25);
    rarityAura(ctx, cy, size, "#ffb340", 0.55);
    ctx.strokeStyle = "rgba(255,210,63,0.9)";
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 9]);
    ellipse(ctx, 0, -4, size * 1.5, size * 0.34);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // --- behind-body extras ---
  if (arch.wings !== "none") {
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * rx * 0.72, cy - ry * 0.3);
      ctx.scale(dir, 1);
      if (arch.wings === "bat") {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(size * 0.62, -size * 0.66, size * 1.16, -size * 0.58);
        ctx.quadraticCurveTo(size * 0.98, -size * 0.2, size * 1.06, size * 0.14);
        ctx.quadraticCurveTo(size * 0.74, -size * 0.04, size * 0.64, size * 0.32);
        ctx.quadraticCurveTo(size * 0.4, size * 0.1, size * 0.3, size * 0.44);
        ctx.quadraticCurveTo(size * 0.12, size * 0.22, 0, size * 0.32);
        ctx.closePath();
        fillStroke(ctx, dark);
      } else if (arch.wings === "bee") {
        ctx.save();
        ctx.globalAlpha = 0.8;
        ellipse(ctx, size * 0.44, -size * 0.55, size * 0.55, size * 0.27, -0.55);
        fillStroke(ctx, "#dff4ff", 3.5);
        ellipse(ctx, size * 0.32, -size * 0.2, size * 0.42, size * 0.21, -0.25);
        fillStroke(ctx, "#cdeffb", 3.5);
        ctx.restore();
      } else {
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(0, size * 0.12);
          ctx.quadraticCurveTo(size * (0.58 + i * 0.16), -size * (0.74 - i * 0.2), size * (1.1 - i * 0.1), -size * (0.64 - i * 0.3));
          ctx.quadraticCurveTo(size * (0.74 - i * 0.08), -size * (0.18 - i * 0.16), size * 0.18, size * (0.24 + i * 0.1));
          ctx.closePath();
          fillStroke(ctx, i === 1 ? main : dark, 3.5);
        }
      }
      ctx.restore();
    }
  }

  if (arch.extra === "spiderLegs") {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const ly = cy - ry * 0.3 + i * ry * 0.34;
        ctx.beginPath();
        ctx.moveTo(dir * rx * 0.8, ly);
        ctx.quadraticCurveTo(dir * rx * 1.5, ly - 22, dir * rx * 1.62, ly + 26);
        ctx.stroke();
      }
    }
  }
  if (arch.extra === "serpentCoil" || arch.extra === "dragonTail" || arch.extra === "impTail") {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 13;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(rx * 0.75, cy + ry * 0.6);
    ctx.quadraticCurveTo(rx * 1.55, cy + ry * 0.85, rx * 1.5, cy + ry * 0.1);
    ctx.stroke();
    ctx.strokeStyle = main;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(rx * 0.75, cy + ry * 0.6);
    ctx.quadraticCurveTo(rx * 1.55, cy + ry * 0.85, rx * 1.5, cy + ry * 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx * 1.5, cy - ry * 0.22);
    ctx.quadraticCurveTo(rx * 1.82, cy + ry * 0.08, rx * 1.5, cy + ry * 0.24);
    ctx.quadraticCurveTo(rx * 1.2, cy + ry * 0.08, rx * 1.5, cy - ry * 0.22);
    ctx.closePath();
    fillStroke(ctx, accent, 3.5);
    if (arch.extra === "serpentCoil") {
      ellipse(ctx, 0, -12, rx * 1.05, 17);
      fillStroke(ctx, dark);
      ellipse(ctx, 0, -20, rx * 0.82, 15);
      fillStroke(ctx, main);
    }
  }
  if (arch.extra === "crystalShards" || arch.extra === "crystalCore") {
    for (const [sx, sh] of [[-0.85, 34], [0.85, 40], [-0.45, 24], [0.45, 28]] as const) {
      ctx.beginPath();
      ctx.moveTo(sx * rx - 11, cy - ry * 0.55);
      ctx.lineTo(sx * rx, cy - ry * 0.55 - sh);
      ctx.lineTo(sx * rx + 11, cy - ry * 0.55);
      ctx.closePath();
      fillStroke(ctx, accent, 3.5);
    }
  }
  if (arch.extra === "spikes") {
    ctx.fillStyle = dark;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bx = Math.cos(a) * rx * 0.92;
      const by = cy + Math.sin(a) * ry * 0.92;
      const tx = Math.cos(a) * rx * 1.28;
      const ty = cy + Math.sin(a) * ry * 1.28;
      ctx.beginPath();
      ctx.moveTo(bx - 7, by);
      ctx.lineTo(tx, ty);
      ctx.lineTo(bx + 7, by);
      ctx.closePath();
      fillStroke(ctx, dark, 3);
      circle(ctx, tx, ty, 6.5);
      fillStroke(ctx, accent, 3);
    }
  }
  if (arch.horns === "two" || arch.horns === "curved") {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      if (arch.horns === "curved") {
        ctx.moveTo(dir * rx * 0.62, cy - ry * 0.72);
        ctx.quadraticCurveTo(dir * rx * 1.18, cy - ry * 1.05, dir * rx * 1.05, cy - ry * 1.42);
        ctx.quadraticCurveTo(dir * rx * 0.78, cy - ry * 1.12, dir * rx * 0.34, cy - ry * 0.9);
      } else {
        ctx.moveTo(dir * rx * 0.58, cy - ry * 0.78);
        ctx.quadraticCurveTo(dir * rx * 1.0, cy - ry * 1.1, dir * rx * 0.84, cy - ry * 1.44);
        ctx.quadraticCurveTo(dir * rx * 0.6, cy - ry * 1.12, dir * rx * 0.28, cy - ry * 0.92);
      }
      ctx.closePath();
      fillStroke(ctx, "#fff3d6");
    }
  } else if (arch.horns === "one") {
    ctx.beginPath();
    ctx.moveTo(-11, cy - ry * 0.92);
    ctx.quadraticCurveTo(-2, cy - ry * 1.42, 9, cy - ry * 1.56);
    ctx.quadraticCurveTo(12, cy - ry * 1.2, 12, cy - ry * 0.92);
    ctx.closePath();
    fillStroke(ctx, "#fff3d6");
  }
  if (arch.extra === "batEars" || arch.extra === "catEarsBell" || arch.extra === "owlTufts") {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      const h = arch.extra === "batEars" ? 42 : 30;
      ctx.moveTo(dir * rx * 0.66, cy - ry * 0.68);
      ctx.quadraticCurveTo(dir * rx * 0.9, cy - ry * 0.72 - h * 0.55, dir * rx * 0.56, cy - ry * 0.72 - h);
      ctx.quadraticCurveTo(dir * rx * 0.36, cy - ry * 0.78 - h * 0.4, dir * rx * 0.18, cy - ry * 0.86);
      ctx.closePath();
      fillStroke(ctx, main);
      ellipse(ctx, dir * rx * 0.52, cy - ry * 0.82 - h * 0.42, 6, h * 0.3, dir * 0.15);
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.75;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  if (arch.extra === "frogStalks" || arch.extra === "crabClaws") {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.42, cy - ry * 0.8);
      ctx.lineTo(dir * rx * 0.5, cy - ry * 1.14);
      ctx.stroke();
    }
  }
  if (arch.extra === "beetle" || arch.extra === "waspStripes") {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.3, cy - ry * 0.9);
      ctx.quadraticCurveTo(dir * rx * 0.6, cy - ry * 1.28, dir * rx * 0.82, cy - ry * 1.3);
      ctx.stroke();
      circle(ctx, dir * rx * 0.84, cy - ry * 1.31, 6);
      fillStroke(ctx, accent, 2.5);
    }
  }
  if (arch.extra === "antennaPanel") {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, cy - ry);
    ctx.lineTo(0, cy - ry - 24);
    ctx.stroke();
    circle(ctx, 0, cy - ry - 32, 9);
    fillStroke(ctx, accent, 3.5);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(dir > 0 ? rx * 0.94 : -rx * 0.94 - 12, cy - ry * 0.4, 12, ry * 0.55, 5);
      fillStroke(ctx, dark, 3.5);
    }
  }
  if (arch.extra === "propellers") {
    for (const dir of [-1, 1]) {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.7, cy - ry * 0.55);
      ctx.lineTo(dir * rx * 1.25, cy - ry * 0.95);
      ctx.stroke();
      ellipse(ctx, dir * rx * 1.28, cy - ry * 1.02, 30, 7);
      fillStroke(ctx, accent, 3);
      circle(ctx, dir * rx * 1.28, cy - ry * 1.0, 6);
      fillStroke(ctx, dark, 2.5);
    }
  }
  if (arch.extra === "chipPins") {
    ctx.fillStyle = "#d8dee9";
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const py = cy - ry * 0.72 + i * ry * 0.48;
        ctx.beginPath();
        ctx.roundRect(dir > 0 ? rx - 2 : -rx - 16, py, 18, 9, 3);
        fillStroke(ctx, "#d8dee9", 2.5);
      }
    }
    for (let i = 0; i < 4; i++) {
      const px = -rx * 0.66 + i * rx * 0.44;
      ctx.beginPath();
      ctx.roundRect(px - 4.5, cy - ry - 16, 9, 18, 3);
      fillStroke(ctx, "#d8dee9", 2.5);
    }
  }

  // feet (grounded archetypes)
  const noFeet = floating || ["serpent", "spider", "crab", "server"].includes(arch.id);
  if (!noFeet) {
    for (const dir of [-1, 1]) {
      ellipse(ctx, dir * rx * 0.46, -5, rx * 0.3, 9);
      fillStroke(ctx, dark, 3.5);
    }
  }
  if (arch.id === "crab") {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(dir * rx * 0.75, cy + ry * (0.25 + i * 0.26));
        ctx.quadraticCurveTo(dir * rx * 1.3, cy + ry * (0.3 + i * 0.26), dir * rx * 1.42, -4);
        ctx.stroke();
      }
    }
  }

  // body
  monsterBodyPath(ctx, arch.shape, rx, ry, cy);
  fillStroke(ctx, bodyGradient(ctx, cy - ry, cy + ry, main, dark), 5);

  // body markings clipped
  ctx.save();
  monsterBodyPath(ctx, arch.shape, rx - 2, ry - 2, cy);
  ctx.clip();
  if (arch.extra === "waspStripes" || arch.extra === "beetle") {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.9;
    for (const yy of [cy + ry * 0.02, cy + ry * 0.46]) {
      ctx.beginPath();
      ctx.ellipse(0, yy, rx * 1.06, ry * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (arch.extra === "beetle") {
      ctx.strokeStyle = "rgba(38,20,66,0.5)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, cy - ry);
      ctx.lineTo(0, cy + ry);
      ctx.stroke();
    }
  }
  if (arch.shape === "pumpkin") {
    ctx.strokeStyle = "rgba(140,70,10,0.55)";
    ctx.lineWidth = 4;
    for (const fx of [-0.62, -0.3, 0.3, 0.62]) {
      ctx.beginPath();
      ctx.ellipse(fx * rx * 0.6, cy, rx * (0.55 - Math.abs(fx) * 0.3), ry * 0.96, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (arch.extra === "rockCracks" || arch.extra === "lavaCracks") {
    ctx.strokeStyle = arch.extra === "lavaCracks" ? accent : "rgba(38,20,66,0.5)";
    ctx.lineWidth = arch.extra === "lavaCracks" ? 4.5 : 3.5;
    ctx.lineCap = "round";
    if (arch.extra === "lavaCracks") {
      ctx.shadowColor = accent;
      ctx.shadowBlur = 8;
    }
    const cracks: Array<Array<[number, number]>> = [
      [[-0.7, -0.6], [-0.45, -0.3], [-0.6, 0.05]],
      [[0.65, -0.5], [0.45, -0.15], [0.68, 0.2]],
      [[-0.2, 0.55], [0.05, 0.78], [0.3, 0.6]],
    ];
    for (const line of cracks) {
      ctx.beginPath();
      line.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px * rx, cy + py * ry);
        else ctx.lineTo(px * rx, cy + py * ry);
      });
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  if (arch.extra === "serverLights") {
    for (let row = 0; row < 3; row++) {
      const yy = cy - ry * 0.95 + row * ry * 0.42;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.62, yy, rx * 1.24, ry * 0.3, 8);
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        circle(ctx, -rx * 0.45 + i * 17, yy + ry * 0.15, 4.5);
        ctx.fillStyle = i === row ? accent : "rgba(255,255,255,0.5)";
        ctx.fill();
      }
    }
  }
  if (arch.extra === "antennaPanel" || arch.extra === "chipPins") {
    ctx.beginPath();
    ctx.roundRect(-rx * 0.44, cy + ry * 0.32, rx * 0.88, ry * 0.5, 10);
    ctx.fillStyle = "rgba(20,16,48,0.55)";
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-rx * 0.3, cy + ry * 0.57);
    ctx.lineTo(-rx * 0.12, cy + ry * 0.57);
    ctx.lineTo(-rx * 0.04, cy + ry * 0.42);
    ctx.lineTo(rx * 0.06, cy + ry * 0.72);
    ctx.lineTo(rx * 0.14, cy + ry * 0.57);
    ctx.lineTo(rx * 0.3, cy + ry * 0.57);
    ctx.stroke();
  }
  if (arch.extra === "crystalCore") {
    ctx.beginPath();
    ctx.moveTo(0, cy + ry * 0.28);
    ctx.lineTo(rx * 0.24, cy + ry * 0.55);
    ctx.lineTo(0, cy + ry * 0.86);
    ctx.lineTo(-rx * 0.24, cy + ry * 0.55);
    ctx.closePath();
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14;
    fillStroke(ctx, accent, 3.5);
    ctx.restore();
  }
  if (arch.extra === "ninjaMask") {
    ctx.fillStyle = "rgba(255,235,214,0.95)";
    ctx.fillRect(-rx, cy - ry * 0.52, rx * 2, ry * 0.62);
  }
  if (arch.extra === "knightHelmet") {
    ctx.fillStyle = "rgba(20,16,48,0.75)";
    ctx.beginPath();
    ctx.roundRect(-rx * 0.66, cy - ry * 0.5, rx * 1.32, ry * 0.52, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 3;
    for (const fx of [-0.34, 0, 0.34]) {
      ctx.beginPath();
      ctx.moveTo(fx * rx, cy - ry * 0.46);
      ctx.lineTo(fx * rx, cy + ry * 0.02);
      ctx.stroke();
    }
  }
  // spots for organic monsters
  if (["slime", "jellyfish", "squid", "plant", "frogMonster"].includes(arch.id)) {
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    for (const [sx, sy, r] of [[-0.58, -0.52, 8], [0.62, -0.3, 7], [-0.66, 0.34, 7], [0.55, 0.55, 8]] as const) {
      circle(ctx, sx * rx, cy + sy * ry, r);
      ctx.fill();
    }
  }
  ctx.restore();

  // belly patch for some
  if (["imp", "dragonWhelp", "bat", "cyclops", "serpent"].includes(arch.id)) {
    ellipse(ctx, 0, cy + ry * 0.52, rx * 0.5, ry * 0.38);
    fillStroke(ctx, accent, 3);
  }

  // material micro-detail + premium form shading over the body
  {
    const material: MaterialKind = arch.cyber
      ? "metal"
      : ["crystal", "golem", "golemBot", "lava", "skull"].includes(arch.id)
        ? "crystal"
        : ["slime", "jellyfish", "squid", "ghost"].includes(arch.id)
          ? "bubble"
          : ["plant", "mushroom", "flowerFairy", "pumpkin"].includes(arch.id)
            ? "leaf"
            : ["serpent", "dragonWhelp", "frogMonster", "crab"].includes(arch.id)
              ? "scale"
              : ["owlMonster", "bat"].includes(arch.id)
                ? "feather"
                : "fur";
    materialDetail(ctx, () => monsterBodyPath(ctx, arch.shape, rx - 2, ry - 2, cy), material, rx, ry, cy, dark, accent, hash);
    premiumShading(ctx, () => monsterBodyPath(ctx, arch.shape, rx - 2, ry - 2, cy), rx, ry, cy, accent);
  }

  // tentacles / drips below dome bodies
  if (arch.extra === "jellyTentacles" || arch.extra === "squidFins") {
    ctx.strokeStyle = dark;
    ctx.lineWidth = arch.extra === "jellyTentacles" ? 8 : 12;
    ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const tx = -rx * 0.7 + (i / 4) * rx * 1.4;
      ctx.beginPath();
      ctx.moveTo(tx, cy + ry * 0.72);
      ctx.quadraticCurveTo(tx + (i % 2 === 0 ? 9 : -9), cy + ry * 1.05, tx + (i % 2 === 0 ? -4 : 4), -4);
      ctx.stroke();
    }
    if (arch.extra === "squidFins") {
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * rx * 0.82, cy - ry * 0.55);
        ctx.quadraticCurveTo(dir * rx * 1.35, cy - ry * 0.75, dir * rx * 1.3, cy - ry * 0.1);
        ctx.quadraticCurveTo(dir * rx * 1.0, cy - ry * 0.2, dir * rx * 0.88, cy + ry * 0.05);
        ctx.closePath();
        fillStroke(ctx, accent, 3.5);
      }
    }
  }
  if (arch.extra === "slimeDrip") {
    ctx.fillStyle = main;
    for (const [dx, len] of [[-0.55, 20], [0.1, 26], [0.62, 17]] as const) {
      ctx.beginPath();
      ctx.ellipse(dx * rx, cy + ry * 0.86 + len / 2, 8, len / 2 + 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // little sprout on top
    ctx.strokeStyle = "#2f8f3e";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, cy - ry * 0.96);
    ctx.quadraticCurveTo(2, cy - ry * 1.14, 8, cy - ry * 1.2);
    ctx.stroke();
    ellipse(ctx, 16, cy - ry * 1.22, 13, 7, -0.5);
    fillStroke(ctx, "#57cc99", 3);
    ellipse(ctx, -8, cy - ry * 1.18, 11, 6, 0.5);
    fillStroke(ctx, "#7ed957", 3);
  }

  // arms / claws / props
  if (arch.extra === "crabClaws") {
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * rx * 1.08, cy - ry * 0.12);
      ctx.rotate(dir * -0.35);
      circle(ctx, 0, 0, 24);
      fillStroke(ctx, main);
      ctx.beginPath();
      ctx.moveTo(dir * 6, -20);
      ctx.quadraticCurveTo(dir * 34, -26, dir * 30, -2);
      ctx.quadraticCurveTo(dir * 16, 2, dir * 4, -4);
      ctx.closePath();
      fillStroke(ctx, dark, 3.5);
      ctx.restore();
    }
  } else if (arch.extra === "ghostArms") {
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * rx * 0.95, cy + ry * 0.05);
      ctx.rotate(dir * -0.8);
      ellipse(ctx, 0, ry * 0.22, rx * 0.2, ry * 0.4);
      fillStroke(ctx, main, 4);
      ctx.restore();
    }
  } else if (arch.id === "knight") {
    // shield
    ctx.beginPath();
    ctx.moveTo(-rx * 1.28, cy - ry * 0.1);
    ctx.lineTo(-rx * 0.78, cy - ry * 0.1);
    ctx.lineTo(-rx * 0.78, cy + ry * 0.45);
    ctx.quadraticCurveTo(-rx * 1.03, cy + ry * 0.85, -rx * 1.28, cy + ry * 0.45);
    ctx.closePath();
    fillStroke(ctx, accent);
    star(ctx, -rx * 1.03, cy + ry * 0.28, 12);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    // sword
    ctx.strokeStyle = "#d8dee9";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(rx * 1.0, cy + ry * 0.45);
    ctx.lineTo(rx * 1.42, cy - ry * 0.5);
    ctx.stroke();
    ctx.strokeStyle = "#8a5a33";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(rx * 0.92, cy + ry * 0.62);
    ctx.lineTo(rx * 1.05, cy + ry * 0.34);
    ctx.stroke();
  } else if (arch.id === "mage") {
    ctx.strokeStyle = "#8a5a33";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(rx * 1.05, cy + ry * 0.85);
    ctx.lineTo(rx * 1.28, cy - ry * 0.75);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;
    star(ctx, rx * 1.3, cy - ry * 0.92, 17);
    fillStroke(ctx, accent, 3.5);
    ctx.restore();
  } else if (!["spider", "serpent", "drone", "server", "chip", "jellyfish", "squid"].includes(arch.id)) {
    // generic claw arms raised menacingly
    for (const dir of [-1, 1]) {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.88, cy + ry * 0.28);
      ctx.quadraticCurveTo(dir * rx * 1.32, cy + ry * 0.05, dir * rx * 1.3, cy - ry * 0.34);
      ctx.stroke();
      ctx.strokeStyle = main;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.88, cy + ry * 0.28);
      ctx.quadraticCurveTo(dir * rx * 1.32, cy + ry * 0.05, dir * rx * 1.3, cy - ry * 0.34);
      ctx.stroke();
      // claws
      ctx.strokeStyle = "#fff3d6";
      ctx.lineWidth = 4;
      for (const clawA of [-0.5, 0, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(dir * rx * 1.3, cy - ry * 0.34);
        ctx.lineTo(dir * rx * 1.3 + Math.sin(clawA) * 13 + dir * 4, cy - ry * 0.34 - 13 + Math.abs(clawA) * 6);
        ctx.stroke();
      }
    }
  }

  // --- head extras (hats / caps / crowns of leaves) ---
  if (arch.extra === "mushroomCap") {
    ctx.beginPath();
    ctx.moveTo(-rx * 1.3, cy - ry * 0.5);
    ctx.bezierCurveTo(-rx * 1.26, cy - ry * 1.44, -rx * 0.5, cy - ry * 1.64, 0, cy - ry * 1.64);
    ctx.bezierCurveTo(rx * 0.5, cy - ry * 1.64, rx * 1.26, cy - ry * 1.44, rx * 1.3, cy - ry * 0.5);
    ctx.quadraticCurveTo(0, cy - ry * 0.28, -rx * 1.3, cy - ry * 0.5);
    ctx.closePath();
    fillStroke(ctx, accent, 5);
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.9;
    for (const [sx, sy, r] of [[-0.62, -1.16, 11], [0.32, -1.32, 13], [0.8, -0.92, 9]] as const) {
      ellipse(ctx, sx * rx, cy + sy * ry, r, r * 0.78);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (arch.extra === "pirateHat") {
    ctx.beginPath();
    ctx.moveTo(-rx * 1.05, cy - ry * 0.72);
    ctx.quadraticCurveTo(-rx * 0.9, cy - ry * 1.42, 0, cy - ry * 1.38);
    ctx.quadraticCurveTo(rx * 0.9, cy - ry * 1.42, rx * 1.05, cy - ry * 0.72);
    ctx.quadraticCurveTo(0, cy - ry * 0.98, -rx * 1.05, cy - ry * 0.72);
    ctx.closePath();
    fillStroke(ctx, accent);
    circle(ctx, 0, cy - ry * 1.08, 11);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.fillStyle = accent;
    circle(ctx, -4, cy - ry * 1.1, 2.6);
    ctx.fill();
    circle(ctx, 4, cy - ry * 1.1, 2.6);
    ctx.fill();
    // eyepatch
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.85, cy - ry * 0.72);
    ctx.lineTo(rx * 0.6, cy - ry * 0.18);
    ctx.stroke();
    circle(ctx, rx * 0.37, cy - ry * 0.24, 15);
    fillStroke(ctx, INK, 3);
  }
  if (arch.extra === "wizardHat") {
    ctx.beginPath();
    ctx.moveTo(-rx * 0.72, cy - ry * 0.78);
    ctx.quadraticCurveTo(-rx * 0.3, cy - ry * 1.7, rx * 0.42, cy - ry * 1.98);
    ctx.quadraticCurveTo(rx * 0.34, cy - ry * 1.5, rx * 0.72, cy - ry * 0.78);
    ctx.closePath();
    fillStroke(ctx, dark);
    ellipse(ctx, 0, cy - ry * 0.78, rx * 1.08, ry * 0.2);
    fillStroke(ctx, main);
    ctx.fillStyle = accent;
    star(ctx, -rx * 0.18, cy - ry * 1.24, 10);
    ctx.fill();
    star(ctx, rx * 0.28, cy - ry * 1.02, 7);
    ctx.fill();
    // beard
    ctx.beginPath();
    ctx.moveTo(-rx * 0.55, cy + ry * 0.32);
    ctx.quadraticCurveTo(0, cy + ry * 1.25, rx * 0.55, cy + ry * 0.32);
    ctx.quadraticCurveTo(0, cy + ry * 0.62, -rx * 0.55, cy + ry * 0.32);
    ctx.closePath();
    fillStroke(ctx, "#f2ecff", 3.5);
  }
  if (arch.extra === "knightHelmet") {
    // plume
    ctx.beginPath();
    ctx.moveTo(-6, cy - ry * 0.98);
    ctx.quadraticCurveTo(-rx * 0.7, cy - ry * 1.5, -rx * 1.05, cy - ry * 1.28);
    ctx.quadraticCurveTo(-rx * 0.55, cy - ry * 1.05, -rx * 0.2, cy - ry * 0.92);
    ctx.closePath();
    fillStroke(ctx, accent, 3.5);
    ctx.beginPath();
    ctx.moveTo(0, cy - ry * 1.0);
    ctx.quadraticCurveTo(rx * 0.3, cy - ry * 1.52, rx * 0.72, cy - ry * 1.44);
    ctx.quadraticCurveTo(rx * 0.42, cy - ry * 1.08, rx * 0.24, cy - ry * 0.94);
    ctx.closePath();
    fillStroke(ctx, accent, 3.5);
  }
  if (arch.extra === "ninjaMask") {
    // headband tails + knot
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(-rx * 0.98, cy - ry * 0.86, rx * 1.96, ry * 0.3, 8);
    fillStroke(ctx, accent, 3.5);
    circle(ctx, 0, cy - ry * 0.71, 8);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.95, cy - ry * 0.78);
      ctx.quadraticCurveTo(dir * rx * 1.4, cy - ry * 0.6, dir * rx * 1.34, cy - ry * 0.12);
      ctx.quadraticCurveTo(dir * rx * 1.12, cy - ry * 0.4, dir * rx * 0.92, cy - ry * 0.5);
      ctx.closePath();
      fillStroke(ctx, accent, 3);
    }
  }
  if (arch.extra === "plantFlower" || arch.extra === "flowerCrown") {
    // leaves / petals on top
    const petalCols = arch.extra === "flowerCrown" ? [accent, "#ff8fab", "#ffffff", "#b388ff", "#7dd8f0"] : [accent, "#ff8fab", accent, "#ff8fab", accent];
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * (0.12 + (i / 4) * 0.76);
      const px = Math.cos(a) * rx * 0.62;
      const py = cy - ry * 0.86 - Math.sin(a) * ry * 0.34;
      ellipse(ctx, px, py, 15, 10, a - Math.PI / 2);
      fillStroke(ctx, petalCols[i] ?? accent, 3);
    }
    circle(ctx, 0, cy - ry * 1.06, 11);
    fillStroke(ctx, "#ffe66d", 3);
    if (arch.extra === "plantFlower") {
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(dir * rx * 0.8, cy - ry * 0.62);
        ctx.rotate(dir * 0.8);
        ellipse(ctx, 0, -12, 9, 20);
        fillStroke(ctx, "#57cc99", 3);
        ctx.restore();
      }
    }
  }
  if (arch.extra === "pumpkinFace") {
    ctx.beginPath();
    ctx.moveTo(-7, cy - ry * 0.92);
    ctx.quadraticCurveTo(-2, cy - ry * 1.24, 12, cy - ry * 1.3);
    ctx.quadraticCurveTo(10, cy - ry * 1.08, 9, cy - ry * 0.9);
    ctx.closePath();
    fillStroke(ctx, accent, 3.5);
  }
  if (arch.extra === "snowman") {
    // scarf + carrot nose handled in face; twig arms
    ctx.strokeStyle = "#8a5a33";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * rx * 0.85, cy + ry * 0.2);
      ctx.lineTo(dir * rx * 1.45, cy - ry * 0.25);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(dir * rx * 1.28, cy - ry * 0.12);
      ctx.lineTo(dir * rx * 1.52, cy - ry * 0.32);
      ctx.stroke();
      ctx.lineWidth = 6;
    }
    ctx.beginPath();
    ctx.roundRect(-rx * 0.72, cy + ry * 0.34, rx * 1.44, ry * 0.3, 12);
    fillStroke(ctx, "#e5486c", 3.5);
    ctx.beginPath();
    ctx.roundRect(rx * 0.34, cy + ry * 0.58, rx * 0.34, ry * 0.5, 8);
    fillStroke(ctx, "#c9184a", 3.5);
    // coal buttons
    ctx.fillStyle = INK;
    for (const yy of [0.78, 0.95]) {
      circle(ctx, -rx * 0.18, cy + ry * yy, 4.5);
      ctx.fill();
    }
  }
  if (arch.extra === "catEarsBell") {
    circle(ctx, 0, cy + ry * 0.62, 12);
    fillStroke(ctx, "#ffd23f", 3.5);
    ctx.strokeStyle = "#d9a514";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-9, cy + ry * 0.62 + 3);
    ctx.lineTo(9, cy + ry * 0.62 + 3);
    ctx.stroke();
    circle(ctx, 0, cy + ry * 0.62 + 7, 3);
    ctx.fillStyle = "#8a6a10";
    ctx.fill();
  }

  // --- face ---
  const eyeY = arch.extra === "frogStalks" || arch.extra === "crabClaws" ? cy - ry * 1.14 : cy - ry * 0.22;
  const eyeXs =
    arch.eyes === 1 ? [0] : arch.eyes === 2 ? [-rx * 0.37, rx * 0.37] : [-rx * 0.48, 0, rx * 0.48];
  const piratePatch = arch.extra === "pirateHat";
  for (const ex of eyeXs) {
    if (piratePatch && ex > 0) continue;
    const er = arch.eyes === 1 ? size * 0.34 : arch.eyes === 3 ? size * 0.2 : size * 0.24;
    if (blink) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(ex, eyeY + 3, er * 0.7, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      continue;
    }
    if (arch.extra === "skullFace") {
      ellipse(ctx, ex, eyeY, er * 0.95, er * 1.1);
      ctx.fillStyle = "#2b2140";
      ctx.fill();
      circle(ctx, ex - 2, eyeY + 2, er * 0.3);
      ctx.save();
      ctx.shadowColor = "#ff5d73";
      ctx.shadowBlur = 9;
      ctx.fillStyle = "#ff5d73";
      ctx.fill();
      ctx.restore();
      continue;
    }
    if (arch.extra === "pumpkinFace") {
      ctx.beginPath();
      ctx.moveTo(ex - er * 0.85, eyeY + er * 0.55);
      ctx.lineTo(ex, eyeY - er * 0.85);
      ctx.lineTo(ex + er * 0.85, eyeY + er * 0.55);
      ctx.closePath();
      ctx.save();
      ctx.shadowColor = "#ffe66d";
      ctx.shadowBlur = 12;
      fillStroke(ctx, "#ffe66d", 3);
      ctx.restore();
      continue;
    }
    if (arch.extra === "knightHelmet") {
      circle(ctx, ex - 3, eyeY, 6.5);
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = 10;
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();
      continue;
    }
    ellipse(ctx, ex, eyeY, er * 0.92, er * 1.05);
    fillStroke(ctx, "#ffffff", 3.5);
    // pupil looks toward the pet (left)
    circle(ctx, ex - er * 0.3, eyeY + er * 0.12, er * 0.52);
    ctx.fillStyle = arch.cyber ? "#173f6e" : "#3d1030";
    ctx.fill();
    circle(ctx, ex - er * 0.3 + er * 0.2, eyeY - er * 0.12, er * 0.18);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    // angry brow
    if (!["slime", "ghost", "jellyfish", "squid", "flowerFairy", "snowman"].includes(arch.id)) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      const browDir = ex <= 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(ex - er * 0.95 * browDir, eyeY - er * 1.35);
      ctx.lineTo(ex + er * 0.8 * browDir, eyeY - er * 0.82);
      ctx.stroke();
    }
  }
  if (arch.extra === "skullFace") {
    ctx.beginPath();
    ctx.moveTo(0, cy + ry * 0.08);
    ctx.lineTo(-8, cy + ry * 0.3);
    ctx.lineTo(8, cy + ry * 0.3);
    ctx.closePath();
    ctx.fillStyle = "#2b2140";
    ctx.fill();
  }
  if (arch.extra === "snowman") {
    ctx.beginPath();
    ctx.moveTo(-4, cy - ry * 0.05);
    ctx.lineTo(-34, cy + ry * 0.06);
    ctx.lineTo(-4, cy + ry * 0.16);
    ctx.closePath();
    fillStroke(ctx, accent, 3);
  }

  // mouth
  const mouthY = cy + ry * 0.34;
  if (arch.mouth === "teeth" || arch.mouth === "fangs" || arch.mouth === "grin") {
    const mw = rx * (arch.mouth === "grin" ? 0.42 : 0.46);
    ctx.beginPath();
    ctx.ellipse(0, mouthY, mw, ry * 0.27, 0, 0, Math.PI);
    ctx.closePath();
    fillStroke(ctx, arch.extra === "pumpkinFace" ? "#ffe66d" : "#3d1030", 3.5);
    if (arch.extra !== "pumpkinFace" && arch.extra !== "wizardHat") {
      ctx.fillStyle = "#ffffff";
      if (arch.mouth === "fangs") {
        for (const dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(dir * mw * 0.62 - 6, mouthY + 1);
          ctx.lineTo(dir * mw * 0.62, mouthY + ry * 0.3);
          ctx.lineTo(dir * mw * 0.62 + 6, mouthY + 1);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        const teeth = arch.mouth === "grin" ? 5 : 4;
        for (let i = 0; i < teeth; i++) {
          const tx = -mw * 0.72 + (i / (teeth - 1)) * mw * 1.44;
          ctx.beginPath();
          ctx.moveTo(tx - 5, mouthY + 1);
          ctx.lineTo(tx, mouthY + ry * (i % 2 === 0 ? 0.22 : 0.15));
          ctx.lineTo(tx + 5, mouthY + 1);
          ctx.closePath();
          ctx.fill();
        }
      }
      // tongue
      ctx.beginPath();
      ctx.ellipse(0, mouthY + ry * 0.2, mw * 0.42, ry * 0.1, 0, 0, Math.PI);
      ctx.fillStyle = "#ff8fab";
      ctx.fill();
    }
    if (arch.extra === "serpentCoil") {
      // forked tongue
      ctx.strokeStyle = "#e5486c";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-mw * 0.5, mouthY + ry * 0.18);
      ctx.quadraticCurveTo(-mw * 0.95, mouthY + ry * 0.3, -mw * 1.25, mouthY + ry * 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-mw * 1.25, mouthY + ry * 0.22);
      ctx.lineTo(-mw * 1.45, mouthY + ry * 0.12);
      ctx.moveTo(-mw * 1.25, mouthY + ry * 0.22);
      ctx.lineTo(-mw * 1.42, mouthY + ry * 0.34);
      ctx.stroke();
    }
  } else if (arch.mouth === "o") {
    ellipse(ctx, 0, mouthY + ry * 0.08, rx * 0.17, ry * 0.2);
    fillStroke(ctx, "#3d1030", 3.5);
    ellipse(ctx, 0, mouthY + ry * 0.16, rx * 0.09, ry * 0.09);
    ctx.fillStyle = "#ff8fab";
    ctx.fill();
    cheeks(ctx, size, cy, 0.68);
  } else if (arch.mouth === "beak") {
    ctx.beginPath();
    ctx.moveTo(-rx * 0.18, mouthY - ry * 0.12);
    ctx.quadraticCurveTo(0, mouthY - ry * 0.22, rx * 0.18, mouthY - ry * 0.12);
    ctx.quadraticCurveTo(0, mouthY + ry * 0.24, -rx * 0.18, mouthY - ry * 0.12);
    ctx.closePath();
    fillStroke(ctx, accent, 3.5);
  }

  // hash accessory variant: bowtie / earring / scarf stripe
  const accessory = Math.floor(hash / 101) % 4;
  if (accessory === 1 && !["ninja", "snowman", "server", "chip"].includes(arch.id)) {
    bow(ctx, 0, cy + ry * 0.78, 9, accent);
  } else if (accessory === 2) {
    circle(ctx, rx * 0.94, cy + ry * 0.18, 6);
    fillStroke(ctx, "#ffd23f", 2.5);
  }

  gloss(ctx, -rx * 0.46, cy - ry * 0.6, rx * 0.2, ry * 0.13);

  if (boss) {
    const crownY =
      arch.extra === "mushroomCap" || arch.extra === "wizardHat" || arch.extra === "pirateHat"
        ? cy - ry * 1.78
        : cy - ry * 1.18;
    crown(ctx, 0, crownY, size * 0.46);
  }

  if (damaged) {
    // Tự luận block: the monster returns bandaged, cracked and sweating.
    ctx.save();
    ctx.translate(rx * 0.34, cy - ry * 0.62);
    ctx.rotate(0.5);
    ctx.beginPath();
    ctx.roundRect(-26, -8, 52, 16, 8);
    fillStroke(ctx, "#fff3d6", 3);
    ctx.fillStyle = "#e8d5ae";
    ctx.beginPath();
    ctx.roundRect(-9, -8, 18, 16, 5);
    ctx.fill();
    ctx.fillStyle = "#c9a86a";
    for (const [dx, dy] of [[-4, -3], [4, -3], [-4, 3], [4, 3]] as const) {
      circle(ctx, dx, dy, 1.7);
      ctx.fill();
    }
    ctx.restore();
    // cracks
    ctx.strokeStyle = "rgba(38,20,66,0.65)";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    for (const [sx, sy, pts] of [
      [-rx * 0.55, cy - ry * 0.3, [[10, 8], [4, 18], [13, 27]]],
      [rx * 0.5, cy + ry * 0.42, [[-9, 7], [-3, 16], [-12, 24]]],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      for (const [dx, dy] of pts) ctx.lineTo(sx + dx, sy + dy);
      ctx.stroke();
    }
    // sweat drops + anger vein
    ctx.fillStyle = "#7dd8f0";
    for (const [dx, dy, r] of [[-rx * 1.02, cy - ry * 0.55, 6], [rx * 1.05, cy - ry * 0.2, 5], [-rx * 0.92, cy - ry * 0.05, 4.4]] as const) {
      ctx.beginPath();
      ctx.moveTo(dx, dy - r * 1.7);
      ctx.quadraticCurveTo(dx + r, dy, dx, dy + r * 0.8);
      ctx.quadraticCurveTo(dx - r, dy, dx, dy - r * 1.7);
      ctx.fill();
    }
    ctx.strokeStyle = "#ff5d73";
    ctx.lineWidth = 3.6;
    const vx = -rx * 0.62;
    const vy = cy - ry * 0.88;
    ctx.beginPath();
    ctx.moveTo(vx - 8, vy); ctx.lineTo(vx + 8, vy);
    ctx.moveTo(vx, vy - 8); ctx.lineTo(vx, vy + 8);
    ctx.moveTo(vx - 6, vy - 6); ctx.lineTo(vx + 6, vy + 6);
    ctx.moveTo(vx + 6, vy - 6); ctx.lineTo(vx - 6, vy + 6);
    ctx.stroke();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// PHASER SCENE — parallax themed arena, premium juice, 60fps-minded.
// ---------------------------------------------------------------------------

const TEX = 768; // supersampled character textures (displayed at ~200px)
const DRAW_SCALE = 3.6;
const PORTRAIT_TEX = 320;

type ArenaTheme = "night" | "forest" | "ocean" | "ice" | "volcano" | "cyber" | "library";

interface ThemePalette {
  sky: [string, string, string];
  ribbons: string[];
  far: string;
  farAccent: string;
  crystals: string[];
  floor: [string, string];
  ring: string;
  accent: number;
  celestial: string;
}

const THEMES: Record<ArenaTheme, ThemePalette> = {
  night: {
    sky: ["#120b33", "#2a1c5e", "#3d2678"],
    ribbons: ["rgba(47,212,167,0.16)", "rgba(124,92,255,0.18)", "rgba(255,93,115,0.1)"],
    far: "#211550", farAccent: "#33206e",
    crystals: ["#4cc9f0", "#b388ff", "#ff8fab", "#35e0c8"],
    floor: ["#52359c", "#2a1c5e"], ring: "rgba(255,179,64,0.55)",
    accent: 0xffe66d, celestial: "#ffe9a8",
  },
  forest: {
    sky: ["#071f1c", "#0f3d33", "#17594a"],
    ribbons: ["rgba(126,217,87,0.14)", "rgba(47,212,167,0.16)", "rgba(255,230,109,0.08)"],
    far: "#0a2e26", farAccent: "#12473a",
    crystals: ["#7ed957", "#35e0c8", "#ffe66d", "#57cc99"],
    floor: ["#1d6b52", "#0f3d33"], ring: "rgba(126,217,87,0.55)",
    accent: 0xa7f36d, celestial: "#fff3c4",
  },
  ocean: {
    sky: ["#041e3a", "#0a3a63", "#0f5e8a"],
    ribbons: ["rgba(76,201,240,0.18)", "rgba(53,224,200,0.14)", "rgba(255,143,171,0.08)"],
    far: "#072c4a", farAccent: "#0d456e",
    crystals: ["#4cc9f0", "#ff8fab", "#35e0c8", "#ffb3d9"],
    floor: ["#14648f", "#0a3a63"], ring: "rgba(125,216,240,0.6)",
    accent: 0x7dd8f0, celestial: "#dff4ff",
  },
  ice: {
    sky: ["#16264d", "#2c4a7c", "#4a74a8"],
    ribbons: ["rgba(168,230,255,0.2)", "rgba(195,166,255,0.16)", "rgba(255,255,255,0.1)"],
    far: "#223a63", farAccent: "#35568c",
    crystals: ["#a8e6ff", "#ffffff", "#c3a6ff", "#7dd8f0"],
    floor: ["#5b84b8", "#2c4a7c"], ring: "rgba(220,245,255,0.65)",
    accent: 0xdff4ff, celestial: "#ffffff",
  },
  volcano: {
    sky: ["#2b0a12", "#57182a", "#7c2438"],
    ribbons: ["rgba(255,122,46,0.16)", "rgba(255,93,115,0.14)", "rgba(255,210,63,0.1)"],
    far: "#3d1019", farAccent: "#5c1d2a",
    crystals: ["#ff7a2e", "#ffb340", "#ff5d73", "#ffd23f"],
    floor: ["#7c2d3e", "#471623"], ring: "rgba(255,150,60,0.7)",
    accent: 0xffb340, celestial: "#ffd9a3",
  },
  library: {
    sky: ["#1a0f33", "#33205e", "#4a2f7d"],
    ribbons: ["rgba(255,210,63,0.14)", "rgba(139,108,240,0.2)", "rgba(255,93,115,0.08)"],
    far: "#241445", farAccent: "#3a2266",
    crystals: ["#ffd23f", "#b388ff", "#ff8fab", "#8affd1"],
    floor: ["#4a2f7d", "#241445"], ring: "rgba(255,210,63,0.7)",
    accent: 0xffd23f, celestial: "#ffe9a8",
  },
  cyber: {
    sky: ["#050d24", "#0b1e42", "#12305e"],
    ribbons: ["rgba(53,224,200,0.16)", "rgba(76,201,240,0.16)", "rgba(255,93,115,0.1)"],
    far: "#081633", farAccent: "#10294f",
    crystals: ["#35e0c8", "#4cc9f0", "#ff5d73", "#ffe66d"],
    floor: ["#163a6e", "#0b1e42"], ring: "rgba(53,224,200,0.65)",
    accent: 0x35e0c8, celestial: "#bffcff",
  },
};

class ArenaScene extends Phaser.Scene {
  private bgSky!: Phaser.GameObjects.Image;
  private bgFar!: Phaser.GameObjects.Image;
  private bgFloor!: Phaser.GameObjects.Image;
  private petAura!: Phaser.GameObjects.Image;
  private monAura!: Phaser.GameObjects.Image;
  private petBox!: Phaser.GameObjects.Container;
  private petSprite!: Phaser.GameObjects.Image;
  private compBoxes: Phaser.GameObjects.Container[] = [];
  private compSprites: Phaser.GameObjects.Image[] = [];
  private compShadows: Phaser.GameObjects.Image[] = [];
  private compParams: Array<{ speciesId: string; stage: number }> = [];
  private supportCount = 0;
  private petShadow!: Phaser.GameObjects.Image;
  private petReflect!: Phaser.GameObjects.Image;
  private monBox!: Phaser.GameObjects.Container;
  private monSprite!: Phaser.GameObjects.Image;
  private monShadow!: Phaser.GameObjects.Image;
  private monReflect!: Phaser.GameObjects.Image;
  private rays!: Phaser.GameObjects.Graphics;
  private rings!: Phaser.GameObjects.Graphics;
  private slash!: Phaser.GameObjects.Graphics;
  private hearts!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private poof!: Phaser.GameObjects.Particles.ParticleEmitter;
  private fireflies: Phaser.GameObjects.Image[] = [];
  private ready = false;
  private petParams = { species: "cat", stage: 0, mood: "idle" as PetMood };
  private monParams: { seed: string; boss: boolean; damaged: boolean; kind: "normal" | "boss" | "grammarBoss" } | null = null;
  private comboCount = 0;
  private entranceAt = 0;
  private lastEffectAt = 0;
  private darkOverlay!: Phaser.GameObjects.Rectangle;
  private portalRing!: Phaser.GameObjects.Graphics;
  private petBlink = false;
  private monBlink = false;
  private theme: ArenaTheme = "night";
  private bgKey = "";
  private bgHasMonster = false;
  private lastStage = 0;
  private reducedMotion = false;
  private lowFx = false;
  private frameEma = 16.7;
  private frameCount = 0;
  private petTexCache: string[] = [];
  private monTexCache: string[] = [];
  onReady: (() => void) | null = null;

  constructor() {
    super("arena");
  }

  create() {
    this.reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.makeStaticTextures();
    this.bgSky = this.add.image(0, 0, "arena-sky").setOrigin(0, 0).setDepth(0);
    this.bgFar = this.add.image(0, 0, "arena-far").setOrigin(0, 0).setDepth(1);
    this.bgFloor = this.add.image(0, 0, "arena-floor").setOrigin(0, 0).setDepth(2);
    this.petAura = this.add.image(0, 0, "glow").setDepth(3).setVisible(false);
    this.monAura = this.add.image(0, 0, "glow").setDepth(3).setVisible(false);
    this.petShadow = this.add.image(0, 0, "shadow").setAlpha(0.45).setDepth(4);
    this.monShadow = this.add.image(0, 0, "shadow").setAlpha(0.45).setDepth(4).setVisible(false);
    this.petReflect = this.add.image(0, 0, "pet-egg").setOrigin(0.5, 0).setFlipY(true).setAlpha(0.13).setTint(0x9a8fe8).setDepth(5);
    this.monReflect = this.add.image(0, 0, "spark").setOrigin(0.5, 0).setFlipY(true).setAlpha(0.13).setTint(0x9a8fe8).setDepth(5).setVisible(false);
    this.petSprite = this.add.image(0, 0, "pet-egg").setOrigin(0.5, 1);
    this.petBox = this.add.container(0, 0, [this.petSprite]).setDepth(6);
    // Party companions: smaller pets flanking the main pet.
    for (let i = 0; i < 2; i++) {
      const shadow = this.add.image(0, 0, "shadow").setAlpha(0.38).setDepth(4).setVisible(false);
      const sprite = this.add.image(0, 0, "pet-egg").setOrigin(0.5, 1);
      const box = this.add.container(0, 0, [sprite]).setDepth(5).setVisible(false);
      this.compShadows.push(shadow);
      this.compSprites.push(sprite);
      this.compBoxes.push(box);
      this.tweens.add({
        targets: sprite,
        y: -5,
        duration: 820 + i * 170,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
        delay: i * 260,
      });
    }
    this.monSprite = this.add.image(0, 0, "spark").setOrigin(0.5, 1);
    this.monBox = this.add.container(0, 0, [this.monSprite]).setDepth(6).setVisible(false);
    this.rays = this.add.graphics().setDepth(7).setVisible(false);
    this.rings = this.add.graphics().setDepth(7).setVisible(false);
    this.slash = this.add.graphics().setDepth(8).setVisible(false);
    this.darkOverlay = this.add.rectangle(0, 0, 4000, 4000, 0x0a0618, 0).setOrigin(0, 0).setDepth(2.5);
    this.portalRing = this.add.graphics().setDepth(5).setVisible(false);

    // Phaser >=3.60 replaced ParticleEmitterManager with a direct emitter:
    // add.particles(x, y, texture, config). Older Phaser (artifact runtime)
    // uses add.particles(texture).createEmitter(config). Support both so the
    // same source builds/runs in the artifact and the standalone Vite app.
    const makeEmitter = (
      texture: string,
      config: Record<string, unknown>,
    ): Phaser.GameObjects.Particles.ParticleEmitter => {
      const minor = Number(Phaser.VERSION.split(".")[1] ?? 0);
      const add = this.add as unknown as {
        particles: (...args: unknown[]) => {
          createEmitter?: (cfg: Record<string, unknown>) => Phaser.GameObjects.Particles.ParticleEmitter;
          setDepth: (depth: number) => void;
        };
      };
      if (minor >= 60) {
        const emitter = add.particles(0, 0, texture, config) as unknown as Phaser.GameObjects.Particles.ParticleEmitter & {
          setDepth: (depth: number) => void;
        };
        emitter.setDepth(9);
        return emitter;
      }
      const manager = add.particles(texture);
      const emitter = manager.createEmitter!(config);
      manager.setDepth(9);
      return emitter;
    };
    this.hearts = makeEmitter("heart", {
      on: false,
      speed: { min: 30, max: 95 },
      angle: { min: 240, max: 300 },
      lifespan: 1150,
      scale: { start: 1, end: 0.3 },
      alpha: { start: 1, end: 0 },
      gravityY: -65,
      rotate: { min: -30, max: 30 },
    });
    this.sparks = makeEmitter("spark", {
      on: false,
      speed: { min: 60, max: 260 },
      lifespan: 680,
      scale: { start: 1.15, end: 0 },
      alpha: { start: 1, end: 0 },
      gravityY: 230,
      tint: [0xffe66d, 0xffffff, 0xffb340, 0xff5d73],
      blendMode: "ADD",
    });
    this.poof = makeEmitter("poof", {
      on: false,
      speed: { min: 25, max: 115 },
      lifespan: 780,
      scale: { start: 0.55, end: 1.6 },
      alpha: { start: 0.75, end: 0 },
      gravityY: -35,
    });

    // Ambient fireflies / dust motes drifting through the arena.
    if (!this.reducedMotion) {
      for (let i = 0; i < 16; i++) {
        const fly = this.add
          .image(Math.random() * 400, Math.random() * 300, "spark")
          .setDepth(3)
          .setAlpha(0.25 + Math.random() * 0.4)
          .setScale(0.1 + Math.random() * 0.18)
          .setTint(THEMES[this.theme].accent);
        this.fireflies.push(fly);
        this.tweens.add({
          targets: fly,
          x: `+=${(Math.random() - 0.5) * 90}`,
          y: `+=${(Math.random() - 0.5) * 60}`,
          alpha: 0.12,
          duration: 2600 + Math.random() * 2600,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
          delay: Math.random() * 1600,
        });
      }
    }

    // Idle life: breathing bob + squash, gentle sway; monster hover.
    const bobMs = this.reducedMotion ? 1600 : 950;
    this.tweens.add({
      targets: this.petSprite,
      y: -7,
      duration: bobMs,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    this.tweens.add({
      targets: this.petBox,
      angle: 1.1,
      duration: 2100,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    this.tweens.add({
      targets: this.monSprite,
      y: -10,
      angle: 1.8,
      duration: 820,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
    // Contact shadows breathe with the bob.
    this.tweens.add({
      targets: [this.petShadow, this.monShadow],
      alpha: 0.32,
      duration: bobMs,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    // Blinking: swap to a closed-eyes texture briefly every few seconds.
    this.time.addEvent({
      delay: 3400,
      loop: true,
      callback: () => {
        if (this.petParams.stage === 0 || this.petParams.mood === "dead" || this.petParams.mood === "hungry") return;
        this.petBlink = true;
        this.refreshPetTexture();
        this.refreshCompanionTextures();
        this.time.delayedCall(150, () => {
          this.petBlink = false;
          this.refreshPetTexture();
          this.refreshCompanionTextures();
        });
      },
    });
    this.time.addEvent({
      delay: 2900,
      loop: true,
      startAt: 1400,
      callback: () => {
        if (!this.monParams) return;
        this.monBlink = true;
        this.refreshMonsterTexture();
        this.time.delayedCall(140, () => {
          this.monBlink = false;
          this.refreshMonsterTexture();
        });
      },
    });

    // Occasional taunt hop so idle monsters feel alive, not statues.
    this.time.addEvent({
      delay: 5200,
      loop: true,
      callback: () => {
        if (this.reducedMotion || !this.monParams || !this.monBox.visible) return;
        const homeY = this.monBox.y;
        this.tweens.add({
          targets: this.monBox,
          y: homeY - (this.monParams.damaged ? 10 : 20),
          angle: this.monParams.damaged ? -4 : 5,
          duration: 190,
          yoyo: true,
          ease: "Quad.easeOut",
          onComplete: () => this.monBox.setY(homeY).setAngle(0),
        });
        if (Math.random() < 0.5) {
          this.floatText(this.monBox.x, homeY - 170, this.monParams.damaged ? "Gừ…!" : "!", "#ffb3d9", 22);
        }
      },
    });

    // Watchdog: if an entrance/attack tween ever stalls (tab throttling,
    // tween conflicts), snap actors home so nobody stays invisible/stuck.
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.tweens.timeScale < 1 && Date.now() - this.lastEffectAt > 600) {
          this.tweens.timeScale = 1;
        }
        if (
          this.monParams &&
          this.monBox.visible &&
          Date.now() - this.entranceAt > 1600 &&
          (this.monBox.y < 0 || this.monBox.alpha < 0.9)
        ) {
          this.monBox
            .setPosition(this.scale.width * 0.73, this.scale.height * 0.845)
            .setScale(1)
            .setAngle(0)
            .setAlpha(1);
          this.monShadow.setAlpha(0.45);
        }
        if (Date.now() - this.lastEffectAt > 1800 && this.petBox.x > this.scale.width * 0.45) {
          this.layout();
        }
      },
    });

    this.layout();
    this.scale.on("resize", () => this.layout());
    this.ready = true;
    this.onReady?.();
  }

  override update(time: number, delta: number) {
    if (!this.ready) return;
    // Parallax drift + aura breathing.
    if (!this.reducedMotion && this.bgFar) {
      this.bgFar.x = -8 + Math.sin(time / 5200) * 8;
    }
    const pulse = 1 + Math.sin(time / 620) * 0.07;
    if (this.petAura.visible) this.petAura.setScale(this.petAura.getData("baseScale") * pulse);
    if (this.monAura.visible) this.monAura.setScale(this.monAura.getData("baseScale") * (2 - pulse));
    // Reflections follow the idle bob (inverted, squashed).
    if (this.petReflect.visible) this.petReflect.y = this.petBox.y + 3 - this.petSprite.y * 0.35;
    if (this.monReflect.visible) this.monReflect.y = this.monBox.y + 3 - this.monSprite.y * 0.35;
    // FPS guard: sustained slow frames -> drop ambient effects.
    if (!this.lowFx && delta > 0 && delta < 200) {
      this.frameEma = this.frameEma * 0.95 + delta * 0.05;
      this.frameCount++;
      if (this.frameCount > 300 && this.frameEma > 25) {
        this.lowFx = true;
        for (const fly of this.fireflies) fly.setVisible(false);
      }
    }
  }

  private fxCount(n: number): number {
    return this.reducedMotion || this.lowFx ? Math.max(Math.round(n / 2), 3) : n;
  }

  private layout() {
    const w = this.scale.width;
    const h = this.scale.height;
    if (!w || !h || !this.bgSky) return;
    this.bgHasMonster = this.monParams !== null;
    this.makeBackground(w, h);
    this.bgSky.setTexture("arena-sky").setDisplaySize(w, h);
    this.bgFar.setTexture("arena-far").setDisplaySize(w + 16, h);
    this.bgFloor.setTexture("arena-floor").setDisplaySize(w, h);
    const groundY = h * 0.845;
    // Character art fills ~40-51% of its square texture, so the sprite box
    // is ~1.05x arena height to land the visible character at 42-53%.
    const actorSize = Math.min(h * 1.05, w * 0.54, 320);
    const monSize = actorSize * (this.monParams?.boss ? 1.14 : 1.02);
    this.petSprite.setDisplaySize(actorSize, actorSize);
    this.monSprite.setDisplaySize(monSize, monSize);
    const hasMonster = this.monParams !== null;
    const mainX = hasMonster ? w * 0.27 : this.compParams.length > 0 ? w * 0.36 : w * 0.5;
    this.petBox.setPosition(mainX, groundY);
    this.monBox.setPosition(w * 0.73, groundY);
    // Companions stand smaller beside the main pet (home and arena alike).
    const compSize = actorSize * 0.56;
    const compXs = hasMonster ? [w * 0.08, w * 0.46] : [w * 0.13, w * 0.59];
    this.compBoxes.forEach((box, i) => {
      const visible = i < this.compParams.length;
      box.setVisible(visible).setPosition(compXs[i] ?? w * 0.1, groundY);
      this.compSprites[i]?.setDisplaySize(compSize, compSize);
      this.compShadows[i]
        ?.setVisible(visible)
        .setPosition(compXs[i] ?? w * 0.1, groundY + 4)
        .setDisplaySize(compSize * 0.64, compSize * 0.16);
    });
    this.petShadow.setPosition(mainX, groundY + 4).setDisplaySize(actorSize * 0.64, actorSize * 0.16);
    this.monShadow.setPosition(w * 0.73, groundY + 4).setDisplaySize(monSize * 0.64, monSize * 0.16);
    this.petReflect.setPosition(mainX, groundY + 3).setDisplaySize(actorSize, actorSize * 0.36);
    this.monReflect.setPosition(w * 0.73, groundY + 3).setDisplaySize(monSize, monSize * 0.36);
    const petAuraSize = actorSize * 1.9;
    this.petAura
      .setPosition(mainX, groundY - actorSize * 0.46)
      .setDisplaySize(petAuraSize, petAuraSize)
      .setData("baseScale", this.petAura.scaleX);
    const monAuraSize = monSize * 2;
    this.monAura
      .setPosition(w * 0.73, groundY - monSize * 0.46)
      .setDisplaySize(monAuraSize, monAuraSize)
      .setData("baseScale", this.monAura.scaleX);
    this.rays.setPosition(mainX, groundY - actorSize * 0.45);
    this.rings.setPosition(mainX, groundY - actorSize * 0.45);
    for (const fly of this.fireflies) {
      if (fly.x > w) fly.x = Math.random() * w;
      if (fly.y > h) fly.y = Math.random() * h * 0.8;
    }
  }

  private makeCanvasTexture(
    key: string,
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
  ) {
    if (this.textures.exists(key)) this.textures.remove(key);
    const tex = this.textures.createCanvas(key, width, height);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, width, height);
    draw(ctx);
    tex.refresh();
  }

  /** Evict old character textures so a long session stays memory-light. */
  private trackTexture(cache: string[], key: string, keep: number) {
    if (!cache.includes(key)) cache.push(key);
    while (cache.length > keep) {
      const old = cache.shift();
      if (old && old !== key && this.textures.exists(old)) this.textures.remove(old);
    }
  }

  private makeStaticTextures() {
    this.makeCanvasTexture("heart", 48, 48, (ctx) => {
      const grad = ctx.createLinearGradient(0, 4, 0, 44);
      grad.addColorStop(0, "#ff8fab");
      grad.addColorStop(1, "#e5486c");
      ctx.fillStyle = grad;
      heartPath(ctx, 24, 21, 14);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ellipse(ctx, 16, 14, 5, 3.4, -0.6);
      ctx.fill();
    });
    this.makeCanvasTexture("spark", 36, 36, (ctx) => {
      const grad = ctx.createRadialGradient(18, 18, 1, 18, 18, 18);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.35, "rgba(255,240,190,0.9)");
      grad.addColorStop(1, "rgba(255,230,109,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(18, 18, 18, 0, Math.PI * 2);
      ctx.fill();
      star(ctx, 18, 18, 11);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fill();
    });
    this.makeCanvasTexture("poof", 96, 96, (ctx) => {
      for (const [ox, oy, r] of [[48, 48, 44], [30, 58, 26], [66, 58, 26], [48, 32, 28]] as const) {
        const grad = ctx.createRadialGradient(ox, oy, 3, ox, oy, r);
        grad.addColorStop(0, "rgba(244,240,255,0.95)");
        grad.addColorStop(0.6, "rgba(200,188,240,0.5)");
        grad.addColorStop(1, "rgba(200,188,240,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    this.makeCanvasTexture("shadow", 180, 60, (ctx) => {
      const grad = ctx.createRadialGradient(90, 30, 5, 90, 30, 88);
      grad.addColorStop(0, "rgba(8,4,26,0.9)");
      grad.addColorStop(0.6, "rgba(8,4,26,0.45)");
      grad.addColorStop(1, "rgba(8,4,26,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(90, 30, 88, 28, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    this.makeCanvasTexture("glow", 256, 256, (ctx) => {
      const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
      grad.addColorStop(0, "rgba(255,255,255,0.85)");
      grad.addColorStop(0.4, "rgba(255,255,255,0.32)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(128, 128, 128, 0, Math.PI * 2);
      ctx.fill();
    });
    this.makeCanvasTexture("pet-egg", TEX, TEX, (ctx) => {
      drawPet(ctx, TEX / 2, TEX - 24, speciesById("cat"), 0, "idle", DRAW_SCALE, false, false);
    });
  }

  private themeFor(seed: string | null, boss: boolean): ArenaTheme {
    if (!seed) return "night";
    if (seed.startsWith("__grammar")) return "library";
    if (boss) return "volcano";
    if (categoryOf(seed) === "it") return "cyber";
    const themes: ArenaTheme[] = ["forest", "ocean", "ice", "night"];
    return themes[hashCode(seed) % themes.length] ?? "night";
  }

  private setTheme(theme: ArenaTheme) {
    if (theme === this.theme && this.bgKey) return;
    this.theme = theme;
    this.bgKey = "";
    if (this.ready) {
      this.layout();
      // Soft crossfade into the new arena.
      for (const layer of [this.bgSky, this.bgFar, this.bgFloor]) {
        layer.setAlpha(0.35);
        this.tweens.add({ targets: layer, alpha: 1, duration: 520, ease: "Sine.easeOut" });
      }
      for (const fly of this.fireflies) fly.setTint(THEMES[theme].accent);
    }
  }

  private makeBackground(w: number, h: number) {
    const key = `${this.theme}-${Math.round(w)}x${Math.round(h)}-${this.bgHasMonster ? "vs" : "home"}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    const T = THEMES[this.theme];
    const SS = 2; // supersample the backdrop for crisp gradients/edges
    const groundY = h * 0.845;

    // --- sky layer: gradient, aurora, stars, celestial body ---
    this.makeCanvasTexture("arena-sky", Math.round(w * SS), Math.round(h * SS), (ctx) => {
      ctx.scale(SS, SS);
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, T.sky[0]);
      sky.addColorStop(0.55, T.sky[1]);
      sky.addColorStop(1, T.sky[2]);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < T.ribbons.length; i++) {
        const offset = i * 26;
        ctx.fillStyle = T.ribbons[i] ?? T.ribbons[0]!;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.1 + offset);
        ctx.bezierCurveTo(w * 0.3, h * 0.02 + offset, w * 0.55, h * 0.2 + offset, w, h * 0.08 + offset);
        ctx.lineTo(w, h * 0.2 + offset);
        ctx.bezierCurveTo(w * 0.55, h * 0.32 + offset, w * 0.3, h * 0.14 + offset, 0, h * 0.24 + offset);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "#ffffff";
      for (let i = 0; i < 70; i++) {
        const sx = (((i * 97) % 100) / 100) * w;
        const sy = (((i * 53) % 52) / 100) * h;
        ctx.globalAlpha = 0.25 + ((i * 29) % 65) / 100;
        if (i % 9 === 0) {
          star(ctx, sx, sy, 3.4);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, i % 5 === 0 ? 1.8 : 1.05, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      // celestial body with halo (moon / sun / planet by theme)
      const mx = w * 0.88;
      const my = h * 0.15;
      const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 78);
      halo.addColorStop(0, hexA(T.celestial, 0.5));
      halo.addColorStop(1, hexA(T.celestial, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 78, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = T.celestial;
      ctx.beginPath();
      ctx.arc(mx, my, 22, 0, Math.PI * 2);
      ctx.fill();
      if (this.theme === "night" || this.theme === "forest") {
        ctx.fillStyle = T.sky[1];
        ctx.beginPath();
        ctx.arc(mx + 10, my - 5, 18, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.theme === "cyber") {
        ctx.strokeStyle = hexA(T.celestial, 0.8);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(mx, my, 30, 9, -0.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      // horizon glow
      const horizon = ctx.createLinearGradient(0, groundY - h * 0.3, 0, groundY + 20);
      horizon.addColorStop(0, "rgba(255,255,255,0)");
      horizon.addColorStop(1, hexA(T.celestial, 0.14));
      ctx.fillStyle = horizon;
      ctx.fillRect(0, groundY - h * 0.3, w, h * 0.3 + 20);
    });

    // --- far layer: themed silhouettes + glowing props (parallax) ---
    this.makeCanvasTexture("arena-far", Math.round((w + 16) * SS), Math.round(h * SS), (ctx) => {
      ctx.scale(SS, SS);
      const W = w + 16;
      if (this.theme === "cyber") {
        // city skyline with lit windows + circuit traces
        ctx.fillStyle = T.far;
        let bx = -6;
        let i = 0;
        while (bx < W) {
          const bw = 34 + ((i * 37) % 40);
          const bh = h * (0.22 + ((i * 53) % 30) / 100);
          ctx.fillRect(bx, groundY + 10 - bh, bw, bh);
          ctx.fillStyle = hexA(T.celestial, 0.75);
          for (let wy = 0; wy < 5; wy++) {
            for (let wx = 0; wx < 3; wx++) {
              if ((i * 7 + wy * 3 + wx) % 3 !== 0) {
                ctx.fillRect(bx + 6 + wx * (bw / 3.2), groundY - bh + 12 + wy * (bh / 6), 5, 7);
              }
            }
          }
          ctx.fillStyle = T.far;
          bx += bw + 7;
          i++;
        }
        ctx.strokeStyle = "rgba(53,224,200,0.5)";
        ctx.lineWidth = 2;
        for (let t = 0; t < 5; t++) {
          const ty = groundY - h * (0.08 + t * 0.09);
          ctx.beginPath();
          ctx.moveTo(0, ty);
          ctx.lineTo(W * (0.25 + t * 0.13), ty);
          ctx.lineTo(W * (0.3 + t * 0.13), ty - 16);
          ctx.lineTo(W, ty - 16);
          ctx.stroke();
          circle(ctx, W * (0.3 + t * 0.13), ty - 16, 3.5);
          ctx.fillStyle = "#35e0c8";
          ctx.fill();
        }
      } else if (this.theme === "forest") {
        // pine forest silhouette, two depths
        for (const [depth, color, base] of [[0, T.farAccent, 0.34], [1, T.far, 0.46]] as const) {
          ctx.fillStyle = color;
          for (let i = 0; i < 13; i++) {
            const tx = (i / 12) * W + (depth === 0 ? 14 : -6);
            const th = h * (base + ((i * 41 + depth * 17) % 16) / 100);
            const tw = 26 + ((i * 29) % 18);
            for (let tier = 0; tier < 3; tier++) {
              const ty = groundY + 10 - (th / 3) * tier;
              ctx.beginPath();
              ctx.moveTo(tx - tw * (1 - tier * 0.24), ty);
              ctx.lineTo(tx, ty - th / 2.6);
              ctx.lineTo(tx + tw * (1 - tier * 0.24), ty);
              ctx.closePath();
              ctx.fill();
            }
            ctx.fillRect(tx - 3, groundY - 2, 6, 14);
          }
        }
      } else if (this.theme === "ocean") {
        // layered waves + coral silhouettes
        for (const [amp, color, yOff] of [[16, T.farAccent, 0.3], [22, T.far, 0.16]] as const) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(0, groundY + 12);
          for (let x = 0; x <= W; x += 16) {
            ctx.lineTo(x, groundY - h * yOff + Math.sin(x / 46 + yOff * 20) * amp);
          }
          ctx.lineTo(W, groundY + 12);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = "#ff8fab";
        ctx.lineCap = "round";
        for (const cx of [0.07, 0.93]) {
          ctx.lineWidth = 7;
          for (let b = 0; b < 4; b++) {
            ctx.beginPath();
            ctx.moveTo(W * cx, groundY + 8);
            ctx.quadraticCurveTo(W * cx + (b - 1.5) * 16, groundY - 26, W * cx + (b - 1.5) * 26, groundY - 44 - (b % 2) * 14);
            ctx.stroke();
          }
        }
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        for (let i = 0; i < 18; i++) {
          circle(ctx, ((i * 61 + 9) % 100) / 100 * W, h * (0.3 + ((i * 37) % 42) / 100), 2 + (i % 3));
          ctx.fill();
        }
      } else if (this.theme === "library") {
        // towering bookshelves with glowing book spines + floating letters
        for (let shelf = 0; shelf < 3; shelf++) {
          const sy = groundY - h * (0.52 - shelf * 0.17);
          ctx.fillStyle = T.far;
          ctx.fillRect(0, sy + h * 0.13, W, 8);
          let bx = 4;
          let i = shelf * 13;
          while (bx < W - 10) {
            const bw = 13 + ((i * 29) % 12);
            const bh = h * (0.09 + ((i * 37) % 5) / 100);
            const spine = ["#6d4bd8", "#c9184a", "#1d7874", "#e0a81f", "#3d5a99", "#8a4a8e"][i % 6]!;
            ctx.fillStyle = spine;
            ctx.globalAlpha = 0.85;
            ctx.fillRect(bx, sy + h * 0.13 - bh, bw, bh);
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = "#ffe9a8";
            ctx.fillRect(bx + 2, sy + h * 0.13 - bh + 5, bw - 4, 3);
            ctx.globalAlpha = 1;
            bx += bw + 3;
            i++;
          }
        }
        ctx.font = "800 20px 'Baloo 2', sans-serif";
        ctx.textAlign = "center";
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = i % 2 ? "rgba(255,210,63,0.75)" : "rgba(184,243,255,0.7)";
          ctx.fillText(["A", "S", "?", "V", "!", "ED", "ING", "B", "THE", "Q"][i]!, ((i * 97 + 30) % 100) / 100 * W, h * (0.14 + ((i * 43) % 30) / 100));
        }
      } else {
        // mountains / ice peaks / volcano cone
        ctx.fillStyle = T.farAccent;
        ctx.beginPath();
        ctx.moveTo(0, groundY + 10);
        ctx.lineTo(W * 0.2, groundY - h * 0.34);
        ctx.lineTo(W * 0.42, groundY - h * 0.16);
        ctx.lineTo(W * 0.66, groundY - h * 0.4);
        ctx.lineTo(W * 0.86, groundY - h * 0.2);
        ctx.lineTo(W, groundY - h * 0.3);
        ctx.lineTo(W, groundY + 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = T.far;
        ctx.beginPath();
        ctx.moveTo(0, groundY + 10);
        if (this.theme === "volcano") {
          ctx.lineTo(W * 0.34, groundY - h * 0.1);
          ctx.lineTo(W * 0.45, groundY - h * 0.44);
          ctx.lineTo(W * 0.55, groundY - h * 0.44);
          ctx.lineTo(W * 0.68, groundY - h * 0.08);
        } else {
          ctx.lineTo(W * 0.14, groundY - h * 0.3);
          ctx.lineTo(W * 0.3, groundY - h * 0.12);
          ctx.lineTo(W * 0.46, groundY - h * 0.36);
          ctx.lineTo(W * 0.62, groundY - h * 0.14);
          ctx.lineTo(W * 0.8, groundY - h * 0.28);
        }
        ctx.lineTo(W, groundY - h * 0.1);
        ctx.lineTo(W, groundY + 10);
        ctx.closePath();
        ctx.fill();
        if (this.theme === "ice") {
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          for (const [px, py] of [[0.14, 0.3], [0.46, 0.36], [0.8, 0.28]] as const) {
            ctx.beginPath();
            ctx.moveTo(W * px - 15, groundY - h * py + 20);
            ctx.lineTo(W * px, groundY - h * py);
            ctx.lineTo(W * px + 15, groundY - h * py + 20);
            ctx.lineTo(W * px + 5, groundY - h * py + 13);
            ctx.lineTo(W * px - 4, groundY - h * py + 17);
            ctx.closePath();
            ctx.fill();
          }
        }
        if (this.theme === "volcano") {
          const lava = ctx.createLinearGradient(0, groundY - h * 0.44, 0, groundY);
          lava.addColorStop(0, "#ffd23f");
          lava.addColorStop(1, "#ff5d2e");
          ctx.fillStyle = lava;
          ctx.beginPath();
          ctx.ellipse(W * 0.5, groundY - h * 0.44, W * 0.05, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#ff7a2e";
          ctx.lineWidth = 5;
          ctx.lineCap = "round";
          for (const dir of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(W * 0.5 + dir * W * 0.03, groundY - h * 0.43);
            ctx.quadraticCurveTo(W * 0.5 + dir * W * 0.09, groundY - h * 0.26, W * 0.5 + dir * W * 0.13, groundY - h * 0.04);
            ctx.stroke();
          }
          ctx.fillStyle = "#ffb340";
          for (let i = 0; i < 16; i++) {
            ctx.globalAlpha = 0.4 + ((i * 23) % 55) / 100;
            circle(ctx, ((i * 67 + 13) % 100) / 100 * W, h * (0.2 + ((i * 43) % 45) / 100), 2.2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
      // Pine silhouettes along the horizon for depth (all themes).
      ctx.fillStyle = "rgba(8,6,26,0.72)";
      for (let i = 0; i < 11; i++) {
        const tx = (i / 10) * W + ((i * 53) % 17) - 8;
        const th = h * (0.16 + ((i * 41) % 13) / 100);
        const tw = 17 + ((i * 29) % 12);
        for (let tier = 0; tier < 3; tier++) {
          const ty = groundY + 6 - (th / 3) * tier;
          ctx.beginPath();
          ctx.moveTo(tx - tw * (1 - tier * 0.24), ty);
          ctx.lineTo(tx, ty - th / 2.7);
          ctx.lineTo(tx + tw * (1 - tier * 0.24), ty);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillRect(tx - 2.5, groundY - 2, 5, 10);
      }
      // glowing side crystals / props
      for (const [cx, ch, color] of [[0.045, 0.3, T.crystals[0]!], [0.095, 0.2, T.crystals[1]!], [0.955, 0.32, T.crystals[2]!], [0.905, 0.2, T.crystals[3]!]] as const) {
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 16;
        const grad = ctx.createLinearGradient(0, groundY + 16 - h * ch, 0, groundY + 16);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.25, color);
        grad.addColorStop(1, hexA(color, 0.55));
        ctx.fillStyle = grad;
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(W * cx - 10, groundY + 16);
        ctx.lineTo(W * cx, groundY + 16 - h * ch);
        ctx.lineTo(W * cx + 10, groundY + 16);
        ctx.lineTo(W * cx, groundY + 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    });

    // --- floor layer: soft light pools, twin platforms, foreground ---
    this.makeCanvasTexture("arena-floor", Math.round(w * SS), Math.round(h * SS), (ctx) => {
      ctx.scale(SS, SS);
      // Gentle light pools under each fighter (no harsh cones).
      const stageXs = this.bgHasMonster ? [0.27, 0.73] : [0.5];
      for (const fx of stageXs) {
        const pool = ctx.createRadialGradient(w * fx, groundY + 10, 4, w * fx, groundY + 10, w * 0.21);
        pool.addColorStop(0, "rgba(255,240,200,0.3)");
        pool.addColorStop(0.6, "rgba(255,240,200,0.12)");
        pool.addColorStop(1, "rgba(255,240,200,0)");
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.ellipse(w * fx, groundY + 10, w * 0.21, 34, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Ground meadow: broad ellipse with a clear horizon rim.
      const ground = ctx.createRadialGradient(w / 2, groundY, 10, w / 2, groundY, w * 0.6);
      ground.addColorStop(0, T.floor[0]);
      ground.addColorStop(1, T.floor[1]);
      ctx.fillStyle = ground;
      ctx.beginPath();
      ctx.ellipse(w / 2, groundY + 22, w * 0.58, 54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hexA(T.celestial, 0.35);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(w / 2, groundY + 22, w * 0.58, 54, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      // Fighter platforms with rim light (twin in battle, center at home).
      for (const fx of stageXs) {
        const plat = ctx.createRadialGradient(w * fx, groundY + 6, 4, w * fx, groundY + 10, w * 0.17);
        plat.addColorStop(0, "rgba(255,255,255,0.22)");
        plat.addColorStop(0.55, "rgba(255,255,255,0.07)");
        plat.addColorStop(1, "rgba(0,0,0,0.12)");
        ctx.fillStyle = plat;
        ctx.beginPath();
        ctx.ellipse(w * fx, groundY + 10, w * 0.165, 23, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = T.ring;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(w * fx, groundY + 10, w * 0.165, 23, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(w * fx, groundY + 10, w * 0.13, 17, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // VS energy: a soft glow column + sparkles between the fighters.
      if (this.bgHasMonster) {
      const vsGlow = ctx.createRadialGradient(w / 2, groundY - h * 0.22, 2, w / 2, groundY - h * 0.22, w * 0.14);
      vsGlow.addColorStop(0, "rgba(255,210,63,0.34)");
      vsGlow.addColorStop(1, "rgba(255,210,63,0)");
      ctx.fillStyle = vsGlow;
      ctx.beginPath();
      ctx.ellipse(w / 2, groundY - h * 0.22, w * 0.14, h * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe9a8";
      for (let i = 0; i < 9; i++) {
        const sx = w / 2 + (((i * 37) % 41) - 20);
        const sy = groundY - h * (0.08 + ((i * 29) % 34) / 100);
        ctx.globalAlpha = 0.35 + ((i * 23) % 55) / 100;
        star(ctx, sx, sy, 3 + (i % 3));
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      }
      // Foreground: grass tufts, flowers and rocks along the bottom edge.
      for (let i = 0; i < 30; i++) {
        const gx = ((i * 83 + 7) % 100) / 100 * w;
        const gh = 13 + ((i * 37) % 24);
        ctx.strokeStyle = i % 3 === 0 ? "rgba(45,212,191,0.75)" : "rgba(34,120,90,0.85)";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        for (const lean of [-6, 0, 6]) {
          ctx.beginPath();
          ctx.moveTo(gx, h + 2);
          ctx.quadraticCurveTo(gx + lean * 0.4, h - gh * 0.6, gx + lean, h - gh);
          ctx.stroke();
        }
        if (i % 4 === 0) {
          ctx.fillStyle = ["#ff8fab", "#ffd23f", "#c4b5fd", "#ffffff"][i % 4]!;
          circle(ctx, gx + 8, h - gh - 3, 3.4);
          ctx.fill();
          ctx.fillStyle = "#fff7e0";
          circle(ctx, gx + 8, h - gh - 3, 1.4);
          ctx.fill();
        }
        if (i % 6 === 2) {
          ctx.fillStyle = "rgba(148,163,196,0.8)";
          ctx.beginPath();
          ctx.ellipse(gx - 12, h - 5, 10, 6, 0, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.35)";
          ctx.beginPath();
          ctx.ellipse(gx - 15, h - 8, 4.5, 2.4, -0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // vignette / color grade
      const vig = ctx.createRadialGradient(w / 2, h * 0.46, h * 0.34, w / 2, h * 0.5, h * 0.95);
      vig.addColorStop(0, "rgba(8,4,28,0)");
      vig.addColorStop(1, "rgba(8,4,28,0.38)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    });
  }

  private petTextureKey() {
    const p = this.petParams;
    return `pet-${p.species}-${p.stage}-${p.mood}${this.petBlink ? "-blink" : ""}`;
  }

  private refreshPetTexture() {
    if (!this.ready) return;
    const key = this.petTextureKey();
    if (!this.textures.exists(key)) {
      const p = this.petParams;
      this.makeCanvasTexture(key, TEX, TEX, (ctx) => {
        drawPet(ctx, TEX / 2, TEX - 24, speciesById(p.species), p.stage, p.mood, DRAW_SCALE, this.petBlink, false);
      });
    }
    this.trackTexture(this.petTexCache, key, 8);
    this.petSprite.setTexture(key);
    this.petReflect.setTexture(key);
    this.layout();
  }

  setPet(species: string, stage: number, mood: PetMood) {
    this.lastStage = this.petParams.stage;
    this.petParams = { species, stage, mood };
    if (!this.ready) return;
    this.refreshPetTexture();
    const sp = speciesById(species);
    const showAura =
      mood !== "dead" && (sp.rarity === "epic" || sp.rarity === "legendary" || stage >= 4);
    this.petAura
      .setVisible(showAura)
      .setTint(sp.rarity === "legendary" || stage >= 4 ? 0xffb340 : parseInt(sp.colors.accent.replace("#", ""), 16))
      .setAlpha(sp.rarity === "legendary" ? 0.55 : 0.4);
    this.layout();
  }

  setCompanions(list: Array<{ speciesId: string; stage: number }>) {
    this.compParams = list.slice(0, 2);
    if (!this.ready) return;
    this.refreshCompanionTextures();
    this.layout();
  }

  private refreshCompanionTextures() {
    if (!this.ready) return;
    this.compParams.forEach((comp, i) => {
      const sprite = this.compSprites[i];
      if (!sprite) return;
      const blink = this.petBlink && comp.stage > 0;
      const key = `pet-${comp.speciesId}-${comp.stage}-idle${blink ? "-blink" : ""}`;
      if (!this.textures.exists(key)) {
        this.makeCanvasTexture(key, TEX, TEX, (ctx) => {
          drawPet(ctx, TEX / 2, TEX - 24, speciesById(comp.speciesId), comp.stage, "idle", DRAW_SCALE, blink, false);
        });
      }
      this.trackTexture(this.petTexCache, key, 14);
      sprite.setTexture(key);
    });
  }

  private monsterTextureKey() {
    if (!this.monParams) return "";
    return `mon-${this.monParams.seed}-${this.monParams.boss ? "boss" : "std"}${this.monParams.damaged ? "-hurt" : ""}${this.monBlink ? "-blink" : ""}`;
  }

  private refreshMonsterTexture() {
    if (!this.ready || !this.monParams) return;
    const key = this.monsterTextureKey();
    if (!this.textures.exists(key)) {
      const { seed, boss, damaged } = this.monParams;
      this.makeCanvasTexture(key, TEX, TEX, (ctx) => {
        drawMonster(ctx, TEX / 2, TEX - 24, seed, boss, DRAW_SCALE, this.monBlink, damaged);
      });
    }
    this.trackTexture(this.monTexCache, key, 6);
    this.monSprite.setTexture(key).clearTint();
    this.monReflect.setTexture(key);
  }

  setMonster(
    seed: string | null,
    boss: boolean,
    damaged = false,
    kind: "normal" | "boss" | "grammarBoss" = boss ? "boss" : "normal",
  ) {
    if (!seed) {
      this.monParams = null;
      this.setTheme("night");
      if (this.ready) {
        this.monBox.setVisible(false);
        this.monShadow.setVisible(false);
        this.monReflect.setVisible(false);
        this.monAura.setVisible(false);
      }
      return;
    }
    const changed =
      this.monParams?.seed !== seed ||
      this.monParams?.boss !== boss ||
      this.monParams?.damaged !== damaged ||
      this.monParams?.kind !== kind;
    this.monParams = { seed, boss, damaged, kind };
    this.setTheme(this.themeFor(seed, boss));
    if (!this.ready) return;
    this.refreshMonsterTexture();
    this.monBox.setVisible(true).setAlpha(1).setAngle(0);
    this.monShadow.setVisible(true);
    this.monReflect.setVisible(true);
    this.monAura
      .setVisible(boss || kind === "grammarBoss")
      .setTint(kind === "grammarBoss" ? 0x8b6cf0 : 0xff5d73)
      .setAlpha(0.5);
    this.layout();
    if (!changed) {
      this.monBox.setScale(1);
      return;
    }
    this.entranceAt = Date.now();
    this.playEntrance(seed, boss, damaged, kind);
  }

  setCombo(combo: number) {
    this.comboCount = combo;
  }

  /** Varied monster entrances: sky-drop, portal rise, dash-in, smoke pop;
   *  bosses darken the arena with lightning/runes and a name banner. */
  private playEntrance(
    seed: string,
    boss: boolean,
    damaged: boolean,
    kind: "normal" | "boss" | "grammarBoss",
  ) {
    const w = this.scale.width;
    const h = this.scale.height;
    const homeX = w * 0.73;
    const homeY = h * 0.845;
    const big = boss || kind === "grammarBoss";
    const finish = () => {
      this.monBox.setPosition(homeX, homeY).setScale(1).setAngle(0).setAlpha(1);
      this.monShadow.setAlpha(0.45);
      this.poof.explode(this.fxCount(big ? 18 : 9), homeX, homeY - 10);
      if (big) {
        this.floatText(
          homeX,
          homeY - 190,
          kind === "grammarBoss" ? "TRÙM NGỮ PHÁP!" : "BOSS!",
          "#ffb340",
          32,
        );
      } else if (damaged) {
        this.floatText(homeX, homeY - 178, "Nó quay lại rồi!", "#ff8fab", 20);
      }
    };
    if (this.reducedMotion) {
      this.monBox.setPosition(homeX, homeY).setScale(1).setAlpha(0);
      this.tweens.add({ targets: this.monBox, alpha: 1, duration: 260, onComplete: finish });
      return;
    }
    if (big) {
      // Arena darkens, lightning cracks, runes ring the landing spot.
      this.darkOverlay.setAlpha(0);
      this.tweens.add({ targets: this.darkOverlay, alpha: 0.55, duration: 240, yoyo: true, hold: 420 });
      const bolt = this.add.graphics().setDepth(9);
      bolt.lineStyle(4, 0xffe66d, 0.95);
      let bx = homeX + 30;
      bolt.beginPath();
      bolt.moveTo(bx, 0);
      for (let i = 1; i <= 5; i++) {
        bx += (i % 2 ? -1 : 1) * (14 + Math.random() * 16);
        bolt.lineTo(bx, (homeY / 5) * i);
      }
      bolt.strokePath();
      bolt.lineStyle(2, 0xffffff, 0.9);
      bolt.strokePath();
      this.tweens.add({
        targets: bolt,
        alpha: 0,
        duration: 420,
        delay: 120,
        onComplete: () => bolt.destroy(),
      });
      this.cameras.main.flash(200, 255, 230, 150, false);
      this.cameras.main.shake(320, 0.008);
      this.rings.clear().setVisible(true).setAlpha(0.95).setScale(0.4);
      this.rings.setPosition(homeX, homeY - 70);
      for (const [radius, width, col] of [[80, 5, 0xffd23f], [104, 3.5, 0x8b6cf0], [128, 2.5, 0xffffff]] as const) {
        this.rings.lineStyle(width, col, 0.9).strokeCircle(0, 0, radius);
      }
      this.tweens.add({
        targets: this.rings,
        scale: 1.35,
        angle: 90,
        alpha: 0,
        duration: 850,
        ease: "Quad.easeOut",
        onComplete: () => this.rings.setVisible(false),
      });
      this.monBox.setPosition(homeX, -90).setScale(1.15);
      this.monShadow.setAlpha(0.12);
      this.tweens.add({
        targets: this.monBox,
        y: homeY,
        duration: 620,
        ease: "Bounce.easeOut",
        onComplete: finish,
      });
      this.tweens.add({ targets: this.monShadow, alpha: 0.45, duration: 620 });
      return;
    }
    const variant = hashCode(seed + (damaged ? ":hurt" : "")) % 4;
    if (variant === 0) {
      // Drop from the sky with squash + dust; shadow grows as it falls.
      this.monBox.setPosition(homeX, -70).setScale(0.96, 1.08);
      this.monShadow.setAlpha(0.1).setScale(0.55);
      this.tweens.add({
        targets: this.monBox,
        y: homeY,
        duration: 480,
        ease: "Bounce.easeOut",
        onComplete: () => {
          this.tweens.add({
            targets: this.monBox,
            scaleX: 1.14,
            scaleY: 0.84,
            duration: 90,
            yoyo: true,
            onComplete: finish,
          });
        },
      });
      this.tweens.add({ targets: this.monShadow, alpha: 0.45, scaleX: 1, scaleY: 1, duration: 480 });
    } else if (variant === 1) {
      // Rise through a glowing portal ring.
      this.portalRing.clear().setVisible(true).setAlpha(1).setPosition(homeX, homeY - 6);
      for (const [rx, col, lw] of [[72, 0x8b6cf0, 6], [56, 0xffd23f, 3.5], [88, 0xffffff, 2]] as const) {
        this.portalRing.lineStyle(lw, col, 0.9).strokeEllipse(0, 0, rx * 2, rx * 0.52);
      }
      this.monBox.setPosition(homeX, homeY + 66).setScale(0.7).setAlpha(0);
      this.tweens.add({
        targets: this.monBox,
        y: homeY,
        alpha: 1,
        scale: 1,
        duration: 560,
        ease: "Back.easeOut",
        onComplete: finish,
      });
      this.tweens.add({
        targets: this.portalRing,
        alpha: 0,
        scaleX: 1.5,
        scaleY: 1.9,
        duration: 620,
        ease: "Quad.easeOut",
        onComplete: () => this.portalRing.setVisible(false).setScale(1),
      });
      this.sparks.explode(this.fxCount(16), homeX, homeY - 30);
    } else if (variant === 2) {
      // Dash in from the right with speed lines.
      const lines = this.add.graphics().setDepth(5);
      lines.lineStyle(3.5, 0xffffff, 0.65);
      for (let i = 0; i < 6; i++) {
        const ly = homeY - 130 + i * 22;
        lines.beginPath();
        lines.moveTo(w + 10, ly);
        lines.lineTo(w - 90 - (i % 3) * 36, ly);
        lines.strokePath();
      }
      this.monBox.setPosition(w + 110, homeY - 16).setAngle(-7).setScale(1.06, 0.94);
      this.tweens.add({
        targets: this.monBox,
        x: homeX,
        y: homeY,
        angle: 0,
        duration: 420,
        ease: "Quad.easeOut",
        onComplete: finish,
      });
      this.tweens.add({
        targets: lines,
        x: -w * 0.5,
        alpha: 0,
        duration: 460,
        ease: "Quad.easeOut",
        onComplete: () => lines.destroy(),
      });
    } else {
      // Pop out of a smoke puff, spinning in.
      this.monBox.setPosition(homeX, homeY - 44).setScale(0.1).setAngle(-160).setAlpha(0);
      this.poof.explode(this.fxCount(20), homeX, homeY - 70);
      this.tweens.add({
        targets: this.monBox,
        y: homeY,
        scale: 1,
        angle: 0,
        alpha: 1,
        duration: 520,
        ease: "Back.easeOut",
        onComplete: finish,
      });
    }
  }

  private floatText(x: number, y: number, text: string, color: string, size = 24) {
    const label = this.add
      .text(x, y, text, {
        fontFamily: "'Baloo 2', 'Be Vietnam Pro', sans-serif",
        fontSize: `${size}px`,
        fontStyle: "800",
        color,
        stroke: "#241857",
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(10)
      .setScale(0.6);
    this.tweens.add({
      targets: label,
      scale: 1.08,
      duration: 150,
      ease: "Back.easeOut",
      onComplete: () => {
        this.tweens.add({
          targets: label,
          y: y - 52,
          alpha: 0,
          scale: 0.96,
          duration: 780,
          ease: "Sine.easeOut",
          onComplete: () => label.destroy(),
        });
      },
    });
  }

  private slashTrail(x: number, y: number, color: number, flip: boolean) {
    this.slash.clear().setVisible(true).setAlpha(1);
    const dir = flip ? -1 : 1;
    for (const [radius, width, alpha, col] of [
      [58, 9, 0.35, color],
      [50, 6, 0.75, color],
      [43, 3.5, 0.98, 0xffffff],
    ] as const) {
      this.slash
        .lineStyle(width, col, alpha)
        .beginPath()
        .arc(x, y, radius, dir > 0 ? -1.05 : Math.PI - 0.75, dir > 0 ? 0.75 : Math.PI + 1.05, false)
        .strokePath();
    }
    this.tweens.add({
      targets: this.slash,
      alpha: 0,
      duration: 240,
      ease: "Quad.easeOut",
      onComplete: () => this.slash.setVisible(false),
    });
  }

  private hitStop() {
    if (this.reducedMotion) return;
    this.tweens.timeScale = 0.18;
    window.setTimeout(() => {
      this.tweens.timeScale = 1;
    }, 80);
    // Belt and braces: a second restore in case the first timer is lost.
    window.setTimeout(() => {
      if (this.tweens.timeScale < 1) this.tweens.timeScale = 1;
    }, 350);
  }

  playEffect(type: ArenaEffect) {
    if (!this.ready || type === "none") return;
    this.lastEffectAt = Date.now();
    const w = this.scale.width;
    const petHome = { x: this.petBox.x, y: this.petBox.y };
    const monHome = { x: w * 0.73, y: this.monBox.y };
    const sp = speciesById(this.petParams.species);
    const petAccent = parseInt(sp.colors.accent.replace("#", ""), 16);
    switch (type) {
      case "petAttack": {
        // anticipation crouch, then dash-lunge with motion-trail ghosts and
        // an elemental slash; combo streaks escalate size/particles/text.
        const combo = this.comboCount;
        const power = 1 + Math.min(combo, 8) * 0.09;
        if (!this.reducedMotion) {
          for (let i = 0; i < 4; i++) {
            const ghost = this.add
              .image(petHome.x, petHome.y, this.petSprite.texture.key)
              .setOrigin(0.5, 1)
              .setDisplaySize(this.petSprite.displayWidth, this.petSprite.displayHeight)
              .setAlpha(0.34 - i * 0.07)
              .setTint(petAccent)
              .setDepth(5.5);
            this.tweens.add({
              targets: ghost,
              x: monHome.x - 74 - i * 26,
              y: petHome.y - 38 + i * 7,
              alpha: 0,
              duration: 330 + i * 55,
              delay: 105 + i * 36,
              ease: "Quad.easeOut",
              onComplete: () => ghost.destroy(),
            });
          }
        }
        this.tweens.add({
          targets: this.petBox,
          x: petHome.x - 14,
          y: petHome.y + 5,
          scaleY: 0.92,
          duration: 110,
          ease: "Quad.easeOut",
          onComplete: () => {
            this.tweens.add({
              targets: this.petBox,
              x: monHome.x - 68,
              y: petHome.y - 40,
              angle: 9,
              scaleY: 1.04,
              duration: 200,
              yoyo: true,
              ease: "Quad.easeOut",
              onYoyo: () => {
                this.hitStop();
                if (!this.reducedMotion) this.cameras.main.shake(90 + combo * 12, 0.004 + combo * 0.0006);
                this.monSprite.setTintFill(0xffffff);
                this.cameras.main.flash(90, 255, 255, 255, false);
                this.sparks.explode(this.fxCount(Math.round(20 * power)), monHome.x, monHome.y - 78);
                this.slashTrail(monHome.x - 6, monHome.y - 80, petAccent, false);
                if (combo >= 2) {
                  this.slashTrail(monHome.x - 2, monHome.y - 66, 0xffd23f, true);
                }
                // knockback + squash on the monster
                this.tweens.add({
                  targets: this.monBox,
                  x: monHome.x + 20 * power,
                  scaleX: 1.12,
                  scaleY: 0.86,
                  duration: 95,
                  yoyo: true,
                  ease: "Quad.easeOut",
                  onComplete: () => this.monBox.setPosition(monHome.x, monHome.y).setScale(1),
                });
                // Companion support: visual-only hop + sparkle on alternate hits.
                this.supportCount++;
                if (this.compParams.length > 0 && this.supportCount % 2 === 0) {
                  const idx = (this.supportCount / 2 - 1) % this.compParams.length;
                  const box = this.compBoxes[idx];
                  if (box && box.visible) {
                    const homeX = box.x;
                    const homeY = box.y;
                    this.tweens.add({
                      targets: box,
                      x: homeX + (monHome.x - homeX) * 0.45,
                      y: homeY - 46,
                      angle: 8,
                      duration: 190,
                      yoyo: true,
                      ease: "Quad.easeOut",
                      onYoyo: () => {
                        this.sparks.explode(this.fxCount(8), monHome.x - 30, monHome.y - 92);
                        this.floatText(box.x, homeY - 118, "Hỗ trợ!", "#b8f3ff", 17);
                      },
                      onComplete: () => box.setPosition(homeX, homeY).setAngle(0),
                    });
                  }
                }
                this.floatText(monHome.x, monHome.y - 168, `-${Math.round(48 * power)}`, "#ffffff", Math.round(27 * power));
                if (combo >= 3) {
                  this.floatText(petHome.x + 40, petHome.y - 196, `COMBO x${combo}!`, "#ffd23f", 24 + Math.min(combo, 6) * 2);
                }
                this.tweens.add({
                  targets: this.monBox,
                  x: monHome.x + 11,
                  duration: 50,
                  yoyo: true,
                  repeat: 3,
                  onComplete: () => {
                    this.monBox.x = monHome.x;
                    this.monSprite.clearTint();
                  },
                });
              },
              onComplete: () => this.petBox.setPosition(petHome.x, petHome.y).setAngle(0).setScale(1),
            });
          },
        });
        break;
      }
      case "petHit": {
        // Monster counterattack: a glowing orb streaks in first, then it lunges.
        if (!this.reducedMotion) {
          const orb = this.add
            .image(monHome.x - 40, monHome.y - 92, "spark")
            .setDepth(9)
            .setScale(1.5)
            .setTint(0xff5d73);
          this.tweens.add({
            targets: orb,
            x: petHome.x + 18,
            y: petHome.y - 80,
            scale: 2.4,
            duration: 300,
            ease: "Quad.easeIn",
            onComplete: () => {
              this.sparks.explode(this.fxCount(12), petHome.x, petHome.y - 80);
              orb.destroy();
            },
          });
        }
        this.tweens.add({
          targets: this.monBox,
          x: monHome.x + 14,
          y: monHome.y + 5,
          scaleY: 0.92,
          duration: 110,
          ease: "Quad.easeOut",
          onComplete: () => {
            this.tweens.add({
              targets: this.monBox,
              x: petHome.x + 68,
              y: monHome.y - 36,
              angle: -9,
              scaleY: 1.04,
              duration: 200,
              yoyo: true,
              ease: "Quad.easeOut",
              onYoyo: () => {
                this.hitStop();
                if (!this.reducedMotion) this.cameras.main.shake(130, 0.006);
                this.cameras.main.flash(140, 255, 70, 90, false);
                this.petSprite.setTintFill(0xff8fa3);
                this.sparks.explode(this.fxCount(14), petHome.x, petHome.y - 78);
                this.slashTrail(petHome.x + 6, petHome.y - 80, 0xff5d73, true);
                this.floatText(petHome.x, petHome.y - 168, "-1 tim", "#ff8fab", 25);
                this.tweens.add({
                  targets: this.petBox,
                  x: petHome.x - 10,
                  duration: 50,
                  yoyo: true,
                  repeat: 3,
                  onComplete: () => {
                    this.petBox.x = petHome.x;
                    this.petSprite.clearTint();
                  },
                });
              },
              onComplete: () => this.monBox.setPosition(monHome.x, monHome.y).setAngle(0).setScale(1),
            });
          },
        });
        break;
      }
      case "monsterDie": {
        this.sparks.explode(this.fxCount(36), monHome.x, monHome.y - 78);
        this.poof.explode(this.fxCount(16), monHome.x, monHome.y - 66);
        this.hearts.explode(this.fxCount(7), monHome.x, monHome.y - 96);
        this.floatText(monHome.x, monHome.y - 176, "HẠ GỤC!", "#8affd1", 27);
        if (!this.reducedMotion) this.cameras.main.shake(110, 0.004);
        this.tweens.add({
          targets: this.monBox,
          scale: 0.05,
          alpha: 0,
          angle: 170,
          y: monHome.y - 54,
          duration: 540,
          ease: "Quad.easeIn",
          onComplete: () => {
            this.monBox.setVisible(false);
            this.monShadow.setVisible(false);
            this.monReflect.setVisible(false);
            this.monAura.setVisible(false);
          },
        });
        // soul wisp floats up and dissolves into stars
        if (!this.reducedMotion) {
          const soul = this.add
            .image(monHome.x, monHome.y - 84, "spark")
            .setDepth(9)
            .setScale(2.2)
            .setTint(0xb8f3ff)
            .setAlpha(0.95);
          this.tweens.add({
            targets: soul,
            y: monHome.y - 240,
            x: monHome.x + 26,
            alpha: 0,
            scale: 0.6,
            duration: 950,
            ease: "Sine.easeOut",
            onComplete: () => soul.destroy(),
          });
        }
        // victory bounce
        this.tweens.add({
          targets: this.petBox,
          y: petHome.y - 26,
          scaleY: 1.06,
          duration: 210,
          yoyo: true,
          repeat: 1,
          ease: "Sine.easeOut",
          onComplete: () => this.petBox.setPosition(petHome.x, petHome.y).setScale(1),
        });
        break;
      }
      case "feed": {
        this.hearts.explode(this.fxCount(20), petHome.x, petHome.y - 92);
        this.sparks.explode(this.fxCount(10), petHome.x, petHome.y - 70);
        this.floatText(petHome.x, petHome.y - 172, "+1 bữa ăn", "#ffb3d9", 24);
        this.tweens.add({
          targets: this.petBox,
          y: petHome.y - 22,
          scaleY: 1.07,
          duration: 190,
          yoyo: true,
          repeat: 2,
          ease: "Sine.easeOut",
          onComplete: () => this.petBox.setPosition(petHome.x, petHome.y).setScale(1),
        });
        break;
      }
      case "evolve": {
        const hatched = this.lastStage === 0 && this.petParams.stage >= 1;
        this.cameras.main.flash(320, 255, 240, 200, false);
        if (!this.reducedMotion) this.cameras.main.shake(160, 0.003);
        this.rays.clear().setVisible(true).setAlpha(0.9).setAngle(0);
        this.rays.fillStyle(0xffe66d, 0.5);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          this.rays.fillTriangle(
            0,
            0,
            Math.cos(a - 0.14) * 140,
            Math.sin(a - 0.14) * 140,
            Math.cos(a + 0.14) * 140,
            Math.sin(a + 0.14) * 140,
          );
        }
        this.rings.clear().setVisible(true).setAlpha(0.95).setScale(0.35);
        for (const [radius, width, col] of [[74, 5, 0xffd23f], [96, 3.5, 0xffffff], [118, 2.5, petAccent]] as const) {
          this.rings.lineStyle(width, col, 0.9).strokeCircle(0, 0, radius);
        }
        this.tweens.add({
          targets: this.rings,
          scale: 1.5,
          alpha: 0,
          duration: 900,
          ease: "Quad.easeOut",
          onComplete: () => this.rings.setVisible(false),
        });
        this.sparks.explode(this.fxCount(42), petHome.x, petHome.y - 88);
        this.poof.explode(this.fxCount(12), petHome.x, petHome.y - 72);
        this.hearts.explode(this.fxCount(10), petHome.x, petHome.y - 100);
        this.floatText(petHome.x, petHome.y - 196, hatched ? "TRỨNG NỞ!" : "TIẾN HÓA!", "#ffd23f", 32);
        this.tweens.add({ targets: this.rays, angle: 100, alpha: 0, duration: 1000, ease: "Quad.easeOut", onComplete: () => this.rays.setVisible(false) });
        this.tweens.add({
          targets: this.petBox,
          scale: 1.32,
          y: petHome.y - 30,
          duration: 440,
          yoyo: true,
          ease: "Sine.easeInOut",
          onComplete: () => this.petBox.setScale(1).setPosition(petHome.x, petHome.y),
        });
        if (!this.reducedMotion) {
          this.cameras.main.zoomTo(1.05, 420, "Sine.easeInOut", true, (_cam, progress) => {
            if (progress === 1) this.cameras.main.zoomTo(1, 420, "Sine.easeInOut");
          });
        }
        break;
      }
      case "eggDrop": {
        this.sparks.explode(this.fxCount(30), monHome.x, monHome.y - 84);
        this.hearts.explode(this.fxCount(8), monHome.x, monHome.y - 110);
        this.floatText(monHome.x, monHome.y - 188, "RỚT TRỨNG!", "#ffd23f", 30);
        if (!this.reducedMotion) this.cameras.main.shake(120, 0.003);
        // The egg arcs out of the monster toward the nest corner.
        const egg = this.add
          .image(monHome.x, monHome.y - 90, "pet-egg")
          .setDepth(10)
          .setDisplaySize(54, 54);
        const start = { x: monHome.x, y: monHome.y - 90 };
        const end = { x: 44, y: 46 };
        const flight = { t: 0 };
        this.tweens.add({
          targets: flight,
          t: 1,
          duration: this.reducedMotion ? 300 : 900,
          ease: "Sine.easeInOut",
          onUpdate: () => {
            const t = flight.t;
            egg.x = start.x + (end.x - start.x) * t;
            egg.y = start.y + (end.y - start.y) * t - Math.sin(t * Math.PI) * 110;
            egg.angle = t * 320;
            const sc = 54 * (1 - t * 0.35);
            egg.setDisplaySize(sc, sc);
          },
          onComplete: () => {
            this.sparks.explode(this.fxCount(14), end.x, end.y);
            this.floatText(end.x + 26, end.y + 30, "vào tổ!", "#ffd23f", 18);
            egg.destroy();
          },
        });
        break;
      }
      case "monsterWeaken": {
        // HP segment shatters: shards burst, monster staggers but survives.
        this.sparks.explode(this.fxCount(26), monHome.x, monHome.y - 120);
        this.floatText(monHome.x, monHome.y - 186, "VỠ 1 MÁU!", "#ff8fab", 26);
        this.tweens.add({
          targets: this.monBox,
          angle: -9,
          x: monHome.x + 16,
          scaleY: 0.9,
          duration: 130,
          yoyo: true,
          repeat: 1,
          ease: "Quad.easeOut",
          onComplete: () => this.monBox.setPosition(monHome.x, monHome.y).setAngle(0).setScale(1),
        });
        break;
      }
      case "phaseShift": {
        this.cameras.main.flash(320, 139, 108, 240, false);
        if (!this.reducedMotion) this.cameras.main.shake(200, 0.005);
        this.rings.clear().setVisible(true).setAlpha(0.95).setScale(0.3);
        this.rings.setPosition(w / 2, this.scale.height * 0.52);
        for (const [radius, width, col] of [[70, 6, 0xff5d73], [98, 4, 0xffd23f], [126, 3, 0xffffff]] as const) {
          this.rings.lineStyle(width, col, 0.9).strokeCircle(0, 0, radius);
        }
        this.tweens.add({
          targets: this.rings,
          scale: 1.7,
          angle: 120,
          alpha: 0,
          duration: 900,
          ease: "Quad.easeOut",
          onComplete: () => this.rings.setVisible(false),
        });
        this.floatText(w / 2, this.scale.height * 0.4, "TỰ LUẬN!", "#ff8fab", 36);
        this.sparks.explode(this.fxCount(34), w / 2, this.scale.height * 0.52);
        break;
      }
      case "bossRoar": {
        if (!this.reducedMotion) this.cameras.main.shake(380, 0.009);
        this.cameras.main.flash(240, 255, 90, 90, false);
        this.floatText(monHome.x, monHome.y - 200, "GÀO!!!", "#ffb340", 34);
        this.tweens.add({
          targets: this.monBox,
          scale: 1.16,
          angle: -4,
          duration: 200,
          yoyo: true,
          repeat: 1,
          ease: "Quad.easeOut",
          onComplete: () => this.monBox.setScale(1).setAngle(0),
        });
        break;
      }
      case "eggWobble": {
        this.sparks.explode(this.fxCount(6), petHome.x, petHome.y - 96);
        this.tweens.add({
          targets: this.petBox,
          angle: 10,
          scaleY: 0.96,
          duration: 125,
          yoyo: true,
          repeat: 3,
          ease: "Sine.easeInOut",
          onComplete: () => this.petBox.setAngle(0).setScale(1),
        });
        break;
      }
    }
  }
}

export function Arena({ petSpecies, petStage, petMood, companions = [], monsterSeed, monsterBoss = false, monsterDamaged = false, monsterKind, combo = 0, effect }: ArenaProps) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ArenaScene | null>(null);
  const propsRef = useRef({ petSpecies, petStage, petMood, companions, monsterSeed, monsterBoss, monsterDamaged, monsterKind, combo });
  propsRef.current = { petSpecies, petStage, petMood, companions, monsterSeed, monsterBoss, monsterDamaged, monsterKind, combo };

  useEffect(() => {
    if (!parentRef.current) return;
    const scene = new ArenaScene();
    sceneRef.current = scene;
    scene.onReady = () => {
      const p = propsRef.current;
      scene.setPet(p.petSpecies, p.petStage, p.petMood);
      scene.setCompanions(p.companions);
      scene.setCombo(p.combo);
      scene.setMonster(p.monsterSeed, p.monsterBoss, p.monsterDamaged, p.monsterKind);
    };
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: parentRef.current,
      transparent: true,
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: "100%",
        height: "100%",
      },
      scene,
      fps: { target: 60 },
      banner: false,
      render: { antialias: true, roundPixels: false, powerPreference: "high-performance" },
    });
    return () => {
      game.destroy(true);
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setPet(petSpecies, petStage, petMood);
  }, [petSpecies, petStage, petMood]);

  const companionsKey = companions.map((c) => `${c.speciesId}:${c.stage}`).join(",");
  useEffect(() => {
    sceneRef.current?.setCompanions(companions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companionsKey]);

  useEffect(() => {
    sceneRef.current?.setMonster(monsterSeed, monsterBoss, monsterDamaged, monsterKind);
  }, [monsterSeed, monsterBoss, monsterDamaged, monsterKind]);

  useEffect(() => {
    sceneRef.current?.setCombo(combo);
  }, [combo]);

  useEffect(() => {
    if (effect.type !== "none") sceneRef.current?.playEffect(effect.type);
  }, [effect]);

  return (
    <div
      ref={parentRef}
      className="h-full w-full [&>canvas]:block"
      role="img"
      aria-label="Đấu trường Phaser: pet của bạn đối đầu quái từ vựng"
    />
  );
}

/** Static pet portrait for the album / species chips (same art as the arena). */
export function PetPortrait({
  speciesId,
  stage = 3,
  mood = "idle",
  silhouette = false,
  className = "h-full w-full",
}: {
  speciesId: string;
  stage?: number;
  mood?: PetMood;
  silhouette?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, PORTRAIT_TEX, PORTRAIT_TEX);
    drawPet(ctx, PORTRAIT_TEX / 2, PORTRAIT_TEX - 6, speciesById(speciesId), stage, mood, stage >= 4 ? 1.52 : 1.72, false, silhouette);
  }, [speciesId, stage, mood, silhouette]);
  return <canvas ref={canvasRef} width={PORTRAIT_TEX} height={PORTRAIT_TEX} className={className} aria-hidden="true" />;
}
