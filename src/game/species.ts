// 20 pet species. Each player/save is randomly assigned ONE species when they
// receive an egg (weighted by rarity); the assignment is persisted and never
// rerolled on reload. When a pet dies and a new egg arrives, a new species is
// rolled for the next life. Rarity is cosmetic only — no gameplay difference.
//
// Species differ by silhouette (ears/horns/wings/tail/body shape/markings),
// not just recolor. The drawing code in Arena.tsx reads these feature keys.

export type Rarity = "common" | "rare" | "epic" | "legendary";

export const RARITY_META: Record<
  Rarity,
  { label: string; color: string; bg: string; tierChance: number }
> = {
  common: { label: "Thường", color: "#2f7d5b", bg: "#d9f2e4", tierChance: 0.55 },
  rare: { label: "Hiếm", color: "#1d6fb8", bg: "#d8ecfd", tierChance: 0.32 },
  epic: { label: "Sử thi", color: "#7c3aed", bg: "#eadffd", tierChance: 0.1 },
  legendary: { label: "Huyền thoại", color: "#b45309", bg: "#fdeec9", tierChance: 0.03 },
};

export type BodyShape = "round" | "tall" | "wide" | "dome" | "square" | "pear";
export type EarKind =
  | "cat" | "rabbit" | "fox" | "owlTuft" | "pandaRound" | "deer" | "wolf"
  | "bat" | "horns" | "antlers" | "antennae" | "gills" | "crest" | "mane"
  | "eyeStalks" | "boltEars" | "none";
export type TailKind =
  | "curl" | "fluffy" | "puff" | "spade" | "fin" | "feathers" | "mane"
  | "stinger" | "cord" | "small" | "none";
export type WingKind = "dragon" | "bat" | "bee" | "feather" | "side" | "none";
export type FaceKind = "standard" | "cat" | "snout" | "beak" | "owl" | "frog" | "robot" | "bunny";
export type MarkingKind =
  | "stripes" | "spots" | "bellyScales" | "cheekFluff" | "pandaPatches"
  | "penguinFace" | "bellyFeathers" | "shell" | "cap" | "beeStripes"
  | "screen" | "star" | "none";
export type EggPattern = "spots" | "stripes" | "stars" | "zigzag" | "swirl";

export interface SpeciesDef {
  id: string;
  name: string; // Vietnamese species name
  element: string;
  rarity: Rarity;
  trait: string; // personality line shown on home / album
  colors: { body: string; dark: string; belly: string; accent: string; accent2: string };
  shape: BodyShape;
  ears: EarKind;
  tail: TailKind;
  wings: WingKind;
  face: FaceKind;
  marking: MarkingKind;
  eggPattern: EggPattern;
}

export const SPECIES: SpeciesDef[] = [
  {
    id: "cat", name: "Mèo Mây", element: "Mây", rarity: "common",
    trait: "Lười biếng đáng yêu, học xong là ngủ gật trên sách.",
    colors: { body: "#b8a7ff", dark: "#7c5cff", belly: "#f3efff", accent: "#ff8fab", accent2: "#5b3fd6" },
    shape: "round", ears: "cat", tail: "curl", wings: "none", face: "cat", marking: "stripes", eggPattern: "stripes",
  },
  {
    id: "rabbit", name: "Thỏ Bông Tuyết", element: "Tuyết", rarity: "common",
    trait: "Nhảy nhót khắp nơi, nhớ từ nhanh như chớp.",
    colors: { body: "#f2ecff", dark: "#c9b8f5", belly: "#ffffff", accent: "#ff8fab", accent2: "#8b6cf0" },
    shape: "tall", ears: "rabbit", tail: "puff", wings: "none", face: "bunny", marking: "none", eggPattern: "spots",
  },
  {
    id: "frog", name: "Ếch Cốm", element: "Nước", rarity: "common",
    trait: "Kêu ộp ộp mỗi khi Anh trả lời đúng.",
    colors: { body: "#7ed957", dark: "#46a83a", belly: "#eaffd0", accent: "#ffb3c9", accent2: "#2f7d2a" },
    shape: "wide", ears: "eyeStalks", tail: "none", wings: "none", face: "frog", marking: "spots", eggPattern: "spots",
  },
  {
    id: "turtle", name: "Rùa Biển Nhỏ", element: "Biển", rarity: "common",
    trait: "Chậm mà chắc, không bao giờ bỏ buổi học nào.",
    colors: { body: "#57cc99", dark: "#2a9d6e", belly: "#f4e1a1", accent: "#1f7a54", accent2: "#ffd166" },
    shape: "wide", ears: "none", tail: "small", wings: "none", face: "standard", marking: "shell", eggPattern: "swirl",
  },
  {
    id: "penguin", name: "Cánh Cụt Băng", element: "Băng", rarity: "common",
    trait: "Lạch bạch đi học, trượt băng qua mọi câu khó.",
    colors: { body: "#3d5a99", dark: "#2b3f6e", belly: "#ffffff", accent: "#ffb340", accent2: "#7dd8f0" },
    shape: "pear", ears: "none", tail: "small", wings: "side", face: "beak", marking: "penguinFace", eggPattern: "zigzag",
  },
  {
    id: "panda", name: "Gấu Trúc Bông", element: "Tre", rarity: "common",
    trait: "Ôm tre ngủ, nhưng nghe từ mới là tỉnh ngay.",
    colors: { body: "#ffffff", dark: "#33334d", belly: "#ffffff", accent: "#33334d", accent2: "#57cc99" },
    shape: "round", ears: "pandaRound", tail: "puff", wings: "none", face: "standard", marking: "pandaPatches", eggPattern: "spots",
  },
  {
    id: "bee", name: "Ong Mật Nhỏ", element: "Mật ong", rarity: "common",
    trait: "Chăm chỉ nhất vườn, mỗi ngày gom một ít từ mới.",
    colors: { body: "#ffd93d", dark: "#e0a81f", belly: "#fff3c4", accent: "#4a3520", accent2: "#bfe9ff" },
    shape: "round", ears: "antennae", tail: "stinger", wings: "bee", face: "standard", marking: "beeStripes", eggPattern: "stripes",
  },
  {
    id: "mushroom", name: "Nấm Tinh Linh", element: "Rừng", rarity: "common",
    trait: "Sống dưới gốc cây, thuộc lòng mọi mẹo nhớ.",
    colors: { body: "#ffe8c9", dark: "#e0b98a", belly: "#fff6e8", accent: "#ff5d73", accent2: "#ffffff" },
    shape: "pear", ears: "none", tail: "none", wings: "none", face: "standard", marking: "cap", eggPattern: "spots",
  },
  {
    id: "fox", name: "Cáo Đuôi Mây", element: "Gió", rarity: "rare",
    trait: "Tinh nghịch, thích đố Anh những từ lắt léo.",
    colors: { body: "#ff9f43", dark: "#e06f1f", belly: "#fff4e0", accent: "#5b3a29", accent2: "#ffffff" },
    shape: "round", ears: "fox", tail: "fluffy", wings: "none", face: "snout", marking: "cheekFluff", eggPattern: "zigzag",
  },
  {
    id: "owl", name: "Cú Đêm Mọt Sách", element: "Đêm", rarity: "rare",
    trait: "Thức khuya đọc sách, biết tuốt mọi từ khó.",
    colors: { body: "#a9744f", dark: "#7c4f33", belly: "#f7e3c3", accent: "#ffb340", accent2: "#5b3a29" },
    shape: "tall", ears: "owlTuft", tail: "small", wings: "side", face: "owl", marking: "bellyFeathers", eggPattern: "stars",
  },
  {
    id: "axolotl", name: "Axolotl Hồng", element: "Nước", rarity: "rare",
    trait: "Mỉm cười cả ngày, sai cũng không sao, học lại là được.",
    colors: { body: "#ffb3c9", dark: "#f2789f", belly: "#ffe5ee", accent: "#ff5d73", accent2: "#ff8fab" },
    shape: "wide", ears: "gills", tail: "fin", wings: "none", face: "frog", marking: "spots", eggPattern: "swirl",
  },
  {
    id: "deer", name: "Hươu Sao Nhỏ", element: "Rừng", rarity: "rare",
    trait: "Hiền lành, gạc lấp lánh như sao mỗi khi tiến hóa.",
    colors: { body: "#e0a878", dark: "#b97a4e", belly: "#fff0dd", accent: "#8a5a33", accent2: "#ffffff" },
    shape: "tall", ears: "antlers", tail: "small", wings: "none", face: "snout", marking: "spots", eggPattern: "stars",
  },
  {
    id: "bat", name: "Dơi Đêm Nhỏ", element: "Đêm", rarity: "rare",
    trait: "Bay vòng vòng trên đấu trường, cổ vũ Anh hết mình.",
    colors: { body: "#7c5cff", dark: "#5536c9", belly: "#d9ccff", accent: "#ff8fab", accent2: "#3d2791" },
    shape: "round", ears: "bat", tail: "none", wings: "bat", face: "standard", marking: "none", eggPattern: "stars",
  },
  {
    id: "octopus", name: "Bạch Tuộc Tím", element: "Biển sâu", rarity: "rare",
    trait: "Tám tay cầm tám cuốn sách, học một lúc nhiều từ.",
    colors: { body: "#b388ff", dark: "#7c4dff", belly: "#e6dbff", accent: "#ff8fab", accent2: "#5e35b1" },
    shape: "dome", ears: "none", tail: "none", wings: "none", face: "standard", marking: "spots", eggPattern: "swirl",
  },
  {
    id: "wolf", name: "Sói Bạc", element: "Trăng", rarity: "rare",
    trait: "Trung thành, hú vang mỗi khi Anh giữ được chuỗi học.",
    colors: { body: "#9aa7c7", dark: "#64739c", belly: "#eef2ff", accent: "#4c5a80", accent2: "#ffffff" },
    shape: "round", ears: "wolf", tail: "fluffy", wings: "none", face: "snout", marking: "cheekFluff", eggPattern: "zigzag",
  },
  {
    id: "jellyfish", name: "Sứa Ánh Sao", element: "Biển sâu", rarity: "rare",
    trait: "Phát sáng dịu dàng, trôi theo nhịp học của Anh.",
    colors: { body: "#7dd8f0", dark: "#3aa7c9", belly: "#d8f6ff", accent: "#ff8fab", accent2: "#ffffff" },
    shape: "dome", ears: "none", tail: "none", wings: "none", face: "standard", marking: "spots", eggPattern: "stars",
  },
  {
    id: "dragon", name: "Tiểu Long Lửa", element: "Lửa", rarity: "epic",
    trait: "Hiếu chiến, phun lửa vào mọi quái từ vựng.",
    colors: { body: "#35c48d", dark: "#1e8a63", belly: "#fff1c9", accent: "#ffb340", accent2: "#7c5cff" },
    shape: "round", ears: "horns", tail: "spade", wings: "dragon", face: "snout", marking: "bellyScales", eggPattern: "zigzag",
  },
  {
    id: "unicorn", name: "Kỳ Lân Cầu Vồng", element: "Cầu vồng", rarity: "epic",
    trait: "Bờm bảy màu, mang may mắn cho mỗi buổi học.",
    colors: { body: "#fff0f7", dark: "#e8b7d4", belly: "#ffffff", accent: "#ffd23f", accent2: "#ff8fab" },
    shape: "tall", ears: "mane", tail: "mane", wings: "none", face: "snout", marking: "star", eggPattern: "stars",
  },
  {
    id: "robot", name: "Robo Bánh Răng", element: "Công nghệ", rarity: "epic",
    trait: "Nạp năng lượng bằng từ vựng, không bao giờ quên bài.",
    colors: { body: "#c7d2e8", dark: "#7d8fb3", belly: "#2b2f4a", accent: "#35e0c8", accent2: "#ffb340" },
    shape: "square", ears: "boltEars", tail: "cord", wings: "none", face: "robot", marking: "screen", eggPattern: "zigzag",
  },
  {
    id: "phoenix", name: "Phượng Hoàng Lửa", element: "Lửa thiêng", rarity: "legendary",
    trait: "Huyền thoại tái sinh từ tro tàn, hiếm nhất trong 20 loài.",
    colors: { body: "#ff8a3d", dark: "#e0521f", belly: "#ffe9b8", accent: "#ffd23f", accent2: "#ff5d73" },
    shape: "tall", ears: "crest", tail: "feathers", wings: "feather", face: "beak", marking: "bellyFeathers", eggPattern: "swirl",
  },
];

export function speciesById(id: string | null | undefined): SpeciesDef {
  return SPECIES.find((s) => s.id === id) ?? SPECIES[0]!;
}

/**
 * Weighted random species: common 55% / rare 32% / epic 10% / legendary 3%
 * split evenly inside each tier. `excludeId` avoids an immediate repeat when
 * a new egg replaces a dead pet (the repeat can still happen in later lives).
 */
export function rollSpecies(excludeId?: string | null): SpeciesDef {
  const pool = SPECIES.filter((s) => s.id !== excludeId);
  const tierCounts = new Map<Rarity, number>();
  for (const s of pool) tierCounts.set(s.rarity, (tierCounts.get(s.rarity) ?? 0) + 1);
  let total = 0;
  const weights = pool.map((s) => {
    const w = RARITY_META[s.rarity].tierChance / (tierCounts.get(s.rarity) ?? 1);
    total += w;
    return w;
  });
  let roll = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i] ?? 0;
    if (roll <= 0) return pool[i]!;
  }
  return pool[pool.length - 1]!;
}
