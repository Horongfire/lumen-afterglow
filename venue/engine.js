/* Venue kit, engine: renderer, light, post, the three camera modes
   (free orbit of the venue, a section, the view from one seat), flights
   between them with motion blur, and the booking HUD. */
import * as THREE from 'three';
import { parcels, tend } from './parcels.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as P from './parts.js';
/* Slower machines trade a little sharpness, but only if that really makes the picture smoother: when the browser itself is holding the frame rate down, everything is put back. */
function fitter(lower, save, back) { fitter.less = 1; let T = null, hold = 0, best = null, calm = 0, tries = 0; const s = [], slow = (ms) => { if (ms > 200) return; s.push(ms); if (s.length < 45) return; const late = s.filter((x) => x > 21.5).length, mid = s.sort((a, b) => a - b)[22]; s.length = 0; if (T && mid < T.mid * 0.88) T = null; if (T && T.n >= 3) { back(T.was); T = null; hold = 160; return; } if (hold) { hold--; return; } if (late < 12) { T = null; calm = late < 3 ? calm + 1 : 0; if (best && calm > 8 && tries < 2) { tries++; calm = 0; back(best); best = null; } return; } calm = 0; T ??= { mid, was: save(), n: 0 }; best ??= T.was; T.n++; if (!lower()) { back(T.was); T = null; hold = 160; } }; const q = []; let round = 0, was = null, ref = 0, fell = 0;
  /* the first second: a weak graphics card goes straight to the size it can manage, instead of stepping down for half a minute */
  return (ms) => { if (round > 5) { slow(ms); return; } if (ms > 1500) { q.length = 0; return; } q.push(ms); if (q.length < 12) return; const mid = q.slice(2).sort((a, b) => a - b)[5]; q.length = 0; if (round && ((mid > ref * 0.92 && (mid < 60 || mid > 900)) || mid < ref * 0.76 ** fell * 0.5)) { back(was); round = 9; return; } if (mid < 27) { round = 9; return; } was = save(); ref = mid; fell = 0; let n = Math.min(6, Math.ceil(Math.log(mid / 18) / 0.28)), any = false; while (n > 0 && lower()) { n--; fell++; any = true; } if (n > 0 && mid > 32 && fitter.less === 1) { fitter.less = 0.72; while (n > 0 && lower()) { n--; fell++; any = true; } } round = any ? round + 1 : 9; }; }

const V3 = THREE.Vector3;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const money = (n) => `$${n.toLocaleString('en-US')}`;


// one bad pixel (NaN or Inf from a grazing highlight) would be spread by the
// bloom into a black sheet over half the screen for a frame; zero it first
const CleanShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      for (int i = 0; i < 4; i++) { if (!(c[i] > -1e4 && c[i] < 1e4)) c[i] = 0.; }
      gl_FragColor = c;
    }`,
};

const BlurShader = {
  uniforms: { tDiffuse: { value: null }, uVel: { value: new THREE.Vector2() }, uZoom: { value: 0 }, uVig: { value: 0.5 }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uVel; uniform float uZoom; uniform float uVig; uniform float uAspect; varying vec2 vUv;
    void main(){
      vec2 dir = uVel + (vUv - 0.5) * uZoom;
      vec4 c = vec4(0.);
      for (int i = 0; i < 14; i++) { float t = float(i) / 13. - 0.5; c += texture2D(tDiffuse, vUv + dir * t); }
      c /= 14.;
      vec2 q = (vUv - 0.5) * vec2(uAspect, 1.);
      c.rgb *= mix(1., smoothstep(1.05, 0.18, length(q)), uVig);
      gl_FragColor = c;
    }`,
};

export function venue(cfg) {
  const canvas = document.getElementById('venue');
  const coarse = matchMedia('(pointer: coarse)').matches, small = Math.min(innerWidth, innerHeight) < 700;
  const lite = coarse || small;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);

  /* ---------- renderer, scene, light ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // a graphics chip built into the processor starts light, instead of finding out during the first flight
  const weak = (() => { const q = new URLSearchParams(location.search).get('weak'); if (q) return q === '1'; const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; return /Intel|UHD|Iris|Radeon\(TM\) Graphics|Mali-[GT][0-7]\d\b|Adreno.{0,8} [3-5]\d\d/i.test(n) && !/Arc/i.test(n); })(); globalThis.venueWeak = weak;
  renderer.setPixelRatio(Math.min(devicePixelRatio, weak ? 1.4 : lite ? 1.6 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(cfg.sky);
  scene.fog = new THREE.FogExp2(cfg.sky, cfg.fog ?? 0.0016);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = cfg.env ?? 0.35;
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.3, 4000);
  const hemi = new THREE.HemisphereLight(cfg.hemiSky ?? '#9fb2d6', cfg.hemiGround ?? '#1c1915', cfg.hemi ?? 0.6);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(cfg.keyColor ?? '#fff1de', cfg.key ?? 2.6);
  key.position.copy(cfg.keyPos ?? new V3(80, 160, -60));
  key.castShadow = true;
  const R = cfg.radius ?? 140;
  Object.assign(key.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 10, far: 600 });
  key.shadow.mapSize.setScalar(lite ? 2048 : 4096); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.05;
  // nothing that casts a shadow moves: draw the shadows only when the seats near the camera change
  key.shadow.autoUpdate = false; key.shadow.needsUpdate = true;
  scene.add(key, key.target);
  // seats and people up close have thousands of corners each, their shadows need a few dozen: for the shadow alone they borrow their simple shape
  { const cast = renderer.shadowMap.render.bind(renderer.shadowMap); renderer.shadowMap.render = (lights, ...rest) => {
    if (!lights.length || !key.shadow.needsUpdate) return cast(lights, ...rest);
    const was = []; scene.traverse((o) => { const g = o.userData.shade; if (g && o.geometry !== g) { was.push([o, o.geometry]); o.geometry = g; } });
    try { cast(lights, ...rest); } finally { for (const [o, g] of was) o.geometry = g; }
  }; }

  /* ---------- materials ---------- */
  const M = {
    concrete: new THREE.MeshStandardMaterial({ color: cfg.concrete ?? '#8d9197', roughness: 0.93, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: '#cfe0f2', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    roof: new THREE.MeshStandardMaterial({ color: cfg.roofColor ?? '#1b1e23', roughness: 0.55, metalness: 0.55, side: THREE.DoubleSide }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(cfg.lampColor ?? '#fff6e8').multiplyScalar(5), toneMapped: false, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: '#a3a9b0', roughness: 0.3, metalness: 0.9 }),
    nosing: new THREE.MeshStandardMaterial({ color: cfg.nosing ?? '#d9d4c7', roughness: 0.6 }),
    // moulded plastic by default; cfg.upholstery gives woven fabric and plastic trims (cabins)
    shell: cfg.upholstery
      ? new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.92, sheen: weak ? 0 : 0.6, sheenRoughness: 0.7, sheenColor: '#c9cfe0' })
      : new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: weak ? 0.36 : 0.42, clearcoat: weak ? 0 : 0.45, clearcoatRoughness: 0.35 }),
    frame: cfg.upholstery
      ? new THREE.MeshStandardMaterial({ color: cfg.trimColor ?? '#9a9ca2', roughness: 0.45, metalness: 0.05, vertexColors: true })
      : new THREE.MeshStandardMaterial({ color: '#50555c', roughness: 0.38, metalness: 0.85 }),
  };

  /* ---------- build the venue ---------- */
  const group = new THREE.Group(); scene.add(group);
  const out = P.collector();
  const ticks = [];
  const ctx = { THREE, P, scene, group, out, M, cfg, renderer, lite, hemi, key, tick: (fn) => ticks.push(fn) };
  cfg.build(ctx);
  P.realise(out, M, group);
  const ribbonTex = new Map();
  const ribbonList = P.ribbons(out, group, (text) => {
    if (!ribbonTex.has(text)) ribbonTex.set(text, P.ribbonTexture(text, { fg: cfg.ledColor ?? cfg.accent }));
    return ribbonTex.get(text);
  });
  P.sectionSigns(out.sections, group, cfg.signs);

  /* ---------- seats: data ---------- */
  const seats = out.seats, sections = out.sections;
  const rand = P.rng(cfg.seed ?? 11);
  sections.forEach((sec, k) => {
    sec.index = k;
    sec.seats.forEach((i) => { const s = seats[i]; s.section = sec; s.kind = sec.kind || cfg.seatKind || 'stadium'; s.free = rand() < (cfg.freeRate ?? 0.3); s.price = cfg.priceOf ? cfg.priceOf(s, sec) : Math.round((sec.price * (1 + ((sec.rows - s.row) / sec.rows) * 0.3)) / 2) * 2; });
    const free = sec.seats.filter((i) => seats[i].free);
    sec.free = free.length; sec.from = free.length ? Math.min(...free.map((i) => seats[i].price)) : null;
  });
  const total = seats.length;
  const nameOf = (sec) => sec.label || `${cfg.sectionWord ?? 'Section'} ${sec.code}`;
  const seatOf = (s) => (cfg.seatName ? cfg.seatName(s) : `Row ${s.rowName}, seat ${s.num}`);

  /* ---------- seats: meshes (a light far version and a detailed near version) ---------- */
  const kinds = {};
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new V3(1, 1, 1), up = new V3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const matrices = seats.map((s) => { q.setFromAxisAngle(up, s.yaw); return new THREE.Matrix4().compose(s.pos, q, one); });
  const colors = seats.map(() => new THREE.Color());
  const CAP = lite ? 1600 : 3600;
  seats.forEach((s, i) => { (kinds[s.kind] ||= { list: [] }).list.push(i); });
  Object.entries(kinds).forEach(([kind, K]) => {
    const geo = P.seatGeometry(kind);
    K.simple = parcels(geo.simple, M.shell, K.list.map((i) => seats[i].section.index), K.list.map((i) => seats[i].pos), { into: group, far: weak ? P.farSeat(geo.simple) : null });
    K.shell = new THREE.InstancedMesh(geo.shell, M.shell, CAP);
    K.frame = new THREE.InstancedMesh(geo.frame, kind === 'recliner' ? M.concrete : M.frame, CAP);
    K.list.forEach((i, k) => { seats[i].k = k; K.simple.setMatrixAt(k, matrices[i]); K.simple.setColorAt(k, colors[i]); });
    K.shell.setColorAt(0, colors[0]);
    K.shell.count = K.frame.count = 0; K.near = []; K.slot = new Map();
    for (const m of [K.shell, K.frame]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; group.add(m); }
    K.shell.userData.shade = geo.simple; K.frame.castShadow = false;
  });

  /* ---------- sections: hit surfaces and outlines ---------- */
  const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const hoverMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
  const hits = sections.map((sec) => { const m = new THREE.Mesh(sec.hit, hitMat); m.userData.sec = sec; group.add(m); return m; });
  const outline = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }));
  outline.visible = false; outline.renderOrder = 5; group.add(outline);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(cfg.accent).multiplyScalar(3), toneMapped: false, transparent: true }));
  ring.visible = false; group.add(ring);

  /* ---------- post ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass(CleanShader));
  let gtao = null;
  if (!lite && !weak) {
    gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
    gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.5, thickness: 2, scale: 1.1, samples: 12 });
    gtao.blendIntensity = 0.95; composer.addPass(gtao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), cfg.bloom ?? 0.55, 0.6, 0.85);
  // the glow is soft anyway: a weak card works it out at half size
  { const size = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => size(...(globalThis.venueDetail < 1 ? [w / 2, h / 2] : [w, h])); }
  composer.addPass(bloom);
  const blur = new ShaderPass(BlurShader); composer.addPass(blur);
  const develop = new OutputPass(); composer.addPass(develop);
  // a weak card draws the scene smaller than the canvas; on the way up the edges are drawn tight again, never past what lies next to them
  if (weak) {
    const m = develop.material, line = 'gl_FragColor = texture2D( tDiffuse, vUv );'; develop.uniforms.dot1 = m.uniforms.dot1 = { value: new THREE.Vector2(1, 1) };
    m.fragmentShader = m.fragmentShader.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; uniform vec2 dot1;').replace(line, `vec4 c0 = texture2D(tDiffuse, vUv); vec3 cA = texture2D(tDiffuse, vUv + vec2(dot1.x, 0.)).rgb, cB = texture2D(tDiffuse, vUv - vec2(dot1.x, 0.)).rgb, cC = texture2D(tDiffuse, vUv + vec2(0., dot1.y)).rgb, cD = texture2D(tDiffuse, vUv - vec2(0., dot1.y)).rgb;
      vec3 cL = min(c0.rgb, min(min(cA, cB), min(cC, cD))), cH = max(c0.rgb, max(max(cA, cB), max(cC, cD))); float cR = dot(cH - cL, vec3(.33)) / (dot(cH + cL, vec3(.33)) + .001);
      gl_FragColor = vec4(clamp(c0.rgb + (c0.rgb * 4. - cA - cB - cC - cD) * mix(.36, .12, cR), cL, cH), c0.a);`);
  }

  /* ---------- controls ---------- */
  const orbit = new OrbitControls(camera, canvas);
  Object.assign(orbit, { enableDamping: true, dampingFactor: 0.08, zoomToCursor: true, screenSpacePanning: false, rotateSpeed: 0.7, maxPolarAngle: cfg.maxPolar ?? 1.48 });
  const look = { eye: new V3(), yaw: 0, pitch: 0, vy: 0, vp: 0, drag: null };
  let mode = 'overview', focus = null, chosen = null, flight = null, hovered = null, hoverSeat = null;
  // portrait screens step back so the whole venue still fits
  const ovFar = cfg.overview.pos.clone().sub(cfg.overview.target);
  const ov = { target: cfg.overview.target.clone(), get pos() { const a = camera.aspect; return this.target.clone().addScaledVector(ovFar, a < 1 ? 1 + (1 - a) * (cfg.stepBack ?? 0.85) : 1); } };

  function setOrbit(target, min, max) {
    // the whole venue can have its own limits: { min, max, high, low, pan }, angles from straight above
    const lim = mode === 'overview' ? cfg.around : null;
    Object.assign(orbit, { minDistance: lim?.min ?? min, maxDistance: lim?.max ?? max, minPolarAngle: lim?.high ?? 0, maxPolarAngle: lim?.low ?? cfg.maxPolar ?? 1.48, enablePan: lim?.pan ?? true, rotateSpeed: lim?.turn ?? 0.7, zoomToCursor: lim ? false : true });
    orbit.target.copy(target); orbit.enabled = true; orbit.update();
  }
  camera.position.copy(ov.pos); setOrbit(ov.target, 12, cfg.maxDistance ?? 460);

  /* ---------- colours ---------- */
  const C = { base: new THREE.Color(cfg.seatColor), free: new THREE.Color(cfg.accent), taken: new THREE.Color(cfg.takenColor ?? '#2b2e34'), pick: new THREE.Color(cfg.accent).lerp(new THREE.Color('#ffffff'), 0.55) };
  const dim = C.base.clone().multiplyScalar(0.4), lift = C.base.clone().lerp(new THREE.Color('#ffffff'), 0.35);
  // a venue can tint some seats (a name spelled in the stand); dimmed and lifted versions follow the tint
  seats.forEach((s) => { const t = cfg.tint?.(s); if (t) s.base = new THREE.Color(t); });
  const white = new THREE.Color('#ffffff');
  function paint() {
    seats.forEach((s, i) => {
      const c = colors[i];
      if (s === chosen) c.copy(C.pick);
      else if (focus && s.section === focus) c.copy(s.free ? (cfg.freeTint?.(s) || C.free) : C.taken);
      else if (focus) { if (s.base) c.copy(s.base).multiplyScalar(0.4); else c.copy(dim); }
      else if (hovered && s.section === hovered) { if (s.base) c.copy(s.base).lerp(white, 0.35); else c.copy(lift); }
      else c.copy(s.base || C.base);
    });
    Object.values(kinds).forEach((K) => {
      K.list.forEach((i, k) => K.simple.setColorAt(k, colors[i]));
      K.near.forEach((i, k) => K.shell.setColorAt(k, colors[i]));
      if (K.shell.instanceColor) K.shell.instanceColor.needsUpdate = true;
    });
  }
  // swap the detailed seat in wherever the camera is close
  let lastNear = 0, nearSig = ''; const still = {}; // on a weak card the big shadow is drawn once: the plain seat and the finished one throw the same shadow
  // how many seats near the camera (and people on them) get the finished shape: 1 on a good card, less on a weak one
  let detail = 1;
  let plain = false;
  function finish(d) {
    detail = globalThis.venueDetail = d;
    if (d < 1) plain = true;
    refreshNear(true);
  }
  // a whole section at a time gets the seat with fewer corners; the seat with every rounded edge is for when you stand in front of your own
  let finest = null;
  function shape() {
    const f = !plain && mode === 'myseat'; if (f === finest) return f; finest = f;
    for (const [kind, K] of Object.entries(kinds)) { K.fine ||= { shell: K.shell.geometry, frame: K.frame.geometry }; const g = f ? K.fine : (K.light ||= P.seatGeometry(kind, true)); K.shell.geometry = g.shell; K.frame.geometry = g.frame; }
    return f;
  }
  function refreshNear(force) {
    const now = performance.now(); if (!force && now - lastNear < 280) return; lastNear = now; const closeUp = shape();
    const cam = camera.position;
    const pick = sections.map((s) => ({ s, d: s.center.distanceTo(cam) - Math.max(s.width, s.depth) / 2 }))
      .filter((x) => x.d < (cfg.nearRange ?? 60) || x.s === focus).sort((a, b) => (a.s === focus ? -1 : b.s === focus ? 1 : a.d - b.d));
    const want = {}; Object.keys(kinds).forEach((k) => { want[k] = []; });
    for (const { s } of pick) {
      const kk = s.kind || cfg.seatKind || 'stadium';
      if (want[kk].length + s.seats.length > (s === focus ? CAP : closeUp ? 0 : CAP * detail)) continue;
      want[kk].push(...s.seats);
    }
    Object.entries(kinds).forEach(([kk, K]) => {
      const next = want[kk], nextSet = new Set(next);
      K.near.forEach((i) => { if (!nextSet.has(i)) K.simple.setMatrixAt(seats[i].k, matrices[i]); });
      next.forEach((i, k) => { K.simple.setMatrixAt(seats[i].k, ZERO); K.shell.setMatrixAt(k, matrices[i]); K.frame.setMatrixAt(k, matrices[i]); K.shell.setColorAt(k, colors[i]); });
      K.near = next; K.shell.count = K.frame.count = next.length; K.shell.boundingSphere = null; K.shell.boundingBox = null;
      K.shell.instanceMatrix.needsUpdate = true; K.frame.instanceMatrix.needsUpdate = true;
      if (K.shell.instanceColor) K.shell.instanceColor.needsUpdate = true;
    });
    const sig = Object.values(kinds).map((K) => `${K.near.length}:${K.near[0]}:${K.near[K.near.length - 1]}`).join();
    if (sig !== nearSig) { nearSig = sig; if (!weak || !still.shade) key.shadow.needsUpdate = true; still.shade = 1; }
  }

  /* ---------- flights ---------- */
  // what the camera is looking at right now (kept by the frame loop): a new flight starts
  // from there, so a click mid-flight turns the camera smoothly instead of jumping
  const aim = new V3();
  function fly(pos, target, { dur = 1.7, lift = 0, then } = {}) {
    const from = aim.clone();
    orbit.enabled = false;
    flight = { p0: camera.position.clone(), p1: pos.clone(), t0: from, t1: target.clone(), t: 0, dur: reduce ? 0.001 : dur, lift, then };
  }
  function lookDir() { return new V3(Math.cos(look.pitch) * Math.sin(look.yaw), Math.sin(look.pitch), Math.cos(look.pitch) * Math.cos(look.yaw)); }

  /* ---------- levels and the back button ----------
     Each step down (a section, a seat, a look at the seat) adds a browser
     history entry, so the browser's Back goes up one level. Every way up on
     the page (buttons, Esc, scrolling out) walks that same history back. */
  const LV = { overview: 0, section: 1, seat: 2, myseat: 3 };
  let hist = 0;
  function mark() { const l = LV[mode]; if (l > hist) { history.pushState({ vk: l }, ''); hist = l; } else history.replaceState({ vk: l }, ''); }
  function goTo(l) {
    if (l === 0) toOverview(); else if (l === 1) toSection(chosen ? chosen.section : focus); else if (l === 2) toSeat(chosen);
  }
  function goUp(target) {
    const cur = LV[mode];
    if (cur <= target) return;
    if (hist >= cur) history.go(target - cur); // popstate does the move
    else { hist = target; goTo(target); }
  }
  addEventListener('popstate', (e) => {
    const t = e.state && e.state.vk != null ? e.state.vk : 0;
    hist = t;
    if (dlg.open) dlg.close();
    if (LV[mode] > t) goTo(t);
  });

  function toOverview() {
    mode = 'overview'; focus = null; chosen = null; ring.visible = false; paint(); hud();
    fly(ov.pos, ov.target, { dur: 1.5, then: () => setOrbit(ov.target, 12, cfg.maxDistance ?? 460) });
  }
  function sectionView(sec) {
    if (sec.view) return { pos: sec.view.pos.clone(), target: sec.view.target.clone() };
    const dist = Math.max(sec.width * 0.78, sec.depth * 1.5) + 9;
    const pos = sec.center.clone().addScaledVector(sec.inward, dist).add(new V3(0, sec.depth * 0.3 + 3.5, 0));
    return { pos, target: sec.center.clone() };
  }
  function toSection(sec) {
    mode = 'section'; focus = sec; chosen = null; ring.visible = false; hovered = null; outline.visible = false;
    paint(); refreshNear(true); hud(); mark();
    const v = sectionView(sec);
    fly(v.pos, v.target, { dur: 1.4, lift: 12, then: () => setOrbit(v.target, 5, 90) });
  }
  function toSeat(s) {
    const hopping = mode === 'seat'; // from one seat straight to another in the same section
    chosen = s; focus = s.section; mode = 'seat'; look.drag = null; paint(); refreshNear(true); hud(); mark();
    const fwd = new V3(Math.sin(s.yaw), 0, Math.cos(s.yaw));
    look.eye.copy(s.pos).addScaledVector(fwd, -0.06).add(new V3(0, cfg.eyeHeight ?? 1.12, 0));
    if (cfg.eyeShift) look.eye.add(cfg.eyeShift(s)); // e.g. lean away from a cabin wall
    const tgt = (cfg.focusFor ? cfg.focusFor(s) : cfg.focus).clone();
    fly(look.eye, tgt, { dur: hopping ? 0.9 : 1.3, then: () => {
      const d = tgt.clone().sub(look.eye).normalize();
      look.yaw = Math.atan2(d.x, d.z); look.pitch = Math.asin(d.y); look.vy = look.vp = 0;
    } });
  }
  function toMySeat() {
    const s = chosen; if (!s) return;
    mode = 'myseat'; hud(); mark();
    const fwd = new V3(Math.sin(s.yaw), 0, Math.cos(s.yaw)), side = new V3(fwd.z, 0, -fwd.x);
    const tgt = s.pos.clone().add(new V3(0, 0.55, 0));
    ring.position.copy(s.pos).add(new V3(0, 0.02, 0.0)); ring.visible = true;
    fly(tgt.clone().addScaledVector(fwd, 2.4).addScaledVector(side, 1.4).add(new V3(0, 1.5, 0)), tgt, { dur: 1.3, then: () => setOrbit(tgt, 1.1, 14) });
  }

  /* ---------- pointer: hover, click, drag-look ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null, lastMove = null;
  const tip = $('tip');
  const touches = new Map();
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', (e) => {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && mode === 'seat') { look.drag = null; look.pinch = spread(); return; }
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (mode === 'seat' && !flight) { look.drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }
  });
  canvas.addEventListener('pointermove', (e) => {
    lastMove = e;
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && mode === 'seat' && look.pinch) { // pinch zooms the seat view
      const d = spread(); camera.fov = THREE.MathUtils.clamp((camera.fov * look.pinch) / d, 24, 80); camera.updateProjectionMatrix(); look.pinch = d; return;
    }
    if (look.drag) {
      const dx = e.clientX - look.drag.x, dy = e.clientY - look.drag.y; look.drag = { x: e.clientX, y: e.clientY };
      const k = (camera.fov / innerHeight) * (Math.PI / 180) * 1.1;
      look.vy = -dx * k; look.vp = dy * k * 0.8;
      look.yaw += look.vy; look.pitch = THREE.MathUtils.clamp(look.pitch + look.vp, -1.1, 0.9);
    }
  });
  const release = (e) => { touches.delete(e.pointerId); if (touches.size < 2) look.pinch = 0; };
  canvas.addEventListener('pointercancel', release);
  addEventListener('pointerup', (e) => {
    release(e);
    look.drag = null;
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), quick = performance.now() - down.t < 450;
    down = null;
    // clicks count during a flight too: they redirect it from wherever the camera is
    if (e.target === canvas && moved < 7 && quick) click(e);
  });
  canvas.addEventListener('pointerleave', () => { lastMove = null; setHover(null); setHoverSeat(null); });
  let outPush = 0;
  canvas.addEventListener('wheel', (e) => {
    if (flight) return;
    // keep scrolling out at the widest view and you step back up: seat to its section, section to the whole map
    const atWidest = mode === 'seat' ? camera.fov >= 79.5 : mode === 'section' && camera.position.distanceTo(orbit.target) >= orbit.maxDistance * 0.97;
    if (e.deltaY > 0 && atWidest) { outPush += e.deltaY; if (outPush > 280) { outPush = 0; goUp(LV[mode] - 1); } }
    else outPush = 0;
    if (mode !== 'seat') return;
    e.preventDefault(); camera.fov = THREE.MathUtils.clamp(camera.fov + e.deltaY * 0.03, 24, 80); camera.updateProjectionMatrix();
  }, { passive: false });

  function cast(e, objs) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(objs, false)[0];
  }
  function seatUnder(e) {
    const K = kinds[focus.kind || cfg.seatKind || 'stadium'];
    cast(e, []); // aims the ray
    // the first seat of this section along the ray, even behind a seat of the block next door
    for (const h of ray.intersectObject(K.shell, false)) {
      const s = h.instanceId != null && seats[K.near[h.instanceId]];
      if (s && s.section === focus) return s;
    }
    // a click in the gap between seats takes the nearest seat of this section
    const a = cast(e, [hits[focus.index]]);
    if (!a) return null;
    let best = null, bd = (cfg.seatSnap ?? 0.9) ** 2;
    for (const i of focus.seats) {
      const p = seats[i].pos, d = (p.x - a.point.x) ** 2 + (p.z - a.point.z) ** 2;
      if (d < bd) { bd = d; best = seats[i]; }
    }
    return best;
  }
  function click(e) {
    if (mode === 'overview') { const h = cast(e, hits); if (h) toSection(h.object.userData.sec); }
    else if (mode === 'section') {
      const s = seatUnder(e);
      if (s && s.free) toSeat(s);
      else if (s) flash(`${seatOf(s)} is taken. ${cfg.freeWord ?? 'Gold'} seats are free.`);
      else { const h = cast(e, hits); if (h && h.object.userData.sec !== focus) toSection(h.object.userData.sec); }
    } else if (mode === 'seat') {
      // from a seat, click another free seat in view to move to it
      const s = seatUnder(e);
      if (s && s.free && s !== chosen) toSeat(s);
      else if (s && !s.free) flash(`${seatOf(s)} is taken. ${cfg.freeWord ?? 'Gold'} seats are free.`);
    }
  }
  function setHover(sec) {
    if (sec === hovered) return;
    cfg.onHover?.(sec);
    if (hovered) hits[hovered.index].material = hitMat;
    hovered = sec;
    if (sec) {
      hits[sec.index].material = hoverMat;
      // a fresh geometry each time: setFromPoints reuses the old buffer, and outlines differ in length
      outline.geometry.dispose(); outline.geometry = new THREE.BufferGeometry().setFromPoints(sec.outline); outline.visible = true;
      tip.innerHTML = `<b>${nameOf(sec)}</b><span>${sec.zone}</span><span>${sec.free ? `${sec.free} seats from <em>${money(sec.from)}</em>` : 'Sold out'}</span>`;
      tip.hidden = false;
    } else { outline.visible = false; tip.hidden = true; }
    if (mode === 'overview') paint();
    canvas.style.cursor = sec ? 'pointer' : '';
  }
  function setHoverSeat(s) {
    if (s === hoverSeat) return;
    hoverSeat = s;
    if (s) {
      tip.innerHTML = `<b>${seatOf(s)}</b><span>${s.free ? `<em>${money(s.price)}</em> available` : 'Taken'}</span>`;
      tip.hidden = false;
      ring.position.copy(s.pos).add(new V3(0, 0.02, 0)); ring.visible = true;
    } else { tip.hidden = true; ring.visible = mode === 'myseat'; }
    canvas.style.cursor = s ? (s.free ? 'pointer' : 'not-allowed') : '';
  }
  function hoverFrame() {
    if (!lastMove || flight || coarse) return;
    const e = lastMove;
    tip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`;
    if (mode === 'overview') { const h = cast(e, hits); setHover(h ? h.object.userData.sec : null); }
    else if (mode === 'section' || (mode === 'seat' && !look.drag)) { const s = seatUnder(e); setHoverSeat(s === chosen ? null : s); }
  }

  /* ---------- HUD ---------- */
  const hudEl = $('hud'), title = $('hudTitle'), sub = $('hudSub'), acts = $('hudActions'), hint = $('hint');
  function button(label, fn, primary = false) {
    const b = document.createElement('button'); b.type = 'button'; b.className = primary ? 'btn' : 'btn btn-quiet'; b.innerHTML = label; b.addEventListener('click', fn); return b;
  }
  function hud() {
    acts.replaceChildren();
    tip.hidden = true;
    const freeAll = seats.filter((s) => s.free).length;
    const word = (cfg.sectionWord ?? 'Section').toLowerCase(), free = (cfg.freeWord ?? 'Gold').toLowerCase();
    if (mode === 'overview') {
      title.textContent = `Choose a ${(cfg.sectionWord ?? 'Section').toLowerCase()}`;
      sub.innerHTML = `${sections.length} ${(cfg.sectionWord ?? 'Section').toLowerCase()}s, ${freeAll.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} seats free.`;
      hint.textContent = coarse ? `Drag to turn, pinch to zoom, tap a ${(cfg.sectionWord ?? 'Section').toLowerCase()}.` : `Drag to turn, right-drag to pan, scroll to zoom. Click a ${(cfg.sectionWord ?? 'Section').toLowerCase()}.`;
    } else if (mode === 'section') {
      const s = focus;
      title.textContent = nameOf(s);
      sub.innerHTML = `${s.zone}. ${s.free ? `${s.free} free seats from <em>${money(s.from)}</em>.` : 'Sold out.'} <span class="legend"><i class="dot-free"></i>free</span>`;
      acts.append(button(`Back to all ${word}s`, () => goUp(0)));
      hint.textContent = coarse ? `Tap a ${free} seat to sit in it.` : `Click a ${free} seat to sit in it. Drag to turn, scroll out to see all ${word}s.`;
    } else {
      const s = chosen;
      title.textContent = seatOf(s);
      sub.innerHTML = `${nameOf(s.section)}, ${s.section.zone}. <em>${money(s.price)}</em>`;
      acts.append(button(`Other seats in ${nameOf(s.section)}`, () => goUp(1)));
      if (mode === 'seat') acts.append(button('See the seat', toMySeat));
      else acts.append(button('Back to the view', () => goUp(2)));
      acts.append(button(`Book for ${money(s.price)}`, () => book(s), true));
      hint.textContent = mode === 'seat' ? (coarse ? `Drag to look around, tap another ${free} seat to move.` : `Drag to look around, click another ${free} seat to move. Scroll out or press Esc for the whole ${word}.`) : 'Drag to turn around your seat. Esc goes back.';
    }
    hudEl.dataset.mode = mode; document.body.dataset.mode = mode;
    // a page can dress each mode in its own way (photos over the canvas, a seat card, other words)
    cfg.onMode?.({ mode, section: focus, seat: chosen, hint, actions: acts, button, goUp });
  }
  let flashT;
  function flash(text) { const t = $('toast'); t.textContent = text; t.classList.add('show'); clearTimeout(flashT); flashT = setTimeout(() => t.classList.remove('show'), 2600); }

  /* ---------- booking ---------- */
  const dlg = $('book');
  function book(s) {
    $('bkSeat').textContent = `${nameOf(s.section)}, ${cfg.seatName ? seatOf(s) : `row ${s.rowName}, seat ${s.num}`}`;
    $('bkZone').textContent = s.section.zone;
    $('bkPrice').textContent = money(s.price);
    $('bkFee').textContent = money(Math.round(s.price * 0.08));
    $('bkTotal').textContent = money(s.price + Math.round(s.price * 0.08));
    dlg.dataset.step = 'review';
    dlg.showModal();
  }
  $('bkConfirm').addEventListener('click', () => {
    const s = chosen; if (!s) return;
    $('tkSeat').textContent = cfg.ticketSeat ? cfg.ticketSeat(s) : `${s.section.code} / ${s.rowName} / ${s.num}`;
    $('tkPrice').textContent = money(s.price);
    $('tkCode').textContent = `${cfg.code ?? 'PG'}-${s.section.code}${s.rowName}${String(s.num).padStart(2, '0')}`;
    dlg.dataset.step = 'ticket';
    s.free = false; s.section.free--;
  });
  dlg.addEventListener('close', () => { if (dlg.dataset.step === 'ticket') { paint(); hud(); } });
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dlg.close()));
  $('btnHome')?.addEventListener('click', () => goUp(0));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dlg.open && LV[mode] > 0) goUp(LV[mode] - 1); });

  /* ---------- frame loop ---------- */
  const prevVP = new THREE.Matrix4(), tmp = new V3(), vel = new THREE.Vector2();
  let prevDist = 0, zoomV = 0, last = performance.now();
  function frame(now) {
    // ask for the next frame first: one bad frame must never stop the venue
    requestAnimationFrame(frame);
    const ms = now - last, dt = Math.min(ms / 1000, 0.05); last = now;
    if (flight) {
      flight.t += dt / flight.dur;
      const k = ease(Math.min(flight.t, 1));
      camera.position.lerpVectors(flight.p0, flight.p1, k).y += Math.sin(Math.PI * k) * flight.lift;
      const tg = tmp.lerpVectors(flight.t0, flight.t1, k);
      camera.lookAt(tg); aim.copy(tg);
      if (flight.t >= 1) { const f = flight; flight = null; f.then?.(); }
    } else if (mode === 'seat') {
      if (!look.drag) { look.yaw += look.vy; look.pitch = THREE.MathUtils.clamp(look.pitch + look.vp, -1.1, 0.9); look.vy *= 0.9; look.vp *= 0.9; }
      camera.position.copy(look.eye); camera.lookAt(aim.copy(look.eye).add(lookDir()));
    } else { orbit.update(); aim.copy(orbit.target); }
    // a wider lens on portrait screens; the seat view keeps whatever zoom the wheel set
    const base = (mode === 'overview' && cfg.overLens?.(camera.aspect)) || (camera.aspect < 1 ? 56 : 42), lens = mode === 'seat' && cfg.seatLens ? Math.max(cfg.seatLens, base) : base; // cabins want a wider seat lens
    if ((mode !== 'seat' || flight) && camera.fov !== lens) { camera.fov += (lens - camera.fov) * 0.15; if (Math.abs(camera.fov - lens) < 0.05) camera.fov = lens; camera.updateProjectionMatrix(); }
    // keep the free orbit near the venue
    if (mode === 'overview' && !flight) { const t = orbit.target; const r = Math.hypot(t.x - ov.target.x, t.z - ov.target.z), lim = R * 0.9; if (r > lim) { const s = lim / r; t.x = ov.target.x + (t.x - ov.target.x) * s; t.z = ov.target.z + (t.z - ov.target.z) * s; } t.y = THREE.MathUtils.clamp(t.y, 0, 40); }
    camera.updateMatrixWorld();
    // darker and wider from far away, bright and even up close
    const dist = camera.position.distanceTo(ov.target);
    const far = smooth(cfg.near ?? 70, cfg.far ?? 280, dist);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(cfg.exposureNear ?? 1.2, cfg.exposureFar ?? 0.78, far);
    blur.uniforms.uVig.value = THREE.MathUtils.lerp(0.28, 0.95, far);
    blur.uniforms.uAspect.value = camera.aspect;
    // motion blur from how far the middle of the screen moved since the last frame
    const centre = mode === 'seat' && !flight ? tmp.copy(look.eye).add(lookDir().multiplyScalar(20)) : (flight ? tmp.lerpVectors(flight.t0, flight.t1, ease(Math.min(flight.t, 1))) : orbit.target);
    const p = centre.clone().applyMatrix4(prevVP);
    const tv = reduce ? new THREE.Vector2() : new THREE.Vector2(-p.x * 0.5, -p.y * 0.5);
    if (tv.length() > 0.07) tv.setLength(0.07);
    vel.lerp(tv, 0.5);
    const d = camera.position.distanceTo(centre);
    zoomV = THREE.MathUtils.lerp(zoomV, reduce || !prevDist ? 0 : THREE.MathUtils.clamp(((prevDist - d) / d) * 1.4, -0.08, 0.08), 0.5); prevDist = d;
    blur.uniforms.uVel.value.copy(vel); blur.uniforms.uZoom.value = zoomV;
    prevVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    ribbonList.forEach((t) => { t.offset.x += dt * 0.012; });
    if (ring.visible) ring.material.opacity = 0.6 + 0.4 * Math.sin(now / 260);
    ticks.forEach((fn) => fn(dt, now, { mode, camera }));
    hoverFrame();
    if (weak) tend(camera.position);
    if (!(weak && flight)) refreshNear();
    // nothing to draw while a photo covers the whole canvas
    if (!cfg.covered?.()) { composer.render(dt); pace(ms); warm = 3; }
    else if (!warm) { warm = 1; setTimeout(prepare, 2500); }
    else if (warm === 2) { warm = 2.5; composer.render(dt); } // once, behind the photo, so everything is on the card before the first click
    else if (warm === 2.5) { warm = 3; gauge(dt); }
    cfg.over?.({ camera, now, dt }); // a page's own picture, drawn over with the same camera
  }

  // still behind the photo, time one picture: a weak card starts with fewer finished seats instead of finding out during the first flight
  function gauge(dt) {
    const gl = renderer.getContext(), px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t = performance.now(); composer.render(dt); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ms = performance.now() - t;
    if (ms < 22) return;
    if (gtao) gtao.enabled = false; ratio = Math.min(ratio, ms > (weak ? 34 : 90) ? 0.8 : 1); finish(weak || ms > 45 ? 0.08 : 0.3); sharp();
  }
  // while a photo covers the canvas, build the model's shaders in the background: 0 not begun, 1 building, 2 built, 3 drawn
  let warm = 0;
  async function prepare() {
    if (warm !== 1) return;
    const mats = new Set(); for (const p of composer.passes) for (const v of Object.values(p)) for (const m of Array.isArray(v) ? v : [v]) if (m?.isMaterial) mats.add(m);
    const quad = new THREE.PlaneGeometry(2, 2), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const build = (what, cam) => { const was = renderer.getRenderTarget(); let p; renderer.setRenderTarget(composer.renderTarget1); try { p = renderer.compileAsync(what, cam); } finally { renderer.setRenderTarget(was); } return p; };
    try {
      await build(scene, camera);
      for (const m of mats) { const s = new THREE.Scene(); s.add(new THREE.Mesh(quad, m)); await build(s, eye); }
    } catch (e) { console.warn(e); } // it will be built on the way instead
    if (warm === 1) warm = 2;
  }

  // slower machines trade a little sharpness, then the contact shadows, for a steady picture
  let ratio = weak ? Math.min(1, renderer.getPixelRatio()) : renderer.getPixelRatio();
  const sharp = () => { if (!weak) renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); if (weak) develop.material.uniforms.dot1.value.set(1 / (innerWidth * ratio), 1 / (innerHeight * ratio)); };
  if (weak) { sharp(); finish(0.08); }
  const pace = fitter(() => {
    if (ratio > 1) ratio = Math.max(1, ratio * 0.8);
    else if (gtao?.enabled) { gtao.enabled = false; return true; }
    else if (detail > 0.08) { finish(detail > 0.3 ? 0.3 : 0.08); }
    else if (ratio > (weak ? 0.68 : 0.8)) ratio = Math.max(weak ? 0.68 : 0.8, ratio * 0.85);
    else return false;
    sharp(); return true;
  }, () => [ratio, gtao?.enabled, detail], ([r, g, d]) => { ratio = r; if (gtao) gtao.enabled = g; if (d !== detail) finish(d); sharp(); });
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
    if (gtao) gtao.setSize(innerWidth, innerHeight); sharp();
  }
  addEventListener('resize', resize);
  // keep the hint clear of the HUD whatever its height
  new ResizeObserver(() => document.documentElement.style.setProperty('--hud-h', `${hudEl.offsetHeight + parseFloat(getComputedStyle(hudEl).bottom)}px`)).observe(hudEl);
  paint(); refreshNear(true); hud();
  requestAnimationFrame((t) => { last = t; document.body.classList.add('ready'); frame(t); });
  return { scene, camera, sections, seats, toSection, toOverview, toSeat, get mode() { return mode; }, get flying() { return !!flight; }, orbit, renderer };
}
