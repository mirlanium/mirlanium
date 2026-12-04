// ─── Condition explorer: HiDi vs a baseline, split-screen with a draggable divider ───
//
// Videos live at  /media/explore/<scenario>/<clip>/<model>.mp4
// and the clips available per scenario are listed in /media/explore/manifest.json:
//   { "rain": ["001", "002"], "snow": ["004"], ... }
// All seven videos of one clip must share resolution, frame rate and length (see README).

const EXPLORE = {
  root: '/media/explore',
  hidi: { key: 'hidi', label: 'HiDi' },
  baselines: [
    { key: 'orbis2', label: 'Orbis 2' },
    { key: 'orbis', label: 'Orbis' },
    { key: 'cosmos25', label: 'Cosmos 2.5' },
    { key: 'cosmos3nano', label: 'Cosmos 3 Nano' },
    { key: 'epona', label: 'Epona' },
    { key: 'vista', label: 'Vista' },
  ],
  scenarios: [
    { key: 'rain', label: 'Rain' },
    { key: 'snow', label: 'Snow' },
    { key: 'fog', label: 'Fog' },
    { key: 'night', label: 'Night' },
    { key: 'clear_day', label: 'Clear day' },
    { key: 'wet_road', label: 'Wet road' },
    { key: 'twilight', label: 'Twilight' },
    { key: 'snow_roadside', label: 'Snowy roadside' },
  ],
};

// manifest is fetched once and shared by the explorer and the gallery
let manifestPromise = null;
const getManifest = () => (manifestPromise ||= fetch(`${EXPLORE.root}/manifest.json`, { cache: 'no-cache' })
  .then((r) => (r.ok ? r.json() : {}))
  .catch(() => ({})));

(() => {
  const root = document.querySelector('[data-explorer]');
  if (!root) return;

  const $ = (s) => root.querySelector(s);
  const frame = $('.ex-frame');
  const vHidi = $('.ex-hidi');
  const vBase = $('.ex-base');
  const divider = $('.ex-divider');
  const labelBase = $('.ex-label.right');
  const msg = $('.ex-msg');
  const clock = $('.ex-frame .clock');
  const playBtn = $('.ex-play');
  const seek = $('.ex-seek');
  const timeEl = $('.ex-time');
  const clipEl = $('.ex-clip');

  // build the chips
  const vsBox = $('.ex-vs');
  EXPLORE.baselines.forEach((b, i) => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'chip'; el.dataset.model = b.key; el.textContent = b.label;
    el.setAttribute('aria-pressed', String(i === 0));
    vsBox.appendChild(el);
  });
  const scBox = $('.ex-scenarios');
  EXPLORE.scenarios.forEach((s, i) => {
    const el = document.createElement('button');
    el.type = 'button'; el.dataset.scenario = s.key; el.textContent = s.label;
    el.setAttribute('aria-pressed', String(i === 0));
    scBox.appendChild(el);
  });

  let manifest = null;
  const state = { scenario: EXPLORE.scenarios[0].key, base: EXPLORE.baselines[0].key, clip: null, playing: true };
  const url = (model) => `${EXPLORE.root}/${state.scenario}/${state.clip}/${model}.mp4`;

  const showMsg = (text) => { msg.textContent = text; msg.hidden = !text; };
  const loaded = (v) => new Promise((res, rej) => {
    if (v.readyState >= 2) return res();
    const ok = () => { off(); res(); };
    const bad = () => { off(); rej(new Error('load')); };
    const off = () => { v.removeEventListener('loadeddata', ok); v.removeEventListener('error', bad); };
    v.addEventListener('loadeddata', ok); v.addEventListener('error', bad);
  });
  const play = () => {
    if (!state.playing) return;
    vHidi.play().catch(() => {}); vBase.play().catch(() => {});
  };

  // ── loading ──
  async function loadClip(pickNew = true) {
    const clips = manifest?.[state.scenario] || [];
    if (!clips.length) { state.clip = null; vHidi.removeAttribute('src'); vBase.removeAttribute('src'); vHidi.load(); vBase.load(); clipEl.textContent = ''; showMsg('No clips for this condition yet'); return; }
    if (pickNew || !state.clip) {
      const others = clips.filter((c) => c !== state.clip);
      state.clip = (others.length ? others : clips)[Math.floor(Math.random() * (others.length || clips.length))];
    }
    clipEl.textContent = `clip ${state.clip} of ${clips.length}`;
    showMsg('loading…');
    vHidi.src = url(EXPLORE.hidi.key);
    vBase.src = url(state.base);
    try {
      await Promise.all([loaded(vHidi), loaded(vBase)]);
      vHidi.currentTime = 0; vBase.currentTime = 0;
      showMsg(''); play();
    } catch { showMsg('This clip is not available yet'); }
  }

  async function switchBaseline(key) {
    state.base = key;
    labelBase.textContent = EXPLORE.baselines.find((b) => b.key === key).label;
    if (!state.clip) return;
    const t = vHidi.currentTime;
    vBase.src = url(key);
    try {
      await loaded(vBase);
      vBase.currentTime = t; showMsg(''); play();
    } catch { showMsg('This baseline is not available for this clip yet'); }
  }

  // ── chips ──
  vsBox.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-model]');
    if (!b || b.dataset.model === state.base) return;
    vsBox.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    switchBaseline(b.dataset.model);
  });
  scBox.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-scenario]');
    if (!b) return;
    scBox.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    state.scenario = b.dataset.scenario; state.clip = null;
    loadClip();
  });
  $('.ex-next').addEventListener('click', () => loadClip(true));

  // ── divider ──
  const setPos = (p) => {
    p = Math.max(0, Math.min(100, p));
    frame.style.setProperty('--pos', `${p}%`);
    divider.setAttribute('aria-valuenow', String(Math.round(p)));
  };
  const fromEvent = (e) => {
    const r = frame.getBoundingClientRect();
    setPos(((e.clientX - r.left) / r.width) * 100);
  };
  let dragging = false;
  frame.addEventListener('pointerdown', (e) => { dragging = true; frame.setPointerCapture(e.pointerId); fromEvent(e); });
  frame.addEventListener('pointermove', (e) => { if (dragging) fromEvent(e); });
  ['pointerup', 'pointercancel'].forEach((t) => frame.addEventListener(t, () => (dragging = false)));
  divider.addEventListener('keydown', (e) => {
    const now = parseFloat(divider.getAttribute('aria-valuenow'));
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowLeft') { setPos(now - step); e.preventDefault(); }
    if (e.key === 'ArrowRight') { setPos(now + step); e.preventDefault(); }
    if (e.key === 'Home') { setPos(0); e.preventDefault(); }
    if (e.key === 'End') { setPos(100); e.preventDefault(); }
  });
  setPos(50);

  // ── playback: HiDi is the master clock, the baseline follows ──
  playBtn.addEventListener('click', () => {
    state.playing = !state.playing;
    playBtn.textContent = state.playing ? 'pause' : 'play';
    if (state.playing) play(); else { vHidi.pause(); vBase.pause(); }
  });
  vHidi.addEventListener('ended', () => {
    vHidi.currentTime = 0; vBase.currentTime = 0; play();
  });
  seek.addEventListener('input', () => {
    if (!vHidi.duration) return;
    const t = (seek.value / 1000) * vHidi.duration;
    vHidi.currentTime = t; vBase.currentTime = t;
  });
  const tick = () => {
    const t = vHidi.currentTime || 0;
    if (vHidi.duration) seek.value = (t / vHidi.duration) * 1000;
    timeEl.textContent = `${t.toFixed(1)} / ${(vHidi.duration || 16).toFixed(0)} s`;
    clock.textContent = `t = ${t.toFixed(1)} s`;
    if (!vHidi.paused && vBase.readyState >= 2 && Math.abs(vBase.currentTime - t) > 0.08) vBase.currentTime = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  // ── start only when the section is on screen; pause when it leaves ──
  let started = false;
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) {
      if (!started) {
        started = true;
        getManifest().then((m) => {
          manifest = m;
          // only offer conditions that have clips; start on the first one that does
          const has = (k) => (m[k] || []).length > 0;
          scBox.querySelectorAll('button').forEach((b) => (b.hidden = !has(b.dataset.scenario)));
          if (!has(state.scenario)) {
            const first = EXPLORE.scenarios.find((sc) => has(sc.key));
            if (first) state.scenario = first.key;
          }
          scBox.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scenario === state.scenario)));
          loadClip();
        });
      } else play();
    } else { vHidi.pause(); vBase.pause(); }
  }, { rootMargin: '100px' }).observe(root);
})();

// ─── Section 01 gallery: four HiDi rollouts per condition, same files as the explorer ───
(() => {
  const sec = document.querySelector('[data-gallery]');
  if (!sec) return;
  const tabs = sec.querySelector('.tabs');
  const grid = sec.querySelector('.gallery-grid');
  const PER_TAB = 4;
  const fmt = (t) => `t = ${t.toFixed(1)} s`;

  getManifest().then((m) => {
    const conds = EXPLORE.scenarios.filter((s) => (m[s.key] || []).length);
    if (!conds.length) return;           // nothing uploaded yet: section stays hidden
    sec.hidden = false;

    const tiles = [];
    for (let i = 0; i < PER_TAB; i++) {
      const f = document.createElement('div');
      f.className = 'video-frame has-video';
      f.innerHTML = '<video muted loop playsinline preload="none"></video><span class="clock">t = 0.0 s</span>';
      const v = f.querySelector('video'), c = f.querySelector('.clock');
      v.addEventListener('timeupdate', () => (c.textContent = fmt(v.currentTime)));
      v.addEventListener('error', () => (f.hidden = true));
      grid.appendChild(f);
      tiles.push(v);
    }
    let visible = false;
    const show = (key) => {
      tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === key)));
      const clips = m[key].slice(0, PER_TAB);
      tiles.forEach((v, i) => {
        const f = v.parentElement;
        if (!clips[i]) { f.hidden = true; v.removeAttribute('src'); return; }
        f.hidden = false;
        v.preload = 'auto';
        v.src = `${EXPLORE.root}/${key}/${clips[i]}/${EXPLORE.hidi.key}.mp4`;
        if (visible) v.play().catch(() => {});
      });
    };
    conds.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.tab = c.key; b.textContent = c.label;
      b.setAttribute('aria-selected', String(i === 0));
      tabs.appendChild(b);
    });
    tabs.addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) show(b.dataset.tab); });

    let started = false;
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !started) { started = true; show(conds[0].key); }
      tiles.forEach((v) => (visible && v.src ? v.play().catch(() => {}) : v.pause()));
    }, { rootMargin: '200px' }).observe(sec);
  });
})();
