import * as THREE from 'three';
import { Sammler, zufall } from './hilfen.js';

// ——— Polarlicht unter der Glaskuppel ———
const NORDLICHT = `
  float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
  vec3 nordlicht(vec2 u, float t){ // u.x rundum 0..1, u.y Höhe 0..1
    vec3 c=vec3(0.);
    for(int k=0;k<3;k++){ float fk=float(k);
      float x=u.x*(9.+fk*3.)+fk*7.3;
      float fuss=.12+.13*fk+.16*n1(vec2(x*.42+t*.06,fk*3.+t*.035))+.05*sin(x*1.3+t*.23);
      float d=u.y-fuss;
      float strahl=.35+.65*n1(vec2(x*5.5+n1(vec2(x*1.4,t*.12))*3.,t*.3+fk));
      strahl*=.6+.4*n1(vec2(x*17.,t*.55));
      float band=smoothstep(.0,.035,d)*exp(-d*(5.2-1.6*strahl));
      float da=smoothstep(.28,.72,n1(vec2(x*.55-t*.05,fk*5.+t*.04)));
      vec3 f=mix(vec3(.10,1.,.48),vec3(.16,.52,1.),smoothstep(.04,.3,d)); f=mix(f,vec3(.72,.2,.95),smoothstep(.2,.52,d));
      c+=f*band*strahl*da*(1.-.22*fk);
    }
    return c*smoothstep(1.,.72,u.y);
  }`;

export class Polarlicht {
  constructor(radius) {
    const V = 0.6; // Ausschnitt der Kuppel vom Scheitel abwärts, hinten am kräftigsten
    this.geo = new THREE.SphereGeometry(radius, 96, 40, 0, Math.PI * 2, 0.12, Math.PI * V - 0.12);
    this.u = { zeit: { value: 0 }, kraft: { value: 0 } };
    this.netz = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float zeit, kraft; varying vec2 u; ${NORDLICHT} void main(){ gl_FragColor=vec4(nordlicht(u,zeit)*kraft,1.); }`,
    }));
    this.netz.renderOrder = 2;
    this.licht = new THREE.PointLight(0x4dffb0, 0, 4, 1.6); this.licht.position.set(-0.3, 1.35, -0.5);
  }

  bewege(dt, zeit, laeuft, puls) {
    const k = this.u.kraft; k.value += ((laeuft ? 0.5 + 0.12 * Math.min(1.5, puls) : 0) - k.value) * Math.min(1, dt * (laeuft ? 0.35 : 0.5));
    this.u.zeit.value = zeit; this.netz.visible = k.value > 0.004; this.licht.intensity = k.value * 0.85;
  }

  /** Für den Path Tracer als Bildtextur mit Deckkraft */
  fuerFoto(renderer) {
    if (!this.netz.visible) return null;
    const ziel = this.ziel ??= new THREE.WebGLRenderTarget(1024, 512, { colorSpace: THREE.NoColorSpace });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `uniform float zeit, kraft; varying vec2 u; ${NORDLICHT} void main(){ vec3 c=nordlicht(u,zeit)*kraft; float a=clamp(max(c.r,max(c.g,c.b)),0.,1.); gl_FragColor=vec4(c/max(a,.001),a); }`,
      blending: THREE.NoBlending,
    }));
    q.frustumCulled = false;
    renderer.setRenderTarget(ziel); renderer.render(q, new THREE.Camera()); 
    const roh = new Uint8Array(1024 * 512 * 4); renderer.readRenderTargetPixels(ziel, 0, 0, 1024, 512, roh); renderer.setRenderTarget(null);
    const t = new THREE.DataTexture(roh, 1024, 512); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color: 0x000000, map: t, emissive: 0xffffff, emissiveMap: t, transparent: true, side: THREE.DoubleSide, roughness: 1 });
  }
}

// ——— Kaminrauch ———
export function rauch(kamine) {
  const N = 22, n = kamine.length * N, ort = new Float32Array(n * 3), info = new Float32Array(n * 2);
  kamine.forEach((k, i) => { for (let j = 0; j < N; j++) { ort.set([k.x, k.y, k.z], (i * N + j) * 3); info.set([j / N, i * 3.7 + j * 0.31], (i * N + j) * 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(ort, 3)); g.setAttribute('info', new THREE.BufferAttribute(info, 2));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.5);
  const p = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { zeit: { value: 0 }, massstab: { value: 800 } },
    vertexShader: `attribute vec2 info; uniform float zeit, massstab; varying float a, w;
      void main(){ float t=fract(info.x+zeit*.055); vec3 p=position; p.y+=t*.62;
        p.x+=t*(.10+.05*sin(info.y+zeit*.3))+.028*t*sin(info.y*5.+t*9.); p.z+=.035*t*cos(info.y*4.+t*7.);
        vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=(.035+.17*t)*massstab/-v.z;
        a=smoothstep(0.,.08,t)*pow(1.-t,1.6)*.16; w=1.-t; }`,
    fragmentShader: 'varying float a, w; void main(){ float r=length(gl_PointCoord-.5)*2.; float m=exp(-r*r*3.2)*smoothstep(1.,.6,r); gl_FragColor=vec4(mix(vec3(.42,.47,.58),vec3(.75,.6,.46),w*w),m*a); }',
  }));
  p.renderOrder = 4;
  return p;
}

// ——— Weihnachtsschlitten ———
function rentier(s, vorn) {
  const fell = 0x8a5a36, hell = 0xcfae86, horn = 0xd8c39a;
  s.ort({ y: 0.06, rz: Math.PI / 2 - 0.08 }, () => s.form('putz', new THREE.CapsuleGeometry(0.0165, 0.038, 6, 12), fell));
  s.ort({ x: 0.034, y: 0.082, rz: -0.55 }, () => s.form('putz', new THREE.CapsuleGeometry(0.0085, 0.026, 5, 10), fell));
  s.ort({ x: 0.052, y: 0.102, rz: Math.PI / 2 - 0.25 }, () => s.form('putz', new THREE.CapsuleGeometry(0.0085, 0.014, 5, 10), hell));
  s.ort({ x: 0.066, y: 0.1 }, () => s.form(vorn ? 'licht' : 'lack', new THREE.SphereGeometry(vorn ? 0.0062 : 0.0042, 10, 8), vorn ? 0xff1a08 : 0x140c08));
  s.ort({ x: -0.037, y: 0.068 }, () => s.form('schnee', new THREE.SphereGeometry(0.0065, 8, 6), 0xf4ece0));
  s.ort({ x: 0.024, y: 0.063, rz: Math.PI / 2 }, () => s.form('lack', new THREE.TorusGeometry(0.0172, 0.0024, 6, 18).rotateX(Math.PI / 2), 0xb3202c));
  for (const z of [-1, 1]) {
    // Galopp: Vorderläufe nach vorn, Hinterläufe nach hinten
    for (const [x, w] of [[0.02, 0.95], [-0.026, -0.95]]) s.ort({ x: x + Math.sign(w) * 0.014, y: 0.04, z: z * 0.0095, rz: w + z * 0.14 }, () => s.form('putz', new THREE.CylinderGeometry(0.0042, 0.0028, 0.046, 6), fell));
    for (const [x, y, rz, l] of [[0.044, 0.124, 0.35, 0.036], [0.034, 0.139, 1.0, 0.018], [0.045, 0.142, -0.4, 0.016]]) s.ort({ x, y, z: z * 0.009, rx: z * 0.55, rz }, () => s.form('holz', new THREE.CylinderGeometry(0.0013, 0.0021, l, 5), horn));
    s.ort({ x: 0.046, y: 0.111, z: z * 0.01, rx: z * 1.1 }, () => s.form('putz', new THREE.ConeGeometry(0.004, 0.013, 6), fell));
  }
}

export function baueSchlitten(mats) {
  const g = new THREE.Group(), R = 1.14, H = 1.0;
  const wagen = (abstand, bau) => { const s = new Sammler(mats); bau(s); const k = s.fertig(); k.userData.abstand = abstand; g.add(k); return k; };
  const teile = [
    ...[0.40, 0.27].map((a, i) => wagen(a, (s) => { for (const z of [-0.028, 0.028]) s.ort({ z }, () => rentier(s, i === 0 && z < 0)); for (const z of [-0.0115, 0.0115]) s.kasten('holz', [0.15, 0.0015, 0.0015], [-0.055, 0.068, z * 4.2], 0x5a1a14); })),
    wagen(0.08, (s) => {
      const f = new THREE.Shape(); f.moveTo(-0.075, 0.09); f.bezierCurveTo(-0.09, 0.05, -0.07, 0.022, -0.03, 0.022); f.lineTo(0.045, 0.022); f.bezierCurveTo(0.085, 0.022, 0.095, 0.05, 0.078, 0.078); f.bezierCurveTo(0.075, 0.05, 0.05, 0.048, 0.03, 0.05); f.lineTo(-0.03, 0.054); f.bezierCurveTo(-0.05, 0.06, -0.058, 0.075, -0.058, 0.096); f.closePath();
      s.ort({ z: -0.03 }, () => s.form('lack', new THREE.ExtrudeGeometry(f, { depth: 0.06, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 16 }), 0xa8101e));
      for (const z of [-1, 1]) {
        const k = new THREE.CatmullRomCurve3([[-0.08, 0.004], [0.05, 0.002], [0.088, 0.012], [0.1, 0.036], [0.088, 0.05]].map(([x, y]) => new THREE.Vector3(x, y, z * 0.027)));
        s.form('metall', new THREE.TubeGeometry(k, 28, 0.0026, 6), 0xf0c060);
        for (const x of [-0.04, 0.035]) s.kasten('metall', [0.003, 0.022, 0.003], [x, 0.013, z * 0.027], 0xf0c060);
        const r = new THREE.CatmullRomCurve3([[-0.075, 0.091], [-0.07, 0.045], [-0.03, 0.053], [0.04, 0.05], [0.078, 0.079]].map(([x, y]) => new THREE.Vector3(x, y, z * 0.0335)));
        s.form('metall', new THREE.TubeGeometry(r, 24, 0.0019, 6), 0xf0c060);
      }
      // Weihnachtsmann mit Sack
      s.ort({ x: 0.012, y: 0.078 }, () => { const m = new THREE.SphereGeometry(0.0225, 18, 14); m.scale(1, 1.2, 1); s.form('putz', m, 0xb81624); });
      s.ort({ x: 0.012, y: 0.073 }, () => s.form('lack', new THREE.TorusGeometry(0.0222, 0.0024, 6, 20).rotateX(Math.PI / 2), 0x120c0a));
      s.ort({ x: 0.015, y: 0.112 }, () => s.form('putz', new THREE.SphereGeometry(0.0118, 16, 12), 0xe2ab86));
      s.ort({ x: 0.021, y: 0.106 }, () => { const m = new THREE.SphereGeometry(0.0118, 14, 10); m.scale(0.8, 1.15, 0.95); s.form('schnee', m, 0xffffff); });
      s.ort({ x: 0.0135, y: 0.1185 }, () => s.form('schnee', new THREE.TorusGeometry(0.0108, 0.0034, 8, 18).rotateX(Math.PI / 2), 0xffffff));
      s.ort({ x: 0.009, y: 0.131, rz: 0.4 }, () => s.form('putz', new THREE.ConeGeometry(0.011, 0.027, 14), 0xb81624));
      s.ort({ x: 0.003, y: 0.144 }, () => s.form('schnee', new THREE.SphereGeometry(0.0046, 8, 6), 0xffffff));
      for (const z of [-1, 1]) s.ort({ x: 0.032, y: 0.088, z: z * 0.018, rz: -1.15, ry: z * -0.25 }, () => s.form('putz', new THREE.CapsuleGeometry(0.0062, 0.025, 4, 8), 0xb81624));
      s.ort({ x: -0.036, y: 0.088 }, () => { const m = new THREE.SphereGeometry(0.03, 16, 12); m.scale(0.85, 1.15, 0.92); s.form('putz', m, 0x6d4a2a); });
      s.ort({ x: -0.036, y: 0.125 }, () => s.form('putz', new THREE.ConeGeometry(0.014, 0.018, 10).rotateX(Math.PI), 0x7d5832));
      for (const [x, y, z, f2] of [[-0.022, 0.121, 0.014, 0x1f6b3a], [-0.044, 0.122, -0.013, 0xd9a02c]]) s.kasten('lack', [0.017, 0.017, 0.017], [x, y, z], f2, [0.3, 0.5, 0.2]);
    }),
  ];
  // Sternenstaub hinter dem Schlitten
  const N = 260, rnd = zufall(31), a = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) a.set([rnd() ** 1.5, rnd() * 2 - 1, rnd() * 2 - 1, rnd()], i * 4);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); pg.setAttribute('s', new THREE.BufferAttribute(a, 4));
  const staub = new THREE.Points(pg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { zeit: { value: 0 }, winkel: { value: 0 }, massstab: { value: 800 }, kraft: { value: 0 } },
    vertexShader: `attribute vec4 s; uniform float zeit, winkel, massstab; varying float a; varying vec3 f;
      void main(){ float w=winkel-(.02+s.x*1.35)/${R.toFixed(2)}, b=.012+.075*s.x; float r=${R.toFixed(2)}+s.y*b;
        vec3 p=vec3(sin(w)*r, ${H.toFixed(2)}+.02+.06*sin(w*2.+.6)+s.z*b-.10*s.x*s.x, cos(w)*r);
        vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float fl=pow(.5+.5*sin(zeit*(5.+s.w*9.)+s.w*40.),3.);
        gl_PointSize=max(1.5,(.008+.014*s.w)*massstab/-v.z*(.5+fl)); a=pow(1.-s.x,1.5)*(.25+fl); f=mix(vec3(1.,.78,.36),vec3(.8,.9,1.),s.w*s.w); }`,
    fragmentShader: 'uniform float kraft; varying float a; varying vec3 f; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(f*(smoothstep(1.,0.,r)*.8+exp(-r*r*16.)*2.)*a*kraft,1.); }',
  }));
  staub.frustumCulled = false; staub.renderOrder = 6; g.add(staub);

  return {
    gruppe: g, staub,
    bewege(gesamt, zeit, laeuft, dt) {
      const w0 = 2.45 + gesamt * Math.PI * 2 * 3; // drei Runden je Umdrehung der Walze
      for (const t of teile) {
        const w = w0 + (t.userData.abstand - 0.2) / R, gal = Math.sin(zeit * (laeuft ? 8 : 2) + t.userData.abstand * 14) * (laeuft ? 0.007 : 0.003);
        t.position.set(Math.sin(w) * R, H + 0.06 * Math.sin(w * 2 + 0.6) + gal, Math.cos(w) * R);
        t.rotation.set(0.16, w, 0.1 * Math.cos(w * 2 + 0.6), 'YXZ');
      }
      const u = staub.material.uniforms; u.zeit.value = zeit; u.winkel.value = w0 - 0.2 / R; u.kraft.value += ((laeuft ? 1 : 0.12) - u.kraft.value) * Math.min(1, dt * 1.5);
    },
  };
}
