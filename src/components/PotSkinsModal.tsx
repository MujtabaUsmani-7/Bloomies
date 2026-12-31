import { useEffect } from "react";
import { isSpecial, reward, season } from '../game/season';
import { formatReadableDate } from '../game/daily';

import { PotPreview } from './GardenScene';
import { CloudRain, Check, Coins, Sparkles, X } from 'lucide-react';
import { POT_SKINS, POWER_UP_META } from '../game/flowers';
import { PlayerProgress, PotSkinId, PowerUpType } from '../game/types';
import { handleBackdropClick, useModalDismiss } from './useModalDismiss';

interface PotSkinsModalProps {
  todayKey: string;
  gardenReward?:()=>void;
  supply?: PowerUpType;
  open: boolean;
  progress: PlayerProgress;
  onSelectSkin: (skinId: PotSkinId) => void;
  onBuySkin: (skinId: PotSkinId, cost: number) => void;
  onBuyPowerUp: (type: PowerUpType, cost: number) => void;
  onClaimGardenGift: () => void;
  /** False in standalone builds without an ad SDK: hide the rewarded "watch ad" button. */
  canWatchAds?: boolean;
  onClose: () => void;
}

export function PotSkinsModal({
  todayKey, open, supply,gardenReward,
  progress,
  onSelectSkin,
  onBuySkin,
  onBuyPowerUp,
  onClaimGardenGift,
  canWatchAds = true,
  onClose,
}: PotSkinsModalProps) {
  useModalDismiss(open, onClose);
  useEffect(()=>{
    if(!open||!supply)return;
    const frame=requestAnimationFrame(()=>{
      const card=document.getElementById('stock-'+supply);
      card?.scrollIntoView({block:'center'});
      card?.focus({preventScroll:true});
    });
    return ()=>cancelAnimationFrame(frame);
  },[open,supply]);
  if (!open) return null;
  const week = season(todayKey);
  const login = progress.login;
  const pots = POT_SKINS.filter(s => !isSpecial(s.id) || progress.unlockedSkins.includes(s.id) ||
    (week.pot===s.id)).sort((a,b)=>Number(b.id===week.pot)-Number(a.id===week.pot));

  return (
    <div
      className="safe-area-modal fixed inset-0 z-50 flex items-center justify-center bg-[#4A3550]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pot-skins-title"
      onClick={(e) => handleBackdropClick(e, onClose)}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#4A3550]/12 bg-[#FFF8F2] shadow-xl">
        <div className="flex items-center justify-between border-b border-[#4A3550]/10 px-6 py-4">
          <div>
            <h2 id="pot-skins-title" className="font-display text-2xl font-bold text-[#4A3550]">
              Pots & Garden Shop
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-[#4A3550]/75 tabular-nums">
              <Coins className="h-4 w-4 text-[#D99B00]" />
              <span>{progress.coins.toLocaleString()} Blossom Coins available</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#4A3550]/10 bg-white text-[#4A3550] transition-colors hover:bg-[#FFF1E6]"
            aria-label="Close pots and shop"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto p-6">
          {login && <section className="rounded-2xl bg-[#def4e7] p-4 text-[#245746]">
            <h3 className="font-bold">{login.streak}-day streak · +{reward(login.streak)} coins collected</h3>
            <div className="my-2 flex gap-1" aria-hidden="true">
              {[1,2,3,4,5,6,7].map(i=><span key={i} className={`h-2 flex-1 rounded-full ${i<=login.streak?'bg-[#29816b]':'bg-white'}`}/>)}
            </div>
            <p className="text-xs">Visit tomorrow for {reward(login.streak+1)} coins. Miss a day and start again at 10. Rewards cap at 40 coins a day.</p>
          </section>}
          <div>
            <h3 className="font-display text-lg font-bold text-[#4A3550]">Garden Pots</h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {pots.map((skin) => {
                const isUnlocked = progress.unlockedSkins.includes(skin.id);
                const isSelected = isUnlocked && progress.selectedSkin === skin.id;
                const canAfford = progress.coins >= skin.cost;

                return (
                  <div
                    key={skin.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-[#FF7EB6] bg-white shadow-sm'
                        : 'border-[#4A3550]/10 bg-white/85'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <PotPreview skin={skin} />
                      <div className="min-w-0">
                        <h4 className="font-display text-base font-bold text-[#4A3550]">
                          {skin.name}{!isUnlocked && ' (Locked)'}
                        </h4>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#4A3550]/75">
                          {skin.description}
                          {skin.id===week.pot && <span className="mt-1 block font-bold text-[#216854]">
                            {isUnlocked ? 'Collected · Yours to keep' : 'Limited through '+formatReadableDate(week.end)+' · Keep forever'}
                          </span>}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-end">
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4A3550]">
                          <Check className="h-4 w-4 text-[#439A6C]" />
                          Equipped
                        </span>
                      ) : isUnlocked ? (
                        <button
                          type="button"
                          onClick={() => onSelectSkin(skin.id)}
                          className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#8EC9FF]/35 px-4 py-2 text-xs font-bold text-[#4A3550] transition-colors hover:bg-[#8EC9FF]/55 whitespace-nowrap shrink-0"
                        >
                          Equip Pot
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onBuySkin(skin.id, skin.cost)}
                          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                            canAfford
                              ? 'bg-[#FF7EB6] text-[#4A3550] hover:bg-[#ff6aa9]'
                              : 'cursor-not-allowed bg-[#4A3550]/10 text-[#4A3550]/45'
                          }`}
                        >
                          <Coins className="h-3.5 w-3.5" />
                          Unlock · {skin.cost}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#4A3550]/10 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#4A3550]">Power-Up Supplies</h3>
              {canWatchAds && (
                <button
                  type="button"
                  onClick={onClaimGardenGift}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#FFD93D] px-4 py-2 text-xs font-bold text-[#4A3550] transition-transform hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Watch Ad · +50 Coins
                </button>
              )}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(['rain', 'bee', 'sunshine'] as PowerUpType[]).map((key) => {
                const meta = POWER_UP_META[key];
                const count = progress.powerUps[key];
                const canAfford = progress.coins >= meta.cost;
                return (
                  <div
                    key={key}
                    tabIndex={-1} id={'stock-'+key}
                    style={supply===key?{outline:'3px solid #228661',background:'#effff4'}:undefined}
                    className="flex flex-col justify-between rounded-2xl border border-[#4A3550]/10 bg-white p-4"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="font-display text-base font-bold text-[#4A3550]">
                          {meta.name}
                        </h4>
                        <span className="text-xs font-semibold text-[#4A3550]/65 tabular-nums">
                          Owned: {count}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4A3550]/75">{meta.shortDesc}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyPowerUp(key, meta.cost)}
                      className={`mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        canAfford
                          ? 'bg-[#FF7EB6] text-[#4A3550] hover:bg-[#ff6aa9]'
                          : 'cursor-not-allowed bg-[#4A3550]/10 text-[#4A3550]/45'
                      }`}
                    >
                      <Coins className="h-3.5 w-3.5" />
                      Add +1 · {meta.cost}
                    </button>
                    {key==='rain'&&gardenReward&&<button className="garden-route" onClick={gardenReward}><CloudRain size={16}/> My garden</button>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
