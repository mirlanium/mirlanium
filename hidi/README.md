# hidi.mirlanium.com

Project page for HiDi. Plain static files in `public/`, deployed as an assets-only
Cloudflare Worker named `hidi`, separate from the main mirlanium.com site.

## Keep it private (do this BEFORE the first deploy)

1. Cloudflare dashboard → Zero Trust → Access → Applications → Add an application → Self-hosted.
2. Application domain: `hidi.mirlanium.com`.
3. Policy: Action **Allow**, Include → **Emails** → your address.
4. Login method: One-time PIN (default) is enough.

Visitors then get a Cloudflare login wall; only your email receives a code.
`workers_dev` and `preview_urls` are off in `wrangler.jsonc`, so there is no
unprotected `*.workers.dev` address. Every response also carries `X-Robots-Tag: noindex`.

## Deploy

```bash
cd hidi
npx wrangler login      # once
npx wrangler deploy     # creates the Worker + hidi.mirlanium.com DNS record
```

## Local preview

```bash
cd hidi && npx wrangler dev   # http://localhost:8787
```

## Adding videos

Put an MP4 in `public/media/` (or R2 later for big files; Workers assets cap at 25 MiB
per file) and set `data-src="/media/<file>.mp4"` on the matching `<video>`.
Dataset tabs read `window.HIDI_GALLERY = { bdd: [...], nuplan: [...], turns: [...], nuscenes: [...] }`.
Encode H.264, muted, ~2–6 Mbit/s:
`ffmpeg -i in.mp4 -c:v libx264 -crf 23 -preset slow -pix_fmt yuv420p -an -movflags +faststart out.mp4`

## Background video wall

24 looping clips fill the page background (6 × 4 on desktop, first 8 as 2 × 4 on phones).
Drop them in `public/media/wall/` named `01.mp4` … `24.mp4`. Keep them small, they all play at once:

```bash
mkdir -p public/media/wall
i=1; for f in /path/to/rollouts/*.mp4; do
  n=$(printf %02d $i)
  ffmpeg -y -i "$f" -t 8 -vf "scale=336:196,fps=10" -c:v libx264 -crf 30 -preset slow \
    -pix_fmt yuv420p -an -movflags +faststart public/media/wall/$n.mp4
  i=$((i+1)); [ $i -gt 24 ] && break
done
```

~8 s, 336×196, no audio → roughly 200–400 KB each. Grid size and veil strength are at the
top of `public/main.js` (`WALL`).

## Going public (after the preprint)

- Delete the Access application (or set its policy to Everyone).
- Remove the draft banner in `index.html`, the `robots` meta tag, and `public/_headers`.
- Add the HiDi entry on mirlanium.com/research.
- Never mention CVPR / "under review" on the page until acceptance.
