import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Copy, Crown, Download, Flame, Heart, Home, Lightbulb, PawPrint, Settings, Sparkles, Swords, Upload, Volume2 } from "lucide-react";
import { Arena, PetPortrait, type ArenaEffect } from "./game/Arena";
import { RARITY_META, SPECIES, speciesById } from "./game/species";
import {
  TARGET_GENERAL,
  TARGET_IT,
  TARGET_WORDS,
  WORDS,
  wordsOfDay,
  type WordEntry,
} from "./game/words";
import {
  STAGE_NAMES,
  addDays,
  daysBetween,
  ensureToday,
  entryOf,
  hungerInfo,
  initialState,
  newEggState,
  makeQuestion,
  mealsToNextStage,
  questionTypeFor,
  stageForMeals,
  todayBangkok,
  blankOut,
  type GameState,
  type Question,
} from "./game/state";
import { englishVoices, speakSentence, speakWord } from "./game/pronunciation";
import {
  STORAGE_KEY,
  clearLocalGameData,
  loadGameState,
  parseBackup,
  saveGameState,
  serializeBackup,
} from "./game/storage";

const HINT_COSTS = [2, 3, 5];

type View = "home" | "album" | "collection" | "settings";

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
  const today = todayBangkok();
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

  const trigger = useCallback((type: ArenaEffect) => {
    setEffect({ type, nonce: Date.now() + Math.random() });
  }, []);

  const mainRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [game.session.phase, game.session.index, game.session.relearnIndex, view]);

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
  const inBattle = session.phase !== "home" && session.phase !== "complete";
  const currentMonster =
    session.phase === "newIntro" || session.phase === "newBattle"
      ? (session.queue[session.index] ?? null)
      : session.phase === "review"
        ? (session.queue[session.index] ?? null)
        : session.phase === "relearn"
          ? (session.missed[session.relearnIndex] ?? null)
          : null;
  const fedToday = game.pet.lastFedDate === today;
  const petSpecies = speciesById(game.pet.speciesId);
  const isBossMonster =
    currentMonster !== null &&
    (session.phase === "newIntro" || session.phase === "newBattle" || session.phase === "review") &&
    session.index === session.queue.length - 1 &&
    session.queue.length > 1;

  return (
    <div className="mx-auto flex h-dvh w-full max-w-xl flex-col bg-[var(--bg)] text-[var(--text)]">
      <div aria-hidden="true" className="shrink-0" style={{ height: "env(safe-area-inset-top)", backgroundColor: "var(--bg)" }} />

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
          {game.learned.length}/{WORDS.length} từ
        </span>
      </header>

      {/* Arena */}
      <div className="arena-frame relative mx-3 shrink-0 overflow-hidden rounded-3xl" style={{ height: inBattle ? "30dvh" : "32dvh", minHeight: 190 }}>
        <Arena
          petSpecies={game.pet.speciesId}
          petStage={game.pet.stage}
          petMood={!game.pet.alive ? "dead" : fedToday && session.phase === "home" ? "happy" : hunger.mood}
          monsterSeed={game.pet.alive ? currentMonster : null}
          monsterBoss={isBossMonster}
          effect={effect}
        />
        {/* Hearts + monster name overlay */}
        {inBattle && session.phase !== "relearn" && (
          <div className="absolute top-2 left-3 flex gap-0.5" aria-label={`Máu pet: ${session.hearts} trên 5`}>
            {[0, 1, 2, 3, 4].map((i) => (
              <HeartIcon key={i} filled={i < session.hearts} />
            ))}
          </div>
        )}
        {currentMonster && (
          <div className="absolute top-2 right-3 rounded-full bg-black/45 px-3 py-1 font-[family-name:var(--font-display)] text-sm font-bold text-white">
            {isBossMonster ? "Boss · " : ""}Quái “{currentMonster}”
          </div>
        )}
        <div className="absolute bottom-2 left-3 max-w-[58%] truncate rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white">
          {game.pet.name} · {petSpecies.name}
          {game.pet.generation > 1 ? ` · đời ${game.pet.generation}` : ""}
        </div>
        {inBattle && (
          <div className="absolute right-3 bottom-2 rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white">
            +{session.sessionXp} XP trận này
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
        {!game.pet.alive ? (
          <DeathPanel
            game={game}
            onNewEgg={() => {
              const next = newEggState(game, today);
              const species = speciesById(next.pet.speciesId);
              update(() => next);
              trigger("eggWobble");
              setToast(
                `Trứng mới đã đến! Loài lần này là ${species.name} (${RARITY_META[species.rarity].label}). Tiến độ từ vựng vẫn còn nguyên!`,
              );
            }}
          />
        ) : session.phase === "review" || session.phase === "newBattle" ? (
          <BattlePanel
            key={`${session.phase}-${session.index}-${session.attempt}-${session.queue.join(",")}`}
            game={game}
            today={today}
            update={update}
            trigger={trigger}
            setToast={setToast}
          />
        ) : session.phase === "newIntro" ? (
          <IntroPanel game={game} update={update} trigger={trigger} />
        ) : session.phase === "reviewDefeat" || session.phase === "newDefeat" ? (
          <DefeatPanel game={game} update={update} />
        ) : session.phase === "relearn" ? (
          <RelearnPanel game={game} update={update} />
        ) : session.phase === "complete" ? (
          <CompletePanel game={game} today={today} update={update} trigger={trigger} setToast={setToast} />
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
          />
        ) : (
          <HomePanel game={game} today={today} update={update} trigger={trigger} setToast={setToast} onOpenAlbum={() => setView("album")} />
        )}
      </main>

      {/* Bottom tabs (home area only) */}
      {session.phase === "home" && game.pet.alive && (
        <nav className="pb-safe shrink-0 border-t border-[var(--border)] bg-[var(--surface)]" aria-label="Điều hướng chính">
          <div className="mx-auto grid max-w-xl grid-cols-4">
            {(
              [
                ["home", "Trang chủ", <HomeIcon key="h" />],
                ["album", "Album pet", <PawIcon key="p" />],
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
          setSource(result === "recorded" ? "Bản ghi từ điển" : result === "voice" ? "Giọng máy" : "Không phát được");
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
  onOpenAlbum,
}: {
  game: GameState;
  today: string;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
  setToast: (s: string) => void;
  onOpenAlbum: () => void;
}) {
  const species = speciesById(game.pet.speciesId);
  const session = game.session;
  const hunger = hungerInfo(game, today);
  const toNext = mealsToNextStage(game.pet.meals);
  const bothDone = session.reviewDone && session.newDone;
  const newWords = session.newDay !== null ? wordsOfDay(session.newDay) : [];

  const startReview = () =>
    update((g) => ({
      ...g,
      session: { ...g.session, phase: "review", queue: g.session.reviewWords, index: 0, hearts: 5, missed: [], sessionXp: 0, attempt: 0 },
    }));
  const startNew = () =>
    update((g) => ({
      ...g,
      session: {
        ...g.session,
        phase: "newIntro",
        queue: g.session.newDay !== null ? wordsOfDay(g.session.newDay).map((w) => w.word) : [],
        index: 0,
        hearts: 5,
        missed: [],
        sessionXp: 0,
        attempt: 0,
      },
    }));

  return (
    <div className="space-y-4">
      <section className="glass-panel rounded-3xl p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
              {game.pet.name} · {STAGE_NAMES[game.pet.stage]}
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
            onClick={() => trigger(game.pet.stage === 0 ? "eggWobble" : "feed")}
            className="shrink-0 rounded-full bg-[var(--surface-2)] px-4 py-2 text-sm font-bold"
          >
            Chạm pet
          </button>
        </div>
        <div className="mt-3 space-y-2.5">
          <ProgressBar
            value={game.pet.meals}
            max={toNext === null ? game.pet.meals : game.pet.meals + toNext}
            label={
              toNext === null
                ? "Đã đạt cấp Huyền thoại"
                : `Ăn thêm ${toNext} bữa nữa để tiến hóa lên ${STAGE_NAMES[game.pet.stage + 1]}`
            }
          />
          <ProgressBar value={game.learned.length} max={WORDS.length} label={`Bộ từ hiện có (mục tiêu ${TARGET_WORDS.toLocaleString("vi-VN")} từ: ${TARGET_GENERAL.toLocaleString("vi-VN")} chung + ${TARGET_IT.toLocaleString("vi-VN")} IT)`} />
        </div>
        <button
          type="button"
          onClick={onOpenAlbum}
          aria-label={`Mở album pet, đã gặp ${game.discoveredSpecies.length} trên 20 loài`}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface-2)] px-4 py-2.5 text-sm font-bold"
        >
          <PawIcon /> Album pet: đã gặp {game.discoveredSpecies.length}/20 loài
        </button>
      </section>

      {game.pendingMeal && (
        <button
          type="button"
          onClick={() => feedPet(game, today, update, trigger, setToast)}
          className="pop-in w-full rounded-3xl bg-[var(--amber)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-[#4a2c00] shadow-lg"
        >
          Cho {game.pet.name} ăn bữa thưởng!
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
                  : `${session.reviewWords.length} quái từ cũ (10 từ buổi trước + ${Math.max(session.reviewWords.length - 10, 0)} từ ngẫu nhiên, ưu tiên từ hay sai). Sai 1 câu mất 1 tim, có 5 tim.`}
              </p>
            </div>
            {session.reviewDone && session.reviewWords.length > 0 && (
              <span className="shrink-0 rounded-full bg-[var(--mint)] px-3 py-1 text-xs font-extrabold text-white">Xong</span>
            )}
          </div>
          {!session.reviewDone && (
            <button type="button" onClick={startReview} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--coral)] px-5 py-3.5 font-[family-name:var(--font-display)] text-lg font-extrabold text-white shadow">
              <SwordIcon /> Vào đấu trường ôn luyện
            </button>
          )}
        </div>

        <div className="glass-panel rounded-3xl p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-[family-name:var(--font-display)] text-lg font-bold">2 · Gặp 10 quái từ mới</p>
              <p className="text-sm text-[var(--dim)]">
                {session.newDay === null
                  ? `Anh đã học hết ${WORDS.length} từ của bộ hiện có. Bộ ${TARGET_WORDS.toLocaleString("vi-VN")} từ sẽ được nạp thêm dần — ôn luyện mỗi ngày để giữ pet khỏe.`
                  : `7 từ chung + 3 từ IT: ${newWords.map((w) => w.word).join(", ")}. Giới thiệu từng quái rồi mới chiến đấu.`}
              </p>
            </div>
            {session.newDone && session.newDay !== null && (
              <span className="shrink-0 rounded-full bg-[var(--mint)] px-3 py-1 text-xs font-extrabold text-white">Xong</span>
            )}
          </div>
          {!session.newDone && session.newDay !== null && (
            <button type="button" onClick={startNew} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-5 py-3.5 font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--on-accent)] shadow">
              <SwordIcon /> Gặp quái từ mới
            </button>
          )}
        </div>

        {bothDone && !game.pendingMeal && (
          <p className="rounded-3xl bg-[var(--surface-2)] px-4 py-3.5 text-center font-semibold">
            Hôm nay xong rồi! {game.pet.name} đã no. Mai quay lại để giữ chuỗi {game.streak} ngày nhé.
          </p>
        )}
        <p className="px-1 text-center text-xs text-[var(--dim)]">
          Hoàn thành cả hai phần để nhận bữa ăn cho pet. Quá 4 ngày không cho ăn, pet sẽ chết và phải nuôi lại từ trứng (tiến độ từ vựng vẫn giữ).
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
) {
  const meals = game.pet.meals + 1;
  const newStage = stageForMeals(meals);
  const evolved = newStage > game.pet.stage;
  const streak =
    game.lastCompletedDate === today
      ? game.streak
      : game.lastCompletedDate === addDays(today, -1)
        ? game.streak + 1
        : 1;
  update((g) => ({
    ...g,
    pet: { ...g.pet, meals, stage: newStage, lastFedDate: today },
    pendingMeal: false,
    streak,
    lastCompletedDate: today,
    session: { ...g.session, phase: "home" },
  }));
  trigger("feed");
  if (evolved) {
    setTimeout(() => trigger("evolve"), 650);
    if (game.pet.stage === 0) {
      const species = speciesById(game.pet.speciesId);
      setToast(
        `Trứng nở rồi! ${game.pet.name} là ${species.name} (${RARITY_META[species.rarity].label}, hệ ${species.element}).`,
      );
    } else {
      setToast(`${game.pet.name} tiến hóa thành ${STAGE_NAMES[newStage]}!`);
    }
  } else if (game.pet.stage === 0) {
    setToast(`${game.pet.name} ăn ngon lành. Trứng đang nứt dần…`);
  } else {
    setToast(`${game.pet.name} đã no bụng. Chuỗi học: ${streak} ngày.`);
  }
}

// ---------- battle ----------
function BattlePanel({
  game,
  today,
  update,
  trigger,
}: {
  game: GameState;
  today: string;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
  setToast: (s: string) => void;
}) {
  const session = game.session;
  const kind = session.phase === "review" ? "review" : "new";
  const word = session.queue[session.index] ?? "";
  const entry = useMemo(() => entryOf(word), [word]);
  const pool = useMemo(() => {
    const names = new Set([...game.learned, ...session.queue]);
    return WORDS.filter((w) => names.has(w.word));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.queue.join(",")]);
  const question: Question = useMemo(
    () => makeQuestion(entry, questionTypeFor(kind, session.index, session.attempt), pool),
    [entry, kind, session.index, session.attempt, pool],
  );

  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [chosen, setChosen] = useState<string>("");
  const [typed, setTyped] = useState("");
  const [hintLevel, setHintLevel] = useState(0);
  const [eliminated, setEliminated] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Listen questions: speak once when shown.
  const spokenRef = useRef(false);
  useEffect(() => {
    if (question.type === "listen" && !spokenRef.current) {
      spokenRef.current = true;
      const t = setTimeout(() => void speakWord(entry.word, game.settings), 350);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.type, entry.word]);

  const recordStat = (correct: boolean) =>
    update((g) => {
      const prev = g.stats[word] ?? { seen: 0, correct: 0, wrong: 0, lastSeen: null };
      return {
        ...g,
        stats: {
          ...g.stats,
          [word]: {
            seen: prev.seen + 1,
            correct: prev.correct + (correct ? 1 : 0),
            wrong: prev.wrong + (correct ? 0 : 1),
            lastSeen: today,
          },
        },
      };
    });

  const finishPart = (g: GameState): GameState => {
    const s = g.session;
    const xpAward = s.sessionXp;
    if (kind === "review") {
      const reviewDone = true;
      return {
        ...g,
        totalXp: g.totalXp + xpAward,
        pendingMeal: g.pendingMeal || (reviewDone && s.newDone),
        session: { ...s, reviewDone, phase: s.newDone ? "complete" : "home", sessionXp: 0 },
      };
    }
    const newWords = s.queue;
    const learned = Array.from(new Set([...g.learned, ...newWords]));
    return {
      ...g,
      totalXp: g.totalXp + xpAward,
      learned,
      lastSessionDay: s.newDay,
      nextDay: (s.newDay ?? g.nextDay) + 1,
      pendingMeal: g.pendingMeal || s.reviewDone,
      session: { ...s, newDone: true, phase: s.reviewDone ? "complete" : "home", sessionXp: 0 },
    };
  };

  const advanceAfterCorrect = () => {
    update((g) => {
      const s = g.session;
      const nextIndex = s.index + 1;
      if (kind === "new") {
        if (nextIndex >= s.queue.length) return finishPart(g);
        return { ...g, session: { ...s, index: nextIndex, attempt: 0, phase: "newIntro" } };
      }
      if (nextIndex >= s.queue.length) return finishPart(g);
      return { ...g, session: { ...s, index: nextIndex, attempt: 0 } };
    });
  };

  const answer = (value: string) => {
    if (feedback || busy) return;
    const correct = value.trim().toLowerCase() === question.answer.trim().toLowerCase();
    setChosen(value);
    recordStat(correct);
    if (correct) {
      setFeedback("correct");
      setBusy(true);
      update((g) => ({ ...g, session: { ...g.session, sessionXp: g.session.sessionXp + 10 } }));
      trigger("petAttack");
      setTimeout(() => trigger("monsterDie"), 420);
      setTimeout(() => advanceAfterCorrect(), 1050);
    } else {
      setFeedback("wrong");
      trigger("petHit");
      update((g) => ({
        ...g,
        session: {
          ...g.session,
          hearts: Math.max(g.session.hearts - 1, 0),
          missed: g.session.missed.includes(word) ? g.session.missed : [...g.session.missed, word],
        },
      }));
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
      // New monster stays until defeated: retry with a different question type.
      return { ...g, session: { ...s, attempt: s.attempt + 1 } };
    });
  };

  const useHint = () => {
    if (hintLevel >= 3 || feedback) return;
    const level = hintLevel + 1;
    setHintLevel(level);
    const cost = HINT_COSTS[level - 1] ?? 0;
    update((g) => ({
      ...g,
      session: { ...g.session, sessionXp: Math.max(g.session.sessionXp - cost, 0) },
    }));
    if (level === 3 && question.options.length > 0) {
      const wrongOptions = question.options.filter((o) => o !== question.answer);
      setEliminated(wrongOptions.slice(0, 2));
    }
  };

  const total = session.queue.length;
  const hintText =
    hintLevel === 0
      ? null
      : hintLevel === 1
        ? `Ngữ cảnh: “${entry.example}” (${entry.exampleVi})`
        : hintLevel === 2
          ? question.type === "meaning"
            ? `Cụm hay đi kèm: ${entry.collocation} · ${entry.pos}`
            : `Bắt đầu bằng chữ “${entry.word[0]?.toUpperCase()}”, có ${entry.word.length} chữ cái · ${entry.ipa}`
          : question.options.length > 0
            ? "Đã loại bỏ 2 đáp án sai cho Anh."
            : `Nghĩa là: ${entry.meaning}`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-bold">
        <span>
          {kind === "review" ? "Ôn luyện" : "Quái từ mới"} · {session.index + 1}/{total}
        </span>
        <button
          type="button"
          aria-label="Thoát trận đấu về trang chủ"
          onClick={() => update((g) => ({ ...g, session: { ...g.session, phase: "home" } }))}
          className="rounded-full bg-[var(--surface)] px-3.5 py-1.5 text-sm font-bold shadow-sm"
        >
          Thoát
        </button>
      </div>
      <ProgressBar value={session.index} max={total} label="Tiến độ trận đấu" />

      <section className="pop-in glass-panel rounded-3xl p-5" aria-label="Câu hỏi">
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
        {question.type === "fill" && (
          <>
            <p className="text-sm font-semibold text-[var(--dim)]">Điền từ còn thiếu vào câu:</p>
            <h2 className="mt-1 text-xl leading-relaxed font-bold">{blankOut(entry.example, entry.word)}</h2>
            <p className="mt-1 text-sm text-[var(--dim)]">{entry.exampleVi}</p>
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
        {question.type === "listen" && (
          <>
            <p className="text-sm font-semibold text-[var(--dim)]">Nghe rồi gõ lại từ Anh nghe được:</p>
            <div className="mt-2">
              <SpeakButton entry={entry} game={game} big />
            </div>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (typed.trim()) answer(typed);
              }}
            >
              <input
                aria-label="Gõ từ bạn nghe được"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={!!feedback}
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="Gõ từ tiếng Anh…"
                className="min-w-0 flex-1 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-2)] px-4 py-3 text-lg font-bold outline-none focus:border-[var(--accent)]"
              />
              <button type="submit" disabled={!!feedback || !typed.trim()} className="shrink-0 rounded-2xl bg-[var(--accent)] px-5 font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--on-accent)] disabled:opacity-40">
                Đánh!
              </button>
            </form>
          </>
        )}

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

        {feedback === "correct" && (
          <p role="status" className="pop-in mt-4 rounded-2xl bg-[var(--mint)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-lg font-extrabold text-white">
            Chính xác! {game.pet.name} hạ gục quái “{entry.word}” (+10 XP)
          </p>
        )}
        {feedback === "wrong" && (
          <div className="pop-in mt-4 rounded-2xl bg-[var(--surface-2)] p-4">
            <p role="status" className="font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--coral)]">
              Sai rồi, mất 1 tim! {session.hearts > 0 ? `Còn ${session.hearts} tim.` : "Hết tim!"}
            </p>
            <p className="mt-1.5 text-[15px]">
              <span className="font-extrabold">{entry.word}</span> {entry.ipa} — {entry.meaning}.{" "}
              <span className="text-[var(--dim)]">{entry.mnemonic}</span>
            </p>
            <div className="mt-2.5 flex items-center gap-3">
              <SpeakButton entry={entry} game={game} />
              <button
                type="button"
                onClick={continueAfterWrong}
                className="flex-1 rounded-2xl bg-[var(--accent)] px-5 py-3 font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--on-accent)]"
              >
                {session.hearts <= 0 ? "Xem kết quả trận" : kind === "new" ? "Đánh lại quái này" : "Câu tiếp theo"}
              </button>
            </div>
          </div>
        )}
      </section>
      {kind === "new" && (
        <p className="text-center text-xs text-[var(--dim)]">
          Quái từ mới phải bị hạ gục mới qua được — sai thì mất tim và đánh lại với dạng câu hỏi khác.
        </p>
      )}
    </div>
  );
}

// ---------- new monster intro ----------
function IntroPanel({
  game,
  update,
  trigger,
}: {
  game: GameState;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
}) {
  const session = game.session;
  const word = session.queue[session.index] ?? "";
  const entry = entryOf(word);
  useEffect(() => {
    trigger("eggWobble");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word]);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-sm font-bold">
        <span className="inline-flex items-center gap-1.5">
          {session.index === session.queue.length - 1 && session.queue.length > 1 ? (
            <>
              <span className="text-[var(--amber)]"><CrownIcon /></span>
              Boss cuối của hôm nay xuất hiện!
            </>
          ) : (
            <>Quái mới {session.index + 1}/{session.queue.length} xuất hiện!</>
          )}
        </span>
        <span className="inline-flex gap-0.5" aria-label={`Máu pet: ${session.hearts} trên 5`}>
          {[0, 1, 2, 3, 4].map((i) => (
            <HeartIcon key={i} filled={i < session.hearts} size={18} />
          ))}
        </span>
      </div>
      <WordCard entry={entry} game={game} />
      <p className="text-center text-sm text-[var(--dim)]">
        Nhớ điểm yếu của quái: nghĩa, cách đọc và mẹo nhớ ở trên. Sẵn sàng chưa?
      </p>
      <button
        type="button"
        onClick={() => update((g) => ({ ...g, session: { ...g.session, phase: "newBattle", attempt: 0 } }))}
        className="flex w-full items-center justify-center gap-2 rounded-3xl bg-[var(--coral)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-white shadow-lg"
      >
        <SwordIcon /> Chiến đấu với quái “{entry.word}”
      </button>
      <button
        type="button"
        aria-label="Thoát về trang chủ"
        onClick={() => update((g) => ({ ...g, session: { ...g.session, phase: "home" } }))}
        className="w-full rounded-2xl bg-[var(--surface)] px-5 py-3 font-bold shadow-sm"
      >
        Để sau, về trang chủ
      </button>
    </div>
  );
}

// ---------- defeat / relearn ----------
function DefeatPanel({ game, update }: { game: GameState; update: (fn: (g: GameState) => GameState) => void }) {
  const session = game.session;
  const kind = session.phase === "reviewDefeat" ? "review" : "new";
  const restart = () =>
    update((g) => ({
      ...g,
      session: {
        ...g.session,
        phase: kind === "review" ? "review" : "newIntro",
        index: 0,
        hearts: 5,
        missed: [],
        sessionXp: 0,
        attempt: 0,
      },
    }));
  return (
    <div className="space-y-3">
      <section className="pop-in rounded-3xl bg-[var(--surface)] p-5 text-center shadow">
        <h2 className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-[var(--coral)]">
          {game.pet.name} hết máu!
        </h2>
        <p className="mt-2 text-[15px] text-[var(--dim)]">
          Pet đã mất cả 5 tim. Các từ làm sai:{" "}
          <span className="font-bold text-[var(--text)]">{session.missed.join(", ") || "—"}</span>.
          Học lại các từ này rồi đánh lại, hoặc đánh lại ngay từ đầu.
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
        <SwordIcon /> Đánh lại từ đầu (5 tim mới)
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
              phase: g.session.relearnReturn === "review" ? "review" : "newIntro",
              index: 0,
              hearts: 5,
              missed: [],
              sessionXp: 0,
              attempt: 0,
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
                  phase: g.session.relearnReturn === "review" ? "review" : "newIntro",
                  index: 0,
                  hearts: 5,
                  missed: [],
                  sessionXp: 0,
                  attempt: 0,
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
}: {
  game: GameState;
  today: string;
  update: (fn: (g: GameState) => GameState) => void;
  trigger: (t: ArenaEffect) => void;
  setToast: (s: string) => void;
}) {
  return (
    <div className="space-y-3">
      <section className="pop-in rounded-3xl bg-[var(--surface)] p-5 text-center shadow">
        <h2 className="font-[family-name:var(--font-display)] text-3xl font-extrabold">
          Hoàn thành nhiệm vụ hôm nay!
        </h2>
        <p className="mt-2 text-[15px] text-[var(--dim)]">
          Ôn luyện và từ mới đều xong. {game.pet.name} đã nhận được một bữa ăn thưởng — cho ăn để pet lớn lên và
          reset đồng hồ đói.
        </p>
        <p className="mt-3 font-[family-name:var(--font-display)] text-lg font-bold">
          Đã học {game.learned.length}/{WORDS.length} từ · {game.totalXp} XP
        </p>
      </section>
      {game.pendingMeal ? (
        <button
          type="button"
          onClick={() => feedPet(game, today, update, trigger, setToast)}
          className="w-full rounded-3xl bg-[var(--amber)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-[#4a2c00] shadow-lg"
        >
          Cho {game.pet.name} ăn ngay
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
  return (
    <div className="space-y-3">
      <section className="pop-in rounded-3xl bg-[var(--surface)] p-5 text-center shadow">
        <h2 className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-[var(--coral)]">
          {game.pet.name} đã chết vì đói…
        </h2>
        <p className="mt-2 text-[15px] text-[var(--dim)]">
          Quá 4 ngày không được cho ăn. Đừng buồn: tiến độ {game.learned.length} từ vựng và {game.totalXp} XP vẫn
          còn nguyên. Nhận một quả trứng mới và nuôi lại từ đầu nhé.
        </p>
      </section>
      <button
        type="button"
        onClick={onNewEgg}
        className="w-full rounded-3xl bg-[var(--accent)] px-5 py-4 font-[family-name:var(--font-display)] text-xl font-extrabold text-[var(--on-accent)] shadow-lg"
      >
        Nhận trứng mới (đời {game.pet.generation + 1})
      </button>
    </div>
  );
}

// ---------- pet album ----------
function AlbumPanel({ game }: { game: GameState }) {
  const [selectedId, setSelectedId] = useState(game.pet.speciesId);
  const selected = speciesById(selectedId);
  const selectedDiscovered = game.discoveredSpecies.includes(selected.id);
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
        không ảnh hưởng sức mạnh. Pet chết và nhận trứng mới là cơ hội gặp loài khác.
      </p>
      <div className="grid grid-cols-4 gap-2.5" role="list" aria-label="20 loài pet">
        {SPECIES.map((species) => {
          const discovered = game.discoveredSpecies.includes(species.id);
          const isCurrent = game.pet.speciesId === species.id && game.pet.alive;
          return (
            <button
              key={species.id}
              type="button"
              role="listitem"
              aria-label={
                discovered
                  ? `${species.name}, ${RARITY_META[species.rarity].label}${isCurrent ? ", pet hiện tại" : ""}`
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
              {isCurrent && (
                <span className="absolute top-1.5 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[var(--amber)] px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-[#4a2c00]">
                  Pet hiện tại
                </span>
              )}
              <span className="block aspect-square w-full">
                <PetPortrait speciesId={species.id} stage={3} silhouette={!discovered} />
              </span>
              <span className="mt-0.5 flex min-h-8 w-full items-center justify-center text-center text-xs leading-tight font-extrabold">
                {discovered ? species.name : "???"}
              </span>
              {discovered ? (
                <RarityBadge speciesId={species.id} />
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
              <PetPortrait speciesId={selected.id} stage={game.pet.speciesId === selected.id ? game.pet.stage : 4} />
            </div>
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-2 font-[family-name:var(--font-display)] text-xl font-extrabold">
                {selected.name}
                <RarityBadge speciesId={selected.id} />
              </h3>
              <p className="text-sm font-semibold text-[var(--dim)]">Hệ {selected.element}</p>
              <p className="mt-1 text-[15px]">{selected.trait}</p>
              {game.pet.speciesId === selected.id && (
                <p className="mt-1 text-sm font-bold text-[var(--accent)]">
                  {game.pet.name} đang là {STAGE_NAMES[game.pet.stage]} · đã ăn {game.pet.meals} bữa
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-center text-[15px] text-[var(--dim)]">
            Loài này vẫn còn là bí ẩn. Khi pet hiện tại ra đi và Anh nhận trứng mới, biết đâu sẽ bốc trúng nó!
          </p>
        )}
      </section>
    </div>
  );
}

// ---------- collection ----------
function CollectionPanel({ game }: { game: GameState }) {
  const [query, setQuery] = useState("");
  const learnedEntries = WORDS.filter((w) => game.learned.includes(w.word));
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
}: {
  game: GameState;
  today: string;
  update: (fn: (g: GameState) => GameState) => void;
  onImportState: (imported: GameState) => { ok: boolean };
  onResetLocal: () => GameState;
  setToast: (s: string) => void;
}) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [confirmStarve, setConfirmStarve] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [petName, setPetName] = useState(game.pet.name);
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
    setPetName(imported.pet.name);
    const species = speciesById(imported.pet.speciesId);
    setToast(
      result.ok
        ? `Đã khôi phục tiến độ: pet ${imported.pet.name} (${species.name}), ${imported.learned.length} từ đã học, ${imported.totalXp} XP.`
        : "Đã nạp bản sao lưu nhưng chưa lưu được vào máy này — xem cảnh báo ở đầu trang.",
    );
  };

  return (
    <div className="space-y-4">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">Cài đặt</h2>

      <section className="glass-panel rounded-3xl p-4" aria-label="Dữ liệu lưu trên máy này">
        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">Dữ liệu lưu trên máy này</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Game không dùng máy chủ hay database. Pet, album, XP, từ đã học, chuỗi ngày và cài đặt giọng đọc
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
                Bản sao lưu hợp lệ: pet {pendingImport.state.pet.name} (
                {speciesById(pendingImport.state.pet.speciesId).name}),{" "}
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

      <section className="glass-panel rounded-3xl p-4" aria-label="Giọng đọc">
        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">Giọng đọc từ vựng</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Ưu tiên bản ghi phát âm từ điển (giọng Mỹ). Chỉ khi từ không có bản ghi mới dùng giọng máy bên dưới.
        </p>
        <label htmlFor="voice-picker" className="mt-3 block text-sm font-bold">
          Giọng máy dự phòng
        </label>
        <select
          id="voice-picker"
          value={game.settings.voiceURI ?? ""}
          onChange={(e) =>
            update((g) => ({ ...g, settings: { ...g.settings, voiceURI: e.target.value || null } }))
          }
          className="mt-1 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3 font-medium"
        >
          <option value="">Tự chọn giọng hay nhất</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name} ({v.lang})
            </option>
          ))}
        </select>
        {voices.length === 0 && (
          <p className="mt-1.5 text-xs text-[var(--dim)]">Máy này chưa liệt kê giọng tiếng Anh nào; bản ghi từ điển vẫn dùng được.</p>
        )}
        <div className="mt-3 flex items-center gap-2">
          <span className="text-sm font-bold">Tốc độ:</span>
          {(
            [
              [0.75, "Chậm"],
              [0.95, "Tự nhiên"],
            ] as Array<[number, string]>
          ).map(([rate, label]) => (
            <button
              key={label}
              type="button"
              aria-label={`Tốc độ đọc ${label}`}
              aria-pressed={game.settings.rate === rate}
              onClick={() => update((g) => ({ ...g, settings: { ...g.settings, rate } }))}
              className={`rounded-full px-4 py-2 text-sm font-bold ${
                game.settings.rate === rate
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-2)]"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            aria-label="Nghe thử giọng đọc với từ deploy"
            onClick={() => void speakWord("deploy", game.settings)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-2)] px-4 py-2 text-sm font-bold"
          >
            <VolumeIcon /> Nghe thử “deploy”
          </button>
        </div>
      </section>

      <section className="glass-panel rounded-3xl p-4" aria-label="Tên pet">
        <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">Tên pet</h3>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const name = petName.trim().slice(0, 20);
            if (name) {
              update((g) => ({ ...g, pet: { ...g.pet, name } }));
              setToast(`Pet giờ tên là ${name}.`);
            }
          }}
        >
          <input
            aria-label="Tên pet"
            value={petName}
            onChange={(e) => setPetName(e.target.value)}
            maxLength={20}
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
          Bộ hiện có {WORDS.length} từ ({WORDS.filter((w) => w.category === "general").length} chung +{" "}
          {WORDS.filter((w) => w.category === "it").length} IT) trên mục tiêu {TARGET_WORDS.toLocaleString("vi-VN")}{" "}
          từ. Tiến độ tự lưu vào bộ nhớ local của máy này sau mỗi thay đổi.
        </p>
        <div className="mt-3 space-y-2.5">
          {!confirmStarve ? (
            <button
              type="button"
              onClick={() => setConfirmStarve(true)}
              className="w-full rounded-2xl bg-[var(--surface-2)] px-4 py-3 font-bold"
            >
              Mô phỏng bỏ đói pet 5 ngày
            </button>
          ) : (
            <div className="pop-in rounded-2xl bg-[var(--surface-2)] p-3.5">
              <p className="text-sm font-semibold">
                Pet sẽ chết vì quá 4 ngày không ăn (tiến độ từ vựng vẫn giữ). Chắc chắn chứ?
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmStarve(false);
                    update((g) =>
                      ensureToday(
                        { ...g, pet: { ...g.pet, lastFedDate: addDays(today, -5) }, session: { ...g.session, phase: "home" } },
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
                  Thôi, thương pet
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
                Xóa toàn bộ tiến độ, pet và từ đã học khỏi máy này? Nếu chưa xuất sao lưu thì không khôi
                phục lại được.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    const fresh = onResetLocal();
                    setPetName(fresh.pet.name);
                    setExportText("");
                    setImportText("");
                    setPendingImport(null);
                    const species = speciesById(fresh.pet.speciesId);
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
