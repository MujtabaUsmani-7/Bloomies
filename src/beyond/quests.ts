import type { PlayerProgress } from '../game/types';
export const DAILY_BEDS = 3;
export const RAIN_COST = DAILY_BEDS;
const mask = (1 << DAILY_BEDS) - 1;
export type Trail = { day: string; pollen: number; planted?: number };
export type Discovery = { index: number };
export const countBits = (mask: number) => mask.toString(2).split('1').length - 1;
export const balance = (p: PlayerProgress) =>
  Number.isSafeInteger(p.pollen) && p.pollen! > 0 ? p.pollen! : 0;
export function trailFor(p: PlayerProgress, day: string): Trail {
  const old = p.trail;
  if (!old || 'peaks' in old) return { day, pollen: 0 };
  // Map completed five-bed saves to the shorter route, including out-of-order visits.
  const planted = old.planted ?? (1 << Math.min(DAILY_BEDS, countBits(old.pollen & 31))) - 1;
  return {
    day,
    pollen: old.day !== day ? 0 : old.planted === undefined ? planted : old.pollen & mask,
    planted: planted & mask,
  };
}
export function discover(p: PlayerProgress, day: string, { index }: Discovery): PlayerProgress {
  if (!Number.isInteger(index) || index < 0 || index >= DAILY_BEDS) return p;
  const trail = trailFor(p, day),
    bit = 1 << index;
  if (trail.pollen & bit) return p;
  trail.pollen |= bit;
  trail.planted = (trail.planted ?? 0) | bit;
  return { ...p, trail, pollen: balance(p) + 1 };
}
export function collectRain(p:PlayerProgress):PlayerProgress {
  const charges=Math.floor(balance(p)/RAIN_COST);
  if(!charges || !Number.isSafeInteger(charges+p.powerUps.rain))return p;
  return {...p,pollen:balance(p)%RAIN_COST,powerUps:{...p.powerUps,rain:p.powerUps.rain+charges}};
}
export function buyRain(p: PlayerProgress): PlayerProgress {
  if (balance(p) < RAIN_COST) return p;
  return { ...p, pollen: balance(p) - RAIN_COST, powerUps: { ...p.powerUps, rain: p.powerUps.rain + 1 } };
}
