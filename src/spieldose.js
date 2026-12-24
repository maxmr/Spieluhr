import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fbm, klemme, leinwand, rauschen, rechne } from './hilfen.js';
import { KAMM } from './walze.js';

export const KUGEL_Y = 3.9;
const ACHSE = { y: 1.31, z: -0.12, r: 0.48, l: 1.8 };
const STIFT = 0.034;
// Der Kamm greift schräg unterhalb der Achse an, damit die Walze darüber sichtbar bleibt
const GRIFF = 0.62;
const SPITZE_Z = ACHSE.z + Math.cos(GRIFF) * (ACHSE.r + STIFT * 0.72);
const KAMM_Y = ACHSE.y - Math.sin(GRIFF) * (ACHSE.r + STIFT * 0.72);

/** Gemasertes Holz. ringe steuert, wie eng die Jahresringe liegen. Die Textur ist in sich gespiegelt, wiederholt sich also ohne Naht. */
export function holzTextur(b, h, dunkel, hell, { ringe = 9, saat = 0, dielen = 0 } = {}) {
  const farbe = (u, v) => {
    let ton = 0, fuge = 1;
    if (dielen) {
      const n = Math.floor(v * dielen), f = (v * dielen) % 1;
      ton = (rauschen(n * 13.7, 4.2) - 0.5) * 0.28;
      fuge = klemme(Math.min(f, 1 - f) * 34) * 0.75 + 0.25;
      saat = n * 31.7; v = f / dielen;
    }
    const w = fbm(u * 2.2 + saat, v * 5 + saat, 3);
    const r = Math.abs(((v * ringe + w * 2.6) % 1) - 0.5) * 2;
    const pore = fbm(u * 26 + saat, v * 420, 3);
    const t = klemme(0.12 + 0.5 * r ** 1.4 + 0.42 * fbm(u * 6 + saat, v * 60, 3) - 0.34 * klemme((pore - 0.55) * 5) + ton);
    return [t, fuge];
  };
  const wert = new Float32Array(b * h * 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) wert.set(farbe(1 - Math.abs((2 * x) / b - 1), y / h), (y * b + x) * 2);
  const an = (u, v) => ((Math.round(v * h) * b + Math.round(u * b)) * 2);
  const map = rechne(b, h, (u, v) => { const i = an(u, v), t = wert[i], f = wert[i + 1]; return dunkel.map((d, k) => (d + (hell[k] - d) * t) * f); });
  const rau = rechne(b, h, (u, v) => { const i = an(u, v), x = 255 * klemme(0.62 - 0.22 * wert[i] + (1 - wert[i + 1]) * 0.4); return [0, x, 0]; }, THREE.NoColorSpace);
  return { map, rau };
}

export function messing(o = {}) { return new THREE.MeshStandardMaterial({ color: 0xe2bc74, metalness: 1, roughness: 0.22, ...o }); }

export function schildTextur(titel, unter) {
  const male = (relief) => (c, b, h) => {
    c.fillStyle = relief ? '#fff' : '#e0ad55'; c.fillRect(0, 0, b, h);
    if (!relief) for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${i % 2 ? '255,236,190' : '90,55,10'},.05)`; c.fillRect(0, Math.random() * h, b, 1); }
    const tinte = relief ? '#000' : '#2c1a08';
    c.strokeStyle = tinte; c.fillStyle = tinte; c.lineWidth = 5;
    c.strokeRect(22, 22, b - 44, h - 44); c.lineWidth = 2; c.strokeRect(34, 34, b - 68, h - 68);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    let px = 104;
    do { c.font = `italic ${px}px Georgia, "Libre Baskerville", "DejaVu Serif", serif`; px -= 4; } while (c.measureText(titel).width > b - 250);
    c.fillText(titel, b / 2, h * 0.42);
    px = 40;
    do { c.font = `${px}px Georgia, "DejaVu Serif", serif`; px -= 2; } while (c.measureText(unter).width > b - 230);
    c.fillText(unter, b / 2, h * 0.75);
    for (const x of [82, b - 82]) for (let k = 0; k < 6; k++) { c.save(); c.translate(x, h / 2); c.rotate((k * Math.PI) / 3); c.fillRect(-2, 0, 4, 30); c.translate(0, 20); c.rotate(0.8); c.fillRect(-1.5, 0, 3, 11); c.rotate(-1.6); c.fillRect(-1.5, 0, 3, 11); c.restore(); }
  };
  const map = leinwand(1024, 256, male(false));
  const bump = leinwand(1024, 256, male(true)); bump.colorSpace = THREE.NoColorSpace;
  return { map, bump };
}

function zahnrad(r, zaehne, dicke, speichen = 5) {
  const s = new THREE.Shape();
  const n = zaehne * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, rr = i % 4 < 2 ? r : r * (1 - 2.6 / zaehne);
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
  }
  if (speichen) for (let k = 0; k < speichen; k++) {
    const a0 = (k / speichen) * Math.PI * 2 + 0.16, a1 = ((k + 1) / speichen) * Math.PI * 2 - 0.16;
    const loch = new THREE.Path();
    loch.absarc(0, 0, r * 0.78, a0, a1, false); loch.absarc(0, 0, r * 0.3, a1 - 0.1, a0 + 0.1, true); loch.closePath();
    s.holes.push(loch);
  }
  return new THREE.ExtrudeGeometry(s, { depth: dicke, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 16 }).translate(0, 0, -dicke / 2).rotateY(Math.PI / 2);
}

export function baueSpieldose() {
  const g = new THREE.Group();
  const nuss = holzTextur(2048, 1024, [38, 18, 9], [142, 82, 42], { ringe: 7, saat: 3 });
  for (const t of [nuss.map, nuss.rau]) t.repeat.set(2, 1);
  const holz = new THREE.MeshPhysicalMaterial({ map: nuss.map, roughnessMap: nuss.rau, roughness: 0.8, clearcoat: 0.55, clearcoatRoughness: 0.16 });
  const gold = messing();
  const goldMatt = messing({ roughness: 0.4, color: 0xcfa75e });
  const stahl = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 1, roughness: 0.27 });
  const samt = new THREE.MeshStandardMaterial({ color: 0x3c0f14, roughness: 0.95 });

  const add = (geo, mat, eltern = g, schatten = true) => { const n = new THREE.Mesh(geo, mat); n.castShadow = schatten; n.receiveShadow = true; eltern.add(n); return n; };
  const dreh = (punkte, seg = 128) => new THREE.LatheGeometry(punkte.map(([r, y]) => new THREE.Vector2(r, y)), seg, Math.PI); // Naht nach hinten
  /** Rundet die Ecken eines gedrechselten Profils */
  const profil = (roh, r = 0.035) => {
    const aus = [roh[0]];
    for (let i = 1; i < roh.length - 1; i++) {
      const [a, b, c] = [roh[i - 1], roh[i], roh[i + 1]].map((p) => new THREE.Vector2(...p));
      const la = a.distanceTo(b), lc = c.distanceTo(b), k = Math.min(r, la / 2, lc / 2);
      const p = b.clone().lerp(a, k / la), q = b.clone().lerp(c, k / lc);
      for (let t = 0; t <= 4; t++) { const u = t / 4; aus.push([(1 - u) ** 2 * p.x + 2 * u * (1 - u) * b.x + u * u * q.x, (1 - u) ** 2 * p.y + 2 * u * (1 - u) * b.y + u * u * q.y]); }
    }
    aus.push(roh.at(-1));
    return aus;
  };

  // Gehäuse: Sockel, Werkkammer, Kugelfassung
  add(dreh(profil([[0, 0.07], [2.0, 0.07], [2.1, 0.12], [2.1, 0.2], [2.02, 0.23], [2.02, 0.5], [1.94, 0.56], [1.84, 0.6], [1.84, 0.64], [0, 0.64]])), holz);
  add(dreh(profil([[1.44, 1.93], [1.82, 1.93], [1.84, 1.98], [1.96, 2.03], [1.96, 2.12], [1.89, 2.17], [1.86, 2.34], [1.85, 2.5], [1.8, 2.62], [1.76, 2.72], [1.69, 2.76], [1.62, 2.74], [1.44, 2.5], [1.44, 1.93]])), holz);
  add(new THREE.CircleGeometry(1.5, 64).rotateX(Math.PI / 2).translate(0, 1.95, 0), samt, g, false);
  for (const [r, y, d] of [[2.105, 0.16, 0.016], [1.845, 0.655, 0.022], [1.83, 1.925, 0.022], [1.965, 2.075, 0.017], [1.685, 2.765, 0.026]]) add(new THREE.TorusGeometry(r, d, 12, 160).rotateX(Math.PI / 2).translate(0, y, 0), gold);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; const f = add(new THREE.SphereGeometry(0.13, 24, 16), gold); f.scale.y = 0.62; f.position.set(Math.cos(a) * 1.78, 0.08, Math.sin(a) * 1.78); }
  for (const a of [-1.02, 1.02, 2.2, -2.2]) {
    const p = profil([[0, 0.64], [0.1, 0.64], [0.1, 0.7], [0.055, 0.74], [0.05, 0.95], [0.072, 1.28], [0.05, 1.62], [0.055, 1.84], [0.1, 1.88], [0.1, 1.94], [0, 1.94]], 0.02);
    const s = add(dreh(p, 28), gold); s.position.set(Math.sin(a) * 1.66, 0, Math.cos(a) * 1.66);
  }
  // Messingsterne rund um die Fassung
  const stern = new THREE.Shape();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.026 : 0.068; stern[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  stern.closePath();
  const sg = new THREE.ExtrudeGeometry(stern, { depth: 0.006, bevelSize: 0.004, bevelThickness: 0.005, bevelSegments: 2 });
  const sterne = new THREE.InstancedMesh(sg, gold, 20);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; m4.makeRotationFromEuler(new THREE.Euler(-0.08, a, 0, 'YXZ')).setPosition(Math.sin(a) * 1.862, 2.36, Math.cos(a) * 1.862); sterne.setMatrixAt(i, m4); }
  g.add(sterne);

  const schildMat = messing({ color: 0xffffff, roughness: 0.38, metalness: 0.72, bumpScale: 2.2 });
  add(new THREE.CylinderGeometry(2.034, 2.034, 0.25, 48, 1, true, -0.26, 0.52).translate(0, 0.365, 0), schildMat, g, false);
  for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.018, 12, 8), stahl).position.set(Math.sin(sx * 0.247) * 2.034, 0.365, Math.cos(sx * 0.247) * 2.034);

  // Boden der Werkkammer: eigene Scheibe mit gerader Maserung
  const bodenGeo = new THREE.CircleGeometry(1.83, 96).rotateX(-Math.PI / 2).translate(0, 0.643, 0);
  add(bodenGeo, new THREE.MeshPhysicalMaterial({ map: nuss.map, roughnessMap: nuss.rau, color: 0x8a7a70, roughness: 0.6, clearcoat: 0.8, clearcoatRoughness: 0.08 }), g, false);

  // ——— Das Werk ———
  const werk = new THREE.Group(); g.add(werk);
  add(new RoundedBoxGeometry(2.62, 0.06, 1.5, 3, 0.02).translate(0.06, 0.7, 0.22), goldMatt, werk);
  for (const x of [-1.05, 0.97]) add(new RoundedBoxGeometry(0.06, 0.86, 0.42, 3, 0.02).translate(x, 1.1, ACHSE.z), goldMatt, werk);

  const trommel = new THREE.Group(); trommel.position.set(0, ACHSE.y, ACHSE.z); werk.add(trommel);
  add(new THREE.CylinderGeometry(ACHSE.r, ACHSE.r, ACHSE.l, 96).rotateZ(Math.PI / 2), messing({ roughness: 0.3, color: 0xe4c078 }), trommel);
  for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(ACHSE.r * 1.03, ACHSE.r * 1.03, 0.03, 96).rotateZ(Math.PI / 2).translate(sx * ACHSE.l * 0.5, 0, 0), gold, trommel);
  add(new THREE.CylinderGeometry(0.045, 0.045, 2.5, 20).rotateZ(Math.PI / 2), stahl, trommel);
  add(zahnrad(0.5, 64, 0.045).translate(-0.965, 0, 0), gold, trommel);

  // Kamm: Die Zungenspitzen liegen in einer Linie, die Wurzeln laufen schräg (tief = lang)
  const nz = KAMM.length, breite = 1.62, teilung = breite / nz;
  const zx = (i) => -breite / 2 + teilung * (i + 0.5);
  const zl = (i) => 0.66 - 0.3 * (i / (nz - 1));
  const HINTEN = 1.1;
  const platte = new THREE.Shape();
  platte.moveTo(-breite / 2 - 0.05, -HINTEN); platte.lineTo(breite / 2 + 0.05, -HINTEN);
  platte.lineTo(breite / 2 + 0.05, -(SPITZE_Z + zl(nz - 1))); platte.lineTo(-breite / 2 - 0.05, -(SPITZE_Z + zl(0))); platte.closePath();
  add(new THREE.ExtrudeGeometry(platte, { depth: 0.035, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, KAMM_Y - 0.018, 0), stahl, werk);
  add(new RoundedBoxGeometry(breite + 0.1, KAMM_Y - 0.75, 0.17, 3, 0.02).translate(0, (KAMM_Y + 0.71) / 2, HINTEN - 0.09), goldMatt, werk);
  for (const x of [-0.66, 0, 0.66]) {
    add(new THREE.CylinderGeometry(0.055, 0.06, 0.035, 28).translate(x, KAMM_Y + 0.04, HINTEN - 0.09), gold, werk);
    const sch = add(new THREE.BoxGeometry(0.09, 0.006, 0.012), new THREE.MeshStandardMaterial({ color: 0x20160a, roughness: 0.7 }), werk); sch.position.set(x, KAMM_Y + 0.057, HINTEN - 0.09); sch.rotation.y = x * 2 + 0.5;
  }
  const zungen = KAMM.map((_, i) => {
    const l = zl(i), t = new THREE.Group();
    t.position.set(zx(i), KAMM_Y, SPITZE_Z + l);
    add(new THREE.BoxGeometry(teilung * 0.74, 0.022, l).translate(0, 0, -l / 2), stahl, t);
    const tief = 1 - i / (nz - 1);
    if (tief > 0.25) add(new THREE.BoxGeometry(teilung * 0.66, 0.05 + 0.1 * tief, 0.13).translate(0, -0.04 - 0.05 * tief, -l + 0.1), new THREE.MeshStandardMaterial({ color: 0x6c7076, metalness: 0.9, roughness: 0.55 }), t); // Stimmblei
    werk.add(t);
    return { gruppe: t, laenge: l, amp: 0, zeit: 0 };
  });

  // Federhaus, Zwischenrad und Windflügel
  const federhaus = new THREE.Group(); federhaus.position.set(1.2, ACHSE.y, ACHSE.z); werk.add(federhaus);
  add(new THREE.CylinderGeometry(0.42, 0.42, 0.2, 64).rotateZ(Math.PI / 2), gold, federhaus);
  add(zahnrad(0.47, 60, 0.03, 0).translate(-0.12, 0, 0), goldMatt, federhaus);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; add(new THREE.SphereGeometry(0.022, 12, 8), stahl, federhaus).position.set(0.1, Math.cos(a) * 0.34, Math.sin(a) * 0.34); }
  const ritzel = new THREE.Group(); ritzel.position.set(-0.965, ACHSE.y + 0.32, ACHSE.z - 0.555); werk.add(ritzel);
  add(zahnrad(0.145, 18, 0.06, 0), stahl, ritzel); add(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 12).rotateZ(Math.PI / 2), stahl, ritzel);
  add(zahnrad(0.24, 34, 0.03, 4).translate(-0.1, 0, 0), gold, ritzel);
  const fluegel = new THREE.Group(); fluegel.position.set(-1.16, 1.12, 0.62); werk.add(fluegel);
  add(new THREE.CylinderGeometry(0.016, 0.016, 0.82, 12).translate(0, -0.02, 0), stahl, fluegel);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.15, 0.2, 0.008).translate(sx * 0.09, 0.22, 0), gold, fluegel);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 14).translate(0, -0.14, 0), goldMatt, fluegel);

  // Aufziehschlüssel
  const schluessel = new THREE.Group(); schluessel.position.set(0, ACHSE.y, ACHSE.z); g.add(schluessel);
  add(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 32).rotateZ(-Math.PI / 2).translate(1.74, 0, 0), gold, schluessel);
  add(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 24).rotateZ(Math.PI / 2).translate(1.78, 0, 0), gold, schluessel);
  add(new THREE.SphereGeometry(0.085, 24, 16).translate(2.24, 0, 0), gold, schluessel);
  const griff = new THREE.Shape();
  griff.moveTo(0, -0.05); griff.bezierCurveTo(0.12, -0.12, 0.12, -0.4, 0.3, -0.4); griff.bezierCurveTo(0.53, -0.4, 0.55, -0.1, 0.4, 0);
  griff.bezierCurveTo(0.55, 0.1, 0.53, 0.4, 0.3, 0.4); griff.bezierCurveTo(0.12, 0.4, 0.12, 0.12, 0, 0.05); griff.closePath();
  for (const sy of [-1, 1]) { const l = new THREE.Path(); l.absarc(0.305, sy * 0.215, 0.1, 0, Math.PI * 2, true); griff.holes.push(l); }
  add(new THREE.ExtrudeGeometry(griff, { depth: 0.045, bevelSize: 0.022, bevelThickness: 0.022, bevelSegments: 4, curveSegments: 20 }).translate(2.26, 0, -0.022), gold, schluessel);
  const griffFlaeche = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8), new THREE.MeshBasicMaterial());
  griffFlaeche.position.x = 2.4; griffFlaeche.visible = false; schluessel.add(griffFlaeche);

  const werklicht = new THREE.PointLight(0xffb469, 1.7, 4, 2); werklicht.position.set(0.1, 1.82, 0.95); g.add(werklicht);
  const werklicht2 = new THREE.PointLight(0xffa050, 0.8, 3.5, 2); werklicht2.position.set(-0.4, 1.7, -1.0); g.add(werklicht2);

  // Stifte, je Walze neu gesetzt
  let stifte = null, proZunge = [];
  const stiftGeo = new THREE.CylinderGeometry(0.0065, 0.0085, STIFT, 8).rotateX(Math.PI / 2).translate(0, 0, ACHSE.r + STIFT / 2);
  const stiftMat = new THREE.MeshStandardMaterial({ color: 0xe8edf2, metalness: 1, roughness: 0.18 });

  return {
    gruppe: g, schluessel, griffFlaeche, werk, werklichter: [werklicht, werklicht2],

    setzeWalze(walze, widmung) {
      if (stifte) { trommel.remove(stifte); stifte.dispose(); }
      stifte = new THREE.InstancedMesh(stiftGeo, stiftMat, walze.stifte.length);
      proZunge = KAMM.map(() => []);
      walze.stifte.forEach((s, i) => {
        // Bei Drehwinkel phase*2π steht der Stift genau unter der Zungenspitze
        m4.makeRotationX(s.phase * Math.PI * 2 + GRIFF).setPosition(0, 0, 0);
        m4.elements[12] = zx(s.zunge);
        stifte.setMatrixAt(i, m4);
        proZunge[s.zunge].push(s.phase);
      });
      stifte.castShadow = true;
      trommel.add(stifte);
      const t = schildTextur(walze.lied.titel, widmung || `${walze.lied.urheber.split(',')[0]} · ${walze.lied.jahr}`);
      schildMat.map?.dispose(); schildMat.bumpMap?.dispose();
      schildMat.map = t.map; schildMat.bumpMap = t.bump; schildMat.needsUpdate = true;
    },

    schlage(zunge, staerke) { const z = zungen[zunge]; z.amp = 0.05 * (0.6 + 0.4 * staerke); z.zeit = 0; },

    bewege(dt, phase, laeuft, gesamt, aufzug) {
      trommel.rotation.x = -phase * Math.PI * 2;
      const w = gesamt * Math.PI * 2;
      ritzel.rotation.x = (w * 64) / 18;
      fluegel.rotation.y = w * 90;
      federhaus.rotation.x = w * 0.3;
      schluessel.rotation.x = aufzug;
      zungen.forEach((z, i) => {
        z.zeit += dt;
        const schwingung = z.amp * Math.exp(-z.zeit * 5) * Math.cos(z.zeit * 95);
        // Der nächste Stift drückt die Zunge an, bis sie abschnappt
        let heben = 0;
        for (const p of proZunge[i] ?? []) { const d = (p - phase) * Math.PI * 2; if (d > 0 && d < 0.042) heben = Math.max(heben, 1 - d / 0.042); }
        z.gruppe.rotation.x = heben * 0.028 + (laeuft || z.zeit < 2 ? schwingung : 0);
      });
    },
  };
}
