// AR · carte d'invitation Bamako.ai S4 (suivi d'image MindAR + three.js).
// Repère : la carte fait 1 unité de large (736 x 1062 px => 1 x 1.443). Le centre de la carte est l'origine.
// Le "monde" (sol virtuel) part du bord bas de la carte : x = droite, y = haut depuis le sol, z = vers l'invité.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCohort, loadIdle, loadShirt } from './people.js?v=20261214z';
import { createSeasons } from './seasons.js?v=20261214y9';

// ------------------------------------------------------------------ réglages à adapter
const EVENT = {
  dates: 'JEUDI 17 DÉCEMBRE 2026 · 9 H 30',   // d’après la carte imprimée
  place: 'Kabakoo, Missabougou, Bamako',
  whatsapp: '',                              // numéro au format international sans + (ex. 22370000000). Vide = l'invité choisit le contact
  message: 'Je réserve ma place pour le lancement de Kabakoo Sira (Bamako.ai, Saison 4 · Édition Balanzan).'
};
const CARD_H = 1.443;                        // hauteur de la carte pour une largeur de 1 (736 x 1062)
const FLOOR_PX = 775;                        // niveau où les modèles se posent sur la carte, en pixels depuis le haut (775 = au niveau de « Scanne le QR code » ; le bas de la carte n’est pas utilisé)
const SEASON_Y = -0.05;                      // base des illustrations des saisons 1 à 3, dans le repère de l’ancre (0 = centre de la carte)
const FLOOR_Y = CARD_H / 2 - (FLOOR_PX / 1062) * CARD_H;   // même niveau, dans le repère de l’ancre (0 = centre de la carte)                        // hauteur de la carte pour une largeur de 1 (736 x 1062)
const COVER_OPACITY = 0;                        // filtre uni posé sur la carte : 0 = retiré (0.94 = fond aubergine en fondu, 1 = fond plein)
const SHOW_LIGHTS = false;
const SHOW_SPARKS = false;      // étincelles et confettis dorés (burst) : désactivés
const SHOW_SCAN_RING = false;   // anneau doré du balayage LiDAR : invisible (le balayage des points continue)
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
const DUR = { k1: 38.84, k2: 31.74, k3: 30.99, d4: 9.68, s2: 48.59, s3: 32.2, s4: 36.31 };
let fallbackTimer = 0, pending = null, gestureArmed = false;
// Sous-titres : chaque phrase s’affiche à son heure exacte dans l’audio [début s, fin s, texte]. Les phrases en bambara (voix humaines de la partition Yɛrɛ-yɛrɛ) portent leur traduction française à la ligne.
const CUES = {
  k1: [[1, 4.6, "Viens. Assieds-toi un instant."],
    [5.05, 12.01, "Je vais te raconter une histoire. L’histoire d’un arbre, et celle de Bamako.ai."],
    [12.46, 18.46, "Tout commence en mai 2023, à Kabakoo. Saison 1 : l’IA."],
    [18.91, 27.81, "Une graine qu’on plante. Et très vite, environ 6 000 personnes s’en approchent, curieuses, pour voir ce qui va pousser."],
    [28.41, 38.85, "Mɔgɔ ye kisɛ ye, kisɛ dɔnbali.\n« La personne est un grain, un grain qu’on ne peut connaître. »"]],
  k2: [[1, 3.62, "Alors la graine prend racine."],
    [4.07, 8.22, "Saison 2, en 2024 : l’architecture."],
    [8.67, 14.67, "Décoloniser pour innover : on bâtit ensemble, solidement, comme un tronc qui monte."],
    [15.12, 19.82, "Près de 4 000 visiteuses et visiteurs sont venus s’y appuyer."],
    [20.42, 31.75, "Dali bɔra tiw la.\n« La création est issue des signes, des signes divins. »"]],
  k3: [[1, 3.57, "Puis l’arbre ouvre ses branches."],
    [4.02, 8.75, "Saison 3, en août 2025 : Soins radicaux."],
    [9.2, 13.32, "Prendre soin les uns des autres, et de toute la communauté."],
    [13.77, 19.08, "Plus de 1 000 personnes sont venues, et personne n’est reparti comme il était arrivé."],
    [19.68, 31.01, "Kɛnɛya.\n« La santé, kɛnɛya, fait connaître à la pensée le dessous des choses. »"]],
  d4: [[1, 3.54, "Et maintenant, l’arbre est là."],
    [3.99, 8.48, "La saison 4 commence. Et elle porte son nom."]],
  s2: [[1, 2.87, "Le balanzan."],
    [3.32, 12.49, "Un arbre du Sahel, têtu et généreux. Quand tout sèche autour de lui, il garde ses feuilles, et il donne de l’ombre à tout le monde."],
    [12.94, 17.4, "Ses racines nourrissent la terre, et les champs qui l’entourent en profitent."],
    [17.85, 22.87, "Regarde-le grandir : d’abord le tronc et les branches, puis les feuilles."],
    [23.32, 26.97, "Écoute comment on parle des arbres, en bambara."],
    [27.57, 39.4, "Jiridɔn, sodɔn, jidɔn, yɛrɛdɔn ɲɔgɔn tɛ.\n« Savoir grimper aux arbres, monter à cheval, nager : tout cela est appréciable, mais rien ne vaut la connaissance de soi. »"],
    [39.85, 47.39, "Et maintenant, regarde : le balanzan devient un nuage de points, puis il éclate en étoiles, comme un cosmos."]],
  s3: [[1, 7.46, "Sous ces étoiles, des jeunes se lèvent : la première cohorte, Waati 1 : Balanzan."],
    [7.91, 11.99, "1 000 apprenantes et apprenants, de Bamako à Mopti."],
    [12.44, 16.44, "Ils se lèvent ensemble, et ils apprennent les uns des autres."],
    [17.04, 32.21, "Dɔ bɛ dɔ dɔn, dɔ t’o dɔn ; dɔ tɛ dɔ dɔn, dɔ b’o dɔn.\n« Ce que l’un sait, l’autre l’ignore ; ce que l’un ignore, l’autre le sait. »"]],
  s4: [[1, 4.24, "Cet arbre, on le plante avec toi."],
    [4.69, 11.6, "Rendez-vous jeudi 17 décembre, à 9 h 30, à Kabakoo, à Missabougou, à Bamako."],
    [12.05, 18.32, "Viens apprendre, viens rencontrer, viens construire, et viens t’asseoir à l’ombre du balanzan."],
    [18.92, 30.15, "Diɲɛ ye barokɛyɔrɔ ye.\n« Le monde est un lieu de conversation. »"],
    [30.6, 35.11, "Le Nid de Bamako t’attend. Dis-nous si tu viens !"]]
};
// « respiration » : fondu au noir complet entre deux étapes (inspiré de l'installation Yɛrɛ-yɛrɛ)
// La respiration est un plan noir posé sur la carte seulement (jamais sur l'écran de l'utilisateur).
const BREATH = { level: 0, target: 0, rate: 3 };
function breath(toBlack, ms, from) { if (from !== undefined) BREATH.level = from; BREATH.target = toBlack ? 0.96 : 0; BREATH.rate = 3000 / Math.max(120, ms); }
let subTimer = 0;
function hideSubs() { clearInterval(subTimer); const e = document.getElementById('sub'); if (e) { e.classList.remove('on'); e.textContent = ''; } }
function showSubs(name, t0) {
  clearInterval(subTimer); const e = document.getElementById('sub'); const cues = CUES[name]; if (!e || !cues) return;
  e.style.whiteSpace = 'pre-line'; let last = -2;
  const tick = () => {
    const t = (performance.now() - t0) / 1000; let idx = -1;
    for (let i = 0; i < cues.length; i++) if (t >= cues[i][0] - 0.1 && t < cues[i][1] + 0.4) idx = i;
    if (idx !== last) { last = idx; if (idx < 0) { e.classList.remove('on'); } else { e.textContent = cues[idx][2]; e.classList.add('on'); } }
  };
  tick(); subTimer = setInterval(tick, 100);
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
    voice.src = `public/audio/${name}.mp3?v=20261214y9`; voice.muted = muted;
    voice.addEventListener('loadedmetadata', () => { const el = (performance.now() - t0) / 1000; if (el < voice.duration - 0.3) voice.currentTime = el; }, { once: true });
    voice.play().catch(() => {});
  };
  ['pointerdown', 'touchend', 'keydown'].forEach((t) => document.addEventListener(t, go, true));
}
function playClip(name, onend) {
  stopVoice(); pending = null; showSoundHint(false); const t0 = performance.now();
  voice.src = `public/audio/${name}.mp3?v=20261214y9`; voice.muted = muted; voice.onended = onend;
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
async function loadAssets() {   // l essentiel seulement : de quoi démarrer tout de suite (les saisons 1 à 3 sont générées par le code)
  setLoad(0.2);
  await loadIdle('public/data/ped_idle.json'); setLoad(0.4); await loadShirt('public/img/tshirt.png'); setLoad(0.7);
  try { await Promise.all([document.fonts.load('800 200px Rubik'), document.fonts.load('italic 700 100px "Gentium Book Plus"'), document.fonts.load('italic 400 40px "Gentium Book Plus"'), document.fonts.load('700 25px Lato'), document.fonts.load('300 26px Lato')]); } catch (e) { /* police de secours */ }
}
// Le lourd se charge en arrière-plan, pendant que les saisons 1 à 3 se jouent : le balanzan (étape 4), puis le Nid (étape 6).
async function loadHeavy() {
  try {
    const leafP = new THREE.TextureLoader().loadAsync('public/img/feuilles.png');
    assets.gltf = await new GLTFLoader().loadAsync('public/models/balanzan.glb?v=20261214z');
    const leaf = await leafP; leaf.flipY = false; leaf.colorSpace = THREE.SRGBColorSpace; leaf.anisotropy = 4; assets.leaf = leaf;
    if (app) app.tryAttach();
    assets.nid = await new GLTFLoader().loadAsync('public/models/nid.glb?v=20261214z');
    if (app) app.tryAttach();
  } catch (e) { console.error(e); fail('Le chargement a échoué. Vérifie ta connexion et recharge la page.'); }
}

// Points du mot « Balanzan » (titre en 3D) : on écrit le mot sur un canvas, on garde des pixels au hasard, puis on les épaissit en profondeur.
// Coordonnées unitaires : x de -0.5 à 0.5 (le mot fait 1 de large), y vers le haut, z = épaisseur.
function wordTargets(text, count) {
  const W = 1600, H = 360, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 300; do { g.font = `800 ${fs}px Rubik, system-ui, sans-serif`; fs -= 10; } while (g.measureText(text).width > W * 0.96 && fs > 40);
  g.fillText(text, W / 2, H / 2 + 8);
  const d = g.getImageData(0, 0, W, H).data, px = []; let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3] > 128) { px.push(x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = x1 - x0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, out = new Float32Array(count * 3), m = px.length / 2;
  for (let i = 0; i < count; i++) { const j = Math.floor(Math.random() * m) * 2;
    out[i * 3] = (px[j] - cx) / k + (Math.random() - 0.5) * 0.002; out[i * 3 + 1] = -(px[j + 1] - cy) / k + (Math.random() - 0.5) * 0.002; out[i * 3 + 2] = (Math.random() - 0.5) * 0.05; }
  return out;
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
  const world = new THREE.Group(); world.position.y = FLOOR_Y; anchorGroup.add(world);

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

  // ================= ÉTAPES 1 à 3 : une illustration 3D par saison (réseau lumineux + motifs), voir js/seasons.js
  const seasons = createSeasons(world, SEASON_Y - FLOOR_Y, -SEASON_Y);   // les illustrations des saisons restent sur la carte (leur base un peu sous le centre), seul le reste de la scène est remonté
  const breathPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.08, CARD_H + 0.08), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  breathPlane.position.set(0, -FLOOR_Y, 0.34); breathPlane.renderOrder = 60; breathPlane.visible = false; world.add(breathPlane);

  // ================= L'ARBRE (étapes 4 à 6)
  const tree = new THREE.Group(); world.add(tree);
  let barkSrc, leafSrc;   // trouvés à l arrivée du modèle (attachTree)
  const barkMat = growthMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), { taper: 2.2, delay: 0, girth: true, bark: true });
  const leafMat = growthMaterial(new THREE.MeshStandardMaterial({ map: null, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5, metalness: 0 }), { taper: 1.2, delay: 0, random: true });
  // Nuage de points « scan LiDAR » : un point sur deux des sommets du tronc, des branches et des cartes de feuilles.
  let cloudGeo = null;
  const makeCloudGeo = () => { const P = [], Cc = [];
    for (const src of [barkSrc, leafSrc]) { const pa = src.geometry.attributes.position, ca = src.geometry.attributes.color;
      for (let i = 0; i < pa.count; i += (src === barkSrc ? 1 : 2)) { P.push(pa.getX(i), pa.getY(i), pa.getZ(i)); Cc.push(ca ? ca.getX(i) : 0.6, ca ? ca.getY(i) : 0.6, ca ? ca.getZ(i) : 0.6); } }
    const n = P.length / 3, D = new Float32Array(n * 3), R2 = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      D[i * 3] = r * Math.cos(a); D[i * 3 + 1] = u; D[i * 3 + 2] = r * Math.sin(a); R2[i * 2] = Math.random(); R2[i * 2 + 1] = Math.random(); }
    // une partie des points (au hasard) sert à former le titre « Balanzan » : leur cible est stockée dans aTxt
    const TX = new Float32Array(n * 3), WF = new Float32Array(n), tg = wordTargets('Balanzan', Math.min(16000, Math.floor(n * 0.2))), tn = tg.length / 3; let kk = 0;
    for (let i = 0; i < n && kk < tn; i++) { if (Math.random() < (tn - kk) / (n - i)) { WF[i] = 1; TX[i * 3] = tg[kk * 3]; TX[i * 3 + 1] = tg[kk * 3 + 1]; TX[i * 3 + 2] = tg[kk * 3 + 2]; kk++; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    g.setAttribute('aTxt', new THREE.BufferAttribute(TX, 3)); g.setAttribute('aW', new THREE.BufferAttribute(WF, 1));
    g.setAttribute('aDir', new THREE.BufferAttribute(D, 3)); g.setAttribute('aRnd', new THREE.BufferAttribute(R2, 2)); g.setAttribute('aNid', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g; };
  const CLOUD = { uScan: SCAN, uSize: { value: 0.1 }, uK: { value: 900 }, uTime: { value: 0 }, uExp: { value: 0 }, uWd: { value: 0 }, uWordS: { value: 14 }, uWordC: { value: new THREE.Vector3() }, uNt: { value: 0 }, uNf: { value: 0 }, uTreeS: { value: 0.066 }, uTreeP: { value: new THREE.Vector3() } };
  const cloudMat = new THREE.ShaderMaterial({ uniforms: CLOUD,
    vertexShader: `attribute vec3 color; attribute vec3 aDir; attribute vec2 aRnd; attribute vec3 aTxt; attribute float aW; attribute vec3 aNid; uniform float uNt,uNf,uTreeS; uniform vec3 uTreeP; uniform float uScan,uSize,uK,uTime,uExp,uWd,uWordS; uniform vec3 uWordC; varying vec3 vCol; varying float vVis;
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
        // titre « Balanzan » : une partie des étoiles se rassemble au-dessus de la carte et forme le mot en 3D (il pivote doucement)
        float wd = uWd * uWd * (3.0 - 2.0 * uWd);
        if (aW > 0.5) { float ang = sin(uTime * 0.5) * 0.35, ca = cos(ang), sa = sin(ang);
          vec3 tt = vec3(ca * aTxt.x + sa * aTxt.z, aTxt.y, -sa * aTxt.x + ca * aTxt.z);
          pos = mix(pos, uWordC + tt * uWordS, wd) + aDir * sin(wd * 3.14159) * 3.0; }
        // transition vers l'étape 6 : le mot et tout le ciel d'étoiles se rassemblent à la surface du Nid (cible aNid, en repère « monde »)
        float nt = uNt * uNt * (3.0 - 2.0 * uNt);
        pos = mix(pos, (aNid - uTreeP) / uTreeS, nt) + aDir * sin(nt * 3.14159) * 2.2;
        vec3 star = mix(mix(lav, cre, aRnd.y), gold, step(0.7, aRnd.x)) * (0.55 + 0.45 * sin(uTime * (1.5 + aRnd.y * 3.0) + aRnd.x * 50.0));
        vCol = mix(vCol, star, e) + vec3(1.0, 0.95, 0.8) * burst * 0.7;
        vCol = mix(vCol, mix(gold, cre, aRnd.y) * (1.1 + 0.3 * sin(uTime * 2.5 + aRnd.x * 40.0)), wd * aW);
        vCol = mix(vCol, mix(vec3(0.62, 0.42, 0.2), vec3(0.98, 0.8, 0.48), aRnd.x) * 1.15, nt);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0); float sc = length(modelViewMatrix[0].xyz);
        float keep = step(fract(aDir.x * 43758.5 + aDir.z * 12.9898), 0.16);   // seule une étoile sur six subsiste : un ciel clairsemé
        keep = max(max(keep, aW * step(0.001, wd)), nt);
        float sz = uSize * (1.0 - 0.5 * wd * aW) * (1.0 + fl * 1.3) * (1.0 - 0.45 * e + e * aRnd.y * 0.5) * mix(1.0, keep, clamp(e * 2.5, 0.0, 1.0));
        gl_PointSize = vVis > 0.5 ? min(14.0, max(keep > 0.5 || e < 0.3 ? 1.5 : 0.0, sz * sc * uK / (-mv.z))) * (1.0 - uNf) : 0.0;
        gl_Position = uNf > 0.995 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vCol; varying float vVis; void main(){ if (vVis < 0.5) discard; if (length(gl_PointCoord - 0.5) > 0.5) discard; gl_FragColor = vec4(vCol, 1.0); }` });
  const scanRing = new THREE.Mesh(new THREE.RingGeometry(10.2, 11.0, 96), new THREE.MeshBasicMaterial({ color: C.or, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  scanRing.rotation.x = -Math.PI / 2; scanRing.position.x = 1.5; scanRing.visible = false;
  const fillTree = (g, withRing) => {
    const b = new THREE.Mesh(barkSrc.geometry, barkMat), l = new THREE.Mesh(leafSrc.geometry, leafMat), p = new THREE.Points(cloudGeo, cloudMat);
    b.frustumCulled = l.frustumCulled = p.frustumCulled = false; g.add(b, l, p); if (withRing) g.add(scanRing); };
  const treeMain = new THREE.Group(); tree.add(treeMain);
  const treeSmall = new THREE.Group(); world.add(treeSmall); treeSmall.visible = false;
  let treeReady = false, nidReady = false;
  const attachTree = () => {   // appelé quand balanzan.glb et feuilles.png sont arrivés
    assets.gltf.scene.traverse((o) => { if (o.isMesh) { if (o.name.toLowerCase().includes('bark')) barkSrc = o; else leafSrc = o; } });
    leafMat.map = assets.leaf; leafMat.needsUpdate = true;
    cloudGeo = makeCloudGeo(); fillTree(treeMain, true); fillTree(treeSmall, false); treeReady = true; };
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
  const nidMats = []; let nidFade = -1;   // remplis à l arrivée du modèle (attachNid) ; nidFade = dernière opacité appliquée
  const nidBlob = blob(1.5, 0.95); nid.add(nidBlob); nid.position.set(-0.05, 0, 0.5);
  const attachNid = () => {   // appelé quand nid.glb est arrivé (et que l arbre est prêt : le nuage de points vise la surface du Nid)
  const nidModel = assets.nid.scene; nidModel.updateMatrixWorld(true);
  const nbox = new THREE.Box3().setFromObject(nidModel), nsize = nbox.getSize(new THREE.Vector3()), nctr = nbox.getCenter(new THREE.Vector3());
  const nk = 0.95 / Math.max(nsize.x, nsize.z);            // la plus grande dimension au sol vaut ~0,95 unité (la carte fait 1)
  const nwrap = new THREE.Group(); nwrap.add(nidModel); nidModel.position.set(-nctr.x, -nbox.min.y, -nctr.z); nwrap.scale.setScalar(nk);
  // Apparition du Nid : fondu. Tous les matériaux passent de transparent à opaque (le Nid est rendu opaque une fois le fondu fini).
  nidModel.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m) { m.side = THREE.FrontSide; nidMats.push(m); } }); });
  nid.add(nwrap);
  // Cibles du nuage de points sur le Nid : points tirés au hasard à la surface du modèle (pondérés par l'aire des triangles), en repère « monde ».
  {
    world.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(world.matrixWorld).invert();
    const A = new THREE.Vector3(), B = new THREE.Vector3(), Cv = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), parts = []; let grand = 0;
    nidModel.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index, nT = Math.floor((idx ? idx.count : pos.count) / 3), M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), cum = new Float64Array(nT); let acc = 0;
      const vt = (t, k, out) => out.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + k) : t * 3 + k).applyMatrix4(M);
      for (let t = 0; t < nT; t++) { vt(t, 0, A); vt(t, 1, B); vt(t, 2, Cv); acc += e1.subVectors(B, A).cross(e2.subVectors(Cv, A)).length() * 0.5; cum[t] = acc; }
      if (acc > 0) { parts.push({ vt, cum, nT, total: acc, start: grand }); grand += acc; } });
    const cnt = cloudGeo.attributes.position.count, NIDP = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      let r = Math.random() * grand, pi = 0; while (pi < parts.length - 1 && r > parts[pi].start + parts[pi].total) pi++;
      const p = parts[pi], target = r - p.start; let lo = 0, hi = p.nT - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (p.cum[mid] < target) lo = mid + 1; else hi = mid; }
      p.vt(lo, 0, A); p.vt(lo, 1, B); p.vt(lo, 2, Cv); const u = Math.sqrt(Math.random()), v = Math.random();
      NIDP[i * 3] = A.x * (1 - u) + B.x * u * (1 - v) + Cv.x * u * v; NIDP[i * 3 + 1] = A.y * (1 - u) + B.y * u * (1 - v) + Cv.y * u * v; NIDP[i * 3 + 2] = A.z * (1 - u) + B.z * u * (1 - v) + Cv.z * u * v;
    }
    const at = cloudGeo.attributes.aNid; at.array.set(NIDP); at.needsUpdate = true;
  }
  nidReady = true;
  };
  const tryAttach = () => { if (!treeReady && assets.gltf && assets.leaf) attachTree(); if (treeReady && !nidReady && assets.nid) attachNid(); };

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
  const TREE = 3, COH = 4, NID = 5;   // étapes : 0-2 = saisons 1 à 3, 3 = balanzan, 4 = cohorte, 5 = Nid
  const S = { scene: 0, t: 0, treeT: 0, riseT: -1, riseDone: false, sel: -1, lost: false, auto: false, runId: 0, slow: 1, coverT: 0, expT: 0, expShown: false };
  const targets = [
    null,
    { p: [0, 0, 0.66], s: 0.078 },   // 2 : l'arbre au centre
    { p: [0, 0, 0.55], s: 0.066 },    // 3 : plus petit, les lumières se lèvent autour
    { p: [0, 0, 0.55], s: 0.066 } // 4 : petit balanzan à côté du Nid
  ];
  const BUBBLES = [
    { k: 'Saison 1 · 12-26 mai 2023', t: 'L\'IA', s: 'Le mois de l\'IA au Mali · environ 6 000 participants' },
    { k: 'Saison 2 · mai-juin 2024', t: 'Architecture', s: 'Décoloniser pour innover · près de 4 000 visiteuses et visiteurs' },
    { k: 'Saison 3 · 29-31 août 2025', t: 'Soins radicaux', s: 'Radical Care · plus de 1 000 participantes et participants' },
    { k: 'Le lieu des idées', t: 'dyíríw', g: 1, s: '« arbres »  ·  Sous le balanzan' },
    { k: 'La cohorte Waati 1 : Balanzan', t: 'dolí', g: 1, s: '« tenir debout »' },
    { k: EVENT.dates, t: 'Tu viens ?', s: EVENT.place }
  ];
  const HINTS = ['', '', '', 'Touche l\'arbre', '', ''];
  const NEXT = ['Suivant ›', 'Suivant ›', 'Suivant ›', 'Suivant ›', 'Suivant ›', ''];

  let bubbleTimer;
  function bubble(b, instant) {
    const el = $('bubble'); clearTimeout(bubbleTimer);
    const apply = () => { el.innerHTML = `<div class="k">${b.k}</div><div class="t${b.g ? ' g' : ''}">${b.t}</div><div class="s">${b.s || ''}</div>`; el.classList.remove('swap'); };
    if (instant) apply(); else { el.classList.add('swap'); bubbleTimer = setTimeout(apply, 180); }
  }
  function dots() { $('dots').innerHTML = [0, 1, 2, 3, 4, 5].map((i) => `<i class="${i === S.scene ? 'on' : ''}"></i>`).join(''); }
  function hint(t) { const h = $('hint'); h.textContent = t; h.style.opacity = t ? 1 : 0; }

  let waitT = 0;
  const needsWait = (n) => (n >= TREE && !treeReady) || (n >= NID && !nidReady);
  function goto(n) {
    if (needsWait(n)) { hint('Le balanzan arrive…'); clearTimeout(waitT); waitT = setTimeout(() => goto(n), 400); return; }   // le modèle est encore en chargement
    const prev = S.scene; S.scene = Math.max(0, Math.min(NID, n)); S.t = 0; S.sel = -1; picker.visible = false;
    bubble(BUBBLES[S.scene], prev === S.scene); dots(); hint(HINTS[S.scene]);
    $('prev').style.visibility = S.scene === 0 ? 'hidden' : 'visible';
    $('next').style.display = S.scene === NID ? 'none' : '';
    $('next').textContent = NEXT[S.scene];
    $('answers').classList.toggle('on', S.scene === NID);
    $('replay').style.display = S.scene === NID ? '' : 'none';
    S.slow = S.auto ? 2.4 : 1;   // en lecture guidée la pousse suit le rythme de la voix
    if (S.scene === NID) { nid.visible = true; treeSmall.visible = true; burst(new THREE.Vector3(0, 0.5, 0.5), 40, 0.7, 0.55); S.nidBurst = 0; }
    if (S.scene <= TREE) { S.expT = 0; S.expShown = false; }
    if (S.scene === TREE) S.scanShown = false;
    if (S.scene === TREE && S.treeT === 0) S.treeT = 0.0001;
    if (S.scene < TREE) { S.treeT = 0; }
    if (S.scene === COH && !S.riseDone) triggerRise();
  }
    function triggerRise() { S.riseT = 0; S.riseDone = true; lights.visible = SHOW_LIGHTS; people.visible = true; cohort.reset(); }

  // ------------------------------------------------------------------ lecture guidée avec voix off
  const SEQ = [
    { scene: 0, clip: 'k1' }, { scene: 1, clip: 'k2' }, { scene: 2, clip: 'k3' }, { scene: 2, clip: 'd4' },
    { scene: TREE, clip: 's2' }, { scene: COH, clip: 's3' }, { scene: NID, clip: 's4' }
  ];
  const SCENE_CLIP = ['k1', 'k2', 'k3', 's2', 's3', 's4'];
  function runStep(i, id) {
    if (!S.auto || id !== S.runId) return;
    const st = SEQ[i];
    if (needsWait(st.scene)) { hint('Le balanzan arrive…'); setTimeout(() => runStep(i, id), 400); return; }   // on attend le modèle, la séquence reprend toute seule
    if (i === 0 || st.scene !== S.scene) goto(st.scene);
    if (i === 0) hint('');
    playClip(st.clip, () => {
      if (!S.auto || id !== S.runId) return;
      if (i + 1 < SEQ.length) {
        const change = SEQ[i + 1].scene !== st.scene;   // noir complet seulement quand on change d'étape
        if (change) breath(true, 800);
        setTimeout(() => { runStep(i + 1, id); if (change) breath(false, 1400); }, change ? 1300 : 700);
      } else { S.auto = false; hint(''); setTimeout(hideSubs, 1500); }
    });
  }
  // Reprend la séquence à une scène donnée : « Suivant » / « Retour » sautent, puis l'enchaînement automatique continue.
  function startAuto(scene = 0) {
    stopVoice(); S.auto = true; S.runId++; S.coverT = 0;
    breath(false, scene === 0 ? 1800 : 400, scene === 0 ? 0.96 : undefined);
    if (scene <= TREE) { S.riseDone = false; S.riseT = -1; }
    if (scene < TREE) S.treeT = 0;
    const i = SEQ.findIndex((s) => s.scene === scene);
    S.scene = -1;            // force la réinitialisation de la scène à l'entrée de runStep
    runStep(i, S.runId);
  }

  // ------------------------------------------------------------------ interactions
  const ray = new THREE.Raycaster(); ray.params.Points.threshold = 0.035; const ndc = new THREE.Vector2();
  function pick(ev) {
    const r = renderer_dom().getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    if (S.scene === TREE) { const h = ray.intersectObjects(treeMain.children, false)[0]; if (h) { burst(new THREE.Vector3(0, 0.55, 0.62), 22, 0.5, -0.25, 0xF9D58B); bubble({ k: 'Sous le balanzan', t: 'Matières, paroles et sciences en dialogue', s: 'Faidherbia albida · l\'arbre qui garde ses feuilles en saison sèche' }); hint(''); } }
    else if (S.scene === COH && S.riseDone) {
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
    $('next').onclick = () => startAuto(Math.min(NID, S.scene + 1));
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
    // ---- étapes 1 à 3 : illustrations 3D des saisons (elles se dissolvent en fondu quand on passe à la suivante)
    seasons.update(dt, S.scene, rdom ? rdom.height : 900, camera.fov);
    BREATH.level += (BREATH.target - BREATH.level) * (1 - Math.exp(-dt * BREATH.rate)); breathPlane.material.opacity = BREATH.level; breathPlane.visible = BREATH.level > 0.01;
    // ---- arbre
    if (S.scene >= TREE) S.treeT += dt; else S.treeT = 0;
    const tt = S.scene === TREE ? S.t / S.slow : (S.scene > TREE ? 99 : 0);
    barkMat.userData.U.uGrowth.value = S.scene < TREE ? 0 : ease.inout(clamp01(tt / 4.6)) * 21.5;
    barkMat.userData.U.uGirth.value = S.scene < TREE ? 0 : ease.out(clamp01(tt / 5));
    leafMat.userData.U.uGrowth.value = S.scene < TREE ? 0 : ease.inout(clamp01((tt - 3.6) / 3.2)) * 9.4;
    // ---- scan LiDAR : le plan monte du sol à la cime ; dessous, le feuillage devient un nuage de points
    const scanStart = S.slow > 1 ? 20 : 7.5, scanDur = 4.2;
    const prog = S.scene === TREE ? clamp01((S.t - scanStart) / scanDur) : (S.scene > TREE ? 1 : 0);
    SCAN.value = prog >= 1 ? 99 : (prog > 0 ? -0.6 + ease.inout(prog) * 14.4 : -100);
    CLOUD.uTime.value += dt; CLOUD.uK.value = (rdom ? rdom.height : 900) / (2 * Math.tan(camera.fov * Math.PI / 360));
    if (S.scene > TREE || (S.scene === TREE && prog >= 1 && S.t > scanStart + scanDur + 1)) S.expT += dt;
    const expP = clamp01(S.expT / 3.6); CLOUD.uExp.value = expP;
    if (S.expT > 0 && !S.expShown && S.scene === TREE) { S.expShown = true; bubble({ k: 'Cosmos', t: 'Le balanzan devient poussière d\'étoiles', s: 'Chaque point rejoint le ciel.' }); }
    scanRing.visible = SHOW_SCAN_RING && prog > 0 && prog < 1; scanRing.position.y = Math.max(0, SCAN.value); scanRing.material.opacity = 0.9 * Math.sin(prog * Math.PI);
    if (S.scene === TREE && prog > 0 && !S.scanShown) { S.scanShown = true; bubble({ k: 'Scan LiDAR', t: 'Le balanzan en nuage de points', s: 'Chaque point est une mesure laser.' }); hint(''); }
    const tg = targets[Math.max(1, S.scene - 2)] || targets[1]; const k = 1 - Math.pow(0.0015, dt);
    tree.position.x += (tg.p[0] - tree.position.x) * k; tree.position.z += (tg.p[2] - tree.position.z) * k;
    const ts = tree.scale.x + (tg.s - tree.scale.x) * k; tree.scale.setScalar(ts);
    treeBlob.scale.setScalar(1 / Math.max(ts, 0.001) * 0.078);
    // titre « Balanzan » : centré au-dessus de la carte, en coordonnées de l'arbre (qui change d'échelle d'une étape à l'autre)
    CLOUD.uWordS.value = 1.2 / Math.max(ts, 0.001); CLOUD.uWordC.value.set((0 - tree.position.x) / Math.max(ts, 0.001), (CARD_H + 0.2) / Math.max(ts, 0.001), (0.12 - tree.position.z) / Math.max(ts, 0.001));
    CLOUD.uWd.value = ease.inout(clamp01((S.expT - 3.4) / 2.6));
    CLOUD.uNt.value = S.scene === NID ? clamp01((S.t - 0.2) / 3.0) : 0;                       // étape 6 : tous les points rejoignent le Nid
    CLOUD.uNf.value = S.scene === NID ? ease.inout(clamp01((S.t - 3.1) / 1.5)) : 0;           // puis ils s'effacent derrière le Nid plein
    CLOUD.uTreeS.value = Math.max(ts, 0.001); CLOUD.uTreeP.value.copy(tree.position);   // le mot se forme quand le ciel d'étoiles est en place
    tree.visible = S.scene >= TREE;
    treeBlob.material.opacity = ease.inout(clamp01(tt / 3)) * (1 - expP);
    treeSmall.scale.setScalar(targets[3].s); treeSmall.position.set(targets[3].p[0], 0, targets[3].p[2]);
    treeSmall.visible = false;   // le balanzan est devenu un ciel d'étoiles : plus de petit arbre à l'étape 4
    // ---- lumières et silhouettes
    if (S.riseT >= 0) { S.riseT += dt;
      for (let i = 0; i < NL; i++) { const a = ease.out(clamp01((S.riseT - ldel[i]) / 1.4)); lpos[i * 3 + 1] = lfin[i * 3 + 1] * a + Math.sin(S.riseT * 1.3 + i) * 0.012 * a; }
      lg.attributes.position.needsUpdate = true; lights.material.opacity = Math.min(1, S.riseT / 0.8);
      cohort.update(dt); }
    lights.visible = SHOW_LIGHTS && S.riseT >= 0 && S.scene >= COH; people.visible = S.riseT >= 0 && S.scene === COH;
    if (S.scene === NID && SHOW_LIGHTS) { lights.visible = S.riseT >= 0; lights.material.opacity = 0.55; }
    if (picker.visible) picker.scale.setScalar(0.12 + Math.sin(t * 6) * 0.015);
    // ---- Nid
    nid.visible = S.scene === NID; nid.scale.setScalar(1);
    {
      const fa = S.scene === NID ? ease.inout(clamp01((S.t - 2.8) / 1.8)) : 0;          // le Nid plein apparaît quand les points sont rassemblés (2,8 s à 4,6 s)
      if (Math.abs(fa - nidFade) > 0.002 || fa === 0 || fa === 1) { nidFade = fa;
        nidMats.forEach((m) => { const tr = fa < 0.999; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = fa; m.depthWrite = true; }); }
      nidBlob.scale.setScalar(1); if (nidBlob.material) { nidBlob.material.transparent = true; nidBlob.material.opacity = (nidBlob.material.userData.o0 ??= nidBlob.material.opacity) * fa; }
    }
    // ---- particules
    bits.forEach((b) => { if (!b.m.visible) return; b.life -= dt; if (b.life <= 0 || b.m.position.y < 0) { b.m.visible = false; return; }
      b.v.y -= 0.35 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.spin.x * dt; b.m.rotation.y += b.spin.y * dt; b.m.rotation.z += b.spin.z * dt; });
  }

  return { world, update, goto, wire, startAuto, tryAttach, setDom: (d) => { rdom = d; }, S,
    setLost: (v) => { S.lost = v; $('lost').classList.toggle('on', v); if (v) voice.pause(); else if (voice.src && !voice.ended && S.auto) voice.play().catch(() => {}); } };
}

// ------------------------------------------------------------------ démarrage : MindAR (téléphone) ou aperçu (ordinateur)
async function main() {
  const btn = $('start');
  try { await loadAssets(); } catch (e) { fail('Le chargement a échoué. Vérifie ta connexion et recharge la page.'); console.error(e); return; }
  setLoad(1); btn.disabled = false; $('intro-status').textContent = PREVIEW ? 'Démarrage…' : 'Autorise la caméra…';

  loadHeavy();   // en arrière-plan, sans bloquer le bouton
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
  app = await build(scene, camera, anchor.group); app.setDom(renderer.domElement); app.wire(); app.tryAttach();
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
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x3b2f3a);   // aperçu sur ordinateur : pas de caméra, donc un fond neutre
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.05, 20); camera.position.set(0.15, 0.1, 3.3); camera.lookAt(0, -0.2, 0.5);
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  const anchor = new THREE.Group(); scene.add(anchor);
  const tex = await new THREE.TextureLoader().loadAsync('public/img/card.png'); tex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, CARD_H), new THREE.MeshBasicMaterial({ map: tex })); anchor.add(card);
  app = await build(scene, camera, anchor); app.setDom(renderer.domElement); app.wire(); app.tryAttach();
  $('hud').classList.add('on'); const qs = new URLSearchParams(location.search);
  if (qs.has('scene')) app.goto(Number(qs.get('scene')) - 1); else app.startAuto();
  window.__app = app;
  const ff = Number(new URLSearchParams(location.search).get('t') || 0);   // avance rapide (tests) : ?t=8
  for (let i = 0; i < ff / 0.05; i++) app.update(0.05);
  const clock = new THREE.Clock(); let sw = 0;
  renderer.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); sw += dt; camera.position.x = 0.15 + Math.sin(sw * 0.35) * 0.12; camera.lookAt(0, -0.2, 0.5); app.update(dt); renderer.render(scene, camera); });
}

main();
