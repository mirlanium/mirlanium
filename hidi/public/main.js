// ─── Background video wall ───────────────────────────────────────────
// Put clips at /media/wall/01.mp4 … 24.mp4. Missing files just show an empty tile.
const WALL = {
  desktop: { cols: 6, rows: 4 },   // 24 videos
  mobile: { cols: 2, rows: 4 },    // first 8 videos on phones
  src: (i) => `/media/wall/${String(i).padStart(2, '0')}.mp4`,
  veilTop: 0.68,    // how much the page colour covers the wall at the top (0 = none, 1 = hidden)
  veilScrolled: 0.9 // ... once you scroll past the hero
};
(() => {
  const wall = document.querySelector('.wall');
  const veil = document.querySelector('.wall-veil');
  if (!wall) return;
  const { cols, rows } = matchMedia('(max-width: 720px)').matches ? WALL.mobile : WALL.desktop;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  wall.style.setProperty('--cols', cols);
  wall.style.setProperty('--rows', rows);
  const vids = [];
  for (let i = 1; i <= cols * rows; i++) {
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.preload = still ? 'metadata' : 'auto';
    v.src = WALL.src(i) + (still ? '#t=0.5' : '');
    // start each loop at a random point so the wall never pulses in sync
    v.addEventListener('loadedmetadata', () => {
      if (!still && v.duration) v.currentTime = Math.random() * v.duration;
      if (!still) v.play().catch(() => {});
    }, { once: true });
    wall.appendChild(v);
    vids.push(v);
  }
  document.addEventListener('visibilitychange', () => {
    if (still) return;
    vids.forEach((v) => (document.hidden ? v.pause() : v.play().catch(() => {})));
  });
  if (veil) {
    let ticking = false;
    const update = () => {
      const t = Math.min(1, window.scrollY / (window.innerHeight * 0.6));
      veil.style.setProperty('--veil', (WALL.veilTop + (WALL.veilScrolled - WALL.veilTop) * t).toFixed(3));
      ticking = false;
    };
    update();
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  }
})();

// HiDi project page: lazy video loading, rollout clocks, synced comparison, tabs, bibtex copy.

// Lazy-load: <video data-src="/media/x.mp4"> starts loading when scrolled into view.
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const v = e.target;
    if (e.isIntersecting) {
      if (v.dataset.src && !v.src) {
        v.src = v.dataset.src;
        v.closest('.video-frame')?.classList.add('has-video');
      }
      if (v.src && v.loop) v.play().catch(() => {});
    } else if (v.src && v.loop) {
      v.pause();
    }
  }
}, { rootMargin: '200px' });
document.querySelectorAll('video[data-src]').forEach((v) => io.observe(v));

// Running clock overlay for rollouts.
const fmt = (s) => {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `t = ${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};
document.querySelectorAll('.video-frame[data-clock]').forEach((f) => {
  const v = f.querySelector('video'), c = f.querySelector('.clock');
  if (v && c) v.addEventListener('timeupdate', () => (c.textContent = fmt(v.currentTime)));
});

// Synced comparison: one play button and one scrubber drive every row.
// Hidden until at least one row has a video source.
document.querySelectorAll('[data-sync]').forEach((box) => {
  if (![...box.querySelectorAll('video')].some((v) => v.dataset.src)) { box.hidden = true; return; }
  const vids = [...box.querySelectorAll('video')];
  const btn = box.querySelector('.play');
  const range = box.querySelector('input[type=range]');
  const time = box.querySelector('.time');
  const lead = () => vids.find((v) => v.src) || null;
  const ensureLoaded = () => vids.forEach((v) => {
    if (v.dataset.src && !v.src) { v.src = v.dataset.src; v.closest('.video-frame')?.classList.add('has-video'); }
  });

  btn.addEventListener('click', () => {
    ensureLoaded();
    const l = lead();
    if (!l) return;
    if (l.paused) { vids.forEach((v) => v.src && v.play().catch(() => {})); btn.textContent = 'pause'; }
    else { vids.forEach((v) => v.pause()); btn.textContent = 'play'; }
  });

  range.addEventListener('input', () => {
    ensureLoaded();
    const l = lead();
    if (!l || !l.duration) return;
    const t = (range.value / 1000) * l.duration;
    vids.forEach((v) => { if (v.src) v.currentTime = t; });
    time.textContent = `${t.toFixed(1)} s`;
  });

  vids.forEach((v) => v.addEventListener('timeupdate', () => {
    if (v !== lead() || !v.duration) return;
    range.value = (v.currentTime / v.duration) * 1000;
    time.textContent = `${v.currentTime.toFixed(1)} s`;
    // keep followers within 0.1 s of the leader
    vids.forEach((o) => { if (o !== v && o.src && Math.abs(o.currentTime - v.currentTime) > 0.1) o.currentTime = v.currentTime; });
  }));
});

// Dataset tabs (swap data-src per dataset once videos exist; see README).
document.querySelectorAll('[data-tabs]').forEach((tabs) => {
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    tabs.querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    const panel = document.querySelector(`[data-panel="${tabs.dataset.tabs}"]`);
    const set = (window.HIDI_GALLERY || {})[b.dataset.tab] || [];
    panel?.querySelectorAll('video').forEach((v, i) => {
      if (!set[i]) return;
      v.dataset.src = set[i]; v.src = set[i];
      v.closest('.video-frame')?.classList.add('has-video');
      v.play().catch(() => {});
    });
  });
});

// Copy BibTeX.
document.querySelectorAll('.bib .copy').forEach((b) => b.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(b.parentElement.querySelector('pre').textContent);
    b.textContent = 'copied';
    setTimeout(() => (b.textContent = 'copy'), 1500);
  } catch { /* clipboard unavailable */ }
}));
