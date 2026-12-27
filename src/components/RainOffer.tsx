import { useRef, useState } from 'react';
import { portalAds } from '../game/ads';

// The caller owns the per-round claim so reopening Pause never resets it.
export function RainOffer({claimed, grant}: {claimed: boolean; grant: () => void}) {
  const pending = useRef(false);
  const [failed, setFailed] = useState(false);
  if (claimed) return <strong role="status">+1 Rain added</strong>;
  if (portalAds.getPlatform() !== 'playgama' || !portalAds.isRewardedAvailable()) return null;
  async function claim() {
    if (pending.current || portalAds.busy) return;
    pending.current = true;
    setFailed(false);
    try {
      if (await portalAds.showRewardedAd('rain_refill')) grant();
      else setFailed(true);
    } finally {
      pending.current = false;
    }
  }
  return <>
    <button type="button" className="rain-offer" onClick={claim}>Watch ad · +1 Rain</button>
    {failed && <small role="status">Ad incomplete. No Rain added.</small>}
  </>;
}
