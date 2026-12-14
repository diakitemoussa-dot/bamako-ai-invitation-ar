// AR · carte d'invitation Bamako.ai S4 (suivi d'image MindAR + three.js).
// Repère : la carte fait 1 unité de large (800 x 1100 px => 1 x 1.375). Le centre de la carte est l'origine.
// Le "monde" (sol virtuel) part du bord bas de la carte : x = droite, y = haut depuis le sol, z = vers l'invité.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { createCohort, loadIdle, loadShirt } from './people.js?v=20261214c';

// ------------------------------------------------------------------ réglages à adapter
const EVENT = {
  dates: '16 · 17 · 18 DÉCEMBRE',          // la carte imprimée dit « date à confirmer » : à valider avant diffusion
  place: 'La Pyramide du Souvenir, Bamako',
  whatsapp: '',                              // numéro au format international sans + (ex. 22370000000). Vide = l'invité choisit le contact
  message: 'Je réserve ma place pour le lancement de Kabakoo Sira (Bamako.ai, Saison 4 · Édition Balanzan).'
};
const CARD_H = 1.375;                        // hauteur de la carte pour une largeur de 1 (800 x 1100)
const COVER_OPACITY = 0;                        // filtre uni posé sur la carte : 0 = retiré (0.94 = fond aubergine en fondu, 1 = fond plein)
const SHOW_LIGHTS = false;
const SHOW_SPARKS = false;      // étincelles et confettis dorés (burst) : désactivés
const PREVIEW = new URLSearchParams(location.search).has('preview');   // aperçu sur ordinateur, sans caméra
const C = { aub: 0x55415D, cre: 0xF8F3EA, or: 0xF9D58B, lav: 0xC3A5C7, arg: 0xB85D3B, nuit: 0x2B1B3D, gold: 0xE8B84A, vert: 0x4A6B4E };

const $ = (id) => document.getElementById(id);
const ease = { out: (t) => 1 - Math.pow(1 - t, 3), inout: (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); } };
const clamp01 = (x) => Math.min(1, Math.max(0, x));
let seed = 42; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

// ------------------------------------------------------------------ voix off (un seul élément audio, débloqué par le premier toucher : exigé par iOS)
const voice = new Audio(); voice.preload = 'auto'; voice.setAttribute('playsinline', '');
let muted = false;
voice.addEventListener('error', () => { if (!voice.src.startsWith('data:')) console.warn('Voix off : fichier audio illisible', voice.src, voice.error && voice.error.code); });
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
function unlockAudio() { voice.src = SILENCE; voice.play().catch(() => {}); }
// Les navigateurs (surtout iOS) bloquent le son sans geste de l'utilisateur. L'animation joue donc seule, sans clic ;
// si le son est bloqué, la séquence continue sur des durées fixes et la voix démarre, calée, au premier toucher.
const DUR = { s1: 7, d1: 8, d2: 8, d3: 8, d4: 6, s2: 30, s3: 14, s4: 13 };
let fallbackTimer = 0, pending = null, gestureArmed = false;
// Sous-titres : le texte de la voix off s'affiche phrase par phrase, calé sur l'audio.
const TEXTS = {
  s1: "Bienvenue ! Voici la route des quatre saisons de Bamako.ai, à Kabakoo.",
  d1: "Saison 1, en mai 2023 : le mois de l'IA au Mali, avec environ 6 000 participants.",
  d2: "Saison 2, en 2024 : Décoloniser pour innover, près de 4 000 visiteuses et visiteurs.",
  d3: "Saison 3, en août 2025 : Soins radicaux, plus de 1 000 participantes et participants.",
  d4: "Et la saison 4, c'est maintenant. C'est ici que tu arrives.",
  s2: "Cette saison porte un nom : l'Édition Balanzan. Le balanzan est un arbre du Sahel, qui garde ses feuilles en saison sèche et donne de l'ombre à tout le monde. Regarde-le grandir : d'abord le tronc et les branches, puis les feuilles. En bambara, dyíríw veut dire « les arbres ». Et maintenant, un scan : le balanzan devient un nuage de points, puis il éclate en étoiles, comme un cosmos.",
  s3: "Sous ces étoiles, la première cohorte, Waati 1 : Balanzan. 1 000 apprenantes et apprenants, de Bamako à Mopti. Dolí, « tenir debout » : ils se lèvent ensemble.",
  s4: "Alors, tu viens ? Rendez-vous en décembre 2026, à La Pyramide du Souvenir, à Bamako. Le Nid de Bamako t'attend. Dis-nous si tu viens !"
};
let subTimer = 0;
function hideSubs() { clearInterval(subTimer); const e = document.getElementById('sub'); if (e) { e.classList.remove('on'); e.textContent = ''; } }
function showSubs(name, t0) {
  clearInterval(subTimer); const e = document.getElementById('sub'); const txt = TEXTS[name]; if (!e || !txt) return;
  const parts = txt.split(/(?<=[.!?])\s+|(?<=:)\s+/).filter(Boolean), total = parts.reduce((a, p) => a + p.length, 0);
  let last = -1;
  const tick = () => {
    const dur = (isFinite(voice.duration) && voice.duration > 1 && !voice.src.startsWith('data:')) ? voice.duration : (DUR[name] || 6);
    const f = Math.min(0.999, (performance.now() - t0) / 1000 / dur); let acc = 0, idx = parts.length - 1;
    for (let i = 0; i < parts.length; i++) { acc += parts[i].length / total; if (f < acc) { idx = i; break; } }
    if (idx !== last) { last = idx; e.textContent = parts[idx]; e.classList.add('on'); }
  };
  tick(); subTimer = setInterval(tick, 120);
}
function stopVoice() { clearTimeout(fallbackTimer); voice.onended = null; voice.pause(); hideSubs(); }
function showSoundHint(on) { const e = document.getElementById('snd'); if (e) e.classList.toggle('on', on); }
function armGesture() {
  if (gestureArmed) return; gestureArmed = true;
  const go = () => {
    ['pointerdown', 'touchend', 'keydown'].forEach((t) => document.removeEventListener(t, go, true));
    showSoundHint(false); gestureArmed = false;
    if (!pending) return;
    const { name, t0 } = pending; pending = null;
    voice.src = `public/audio/${name}.mp3`; voice.muted = muted;
    voice.addEventListener('loadedmetadata', () => { const el = (performance.now() - t0) / 1000; if (el < voice.duration - 0.3) voice.currentTime = el; }, { once: true });
    voice.play().catch(() => {});
  };
  ['pointerdown', 'touchend', 'keydown'].forEach((t) => document.addEventListener(t, go, true));
}
function playClip(name, onend) {
  stopVoice(); pending = null; showSoundHint(false); const t0 = performance.now();
  voice.src = `public/audio/${name}.mp3`; voice.muted = muted; voice.onended = onend;
  showSubs(name, t0);
  const p = voice.play();
  if (p && p.catch) p.catch(() => {
    voice.onended = null; pending = { name, t0 }; showSoundHint(true); armGesture();
    if (onend) fallbackTimer = setTimeout(onend, (DUR[name] || 6) * 1000);
  });
}

// ------------------------------------------------------------------ chargement
const loadbar = document.querySelector('#loadbar i');
const setLoad = (p) => { loadbar.style.width = Math.round(p * 100) + '%'; };
function fail(msg) { $('errmsg').textContent = msg; $('err').classList.add('on'); }
const manager = new THREE.LoadingManager();
manager.onProgress = (_u, i, n) => setLoad(0.1 + 0.8 * i / n);

const assets = {};
async function loadAssets() {
  const gltf = await new GLTFLoader(manager).loadAsync('public/models/balanzan.glb?v=20261214c');
  assets.gltf = gltf;
  await loadIdle('public/data/ped_idle.json'); await loadShirt('public/img/tshirt.png');
  assets.nid = await new GLTFLoader(manager).loadAsync('public/models/nid.glb?v=20261214c');
  assets.leaf = await new THREE.TextureLoader(manager).loadAsync('public/img/feuilles.png');
  assets.leaf.flipY = false; assets.leaf.colorSpace = THREE.SRGBColorSpace; assets.leaf.anisotropy = 4;
  assets.font = await new FontLoader(manager).loadAsync('https://unpkg.com/three@0.160.1/examples/fonts/helvetiker_bold.typeface.json');
}

// ------------------------------------------------------------------ matériaux de l'arbre (croissance dans le shader)
// Même principe que dans Blender : chaque sommet connaît sa distance à la racine (_gd) et le centre de son anneau (_ctr).
const SCAN = { value: -100 };   // hauteur (locale) du plan de balayage LiDAR : sous ce plan le maillage est remplacé par des points
function growthMaterial(base, { taper, delay, random, girth, bark }) {
  const U = { uScan: SCAN, uGrowth: { value: 0 }, uTaper: { value: taper }, uDelay: { value: delay }, uGirth: { value: girth ? 0 : 1 }, uGirthOn: { value: girth ? 1 : 0 } };
  base.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float _gd; attribute vec3 _ctr;
        uniform float uGrowth,uTaper,uDelay,uGirth,uGirthOn;
        varying vec3 vObj;`)
      .replace('#include <begin_vertex>', `
        vec3 cc = vec3(_ctr.x,_ctr.z,-_ctr.y);
        float gd = ${random ? 'fract(sin(dot(cc.xz+cc.y,vec2(12.9898,78.233)))*43758.5453)*8.0' : '_gd'};
        float s = smoothstep(0.0,1.0,clamp((uGrowth-gd-uDelay)/uTaper,0.0,1.0));
        s *= mix(1.0,0.4+0.6*uGirth,uGirthOn);
        vec3 transformed = cc + (position-cc)*s;
        vObj = transformed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 vObj; uniform float uScan;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (vObj.y < uScan) discard;');
    if (bark) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
          float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
            return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                       mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float fis = vn(vec3(vObj.x*7.0,vObj.y*1.2,vObj.z*7.0)) * 0.65 + vn(vec3(vObj.x*22.0,vObj.y*3.0,vObj.z*22.0)) * 0.35;
          diffuseColor.rgb *= 0.55 + 0.9 * smoothstep(0.25,0.8,fis);`);
    }
  };
  base.userData.U = U;
  return base;
}

// ------------------------------------------------------------------ application
let app;
async function build(scene, camera, anchorGroup) {
  // Couverture : une plaque unie aux couleurs Kabakoo posée sur la carte, pour que la 3D se lise sur un fond unique
  // (la carte imprimée, très chargée, reste dessous). Coins arrondis, comme l'exige la charte.
  const cover = (() => { const w = 1.05, h = CARD_H + 0.05, r = 0.07, sh = new THREE.Shape();
    sh.moveTo(-w / 2 + r, -h / 2); sh.lineTo(w / 2 - r, -h / 2); sh.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); sh.lineTo(w / 2, h / 2 - r);
    sh.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); sh.lineTo(-w / 2 + r, h / 2); sh.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    sh.lineTo(-w / 2, -h / 2 + r); sh.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const g = new THREE.ShapeGeometry(sh, 16); g.translate(0, h / 2, 0);   // origine au bord bas : la plaque se déroule vers le haut
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: C.aub, transparent: true, opacity: 0, depthWrite: false })); m.position.set(0, -h / 2, 0.004); m.renderOrder = -1; anchorGroup.add(m); return m; })();
  const world = new THREE.Group(); world.position.y = -CARD_H / 2; anchorGroup.add(world);

  // lumières
  scene.add(new THREE.HemisphereLight(0xfff3dc, 0x55415D, 1.05));
  const sun = new THREE.DirectionalLight(0xfff0d0, 1.9); sun.position.set(-0.6, 1.8, 1.4); scene.add(sun);

  // ---- sol virtuel
  const floor = new THREE.Group(); world.add(floor);
  const fw = 1.7, fd = 1.55;
  const fmesh = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd), new THREE.MeshBasicMaterial({ color: C.or, transparent: true, opacity: 0.15, depthWrite: false }));
  fmesh.rotation.x = -Math.PI / 2; fmesh.position.z = fd / 2; floor.add(fmesh);
  const gp = []; for (let i = 0; i <= 8; i++) { const x = -fw / 2 + fw * i / 8; gp.push(x, 0.001, 0, x, 0.001, fd); }
  for (let j = 0; j <= 7; j++) { const z = fd * j / 7; gp.push(-fw / 2, 0.001, z, fw / 2, 0.001, z); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  const grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: C.or, transparent: true, opacity: 0.32 })); floor.add(grid);
  floor.visible = false;   // sol quadrillé retiré

  const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(43,27,61,.55)'); r.addColorStop(1, 'rgba(43,27,61,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const blob = (w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.002; return m; };

  // ================= SCÈNE 1 : la route et les chiffres
  const road = new THREE.Group(); world.add(road);
  const curve = new THREE.CatmullRomCurve3([[0.02, 0, 1.42], [-0.34, 0, 1.12], [0.3, 0, 0.84], [-0.26, 0, 0.55], [0.14, 0, 0.32], [0.0, 0, 0.12]].map((a) => new THREE.Vector3(...a)));
  const N = 90, W = 0.15, pos = [], idx = [];
  const pts = curve.getSpacedPoints(N);
  pts.forEach((p, i) => { const t = curve.getTangentAt(i / N); const nx = -t.z, nz = t.x; const l = Math.hypot(nx, nz);
    pos.push(p.x + nx / l * W / 2, 0.004, p.z + nz / l * W / 2, p.x - nx / l * W / 2, 0.004, p.z - nz / l * W / 2); });
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setIndex(idx); rg.computeVertexNormals();
  const ribbon = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.4, metalness: 0.25, emissive: 0x6a4a10, emissiveIntensity: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  road.add(ribbon);
  const dashes = new THREE.Group(); road.add(dashes);
  for (let i = 2; i < N - 1; i += 3) { const p = pts[i], t = curve.getTangentAt(i / N);
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.002, 0.028), new THREE.MeshBasicMaterial({ color: C.cre }));
    d.position.set(p.x, 0.0075, p.z); d.rotation.y = Math.atan2(t.x, t.z); d.userData.i = i; dashes.add(d); }

  const digits = []; const tappables = [];
  const info = [
    { k: 'SAISON 1 · 12-26 MAI 2023', t: 'Le mois de l\'IA au Mali', s: 'environ 6 000 participants' },
    { k: 'SAISON 2 · MAI-JUIN 2024', t: 'Décoloniser pour innover', s: 'près de 4 000 visiteuses et visiteurs' },
    { k: 'SAISON 3 · 29-31 AOÛT 2025', t: 'Soins radicaux', s: 'plus de 1 000 participantes et participants' },
    { k: 'SAISON 4 · ÉDITION BALANZAN', t: 'Tu es ici', s: EVENT.place }
  ];
  [0.1, 0.36, 0.62, 0.9].forEach((u, n) => {
    const four = n === 3, size = four ? 0.2 : 0.16 - n * 0.006;
    const g = new TextGeometry(String(n + 1), { font: assets.font, size, height: 0.04, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2 });
    g.computeBoundingBox(); g.translate(-(g.boundingBox.max.x + g.boundingBox.min.x) / 2, 0, -0.02);
    const mat = new THREE.MeshStandardMaterial({ color: four ? C.arg : 0xEAC46C, roughness: 0.35, metalness: 0.3, emissive: four ? 0x7d2e12 : 0x7a5a1a, emissiveIntensity: four ? 0.7 : 0.35 });
    const m = new THREE.Mesh(g, mat); const p = curve.getPointAt(u); m.position.set(p.x, 0.0, p.z + 0.02);
    const grp = new THREE.Group(); grp.add(m); grp.position.copy(m.position); m.position.set(0, 0, 0);
    const sh = blob(size * 1.8, size * 0.9); sh.position.set(0, 0.002, 0); grp.add(sh);
    m.userData.n = n; tappables.push(m);
    road.add(grp); digits.push({ grp, mesh: m, u, n, info: info[n] });
  });

  // ================= L'ARBRE (scènes 2 à 4)
  const tree = new THREE.Group(); world.add(tree);
  const gl = assets.gltf.scene;
  let barkSrc, leafSrc; gl.traverse((o) => { if (o.isMesh) { if (o.name.toLowerCase().includes('bark')) barkSrc = o; else leafSrc = o; } });
  const barkMat = growthMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), { taper: 2.2, delay: 0, girth: true, bark: true });
  const leafMat = growthMaterial(new THREE.MeshStandardMaterial({ map: assets.leaf, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0 }), { taper: 1.2, delay: 0, random: true });
  // Nuage de points « scan LiDAR » : un point sur deux des sommets du tronc, des branches et des cartes de feuilles.
  const cloudGeo = (() => { const P = [], Cc = [];
    for (const src of [barkSrc, leafSrc]) { const pa = src.geometry.attributes.position, ca = src.geometry.attributes.color;
      for (let i = 0; i < pa.count; i += (src === barkSrc ? 1 : 2)) { P.push(pa.getX(i), pa.getY(i), pa.getZ(i)); Cc.push(ca ? ca.getX(i) : 0.6, ca ? ca.getY(i) : 0.6, ca ? ca.getZ(i) : 0.6); } }
    const n = P.length / 3, D = new Float32Array(n * 3), R2 = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      D[i * 3] = r * Math.cos(a); D[i * 3 + 1] = u; D[i * 3 + 2] = r * Math.sin(a); R2[i * 2] = Math.random(); R2[i * 2 + 1] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(D, 3)); g.setAttribute('aRnd', new THREE.BufferAttribute(R2, 2)); return g; })();
  const CLOUD = { uScan: SCAN, uSize: { value: 0.1 }, uK: { value: 900 }, uTime: { value: 0 }, uExp: { value: 0 } };
  const cloudMat = new THREE.ShaderMaterial({ uniforms: CLOUD,
    vertexShader: `attribute vec3 color; attribute vec3 aDir; attribute vec2 aRnd; uniform float uScan,uSize,uK,uTime,uExp; varying vec3 vCol; varying float vVis;
      void main(){
        float d = uScan - position.y; vVis = step(0.0, d); float fl = vVis * exp(-d * 0.9);
        float t = clamp((position.y + 0.3) / 13.2, 0.0, 1.0);
        vec3 lav = vec3(0.765,0.647,0.78), gold = vec3(0.976,0.835,0.545), cre = vec3(0.973,0.953,0.918);
        vec3 grad = t < 0.55 ? mix(lav, gold, t / 0.55) : mix(gold, cre, (t - 0.55) / 0.45);
        float h = fract(sin(dot(position.xz + position.y, vec2(12.9898,78.233))) * 43758.5453);
        vCol = mix(grad, color, 0.22) * (0.82 + 0.18 * sin(uTime * 2.0 + h * 40.0)) + vec3(1.0,0.97,0.85) * fl * 1.5;
        // éclatement : chaque point part vers une position finale aléatoire (ciel d'étoiles) puis dérive lentement
        float e = 1.0 - pow(1.0 - uExp, 3.0); float burst = sin(uExp * 3.14159);
        // les étoiles se forment AUTOUR du modèle (coque autour de la scène, moitié arrière seulement) : rien devant, la vue reste dégagée
        vec3 C = vec3(0.0, 7.0, 0.0); float R = 14.0 + aRnd.x * 12.0;
        vec3 fin = C + aDir * R; fin.y = C.y + aDir.y * R * 0.9; if (fin.y < 0.6) fin.y = 0.6 + (0.6 - fin.y);
        fin.z = -12.0 - abs(aDir.z) * R * 0.9;   // toujours derrière le plan de la carte (z local -10 à -12 selon l'étape)
        fin.x += sin(uTime * 0.3 + aRnd.x * 30.0) * 0.45 * e; fin.y += cos(uTime * 0.25 + aRnd.y * 30.0) * 0.45 * e;
        vec3 pos = mix(position, fin, e) + aDir * burst * 1.6;
        vec3 star = mix(mix(lav, cre, aRnd.y), gold, step(0.7, aRnd.x)) * (0.55 + 0.45 * sin(uTime * (1.5 + aRnd.y * 3.0) + aRnd.x * 50.0));
        vCol = mix(vCol, star, e) + vec3(1.0, 0.95, 0.8) * burst * 0.7;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0); float sc = length(modelViewMatrix[0].xyz);
        float keep = step(fract(aDir.x * 43758.5 + aDir.z * 12.9898), 0.16);   // seule une étoile sur six subsiste : un ciel clairsemé
        float sz = uSize * (1.0 + fl * 1.3) * (1.0 - 0.45 * e + e * aRnd.y * 0.5) * mix(1.0, keep, clamp(e * 2.5, 0.0, 1.0));
        gl_PointSize = vVis > 0.5 ? min(14.0, max(keep > 0.5 || e < 0.3 ? 1.5 : 0.0, sz * sc * uK / (-mv.z))) : 0.0;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vCol; varying float vVis; void main(){ if (vVis < 0.5) discard; if (length(gl_PointCoord - 0.5) > 0.5) discard; gl_FragColor = vec4(vCol, 1.0); }` });
  const scanRing = new THREE.Mesh(new THREE.RingGeometry(10.2, 11.0, 96), new THREE.MeshBasicMaterial({ color: C.or, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  scanRing.rotation.x = -Math.PI / 2; scanRing.position.x = 1.5; scanRing.visible = false;
  const mkTree = (withRing) => { const g = new THREE.Group();
    const b = new THREE.Mesh(barkSrc.geometry, barkMat), l = new THREE.Mesh(leafSrc.geometry, leafMat), p = new THREE.Points(cloudGeo, cloudMat);
    b.frustumCulled = l.frustumCulled = p.frustumCulled = false; g.add(b, l, p); if (withRing) g.add(scanRing); return g; };
  const treeMain = mkTree(true); tree.add(treeMain);
  const treeSmall = mkTree(false); world.add(treeSmall); treeSmall.visible = false;
  const treeBlob = blob(0.9, 0.55); tree.add(treeBlob);

  // ================= SCÈNE 3 : lumières et silhouettes
  const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 30); r.addColorStop(0, 'rgba(255,248,225,1)'); r.addColorStop(.35, 'rgba(249,213,139,.95)'); r.addColorStop(1, 'rgba(249,213,139,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const NL = 1000, lpos = new Float32Array(NL * 3), lfin = new Float32Array(NL * 3), ldel = new Float32Array(NL);
  const cities = []; [['Bamako', 715], ['Ségou', 97], ['Koulikoro', 92], ['Sikasso', 50], ['Mopti', 46]].forEach(([c, n]) => { for (let i = 0; i < n; i++) cities.push(c); });
  for (let i = cities.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cities[i], cities[j]] = [cities[j], cities[i]]; }
  const filieres = ['UX/UI Design', 'Développement web et mobile no-code', 'Marketing digital et création de contenu', 'Data et analyse'];
  for (let i = 0; i < NL; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd());
    lfin[i * 3] = Math.cos(a) * r * 0.78; lfin[i * 3 + 2] = 0.2 + (Math.sin(a) * 0.5 + 0.5) * r * 1.1 + 0.05; lfin[i * 3 + 1] = 0.08 + rnd() * 0.95;
    lpos[i * 3] = lfin[i * 3]; lpos[i * 3 + 1] = 0; lpos[i * 3 + 2] = lfin[i * 3 + 2]; ldel[i] = rnd() * 1.6;
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lpos, 3));
  const lights = new THREE.Points(lg, new THREE.PointsMaterial({ map: dotTex, size: 0.045, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff, opacity: 0 }));
  lights.frustumCulled = false; lights.visible = false; world.add(lights);
  const picker = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xffffff, depthTest: false, transparent: true })); picker.scale.setScalar(0.14); picker.visible = false; world.add(picker);

  // Cohorte : corps de Slop New York (voir js/people.js), debout en demi-cercle sous le ciel, qui font un coucou de la main.
  const SKIN = [0x5a3a2a, 0x6e4733, 0x80553c, 0x4a2f22, 0x95664a];
  const CLOTH = [C.aub, C.arg, C.lav, C.vert, C.or, C.cre];
  const PANTS = [0x2B1B3D, 0x3b2a4a, 0x4a3320, 0x1f2d24];
  const HAIRC = [0x14100e, 0x1b1410, 0x241a14];
  const crowd = [];
  [[7, 0.5, 38], [8, 0.72, 46]].forEach(([n, r, spread], row) => {
    for (let j = 0; j < n; j++) {
      const th = ((j / (n - 1)) * 2 - 1) * spread * Math.PI / 180, i = crowd.length, x = Math.sin(th) * r * 1.15;
      crowd.push({ x, z: 0.55 + Math.cos(th) * r * 0.6, k: (row === 0 ? 1.05 : 0.95) * (0.94 + ((i * 37) % 13) / 100), ry: -x * 0.5,
        t0: 0.12 * ((j * 2 + row) % 15), ph: (i * 1.37) % 6.4, fem: i % 3 === 1, hair: i % 3 === 1, left: i % 2 === 1,
        cloth: 0x0b0b0d, pants: PANTS[i % PANTS.length], skin: SKIN[(i * 3) % SKIN.length], hairCol: HAIRC[i % HAIRC.length] });
    }
  });
  const cohort = createCohort(world, crowd, blob); const people = cohort.group;

  // ================= SCÈNE 4 : le Nid de Bamako
  const nid = new THREE.Group(); world.add(nid); nid.visible = false;
  // Nid de Bamako : modèle 3D fourni (public/models/nid.glb), centré, posé au sol et mis à l'échelle de la scène.
  const nidModel = assets.nid.scene; nidModel.updateMatrixWorld(true);
  const nbox = new THREE.Box3().setFromObject(nidModel), nsize = nbox.getSize(new THREE.Vector3()), nctr = nbox.getCenter(new THREE.Vector3());
  const nk = 0.95 / Math.max(nsize.x, nsize.z);            // la plus grande dimension au sol vaut ~0,95 unité (la carte fait 1)
  const nwrap = new THREE.Group(); nwrap.add(nidModel); nidModel.position.set(-nctr.x, -nbox.min.y, -nctr.z); nwrap.scale.setScalar(nk);
  // Apparition du Nid : fondu. Tous les matériaux passent de transparent à opaque (le Nid est rendu opaque une fois le fondu fini).
  const nidMats = [];
  nidModel.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m) { m.side = THREE.FrontSide; nidMats.push(m); } }); });
  let nidFade = -1;   // dernière opacité appliquée
  nid.add(nwrap);
  const nidBlob = blob(1.5, 0.95); nid.add(nidBlob); nid.position.set(-0.05, 0, 0.5);

  // ================= particules (feuilles dorées, confettis)
  const bits = []; const bitGeo = new THREE.PlaneGeometry(0.035, 0.016);
  const palette = [C.or, 0xE8B84A, C.lav, C.arg, C.cre];
  for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ color: palette[i % 5], side: THREE.DoubleSide })); m.visible = false; world.add(m); bits.push({ m, v: new THREE.Vector3(), life: 0, spin: new THREE.Vector3() }); }
  let bitPtr = 0;
  function burst(origin, n, spread, up, colorsOnly) {
    if (!SHOW_SPARKS) return;
    for (let i = 0; i < n; i++) { const b = bits[bitPtr++ % bits.length];
      b.m.visible = true; b.m.position.copy(origin).add(new THREE.Vector3((rnd() - .5) * spread, (rnd() - .5) * 0.1, (rnd() - .5) * spread));
      b.v.set((rnd() - .5) * 0.25, up * (0.4 + rnd()), (rnd() - .5) * 0.25); b.life = 2.6 + rnd() * 1.2; b.spin.set(rnd() * 8, rnd() * 8, rnd() * 8);
      b.m.material.color.setHex(colorsOnly ? colorsOnly : palette[i % 5]); }
  }

  // ------------------------------------------------------------------ états des scènes
  const S = { scene: 0, t: 0, treeT: 0, riseT: -1, riseDone: false, sel: -1, lost: false, auto: false, runId: 0, slow: 1, coverT: 0, expT: 0, expShown: false };
  const targets = [
    null,
    { p: [0, 0, 0.66], s: 0.078 },   // 2 : l'arbre au centre
    { p: [0, 0, 0.55], s: 0.066 },    // 3 : plus petit, les lumières se lèvent autour
    { p: [0, 0, 0.55], s: 0.066 } // 4 : petit balanzan à côté du Nid
  ];
  const BUBBLES = [
    { k: 'Bamako.ai · Saison 4', t: 'Quatre saisons, une route', s: 'Touche un chiffre pour ouvrir la saison.' },
    { k: 'Le lieu des idées', t: 'dyíríw', g: 1, s: '« arbres »  ·  Sous le balanzan' },
    { k: 'La cohorte Waati 1 : Balanzan', t: 'dolí', g: 1, s: '« tenir debout »' },
    { k: EVENT.dates, t: 'Tu viens ?', s: EVENT.place }
  ];
  const HINTS = ['Touche un chiffre', 'Touche l\'arbre', '', ''];
  const NEXT = ['Suivant ›', 'Suivant ›', 'Suivant ›', ''];

  let bubbleTimer;
  function bubble(b, instant) {
    const el = $('bubble'); clearTimeout(bubbleTimer);
    const apply = () => { el.innerHTML = `<div class="k">${b.k}</div><div class="t${b.g ? ' g' : ''}">${b.t}</div><div class="s">${b.s || ''}</div>`; el.classList.remove('swap'); };
    if (instant) apply(); else { el.classList.add('swap'); bubbleTimer = setTimeout(apply, 180); }
  }
  function dots() { $('dots').innerHTML = [0, 1, 2, 3].map((i) => `<i class="${i === S.scene ? 'on' : ''}"></i>`).join(''); }
  function hint(t) { const h = $('hint'); h.textContent = t; h.style.opacity = t ? 1 : 0; }

  function goto(n) {
    const prev = S.scene; S.scene = Math.max(0, Math.min(3, n)); S.t = 0; S.sel = -1; picker.visible = false;
    bubble(BUBBLES[S.scene], prev === S.scene); dots(); hint(HINTS[S.scene]);
    $('prev').style.visibility = S.scene === 0 ? 'hidden' : 'visible';
    $('next').style.display = S.scene === 3 ? 'none' : '';
    $('next').textContent = S.scene === 2 && S.riseDone ? 'Suivant ›' : NEXT[S.scene];
    $('answers').classList.toggle('on', S.scene === 3);
    $('replay').style.display = S.scene === 3 ? '' : 'none';
    S.slow = S.auto ? 2.4 : 1;   // en lecture guidée la pousse suit le rythme de la voix
    if (S.scene === 3) { nid.visible = true; treeSmall.visible = true; burst(new THREE.Vector3(0, 0.5, 0.5), 40, 0.7, 0.55); S.nidBurst = 0; }
    if (S.scene <= 1) { S.expT = 0; S.expShown = false; }
    if (S.scene === 1) S.scanShown = false;
    if (S.scene === 1 && S.treeT === 0) S.treeT = 0.0001;
    if (S.scene === 0) { S.treeT = 0; }
    if (S.scene === 2 && !S.riseDone) triggerRise();
  }
  function triggerRise() { S.riseT = 0; S.riseDone = true; lights.visible = SHOW_LIGHTS; people.visible = true; cohort.reset(); }

  // ------------------------------------------------------------------ lecture guidée avec voix off
  const SEQ = [
    { scene: 0, clip: 's1' },
    { scene: 0, clip: 'd1', digit: 0 }, { scene: 0, clip: 'd2', digit: 1 }, { scene: 0, clip: 'd3', digit: 2 }, { scene: 0, clip: 'd4', digit: 3 },
    { scene: 1, clip: 's2' }, { scene: 2, clip: 's3' }, { scene: 3, clip: 's4' }
  ];
  const SCENE_CLIP = ['s1', 's2', 's3', 's4'];
  function runStep(i, id) {
    if (!S.auto || id !== S.runId) return;
    const st = SEQ[i];
    if (i === 0 || st.scene !== S.scene) goto(st.scene);
    if (st.digit !== undefined) { const d = digits[st.digit]; d.pop = 0; S.sel = d.n; bubble(d.info); hint(''); }
    if (i === 0) hint('');
    playClip(st.clip, () => {
      if (!S.auto || id !== S.runId) return;
      if (i + 1 < SEQ.length) setTimeout(() => runStep(i + 1, id), 700); else { S.auto = false; hint(''); setTimeout(hideSubs, 1500); }
    });
  }
  // Reprend la séquence à une scène donnée : « Suivant » / « Retour » sautent, puis l'enchaînement automatique continue.
  function startAuto(scene = 0) {
    stopVoice(); S.auto = true; S.runId++; S.coverT = 0;
    if (scene <= 1) { S.riseDone = false; S.riseT = -1; }
    if (scene === 0) { S.treeT = 0; digits.forEach((d) => { d.pop = undefined; }); }
    const i = SEQ.findIndex((s) => s.scene === scene);
    S.scene = -1;            // force la réinitialisation de la scène à l'entrée de runStep
    runStep(i, S.runId);
  }

  // ------------------------------------------------------------------ interactions
  const ray = new THREE.Raycaster(); ray.params.Points.threshold = 0.035; const ndc = new THREE.Vector2();
  function pick(ev) {
    const r = renderer_dom().getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    if (S.scene === 0) { const h = ray.intersectObjects(tappables, false)[0]; if (h) { const d = digits[h.object.userData.n]; d.pop = 0; S.sel = d.n; bubble(d.info); hint(''); } }
    else if (S.scene === 1) { const h = ray.intersectObjects(treeMain.children, false)[0]; if (h) { burst(new THREE.Vector3(0, 0.55, 0.62), 22, 0.5, -0.25, 0xF9D58B); bubble({ k: 'Sous le balanzan', t: 'Matières, paroles et sciences en dialogue', s: 'Faidherbia albida · l\'arbre qui garde ses feuilles en saison sèche' }); hint(''); } }
    else if (S.scene === 2 && S.riseDone) {
      const h = SHOW_LIGHTS ? ray.intersectObject(lights)[0] : null;
      if (h) { const i = h.index; picker.position.set(lpos[i * 3], lpos[i * 3 + 1], lpos[i * 3 + 2]); picker.visible = true; S.sel = i;
        bubble({ k: 'Waati 1 : Balanzan', t: cities[i], s: 'Filière : ' + filieres[i % 4] }); hint(''); }
    }
  }
  let rdom; const renderer_dom = () => rdom;
  function say(title, text, btn, fn) {
    const t = $('toast'); t.innerHTML = `<b>${title}</b><p>${text}</p>${btn ? `<button class="btn" id="toastbtn">${btn}</button>` : ''}<br><button class="btn ghost" id="toastx" style="color:#55415D;border-color:#C3A5C7;margin-top:8px">Fermer</button>`;
    t.classList.add('on'); $('toastx').onclick = () => t.classList.remove('on'); if (btn) $('toastbtn').onclick = fn;
  }
  function wire() {
    $('next').onclick = () => startAuto(Math.min(3, S.scene + 1));
    $('prev').onclick = () => startAuto(Math.max(0, S.scene - 1));
    $('replay').onclick = () => startAuto();
    $('mute').onclick = () => { muted = !muted; voice.muted = muted; $('mute').textContent = muted ? 'Son coupé' : 'Son activé'; };
    $('yes').onclick = () => { burst(new THREE.Vector3(0, 0.45, 0.5), 80, 0.9, 0.9);
      const url = 'https://wa.me/' + EVENT.whatsapp + '?text=' + encodeURIComponent(EVENT.message);
      say('Merci, on t\'attend !', 'Dis-nous que tu viens : ton message est déjà écrit.', 'Ouvrir WhatsApp', () => { window.open(url, '_blank'); }); };
    $('maybe').onclick = () => say('Pas de souci', 'Le balanzan donne de l\'ombre à tout le monde. Reviens quand tu veux.', null);
    $('no').onclick = () => say('Merci d\'être passé', 'La porte du Nid reste ouverte. À bientôt, peut-être.', null);
    document.addEventListener('pointerdown', (e) => { if (e.target.closest('button,#toast')) return; pick(e); });
  }

  // ------------------------------------------------------------------ animation
  const tmp = new THREE.Vector3();
  function update(dt) {
    S.t += dt; const t = S.t;
    S.coverT += dt; const cv = ease.inout(clamp01(S.coverT / 1.6)); cover.material.opacity = cv * COVER_OPACITY; cover.visible = cv > 0.002;   // fondu en filtre
    // ---- scène 1 : la route se trace, les chiffres se dressent
    const sc1 = S.scene === 0, drawT = sc1 ? clamp01(t / 2.6) : 0;
    ribbon.geometry.setDrawRange(0, Math.floor(N * ease.inout(drawT)) * 6);
    dashes.children.forEach((d) => { d.visible = d.userData.i / N <= ease.inout(drawT); });
    road.visible = sc1 || t < 0.7;
    const roadK = sc1 ? 1 : 1 - clamp01(t / 0.6); road.scale.setScalar(Math.max(0.001, roadK)); road.position.y = 0;
    digits.forEach((d, i) => { const a = sc1 ? clamp01((t - 0.35 - d.u * 2.1) / 0.5) : 0; const bob = sc1 ? 1 + Math.sin(t * 2.2 + i) * 0.015 : 1;
      let pop = 1; if (d.pop !== undefined) { d.pop += dt; pop = 1 + Math.sin(clamp01(d.pop / 0.45) * Math.PI) * 0.22; }
      const sel = (S.sel === d.n && sc1) ? 1.12 : 1; d.grp.scale.setScalar(Math.max(0.001, ease.back(a) * bob * pop * sel)); });
    // ---- arbre
    if (S.scene >= 1) S.treeT += dt; else S.treeT = 0;
    const tt = S.scene === 1 ? S.t / S.slow : (S.scene > 1 ? 99 : 0);
    barkMat.userData.U.uGrowth.value = S.scene === 0 ? 0 : ease.inout(clamp01(tt / 4.6)) * 21.5;
    barkMat.userData.U.uGirth.value = S.scene === 0 ? 0 : ease.out(clamp01(tt / 5));
    leafMat.userData.U.uGrowth.value = S.scene === 0 ? 0 : ease.inout(clamp01((tt - 3.6) / 3.2)) * 9.4;
    // ---- scan LiDAR : le plan monte du sol à la cime ; dessous, le feuillage devient un nuage de points
    const scanStart = S.slow > 1 ? 20 : 7.5, scanDur = 4.2;
    const prog = S.scene === 1 ? clamp01((S.t - scanStart) / scanDur) : (S.scene >= 2 ? 1 : 0);
    SCAN.value = prog >= 1 ? 99 : (prog > 0 ? -0.6 + ease.inout(prog) * 14.4 : -100);
    CLOUD.uTime.value += dt; CLOUD.uK.value = (rdom ? rdom.height : 900) / (2 * Math.tan(camera.fov * Math.PI / 360));
    if (S.scene >= 2 || (S.scene === 1 && prog >= 1 && S.t > scanStart + scanDur + 1)) S.expT += dt;
    const expP = clamp01(S.expT / 3.6); CLOUD.uExp.value = expP;
    if (S.expT > 0 && !S.expShown && S.scene === 1) { S.expShown = true; bubble({ k: 'Cosmos', t: 'Le balanzan devient poussière d\'étoiles', s: 'Chaque point rejoint le ciel.' }); }
    scanRing.visible = prog > 0 && prog < 1; scanRing.position.y = Math.max(0, SCAN.value); scanRing.material.opacity = 0.9 * Math.sin(prog * Math.PI);
    if (S.scene === 1 && prog > 0 && !S.scanShown) { S.scanShown = true; bubble({ k: 'Scan LiDAR', t: 'Le balanzan en nuage de points', s: 'Chaque point est une mesure laser.' }); hint(''); }
    const tg = targets[Math.max(1, S.scene)] || targets[1]; const k = 1 - Math.pow(0.0015, dt);
    tree.position.x += (tg.p[0] - tree.position.x) * k; tree.position.z += (tg.p[2] - tree.position.z) * k;
    const ts = tree.scale.x + (tg.s - tree.scale.x) * k; tree.scale.setScalar(ts);
    treeBlob.scale.setScalar(1 / Math.max(ts, 0.001) * 0.078);
    tree.visible = S.scene >= 1;
    treeBlob.material.opacity = ease.inout(clamp01(tt / 3)) * (1 - expP);
    treeSmall.scale.setScalar(targets[3].s); treeSmall.position.set(targets[3].p[0], 0, targets[3].p[2]);
    treeSmall.visible = false;   // le balanzan est devenu un ciel d'étoiles : plus de petit arbre à l'étape 4
    // ---- lumières et silhouettes
    if (S.riseT >= 0) { S.riseT += dt;
      for (let i = 0; i < NL; i++) { const a = ease.out(clamp01((S.riseT - ldel[i]) / 1.4)); lpos[i * 3 + 1] = lfin[i * 3 + 1] * a + Math.sin(S.riseT * 1.3 + i) * 0.012 * a; }
      lg.attributes.position.needsUpdate = true; lights.material.opacity = Math.min(1, S.riseT / 0.8);
      cohort.update(dt); }
    lights.visible = SHOW_LIGHTS && S.riseT >= 0 && S.scene >= 2; people.visible = S.riseT >= 0 && S.scene === 2;
    if (S.scene === 3 && SHOW_LIGHTS) { lights.visible = S.riseT >= 0; lights.material.opacity = 0.55; }
    if (picker.visible) picker.scale.setScalar(0.12 + Math.sin(t * 6) * 0.015);
    // ---- Nid
    nid.visible = S.scene === 3; nid.scale.setScalar(1);
    {
      const fa = S.scene === 3 ? ease.inout(clamp01((S.t - 0.3) / 2.2)) : 0;          // fondu de 0,3 s à 2,5 s
      if (Math.abs(fa - nidFade) > 0.002 || fa === 0 || fa === 1) { nidFade = fa;
        nidMats.forEach((m) => { const tr = fa < 0.999; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = fa; m.depthWrite = true; }); }
      nidBlob.scale.setScalar(1); if (nidBlob.material) { nidBlob.material.transparent = true; nidBlob.material.opacity = (nidBlob.material.userData.o0 ??= nidBlob.material.opacity) * fa; }
    }
    // ---- particules
    bits.forEach((b) => { if (!b.m.visible) return; b.life -= dt; if (b.life <= 0 || b.m.position.y < 0) { b.m.visible = false; return; }
      b.v.y -= 0.35 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.spin.x * dt; b.m.rotation.y += b.spin.y * dt; b.m.rotation.z += b.spin.z * dt; });
  }

  return { world, update, goto, wire, startAuto, setDom: (d) => { rdom = d; }, S,
    setLost: (v) => { S.lost = v; $('lost').classList.toggle('on', v); if (v) voice.pause(); else if (voice.src && !voice.ended && S.auto) voice.play().catch(() => {}); } };
}

// ------------------------------------------------------------------ démarrage : MindAR (téléphone) ou aperçu (ordinateur)
async function main() {
  const btn = $('start');
  try { await loadAssets(); } catch (e) { fail('Le chargement a échoué. Vérifie ta connexion et recharge la page.'); console.error(e); return; }
  setLoad(1); btn.disabled = false; $('intro-status').textContent = PREVIEW ? 'Démarrage…' : 'Autorise la caméra…';

  btn.onclick = async () => {
    unlockAudio(); btn.disabled = true;
    try {
      if (PREVIEW) await startPreview(); else await startAR();
      $('intro').style.display = 'none';
    } catch (e) {
      console.error(e);
      const m = String(e && (e.message || e));
      fail(/denied|permission|NotAllowed/i.test(m) ? 'Il faut autoriser la caméra pour voir la carte prendre vie. Autorise-la dans les réglages du navigateur, puis recharge.'
        : /secure|https/i.test(m) ? 'Cette page doit être ouverte en https pour utiliser la caméra.' : 'La caméra n\'a pas pu démarrer. Ferme les autres applications qui l\'utilisent et recharge la page.');
    }
  };
  btn.click();   // démarrage automatique, sans toucher l'écran
}

async function startAR() {
  const { MindARThree } = await import('mindar-image-three');
  const mindar = new MindARThree({ container: $('ar'), imageTargetSrc: 'public/card.mind', uiLoading: 'no', uiScanning: 'no', uiError: 'no', maxTrack: 1, filterMinCF: 0.0005, filterBeta: 0.05 });
  const { renderer, scene, camera } = mindar;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.localClippingEnabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const anchor = mindar.addAnchor(0);
  app = await build(scene, camera, anchor.group); app.setDom(renderer.domElement); app.wire();
  let started = false;
  anchor.onTargetFound = () => { $('scan').classList.remove('on'); app.setLost(false); if (!started) { started = true; app.startAuto(); } };
  anchor.onTargetLost = () => { app.setLost(true); };
  await mindar.start();
  $('hud').classList.add('on'); $('scan').classList.add('on'); app.goto(0);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => { app.update(Math.min(clock.getDelta(), 0.05)); renderer.render(scene, camera); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) renderer.setAnimationLoop(null); else { clock.getDelta(); renderer.setAnimationLoop(() => { app.update(Math.min(clock.getDelta(), 0.05)); renderer.render(scene, camera); }); } });
}

async function startPreview() {
  const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.localClippingEnabled = true; renderer.setSize(innerWidth, innerHeight); renderer.outputColorSpace = THREE.SRGBColorSpace; $('ar').appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3b2f3a);
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.05, 20); camera.position.set(0.15, 0.1, 3.3); camera.lookAt(0, -0.2, 0.5);
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  const anchor = new THREE.Group(); scene.add(anchor);
  const tex = await new THREE.TextureLoader().loadAsync('public/img/card.png'); tex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, CARD_H), new THREE.MeshBasicMaterial({ map: tex })); anchor.add(card);
  app = await build(scene, camera, anchor); app.setDom(renderer.domElement); app.wire();
  $('hud').classList.add('on'); const qs = new URLSearchParams(location.search);
  if (qs.has('scene')) app.goto(Number(qs.get('scene')) - 1); else app.startAuto();
  window.__app = app;
  const ff = Number(new URLSearchParams(location.search).get('t') || 0);   // avance rapide (tests) : ?t=8
  for (let i = 0; i < ff / 0.05; i++) app.update(0.05);
  const clock = new THREE.Clock(); let sw = 0;
  renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); sw += dt; camera.position.x = 0.15 + Math.sin(sw * 0.35) * 0.12; camera.lookAt(0, -0.2, 0.5); app.update(dt); renderer.render(scene, camera); });
}

main();
