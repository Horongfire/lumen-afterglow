/* Venue kit, people: somebody on every sold seat, in the colours of the day.
   Far away everybody is a simple figure. The section you walk up to is filled with whole people:
   sleeves, laps, caps, hair, faces, each sitting their own way (nearby). */
import * as THREE from 'three';
import { parcels, later } from './parcels.js';
const V3 = THREE.Vector3;
export function people({ seats, scene, cloth, skin = '#b98a6c', phones = 0, tall, cheer = false, still = false, lite = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700 }) {
  const rnd = (() => { let a = 77; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const head = new THREE.SphereGeometry(0.115, 6, 4).translate(0, 1.2, 0.02), body = new THREE.CylinderGeometry(0.235, 0.17, 0.52, 8, 1, false).scale(1, 1, 0.58).translate(0, 0.79, -0.04), lap = new THREE.CylinderGeometry(0.15, 0.17, 0.44, 7, 1, false).rotateX(Math.PI / 2).scale(1.1, 0.55, 1).translate(0, 0.52, 0.2);
  const join = (all, id) => { const geo = new THREE.BufferGeometry(); let base = 0; const at = all.map((g) => { const b = base; base += g.attributes.position.count; return b; });
    for (const k of ['position', 'normal']) geo.setAttribute(k, new THREE.Float32BufferAttribute(all.flatMap((g) => [...g.attributes[k].array]), 3));
    geo.setAttribute('isHead', new THREE.Float32BufferAttribute(all.flatMap((g, i) => Array(g.attributes.position.count).fill(id[i])), 1));
    geo.setIndex(all.flatMap((g, k) => [...g.index.array].map((i) => i + at[k]))); return geo; };
  const geo = join([body, lap, head], [0, 2, 1]), far = globalThis.venueWeak ? join([new THREE.CylinderGeometry(0.235, 0.17, 0.52, 5, 1, true).scale(1, 1, 0.58).translate(0, 0.79, -0.04), new THREE.PlaneGeometry(0.33, 0.44).rotateX(-Math.PI / 2).translate(0, 0.6, 0.2), new THREE.SphereGeometry(0.125, 4, 3).translate(0, 1.2, 0.02)], [0, 2, 1]) : null;
  const taken = seats.filter((s) => !s.free), mat = new THREE.MeshStandardMaterial({ roughness: 0.85 }), sk = new THREE.Color(skin);
  // heads take a skin tone, and people right in front of the camera step aside so they never block the view from a seat
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSkin = { value: sk };
    sh.vertexShader = `attribute float isHead; varying float vHead, vUp;\n${sh.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHead = isHead; vUp = normal.y * .8 - normal.z * .6;\n#ifdef USE_INSTANCING\n transformed *= step(6.5, distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(0.,1.,0.,1.)).xyz));\n#endif');
    sh.fragmentShader = `varying float vHead, vUp; uniform vec3 uSkin;\n${sh.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\n float lum = dot(vColor, vec3(.33)); float k = fract(lum * 91.7), h = fract(lum * 37.1); vec3 hair = h < .3 ? vec3(.02, .05, .2) : h < .4 ? vec3(.4, .03, .03) : mix(vec3(.02, .015, .012), vec3(.2, .12, .06), k * k); vec3 cloth = h < .5 ? vec3(.04, .06, .13) : h < .8 ? vec3(.05) : vec3(.3, .25, .17); if (vHead > 1.5) diffuseColor.rgb = cloth; else if (vHead > .5) diffuseColor.rgb = mix(uSkin * (.35 + .65 * k), hair, smoothstep(.05, .3, vUp));');
  };
  const crowd = parcels(geo, mat, taken.map((s) => s.section?.index ?? 0), taken.map((s) => s.pos), { into: scene, shadow: false, reach: 2, far }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0), c = new THREE.Color(), size = new V3(), lamps = [], phase = [], keep = [], ZERO = new THREE.Matrix4().makeScale(0, 0, 0); let was = [];
  taken.forEach((s, i) => {
    const k = 0.93 + rnd() * 0.16; size.set(k, k * (tall?.(s) ?? 1), k); q.setFromAxisAngle(up, s.yaw + (rnd() - 0.5) * 0.5);
    m.compose(new V3(s.pos.x + (rnd() - 0.5) * 0.08, s.pos.y, s.pos.z + (rnd() - 0.5) * 0.08), q, size); crowd.setMatrixAt(i, m); keep.push(m.clone());
    crowd.setColorAt(i, c.set(cloth[(rnd() * cloth.length) | 0]).multiplyScalar(0.8 + rnd() * 0.4));
    if (rnd() < phones) { lamps.push(s.pos.x + Math.sin(s.yaw) * 0.3, s.pos.y + 1.42, s.pos.z + Math.cos(s.yaw) * 0.3); phase.push(rnd() * 6.28); }
  });
  const near = nearby({ scene, taken, cloth, still, lite, poses: cheer ? [...POSES.slice(0, 3), ...CHEER] : POSES, stripes: cheer ? '.05' : '.17', shade: geo, hide: (list) => { was.forEach((i) => crowd.setMatrixAt(i, keep[i])); list.forEach((i) => crowd.setMatrixAt(i, ZERO)); was = list; }, keep });
  if (!lamps.length) return near;
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3)); pg.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  const pm = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, px: { value: innerHeight * Math.min(devicePixelRatio, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float phase; uniform float t, px; varying float b; void main(){ vec4 p = modelViewMatrix*vec4(position,1.); b = .45+.55*pow(.5+.5*sin(t*1.4+phase*5.),3.); gl_PointSize = clamp(px*.11/-p.z, 1.5, 16.); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'varying float b; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(1.,.97,.92)*b*(smoothstep(.5,.0,d)*.55+smoothstep(.2,.1,d)), 1.); }',
  });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.onBeforeRender = () => { pm.uniforms.t.value = still ? 1 : performance.now() / 1000; }; scene.add(pts);
  return near;
}

/* ---------- whole people ---------- */
const P3 = (x, y, z) => new V3(x, y, z);
/* parts: 0 shirt, 1 skin, 2 trousers, 3 short hair, 4 cap, 5 long hair, 6 shoes, 7 sleeve, 8 cup, 9 face */
function figure(pose, fine = 1) { // fine: 1 for a good card, about half as many corners for a weak one
  const few = (n, least) => Math.max(least, Math.round(n * fine));
  const pos = [], nor = [], part = [], idx = [];
  const grid = (rings, seg, id) => { // rings of [centre, x axis, y axis] with a smooth skin over them
    const way = rings[rings.length - 1][0].clone().sub(rings[0][0]), mid = rings[rings.length >> 1]; if (mid[1].clone().cross(mid[2]).dot(way) < 0) rings = rings.map(([p, x, y]) => [p, x, y.clone().negate()]); // always the same way round, so every skin faces out
    const o = pos.length / 3, c = new V3(), d = new V3(), e = new V3(), pts = rings.map(([p, x, y]) => Array.from({ length: seg + 1 }, (_, j) => { const a = (j / seg) * Math.PI * 2; return p.clone().addScaledVector(x, Math.cos(a)).addScaledVector(y, Math.sin(a)); }));
    pts.forEach((r, i) => r.forEach((p, j) => { const A = pts[Math.max(0, i - 1)][j], B = pts[Math.min(pts.length - 1, i + 1)][j]; d.subVectors(B, A); e.subVectors(r[(j + 1) % seg], r[(j - 1 + seg) % seg]); c.crossVectors(e, d).normalize(); if (!(c.lengthSq() > 0.5)) c.subVectors(p, rings[i][0]).normalize(); if (!(c.lengthSq() > 0.5)) c.subVectors(rings[i][0], rings[Math.max(0, i - 1)][0].clone().lerp(rings[Math.min(rings.length - 1, i + 1)][0], i ? 0 : 1)).normalize(); pos.push(p.x, p.y, p.z); nor.push(c.x, c.y, c.z); part.push(id); }));
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) { const a = o + i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  };
  const limb = (a, b, ra, rb, id, seg = 7) => { seg = few(seg, 4); const d = b.clone().sub(a).normalize(), x = Math.abs(d.y) > 0.9 ? P3(1, 0, 0) : P3(0, 1, 0), u = x.cross(d).normalize(), v = d.clone().cross(u), R = (p, r) => [p, u.clone().multiplyScalar(r), v.clone().multiplyScalar(r)]; grid([R(a.clone().addScaledVector(d, -ra), 0.001), R(a.clone().addScaledVector(d, -ra * 0.6), ra * 0.8), R(a, ra), R(a.clone().lerp(b, 0.5), (ra + rb) * 0.51), R(b, rb), R(b.clone().addScaledVector(d, rb * 0.6), rb * 0.8), R(b.clone().addScaledVector(d, rb), 0.001)], seg, id); };
  const egg = (c, rx, ry, rz, id, from = 0, to = 1, n = 7, seg = 10, tilt = 0) => { n = few(n, 3); seg = few(seg, 5); const R = []; for (let i = 0; i <= n; i++) { const a = Math.PI * (from + (to - from) * (i / n)), r = Math.max(0.001, Math.sin(a)), y = -Math.cos(a) * ry; R.push([P3(c.x, c.y + y * Math.cos(tilt), c.z + y * Math.sin(tilt)), P3(rx * r, 0, 0), P3(0, -rz * r * Math.sin(tilt), rz * r * Math.cos(tilt))]); } grid(R, seg, id); };
  const { lean, turn, hands, cup } = pose, L = (y) => lean * (y - 0.5), at = (y) => P3(turn * (y - 0.5) * 0.1, y, -0.06 + L(y));
  // trunk: hips, belly, chest, shoulders, collar
  grid([[0.45, 0.001, 0.001], [0.46, 0.15, 0.12], [0.54, 0.185, 0.14], [0.66, 0.172, 0.132], [0.8, 0.19, 0.13], [0.92, 0.205, 0.118], [1.0, 0.19, 0.095], [1.045, 0.12, 0.075], [1.07, 0.062, 0.062], [1.075, 0.001, 0.001]].map(([y, x, z]) => [at(y), P3(x, 0, 0), P3(0, 0, z)]).map((r) => r), 12, 0);
  const nk = at(1.05), hd = at(1.23).add(P3(turn * 0.05, 0, 0.02)); limb(nk, hd.clone().add(P3(0, -0.05, -0.01)), 0.055, 0.052, 1, 7);
  egg(hd, 0.082, 0.118, 0.098, 9); egg(hd.clone().add(P3(0, 0.0, 0.1)), 0.014, 0.024, 0.02, 1, 0, 1, 4, 6); for (const s of [-1, 1]) egg(hd.clone().add(P3(s * 0.082, -0.005, 0)), 0.014, 0.03, 0.02, 1, 0, 1, 3, 5);
  egg(hd.clone().add(P3(0, 0.014, -0.012)), 0.09, 0.118, 0.105, 3, 0.52, 1, 5, 10, -0.5); // short hair
  egg(hd.clone().add(P3(0, 0.016, -0.014)), 0.094, 0.12, 0.108, 5, 0.5, 1, 5, 10, -0.42); grid([[0.08, 0.075, 0.03, -0.07], [0.0, 0.1, 0.05, -0.062], [-0.1, 0.108, 0.05, -0.06], [-0.2, 0.1, 0.042, -0.075], [-0.27, 0.07, 0.025, -0.09]].map(([y, x, z, q]) => [hd.clone().add(P3(0, y, q)), P3(x, 0, 0), P3(0, 0, z)]), 9, 5);
  egg(hd.clone().add(P3(0, 0.03, -0.004)), 0.094, 0.108, 0.11, 4, 0.5, 1, 4, 11); { const c = hd.clone().add(P3(0, 0.033, 0.07)); grid([[c.clone().add(P3(0, 0.012, 0)), P3(0.001, 0, 0), P3(0, 0, 0.001)], [c.clone().add(P3(0, 0.01, 0.01)), P3(0.075, 0, 0), P3(0, -0.012, 0.1)], [c.clone().add(P3(0, 0.0, 0.01)), P3(0.077, 0, 0), P3(0, -0.012, 0.102)], [c.clone().add(P3(0, -0.004, 0.01)), P3(0.001, 0, 0), P3(0, 0, 0.001)]], 11, 4); }
  for (const s of [-1, 1]) {
    const sh = at(0.985).add(P3(s * 0.192, 0, 0)), h = hands[s < 0 ? 0 : 1], hand = P3(s * h[0], h[1], h[2]), mid = sh.clone().lerp(hand, 0.5), down = P3(s * 0.13, -0.17, -0.08), el = mid.add(down.multiplyScalar(h[3] ?? 1));
    limb(sh, sh.clone().lerp(el, 0.62), 0.066, 0.056, 7); limb(sh.clone().lerp(el, 0.6), el, 0.043, 0.038, 1, 6); limb(el, hand, 0.038, 0.027, 1, 6); egg(hand.clone().add(P3(0, 0, 0.03)), 0.03, 0.036, 0.045, 1, 0, 1, 4, 6);
    const w = pose.knees, hip = P3(s * 0.095, 0.53, -0.02), kn = P3(s * w, 0.545, 0.4), ft = P3(s * (w * 0.92), 0.1, 0.36 + pose.feet * s); limb(hip, kn, 0.088, 0.066, 2, 8); limb(kn, ft, 0.062, 0.043, 2, 7); limb(ft.clone().add(P3(0, -0.045, -0.02)), ft.clone().add(P3(s * 0.02, -0.055, 0.14)), 0.042, 0.036, 6, 6);
  }
  if (cup) { const h = hands[1], c = P3(h[0] - 0.012, h[1] + 0.02, h[2] + 0.075); grid([[0.0, 0.001], [0.0, 0.03], [0.12, 0.04], [0.121, 0.034], [0.11, 0.001]].map(([y, r]) => [c.clone().add(P3(0, y - 0.05, 0)), P3(r, 0, 0), P3(0, 0, r)]), 9, 8); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(idx); return g;
}
const POSES = [
  { lean: 0.02, turn: 0, knees: 0.12, feet: 0.02, hands: [[0.1, 0.64, 0.24], [0.1, 0.64, 0.26]] },
  { lean: 0.3, turn: 0.3, knees: 0.16, feet: 0.05, hands: [[0.05, 0.68, 0.4, 1.2], [0.04, 0.7, 0.42, 1.2]] },
  { lean: -0.06, turn: -0.3, knees: 0.14, feet: -0.04, hands: [[0.13, 0.63, 0.2], [0.12, 0.86, 0.27]], cup: true },
  { lean: 0.08, turn: 0.2, knees: 0.1, feet: 0, hands: [[0.03, 0.96, 0.26, 1.1], [0.03, 0.98, 0.27, 1.1]] },
  { lean: 0.12, turn: -0.4, knees: 0.11, feet: 0.06, hands: [[0.06, 0.8, 0.13, 1.3], [0.06, 0.74, 0.14, 1.3]] },
];
const CHEER = [
  { lean: 0.02, turn: 0.1, knees: 0.12, feet: 0.03, hands: [[0.24, 1.46, 0.14, -0.6], [0.2, 1.5, 0.16, -0.6]] },
  { lean: 0.04, turn: -0.2, knees: 0.13, feet: 0, hands: [[0.12, 0.66, 0.24], [0.16, 1.44, 0.2, -0.5]] },
];
function nearby({ scene, taken, cloth, still, lite, poses, stripes, shade, hide, keep }) {
  const gl = document.createElement('canvas').getContext('webgl2'), inf = gl?.getExtension('WEBGL_debug_renderer_info'), chip = inf ? gl.getParameter(inf.UNMASKED_RENDERER_WEBGL) : '', CAP = lite ? 420 : /Intel|UHD|Radeon\(TM\) Graphics/i.test(chip) ? 1000 : 2400; gl?.getExtension('WEBGL_lose_context')?.loseContext();
  const U = { uT: { value: 0 } }, mat = new THREE.MeshPhysicalMaterial({ roughness: 0.82, sheen: globalThis.venueWeak ? 0 : 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color('#8f8f98') });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = U.uT;
    sh.vertexShader = `attribute float part; attribute vec4 who; uniform float uT; flat varying float vPart; flat varying vec4 vWho; varying vec3 vAt;\n${sh.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      vPart = part; vWho = who; vAt = position; float hat = who.y; // under a third wears a cap, the rest shows short or long hair
      bool off = (abs(part - 4.) < .5 && hat > .36) || (abs(part - 3.) < .5 && (hat < .3 || hat > .72)) || (abs(part - 5.) < .5 && hat < .72);
      if (off) transformed = vec3(0., 1.2, 0.);
      transformed.xz *= 1. + (who.z - .5) * .16 * step(position.y, 1.06); { float s = smoothstep(.55, 1.2, position.y); transformed.x += s * .012 * sin(uT * (.7 + who.x) + who.z * 40.); transformed.z += s * .01 * sin(uT * (.5 + who.w * .6) + who.x * 40.); }
      #ifdef USE_INSTANCING
      transformed *= step(4., distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(0., 1., 0., 1.)).xyz));
      #endif`);
    sh.fragmentShader = `flat varying float vPart; flat varying vec4 vWho; varying vec3 vAt;
      float hh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float vn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + 1.), f.x), f.y), f.z); }
      vec3 pick(float k, vec3 a, vec3 b, vec3 c, vec3 d){ return k < .25 ? a : k < .5 ? b : k < .75 ? c : d; }\n${sh.fragmentShader}`
      .replace('#include <color_fragment>', `{ int p = int(vPart + .5); float k = fract(vWho.x * 7.31), j = fract(vWho.z * 13.7); vec3 shirt = vColor, c = shirt;
        vec3 skin = pick(vWho.x, vec3(.62, .36, .24), vec3(.72, .45, .31), vec3(.48, .25, .15), vec3(.23, .11, .065)) * (.88 + .24 * k), hair = pick(k, vec3(.018, .014, .012), vec3(.05, .028, .016), vec3(.13, .07, .035), vec3(.30, .20, .10));
        if (p == 0 || p == 7) { if (j < ${stripes}) c = mix(shirt, vec3(.75), smoothstep(-.3, .3, sin(vAt.y * 95.) - .2)); else if (j < .45 && p == 7) c = pick(k, vec3(.02, .05, .2), vec3(.8), vec3(.35, .03, .03), vec3(.03)); if (p == 0 && j > .55 && vAt.z > 0.) c = mix(c, vec3(.8, .78, .7) * (1. - dot(shirt, vec3(.3))) , smoothstep(.02, .0, abs(vAt.y - .87) - .022) * step(abs(vAt.x), .1) * step(.35, vn3(vec3(vAt.x * 60., 3., vWho.z * 90.)))); c *= .72 + .5 * vn3(vAt * vec3(16., 11., 16.) + vWho.z * 50.); }
        else if (p == 1) c = skin; else if (p == 2) c = pick(vWho.w, vec3(.03, .045, .09), vec3(.05, .05, .055), vec3(.09, .13, .22), vec3(.34, .27, .18)) * (.7 + .5 * vn3(vAt * 18. + vWho.x * 30.));
        else if (p == 3 || p == 5) c = hair * (.55 + .9 * vn3(vec3(vAt.x * 160., vAt.y * 18., vAt.z * 160.))); else if (p == 4) c = pick(j, vec3(.015, .04, .17), vec3(.02), vec3(.42, .03, .03), vec3(.6)); else if (p == 6) c = j < .5 ? vec3(.55) : vec3(.04); else if (p == 8) c = vec3(.75, .72, .66);
        else if (p == 9) { c = skin; float y = vAt.y - 1.23, fx = abs(vAt.x) ; if (vAt.z > 0.) { float eye = smoothstep(.024, .008, length(vec2((abs(vNormal.x) * 0. + fx - .033) , (y - .018) * 1.5))); c = mix(c, c * .22, eye); c = mix(c, vec3(.32, .10, .08), smoothstep(.03, .012, length(vec2(fx * .8, (y + .058) * 3.)))); c *= 1. - .25 * smoothstep(.012, .0, abs(y - .042) ) * smoothstep(.055, .03, fx); if (vWho.y < .72 && j > .6) c = mix(c, hair, .6 * smoothstep(-.03, -.06, y)); } }
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n { int p = int(vPart + .5); roughnessFactor = p == 1 || p == 9 ? .55 : p == 3 || p == 5 ? .5 : p == 8 ? .4 : roughnessFactor; }')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (vPart < .5 || abs(vPart - 2.) < .5 || vPart > 6.5 && vPart < 7.5) { vec3 q = vAt * vec3(15., 9., 15.) + vWho.z * 60.; float e = .25, n0 = vn3(q); normal = normalize(normal + (vec3(n0) - vec3(vn3(q + vec3(e, 0, 0)), vn3(q + vec3(0, e, 0)), vn3(q + vec3(0, 0, e)))) * 1.6); }');
  };
  mat.customProgramCacheKey = () => 'whole-people';
  const rows = poses.map((p) => { const g = figure(p, 0.72), who = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); g.setAttribute('who', who); const im = new THREE.InstancedMesh(g, mat, CAP); im.count = 0; im.userData.shade = shade; im.frustumCulled = false; im.castShadow = im.receiveShadow = true; im.setColorAt(0, new THREE.Color()); scene.add(im); return im; });
  rows[0].onBeforeRender = () => { U.uT.value = still ? 1 : (performance.now() / 1000) % 1000; };
  const per = new Map(); taken.forEach((s, i) => { if (!per.has(s.section)) per.set(s.section, []); per.get(s.section).push(i); }); let now = null, sun = null; const r = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }, col = new THREE.Color();
  let light = false;
  return { rows,
    // build the shaders before anybody walks up to a section, so the first flight does not stop for them
    async warm(renderer, camera) { const t = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }); let p; renderer.setRenderTarget(t); try { p = renderer.compileAsync(scene, camera); } finally { renderer.setRenderTarget(null); } try { await p; } catch { /* it will be built on the way instead */ } t.dispose(); },
    fill(section) {
    if (later(section !== now && section?.center, () => this.fill(section))) return; if (!section || (section === now && (light || !(globalThis.venueDetail < 1)))) return; now = section; const list = [], order = [...per.keys()].sort((a, b) => a.center.distanceToSquared(section.center) - b.center.distanceToSquared(section.center));
    for (const s of order) { const l = per.get(s); if (s !== section && (list.length + l.length > CAP * (globalThis.venueDetail ?? 1) || s.center.distanceTo(section.center) > 52)) break; list.push(...l); } list.length = Math.min(list.length, CAP); if (globalThis.venueDetail < 1 && !light) { light = true; rows.forEach((m, k) => { const g = figure(poses[k], 0.5); g.setAttribute('who', m.geometry.attributes.who); m.geometry = g; }); }
    rows.forEach((m) => { m.count = 0; });
    for (const i of list) { const m = rows[(r(i, 1) * rows.length) | 0], n = m.count++; m.setMatrixAt(n, keep[i]); m.setColorAt(n, col.set(cloth[(r(i, 2) * cloth.length) | 0]).multiplyScalar(0.75 + r(i, 3) * 0.4)); m.geometry.attributes.who.setXYZW(n, r(i, 4), r(i, 5), r(i, 6), r(i, 7)); }
    for (const m of rows) { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.who.needsUpdate = true; } hide(list); sun ||= scene.children.find((o) => o.isDirectionalLight && o.castShadow); if (sun) sun.shadow.needsUpdate = true;
  } };
}
