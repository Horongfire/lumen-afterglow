/* Lumen, Afterglow world tour at Halcyon Arena: an elliptical indoor bowl,
   folding chairs on the floor, the stage at the -x end. */
import * as THREE from 'three';
import { venue } from './venue/engine.js';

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
  const fascia = 'LUMEN      AFTERGLOW WORLD TOUR      LOWER LEVEL FROM $120      UPPER LEVEL FROM $75      HALCYON ARENA      ';
  const n0 = out.sections.length;
  P.tier(bowl, { name: 'Lower level', d0: 0, rows: 18, tread: 0.82, rise: 0.42, h0: 1.6, drop: 1.6, wall: 2.4, sections: 18, first: 101, ribbon: { height: 0.9, text: fascia } }, out);
  const n1 = out.sections.length;
  P.tier(bowl, { name: 'Upper level', d0: 18.6, rows: 16, tread: 0.88, rise: 0.62, h0: 15.4, drop: 4.4, wall: 2.6, sections: 18, first: 201, ribbon: { height: 1.4, text: fascia } }, out);
  out.sections.forEach((sec, i) => { if (i >= n0) Object.assign(sec, zoneOf(sec, i >= n1)); });
  // suite windows: a lit band under the upper fascia
  const suite = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color('#d9b48c').multiplyScalar(0.7), toneMapped: false, side: THREE.DoubleSide }));
  {
    const pos = [], idx = [];
    for (let i = 0; i < bowl.N; i++) {
      const p = bowl.p[i], n = bowl.n[i], d = 16.2;
      for (const y of [11.6, 13.6]) pos.push(p.x + n.x * d, y, p.y + n.y * d);
      if (i && i % 6 !== 0) { const o = i * 2; idx.push(o - 2, o - 1, o, o - 1, o + 1, o); }
    }
    suite.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); suite.geometry.setIndex(idx);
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
  const violet = new THREE.PointLight('#8f6bff', 400, 100, 1.6); violet.position.set(STAGE_X + 20, 22, 0); scene.add(violet);

  /* roof: only drawn when the camera is inside the bowl */
  const roof = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(A + 44, 14, B + 44).translate(0, 30, 0), new THREE.MeshStandardMaterial({ color: '#141318', roughness: 0.8, side: THREE.BackSide }));
  roof.add(dome);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 30, 96, 1, true).scale(A + 44, 1, B + 44).translate(0, 15, 0), new THREE.MeshStandardMaterial({ color: '#141318', roughness: 0.9, side: THREE.BackSide }));
  roof.add(wall);
  const grid = [];
  for (let x = -100; x <= 100; x += 8) grid.push(new V3(x, 40, -90), new V3(x, 40, 90));
  for (let z = -88; z <= 88; z += 8) grid.push(new V3(-104, 40, z), new V3(104, 40, z));
  roof.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(grid), new THREE.LineBasicMaterial({ color: '#3a3844' })));
  const work = new THREE.InstancedMesh(new THREE.BoxGeometry(5, 0.2, 0.4), M.lamp, 40);
  for (let i = 0; i < 40; i++) work.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-60 + (i % 8) * 17, 39.5, -50 + Math.floor(i / 8) * 25));
  roof.add(work);
  group.add(roof);

  ctx.tick((dt, now, { camera }) => {
    uniforms.uTime.value = now / 1000;
    const t = now / 1000;
    beams.forEach((b) => { b.rotation.z = -0.55 + Math.sin(t * 0.6 + b.userData.phase) * 0.45; b.rotation.x = Math.sin(t * 0.43 + b.userData.phase * 1.3) * 0.5; });
    const inside = Math.abs(camera.position.x) < A + 30 && Math.abs(camera.position.z) < B + 30 && camera.position.y < 34;
    roof.visible = inside;
  });

  P.city(group, { inner: 170, outer: 1200, count: lite ? 600 : 1100, seed: 21, warm: '#ffc6e8', cool: '#c2b8ff' });
}

await Promise.all(['800 92px Archivo', '800 120px Archivo'].map((f) => document.fonts.load(f))).catch(() => {});
window.venueDemo = venue({
  build,
  tint: (s) => (s.section.kind === 'folding' ? '#cdc6b6' : null),
  sky: '#07060b', fog: 0.0016,
  accent: '#e6e3f2', ledColor: '#9b6bff', seatColor: '#3a2f6b', takenColor: '#26242c', concrete: '#86848c', roofColor: '#26242c',
  signs: { fg: '#e6e3f2', bg: '#2a1d4d' },
  keyPos: new V3(30, 120, 60), key: 2.3, keyColor: '#e4e6ff', hemi: 0.7, hemiSky: '#9a8fd6', env: 0.3, bloom: 0.5, exposureNear: 0.95, exposureFar: 0.85,
  radius: 100, maxDistance: 400,
  overview: { pos: new V3(80, 140, 118), target: new V3(-6, 0, 0) },
  focus: new V3(STAGE_X + 2, 8, 0),
  near: 70, far: 260,
  freeWord: 'Lavender',
  code: 'LA',
});
