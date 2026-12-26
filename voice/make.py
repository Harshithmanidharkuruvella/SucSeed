"""Builds the tour audio and caption timings. Run: npm run voice

For each section it uses, in this order:
  1. voice/my-recordings/<section id>.(m4a|mp3|wav|aac|webm)
  2. Kokoro, an open AI voice that runs on this computer (voice/kokoro)
Options: VOICE=am_michael SPEED=0.86 npm run voice
"""
import hashlib, json, os, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'public', 'voice'); KOKORO = os.path.join(HERE, 'kokoro'); LINES = os.path.join(KOKORO, 'lines')
VOICE = os.environ.get('VOICE', 'af_heart'); SPEED = float(os.environ.get('SPEED', '0.86'))
GAP, END = 0.6, 1.0          # pause after a line, and after a section
def run(*a): return subprocess.run(a, check=True, capture_output=True, text=True).stdout
def dur(f): return float(run('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f))
TRIM = 'silenceremove=start_periods=1:start_threshold=-50dB'; CLEAN = f'{TRIM},areverse,{TRIM},areverse'
def mp3(src, dst): run('ffmpeg', '-y', '-i', src, '-af', 'highpass=f=70,equalizer=f=3200:t=q:w=1.1:g=1.5,loudnorm=I=-16:TP=-1.5:LRA=7', '-ar', '44100', '-ac', '1', '-b:a', '128k', dst)
def recording(s): return next((p for e in ('m4a', 'mp3', 'wav', 'aac', 'webm') if os.path.exists(p := os.path.join(HERE, 'my-recordings', f"{s['id']}.{e}"))), None)
def spoken(l):
    text = l.get('say', l['text']); key = hashlib.sha1(f'{VOICE}|{SPEED}|{text}'.encode()).hexdigest()[:16]
    return {'text': text, 'voice': VOICE, 'speed': SPEED, 'out': os.path.join(LINES, key + '.wav')}
def build(s):
    dst = os.path.join(OUT, s['id'] + '.mp3'); mine = recording(s); lines = [{k: v for k, v in l.items() if k != 'say'} for l in s['lines']]
    with tempfile.TemporaryDirectory() as t:
        if mine:
            clean = os.path.join(t, 'c.wav'); run('ffmpeg', '-y', '-i', mine, '-af', CLEAN, '-ac', '1', '-ar', '44100', clean); mp3(clean, dst)
            total = dur(dst); words = [len(l['text'].split()) for l in lines]; at = 0   # captions follow word count
            for l, w in zip(lines, words): l['t'] = round(at, 2); at += total * w / sum(words)
        else:
            parts, at = [], 0
            for i, l in enumerate(s['lines']):
                wav = os.path.join(t, f'{i}.wav')
                run('ffmpeg', '-y', '-i', spoken(l)['out'], '-af', f'{CLEAN},apad=pad_dur={GAP if i < len(lines) - 1 else END}', '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', wav)
                lines[i]['t'] = round(at, 2); at += dur(wav); parts.append(wav)
            lst = os.path.join(t, 'l.txt'); open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts)); full = os.path.join(t, 'f.wav')
            run('ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', full); mp3(full, dst)
    return {'id': s['id'], 'title': s['title'], 'dur': round(dur(dst), 2), 'own': bool(mine), 'lines': lines}

script = json.load(open(os.path.join(HERE, 'script.json'))); os.makedirs(OUT, exist_ok=True); os.makedirs(LINES, exist_ok=True)
jobs = [spoken(l) for s in script if not recording(s) for l in s['lines']]
if any(not os.path.exists(j['out']) for j in jobs):
    path = os.path.join(LINES, 'jobs.json'); json.dump(jobs, open(path, 'w'))
    procs = [subprocess.Popen(['node', 'speak.js', path, str(i), '2'], cwd=KOKORO) for i in range(2)]
    if any([p.wait() for p in procs]): raise SystemExit('Kokoro could not speak every line.')
with ThreadPoolExecutor(8) as pool: sections = list(pool.map(build, script))
sheet = ['# Voice script\n\nRecord one file per section and save it in `my-recordings` with the name shown. Then run `npm run voice`.\n']
for s, r in zip(script, sections):
    sheet.append(f"\n## {s['title']}\nFile name: `{s['id']}.m4a`\n\n" + '\n\n'.join(l['text'] for l in s['lines']) + '\n')
    print(f"{s['id']:14} {r['dur']:6.1f}s  {'your recording' if r['own'] else VOICE}")
json.dump(sections, open(os.path.join(ROOT, 'src', 'tour.json'), 'w'), ensure_ascii=False, indent=1)
open(os.path.join(HERE, 'script.md'), 'w').write(''.join(sheet)); print('total', round(sum(s['dur'] for s in sections)), 'seconds')
