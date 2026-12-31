import { season } from '../game/season';
import { weeklyBoard } from '../game/leaderboard';
type BoardTab = LeaderboardMode | 'weekly';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Pencil, RefreshCw, Trophy, X } from 'lucide-react';
import { formatReadableDate } from '../game/daily';
import { FLOWER_STAGES } from '../game/flowers';
import {
  buildLocalBoard,
  fetchGlobalBoard,
  getCachedBoard,
  isGlobalLeaderboardEnabled,
  LeaderboardBoard,
  MAX_PLAYER_NAME_LENGTH,
  sanitizePlayerName,
} from '../game/leaderboard';
import { isPlaygamaMode } from '../game/playgama';
import { LeaderboardMode, PlayerProgress } from '../game/types';
import { FlowerThumbnail } from './FlowerThumbnail';
import { handleBackdropClick, useModalDismiss } from './useModalDismiss';

interface LeaderboardModalProps {
  open: boolean;
  progress: PlayerProgress;
  todayKey: string;
  initialMode?: LeaderboardMode;
  highlightTs?: number | null;
  onRename: (name: string) => Promise<void> | void;
  onClose: () => void;
}

const RANK_STYLES: Record<number, string> = {
  1: 'bg-[#FFD93D] text-[#6B4700]',
  2: 'bg-[#DCE3EC] text-[#3F4A5A]',
  3: 'bg-[#F4C7A1] text-[#6E3B12]',
};

export function LeaderboardModal({
  open,
  progress,
  todayKey,
  initialMode = 'classic',
  highlightTs = null,
  onRename,
  onClose,
}: LeaderboardModalProps) {
  const [tab, setTab] = useState<BoardTab>(initialMode);
  const [board, setBoard] = useState<LeaderboardBoard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(progress.playerName);
  const [savingName, setSavingName] = useState(false);

  const globalEnabled = isGlobalLeaderboardEnabled();
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const requestSeqRef = useRef(0);

  const loadBoard = useCallback(
    async (targetTab: BoardTab, opts: { force?: boolean; nameOverride?: string } = {}) => {
      const seq = ++requestSeqRef.current;
      const seqProgress = progressRef.current;
      const playerName = opts.nameOverride ?? seqProgress.playerName;
      if (targetTab==='weekly') {
        const {days}=season(todayKey);
        const local=weeklyBoard(days,days.map(date=>buildLocalBoard({...seqProgress,playerName},'daily',date)));
        setBoard(local);
        setError(null);
        setLoading(globalEnabled);
        if (!globalEnabled) return;
        try {
          const boards=await Promise.all(days.map(date=>
            (!opts.force && getCachedBoard('daily',date)) || fetchGlobalBoard('daily',date,seqProgress.playerId)));
          if (requestSeqRef.current===seq) setBoard(weeklyBoard(days,boards));
        } catch {
          if (requestSeqRef.current===seq) setError('Weekly standings unavailable. Showing this device only.');
        } finally {
          if (requestSeqRef.current===seq) setLoading(false);
        }
        return;
      }
      const localBoard = buildLocalBoard(
        { ...seqProgress, playerName },
        targetTab,
        todayKey
      );

      if (!globalEnabled) {
        setBoard(localBoard);
        setError(null);
        setLoading(false);
        return;
      }

      const cached = getCachedBoard(targetTab, todayKey);
      setBoard(cached ?? localBoard);
      setLoading(true);
      try {
        const fresh = await fetchGlobalBoard(targetTab, todayKey, seqProgress.playerId);
        if (requestSeqRef.current !== seq) return;
        setBoard(fresh);
        setError(null);
      } catch {
        if (requestSeqRef.current !== seq) return;
        setError('Could not reach the global leaderboard. Showing saved scores instead.');
      } finally {
        if (requestSeqRef.current === seq) setLoading(false);
      }
    },
    [globalEnabled, todayKey]
  );

  useEffect(() => {
    if (!open) return;
    setTab(initialMode);
    setEditingName(false);
    setError(null);
    setNameDraft(progressRef.current.playerName);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    void loadBoard(tab);
  }, [open, tab, loadBoard, progress.playerId]);

  useModalDismiss(open, onClose);

  if (!open) return null;

  const entries = board?.entries ?? [];
  const playerEntry = entries.find((entry) => entry.isPlayer);
  const isGuestName = /^Bloom\d{3}$/.test(progress.playerName);
  const playerRank = board?.playerRank ?? playerEntry?.rank;
  const personal=tab==='classic'?progress.bestScore:tab==='daily'?progress.dailyBestByDate[todayKey]||0:0;
  const playerBest=Math.max(personal,board?.playerBest??playerEntry?.score??0);

  const startEditingName = () => {
    setNameDraft(progress.playerName);
    setEditingName(true);
  };

  const handleSaveName = async () => {
    const clean = sanitizePlayerName(nameDraft);
    if (!clean) {
      setNameDraft(progress.playerName);
      setEditingName(false);
      return;
    }
    setSavingName(true);
    try {
      await onRename(clean);
      setNameDraft(clean);
      setEditingName(false);
      await loadBoard(tab, { force: true, nameOverride: clean });
    } finally {
      setSavingName(false);
    }
  };

  const lastUpdatedLabel = board?.updatedAt
    ? new Date(board.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div
      className="safe-area-modal fixed inset-0 z-50 flex items-center justify-center bg-[#4A3550]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-title"
      onClick={(e) => handleBackdropClick(e, onClose)}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#4A3550]/12 bg-[#FFF8F2] shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#4A3550]/10 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFD93D]/55 text-[#8B6200]">
              <Trophy className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 id="leaderboard-title" className="font-display text-xl font-bold text-[#4A3550]">
                Garden Leaderboard
              </h2>
              <p className="truncate text-xs font-medium text-[#4A3550]/65">
                {tab === 'weekly' ? 'Weekly Cup · Ends '+formatReadableDate(season(todayKey).end) : tab === 'daily'
                  ? `Today's Daily Garden · ${formatReadableDate(todayKey)}`
                  : 'All-time Classic Garden highs'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#4A3550]/10 bg-white text-[#4A3550] transition-colors hover:bg-[#FFF1E6]"
            aria-label="Close leaderboard"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-3 overflow-y-auto p-5">
          {/* Mode tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#4A3550]/6 p-1.5" role="tablist" aria-label="Leaderboard mode">
            {(['classic', 'daily', 'weekly'] as BoardTab[]).map((modeKey) => {
              const active = tab === modeKey;
              return (
                <button
                  key={modeKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(modeKey)}
                  className={`min-h-[40px] rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                    active ? 'bg-white text-[#4A3550] shadow-xs' : 'text-[#4A3550]/65 hover:text-[#4A3550]'
                  }`}
                >
                  {{classic:'Classic',daily:'Daily',weekly:'Weekly'}[modeKey]}
                </button>
              );
            })}
          </div>
          {tab==='weekly' && <p className="rounded-xl bg-[#def4e7] px-3 py-2 text-xs font-semibold text-[#215646]">
            {globalEnabled ? 'Finish Daily Garden to enter.' : 'Personal cup on this device. Finish Daily Garden to enter.'} Your best run each day can place in the top 25. Highest score wins. Resets Monday.
          </p>}

          {/* Player identity */}
          <div className="rounded-2xl border border-[#4A3550]/10 bg-white/85 px-4 py-3">
            {editingName ? (
              <div>
                <label htmlFor="leaderboard-name-input" className="text-[11px] font-bold text-[#4A3550]/70">
                  Leaderboard name ({MAX_PLAYER_NAME_LENGTH} characters max)
                </label>
                <div className="mt-1.5 flex flex-col gap-2 min-[480px]:flex-row min-[480px]:items-center">
                  <input
                    id="leaderboard-name-input"
                    type="text"
                    value={nameDraft}
                    maxLength={MAX_PLAYER_NAME_LENGTH}
                    autoFocus
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleSaveName();
                      } else if (e.key === 'Escape' && !isPlaygamaMode()) {
                        // Playgama reserves Esc for the browser (exit fullscreen).
                        e.preventDefault();
                        setEditingName(false);
                        setNameDraft(progress.playerName);
                      }
                    }}
                    className="min-h-[40px] w-full min-w-0 flex-1 rounded-xl border border-[#4A3550]/15 bg-white px-3 py-2 text-sm font-bold text-[#4A3550] outline-none focus:border-[#FF7EB6]"
                    placeholder="e.g. LotusHeart"
                  />
                  <div className="flex shrink-0 items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingName}
                      onClick={() => void handleSaveName()}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 rounded-xl bg-[#FF7EB6] px-3 py-2 text-xs font-bold text-[#4A3550] hover:bg-[#ff6aa9] disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {savingName ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      type="button"
                      disabled={savingName}
                      onClick={() => {
                        setEditingName(false);
                        setNameDraft(progress.playerName);
                      }}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-[#4A3550]/12 bg-white px-3 py-2 text-xs font-bold text-[#4A3550] hover:bg-[#FFF1E6] disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-[#4A3550]/60">Playing as</div>
                  <div className="truncate text-sm font-bold text-[#4A3550]">{progress.playerName || 'Gardener'}</div>
                  {isGuestName && (
                    <div className="mt-0.5 text-[11px] font-semibold text-[#A8205A]">
                      That&apos;s a guest name — change it so friends can spot you.
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={startEditingName}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#4A3550]/12 bg-white px-3 py-1.5 text-[11px] font-bold text-[#4A3550] hover:bg-[#FFF1E6] min-[480px]:flex-none"
                  >
                    <Pencil className="h-3 w-3 shrink-0" />
                    Change Name
                  </button>
                  {globalEnabled && (
                    <button
                      type="button"
                      onClick={() => void loadBoard(tab, { force: true })}
                      disabled={loading}
                      className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#4A3550]/12 bg-white px-3 py-1.5 text-[11px] font-bold text-[#4A3550] hover:bg-[#FFF1E6] disabled:opacity-60 min-[480px]:flex-none"
                      aria-label="Refresh leaderboard"
                    >
                      <RefreshCw className={`h-3 w-3 shrink-0 ${loading ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Your best summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FFF0F6] px-4 py-2.5 text-xs font-semibold text-[#4A3550]">
            <span>
              Your best:{' '}
              <span className="font-mono font-bold tabular-nums">{playerBest.toLocaleString()}</span>
            </span>
            <span>
              {playerRank ? (
                <>
                  Rank <span className="font-mono font-bold tabular-nums">#{playerRank}</span>
                  {board?.total ? <span className="text-[#4A3550]/60"> of {board.total}</span> : null}
                </>
              ) : (
                <span className="text-[#4A3550]/65">
                  {tab==='weekly' && playerBest>0 ? 'Outside the top 25' : tab !== 'classic' ? 'Play today’s Daily Garden to join' : 'Play a run to join the board'}
                </span>
              )}
            </span>
          </div>

          {error && (
            <div className="rounded-xl border border-[#D6286B]/20 bg-[#FFE9EF] px-3 py-2 text-xs font-semibold text-[#8F1D3F]">
              {error}
            </div>
          )}

          {loading && entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#4A3550]/15 bg-white/60 px-4 py-8 text-center" role="status">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFD93D]/40">
                <FlowerThumbnail stage={10} size={36} />
              </div>
              <div className="font-display text-base font-bold text-[#4A3550]">Loading live scores…</div>
              <p className="mt-1 text-xs text-[#4A3550]/70">Fetching the garden leaderboard.</p>
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#4A3550]/15 bg-white/60 px-4 py-8 text-center">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFD93D]/40">
                <FlowerThumbnail stage={10} size={36} />
              </div>
              <div className="font-display text-base font-bold text-[#4A3550]">
                {tab === 'daily' ? 'No Daily Garden scores yet today' : 'No scores yet'}
              </div>
              <p className="mt-1 text-xs text-[#4A3550]/70">
                {tab !== 'classic'
                  ? 'Finish a Daily Garden run to claim the very first spot.'
                  : 'Be the first gardener on the board — grow your best pot and submit a run.'}
              </p>
            </div>
          ) : (
            <ol className="flex flex-col gap-1.5" aria-label="Top scores">
              {entries.map((entry) => {
                const flower = FLOWER_STAGES[entry.stage] || FLOWER_STAGES[0];
                const isHighlighted = Boolean(entry.isPlayer) || (highlightTs !== null && entry.ts === highlightTs);
                return (
                  <li
                    key={entry.id}
                    className={`flex items-center gap-2.5 rounded-2xl border px-2.5 py-2 ${
                      isHighlighted
                        ? 'border-[#FF7EB6] bg-[#FFF0F6] shadow-xs'
                        : 'border-[#4A3550]/8 bg-white/85'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold tabular-nums ${
                        RANK_STYLES[entry.rank] || 'bg-[#F3ECE8] text-[#4A3550]/75'
                      }`}
                    >
                      {entry.rank}
                    </span>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E6]">
                      <FlowerThumbnail stage={entry.stage} size={30} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-[#4A3550]">{entry.name}</span>
                        {entry.isPlayer && (
                          <span className="shrink-0 rounded-full bg-[#FF7EB6]/25 px-1.5 py-0.5 text-[10px] font-bold text-[#A8205A]">
                            You
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] font-semibold text-[#4A3550]/60">
                        {tab==='weekly' && entry.date.slice(5)+' / '}{flower.name} · Combo x{entry.combo}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-mono text-sm font-bold text-[#4A3550] tabular-nums">
                        {entry.score.toLocaleString()}
                      </div>
                      <div className="text-[10px] font-semibold text-[#4A3550]/55">pts</div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <p className="text-center text-[11px] font-medium text-[#4A3550]/55">
            {globalEnabled
              ? `${loading ? 'Updating standings' : board?.source==='local' ? 'On this device' : board?.source==='cache' ? 'Saved global standings' : 'Live global leaderboard'}${lastUpdatedLabel ? ` · updated ${lastUpdatedLabel}` : ''} · ${tab==="weekly"?"one best per day":"best score per gardener counts"}`
              : 'Global leaderboard isn’t connected on this copy yet, so scores are saved on this device.'}
          </p>
        </div>
      </div>
    </div>
  );
}
