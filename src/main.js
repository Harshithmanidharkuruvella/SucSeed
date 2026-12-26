import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { createThreads } from './threads.js';
import { createFutures } from './futures.js';
import { createTour } from './tour.js';

gsap.registerPlugin(ScrollTrigger, SplitText);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = innerWidth < 900;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v) => v * v * (3 - 2 * v);

/* ---------- smooth scroll ---------- */
let lenis = null;
if (!still) {
  lenis = new Lenis({ lerp: .11, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

/* ---------- 3D scene and its camera path ---------- */
const portrait = () => innerWidth / innerHeight < 1;
const HERO = () => [
  portrait() ? { at: 0, x: -1.7, y: -1.6, z: 14, tx: -1.7, ty: -1.6, tz: 0, fade: 0, warn: .2, post: 1 } : { at: 0, x: -3.3, y: 0, z: 11, tx: -3.3, ty: 0, tz: 0, fade: 1, warn: .2, post: 1 },
  { at: .3, x: -9, y: 1.4, z: 6.4, tx: -2.6, ty: 0, tz: 0, fade: 0, warn: 0, post: 1 },
  { at: .56, x: -6.4, y: .4, z: 1.7, tx: 0, ty: 0, tz: 0, fade: 0, warn: 1, post: 0 },
  { at: .8, x: -1.6, y: 0, z: .15, tx: 5, ty: 0, tz: 0, fade: 0, warn: 1, post: 0 },
  { at: 1, x: 3.6, y: 0, z: 0, tx: 14, ty: 0, tz: 0, fade: 0, warn: 0, post: 0 },
];
const RISK = [{ at: 0, x: -7.5, y: 2, z: 8.5, tx: -2, ty: 0, tz: 0, fade: 0, warn: 1, post: 1 }, { at: 1, x: -2, y: -1, z: 8.5, tx: -.6, ty: 0, tz: 0, fade: 0, warn: 1, post: 1 }];
const END = [{ at: 0, x: -3, y: .8, z: 9, tx: 0, ty: 0, tz: 0, fade: 0, warn: .3, post: 1 }, { at: 1, x: 4.2, y: .9, z: 4.4, tx: 11, ty: -.4, tz: 0, fade: 0, warn: 0, post: 1 }];
function sample(keys, p, out) {
  let i = 0; while (i < keys.length - 2 && p > keys[i + 1].at) i++;
  const a = keys[i], b = keys[i + 1], k = smooth(clamp((p - a.at) / (b.at - a.at)));
  for (const n in a) if (n !== 'at') out[n] = a[n] + (b[n] - a[n]) * k;
}
let gl = null;
try { gl = createThreads($('#gl'), { mobile }); } catch (e) { $('#gl').remove(); console.warn('WebGL is unavailable; showing the page without the 3D scene.', e); }

const stageEls = [[$('#hero'), HERO], [$('#risks'), () => RISK], [$('#ask'), () => END]];
let last = null, heroKeys = HERO();
function progress(el) { const r = el.getBoundingClientRect(), hero = el.id === 'hero'; return hero ? clamp(-r.top / Math.max(1, r.height - innerHeight)) : clamp((innerHeight - r.top) / (r.height + (el.id === 'ask' ? 0 : innerHeight))); }
function drawScene(time, dt) {
  if (!gl) return;
  const hit = stageEls.find(([el]) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
  if (!hit) { last = null; return; }                  // nothing see-through on screen: skip the GPU work
  sample(hit[0].id === 'hero' ? heroKeys : hit[1](), still ? 0 : progress(hit[0]), gl.target);
  if (last !== hit[0]) { gl.snap(); last = hit[0]; }
  gl.render(time, dt);
}
if (gl) {
  if (still) { const f = () => drawScene(12, 1); f(); addEventListener('scroll', f, { passive: true }); }
  else {
    gsap.ticker.add((t, ms) => drawScene(t + 8, ms / 1000));
    if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', (e) => gl.pointer(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1), { passive: true });
  }
}

/* ---------- navigation ---------- */
const nav = $('.nav'); let y0 = 0;
function navState() { const y = scrollY; nav.classList.toggle('top', y < innerHeight * .5); nav.classList.toggle('hide', y > innerHeight * .5 && y > y0); y0 = y; }
addEventListener('scroll', navState, { passive: true }); navState();

/* ---------- reliability chart ---------- */
const svg = $('#decay'), NS = 'http://www.w3.org/2000/svg', rates = [[.999, '#fff', 'e999'], [.99, '#a9beff', 'e99'], [.95, '#ff6a33', 'e95']];
const X = (s) => s * 20, Y = (p) => 440 - p * 440;
const add = (n, at) => { const e = document.createElementNS(NS, n); for (const k in at) e.setAttribute(k, at[k]); svg.append(e); return e; };
[0, 440].forEach((y) => add('path', { d: `M0 ${y}H1000`, stroke: '#4a5f59', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }));
const area = add('path', { fill: '#1a3be0', 'fill-opacity': .6 });
const lines = rates.map(([, c]) => add('path', { fill: 'none', stroke: c, 'stroke-width': 6, 'vector-effect': 'non-scaling-stroke' }));
function drawDecay(n) {
  const pts = (q) => { const a = []; for (let s = 0; s < n; s += .5) a.push(s); a.push(n); return a.map((s) => `${X(s).toFixed(1)} ${Y(q ** s).toFixed(1)}`); };
  rates.forEach(([q, , id], i) => { lines[i].setAttribute('d', 'M' + pts(q).join('L')); $('#' + id).textContent = Math.round(q ** n * 100) + '%'; });
  area.setAttribute('d', 'M' + pts(.999).join('L') + 'L' + pts(.95).reverse().join('L') + 'Z');
  $('#stepsOut').textContent = Math.round(n);
}
const steps = $('#steps'); let intro = null;
steps.addEventListener('input', () => { intro?.kill(); drawDecay(+steps.value); });
drawDecay(50);

/* ---------- five gates ---------- */
const gates = $$('#gatelist button'), verdict = $('#verdict');
function judge() {
  const on = gates.filter((g) => g.getAttribute('aria-pressed') === 'true').length, paid = gates[4].getAttribute('aria-pressed') === 'true';
  verdict.textContent = on === 0 ? 'Our rule: four of five, and paid conversion is never the one you miss.'
    : on >= 4 && paid ? `${on} of 5, with a price agreed. This one goes to committee.`
    : on === 4 ? '4 of 5, but nobody has agreed to pay. Walk away for now.'
    : `${on} of 5. Still a pilot.`;
}
gates.forEach((g) => g.addEventListener('click', () => { g.setAttribute('aria-pressed', g.getAttribute('aria-pressed') !== 'true'); judge(); })); judge();

/* ---------- returns model ---------- */
const dots = (() => { try { return createFutures($('#dots'), still); } catch { return null; } })();
const EXIT = [0, 117, 915, 3000], I = { post: $('#iPost'), fail: $('#iFail'), lead: $('#iLead'), dil: $('#iDil') }, bins = $$('#bins li');
const x1 = (v) => (v >= 10 || v === 0 ? v.toFixed(0) : v.toFixed(1)) + 'x';
function model() {
  const post = +I.post.value, fail = +I.fail.value / 100, lead = +I.lead.value / 100, keep = 1 - I.dil.value / 100, rest = 1 - fail - lead;
  const odds = [fail, rest * 25 / 45, rest * 20 / 45, lead];
  const value = odds.reduce((s, o, i) => s + o * EXIT[i], 0) * keep, mult = value / post, noLead = (value - lead * 3000 * keep) / post;
  $('#mult').textContent = mult.toFixed(1) + 'x';
  $('#call').textContent = mult >= 3 ? 'Expected return. Above our 3x bar, so we invest.' : 'Expected return. Below our 3x bar, so we walk away.';
  $('#mult').style.color = mult >= 3 ? '#fff' : 'var(--orange)';
  $('#oPost').textContent = `$${post}M`; $('#oFail').textContent = `${I.fail.value}%`; $('#oLead').textContent = `${I.lead.value}%`; $('#oDil').textContent = `${I.dil.value}%`;
  $('#oMax').textContent = `$${Math.floor(value / 3)}M`; $('#oNo').textContent = noLead.toFixed(1) + 'x';
  const n = odds.map((o) => Math.round(o * 1000)); n[1] += 1000 - n.reduce((a, b) => a + b, 0);
  bins.forEach((b, i) => { $('b', b).textContent = n[i]; $('em', b).textContent = `returns ${x1(EXIT[i] * keep / post)}`; });
  dots?.set(n);
}
Object.values(I).forEach((el) => el.addEventListener('input', model));
$('#reset').addEventListener('click', () => { I.post.value = 60; I.fail.value = 50; I.lead.value = 5; I.dil.value = 40; model(); });
dots?.resize(); model();
if (dots) {
  let seen = false; new IntersectionObserver(([e]) => { seen = e.isIntersecting; }, { threshold: .25 }).observe($('#dots'));
  gsap.ticker.add(() => { if (seen) dots.render(performance.now()); });
}

/* ---------- scroll choreography ---------- */
if (!still) {
  const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom bottom', scrub: true } });
  tl.to('.b0', { autoAlpha: 0, y: -60, duration: .1 }, .05)
    .fromTo('.b1', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .06 }, .2).to('.b1', { autoAlpha: 0, y: -40, duration: .05 }, .37)
    .fromTo('.b2', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .06 }, .45).to('.b2', { autoAlpha: 0, y: -40, duration: .05 }, .63)
    .fromTo('.b3', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: .06 }, .74).to({}, { duration: .2 }, .8);

  document.fonts.ready.then(() => {
    $$('main h2, footer h2').forEach((h) => SplitText.create(h, { type: 'lines', mask: 'lines', autoSplit: true, onSplit: (s) => gsap.from(s.lines, { yPercent: 105, duration: .9, stagger: .08, ease: 'power4.out', scrollTrigger: { trigger: h, start: 'top 88%', once: true } }) }));
    ScrollTrigger.refresh();
  });
  const c = $('[data-count]'), n = { v: 27 };
  c.textContent = 27; gsap.to(n, { v: 40, duration: 1.6, ease: 'power2.out', onUpdate: () => { c.textContent = Math.round(n.v); }, scrollTrigger: { trigger: c, start: 'top 80%', once: true } });
  gsap.to('.runner', { attr: { cx: 760 }, duration: 2.6, ease: 'none', repeat: -1, scrollTrigger: { trigger: '.runner', toggleActions: 'play pause resume pause' } });
  const d = { n: 1 };
  ScrollTrigger.create({ trigger: svg, start: 'top 75%', once: true, onEnter: () => { intro = gsap.to(d, { n: 50, duration: 2.2, ease: 'power2.inOut', onUpdate: () => { drawDecay(d.n); steps.value = d.n; } }); } });
  gsap.from('.stairs li', { yPercent: 30, clipPath: 'inset(0 0 100% 0)', duration: .9, stagger: .12, ease: 'power3.out', scrollTrigger: { trigger: '.stairs', start: 'top 75%', once: true } });
  gsap.from('.layer li', { autoAlpha: 0, y: 14, duration: .4, stagger: .04, ease: 'power2.out', scrollTrigger: { trigger: '.layers', start: 'top 70%', once: true } });
  gsap.from('.twothree p', { yPercent: 22, scale: .92, transformOrigin: 'left bottom', stagger: .1, ease: 'none', scrollTrigger: { trigger: '.price', start: 'top bottom', end: 'center center', scrub: true } });
  gsap.from('.bars i', { scaleX: 0, duration: 1.1, stagger: .1, ease: 'power3.out', scrollTrigger: { trigger: '.bars', start: 'top 78%', once: true } });
}

/* ---------- voice tour ---------- */
const setGates = (n) => { gates.forEach((g, i) => g.setAttribute('aria-pressed', i < n)); judge(); };
const setPost = (v) => { if (+I.post.value !== v) { I.post.value = v; model(); } };
const ourCase = () => { I.post.value = 60; I.fail.value = 50; I.lead.value = 5; I.dil.value = 40; model(); };
const small = matchMedia('(max-width:900px),(max-height:500px)');
const tour = createTour({
  still,
  onLevel: (v) => gl?.voice(v),
  scrollTo(l, dockH) {
    const view = innerHeight - dockH; let y;
    if (l.hero != null) { const h = $('#hero'); y = l.hero * (h.offsetHeight - innerHeight); }
    else if (l.m && small.matches) { const r = $(l.m).getBoundingClientRect(); y = scrollY + r.top - Math.max(16, (view - r.height) / 2); }   // phones show one item at a time
    else { const r = $(l.to).getBoundingClientRect(); y = scrollY + r.top - Math.max(l.to.length > 9 || !l.to.startsWith('#') ? 24 : 0, (view - r.height) / 2); }
    y = Math.max(0, y);
    if (lenis) lenis.scrollTo(y, { duration: l.hero != null ? 2.6 : Math.abs(y - scrollY) > innerHeight * 2 ? 1.9 : 1.4, easing: (t) => 1 - Math.pow(1 - t, 3.2) }); else scrollTo(0, y);
  },
  acts: {
    steps(p) { intro?.kill(); const n = 1 + 49 * smooth(clamp(p / .8)); steps.value = n; drawDecay(n); },
    ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((n) => [`gates${n}`, () => { if (gates.filter((g) => g.getAttribute('aria-pressed') === 'true').length !== n) setGates(n); }])),
    post60: () => { if (+I.post.value !== 60 || +I.fail.value !== 50 || +I.lead.value !== 5 || +I.dil.value !== 40) ourCase(); },
    post100(p) { setPost(60 + Math.round(20 * smooth(clamp(p / .35))) * 2); },
    post72(p) { setPost(100 - Math.round(14 * smooth(clamp((p - .3) / .3))) * 2); },
    reset() { ourCase(); },
  },
});
gsap.ticker.add(tour.tick);

let rw = innerWidth, rt;
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { gl?.resize(); heroKeys = HERO(); last = null; if (still) drawScene(12, 1); if (innerWidth !== rw) { rw = innerWidth; dots?.resize(); } ScrollTrigger.refresh(); }, 120); });
