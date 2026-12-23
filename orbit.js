/* The stadium in photographs, all the way round. A handful of aerial photos,
   each taken from a known camera, are projected back onto a simple model of the
   place (stands, floor, stage, ground). Every pixel takes its colour from the
   photo shot closest to where you are looking from, and never from a photo that
   could not see that spot. From a photo's own camera the picture is that photo;
   in between, neighbours melt into each other while the model gives the depth.
   The bowl is the same on both sides of the stage axis, so a photo taken from
   one side also serves, mirrored, from the other. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3;

/* ---------- the model the photos land on ---------- */
function sweep(f, prof) { // a profile of [out from the floor edge, height] carried along the bowl
  const pos = [], idx = [], m = prof.length;
  for (let i = 0; i < f.N; i++) for (const [d, y] of prof) pos.push(f.p[i].x + f.n[i].x * d, y, f.p[i].y + f.n[i].y * d);
  for (let i = 0; i < f.N - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + 1, c = a + m + 1, d = a + m; idx.push(a, b, c, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  // the two open ends beside the stage
  const caps = [0, f.N - 1].map((i) => { const s = new THREE.Shape(prof.concat([[prof[m - 1][0], 0], [prof[0][0], 0]]).map(([d, y]) => new THREE.Vector2(d, y))), c = new THREE.ShapeGeometry(s), p = c.attributes.position; for (let k = 0; k < p.count; k++) { const d = p.getX(k), y = p.getY(k); p.setXYZ(k, f.p[i].x + f.n[i].x * d, y, f.p[i].y + f.n[i].y * d); } c.deleteAttribute('uv'); c.deleteAttribute('normal'); return c.toNonIndexed(); });
  return [g.toNonIndexed(), ...caps];
}
function model({ bowl, stageX }) {
  const seat = 0.95; // the picture of a full stand is its heads, not its concrete
  const parts = sweep(bowl, [[-0.25, 0], [-0.25, 1.9], [0.1, 1.6 + seat], [14.5, 9.0 + seat], [14.76, 11.4], [15.2, 11.4], [15.2, 9.4], [18.1, 9.4], [18.34, 11.05], [18.34, 15.7], [18.8, 15.4 + seat], [32.4, 25.0 + seat], [32.68, 27.7], [33.1, 27.7], [33.1, 10.5], [32.2, 9.8], [32.2, 0]]);
  const box = (w, h, d, x, y, z) => parts.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed());
  parts.push(new THREE.CircleGeometry(1, 96).scale(48.5, 34.5, 1).rotateX(-Math.PI / 2).translate(0, 0.9, 0).toNonIndexed()); // the crowd on the floor
  parts.push(new THREE.PlaneGeometry(1500, 1500, 40, 40).rotateX(-Math.PI / 2).toNonIndexed());
  box(16, 2, 40, stageX, 1, 0); box(8, 1.7, 3, stageX + 12, 0.85, 0);
  parts.push(new THREE.CylinderGeometry(3.6, 3.6, 1.7, 48).translate(stageX + 18, 0.85, 0).toNonIndexed());
  box(3.4, 30, 70, stageX - 13.7, 15, 0); // the black back wall, thick enough that its back never shows its front
  box(13, 1.6, 42, stageX - 1, 21.4, 0); // stage roof
  for (const [w, x, z, t] of [[22, stageX - 3.9, 0, 0], [8, stageX - 1.4, 16.5, -0.35], [8, stageX - 1.4, -16.5, 0.35]]) parts.push(new THREE.PlaneGeometry(w, 14).rotateY(Math.PI / 2 + t).translate(x, 9, z).toNonIndexed()); // LED walls
  const clean = parts.map((g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); return g; });
  const g = mergeGeometries(clean); g.computeVertexNormals(); return g;
}
/* ---------- the shader ---------- */
const VERT = `varying vec3 vW; varying vec3 vN;
void main(){ vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const frag = (views, photos, stageX) => `precision highp float; precision highp sampler2D;
varying vec3 vW; varying vec3 vN;
uniform float uT, uA, uSeen, uTight; uniform vec3 uCam;
${photos.map((_, i) => `uniform sampler2D c${i}, d${i}; uniform float on${i};`).join('\n')}
uniform mat4 vp[${views.length}]; uniform vec3 vc[${views.length}]; uniform vec4 lens[${views.length}];
float hh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y); }
float L(vec3 c){ return dot(c, vec3(.3,.55,.15)); }
vec3 gP; float gSeen; // the spot asked about, and whether any photo truly saw it
vec4 look(sampler2D c, sampler2D d, float on, mat4 m, vec3 at, vec4 ln, float flip){
  vec3 P = gP, N = vN; if (flip > .5) { P.z = -P.z; N.z = -N.z; }
  vec4 q = m * vec4(P, 1.); vec3 s = q.xyz / q.w * .5 + .5;
  vec2 e = min(s.xy, 1. - s.xy); float in_ = smoothstep(0., .07, min(e.x, e.y)) * step(0., q.w);
  vec3 to = normalize(at - P), ca = uCam; if (flip > .5) ca.z = -ca.z;
  float an = acos(clamp(dot(normalize(ca - P), to), -1., 1.));
  float w = in_ * on; if (w <= 0.) return vec4(0.);
  // seen by this camera? compare distances, with room for hair and railings
  float z = texture2D(d, s.xy).r * 2. - 1., zl = 2.*ln.x*ln.y/(ln.y+ln.x-z*(ln.y-ln.x)), zp = q.w;
  float vis = smoothstep(2.6, 1.2, zp - zl);
  float face = smoothstep(.02, .3, abs(dot(normalize(N), to)));
  gSeen = max(gSeen, in_ * on * vis);
  w *= mix(1e-9, 1., vis) * mix(.05, 1., face) * (exp(-an*an*uTight) + 1e-4*exp(-an*3.));
  vec2 uv = s.xy; vec3 k = texture2D(c, uv).rgb;
  // the LED walls flow and breathe with the music
  float wall = step(vW.x, ${(stageX + 4).toFixed(1)}) * step(2.2, vW.y) * step(vW.y, 17.) * step(${(stageX - 8).toFixed(1)}, vW.x);
  if (wall > .5) { vec3 b = textureLod(c, uv, 2.).rgb; float mx = max(b.r, max(b.g, b.b)), mn = min(b.r, min(b.g, b.b)), m = smoothstep(.45,.8,mx) * smoothstep(.25,.55,(mx-mn)/max(mx,.01));
    vec2 q = vW.zy * .35; k = mix(k, texture2D(c, uv + m*.016*(vec2(n2(q+vec2(0.,uT*.7)), n2(q+vec2(9.,-uT*.6)))-.5)).rgb, m); k *= 1. + m*(.14*sin(uT*2.1+vW.z*.35)+.1*pow(.5+.5*sin(uT*6.6),6.)); }
  if (vis < .99) k = mix(vW.y < .01 ? vec3(.17,.135,.085) : vW.y > 27.6 || vW.x < -50. ? vec3(.03,.028,.034) : vec3(.20,.165,.11), k, vis); // no photo saw this spot: plain paving, never a ghost of the stands
  // phones and lamps blink
  if (w > .01) { float hp = L(k) - L(textureLod(c, uv, 4.).rgb); float ph = hh(floor(uv*vec2(170.,96.)));
    k *= 1. + smoothstep(.1,.34,hp) * (1.-smoothstep(.34,.5,L(textureLod(c, uv, 2.6).rgb))) * (.9*pow(.5+.5*sin(uT*(1.2+ph*2.6)+ph*40.),6.)-.2); }
  return vec4(k * w, w);
}
vec4 gather(){ vec4 s = vec4(0.);
${views.map((v, i) => `  s += look(c${v.photo}, d${v.photo}, on${v.photo}, vp[${i}], vc[${i}], lens[${i}], ${v.mirror ? '1.' : '0.'});`).join('\n')}
  return s; }
void main(){
  gP = vW; gSeen = 0.; vec4 s = gather();
  // ground hidden behind the stands in every photo: borrow paving from further out along the same line
  if (vW.y < .01 && gSeen < .98) { float seen = gSeen; vec4 a = s; gP = vec3(vW.x*1.34, vW.y, vW.z*1.34); gSeen = 0.; vec4 b = gather(); s = vec4(mix(b.rgb/max(b.a,1e-18), a.rgb/max(a.a,1e-18), seen), 1.); }
  float r = length(vW.xz);
  vec3 dark = vW.y < .01 ? vec3(.055,.045,.03) : vec3(.05,.035,.055);
  vec3 c = mix(dark, s.rgb / max(s.a, 1e-18), smoothstep(0., 1e-15, s.a));
  if (vW.y > 29.) c = vec3(.028,.026,.032); // the top edge of the black wall
  c = mix(c, vec3(.025,.02,.022), smoothstep(150., 330., r)); // the town falls away into the night
  gl_FragColor = vec4(c * uA, uA); }`;

/* ---------- the layer ---------- */
// photos: [{ name, pos, target, fov, mirror: also use it mirrored }]
export function orbitPhotos({ renderer, bowl, stageX, photos, base = 'assets/', small = false, beam, still = false, ratio = 16 / 9 }) {
  const scene = new THREE.Scene(), geo = model({ bowl, stageX });
  const views = [];
  photos.forEach((p, i) => {
    const cam = new THREE.PerspectiveCamera(p.fov, ratio, 20, 1200); cam.position.copy(p.pos); cam.lookAt(p.target); cam.updateMatrixWorld();
    p.cam = cam; const v = { photo: i, vp: new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), at: cam.position.clone(), lens: new THREE.Vector4(20, 1200, 0, 0) };
    views.push({ ...v, mirror: false }); if (p.mirror) views.push({ ...v, mirror: true });
  });
  // what each camera saw, as depth
  const depthMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }), ds = new THREE.Scene(); ds.add(new THREE.Mesh(geo, depthMat));
  photos.forEach((p) => {
    const rt = new THREE.WebGLRenderTarget(1536, 864, { depthTexture: new THREE.DepthTexture(1536, 864, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(ds, p.cam); renderer.setRenderTarget(was); p.depth = rt.depthTexture;
  });
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const U = { uT: { value: 0 }, uA: { value: 0 }, uTight: { value: 26 }, uCam: { value: new V3() }, vp: { value: views.map((v) => v.vp) }, vc: { value: views.map((v) => v.at) }, lens: { value: views.map((v) => v.lens) } };
  photos.forEach((p, i) => { U[`c${i}`] = { value: black }; U[`d${i}`] = { value: p.depth }; U[`on${i}`] = { value: 0 }; });
  const mat = (o) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: frag(views, photos, stageX), side: THREE.DoubleSide, toneMapped: false, ...o });
  // depth first, with the very same vertex maths, so a fading picture never shows its own inside
  const a = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }', side: THREE.DoubleSide, colorWrite: false }));
  const body = new THREE.Mesh(geo, mat({ transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  a.renderOrder = -1; body.renderOrder = 1; a.frustumCulled = body.frustumCulled = false; scene.add(a, body);
  // live beams over the stage
  const beams = [], tint = ['#b48cff', '#ff5fb2', '#dfe6ff'];
  for (let i = 0; i < (small ? 10 : 16); i++) { const g = beam(tint[i % 3], { uTime: U.uT }), z = -19 + (38 * i) / ((small ? 10 : 16) - 1); g.position.set(stageX + (i % 2 ? 6 : 1), 20.2, z); g.userData.phase = i * 0.7; g.traverse((o) => { if (o.material?.uniforms?.uColor) { o.material = o.material.clone(); o.material.uniforms = { uColor: { value: new THREE.Color(tint[i % 3]) }, uTime: U.uT }; o.userData.c = o.material.uniforms.uColor.value.clone(); o.renderOrder = 4; beams.push(o); } else if (o.isMesh) o.visible = false; }); scene.add(g); beams[beams.length - 1].userData.g = g; }

  const loader = (name) => fetch(`${base}${name}${small ? '-m' : ''}.webp`).then((r) => { if (!r.ok) throw new Error(name); return r.blob(); }).then((bl) => createImageBitmap(bl, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  async function put(i) {
    const im = await loader(photos[i].name), t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = small ? 2 : Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
    renderer.initTexture(t); U[`c${i}`].value = t; im.close?.();
    const t0 = performance.now(), grow = () => { const k = Math.min((performance.now() - t0) / 500, 1); U[`on${i}`].value = i ? k : 1; if (k < 1 && i) requestAnimationFrame(grow); }; grow(); // later photos arrive softly
  }
  const ready = put(0);
  ready.then(async () => { for (let i = 1; i < photos.length; i++) await put(i).catch((e) => console.warn(e)); });

  return {
    ready, U, scene, photos, a: 0,
    render(camera, now) {
      const A = this.a; if (A <= 0.002) return;
      U.uA.value = A; U.uT.value = still ? 3 : now / 1000; U.uCam.value.copy(camera.position);
      const t = U.uT.value;
      beams.forEach((o) => { const g = o.userData.g; g.rotation.z = -0.5 + Math.sin(t * 0.6 + g.userData.phase) * 0.5; g.rotation.x = Math.sin(t * 0.43 + g.userData.phase * 1.3) * 0.5; o.material.uniforms.uColor.value.copy(o.userData.c).multiplyScalar(1.5 * A); });
      const auto = renderer.autoClear, tone = renderer.toneMapping, cs = renderer.outputColorSpace;
      renderer.setRenderTarget(null); renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping;
      if (A > 0.995) renderer.clear(); else renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = auto; renderer.toneMapping = tone; renderer.outputColorSpace = cs;
    },
  };
}
