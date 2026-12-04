#!/usr/bin/env python3
"""Turn the supplementary generations into the files the HiDi page expects.

  python3 tools/prepare_media.py /path/to/supplementary_videos [--only explore|wall] [--model hidi]

Source layout:  <src>/<model>/<clip>.mp4  and  <src>/common_videos.txt  ("<clip>.mp4 <condition>")
Writes:
  public/media/explore/<condition>/<clip-id>/<model>.mp4   518x280, 10 fps, 16 s, keyframe every 1 s
  public/media/explore/manifest.json
  public/media/wall/01.mp4 … 24.mp4                          HiDi only, 336 px wide, small
Existing outputs are skipped, so it can be re-run in chunks.
"""
import argparse, json, pathlib, subprocess, sys

MODELS = {  # source folder -> key used by the page (explore.js)
    'hidi': 'hidi', 'orbis2': 'orbis2', 'orbis': 'orbis', 'cosmos25': 'cosmos25',
    'cosmos3_nano': 'cosmos3nano', 'epona': 'epona', 'vista': 'vista',
}
W, H, FPS, DUR = 518, 280, 10, 16
ROOT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'media'

def ff(args):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)

def explore_encode(src, dst):
    # scale to cover 518x280, centre-crop, 10 fps, pad short clips (Orbis is 15.7 s) by holding
    # the last frame, cut to exactly 16 s so all seven videos of a clip loop in sync
    vf = (f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},'
          f'tpad=stop_mode=clone:stop_duration=1,setsar=1')
    ff(['-i', str(src), '-vf', vf, '-t', str(DUR), '-an', '-c:v', 'libx264', '-preset', 'slow',
        '-crf', '26', '-g', str(FPS), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(dst)])

def wall_encode(src, dst):
    ff(['-i', str(src), '-vf', 'scale=336:-2,fps=10,setsar=1', '-t', str(DUR), '-an',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-g', '20', '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart', str(dst)])

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src', type=pathlib.Path)
    ap.add_argument('--only', choices=['explore', 'wall'])
    ap.add_argument('--model')
    ap.add_argument('--limit', type=int, default=0, help='max encodes this run (0 = all)')
    a = ap.parse_args()

    common = []
    for line in (a.src / 'common_videos.txt').read_text().splitlines():
        if line.strip() and not line.startswith('#'):
            name, cond = line.split()[:2]
            common.append((name, cond))

    done = 0
    def budget():
        return a.limit and done >= a.limit

    if a.only in (None, 'explore'):
        manifest = {}
        for name, cond in common:
            cid = name.removeprefix('genad_video_').removesuffix('.mp4')
            manifest.setdefault(cond, []).append(cid)
            for folder, key in MODELS.items():
                if a.model and a.model not in (folder, key):
                    continue
                dst = ROOT / 'explore' / cond / cid / f'{key}.mp4'
                if dst.exists() or budget():
                    continue
                dst.parent.mkdir(parents=True, exist_ok=True)
                explore_encode(a.src / folder / name, dst)
                done += 1
                print('explore', cond, cid, key, flush=True)
        (ROOT / 'explore').mkdir(parents=True, exist_ok=True)
        (ROOT / 'explore' / 'manifest.json').write_text(json.dumps(manifest, indent=1) + '\n')

    if a.only in (None, 'wall'):
        # 24 HiDi clips: the HiDi-only extras first, then common clips from the rarer conditions
        common_names = {n for n, _ in common}
        extras = sorted(p.name for p in (a.src / 'hidi').glob('*.mp4') if p.name not in common_names)
        order = ['snow', 'fog', 'twilight', 'rain', 'snow_roadside', 'clear_day']
        rest = [n for c in order for n, cc in common if cc == c]
        picks = (extras + rest)[:24]
        (ROOT / 'wall').mkdir(parents=True, exist_ok=True)
        for i, name in enumerate(picks, 1):
            dst = ROOT / 'wall' / f'{i:02d}.mp4'
            if dst.exists() or budget():
                continue
            wall_encode(a.src / 'hidi' / name, dst)
            done += 1
            print('wall', i, name, flush=True)
    print('encoded', done)

if __name__ == '__main__':
    main()
