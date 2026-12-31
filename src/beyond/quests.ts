import type { PlayerProgress } from '../game/types';
// Legacy balances can still pay out a complete Rain charge.
const RAIN_COST = 3;
const balance = (p: PlayerProgress) =>
  Number.isSafeInteger(p.pollen) && p.pollen! > 0 ? p.pollen! : 0;
export function collectRain(p: PlayerProgress): PlayerProgress {
  const charges = Math.floor(balance(p) / RAIN_COST);
  if (!charges || !Number.isSafeInteger(charges + p.powerUps.rain)) return p;
  return {
    ...p,
    pollen: balance(p) % RAIN_COST,
    powerUps: { ...p.powerUps, rain: p.powerUps.rain + charges },
  };
}
export function winFour(p: PlayerProgress, day: string): PlayerProgress {
  if (p.fourWonOn === day) return p;
  return { ...p, fourWonOn: day, powerUps: { ...p.powerUps, bee: p.powerUps.bee + 1 } };
}
