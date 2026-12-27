export function BeeIcon({ size = 20, className }: { size?: number; className?: string }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" className={className}
    fill="none" stroke="#53394a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 11C0 10 5-2 11 7C15-2 22 8 11 11Z" fill="#edfdff"/>
    <path d="M4 15H1M16 11l2-4 2-1"/>
    <ellipse cx="12" cy="15" rx="9" ry="6" fill="#ffd34d"/>
    <path d="M9 10q-3 5 0 10M13 10q-3 5 0 10" strokeWidth="2.4"/>
    <circle cx="17" cy="14" r="1" fill="#53394a"/>
  </svg>;
}
