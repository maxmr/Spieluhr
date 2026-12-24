import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Fester Zufall: Das Dorf sieht bei jedem Öffnen gleich aus. */
export function zufall(saat) {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (x, y) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function rauschen(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u) * (1 - v)
    + (hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u) * v;
}
export function fbm(x, y, okt = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < okt; i++) { s += a * rauschen(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; }
  return s / n;
}
export const klemme = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const weich = (a, b, x) => { const t = klemme((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const FARBE = new THREE.Color();

/**
 * Sammelt viele kleine Teile und verschmilzt sie je Material zu einem Netz.
 * So kostet ein Dorf aus tausenden Teilen nur eine Handvoll Zeichenaufrufe.
 */
export class Sammler {
  constructor(materialien) {
    this.materialien = materialien;
    this.teile = new Map();
    this.stapel = [new THREE.Matrix4()];
  }

  get m() { return this.stapel[this.stapel.length - 1]; }

  /** Führt bau() in einem verschobenen, gedrehten, skalierten Koordinatensystem aus. */
  ort({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 }, bau) {
    const l = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(s, s, s),
    );
    this.stapel.push(this.m.clone().multiply(l));
    bau();
    this.stapel.pop();
  }

  /** farbe: Farbwert oder Funktion (x, y, z, farbe) in lokalen Koordinaten der Geometrie */
  form(mat, geometrie, farbe = 0xffffff) {
    let g = geometrie.index ? geometrie.toNonIndexed() : geometrie.clone();
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      if (typeof farbe === 'function') farbe(p.getX(i), p.getY(i), p.getZ(i), FARBE);
      else FARBE.set(farbe);
      c.set([FARBE.r, FARBE.g, FARBE.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(n)) g.deleteAttribute(n);
    g.applyMatrix4(this.m);
    if (!this.teile.has(mat)) this.teile.set(mat, []);
    this.teile.get(mat).push(g);
  }

  kasten(mat, [w, h, d], [x, y, z], farbe, [rx = 0, ry = 0, rz = 0] = []) {
    this.ort({ x, y, z, rx, ry, rz }, () => this.form(mat, new THREE.BoxGeometry(w, h, d), farbe));
  }

  fertig() {
    const gruppe = new THREE.Group();
    for (const [name, liste] of this.teile) {
      const netz = new THREE.Mesh(mergeGeometries(liste), this.materialien[name]);
      netz.name = name;
      netz.castShadow = !this.materialien[name].userData.leuchtet;
      netz.receiveShadow = true;
      gruppe.add(netz);
    }
    return gruppe;
  }
}

export function leinwand(b, h, male) {
  const c = document.createElement('canvas');
  c.width = b; c.height = h;
  male(c.getContext('2d'), b, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Bildpunkt-genaue Textur: fn(u, v) -> [r, g, b] in 0..255 */
export function rechne(b, h, fn, farbraum = THREE.SRGBColorSpace) {
  const t = leinwand(b, h, (ctx) => {
    const bild = ctx.createImageData(b, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
      const [r, g, bl] = fn(x / b, y / h);
      bild.data.set([r, g, bl, 255], (y * b + x) * 4);
    }
    ctx.putImageData(bild, 0, 0);
  });
  t.colorSpace = farbraum;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
