// Illustrations 3D des saisons 1 à 3 : un réseau de nœuds lumineux + des motifs géométriques tracés en lignes de lumière,
// dans l'esprit de l'image de référence (ambre -> blanc -> bleu). Tout est dessiné par code : aucune image à télécharger.
// Le panneau flotte devant la carte sur 4 plans de profondeur (réseau au fond, motifs, objet central, nœuds au premier plan)
// et tourne doucement : le relief se voit quand on bouge le téléphone.
import * as THREE from 'three';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const COL = { amber: [1.0, 0.66, 0.22], gold: [0.98, 0.83, 0.5], cream: [0.97, 0.95, 0.9], lav: [0.77, 0.65, 0.8], blue: [0.28, 0.55, 1.0], clay: [0.86, 0.42, 0.25], bamboo: [0.85, 0.68, 0.38] };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ramp = (stops, u) => { const x = clamp01(u) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)); return mix3(stops[i], stops[i + 1], x - i); };

// ------------------------------------------------------------------ jeux de segments et de points (attributs lus par les shaders)
class Lines {
  constructor() { this.p = []; this.s = []; this.r = []; this.ph = []; this.br = []; this.c = []; }
  seg(a, b, r, col, br, ph) {   // r = instant d'apparition (0..0.9), br = luminosité, ph = phase de l'impulsion
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2]); this.s.push(0, 1); this.r.push(r, r); this.ph.push(ph, ph); this.br.push(br, br);
    this.c.push(col[0], col[1], col[2], col[0], col[1], col[2]);
  }
  geometry() { const g = new THREE.BufferGeometry(); const f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('aS', f(this.s, 1)); g.setAttribute('aR', f(this.r, 1));
    g.setAttribute('aPh', f(this.ph, 1)); g.setAttribute('aBr', f(this.br, 1)); g.setAttribute('aCol', f(this.c, 3)); return g; }
}
class Dots {
  constructor() { this.p = []; this.r = []; this.ph = []; this.sz = []; this.c = []; }
  add(p, r, col, sz, ph) { this.p.push(p[0], p[1], p[2]); this.r.push(r); this.ph.push(ph); this.sz.push(sz); this.c.push(col[0], col[1], col[2]); }
  geometry() { const g = new THREE.BufferGeometry(); const f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('aR', f(this.r, 1)); g.setAttribute('aPh', f(this.ph, 1));
    g.setAttribute('aSz', f(this.sz, 1)); g.setAttribute('aCol', f(this.c, 3)); return g; }
}

const lineMat = (U) => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float aS; attribute float aR; attribute float aPh; attribute float aBr; attribute vec3 aCol;
    uniform float uP, uTime, uSpeed, uPulse; varying vec3 vC; varying float vS, vF, vK;
    void main(){
      vC = aCol; vS = aS; vF = clamp((uP - aR) / 0.1, 0.0, 1.0);                       // le trait se dessine du début vers la fin
      float pul = smoothstep(0.18, 0.0, abs(aS - fract(uTime * uSpeed + aPh)));      // une impulsion de lumière parcourt le trait
      vK = aBr * (0.5 + uPulse * pul * 1.6);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uA; varying vec3 vC; varying float vS, vF, vK;
    void main(){ if (vS > vF) discard; gl_FragColor = vec4(vC * vK, uA); }` });
const dotMat = (U) => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `attribute float aR; attribute float aPh; attribute float aSz; attribute vec3 aCol;
    uniform float uP, uTime, uK; varying vec3 vC; varying float vR;
    void main(){
      vC = aCol; vR = smoothstep(aR, aR + 0.06, uP);
      float tw = 0.78 + 0.22 * sin(uTime * 2.2 + aPh * 6.2831);                       // scintillement
      vec4 mv = modelViewMatrix * vec4(position, 1.0); float sc = length(modelViewMatrix[0].xyz);
      gl_PointSize = min(60.0, aSz * (0.4 + 0.6 * vR) * tw * sc * uK / (-mv.z));
      gl_Position = vR < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv; }`,
  fragmentShader: `uniform float uA; varying vec3 vC; varying float vR;
    void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
      float core = smoothstep(0.32, 0.0, d); float halo = pow(1.0 - d, 2.5) * 0.6;   // coeur blanc + halo coloré
      gl_FragColor = vec4(mix(vC, vec3(1.0), core * 0.75) * (core + halo), uA * vR); }` });

// ------------------------------------------------------------------ outils géométriques
function knn(P, k) {
  const out = [];
  P.forEach((p, i) => { P.map((q, j) => [j, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, k).forEach(([j]) => out.push([i, j])); });
  return out;
}
function uniquePairs(pairs) { const s = new Set(), o = []; for (const [i, j] of pairs) { const key = i < j ? i + '_' + j : j + '_' + i; if (!s.has(key)) { s.add(key); o.push([i, j]); } } return o; }

// Réseau : nœuds sur un contour irregulier + quelques nœuds intérieurs, reliés à leurs plus proches voisins.
function network(rand, { ringN, innerN, cx, cy, rx, ry, k, szN, br, stops }) {
  const N = [];
  for (let i = 0; i < ringN; i++) { const a = (i / ringN) * Math.PI * 2 + (rand() - 0.5) * 0.15, m = 1 + (rand() - 0.5) * 0.12; N.push([cx + Math.cos(a) * rx * m, cy + Math.sin(a) * ry * m, (rand() - 0.5) * 0.04]); }
  for (let i = 0; i < innerN; i++) { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.85; N.push([cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, (rand() - 0.5) * 0.06]); }
  const L = new Lines(), D = new Dots(), top = cy + ry, u = (x) => x + 0.5;
  uniquePairs(knn(N, k)).forEach(([i, j]) => { const a = N[i], b = N[j]; L.seg(a, b, clamp01(0.08 + 0.55 * (top - (a[1] + b[1]) / 2) / (2 * ry) + rand() * 0.3), ramp(stops, u((a[0] + b[0]) / 2)), br, rand()); });
  N.forEach((n) => D.add(n, clamp01(0.02 + 0.55 * (top - n[1]) / (2 * ry) + rand() * 0.2), ramp(stops, u(n[0])), szN * (0.7 + rand() * 0.8), rand()));
  return { L, D };
}

// Motifs géométriques, dans un carré [-1,1]. Chaque motif rend { s: segments [x1,y1,x2,y2], d: points [x,y] }.
const poly = (pts) => pts.slice(1).map((p, i) => [pts[i][0], pts[i][1], p[0], p[1]]);
const loop = (pts) => poly(pts.concat([pts[0]]));
const circle = (r, n = 14, cx = 0, cy = 0) => loop(Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * Math.PI * 2) * r, cy + Math.sin(i / n * Math.PI * 2) * r]));
const MOTIF = {
  zigzag: () => ({ s: poly([[-0.6, 1], [0.6, 0.5], [-0.6, 0], [0.6, -0.5], [-0.6, -1]]), d: [] }),
  diamondDot: () => ({ s: loop([[0, 1], [0.8, 0], [0, -1], [-0.8, 0]]).concat(loop([[0, 0.5], [0.4, 0], [0, -0.5], [-0.4, 0]])), d: [[0, 0]] }),
  nested: () => ({ s: loop([[0, 1], [0.85, 0], [0, -1], [-0.85, 0]]).concat(loop([[0, 0.64], [0.54, 0], [0, -0.64], [-0.54, 0]]), loop([[0, 0.3], [0.25, 0], [0, -0.3], [-0.25, 0]])), d: [[0, 0]] }),
  cross: () => ({ s: [[-0.7, 0.8, 0.7, -0.8], [-0.7, -0.8, 0.7, 0.8]], d: [] }),
  chevron: () => ({ s: poly([[0.5, 0.85], [-0.35, 0.4], [0.5, -0.05]]).concat(poly([[0.5, -0.05], [-0.35, -0.5], [0.5, -0.95]])), d: [] }),
  bars: () => ({ s: [[-0.8, 0.6, 0.8, 0.6], [-0.8, 0, 0.3, 0], [-0.8, -0.6, 0.8, -0.6]], d: [[0.8, 0.6], [0.3, 0], [0.8, -0.6]] }),
  steps: () => ({ s: poly([[-0.9, -1], [-0.9, -0.5], [-0.45, -0.5], [-0.45, 0], [0, 0], [0, 0.5], [0.45, 0.5], [0.45, 1]]), d: [[0.45, 1]] }),
  arch: () => { const a = [[-0.6, -1], [-0.6, 0.2]]; for (let k = 1; k <= 10; k++) { const th = Math.PI - (k / 10) * Math.PI; a.push([Math.cos(th) * 0.6, 0.2 + Math.sin(th) * 0.6]); } a.push([0.6, -1]);
    return { s: poly(a).concat(poly([[-0.25, -1], [-0.25, -0.1], [0.25, -0.1], [0.25, -1]])), d: [] }; },
  ring: () => ({ s: circle(0.85).concat(circle(0.38, 10)), d: [[0, 0]] }),
  spiral: () => { const p = []; for (let i = 0; i <= 18; i++) { const t = i / 18, a = t * Math.PI * 3.2; p.push([Math.cos(a) * (0.1 + 0.8 * t), Math.sin(a) * (0.1 + 0.8 * t)]); } return { s: poly(p), d: [[0, 0]] }; }
};

function patterns(rand, motifs, stops) {
  const L = new Lines(), D = new Dots(), cols = [-0.38, -0.19, 0, 0.19, 0.38], rows = 8, w = 0.13, h = 0.1;
  cols.forEach((cx, ci) => { for (let ri = 0; ri < rows; ri++) {
    const cy = 0.52 - ri * 0.1143, m = MOTIF[motifs[(ci * 3 + ri * 2 + (ci % 2)) % motifs.length]](), col = ramp(stops, cx + 0.5), r0 = 0.08 + 0.72 * (ri / (rows - 1)) + ci * 0.012;
    m.s.forEach(([x1, y1, x2, y2], si) => L.seg([cx + x1 * w * 0.5, cy + y1 * h * 0.5, 0], [cx + x2 * w * 0.5, cy + y2 * h * 0.5, 0], Math.min(0.88, r0 + si * 0.004), col, 0.72, rand()));
    m.d.forEach(([x, y]) => D.add([cx + x * w * 0.5, cy + y * h * 0.5, 0], Math.min(0.9, r0 + 0.05), col, 0.03, rand()));
  } });
  return { L, D };
}

// ------------------------------------------------------------------ objets centraux (une idée par saison)
// Saison 1 · IA : une sphère de neurones qui tourne, avec un noyau lumineux relié à son réseau.
function heroSphere(rand, st) {
  const L = new Lines(), D = new Dots(), N = 64, R = 0.17, P = [];
  for (let i = 0; i < N; i++) { const y = 1 - ((i + 0.5) / N) * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963; P.push([Math.cos(th) * r * R, y * R, Math.sin(th) * r * R]); }
  const col = (p) => ramp(st, (p[1] / R + 1) / 2), rt = (p) => 0.1 + 0.7 * (1 - (p[1] / R + 1) / 2);
  uniquePairs(knn(P, 3)).forEach(([i, j]) => L.seg(P[i], P[j], rt(P[i]) + rand() * 0.1, col(P[i]), 1.1, rand()));
  P.forEach((p) => D.add(p, rt(p) * 0.9, col(p), 0.045 + rand() * 0.03, rand()));
  for (let i = 0; i < N; i += 8) L.seg([0, 0, 0], P[i], 0.45 + rand() * 0.2, COL.cream, 0.8, rand());
  D.add([0, 0, 0], 0.4, COL.cream, 0.13, 0);
  return { L, D };
}
// Saison 2 · architecture : une pyramide à gradins (la Pyramide du Souvenir) qui se construit palier après palier, avec sa porte.
function heroPyramid(rand) {
  const L = new Lines(), D = new Dots(), T = 5, h = 0.075, y0 = -0.17;
  const col = (y) => ramp([COL.bamboo, COL.cream], (y - y0) / (T * h + 0.08)), corners = (a, y) => [[-a, y, -a], [a, y, -a], [a, y, a], [-a, y, a]];
  for (let t = 0; t < T; t++) {
    const a = 0.2 - t * 0.034, yb = y0 + t * h, yt = yb + h, r = 0.08 + 0.13 * t, B = corners(a, yb), U = corners(a, yt);
    for (let k = 0; k < 4; k++) {
      L.seg(B[k], B[(k + 1) % 4], r, col(yb), 1, rand()); L.seg(U[k], U[(k + 1) % 4], r + 0.04, col(yt), 1, rand()); L.seg(B[k], U[k], r + 0.02, col(yb), 0.9, rand());
      D.add(U[k], r + 0.05, col(yt), 0.05, rand());
    }
  }
  const ya = y0 + T * h, top = ya + 0.075;
  corners(0.2 - (T - 1) * 0.034, ya).forEach((c) => L.seg(c, [0, top, 0], 0.85, COL.cream, 1.1, rand()));
  D.add([0, top, 0], 0.86, COL.cream, 0.13, 0);
  const a0 = 0.2, dr = 0.04, dy = y0 + 0.03, arch = [[-dr, y0, a0], [-dr, dy, a0]];
  for (let k = 1; k <= 8; k++) { const th = Math.PI - (k / 8) * Math.PI; arch.push([Math.cos(th) * dr, dy + Math.sin(th) * dr, a0]); }
  arch.push([dr, y0, a0]);
  for (let k = 0; k < arch.length - 1; k++) L.seg(arch[k], arch[k + 1], 0.3, COL.clay, 1.3, rand());
  return { L, D };
}
// Saison 3 · soins radicaux : un cœur en 3 épaisseurs, qui bat doucement.
function heroHeart(rand, st) {
  const L = new Lines(), D = new Dots(), N = 44, k = 0.0105;
  const hp = (t, s, z) => [16 * Math.pow(Math.sin(t), 3) * k * s, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) * k * s, z];
  const col = (p) => ramp(st, p[0] / 0.4 + 0.5), rings = [{ s: 1, z: 0.035 }, { s: 1, z: -0.035 }, { s: 0.66, z: 0 }, { s: 0.36, z: 0 }];
  const pts = rings.map((rg) => Array.from({ length: N }, (_, i) => hp((i / N) * Math.PI * 2, rg.s, rg.z)));
  rings.forEach((rg, ri) => { for (let i = 0; i < N; i++) {
    const a = pts[ri][i], b = pts[ri][(i + 1) % N], r = Math.min(0.88, 0.08 + 0.55 * (i / N) + ri * 0.05);
    L.seg(a, b, r, col(a), ri < 2 ? 1.2 : 0.9, rand());
    if (i % 2 === 0) D.add(a, Math.min(0.9, r), col(a), ri < 2 ? 0.05 : 0.035, rand());
  } });
  for (let i = 0; i < N; i += 3) L.seg(pts[0][i], pts[1][i], 0.5 + 0.3 * (i / N), col(pts[0][i]), 0.8, rand());
  for (let i = 0; i < N; i += 6) L.seg(pts[2][i], pts[3][i], 0.6 + 0.2 * (i / N), COL.cream, 0.7, rand());
  D.add([0, 0, 0], 0.7, COL.cream, 0.11, 0);
  return { L, D };
}

// ------------------------------------------------------------------ les trois saisons
const HERO_K = 1.35;   // l'objet central occupe le centre du panneau
const DEFS = [
  { stops: [COL.amber, COL.gold, COL.cream], motifs: ['zigzag', 'diamondDot', 'cross', 'chevron', 'bars', 'nested'], hero: heroSphere, pulse: 1.0, speed: 0.5, spin: 0.5,
    bg: ['#3b2410', '#10101c'], accent: '#F9D58B', kicker: 'SAISON 1 · 12-26 MAI 2023', title: "L'IA", l1: "Le mois de l'IA au Mali", l2: 'environ 6 000 participants' },
  { stops: [COL.bamboo, COL.cream, COL.lav], motifs: ['nested', 'arch', 'steps', 'diamondDot', 'chevron', 'bars'], hero: heroPyramid, pulse: 0.35, speed: 0.25, spin: 0.35,
    bg: ['#2b2217', '#161426'], accent: '#E8956C', kicker: 'SAISON 2 · MAI-JUIN 2024', title: 'Architecture', l1: 'Décoloniser pour innover', l2: 'près de 4 000 visiteuses et visiteurs' },
  { stops: [COL.lav, COL.cream, COL.blue], motifs: ['ring', 'diamondDot', 'spiral', 'chevron', 'ring', 'zigzag'], hero: heroHeart, pulse: 0.5, speed: 0.2, sway: true,
    bg: ['#1d1c33', '#0a1428'], accent: '#C3A5C7', kicker: 'SAISON 3 · 29-31 AOÛT 2025', title: 'Soins radicaux', l1: 'Radical Care', l2: 'plus de 1 000 participantes et participants' }
];

function drawCartel(cv, d) {
  const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = d.accent; g.font = '800 27px Rubik, system-ui, sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '4px'; g.fillText(d.kicker, 512, 38); if ('letterSpacing' in g) g.letterSpacing = '0px';
  let fs = 104; do { g.font = `800 ${fs}px Rubik, system-ui, sans-serif`; fs -= 4; } while (g.measureText(d.title).width > 900 && fs > 40);
  g.fillStyle = '#F8F3EA'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 14; g.fillText(d.title, 512, 140); g.shadowBlur = 0;
  g.font = '700 31px Lato, system-ui, sans-serif'; g.fillStyle = '#eadff0'; g.fillText(d.l1, 512, 188);
  g.font = '400 27px Lato, system-ui, sans-serif'; g.fillStyle = '#c9b7d0'; g.fillText(d.l2, 512, 232);
}
function backdropTex(c0, c1) {   // fond sombre dégradé aux coins arrondis (charte), sur lequel la lumière se lit
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 346; const g = cv.getContext('2d'), r = 26;
  g.beginPath(); g.moveTo(r, 0); g.arcTo(256, 0, 256, 346, r); g.arcTo(256, 346, 0, 346, r); g.arcTo(0, 346, 0, 0, r); g.arcTo(0, 0, 256, 0, r); g.closePath(); g.clip();
  const lg = g.createLinearGradient(0, 0, 256, 0); lg.addColorStop(0, c0); lg.addColorStop(1, c1); g.fillStyle = lg; g.fillRect(0, 0, 256, 346);
  const rg = g.createRadialGradient(128, 150, 20, 128, 173, 230); rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = rg; g.fillRect(0, 0, 256, 346);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeSeason(d, idx) {
  const rand = mulberry(1000 + idx * 77);
  const root = new THREE.Group(); root.visible = false;
  const panel = new THREE.Group(); root.add(panel);          // tourne : c'est lui qui donne le relief
  const layers = {};
  const addLayer = (name, { L, D }, z, speed, pulse, parent = panel) => {
    const U = { uP: { value: 0 }, uA: { value: 0 }, uTime: { value: 0 }, uK: { value: 900 }, uSpeed: { value: speed }, uPulse: { value: pulse } };
    const g = new THREE.Group(); g.position.z = z;
    const ls = new THREE.LineSegments(L.geometry(), lineMat(U)), ps = new THREE.Points(D.geometry(), dotMat(U));
    ls.frustumCulled = ps.frustumCulled = false; ls.renderOrder = 2; ps.renderOrder = 3; g.add(ls, ps); parent.add(g); layers[name] = { U, g }; return g;
  };
  addLayer('net', network(rand, { ringN: 22, innerN: 14, cx: 0, cy: 0.16, rx: 0.45, ry: 0.46, k: 3, szN: 0.05, br: 0.9, stops: d.stops }), -0.08, d.speed, d.pulse * 0.6);
  addLayer('pat', patterns(rand, d.motifs, d.stops), 0, d.speed, d.pulse * 0.4);
  const hero = addLayer('hero', d.hero(rand, d.stops), 0.1, d.speed, d.pulse); hero.position.y = 0.17; hero.scale.setScalar(HERO_K);
  addLayer('fg', network(rand, { ringN: 0, innerN: 9, cx: 0, cy: 0.17, rx: 0.4, ry: 0.4, k: 2, szN: 0.09, br: 1.0, stops: d.stops }), 0.24, d.speed, d.pulse * 0.6);
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1.07, 1.43), new THREE.MeshBasicMaterial({ map: backdropTex(d.bg[0], d.bg[1]), transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  backdrop.position.z = -0.13; backdrop.renderOrder = 1; root.add(backdrop);
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 270; drawCartel(cv, d);
  const ctex = new THREE.CanvasTexture(cv); ctex.colorSpace = THREE.SRGBColorSpace; ctex.anisotropy = 4;
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('800 40px Rubik'), document.fonts.load('700 30px Lato'), document.fonts.load('400 27px Lato')])
    .then(() => { drawCartel(cv, d); ctex.needsUpdate = true; }).catch(() => {});
  const cartel = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.253), new THREE.MeshBasicMaterial({ map: ctex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  cartel.position.set(0, -0.52, 0.16); cartel.renderOrder = 4; root.add(cartel);
  return { idx, d, root, panel, layers, hero, backdrop, cartel, a: 0, t: 0 };
}

export function createSeasons(parent) {
  const group = new THREE.Group(); group.position.set(0, 0.69, 0.14); parent.add(group);   // centre de la carte, un peu en avant
  const seasons = DEFS.map((d, i) => makeSeason(d, i)); seasons.forEach((s) => group.add(s.root));
  let time = 0;
  // sceneIdx : 0, 1, 2 = saisons 1 à 3 ; toute autre valeur = aucune illustration (elles se dissolvent en fondu)
  function update(dt, sceneIdx, viewH, fov) {
    time += dt; const uK = viewH / (2 * Math.tan((fov * Math.PI) / 360));
    for (const s of seasons) {
      const act = sceneIdx === s.idx;
      s.a += ((act ? 1 : 0) - s.a) * (1 - Math.exp(-dt * (act ? 4 : 3.2)));
      if (act) s.t += dt; else if (s.a < 0.01) s.t = 0;
      s.root.visible = s.a > 0.01; if (!s.root.visible) continue;
      const t = s.t, L = s.layers;
      L.net.U.uP.value = easeIO(clamp01((t - 0.3) / 3.8));          // le réseau se tisse
      L.pat.U.uP.value = easeOut(clamp01((t - 1.2) / 5.8));         // les motifs se dessinent, de haut en bas
      L.hero.U.uP.value = easeIO(clamp01((t - 2.0) / 5.5));         // l'objet central prend forme
      L.fg.U.uP.value = easeIO(clamp01((t - 3.0) / 3.5));
      for (const k in L) { L[k].U.uA.value = s.a; L[k].U.uTime.value = time; L[k].U.uK.value = uK; }
      s.backdrop.material.opacity = s.a;
      const ce = easeOut(clamp01((t - 4.0) / 1.4)); s.cartel.material.opacity = s.a * ce; s.cartel.position.y = -0.52 - 0.03 * (1 - ce);
      s.panel.rotation.y = Math.sin(time * 0.5) * 0.2; s.panel.rotation.x = Math.sin(time * 0.37) * 0.05;
      s.hero.rotation.y = s.d.sway ? Math.sin(time * 0.6) * 0.5 : time * s.d.spin;
      if (s.d.sway) { const ph = (time * 1.1) % 1, beat = Math.exp(-Math.pow((ph - 0.12) * 14, 2)) + 0.6 * Math.exp(-Math.pow((ph - 0.32) * 14, 2)); s.hero.scale.setScalar(HERO_K * (1 + 0.05 * beat)); }   // battement de cœur
    }
  }
  return { group, update };
}
