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
  const playgama = await initPlaygamaRuntime();
  if (playgama) setGameLoadingProgress(45);

  // Dynamic import keeps the game bundle itself from loading until Bridge
  // initialization has finished on Playgama.
  const { default: App } = await import('./App');
  if (playgama) setGameLoadingProgress(80);

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void boot();
