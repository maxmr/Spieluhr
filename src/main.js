import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { LIEDER } from './melodien.js';
import { KAMM, Uhrwerk, bestifte } from './walze.js';
import { Klang } from './klang.js';
import { Spieler } from './spieler.js';
import { baueDorf } from './dorf.js';
import { KUGEL_Y, baueSpieldose } from './spieldose.js';
import { baueZimmer, umgebung } from './zimmer.js';
import { Schnee, hoehenkarte } from './schnee.js';
import { glas } from './glas.js';
import { Foto } from './foto.js';
import { Deko } from './deko.js';
import { Tischspiegel } from './spiegel.js';

const ROHSEITE = document.documentElement.outerHTML; // unberührt, daraus entstehen Geschenk-Dateien
const $ = (id) => document.getElementById(id);
const leinwand = $('bild');
const renderer = new THREE.WebGLRenderer({ canvas: leinwand, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;

const sparsam = matchMedia('(pointer: coarse)').matches; // Handys und Tablets
const szene = new THREE.Scene();
szene.background = new THREE.Color(0x060404);
const umwelt = umgebung();
szene.environment = umwelt; szene.environmentIntensity = 0.62;

const kamera = new THREE.PerspectiveCamera(30, 1, 0.3, 60);
const BLICK = new THREE.Vector3(0, 2.72, 0);

// ——— Aufbau ———
const dorf = baueDorf();
const dose = baueSpieldose();
const zimmer = baueZimmer(dorf.mats);
const objekt = new THREE.Group(); // alles, was man in die Hand nehmen kann
const kugel = new THREE.Group(); kugel.position.y = KUGEL_Y;
objekt.add(dose.gruppe, kugel); kugel.add(dorf.gruppe);
dorf.beweglich.forEach((o) => { o.visible = false; });
const hoehe = hoehenkarte(renderer, dorf.gruppe);
dorf.beweglich.forEach((o) => { o.visible = true; });
const schnee = new Schnee(sparsam ? 4000 : 8000, hoehe, dorf.lichter);
kugel.add(schnee.punkte);
const kugelGlas = new THREE.Mesh(new THREE.SphereGeometry(2, 96, 64), glas(umwelt, { rand: 0.62 }));
kugelGlas.renderOrder = 10; kugelGlas.userData.glas = true; kugel.add(kugelGlas);
const kammerGlas = new THREE.Mesh(new THREE.CylinderGeometry(1.775, 1.775, 1.27, 96, 1, true), glas(umwelt, { rand: 0.3, spiegel: 0.3 }));
kammerGlas.position.y = 1.29; kammerGlas.renderOrder = 9; kammerGlas.userData.glas = true; objekt.add(kammerGlas);
szene.add(objekt, zimmer.gruppe);
const spiegel = new Tischspiegel(renderer, szene, zimmer.tisch, [zimmer.dunst]);
spiegel.an = !sparsam;
const deko = new Deko(zimmer.stuecke, szene, (art, kraft, s) => spieler.klang?.stoss(art, kraft, s.koerper.position.x / 6));

// ——— Bildfolge ———
const regie = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
regie.addPass(new RenderPass(szene, kamera));
class Ecken extends GTAOPass { // Glas und Schnee sollen keine Schattenkanten werfen
  overrideVisibility() { super.overrideVisibility(); this.scene.traverse((o) => { if (o.userData.glas || o.material?.isShaderMaterial) { if (!this._visibilityCache.has(o)) this._visibilityCache.set(o, o.visible); o.visible = false; } }); }
}
const ecken = new Ecken(szene, kamera, 4, 4);
ecken.updateGtaoMaterial({ radius: 0.32, distanceExponent: 1.6, thickness: 1, scale: 1.25, samples: 12, screenSpaceRadius: false });
ecken.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
ecken.enabled = !sparsam;
regie.addPass(ecken);
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.6, 1.15);
regie.addPass(bloom); regie.addPass(new OutputPass());

const foto = new Foto(renderer);
let pixel = Math.min(devicePixelRatio, sparsam ? 1.5 : 2);
function passe() {
  const b = innerWidth, h = innerHeight;
  renderer.setPixelRatio(pixel); renderer.setSize(b, h, false);
  regie.setPixelRatio(pixel); regie.setSize(b, h);
  kamera.aspect = b / h; kamera.updateProjectionMatrix();
  const massstab = (h * pixel) / (2 * Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2)));
  for (const p of [schnee.punkte, dorf.qualm, dorf.schlitten.staub]) p.material.uniforms.massstab.value = massstab;
  spiegel.passe(b * pixel, h * pixel);
}

// ——— Kamera ———
const lenker = new OrbitControls(kamera, leinwand);
lenker.enablePan = false; lenker.enableDamping = true; lenker.dampingFactor = 0.06;
lenker.minPolarAngle = 0.85; lenker.maxPolarAngle = 1.52; lenker.minAzimuthAngle = -1.15; lenker.maxAzimuthAngle = 1.15;
lenker.target.copy(BLICK);
const weite = () => 13.7 * Math.max(1, 1.02 / (innerWidth / innerHeight));
lenker.minDistance = 3.2; lenker.maxDistance = 26;
kamera.position.setFromSphericalCoords(weite(), 1.37, 0.12).add(BLICK);
lenker.update();

const BLICKE = [
  { name: 'Ganz', ziel: BLICK, weite, neigung: 1.37, dreh: 0.12 },
  { name: 'Dorf', ziel: new THREE.Vector3(0, 3.78, 0.05), weite: () => 6.9 * Math.max(1, 1 / kamera.aspect), neigung: 1.38, dreh: -0.1 },
  { name: 'Uhrwerk', ziel: new THREE.Vector3(0.02, 1.3, 0.3), weite: () => 5 * Math.max(1, 1.15 / kamera.aspect), neigung: 1.36, dreh: -0.2 },
  { name: 'Schild', ziel: new THREE.Vector3(0, 1.0, 1), weite: () => 4.6 * Math.max(1, 1 / kamera.aspect), neigung: 1.36, dreh: 0.1 }, // nur beim Gravieren
];
let blick = 0, fahrt = null;
function schaue(i) {
  blick = i; const b = BLICKE[blick];
  fahrt = { t: 0, z0: lenker.target.clone(), s0: new THREE.Spherical().setFromVector3(kamera.position.clone().sub(lenker.target)), z1: b.ziel, s1: new THREE.Spherical(b.weite(), b.neigung, b.dreh) };
  $('blick').querySelector('span').textContent = b.name;
}
function fahre(dt) {
  if (!fahrt) return;
  fahrt.t = Math.min(1, fahrt.t + dt / 2.2);
  const u = fahrt.t < 0.5 ? 4 * fahrt.t ** 3 : 1 - (-2 * fahrt.t + 2) ** 3 / 2, { s0, s1, z0, z1 } = fahrt, m = THREE.MathUtils.lerp;
  lenker.target.lerpVectors(z0, z1, u);
  kamera.position.setFromSphericalCoords(m(s0.radius, s1.radius, u), m(s0.phi, s1.phi, u), m(s0.theta, s1.theta, u)).add(lenker.target);
  if (fahrt.t >= 1) fahrt = null;
}
$('blick').onclick = () => schaue((blick + 1) % 3);
lenker.addEventListener('start', () => { fahrt = null; });

addEventListener('resize', () => { if (foto.aktiv) zurueck(); passe(); });
passe();

// ——— Spieluhr ———
const walzen = LIEDER.map(bestifte);
let wahl = 0;
const glut = new Float32Array(KAMM.length);
const spieler = new Spieler(walzen[0], (stift) => {
  dose.schlage(stift.zunge, stift.staerke);
  glut[stift.zunge] = Math.max(glut[stift.zunge], 0.45 + 0.55 * stift.staerke);
});
// Widmung aus dem Link (…#fuer=Oma) oder aus der Geschenk-Datei. Der Teil hinter # wird nie an den Server geschickt.
const ausLink = () => (new URLSearchParams(location.hash.slice(1)).get('fuer') ?? '').trim().slice(0, 48);
let widmung = ausLink() || (document.querySelector('meta[name=widmung]')?.content ?? '');
dose.setzeWalze(walzen[0], widmung);
if (import.meta.env?.DEV) window.S = { szene, kamera, lenker, renderer, spieler, schnee, dose, deko, spiegel, schaue, zieheAuf, glut, dorf, zimmer, foto, regie, bloom, ecken, THREE, zeichne: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) bild(dt); } };

let hinweisUhr;
function sage(text, dauer = 4200) {
  const e = $('hinweis'); e.textContent = text; e.classList.add('an'); clearTimeout(hinweisUhr);
  if (dauer) hinweisUhr = setTimeout(() => e.classList.remove('an'), dauer);
}

let aufzugSoll = 0, aufzug = 0;
async function wecke() {
  if (!spieler.klang) spieler.verbinde(new Klang());
  if (spieler.klang.ctx.state !== 'running') await spieler.klang.ctx.resume();
}
async function zieheAuf() {
  await wecke();
  if (spieler.werk.feder > Uhrwerk.MAX - 0.05) { sage('Die Feder ist voll gespannt'); return; }
  spieler.werk.zieheAuf(1); spieler.klang.ratsche();
  aufzugSoll += Math.PI * 1.5; $('hinweis').classList.remove('an');
}
function lege(i) {
  if (i === wahl && spieler.werk.phase === 0) return;
  wahl = i; spieler.wechsle(walzen[i]); dose.setzeWalze(walzen[i], widmung);
  [...$('walzen').children].forEach((b, k) => b.setAttribute('aria-checked', k === i));
  if (spieler.werk.feder <= 0.01) sage('Dreh am Schlüssel');
}
LIEDER.forEach((l, i) => {
  const b = document.createElement('button');
  b.textContent = l.titel; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === 0);
  b.onclick = () => lege(i); $('walzen').append(b);
});

// ——— Schütteln: gefederte Hand ———
const hand = { x: 0, y: 0, vx: 0, vy: 0, zx: 0, zy: 0 };
let stoss = 0;
const schuettle = () => { stoss = 1; };
const kerze = () => { zimmer.schalteKerze(); $('kerze').setAttribute('aria-pressed', zimmer.brennt); };
$('aufziehen').onclick = zieheAuf; $('schuetteln').onclick = schuettle; $('kerze').onclick = kerze; $('aufraeumen').onclick = () => { deko.raeumeAuf(); if (!zimmer.brennt) kerze(); };

// ——— Zeigen und Greifen ———
const strahl = new THREE.Raycaster(), maus = new THREE.Vector2();
function trifft(e) {
  maus.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  strahl.setFromCamera(maus, kamera);
  const ziele = [[dose.griffFlaeche, 'schluessel'], [kugelGlas, 'kugel'], [kammerGlas, 'werk'], ...deko.flaechen.map((f) => [f, 'deko'])];
  let best = null;
  for (const [netz, name] of ziele) { const t = strahl.intersectObject(netz, false)[0]; if (t && (!best || t.distance < best.d)) best = { d: t.distance, name, punkt: t.point, stueck: netz.userData.stueck }; }
  return best ?? {};
}
let griff = null;
leinwand.addEventListener('wheel', () => { fahrt = null; }, { passive: true });
leinwand.addEventListener('pointerdown', (e) => {
  if (foto.aktiv) { e.stopImmediatePropagation(); return; }
  const { name, punkt, stueck } = e.isPrimary ? trifft(e) : {};
  griff = { name, stueck, x: e.clientX, y: e.clientY, weg: 0 };
  if (name === 'deko') { lenker.enabled = false; leinwand.setPointerCapture(e.pointerId); griff.punkt = punkt; wecke(); }
  if (name === 'kugel') { lenker.enabled = false; leinwand.setPointerCapture(e.pointerId); }
}, { capture: true });
addEventListener('pointermove', (e) => {
  ruhe = 0; document.body.classList.remove('still');
  if (!griff) { if (e.target === leinwand && !foto.aktiv) leinwand.style.cursor = { kugel: 'grab', deko: 'grab', schluessel: 'pointer', werk: 'pointer' }[trifft(e).name] ?? ''; return; }
  griff.weg = Math.max(griff.weg, Math.hypot(e.clientX - griff.x, e.clientY - griff.y));
  if (griff.name === 'deko' && griff.weg > 5) {
    leinwand.style.cursor = 'grabbing';
    if (!deko.griff && !griff.los) { deko.greife(griff.stueck, griff.punkt, kamera); griff.los = true; }
    maus.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); strahl.setFromCamera(maus, kamera); deko.ziehe(strahl.ray);
  }
  if (griff.name === 'kugel') {
    leinwand.style.cursor = 'grabbing';
    hand.zx = THREE.MathUtils.clamp((e.clientX - griff.x) / 130, -1.3, 1.3);
    hand.zy = THREE.MathUtils.clamp((griff.y - e.clientY) / 150, 0, 1);
  }
});
const lasse = () => {
  if (griff && griff.weg < 6) { if (griff.name === 'schluessel') zieheAuf(); if (griff.name === 'deko') { if (griff.stueck.art === 'kerze') kerze(); else deko.tippe(griff.stueck); } if (griff.name === 'werk') bremse(); if (griff.name === 'kugel') schuettle(); }
  deko.lasse(); griff = null; hand.zx = hand.zy = 0; lenker.enabled = !foto.aktiv;
};
addEventListener('pointerup', lasse); addEventListener('pointercancel', lasse);
function bremse() { if (spieler.werk.feder <= 0) return sage('Dreh am Schlüssel'); spieler.werk.gebremst = !spieler.werk.gebremst; }
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $('geschenk').open) return;
  if (foto.aktiv) { if (e.key === 'Escape') zurueck(); return; }
  const k = e.key.toLowerCase();
  if (k === 'a') zieheAuf(); else if (k === 's') schuettle(); else if (k === 'k') kerze(); else if (k === 'f') belichte(); else if (k === 'b') schaue((blick + 1) % 3);
  else if (k === ' ' && e.target === document.body) { e.preventDefault(); bremse(); } else if (LIEDER[k - 1]) lege(k - 1);
});

// ——— Verschenken ———
const ONLINE = location.protocol.startsWith('http'); // als Datei geöffnet gibt es keine Adresse zum Teilen
$('teilen').hidden = !ONLINE;
$('geschenktext').textContent = ONLINE
  ? 'Den Link kannst du überall verschicken, auch per WhatsApp. Die Datei läuft ohne Internet, am besten am Computer.'
  : 'Du bekommst eine Datei zum Verschicken. Sie läuft in jedem aktuellen Browser, aber nicht in der Vorschau von WhatsApp.';
addEventListener('hashchange', () => { graviere(ausLink()); if (widmung) sage(widmung); });
async function teileLink() {
  const url = location.href.split('#')[0] + (widmung ? `#${new URLSearchParams({ fuer: widmung })}` : '');
  if (navigator.share && sparsam) {
    try { await navigator.share({ title: 'Eine Schneekugel für dich', url }); return; }
    catch (f) { if (f.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); sage('Link kopiert'); } catch { prompt('Link zum Kopieren', url); }
}
let gravurUhr;
function graviere(text) { widmung = text.trim(); clearTimeout(gravurUhr); gravurUhr = setTimeout(() => dose.setzeWalze(walzen[wahl], widmung), 160); }
$('schenken').onclick = () => { schaue(3); $('widmungsfeld').value = widmung; $('geschenk').showModal(); };
$('widmungsfeld').oninput = (e) => graviere(e.target.value);
$('widmungsfeld').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('geschenk').close(ONLINE ? 'link' : 'sichern'); } };
export function geschenkSeite(text) {
  const sicher = text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html>\n${ROHSEITE.replace(/<meta name="widmung" content="[^"]*">/, () => `<meta name="widmung" content="${sicher}">`)}`;
}
$('geschenk').onclose = () => {
  schaue(0);
  if ($('geschenk').returnValue === 'link') { teileLink(); return; }
  if ($('geschenk').returnValue !== 'sichern') return;
  if (import.meta.env?.DEV) { sage('Verschenken geht nur aus der fertigen Spieluhr.html'); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([geschenkSeite(widmung)], { type: 'text/html' }));
  a.download = 'Schneekugel.html'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  sage('Die Datei liegt bei deinen Downloads');
};

// ——— Foto ———
function fokus() { // scharf auf das, was in der Bildmitte liegt: Werk oder Dorfplatz
  const p = blick === 2 ? new THREE.Vector3(0, 1.3, 0.4) : new THREE.Vector3(-0.1, KUGEL_Y - 0.5, 0.35);
  return p.sub(kamera.position).dot(kamera.getWorldDirection(new THREE.Vector3()));
}
async function belichte() {
  if (foto.aktiv) return;
  sage('Die Szene wird für das Foto aufgebaut …', 0); await new Promise((r) => setTimeout(r, 120));
  try {
    await foto.oeffne({ polar: dorf.polar, szene, schnee, lampen: dorf.lampen, flamme: zimmer.flamme, kugelGlas, kammerGlas, kerzeAn: zimmer.brennt }, kamera, fokus());
  } catch (f) { console.error(f); sage('Dieses Gerät kann das Foto leider nicht berechnen'); return; }
  $('hinweis').classList.remove('an'); lenker.enabled = false; document.body.classList.add('belichtet'); document.body.classList.remove('still'); $('dunkelkammer').hidden = false;
}
function zurueck() { foto.schliesse(); lenker.enabled = true; document.body.classList.remove('belichtet'); $('dunkelkammer').hidden = true; renderer.setRenderTarget(null); }
$('foto').onclick = belichte; $('zurueck').onclick = zurueck;
$('speichern').onclick = () => {
  foto.zeige();
  leinwand.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'Spieluhr.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png');
};

// ——— Takt ———
setInterval(() => spieler.plane(), 25);
const farbe = new THREE.Color();
let zeit = 0, ruhe = 0, stossZeit = 0;
const sanft = matchMedia('(prefers-reduced-motion: reduce)').matches;

function bewegeHand(dt) {
  if (stoss > 0) { stossZeit += dt; const h = Math.min(1, stossZeit * 6) * Math.max(0, 1 - stossZeit / 1.15); hand.zx = Math.sin(stossZeit * 19) * 0.55 * h; hand.zy = 0.42 * h; if (stossZeit > 1.15) { stoss = stossZeit = 0; hand.zx = hand.zy = 0; } }
  const vx0 = hand.vx, vy0 = hand.vy;
  const n = Math.max(1, Math.ceil(dt / 0.008)), d = dt / n;
  for (let i = 0; i < n; i++) {
    hand.vx += ((hand.zx - hand.x) * 190 - hand.vx * 19) * d; hand.vy += ((hand.zy - hand.y) * 190 - hand.vy * 24) * d;
    hand.x += hand.vx * d; hand.y += hand.vy * d;
    if (hand.y < 0) { hand.y = 0; hand.vy = Math.max(0, hand.vy * -0.15); }
  }
  const ruck = Math.hypot(hand.vx - vx0, hand.vy - vy0);
  if (ruck > 0.06) schnee.ruehre(ruck * 0.15, Math.sign(hand.vx - vx0));
  objekt.position.set(hand.x, hand.y, 0); objekt.rotation.z = -hand.x * 0.2 * Math.min(1, hand.y * 5);
}

function bild(dt) {
  zeit += dt; ruhe += dt;
  const s = spieler.lies();
  if (spieler.klang && spieler.klang.ctx.state !== 'running') s.tempo = 0;
  aufzug += (aufzugSoll - aufzug) * Math.min(1, dt * 5);
  dose.bewege(dt, s.phase, s.tempo > 0, s.gesamt, aufzug - s.gesamt * 2.2);
  let summe = 0; for (const g of glut) summe += g;
  dorf.bewege(s.gesamt, zeit, s.tempo > 0, dt, summe);
  bewegeHand(dt); deko.bewege(dt, objekt); schnee.bewege(Math.min(dt, 1 / 30), s.tempo > 0);
  const k = deko.stuecke[0].koerper; // Kerze geht aus, wenn sie kippt oder fliegt
  if (zimmer.brennt && !deko.stuecke[0].weg && (1 - 2 * (k.quaternion.x ** 2 + k.quaternion.z ** 2) < 0.72 || k.velocity.length() > 11)) kerze();
  if ($('aufraeumen').hidden === deko.unordnung) $('aufraeumen').hidden = !deko.unordnung;
  zimmer.bewege(dt, zeit);
  schnee.punkte.material.uniforms.kerze.value = zimmer.kerzenlicht.intensity / 17;

  const { lampen } = dorf;
  for (let i = 0; i < KAMM.length; i++) {
    glut[i] *= Math.exp(-dt * 2.3);
    const h = 0.75 + 8 * glut[i] ** 1.3; farbe.setRGB(1.35 * h, 0.72 * h, 0.27 * h);
    for (let k = 0; k < 4; k++) lampen.setColorAt(i + k * KAMM.length, farbe);
  }
  lampen.instanceColor.needsUpdate = true;
  dorf.baumlicht.intensity = dorf.baumlicht.userData.grund * (0.8 + 0.6 * Math.min(2, summe));
  $('feder').firstElementChild.style.transform = `scaleX(${spieler.werk.feder / Uhrwerk.MAX})`;

  if (!sanft && !griff && ruhe > 14) { const w = 0.16, a = 0.13 * w * Math.cos((ruhe - 14) * w) * dt; kamera.position.sub(lenker.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).add(lenker.target); }
  fahre(dt);
  if (ruhe > 14 && s.tempo > 0) document.body.classList.add('still');
  lenker.update();
  spiegel.zeichne(kamera);
  regie.render(dt);
}

// Senkt die Auflösung nur, wenn das auch wirklich hilft: Drosselt der Browser selbst, bleibt das Bild scharf.
const probe = { summe: 0, n: 0, vorher: 0, aus: false };
function schone(roh) {
  if (probe.aus) return;
  probe.summe += roh; if (++probe.n < 80) return;
  const mittel = probe.summe / probe.n; probe.summe = probe.n = 0;
  if (probe.vorher && mittel > probe.vorher * 0.88) { pixel = probe.pixel; ecken.enabled = spiegel.an = !sparsam; probe.aus = true; passe(); return; }
  if (mittel < 0.028 || pixel < 0.75) { probe.vorher = 0; return; }
  probe.vorher = mittel; probe.pixel = pixel; pixel *= 0.75; if (pixel < 1) { ecken.enabled = false; spiegel.an = false; } passe();
}

let vorher = 0, bilder = 0;
function lauf(t) {
  requestAnimationFrame(lauf);
  const roh = (t - vorher) / 1000; vorher = t;
  if (foto.aktiv) {
    foto.belichte();
    $('belichtung').textContent = foto.fertig ? 'Fertig belichtet' : `Jeder Lichtstrahl wird verfolgt: ${Math.round((foto.proben / Foto.ZIEL) * 100)} %`;
    return;
  }
  bild(Math.min(roh, 0.1));
  // Auf schwächeren Geräten Auflösung senken statt ruckeln
  if (++bilder > 90 && roh < 0.5) schone(roh);
  if (bilder === 3) { document.body.classList.add('da'); if (widmung) { sage(widmung, 0); setTimeout(() => { if (!spieler.klang) sage('Dreh am Schlüssel', 0); }, 6500); } else sage('Dreh am Schlüssel', 0); }
}
requestAnimationFrame(lauf);
