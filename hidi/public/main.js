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
