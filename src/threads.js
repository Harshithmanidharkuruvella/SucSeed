import * as THREE from 'three';

// Each thread is one ribbon. All motion is computed on the GPU from a seed.
const vert = /* glsl */`
attribute vec4 aSeed;   // three randoms, blocked flag
attribute vec2 aLane;   // resting y and z after the gate
attribute float aT;     // 0..1 along the thread
attribute float aSide;  // -1 or 1
uniform float uTime, uChaos, uWidth, uPx;
varying float vX, vSide, vBlocked, vSeed, vFog;

const float L = 26.0;
vec3 path(float t){
  float x = mix(-15.0, L, t);
  float free = smoothstep(0.0, -5.5, x);           // 0 at the gate, 1 deep in the tangle
  free = pow(free, .8) * uChaos;
  vec3 s = aSeed.xyz * 6.2831;
  float tt = uTime * .22;
  float y = sin(x*.62 + s.x + tt)*2.5 + sin(x*1.23 + s.y*2. - tt*1.3)*1.25 + (aSeed.z-.5)*4.2;
  float z = cos(x*.55 + s.y + tt*.8)*2.3 + sin(x*1.05 + s.z*2. + tt)*1.2 + (aSeed.x-.5)*3.;
  return vec3(x, mix(aLane.x, y, free), mix(aLane.y, z, free));
}
void main(){
  vec3 p = path(aT);
  vec3 q = path(aT + .002);
  vec3 toCam = cameraPosition - p;
  float d = length(toCam);
  vec3 side = normalize(cross(q - p, toCam));
  float w = max(uWidth * (1. + aSeed.w*.9), d * uPx);  // never thinner than about a pixel
  p += side * aSide * w;
  vX = p.x; vSide = aSide; vBlocked = aSeed.w; vSeed = aSeed.x;
  vFog = smoothstep(.25, 1.6, d) * (1. - smoothstep(13., 27., d));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const frag = /* glsl */`
uniform float uTime, uFade, uWarn, uVoice;
uniform vec2 uRes;
uniform vec3 uTangle, uSafe, uStop;
varying float vX, vSide, vBlocked, vSeed, vFog;
void main(){
  if (vBlocked > .5 && vX > 0.) discard;
  float edge = 1. - smoothstep(.35, 1., abs(vSide));
  float through = smoothstep(-.05, .05, vX);
  vec3 col = mix(uTangle, uSafe, through);
  // a pulse of light: one action travelling along the thread
  float ph = fract(vX*.075 - uTime*(.10 + vSeed*.08) + vSeed*7.);
  float pulse = smoothstep(.93, .995, ph) * (1. - smoothstep(.995, 1., ph));
  float a = mix(.34, .62, through);
  if (vBlocked > .5) {
    col = uStop; a = .55 + .45*uWarn;
    float hit = smoothstep(-.9, 0., vX);
    col += hit * vec3(.6,.35,.2) * (.6 + .4*sin(uTime*5. + vSeed*40.));
  }
  float wave = uVoice * (.5 + .5*sin(vX*1.6 - uTime*7. + vSeed*2.));   // brightness follows the narrator
  col += pulse * vec3(.9) + col * wave * .4;
  a = min(1., a + pulse*.6 + wave*.25) * edge * vFog;
  float sx = gl_FragCoord.x / uRes.x;
  a *= mix(1., smoothstep(.38, .72, sx), uFade);     // keeps the headline readable
  gl_FragColor = vec4(col, a);
}`;
// The gate: a thin membrane with a grid that ripples where actions strike it.
const gateFrag = /* glsl */`
uniform float uTime, uOpen;
varying vec2 vUv; varying float vD;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5453); }
void main(){
  vec2 p = vUv * vec2(24., 20.);
  vec2 g = abs(fract(p) - .5);
  float line = smoothstep(.46, .5, max(g.x, g.y));
  vec2 c = floor(p);
  float n = hash(c);
  float blink = smoothstep(.94, 1., sin(uTime*(.6 + n) + n*60.));
  float r = length(vUv - .5);
  float ring = smoothstep(.006, 0., abs(r - fract(uTime*.12)*.75)) * .5;
  vec3 col = mix(vec3(.66,.75,1.), vec3(1.), line) ;
  float hot = step(.86, n) * blink;
  col = mix(col, vec3(1.,.42,.2), hot);
  float a = (line*.30 + ring + hot*.75 + .035) * uOpen;
  a *= smoothstep(1.4, 4.2, vD);
  gl_FragColor = vec4(col, a);
}`;
const gateVert = /* glsl */`varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 m = viewMatrix*modelMatrix*vec4(position,1.); vD = length(m.xyz); gl_Position = projectionMatrix*m; }`;

function rng(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function createThreads(canvas, { mobile }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colours are authored as final values
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, .05, 60);

  const N = mobile ? 90 : 180, SEG = mobile ? 200 : 220, R = rng(7);
  const verts = N * (SEG + 1) * 2;
  const seed = new Float32Array(verts * 4), lane = new Float32Array(verts * 2), ts = new Float32Array(verts), side = new Float32Array(verts), pos = new Float32Array(verts * 3);
  const idx = new Uint32Array(N * SEG * 6);
  let v = 0, k = 0;
  const LAYERS = 5, PER = N / LAYERS;
  for (let i = 0; i < N; i++) {
    const s = [R(), R(), R(), R() < .13 ? 1 : 0];
    const ly = ((i % PER) / (PER - 1) - .5) * 9.6, lz = (Math.floor(i / PER) - (LAYERS - 1) / 2) * 1.7;
    for (let j = 0; j <= SEG; j++) for (const sd of [-1, 1]) {
      seed.set(s, v * 4); lane.set([ly, lz], v * 2); ts[v] = j / SEG; side[v] = sd;
      if (j < SEG && sd === 1) { idx.set([v - 1, v, v + 1, v, v + 2, v + 1], k); k += 6; }
      v++;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  geo.setAttribute('aLane', new THREE.BufferAttribute(lane, 2));
  geo.setAttribute('aT', new THREE.BufferAttribute(ts, 1));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const C = (h) => { const c = new THREE.Color(); c.setStyle(h, THREE.LinearSRGBColorSpace); return c; };
  renderer.setClearColor(C('#0b1513'));
  const u = { uTime: { value: 0 }, uChaos: { value: 1 }, uWidth: { value: .011 }, uPx: { value: .0012 }, uFade: { value: 1 }, uWarn: { value: 0 }, uVoice: { value: 0 }, uRes: { value: new THREE.Vector2() }, uTangle: { value: C('#8fb5ab') }, uSafe: { value: C('#8fa9ff') }, uStop: { value: C('#ff6a33') } };
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);

  const gu = { uTime: u.uTime, uOpen: { value: 1 } };
  const gate = new THREE.Mesh(new THREE.PlaneGeometry(12, 10.4), new THREE.ShaderMaterial({ vertexShader: gateVert, fragmentShader: gateFrag, uniforms: gu, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  gate.rotation.y = Math.PI / 2; scene.add(gate);
  const post = new THREE.Mesh(new THREE.BoxGeometry(.07, 30, .07), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  post.position.z = 4.2; scene.add(post);

  const cur = { x: 0, y: 0, z: 12, tx: 0, ty: 0, tz: 0, fade: 1, warn: 0, chaos: 1, post: 1 };
  const target = { ...cur }; let first = true, mx = 0, my = 0;
  function resize() {
    const w = innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(u.uRes.value);
    u.uPx.value = .95 * Math.tan(Math.PI / 8) / h;
  }
  resize();
  return {
    resize, target,
    voice(v) { u.uVoice.value = v; },
    snap() { first = true; },
    pointer(x, y) { mx = x; my = y; },
    render(time, dt) {
      const e = first ? 1 : 1 - Math.exp(-dt * 7); first = false;
      for (const key in cur) cur[key] += (target[key] - cur[key]) * e;
      u.uTime.value = time; u.uFade.value = cur.fade; u.uWarn.value = cur.warn; u.uChaos.value = cur.chaos;
      camera.position.set(cur.x + mx * .15, cur.y - my * .25, cur.z + mx * .2);
      camera.lookAt(cur.tx, cur.ty, cur.tz);
      post.visible = cur.post > .5;
      renderer.render(scene, camera);
    },
  };
}
