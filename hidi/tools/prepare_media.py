#!/usr/bin/env python3
"""Turn generated rollouts into the video files the HiDi page expects.

  python3 tools/prepare_media.py explore ~/scp/opendv_weather_generations
  python3 tools/prepare_media.py wall    ~/scp/supplementary_videos

explore: reads tools/explore_clips.txt ("<file> <condition> ...") and the source layout
         <src>/<model>/<condition>/<file>, writes
         public/media/explore/<condition>/<clip-id>/<model>.mp4  (518x280, 10 fps, 16 s, keyframe/1 s)
         public/media/explore/manifest.json
         Clip folders no longer listed are moved out of public/ to hidi/.unused_media/.
wall:    24 HiDi clips from <src>/hidi/*.mp4 -> public/media/wall/01.mp4 … 24.mp4 (336 px wide)
Existing outputs are skipped, so it can be re-run (or run in chunks with --limit).
"""
import argparse, json, pathlib, shutil, subprocess, sys

MODELS = {  # source folder -> key used by the page (explore.js)
    'hidi': 'hidi', 'orbis2': 'orbis2', 'orbis': 'orbis', 'cosmos25': 'cosmos25',
    'cosmos3_nano': 'cosmos3nano', 'epona': 'epona', 'vista': 'vista',
}
W, H, FPS, DUR = 518, 280, 10, 16
HIDI = pathlib.Path(__file__).resolve().parent.parent
MEDIA = HIDI / 'public' / 'media'
CLIPS = HIDI / 'tools' / 'explore_clips.txt'

def ff(args):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)

def explore_encode(src, dst):
    # cover 518x280 + centre-crop, 10 fps, hold the last frame if short (Orbis is 15.7 s),
    # cut to exactly 16 s so all seven videos of a clip loop in sync
    vf = (f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},'
          f'tpad=stop_mode=clone:stop_duration=1,setsar=1')
    ff(['-i', str(src), '-vf', vf, '-t', str(DUR), '-an', '-c:v', 'libx264', '-preset', 'slow',
        '-crf', '26', '-g', str(FPS), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(dst)])

def wall_encode(src, dst):
    ff(['-i', str(src), '-vf', 'scale=336:-2,fps=10,setsar=1', '-t', str(DUR), '-an',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '30', '-g', '20', '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart', str(dst)])

def explore(src, limit):
    clips = []
    for line in CLIPS.read_text().splitlines():
        if line.strip() and not line.startswith('#'):
            name, cond = line.split()[:2]
            clips.append((name, cond, name.removeprefix('genad_video_').removesuffix('.mp4')))
    manifest, done = {}, 0
    for name, cond, cid in clips:
        manifest.setdefault(cond, []).append(cid)
        for folder, key in MODELS.items():
            dst = MEDIA / 'explore' / cond / cid / f'{key}.mp4'
            if dst.exists() or (limit and done >= limit):
                continue
            dst.parent.mkdir(parents=True, exist_ok=True)
            explore_encode(src / folder / cond / name, dst)
            done += 1
            print('explore', cond, cid, key, flush=True)
    (MEDIA / 'explore' / 'manifest.json').write_text(json.dumps(manifest, indent=1) + '\n')
    # move clip folders that are no longer listed out of the deployed directory
    keep = {(c, i) for c, ids in manifest.items() for i in ids}
    for d in sorted((MEDIA / 'explore').glob('*/*')):
        if d.is_dir() and (d.parent.name, d.name) not in keep:
            target = HIDI / '.unused_media' / 'explore' / d.parent.name / d.name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(d), str(target))
            print('moved out', d.parent.name, d.name)
    return done

def wall(src, limit):
    picks = sorted((src / 'hidi').glob('*.mp4'))[:24]
    (MEDIA / 'wall').mkdir(parents=True, exist_ok=True)
    done = 0
    for i, p in enumerate(picks, 1):
        dst = MEDIA / 'wall' / f'{i:02d}.mp4'
        if dst.exists() or (limit and done >= limit):
            continue
        wall_encode(p, dst)
        done += 1
    return done

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('what', choices=['explore', 'wall'])
    ap.add_argument('src', type=pathlib.Path)
    ap.add_argument('--limit', type=int, default=0, help='max encodes this run (0 = all)')
    a = ap.parse_args()
    n = (explore if a.what == 'explore' else wall)(a.src.expanduser(), a.limit)
    print('encoded', n)
