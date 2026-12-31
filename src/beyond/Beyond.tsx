import { useEffect, useRef, useState } from 'react';
import { DAILY_BEDS, RAIN_COST, countBits, type Trail, type Discovery } from './quests';
import { FLOWER_STAGES } from '../game/flowers';
import { ArrowLeft, Flower2, MapPin, CloudRain } from 'lucide-react';
import { sites } from './sites';
import type { PotSkinDef } from '../game/types';
import './beyond.css';

export type Visit = { unseen:number[];rect: DOMRect; species: number[] };
export function Beyond({
  trail,
  wallet,
  onDiscovery,onSeen,
  visit,
  skin,
  paused,
  leave,
}: {
  onSeen:(stages:number[])=>void;
  wallet: number;
  trail: Trail;
  onDiscovery: (item: Discovery) => void;
  visit: Visit;
  skin: PotSkinDef;
  paused: boolean;
  leave: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const input = useRef({ watering: false, site: -1, next: false, exit: false, paused });
  input.current.paused = paused;
  const [status, setStatus] = useState('Opening the garden…');
  const start = useRef(trail);
  const [near, setNear] = useState(-1);
  const [walking,setWalking]=useState(false);
  const [holding, setHolding] = useState(false);
  const [bed, setBed] = useState(-1);
  const count = countBits(trail.pollen);
  const flower = FLOWER_STAGES[near];
  const site = sites[near - 11];
  const [map, setMap] = useState(false);
  const [ready, setReady] = useState(false);
  const leaving=useRef(false);
  const exit = () => {
    if(leaving.current)return;
    leaving.current=true;
    if (!ready || status) leave();
    else input.current.exit = true;
  };
  useEffect(() => {
    let disposed = false,
      stop: (() => void) | undefined;
    const el = root.current!;
    el.querySelector('button')?.focus({ preventScroll: true });
    import('./world')
      .then(({ mount }) => {
        if (disposed) return;
        stop = mount(
          el,
          visit,
          skin,
          input.current,
          leave,
          start.current,
          onDiscovery,
          setNear,
          setBed,
          setWalking,
          () => {
            setReady(true);
            onSeen(visit.species);
            setStatus('');
          },
        );
      })
      .catch(() => {
        if (!disposed) setStatus('3D needs WebGL 2. Your round is safe.');
      });
    const lost = (e: Event) => {
      e.preventDefault();
      stop?.();
      stop = undefined;
      if (leaving.current) { leave(); return; }
      setStatus('3D paused. Return to your round.');
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || input.current.paused) return;
      event.stopImmediatePropagation();
      if (el.querySelector('[aria-expanded="true"]')) setMap(false);
      else el.querySelector<HTMLButtonElement>('button')?.click();
    };
    window.addEventListener('keydown', escape, true);
    el.addEventListener('webglcontextlost', lost, true);
    return () => {
      disposed = true;
      window.removeEventListener('keydown', escape, true);
      el.removeEventListener('webglcontextlost', lost, true);
      stop?.();
    };
  }, [visit, skin, leave, onDiscovery]);
  return (
    <div
      className="beyond"
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Beyond the Pot"
    >
      <div className="bt-top">
        <button
          onPointerUp={(e) => {
            if (e.pointerType === 'touch' && ready) exit();
          }}
          onClick={exit}
        >
          <ArrowLeft size={17} />
          Back to pot
        </button>
        {!status && (
          <button className="bt-map" aria-expanded={map} onClick={() => setMap(!map)}>
            <Flower2 size={17} />
            {visit.species.length}/11 · Places
          </button>
        )}
      </div>
      {status ? (
        <span className="bt-loading">{status}</span>
      ) : (
        <>
          {map && (
            <div className="bt-sites">
              <strong>My garden</strong>
              {sites.map((s, i) => (
                <button
                  data-new={visit.unseen.includes(s.stage)}
                  disabled={!visit.species.includes(s.stage)}
                  key={s.name}
                  onClick={() => {
                    input.current.site = i;
                    setMap(false);
                  }}
                >
                  <MapPin size={14} />
                  {s.name}
                  <b>{visit.species.includes(s.stage) ? 'Visit →' : 'Grow ' + FLOWER_STAGES[s.stage].name}</b>
                </button>
              ))}
              <small>New discoveries stay planted here.</small>
            </div>
          )}
          {!map && near >= 0 && (
            <div className="bt-greeting" role="status">
              <b>{flower ? flower.name : site.name}</b>
              <div>
                {flower
                  ? flower.subtitle
                  : visit.species.includes(site.stage)
                    ? [
                        'A quiet place to watch the lilies.',
                        'The tallest point in your pot.',
                        'Your Golden Lotus lights this sanctuary.',
                      ][near - 11]
                    : 'Grow ' + FLOWER_STAGES[site.stage].name + ' to open'}
              </div>
            </div>
          )}
          <div className="bt-visit">
            <div className="bt-pollen" aria-live="polite">
              <b>✦ Pollen {count} / {DAILY_BEDS}</b>
              {wallet>count && <small> · {wallet} saved</small>}
            </div>
            <div className="rain-meter" data-done={count===DAILY_BEDS} aria-label="Three pollen earn one Rain">
              {[0,1,2].map(i=><i key={i} data-full={count>i}>{count>i?'✦':'○'}</i>)} → <b key={count} className={count===DAILY_BEDS && wallet>=RAIN_COST?"rain-earned":""}><CloudRain size={21}/> {count===DAILY_BEDS && wallet<RAIN_COST?'✓':'+1'} Rain</b>
            </div>
            {holding || bed >= 0 ? (
              <button
                key="water"
                className="bt-find water"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setHolding(true);
                  input.current.watering = true;
                }}
                onLostPointerCapture={()=>setHolding(false)}
                onTouchEnd={e=>{if(bed<0)e.preventDefault()}}
                onPointerCancel={()=>{input.current.watering=false;setHolding(false)}}
                onClick={()=>{if(bed>=0)input.current.watering=true}}
              >
                {bed < 0 ? '+1 pollen · Release' : 'Tap or hold to water'}
              </button>
            ) : count < DAILY_BEDS ? (
              <button
                key="walk"
                className="bt-find"
                onClick={() => {
                  setMap(false);
                  if(!walking){setWalking(true);input.current.next = true;}
                }}
              >
                {walking?"Walking…":"Walk to a seedling"}
              </button>
            ) : (
              <button className="bt-find" onClick={exit}>
                {wallet >= RAIN_COST ? 'Back to pot · Get Rain' : 'Back to pot'}
              </button>
            )}
            <small>
              {wallet >= RAIN_COST ? 'Rain saved for Classic or Daily' : count===DAILY_BEDS?'Fresh pollen tomorrow':'Water ' + (DAILY_BEDS-count) + ' more for Rain'}
            </small>
          </div>
        </>
      )}
    </div>
  );
}
