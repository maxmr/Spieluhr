import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { zufall } from './hilfen.js';

const TISCH = 1, DOSE = 2, DING = 4, ZWEIG = 8;
const TISCHRAND = 13.2, SCHWERE = 24, BRUCH = 9.5, SCHERBEN = 90;

/**
 * Lässt die Dekoration greifen, werfen, rollen und (Glaskugeln) zerbrechen.
 * stuecke: [{ name, art, gruppe, formen, masse, kratz }], jede Gruppe hat ihren Ursprung im Schwerpunkt.
 */
export class Deko {
  constructor(stuecke, szene, melde) {
    this.melde = melde; this.griff = null; this.rest = 0; this.offen = []; this.unordnung = false; this.stumm = true;
    const w = this.welt = new CANNON.World({ gravity: new CANNON.Vec3(0, -SCHWERE, 0), allowSleep: true });
    w.broadphase = new CANNON.SAPBroadphase(w); w.solver.iterations = 14;
    w.defaultContactMaterial.friction = 0.42; w.defaultContactMaterial.restitution = 0.22;

    const tisch = new CANNON.Body({ mass: 0, collisionFilterGroup: TISCH });
    tisch.addShape(new CANNON.Cylinder(13.5, 13.5, 2, 48), new CANNON.Vec3(0, -1, 0)); w.addBody(tisch);

    // Die Spieluhr schiebt die Deko beiseite, wenn man sie anhebt und absetzt
    const d = this.dose = new CANNON.Body({ type: CANNON.Body.KINEMATIC, collisionFilterGroup: DOSE });
    const zyl = (r, y0, y1) => d.addShape(new CANNON.Cylinder(r, r, y1 - y0, 28), new CANNON.Vec3(0, (y0 + y1) / 2, 0));
    zyl(2.1, 0, 0.62); zyl(1.84, 0.62, 1.95); zyl(1.97, 1.95, 2.75);
    d.addShape(new CANNON.Sphere(2.01), new CANNON.Vec3(0, 3.9, 0));
    d.addShape(new CANNON.Sphere(0.34), new CANNON.Vec3(2.55, 1.31, -0.12));
    w.addBody(d);

    this.stuecke = stuecke.map((s) => {
      const k = new CANNON.Body({
        mass: s.masse, linearDamping: 0.06, angularDamping: s.art === 'glas' ? 0.32 : 0.42, sleepSpeedLimit: 0.16, sleepTimeLimit: 0.5,
        collisionFilterGroup: s.art === 'zweig' ? ZWEIG : DING, collisionFilterMask: s.art === 'zweig' ? TISCH | DOSE : TISCH | DOSE | DING,
      });
      for (const [f, ...p] of s.formen) {
        const form = f === 'kugel' ? new CANNON.Sphere(p[0]) : f === 'zylinder' ? new CANNON.Cylinder(p[0], p[1], p[2], 20) : new CANNON.Box(new CANNON.Vec3(p[0] / 2, p[1] / 2, p[2] / 2));
        k.addShape(form, new CANNON.Vec3(...(p[3] ?? (f === 'kugel' ? p[1] : null) ?? [0, 0, 0])));
      }
      k.position.copy(s.gruppe.position); k.quaternion.copy(s.gruppe.quaternion);
      const e = { ...s, koerper: k, kaputt: false };
      k.addEventListener('collide', (c) => {
        const v = Math.abs(c.contact.getImpactVelocityAlongNormal());
        if (!this.stumm && v > 0.9) this.offen.push([e, v]);
      });
      w.addBody(k);
      // Greiffläche: einfacher und großzügiger als das echte Netz
      const box = new THREE.Box3().setFromObject(s.gruppe).getSize(new THREE.Vector3());
      const g = s.greif === 'quader' ? new THREE.BoxGeometry(...s.formen[0].slice(1, 4)) : new THREE.SphereGeometry(s.greif ?? Math.max(box.x, box.z) / 2, 14, 10);
      e.flaeche = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); e.flaeche.visible = false; e.flaeche.userData.stueck = e;
      s.gruppe.add(e.flaeche);
      return e;
    });

    for (let i = 0; i < 300; i++) w.step(1 / 120); // sich setzen lassen
    for (const s of this.stuecke) { s.heim = { p: s.koerper.position.clone(), q: s.koerper.quaternion.clone() }; s.koerper.velocity.setZero(); s.koerper.angularVelocity.setZero(); this.uebertrage(s); }
    this.stumm = false;

    // Vorrat an Scherben: gewölbte Splitter mit eigener, einfacher Physik
    const g = new THREE.SphereGeometry(1, 5, 4, 0, 0.62, 1.1, 0.62).translate(0, 0, 0); g.computeBoundingBox();
    const m = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-m.x, -m.y, -m.z);
    this.scherben = []; this.rnd = zufall(99);
    this.netze = this.stuecke.filter((s) => s.art === 'glas').map((s) => {
      const mat = s.glas.clone(); mat.side = THREE.DoubleSide;
      const n = new THREE.InstancedMesh(g, mat, SCHERBEN); n.count = 0; n.castShadow = n.receiveShadow = true; n.frustumCulled = false; n.visible = false;
      szene.add(n); s.netz = n; return n;
    });
  }

  uebertrage(s) { s.gruppe.position.copy(s.koerper.position); s.gruppe.quaternion.copy(s.koerper.quaternion); }

  get flaechen() { return this.stuecke.filter((s) => !s.kaputt).map((s) => s.flaeche); }

  // ——— Greifen: nach oben ziehen hebt an, nach unten ziehen holt heran ———
  greife(stueck, punkt, kamera) {
    const k = stueck.koerper; k.wakeUp();
    const n = kamera.getWorldDirection(new THREE.Vector3()); n.y = 0; n.normalize();
    this.griff = { stueck, ebene: new THREE.Plane().setFromNormalAndCoplanarPoint(n, punkt), versatz: new THREE.Vector3().copy(k.position).sub(punkt), ziel: new THREE.Vector3().copy(k.position), boden: Math.min(k.position.y, stueck.hoehe ?? 0.5) };
  }

  ziehe(strahl) {
    if (!this.griff) return;
    const { ebene, versatz, ziel, boden } = this.griff, p = new THREE.Vector3();
    const t = strahl.intersectPlane(ebene, p);
    const tief = boden - versatz.y;
    if (!t || p.y < tief) { if (!strahl.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -tief), p)) return; }
    ziel.copy(p).add(versatz); ziel.y = Math.min(9, Math.max(boden, ziel.y));
    const r = Math.hypot(ziel.x, ziel.z); if (r > 12.5) { ziel.x *= 12.5 / r; ziel.z *= 12.5 / r; }
    this.unordnung = true;
  }

  lasse() { this.griff = null; }

  tippe(stueck) { const k = stueck.koerper; k.wakeUp(); k.velocity.y += 3.2; k.angularVelocity.set((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5); this.unordnung = true; }

  zerbrich(s) {
    const { rnd } = this, k = s.koerper, r = s.formen[0][1];
    s.kaputt = true; s.gruppe.visible = false; this.welt.removeBody(k); this.unordnung = true;
    if (this.griff?.stueck === s) this.griff = null;
    s.netz.visible = true; s.netz.count = SCHERBEN;
    for (let i = 0; i < SCHERBEN; i++) {
      const a = i * 2.399963, y = 1 - (2 * (i + 0.5)) / SCHERBEN, q = Math.sqrt(1 - y * y), n = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
      this.scherben.push({
        s, i, gr: r * (0.25 + 0.55 * rnd()), ruht: false,
        p: new THREE.Vector3().copy(k.position).addScaledVector(n, r * 0.9),
        v: new THREE.Vector3(k.velocity.x * 0.25, 1.2 + rnd() * 3.6, k.velocity.z * 0.25).addScaledVector(n, 1.4 + rnd() * 3.4),
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
        w: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(22),
      });
    }
    this.melde('bruch', 1, s);
  }

  /** Alles gleitet an seinen Platz zurück, Zerbrochenes ist wieder heil */
  raeumeAuf() {
    this.griff = null; this.unordnung = false; this.scherben = [];
    for (const s of this.stuecke) {
      const k = s.koerper;
      if (s.netz) { s.netz.count = 0; s.netz.visible = false; }
      if (s.kaputt) { s.kaputt = false; s.gruppe.visible = true; k.position.copy(s.heim.p); k.quaternion.copy(s.heim.q); this.welt.addBody(k); s.waechst = 0; }
      k.type = CANNON.Body.KINEMATIC; k.velocity.setZero(); k.angularVelocity.setZero(); k.collisionResponse = false;
      s.weg = { t: 0, p: k.position.clone(), q: k.quaternion.clone() };
    }
  }

  bewege(dt, objekt) {
    if (dt <= 0) return;
    const { welt, dose, griff } = this;
    dose.velocity.set((objekt.position.x - dose.position.x) / dt, (objekt.position.y - dose.position.y) / dt, 0);
    dose.quaternion.copy(objekt.quaternion);
    if (dose.velocity.lengthSquared() > 0.01) for (const s of this.stuecke) if (Math.hypot(s.koerper.position.x, s.koerper.position.z) < 4.4) s.koerper.wakeUp();

    for (const s of this.stuecke) if (s.weg) {
      s.weg.t = Math.min(1, s.weg.t + dt / 0.9); const u = s.weg.t * s.weg.t * (3 - 2 * s.weg.t), k = s.koerper;
      s.weg.p.lerp(s.heim.p, u, k.position); k.position.y += Math.sin(u * Math.PI) * Math.min(1.2, 0.35 * s.weg.p.distanceTo(s.heim.p)); s.weg.q.slerp(s.heim.q, u, k.quaternion);
      if (s.weg.t >= 1) { k.type = CANNON.Body.DYNAMIC; k.collisionResponse = true; k.updateMassProperties(); k.velocity.setZero(); k.angularVelocity.setZero(); s.weg = null; }
    }

    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) {
      if (this.griff) {
        const { stueck, ziel } = this.griff, k = stueck.koerper; k.wakeUp();
        k.velocity.set((ziel.x - k.position.x) * 13, (ziel.y - k.position.y) * 13, (ziel.z - k.position.z) * 13);
        const v = k.velocity.length(); if (v > 15) k.velocity.scale(15 / v, k.velocity);
        k.angularVelocity.scale(0.94, k.angularVelocity);
        if (stueck.aufrecht) { // Die Kerze trägt man gerade
          const o = k.quaternion.vmult(new CANNON.Vec3(0, 1, 0)); k.angularVelocity.x += o.z * -2.6; k.angularVelocity.z += o.x * 2.6;
          k.angularVelocity.scale(0.86, k.angularVelocity);
        }
      }
      welt.step(h);
    }

    const laut = this.offen.splice(0);
    for (const [s, v] of laut) {
      if (s.kaputt) continue;
      if (s.art === 'glas' && v > BRUCH) this.zerbrich(s); else this.melde(s.art, Math.min(1, v / 9), s);
    }
    for (const s of this.stuecke) {
      const k = s.koerper;
      if (!s.kaputt && !s.weg && k.position.y < -9) { k.position.set(s.heim.p.x, 5, s.heim.p.z + 0.4); k.velocity.set(0, 0, 0); } // vom Tisch gefallen
      if (s.waechst !== undefined) { s.waechst = Math.min(1, s.waechst + dt * 1.6); s.gruppe.scale.setScalar(Math.max(0.01, 1 - (1 - s.waechst) ** 3)); if (s.waechst === 1) delete s.waechst; }
      if (!s.kaputt) this.uebertrage(s);
    }
    if (this.scherben.length) this.splittere(dt);
    void griff;
  }

  splittere(dt) {
    const m = new THREE.Matrix4(), dq = new THREE.Quaternion(), e = new THREE.Vector3();
    for (const c of this.scherben) {
      if (!c.ruht) {
        c.v.y -= SCHWERE * dt; c.p.addScaledVector(c.v, dt);
        const w = c.w.length(); if (w > 0.01) c.q.premultiply(dq.setFromAxisAngle(e.copy(c.w).divideScalar(w), w * dt));
        const r = Math.hypot(c.p.x, c.p.z);
        if (r < 2.16 && c.p.y < 3) { c.p.x *= 2.16 / r; c.p.z *= 2.16 / r; c.v.x *= -0.3; c.v.z *= -0.3; }
        if (c.p.y < 0.012 && r < TISCHRAND) {
          c.p.y = 0.012; c.v.y *= -0.28; c.v.x *= 0.62; c.v.z *= 0.62; c.w.multiplyScalar(0.5);
          if (c.v.length() < 0.7) { // legt sich flach auf den Bauch
            c.ruht = true; const n = new THREE.Vector3(1, 0, 0.3).normalize().applyQuaternion(c.q);
            c.q.premultiply(dq.setFromUnitVectors(n, new THREE.Vector3(0, n.y < 0 ? -1 : 1, 0)));
          }
        }
      }
      m.compose(c.p, c.q, e.setScalar(c.gr)); c.s.netz.setMatrixAt(c.i, m); c.s.netz.instanceMatrix.needsUpdate = true;
    }
  }
}
