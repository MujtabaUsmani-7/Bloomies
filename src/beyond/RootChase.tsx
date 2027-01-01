import { dot, endChallenge, useScene } from '../game/insights';
import { VolumeControl } from '../components/VolumeControl';
import { Crossing } from './Crossing';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, Droplet, Heart, Leaf, Pause, Play } from 'lucide-react';
import type { PotSkinDef } from '../game/types';
import { soundEngine } from '../game/sound';
import { Chase, SHELLS, SAP_GOAL, type Action, type Outcome } from './chase';
import './rootChase.css';
import { useReturn } from './useReturn';

type Props = {
  source: HTMLCanvasElement;
  skin: PotSkinDef;
  species: number[];
  shield: boolean;
  paused: boolean;
  finish: (outcome: Outcome) => void;
};
export function RootChase({ source, skin, species, shield, paused, finish }: Props) {
  const [run] = useState(() => new Chase(Math.random() < 0.5, shield));
  const [ready, setReady] = useState(false);
  const entered = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const [phase, setPhase] = useState<'break' | 'reveal' | 'running' | 'end' | 'error'>('break');
  const [halt, setHalt] = useState(false);
  useEffect(()=>{
    soundEngine.setPause('challenge',halt);
    return ()=>soundEngine.setPause('challenge',false);
  },[halt]);
  const [hud, setHud] = useState({ sap: 0, hits: 0, jump: false, shield });
  const blocked = useRef(false);
  blocked.current = paused || halt;
  const press = useRef<{ id: number; x: number; y: number } | null>(null);
  const act = useCallback(
    (action: Action) => {
      if (phase !== 'running' || blocked.current || run.result) return;
      const before = run.jumpAge;
      run.act(action);
      if (action === 'jump' && before >= 0.78) soundEngine.cue('leaf',.6,1.32);
    },
    [phase, run],
  );
  const closed = useRef(false);
  const back = () => {
    if (closed.current || paused) return;
    closed.current = true;
    finish(run.result ?? 'skipped');
  };
  useScene('challenge', () => {
    const dots = [];
    for (const row of run.rows) {
      const y = 475 - (row.distance - run.distance) * 13;
      if (row.passed || y < 0) continue;
      for (const lane of row.blocks) dots.push(dot(210 + lane * 138, y, 31, 0));
      dots.push(dot(210 + row.sap * 138, y, 16, 3));
    }
    dots.push(dot(210 + run.x * 138, 475 - run.height * 30, 37, 2));
    return { view: 'chase', phase: run.result ?? (paused || halt ? 'PAUSED' : phase), dots, progress: run.sap };
  });
  useEffect(() => {
    if (phase === 'error') endChallenge('chase', 'error');
    if (phase === 'end') endChallenge('chase', run.result === 'mended' ? 'success' : 'miss');
  }, [phase, run]);
  useReturn(phase === 'end' || phase === 'error', paused, back);
  useEffect(() => {
    const dialog = panel.current!;
    dialog.showModal();
    const hide = () => {
      if (document.hidden && entered.current && !run.result) setHalt(true);
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      dialog.close();
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if((e.target as Element)?.closest?.('[data-volume]'))return;
      const k = e.key.toLowerCase();
      if (k === 'tab') return;
      if (
        k === ' ' &&
        (halt || phase === 'end' || phase === 'error') &&
        e.target instanceof HTMLButtonElement
      )
        return;
      const action = (
        {
          arrowleft: 'left',
          a: 'left',
          arrowright: 'right',
          d: 'right',
          ' ': 'jump',
          arrowup: 'jump',
          w: 'jump',
        } as Record<string, Action>
      )[k];
      if (!action && !['escape', 'p'].includes(k)) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.repeat || phase === 'break') return;
      if (action) act(action);
      else if (!paused && phase !== 'error' && phase !== 'end') setHalt((v) => !v);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [act, phase, paused, halt]);

  useEffect(() => {
    const surface = canvas.current!,
      dialog = panel.current!;
    let cancelled = false,
      frame = 0,
      last = 0,
      age = 0,
      started = false;
    let world: ReturnType<typeof import('./rootRun').rootRun> | undefined;
    const fail = (e?: Event) => {
      e?.preventDefault();
      if (cancelled) return;
      cancelled = true;
      cancelAnimationFrame(frame);
      setPhase('error');
      world?.dispose();
      world = undefined;
    };
    surface.addEventListener('webglcontextlost', fail);
    const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
    const tick = (now: number) => {
      if (cancelled || !world) return;
      const dt = last ? Math.max(0, Math.min(0.075, (now - last) / 1000)) : 0;
      last = now;
      if (!entered.current || blocked.current || document.hidden) {
        frame = requestAnimationFrame(tick);
        return;
      }
      age += dt;
      if (!started && age >= 2.65) {
        started = true;
        setPhase('running');
      }
      if (started) {
        const { sap, hits, shield: protectedBefore } = run;
        const wasJump = run.next?.blocks.length === 3 && run.next.distance - run.distance < 4.1;
        run.advance(dt);
        const jump = run.next?.blocks.length === 3 && run.next.distance - run.distance < 4.1;
        if (run.sap !== sap) {
          soundEngine.cue('bubble',.55,1.05 + .085 * (run.sap % 4));
          dialog.dataset.feedback = 'sap';
        }
        if (run.hits !== hits) {
          soundEngine.cue('thump',.82,.92);
          soundEngine.vibrate(45);
          dialog.dataset.feedback = 'hit';
        }
        const saved = protectedBefore && !run.shield;
        if (saved) {
          soundEngine.cue('leaf',.7,.85);
          dialog.dataset.feedback = 'leaf';
        }
        if (saved || run.hits !== hits || run.sap !== sap || jump !== wasJump)
          setHud({ sap: run.sap, hits: run.hits, jump: !!jump, shield: run.shield });
        if (!run.flash && !run.shine) delete dialog.dataset.feedback;
        dialog.style.setProperty('--distance', String(run.distance / run.finish));
      }
      const turn = Math.min(1, Math.max(0, (age - 1.32) / 1.05));
      world.draw(age, reduced ? Number(started) : turn * turn * (3 - 2 * turn), dt);
      if (run.result) {
        if (run.result === 'mended') soundEngine.playPowerUp('rain');
        setPhase('end');
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    const timeout = window.setTimeout(() => {
      if (!world) fail();
    }, 12000);
    import('./rootRun')
      .then(({ rootRun }) => {
        if (cancelled) return;
        window.clearTimeout(timeout);
        world = rootRun(surface, run, skin, species, reduced);
        world.draw(0, 0, 0);
        setReady(true);
        frame = requestAnimationFrame(tick);
      })
      .catch(() => fail());
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      cancelAnimationFrame(frame);
      surface.removeEventListener('webglcontextlost', fail);
      world?.dispose();
    };
  }, [run, skin, species]);
  const stopped = halt || paused;
  const mended = run.result === 'mended';
  return (
    <dialog
      className="root-chase"
      ref={panel}
      data-phase={phase}
      aria-label="Under the pot"
      onCancel={(e) => {
        e.preventDefault();
        if (phase === 'running' || phase === 'reveal') setHalt(true);
      }}
    >
      {phase === 'break' && <Crossing id="chase" source={source} ready={ready}
        paused={stopped} done={()=>{entered.current=true; setPhase('reveal')}}/>}
      <canvas
        ref={canvas}
        onPointerDown={(e) => {
          if (!e.isPrimary || phase !== 'running' || stopped) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          press.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerCancel={() => {
          press.current = null;
        }}
        onPointerUp={(e) => {
          const start = press.current;
          if (!start || start.id !== e.pointerId) return;
          press.current = null;
          const dx = e.clientX - start.x,
            dy = e.clientY - start.y;
          if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy)) act(dx < 0 ? 'left' : 'right');
          else if (dy < 18) act('jump');
        }}
      />
      {(phase === 'running' || phase === 'reveal') && !stopped && (
        <>
          <header className="root-hud">
            <div className="root-sap" key={'s' + hud.sap}>
              <Droplet size={23} fill="#ffbd19" />
              {hud.sap >= SAP_GOAL ? hud.sap + ' sap' : hud.sap + ' / ' + SAP_GOAL + ' sap'}
            </div>
            <div className="root-lives" aria-label={SHELLS - hud.hits + ' lives'}>
              {hud.shield && <Leaf size={18} fill="#48bb77" color="#b2f489" aria-label="Leaf shield" />}
              {Array.from({ length: SHELLS }, (_, i) => (
                <Heart
                  key={i}
                  size={19}
                  fill={i < SHELLS - hud.hits ? '#ff7390' : '#aa9c9d'}
                  color={i < SHELLS - hud.hits ? '#ff7390' : '#aa9c9d'}
                />
              ))}
            </div>
            <VolumeControl />
            <button aria-label="Pause chase" onClick={() => setHalt(true)}>
              <Pause fill="currentColor" size={19} />
            </button>
            <i>
              <b />
            </i>
          </header>
          {phase === 'reveal' ? (
            <div className="root-intro">
              <strong>Outrun Nib the worm</strong>
              <span>Catch 6 drops of sap to seal the pot.</span>
              <small>
                {shield ? 'Combo shield · Blocks one hit' : 'Follow the gold. Jump the mushrooms.'}
              </small>
            </div>
          ) : (
            <div className="root-tip" aria-live="polite">
              {hud.jump
                ? 'Jump!'
                : hud.hits === 2
                  ? 'One more hit and it catches you!'
                  : hud.sap >= SAP_GOAL
                    ? 'You have the sap. Reach the pot!'
                    : hud.sap === 0
                      ? 'Follow the golden drops'
                      : ''}
            </div>
          )}
          <span className="root-saved">Leaf shield blocked a hit!</span>
          <div className="root-pad">
            {(['left', 'jump', 'right'] as const).map((action, i) => {
              const Icon = [ArrowLeft, ArrowUp, ArrowRight][i];
              return (
                <button
                  aria-label={action}
                  key={action}
                  disabled={phase !== 'running'}
                  onPointerDown={(e) => {
                    if (e.button === 0) act(action);
                  }}
                  onClick={(e) => {
                    if (e.detail === 0) act(action);
                  }}
                >
                  <Icon size={26} strokeWidth={3} />
                  {action === 'jump' ? 'Jump' : null}
                </button>
              );
            })}
          </div>
          {phase === 'reveal' && (
            <div className="root-instructions">
              <span>← → move · Space jumps</span>
              <span>Swipe sideways · Tap to jump</span>
            </div>
          )}
        </>
      )}
      {(stopped || phase === 'end' || phase === 'error') && (
        <div className="root-shade">
          <section className="root-result">
            {phase === 'error' ? (
              <>
                <strong>Your pot is safe</strong>
                <p>3D couldn’t start. You can keep playing.</p>
              </>
            ) : phase === 'end' ? (
              <>
                <small>
                  {hud.sap} {hud.sap === 1 ? 'drop' : 'drops'} collected
                </small>
                <strong>
                  {mended
                    ? 'Sealed with gold!'
                    : run.result === 'caught'
                      ? 'Nib caught up!'
                      : 'Made it out!'}
                </strong>
                <p>
                  {mended
                    ? 'The sap sealed the cracks in gold.'
                    : 'The roots held your pot together.'}
                </p>
                {mended && <b>+1 Rain to use in the pot</b>}
              </>
            ) : (
              <>
                <strong>Chase paused</strong>
                <p>
                  Collect 6 gold drops and escape. Swipe or use the arrow keys to move. Tap or press
                  Space to jump.
                </p>
                <button disabled={paused} onClick={() => setHalt(false)}>
                  <Play size={18} />
                  Resume
                </button>
              </>
            )}
            {phase === 'end' || phase === 'error' ? (
              <small className="return-label" role="status">
                Returning to pot...
              </small>
            ) : (
              <button disabled={paused} onClick={back}>
                Skip chase
              </button>
            )}
          </section>
        </div>
      )}
    </dialog>
  );
}
