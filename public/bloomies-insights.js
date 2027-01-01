// Runs in the Blogger document. The iframe owns play, the parent owns consent.
(() => {
  'use strict';
  if (location.origin !== 'https://www.bloomiesgarden.com' || window.bloomiesInsights) return;
  const origin = 'https://bloomies.mustacreations.workers.dev';
  const frame = document.querySelector('#bloomies-home > iframe[src="' + origin + '/"]');
  if (!frame) return;
  window.bloomiesInsights = true;
  const modes = ['classic', 'daily', 'wild'];
  const games = ['four', 'chase', 'pond', 'glow'];
  const recording = () => window.bloomiesAnalytics === true && typeof window.clarity === 'function';

  // The existing round listener already counts game_start and game_replay.
  // Only ad-free runs use activity messages for these two events.
  function track({ name, mode, minigame, outcome }) {
    if (!modes.includes(mode)) return;
    const fields = { game_mode: mode };
    if (['minigame_enter', 'minigame_complete', 'minigame_skip', 'minigame_error'].includes(name)) {
      if (!games.includes(minigame) || mode === 'wild') return;
      if (name === 'minigame_complete' && !['success', 'miss', 'draw'].includes(outcome)) return;
      fields.minigame = minigame;
      if (name !== 'minigame_enter') fields.outcome = name === 'minigame_complete' ? outcome : name.slice(9);
    } else if (!['game_start', 'game_replay', 'game_over'].includes(name)) return;
    function send() { window.dataLayer.push(arguments); }
    if (window.dataLayer) send('event', name, fields);
    if (recording()) {
      window.clarity('event', name);
      if (fields.minigame) window.clarity('event', name + '_' + fields.minigame);
      if (name === 'minigame_complete') window.clarity('event', minigame + '_' + outcome);
      if (name === 'game_over') window.clarity('event', name + '_' + mode);
    }
  }

  const titles = { classic: 'Classic Garden', daily: 'Daily Garden', wild: 'Wild Garden',
    four: 'Connect Four', chase: 'Root Chase', pond: 'Lily Rescue', glow: 'Glow Grove' };
  const phases = {
    TITLE_MENU: 'Choose a garden', PLAYING: 'Playing', PAUSED: 'Paused', GAME_OVER: 'Game over',
    playing: 'Playing', draft: 'Choosing a perk', supernova_fever: 'Supernova', pot_shatter: 'Pot shatter',
    gameover: 'Game over', loading: 'Loading', intro: 'Entering', break: 'Pot breaking', reveal: 'Entering',
    running: 'Running', play: 'Sailing', watch: 'Watch', repeat: 'Repeat', wrong: 'Try again', lit: 'Lit',
    draw: 'Draw', success: 'Success', miss: 'Miss',
    mended: 'Mended', caught: 'Caught', patched: 'Patched', error: 'Loading failed',
    player: 'Your turn', opponent: 'Bramble\u2019s turn', won: 'You won', lost: 'Bramble won'
  };
  const goals = { chase: 6, glow: 3, pond: 4 };
  const colors = ['#985533','#5cba81','#f88aa5','#ffcd37','#ff8439','#f6f1ff','#966bd5',
    '#e94571','#6399dc','#ef81ed','#dfaf2f','#e6dceb'];
  const backgrounds = { four: '#48325d', chase: '#dff1b9', pond: '#9cdeef', glow: '#202048' };
  function add(parent, style, text = '') {
    const node = document.createElement('div');
    node.style.cssText = style;
    node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  // Clarity recreates registered custom elements as empty classes. Only our
  // live constructor sets this internal state. If unsupported, omit the diagram
  // and keep the event stream. Never risk displaying it over the real board.
  function createDiagram() {
    const tag = 'bloomies-replay';
    if (!window.customElements || customElements.get(tag) || !window.ElementInternals ||
        !('states' in ElementInternals.prototype) || !CSS.supports('selector(:state(live))')) return;
    customElements.define(tag, class extends HTMLElement {
      constructor() {
        super();
        this.attachInternals().states.add('live');
      }
    });
    const style = document.createElement('style');
    style.textContent = tag + ':state(live){display:none!important}';
    document.head.appendChild(style);
    const panel = document.createElement(tag);
    panel.setAttribute('aria-hidden', 'true');
    panel.inert = true;
    panel.style.cssText = 'display:flex;position:absolute;left:0;width:100%;pointer-events:none;z-index:1;' +
      'box-sizing:border-box;overflow:hidden;flex-direction:column;align-items:center;justify-content:center;' +
      'gap:8px;background:#fff8ef;color:#41314d;font:600 16px/1.3 system-ui;text-align:center';
    frame.after(panel);
    if (getComputedStyle(panel).display !== 'none') { panel.remove(); return; }
    add(panel, 'font-size:12px;color:#366653;letter-spacing:1px', 'BLOOMIES  /  GAMEPLAY RECONSTRUCTION');
    const heading = add(panel, 'font-size:20px');
    const board = add(panel, 'position:relative;flex:none;border-radius:24px;overflow:hidden;' +
      'box-shadow:inset 0 0 0 5px #50394a28;box-sizing:border-box');
    const menu = add(board, 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px');
    for (const mode of modes) add(menu, 'background:#ffffffad;padding:10px;width:75%;border-radius:16px', titles[mode]);
    const rim = add(board, 'position:absolute;left:3%;top:19.33%;width:94%;border-top:2px dashed #c24e56aa');
    const status = add(panel, 'font-size:16px');
    const slots = [];
    let size;
    return scene => {
      const { view, phase, dots, progress } = scene;
      if (![...modes, ...games].includes(view) || typeof phase !== 'string' || !Object.hasOwn(phases, phase) ||
          !Array.isArray(dots) || dots.length > 81) return;
      const height = frame.offsetHeight;
      const width = Math.min(frame.offsetWidth - 24, (height - 110) * .7, 420);
      const layout = [frame.offsetTop, height, width, view, phase === 'TITLE_MENU'].join('/');
      if (layout !== size) {
        size = layout;
        panel.style.top = frame.offsetTop + 'px';
        panel.style.height = height + 'px';
        board.style.width = width + 'px';
        board.style.height = width / .7 + 'px';
        board.style.background = backgrounds[view] || 'linear-gradient(#fff,#f9dfd4)';
        const atMenu = phase === 'TITLE_MENU';
        menu.style.display = atMenu ? 'flex' : 'none';
        rim.style.display = !atMenu && (view === 'classic' || view === 'daily') ? 'block' : 'none';
        heading.textContent = atMenu ? 'Bloomies Garden' : titles[view];
      }
      const goal = goals[view];
      const meter = goal && Number.isInteger(progress) && progress >= 0 ?
        '   ' + '\u25cf'.repeat(Math.min(goal, progress)) + '\u25cb'.repeat(Math.max(0, goal - progress)) : '';
      const label = phases[phase] + meter;
      if (status.textContent !== label) status.textContent = label;
      // Wild Garden disposes the physics world at game over. Keep its last sampled positions.
      if (view === 'wild' && phase === 'gameover' && !dots.length) return;
      while (slots.length > dots.length) slots.pop().node.remove();
      dots.forEach((dot, index) => {
        const slot = slots[index] ||= { node: add(board, '') };
        if (!Array.isArray(dot) || dot.length !== 4 || !dot.every(Number.isFinite)) return;
        const [x,y,r,c] = dot;
        if (x < -150 || x > 570 || y < -150 || y > 750 || r < 1 || r > 150 || !Number.isInteger(c) || !colors[c]) return;
        const key = dot.join();
        if (slot.key === key) return;
        slot.key = key;
        slot.node.style.cssText = 'position:absolute;box-sizing:border-box;border-radius:50%;' +
          'box-shadow:inset 0 -4px 0 #401f451e,inset 0 2px 0 #ffffff72;border:1px solid #30112c29;' +
          'background:' + colors[c] + ';left:' + (x-r)/4.2 + '%;top:' + (y-r)/6 +
          '%;width:' + 2*r/4.2 + '%;height:' + 2*r/6 + '%';
      });
    };
  }

  let draw;
  window.addEventListener('message', e => {
    if (e.origin !== origin || e.source !== frame.contentWindow || !e.data || !window.bloomiesAnalytics) return;
    if (e.data.type === 'bloomies:activity') track(e.data);
    if (e.data.type === 'bloomies:scene' && recording()) draw?.(e.data);
  });
  function sample() {
    if (!recording() || document.hidden || !frame.isConnected) return;
    if (!draw) draw = createDiagram();
    if (draw) frame.contentWindow?.postMessage('bloomies:sample', origin);
  }
  sample();
  setInterval(sample, 400);
})();
