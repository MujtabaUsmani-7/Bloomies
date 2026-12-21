import { createElement, useState } from 'react';
import { cards, type Card } from './modifiers';
import type { Snapshot } from './run';

export function WildHudBadges({state}:{state:Snapshot}){
  const [tip,setTip]=useState<Card|null>(null);
  return <div className="wild-row wild-badges">
    <span>{state.level}/4 · {state.arena}</span>
    <div>
      {state.active.map(k=><button key={k} aria-label={cards[k].name+' — '+cards[k].text}
        onPointerEnter={e=>{if(e.pointerType==='mouse')setTip(k)}}
        onMouseLeave={()=>setTip(null)} onBlur={()=>setTip(null)}
        onClick={()=>setTip(k)}>{createElement(cards[k].icon,{size:17})}</button>)}
    </div>
    {tip&&state.active.includes(tip)&&<button className="wild-tip" onClick={()=>setTip(null)}>
      <strong>{cards[tip].name}</strong> · {cards[tip].text}
    </button>}
  </div>;
}
