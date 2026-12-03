// ─── Background video wall ───────────────────────────────────────────
// Put clips at /media/wall/01.mp4 … 24.mp4. Missing tiles stay blank; no 01.mp4 → no wall.
// The wall covers the top of the page down to just below the affiliations.
const WALL = {
  desktop: { cols: 6, rows: 4 },   // 24 videos
  mobile: { cols: 2, rows: 4 },    // first 8 videos on phones
  src: (i) => `/media/wall/${String(i).padStart(2, '0')}.mp4`,
  veil: 0.68,        // page colour over the videos (0 = none, 1 = hidden)
  below: '.affil',   // the wall ends this many px under this element:
  gap: 28,
};
(() => {
  const wall = document.querySelector('.wall');
  const grid = wall?.querySelector('.wall-grid');
  if (!grid) return;
  const { cols, rows } = matchMedia('(max-width: 720px)').matches ? WALL.mobile : WALL.desktop;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  grid.style.setProperty('--cols', cols);
  grid.style.setProperty('--rows', rows);
  wall.style.setProperty('--veil', WALL.veil);

  const size = () => {
    const anchor = document.querySelector(WALL.below);
    if (!anchor) return;
    const h = anchor.getBoundingClientRect().bottom + window.scrollY + WALL.gap;
    wall.style.setProperty('--wall-h', `${Math.round(h)}px`);
    grid.style.setProperty('--wall-h', `${Math.round(h)}px`);
  };
  size();
  addEventListener('resize', size);
  document.fonts?.ready.then(size);

  // no clips uploaded yet → no wall at all (instead of a grid of empty tiles)
  fetch(WALL.src(1), { method: 'HEAD' }).then((r) => { if (!r.ok) wall.hidden = true; }).catch(() => {});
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
    v.addEventListener('error', () => (v.style.visibility = 'hidden'));
    grid.appendChild(v);
    vids.push(v);
  }
  // pause when the tab is hidden or the wall is scrolled out of view
  let onScreen = true;
  const sync = () => vids.forEach((v) => (!still && onScreen && !document.hidden ? v.play().catch(() => {}) : v.pause()));
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }).observe(wall);
  document.addEventListener('visibilitychange', sync);
})();

// HiDi project page: links, lazy video loading, rollout clocks, bibtex copy.

// ─── Links: fill these in at release and every "soon" turns into a link ───
const LINKS = {
  paper: '',   // e.g. 'https://arxiv.org/abs/XXXX.XXXXX'
  code: '',    // e.g. 'https://github.com/<you>/hidi'
  models: '',  // e.g. 'https://huggingface.co/<you>/HiDi'
};
const LINK_LABEL = { paper: 'arXiv ↗', code: 'GitHub ↗', models: 'Hugging Face ↗' };
document.querySelectorAll('[data-link]').forEach((el) => {
  const href = LINKS[el.dataset.link];
  if (!href) return;
  if (el.tagName === 'A') {
    el.href = href; el.classList.remove('disabled'); el.removeAttribute('aria-disabled');
  } else {
    el.innerHTML = '';
    const a = document.createElement('a');
    a.href = href; a.textContent = LINK_LABEL[el.dataset.link];
    el.appendChild(a);
  }
});

// ─── Fixed-path videos: hide the ones whose file is not uploaded yet ───
// A grid marked data-media-grid disappears entirely when none of its videos exist.
const probe = (url) => fetch(url, { method: 'HEAD' }).then((r) => r.ok).catch(() => false);
document.querySelectorAll('[data-media-grid]').forEach(async (grid) => {
  const vids = [...grid.querySelectorAll('video[data-src]')];
  const ok = await Promise.all(vids.map((v) => probe(v.dataset.src)));
  vids.forEach((v, i) => { if (!ok[i]) (v.closest('figure') || v.closest('.video-frame')).hidden = true; });
  if (!ok.some(Boolean)) grid.hidden = true;
});

// ─── Lazy-load: <video data-src="..."> starts loading when scrolled into view ───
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

// ─── Copy BibTeX ───
document.querySelectorAll('.bib .copy').forEach((b) => b.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(b.parentElement.querySelector('pre').textContent);
    b.textContent = 'copied';
    setTimeout(() => (b.textContent = 'copy'), 1500);
  } catch { /* clipboard unavailable */ }
}));
