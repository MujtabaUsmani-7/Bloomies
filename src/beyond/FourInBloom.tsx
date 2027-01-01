import { dot, endChallenge, useScene } from '../game/insights';
import { VolumeControl } from '../components/VolumeControl';
import { Crossing } from './Crossing';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeft, ChevronDown, Sparkles } from 'lucide-react';
import { soundEngine } from '../game/sound';
import { newMatch, play, brambleMove, columns, landing, COLS, ROWS, type Side } from './four';
import { Bramble, TrellisArt, Twilight } from './TrellisArt';
import { useReturn } from './useReturn';
import './four.css';

function Piece({ side }: { side: Side }) {
  return (
    <svg className="bf-piece" viewBox="0 0 100 100" aria-hidden="true">
      <use href={'#bf-' + side} />
    </svg>
  );
}

type Props = {
  source: HTMLCanvasElement;
  beeReady: boolean;
  reward: () => void;
  paused: boolean;
  finish: () => void;
};
export default function FourInBloom({ source, beeReady, reward, paused, finish }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [match, setMatch] = useState(newMatch);
  const [falling, setFalling] = useState(false);
  const [aim, setAim] = useState(-1);
  const [hidden, setHidden] = useState(document.hidden);
  const [wonBee, setWonBee] = useState(false);
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [entering, setEntering] = useState(true);
  const stopped = paused || hidden || entering;
  const { board, turn, last, result, line } = match;
  const finished = !!result && !falling;
  const ready = !stopped && !falling && !result && turn === 'flower';
  const thinking = !stopped && !falling && !result && turn === 'bramble';
  const resultAction = useRef(reward);
  resultAction.current = reward;
  useScene('challenge', () => ({
    view: 'four', phase: finished ? (result === 'flower' ? 'won' : result === 'bramble' ? 'lost' : 'draw')
      : entering ? 'intro' : stopped ? 'PAUSED' : turn === 'flower' ? 'player' : 'opponent',
    dots: board.map((cell, i) => dot(36 + 58 * (i % COLS), 152 + 59 * Math.floor(i / COLS),
      25, cell === 'flower' ? 3 : cell === 'bramble' ? 6 : 11)),
  }));
  useEffect(() => {
    if (finished) endChallenge('four', result === 'draw' ? 'draw' : result === 'flower' ? 'success' : 'miss');
  }, [finished, result]);
  useReturn(finished, stopped, finish);
  useEffect(() => {
    const el = dialog.current!;
    const visibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    el.showModal();
    el.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      el.close();
    };
  }, []);

  useEffect(() => {
    if (stopped || !falling) return;
    const id = window.setTimeout(
      () => {
        soundEngine.cue('wood',.72,turn==='bramble'?1.13:.78);
        setFalling(false);
        if (result === 'flower') {
          soundEngine.playMerge(4, 3);
          if (beeReady) {
            setWonBee(true);
            resultAction.current();
          }
        }
      },
      reduced ? 55 : 355,
    );
    return () => clearTimeout(id);
  }, [stopped, falling, result, reduced, beeReady, turn]);

  useEffect(() => {
    if (!thinking) return;
    const id = window.setTimeout(() => {
      const column = brambleMove(match);
      if (column >= 0) {
        setMatch(play(match, column));
        setFalling(true);
      }
    }, 520);
    return () => clearTimeout(id);
  }, [match, thinking]);

  function drop(col: number) {
    if (!ready) return;
    const next = play(match, col);
    if (next === match) return;
    setAim(-1);
    setMatch(next);
    setFalling(true);
  }
  const status = finished
    ? result === 'flower'
      ? 'You win!'
      : result === 'bramble'
        ? 'Bramble wins!'
        : 'A draw!'
    : entering ? 'Pick a column' : stopped
      ? 'Match paused'
      : thinking
        ? 'Bramble is thinking…'
        : falling
          ? board[last] === 'flower'
            ? 'Your flower'
            : 'Bramble’s bud'
          : last === -1
            ? 'Pick a column'
            : 'Your turn';
  const mood = finished
    ? result === 'flower'
      ? 'lose'
      : result === 'bramble'
        ? 'win'
        : 'watch'
    : thinking
      ? 'think'
      : 'watch';
  const preview = ready && aim >= 0 ? landing(board, aim) : -1;

  return (
    <dialog
      className="bf-game"
      ref={dialog}
      aria-label="Connect Four against Bramble"
      aria-describedby="bf-help"
      data-outcome={finished ? result : undefined}
      data-ready={ready}
      onCancel={(e) => {
        e.preventDefault();
        if (!stopped && !result) finish();
      }}
      onKeyDown={(e) => {
        if (e.altKey || e.metaKey || e.ctrlKey || !ready) return;
        if (/^[1-7]$/.test(e.key)) {
          e.preventDefault();
          if (!e.repeat) drop(Number(e.key) - 1);
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const d = e.key === 'ArrowLeft' ? -1 : 1;
          const focused = Array.from(dialog.current!.querySelectorAll('.bf-col')).indexOf(
            document.activeElement!,
          );
          let next = focused >= 0 ? focused : aim < 0 ? 3 : aim;
          for (let i = 0; i < COLS; i++) {
            next = (next + d + COLS) % COLS;
            if (!board[next]) break;
          }
          setAim(next);
          dialog.current
            ?.querySelectorAll<HTMLButtonElement>('.bf-col')
            [next].focus({ preventScroll: true });
        }
      }}
    >
      {entering && <Crossing id="four" ready source={source} paused={paused} done={()=>setEntering(false)}/>}
      {!entering && <VolumeControl />}
      <Twilight />
      <TrellisArt />
      <button className="bf-back" disabled={stopped || !!result} onClick={finish}>
        <ArrowLeft size={17} />
        Back to pot
      </button>
      <div className="bf-stage">
        <div className="bf-story">
          <section className="bf-title">
            <div className="bf-copy">
              <h2>Four in Bloom</h2>
              <p id="bf-help">Line up four flowers across, down or diagonally.</p>
            </div>
            <Bramble mood={mood} />
          </section>
          <div className="bf-score">
            <span data-active={ready}>
              <Piece side="flower" />
              You
            </span>
            <span data-active={thinking}>
              <Piece side="bramble" />
              Bramble
            </span>
          </div>
        </div>
        <div className="bf-trellis">
          <div
            className="bf-board"
            role="group"
            aria-label="Choose a column"
            onPointerLeave={() => setAim(-1)}
          >
            {columns.map((col) => {
              const full = !!board[col];
              const cells = Array.from({ length: ROWS }, (_, row) => row * COLS + col);
              const column = cells
                .map((i) => board[i])
                .reverse()
                .filter(Boolean);
              return (
                <button
                  key={col}
                  className="bf-col"
                  aria-disabled={!ready || full}
                  aria-label={
                    'Column ' +
                    (col + 1) +
                    (full ? ', full' : '') +
                    (column.length ? ', from bottom ' + column.join(', ') : ', empty')
                  }
                  data-selected={preview >= 0 && aim === col}
                  onPointerMove={(e) => {
                    if (e.pointerType === 'mouse' && ready) setAim(col);
                  }}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(':focus-visible')) setAim(col);
                  }}
                  onClick={() => drop(col)}
                >
                  <span className="bf-axis">
                    <ChevronDown size={19} />
                    <b>{col + 1}</b>
                  </span>
                  {cells.map((i, row) => {
                    const piece = board[i];
                    return (
                      <span
                        key={i}
                        className="bf-cell"
                        data-side={piece ?? 'empty'}
                        data-new={i === last}
                        data-win={finished && line.includes(i)}
                      >
                        {piece ? (
                          <span
                            className="bf-drop"
                            data-fall={falling && i === last}
                            style={{ '--height': -(row + 1) * 119 + '%' } as CSSProperties}
                          >
                            <Piece side={piece} />
                          </span>
                        ) : preview === i ? (
                          <Piece side="flower" />
                        ) : null}
                      </span>
                    );
                  })}
                </button>
              );
            })}
          </div>
        </div>
        <div className="bf-message" role="status" aria-live="polite" aria-atomic="true">
          <strong>{status}</strong>
          <span>
            {finished ? (
              wonBee ? (
                '+1 Bee saved · Returning to pot…'
              ) : (
                'Returning to pot…'
              )
            ) : (
              <>
                <Sparkles size={15} />
                {beeReady ? 'First win today earns +1 Bee' : 'Today’s Bee collected'}
              </>
            )}
          </span>
        </div>
      </div>
    </dialog>
  );
}
