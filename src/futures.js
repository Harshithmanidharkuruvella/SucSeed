import * as THREE from 'three';

const N = 1000;
const vert = /* glsl */`
attribute vec2 aFrom, aTo; attribute vec3 aColFrom, aColTo; attribute float aR;
uniform float uMix, uSize, uTime; varying vec3 vC;
void main(){
  float m = clamp(uMix*1.5 - aR*.5, 0., 1.); m = m*m*(3. - 2.*m);
  vec2 p = mix(aFrom, aTo, m);
  float moved = step(.001, distance(aFrom, aTo));
  p.y += sin(m*3.14159)*(.12 + aR*.28)*moved;
  p.x += sin(m*3.14159)*(aR-.5)*.12*moved;
  vC = mix(aColFrom, aColTo, m);
  gl_Position = vec4(p, 0., 1.); gl_PointSize = uSize;
}`;
const frag = /* glsl */`varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); float a = 1. - smoothstep(.42, .5, d); if (a < .01) discard; gl_FragColor = vec4(vC, a); }`;

export function createFutures(canvas, still) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const mk = (n) => new THREE.BufferAttribute(new Float32Array(N * n), n);
  const from = mk(2), to = mk(2), cf = mk(3), ct = mk(3), r = mk(1), geo = new THREE.BufferGeometry();
  for (let i = 0; i < N; i++) { r.array[i] = Math.random(); from.setXY(i, Math.random() * 2 - 1, 1.2 + Math.random()); }
  geo.setAttribute('position', mk(3)); geo.setAttribute('aFrom', from); geo.setAttribute('aTo', to); geo.setAttribute('aColFrom', cf); geo.setAttribute('aColTo', ct); geo.setAttribute('aR', r);
  const u = { uMix: { value: 1 }, uSize: { value: 10 }, uTime: { value: 0 } };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: u, transparent: true, depthTest: false })); pts.frustumCulled = false; scene.add(pts);
  const cols = [[1, .416, .2], [.42, .52, .95], [.66, .745, 1], [1, 1, 1]];
  let counts = [500, 250, 200, 50], bin = null, w = 1, h = 1, shown = false, t0 = 0, dirty = true;

  // Dots only leave a bin when its count drops, so a change in odds is visible as movement.
  function assign(next) {
    if (!bin) { bin = []; next.forEach((c, b) => { for (let i = 0; i < c; i++) bin.push(b); }); return; }
    const have = [0, 0, 0, 0]; bin.forEach((b) => have[b]++);
    const free = [];
    for (let i = N - 1; i >= 0; i--) if (have[bin[i]] > next[bin[i]]) { have[bin[i]]--; free.push(i); }
    for (let b = 0; b < 4; b++) while (have[b] < next[b]) { bin[free.pop()] = b; have[b]++; }
  }
  function layout(animate) {
    const pr = renderer.getPixelRatio(), colW = w / 4, inner = colW * .86;
    let cell = 30; const most = 830;                 // sized so the fullest possible bin still fits
    while (Math.floor(inner / cell) * Math.floor((h - 4) / cell) < most && cell > 3) cell -= .25;
    const per = Math.floor(inner / cell), seen = [0, 0, 0, 0];
    const m = u.uMix.value;
    for (let i = 0; i < N; i++) {
      if (animate) {
        let k = Math.min(1, Math.max(0, m * 1.5 - r.array[i] * .5)); k = k * k * (3 - 2 * k);
        from.setXY(i, from.getX(i) + (to.getX(i) - from.getX(i)) * k, from.getY(i) + (to.getY(i) - from.getY(i)) * k);
        for (let c = 0; c < 3; c++) cf.array[i * 3 + c] += (ct.array[i * 3 + c] - cf.array[i * 3 + c]) * k;
      }
      const b = bin[i], n = seen[b]++, x = b * colW + (n % per + .5) * cell, y = (Math.floor(n / per) + .6) * cell;
      to.setXY(i, x / w * 2 - 1, y / h * 2 - 1); ct.setXYZ(i, ...cols[b]);
      if (!animate) { if (shown) from.setXY(i, to.getX(i), to.getY(i)); cf.setXYZ(i, ...cols[b]); }
    }
    u.uSize.value = cell * .8 * pr;
    [from, to, cf, ct].forEach((a) => { a.needsUpdate = true; });
    if (still) shown = true;
    u.uMix.value = animate && !still ? 0 : shown ? 1 : 0; t0 = performance.now(); dirty = true;
  }
  return {
    resize() { w = canvas.clientWidth; h = canvas.clientHeight; renderer.setSize(w, h, false); if (!bin) assign(counts); layout(false); },
    set(next) { if (next.every((c, i) => c === counts[i])) return; counts = next; assign(next); layout(shown); },
    render(now) {
      if (!shown) { shown = true; t0 = now; }
      if (u.uMix.value < 1) { u.uMix.value = Math.min(1, (now - t0) / 1100); dirty = true; }
      if (dirty) { renderer.render(scene, cam); dirty = false; }
    },
  };
}
