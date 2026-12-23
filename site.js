/* Lumen, Night Bloom tour at Northgate Stadium: an open-air elliptical bowl,
   chairs on the floor, the stage at the -x end. The page opens on an aerial
   photograph shot from the same camera as the 3D model, so every section can be
   picked on the photo; each seat then opens on a photograph taken from its angle. */
import * as THREE from 'three';
import { venue } from './venue/engine.js';
import { shotLayer } from './shot.js';

const V2 = THREE.Vector2, V3 = THREE.Vector3;
const A = 50, B = 36, STAGE_X = -47;

/* ---------- LED walls: a synth sun over a violet sky, with the name ---------- */
function ledWall(w, h, text, uniforms) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / w);
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  if (text) { g.fillStyle = '#fff'; g.font = `800 ${Math.round(c.height * 0.2)}px Archivo, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height * 0.2); }
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime, uText: { value: tex }, uAspect: { value: w / h }, uRes: { value: new V2(w * 6, h * 6) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float uTime; uniform sampler2D uText; uniform float uAspect; uniform vec2 uRes; varying vec2 vUv;
      void main(){
        vec2 uv = vUv;
        vec3 col = mix(vec3(0.55,0.12,0.42), vec3(0.06,0.02,0.16), smoothstep(0.0, 0.9, uv.y));
        vec2 c = vec2(0.5, 0.36);
        float d = length((uv - c) * vec2(uAspect, 1.0));
        float sun = smoothstep(0.3, 0.29, d);
        float band = step(0.45, fract(uv.y * 26.0 - uTime * 0.5));
        sun *= mix(1.0, band, smoothstep(0.4, 0.12, uv.y));
        vec3 sc = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.22, 0.62), smoothstep(0.64, 0.1, uv.y));
        col = mix(col, sc, sun);
        col += vec3(0.25, 0.1, 0.4) * smoothstep(0.5, 0.0, abs(uv.y - 0.36)) * 0.3;
        col = mix(col, vec3(1.0), texture2D(uText, uv).r);
        vec2 px = fract(uv * uRes);
        col *= 0.7 + 0.3 * step(0.18, px.x) * step(0.18, px.y);
        gl_FragColor = vec4(col * 0.95, 1.0);
      }`,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

/* ---------- beam fixtures: soft cones of light in the haze ---------- */
function beam(color, uniforms) {
  const len = 34;
  const geo = new THREE.ConeGeometry(3.2, len, 28, 1, true).translate(0, -len / 2, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: uniforms.uTime },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ vY = -position.y / ${len.toFixed(1)}; vec4 mv = modelViewMatrix * vec4(position,1.); vV = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float a = pow(1.0 - vY, 1.7) * edge * 0.34;
        gl_FragColor = vec4(uColor * a, 1.0);
      }`,
  });
  const g = new THREE.Group();
  const cone = new THREE.Mesh(geo, mat); cone.renderOrder = 4;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.6, 12), new THREE.MeshStandardMaterial({ color: '#16161a', roughness: 0.5, metalness: 0.6 }));
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.33, 16).rotateX(Math.PI / 2).translate(0, -0.31, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(6), toneMapped: false }));
  g.add(cone, head, lens);
  return g;
}

function bowlCurve(t0, t1, n = 120) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n; pts.push(new V2(Math.sin(t) * A, Math.cos(t) * B)); }
  return pts;
}
function zoneOf(sec, deck) {
  const { x } = sec.center, side = x < -10, lvl = deck ? 'Upper level' : 'Lower level';
  return side ? { zone: `${lvl}, side view`, price: deck ? 75 : 120 } : { zone: `${lvl}, facing the stage`, price: deck ? 95 : 145 };
}

function build(ctx) {
  const { P, group, out, M, scene, lite } = ctx;
  const uniforms = { uTime: { value: 0 } };
  /* floor and room */
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96).scale(A + 6, B + 6, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a2930', roughness: 0.32, metalness: 0.1 }));
  floor.receiveShadow = true; group.add(floor);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(1600, 64).rotateX(-Math.PI / 2).translate(0, -0.05, 0), new THREE.MeshStandardMaterial({ color: '#0b0b0f', roughness: 0.95 }));
  plaza.receiveShadow = true; group.add(plaza);
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(70, 30).translate(0, 15, 0), new THREE.MeshStandardMaterial({ color: '#0a090d', roughness: 0.9, side: THREE.DoubleSide }));
  curtain.rotation.y = Math.PI / 2; curtain.position.x = STAGE_X - 12; group.add(curtain);

  /* bowl, open behind the stage */
  const t0 = -Math.PI / 2 + 0.62, t1 = (3 * Math.PI) / 2 - 0.62;
  const bowl = P.frame(bowlCurve(t0, t1), { center: new V2(0, 0) });
  const fascia = 'LUMEN      NIGHT BLOOM TOUR      NORTHGATE STADIUM      ';
  const n0 = out.sections.length;
  P.tier(bowl, { name: 'Lower level', d0: 0, rows: 18, tread: 0.82, rise: 0.42, h0: 1.6, drop: 1.6, wall: 2.4, sections: 18, first: 101, ribbon: { height: 0.9, text: fascia } }, out);
  const n1 = out.sections.length;
  P.tier(bowl, { name: 'Upper level', d0: 18.6, rows: 16, tread: 0.88, rise: 0.62, h0: 15.4, drop: 4.4, wall: 2.6, sections: 18, first: 201, ribbon: { height: 1.4, text: fascia } }, out);
  out.sections.forEach((sec, i) => { if (i >= n0) Object.assign(sec, zoneOf(sec, i >= n1)); });
  // suite windows: a lit band under the upper fascia
  const suite = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color('#d9a878').multiplyScalar(0.3), toneMapped: false, side: THREE.DoubleSide }));
  {
    const pos = [], idx = [];
    for (let i = 0; i < bowl.N; i++) {
      const p = bowl.p[i], n = bowl.n[i], d = 16.2;
      for (const y of [11.6, 13.6]) pos.push(p.x + n.x * d, y, p.y + n.y * d);
      if (i && i % 6 !== 0) { const o = i * 2; idx.push(o - 2, o - 1, o, o - 1, o + 1, o); }
    }
    suite.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); suite.geometry.setIndex(idx); suite.geometry.computeVertexNormals();
    group.add(suite);
  }

  /* floor blocks: folding chairs facing the stage */
  const blocks = [['A', -22, -8, 240], ['B', -22, 8, 240], ['C', -8, -8, 190], ['D', -8, 8, 190], ['E', 6, -8, 150], ['F', 6, 8, 150]];
  for (const [code, x, z, price] of blocks) {
    const sec = P.block(out, { code, zone: 'Floor seats', price, origin: new V3(x, 0, z), yaw: -Math.PI / 2, rows: 13, cols: 26, pitch: 0.95, step: 0.52, gapEvery: 13, rowName: (r) => String(r + 1) });
    sec.kind = 'folding'; sec.label = `Floor ${code}`;
    sec.zone = `${price >= 240 ? 'front' : price >= 190 ? 'middle' : 'back'} of the floor`.replace(/^./, (c) => c.toUpperCase());
  }
  // mixing desk island
  const foh = new THREE.Mesh(new THREE.BoxGeometry(6, 0.9, 8), M.roof); foh.position.set(25, 0.45, 0); foh.castShadow = true; group.add(foh);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 5), new THREE.MeshStandardMaterial({ color: '#111114', roughness: 0.4 })); desk.position.set(25, 1.3, 0); desk.rotation.z = 0.25; group.add(desk);

  /* stage */
  const deckMat = new THREE.MeshStandardMaterial({ color: '#141418', roughness: 0.4, metalness: 0.2 });
  const stage = new THREE.Mesh(new THREE.BoxGeometry(16, 2, 40), deckMat); stage.position.set(STAGE_X, 1, 0); stage.receiveShadow = true; stage.castShadow = true; group.add(stage);
  const runway = new THREE.Mesh(new THREE.BoxGeometry(8, 1.6, 3), deckMat); runway.position.set(STAGE_X + 12, 0.8, 0); group.add(runway);
  const bstage = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 1.6, 48), deckMat); bstage.position.set(STAGE_X + 18, 0.8, 0); group.add(bstage);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.06, 6, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#e6e3f2').multiplyScalar(3), toneMapped: false }));
  edge.position.set(STAGE_X + 18, 1.62, 0); group.add(edge);
  const main = ledWall(22, 12, 'LUMEN', uniforms); main.position.set(STAGE_X - 4, 10, 0); main.rotation.y = Math.PI / 2; group.add(main);
  for (const s of [-1, 1]) {
    const side = ledWall(8, 12, '', uniforms); side.position.set(STAGE_X - 1.5, 10, s * 16.5); side.rotation.y = Math.PI / 2 - s * 0.35; group.add(side);
    const arr = new THREE.Group();
    for (let k = 0; k < 10; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.4), M.roof); b.position.y = -k * 0.52; b.rotation.z = k * 0.02; arr.add(b); }
    arr.position.set(STAGE_X + 4, 19, s * 24); group.add(arr);
  }
  // truss with beam fixtures
  const truss = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 44), M.steel); truss.position.set(STAGE_X + 6, 21, 0); group.add(truss);
  const truss2 = truss.clone(); truss2.position.x = STAGE_X + 1; group.add(truss2);
  const beams = [];
  const colors = ['#b48cff', '#ff5fb2', '#e6e3f2'];
  for (let i = 0; i < (lite ? 12 : 20); i++) {
    const b = beam(colors[i % 3], uniforms);
    const z = -20 + (40 * i) / ((lite ? 12 : 20) - 1);
    b.position.set(STAGE_X + (i % 2 ? 6 : 1), 20.4, z);
    b.userData = { z, phase: i * 0.7 }; group.add(b); beams.push(b);
  }
  // stage light spilling onto the floor and seats
  const pink = new THREE.PointLight('#ff4fa8', 500, 80, 1.6); pink.position.set(STAGE_X + 8, 14, 0); scene.add(pink);
  for (const [x, z, col] of [[-6, 0, '#ff5aa8'], [34, 0, '#8a5cff']]) { const l = new THREE.PointLight(col, 480, 90, 1.5); l.position.set(x, 24, z); scene.add(l); }
  const violet = new THREE.PointLight('#8f6bff', 400, 100, 1.6); violet.position.set(STAGE_X + 20, 22, 0); scene.add(violet);

  ctx.tick((dt, now) => {
    uniforms.uTime.value = now / 1000;
    const t = now / 1000;
    beams.forEach((b) => { b.rotation.z = -0.55 + Math.sin(t * 0.6 + b.userData.phase) * 0.45; b.rotation.x = Math.sin(t * 0.43 + b.userData.phase * 1.3) * 0.5; });
  });

  P.city(group, { inner: 170, outer: 1200, count: lite ? 600 : 1100, seed: 21, warm: '#ffc6e8', cool: '#c2b8ff' });
}

/* ---------- price tiers: one colour each, on the photo, on the seats and in the legend ---------- */
const TIERS = [
  ['ff', 'Floor, front', '#ff5d52'], ['fm', 'Floor, middle', '#ff9b3d'], ['fb', 'Floor, back', '#ffd257'],
  ['lf', 'Lower, facing', '#d873ff'], ['ls', 'Lower, side', '#8286ff'],
  ['uf', 'Upper, facing', '#3fc6ff'], ['us', 'Upper, side', '#42e0ad'],
];
const TIER_COLOR = Object.fromEntries(TIERS.map(([k, , c]) => [k, new THREE.Color(c)]));
const TIER_HEX = Object.fromEntries(TIERS.map(([k, , c]) => [k, c]));
function tierOf(sec) {
  if (sec.kind === 'folding') return sec.zone.startsWith('Front') ? 'ff' : sec.zone.startsWith('Middle') ? 'fm' : 'fb';
  return (sec.zone.startsWith('Upper') ? 'u' : 'l') + (sec.zone.includes('side') ? 's' : 'f');
}

const $ = (id) => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const money = (n) => `$${n.toLocaleString('en-US')}`;
let shot = null, demo = null, pendingMode = null;
try { shot = shotLayer($('shot'), { still }); } catch (e) { console.warn(e); }
const OVER = { pos: new V3(72, 118, 104), target: new V3(0, 0, 5) };
const AERIAL = { zoom: 1.015, get cx() { return innerWidth < innerHeight ? 0.43 : 0.5; }, cy: 0.5, beams: 1 }; // tall screens start on the stage
if (shot) { shot.show('aerial', { ...AERIAL, fade: 1, from: 1 }); shot.load('aerial').catch(() => $('poster')?.remove()); } else $('poster')?.remove();

await Promise.all(['800 92px Archivo', '800 120px Archivo'].map((f) => document.fonts.load(f))).catch(() => {});
demo = window.venueDemo = venue({
  build,
  tint: (s) => (s.section.kind === 'folding' ? '#cdc6b6' : null),
  sky: '#07060b', fog: 0.0016,
  accent: '#e6e3f2', ledColor: '#9b6bff', seatColor: '#3a2f6b', takenColor: '#26242c', concrete: '#5f5878', roofColor: '#26242c',
  signs: { fg: '#e6e3f2', bg: '#2a1d4d' },
  keyPos: new V3(30, 120, 60), key: 1.7, keyColor: '#d9ccff', hemi: 0.75, hemiSky: '#8f74e0', env: 0.3, bloom: 0.5, exposureNear: 0.95, exposureFar: 0.85,
  radius: 100, maxDistance: 400,
  overview: OVER,
  focus: new V3(STAGE_X + 2, 8, 0),
  near: 70, far: 260,
  freeWord: 'Lavender',
  code: 'NB',
  seatLens: 58,
  freeTint: (s) => TIER_COLOR[tierOf(s.section)],
  covered: () => !!shot?.covers,
  onMode: (m) => onMode(m),
});

const { sections, seats, scene } = demo;

/* ---------- people: every sold seat is taken ---------- */
{
  const rnd = (() => { let a = 77; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const head = new THREE.SphereGeometry(0.115, 6, 4).translate(0, 1.2, 0.02);
  const body = new THREE.CylinderGeometry(0.17, 0.23, 0.62, 6, 1, true).scale(1, 1, 0.68).translate(0, 0.76, 0);
  const geo = new THREE.BufferGeometry();
  for (const [k, n] of [['position', 3], ['normal', 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute([...body.attributes[k].array, ...head.attributes[k].array], n));
  const off = body.attributes.position.count;
  geo.setIndex([...body.index.array, ...[...head.index.array].map((i) => i + off)]);
  const taken = seats.filter((s) => !s.free);
  const skin = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  // people right in front of the camera step aside, so they never block the view from a seat
  skin.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n transformed *= step(6.5, distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(0.,1.,0.,1.)).xyz));\n#endif'); };
  const crowd = new THREE.InstancedMesh(geo, skin, taken.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), c = new THREE.Color(), size = new V3();
  const cloth = ['#15141a', '#1b1a22', '#22202b', '#2c2733', '#17212c', '#33232b', '#4a4650', '#121115'];
  const lamps = [], phase = [];
  taken.forEach((s, i) => {
    const k = 0.93 + rnd() * 0.16; size.set(k, s.section.kind === 'folding' ? k * 1.12 : k, k);
    q.setFromAxisAngle(up, s.yaw + (rnd() - 0.5) * 0.5);
    m.compose(new V3(s.pos.x + (rnd() - 0.5) * 0.08, s.pos.y, s.pos.z + (rnd() - 0.5) * 0.08), q, size);
    crowd.setMatrixAt(i, m); crowd.setColorAt(i, c.set(cloth[(rnd() * cloth.length) | 0]));
    if (rnd() < 0.07) { lamps.push(s.pos.x + Math.sin(s.yaw) * 0.3, s.pos.y + 1.42, s.pos.z + Math.cos(s.yaw) * 0.3); phase.push(rnd() * 6.28); }
  });
  crowd.frustumCulled = false; scene.add(crowd);
  // phones held up, blinking slowly
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3)); pg.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  const pm = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, px: { value: innerHeight * Math.min(devicePixelRatio, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float phase; uniform float t, px; varying float b; void main(){ vec4 p = modelViewMatrix*vec4(position,1.); b = .45+.55*pow(.5+.5*sin(t*1.4+phase*5.),3.); gl_PointSize = clamp(px*.11/-p.z, 1.5, 16.); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'varying float b; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(1.,.95,.98)*b*(smoothstep(.5,.0,d)*.55+smoothstep(.2,.1,d)), 1.); }',
  });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.onBeforeRender = () => { pm.uniforms.t.value = still ? 1 : performance.now() / 1000; }; scene.add(pts);
}

/* ---------- the photo camera: where every section and seat falls on the aerial ---------- */
const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.3, 4000); cam.position.copy(OVER.pos); cam.lookAt(OVER.target); cam.updateMatrixWorld();
const v = new V3(), onPhoto = (p, y = 0) => { v.copy(p); v.y += y; v.project(cam); return [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5]; };
sections.forEach((s) => {
  s.poly = s.outline.map((p) => onPhoto(p)); s.tier = tierOf(s); s.at = onPhoto(s.center);
  s.turn = (Math.atan2(s.center.z, s.center.x) + Math.PI * 2) % (Math.PI * 2);
});
const dotsOf = (s) => (s.dots ||= s.seats.map((i) => seats[i]).filter((x) => x.free).map((x) => onPhoto(x.pos, 0.6)));
const inside = ([x, y], poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [d, e] = poly[j]; if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
const under = (x, y) => { const p = shot.toPhoto(x, y); return sections.find((s) => inside(p, s.poly)) || null; };

/* ---------- legend and steps ---------- */
const legend = $('legend');
let litTier = null;
TIERS.forEach(([k, name, hex]) => {
  const list = sections.filter((s) => s.tier === k), from = Math.min(...list.filter((s) => s.from).map((s) => s.from));
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button'; b.innerHTML = `<i style="background:${hex}"></i><span>${name}</span><em>${money(from)}</em>`;
  b.addEventListener('pointerenter', () => { litTier = k; }); b.addEventListener('pointerleave', () => { litTier = null; });
  b.addEventListener('focus', () => { litTier = k; }); b.addEventListener('blur', () => { litTier = null; });
  b.addEventListener('click', () => { litTier = null; go(list.reduce((a, s) => (s.free > a.free ? s : a))); });
  li.append(b); legend.append(li);
});
{ const li = document.createElement('li'); li.className = 'sold'; li.innerHTML = '<i></i><span>Sold</span>'; legend.append(li); }
function step(n) { document.querySelectorAll('#steps li').forEach((li, i) => { li.dataset.at = i + 1 < n ? 'done' : i + 1 === n ? 'now' : 'next'; if (i + 1 === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); }); }
new MutationObserver(() => step($('book').open ? 3 : demo.mode === 'overview' ? 1 : 2)).observe($('book'), { attributes: true, attributeFilter: ['open'] });

/* ---------- picking a section on the photo ---------- */
const layer = $('shot'), marks = $('marks'), mg = marks.getContext('2d'), tip = $('tip');
let hot = null, drag = null, sweep = 0;
function go(sec) {
  hot = null; tip.hidden = true;
  // the photo dives at the section while the 3D camera flies there underneath
  if (shot?.st.name === 'aerial') shot.leave({ at: sec.at, zoom: 2.3 });
  demo.toSection(sec);
}
const place = (e) => { const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.transform = `translate(${Math.min(e.clientX + 18, innerWidth - w - 12)}px, ${Math.min(e.clientY + 18, innerHeight - h - 12)}px)`; };
layer.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, far: 0, t: performance.now() }; layer.setPointerCapture(e.pointerId); });
layer.addEventListener('pointermove', (e) => {
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY;
    const w = shot.view(); shot.st.cx -= (dx / innerWidth) * w.du; shot.st.cy -= (dy / innerHeight) * w.dv;
  }
  if (demo.mode !== 'overview' || coarse) return;
  hot = under(e.clientX, e.clientY);
  layer.style.cursor = hot ? 'pointer' : '';
  if (hot) { tip.innerHTML = `<b><i style="background:${TIER_HEX[hot.tier]}"></i>${hot.label || `Section ${hot.code}`}</b><span>${hot.zone}</span><span>${hot.free} seats from <em>${money(hot.from)}</em></span>`; tip.hidden = false; place(e); } else tip.hidden = true;
});
layer.addEventListener('pointerup', (e) => {
  const tap = drag && drag.far < 9 && performance.now() - drag.t < 500; drag = null;
  if (tap && demo.mode === 'overview') { const s = under(e.clientX, e.clientY); if (s) go(s); }
});
layer.addEventListener('pointercancel', () => { drag = null; });
layer.addEventListener('pointerleave', () => { hot = null; if (demo.mode === 'overview') tip.hidden = true; });
let push = 0;
layer.addEventListener('wheel', (e) => {
  e.preventDefault();
  const base = demo.mode === 'seat' ? 1.03 : AERIAL.zoom, at = shot.toPhoto(e.clientX, e.clientY), z0 = shot.st.zoom;
  const z = Math.min(Math.max(z0 * Math.exp(-e.deltaY * 0.0012), base), demo.mode === 'seat' ? 2.2 : 2.6);
  if (demo.mode === 'seat' && e.deltaY > 0 && z0 <= base + 0.001) { push += e.deltaY; if (push > 360) { push = 0; up?.(1); } } else push = 0;
  shot.st.zoom = z; shot.st.cx = at[0] + (shot.st.cx - at[0]) * (z0 / z); shot.st.cy = at[1] + (shot.st.cy - at[1]) * (z0 / z);
}, { passive: false });

function drawMarks(now) {
  const d = Math.min(devicePixelRatio || 1, 2), W = Math.round(innerWidth * d), H = Math.round(innerHeight * d);
  if (marks.width !== W || marks.height !== H) { marks.width = W; marks.height = H; }
  mg.setTransform(d, 0, 0, d, 0, 0); mg.clearRect(0, 0, innerWidth, innerHeight);
  if (!shot || shot.st.name !== 'aerial' || shot.st.a < 0.05) return;
  mg.globalCompositeOperation = 'lighter';
  const w = shot.view(), X = (p) => ((p[0] - w.u) / w.du) * innerWidth, Y = (p) => ((p[1] - w.v) / w.dv) * innerHeight, r = Math.max(1.4, (innerWidth / w.du) / 950);
  for (const s of sections) {
    let a = s === hot ? 1 : 0;
    if (litTier) a = Math.max(a, s.tier === litTier ? 0.85 : 0);
    // once, on arrival, the tiers light up around the bowl: it can be touched
    if (sweep < 1) { const k = sweep * 1.5 - s.turn / 6.283; a = Math.max(a, 0.9 * Math.exp(-((k - 0.18) ** 2) * 46)); }
    s.glow = (s.glow ?? 0) + (a - (s.glow ?? 0)) * (still ? 1 : 0.16);
    if (s.glow < 0.02) continue;
    mg.globalAlpha = s.glow * shot.st.a; mg.fillStyle = mg.strokeStyle = TIER_HEX[s.tier];
    mg.beginPath(); s.poly.forEach((p, i) => (i ? mg.lineTo(X(p), Y(p)) : mg.moveTo(X(p), Y(p)))); mg.closePath();
    mg.save(); mg.globalAlpha *= 0.3; mg.fill(); mg.restore();
    mg.lineWidth = 1.4; mg.stroke();
    dotsOf(s).forEach((p, i) => { mg.globalAlpha = s.glow * shot.st.a * (0.65 + 0.35 * Math.sin(now / 240 + i * 2.4)); mg.fillRect(X(p) - r / 2, Y(p) - r / 2, r, r); });
  }
}

/* ---------- the view from a seat: the photograph taken from the nearest angle ---------- */
// x, z: where the photo was taken; cx, cy: the stage in the frame
const VIEWS = {
  floorfront: { x: -17.3, z: 5.2, cx: 0.475, cy: 0.47 }, floorback: { x: 12.6, z: 11.8, cx: 0.49, cy: 0.49 },
  lowside: { x: -31, z: 37.1, cx: 0.4, cy: 0.45 }, lowmid: { x: 15.9, z: 42.2, cx: 0.47, cy: 0.47 }, lowface: { x: 56.6, z: 9.2, cx: 0.5, cy: 0.48 },
  upside: { x: -31.4, z: 54.8, cx: 0.42, cy: 0.5 }, upmid: { x: 13.8, z: 59.3, cx: 0.475, cy: 0.48 }, upface: { x: 71.4, z: 17.2, cx: 0.497, cy: 0.48 },
};
function viewOf(s) {
  const { x, z } = s.pos, sec = s.section, turn = (Math.atan2(Math.abs(z), x - STAGE_X) * 180) / Math.PI;
  const name = sec.kind === 'folding' ? (sec.tier === 'ff' ? 'floorfront' : 'floorback') : (sec.tier[0] === 'u' ? 'up' : 'low') + (turn > 53 ? 'side' : turn > 21 ? 'mid' : 'face');
  const V = VIEWS[name], mirror = z < 0, near = Math.hypot(V.x - STAGE_X, V.z) / Math.hypot(x - STAGE_X, z); // closer than the photo: a little larger
  return { name, mirror, zoom: Math.min(Math.max(near, 1.03), 1.4), cx: mirror ? 1 - V.cx : V.cx, cy: V.cy, depth: 1, beams: 0 };
}
let look = 'photo', up = null, seatNow = null, began = false;
const settled = () => new Promise((ok) => { const t = setInterval(() => { if (!demo.flying) { clearInterval(t); ok(); } }, 40); });
function onMode(m) {
  if (!demo) { pendingMode = m; return; }
  const { mode, section, seat, hint, actions, button, goUp } = m; up = goUp;
  document.body.dataset.look = '';
  step(mode === 'overview' ? 1 : 2);
  $('hudBig').textContent = seat ? seat.section.code : '';
  if (mode === 'overview') {
    const arriving = began; began = true; seatNow = null;
    hint.textContent = coarse ? 'Tap a section to go there. Drag to look around.' : 'Hover a section, then click to go there.';
    if (arriving && shot && (shot.st.name !== 'aerial' || shot.st.a < 0.5)) setTimeout(() => { if (demo.mode === 'overview') shot.show('aerial', { ...AERIAL, from: 1.5, fade: 800, settle: 1500, blur: 0.12 }); }, still ? 0 : 520);
  } else if (mode === 'section') {
    seatNow = null; tip.hidden = true;
    if (shot && shot.st.name !== 'aerial') shot.leave({ fade: 420 });
    if (shot) { const free = section.seats.map((i) => seats[i]).find((x) => x.free); if (free) shot.load(viewOf(free).name).catch(() => {}); }
    hint.textContent = coarse ? 'Tap a coloured seat to sit in it.' : 'Click a coloured seat to sit in it. Drag to turn, scroll out to go back up.';
  } else if (mode === 'seat' && shot) {
    if (seat !== seatNow) look = 'photo';
    seatNow = seat;
    const dress = () => {
      document.body.dataset.look = look;
      hint.textContent = look === 'photo' ? (coarse ? 'Your view of the stage. Drag to look around.' : 'Your view of the stage. Drag to look around, scroll to zoom.') : 'Drag to look around in 3D.';
      flip.textContent = look === 'photo' ? 'Look around in 3D' : 'Back to the photo';
    };
    const flip = button('', () => { look = look === 'photo' ? '3d' : 'photo'; dress(); if (look === 'photo') put(); else shot.leave({ fade: 450 }); });
    const put = (after) => { const { name, ...o } = viewOf(seat); return shot.show(name, { ...o, from: 1.07, fade: 650, settle: 1800, after }); };
    actions.prepend(flip); dress();
    if (look === 'photo') put(settled);
  } else if (shot) shot.leave({ fade: 420 });
}
if (pendingMode) onMode(pendingMode);

/* ---------- loop ---------- */
let last = performance.now(), seen = 0;
(function tick(now) {
  requestAnimationFrame(tick);
  const raw = (now - last) / 1000, dt = raw > 0.25 ? 0.016 : Math.max(raw, 0); last = now;
  shot?.draw(dt, now);
  if (shot?.covers) { $('poster')?.remove(); seen += dt; if (seen > 0.7 && sweep < 1) sweep = still ? 1 : Math.min(1, sweep + dt / 2.6); }
  layer.dataset.on = shot && shot.st.a > 0.6 && ((demo.mode === 'overview' && shot.st.name === 'aerial') || (demo.mode === 'seat' && look === 'photo' && shot.st.name !== 'aerial')) ? 'yes' : 'no';
  drawMarks(now);
})(last);
