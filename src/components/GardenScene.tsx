import { memo } from 'react';
import type { PotSkinId, PotSkinDef } from '../game/types';

// The scenery scales separately from the board. Keep the middle quiet for the HUD.
const palettes = {
  orchid:['#fff3db','#dbb7e8','#b291d7','#9975b8','#634875','#ffeb99'],
  lagoon:['#fffdeb','#a5e6ed','#8acbcb','#49adac','#246571','#ffffff'],
  terracotta: ['#fff1cc','#f6c092','#afd6ac','#79b69b','#3c927b','#ff9678'],
  glass: ['#f7feff','#96ced6','#a5dcdc','#6dbac4','#468f9f','#e8fbff'],
  golden: ['#fff9cf','#f3b365','#ebba84','#d39275','#ae6060','#fff3a3'],
  rooftop: ['#fff9c6','#d198ac','#b0afbd','#81999d','#427b77','#ffac86'],
};

export const GardenScene = memo(function GardenScene({ skin }: { skin: PotSkinId }) {
  const [light,far,hill,leaf,ink,accent] = palettes[skin];
  return <div className="garden-scene" data-skin={skin} aria-hidden="true">
    <svg viewBox="0 0 1440 900" preserveAspectRatio="none" width="100%" height="100%">
      <path d="M0 510 Q210 385 470 565 T970 545 Q1220 390 1440 480 V900 H0Z" fill={far} opacity=".23"/>
      {skin==='rooftop' && Array.from({length:28},(_,i)=>{
        const y=445+(i*137)%173;
        return <g key={i} transform={'translate('+i*54+' '+y+')'} opacity=".54">
          <path d="M0 330V0H8V-12H31V0H50V330Z" fill={i%2?hill:far}/>
          {[0,1,2,3,4].map(k=><rect key={k} x={8+19*(k%2)} y={14+23*Math.floor(k/2)} width="11" height="14" rx="2" fill={k%3?light:ink}/>)}
        </g>
      })}
      <path d="M0 555 Q190 455 520 665 T1010 660 Q1260 480 1440 576 V900H0Z" fill={hill} opacity=".4"/>
      <path d="M0 620 Q240 570 445 743 T994 755 Q1250 630 1440 626 V900H0Z" fill={leaf} opacity=".26"/>
      {skin==='glass' && <g className="glasshouse" fill="none" stroke={ink} strokeWidth="7" opacity=".19">
        {[0,1,2,3,4,5].map(i=><path key={i} transform={'translate('+240*i+' 0)'} d="M0 725V238Q120 25 240 238V725M0 280H240M120 131V725"/>)}
      </g>}
    </svg>
    {[0,1].map(side=><svg key={side} className="garden-edge" viewBox="0 0 300 900" preserveAspectRatio="xMinYMax meet"
      style={{[side?'right':'left']:0,transform:side?'scaleX(-1)':'none'}}>
      <g transform={side?'translate(-36 56)':'translate(0 0)'}>
        {!side && <><circle cx="132" cy="239" r="92" fill={light} opacity=".45"/><circle cx="132" cy="239" r="67" fill={light}/></>}
        {skin!=='glass' && <g fill="white" opacity=".68"><path d="M-15 286Q-2 257 26 266C44 206 108 232 113 266Q144 257 156 286Z"/><path d="M130 182Q139 165 160 168C173 121 227 131 229 163Q258 158 268 182Z"/></g>}
        {skin==='golden' && [0,1,2].map(i=><g key={i} transform={'translate('+(44+71*i)+' '+(132+i%2*69)+')'}>
          <path d="M0-215V-32M0 29V52" stroke={ink} strokeWidth="3"/>
          <path d="M0-45Q46 0 0 39Q-46 0 0-45" fill={far} stroke={ink} strokeWidth="3"/>
          <path d="M0-31Q22 0 0 23Q-22 0 0-31" fill={light}/>
        </g>)}
        {[0,1,2,3,4,5,6,7,8,9].map(i=><path key={i} transform={'translate('+(32+(i*89+i*i*23)%228)+' '+(279+(i*73+i*i*7)%365)+') scale('+(i%3+1)*.46+')'} fill="#fff" d="M0-10Q1 0 8 0Q0 1 0 10Q-1 0-8 0Q0-1 0-10"/>)}
      </g>
      <g opacity=".85" transform={side?'translate(-12 24)':'translate(0 0)'}>
        {[0,1,2,3,4].map(i=><g key={i} transform={'translate('+(i*57-34)+' 926) rotate('+(i*7-10)+') scale('+(1.3-i*.15)+')'}>
          <path d="M0 0Q-42-108 18-245" stroke={ink} strokeWidth="5" fill="none"/>
          {[0,1,2,3,4].map(j=><path key={j} transform={'translate('+(-12+j*j)+' '+(-44-36*j)+') scale('+(j%2?-1:1)+' 1)'} fill={j%2?ink:leaf} d="M0 0Q-6-47 68-54Q64-8 0 0"/>)}
          <g transform="translate(18 -245)">
            {skin==='glass'? <><circle r="22" fill="#ffffff66" stroke="white" strokeWidth="3"/><circle cx="-7" cy="-8" r="5" fill="white"/></>:
            <>{[0,72,144,216,288].map(angle=><ellipse key={angle} transform={'rotate('+angle+')'} cy="-17" rx="13" ry="18" fill={i%2?accent:light}/>)}<circle r="11" fill="#ffc557"/></>}
          </g>
        </g>)}
      </g>
    </svg>)}
  </div>;
});

export function PotPreview({skin}:{skin:PotSkinDef}){
  const glass=skin.isGlass, gold=skin.id==='golden', box=skin.id==='rooftop';
  return <svg aria-hidden="true" viewBox="0 0 72 72" width="64" height="64" className="shrink-0">
    <rect width="72" height="72" rx="16" fill={skin.backdropTop}/>
    <ellipse cx="36" cy="60" rx="24" ry="4" fill="#4836501a"/>
    <path fill="#529970" d="M36 35Q10 34 12 14Q32 12 36 35Q37 12 59 13Q56 34 36 35"/>
    <path fill="#87cb89" d="M36 33Q20 20 36 6Q51 19 36 33"/>
    <path d={glass?'M21 27V33Q6 41 16 59Q36 64 56 59Q66 41 51 33V27Z':gold?'M16 27Q31 35 18 46Q12 53 23 60H49Q60 53 54 46Q41 35 56 27Z':box?'M10 27H62L59 59H13Z':'M13 27H59L52 60H20Z'} fill={skin.potColor} stroke={skin.potShadowColor} strokeWidth="2"/>
    <rect x={glass?18:9} y="23" width={glass?36:54} height="9" rx="4" fill={skin.potRimColor} stroke={skin.potShadowColor} strokeWidth="2"/>
    <path d="M23 27H47" stroke="#ffffff99" strokeWidth="3" strokeLinecap="round"/>
    {skin.id==='orchid'?<path fill="#ffe6a1" d="M36 34L39 43L49 46L39 49L36 58L33 49L23 46L33 43Z"/>:
      skin.id==='lagoon'?<g fill="#e4fffe"><circle cx="30" cy="48" r="5"/><circle cx="41" cy="41" r="4"/><circle cx="43" cy="52" r="2"/></g>:
      glass?<path d="M24 38Q18 43 21 52M46 38L50 42" stroke="white" strokeWidth="4" strokeLinecap="round" fill="none"/>:
      <path d={gold?'M36 54Q22 54 22 42Q30 42 33 47Q30 41 36 36Q42 41 39 47Q42 42 50 42Q50 54 36 54':box?'M19 40H53V44H19ZM19 49H53V53H19Z':'M22 46L29 39L36 46L43 39L50 46L43 53L36 46L29 53Z'} fill="#fff7d5"/>}
  </svg>;
}
