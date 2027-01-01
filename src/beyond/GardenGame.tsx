import { dot, endChallenge, useScene } from '../game/insights';
import { VolumeControl } from '../components/VolumeControl';
import { Crossing } from './Crossing';
import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { soundEngine } from '../game/sound';
import { Lanterns, Rescue, type Result } from './adventures';
import { useReturn } from './useReturn';
import './gardenGames.css';

type Props = {
  id: 'pond' | 'glow';
  shield: boolean;
  source: HTMLCanvasElement;
  paused: boolean;
  finish: (outcome: Result) => void;
};
type World = ReturnType<typeof import('./waterways').mountWaterways>;
export function GardenGame({ id, shield, source, paused, finish }: Props) {
  const [game] = useState(() =>
    id === 'pond' ? new Rescue(shield, Math.random() < 0.5) : new Lanterns(shield),
  );
  const pond = game instanceof Rescue;
  const name = pond ? 'Lily Rescue' : 'Glow Grove';
  const dialog = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null),
    closed = useRef(false);
  const [phase, setPhase] = useState<'loading' | 'intro' | 'play' | 'end' | 'error'>('loading');
  const [halt, setHalt] = useState(false);
  useEffect(() => {
    soundEngine.setPause('challenge', halt);
    return () => soundEngine.setPause('challenge', false);
  }, [halt]);
  const blocked = useRef(false);
  blocked.current = paused || halt;
  const [ready, setReady] = useState(false);
  const entered = useRef(false);
  const moved = useRef(false);
  const [, refresh] = useState(0);
  function exit() {
    if (closed.current || paused) return;
    closed.current = true;
    finish(game.result ?? 'skip');
  }
  useScene('challenge', () => {
    const state = game.result ?? (paused || halt ? 'PAUSED' : phase);
    if (game instanceof Rescue) {
      const dots = game.sprouts.filter(s => !s.saved).map(s => dot(210 + s.x * 44, 300 + s.z * 60, 25, 1));
      dots.push(dot(210 + game.boat.x * 44, 300 + game.boat.z * 60, 30, 4));
      return { view: id, phase: state, dots, progress: game.rescued };
    }
    const dots = [0, 1, 2, 3].map(i => dot(116 + 188 * (i % 2), 200 + 200 * Math.floor(i / 2),
      72, game.bright === i ? 3 : 6));
    return { view: id, phase: state === 'play' ? game.phase : state, dots, progress: game.rounds };
  });
  useEffect(() => {
    if (phase === 'error') endChallenge(id, 'error');
    if (phase === 'end' && game.result) endChallenge(id, game.result);
  }, [phase, game, id]);
  useReturn(phase === 'end' || phase === 'error', paused, exit);
  const canPlay = phase === 'play' && !halt && !paused;
  function steer(x: number, y: number) {
    if (!canPlay || !pond || !world.current) return;
    const point = world.current.point(x, y);
    game.steer(point.x, point.z);
    soundEngine.paddle();
    moved.current = true;
  }
  const commands = useRef(new Set<string>());
  useEffect(() => {
    const root = dialog.current!,
      surface = canvas.current!;
    let disposed = false,
      frame = 0,
      age = 0,
      last = 0,
      started = false;
    const keys = commands.current;
    root.showModal();
    const hidden = () => {
      keys.clear();
      if (document.hidden && entered.current && !game.result) setHalt(true);
    };
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element)?.closest?.('[data-volume]')) return;
      const k = e.key.toLowerCase();
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        ![
          '1',
          '2',
          '3',
          '4',
          'arrowup',
          'arrowdown',
          'arrowleft',
          'arrowright',
          'a',
          's',
          'd',
          'w',
          'p',
          'escape',
        ].includes(k)
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === 'keyup') {
        keys.delete(k);
        return;
      }
      if (e.repeat || game.result || !entered.current) return;
      if (k === 'p' || k === 'escape') {
        keys.clear();
        setHalt((v) => !v);
        return;
      }
      if (blocked.current || !started) return;
      if (game instanceof Lanterns && /^[1-4]$/.test(k)) game.choose(Number(k) - 1);
      if (game instanceof Rescue && !/^[1-4]$/.test(k)) {
        keys.add(k);
        moved.current = true;
      }
    };
    const fail = (event?: Event) => {
      event?.preventDefault();
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      setPhase('error');
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', key, true);
    document.addEventListener('visibilitychange', hidden);
    surface.addEventListener('webglcontextlost', fail);
    let previous = '',
      lit = -1,
      found = 0,
      hit = false;
    const tick = (now: number) => {
      if (disposed || !world.current) return;
      const dt = last ? Math.min(0.085, Math.max(0, (now - last) / 1000)) : 0;
      last = now;
      if (!entered.current || blocked.current || document.hidden) {
        keys.clear();
        frame = requestAnimationFrame(tick);
        return;
      }
      age += dt;
      if (!started && age >= 2.25) {
        started = true;
        setPhase('play');
      }
      if (started) {
        let current = '';
        if (game instanceof Rescue) {
          const axis = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
          if (keys.size) soundEngine.paddle();
          if (moved.current)
            game.advance(dt, {
              x: axis('d', 'arrowright') - axis('a', 'arrowleft'),
              z: axis('s', 'arrowdown') - axis('w', 'arrowup'),
            });
          if (game.rescued > found) {
            found = game.rescued;
            soundEngine.cue('bubble', 0.74, 1 + found * 0.1);
          }
          if (game.bump > 0 && !hit) soundEngine.cue('splash', 0.83, 0.7);
          hit = game.bump > 0;
          current = [game.rescued, Math.ceil(game.limit - game.elapsed), hit, moved.current].join(
            '/',
          );
        } else {
          game.advance(dt);
          if (game.bright >= 0 && lit !== game.bright) {
            if (game.phase === 'wrong') soundEngine.cue('wood', 0.6, 0.62);
            else soundEngine.cue('bell', 0.59, [0.5, 0.63, 0.75, 1][game.bright]);
          }
          lit = game.bright;
          current = [game.phase, game.bright, game.mistakes, game.index, game.rounds].join('/');
        }
        if (previous !== current) {
          refresh((v) => v + 1);
          previous = current;
        }
      }
      world.current.draw(age, dt);
      if (game.result) {
        if (game.result === 'success') soundEngine.playPowerUp(pond ? 'bee' : 'sunshine');
        setPhase('end');
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    const timeout = setTimeout(() => {
      if (!world.current) fail();
    }, 12000);
    import('./waterways')
      .then(({ mountWaterways }) => {
        if (disposed) return;
        world.current = mountWaterways(
          surface,
          game,
          matchMedia('(prefers-reduced-motion:reduce)').matches,
        );
        world.current.draw(0, 0);
        setReady(true);
        frame = requestAnimationFrame(tick);
      })
      .catch(() => fail());
    return () => {
      disposed = true;
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', key, true);
      document.removeEventListener('visibilitychange', hidden);
      surface.removeEventListener('webglcontextlost', fail);
      world.current?.dispose();
      world.current = null;
      root.close();
    };
  }, [game, pond]);
  const won = game.result === 'success';
  const story = pond ? 'Bring 4 sprouts to the gold dock' : 'Repeat the firefly’s path';
  const instructions = pond
    ? 'Tap a sprout or use the arrow keys. Avoid the swirls.'
    : 'Watch the flowers light up. Tap them in order or use keys 1 to 4.';
  const ending = phase === 'end' || phase === 'error';
  return (
    <dialog
      ref={dialog}
      className="root-chase garden-game"
      data-game={id}
      data-phase={phase}
      onCancel={(e) => {
        e.preventDefault();
        if (!ending && entered.current) setHalt(true);
      }}
      aria-label={name}
    >
      {phase === 'loading' && (
        <Crossing
          id={id}
          source={source}
          ready={ready}
          paused={paused}
          done={() => {
            entered.current = true;
            setPhase('intro');
          }}
        />
      )}
      <canvas
        ref={canvas}
        aria-label={name}
        onPointerDown={(e) => {
          if (!e.isPrimary || !canPlay || !pond) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          steer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) steer(e.clientX, e.clientY);
        }}
      />
      {!pond &&
        ['Daisy', 'Marigold', 'Jasmine', 'Rose'].map((flower, i) => (
          <button
            key={flower}
            className="grove-lamp"
            aria-label={flower + ' ' + (i + 1)}
            data-lit={game.bright === i}
            disabled={!canPlay || game.phase !== 'repeat'}
            onClick={() => game.choose(i)}
          >
            <b>{i + 1}</b>
          </button>
        ))}
      {canPlay && (
        <>
          <div className="adventure-hud">
            <b>{name}</b>
            <span>{pond ? game.rescued + ' / 4 sprouts' : game.rounds + ' / 3 paths'}</span>
            <b>
              {pond
                ? Math.max(0, Math.ceil(game.limit - game.elapsed)) + 's'
                : game.chances - game.mistakes + ' tries'}
            </b>
            <VolumeControl />
            <button aria-label="Pause adventure" onClick={() => setHalt(true)}>
              <Pause size={19} />
            </button>
          </div>
          <div className="adventure-tip" role="status">
            {pond
              ? game.rescued === 4
                ? 'Bring them to the gold dock!'
                : game.bump > 0
                  ? 'Caught in a swirl!'
                  : moved.current
                    ? 'Steer to the sprouts'
                    : 'Tap a sprout or steer with arrows'
              : game.phase === 'watch'
                ? 'Watch the firefly'
                : game.phase === 'wrong'
                  ? 'Try the same path again'
                  : game.phase === 'lit'
                    ? 'Path lit!'
                    : 'Your turn · ' + game.index + ' / ' + game.length}
            {!pond && (
              <span className="grove-steps">
                {game.pattern.slice(0, game.length).map((_, i) => (
                  <i key={i} data-on={i < game.index} />
                ))}
              </span>
            )}
          </div>
        </>
      )}
      {(phase === 'intro' || phase === 'loading') && !paused && !halt && (
        <div className="adventure-brief" role="status">
          <div className="adventure-hud">
            <b>{name}</b>
            {shield && <span>{pond ? 'Combo · +5s' : 'Combo · +1 try'}</span>}
          </div>
          <div className="adventure-tip">{story}</div>
        </div>
      )}
      {(ending || halt || paused) && phase !== 'loading' && (
        <div className="root-shade">
          <section className="root-result">
            {ending ? (
              <>
                <strong>
                  {phase === 'error'
                    ? 'Your board is safe'
                    : won
                      ? pond
                        ? 'Back at the dock!'
                        : 'Home before dark!'
                      : pond
                        ? 'A second boat is on its way'
                        : 'The firefly flew away!'}
                </strong>
                <p>
                  {phase === 'error'
                    ? '3D could not start.'
                    : won
                      ? pond
                        ? '+1 Bee to swap two blooms'
                        : '+1 Sunshine to grow a bloom'
                      : 'Your pot is safe. Keep growing!'}
                </p>
                <small className="return-label" role="status">
                  Returning to pot...
                </small>
              </>
            ) : (
              <>
                <strong>Adventure paused</strong>
                <p>{instructions}</p>
                <button disabled={paused} onClick={() => setHalt(false)}>
                  <Play size={16} /> Resume
                </button>
                <button disabled={paused} onClick={exit}>
                  Skip game
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </dialog>
  );
}
