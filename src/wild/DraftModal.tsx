import { cards, type Card } from './modifiers';

export function DraftModal({hand,choose}:{hand:Card[];choose:(index:number)=>void}){
  return <div className="wild-dialog" role="dialog" aria-labelledby="draft-title">
    <small>FIELD EXPERIMENT</small>
    <h2 id="draft-title">Mad Botanist</h2>
    <p>Choose one upgrade for this run</p>
    {hand.map((key,i)=>{
      const card=cards[key];
      return <button key={key} className="wild-card" onClick={()=>choose(i)}>
        <b aria-hidden><card.icon size="62%"/></b>
        <span><strong>{card.name}</strong>{card.text}</span>
        <kbd>{i+1}</kbd>
      </button>
    })}
  </div>;
}
