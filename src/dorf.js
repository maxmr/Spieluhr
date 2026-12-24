import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Sammler, fbm, klemme, weich, zufall } from './hilfen.js';
import { KAMM } from './walze.js';
import { Polarlicht, baueSchlitten, rauch } from './zauber.js';

export const R_INNEN = 1.93; // Innenradius der Glaskugel, Ursprung = Kugelmitte
const RAND_Y = -0.9;
export const R_BODEN = Math.sqrt(R_INNEN ** 2 - RAND_Y ** 2) - 0.004;
export const TEICH = { x: 0.34, z: 0.92, r: 0.45, y: -0.955 };

/** Höhe des verschneiten Bodens */
export function gelaende(x, z) {
  const r = Math.hypot(x, z);
  const innen = 1 - weich(1.25, R_BODEN, r);
  let h = 0.1 * (fbm(x * 1.4 + 5, z * 1.4 + 3, 3) - 0.5) + 0.02 * (fbm(x * 7, z * 7, 3) - 0.5);
  h += 0.3 * Math.exp(-((x + 0.32) ** 2 + (z + 0.98) ** 2) / 0.28); // Kirchhügel
  h *= innen;
  const dt = Math.hypot(x - TEICH.x, z - TEICH.z);
  const teich = 1 - weich(TEICH.r * 0.94, TEICH.r * 1.22, dt);
  h = h * (1 - teich) + (TEICH.y - RAND_Y - 0.012) * teich;
  h += 0.025 * Math.exp(-(((dt - TEICH.r * 1.2) / 0.06) ** 2)) * innen; // aufgeschobener Schneerand
  return RAND_Y + h;
}

const P = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
export const materialien = () => {
  const licht = P({ emissive: 0xffa544, emissiveIntensity: 2.6, roughness: 0.4 });
  licht.userData.leuchtet = true;
  return {
    schnee: P({ roughness: 0.82 }),
    putz: P({ roughness: 0.95 }),
    holz: P({ roughness: 0.8 }),
    metall: P({ roughness: 0.3, metalness: 1 }),
    nadel: P({ roughness: 0.85, side: THREE.DoubleSide }),
    lack: P({ roughness: 0.22 }),
    licht,
  };
};

const SCHNEE = 0xeaf1fb;
const BALKEN = 0x3b2415;

function schneeKissen(s, b, h, t) {
  s.form('schnee', new RoundedBoxGeometry(b, h, t, 3, Math.min(b, h, t) * 0.48), SCHNEE);
}

function fenster(s, x, y, z, b, h, rnd, laden) {
  s.ort({ x, y, z }, () => {
    s.kasten('licht', [b, h, 0.004], [0, 0, 0.003], rnd() < 0.86 ? 0xffc070 : 0x3a2a1c);
    const r = 0.0085;
    s.kasten('holz', [b + r * 2, r, 0.016], [0, h / 2, 0.006], 0xd9cdb8);
    s.kasten('holz', [b + r * 4, r * 1.3, 0.028], [0, -h / 2, 0.01], 0xd9cdb8);
    for (const sx of [-1, 1]) s.kasten('holz', [r, h, 0.016], [(sx * b) / 2, 0, 0.006], 0xd9cdb8);
    s.kasten('holz', [0.005, h, 0.01], [0, 0, 0.007], 0xd9cdb8);
    s.kasten('holz', [b, 0.005, 0.01], [0, h * 0.12, 0.007], 0xd9cdb8);
    s.ort({ y: -h / 2 + 0.009, z: 0.014 }, () => schneeKissen(s, b + 0.025, 0.013, 0.022));
    if (laden) for (const sx of [-1, 1]) s.kasten('holz', [b * 0.45, h, 0.007], [sx * (b * 0.76 + 0.004), 0, 0.006], laden, [0, sx * -0.18, 0]);
  });
}

function haus(s, { x, z, ry, b = 0.46, t = 0.52, h = 0.36, dach = 0.34, putz = 0xe9dcc0, laden, saat = 1 }) {
  const rnd = zufall(saat);
  const y = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([a, c]) => {
    const px = (a * b) / 2, pz = (c * t) / 2;
    return gelaende(x + px * Math.cos(ry) + pz * Math.sin(ry), z - px * Math.sin(ry) + pz * Math.cos(ry));
  })) - 0.01;
  s.ort({ x, y, z, ry }, () => {
    s.kasten('putz', [b + 0.02, 0.07, t + 0.02], [0, 0.03, 0], 0x6d675f); // Sockel
    s.kasten('putz', [b, h, t], [0, h / 2, 0], putz);
    const giebel = new THREE.Shape([[-b / 2, 0], [b / 2, 0], [0, dach]].map(([u, v]) => new THREE.Vector2(u, v)));
    s.ort({ y: h, z: -t / 2 }, () => s.form('putz', new THREE.ExtrudeGeometry(giebel, { depth: t, bevelEnabled: false }), putz));

    // Fachwerk als echte Balken auf allen vier Seiten
    const d = 0.022, v = 0.011;
    const wand = (breite, tiefe, dreh, front) => s.ort({ ry: dreh }, () => {
      const zf = tiefe / 2 + v / 2 - 0.003;
      const n = Math.max(3, Math.round(breite / 0.14));
      for (let i = 0; i <= n; i++) s.kasten('holz', [d, h, v], [-breite / 2 + d / 2 + (i * (breite - d)) / n, h / 2, zf], BALKEN);
      for (const yy of [0.065, h * 0.52, h - d / 2]) s.kasten('holz', [breite, d, v + 0.002], [0, yy, zf], BALKEN);
      const feld = (breite - d) / n;
      for (const sx of [-1, 1]) {
        const lang = Math.hypot(feld, h * 0.42);
        s.kasten('holz', [d * 0.8, lang, v], [sx * (breite / 2 - feld / 2 - d / 2), h * 0.76, zf - 0.001], BALKEN, [0, 0, sx * Math.atan2(feld, h * 0.42)]);
      }
      const fb = feld * 0.62, fh = h * 0.27;
      for (let i = 0; i < n; i++) {
        const fx = -breite / 2 + d / 2 + feld * (i + 0.5);
        const mitte = n % 2 ? i === (n - 1) / 2 : i === 1;
        if (i > 0 && i < n - 1) fenster(s, fx, h * 0.76, zf, fb, fh, rnd, null);
        if (front && mitte) {
          s.kasten('holz', [feld * 0.74, h * 0.45, 0.012], [fx, h * 0.225 + 0.02, zf + 0.002], 0x5b2018);
          s.kasten('metall', [0.008, 0.008, 0.012], [fx + feld * 0.24, h * 0.22, zf + 0.012], 0xd9a441);
          s.ort({ x: fx, y: h * 0.33, z: zf + 0.012 }, () => { // Türkranz
            s.form('nadel', new THREE.TorusGeometry(0.02, 0.007, 6, 14), 0x2c5a33);
            s.ort({ y: -0.02, z: 0.006 }, () => s.form('lack', new THREE.SphereGeometry(0.006, 8, 6), 0xc01522));
          });
        } else if (rnd() < 0.85) fenster(s, fx, h * 0.3, zf, fb, fh, rnd, i > 0 && i < n - 1 ? laden : null);
      }
    });
    wand(b, t, 0, true); wand(b, t, Math.PI, false);
    wand(t, b, Math.PI / 2, false); wand(t, b, -Math.PI / 2, false);
    for (const sz of [1, -1]) s.ort({ ry: sz > 0 ? 0 : Math.PI }, () => {
      const zf = t / 2 + v / 2 - 0.003;
      s.kasten('holz', [d, dach * 0.92, v], [0, h + dach * 0.44, zf - 0.001], BALKEN);
      s.kasten('holz', [b * 0.52, d, v], [0, h + dach * 0.46, zf], BALKEN);
      for (const sx of [-1, 1]) fenster(s, sx * b * 0.13, h + dach * 0.23, zf, b * 0.13, dach * 0.24, rnd, null);
    });

    // Dach: Bretter, darüber eine dicke, weiche Schneedecke
    const nei = Math.atan2(dach, b / 2), ueber = 0.07;
    const schraege = Math.hypot(dach, b / 2) + ueber;
    for (const sx of [-1, 1]) {
      s.ort({ y: h + dach, rz: sx * -nei }, () => {
        s.kasten('holz', [schraege, 0.018, t + 0.11], [(sx * schraege) / 2, 0.009, 0], 0x4a2a1c);
        s.ort({ x: (sx * schraege) / 2 - sx * 0.004, y: 0.034 }, () => schneeKissen(s, schraege + 0.012, 0.046 + rnd() * 0.012, t + 0.125));
      });
      const tx = sx * (Math.cos(nei) * schraege), ty = h + dach - Math.sin(nei) * schraege;
      for (let i = 0; i < 15; i++) {
        const l = 0.018 + rnd() ** 2 * 0.055;
        s.ort({ x: tx - sx * 0.006, y: ty - l / 2 + 0.008, z: (rnd() - 0.5) * (t + 0.08), rx: Math.PI }, () => s.form('lack', new THREE.ConeGeometry(0.0045, l, 5), 0xcfe4f7));
      }
    }
    s.ort({ y: h + dach + 0.03 }, () => schneeKissen(s, 0.075, 0.05, t + 0.125));
    s.kamine?.push(new THREE.Vector3(b * 0.2, h + dach * 0.84 + 0.15, -t * 0.2).applyMatrix4(s.m));
    s.kasten('putz', [0.07, 0.2, 0.07], [b * 0.2, h + dach * 0.84, -t * 0.2], 0x7c4334);
    s.ort({ x: b * 0.2, y: h + dach * 0.84 + 0.115, z: -t * 0.2 }, () => schneeKissen(s, 0.09, 0.045, 0.09));
  });
}

function bogenfenster(s, x, y, z, b, h) {
  const f = new THREE.Shape();
  f.moveTo(-b / 2, 0); f.lineTo(b / 2, 0); f.lineTo(b / 2, h - b / 2); f.absarc(0, h - b / 2, b / 2, 0, Math.PI, false); f.closePath();
  const rahmen = new THREE.Shape();
  const B = b + 0.018;
  rahmen.moveTo(-B / 2, -0.009); rahmen.lineTo(B / 2, -0.009); rahmen.lineTo(B / 2, h - b / 2); rahmen.absarc(0, h - b / 2, B / 2, 0, Math.PI, false); rahmen.closePath();
  s.ort({ x, y, z }, () => {
    s.form('putz', new THREE.ExtrudeGeometry(rahmen, { depth: 0.007, bevelEnabled: false }), 0x8d8578);
    s.ort({ z: 0.0085 }, () => s.form('licht', new THREE.ShapeGeometry(f, 10), 0xffb45e));
    s.kasten('holz', [0.005, h, 0.006], [0, h / 2, 0.01], 0x2a2320);
    for (const k of [0.3, 0.6]) s.kasten('holz', [b, 0.004, 0.006], [0, h * k, 0.01], 0x2a2320);
  });
}

function kirche(s) {
  const x = -0.32, z = -0.98;
  s.ort({ x, y: gelaende(x, z) - 0.06, z, ry: 0.22 }, () => {
    const wand = 0xe6dfd0;
    // Schiff
    s.kasten('putz', [0.4, 0.38, 0.56], [0, 0.19, -0.1], wand);
    const g = new THREE.Shape([[-0.2, 0], [0.2, 0], [0, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)));
    s.ort({ y: 0.38, z: -0.38 }, () => s.form('putz', new THREE.ExtrudeGeometry(g, { depth: 0.56, bevelEnabled: false }), wand));
    const nei = Math.atan2(0.3, 0.2), l = Math.hypot(0.3, 0.2) + 0.05;
    for (const sx of [-1, 1]) s.ort({ y: 0.69, z: -0.1, rz: sx * -nei }, () => {
      s.kasten('holz', [l, 0.016, 0.62], [(sx * l) / 2, 0.008, 0], 0x33302f);
      s.ort({ x: (sx * l) / 2, y: 0.03 }, () => schneeKissen(s, l, 0.044, 0.63));
    });
    for (const sx of [-1, 1]) s.ort({ ry: (sx * Math.PI) / 2 }, () => {
      for (const u of [-0.12, 0.05, 0.22]) bogenfenster(s, sx * u, 0.12, 0.2, 0.06, 0.18);
    });
    for (const sx of [-1, 1]) bogenfenster(s, sx * 0.155, 0.14, 0.18, 0.04, 0.17);
    // Turm
    s.ort({ z: 0.22 }, () => {
      s.kasten('putz', [0.23, 0.86, 0.23], [0, 0.43, 0], wand);
      for (const yy of [0.46, 0.85]) s.kasten('putz', [0.255, 0.022, 0.255], [0, yy, 0], 0xa89f90);
      bogenfenster(s, 0, 0.05, 0.115, 0.09, 0.2);
      s.kasten('holz', [0.082, 0.13, 0.006], [0, 0.115, 0.126], 0x4a2414);
      for (let i = 0; i < 4; i++) s.ort({ ry: (i * Math.PI) / 2 }, () => {
        bogenfenster(s, 0, 0.51, 0.115, 0.06, 0.11);
        s.ort({ y: 0.74, z: 0.118, rx: Math.PI / 2 }, () => {
          s.form('metall', new THREE.CylinderGeometry(0.064, 0.064, 0.012, 32), 0xd9a441);
          s.ort({ y: 0.004 }, () => s.form('licht', new THREE.CylinderGeometry(0.056, 0.056, 0.006, 32), 0xd8c096));
        });
        s.ort({ y: 0.74, z: 0.128 }, () => { // Fünf vor zwölf
          s.kasten('holz', [0.006, 0.034, 0.004], [-0.002, 0.014, 0], 0x15100c, [0, 0, 0.04]);
          s.kasten('holz', [0.004, 0.05, 0.004], [-0.0115, 0.021, 0], 0x15100c, [0, 0, 0.52]);
        });
        const dg = new THREE.Shape([[-0.115, 0], [0.115, 0], [0, 0.13]].map(([a, b]) => new THREE.Vector2(a, b)));
        s.ort({ y: 0.86, z: 0.09 }, () => s.form('putz', new THREE.ExtrudeGeometry(dg, { depth: 0.024, bevelEnabled: false }), wand));
      });
      // Helm: schiefergrau, auf der Wetterseite angeschneit
      const helm = new THREE.ConeGeometry(0.17, 0.62, 96, 110, true);
      { // achteckig, mit leicht ausgestellter Traufe und Schieferreihen
        const p = helm.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const a = Math.atan2(p.getZ(i), p.getX(i)), t = (p.getY(i) + 0.31) / 0.62;
          const e = Math.cos(Math.PI / 8) / Math.cos((((a % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4)) - Math.PI / 8);
          const k = e * (1 + 0.28 * (1 - weich(0, 0.2, t)) ** 2) * (1 + 0.02 * ((t * 22) % 1 < 0.5 ? 1 : 0));
          p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
        }
        helm.computeVertexNormals();
      }
      s.ort({ y: 1.17, ry: Math.PI / 8 }, () => s.form('putz', helm, (px, py, pz, f) => {
        const w = fbm(Math.atan2(pz, px) * 3 + 9, py * 13, 4) + 0.12 * Math.cos(Math.atan2(pz, px) * 4) - py * 0.18 - px * 0.5;
        f.set(0x39424c).lerp(new THREE.Color(SCHNEE), weich(0.5, 0.53, w));
      }));
      s.ort({ y: 1.49 }, () => s.form('metall', new THREE.SphereGeometry(0.018, 16, 12), 0xf0b64a));
      s.kasten('metall', [0.008, 0.11, 0.008], [0, 1.55, 0], 0xf0b64a);
      s.kasten('metall', [0.055, 0.008, 0.008], [0, 1.57, 0], 0xf0b64a);
    });
  });
}

/** Tanne aus einzelnen, hängenden Zweigen mit Schneeauflage */
export function tanne(s, hoehe, saat, { schnee = 1, lagen = 9 } = {}) {
  const rnd = zufall(saat);
  const gruen = new THREE.Color();
  s.ort({ y: hoehe * 0.07 }, () => s.form('holz', new THREE.CylinderGeometry(hoehe * 0.018, hoehe * 0.034, hoehe * 0.2, 7), 0x3a271a));
  for (let l = 0; l < lagen; l++) {
    const f = l / (lagen - 1);
    const y = hoehe * (0.13 + 0.78 * f ** 0.92);
    const lang = hoehe * 0.36 * (1 - f * 0.88) * (0.92 + rnd() * 0.16);
    const zahl = Math.round(15 - 8 * f);
    const dreh = rnd() * 6.28;
    for (let i = 0; i < zahl; i++) {
      const a = dreh + ((i + rnd() * 0.5) / zahl) * Math.PI * 2;
      const L = lang * (0.82 + rnd() * 0.28);
      const neig = 0.32 + 0.22 * (1 - f) + rnd() * 0.14;
      s.ort({ y, ry: a }, () => s.ort({ rz: -Math.PI / 2 - neig }, () => {
        // Zweig: nach außen spitz zulaufender, flacher Fächer
        const g = new THREE.ConeGeometry(L * 0.24, L, 6, 3);
        g.scale(0.42, 1, 1); g.translate(0, L / 2, 0);
        const po = g.attributes.position;
        for (let k = 0; k < po.count; k++) {
          const u = po.getY(k) / L;
          po.setX(k, po.getX(k) + (rnd() - 0.5) * L * 0.035 - u * u * L * 0.1);
          po.setZ(k, po.getZ(k) * (1 + (rnd() - 0.5) * 0.7));
        }
        g.computeVertexNormals();
        gruen.setHSL(0.37 + rnd() * 0.05, 0.42, 0.095 + rnd() * 0.045);
        const h = gruen.getHex();
        s.form('nadel', g, (px, py, pz, c) => { c.set(h).multiplyScalar(0.6 + 0.9 * (py / L)); });
        if (rnd() < schnee) {
          const k = L * (0.5 + rnd() * 0.3);
          const w = new THREE.SphereGeometry(1, 7, 5);
          w.scale(L * 0.05, k * 0.5, L * (0.09 + rnd() * 0.05));
          w.translate(L * 0.075, L * 0.94 - k * 0.5, 0);
          s.form('schnee', w, SCHNEE);
        }
      }));
    }
  }
  s.ort({ y: hoehe * 0.95 }, () => s.form('nadel', new THREE.ConeGeometry(hoehe * 0.03, hoehe * 0.14, 6), 0x1d3a26));
}

function laterne(s, x, z) {
  s.ort({ x, y: gelaende(x, z), z }, () => {
    const e = 0x16171a;
    s.ort({ y: 0.17 }, () => s.form('metall', new THREE.CylinderGeometry(0.0065, 0.009, 0.36, 10), e));
    s.ort({ y: 0.015 }, () => s.form('metall', new THREE.CylinderGeometry(0.014, 0.022, 0.05, 10), e));
    s.ort({ y: 0.375 }, () => s.form('licht', new THREE.CylinderGeometry(0.021, 0.014, 0.045, 6), 0xffc47a));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; s.kasten('metall', [0.0035, 0.05, 0.0035], [Math.sin(a) * 0.0195, 0.375, Math.cos(a) * 0.0195], e, [0, a, 0]); }
    s.ort({ y: 0.41 }, () => s.form('metall', new THREE.ConeGeometry(0.03, 0.025, 6), e));
    s.ort({ y: 0.421 }, () => { const g = new THREE.SphereGeometry(0.024, 10, 6); g.scale(1, 0.5, 1); s.form('schnee', g, SCHNEE); });
  });
}

function schneemann(s, x, z, ry) {
  s.ort({ x, y: gelaende(x, z), z, ry }, () => {
    for (const [y, r] of [[0.045, 0.062], [0.128, 0.046], [0.196, 0.033]]) s.ort({ y }, () => s.form('schnee', new THREE.SphereGeometry(r, 20, 14), 0xf3f7ff));
    s.ort({ y: 0.196, z: 0.05, rx: Math.PI / 2 }, () => s.form('putz', new THREE.ConeGeometry(0.007, 0.045, 8), 0xe0671b));
    for (const sx of [-1, 1]) {
      s.ort({ x: sx * 0.012, y: 0.207, z: 0.03 }, () => s.form('lack', new THREE.SphereGeometry(0.0042, 8, 6), 0x0a0a0a));
      s.ort({ x: sx * 0.068, y: 0.15, rz: sx * -1.05 }, () => s.form('holz', new THREE.CylinderGeometry(0.0025, 0.0035, 0.085, 5), 0x3a271a));
    }
    for (const y of [0.115, 0.14]) s.ort({ y, z: 0.045 }, () => s.form('lack', new THREE.SphereGeometry(0.0045, 8, 6), 0x0a0a0a));
    s.ort({ y: 0.168, rx: Math.PI / 2 }, () => s.form('putz', new THREE.TorusGeometry(0.03, 0.009, 8, 20), 0xb3202c));
    s.ort({ y: 0.225 }, () => s.form('putz', new THREE.CylinderGeometry(0.038, 0.038, 0.006, 20), 0x17181c));
    s.ort({ y: 0.25 }, () => s.form('putz', new THREE.CylinderGeometry(0.022, 0.024, 0.048, 20), 0x17181c));
    s.ort({ y: 0.235 }, () => s.form('putz', new THREE.CylinderGeometry(0.0245, 0.0245, 0.01, 20), 0xb3202c));
  });
}

function figur(s, mantel, muetze, gr = 1) {
  s.ort({ s: gr }, () => {
    const profil = [[0.001, 0.02], [0.03, 0.022], [0.027, 0.05], [0.017, 0.085], [0.019, 0.108], [0.012, 0.122], [0.001, 0.125]].map(([a, b]) => new THREE.Vector2(a, b));
    s.form('putz', new THREE.LatheGeometry(profil, 18), mantel);
    s.ort({ y: 0.036 }, () => s.form('schnee', new THREE.TorusGeometry(0.0275, 0.0045, 6, 18).rotateX(Math.PI / 2), 0xf3eee6));
    s.ort({ y: 0.139 }, () => s.form('putz', new THREE.SphereGeometry(0.0165, 16, 12), 0xe2ab86));
    s.ort({ y: 0.144 }, () => s.form('putz', new THREE.SphereGeometry(0.0178, 16, 8, 0, 6.3, 0, 1.5), muetze));
    s.ort({ y: 0.164 }, () => s.form('schnee', new THREE.SphereGeometry(0.006, 8, 6), 0xffffff));
    s.ort({ y: 0.12 }, () => s.form('putz', new THREE.TorusGeometry(0.012, 0.0055, 6, 16).rotateX(Math.PI / 2), muetze));
    for (const sx of [-1, 1]) {
      s.ort({ x: sx * 0.025, y: 0.097, z: 0.012, rx: -1.1, rz: sx * 0.35 }, () => s.form('putz', new THREE.CapsuleGeometry(0.0058, 0.036, 4, 8), mantel));
      s.kasten('holz', [0.008, 0.02, 0.014], [sx * 0.011, 0.012, 0], 0x241710);
      s.kasten('metall', [0.0025, 0.004, 0.032], [sx * 0.011, 0.002, 0.002], 0xd5dbe2);
    }
  });
}

export function baueDorf() {
  const mats = materialien();
  const gruppe = new THREE.Group();
  const s = new Sammler(mats); s.kamine = [];

  // Boden als Scheibe aus Ringen, dazu die Schneeschale darunter
  const R = 88, W = 168, pos = [], idx = [], far = [];
  const c = new THREE.Color();
  const weg = (x, z) => { // Trampelpfad Teich -> Baum -> Kirche
    const m = klemme((z + 0.72) / 1.3);
    return Math.abs(x - (-0.22 + 0.42 * m + 0.1 * Math.sin(m * 6)));
  };
  for (let i = 0; i <= R; i++) for (let j = 0; j < W; j++) {
    const r = (i / R) * R_BODEN, a = (j / W) * Math.PI * 2;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const imWeg = z > -0.72 && z < 0.6 ? 1 - weich(0.035, 0.1, weg(x, z)) : 0;
    pos.push(x, gelaende(x, z) - imWeg * (0.014 + 0.012 * fbm(x * 40, z * 40, 2)), z);
    c.set(SCHNEE).lerp(new THREE.Color(0xa9a6a6), imWeg * 0.55);
    far.push(c.r, c.g, c.b);
    if (i < R) {
      const n = (j + 1) % W, p = i * W;
      idx.push(p + j, p + n, p + W + j, p + n, p + W + n, p + W + j);
    }
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bg.setAttribute('color', new THREE.Float32BufferAttribute(far, 3));
  bg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  bg.setIndex(idx); bg.computeVertexNormals();
  const boden = new THREE.Mesh(bg, mats.schnee);
  boden.receiveShadow = true; boden.name = 'boden';
  gruppe.add(boden);
  const th = Math.acos(RAND_Y / R_INNEN);
  s.form('schnee', new THREE.SphereGeometry(R_INNEN - 0.004, 96, 20, 0, Math.PI * 2, th, Math.PI - th - 0.45), 0xe4edf8);

  // Teich
  const eis = new THREE.Mesh(
    new THREE.CircleGeometry(TEICH.r * 1.1, 64).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: 0x3f86b8, roughness: 0.13, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 }),
  );
  eis.position.set(TEICH.x, TEICH.y, TEICH.z);
  eis.receiveShadow = true; eis.name = 'eis';
  gruppe.add(eis);

  kirche(s);
  haus(s, { x: -1.12, z: 0.12, ry: 1.05, putz: 0xead9b5, laden: 0x2f5d3a, saat: 3 });
  haus(s, { x: 0.52, z: -0.98, ry: -0.42, b: 0.44, t: 0.5, h: 0.4, putz: 0xd9b48c, laden: 0x7a2420, saat: 8 });
  haus(s, { x: 1.17, z: -0.18, ry: -1.0, b: 0.48, t: 0.5, h: 0.34, dach: 0.36, putz: 0xe8e2d2, laden: 0x2a4a6a, saat: 15 });
  haus(s, { x: -0.86, z: -0.62, ry: 0.55, b: 0.38, t: 0.42, h: 0.32, dach: 0.3, putz: 0xd8c7a8, laden: 0x7a2420, saat: 21 });

  const baeume = [
    [-1.42, -0.42, 0.62], [-1.28, -0.78, 0.74], [-1.0, -1.12, 0.66], [-0.72, -1.36, 0.7], [0.02, -1.5, 0.6], [0.24, -1.3, 0.72],
    [0.86, -1.3, 0.72], [1.1, -0.98, 0.82], [1.34, -0.66, 0.66], [1.5, 0.12, 0.5], [1.4, 0.42, 0.62], [1.18, 0.72, 0.42],
    [-1.5, 0.36, 0.52], [-1.32, 0.66, 0.66], [-1.02, 0.86, 0.46], [-1.14, 1.06, 0.34], [-0.78, 1.26, 0.3], [1.02, 1.12, 0.34], [0.86, -0.62, 0.48],
  ];
  baeume.forEach(([x, z, h], i) => s.ort({ x, y: gelaende(x, z) - 0.02, z }, () => tanne(s, h, 100 + i * 7, { lagen: h > 0.5 ? 9 : 7 })));

  // Christbaum auf dem Dorfplatz
  const cb = { x: -0.24, z: 0.2, h: 0.98 };
  const cy = gelaende(cb.x, cb.z) - 0.02;
  s.ort({ x: cb.x, y: cy, z: cb.z }, () => {
    tanne(s, cb.h, 777, { schnee: 0.3, lagen: 13 });
    const rnd = zufall(4);
    for (let i = 0; i < 58; i++) {
      const f = (i + 0.5) / 58, a = i * 2.399963;
      const r = cb.h * 0.29 * (1 - f * 0.9), y = cb.h * (0.075 + 0.79 * f);
      s.ort({ x: Math.cos(a) * r, y, z: Math.sin(a) * r }, () => s.form('lack', new THREE.SphereGeometry(0.0135 - 0.004 * f + rnd() * 0.003, 14, 10), [0xb01020, 0xd99a2b, 0xb01020, 0xdfe4ea][i % 4]));
    }
  });
  // Pro Zunge des Stimmkamms leuchten vier Lämpchen auf, wenn sie erklingt
  const LAMPEN = KAMM.length * 4;
  const lampen = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0088, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: true }), LAMPEN);
  const m = new THREE.Matrix4();
  for (let i = 0; i < LAMPEN; i++) {
    const f = (i + 0.5) / LAMPEN, a = f * Math.PI * 2 * 7.5;
    const r = cb.h * 0.305 * (1 - f * 0.92) + 0.006;
    m.setPosition(cb.x + Math.cos(a) * r, cy + cb.h * (0.1 + 0.8 * f), cb.z + Math.sin(a) * r);
    lampen.setMatrixAt(i, m);
    lampen.setColorAt(i, c.setRGB(1.6, 0.9, 0.35));
  }
  lampen.name = 'lampen';
  gruppe.add(lampen);
  const st = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.02 : 0.048; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  st.closePath();
  s.ort({ x: cb.x, y: cy + cb.h + 0.045, z: cb.z - 0.006, ry: 0.1 }, () => s.form('licht', new THREE.ExtrudeGeometry(st, { depth: 0.008, bevelSize: 0.004, bevelThickness: 0.006, bevelSegments: 2 }), 0xffd27a));

  const laternen = [[-0.52, 0.72], [0.62, 0.3], [-0.02, -0.52]];
  laternen.forEach(([x, z]) => laterne(s, x, z));
  schneemann(s, -0.34, 1.14, 0.25);
  // Jägerzaun am Teich entlang
  for (let i = 0; i < 9; i++) {
    const a = -0.65 + i * 0.16, r = TEICH.r * 1.5;
    const x = TEICH.x + Math.cos(a) * r, z = TEICH.z + Math.sin(a) * r;
    if (Math.hypot(x, z) > 1.5) continue;
    s.ort({ x, y: gelaende(x, z), z, ry: -a + Math.PI / 2 }, () => {
      s.kasten('holz', [0.014, 0.12, 0.014], [0, 0.045, 0], 0x4b3322);
      s.kasten('holz', [0.115, 0.012, 0.008], [0.05, 0.075, 0], 0x5a3d29);
      s.kasten('holz', [0.115, 0.012, 0.008], [0.05, 0.035, 0], 0x5a3d29);
      s.ort({ y: 0.108 }, () => schneeKissen(s, 0.022, 0.014, 0.022));
      s.ort({ x: 0.05, y: 0.085 }, () => schneeKissen(s, 0.105, 0.01, 0.014));
    });
  }
  s.ort({ x: -0.2, y: gelaende(-0.2, 0.8), z: 0.82, ry: 0.9 }, () => { // Schlitten
    for (const sx of [-1, 1]) {
      s.kasten('metall', [0.004, 0.005, 0.13], [sx * 0.024, 0.004, 0], 0xb8bec6);
      for (const zz of [-0.035, 0.03]) s.kasten('holz', [0.005, 0.028, 0.006], [sx * 0.024, 0.018, zz], 0x8a5a30);
      s.kasten('metall', [0.004, 0.04, 0.005], [sx * 0.024, 0.02, 0.066], 0xb8bec6, [0.5, 0, 0]);
    }
    for (let i = -2; i <= 2; i++) s.kasten('holz', [0.01, 0.005, 0.12], [i * 0.0125, 0.034, 0], 0xa06a38);
    s.kasten('lack', [0.045, 0.036, 0.045], [0, 0.056, -0.012], 0x9c1a26);
    s.kasten('lack', [0.047, 0.038, 0.009], [0, 0.056, -0.012], 0xe0b04c);
    s.kasten('lack', [0.009, 0.038, 0.047], [0, 0.056, -0.012], 0xe0b04c);
  });
  gruppe.add(s.fertig());

  // Eisläufer, von der Walze angetrieben
  const laeufer = new THREE.Group();
  laeufer.position.set(TEICH.x, TEICH.y + 0.002, TEICH.z);
  const paar = new Sammler(mats);
  paar.ort({ x: -0.036, ry: Math.PI / 2 }, () => figur(paar, 0xa81f2d, 0xf2e6cf));
  paar.ort({ x: 0.036, ry: -Math.PI / 2 }, () => figur(paar, 0x24476b, 0xc8323c, 1.08));
  const paarG = paar.fertig(); paarG.position.set(0.05, 0, 0.02);
  const kind = new Sammler(mats);
  kind.ort({ ry: 0 }, () => figur(kind, 0x2f6b45, 0xe2a93b, 0.72));
  const kindG = kind.fertig();
  laeufer.add(paarG, kindG);
  gruppe.add(laeufer);

  const polar = new Polarlicht(R_INNEN - 0.01), schlitten = baueSchlitten(mats), qualm = rauch(s.kamine);
  gruppe.add(polar.netz, polar.licht, schlitten.gruppe, qualm);
  polar.licht.userData.magie = true;

  const lichter = [];
  const punkt = (x, y, z, farbe, staerke, weite) => {
    const l = new THREE.PointLight(farbe, staerke, weite, 2);
    l.position.set(x, y, z); l.userData.grund = staerke;
    gruppe.add(l); lichter.push(l); return l;
  };
  laternen.forEach(([x, z]) => punkt(x, gelaende(x, z) + 0.44, z, 0xffa04a, 0.17, 1.6));
  const baumlicht = punkt(cb.x + 0.16, cy + 0.42, cb.z + 0.46, 0xffb066, 0.16, 1.5);
  punkt(-0.78, -0.72, 0.36, 0xff9a44, 0.05, 0.8);
  punkt(0.84, -0.72, 0.02, 0xff9a44, 0.05, 0.8);

  return {
    gruppe, lampen, lichter, polar, schlitten, qualm, beweglich: [polar.netz, schlitten.gruppe, laeufer, qualm], baumlicht, mats,
    bewege(phase, zeit, laeuft, dt, puls) {
      polar.bewege(dt, zeit, laeuft, puls); schlitten.bewege(phase, zeit, laeuft, dt); qualm.material.uniforms.zeit.value = zeit;
      const a = phase * Math.PI * 2;
      paarG.rotation.y = a * 9;
      paarG.position.set(Math.cos(a * 3) * 0.12, 0, Math.sin(a * 3) * 0.1);
      const b = -a * 5;
      kindG.position.set(Math.cos(b) * 0.33, 0, Math.sin(b) * 0.31);
      kindG.rotation.y = -b + Math.PI;
    },
  };
}
