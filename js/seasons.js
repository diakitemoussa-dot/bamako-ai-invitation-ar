// Illustrations 3D des saisons 1 à 3 : un réseau de nœuds lumineux + des motifs géométriques tracés en lignes de lumière,
// dans l'esprit de l'image de référence (ambre -> blanc -> bleu). Tout est dessiné par code : aucune image à télécharger.
// Le panneau flotte devant la carte sur 4 plans de profondeur (réseau au fond, motifs, objet central, nœuds au premier plan)
// et tourne doucement : le relief se voit quand on bouge le téléphone.
import * as THREE from 'three';
import { S3_PTS, S3_EDGES, S3_COL } from './saison3_data.js?v=20261214z';   // le modèle de la saison 3, réduit à des points et des barres (tools/make-saison3.mjs)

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

// Saison 3 · Soins radicaux : un champ de cellules qui se touchent (indigo et turquoise), et une pulsation lente qui part du noyau central.
function voronoiCells(P, box) {   // découpe de chaque cellule par les médiatrices ; chaque sommet porte l'indice du voisin au-delà de l'arête qui en part
  return P.map((p, i) => {
    let poly = [[box[0], box[1], -1], [box[2], box[1], -1], [box[2], box[3], -1], [box[0], box[3], -1]];
    for (let j = 0; j < P.length && poly.length >= 3; j++) {
      if (j === i) continue;
      const q = P[j], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, nx = q[0] - p[0], ny = q[1] - p[1], side = (v) => (v[0] - mx) * nx + (v[1] - my) * ny, out = [];
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length], da = side(a), db = side(b), I = () => { const t = da / (da - db); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
        if (da <= 0 && db <= 0) out.push(a);
        else if (da <= 0) { out.push(a); const x = I(); out.push([x[0], x[1], j]); }
        else if (db <= 0) { const x = I(); out.push([x[0], x[1], a[2]]); }
      }
      poly = out;
    }
    return poly;
  });
}
function cellSeeds(rand, n, cx, cy, rx, ry, minD, box) {   // semis répartis (jet de fléchettes), puis détendus pour que les cellules soient régulières
  const P = []; let tries = 0;
  while (P.length < n && tries++ < 4000) { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()), p = [cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d]; if (P.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > minD)) P.push(p); }
  for (let it = 0; it < 2; it++) {
    const cells = voronoiCells(P, box);
    cells.forEach((poly, i) => { if (poly.length < 3) return; let A = 0, X = 0, Y = 0; for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length], c = a[0] * b[1] - b[0] * a[1]; A += c; X += (a[0] + b[0]) * c; Y += (a[1] + b[1]) * c; } if (Math.abs(A) > 1e-9) { P[i][0] = 0.5 * P[i][0] + 0.5 * X / (3 * A); P[i][1] = 0.5 * P[i][1] + 0.5 * Y / (3 * A); } });
  }
  return P;
}
const INDIGO = [0.65, 0.74, 0.89], TURQ = [0.5, 0.88, 0.83];
function cellEdges(L, P, box, ctr, maxR, colFn, br, clipR, edgeFade, zFn) {
  voronoiCells(P, box).forEach((poly, i) => {
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length], tag = a[2]; if (tag <= i) continue;   // chaque arête partagée n'est tracée qu'une fois ; le bord de la boîte jamais
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, d = Math.hypot(mx - ctr[0], my - ctr[1]); if (clipR && (d > clipR || Math.hypot(a[0] - ctr[0], a[1] - ctr[1]) > clipR * 1.18 || Math.hypot(b[0] - ctr[0], b[1] - ctr[1]) > clipR * 1.18)) continue;   // le noyau reste un amas rond, sans arêtes qui s'échappent
      if (edgeFade && Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.13) continue;   // pas de longues arêtes sur le bord du champ
      let f = 1; if (edgeFade) f = clamp01(Math.min(mx - box[0], box[2] - mx, my - box[1], box[3] - my) / edgeFade);
      const m = edgeFade ? 0.4 + 0.6 * clamp01((d - 0.34) / 0.2) : 1;   // le fond s'éclaircit au centre, là où vit le noyau
      L.seg([a[0], a[1], zFn ? zFn(a[0], a[1]) : 0], [b[0], b[1], zFn ? zFn(b[0], b[1]) : 0], 0.05 + 0.82 * clamp01(d / maxR), colFn(d / maxR), br * f * m, 1 - 0.9 * clamp01(d / maxR));   // phase = 1 − distance : l'impulsion part du centre
    }
  });
}
// Saison 3 · Soins radicaux : le modèle saison3.glb (buste) dessiné comme aux saisons 1 et 2 : des points (articulations) reliés par des barres fines.
function heroBust(rand, st) {
  const L = new Lines(), D = new Dots(), S = 0.46, n = S3_PTS.length / 3, pt = (i) => [S3_PTS[3 * i] / 1000 * S, S3_PTS[3 * i + 1] / 1000 * S, S3_PTS[3 * i + 2] / 1000 * S];
  const u = (i) => clamp01((S3_PTS[3 * i + 1] / 1000) + 0.5);   // hauteur 0 (bas du buste) -> 1 (haut de la coiffure)
  // couleur lue dans la texture du modèle (cheveux violets, foulard lavande, motifs dorés, peau) : éclaircie pour bien se lire en lumière sur le noir
  const tc = (i, k) => { const r = S3_COL[3 * i] / 255, g = S3_COL[3 * i + 1] / 255, b = S3_COL[3 * i + 2] / 255, m = Math.max(r, g, b, 0.05), f = 0.45 + 0.55 / m * 0.9; return [Math.min(1, r * f * k), Math.min(1, g * f * k), Math.min(1, b * f * k)]; };
  for (let e = 0; e < S3_EDGES.length; e += 2) {
    const a = S3_EDGES[e], b = S3_EDGES[e + 1], h = (u(a) + u(b)) / 2;
    L.seg(pt(a), pt(b), 0.05 + 0.8 * h + rand() * 0.04, mix3(tc(a, 1), tc(b, 1), 0.5), 1.1, 0.95 - 0.9 * h + rand() * 0.04);   // la lumière monte du buste vers la coiffure
  }
  for (let i = 0; i < n; i++) D.add(pt(i), 0.05 + 0.8 * u(i), tc(i, 1.15), 0.014 + rand() * 0.014, rand());
  return { L, D };
}

function heroCells(rand, st) {
  const L = new Lines(), D = new Dots(), R = 0.29, box = [-0.4, -0.4, 0.4, 0.4], domeZ = (x, y) => 0.16 * Math.cos(Math.min(1, Math.hypot(x, y) / R) * Math.PI / 2);   // l'amas bombe vers nous
  const P = [[0, 0]].concat(cellSeeds(rand, 52, 0, 0, R * 0.97, R * 0.97, 0.062, box).filter((p) => Math.hypot(p[0], p[1]) > 0.05));
  P[0] = [0, 0];
  cellEdges(L, P, box, [0, 0], R, (u) => mix3(TURQ, INDIGO, clamp01(u * 1.1)), 1.9, R * 1.03, 0, domeZ);
  P.forEach((p, i) => { const d = Math.hypot(p[0], p[1]); if (d < R) D.add([p[0], p[1], domeZ(p[0], p[1]) + 0.012], 0.05 + 0.82 * clamp01(d / R), i === 0 ? COL.cream : mix3(TURQ, INDIGO, d / R), i === 0 ? 0.2 : 0.034 + rand() * 0.03, rand()); });   // noyaux
  D.add([0, 0, domeZ(0, 0) + 0.02], 0.04, COL.gold, 0.34, 0.2);
  return { L, D };
}
function tissueGeo(rand) {   // cellules plus larges et plus pâles qui remplissent le panneau, indigo seulement
  const L = new Lines(), D = new Dots(), box = [-0.44, -0.34, 0.44, 0.6], ctr = [0, 0.17], P = cellSeeds(rand, 64, 0, 0.13, 0.5, 0.52, 0.098, box);
  cellEdges(L, P, box, ctr, 0.7, (u) => mix3(TURQ, INDIGO, clamp01(u * 1.4)), 1.0, 0, 0.08, (x, y) => -0.05 - 0.15 * Math.pow(clamp01(Math.hypot(x * 0.9, y - 0.17) / 0.7), 2));   // le tissu forme une cuvette derrière
  return { L, D };
}

// Saison 2 · Architecture : des courbes de niveau (or à gauche, turquoise à droite) qui ondulent lentement, et un module du Nid tracé arc après arc.
function noiseField(seed, G) {
  const R = mulberry(seed), V = Array.from({ length: (G + 1) * (G + 1) }, () => R()), s = (t) => t * t * (3 - 2 * t);
  return (u, v) => {
    u = Math.min(Math.max(u, 0), G - 1e-4); v = Math.min(Math.max(v, 0), G - 1e-4);
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, a = V[j * (G + 1) + i], b = V[j * (G + 1) + i + 1], c = V[(j + 1) * (G + 1) + i], d = V[(j + 1) * (G + 1) + i + 1];
    const x1 = a + (b - a) * s(fu), x2 = c + (d - c) * s(fu); return x1 + (x2 - x1) * s(fv);
  };
}
function topoGeo(variant) {   // courbes de niveau par « marching squares » ; deux variantes partageant le même relief de base, pour onduler en fondu enchaîné
  const base1 = noiseField(11, 4), base2 = noiseField(23, 8), alt = noiseField(variant ? 41 : 37, 12), L = new Lines();
  const x0 = -0.44, x1 = 0.44, y0 = -0.34, y1 = 0.6, nx = 66, ny = 70, dx = (x1 - x0) / nx, dy = (y1 - y0) / ny;
  const f = (x, y) => { const u = x - x0, v = (y - y0) / (y1 - y0); return 0.58 * base1(u * 2.6, v * 2.6) + 0.27 * base2(u * 5, v * 5) + 0.22 * alt(u * 7, v * 7); };
  const val = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) val.push(f(x0 + i * dx, y0 + j * dy));
  const V = (i, j) => val[j * (nx + 1) + i], GOLD = [0.98, 0.83, 0.5], TEAL = [0.5, 0.88, 0.83];
  for (let lv = 0.28; lv < 0.86; lv += 0.085) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1), idx = (a > lv ? 1 : 0) | (b > lv ? 2 : 0) | (c > lv ? 4 : 0) | (d > lv ? 8 : 0);
    if (idx === 0 || idx === 15) continue;
    const x = x0 + i * dx, y = y0 + j * dy;
    const B = [x + dx * (lv - a) / (b - a), y], R = [x + dx, y + dy * (lv - b) / (c - b)], T = [x + dx * (lv - d) / (c - d), y + dy], Lf = [x, y + dy * (lv - a) / (d - a)];
    const P = { 1: [[Lf, B]], 2: [[B, R]], 3: [[Lf, R]], 4: [[R, T]], 5: [[Lf, B], [R, T]], 6: [[B, T]], 7: [[Lf, T]], 8: [[Lf, T]], 9: [[B, T]], 10: [[B, R], [Lf, T]], 11: [[R, T]], 12: [[Lf, R]], 13: [[B, R]], 14: [[Lf, B]] }[idx];
    for (const [p, q] of P) {
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, t = clamp01((mx - x0) / (x1 - x0)), col = mix3(GOLD, TEAL, t * t * (3 - 2 * t));
      const eg = Math.min(mx - x0, x1 - mx, my - y0, y1 - my) / 0.07, edge = Math.min(1, Math.max(0, eg)), hd = Math.hypot((mx - 0.0) * 0.8, my - 0.17), clear = 0.4 + 0.6 * clamp01((hd - 0.1) / 0.22);   // fondu vers les bords ; on dégage le centre pour le Nid
      const zl = (lv - 0.28) * 0.4 - 0.1;   // chaque courbe de niveau flotte à son altitude : un vrai relief empilé
      L.seg([p[0], p[1], zl], [q[0], q[1], zl], 0.04 + 0.82 * clamp01(Math.hypot(mx * 0.9, my - 0.17) / 0.75), col, 1.35 * edge * clear, (mx + my + 1) % 1);
    }
  }
  return { L, D: new Dots() };
}
function heroNid(rand, st) {   // une voûte à nervures, vue en perspective : sept arcs qui se dessinent l'un après l'autre, des pannes qui les relient, une porte éclairée
  const L = new Lines(), D = new Dots(), N = 7, tops = [];
  const col = (y) => ramp(st, 0.05 + 0.55 * clamp01((y + 0.08) / 0.3));
  for (let i = 0; i < N; i++) {
    const s = 1 - 0.045 * i, cx = (i - 3) * 0.05 + 0.02, cy = -0.07 + i * 0.011, w = 0.13 * s, h = 0.15 * s, P = [], zi = 0.17 - i * 0.055;   // la nervure de devant est la plus proche, la dernière la plus loin
    for (let k = 0; k <= 26; k++) { const th = (k / 26) * Math.PI; P.push([cx + w * Math.cos(th), cy + h * Math.sin(th), zi]); }
    for (let k = 0; k < 26; k++) L.seg(P[k], P[k + 1], 0.05 + 0.62 * (i / (N - 1)) + 0.14 * (k / 26), col(P[k][1]), 2.2, rand());
    tops.push({ P, s }); D.add(P[13], 0.05 + 0.62 * (i / (N - 1)) + 0.07, COL.cream, 0.05, rand());
  }
  for (const k of [4, 13, 22]) for (let i = 0; i < N - 1; i++) L.seg(tops[i].P[k], tops[i + 1].P[k], 0.62 + 0.04 * i + 0.1 * rand(), col(tops[i].P[k][1]), 1.2, rand());   // pannes
  for (let i = 0; i < N - 1; i++) { L.seg(tops[i].P[0], tops[i + 1].P[0], 0.7, COL.bamboo, 1.0, rand()); L.seg(tops[i].P[26], tops[i + 1].P[26], 0.7, COL.bamboo, 1.0, rand()); }   // lisses au sol
  const door = [], f = tops[0];   // porte en arche sur la nervure de devant
  for (let k = 0; k <= 16; k++) { const th = (k / 16) * Math.PI; door.push([f.P[13][0] + 0.045 * Math.cos(th) - 0.012, -0.07 + 0.075 * Math.sin(th), 0.18]); }
  for (let k = 0; k < 16; k++) L.seg(door[k], door[k + 1], 0.84 + 0.05 * (k / 16), COL.gold, 1.7, rand());
  D.add([f.P[13][0] - 0.012, -0.035, 0.17], 0.88, COL.amber, 0.14, 0.3);   // lumière de la porte
  return { L, D };
}

// Saison 1 · IA : un réseau de neurones en volume (une couche d'entrée, trois couches cachées, une sortie). Des données entrent à gauche, l'activation traverse le réseau, une réponse s'allume à droite.
function heroNet(rand, st) {
  const L = new Lines(), D = new Dots(), counts = [6, 10, 12, 10, 5], rad = [0.08, 0.17, 0.23, 0.17, 0.09], X0 = -0.24, X1 = 0.24, nl = counts.length, layers = [];
  const colAt = (x) => ramp(st, clamp01((x - X0) / (X1 - X0)));
  counts.forEach((n, l) => {
    const x = X0 + (X1 - X0) * (l / (nl - 1)), arr = [];
    for (let i = 0; i < n; i++) { const a = ((i + rand() * 0.6) / n) * Math.PI * 2 + l * 0.5, r = rad[l] * (0.55 + 0.45 * Math.sqrt(rand())); arr.push([x + (rand() - 0.5) * 0.03, Math.cos(a) * r, Math.sin(a) * r]); }
    layers.push(arr);
  });
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  for (let l = 0; l < nl - 1; l++) layers[l].forEach((p) => {
    layers[l + 1].map((q) => [q, dist(p, q)]).sort((a, b) => a[1] - b[1]).slice(0, 3).forEach(([q]) => L.seg(p, q, 0.05 + 0.8 * (l / (nl - 1)) + rand() * 0.04, colAt(p[0]), 0.85, 0.95 - l * 0.2 + rand() * 0.04));   // l'impulsion va de gauche à droite
  });
  layers.forEach((arr, l) => arr.forEach((p) => D.add(p, 0.05 + 0.8 * (l / (nl - 1)), colAt(p[0]), 0.04 + rand() * 0.03, rand())));
  for (let k = 0; k < 4; k++) {   // données qui entrent
    const q = [X0 - 0.035 - k * 0.022, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.06], t = layers[0].map((p) => [p, dist(p, q)]).sort((a, b) => a[1] - b[1])[0][0];
    D.add(q, 0.03 + 0.02 * k, COL.amber, 0.032, rand()); L.seg(q, t, 0.04 + 0.02 * k, COL.amber, 1.2, 1.0);
  }
  // le fil blanc (gardé de la version précédente) : le signal qui traverse tout le réseau, de l'entrée à la réponse
  { const N = 170, W = 0.31, P = [];
    for (let i = 0; i <= N; i++) { const u = i / N, env = Math.pow(Math.sin(Math.PI * u), 0.75), ph = Math.PI * 2 * (1.6 * u + 2.8 * u * u); P.push([(u - 0.5) * 2 * W + 0.02, 0.105 * env * Math.sin(ph), 0.1 * env * Math.cos(ph)]); }
    for (const dy of [-0.0035, 0, 0.0035]) for (let i = 0; i < N; i++) L.seg([P[i][0], P[i][1] + dy, P[i][2]], [P[i + 1][0], P[i + 1][1] + dy, P[i + 1][2]], 0.04 + 0.86 * (i / N), [1.0, 0.98, 0.94], 3.2, i / N); }   // trait épaissi : il reste le premier plan du réseau
  const out = [X1 + 0.075, 0, 0];   // la réponse
  layers[nl - 1].forEach((p) => L.seg(p, out, 0.88, COL.cream, 1.5, 0.2 + rand() * 0.05));
  D.add(out, 0.88, COL.cream, 0.2, 0); D.add(out, 0.9, COL.gold, 0.34, 0.5);
  return { L, D };
}

// Saison 1 (ancienne version) : des ondes qui se propagent depuis un point lumineux, et un seul signal blanc tracé en direct.
function ringGeo(st) {
  const L = new Lines(), n = 96, col = ramp(st, 0.5), P = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; P.push([Math.cos(a), Math.sin(a), 0]); }
  for (let i = 0; i < n; i++) L.seg(P[i], P[i + 1], 0, col, 2.4, i / n);
  return { L, D: new Dots() };
}
function heroSignal(rand, st) {
  const L = new Lines(), D = new Dots(), N = 150, W = 0.3, P = [];
  for (let i = 0; i <= N; i++) { const u = i / N, env = Math.pow(Math.sin(Math.PI * u), 0.75); P.push([(u - 0.5) * 2 * W, 0.105 * env * Math.sin(Math.PI * 2 * (1.6 * u + 2.8 * u * u)), 0.1 * env * Math.cos(Math.PI * 2 * (1.6 * u + 2.8 * u * u))]); }
  for (let i = 0; i < N; i++) L.seg(P[i], P[i + 1], 0.04 + 0.86 * (i / N), [1.0, 0.98, 0.94], 1.9, i / N);   // un seul trait blanc, tracé de gauche à droite
  D.add([0, 0, 0], 0.03, COL.cream, 0.17, 0); D.add([0, 0, 0], 0.03, COL.gold, 0.34, 0.5);   // point central lumineux, d'où partent les ondes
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
// Saison 2 · architecture : la silhouette d'une grande mosquée de terre du style soudano-sahélien (Djenné) : façade en banco, trois tours effilées
// hérissées de toron (poutres qui dépassent), pointes coniques coiffées d'un œuf d'autruche, parapet crénelé, contreforts, porte basse. Elle se construit du sol vers le ciel.
function heroSahel(rand) {
  const L = new Lines(), D = new Dots(), H = 0.42, warm = [COL.clay, COL.gold, COL.cream];
  const col = (y) => ramp(warm, y / H);
  const rt = (y, k = 0) => Math.min(0.88, 0.06 + 0.78 * (y / H) + k);
  const seg = (a, b, br = 1, k = 0, z = 0) => L.seg([a[0], a[1], z], [b[0], b[1], z], rt((a[1] + b[1]) / 2, k), col((a[1] + b[1]) / 2), br, rand());
  const dot = (p, sz, k = 0, z = 0, c) => D.add([p[0], p[1], z], Math.min(0.9, rt(p[1], k) + 0.02), c || col(p[1]), sz, rand());
  const towers = [[-0.21, 0.055, 0.042, 0.27], [0, 0.072, 0.052, 0.33], [0.21, 0.055, 0.042, 0.27]];
  const tower = (cx, wb, wt, h1, z, br) => {
    const hw = (y) => wb + (wt - wb) * (y / h1);
    seg([cx - wb, 0], [cx - wt, h1], br, 0, z); seg([cx + wb, 0], [cx + wt, h1], br, 0, z); seg([cx - wt, h1], [cx + wt, h1], br, 0, z);
    for (const f of [-0.5, 0, 0.5]) seg([cx + f * wb * 1.2, 0], [cx + f * wt * 1.2, h1], br * 0.6, 0.02, z);                       // contreforts
    for (let y = 0.05; y < h1 - 0.015; y += 0.04) for (const s of [-1, 1]) { const x = cx + s * hw(y); seg([x, y], [x + s * 0.024, y], br * 1.2, 0.03, z); dot([x + s * 0.024, y], 0.016, 0.05, z); }   // toron
    const apex = [cx, h1 + 0.03]; seg([cx - wt, h1], apex, br, 0, z); seg([cx + wt, h1], apex, br, 0, z);                         // pointe conique
    dot([cx, h1 + 0.036], 0.034, 0.04, z, COL.cream);                                                                               // œuf d'autruche
  };
  // façade : mur de banco légèrement en fruit, parapet crénelé, contreforts
  seg([-0.315, 0], [0.315, 0], 1.0); seg([-0.3, 0.2], [-0.21 - 0.05, 0.2], 1.0); seg([0.21 + 0.05, 0.2], [0.3, 0.2], 1.0);
  seg([-0.315, 0], [-0.3, 0.2], 1.0); seg([0.315, 0], [0.3, 0.2], 1.0);
  seg([-0.21 + 0.05, 0.2], [-0.072, 0.2], 1.0); seg([0.072, 0.2], [0.21 - 0.05, 0.2], 1.0);
  for (let x = -0.29; x <= 0.291; x += 0.04) { if (Math.abs(x) > 0.17 && Math.abs(x) < 0.25 || Math.abs(x) < 0.07) continue; seg([x, 0.2], [x, 0.222], 0.9, 0.04); dot([x, 0.226], 0.014, 0.05); }
  for (const x of [-0.115, 0.115, -0.285, 0.285]) { seg([x, 0], [x * 0.99, 0.2], 0.7, 0.02); for (let y = 0.05; y < 0.2; y += 0.05) { seg([x, y], [x + 0.02, y], 0.9, 0.03); dot([x + 0.02, y], 0.012, 0.05); } }
  towers.forEach(([cx, wb, wt, h1]) => tower(cx, wb, wt, h1, 0, 1.0));
  // porte basse, éclairée
  seg([-0.032, 0], [-0.032, 0.1], 1.2, 0.05); seg([0.032, 0], [0.032, 0.1], 1.2, 0.05); seg([-0.032, 0.1], [0.032, 0.1], 1.2, 0.05);
  D.add([0, 0.05, 0.012], 0.6, COL.amber, 0.12, 0.3);
  // plan arrière, plus pâle : donne du relief quand l'illustration tourne
  towers.forEach(([cx, wb, wt, h1]) => tower(cx, wb * 0.9, wt * 0.9, h1 * 0.96, -0.06, 0.45));
  for (const [cx, , , h1] of towers) { L.seg([cx, h1 + 0.03, 0], [cx, h1 * 0.96 + 0.03, -0.06], 0.7, COL.cream, 0.7, rand()); L.seg([cx - 0.06, 0, 0], [cx - 0.054, 0, -0.06], 0.1, COL.clay, 0.6, rand()); L.seg([cx + 0.06, 0, 0], [cx + 0.054, 0, -0.06], 0.1, COL.clay, 0.6, rand()); }
  for (let x = -0.33; x <= 0.331; x += 0.03) dot([x, -0.004], 0.014, 0.0);                                                         // sol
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
  { stops: [COL.amber, COL.gold, COL.cream], motifs: ['zigzag', 'diamondDot', 'cross', 'chevron', 'bars', 'nested'], hero: heroNet, bare: true, turn: true, pulse: 1.0, speed: 0.22, spin: 0,
    bg: ['#3b2410', '#10101c'], accent: '#F9D58B', kicker: 'SAISON 1 · 12-26 MAI 2023', title: "L'IA", l1: "Le mois de l'IA au Mali", l2: 'environ 6 000 participants' },
  { stops: [COL.bamboo, COL.cream, COL.lav], motifs: ['nested', 'arch', 'steps', 'diamondDot', 'chevron', 'bars'], hero: heroSahel, topo: true, pulse: 0.25, speed: 0.25, spin: 0.35,
    bg: ['#2b2217', '#161426'], accent: '#E8956C', kicker: 'SAISON 2 · MAI-JUIN 2024', title: 'Architecture', l1: 'Décoloniser pour innover', l2: 'près de 4 000 visiteuses et visiteurs' },
  { stops: [COL.lav, COL.cream, COL.blue], motifs: ['ring', 'diamondDot', 'spiral', 'chevron', 'ring', 'zigzag'], hero: heroBust, bare: true, turn: 0, still: true, pulse: 1.0, speed: 0.22, spin: 0,
    bg: ['#1d1c33', '#0a1428'], accent: '#C3A5C7', kicker: 'SAISON 3 · 29-31 AOÛT 2025', title: 'Soins radicaux', l1: 'Radical Care', l2: 'plus de 1 000 participantes et participants' }
];

function drawCartel(cv, d) {
  const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const SERIF = "'Gentium Book Plus', Georgia, serif";
  g.fillStyle = '#7FE0D4'; g.font = '700 25px Lato, system-ui, sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '6px'; g.fillText(d.kicker, 512, 38); if ('letterSpacing' in g) g.letterSpacing = '0px';
  let fs = 112; do { g.font = `italic 700 ${fs}px ${SERIF}`; fs -= 4; } while (g.measureText(d.title).width > 900 && fs > 40);
  g.fillStyle = '#F9D58B'; g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 16; g.fillText(d.title, 512, 142); g.shadowBlur = 0;
  g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 8;
  g.font = `italic 400 36px ${SERIF}`; g.fillStyle = '#FAF6EE'; g.fillText(d.l1, 512, 192);
  g.font = '300 26px Lato, system-ui, sans-serif'; g.fillStyle = '#A7BCE2'; g.fillText(d.l2, 512, 236); g.shadowBlur = 0;
}
function backdropTex() {   // noir pur (#000) qui épouse la silhouette de la carte : on la relève ligne par ligne sur l'image (les coins de card.png sont du noir opaque, pas de la transparence)
  const W = 368, H = 531, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const fill = (rows) => {   // rows[y] = [x0, x1] ou null ; dessiné un peu plus petit que la carte (fin liseré crème autour)
    const m = document.createElement('canvas'); m.width = W; m.height = H; const mg = m.getContext('2d'); mg.fillStyle = '#000';
    rows.forEach((r, y) => { if (r) mg.fillRect(r[0], y, r[1] - r[0] + 1, 1); });
    const g = cv.getContext('2d'), k = 0.965; g.clearRect(0, 0, W, H); g.drawImage(m, W * (1 - k) / 2, H * (1 - k) / 2, W * k, H * k); t.needsUpdate = true;
  };
  const rr = (r) => { const rows = []; for (let y = 0; y < H; y++) { const dy = Math.max(0, r - y, y - (H - 1 - r)); const dx = r - Math.sqrt(Math.max(0, r * r - dy * dy)); rows.push([Math.ceil(dx), Math.floor(W - 1 - dx)]); } return rows; };
  fill(rr(W * 0.3));   // en attendant l'image : un rectangle aux coins très arrondis
  const im = new Image();
  im.onload = () => {
    try {
      const c2 = document.createElement('canvas'); c2.width = W; c2.height = H; const g2 = c2.getContext('2d'); g2.drawImage(im, 0, 0, W, H);
      const d = g2.getImageData(0, 0, W, H).data, rows = [];
      for (let y = 0; y < H; y++) {
        let x0 = -1, x1 = -1;
        for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i] + d[i + 1] + d[i + 2] > 150) { if (x0 < 0) x0 = x; x1 = x; } }
        rows.push(x0 >= 0 && x1 - x0 > 6 ? [x0, x1] : null);
      }
      fill(rows);
    } catch (e) { /* image illisible : on garde le rectangle arrondi */ }
  };
  im.src = new URL('../public/img/card.png', import.meta.url).href;
  return t;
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
  const rings = [];
  if (d.waves) {   // noir et lumière : seulement des ondes qui se propagent et un signal tracé, sans réseau ni motifs
    for (let i = 0; i < 9; i++) { const g = addLayer('ring' + i, ringGeo(d.stops), 0.06, d.speed, 0.15); g.position.y = 0.17; layers['ring' + i].U.uP.value = 1; rings.push({ g, U: layers['ring' + i].U, off: i / 9 }); }
  } else if (d.bare) {   // rien d'autre que l'objet central
  } else if (d.cells) {   // noir et lumière : un champ de cellules, plus large et plus pâle, derrière le noyau
    addLayer('tissue', tissueGeo(rand), -0.04, d.speed, 0.5);
  } else if (d.topo) {   // noir et lumière : des courbes de niveau qui ondulent, et le Nid tracé par-dessus
    for (let v = 0; v < 2; v++) addLayer('topo' + v, topoGeo(v), -0.04, d.speed, 0.2);
  } else {
    addLayer('net', network(rand, { ringN: 22, innerN: 14, cx: 0, cy: 0.16, rx: 0.45, ry: 0.46, k: 3, szN: 0.05, br: 0.9, stops: d.stops }), -0.08, d.speed, d.pulse * 0.6);
    addLayer('pat', patterns(rand, d.motifs, d.stops), 0, d.speed, d.pulse * 0.4);
  }
  const hb = d.hero(rand, d.stops);
  let minY = Infinity; for (let i = 1; i < hb.L.p.length; i += 3) minY = Math.min(minY, hb.L.p[i]); for (let i = 1; i < hb.D.p.length; i += 3) minY = Math.min(minY, hb.D.p[i]);
  const hero = addLayer('hero', hb, 0.1, d.speed, d.pulse); hero.position.y = -minY * HERO_K; hero.scale.setScalar(HERO_K);   // le bas du modèle repose au milieu de la carte (y = 0)
  if (!d.waves && !d.topo && !d.cells && !d.bare) addLayer('fg', network(rand, { ringN: 0, innerN: 9, cx: 0, cy: 0.17, rx: 0.4, ry: 0.4, k: 2, szN: 0.09, br: 1.0, stops: d.stops }), 0.24, d.speed, d.pulse * 0.6);
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.443), new THREE.MeshBasicMaterial({ map: backdropTex(d.bg[0], d.bg[1]), transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  backdrop.position.z = -0.03; backdrop.renderOrder = 1; root.add(backdrop);
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 270; drawCartel(cv, d);
  const ctex = new THREE.CanvasTexture(cv); ctex.colorSpace = THREE.SRGBColorSpace; ctex.anisotropy = 4;
  if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('800 40px Rubik'), document.fonts.load('700 30px Lato'), document.fonts.load('400 27px Lato')])
    .then(() => { drawCartel(cv, d); ctex.needsUpdate = true; }).catch(() => {});
  const cartel = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.253), new THREE.MeshBasicMaterial({ map: ctex, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  cartel.position.set(0, -0.52, 0.16); cartel.renderOrder = 4; root.add(cartel);
  return { idx, d, root, panel, layers, hero, rings, topo: d.topo ? [layers.topo0, layers.topo1] : null, backdrop, cartel, a: 0, t: 0 };
}

export function createSeasons(parent, groupY = 0.69, backdropDy = 0) {   // groupY : hauteur du centre des illustrations dans le repère du parent ; backdropDy : décalage du fond noir seul, pour qu’il reste centré sur la carte
  const group = new THREE.Group(); group.position.set(0, groupY, 0.14); parent.add(group);   // centre de la carte, un peu en avant
  const seasons = DEFS.map((d, i) => makeSeason(d, i)); seasons.forEach((s) => { group.add(s.root); s.backdrop.position.y = backdropDy; });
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
      if (L.net) L.net.U.uP.value = easeIO(clamp01((t - 0.3) / 3.8));          // le réseau se tisse
      if (L.pat) L.pat.U.uP.value = easeOut(clamp01((t - 1.2) / 5.8));         // les motifs se dessinent, de haut en bas
      L.hero.U.uP.value = easeIO(clamp01((t - 2.0) / 5.5));         // l'objet central prend forme
      if (L.tissue) L.tissue.U.uP.value = easeOut(clamp01((t - 0.6) / 5));
      if (L.fg) L.fg.U.uP.value = easeIO(clamp01((t - 3.0) / 3.5));
      for (const k in L) { L[k].U.uA.value = s.a; L[k].U.uTime.value = time; L[k].U.uK.value = uK; }
      if (s.topo) {   // les courbes de niveau ondulent : fondu enchaîné lent entre deux variantes du relief
        const m = 0.5 + 0.5 * Math.sin(time * 0.28), ri = easeOut(clamp01((t - 0.4) / 4.5));
        s.topo[0].U.uP.value = s.topo[1].U.uP.value = ri; s.topo[0].U.uA.value = s.a * (1 - 0.85 * m); s.topo[1].U.uA.value = s.a * (0.15 + 0.85 * m);
      }
      s.rings.forEach((r, i) => {   // ondes : chacune part du centre, s'élargit et s'efface en route
        const f = (time * 0.085 + r.off) % 1; r.g.scale.setScalar(0.05 + f * 0.5); r.g.position.z = 0.2 - f * 0.55;   // les ondes reculent en s'élargissant : un tunnel
        r.U.uA.value = s.a * Math.pow(1 - f, 1.1) * clamp01(f * 9) * clamp01((t - 0.4) / 1.5);
      });
      s.backdrop.material.opacity = s.a;
      const ce = easeOut(clamp01((t - 4.0) / 1.4)); s.cartel.material.opacity = s.a * ce; s.cartel.position.y = -0.52 - 0.03 * (1 - ce);
      s.panel.rotation.y = Math.sin(time * 0.5) * 0.3; s.panel.rotation.x = Math.sin(time * 0.37) * 0.1;   // balancement plus ample : la profondeur se lit
      s.hero.rotation.y = s.d.turn ? Math.sin(time * 0.35) * (s.d.turn === true ? 0.8 : s.d.turn) : (s.d.sway ? Math.sin(time * 0.6) * 0.5 : time * s.d.spin);   // le réseau pivote doucement : on voit son volume
      if (s.d.still) { s.hero.rotation.y = -s.panel.rotation.y; s.hero.rotation.x = -s.panel.rotation.x; }   // le modèle ne tourne pas : il annule le balancement du panneau et reste de face
      if (s.d.sway || s.d.beat) { const ph = (time * 0.8) % 1, beat = Math.exp(-Math.pow((ph - 0.12) * 14, 2)) + 0.6 * Math.exp(-Math.pow((ph - 0.32) * 14, 2)); s.hero.scale.setScalar(HERO_K * (1 + 0.045 * beat)); }   // battement de cœur
    }
  }
  return { group, update };
}
