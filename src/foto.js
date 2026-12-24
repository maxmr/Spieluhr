import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { TexturePass } from 'three/examples/jsm/postprocessing/TexturePass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PhysicalCamera, WebGLPathTracer } from 'three-gpu-pathtracer';

/** Backt Instanzen zu einem gewöhnlichen Netz, denn der Path Tracer kennt nur Dreiecke */
function backe(inst, material = inst.material, wahl = () => true) {
  const m = new THREE.Matrix4(), teile = [];
  for (let i = 0; i < inst.count; i++) { if (!wahl(i)) continue; inst.getMatrixAt(i, m); teile.push(inst.geometry.clone().applyMatrix4(m)); }
  if (!teile.length) return null;
  const n = new THREE.Mesh(mergeGeometries(teile), material); n.matrixAutoUpdate = false; n.matrix.copy(inst.matrixWorld); return n;
}

/** Gleiche Attribute für alle: Ort, Normale, UV, Farbe und ein Index, bereits in Weltkoordinaten */
function sauber(geo, welt) {
  const n = geo.attributes.position.count, g = new THREE.BufferGeometry();
  const kopie = (name, breite, fuell) => {
    const a = geo.attributes[name], z = new Float32Array(n * breite).fill(fuell);
    if (a) for (let i = 0; i < n; i++) for (let k = 0; k < Math.min(breite, a.itemSize); k++) z[i * breite + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(z, breite));
  };
  kopie('position', 3, 0); kopie('normal', 3, 0); kopie('uv', 2, 0); kopie('color', 4, 1);
  const idx = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g.applyMatrix4(welt);
}

/** Dreht eine Fläche auf links: Innenwand des Glases */
function wende(geo) {
  const i = geo.index.array; for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
  const n = geo.attributes.normal; for (let k = 0; k < n.array.length; k++) n.array[k] *= -1;
  return geo;
}

function leuchte(farbe) { return new THREE.MeshStandardMaterial({ color: 0x000000, emissive: farbe, emissiveIntensity: 1, roughness: 1 }); }

/** Standbild der lebenden Szene, mit echtem Glas statt Shader-Tricks */
function standbild({ renderer, polar, szene, schnee, lampen, flamme, kugelGlas, kammerGlas, kerzeAn }) {
  const s = new THREE.Scene();
  s.environment = szene.environment; s.environmentIntensity = szene.environmentIntensity;
  s.background = new THREE.Color(0x060404);
  szene.updateMatrixWorld(true);
  const lege = (geo, mat, welt) => { const n = new THREE.Mesh(geo, mat); n.matrixAutoUpdate = false; n.matrix.copy(welt); s.add(n); return n; };

  szene.traverseVisible((o) => {
    if (o.isLight) {
      const l = o.clone(false); l.position.setFromMatrixPosition(o.matrixWorld); l.castShadow = false;
      if (l.target) { l.target = new THREE.Object3D(); l.target.position.setFromMatrixPosition(o.target.matrixWorld); s.add(l.target); }
      if (l.isPointLight) l.distance = 0;
      if (l.intensity > 0) s.add(l);
      return;
    }
    if (!o.isMesh || o.material.isShaderMaterial || o === lampen) return;
    if (o.isInstancedMesh) { const n = backe(o); if (n) s.add(n); return; }
    lege(o.geometry, o.userData.fotoMaterial ?? o.material, o.matrixWorld);
  });

  // Christbaumlämpchen nach Helligkeit gruppiert
  const f = new THREE.Color(), stufen = new Map();
  for (let i = 0; i < lampen.count; i++) { lampen.getColorAt(i, f); const k = Math.min(5, Math.round(f.r / 2)); if (!stufen.has(k)) stufen.set(k, { farbe: f.clone().multiplyScalar(1.6), set: new Set() }); stufen.get(k).set.add(i); }
  for (const { farbe, set } of stufen.values()) s.add(backe(lampen, leuchte(farbe), (i) => set.has(i)));

  if (kerzeAn) {
    const g = flamme.geometry.clone(); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.03 * (p.getY(i) / 0.5) ** 2);
    lege(g, leuchte(new THREE.Color(11, 5.2, 1.5)), flamme.matrixWorld);
  }

  const nord = polar.fuerFoto(renderer);
  if (nord) lege(polar.geo, nord, polar.netz.matrixWorld);

  // Jede Flocke als kleiner Körper
  const grund = new THREE.IcosahedronGeometry(1, 0), N = schnee.n, z = grund.attributes.position.count;
  const pos = new Float32Array(N * z * 3), nor = new Float32Array(N * z * 3);
  const q = new THREE.Vector3();
  for (let i = 0; i < N; i++) for (let k = 0; k < z; k++) {
    q.fromBufferAttribute(grund.attributes.position, k); const o = (i * z + k) * 3;
    nor.set([q.x, q.y, q.z], o); q.multiplyScalar(schnee.groesse[i] * 0.34 * schnee.sicht[i]);
    pos.set([q.x + schnee.pos[i * 3], q.y + schnee.pos[i * 3 + 1], q.z + schnee.pos[i * 3 + 2]], o);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  lege(sg, new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.6 }), schnee.punkte.matrixWorld);

  const klar = (o = {}) => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, metalness: 0, transmission: 1, ior: 1.5, ...o });
  const kugel = new THREE.SphereGeometry(1, 128, 96);
  lege(kugel.clone().scale(2, 2, 2), klar(), kugelGlas.matrixWorld);
  lege(wende(kugel.clone().scale(1.955, 1.955, 1.955)), klar(), kugelGlas.matrixWorld); // nach innen gewendet: Luft im Glas
  const kammer = klar({ ior: 1.3 }); kammer.thinFilm = true; kammer.side = THREE.DoubleSide;
  lege(kammerGlas.geometry, kammer, kammerGlas.matrixWorld);
  s.updateMatrixWorld(true);

  // Je Material ein einziges Netz
  const jeMat = new Map();
  for (const o of [...s.children]) if (o.isMesh) { s.remove(o); if (!jeMat.has(o.material)) jeMat.set(o.material, []); jeMat.get(o.material).push(sauber(o.geometry, o.matrixWorld)); }
  for (const [mat, liste] of jeMat) s.add(new THREE.Mesh(mergeGeometries(liste), mat));
  s.updateMatrixWorld(true);
  return s;
}

/** Entwickler: begrenzt Glühpunkte und glättet Korn, das nicht zu einer Kante gehört. Wirkt mit jeder Probe schwächer. */
const ENTWICKLER = {
  uniforms: { tDiffuse: { value: null }, punkt: { value: new THREE.Vector2() }, schwelle: { value: 0.1 } },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 punkt; uniform float schwelle; varying vec2 u;
    vec3 hol(vec2 p){ vec3 c=clamp(texture2D(tDiffuse,p).rgb,0.,14.); return sqrt(c); }
    void main(){ vec3 m=hol(u);
      // Vergleichswert aus der direkten Umgebung, damit einzelne Rauschpunkte sich nicht selbst schützen
      vec3 k=(m*2.+hol(u+vec2(punkt.x,0.))+hol(u-vec2(punkt.x,0.))+hol(u+vec2(0.,punkt.y))+hol(u-vec2(0.,punkt.y)))/6.;
      vec3 s=vec3(0.); float g=0.; float t=schwelle*(.35+length(k));
      for(int i=0;i<56;i++){ float r=sqrt(float(i)+.5)*.62, a=float(i)*2.399963;
        vec3 c=hol(u+vec2(cos(a),sin(a))*r*punkt); vec3 d=(c-k)/t; float w=exp(-dot(d,d))*exp(-r*r*.055); s+=c*w; g+=w; }
      vec3 e=g>.001?s/g:k; gl_FragColor=vec4(e*e,1.); }`,
};

export class Foto {
  static ZIEL = 1000;

  constructor(renderer) { this.renderer = renderer; this.aktiv = false; this.pt = null; }

  async oeffne(quelle, kamera, fokus) {
    if (!this.pt) {
      this.pt = new WebGLPathTracer(this.renderer);
      Object.assign(this.pt, { bounces: 9, transmissiveBounces: 12, filterGlossyFactor: 0.6, renderToCanvas: false, renderDelay: 0, minSamples: 1, rasterizeScene: false });
      this.pt.tiles.set(2, 2); this.pt.textureSize.set(2048, 2048);
    }
    this.szene = standbild({ ...quelle, renderer: this.renderer });
    const k = new PhysicalCamera(kamera.fov, kamera.aspect, kamera.near, kamera.far);
    k.position.copy(kamera.position); k.quaternion.copy(kamera.quaternion);
    k.focusDistance = fokus; k.fStop = 0.75 * Math.max(1, (13 / fokus) ** 1.3); k.apertureBlades = 0; k.updateProjectionMatrix(); k.updateMatrixWorld();
    this.pt.setScene(this.szene, k);
    if (!this.regie) {
      this.regie = new EffectComposer(this.renderer);
      this.quelle = new TexturePass(null);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.55, 1.4);
      this.entwickler = new ShaderPass(ENTWICKLER);
      for (const p of [this.quelle, this.entwickler, this.bloom]) this.regie.addPass(p); this.regie.addPass(new OutputPass());
    }
    this.passe(); this.aktiv = true;
  }

  passe() { const g = this.renderer.getSize(new THREE.Vector2()); this.regie?.setPixelRatio(this.renderer.getPixelRatio()); this.regie?.setSize(g.x, g.y); }

  get proben() { return Math.floor(this.pt?.samples ?? 0); }
  get fertig() { return this.proben >= Foto.ZIEL; }

  belichte() {
    if (!this.fertig) this.pt.renderSample();
    if (this.proben < 1) return false;
    this.zeige(); return true;
  }

  zeige() {
    const { uniforms } = this.entwickler;
    uniforms.punkt.value.set(1 / this.pt.target.width, 1 / this.pt.target.height);
    uniforms.schwelle.value = 0.055 + 0.9 / Math.sqrt(this.proben + 4);
    this.quelle.map = this.pt.target.texture; this.regie.render();
  }

  schliesse() {
    this.aktiv = false;
    this.szene?.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    this.szene = null;
  }
}
