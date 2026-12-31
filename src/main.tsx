import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { initPlaygamaRuntime, setGameLoadingProgress } from './game/playgama';

/**
 * Startup order on Playgama is mandatory: load and initialize Bridge before
 * the game code/assets load, report loading progress, then report game_ready
 * from App after the first playable frame is on screen.
 * Other portal builds have no window.bridge; initPlaygamaRuntime() resolves
 * false immediately and the game boots exactly as before.
 */
async function boot() {
  const fonts = document.querySelector<HTMLLinkElement>('#garden-fonts');
  if (fonts) fonts.media = 'all';
  const status = document.querySelector<HTMLElement>('#root [role=status]');
  const describe = (text: string) => { if (status) status.textContent = text; };
  if (document.documentElement.dataset.portal === 'playgama') describe('Connecting to Playgama…');
  // Download the UI while Bridge reads saves, but render only after storage resolves.
  let loading: Promise<typeof import('./App')> | undefined;
  const load = () => loading ??= import('./App');
  const playgama = await initPlaygamaRuntime(() => {
    describe('Opening your saved garden…');
    setGameLoadingProgress(20);
    void load().catch(() => {}); // The awaited load below handles errors.
  });
  if (playgama) setGameLoadingProgress(45);

  // Dynamic import keeps the game bundle itself from loading until Bridge
  // initialization has finished on Playgama.
  describe('Growing your garden…');
  const { default: App } = await load();
  if (playgama) setGameLoadingProgress(80);

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void boot().catch(() => {
  const retry = document.createElement('button');
  retry.textContent = 'Garden could not load. Tap to retry';
  retry.onclick = () => location.reload();
  document.getElementById('root')?.replaceChildren(retry);
});
