import sections from './tour.json';

const $ = (s, r = document) => r.querySelector(s);
const starts = sections.reduce((a, s) => [...a, a.at(-1) + s.dur], [0]);
const total = starts.at(-1);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const url = (s) => `${import.meta.env.BASE_URL}voice/${s.id}.mp3`;
const icon = { play: '<path d="M7 4l14 8-14 8z"/>', pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', prev: '<path d="M5 4h3v16H5zM21 4v16L9 12z"/>', next: '<path d="M16 4h3v16h-3zM3 4l12 8-12 8z"/>', close: '<path d="M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z"/>' };
const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icon[n]}</svg>`;

// The narrator: plays each section, moves the page to what is being described and shows captions.
export function createTour({ scrollTo, acts, onLevel, still }) {
  const dock = document.createElement('section');
  dock.className = 'dock'; dock.setAttribute('aria-label', 'Voice tour'); dock.hidden = true;
  dock.innerHTML = `<p class="cap"></p>
    <div class="ctl"><button type="button" data-a="prev" aria-label="Previous section">${svg('prev')}</button><button type="button" class="main" data-a="toggle" aria-label="Pause">${svg('pause')}</button><button type="button" data-a="next" aria-label="Next section">${svg('next')}</button>
    <p class="where"><b></b><span></span></p>
    <button type="button" class="btn follow" data-a="follow" hidden>Follow the voice</button>
    <canvas class="wave" width="160" height="44" aria-hidden="true"></canvas>
    <button type="button" data-a="close" aria-label="Close voice tour">${svg('close')}</button></div>
    <div class="segs">${sections.map((s, i) => `<button type="button" data-i="${i}" style="flex:${s.dur}" aria-label="${s.title}"><i></i></button>`).join('')}</div>`;
  document.body.append(dock);
  new ResizeObserver(() => requestAnimationFrame(() => document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`))).observe(dock);
  const cap = $('.cap', dock), main = $('.main', dock), name = $('.where b', dock), time = $('.where span', dock), follow = $('.follow', dock), wave = $('.wave', dock), bars = [...dock.querySelectorAll('.segs i')];
  const audio = new Audio(); audio.preload = 'auto';
  let cur = 0, line = -1, following = true, open = false, analyser = null, bins = null, ctx = null, level = 0, opener = null;

  function listen() {                                   // lets the 3D scene react to the voice
    if (ctx) { ctx.resume(); return; }
    try {
      ctx = new AudioContext(); analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = .7; bins = new Uint8Array(analyser.frequencyBinCount);
      ctx.createMediaElementSource(audio).connect(analyser); analyser.connect(ctx.destination); ctx.resume();
    } catch (e) { analyser = null; console.warn('Voice meter is unavailable.', e); }
  }
  function setFollow(on) { following = on; follow.hidden = on; if (on) move(); }
  function move() { const l = sections[cur].lines[line]; if (l && following) scrollTo(l, dock.offsetHeight); }
  function load(i, at = 0) {
    cur = i; line = -1; const s = sections[i]; audio.src = url(s); if (at) audio.currentTime = at;
    name.textContent = s.title;
    const n = sections[i + 1]; if (n) fetch(url(n)).catch(() => {});
  }
  function play() {
    listen();
    audio.play().catch((e) => { if (e.name !== 'AbortError') cap.textContent = 'The voice could not start. Press play to try again.'; });
  }
  function start() { opener = document.activeElement; open = true; dock.hidden = false; document.documentElement.classList.add('touring'); setFollow(true); load(0); play(); main.focus({ preventScroll: true }); }
  function stop() { audio.pause(); open = false; dock.hidden = true; document.documentElement.classList.remove('touring'); acts.reset(); onLevel(0); opener?.focus({ preventScroll: true }); }
  function go(i) { load(Math.max(0, Math.min(sections.length - 1, i))); setFollow(true); play(); }
  const paint = () => { const on = !audio.paused; main.innerHTML = svg(on ? 'pause' : 'play'); main.setAttribute('aria-label', on ? 'Pause' : 'Play'); };
  audio.addEventListener('play', paint); audio.addEventListener('pause', paint);
  audio.addEventListener('error', () => { cap.textContent = 'This part of the voice did not load. Try the next section.'; });
  audio.addEventListener('ended', () => { if (cur < sections.length - 1) { load(cur + 1); play(); } else paint(); });

  const g = wave.getContext('2d');
  function tick() {
    if (!open) return;
    const s = sections[cur], t = audio.currentTime, i = s.lines.findLastIndex((l) => t >= l.t - .02), l = s.lines[i];
    if (i !== line && l) { line = i; cap.textContent = l.text; move(); }
    if (l?.act && !audio.paused) { const end = s.lines[i + 1]?.t ?? s.dur; acts[l.act](Math.min(1, (t - l.t) / (end - l.t))); }
    bars.forEach((b, k) => { b.style.transform = `scaleX(${k < cur ? 1 : k > cur ? 0 : Math.min(1, t / s.dur)})`; });
    time.textContent = `${clock(starts[cur] + t)} of ${clock(total)}`;
    let v = 0;
    if (analyser && !audio.paused) { analyser.getByteFrequencyData(bins); for (let k = 2; k < 40; k++) v += bins[k]; v = Math.min(1, v / 38 / 150); }
    level += (v - level) * .25; onLevel(still ? 0 : level);
    g.clearRect(0, 0, 160, 44); g.fillStyle = '#ff6a33';
    for (let k = 0; k < 20; k++) { const h = Math.max(3, bins && !still && !audio.paused ? bins[2 + k * 2] / 255 * 44 : 3); g.fillRect(k * 8, 22 - h / 2, 4, h); }
  }

  dock.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.i) return go(+b.dataset.i);
    ({ prev: () => go(audio.currentTime > 3 ? cur : cur - 1), next: () => go(cur + 1), toggle: () => { if (audio.ended) go(0); else if (audio.paused) play(); else audio.pause(); }, follow: () => setFollow(true), close: stop })[b.dataset.a]();
  });
  // Scrolling by hand hands control back to the reader; the voice carries on.
  const free = (e) => { if (open && following && !dock.contains(e.target)) setFollow(false); };
  addEventListener('wheel', free, { passive: true }); addEventListener('touchmove', free, { passive: true });
  addEventListener('keydown', (e) => { if (!open) return; if (e.key === 'Escape') stop(); else if (['PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp'].includes(e.key) && e.target.type !== 'range') free(e); });
  document.querySelectorAll('.nav a[href^="#"]').forEach((a) => a.addEventListener('click', () => { if (open) setFollow(false); }));
  document.querySelectorAll('[data-tour]').forEach((b) => { b.addEventListener('click', start); });
  return { tick, sections };
}
