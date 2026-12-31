import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Copy, Crown, Download, Egg, Flame, Heart, Home, Lightbulb, PawPrint, Settings, Sparkles, Swords, Upload, Volume2 } from "lucide-react";
import { Arena, PetPortrait, type ArenaEffect } from "./game/Arena";
import { RARITY_META, SPECIES, speciesById } from "./game/species";
import {
  GENERAL_COUNT,
  IT_COUNT,
  TARGET_WORDS,
  TOTAL_DAYS,
  TOTAL_WORDS,
  cachedEntries,
  distractorNames,
  isWordLoaded,
  loadWords,
  prefetchDay,
  wordByName,
  wordsOfDayNames,
  type WordEntry,
} from "./game/words";
import {
  EGG_DROP_RATE_BOSS,
  EGG_DROP_RATE_NORMAL,
  EGG_PITY_LIMIT,
  PARTY_MAX,
  STAGE_NAMES,
  addDays,
  boxPets,
  companionPets,
  daysBetween,
  ensureToday,
  entryOf,
  hatchIncubatingEgg,
  hungerInfo,
  initialState,
  mainPet,
  newEggState,
  makeQuestion,
  mealsToNextStage,
  partyPets,
  questionTypeFor,
  rollEggDrop,
  stageForMeals,
  todayBangkok,
  blankOut,
  emptyFormatStats,
  gradeWordAnswer,
  grammarBossQuestionType,
  newBattleQuestionType,
  type EggItem,
  type GameState,
  type PetState,
  type Question,
} from "./game/state";
import {
  GRAMMAR_TOTAL,
  ROUND_LABELS,
  cachedGrammar,
  grammarCue,
  grammarForDay,
  grammarNoteForWord,
  loadGrammar, theoryAspect,
  type GrammarLesson
} from "./game/grammar";
import { gradeGrammarAnswer } from "./game/grammar-questions";
import { playSfx, setSfxMuted, type SfxName } from "./game/sfx";
import { englishVoices, prefetchAudio, previewVoice, speakSentence, speakWord } from "./game/pronunciation";
import {
  STORAGE_KEY,
  clearLocalGameData,
  loadGameState,
  parseBackup,
  saveGameState,
  serializeBackup,
} from "./game/storage";

const HINT_COSTS = [2, 3, 5];

type View = "home" | "party" | "album" | "collection" | "settings";

// ---------- icons (lucide) ----------
const HeartIcon = ({ filled, size = 22 }: { filled: boolean; size?: number }) => (
  <Heart size={size} fill={filled ? "var(--coral)" : "none"} color={filled ? "var(--coral)" : "var(--dim)"} aria-hidden="true" />
);
const FlameIcon = () => <Flame size={18} aria-hidden="true" />;
const VolumeIcon = () => <Volume2 size={20} aria-hidden="true" />;
const BulbIcon = () => <Lightbulb size={18} aria-hidden="true" />;
const SwordIcon = () => <Swords size={20} aria-hidden="true" />;
const BookIcon = () => <BookOpen size={20} aria-hidden="true" />;
const HomeIcon = () => <Home size={20} aria-hidden="true" />;
const GearIcon = () => <Settings size={20} aria-hidden="true" />;
const SparkleIcon = () => <Sparkles size={18} aria-hidden="true" />;
const PawIcon = () => <PawPrint size={20} aria-hidden="true" />;
const CrownIcon = () => <Crown size={14} aria-hidden="true" />;
const DownloadIcon = () => <Download size={18} aria-hidden="true" />;
const UploadIcon = () => <Upload size={18} aria-hidden="true" />;
const CopyIcon = () => <Copy size={18} aria-hidden="true" />;
const EggIcon = () => <Egg size={20} aria-hidden="true" />;

function RarityBadge({ speciesId }: { speciesId: string }) {
  const meta = RARITY_META[speciesById(speciesId).rarity];
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap"
      style={{ color: meta.color, backgroundColor: meta.bg }}
    >
      {meta.label}
    </span>
  );
}

export function App() {
  const [today, setToday] = useState(todayBangkok);
  // Local-only storage: load synchronously from this browser's
  // localStorage on startup. No server action, no database, no network
  // call is involved in loading or saving progress.
  const [boot] = useState(() => loadGameState(today));
  const [game, setGame] = useState<GameState>(boot.state);
  const [storageBlocked, setStorageBlocked] = useState(boot.blocked);
  const [bootNotice, setBootNotice] = useState<string | null>(
    boot.blocked ? null : boot.notice,
  );
  const [storageError, setStorageError] = useState<string | null>(
    boot.blocked ? boot.notice : null,
  );
  const [view, setView] = useState<View>("home");
  const [effect, setEffect] = useState<{ type: ArenaEffect; nonce: number }>({ type: "none", nonce: 0 });
  const [toast, setToast] = useState("");
  // Egg-drop / hatch reveal banner over the arena (tap to dismiss, auto-hides).
  const [celebration, setCelebration] = useState<
    | { kind: "drop"; egg: EggItem }
    | { kind: "hatch"; pet: PetState; joinedParty: boolean }
    | null
  >(null);
  useEffect(() => {
    if (!celebration) return;
    const t = setTimeout(() => setCelebration(null), 8000);
    return () => clearTimeout(t);
  }, [celebration]);

  // Save synchronously to localStorage after every state change (battle
  // answer, feeding, settings, …). The first save also locks in a freshly
  // rolled/migrated pet species before any reload could reroll it. While
  // blocked (unreadable old data), never overwrite what is stored.
  useEffect(() => {
    if (storageBlocked) return;
    const result = saveGameState(game);
    const message = result.ok ? null : result.message;
    setStorageError((prev) => (prev === message ? prev : message));
  }, [game, storageBlocked]);

  useEffect(() => {
    // PWA manifest (installable where the host allows it)
    try {
      const manifest = {
        name: "Game nuôi pet học từ vựng",
        short_name: "Pet Từ Vựng",
        display: "standalone",
        orientation: "portrait",
        background_color: "#100c26",
        theme_color: "#171233",
        icons: [],
      };
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: "application/json" }));
      document.head.appendChild(link);
      const meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.content = "#171233";
      document.head.appendChild(meta);
    } catch {
      // hosted iframe may restrict this; game still works
    }
  }, []);

  // Day rollover while the app stays alive: on phones the app is usually
  // resumed, not reloaded, so loadGameState's ensureToday never reruns.
  // Check the Bangkok date whenever the app returns to the foreground
  // (and once a minute while open, for crossing midnight) and roll the
  // session, hunger and >4-day rule over to the new day in place.
  const todayRef = useRef(today);
  useEffect(() => {
    const checkDay = () => {
      const now = todayBangkok();
      if (todayRef.current === now) return;
      todayRef.current = now;
      setToday(now);
      setGame((g) => ensureToday(g, now));
      setView("home");
      setToast("Ngày mới rồi — nhiệm vụ hôm nay đã sẵn sàng 🐾");
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") checkDay();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", checkDay);
    window.addEventListener("pageshow", checkDay);
    const timer = window.setInterval(checkDay, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", checkDay);
      window.removeEventListener("pageshow", checkDay);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    setSfxMuted(game.settings.sfxMuted);
  }, [game.settings.sfxMuted]);
  const trigger = useCallback((type: ArenaEffect) => {
    setEffect({ type, nonce: Date.now() + Math.random() });
    const sounds: Partial<Record<ArenaEffect, SfxName>> = {
      petAttack: "slash",
      petHit: "hurt",
      monsterDie: "fanfare",
      monsterWeaken: "hit",
      phaseShift: "phase",
      bossRoar: "roar",
      eggDrop: "egg",
      eggWobble: "pop",
      feed: "pop",
      evolve: "fanfare",
    };
    const sound = sounds[type];
    if (sound) playSfx(sound);
  }, []);

  const mainRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [game.session.phase, game.session.index, game.session.relearnIndex, game.session.learnIndex, view]);

  // Grammar curriculum (90 lessons) lazy-loads like the word chunks.
  const [grammarLessons, setGrammarLessons] = useState<GrammarLesson[] | null>(cachedGrammar);
  useEffect(() => {
    let alive = true;
    void loadGrammar()
      .then((lessons) => {
        if (alive) setGrammarLessons(lessons);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const update = useCallback((fn: (g: GameState) => GameState) => {
    setGame((g) => fn(g));
  }, []);

  // Import a backup: replace progress and persist it locally right away.
  const importState = useCallback((imported: GameState) => {
    setStorageBlocked(false);
    setBootNotice(null);
    setGame(imported);
    const result = saveGameState(imported);
    setStorageError(result.ok ? null : result.message);
    return result;
  }, []);

  // Reset: wipe every local key, then start (and save) a fresh egg.
  const resetLocal = useCallback(() => {
    clearLocalGameData();
    const fresh = initialState(todayBangkok());
    setStorageBlocked(false);
    setBootNotice(null);
    setGame(fresh);
    const result = saveGameState(fresh);
    setStorageError(result.ok ? null : result.message);
    return fresh;
  }, []);

  const session = game.session;
  const hunger = hungerInfo(game, today);
  // Lazy vocabulary: load full entries for the active queue (plus a few
  // same-category distractor entries) before intro/battle/relearn render.
  const [entriesReadyFor, setEntriesReadyFor] = useState<string>("");
  const queueKey = session.queue.join(",");
  const needsEntries =
    session.phase === "newLearn" || session.phase === "newMc" || session.phase === "newFree" || session.phase === "grammarSynthesis" || session.phase === "grammarBoss" || session.phase === "review" || session.phase === "relearn";
  useEffect(() => {
    if (!needsEntries) return;
    const names = new Set<string>([...session.queue, ...session.missed]);
    for (const name of session.queue) {
      for (const d of distractorNames(name, 6)) names.add(d);
    }
    let alive = true;
    void loadWords(Array.from(names))
      .then(() => {
        if (alive) setEntriesReadyFor(queueKey);
      })
      .catch(() => {
        if (alive) setEntriesReadyFor(queueKey);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queueKey, needsEntries]);
  const entriesReady =
    !needsEntries ||
    entriesReadyFor === queueKey ||
    session.queue.every((name) => isWordLoaded(name));
  useEffect(() => {
    prefetchDay(session.newDay ?? game.nextDay);
  }, [session.newDay, game.nextDay]);
  // Warm human-recording audio for today's ~30 words (review + new) so
  // playback is instant and rarely falls back to the device voice.
  // prefetchAudio itself skips data-saver / 2G connections.
  useEffect(() => {
    const words = [
      ...session.reviewWords,
      ...(session.newDay !== null ? wordsOfDayNames(session.newDay) : []),
    ];
    if (words.length > 0) prefetchAudio(words);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.date]);
  const inBattle = session.phase !== "home" && session.phase !== "complete";
  const currentMonster =
    session.phase === "grammarBoss" || session.phase === "grammarSynthesis"
      ? "__grammar_boss__"
      : session.phase === "newLearn"
        ? (session.queue[session.learnIndex] ?? null)
        : session.phase === "newMc" || session.phase === "newFree" || session.phase === "review"
          ? (session.queue[session.index] ?? null)
          : session.phase === "relearn"
            ? (session.missed[session.relearnIndex] ?? null)
            : null;
  const pet = mainPet(game);
  const companions = companionPets(game);
  const fedToday = game.lastFedDate === today;
  const petSpecies = speciesById(pet.speciesId);
  const isGrammarBoss = session.phase === "grammarBoss" || session.phase === "grammarSynthesis";
  const isBossMonster =
    isGrammarBoss ||
    (currentMonster !== null &&
      session.phase === "review" &&
      session.queue.length > 1 &&
      session.index === (session.bossIndex >= 0 ? session.bossIndex : session.queue.length - 1));
  // Today's grammar lesson: one per learning day, 90 lessons × 4 rounds.
  const grammarDay = session.newDay ?? Math.min(game.nextDay, TOTAL_DAYS);
  const { lessonIndex: grammarLessonIndex, round: grammarRound } = grammarForDay(grammarDay);
  const grammarLesson = grammarLessons?.[grammarLessonIndex] ?? null;
  const prevMonsterRef = useRef<string | null>(null);
  useEffect(() => {
    if (currentMonster && currentMonster !== prevMonsterRef.current) {
      playSfx(isGrammarBoss ? "roar" : "pop");
    }
    prevMonsterRef.current = currentMonster;
  }, [currentMonster, isGrammarBoss]);

  return (
    <div className="mx-auto flex h-dvh w-full max-w-xl flex-col bg-[var(--bg)] text-[var(--text)]">

      {/* Status bar */}
      <header className="flex items-center gap-2 px-4 pt-2 pb-1">
        <span className="inline-flex items-center gap-1 glass-panel rounded-full px-3 py-1 text-sm font-bold">
          <span className="text-[var(--amber)]"><FlameIcon /></span>
          {game.streak} ngày
        </span>
        <span className="inline-flex items-center gap-1 glass-panel rounded-full px-3 py-1 text-sm font-bold">
          <span className="text-[var(--accent)]"><SparkleIcon /></span>
          {game.totalXp} XP
        </span>
        <span className="ml-auto inline-flex items-center gap-1 glass-panel rounded-full px-3 py-1 text-sm font-bold">
          <BookIcon />
          {game.learned.length}/{TOTAL_WORDS.toLocaleString("vi-VN")} từ
        </span>
      </header>

      {/* Arena */}
      <div className="arena-frame relative mx-3 shrink-0 overflow-hidden rounded-3xl" style={{ height: inBattle ? "30dvh" : "32dvh", minHeight: 190 }}>
        <Arena
          petSpecies={pet.speciesId}
          petStage={pet.stage}
          petMood={!pet.alive ? "dead" : fedToday && session.phase === "home" ? "happy" : hunger.mood}
          companions={pet.alive ? companions.map((c) => ({ speciesId: c.speciesId, stage: c.stage })) : []}
          monsterSeed={pet.alive ? currentMonster : null}
          monsterBoss={isBossMonster}
          monsterDamaged={session.phase === "newFree"}
          monsterKind={isGrammarBoss ? "grammarBoss" : isBossMonster ? "boss" : "normal"}
          combo={session.combo}
          effect={effect}
        />
        {/* Hearts + monster name overlay */}
        {(session.phase === "review" || session.phase === "newMc" || session.phase === "newFree" || session.phase === "grammarBoss") && (
          <div className="absolute top-2 left-3 flex gap-0.5" aria-label={`Máu pet: ${session.hearts} trên 5`}>
            {[0, 1, 2, 3, 4].map((i) => (
              <HeartIcon key={i} filled={i < session.hearts} />
            ))}
          </div>
        )}
        {currentMonster && (
          <div className="absolute top-2 right-3 rounded-full bg-black/45 px-3 py-1 font-[family-name:var(--font-display)] text-sm font-bold text-white">
            {isGrammarBoss
              ? "Trùm cuối ngữ pháp"
              : session.phase === "newLearn"
                ? `Từ ${session.learnIndex + 1}/${session.queue.length} · “${currentMonster}”`
                : `${isBossMonster ? "Boss · " : ""}Quái “${currentMonster}”`}
          </div>
        )}
        {(session.phase === "newMc" || session.phase === "newFree" || session.phase === "grammarBoss") && (
          <div
            className="absolute top-11 right-3 flex items-center gap-1"
            aria-label={
              session.phase === "grammarBoss"
                ? `Máu trùm ngữ pháp: còn ${3 - session.bossStage} trên 3`
                : `Máu quái: còn ${session.phase === "newMc" ? 2 : 1} trên 2`
            }
          >
            {(session.phase === "grammarBoss" ? [0, 1, 2] : [0, 1]).map((i) => {
              const left =
                session.phase === "grammarBoss" ? 3 - session.bossStage : session.phase === "newMc" ? 2 : 1;
              return (
                <span
                  key={i}
                  className="h-2.5 w-7 rounded-full border border-white/60"
                  style={{
                    backgroundColor: i < left ? "var(--coral)" : "rgba(0,0,0,0.45)",
                  }}
                />
              );
            })}
          </div>
        )}
        <div className="absolute bottom-2 left-3 max-w-[58%] truncate rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white">
          {pet.name} · {petSpecies.name}
          {companions.length > 0 ? ` + ${companions.map((c) => c.name).join(", ")}` : ""}
          {pet.generation > 1 ? ` · đời ${pet.generation}` : ""}
        </div>
        {celebration && (
          <CelebrationBanner
            celebration={celebration}
            game={game}
            onDismiss={() => setCelebration(null)}
            onOpenParty={() => {
              setCelebration(null);
              if (session.phase === "home") setView("party");
            }}
          />
        )}
        {(session.phase === "review" || session.phase === "newMc" || session.phase === "newFree" || session.phase === "grammarBoss") && (
          <div className="absolute right-3 bottom-2 rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white">
            +{session.sessionXp} XP trận này{session.combo >= 3 ? ` · COMBO x${session.combo}` : ""}
          </div>
        )}
      </div>

      {/* Panel */}
      <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-4">
        {storageError && (
          <p
            role="alert"
            className="pop-in mb-3 rounded-2xl bg-[var(--coral)] px-4 py-3 text-sm font-semibold text-white"
          >
            {storageError}
          </p>
        )}
        {bootNotice && (
          <div className="pop-in mb-3 flex items-start gap-2 rounded-2xl bg-[var(--surface-2)] px-4 py-3">
            <p role="status" className="flex-1 text-sm font-semibold">
              {bootNotice}
            </p>
            <button
              type="button"
              aria-label="Đã hiểu, đóng thông báo"
              onClick={() => setBootNotice(null)}
              className="shrink-0 rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-bold"
            >
              Đã hiểu
            </button>
          </div>
        )}
        {toast && (
          <p role="status" className="pop-in mb-3 rounded-2xl bg-[var(--surface-2)] px-4 py-2 text-center text-sm font-semibold">
            {toast}
          </p>
        )}
        {!pet.alive ? (
          <DeathPanel
            game={game}
            onNewEgg={() => {
              const next = newEggState(game, today);
              const species = speciesById(mainPet(next).speciesId);
              update(() => next);
              trigger("eggWobble");
              setToast(
                `Trứng khởi đầu mới đã đến! Loài lần này là ${species.name} (${RARITY_META[species.rarity].label}). Tiến độ từ vựng, trứng trong tổ và pet trong hộp vẫn còn nguyên!`,
              );
            }}
          />
        ) : needsEntries && !entriesReady ? (
          <section className="glass-panel rounded-3xl p-6 text-center shadow" aria-live="polite">
            <p className="text-4xl" aria-hidden="true">📚</p>
            <p className="mt-2 font-semibold">Đang tải từ vựng của buổi học…</p>
            <p className="mt-1 text-sm text-[var(--dim)]">Dữ liệu 3.600 từ được chia theo cụm 30 ngày để mở game nhanh.</p>
          </section>
        ) : session.phase === "review" || session.phase === "newMc" || session.phase === "newFree" || session.phase === "grammarBoss" ? (
          <BattlePanel
            key={`${session.phase}-${session.index}-${session.hpStage}-${session.bossStage}-${session.attempt}-${session.queue.join(",")}`}
            game={game}
            today={today}
            update={update}
            trigger={trigger}
            setToast={setToast}
            grammarLesson={grammarLesson}
            onEggDrop={(egg) => {
              trigger("eggDrop");
              setCelebration({ kind: "drop", egg });
            }}
          />
        ) : session.phase === "newLearn" ? (
          <LearnPanel
            game={game}
            update={update}
            trigger={trigger}
            grammarLesson={grammarLesson}
            grammarRound={grammarRound}
          />
        ) : session.phase === "newTransition" ? (
          <TransitionPanel game={game} update={update} trigger={trigger} />
        ) : session.phase === "grammarSynthesis" ? (
          <GrammarPanel
            game={game}
            update={update}
            trigger={trigger}
            grammarLesson={grammarLesson}
            grammarRound={grammarRound}
            previousLessons={
              grammarLessons
                ? [grammarLessons[grammarLessonIndex - 1], grammarLessons[grammarLessonIndex - 2]].filter(
                    (l): l is GrammarLesson => Boolean(l),
                  )
                : []
            }
          />
        ) : session.phase === "reviewDefeat" || session.phase === "newDefeat" ? (
          <DefeatPanel game={game} update={update} />
        ) : session.phase === "relearn" ? (
          <RelearnPanel game={game} update={update} />
        ) : session.phase === "complete" ? (
          <CompletePanel
            game={game}
            today={today}
            update={update}
            trigger={trigger}
            setToast={setToast}
            grammarLesson={grammarLesson}
            grammarRound={grammarRound}
            onHatch={(hatched, joinedParty) => setCelebration({ kind: "hatch", pet: hatched, joinedParty })}
          />
        ) : view === "party" ? (
          <PartyPanel game={game} today={today} update={update} trigger={trigger} setToast={setToast} />
        ) : view === "album" ? (
          <AlbumPanel game={game} />
        ) : view === "collection" ? (
          <CollectionPanel game={game} />
        ) : view === "settings" ? (
          <SettingsPanel
            game={game}
            today={today}
            update={update}
            onImportState={importState}
            onResetLocal={resetLocal}
            setToast={setToast}
            trigger={trigger}
            onEggDrop={(egg) => {
              trigger("eggDrop");
              setCelebration({ kind: "drop", egg });
            }}
          />
        ) : (
          <HomePanel
            game={game}
            today={today}
            update={update}
            trigger={trigger}
            setToast={setToast}
            grammarLesson={grammarLesson}
            grammarRound={grammarRound}
            onOpenAlbum={() => setView("album")}
            onOpenParty={() => setView("party")}
            onHatch={(hatched, joinedParty) => setCelebration({ kind: "hatch", pet: hatched, joinedParty })}
          />
        )}
      </main>

      {/* Bottom tabs (home area only) */}
      {session.phase === "home" && pet.alive && (
        <nav className="pb-safe shrink-0 border-t border-[var(--border)] bg-[var(--surface)]" aria-label="Điều hướng chính">
          <div className="mx-auto grid max-w-xl grid-cols-5">
            {(
              [
                ["home", "Trang chủ", <HomeIcon key="h" />],
                ["party", "Đội pet", <PawIcon key="p" />],
                ["album", "Album", <EggIcon key="e" />],
                ["collection", "Từ đã học", <BookIcon key="b" />],
                ["settings", "Cài đặt", <GearIcon key="g" />],
              ] as Array<[View, string, React.ReactNode]>
            ).map(([key, label, icon]) => (
              <button
                key={key}
                type="button"
                aria-label={label}
                aria-current={view === key ? "page" : undefined}
                onClick={() => setView(key)}
                className={`flex flex-col items-center gap-0.5 py-2 text-xs font-semibold ${
                  view === key ? "text-[var(--accent)]" : "text-[var(--dim)]"
                }`}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

// ---------- egg drop / hatch celebration ----------
function CelebrationBanner({
  celebration,
  game,
  onDismiss,
  onOpenParty,
}: {
  celebration:
    | { kind: "drop"; egg: EggItem }
    | { kind: "hatch"; pet: PetState; joinedParty: boolean };
  game: GameState;
  onDismiss: () => void;
  onOpenParty: () => void;
}) {
  const isDrop = celebration.kind === "drop";
  const speciesId = isDrop ? celebration.egg.speciesId : celebration.pet.speciesId;
  const species = speciesById(speciesId);
  const meta = RARITY_META[species.rarity];
  const known = !isDrop || game.discoveredSpecies.includes(speciesId);
  return (
    <div
      role="status"
      aria-label={isDrop ? "Quái rớt trứng" : "Trứng đã nở"}
      className="pop-in absolute top-10 left-1/2 z-20 flex w-[min(92%,340px)] -translate-x-1/2 items-center gap-3 rounded-3xl bg-black/65 px-3.5 py-2.5 text-white shadow-2xl backdrop-blur-sm"
      style={{ ["--egg-glow" as string]: meta.color }}
    >
      <div className="egg-drop-in egg-glow h-16 w-16 shrink-0">
        <PetPortrait speciesId={speciesId} stage={isDrop ? 0 : celebration.pet.stage} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-[family-name:var(--font-display)] text-lg leading-tight font-extrabold">
          {isDrop ? "Quái rớt trứng!" : "Trứng nở rồi!"}
        </p>
        <p className="text-xs leading-snug font-semibold text-white/85">
          {isDrop
            ? celebration.egg.source === "pity"
              ? "Trứng bảo hiểm ở quái thứ 30 không rớt. "
              : celebration.egg.source === "boss"
                ? "Boss rớt trứng! "
                : ""
            : ""}
          {known ? (
            <>
              {isDrop
                ? `Trứng ${species.name}`
                : celebration.pet.name === species.name
                  ? celebration.pet.name
                  : `${celebration.pet.name} (${species.name})`}{" "}
              <span
                className="inline-flex rounded-full px-1.5 py-px text-[10px] font-extrabold"
                style={{ color: meta.color, backgroundColor: meta.bg }}
              >
                {meta.label}
              </span>
            </>
          ) : (
            <>
              Loài bí ẩn{" "}
              <span
                className="inline-flex rounded-full px-1.5 py-px text-[10px] font-extrabold"
                style={{ color: meta.color, backgroundColor: meta.bg }}
              >
                {meta.label}
              </span>{" "}
              — ấp nở để biết là ai!
            </>
          )}
          {isDrop
            ? " Đã vào tổ trứng, chọn ấp ở Đội pet."
            : celebration.joinedParty
              ? " Đã gia nhập đội, nuôi song song cùng pet hiện tại!"
              : " Đội đã đủ 3 pet nên bé vào hộp, đổi vào đội ở Đội pet."}
        </p>
        <div className="mt-1.5 flex gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-full bg-[var(--amber)] px-3.5 py-1 text-xs font-extrabold text-[#4a2c00]"
          >
            Tiếp tục
          </button>
          {game.session.phase === "home" && (
            <button
              type="button"
              onClick={onOpenParty}
              className="rounded-full bg-white/20 px-3.5 py-1 text-xs font-extrabold text-white"
            >
              Xem đội pet
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- shared bits ----------
function SpeakButton({ entry, game, big = false }: { entry: WordEntry; game: GameState; big?: boolean }) {
  const [source, setSource] = useState<string>("");
  const [busy, setBusy] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        aria-label={`Nghe phát âm từ ${entry.word}`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const result = await speakWord(entry.word, game.settings);
          setSource(
            result.kind === "recorded"
              ? result.source === "wiktionary"
                ? "Bản ghi người thật · Wiktionary"
                : "Bản ghi người thật · từ điển"
              : result.kind === "voice"
                ? "Giọng máy (từ này chưa có bản ghi)"
                : "Không phát được",
          );
          setBusy(false);
        }}
        className={`inline-flex items-center gap-2 rounded-full bg-[var(--accent)] font-bold text-[var(--on-accent)] shadow ${
          big ? "px-5 py-3 text-base" : "px-4 py-2 text-sm"
        }`}
      >
        <VolumeIcon /> Nghe
      </button>
      {source && <span className="text-xs text-[var(--dim)]">{source}</span>}
    </span>
  );
}

function WordCard({ entry, game }: { entry: WordEntry; game: GameState }) {
  return (
    <div className="pop-in glass-panel rounded-3xl p-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-[family-name:var(--font-display)] text-4xl font-extrabold">{entry.word}</h2>
        <span className="text-base text-[var(--dim)]">{entry.ipa}</span>
        <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-bold">
          {entry.pos} · {entry.level} · {entry.category === "it" ? "IT" : "Từ chung"}
        </span>
      </div>
      <p className="mt-2 text-xl font-bold text-[var(--accent)]">{entry.meaning}</p>
      <div className="mt-3">
        <SpeakButton entry={entry} game={game} big />
      </div>
      <div className="mt-4 space-y-2.5 text-[15px] leading-relaxed">
        <p>
          <span className="font-bold">Ví dụ: </span>
          {entry.example}
          <button
            type="button"
            aria-label={`Nghe câu ví dụ của từ ${entry.word}`}
            onClick={() => void speakSentence(entry.example, game.settings)}
            className="ml-2 inline-flex translate-y-1 items-center text-[var(--accent)]"
          >
            <VolumeIcon />
          </button>
          <br />
          <span className="text-[var(--dim)]">{entry.exampleVi}</span>
        </p>
        <p>
          <span className="font-bold">Cụm hay đi kèm: </span>
          {entry.collocation}
        </p>
        <p className="rounded-2xl bg-[var(--surface-2)] px-3.5 py-2.5">
          <span className="font-bold">Mẹo nhớ: </span>
          {entry.mnemonic}
        </p>
      </div>
    </div>
  );
}

function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs font-semibold text-[var(--dim)]">
        <span>{label}</span>
        <span>
          {value}/{max}
        </span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-[var(--surface-2)]" role="progressbar" aria-valuenow={value} aria-valuemax={max} aria-label={label}>
        <div className="xp-shine h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ---------- home ----------
function HomePanel({
  game,
  today,
  update,
  trigger,
  setToast,
  grammarLesson,
  grammarRound,
  onOpenAlbum,
  onOpenParty,
  onHatch,
}: {
  game: GameState;
  today: string;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
  setToast: (s: string) => void;
  grammarLesson: GrammarLesson | null;
  grammarRound: number;
  onOpenAlbum: () => void;
  onOpenParty: () => void;
  onHatch: (pet: PetState, joinedParty: boolean) => void;
}) {
  const pet = mainPet(game);
  const party = partyPets(game);
  const species = speciesById(pet.speciesId);
  const session = game.session;
  const hunger = hungerInfo(game, today);
  const toNext = mealsToNextStage(pet.meals);
  const bothDone = session.reviewDone && session.newDone;
  const newWords = session.newDay !== null ? wordsOfDayNames(session.newDay) : [];

  // Resume an interrupted part instead of resetting hearts/XP: progress is
  // already persisted in the session (learn cards seen, monster index, HP).
  const reviewInProgress =
    !session.reviewDone &&
    session.queue.length > 0 &&
    session.queue.join(",") === session.reviewWords.join(",") &&
    (session.index > 0 || session.sessionXp > 0 || session.missed.length > 0);
  const startReview = () =>
    update((g) =>
      reviewInProgress
        ? { ...g, session: { ...g.session, phase: "review" } }
        : {
            ...g,
            session: { ...g.session, phase: "review", queue: g.session.reviewWords, index: 0, hearts: 5, missed: [], sessionXp: 0, attempt: 0, battleId: Date.now(), lastDropRollKey: null, formatStats: emptyFormatStats(), requeued: [], bossIndex: g.session.reviewWords.length - 1, hpStage: 0, combo: 0 },
          },
    );
  const newInProgress =
    !session.newDone &&
    session.newDay !== null &&
    session.queue.join(",") === wordsOfDayNames(session.newDay).join(",") &&
    (session.learnSeen.length > 0 || session.grammarDone || session.index > 0 || session.sessionXp > 0);
  const startNew = () =>
    update((g) => {
      if (newInProgress) {
        // Resume exactly where Anh left off in the new order.
        const phase =
          g.session.grammarBossDone || g.session.bossStage > 0
            ? "grammarBoss"
            : g.session.hpStage === 1
              ? "newFree"
              : g.session.learnSeen.length >= g.session.queue.length && g.session.queue.length > 0
                ? "newMc"
                : "newLearn";
        return { ...g, session: { ...g.session, phase, learnReturn: null } };
      }
      const queue = g.session.newDay !== null ? wordsOfDayNames(g.session.newDay) : [];
      return {
        ...g,
        session: {
          ...g.session,
          phase: "newLearn",
          queue,
          index: 0,
          hearts: 5,
          missed: [],
          sessionXp: 0,
          attempt: 0,
          battleId: Date.now(),
          lastDropRollKey: null,
          formatStats: emptyFormatStats(),
          requeued: [],
          bossIndex: queue.length - 1,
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
        },
      };
    });

  // Overall trắc nghiệm vs tự luận accuracy across all words.
  const formatTotals = Object.values(game.stats).reduce(
    (acc, st) => ({
      mcSeen: acc.mcSeen + st.mcSeen,
      mcCorrect: acc.mcCorrect + st.mcCorrect,
      freeSeen: acc.freeSeen + st.freeSeen,
      freeCorrect: acc.freeCorrect + st.freeCorrect,
    }),
    { mcSeen: 0, mcCorrect: 0, freeSeen: 0, freeCorrect: 0 },
  );

  return (
    <div className="space-y-4">
      <section className="glass-panel rounded-3xl p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
              {pet.name} · {STAGE_NAMES[pet.stage]}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm font-semibold">
              {species.name}
              <RarityBadge speciesId={species.id} />
            </p>
            <p className="text-sm text-[var(--dim)]">
              Hệ {species.element}. {species.trait}
            </p>
            <p className="text-sm text-[var(--dim)]">
              {hunger.label}
              {hunger.daysSinceFed > 0 && hunger.daysLeft > 0
                ? ` · còn ${hunger.daysLeft} ngày nữa là nguy hiểm`
                : ""}
            </p>
          </div>
          <button
            type="button"
            aria-label="Chạm vào pet"
            onClick={() => trigger(pet.stage === 0 ? "eggWobble" : "feed")}
            className="shrink-0 rounded-full bg-[var(--surface-2)] px-4 py-2 text-sm font-bold"
          >
            Chạm pet
          </button>
        </div>
        <div className="mt-3 space-y-2.5">
          <ProgressBar
            value={pet.meals}
            max={toNext === null ? pet.meals : pet.meals + toNext}
            label={
              toNext === null
                ? "Đã đạt cấp Huyền thoại"
                : `${pet.name} ăn thêm ${toNext} bữa nữa để tiến hóa lên ${STAGE_NAMES[pet.stage + 1]} (cả đội cùng ăn, cùng lớn)`
            }
          />
          <ProgressBar value={game.learned.length} max={TOTAL_WORDS} label={`Bộ ${TARGET_WORDS.toLocaleString("vi-VN")} từ (${GENERAL_COUNT.toLocaleString("vi-VN")} chung A1–B2 + ${IT_COUNT.toLocaleString("vi-VN")} IT) · ${TOTAL_DAYS} ngày, mỗi ngày 10 từ`} />
        </div>
        <button
          type="button"
          onClick={onOpenAlbum}
          aria-label={`Mở album pet, đã gặp ${game.discoveredSpecies.length} trên 20 loài`}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface-2)] px-4 py-2.5 text-sm font-bold"
        >
          <PawIcon /> Album pet: đã gặp {game.discoveredSpecies.length}/20 loài
        </button>
        <div className="mt-3 grid grid-cols-3 gap-2" aria-label="Đội pet hiện tại">
          {party.map((member) => (
            <div
              key={member.id}
              className={`rounded-2xl bg-[var(--surface-2)] px-2 py-2 text-center ${member.id === pet.id ? "ring-2 ring-[var(--amber)]" : ""}`}
            >
              <div className="mx-auto h-14 w-14">
                <PetPortrait speciesId={member.speciesId} stage={member.stage} />
              </div>
              <p className="truncate text-xs font-extrabold">
                {member.id === pet.id ? "★ " : ""}
                {member.name}
              </p>
              <p className="text-[11px] font-semibold text-[var(--dim)]">
                {STAGE_NAMES[member.stage]} · {member.xp} XP
              </p>
            </div>
          ))}
          {Array.from({ length: PARTY_MAX - party.length }).map((_, i) => (
            <div
              key={`empty-${i}`}
              className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border)] px-2 py-2 text-center"
            >
              <span className="text-[var(--dim)]"><EggIcon /></span>
              <p className="text-[11px] font-semibold text-[var(--dim)]">Chỗ trống — chờ trứng rớt</p>
            </div>
          ))}
        </div>
      </section>

      <section className="glass-panel rounded-3xl p-4" aria-label="Tổ trứng">
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-extrabold">
            <EggIcon /> Tổ trứng ({game.eggs.length})
          </h3>
          <button
            type="button"
            onClick={onOpenParty}
            aria-label="Mở đội pet và tổ trứng"
            className="shrink-0 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]"
          >
            Đội pet & tổ trứng
          </button>
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Đánh quái thi thoảng rớt trứng nuôi song song: quái thường {Math.round(EGG_DROP_RATE_NORMAL * 100)}%,
          Boss {Math.round(EGG_DROP_RATE_BOSS * 100)}%, và bảo hiểm chắc chắn rớt ở quái thứ {EGG_PITY_LIMIT}{" "}
          không rớt (hiện tại {game.pityCounter}/{EGG_PITY_LIMIT}).
        </p>
        {game.incubatingEggId ? (
          <p className="mt-2 rounded-2xl bg-[var(--surface-2)] px-3.5 py-2.5 text-sm font-semibold">
            Đang ấp 1 trứng —{" "}
            {game.pendingMeal
              ? "cho cả đội ăn bữa thưởng là trứng nở ngay!"
              : game.lastFedDate === today
                ? "hôm nay đội đã ăn rồi, hoàn thành buổi học ngày mai và cho ăn để trứng nở."
                : "hoàn thành buổi học hôm nay và cho cả đội ăn để trứng nở."}
          </p>
        ) : game.eggs.length > 0 ? (
          <p className="mt-2 rounded-2xl bg-[var(--surface-2)] px-3.5 py-2.5 text-sm font-semibold">
            Có {game.eggs.length} trứng trong tổ — vào Đội pet chọn 1 trứng để ấp, nở sau bữa ăn tiếp theo.
          </p>
        ) : (
          <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
            Chưa có trứng nào. Cứ đánh quái, trứng sẽ rớt bất ngờ!
          </p>
        )}
      </section>

      {(formatTotals.mcSeen > 0 || formatTotals.freeSeen > 0) && (
        <section className="glass-panel rounded-3xl p-4" aria-label="Độ chính xác theo dạng bài">
          <h3 className="font-[family-name:var(--font-display)] text-lg font-extrabold">Trắc nghiệm & tự luận</h3>
          <div className="mt-2 grid grid-cols-2 gap-2.5 text-center">
            <div className="rounded-2xl bg-[var(--surface-2)] px-3 py-3">
              <p className="text-xs font-extrabold tracking-wide text-[var(--dim)]">TRẮC NGHIỆM</p>
              <p className="mt-0.5 font-[family-name:var(--font-display)] text-xl font-extrabold">
                {formatTotals.mcCorrect}/{formatTotals.mcSeen} đúng
              </p>
              <p className="text-xs font-semibold text-[var(--dim)]">
                {formatTotals.mcSeen > 0 ? `${Math.round((formatTotals.mcCorrect / formatTotals.mcSeen) * 100)}% chính xác` : "Chưa làm câu nào"}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-2)] px-3 py-3">
              <p className="text-xs font-extrabold tracking-wide text-[var(--dim)]">TỰ LUẬN</p>
              <p className="mt-0.5 font-[family-name:var(--font-display)] text-xl font-extrabold">
                {formatTotals.freeCorrect}/{formatTotals.freeSeen} đúng
              </p>
              <p className="text-xs font-semibold text-[var(--dim)]">
                {formatTotals.freeSeen > 0 ? `${Math.round((formatTotals.freeCorrect / formatTotals.freeSeen) * 100)}% chính xác` : "Chưa làm câu nào"}
              </p>
            </div>
          </div>
          {(session.formatStats.mc.seen > 0 || session.formatStats.free.seen > 0) && (
            <p className="mt-2 text-center text-sm font-semibold text-[var(--dim)]">
              Buổi gần nhất: trắc nghiệm {session.formatStats.mc.correct}/{session.formatStats.mc.seen} · tự luận{" "}
              {session.formatStats.free.correct}/{session.formatStats.free.seen}
            </p>
          )}
        </section>
      )}

      <section className="glass-panel rounded-3xl p-4" aria-label="Ngữ pháp hôm nay">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-extrabold">
              <BookIcon /> Ngữ pháp hôm nay
            </h3>
            {grammarLesson ? (
              <p className="mt-1 text-[15px] font-semibold">
                Bài {grammarLesson.index + 1}/{GRAMMAR_TOTAL} · {grammarLesson.level} ·{" "}
                {grammarLesson.titleVi}
                <span className="block text-sm font-medium text-[var(--dim)]">
                  {grammarLesson.titleEn} — {grammarLesson.formula}
                </span>
              </p>
            ) : (
              <p className="mt-1 text-sm text-[var(--dim)]">Đang tải bài ngữ pháp…</p>
            )}
          </div>
          <span className="shrink-0 rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs font-extrabold">
            {ROUND_LABELS[grammarRound - 1]}
          </span>
        </div>
        <div className="mt-3">
          <ProgressBar
            value={game.grammar.doneLessons.length}
            max={GRAMMAR_TOTAL}
            label={`Chương trình ${GRAMMAR_TOTAL} bài ngữ pháp A1–B2 (A1 27 · A2 31 · B1 18 · B2 14), mỗi ngày 1 bài, 4 vòng khó dần`}
          />
        </div>
        <p className="mt-2 text-sm text-[var(--dim)]">
          {session.grammarBossDone
            ? `Trùm cuối ngữ pháp hôm nay đã bị hạ${session.grammarCorrect === true ? " — không sai câu nào!" : "!"}`
            : "Mỗi câu tự luận lồng sẵn đoạn giải thích lý thuyết của bài này; cuối buổi học bài tổng hợp rồi đấu trùm cuối ngữ pháp."}
          {game.grammar.seen > 0
            ? ` Kiểm tra ngữ pháp: đúng ${game.grammar.correct}/${game.grammar.seen} lần đầu (${Math.round((game.grammar.correct / game.grammar.seen) * 100)}%).`
            : ""}
        </p>
        <p className="mt-1 text-xs text-[var(--dim)]">
          CEFR không công bố danh sách ngữ pháp chính thức (chỉ có chuẩn năng lực); các giáo trình
          A1–B2 thường đếm khoảng 83–105 chủ điểm — game chọn chương trình 90 bài.
        </p>
      </section>

      {game.pendingMeal && (
        <button
          type="button"
          onClick={() => feedPet(game, today, update, trigger, setToast, onHatch)}
          className="pop-in w-full rounded-3xl bg-[var(--amber)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-[#4a2c00] shadow-lg"
        >
          Cho cả đội ăn bữa thưởng!
        </button>
      )}

      <section aria-label="Nhiệm vụ hôm nay" className="space-y-3">
        <h3 className="font-[family-name:var(--font-display)] text-lg font-extrabold">
          Nhiệm vụ hôm nay
          {session.newDay !== null ? ` · Ngày học ${session.newDay}` : ""}
        </h3>

        <div className="glass-panel rounded-3xl p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-[family-name:var(--font-display)] text-lg font-bold">1 · Đấu trường ôn luyện</p>
              <p className="text-sm text-[var(--dim)]">
                {session.reviewWords.length === 0
                  ? "Ngày đầu chưa có từ cũ để ôn — vào thẳng phần từ mới nhé."
                  : `${session.reviewWords.length} quái từ cũ (10 từ buổi trước + ${Math.max(session.reviewWords.length - 10, 0)} từ ngẫu nhiên, ưu tiên từ hay sai). Đánh trắc nghiệm hết một lượt rồi mới quay sang tự luận — mỗi câu tự luận chỗ trống là dạng ngữ pháp của bài hôm nay (từ ôn chỉ làm ngữ cảnh), Boss cuối là tự luận sửa lỗi ngữ pháp. Sai 1 câu mất 1 tim, có 5 tim.`}
              </p>
            </div>
            {session.reviewDone && session.reviewWords.length > 0 && (
              <span className="shrink-0 rounded-full bg-[var(--mint)] px-3 py-1 text-xs font-extrabold text-white">Xong</span>
            )}
          </div>
          {!session.reviewDone && (
            <button type="button" onClick={startReview} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--coral)] px-5 py-3.5 font-[family-name:var(--font-display)] text-lg font-extrabold text-white shadow">
              <SwordIcon /> {reviewInProgress ? "Tiếp tục ôn luyện" : "Vào đấu trường ôn luyện"}
            </button>
          )}
        </div>

        <div className="glass-panel rounded-3xl p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-[family-name:var(--font-display)] text-lg font-bold">2 · Học 10 từ mới → trắc nghiệm → tự luận → trùm ngữ pháp</p>
              <p className="text-sm text-[var(--dim)]">
                {session.newDay === null
                  ? `Anh đã chinh phục hết ${TOTAL_WORDS.toLocaleString("vi-VN")} từ rồi! Ôn luyện mỗi ngày để giữ pet khỏe và nhớ lâu.`
                  : `7 từ chung + 3 từ IT: ${newWords.join(", ")}. Học 1 lượt cả 10 từ, rồi đánh trắc nghiệm hết 10 quái (mỗi quái vỡ 1/2 máu), quay lại tự luận với cả đàn quái bị thương — mỗi câu chỗ trống là dạng ngữ pháp phải điền, từ hôm nay chỉ làm ngữ cảnh — và cuối cùng học bài tổng hợp để đấu trùm cuối ngữ pháp 3 máu.`}
              </p>
            </div>
            {session.newDone && session.newDay !== null && (
              <span className="shrink-0 rounded-full bg-[var(--mint)] px-3 py-1 text-xs font-extrabold text-white">Xong</span>
            )}
          </div>
          {!session.newDone && session.newDay !== null && (
            <button type="button" onClick={startNew} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3.5 font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--on-accent)] shadow">
              <BookIcon /> {newInProgress ? "Tiếp tục bài học hôm nay" : "Học 10 từ mới trước"}
            </button>
          )}
        </div>

        {bothDone && !game.pendingMeal && (
          <p className="rounded-3xl bg-[var(--surface-2)] px-4 py-3.5 text-center font-semibold">
            Hôm nay xong rồi! Cả đội đã no. Mai quay lại để giữ chuỗi {game.streak} ngày nhé.
          </p>
        )}
        <p className="px-1 text-center text-xs text-[var(--dim)]">
          Hoàn thành cả hai phần để nhận bữa ăn chung cho cả đội (tối đa 3 pet cùng lớn, trứng đang ấp sẽ nở). Quá 4 ngày không cho ăn, cả đội trong sân sẽ chết và phải nuôi lại từ trứng khởi đầu — trứng trong tổ, pet trong hộp và tiến độ từ vựng vẫn giữ.
        </p>
      </section>
    </div>
  );
}

function feedPet(
  game: GameState,
  today: string,
  update: (fn: (g: GameState) => GameState) => void,
  trigger: (t: ArenaEffect) => void,
  setToast: (s: string) => void,
  onHatch?: (pet: PetState, joinedParty: boolean) => void,
) {
  const party = partyPets(game);
  const evolvedNames: string[] = [];
  let mainHatched = false;
  const fedPets = game.pets.map((member) => {
    if (member.location !== "party" || !member.alive) return member;
    const meals = member.meals + 1;
    const stage = stageForMeals(meals);
    if (stage > member.stage) {
      evolvedNames.push(`${member.name} → ${STAGE_NAMES[stage]}`);
      if (member.id === game.mainPetId && member.stage === 0) mainHatched = true;
    }
    return { ...member, meals, stage };
  });
  const streak =
    game.lastCompletedDate === today
      ? game.streak
      : game.lastCompletedDate === addDays(today, -1)
        ? game.streak + 1
        : 1;
  // Feeding warms the incubating egg: it hatches right after the meal.
  const fedState: GameState = {
    ...game,
    pets: fedPets,
    lastFedDate: today,
    pendingMeal: false,
    streak,
    lastCompletedDate: today,
    session: { ...game.session, phase: "home" },
  };
  const { state: nextState, hatched } = hatchIncubatingEgg(fedState, today);
  update(() => nextState);
  trigger("feed");
  if (hatched) {
    setTimeout(() => trigger("evolve"), 650);
    onHatch?.(hatched, hatched.location === "party");
  } else if (evolvedNames.length > 0) {
    setTimeout(() => trigger("evolve"), 650);
  }
  const main = mainPet(game);
  if (mainHatched) {
    const species = speciesById(main.speciesId);
    setToast(
      `Trứng nở rồi! ${main.name} là ${species.name} (${RARITY_META[species.rarity].label}, hệ ${species.element}). Cả đội ${partyPets(nextState).length} pet đã no.`,
    );
  } else if (hatched) {
    const species = speciesById(hatched.speciesId);
    setToast(
      `Trứng ấp đã nở thành ${hatched.name} (${species.name}, ${RARITY_META[species.rarity].label}) — ${
        hatched.location === "party" ? "gia nhập đội nuôi song song!" : "vào hộp vì đội đã đủ 3 pet."
      }`,
    );
  } else if (evolvedNames.length > 0) {
    setToast(`Cả đội tiến hóa: ${evolvedNames.join(", ")}!`);
  } else if (main.stage === 0) {
    setToast(`Cả đội ăn ngon lành. Trứng của ${main.name} đang nứt dần…`);
  } else {
    setToast(`Cả đội ${party.length} pet đã no bụng. Chuỗi học: ${streak} ngày.`);
  }
}

// ---------- battle: trắc nghiệm + tự luận luân phiên ----------
type BattleFeedback =
  | { kind: "correct"; xp: number; note: string | null }
  | { kind: "near"; xp: number }
  | { kind: "wrong"; problems: string[] };

const QUESTION_LABELS: Record<Question["type"], string> = {
  meaning: "Chọn nghĩa đúng",
  reverse: "Chọn từ tiếng Anh",
  fill: "Điền vào câu (chọn đáp án)",
  collocation: "Hoàn thành cụm từ (chọn đáp án)",
  listenChoose: "Nghe rồi chọn từ",
  grammarMc: "Trắc nghiệm ngữ pháp hôm nay",
  grammarFill: "Tự luận ngữ pháp · điền chỗ trống",
  grammarFree: "Tự luận · điền dạng ngữ pháp",
  grammarFix: "Tự luận · sửa lỗi ngữ pháp",
  translate: "Dịch Việt → Anh (gõ từ)",
  listenWrite: "Nghe → viết lại từ",
  fillWrite: "Điền vào chỗ trống trong câu (tự luận)",
  collocationWrite: "Điền vào cụm từ (tự luận)",
  sentence: "Đặt câu của Anh (tự luận)",
};

/**
 * Sentence with the grammar cue highlighted (amber) and today's
 * context word underlined in accent — the blank is the grammar form,
 * the word is only context.
 */
function CueSentence({
  sentence,
  marker,
  contextWord,
}: {
  sentence: string;
  marker: string | null;
  contextWord?: string;
}) {
  const highlights: Array<{ text: string; kind: "cue" | "word" }> = [];
  if (marker) highlights.push({ text: marker, kind: "cue" });
  if (contextWord) highlights.push({ text: `“${contextWord}”`, kind: "word" });
  if (highlights.length === 0) return <>{sentence}</>;
  const pattern = highlights
    .map((h) => h.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const parts = sentence.split(new RegExp(`(${pattern})`, "i"));
  return (
    <>
      {parts.map((part, i) => {
        const hit = highlights.find((h) => h.text.toLowerCase() === part.toLowerCase());
        if (!hit) return <span key={i}>{part}</span>;
        return hit.kind === "cue" ? (
          <mark key={i} className="rounded bg-[var(--amber)] px-1 text-[#4a2c00]">
            {part}
          </mark>
        ) : (
          <span key={i} className="text-[var(--accent)] underline decoration-2 underline-offset-4">
            {part}
          </span>
        );
      })}
    </>
  );
}

function BattlePanel({
  game,
  today,
  update,
  trigger,
  grammarLesson,
  onEggDrop,
}: {
  game: GameState;
  today: string;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
  setToast: (s: string) => void;
  grammarLesson: GrammarLesson | null;
  onEggDrop: (egg: EggItem) => void;
}) {
  const session = game.session;
  const kind =
    session.phase === "review"
      ? "review"
      : session.phase === "grammarBoss"
        ? "boss"
        : session.phase === "newFree"
          ? "newFree"
          : "newMc";
  const bossAt = session.bossIndex >= 0 ? session.bossIndex : session.queue.length - 1;
  const word =
    kind === "boss"
      ? (session.queue[bossAt] ?? session.queue[session.queue.length - 1] ?? "")
      : (session.queue[session.index] ?? "");
  const entry = useMemo(() => entryOf(word), [word]);
  const pool = useMemo(() => {
    const names = new Set([...game.learned, ...session.queue]);
    const cached = cachedEntries();
    const inPool = cached.filter((w) => names.has(w.word));
    // Distractor entries preloaded by App widen the pool on day 1.
    return inPool.length >= 8 ? inPool : cached;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.queue.join(",")]);
  const isBoss = kind === "boss" || (kind === "review" && session.queue.length > 1 && session.index === bossAt);
  // Blocks are separated: all trắc nghiệm first (monsters weakened to
  // 1/2 HP), then all tự luận against the same damaged monsters, then
  // the 3-HP grammar final boss. Review: MC block then free block.
  const hpStage = kind === "newFree" ? 1 : 0;
  const hpLeft = kind === "boss" ? 3 - session.bossStage : kind === "newMc" ? 2 : 1;
  const question: Question = useMemo(() => {
    let type =
      kind === "boss"
        ? grammarBossQuestionType(session.bossStage, session.attempt)
        : kind === "newMc" || kind === "newFree"
          ? newBattleQuestionType(false, hpStage, session.index, session.attempt)
          : questionTypeFor("review", session.index, session.attempt, session.queue.length, game.stats[word], bossAt);
    if (
      (type === "grammarMc" || type === "grammarFill" || type === "grammarFree" || type === "grammarFix") &&
      !grammarLesson
    ) type = "fillWrite";
    return makeQuestion(
      entry, type, pool, isBoss, grammarLesson, session.attempt,
      session.index + session.bossStage * 3,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, kind, session.index, session.attempt, session.bossStage, pool, isBoss, hpStage, grammarLesson]);
  const segmentXp =
    kind === "newMc"
      ? 6
      : kind === "newFree"
        ? 10
        : kind === "boss"
          ? session.bossStage === 0
            ? 10
            : session.bossStage === 1
              ? 14
              : 24
          : question.xp;
  // Full theory passage lives inside every tự luận question and every
  // grammar-boss question (including the boss trắc nghiệm máu 1).
  const showTheory =
    grammarLesson !== null &&
    (kind === "boss" ||
      (question.format === "free" && (kind === "newFree" || kind === "review")));
  // Default open on the first free question of the session; afterwards the
  // toggle choice is remembered in the saved session.
  const [theoryOpen, setTheoryOpen] = useState(session.theoryOpen ?? true);

  const [feedback, setFeedback] = useState<BattleFeedback | null>(null);
  const [chosen, setChosen] = useState<string>("");
  const [typed, setTyped] = useState("");
  const [hintLevel, setHintLevel] = useState(0);
  const [eliminated, setEliminated] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Listening questions (choose or write): speak once when shown.
  const spokenRef = useRef(false);
  useEffect(() => {
    if (
      (question.type === "listenChoose" || question.type === "listenWrite") &&
      !spokenRef.current
    ) {
      spokenRef.current = true;
      const t = setTimeout(() => void speakWord(entry.word, game.settings), 350);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.type, entry.word]);

  const recordStat = (correct: boolean) =>
    update((g) => {
      const prev = g.stats[word] ?? {
        seen: 0, correct: 0, wrong: 0, lastSeen: null,
        mcSeen: 0, mcCorrect: 0, freeSeen: 0, freeCorrect: 0, hints: 0,
      };
      const format = question.format;
      // Grammar questions count toward format accuracy, not the word's stat.
      if (
        question.type === "grammarMc" ||
        question.type === "grammarFill" ||
        question.type === "grammarFix" ||
        (kind === "boss" && question.type === "grammarFree")
      ) {
        return {
          ...g,
          session: {
            ...g.session,
            combo: correct ? g.session.combo + 1 : 0,
            formatStats: {
              ...g.session.formatStats,
              [format]: {
                seen: g.session.formatStats[format].seen + 1,
                correct: g.session.formatStats[format].correct + (correct ? 1 : 0),
              },
            },
          },
        };
      }
      return {
        ...g,
        stats: {
          ...g.stats,
          [word]: {
            ...prev,
            seen: prev.seen + 1,
            correct: prev.correct + (correct ? 1 : 0),
            wrong: prev.wrong + (correct ? 0 : 1),
            lastSeen: today,
            mcSeen: prev.mcSeen + (format === "mc" ? 1 : 0),
            mcCorrect: prev.mcCorrect + (format === "mc" && correct ? 1 : 0),
            freeSeen: prev.freeSeen + (format === "free" ? 1 : 0),
            freeCorrect: prev.freeCorrect + (format === "free" && correct ? 1 : 0),
          },
        },
        session: {
          ...g.session,
          combo: correct ? g.session.combo + 1 : 0,
          formatStats: {
            ...g.session.formatStats,
            [format]: {
              seen: g.session.formatStats[format].seen + 1,
              correct: g.session.formatStats[format].correct + (correct ? 1 : 0),
            },
          },
        },
      };
    });

  const finishPart = (g: GameState): GameState => {
    const s = g.session;
    const xpAward = s.sessionXp;
    const petsWithXp = g.pets.map((member) =>
      member.location === "party" && member.alive
        ? { ...member, xp: member.xp + xpAward }
        : member,
    );
    if (kind === "review") {
      return {
        ...g,
        pets: petsWithXp,
        totalXp: g.totalXp + xpAward,
        pendingMeal: g.pendingMeal || s.newDone,
        session: { ...s, reviewDone: true, phase: s.newDone ? "complete" : "home", sessionXp: 0 },
      };
    }
    // Grammar final boss defeated: only now is today's lesson complete.
    const newWords = Array.from(new Set(s.queue));
    const learned = Array.from(new Set([...g.learned, ...newWords]));
    const flawless = s.bossWrong === 0;
    return {
      ...g,
      pets: petsWithXp,
      totalXp: g.totalXp + xpAward,
      learned,
      lastSessionDay: s.newDay,
      nextDay: (s.newDay ?? g.nextDay) + 1,
      pendingMeal: g.pendingMeal || s.reviewDone,
      grammar: {
        doneLessons:
          grammarLesson && !g.grammar.doneLessons.includes(grammarLesson.index)
            ? [...g.grammar.doneLessons, grammarLesson.index]
            : g.grammar.doneLessons,
        seen: g.grammar.seen + 1,
        correct: g.grammar.correct + (flawless ? 1 : 0),
      },
      session: {
        ...s,
        newDone: true,
        grammarDone: true,
        grammarBossDone: true,
        grammarCorrect: flawless,
        phase: s.reviewDone ? "complete" : "home",
        sessionXp: 0,
      },
    };
  };

  const advanceAfterCorrect = () => {
    update((g) => {
      const s = g.session;
      if (kind === "boss") return finishPart(g);
      const nextIndex = s.index + 1;
      if (kind === "newMc" && nextIndex >= s.queue.length) {
        return { ...g, session: { ...s, phase: "newTransition", index: 0, attempt: 0, hpStage: 1 } };
      }
      if (kind === "newFree" && nextIndex >= s.queue.length) {
        return { ...g, session: { ...s, phase: "grammarSynthesis", index: 0, attempt: 0, bossStage: 0, bossWrong: 0 } };
      }
      if (nextIndex >= s.queue.length) return finishPart(g);
      return { ...g, session: { ...s, index: nextIndex, attempt: 0 } };
    });
  };

  const answer = (value: string) => {
    if (feedback || busy) return;
    let grade: "correct" | "near" | "wrong";
    let problems: string[] = [];
    let note: string | null = null;
    if (question.format === "mc") {
      grade = value === question.answer ? "correct" : "wrong";
    } else if (question.grammar) {
      // Tự luận ngữ pháp: blank is the grammar form, graded against the
      // accepted variants (contractions expanded both ways).
      grade = gradeGrammarAnswer(value, question.grammar) ? "correct" : "wrong";
      const theoryTie =
        question.type === "grammarFix"
          ? `Theo lý thuyết trên, dạng đúng là “${question.grammar.answer}”.`
          : `Theo lý thuyết trên, vì dấu hiệu “${question.grammar.cue}” nên dùng “${question.grammar.answer}”.`;
      if (grade === "correct") {
        note = `${theoryTie} ${question.grammar.reasonVi} Lỗi hay mắc là “${question.grammar.wrongForm}” — Anh tránh đúng chỗ đó.`;
      } else {
        problems = [
          `${theoryTie} ${question.grammar.reasonVi}`,
          `Anh gõ “${value.trim()}” — lỗi hay mắc ở câu này là “${question.grammar.wrongForm}”.`,
        ];
      }
    } else {
      grade = gradeWordAnswer(value, entry);
    }
    const correct = grade !== "wrong";
    const xp = grade === "correct" ? segmentXp : grade === "near" ? Math.ceil(segmentXp / 2) : 0;
    setChosen(value);
    recordStat(correct);
    const comboAfter = correct ? session.combo + 1 : 0;
    if (correct && kind === "newMc") {
      // Trắc nghiệm block: monster weakened to 1/2 HP, NOT defeated yet.
      const last = session.index >= session.queue.length - 1;
      setFeedback({
        kind: "correct",
        xp,
        note: last
          ? "Quái cuối cũng vỡ 1 máu! Hết trắc nghiệm — chuẩn bị chuyển sang tự luận."
          : `Quái “${entry.word}” còn 1/2 máu và sẽ quay lại ở phần tự luận.`,
      });
      setBusy(true);
      trigger("petAttack");
      setTimeout(() => trigger("monsterWeaken"), 430);
      if (comboAfter >= 3) setTimeout(() => playSfx("combo"), 500);
      setTimeout(() => {
        update((g) => ({
          ...g,
          session: { ...g.session, sessionXp: g.session.sessionXp + xp },
        }));
        advanceAfterCorrect();
      }, 1400);
      return;
    }
    if (correct && kind === "boss" && session.bossStage < 2) {
      setFeedback({
        kind: "correct",
        xp,
        note:
          (session.bossStage === 0
            ? "Trùm vỡ máu 1! Máu 2: tự luận điền dạng ngữ pháp vào chỗ trống."
            : "Trùm vỡ máu 2! Máu cuối: sửa lỗi ngữ pháp — gõ dạng đúng của cấu trúc vừa học.") +
          (question.grammar
            ? ` Theo lý thuyết trên, vì dấu hiệu “${question.grammar.cue}” nên dùng “${question.grammar.answer}”.`
            : ""),
      });
      setBusy(true);
      trigger("petAttack");
      setTimeout(() => trigger("monsterWeaken"), 430);
      setTimeout(() => trigger("bossRoar"), 950);
      setTimeout(() => {
        update((g) => ({
          ...g,
          session: {
            ...g.session,
            sessionXp: g.session.sessionXp + xp,
            bossStage: g.session.bossStage + 1,
            attempt: 0,
          },
        }));
      }, 1600);
      return;
    }
    if (correct) {
      setFeedback(grade === "near" ? { kind: "near", xp } : { kind: "correct", xp, note });
      setBusy(true);
      const rollKey = `${session.battleId}:${kind}:${session.index}:${word}`;
      const alreadyRolled = session.lastDropRollKey === rollKey;
      const drop = alreadyRolled
        ? { egg: null, pityCounter: game.pityCounter }
        : rollEggDrop(game, isBoss, today, undefined, kind === "boss" ? 0.35 : undefined);
      update((g) => ({
        ...g,
        eggs: drop.egg ? [...g.eggs, drop.egg] : g.eggs,
        pityCounter: drop.pityCounter,
        session: {
          ...g.session,
          sessionXp: g.session.sessionXp + xp,
          lastDropRollKey: rollKey,
        },
      }));
      trigger("petAttack");
      setTimeout(() => trigger("monsterDie"), 420);
      if (comboAfter >= 3) setTimeout(() => playSfx("combo"), 500);
      if (drop.egg) {
        const egg = drop.egg;
        setTimeout(() => onEggDrop(egg), 800);
      }
      const delay = question.type === "grammarFix" ? 2400 : drop.egg ? 1600 : 1400;
      setTimeout(() => advanceAfterCorrect(), delay);
    } else {
      setFeedback({ kind: "wrong", problems });
      trigger("petHit");
      update((g) => {
        const s = g.session;
        const requeue =
          kind === "review" && !s.requeued.includes(word) && s.hearts > 1 && s.index !== bossAt;
        return {
          ...g,
          session: {
            ...s,
            hearts: Math.max(s.hearts - 1, 0),
            bossWrong: kind === "boss" ? s.bossWrong + 1 : s.bossWrong,
            missed: s.missed.includes(word) ? s.missed : [...s.missed, word],
            queue: requeue ? [...s.queue, word] : s.queue,
            requeued: requeue ? [...s.requeued, word] : s.requeued,
          },
        };
      });
    }
  };

  const continueAfterWrong = () => {
    update((g) => {
      const s = g.session;
      if (s.hearts <= 0) {
        return { ...g, session: { ...s, phase: kind === "review" ? "reviewDefeat" : "newDefeat" } };
      }
      if (kind === "review") {
        const nextIndex = s.index + 1;
        if (nextIndex >= s.queue.length) return finishPart(g);
        return { ...g, session: { ...s, index: nextIndex, attempt: 0 } };
      }
      // New monster stays until defeated: retry, same format, new type.
      return { ...g, session: { ...s, attempt: s.attempt + 1 } };
    });
  };

  const useHint = () => {
    if (hintLevel >= 3 || feedback) return;
    const level = hintLevel + 1;
    setHintLevel(level);
    const cost = HINT_COSTS[level - 1] ?? 0;
    update((g) => {
      const prev = g.stats[word];
      return {
        ...g,
        stats: prev
          ? { ...g.stats, [word]: { ...prev, hints: prev.hints + 1 } }
          : g.stats,
        session: { ...g.session, sessionXp: Math.max(g.session.sessionXp - cost, 0) },
      };
    });
    if (level === 3 && question.options.length > 0) {
      const wrongOptions = question.options.filter((o) => o !== question.answer);
      setEliminated(wrongOptions.slice(0, 2));
    }
  };

  const total = session.queue.length;
  const letters = entry.word.replace(/[^a-z]/gi, "");
  const hintText =
    hintLevel === 0
      ? null
      : (question.type === "grammarMc" || question.grammar) && grammarLesson
        ? hintLevel === 1
          ? `Công thức bài hôm nay: ${grammarLesson.formula}`
          : hintLevel === 2
            ? question.grammar
              ? `${grammarLesson.explanationVi} Dấu hiệu quyết định trong câu: “${question.grammar.cue}”.`
              : grammarLesson.explanationVi
            : question.options.length > 0
              ? "Đã loại bỏ 2 đáp án sai cho Anh."
              : question.grammar?.answer === "—"
                ? "Gợi ý mạnh: chỗ trống này không cần từ nào cả — gõ “—”."
                : `Đáp án bắt đầu bằng “${question.answer[0] ?? ""}”, gồm ${question.answer.length} ký tự.`
        : hintLevel === 1
          ? question.type === "sentence"
            ? `Nghĩa: ${entry.meaning}. Cụm hay đi kèm: ${entry.collocation}.`
            : `Ngữ cảnh: “${entry.example}” (${entry.exampleVi})`
          : hintLevel === 2
            ? question.type === "meaning"
              ? `Cụm hay đi kèm: ${entry.collocation} · ${entry.pos}`
              : `Bắt đầu bằng chữ “${entry.word[0]?.toUpperCase()}”, có ${letters.length} chữ cái · ${entry.ipa} · ${entry.pos}`
            : question.options.length > 0
              ? "Đã loại bỏ 2 đáp án sai cho Anh."
              : question.type === "sentence"
                ? `Câu mẫu để tham khảo cấu trúc: “${entry.example}” — Anh viết câu khác nhé.`
                : `Gần hết rồi: ${entry.word.slice(0, Math.ceil(entry.word.length / 2))}… · nghĩa là ${entry.meaning}`;

  const freeInput = question.format === "free" && (
    <form
      className="mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (typed.trim()) answer(typed);
      }}
    >
      {question.type === "sentence" ? (
        <textarea
          aria-label={`Viết câu tiếng Anh của Anh dùng từ ${entry.word}`}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          disabled={!!feedback}
          autoCapitalize="sentences"
          autoCorrect="off"
          spellCheck={false}
          rows={3}
          placeholder={`Ví dụ cấu trúc: I use “${entry.word}” every day because…`}
          className="w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-lg font-semibold outline-none focus:border-[var(--accent)]"
        />
      ) : (
        <input
          aria-label="Gõ đáp án tự luận"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          disabled={!!feedback}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder={question.grammar ? "Gõ dạng ngữ pháp còn thiếu…" : "Gõ từ tiếng Anh…"}
          className="w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-2)] px-4 py-3.5 text-xl font-bold outline-none focus:border-[var(--accent)]"
        />
      )}
      <div className="mt-2.5 flex items-center gap-3">
        {question.type === "sentence" && (
          <span className="text-sm font-semibold text-[var(--dim)]">
            {typed.trim() ? typed.trim().split(/\s+/).length : 0}/5 từ tối thiểu
          </span>
        )}
        <button
          type="submit"
          disabled={!!feedback || !typed.trim()}
          className="ml-auto shrink-0 rounded-2xl bg-[var(--accent)] px-6 py-3 font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--on-accent)] disabled:opacity-40"
        >
          Đánh!
        </button>
      </div>
    </form>
  );

  const theoryExample = grammarLesson?.examples[0];
  const theoryBlock = showTheory && grammarLesson && (
    <div className="mt-3 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface-2)] px-4 py-3">
      <button
        type="button"
        aria-expanded={theoryOpen}
        aria-label={`${theoryOpen ? "Thu gọn" : "Mở"} đoạn giải thích lý thuyết ngữ pháp của câu này`}
        onClick={() => {
          const next = !theoryOpen;
          setTheoryOpen(next);
          update((g) => ({
            ...g,
            session: { ...g.session, theorySeen: true, theoryOpen: next },
          }));
        }}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-sm font-extrabold text-[var(--accent)]">
          📖 Lý thuyết · Bài {grammarLesson.index + 1} · {grammarLesson.level} —{" "}
          {grammarLesson.titleVi}
        </span>
        <span aria-hidden="true" className="shrink-0 text-sm font-extrabold text-[var(--accent)]">
          {theoryOpen ? "Thu gọn ▾" : "Đọc lý thuyết ▸"}
        </span>
      </button>
      {theoryOpen && (
        <div className="mt-2 space-y-2.5 text-[15px] leading-relaxed">
          <p className="text-xs font-bold text-[var(--dim)]">{grammarLesson.titleEn}</p>
          <p>{grammarLesson.theoryVi}</p>
          <p className="rounded-xl bg-[var(--surface)] px-3.5 py-2.5">
            <span className="font-extrabold text-[var(--accent)]">Công thức: </span>
            <span className="font-bold">{grammarLesson.formula}</span>
          </p>
          <div className="space-y-1.5">
            {theoryExample && (
              <p>
                <span className="font-extrabold text-[var(--mint)]">✓ Ví dụ đúng: </span>
                <span className="font-semibold">{theoryExample.en}</span>{" "}
                <span className="text-[var(--dim)]">({theoryExample.vi})</span>
              </p>
            )}
            <p>
              <span className="font-extrabold text-[var(--coral)]">✗ Lỗi người Việt hay mắc: </span>
              <span className="line-through opacity-70">{grammarLesson.mistake.wrong}</span>
              <br />
              <span className="font-semibold">Đúng: {grammarLesson.mistake.right}</span>{" "}
              <span className="text-[var(--dim)]">— {grammarLesson.mistake.noteVi}</span>
            </p>
          </div>
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
            <span className="font-extrabold">Áp dụng vào câu này: </span>
            {question.type === "grammarFix" ? (
              <>
                câu sai ở trên vi phạm đúng điểm lý thuyết này — so nó với ví dụ đúng và lỗi hay
                mắc, tìm phần sai rồi gõ dạng đúng vào chỗ trống (gõ “—” nếu phần sai cần xóa
                hẳn).
              </>
            ) : question.grammar ? (
              <>
                dấu hiệu quyết định là{" "}
                <span className="font-extrabold text-[var(--accent)]">
                  “{question.grammar.cue}”
                </span>{" "}
                (đã tô sáng trong câu). Hãy xác định chủ ngữ, mốc thời gian hoặc từ khóa đó thuộc
                trường hợp nào trong đoạn lý thuyết trên, đối chiếu công thức rồi suy ra dạng phải
                điền. Từ “{entry.word}” ({entry.meaning}) chỉ là ngữ cảnh — chỗ trống không phải
                từ vựng.
              </>
            ) : question.type === "grammarMc" ? (
              <>
                tìm dấu hiệu trong câu hỏi (chủ ngữ, mốc thời gian, từ khóa), đối chiếu với công
                thức và ví dụ đúng ở trên, rồi chọn đáp án khớp với trường hợp đó.
              </>
            ) : (
              <>
                {theoryAspect(grammarLesson, session.index + session.bossStage, entry.example).label}
                : {theoryAspect(grammarLesson, session.index + session.bossStage, entry.example).textVi}
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-sm font-bold">
        <span className="whitespace-nowrap">
          {kind === "review"
            ? `Ôn luyện · ${session.index + 1}/${total}`
            : kind === "boss"
              ? `Trùm cuối ngữ pháp · máu ${session.bossStage + 1}/3`
              : kind === "newMc"
                ? `Trắc nghiệm · quái ${session.index + 1}/${total}`
                : `Tự luận · quái ${session.index + 1}/${total}`}
        </span>
        <span className="text-center text-xs font-semibold whitespace-nowrap text-[var(--dim)]">
          TN {session.formatStats.mc.correct}/{session.formatStats.mc.seen} · TL{" "}
          {session.formatStats.free.correct}/{session.formatStats.free.seen}
        </span>
        <button
          type="button"
          aria-label="Thoát trận đấu về trang chủ"
          onClick={() => update((g) => ({ ...g, session: { ...g.session, phase: "home" } }))}
          className="shrink-0 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm font-bold whitespace-nowrap shadow-sm"
        >
          Thoát
        </button>
      </div>
      <ProgressBar
        value={kind === "boss" ? session.bossStage : session.index}
        max={kind === "boss" ? 3 : total}
        label="Tiến độ trận đấu"
      />
      {(kind === "newMc" || kind === "newFree") && (
        <div className="flex flex-wrap gap-1.5" aria-label="Đàn quái và máu còn lại">
          {session.queue.map((w, i) => {
            const hp =
              kind === "newMc" ? (i < session.index ? 1 : 2) : i < session.index ? 0 : 1;
            return (
              <span
                key={`${w}-${i}`}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-extrabold ${
                  i === session.index
                    ? "bg-[var(--coral)] text-white"
                    : hp === 0
                      ? "bg-[var(--mint)] text-white opacity-70"
                      : "bg-[var(--surface-2)]"
                }`}
              >
                {hp === 0 ? "✓ " : ""}
                {w}
                <span aria-hidden="true" className="tracking-tighter">
                  {"♥".repeat(hp)}
                  <span className="opacity-35">{"♥".repeat(2 - hp)}</span>
                </span>
              </span>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {kind !== "review" ? (
          <p className="flex flex-wrap items-center gap-2 text-sm font-bold" aria-label={`Máu quái: còn ${hpLeft}`}>
            <span>{kind === "boss" ? "Máu trùm" : "Máu quái"}</span>
            {(kind === "boss" ? [0, 1, 2] : [0, 1]).map((i) => (
              <span
                key={i}
                className="h-3 w-10 rounded-full border border-[var(--border)]"
                style={{ backgroundColor: i < hpLeft ? "var(--coral)" : "var(--surface-2)" }}
              />
            ))}
            <span className="text-[var(--dim)]">
              {kind === "newMc"
                ? "Trắc nghiệm · vỡ 1 máu"
                : kind === "newFree"
                  ? "Tự luận · hạ gục"
                  : session.bossStage === 0
                    ? "Máu 1 · trắc nghiệm ngữ pháp"
                    : session.bossStage === 1
                      ? "Máu 2 · tự luận điền dạng ngữ pháp"
                      : "Máu 3 · sửa lỗi ngữ pháp"}
            </span>
          </p>
        ) : (
          <p className="text-sm font-bold text-[var(--dim)]">
            {question.format === "mc" ? "Khối trắc nghiệm" : "Khối tự luận · kèm lý thuyết ngữ pháp"}
          </p>
        )}
        {(kind === "newMc" || kind === "newFree") && (
          <button
            type="button"
            aria-label="Xem lại lượt học 10 từ, không mất trạng thái trận đấu"
            onClick={() =>
              update((g) => ({
                ...g,
                session: { ...g.session, phase: "newLearn", learnReturn: "battle", learnIndex: Math.min(g.session.index, g.session.queue.length - 1) },
              }))
            }
            className="shrink-0 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm font-bold whitespace-nowrap shadow-sm"
          >
            Xem lại bài học
          </button>
        )}
        {kind === "boss" && (
          <button
            type="button"
            aria-label="Xem lại bài tổng hợp ngữ pháp, không mất máu trùm"
            onClick={() => update((g) => ({ ...g, session: { ...g.session, phase: "grammarSynthesis" } }))}
            className="shrink-0 rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm font-bold whitespace-nowrap shadow-sm"
          >
            Bài tổng hợp
          </button>
        )}
      </div>

      <section className="pop-in glass-panel rounded-3xl p-5" aria-label="Câu hỏi">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-extrabold text-white ${
              question.format === "mc" ? "bg-[var(--accent)]" : "bg-[var(--coral)]"
            }`}
          >
            {question.format === "mc" ? "Trắc nghiệm" : "Tự luận"}
          </span>
          <span className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs font-bold">
            {QUESTION_LABELS[question.type]}
          </span>
          {isBoss && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--amber)] px-3 py-1 text-xs font-extrabold text-[#4a2c00]">
              <CrownIcon /> Boss · +{segmentXp} XP
            </span>
          )}
          {!isBoss && (
            <span className="ml-auto text-xs font-bold text-[var(--dim)]">+{segmentXp} XP</span>
          )}
        </div>

        <div className="mt-3">
          {question.type === "meaning" && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">Quái này nghĩa là gì?</p>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <h2 className="font-[family-name:var(--font-display)] text-4xl font-extrabold">{entry.word}</h2>
                <span className="text-[var(--dim)]">{entry.ipa}</span>
                <SpeakButton entry={entry} game={game} />
              </div>
            </>
          )}
          {question.type === "reverse" && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">Từ tiếng Anh nào có nghĩa là:</p>
              <h2 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-extrabold">{entry.meaning}</h2>
            </>
          )}
          {(question.type === "fill" || question.type === "fillWrite") && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">
                {question.type === "fill"
                  ? "Chọn từ còn thiếu trong câu:"
                  : "Tự luận: gõ từ còn thiếu vào chỗ trống trong câu (đúng dạng chia của từ cũng được tính):"}
              </p>
              <h2 className="mt-1 text-xl leading-relaxed font-bold">
                <CueSentence
                  sentence={blankOut(entry.example, entry.word)}
                  marker={grammarLesson ? grammarCue(entry.example, grammarLesson).marker : null}
                />
              </h2>
              <p className="mt-1 text-sm text-[var(--dim)]">{entry.exampleVi}</p>
              {question.type === "fillWrite" && grammarLesson && (
                <p className="mt-1 text-sm font-semibold text-[var(--accent)]">
                  Điền đúng dạng của từ theo cấu trúc “{grammarLesson.titleVi}” — dấu hiệu ngữ pháp
                  trong câu đã được tô sáng.
                </p>
              )}
            </>
          )}
          {question.type === "collocationWrite" && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">
                Tự luận: gõ từ còn thiếu vào cụm từ hay đi kèm:
              </p>
              <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-extrabold">
                {blankOut(entry.collocation, entry.word)}
              </h2>
              <p className="mt-1 text-sm text-[var(--dim)]">Nghĩa của từ cần điền: {entry.meaning}</p>
            </>
          )}
          {question.type === "grammarMc" && grammarLesson && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">
                Boss thử thách ngữ pháp bài {grammarLesson.index + 1} · {grammarLesson.level} —{" "}
                {grammarLesson.titleVi}. Chọn đáp án đúng:
              </p>
              <h2 className="mt-1 text-xl leading-relaxed font-bold">
                {session.attempt > 0 ? grammarLesson.fill.prompt : grammarLesson.mc.prompt}
              </h2>
              <p className="mt-1 text-sm text-[var(--dim)]">Công thức: {grammarLesson.formula}</p>
            </>
          )}
          {question.grammar && grammarLesson && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">
                {question.type === "grammarFix"
                  ? `Sửa lỗi ngữ pháp bài ${grammarLesson.index + 1} · ${grammarLesson.level} — ${grammarLesson.titleVi}. Câu sai:`
                  : `Tự luận ngữ pháp bài ${grammarLesson.index + 1} · ${grammarLesson.level} — ${grammarLesson.titleVi}: gõ dạng ngữ pháp còn thiếu vào chỗ trống (từ “${entry.word}” gạch chân chỉ là ngữ cảnh):`}
              </p>
              {question.type === "grammarFix" && question.grammar.wrongSentence && (
                <p className="mt-1 rounded-2xl bg-[var(--surface-2)] px-3.5 py-2.5 text-lg font-bold text-[var(--coral)] line-through decoration-2">
                  {question.grammar.wrongSentence}
                </p>
              )}
              <h2 className="mt-1.5 text-xl leading-relaxed font-bold">
                <CueSentence
                  sentence={question.grammar.prompt}
                  marker={question.type === "grammarFree" ? question.grammar.cue : null}
                  contextWord={entry.word}
                />
              </h2>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Công thức: {grammarLesson.formula}
                {question.type === "grammarFix"
                  ? " · Gõ dạng đúng vào chỗ trống (gõ “—” nếu phần sai cần xóa hẳn)."
                  : ` · Từ ngữ cảnh: “${entry.word}” = ${entry.meaning}.`}
              </p>
            </>
          )}
          {question.type === "collocation" && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">Hoàn thành cụm từ hay đi kèm:</p>
              <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-extrabold">
                {blankOut(entry.collocation, entry.word)}
              </h2>
              <p className="mt-1 text-sm text-[var(--dim)]">Nghĩa của từ cần điền: {entry.meaning}</p>
            </>
          )}
          {question.type === "listenChoose" && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">Nghe rồi chọn đúng từ Anh nghe được:</p>
              <div className="mt-2">
                <SpeakButton entry={entry} game={game} big />
              </div>
            </>
          )}
          {question.type === "translate" && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">Dịch sang tiếng Anh — gõ từ có nghĩa là:</p>
              <h2 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-extrabold">{entry.meaning}</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {entry.pos} · {entry.level} · {entry.category === "it" ? "IT/công việc" : "Từ chung"}
              </p>
            </>
          )}
          {question.type === "listenWrite" && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">Nghe rồi gõ lại từ Anh nghe được:</p>
              <div className="mt-2">
                <SpeakButton entry={entry} game={game} big />
              </div>
            </>
          )}
          {question.type === "sentence" && (
            <>
              <p className="text-sm font-semibold text-[var(--dim)]">
                {kind === "boss"
                  ? "Máu cuối của trùm: đặt câu dùng từ hôm nay theo cấu trúc ngữ pháp vừa học (ít nhất 5 từ):"
                  : "Đặt một câu tiếng Anh của riêng Anh dùng từ này (ít nhất 5 từ):"}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <h2 className="font-[family-name:var(--font-display)] text-4xl font-extrabold">{entry.word}</h2>
                <span className="text-[var(--dim)]">{entry.ipa}</span>
                <SpeakButton entry={entry} game={game} />
              </div>
              <p className="mt-1 text-[15px] font-semibold text-[var(--accent)]">
                {entry.meaning} · {entry.pos}
              </p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Game kiểm tra: câu có chứa “{entry.word}”, đủ dài và không chép câu mẫu. Ngữ pháp Anh tự
                soát thêm nhé — game không chấm ngữ pháp như giáo viên được.
              </p>
            </>
          )}
        </div>

        {theoryBlock}

        {freeInput}

        {question.options.length > 0 && (
          <div className="mt-4 grid gap-2.5" role="group" aria-label="Các đáp án">
            {question.options.map((option) => {
              const isAnswer = option === question.answer;
              const isChosen = option === chosen;
              const isEliminated = eliminated.includes(option);
              const style = feedback
                ? isAnswer
                  ? "border-[var(--mint)] bg-[var(--mint)] text-white"
                  : isChosen
                    ? "border-[var(--coral)] bg-[var(--coral)] text-white"
                    : "border-[var(--border)] bg-[var(--surface-2)] opacity-60"
                : isEliminated
                  ? "border-[var(--border)] bg-[var(--surface-2)] opacity-35 line-through"
                  : "border-[var(--border)] bg-[var(--surface-2)] active:border-[var(--accent)]";
              return (
                <button
                  key={option}
                  type="button"
                  disabled={!!feedback || isEliminated}
                  aria-label={`Đáp án: ${option}`}
                  onClick={() => answer(option)}
                  className={`rounded-2xl border-2 px-4 py-3.5 text-left text-[17px] font-bold transition ${style}`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        )}

        {!feedback && (
          <div className="mt-4">
            <button
              type="button"
              onClick={useHint}
              disabled={hintLevel >= 3}
              aria-label={hintLevel >= 3 ? "Đã dùng hết gợi ý" : `Mở gợi ý cấp ${hintLevel + 1}, trừ ${HINT_COSTS[hintLevel]} XP`}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-2)] px-4 py-2.5 text-sm font-bold disabled:opacity-40"
            >
              <span className="text-[var(--amber)]"><BulbIcon /></span>
              {hintLevel >= 3 ? "Hết gợi ý" : `Gợi ý cấp ${hintLevel + 1} (−${HINT_COSTS[hintLevel]} XP)`}
            </button>
            {hintText && <p className="pop-in mt-2.5 rounded-2xl bg-[var(--surface-2)] px-3.5 py-2.5 text-sm font-medium">{hintText}</p>}
          </div>
        )}

        {feedback?.kind === "correct" && (
          <div role="status" className="pop-in mt-4 rounded-2xl bg-[var(--mint)] px-4 py-3 text-center text-white">
            <p className="font-[family-name:var(--font-display)] text-lg font-extrabold">
              {kind === "newMc"
                ? `Chính xác! ${mainPet(game).name} đánh vỡ 1 máu của quái “${entry.word}” (+${feedback.xp} XP)`
                : kind === "boss" && session.bossStage < 2
                  ? `Chính xác! Trùm ngữ pháp vỡ máu ${session.bossStage + 1} (+${feedback.xp} XP)`
                  : kind === "boss"
                    ? `HẠ TRÙM NGỮ PHÁP! (+${feedback.xp} XP)`
                    : `Chính xác! ${mainPet(game).name} hạ gục quái “${entry.word}” (+${feedback.xp} XP)`}
            </p>
            {feedback.note && <p className="mt-1 text-sm font-semibold">{feedback.note}</p>}
          </div>
        )}
        {feedback?.kind === "near" && (
          <div role="status" className="pop-in mt-4 rounded-2xl bg-[var(--amber)] px-4 py-3 text-center text-[#4a2c00]">
            <p className="font-[family-name:var(--font-display)] text-lg font-extrabold">
              Gần đúng! Anh gõ “{chosen}” — chính tả đúng là “{entry.word}” (+{feedback.xp} XP, không mất tim)
            </p>
            <p className="mt-0.5 text-sm font-semibold">{entry.ipa} — {entry.meaning}</p>
          </div>
        )}
        {feedback?.kind === "wrong" && (
          <div className="pop-in mt-4 rounded-2xl bg-[var(--surface-2)] p-4">
            <p role="status" className="font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--coral)]">
              Sai rồi, mất 1 tim! {session.hearts > 0 ? `Còn ${session.hearts} tim.` : "Hết tim!"}
            </p>
            {feedback.problems.map((problem) => (
              <p key={problem} className="mt-1 text-[15px] font-semibold">{problem}</p>
            ))}
            {question.grammar && grammarLesson ? (
              <>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Công thức: {grammarLesson.formula}.{" "}
                  {kind === "boss"
                    ? `Trùm vẫn còn ${hpLeft} máu — đọc lại lý thuyết rồi thử lại với câu khác nhé.`
                    : kind === "review"
                      ? "Từ này sẽ quay lại ở cuối buổi ôn để Anh gặp lại."
                      : "Quái còn 1 máu — đánh lại tự luận với câu ngữ pháp khác."}
                </p>
              </>
            ) : (question.type === "grammarMc" || question.type === "grammarFill") && grammarLesson ? (
              <>
                <p className="mt-1.5 text-[15px]">
                  Theo lý thuyết trên, đáp án đúng là{" "}
                  <span className="font-extrabold">{question.answer}</span>.{" "}
                  {grammarLesson.explanationVi}
                </p>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Công thức: {grammarLesson.formula}. Trùm vẫn còn {hpLeft} máu — đọc lại lý thuyết
                  rồi thử lại nhé.
                </p>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-[15px]">
                  Đáp án đúng: <span className="font-extrabold">{entry.word}</span> {entry.ipa} — {entry.meaning}.{" "}
                  <span className="text-[var(--dim)]">{entry.mnemonic}</span>
                </p>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  Ví dụ: “{entry.example}” ({entry.exampleVi})
                  {kind === "review" && session.hearts > 0
                    ? " Từ này sẽ quay lại ở cuối buổi ôn để Anh gặp lại."
                    : kind === "newMc"
                      ? " Quái vẫn còn 2 máu — đánh lại trắc nghiệm với dạng câu khác."
                      : kind === "newFree" && grammarLesson
                        ? ` Quái còn 1 máu. Lý thuyết cần nhớ: “${grammarLesson.titleVi}” — ${grammarLesson.formula}.`
                        : ""}
                </p>
              </>
            )}
            <div className="mt-2.5 flex items-center gap-3">
              <SpeakButton entry={entry} game={game} />
              <button
                type="button"
                onClick={continueAfterWrong}
                className="flex-1 rounded-2xl bg-[var(--accent)] px-5 py-3 font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--on-accent)]"
              >
                {session.hearts <= 0
                  ? "Xem kết quả trận"
                  : kind === "review"
                    ? "Câu tiếp theo"
                    : kind === "boss"
                      ? `Đánh lại máu ${session.bossStage + 1} của trùm`
                      : kind === "newMc"
                        ? "Đánh lại trắc nghiệm này"
                        : "Đánh lại tự luận này"}
              </button>
            </div>
          </div>
        )}
      </section>
      {(kind === "newMc" || kind === "newFree" || kind === "boss") && (
        <p className="text-center text-xs text-[var(--dim)]">
          {kind === "newMc"
            ? "Khối trắc nghiệm: đánh hết 10 quái, mỗi quái vỡ 1/2 máu. Xong mới chuyển sang tự luận với cả đàn quái bị thương."
            : kind === "newFree"
              ? "Khối tự luận: mỗi câu chỗ trống là dạng ngữ pháp của bài hôm nay phải tự điền (từ hôm nay chỉ là ngữ cảnh trong câu). Hạ hết đàn quái sẽ đến bài tổng hợp và trùm cuối ngữ pháp."
              : "Trùm cuối ngữ pháp 3 máu: trắc nghiệm → tự luận điền dạng ngữ pháp → sửa lỗi ngữ pháp. Hạ trùm nhận XP thưởng và 35% cơ hội rớt trứng."}{" "}
          Sai thì mất tim và combo về 0; đúng liên tiếp 3 câu trở lên kích hoạt COMBO.
        </p>
      )}
    </div>
  );
}

// ---------- learn pass: study all 10 new words before any battle ----------
function LearnPanel({
  game,
  update,
  trigger,
  grammarLesson,
  grammarRound,
}: {
  game: GameState;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
  grammarLesson: GrammarLesson | null;
  grammarRound: number;
}) {
  const session = game.session;
  const total = session.queue.length;
  const index = Math.min(session.learnIndex, Math.max(total - 1, 0));
  const word = session.queue[index] ?? "";
  const entry = entryOf(word);
  const seenCount = session.queue.filter((w) => session.learnSeen.includes(w)).length;
  const isLast = index >= total - 1;
  const returning = session.learnReturn === "battle";
  useEffect(() => {
    trigger("eggWobble");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word]);

  const markSeen = (g: GameState): GameState =>
    g.session.learnSeen.includes(word)
      ? g
      : { ...g, session: { ...g.session, learnSeen: [...g.session.learnSeen, word] } };

  const goTo = (nextIndex: number) =>
    update((g) => {
      const marked = markSeen(g);
      return {
        ...marked,
        session: {
          ...marked.session,
          learnIndex: Math.min(Math.max(nextIndex, 0), total - 1),
        },
      };
    });

  const finishLearn = () =>
    update((g) => {
      const marked = markSeen(g);
      // Mark every card seen only if Anh actually paged to the end; the
      // final button is the explicit "đã học xong 1 lượt" confirmation.
      const allSeen = Array.from(new Set([...marked.session.learnSeen, ...marked.session.queue]));
      if (returning) {
        return {
          ...marked,
          session: {
            ...marked.session,
            learnSeen: allSeen,
            phase: marked.session.hpStage === 1 ? "newFree" : "newMc",
            learnReturn: null,
          },
        };
      }
      // No standalone grammar card before battle anymore: theory lives in
      // the tự luận questions and the final synthesis + boss.
      return {
        ...marked,
        session: {
          ...marked.session,
          learnSeen: allSeen,
          phase: "newMc",
          index: 0,
          attempt: 0,
          hpStage: 0,
          learnReturn: null,
        },
      };
    });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-sm font-bold">
        <span className="inline-flex items-center gap-1.5">
          <BookIcon /> Học 1 lượt trước khi chiến đấu
        </span>
        <span className="text-[var(--dim)]">
          Thẻ {index + 1}/{total} · đã xem {seenCount}/{total}
        </span>
      </div>
      <ProgressBar value={index + 1} max={total} label="Tiến độ lượt học" />
      {returning && (
        <p role="status" className="rounded-2xl bg-[var(--surface-2)] px-4 py-2.5 text-sm font-semibold">
          Đang xem lại bài học — trận đấu vẫn giữ nguyên (quái {session.index + 1}/{total}, còn{" "}
          {session.hearts} tim, đang ở khối {session.hpStage === 1 ? "tự luận" : "trắc nghiệm"}).
        </p>
      )}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Danh sách 10 từ hôm nay">
        {session.queue.map((w, i) => {
          const seen = session.learnSeen.includes(w);
          return (
            <button
              key={w}
              type="button"
              aria-label={`Xem thẻ từ ${w}${seen ? " (đã xem)" : ""}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => goTo(i)}
              className={`rounded-full px-3 py-1.5 text-sm font-bold ${
                i === index
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : seen
                    ? "bg-[var(--mint)] text-white"
                    : "bg-[var(--surface-2)]"
              }`}
            >
              {seen && i !== index ? "✓ " : ""}
              {w}
            </button>
          );
        })}
      </div>
      <WordCard entry={entry} game={game} />
      {grammarLesson && (
        <p className="rounded-2xl bg-[var(--surface-2)] px-4 py-3 text-sm font-medium">
          <span className="font-extrabold">
            Ngữ pháp hôm nay sẽ lồng trong phần tự luận (bài {grammarLesson.index + 1}/{GRAMMAR_TOTAL} ·{" "}
            {grammarLesson.level} · {ROUND_LABELS[grammarRound - 1]}):{" "}
          </span>
          {grammarNoteForWord(entry.pos, entry.word, grammarLesson)}
        </p>
      )}
      <div className="flex gap-2.5">
        <button
          type="button"
          disabled={index === 0}
          aria-label="Thẻ từ trước"
          onClick={() => goTo(index - 1)}
          className="shrink-0 rounded-2xl bg-[var(--surface)] px-5 py-3.5 font-bold shadow-sm disabled:opacity-40"
        >
          ← Trước
        </button>
        {!isLast ? (
          <button
            type="button"
            aria-label={`Đã nhớ từ ${entry.word}, sang thẻ tiếp theo`}
            onClick={() => goTo(index + 1)}
            className="flex-1 rounded-2xl bg-[var(--accent)] px-5 py-3.5 font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--on-accent)] shadow"
          >
            Đã nhớ · Từ tiếp theo →
          </button>
        ) : (
          <button
            type="button"
            aria-label={
              returning
                ? "Học xong, quay lại chiến đấu"
                : "Học xong 10 từ, vào khối trắc nghiệm"
            }
            onClick={finishLearn}
            className="flex-1 rounded-2xl bg-[var(--coral)] px-5 py-3.5 font-[family-name:var(--font-display)] text-lg font-extrabold text-white shadow"
          >
            {returning ? "Quay lại chiến đấu" : "Vào khối trắc nghiệm →"}
          </button>
        )}
      </div>
      {returning && !isLast && (
        <button
          type="button"
          aria-label="Quay lại chiến đấu ngay"
          onClick={() =>
            update((g) => ({
              ...g,
              session: {
                ...g.session,
                phase: g.session.hpStage === 1 ? "newFree" : "newMc",
                learnReturn: null,
              },
            }))
          }
          className="w-full rounded-2xl bg-[var(--coral)] px-5 py-3 font-[family-name:var(--font-display)] text-lg font-extrabold text-white shadow"
        >
          <SwordIcon /> Quay lại chiến đấu
        </button>
      )}
      <button
        type="button"
        aria-label="Thoát về trang chủ, tiến độ học được lưu"
        onClick={() =>
          update((g) => ({ ...g, session: { ...g.session, phase: "home", learnReturn: null } }))
        }
        className="w-full rounded-2xl bg-[var(--surface)] px-5 py-3 font-bold shadow-sm"
      >
        Để sau, về trang chủ (tiến độ học đã lưu)
      </button>
      <p className="text-center text-xs text-[var(--dim)]">
        Học hết 10 thẻ mới mở chiến đấu: trắc nghiệm hết 10 quái trước, rồi tự luận với cả đàn quái bị
        thương (mỗi câu lồng lý thuyết ngữ pháp), cuối cùng là bài tổng hợp và trùm cuối ngữ pháp.
      </p>
    </div>
  );
}

// ---------- transition banner: trắc nghiệm xong -> tự luận ----------
function TransitionPanel({
  game,
  update,
  trigger,
}: {
  game: GameState;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
}) {
  const session = game.session;
  useEffect(() => {
    trigger("phaseShift");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="space-y-3">
      <section className="pop-in glass-panel rounded-3xl p-6 text-center" aria-label="Chuyển sang tự luận">
        <p className="text-5xl" aria-hidden="true">⚔️</p>
        <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-extrabold">
          Hết trắc nghiệm — chuyển sang tự luận!
        </h2>
        <p className="mt-2 text-[15px] text-[var(--dim)]">
          Cả {session.queue.length} quái đã vỡ 1/2 máu và đang quay lại với băng bó, vết nứt và mồ hôi.
          Mỗi câu tự luận chỗ trống là dạng ngữ pháp hôm nay phải tự điền — đọc đoạn giải thích lý thuyết trong thẻ câu hỏi, tìm
          dấu hiệu được tô sáng trong câu, rồi gõ đúng dạng của từ.
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {session.queue.map((w) => (
            <span key={w} className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-extrabold">
              {w} ♥<span className="opacity-35">♥</span>
            </span>
          ))}
        </div>
        <p className="mt-3 text-sm font-bold">
          Còn {session.hearts} tim · +{session.sessionXp} XP
          {session.combo >= 3 ? ` · COMBO x${session.combo}` : ""}
        </p>
      </section>
      <button
        type="button"
        aria-label="Vào khối tự luận với đàn quái bị thương"
        onClick={() =>
          update((g) => ({
            ...g,
            session: { ...g.session, phase: "newFree", index: 0, attempt: 0, hpStage: 1 },
          }))
        }
        className="flex w-full items-center justify-center gap-2 rounded-3xl bg-[var(--coral)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-white shadow-lg"
      >
        <SwordIcon /> Vào tự luận — hạ gục cả đàn!
      </button>
      <button
        type="button"
        aria-label="Thoát về trang chủ, tiến độ được lưu"
        onClick={() => update((g) => ({ ...g, session: { ...g.session, phase: "home" } }))}
        className="w-full rounded-2xl bg-[var(--surface)] px-5 py-3 font-bold shadow-sm"
      >
        Để sau, về trang chủ (tiến độ đã lưu)
      </button>
    </div>
  );
}

// ---------- bài tổng hợp ngữ pháp (cuối buổi) -> trùm cuối ----------
function GrammarPanel({
  game,
  update,
  trigger,
  grammarLesson,
  grammarRound,
  previousLessons,
}: {
  game: GameState;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
  grammarLesson: GrammarLesson | null;
  grammarRound: number;
  previousLessons: GrammarLesson[];
}) {
  const session = game.session;
  const lesson = grammarLesson;
  useEffect(() => {
    trigger("bossRoar");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!lesson) {
    return (
      <section className="glass-panel rounded-3xl p-6 text-center" aria-live="polite">
        <p className="text-4xl" aria-hidden="true">📚</p>
        <p className="mt-2 font-semibold">Đang tải bài tổng hợp ngữ pháp…</p>
      </section>
    );
  }
  const todayEntries = session.queue
    .map((w) => {
      try {
        return entryOf(w);
      } catch {
        return null;
      }
    })
    .filter((e): e is WordEntry => e !== null);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-sm font-bold">
        <span className="inline-flex items-center gap-1.5">
          <BookIcon /> Bài tổng hợp ngữ pháp
        </span>
        <span className="text-[var(--dim)]">
          Bài {lesson.index + 1}/{GRAMMAR_TOTAL} · {lesson.level} · {ROUND_LABELS[grammarRound - 1]}
        </span>
      </div>
      <ProgressBar
        value={game.grammar.doneLessons.length}
        max={GRAMMAR_TOTAL}
        label={`Đã hạ trùm ${game.grammar.doneLessons.length}/${GRAMMAR_TOTAL} bài ngữ pháp A1–B2`}
      />
      <section className="pop-in glass-panel rounded-3xl p-5" aria-label="Bài tổng hợp ngữ pháp hôm nay">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-extrabold text-[var(--on-accent)]">
            {lesson.level}
          </span>
          <span className="rounded-full bg-[var(--amber)] px-3 py-1 text-xs font-extrabold text-[#4a2c00]">
            Học xong bài này là đấu trùm cuối
          </span>
        </div>
        <h2 className="mt-2.5 font-[family-name:var(--font-display)] text-3xl font-extrabold">
          {lesson.titleVi}
        </h2>
        <p className="text-sm font-semibold text-[var(--dim)]">{lesson.titleEn}</p>
        <div className="mt-3 overflow-hidden rounded-2xl border-2 border-[var(--border)]">
          <p className="bg-[var(--surface-2)] px-4 py-2 text-xs font-extrabold tracking-wide text-[var(--dim)]">
            BẢNG CÔNG THỨC TỔNG HỢP
          </p>
          <p className="px-4 py-3 font-[family-name:var(--font-display)] text-lg font-bold">
            {lesson.formula}
          </p>
          <p className="border-t border-[var(--border)] px-4 py-3 text-[15px] leading-relaxed">
            <span className="font-extrabold">Tóm tắt nhanh: </span>
            {lesson.explanationVi} Đoạn lý thuyết đầy đủ Anh đã đọc lồng trong từng câu tự luận —
            ở đây chỉ cần nhìn bảng công thức, ví dụ và mối nối với bài trước trước khi đấu trùm.
          </p>
        </div>
        <div className="mt-3 space-y-2">
          {lesson.examples.map((ex) => (
            <p key={ex.en} className="rounded-2xl bg-[var(--surface-2)] px-4 py-2.5 text-[15px]">
              <span className="font-bold">{ex.en}</span>
              <button
                type="button"
                aria-label={`Nghe câu ví dụ: ${ex.en}`}
                onClick={() => void speakSentence(ex.en, game.settings)}
                className="ml-2 inline-flex translate-y-1 items-center text-[var(--accent)]"
              >
                <VolumeIcon />
              </button>
              <br />
              <span className="text-[var(--dim)]">{ex.vi}</span>
            </p>
          ))}
        </div>
        <p className="mt-3 rounded-2xl border-2 border-dashed border-[var(--coral)] px-4 py-3 text-[15px]">
          <span className="font-extrabold text-[var(--coral)]">Lỗi người Việt hay mắc: </span>
          <span className="line-through opacity-70">{lesson.mistake.wrong}</span>
          <br />
          <span className="font-bold">Đúng: {lesson.mistake.right}</span>
          <br />
          <span className="text-sm text-[var(--dim)]">{lesson.mistake.noteVi}</span>
        </p>
        {previousLessons.length > 0 && (
          <div className="mt-3 rounded-2xl bg-[var(--surface-2)] px-4 py-3">
            <p className="text-sm font-extrabold">Nối với bài trước</p>
            {previousLessons.map((prev) => (
              <p key={prev.index} className="mt-1 text-sm">
                Bài {prev.index + 1} · {prev.titleVi}: <span className="font-semibold">{prev.formula}</span>
                {" — "}đặt cạnh bài hôm nay để thấy điểm khác nhau khi chọn cấu trúc.
              </p>
            ))}
          </div>
        )}
        <div className="mt-3">
          <p className="text-sm font-extrabold">Áp dụng với 10 từ hôm nay</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {session.queue.map((w) => (
              <span key={w} className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-extrabold">
                {w}
              </span>
            ))}
          </div>
          <div className="mt-2 space-y-1.5">
            {todayEntries.slice(0, 3).map((entry) => (
              <p key={entry.word} className="text-sm text-[var(--dim)]">
                <span className="font-bold text-[var(--text)]">“{entry.example}”</span> —{" "}
                {grammarNoteForWord(entry.pos, entry.word, lesson)}
              </p>
            ))}
          </div>
        </div>
      </section>
      <section className="glass-panel rounded-3xl p-4" aria-label="Trùm cuối ngữ pháp">
        <p className="font-[family-name:var(--font-display)] text-lg font-extrabold">
          👑 Trùm cuối ngữ pháp · 3 máu
        </p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Máu 1 trắc nghiệm ngữ pháp · máu 2 tự luận điền dạng ngữ pháp · máu 3 sửa lỗi ngữ pháp.
          Hạ trùm: +48 XP, 35% cơ hội rớt trứng, và bài ngữ pháp hôm nay mới được tính hoàn thành.
          {session.bossStage > 0
            ? ` Trùm đang còn ${3 - session.bossStage} máu — quay lại đánh tiếp!`
            : ""}
        </p>
      </section>
      <button
        type="button"
        aria-label="Đấu trùm cuối ngữ pháp 3 máu"
        onClick={() => {
          trigger("bossRoar");
          update((g) => ({
            ...g,
            session: { ...g.session, phase: "grammarBoss", attempt: 0 },
          }));
        }}
        className="flex w-full items-center justify-center gap-2 rounded-3xl bg-[var(--coral)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-white shadow-lg"
      >
        <SwordIcon /> Đấu trùm cuối ngữ pháp!
      </button>
      <button
        type="button"
        aria-label="Thoát về trang chủ, tiến độ được lưu"
        onClick={() => update((g) => ({ ...g, session: { ...g.session, phase: "home" } }))}
        className="w-full rounded-2xl bg-[var(--surface)] px-5 py-3 font-bold shadow-sm"
      >
        Để sau, về trang chủ (tiến độ đã lưu)
      </button>
    </div>
  );
}

// ---------- defeat / relearn ----------
function DefeatPanel({ game, update }: { game: GameState; update: (fn: (g: GameState) => GameState) => void }) {
  const session = game.session;
  const kind = session.phase === "reviewDefeat" ? "review" : "new";
  const restart = () =>
    update((g) => {
      const queue =
        kind === "review"
          ? g.session.reviewWords
          : g.session.newDay !== null
            ? wordsOfDayNames(g.session.newDay)
            : g.session.queue;
      return {
        ...g,
        session: {
          ...g.session,
          phase: kind === "review" ? "review" : "newLearn",
          queue,
          index: 0,
          hearts: 5,
          missed: [],
          sessionXp: 0,
          attempt: 0,
          battleId: Date.now(),
          lastDropRollKey: null,
          formatStats: emptyFormatStats(),
          requeued: [],
          bossIndex: queue.length - 1,
          hpStage: 0,
          combo: 0,
          bossStage: 0,
          bossWrong: 0,
          grammarBossDone: false,
          learnIndex: 0,
          learnSeen: [],
          learnReturn: null,
        },
      };
    });
  return (
    <div className="space-y-3">
      <section className="pop-in rounded-3xl bg-[var(--surface)] p-5 text-center shadow">
        <h2 className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-[var(--coral)]">
          {mainPet(game).name} hết máu!
        </h2>
        <p className="mt-2 text-[15px] text-[var(--dim)]">
          Pet đã mất cả 5 tim. Các từ làm sai:{" "}
          <span className="font-bold text-[var(--text)]">{session.missed.join(", ") || "—"}</span>.
          Học lại các từ này rồi đánh lại
          {kind === "new" ? " — phần từ mới sẽ học lại 1 lượt 10 từ trước khi chiến đấu" : ""}, hoặc
          bắt đầu lại ngay từ đầu với 5 tim mới.
        </p>
      </section>
      <button
        type="button"
        onClick={() =>
          update((g) => ({
            ...g,
            session: { ...g.session, phase: "relearn", relearnIndex: 0, relearnReturn: kind },
          }))
        }
        className="flex w-full items-center justify-center gap-2 rounded-3xl bg-[var(--accent)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-[var(--on-accent)] shadow-lg"
      >
        <BookIcon /> Học lại {session.missed.length} từ sai
      </button>
      <button
        type="button"
        onClick={restart}
        className="flex w-full items-center justify-center gap-2 rounded-3xl bg-[var(--coral)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-white shadow-lg"
      >
        <SwordIcon /> {kind === "new" ? "Học lại 1 lượt rồi đánh lại (5 tim mới)" : "Đánh lại từ đầu (5 tim mới)"}
      </button>
      <button
        type="button"
        aria-label="Về trang chủ, để mai đánh tiếp"
        onClick={() => update((g) => ({ ...g, session: { ...g.session, phase: "home" } }))}
        className="w-full rounded-2xl bg-[var(--surface)] px-5 py-3 font-bold shadow-sm"
      >
        Về trang chủ
      </button>
    </div>
  );
}

function RelearnPanel({ game, update }: { game: GameState; update: (fn: (g: GameState) => GameState) => void }) {
  const session = game.session;
  const word = session.missed[session.relearnIndex];
  if (!word) {
    return (
      <button
        type="button"
        onClick={() =>
          update((g) => ({
            ...g,
            session: {
              ...g.session,
              phase: g.session.relearnReturn === "review" ? "review" : "newLearn",
              queue:
                g.session.relearnReturn === "review"
                  ? g.session.reviewWords
                  : g.session.newDay !== null
                    ? wordsOfDayNames(g.session.newDay)
                    : g.session.queue,
              index: 0,
              hearts: 5,
              missed: [],
              sessionXp: 0,
              attempt: 0,
              battleId: Date.now(),
              lastDropRollKey: null,
              formatStats: emptyFormatStats(),
              requeued: [],
              bossIndex:
                (g.session.relearnReturn === "review"
                  ? g.session.reviewWords.length
                  : g.session.newDay !== null
                    ? wordsOfDayNames(g.session.newDay).length
                    : g.session.queue.length) - 1,
              hpStage: 0,
              learnIndex: 0,
              learnSeen: [],
              learnReturn: null,
            },
          }))
        }
        className="w-full rounded-3xl bg-[var(--coral)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-white shadow-lg"
      >
        Đánh lại từ đầu
      </button>
    );
  }
  const entry = entryOf(word);
  const isLast = session.relearnIndex >= session.missed.length - 1;
  return (
    <div className="space-y-3">
      <p className="text-sm font-bold">
        Học lại từ sai · {session.relearnIndex + 1}/{session.missed.length}
      </p>
      <WordCard entry={entry} game={game} />
      <button
        type="button"
        onClick={() =>
          update((g) => ({
            ...g,
            session: isLast
              ? {
                  ...g.session,
                  phase: g.session.relearnReturn === "review" ? "review" : "newLearn",
                  queue:
                    g.session.relearnReturn === "review"
                      ? g.session.reviewWords
                      : g.session.newDay !== null
                        ? wordsOfDayNames(g.session.newDay)
                        : g.session.queue,
                  index: 0,
                  hearts: 5,
                  missed: [],
                  sessionXp: 0,
                  attempt: 0,
                  battleId: Date.now(),
                  lastDropRollKey: null,
                  formatStats: emptyFormatStats(),
                  requeued: [],
                  bossIndex:
                    (g.session.relearnReturn === "review"
                      ? g.session.reviewWords.length
                      : g.session.newDay !== null
                        ? wordsOfDayNames(g.session.newDay).length
                        : g.session.queue.length) - 1,
                  hpStage: 0,
                  learnIndex: 0,
                  learnSeen: [],
                  learnReturn: null,
                }
              : { ...g.session, relearnIndex: g.session.relearnIndex + 1 },
          }))
        }
        className="w-full rounded-3xl bg-[var(--accent)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-[var(--on-accent)] shadow-lg"
      >
        {isLast ? "Đã nhớ — đánh lại từ đầu!" : "Từ tiếp theo"}
      </button>
    </div>
  );
}

// ---------- complete / death ----------
function CompletePanel({
  game,
  today,
  update,
  trigger,
  setToast,
  grammarLesson,
  grammarRound,
  onHatch,
}: {
  game: GameState;
  today: string;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
  setToast: (s: string) => void;
  grammarLesson: GrammarLesson | null;
  grammarRound: number;
  onHatch: (pet: PetState, joinedParty: boolean) => void;
}) {
  return (
    <div className="space-y-3">
      <section className="pop-in rounded-3xl bg-[var(--surface)] p-5 text-center shadow">
        <h2 className="font-[family-name:var(--font-display)] text-3xl font-extrabold">
          Hoàn thành nhiệm vụ hôm nay!
        </h2>
        <p className="mt-2 text-[15px] text-[var(--dim)]">
          Ôn luyện và từ mới đều xong. Cả đội {partyPets(game).length} pet đã nhận được một bữa ăn thưởng
          chung — cho ăn để cả đội cùng lớn, reset đồng hồ đói
          {game.incubatingEggId ? " và làm trứng đang ấp nở ngay" : ""}.
        </p>
        <p className="mt-3 font-[family-name:var(--font-display)] text-lg font-bold">
          Đã học {game.learned.length}/{TOTAL_WORDS.toLocaleString("vi-VN")} từ · {game.totalXp} XP
        </p>
        <p className="mt-1.5 text-sm font-semibold text-[var(--dim)]">
          Buổi cuối — trắc nghiệm: {game.session.formatStats.mc.correct}/{game.session.formatStats.mc.seen} đúng
          · tự luận: {game.session.formatStats.free.correct}/{game.session.formatStats.free.seen} đúng
        </p>
        {grammarLesson && (
          <p className="mt-2.5 rounded-2xl bg-[var(--surface-2)] px-4 py-3 text-sm font-semibold">
            Ngữ pháp hôm nay: bài {grammarLesson.index + 1}/{GRAMMAR_TOTAL} · {grammarLesson.level} ·{" "}
            {grammarLesson.titleVi} ({ROUND_LABELS[grammarRound - 1]}) —{" "}
            {game.session.grammarBossDone
              ? game.session.grammarCorrect === true
                ? "trùm cuối đã bị hạ mà không sai câu nào!"
                : "trùm cuối ngữ pháp đã bị hạ!"
              : "đã hoàn thành."}{" "}
            Đã hạ trùm {game.grammar.doneLessons.length}/{GRAMMAR_TOTAL} bài
            {game.grammar.seen > 0
              ? `, hạ trùm không sai ${game.grammar.correct}/${game.grammar.seen} lần`
              : ""}
            .
          </p>
        )}
      </section>
      {game.pendingMeal ? (
        <button
          type="button"
          onClick={() => feedPet(game, today, update, trigger, setToast, onHatch)}
          className="w-full rounded-3xl bg-[var(--amber)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-[#4a2c00] shadow-lg"
        >
          Cho cả đội ăn ngay
        </button>
      ) : (
        <button
          type="button"
          onClick={() => update((g) => ({ ...g, session: { ...g.session, phase: "home" } }))}
          className="w-full rounded-3xl bg-[var(--accent)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-[var(--on-accent)] shadow-lg"
        >
          Về trang chủ
        </button>
      )}
    </div>
  );
}

function DeathPanel({ game, onNewEgg }: { game: GameState; onNewEgg: () => void }) {
  const deadParty = partyPets(game);
  return (
    <div className="space-y-3">
      <section className="pop-in rounded-3xl bg-[var(--surface)] p-5 text-center shadow">
        <h2 className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-[var(--coral)]">
          Cả đội đã chết vì đói…
        </h2>
        <p className="mt-2 text-[15px] text-[var(--dim)]">
          {deadParty.map((member) => member.name).join(", ")} quá 4 ngày không được cho ăn chung. Đừng
          buồn: tiến độ {game.learned.length} từ vựng, {game.totalXp} XP, album, {game.eggs.length} trứng
          trong tổ và {boxPets(game).length} pet trong hộp vẫn còn nguyên. Nhận một quả trứng khởi đầu mới
          và nuôi lại nhé.
        </p>
      </section>
      <button
        type="button"
        onClick={onNewEgg}
        className="w-full rounded-3xl bg-[var(--accent)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-[var(--on-accent)] shadow-lg"
      >
        Nhận trứng khởi đầu mới (đời {mainPet(game).generation + 1})
      </button>
    </div>
  );
}

// ---------- party + egg nest ----------
function PartyPanel({
  game,
  today,
  update,
  trigger,
  setToast,
}: {
  game: GameState;
  today: string;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
  setToast: (s: string) => void;
}) {
  const party = partyPets(game);
  const box = boxPets(game);
  const main = mainPet(game);
  const [swapCandidateId, setSwapCandidateId] = useState<string | null>(null);
  const incubating = game.eggs.find((egg) => egg.id === game.incubatingEggId) ?? null;

  const setMain = (petId: string) =>
    update((g) => ({ ...g, mainPetId: petId }));
  const moveToBox = (petId: string) =>
    update((g) => ({
      ...g,
      pets: g.pets.map((member) =>
        member.id === petId ? { ...member, location: "box" as const } : member,
      ),
    }));
  const moveToParty = (petId: string) =>
    update((g) => ({
      ...g,
      pets: g.pets.map((member) =>
        member.id === petId ? { ...member, location: "party" as const } : member,
      ),
    }));
  const swapWithParty = (boxPetId: string, partyPetId: string) => {
    update((g) => ({
      ...g,
      pets: g.pets.map((member) =>
        member.id === boxPetId
          ? { ...member, location: "party" as const }
          : member.id === partyPetId
            ? { ...member, location: "box" as const }
            : member,
      ),
      mainPetId: g.mainPetId === partyPetId ? boxPetId : g.mainPetId,
    }));
    setSwapCandidateId(null);
    setToast("Đã đổi pet vào đội. Pet trong hộp nghỉ ngơi an toàn, không đói.");
  };
  const renamePet = (petId: string, name: string) => {
    const trimmed = name.trim().slice(0, 24);
    if (!trimmed) return;
    update((g) => ({
      ...g,
      pets: g.pets.map((member) =>
        member.id === petId ? { ...member, name: trimmed } : member,
      ),
    }));
    setToast(`Pet giờ tên là ${trimmed}.`);
  };

  const petCard = (member: PetState) => {
    const species = speciesById(member.speciesId);
    const isMain = member.id === main.id;
    const inParty = member.location === "party";
    return (
      <article
        key={member.id}
        className={`glass-panel rounded-3xl p-3.5 ${isMain ? "ring-[3px] ring-[var(--amber)]" : ""}`}
        aria-label={`${member.name}, ${species.name}, ${inParty ? "trong đội" : "trong hộp"}${isMain ? ", pet chính" : ""}`}
      >
        <div className="flex items-center gap-3">
          <div className="h-20 w-20 shrink-0">
            <PetPortrait speciesId={member.speciesId} stage={member.stage} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="flex flex-wrap items-center gap-1.5 font-[family-name:var(--font-display)] text-lg leading-tight font-extrabold">
              {member.name}
              {isMain && (
                <span className="rounded-full bg-[var(--amber)] px-2 py-0.5 text-[10px] font-extrabold text-[#4a2c00]">
                  ★ Pet chính
                </span>
              )}
              <RarityBadge speciesId={member.speciesId} />
            </h3>
            <p className="text-sm font-semibold text-[var(--dim)]">
              {species.name} · {STAGE_NAMES[member.stage]} · đã ăn {member.meals} bữa · {member.xp} XP
            </p>
            <p className="text-xs text-[var(--dim)]">
              {inParty
                ? isMain
                  ? "Đứng đầu trận đấu; đồng đội đứng cạnh hỗ trợ."
                  : "Đồng hành cạnh pet chính, cùng ăn cùng lớn."
                : "Đang nghỉ trong hộp — an toàn, không đói, không nhận XP."}
            </p>
          </div>
        </div>
        <form
          className="mt-2.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const input = e.currentTarget.elements.namedItem(
              `name-${member.id}`,
            ) as HTMLInputElement | null;
            if (input) renamePet(member.id, input.value);
          }}
        >
          <input
            name={`name-${member.id}`}
            aria-label={`Đổi tên cho ${member.name}`}
            defaultValue={member.name}
            maxLength={24}
            className="min-w-0 flex-1 rounded-xl border-2 border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm font-bold outline-none focus:border-[var(--accent)]"
          />
          <button type="submit" className="shrink-0 rounded-xl bg-[var(--surface-2)] px-3.5 py-2 text-sm font-bold">
            Đổi tên
          </button>
        </form>
        <div className="mt-2 flex flex-wrap gap-2">
          {inParty && !isMain && (
            <button
              type="button"
              onClick={() => {
                setMain(member.id);
                trigger("eggWobble");
                setToast(`${member.name} giờ là pet chính, đứng đầu trận đấu!`);
              }}
              aria-label={`Chọn ${member.name} làm pet chính`}
              className="flex-1 rounded-xl bg-[var(--amber)] px-3.5 py-2.5 text-sm font-extrabold text-[#4a2c00]"
            >
              ★ Chọn làm pet chính
            </button>
          )}
          {inParty && party.length > 1 && !isMain && (
            <button
              type="button"
              onClick={() => moveToBox(member.id)}
              aria-label={`Đưa ${member.name} vào hộp`}
              className="flex-1 rounded-xl bg-[var(--surface-2)] px-3.5 py-2.5 text-sm font-bold"
            >
              Đưa vào hộp
            </button>
          )}
          {!inParty && party.length < PARTY_MAX && (
            <button
              type="button"
              onClick={() => {
                moveToParty(member.id);
                setToast(`${member.name} đã vào đội, nuôi song song cùng ${main.name}!`);
              }}
              aria-label={`Đưa ${member.name} vào đội`}
              className="flex-1 rounded-xl bg-[var(--accent)] px-3.5 py-2.5 text-sm font-extrabold text-[var(--on-accent)]"
            >
              Đưa vào đội ({party.length}/{PARTY_MAX})
            </button>
          )}
          {!inParty && party.length >= PARTY_MAX && (
            <button
              type="button"
              onClick={() => setSwapCandidateId(swapCandidateId === member.id ? null : member.id)}
              aria-label={`Đổi ${member.name} vào đội, đội đã đủ ${PARTY_MAX} pet`}
              aria-expanded={swapCandidateId === member.id}
              className="flex-1 rounded-xl bg-[var(--accent)] px-3.5 py-2.5 text-sm font-extrabold text-[var(--on-accent)]"
            >
              Đổi vào đội (đội đã đủ {PARTY_MAX})
            </button>
          )}
        </div>
        {!inParty && swapCandidateId === member.id && (
          <div className="pop-in mt-2 rounded-2xl bg-[var(--surface-2)] p-3">
            <p className="text-sm font-semibold">
              Chọn pet trong đội để đổi chỗ với {member.name} (pet bị đổi sẽ vào hộp nghỉ):
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {party.map((memberInParty) => (
                <button
                  key={memberInParty.id}
                  type="button"
                  onClick={() => swapWithParty(member.id, memberInParty.id)}
                  aria-label={`Đổi ${member.name} với ${memberInParty.name}`}
                  className="rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold shadow-sm"
                >
                  Đổi với {memberInParty.name}
                  {memberInParty.id === main.id ? " (pet chính)" : ""}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSwapCandidateId(null)}
                className="rounded-xl bg-[var(--surface)] px-3.5 py-2.5 text-sm font-bold shadow-sm"
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-4">
      <section aria-label="Đội pet" className="space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
          Đội pet ({party.length}/{PARTY_MAX})
        </h2>
        <p className="text-sm text-[var(--dim)]">
          Cả đội ăn chung một bữa mỗi ngày, cùng nhận XP và cùng tiến hóa. Pet chính đứng đầu trận,
          đồng đội đứng cạnh và thỉnh thoảng nhảy hỗ trợ (chỉ là hiệu ứng, không đổi độ khó hay số tim).
          Quá 4 ngày không cho ăn, cả đội trong sân sẽ chết — trứng trong tổ và pet trong hộp vẫn an toàn.
        </p>
        {party.map(petCard)}
      </section>

      <section aria-label="Tổ trứng" className="space-y-3">
        <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-xl font-extrabold">
          <EggIcon /> Tổ trứng ({game.eggs.length})
        </h2>
        <div className="glass-panel rounded-3xl p-4 text-sm leading-relaxed">
          <p>
            <span className="font-extrabold">Cách rớt trứng:</span> hạ quái thường{" "}
            {Math.round(EGG_DROP_RATE_NORMAL * 100)}%, hạ Boss {Math.round(EGG_DROP_RATE_BOSS * 100)}%,
            và bảo hiểm chắc chắn rớt ở quái thứ {EGG_PITY_LIMIT} liên tiếp không rớt. Loài trong trứng
            bốc theo độ hiếm Thường 55% · Hiếm 32% · Sử thi 10% · Huyền thoại 3%.
          </p>
          <p className="mt-1.5">
            <span className="font-extrabold">Bảo hiểm hiện tại:</span> {game.pityCounter}/{EGG_PITY_LIMIT}{" "}
            quái chưa rớt trứng
            {game.pityCounter >= EGG_PITY_LIMIT - 5
              ? ` — còn ${EGG_PITY_LIMIT - game.pityCounter} quái nữa là chắc chắn rớt!`
              : "."}
          </p>
          <div className="mt-2">
            <ProgressBar value={game.pityCounter} max={EGG_PITY_LIMIT} label="Tiến độ bảo hiểm rớt trứng" />
          </div>
          <p className="mt-1.5 text-[var(--dim)]">
            Chọn 1 trứng để ấp: trứng nở ngay sau bữa ăn tiếp theo của đội (hoàn thành buổi học rồi cho
            ăn). Pet mới vào đội nếu còn chỗ, đầy đội thì vào hộp. Trùng loài vẫn nuôi riêng từng bé được.
          </p>
        </div>
        {incubating && (
          <p role="status" className="rounded-3xl bg-[var(--surface-2)] px-4 py-3 text-center font-semibold">
            Đang ấp 1 trứng —{" "}
            {game.pendingMeal
              ? "cho cả đội ăn bữa thưởng là trứng nở ngay!"
              : game.lastFedDate === today
                ? "hôm nay đội đã ăn rồi. Hoàn thành buổi học ngày mai và cho ăn để trứng nở."
                : "hoàn thành buổi học hôm nay và cho cả đội ăn để trứng nở."}
          </p>
        )}
        {game.eggs.length === 0 && (
          <p className="rounded-3xl bg-[var(--surface)] p-5 text-center text-[var(--dim)] shadow">
            Tổ đang trống. Đánh quái thi thoảng sẽ rớt trứng — Boss rớt nhiều hơn, và quái thứ{" "}
            {EGG_PITY_LIMIT} không rớt thì chắc chắn có trứng bảo hiểm.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          {game.eggs.map((egg) => {
            const species = speciesById(egg.speciesId);
            const known = game.discoveredSpecies.includes(egg.speciesId);
            const isIncubating = egg.id === game.incubatingEggId;
            const meta = RARITY_META[species.rarity];
            return (
              <article
                key={egg.id}
                aria-label={`Trứng ${known ? species.name : "loài bí ẩn"}, ${meta.label}${isIncubating ? ", đang ấp" : ""}`}
                className={`glass-panel flex flex-col items-center rounded-3xl px-3 pt-3 pb-3 text-center ${isIncubating ? "ring-[3px] ring-[var(--amber)]" : ""}`}
                style={{ ["--egg-glow" as string]: meta.color }}
              >
                <div className={`h-24 w-24 ${isIncubating ? "egg-glow" : ""}`}>
                  <PetPortrait speciesId={egg.speciesId} stage={0} />
                </div>
                <p className="mt-1 font-[family-name:var(--font-display)] leading-tight font-extrabold">
                  {known ? `Trứng ${species.name}` : "Trứng loài bí ẩn"}
                </p>
                <p className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                  <RarityBadge speciesId={egg.speciesId} />
                  <span className="text-[11px] font-semibold text-[var(--dim)]">
                    {egg.source === "boss"
                      ? "Boss rớt"
                      : egg.source === "pity"
                        ? "Trứng bảo hiểm"
                        : "Quái rớt"}{" "}
                    · {egg.droppedDate}
                  </span>
                </p>
                {!known && (
                  <p className="mt-1 text-xs text-[var(--dim)]">Ấp nở để biết là loài nào!</p>
                )}
                {isIncubating ? (
                  <>
                    <p className="mt-2 text-sm font-extrabold text-[var(--accent)]">Đang ấp…</p>
                    <button
                      type="button"
                      onClick={() => update((g) => ({ ...g, incubatingEggId: null }))}
                      aria-label="Hủy ấp trứng này"
                      className="mt-1.5 w-full rounded-xl bg-[var(--surface-2)] px-3 py-2.5 text-sm font-bold"
                    >
                      Hủy ấp
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      update((g) => ({ ...g, incubatingEggId: egg.id }));
                      trigger("eggWobble");
                      setToast(
                        game.pendingMeal
                          ? "Đã đặt trứng vào ổ ấp — cho cả đội ăn là nở ngay!"
                          : game.lastFedDate === today
                            ? "Đã đặt trứng vào ổ ấp — hoàn thành buổi học ngày mai và cho ăn để nở."
                            : "Đã đặt trứng vào ổ ấp — hoàn thành buổi học hôm nay và cho cả đội ăn để nở.",
                      );
                    }}
                    aria-label={`Ấp trứng ${known ? species.name : "loài bí ẩn"} ${meta.label}`}
                    className="mt-2 w-full rounded-xl bg-[var(--accent)] px-3 py-2.5 text-sm font-extrabold text-[var(--on-accent)]"
                  >
                    {incubating ? "Đổi sang ấp trứng này" : "Ấp trứng này"}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section aria-label="Hộp pet" className="space-y-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
          Hộp pet ({box.length})
        </h2>
        {box.length === 0 ? (
          <p className="rounded-3xl bg-[var(--surface)] p-5 text-center text-[var(--dim)] shadow">
            Hộp đang trống. Pet nở ra khi đội đã đủ {PARTY_MAX} sẽ vào đây, và Anh đổi vào đội bất cứ lúc nào.
          </p>
        ) : (
          box.map(petCard)
        )}
      </section>
    </div>
  );
}

// ---------- pet album ----------
function AlbumPanel({ game }: { game: GameState }) {
  const main = mainPet(game);
  const [selectedId, setSelectedId] = useState(main.speciesId);
  const selected = speciesById(selectedId);
  const selectedDiscovered = game.discoveredSpecies.includes(selected.id);
  const selectedOwned = game.pets.filter((member) => member.speciesId === selected.id);
  const selectedEggs = game.eggs.filter((egg) => egg.speciesId === selected.id).length;
  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold whitespace-nowrap">
          Album pet ({game.discoveredSpecies.length}/20)
        </h2>
        <span className="text-xs font-semibold text-[var(--dim)]">Mỗi trứng bốc ngẫu nhiên 1 loài</span>
      </div>
      <p className="text-sm text-[var(--dim)]">
        Tỷ lệ bốc trứng: Thường 55% · Hiếm 32% · Sử thi 10% · Huyền thoại 3%. Loài chỉ khác nhau về ngoại hình,
        không ảnh hưởng sức mạnh. Đánh quái rớt trứng (thường {Math.round(EGG_DROP_RATE_NORMAL * 100)}% · Boss{" "}
        {Math.round(EGG_DROP_RATE_BOSS * 100)}% · bảo hiểm quái thứ {EGG_PITY_LIMIT}) để nuôi thêm pet song
        song — trùng loài vẫn nuôi riêng từng bé, album tính theo loài.
      </p>
      <div className="grid grid-cols-4 gap-2.5" role="list" aria-label="20 loài pet">
        {SPECIES.map((species) => {
          const discovered = game.discoveredSpecies.includes(species.id);
          const owned = game.pets.filter((member) => member.speciesId === species.id);
          const eggCount = game.eggs.filter((egg) => egg.speciesId === species.id).length;
          const isMainSpecies = main.speciesId === species.id && main.alive;
          const isCurrent = owned.length > 0;
          return (
            <button
              key={species.id}
              type="button"
              role="listitem"
              aria-label={
                discovered
                  ? `${species.name}, ${RARITY_META[species.rarity].label}${isMainSpecies ? ", loài của pet chính" : ""}${owned.length > 0 ? `, đang nuôi ${owned.length} bé` : ""}${eggCount > 0 ? `, có ${eggCount} trứng trong tổ` : ""}`
                  : eggCount > 0
                    ? `Loài chưa gặp, đang có ${eggCount} trứng bí ẩn trong tổ`
                    : "Loài chưa gặp"
              }
              aria-pressed={selectedId === species.id}
              onClick={() => setSelectedId(species.id)}
              style={
                discovered
                  ? {
                      outline: `2px solid ${RARITY_META[species.rarity].color}`,
                      outlineOffset: -2,
                      boxShadow:
                        species.rarity === "legendary"
                          ? "0 0 18px rgba(255,179,64,0.55)"
                          : species.rarity === "epic"
                            ? "0 0 14px rgba(139,108,240,0.5)"
                            : undefined,
                    }
                  : undefined
              }
              className={`glass-panel relative flex flex-col items-center rounded-3xl px-1.5 pt-2 pb-2 ${
                isCurrent ? "ring-[3px] ring-[var(--amber)]" : selectedId === species.id ? "ring-2 ring-[var(--accent)]" : ""
              }`}
            >
              {(isMainSpecies || owned.length > 0 || eggCount > 0) && (
                <span className="absolute top-1.5 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[var(--amber)] px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-[#4a2c00]">
                  {isMainSpecies
                    ? "★ Pet chính"
                    : owned.length > 0
                      ? `Đang nuôi ×${owned.length}`
                      : `Trứng ×${eggCount}`}
                </span>
              )}
              <span className="block aspect-square w-full">
                <PetPortrait speciesId={species.id} stage={3} silhouette={!discovered} />
              </span>
              <span className="mt-0.5 flex min-h-8 w-full items-center justify-center text-center text-xs leading-tight font-extrabold">
                {discovered ? species.name : "???"}
              </span>
              {discovered ? (
                <span className="flex flex-wrap items-center justify-center gap-1">
                  <RarityBadge speciesId={species.id} />
                  {owned.length > 0 && (
                    <span className="inline-flex rounded-full bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap">
                      ×{owned.length} bé
                    </span>
                  )}
                  {eggCount > 0 && (
                    <span className="inline-flex rounded-full bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap">
                      Trứng ×{eggCount}
                    </span>
                  )}
                </span>
              ) : eggCount > 0 ? (
                <span className="inline-flex rounded-full bg-[var(--amber)] px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-[#4a2c00]">
                  Có trứng ×{eggCount}
                </span>
              ) : (
                <span className="inline-flex rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap text-[var(--dim)]">
                  Chưa gặp
                </span>
              )}
            </button>
          );
        })}
      </div>
      <section className="pop-in glass-panel rounded-3xl p-4" aria-label="Chi tiết loài đang chọn">
        {selectedDiscovered ? (
          <div className="flex items-center gap-4">
            <div className="h-28 w-28 shrink-0">
              <PetPortrait speciesId={selected.id} stage={selectedOwned[0]?.stage ?? 4} />
            </div>
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 font-[family-name:var(--font-display)] text-xl font-extrabold">
                {selected.name}
                <RarityBadge speciesId={selected.id} />
              </h3>
              <p className="text-sm font-semibold text-[var(--dim)]">Hệ {selected.element}</p>
              <p className="mt-1 text-[15px]">{selected.trait}</p>
              {selectedOwned.map((member) => (
                <p key={member.id} className="mt-1 text-sm font-bold text-[var(--accent)]">
                  {member.id === main.id ? "★ " : ""}
                  {member.name} · {STAGE_NAMES[member.stage]} · {member.meals} bữa · {member.xp} XP ·{" "}
                  {member.location === "party" ? "trong đội" : "trong hộp"}
                </p>
              ))}
              {selectedEggs > 0 && (
                <p className="mt-1 text-sm font-bold">
                  Đang có {selectedEggs} trứng loài này trong tổ — vào Đội pet để ấp.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-center text-[15px] text-[var(--dim)]">
            Loài này vẫn còn là bí ẩn. Đánh quái để rớt trứng nuôi song song, biết đâu trứng trong tổ
            chính là loài này — ấp nở mới biết chắc!
          </p>
        )}
      </section>
    </div>
  );
}

// ---------- collection ----------
function CollectionPanel({ game }: { game: GameState }) {
  const [query, setQuery] = useState("");
  const [learnedEntries, setLearnedEntries] = useState<WordEntry[]>(() =>
    game.learned.map((name) => wordByName(name)).filter((e): e is WordEntry => e !== undefined),
  );
  const learnedKey = game.learned.join(",");
  useEffect(() => {
    let alive = true;
    void loadWords(game.learned).then((entries) => {
      if (alive) setLearnedEntries(entries);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learnedKey]);
  const filtered = learnedEntries.filter(
    (w) =>
      w.word.toLowerCase().includes(query.toLowerCase()) ||
      w.meaning.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="space-y-3">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
        Từ đã học ({learnedEntries.length})
      </h2>
      <input
        aria-label="Tìm từ đã học"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Tìm theo từ hoặc nghĩa…"
        className="w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-medium outline-none focus:border-[var(--accent)]"
      />
      {learnedEntries.length === 0 && (
        <p className="rounded-3xl bg-[var(--surface)] p-5 text-center text-[var(--dim)] shadow">
          Chưa có từ nào. Hoàn thành phần quái từ mới đầu tiên để bắt đầu bộ sưu tập.
        </p>
      )}
      {filtered.map((entry) => {
        const stat = game.stats[entry.word];
        return (
          <article key={entry.word} className="glass-panel rounded-3xl p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="font-[family-name:var(--font-display)] text-2xl font-extrabold">{entry.word}</h3>
              <span className="text-sm text-[var(--dim)]">{entry.ipa}</span>
              <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-bold">
                Ngày {entry.day} · {entry.category === "it" ? "IT" : "Chung"}
              </span>
              <span className="ml-auto">
                <SpeakButton entry={entry} game={game} />
              </span>
            </div>
            <p className="mt-1 font-bold text-[var(--accent)]">{entry.meaning}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {entry.example} — {entry.exampleVi}
            </p>
            {stat && (
              <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">
                Đúng {stat.correct} · Sai {stat.wrong}
                {stat.wrong >= 2 ? " · sẽ xuất hiện nhiều hơn khi ôn" : ""}
              </p>
            )}
          </article>
        );
      })}
      {learnedEntries.length > 0 && filtered.length === 0 && (
        <p className="text-center text-[var(--dim)]">Không tìm thấy từ nào khớp “{query}”.</p>
      )}
    </div>
  );
}

// ---------- settings ----------
function SettingsPanel({
  game,
  today,
  update,
  onImportState,
  onResetLocal,
  setToast,
  trigger,
  onEggDrop,
}: {
  game: GameState;
  today: string;
  update: (fn: (g: GameState) => GameState) => void;
  onImportState: (imported: GameState) => { ok: boolean };
  onResetLocal: () => GameState;
  setToast: (s: string) => void;
  trigger: (t: ArenaEffect) => void;
  onEggDrop: (egg: EggItem) => void;
}) {
  const main = mainPet(game);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [confirmStarve, setConfirmStarve] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [petName, setPetName] = useState(main.name);
  const [exportText, setExportText] = useState("");
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState("");
  const [pendingImport, setPendingImport] = useState<{
    state: GameState;
    savedAt: string | null;
  } | null>(null);

  useEffect(() => {
    const load = () => setVoices(englishVoices());
    load();
    if ("speechSynthesis" in window) {
      window.speechSynthesis.addEventListener("voiceschanged", load);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
    }
  }, []);

  const downloadBackup = () => {
    try {
      const blob = new Blob([serializeBackup(game)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `pet-tu-vung-sao-luu-${today}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setToast("Đã tải file sao lưu tiến độ. Giữ file này để khôi phục khi đổi máy.");
    } catch {
      setExportText(serializeBackup(game));
      setImportError("Không tải file được trên trình duyệt này — Anh sao chép đoạn JSON bên dưới thay thế nhé.");
    }
  };

  const copyBackup = async () => {
    const text = serializeBackup(game);
    try {
      await navigator.clipboard.writeText(text);
      setExportText("");
      setToast("Đã sao chép bản sao lưu JSON. Dán vào nơi an toàn để khôi phục sau.");
    } catch {
      setExportText(text);
      setToast("Trình duyệt chặn sao chép tự động — Anh bấm giữ để sao chép đoạn JSON bên dưới nhé.");
    }
  };

  const checkImport = (text: string) => {
    const result = parseBackup(text, today);
    if (!result.ok) {
      setPendingImport(null);
      setImportError(result.message);
      return;
    }
    setImportError("");
    setPendingImport({ state: result.state, savedAt: result.savedAt });
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    const imported = pendingImport.state;
    const result = onImportState(imported);
    setPendingImport(null);
    setImportText("");
    setPetName(mainPet(imported).name);
    const species = speciesById(mainPet(imported).speciesId);
    setToast(
      result.ok
        ? `Đã khôi phục tiến độ: pet chính ${mainPet(imported).name} (${species.name}), đội ${partyPets(imported).length} pet, ${imported.eggs.length} trứng trong tổ, ${imported.learned.length} từ đã học, ${imported.totalXp} XP.`
        : "Đã nạp bản sao lưu nhưng chưa lưu được vào máy này — xem cảnh báo ở đầu trang.",
    );
  };

  return (
    <div className="space-y-4">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">Cài đặt</h2>

      <section className="glass-panel rounded-3xl p-4" aria-label="Dữ liệu lưu trên máy này">
        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">Dữ liệu lưu trên máy này</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Game không dùng máy chủ hay database. Đội pet, hộp pet, tổ trứng, bộ đếm bảo hiểm, album, XP, từ đã học, chuỗi ngày và cài đặt giọng đọc
          chỉ lưu trong bộ nhớ local của trình duyệt trên thiết bị này (khóa{" "}
          <code className="rounded bg-[var(--surface-2)] px-1 py-0.5 text-xs font-bold">{STORAGE_KEY}</code>).
          Xóa dữ liệu trình duyệt, đổi máy hoặc đổi trình duyệt sẽ mất tiến độ nếu Anh chưa xuất sao lưu.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={downloadBackup}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 py-3 font-bold text-[var(--on-accent)]"
          >
            <DownloadIcon /> Tải file sao lưu
          </button>
          <button
            type="button"
            onClick={() => void copyBackup()}
            className="flex items-center justify-center gap-2 rounded-2xl bg-[var(--surface-2)] px-4 py-3 font-bold"
          >
            <CopyIcon /> Sao chép JSON
          </button>
        </div>
        {exportText && (
          <div className="mt-3">
            <label htmlFor="export-json" className="block text-sm font-bold">
              Bản sao lưu JSON (sao chép và giữ ở nơi an toàn)
            </label>
            <textarea
              id="export-json"
              aria-label="Bản sao lưu JSON để sao chép"
              readOnly
              value={exportText}
              rows={5}
              onFocus={(e) => e.target.select()}
              className="mt-1 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3 font-mono text-xs outline-none"
            />
          </div>
        )}
        <div className="mt-4 border-t border-[var(--border)] pt-3.5">
          <label htmlFor="import-file" className="block text-sm font-bold">
            Khôi phục từ file sao lưu
          </label>
          <input
            id="import-file"
            aria-label="Chọn file sao lưu JSON để khôi phục"
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              void file
                .text()
                .then((text) => checkImport(text))
                .catch(() => setImportError("Không đọc được file đã chọn. Anh thử lại hoặc dán JSON bên dưới."));
            }}
            className="mt-1.5 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3 text-sm font-medium"
          />
          <label htmlFor="import-json" className="mt-3 block text-sm font-bold">
            Hoặc dán JSON sao lưu vào đây
          </label>
          <textarea
            id="import-json"
            aria-label="Dán JSON sao lưu để khôi phục"
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={4}
            placeholder='{"app":"wordquest-pet",…}'
            className="mt-1 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3 font-mono text-xs outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={() => checkImport(importText)}
            disabled={!importText.trim()}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface-2)] px-4 py-3 font-bold disabled:opacity-40"
          >
            <UploadIcon /> Kiểm tra bản sao lưu đã dán
          </button>
          {importError && (
            <p role="alert" className="pop-in mt-2.5 rounded-2xl bg-[var(--coral)] px-3.5 py-2.5 text-sm font-semibold text-white">
              {importError}
            </p>
          )}
          {pendingImport && (
            <div className="pop-in mt-2.5 rounded-2xl bg-[var(--surface-2)] p-3.5">
              <p className="text-sm font-semibold">
                Bản sao lưu hợp lệ: pet chính {mainPet(pendingImport.state).name} (
                {speciesById(mainPet(pendingImport.state).speciesId).name}), đội{" "}
                {partyPets(pendingImport.state).length} pet, {pendingImport.state.eggs.length} trứng
                trong tổ,{" "}
                {pendingImport.state.learned.length} từ đã học, {pendingImport.state.totalXp} XP, chuỗi{" "}
                {pendingImport.state.streak} ngày
                {pendingImport.savedAt
                  ? `, lưu lúc ${new Date(pendingImport.savedAt).toLocaleString("vi-VN")}`
                  : ""}
                . Khôi phục sẽ ghi đè tiến độ hiện tại trên máy này.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={confirmImport}
                  className="flex-1 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-bold text-[var(--on-accent)]"
                >
                  Ghi đè và khôi phục
                </button>
                <button
                  type="button"
                  onClick={() => setPendingImport(null)}
                  className="flex-1 rounded-xl bg-[var(--surface)] px-4 py-2.5 font-bold"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="glass-panel rounded-3xl p-4" aria-label="Âm thanh hiệu ứng">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">Âm thanh hiệu ứng</h3>
            <p className="text-sm text-[var(--dim)]">
              Tiếng chém, trúng đòn, quái gào và fanfare khi hạ quái/trùm.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={!game.settings.sfxMuted}
            aria-label={game.settings.sfxMuted ? "Bật âm thanh hiệu ứng" : "Tắt âm thanh hiệu ứng"}
            onClick={() => {
              const muted = !game.settings.sfxMuted;
              setSfxMuted(muted);
              update((g) => ({ ...g, settings: { ...g.settings, sfxMuted: muted } }));
              if (!muted) playSfx("fanfare");
            }}
            className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-extrabold ${
              game.settings.sfxMuted
                ? "bg-[var(--surface-2)] text-[var(--dim)]"
                : "bg-[var(--mint)] text-white"
            }`}
          >
            {game.settings.sfxMuted ? "Đang tắt" : "Đang bật"}
          </button>
        </div>
      </section>

      <section className="glass-panel rounded-3xl p-4" aria-label="Giọng đọc">
        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">Giọng đọc từ vựng</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Game ưu tiên <span className="font-bold text-[var(--text)]">bản ghi người thật</span> từ hai nguồn:
          từ điển phát âm và Wiktionary/Wikimedia Commons (giọng Mỹ trước). Chỉ khi một từ không có bản ghi ở
          cả hai nơi — thường là thuật ngữ IT mới như “flexbox” — game mới dùng giọng máy bên dưới, và nút Nghe
          sẽ ghi rõ nguồn. Câu ví dụ dài không có bản ghi nên vẫn do giọng máy đọc.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold whitespace-nowrap">Tốc độ:</span>
          {(
            [
              [0.75, "Chậm"],
              [0.92, "Tự nhiên"],
              [1.05, "Nhanh"],
            ] as Array<[number, string]>
          ).map(([rate, label]) => (
            <button
              key={label}
              type="button"
              aria-label={`Tốc độ đọc ${label}`}
              aria-pressed={Math.abs(game.settings.rate - rate) < 0.01}
              onClick={() => update((g) => ({ ...g, settings: { ...g.settings, rate } }))}
              className={`rounded-full px-4 py-2 text-sm font-bold whitespace-nowrap ${
                Math.abs(game.settings.rate - rate) < 0.01
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-2)]"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            aria-label="Nghe thử bản ghi người thật với từ deploy"
            onClick={() => void speakWord("deploy", game.settings)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-4 py-2 text-sm font-bold whitespace-nowrap"
          >
            <VolumeIcon /> Nghe thử “deploy”
          </button>
        </div>

        <p className="mt-4 text-sm font-bold">Giọng máy dự phòng (khi từ chưa có bản ghi)</p>
        <p className="mt-0.5 text-xs text-[var(--dim)]">
          Đã xếp hạng sẵn: giọng Natural/Neural/Online và Google US English lên đầu, giọng robot bị đẩy xuống.
          Bấm Nghe thử từng giọng rồi chọn giọng Anh ưng nhất.
        </p>
        <div className="mt-2 space-y-2" role="radiogroup" aria-label="Chọn giọng máy dự phòng">
          <div
            className={`flex items-center gap-2 rounded-2xl border-2 px-3.5 py-2.5 ${
              game.settings.voiceURI === null
                ? "border-[var(--accent)] bg-[var(--surface-2)]"
                : "border-[var(--border)] bg-[var(--surface-2)]"
            }`}
          >
            <button
              type="button"
              role="radio"
              aria-checked={game.settings.voiceURI === null}
              aria-label="Tự chọn giọng máy hay nhất"
              onClick={() => update((g) => ({ ...g, settings: { ...g.settings, voiceURI: null } }))}
              className="min-w-0 flex-1 text-left"
            >
              <span className="block truncate text-sm font-bold">Tự chọn giọng hay nhất (khuyên dùng)</span>
              <span className="block text-xs text-[var(--dim)]">
                {voices[0] ? `Hiện tại: ${voices[0].name} (${voices[0].lang})` : "Máy chưa liệt kê giọng tiếng Anh"}
              </span>
            </button>
            {voices[0] && (
              <button
                type="button"
                aria-label={`Nghe thử giọng ${voices[0].name}`}
                onClick={() => previewVoice(voices[0]!.voiceURI, game.settings.rate)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm font-bold"
              >
                <VolumeIcon /> Nghe thử
              </button>
            )}
          </div>
          {voices.slice(0, 8).map((v) => (
            <div
              key={v.voiceURI}
              className={`flex items-center gap-2 rounded-2xl border-2 px-3.5 py-2.5 ${
                game.settings.voiceURI === v.voiceURI
                  ? "border-[var(--accent)] bg-[var(--surface-2)]"
                  : "border-[var(--border)] bg-[var(--surface-2)]"
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={game.settings.voiceURI === v.voiceURI}
                aria-label={`Chọn giọng ${v.name}`}
                onClick={() =>
                  update((g) => ({ ...g, settings: { ...g.settings, voiceURI: v.voiceURI } }))
                }
                className="min-w-0 flex-1 text-left"
              >
                <span className="block truncate text-sm font-bold">{v.name}</span>
                <span className="block text-xs text-[var(--dim)]">
                  {v.lang}
                  {v.localService ? " · trên máy" : " · trực tuyến"}
                  {game.settings.voiceURI === v.voiceURI ? " · đang chọn" : ""}
                </span>
              </button>
              <button
                type="button"
                aria-label={`Nghe thử giọng ${v.name}`}
                onClick={() => previewVoice(v.voiceURI, game.settings.rate)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 py-2 text-sm font-bold"
              >
                <VolumeIcon /> Nghe thử
              </button>
            </div>
          ))}
        </div>
        {voices.length === 0 && (
          <p className="mt-1.5 text-xs text-[var(--dim)]">
            Máy này chưa liệt kê giọng tiếng Anh nào; bản ghi người thật vẫn dùng được bình thường.
          </p>
        )}
      </section>

      <section className="glass-panel rounded-3xl p-4" aria-label="Tên pet chính">
        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">Tên pet chính ({main.name})</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">Đổi tên từng bé trong Đội pet; ô này đổi tên pet chính đang đứng đầu trận.</p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = petName.trim().slice(0, 24);
            if (name) {
              update((g) => ({
                ...g,
                pets: g.pets.map((member) =>
                  member.id === g.mainPetId ? { ...member, name } : member,
                ),
              }));
              setToast(`Pet giờ tên là ${name}.`);
            }
          }}
        >
          <input
            aria-label="Tên pet chính"
            value={petName}
            onChange={(e) => setPetName(e.target.value)}
            maxLength={24}
            className="min-w-0 flex-1 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 font-bold outline-none focus:border-[var(--accent)]"
          />
          <button type="submit" className="shrink-0 rounded-2xl bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)]">
            Lưu tên
          </button>
        </form>
      </section>

      <section className="glass-panel rounded-3xl p-4" aria-label="Dữ liệu và mô phỏng">
        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">Tiến độ & mô phỏng</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Bộ đủ {TOTAL_WORDS.toLocaleString("vi-VN")} từ ({GENERAL_COUNT.toLocaleString("vi-VN")} chung A1–B2 +{" "}
          {IT_COUNT.toLocaleString("vi-VN")} IT/công việc) trong {TOTAL_DAYS} ngày, mỗi ngày 10 từ mới (7 chung + 3 IT).
          Dữ liệu chia theo cụm 30 ngày và tải dần khi cần. Tiến độ tự lưu vào bộ nhớ local của máy này sau mỗi thay đổi.
        </p>
        <div className="mt-3 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              const drop = rollEggDrop(game, false, today, "normal");
              if (drop.egg) {
                const egg = drop.egg;
                update((g) => ({ ...g, eggs: [...g.eggs, egg], pityCounter: 0 }));
                trigger("eggWobble");
                onEggDrop(egg);
              }
            }}
            className="w-full rounded-2xl bg-[var(--surface-2)] px-4 py-3 font-bold"
          >
            Mô phỏng quái rớt trứng (vào tổ trứng)
          </button>
          <button
            type="button"
            onClick={() => {
              const drop = rollEggDrop(game, true, today, "boss");
              if (drop.egg) {
                const egg = drop.egg;
                update((g) => ({ ...g, eggs: [...g.eggs, egg], pityCounter: 0 }));
                trigger("eggWobble");
                onEggDrop(egg);
              }
            }}
            className="w-full rounded-2xl bg-[var(--surface-2)] px-4 py-3 font-bold"
          >
            Mô phỏng Boss rớt trứng
          </button>
          <button
            type="button"
            onClick={() => {
              update((g) => ({ ...g, pityCounter: EGG_PITY_LIMIT - 1 }));
              setToast(
                `Đã đặt bảo hiểm ở ${EGG_PITY_LIMIT - 1}/${EGG_PITY_LIMIT} — hạ quái tiếp theo chắc chắn rớt trứng bảo hiểm.`,
              );
            }}
            className="w-full rounded-2xl bg-[var(--surface-2)] px-4 py-3 font-bold"
          >
            Mô phỏng bảo hiểm: đặt bộ đếm {EGG_PITY_LIMIT - 1}/{EGG_PITY_LIMIT}
          </button>
          {!confirmStarve ? (
            <button
              type="button"
              onClick={() => setConfirmStarve(true)}
              className="w-full rounded-2xl bg-[var(--surface-2)] px-4 py-3 font-bold"
            >
              Mô phỏng bỏ đói cả đội 5 ngày
            </button>
          ) : (
            <div className="pop-in rounded-2xl bg-[var(--surface-2)] p-3.5">
              <p className="text-sm font-semibold">
                Cả đội trong sân sẽ chết vì quá 4 ngày không ăn chung (trứng trong tổ, pet trong hộp và tiến độ từ vựng vẫn giữ). Chắc chắn chứ?
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmStarve(false);
                    update((g) =>
                      ensureToday(
                        { ...g, lastFedDate: addDays(today, -5), session: { ...g.session, phase: "home" } },
                        today,
                      ),
                    );
                  }}
                  className="flex-1 rounded-xl bg-[var(--coral)] px-4 py-2.5 font-bold text-white"
                >
                  Bỏ đói 5 ngày
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmStarve(false)}
                  className="flex-1 rounded-xl bg-[var(--surface)] px-4 py-2.5 font-bold"
                >
                  Thôi, thương cả đội
                </button>
              </div>
            </div>
          )}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full rounded-2xl bg-[var(--surface-2)] px-4 py-3 font-bold text-[var(--coral)]"
            >
              Chơi lại từ đầu (xóa tiến độ local)
            </button>
          ) : (
            <div className="pop-in rounded-2xl bg-[var(--surface-2)] p-3.5">
              <p className="text-sm font-semibold">
                Xóa toàn bộ tiến độ, đội pet, tổ trứng và từ đã học khỏi máy này? Nếu chưa xuất sao lưu thì không khôi
                phục lại được.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    const fresh = onResetLocal();
                    setPetName(mainPet(fresh).name);
                    setExportText("");
                    setImportText("");
                    setPendingImport(null);
                    const species = speciesById(mainPet(fresh).speciesId);
                    setToast(
                      `Đã xóa tiến độ local và bắt đầu lại! Trứng mới là loài ${species.name} (${RARITY_META[species.rarity].label}).`,
                    );
                  }}
                  className="flex-1 rounded-xl bg-[var(--coral)] px-4 py-2.5 font-bold text-white"
                >
                  Xóa hết
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="flex-1 rounded-xl bg-[var(--surface)] px-4 py-2.5 font-bold"
                >
                  Giữ lại
                </button>
              </div>
            </div>
          )}
        </div>
        <p className="mt-3 text-xs text-[var(--dim)]">
          Ngày học tính theo giờ Việt Nam. Hôm nay: {today}
          {game.lastCompletedDate
            ? ` · lần cho ăn gần nhất cách đây ${Math.max(daysBetween(game.lastCompletedDate, today), 0)} ngày`
            : ""}
          .
        </p>
      </section>
    </div>
  );
}
