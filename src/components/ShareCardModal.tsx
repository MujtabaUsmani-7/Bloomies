import {useState} from 'react';
import {isPlaygamaMode} from '../game/playgama';
import {X} from 'lucide-react';
import {FLOWER_STAGES} from '../game/flowers';
import {formatReadableDate, getTodayDateKey} from '../game/daily';
import {renderShareCardDataUrl} from '../game/renderer';
import {handleBackdropClick, useModalDismiss} from './useModalDismiss';

export const webCards = ['bloomies.mustacreations.workers.dev','localhost','127.0.0.1'].includes(location.hostname);
const site = 'https://www.bloomiesgarden.com/';
interface Props {
  open: boolean;
  score: number;
  bestStage: number;
  maxCombo: number;
  mode: 'classic'|'daily'|'wild'|'records';
  dateKey?: string;
  arena?: number;
  onClose: () => void;
}

export function ShareCardModal(props: Props) {
  useModalDismiss(props.open, props.onClose);
  return props.open ? <Card {...props}/> : null;
}

function Card({score,bestStage,maxCombo,mode,arena,dateKey=getTodayDateKey(),onClose}:Props) {
  const [challenge,setChallenge] = useState(!score);
  const [notice,setNotice] = useState('');
  const [manual,setManual] = useState(false);
  const label = {classic:'Classic Garden',daily:'Daily Garden',wild:'Wild Garden',records:'Personal records'}[mode];
  const day = mode==='daily' ? formatReadableDate(dateKey) : '';
  const game = day ? label+' · '+day : label;
  const flower = FLOWER_STAGES[bestStage]?.name || 'Seed';
  const target = score || 1000;
  const title = challenge ? 'Can you beat '+target.toLocaleString()+'?' : 'My best bloom';
  const text = 'Bloomies · '+game+'\n'+(challenge ? title :
    score.toLocaleString()+' points · '+flower+' · '+(arena ? 'Arena '+arena : 'Best combo ×'+maxCombo))+
    (webCards ? '\n'+site : '');
  const [images] = useState(()=>[false,true].map(isChallenge=>renderShareCardDataUrl({
    score:isChallenge?target:score,bestStage,maxCombo,modeLabel:label,dateLabel:day,
    challenge:isChallenge,arena,website:webCards
  })));
  const url = images[Number(challenge)];
  const filename = 'bloomies-'+mode+'-'+(challenge?'challenge-':'score-')+(challenge?target:score)+'.png';
  async function copy() {
    try { await navigator.clipboard.writeText(text); setNotice('Copied!'); }
    catch { setManual(true); setNotice('Select and copy the text below.'); }
  }
  async function share() {
    try {
      const bytes = Uint8Array.from(atob(url.split(',')[1]), c=>c.charCodeAt(0));
      const files = [new File([bytes],filename,{type:'image/png'})];
      if (navigator.canShare?.({files})) await navigator.share({files,text});
      else await navigator.share({text});
    } catch(e) {
      if ((e as Error).name!=='AbortError') setNotice('Sharing is blocked here. Save the image or copy the text.');
    }
  }
  const btn='rounded-xl min-h-11 px-3 text-sm font-bold bg-white border border-black/10';
  return <div className="safe-area-modal fixed inset-0 z-[100] flex items-center justify-center bg-[#4A3550]/50 p-3 text-[#4A3550]"
    id="share-bloomies" role="dialog" aria-modal="true" aria-label="Share Bloomies" onClick={e=>handleBackdropClick(e,onClose)}>
    <div className="max-h-[94dvh] w-full max-w-sm overflow-y-auto rounded-3xl bg-[#fff8f2] p-4 shadow-xl">
      <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Share Bloomies</h2>
        <button className={btn} aria-label="Close share card" onClick={onClose}><X size={18}/></button></div>
      {<div className="my-3 grid grid-cols-2 gap-2">{['Score card','Challenge'].map((name,i)=>
        <button key={name} aria-pressed={challenge===!!i} className={btn+' aria-pressed:bg-[#aee9d0]'}
          onClick={()=>{setChallenge(!!i);setNotice('');setManual(false)}}>{name}</button>)}</div>}
      <img src={url} alt={text} className="mx-auto my-2 max-h-[50dvh] max-w-full rounded-2xl"/>
      <div className="grid grid-cols-2 gap-2">
        {!isPlaygamaMode() && typeof navigator.share==='function' && <button className={btn+' col-span-2 bg-pink-200'} onClick={share}>Share</button>}
        <a className={btn+' flex items-center justify-center'} href={url} download={filename}>Save image</a>
        <button className={btn} onClick={copy}>Copy text</button>
      </div>
      <p role="status" className="text-center text-sm">{notice}</p>
      {manual && <textarea readOnly className="w-full" rows={4} value={text} onFocus={e=>e.target.select()}/>}
    </div>
  </div>;
}
