// La cohorte : des personnages qui se lèvent puis font un coucou de la main.
// Corps et squelette (15 os) de Slop New York (mrdoob, licence MIT : js/LICENCE_slop-newyork.txt), repris tels qu'utilisés dans Bamako Drive.
// Le skinning est refait en WebGL : une texture flottante contient la pose de chaque personne (quaternion + translation par os).
// Animation = respiration (clip Idle de Taama, déjà adapté à ce squelette) + coucou fabriqué à la main sur les os du bras.
import * as THREE from 'three';
import { BONE_COUNT, BIND, buildPersonGeometry } from './ped_body.js?v=20261214d';

const POSE_W = 48;                                                          // texels par personne (voir pedSkin)
const PARENT = [-1, -1, 1, 1, 3, 1, 5, -1, 7, 8, 9, -1, 11, 12, 13];
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const back = (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

// ---- clip Idle (rotations monde des 15 os, int16) ----
let IDLE = null;
export async function loadIdle(url) {
  const j = await fetch(url).then((r) => r.json()), c = j.clips.Idle;
  const bin = atob(c.q), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const q16 = new Int16Array(u8.buffer), q = new Float32Array(q16.length); for (let i = 0; i < q.length; i++) q[i] = q16[i] / 32767;
  IDLE = { n: c.n, dur: c.dur, q };
}
const _q = new Float32Array(BONE_COUNT * 4);
function sampleIdle(t) {
  const c = IDLE, f = (((t / c.dur) % 1) + 1) % 1 * c.n, i = Math.floor(f), u = f - i, a = i % c.n, b = (i + 1) % c.n;
  for (let k = 0; k < BONE_COUNT; k++) { const A = (a * 15 + k) * 4, B = (b * 15 + k) * 4; const d = c.q[A] * c.q[B] + c.q[A + 1] * c.q[B + 1] + c.q[A + 2] * c.q[B + 2] + c.q[A + 3] * c.q[B + 3], s = d < 0 ? -1 : 1;
    let x = c.q[A] * (1 - u) + c.q[B] * s * u, y = c.q[A + 1] * (1 - u) + c.q[B + 1] * s * u, z = c.q[A + 2] * (1 - u) + c.q[B + 2] * s * u, w = c.q[A + 3] * (1 - u) + c.q[B + 3] * s * u; const l = Math.hypot(x, y, z, w) || 1;
    _q[k * 4] = x / l; _q[k * 4 + 1] = y / l; _q[k * 4 + 2] = z / l; _q[k * 4 + 3] = w / l; }
}

// ---- le t-shirt « Forme-toi, Kabakoo ta vie. » : image recadrée sur l'impression, dessinée dans un canvas ----
let SHIRT = null;
export function loadShirt(url) {
  return new Promise((ok) => { const im = new Image(); im.onload = () => {
    const c = document.createElement('canvas'); c.width = 580; c.height = 640; c.getContext('2d').drawImage(im, 570, 620, 580, 640, 0, 0, 580, 640); SHIRT = c; ok(); };
    im.onerror = () => { console.warn('t-shirt introuvable'); ok(); }; im.src = url; });
}
const PRINT_W = 0.27, PRINT_H = 0.298, PRINT_TOP = 1.435;   // impression : 27 cm de large, haut à 1,435 m (pose de référence)

// ---- matériau : même skinning que Bamako Drive, sans textures de tissu (couleur unie par partie) ----
function skinnedMaterial(tex, printTex) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPose = { value: tex }; sh.uniforms.uPrint = { value: printTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform highp sampler2D uPose; attribute vec4 skin; attribute vec3 femaleDelta; attribute vec3 hairDelta; varying vec3 vPedCol; varying vec3 vSkin; varying vec3 vBind; varying float vPartF;
vec3 pedRot(vec4 q, vec3 v) { return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void pedSkin(out vec3 P, out vec3 N) {
  int row = gl_InstanceID; vec4 meta = texelFetch(uPose, ivec2(38, row), 0); int part = int(skin.w + 0.5);
  vec3 p = position + femaleDelta*meta.x; if (part == 6) p += hairDelta*meta.y;
  int a = int(skin.x + 0.5), b = int(skin.y + 0.5);
  vec4 qa = texelFetch(uPose, ivec2(a*2, row), 0), ta = texelFetch(uPose, ivec2(a*2 + 1, row), 0), qb = texelFetch(uPose, ivec2(b*2, row), 0), tb = texelFetch(uPose, ivec2(b*2 + 1, row), 0);
  P = mix(ta.w*pedRot(qa, p) + ta.xyz, tb.w*pedRot(qb, p) + tb.xyz, skin.z);
  N = normalize(mix(pedRot(qa, normal), pedRot(qb, normal), skin.z));
  vPedCol = texelFetch(uPose, ivec2(30 + part, row), 0).rgb; vSkin = texelFetch(uPose, ivec2(34, row), 0).rgb; vBind = position; vPartF = float(part);
}`)
      .replace('#include <beginnormal_vertex>', 'vec3 pedP; vec3 objectNormal; pedSkin(pedP, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = pedP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPedCol; varying vec3 vSkin; varying vec3 vBind; varying float vPartF; uniform sampler2D uPrint;').replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec3 pc = vPedCol;
      if (vPartF > 2.5 && vPartF < 3.5 && vBind.y < 1.27) pc = vSkin;                       // manches courtes : le bras est nu sous la manche
      if (vPartF < 0.5) { if (vBind.y > 1.5) pc = vSkin;                                      // le cou sort du col
        else if (vBind.z > 0.0) { vec2 st = vec2(vBind.x/${PRINT_W.toFixed(3)} + 0.5, 1.0 - (${PRINT_TOP.toFixed(3)} - vBind.y)/${PRINT_H.toFixed(3)});
          if (st.x > 0.0 && st.x < 1.0 && st.y > 0.0 && st.y < 1.0) pc = mix(pc, vec3(0.93), smoothstep(0.35, 0.65, texture2D(uPrint, st).r)); } }
      vec4 diffuseColor = vec4( diffuse*pc, opacity );`);
  };
  m.customProgramCacheKey = () => 'cohortSkin';
  return m;
}

const _R = Array.from({ length: BONE_COUNT }, () => new THREE.Quaternion()), _J = Array.from({ length: BONE_COUNT }, () => new THREE.Vector3());
const _Q0 = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _pt = new THREE.Vector3(), _pw = new THREE.Vector3(), _zq = new THREE.Quaternion(), _AZ = new THREE.Vector3(0, 0, 1), _E = new THREE.Euler();

/**
 * @param parent  groupe qui reçoit les personnages (repère du monde de la scène)
 * @param list    [{ x, z, k, ry, t0, ph, fem, hair, cloth, pants, skin, hairCol, left }]
 * @param blob    fonction (largeur, profondeur) -> maillage d'ombre douce posé au sol
 */
export function createCohort(parent, list, blob) {
  const geo = buildPersonGeometry(1), N = list.length;
  const data = new Float32Array(POSE_W * N * 4), tex = new THREE.DataTexture(data, POSE_W, N, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const printTex = new THREE.CanvasTexture(SHIRT || document.createElement('canvas')); printTex.generateMipmaps = true; printTex.anisotropy = 4;
  const mesh = new THREE.InstancedMesh(geo, skinnedMaterial(tex, printTex), N); mesh.frustumCulled = false;
  const I = new THREE.Matrix4(); for (let i = 0; i < N; i++) mesh.setMatrixAt(i, I);
  const group = new THREE.Group(); group.add(mesh); parent.add(group); group.visible = false;
  const shadows = list.map((p) => { const b = blob(0.2, 0.12); b.position.x = p.x; b.position.z = p.z; b.position.y = 0.002; b.scale.setScalar(p.k); group.add(b); return b; });
  // couleurs unies par partie : corps, jambes, chaussures, manches, mains, tête, cheveux, cheveux longs
  list.forEach((p, i) => {
    const cols = [p.cloth, p.pants, 0x1b1420, p.cloth, p.skin, p.skin, p.hairCol, p.hairCol], o = i * POSE_W * 4;
    cols.forEach((hex, k) => { const c = new THREE.Color(hex), a = o + (30 + k) * 4, b = o + (39 + k) * 4; data[a] = c.r; data[a + 1] = c.g; data[a + 2] = c.b; data[a + 3] = -1; data[b] = c.r; data[b + 1] = c.g; data[b + 2] = c.b; });
    data[o + 38 * 4] = p.fem ? 1 : 0; data[o + 38 * 4 + 1] = p.hair ? 1 : 0;
  });
  let time = 0;

  // le coucou : le bras lève sur le côté, l'avant-bras balance de gauche à droite, puis le bras redescend
  const WAVE = 3.4, PERIOD = 6.4;
  function waveAmounts(u, ph) {   // u : secondes depuis la fin du lever
    const c = (((u + ph) % PERIOD) + PERIOD) % PERIOD; if (c > WAVE) return [0, 0];
    const raise = smooth(0, 0.55, c) * (1 - smooth(WAVE - 0.55, WAVE, c));
    return [raise, Math.sin((c - 0.45) * Math.PI * 2 * 2.3) * raise];
  }
  const RZ = (b, ang) => { _zq.setFromAxisAngle(_AZ, ang); _R[b].premultiply(_zq); };   // rotation monde autour de l'axe avant (Z)

  function update(dt) {
    time += dt;
    for (let i = 0; i < N; i++) {
      const p = list[i], u = time - p.t0, a = clamp01(u / 0.9), e = Math.max(0.001, back(a)), fem = p.fem ? 1 : 0, bind = BIND[fem];
      sampleIdle(time + p.ph);
      for (let b = 0; b < BONE_COUNT; b++) _R[b].set(_q[b * 4], _q[b * 4 + 1], _q[b * 4 + 2], _q[b * 4 + 3]);
      if (a >= 1) {
        const [raise, osc] = waveAmounts(u - 0.9 - 0.6, p.ph * 1.3), side = p.left ? -1 : 1;   // right = bras droit du personnage (à gauche à l'écran)
        if (raise > 0) { const ub = p.left ? 3 : 5, fb = p.left ? 4 : 6;
          RZ(ub, side * raise * (-122 * Math.PI / 180));                                         // bras : de « le long du corps » à « levé à 140° »
          RZ(fb, side * raise * ((-167 + 32 * osc) * Math.PI / 180)); }                         // avant-bras : à la verticale, balancé de ±32°
      }
      for (let b = 0; b < BONE_COUNT; b++) { const par = PARENT[b]; if (par < 0) _J[b].copy(bind[b]); else _J[b].copy(bind[b]).sub(bind[par]).applyQuaternion(_R[par]).add(_J[par]); }
      const s = 0.17 * p.k * e;                                                               // 1,75 m -> ~0,30 unité de la scène
      _E.set(0, p.ry, 0); _Q0.setFromEuler(_E);
      const o = i * POSE_W * 4;
      for (let b = 0; b < BONE_COUNT; b++) {
        _pq.copy(_Q0).multiply(_R[b]);
        _pt.copy(_J[b]).applyQuaternion(_Q0).multiplyScalar(s); _pt.x += p.x; _pt.z += p.z;
        _pw.copy(bind[b]).applyQuaternion(_pq).multiplyScalar(s); _pt.sub(_pw);
        const k = o + b * 8; data[k] = _pq.x; data[k + 1] = _pq.y; data[k + 2] = _pq.z; data[k + 3] = _pq.w; data[k + 4] = _pt.x; data[k + 5] = _pt.y; data[k + 6] = _pt.z; data[k + 7] = s;
      }
      shadows[i].scale.setScalar(p.k * Math.min(1, e));
    }
    tex.needsUpdate = true;
  }
  function reset() { time = 0; update(0); }
  return { group, update, reset };
}
