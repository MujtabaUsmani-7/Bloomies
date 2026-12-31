const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
export function gardenPulse(node:Element|null){
 if(!node)return;
 if(reduced()){node.animate([{opacity:.68},{opacity:1}],180);return}
 node.animate([{transform:'scale(1)'},{transform:'scale(1.08)',boxShadow:'0 0 16px #74dfa7'},{transform:'scale(1)'}],290);
 node.querySelector('svg')?.animate([{transform:'rotate(-14deg)'},{transform:'rotate(18deg)'},{transform:'rotate(0)'}],290);
}
