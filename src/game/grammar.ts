// Grammar curriculum: 90 lessons A1–B2 (A1 27 · A2 31 · B1 18 · B2 14),
// one lesson per learning day. CEFR itself publishes no official grammar
// list (it uses can-do descriptors); published A1–B2 syllabi count roughly
// 83–105 core topics, so this game adopts a 90-topic syllabus in the spirit
// of the British Council / EAQUALS Core Inventory. All explanations and
// exercises are original Vietnamese content authored for this game.
//
// Mapping: lesson index = (day - 1) mod 90, round = floor((day - 1) / 90) + 1.
// Over 360 learning days the learner meets every lesson 4 times, each round
// harder: 1 recognise (MC) → 2 fill the blank (typed) → 3 build the
// sentence (reorder) → 4 fix the mistake (error correction).
//
// Data files are lazy-loaded like the vocabulary chunks so the home screen
// stays light; the lesson for today is fetched on demand and cached.

export type GrammarLevel = "A1" | "A2" | "B1" | "B2";

/** Raw authored tuple — see grammar-a1.ts for the field order. */
export type GrammarTuple = [
  level: GrammarLevel,
  titleEn: string,
  titleVi: string,
  formula: string,
  explanationVi: string,
  example1: string,
  example1Vi: string,
  example2: string,
  example2Vi: string,
  mistakeWrong: string,
  mistakeRight: string,
  mistakeNoteVi: string,
  mcPrompt: string,
  mcOptions: string, // "|" separated, includes the answer
  mcAnswer: string,
  fillPrompt: string, // contains _____
  fillAnswer: string,
  fillAccepted: string, // "|" separated extra accepted answers, may be ""
];

export interface GrammarLesson {
  index: number; // 0..89
  level: GrammarLevel;
  titleEn: string;
  titleVi: string;
  formula: string;
  explanationVi: string; // short recap (synthesis card, hints)
  theoryVi: string; // full theory passage (3–5 sentences) shown inside
  // every tự luận / grammar-boss question — see grammar-theory.ts
  examples: Array<{ en: string; vi: string }>;
  mistake: { wrong: string; right: string; noteVi: string };
  mc: { prompt: string; options: string[]; answer: string };
  fill: { prompt: string; answer: string; accepted: string[] };
}

export const GRAMMAR_TOTAL = 90;
export const GRAMMAR_LEVEL_COUNTS: Record<GrammarLevel, number> = {
  A1: 27,
  A2: 31,
  B1: 18,
  B2: 14,
};
export const GRAMMAR_ROUNDS = 4;
export const ROUND_LABELS = [
  "Vòng 1 · Nhận biết",
  "Vòng 2 · Điền chỗ trống",
  "Vòng 3 · Xếp câu",
  "Vòng 4 · Sửa lỗi sai",
];

export function grammarForDay(day: number): { lessonIndex: number; round: number } {
  const safeDay = Math.max(1, Math.floor(day) || 1);
  return {
    lessonIndex: (safeDay - 1) % GRAMMAR_TOTAL,
    round: Math.min(Math.floor((safeDay - 1) / GRAMMAR_TOTAL) + 1, GRAMMAR_ROUNDS),
  };
}

function toLesson(tuple: GrammarTuple, index: number, theoryVi: string): GrammarLesson {
  const [
    level, titleEn, titleVi, formula, explanationVi,
    example1, example1Vi, example2, example2Vi,
    mistakeWrong, mistakeRight, mistakeNoteVi,
    mcPrompt, mcOptions, mcAnswer, fillPrompt, fillAnswer, fillAccepted,
  ] = tuple;
  return {
    index,
    level,
    titleEn,
    titleVi,
    formula,
    explanationVi,
    theoryVi,
    examples: [
      { en: example1, vi: example1Vi },
      { en: example2, vi: example2Vi },
    ],
    mistake: { wrong: mistakeWrong, right: mistakeRight, noteVi: mistakeNoteVi },
    mc: {
      prompt: mcPrompt,
      options: mcOptions.split("|").map((o) => o.trim()).filter(Boolean),
      answer: mcAnswer,
    },
    fill: {
      prompt: fillPrompt,
      answer: fillAnswer,
      accepted: fillAccepted.split("|").map((o) => o.trim()).filter(Boolean),
    },
  };
}

let cache: GrammarLesson[] | null = null;
let loading: Promise<GrammarLesson[]> | null = null;

/** Lazy-load all 90 lessons (3 chunks) once, then serve from memory. */
export function loadGrammar(): Promise<GrammarLesson[]> {
  if (cache) return Promise.resolve(cache);
  if (loading) return loading;
  loading = Promise.all([
    import("./grammar-a1"),
    import("./grammar-a2"),
    import("./grammar-b"),
    import("./grammar-theory"),
  ]).then(([a1, a2, b, theory]) => {
    const tuples = [...a1.GRAMMAR_A1, ...a2.GRAMMAR_A2, ...b.GRAMMAR_B];
    cache = tuples.map((tuple, i) =>
      toLesson(tuple, i, theory.GRAMMAR_THEORY[i] ?? tuple[4]),
    );
    return cache;
  });
  return loading;
}

/** Cached lessons only — call loadGrammar first. */
export function cachedGrammar(): GrammarLesson[] | null {
  return cache;
}

export async function lessonForDay(day: number): Promise<{ lesson: GrammarLesson; round: number }> {
  const lessons = await loadGrammar();
  const { lessonIndex, round } = grammarForDay(day);
  const lesson = lessons[lessonIndex] ?? lessons[0]!;
  return { lesson, round };
}

/**
 * A short note tying one of today's words to today's grammar lesson, shown
 * on the learn-pass card. Keyed by the word's part of speech so the advice
 * stays honest for any word/lesson pairing.
 */
export function grammarNoteForWord(
  pos: string,
  word: string,
  lesson: GrammarLesson,
): string {
  const p = pos.toLowerCase();
  const lessonRef = `bài ngữ pháp hôm nay “${lesson.titleVi}” (${lesson.level})`;
  if (p.includes("verb") || p === "v") {
    return `“${word}” là động từ — khi đặt câu, hãy thử áp dụng ${lessonRef}: ${lesson.formula}.`;
  }
  if (p.includes("noun") || p === "n") {
    return `“${word}” là danh từ — chú ý mạo từ và số ít/số nhiều khi dùng trong ${lessonRef}.`;
  }
  if (p.includes("adj")) {
    return `“${word}” là tính từ — thử đặt nó vào mẫu câu của ${lessonRef} để nhớ cả từ lẫn cấu trúc.`;
  }
  if (p.includes("adv")) {
    return `“${word}” là trạng từ — vị trí của nó trong câu là điểm hay sai; đối chiếu với ${lessonRef}.`;
  }
  return `Thử dùng “${word}” trong một câu theo ${lessonRef}: ${lesson.formula}.`;
}

/** Normalise a typed grammar answer for comparison. */
export function normalizeGrammarAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/, "");
}

export function gradeGrammarFill(input: string, lesson: GrammarLesson): boolean {
  const typed = normalizeGrammarAnswer(input);
  if (!typed) return false;
  const accepted = [lesson.fill.answer, ...lesson.fill.accepted].map(normalizeGrammarAnswer);
  return accepted.includes(typed);
}

// --- Theory embedded in every tự luận question ---
const CUE_MARKERS = [
  "yesterday", "tomorrow", "last night", "last week", "next week", "every day",
  "always", "usually", "often", "sometimes", "never", "already", "just", "since",
  "for", "if", "because", "although", "than", "more", "most", "will", "would",
  "has", "have", "had", "is", "are", "was", "were", "do", "does", "did", "can",
  "could", "must", "should", "might", "may", "going to", "used to", "in", "on",
  "at", "to", "a", "an", "the",
];

export interface GrammarCue {
  marker: string | null;
  noteVi: string;
}

/** Find the grammar signal word in a sentence so the UI can highlight it
 *  and the theory strip can point at it explicitly. */
export function grammarCue(sentence: string, lesson: GrammarLesson): GrammarCue {
  const lower = ` ${sentence.toLowerCase()} `;
  for (const marker of CUE_MARKERS) {
    if (lower.includes(` ${marker} `) || lower.includes(` ${marker},`) || lower.includes(` ${marker}.`)) {
      return {
        marker,
        noteVi: `Dấu hiệu trong câu là “${marker}” — nó cho biết phải dùng cấu trúc “${lesson.titleVi}”: ${lesson.formula}.`,
      };
    }
  }
  return {
    marker: null,
    noteVi: `Câu này luyện cấu trúc “${lesson.titleVi}”: ${lesson.formula}. Đọc kỹ chủ ngữ và thì của câu trước khi điền.`,
  };
}

export interface TheoryAspect {
  label: string;
  textVi: string;
}

/** Rotate which facet of today's lesson each tự luận sentence exercises,
 *  so ten questions do not repeat one identical strip. */
export function theoryAspect(
  lesson: GrammarLesson,
  index: number,
  sentence: string,
): TheoryAspect {
  const cue = grammarCue(sentence, lesson);
  const aspects: TheoryAspect[] = [
    { label: "Nhận diện dấu hiệu", textVi: cue.noteVi },
    {
      label: "Áp dụng công thức",
      textVi: `Công thức: ${lesson.formula}. ${lesson.explanationVi.split(". ")[0]}.`,
    },
    {
      label: "Tránh lỗi hay mắc",
      textVi: `Lỗi hay mắc: “${lesson.mistake.wrong}” → đúng là “${lesson.mistake.right}”. ${lesson.mistake.noteVi}`,
    },
    {
      label: "Đối chiếu ví dụ mẫu",
      textVi: `Ví dụ của bài: “${lesson.examples[0]?.en}” (${lesson.examples[0]?.vi}). Câu của Anh dùng cùng cấu trúc đó.`,
    },
  ];
  return aspects[index % aspects.length] ?? aspects[0]!;
}
