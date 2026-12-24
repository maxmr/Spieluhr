import * as THREE from 'three';
import { zufall } from './hilfen.js';
import { R_INNEN } from './dorf.js';

const RASTER = 224;

/** Rendert das Dorf einmal senkrecht von oben und liest ab, wo Schnee liegen bleibt: Boden, Dächer, Zweige. */
export function hoehenkarte(renderer, dorf) {
  const R = R_INNEN;
  const kamera = new THREE.OrthographicCamera(-R, R, R, -R, 0.1, 10);
  kamera.position.set(0, 5, 0); kamera.up.set(0, 0, -1); kamera.lookAt(0, 0, 0);
  const ziel = new THREE.WebGLRenderTarget(RASTER, RASTER, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `varying float h; void main(){ vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
      p=instanceMatrix*p;
      #endif
      p=modelMatrix*p; h=p.y; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: 'varying float h; void main(){ gl_FragColor=vec4(h,0.,0.,1.); }',
  });
  const szene = new THREE.Scene(); szene.overrideMaterial = mat;
  const eltern = dorf.parent; szene.add(dorf); szene.updateMatrixWorld(true);
  const farbe = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(ziel); renderer.clear(); renderer.render(szene, kamera);
  const roh = new Float32Array(RASTER * RASTER * 4);
  renderer.readRenderTargetPixels(ziel, 0, 0, RASTER, RASTER, roh);
  renderer.setRenderTarget(null); renderer.setClearColor(farbe, alpha);
  eltern?.add(dorf);
  const h = new Float32Array(RASTER * RASTER);
  for (let i = 0; i < h.length; i++) h[i] = roh[i * 4 + 3] > 0.5 ? roh[i * 4] : -9;
  ziel.dispose(); mat.dispose();
  // Bildzeile 0 liegt unten im Bild, also bei +z
  return (x, z) => {
    const i = Math.floor(((x / R) * 0.5 + 0.5) * RASTER), j = Math.floor(((-z / R) * 0.5 + 0.5) * RASTER);
    return i < 0 || j < 0 || i >= RASTER || j >= RASTER ? -9 : h[j * RASTER + i];
  };
}

export class Schnee {
  constructor(anzahl, hoehe, lichter) {
    this.n = anzahl; this.hoehe = hoehe;
    this.pos = new Float32Array(anzahl * 3); this.v = new Float32Array(anzahl * 3);
    this.groesse = new Float32Array(anzahl); this.sicht = new Float32Array(anzahl);
    this.fall = new Float32Array(anzahl); this.ruht = new Uint8Array(anzahl);
    this.aufruhr = 0; this.drall = 0; this.zeit = 0; this.rnd = zufall(2412);
    const { rnd } = this;
    for (let i = 0; i < anzahl; i++) {
      this.groesse[i] = 0.008 + rnd() ** 3 * 0.015;
      this.fall[i] = 0.12 + this.groesse[i] * 5 + rnd() * 0.05;
      this.sicht[i] = 1;
      if (i % 3) this.streue(i); else this.lege(i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('groesse', new THREE.BufferAttribute(this.groesse, 1));
    g.setAttribute('sicht', new THREE.BufferAttribute(this.sicht, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    this.lichter = lichter;
    this.punkte = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        massstab: { value: 800 }, warm: { value: 1 }, kerze: { value: 1 },
        lp: { value: lichter.map((l) => l.position) }, ls: { value: lichter.map((l) => l.userData.grund) },
      },
      vertexShader: `attribute float groesse, sicht; uniform float massstab, warm, kerze; uniform vec3 lp[${lichter.length}]; uniform float ls[${lichter.length}];
        varying vec3 farbe; varying float a;
        void main(){ vec4 v=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v;
          float px=groesse*massstab/-v.z; gl_PointSize=max(px,1.6); a=sicht*min(1.,px/1.6);
          vec3 c=vec3(.30,.37,.52)*(.75+.35*position.y/1.9);
          c+=vec3(1.,.6,.3)*kerze*.34*smoothstep(1.6,-1.9,position.x);
          for(int i=0;i<${lichter.length};i++){ vec3 d=position-lp[i]; c+=vec3(1.,.62,.3)*ls[i]*warm*1.1/(dot(d,d)+.05); }
          farbe=c; }`,
      fragmentShader: `varying vec3 farbe; varying float a; void main(){ float r=length(gl_PointCoord-.5)*2.; float m=smoothstep(1.,.35,r); if(m*a<.02) discard; gl_FragColor=vec4(farbe,m*a*.92); }`,
    }));
    this.punkte.frustumCulled = false; this.punkte.renderOrder = 5;
  }

  streue(i, oben = false) {
    const { rnd, pos } = this; let x, y, z, k = 0;
    do {
      x = (rnd() * 2 - 1) * R_INNEN; z = (rnd() * 2 - 1) * R_INNEN;
      y = oben ? 0.9 + rnd() * 0.95 : -0.8 + rnd() * 2.7;
    } while (k++ < 60 && (x * x + y * y + z * z > 3.5 || y < this.hoehe(x, z) + 0.02));
    pos.set([x, y, z], i * 3); this.ruht[i] = 0;
  }

  lege(i) { // startet als bereits gefallene Flocke
    this.streue(i); const o = i * 3; const h = this.hoehe(this.pos[o], this.pos[o + 2]);
    if (h > -5) { this.pos[o + 1] = h + 0.004; this.ruht[i] = 1; }
  }

  /** Bewegung des Glases überträgt sich träge auf das Wasser */
  ruehre(kraft, richtung) {
    this.aufruhr = Math.min(2.6, this.aufruhr + kraft);
    this.drall = Math.max(-3, Math.min(3, this.drall + kraft * richtung * 1.4));
  }

  bewege(dt, rieselt) {
    this.zeit += dt; const { pos, v, zeit: t, n, rnd } = this;
    this.aufruhr *= Math.exp(-dt / 1.9); this.drall *= Math.exp(-dt / 3.2);
    const E = this.aufruhr, D = this.drall, zug = 1 - Math.exp(-dt * 3.4), R2 = (R_INNEN - 0.02) ** 2;
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      if (this.sicht[i] < 1) this.sicht[i] = Math.min(1, this.sicht[i] + dt * 1.4);
      if (this.ruht[i]) {
        if (E > 0.22 && rnd() < E * dt * 5) { this.ruht[i] = 0; v[o] = (rnd() - 0.5) * E; v[o + 1] = rnd() * E * 1.7; v[o + 2] = (rnd() - 0.5) * E; }
        else if (rieselt && rnd() < dt * 0.032) { this.streue(i, true); this.sicht[i] = 0; v[o] = v[o + 1] = v[o + 2] = 0; }
        else continue;
      }
      const x = pos[o], y = pos[o + 1], z = pos[o + 2];
      const w = 0.045 + E * 0.95, q = i * 0.37;
      const fx = -z * D * 0.55 + w * Math.sin(y * 2.7 + t * 1.1 + q * 0.02) * Math.cos(z * 2.1 - t * 0.7) + 0.02 * Math.sin(t * 1.7 + q);
      const fz = x * D * 0.55 + w * Math.sin(x * 2.5 - t * 0.9) * Math.cos(y * 2.3 + t * 0.8 + q * 0.02) + 0.02 * Math.cos(t * 1.5 + q);
      const fy = -this.fall[i] + E * 0.95 * Math.sin(x * 2.2 + t * 1.3) * Math.cos(z * 2.4 + t);
      v[o] += (fx - v[o]) * zug; v[o + 1] += (fy - v[o + 1]) * zug; v[o + 2] += (fz - v[o + 2]) * zug;
      let a = x + v[o] * dt, b = y + v[o + 1] * dt, c = z + v[o + 2] * dt;
      const r2 = a * a + b * b + c * c;
      if (r2 > R2) { const k = Math.sqrt(R2 / r2); a *= k; b *= k; c *= k; }
      const h = this.hoehe(a, c);
      if (b < h) {
        if (y >= h - 0.06 || h - b < 0.1) { b = h + 0.004; if (E < 0.5) this.ruht[i] = 1; else v[o + 1] = Math.abs(v[o + 1]) * 0.6; }
        else { a = x; c = z; v[o] *= -0.4; v[o + 2] *= -0.4; b = Math.max(b, -1); if (b < this.hoehe(a, c)) { b = this.hoehe(a, c) + 0.004; if (E < 0.5) this.ruht[i] = 1; } } // Hauswand
      }
      pos[o] = a; pos[o + 1] = b; pos[o + 2] = c;
    }
    this.punkte.geometry.attributes.position.needsUpdate = true;
    this.punkte.geometry.attributes.sicht.needsUpdate = true;
  }
}
