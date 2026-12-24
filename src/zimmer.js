import * as THREE from 'three';
import { Sammler, fbm, klemme, leinwand, weich, zufall } from './hilfen.js';
import { holzTextur, messing } from './spieldose.js';

/** Umgebungslicht als Rundumbild: dunkle Stube, Mondfenster links, Stehlampe rechts, Lichterketten */
export function umgebung() {
  const B = 1024, H = 512, d = new Uint16Array(B * H * 4);
  const rnd = zufall(12);
  const punkte = Array.from({ length: 70 }, () => ({ u: rnd(), v: 0.5 + rnd() * 0.28, r: 0.0022 + rnd() * 0.003, f: [[9, 5, 2], [8, 6, 3.4], [7, 1.6, 0.8]][Math.floor(rnd() * 3)] }));
  const kasten = (u, v, u0, u1, v0, v1, w = 0.004) => weich(u0 - w, u0 + w, u) * (1 - weich(u1 - w, u1 + w, u)) * weich(v0 - w, v0 + w, v) * (1 - weich(v1 - w, v1 + w, v));
  for (let y = 0; y < H; y++) for (let x = 0; x < B; x++) {
    const u = x / B, v = y / H; // u: 0.75 = +z (hinter der Kamera), 0.25 = -z
    const hoch = weich(0.4, 0.7, v);
    // Warm erhellte Wände: Das Messing braucht etwas, das es spiegeln kann
    const band = Math.exp(-(((v - 0.6) / 0.17) ** 2)) * (0.55 + 0.45 * Math.sin(u * 12.566 - 1.2)) * (0.6 + 0.8 * fbm(u * 9, v * 5, 3));
    const boden = 1 - weich(0.3, 0.52, v);
    const c = [0.05 + 0.42 * band + 0.1 * boden, 0.036 + 0.235 * band + 0.05 * boden, 0.03 + 0.05 * hoch + 0.11 * band + 0.022 * boden];
    // Fenster mit Sprossen, vorne links
    const f = kasten(u, v, 0.80, 0.915, 0.53, 0.78);
    const sprosse = 1 - Math.max(kasten(u, v, 0.8545, 0.8605, 0.5, 0.8, 0.0015), kasten(u, v, 0.78, 0.93, 0.648, 0.658, 0.0015));
    const mond = f * sprosse * (0.75 + 0.5 * fbm(u * 30, v * 30, 3));
    c[0] += mond * 2.1; c[1] += mond * 3.1; c[2] += mond * 5.2;
    // Stehlampe rechts
    const l = Math.exp(-(((u - 0.60) / 0.026) ** 2) - ((v - 0.64) / 0.05) ** 2);
    c[0] += l * 9; c[1] += l * 5; c[2] += l * 2;
    // Kaminschein von hinten rechts unten
    const k = Math.exp(-(((u - 0.08) / 0.05) ** 2) - ((v - 0.47) / 0.05) ** 2);
    c[0] += k * 3.2; c[1] += k * 1.2; c[2] += k * 0.3;
    for (const p of punkte) {
      const dd = ((u - p.u) * 2) ** 2 + (v - p.v) ** 2;
      if (dd < p.r * p.r * 4) { const g = 1 - weich(p.r * 0.6, p.r * 1.6, Math.sqrt(dd)); for (let i = 0; i < 3; i++) c[i] += p.f[i] * g; }
    }
    const o = (y * B + x) * 4;
    for (let i = 0; i < 3; i++) d[o + i] = THREE.DataUtils.toHalfFloat(c[i]);
    d[o + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const t = new THREE.DataTexture(d, B, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** Unscharfer Hintergrund: Winterfenster und Christbaum, wie mit offener Blende fotografiert */
/** gruppe: undefined = alles (Foto), -1 = nur der Raum, 0..3 = nur diese Lichter auf Schwarz */
function kulisse(gruppe) {
  const rnd = zufall(77);
  let nr = 0;
  return leinwand(2048, 1024, (c, b, h) => {
    if (!(gruppe >= 0)) raum(c, b, h); else { c.fillStyle = '#000'; c.fillRect(0, 0, b, h); }
    c.globalCompositeOperation = 'lighter';
    lichter(c, b, h);
  });
  function raum(c, b, h) {
    const g = c.createLinearGradient(0, 0, b, h);
    g.addColorStop(0, '#0b0a12'); g.addColorStop(0.5, '#150d0b'); g.addColorStop(1, '#1d100a');
    c.fillStyle = g; c.fillRect(0, 0, b, h);
    c.filter = 'blur(26px)';
    // Fenster
    const fx = b * 0.17, fy = h * 0.07, fb = b * 0.23, fh = h * 0.6;
    const n = c.createLinearGradient(0, fy, 0, fy + fh);
    n.addColorStop(0, '#1b3263'); n.addColorStop(0.65, '#37588f'); n.addColorStop(1, '#7c93b8');
    c.fillStyle = '#1c120d'; c.fillRect(fx - 40, fy - 40, fb + 80, fh + 80);
    c.fillStyle = n; c.fillRect(fx, fy, fb, fh);
    c.fillStyle = 'rgba(214,226,246,.75)'; c.beginPath(); c.ellipse(fx + fb / 2, fy + fh + 26, fb * 0.62, 60, 0, 0, 7); c.fill();
    c.fillStyle = '#150e0b'; c.fillRect(fx + fb / 2 - 13, fy, 26, fh); c.fillRect(fx, fy + fh * 0.42, fb, 24);
    // Vorhang
    const vo = c.createLinearGradient(fx - 130, 0, fx + 20, 0); vo.addColorStop(0, '#2b0b0c'); vo.addColorStop(0.5, '#4a1413'); vo.addColorStop(1, '#260a0a');
    c.fillStyle = vo; c.fillRect(fx - 150, 0, 170, h); c.fillRect(fx + fb - 10, 0, 150, h);
    // Baum
    c.filter = 'blur(34px)';
    const bx = b * 0.69;
    c.fillStyle = '#0c1c12'; c.beginPath(); c.moveTo(bx, -h * 0.02); c.lineTo(bx + b * 0.17, h * 0.92); c.lineTo(bx - b * 0.17, h * 0.92); c.fill();
    c.filter = 'blur(120px)'; c.globalCompositeOperation = 'lighter';
    c.fillStyle = 'rgba(190,98,30,.38)'; c.beginPath(); c.ellipse(bx, h * 0.55, b * 0.14, h * 0.4, 0, 0, 7); c.fill();
  }
  function lichter(c, b, h) {
    const bx = b * 0.69, fx = b * 0.17, fy = h * 0.07, fb = b * 0.23; // Zerstreuungskreise
    c.filter = 'blur(1.6px)';
    const kreis = (x, y, r, [R, G, B], a) => {
      const g = nr++ % 4; if (gruppe !== undefined && gruppe !== g) return;
      const k = c.createRadialGradient(x, y, 0, x, y, r);
      k.addColorStop(0, `rgba(${R},${G},${B},${a * 0.72})`); k.addColorStop(0.82, `rgba(${R},${G},${B},${a * 0.8})`);
      k.addColorStop(0.94, `rgba(${R},${G},${B},${a})`); k.addColorStop(1, `rgba(${R},${G},${B},0)`);
      c.fillStyle = k; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    };
    const toene = [[255, 176, 84], [255, 196, 120], [255, 160, 66], [226, 52, 40], [255, 206, 140], [255, 176, 84], [92, 150, 220]];
    for (let i = 0; i < 88; i++) {
      const f = Math.sqrt(rnd()), y = h * (0.05 + 0.84 * f);
      kreis(bx + (rnd() - 0.5) * 2 * b * 0.165 * f, y, 21 + rnd() * 9, toene[Math.floor(rnd() * toene.length)], 0.32 + rnd() * 0.42);
    }
    for (let i = 0; i < 24; i++) { // Lichterkette am Fenster
      const u = i / 23; kreis(fx - 60 + u * (fb + 120), fy - 12 + 60 * Math.abs(Math.sin(u * Math.PI * 2)), 17, [255, 190, 110], 0.34 + rnd() * 0.2);
    }
  }
}

function zweig(s, laenge, saat) {
  const rnd = zufall(saat);
  const ast = (l, tiefe) => {
    const kruem = (rnd() - 0.5) * 0.5;
    const punkt = (u) => [u * l, -0.02 * u, Math.sin(u * 2) * kruem * l * 0.4];
    const kurve = new THREE.CatmullRomCurve3([0, 0.33, 0.66, 1].map((u) => new THREE.Vector3(...punkt(u))));
    s.form('holz', new THREE.TubeGeometry(kurve, 10, 0.016 - tiefe * 0.004, 6), 0x3d2a1b);
    const n = Math.floor(l * 210);
    for (let i = 0; i < n; i++) {
      const u = i / n, [x, y, z] = punkt(u), a = i * 2.4 + rnd() * 0.5, nl = (0.17 + rnd() * 0.06) * (1 - 0.35 * u ** 4);
      s.ort({ x, y, z, rx: a }, () => s.ort({ rz: -0.92 - rnd() * 0.25 }, () => {
        s.form('nadel', new THREE.ConeGeometry(0.0062, nl, 3).translate(0, nl / 2, 0), (px, py, pz, c) => c.setHSL(0.33 + (i % 7) * 0.008, 0.42, 0.075 + 0.1 * (py / nl)));
      }));
    }
    if (tiefe < 1) for (let k = 0; k < 6; k++) {
      const u = 0.22 + k * 0.12, [x, y, z] = punkt(u);
      s.ort({ x, y: y + 0.01 * k, z, ry: (k % 2 ? 1 : -1) * (0.75 + rnd() * 0.25), rz: rnd() * 0.16 }, () => ast(l * (0.5 - u * 0.3), tiefe + 1));
    }
  };
  ast(laenge, 0);
}

export function baueZimmer(mats) {
  const g = new THREE.Group();
  const add = (geo, mat, schatten = true) => { const n = new THREE.Mesh(geo, mat); n.castShadow = schatten; n.receiveShadow = true; g.add(n); return n; };

  const eiche = holzTextur(2048, 1024, [30, 15, 8], [126, 74, 40], { ringe: 20, dielen: 5 });
  for (const t of [eiche.map, eiche.rau]) { t.repeat.set(0.7, 1.6); t.offset.set(0.07, 0.05); }
  const tisch = add(new THREE.CircleGeometry(13.5, 96).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: eiche.map, roughnessMap: eiche.rau, roughness: 0.85, clearcoat: 0.35, clearcoatRoughness: 0.28 }), false);
  tisch.name = 'tisch';

  const bild = kulisse(-1), funkeln = [0, 1, 2, 3].map(kulisse);
  // Rundhorizont um den Tisch, gespiegelt fortgesetzt, damit man sich frei umsehen kann
  const BOGEN = 2.08; // hinter der Kamera offen, sonst fehlt dem Foto das Licht von Fenster und Lampe
  const rund = new THREE.CylinderGeometry(15.5, 15.5, 21, 96, 1, true, Math.PI - BOGEN, BOGEN * 2);
  { // Innenseite: links und rechts richtig herum, Dreiecke nach innen
    const uv = rund.attributes.uv, i = rund.index.array;
    for (let k = 0; k < uv.count; k++) { const u = 0.5 - (uv.getX(k) - 0.5) * (BOGEN / 1.375); uv.setX(k, u < 0 ? -u : u > 1 ? 2 - u : u); }
    for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
    const n = rund.attributes.normal; for (let k = 0; k < n.array.length; k++) n.array[k] *= -1;
  }
  const wand = new THREE.Mesh(rund, new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: bild, emissiveIntensity: 0.62, roughness: 1 }));
  // Funkelnde Lichterkette und Schneefall vor dem Fenster
  wand.userData.fotoMaterial = wand.material.clone(); wand.userData.fotoMaterial.emissiveMap = kulisse();
  const wu = { wandZeit: { value: 0 }, wandLichter: { value: funkeln } };
  wand.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wu);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform float wandZeit; uniform sampler2D wandLichter[4];
      float wh(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
      void main() {`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec2 u=vEmissiveMapUv; vec4 w=.5+.5*sin(wandZeit*vec4(.7,1.15,.9,1.5)+vec4(0.,2.1,4.,5.3)); w=(.55+.6*w*w)*emissive.r;
        totalEmissiveRadiance+=texture2D(wandLichter[0],u).rgb*w.x+texture2D(wandLichter[1],u).rgb*w.y+texture2D(wandLichter[2],u).rgb*w.z+texture2D(wandLichter[3],u).rgb*w.w;
        float f=smoothstep(.17,.185,u.x)*smoothstep(.40,.385,u.x)*smoothstep(.34,.40,u.y)*smoothstep(.935,.90,u.y);
        if(f>0.){ float s=0.; for(int k=0;k<4;k++){ float fk=float(k), g=40.+fk*17.; vec2 q=vec2(u.x*2.,u.y)*g; q.y+=wandZeit*(1.5+.5*fk); q.x+=.5*sin(wandZeit*.35+fk*2.+q.y*.22);
            vec2 i=floor(q); vec2 o=vec2(wh(i+fk*17.),wh(i+fk*31.+5.))*.6+.2; float d=length(fract(q)-o); s+=smoothstep(.34,.0,d)*step(.72,wh(i+fk*7.+2.))*(.34-.05*fk); }
          totalEmissiveRadiance+=vec3(.34,.42,.58)*s*f; } }`);
  };
  wand.position.set(0, 6.4, 0); wand.name = 'wand'; g.add(wand);

  // Weicht die hintere Tischkante auf, als läge sie außerhalb der Schärfe
  const dunst = new THREE.Mesh(new THREE.CylinderGeometry(13.3, 13.3, 2.4, 96, 1, true), new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying float h; void main(){ h=uv.y*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying float h; void main(){ gl_FragColor=vec4(.012,.006,.004,exp(-h*h*7.)*.96); }',
  }));
  dunst.position.set(0, 0.05, 0); g.add(dunst);

  // Kerze
  const SCHWERPUNKT = 0.55, stuecke = []; // stuecke: alles, was man anfassen kann
  const kerze = new THREE.Group(); kerze.position.set(-3.25, SCHWERPUNKT, 0.75); g.add(kerze);
  const stand = new THREE.Group(); stand.position.y = -SCHWERPUNKT; kerze.add(stand);
  const an = (geo, mat) => { const n = new THREE.Mesh(geo, mat); n.castShadow = n.receiveShadow = true; stand.add(n); return n; };
  const L = (p) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), 64);
  an(L([[0, 0.03], [0.5, 0.03], [0.62, 0.06], [0.72, 0.14], [0.74, 0.145], [0.735, 0.12], [0.63, 0.03], [0.55, 0], [0, 0]]), messing({ roughness: 0.32, side: THREE.DoubleSide }));
  an(new THREE.TorusGeometry(0.13, 0.028, 12, 32).translate(0.83, 0.13, 0), messing());
  const glut = leinwand(8, 256, (c, b, h) => { const v = c.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#ffb25c'); v.addColorStop(0.14, '#a5501c'); v.addColorStop(0.45, '#2a1006'); v.addColorStop(1, '#000'); c.fillStyle = v; c.fillRect(0, 0, b, h); });
  const KH = 1.62;
  const profil = [[0, 0.03], [0.36, 0.03], [0.365, 0.05], [0.362, 0.9], [0.358, KH - 0.05], [0.345, KH], [0.32, KH + 0.012], [0.29, KH - 0.01], [0.24, KH - 0.06], [0.12, KH - 0.085], [0, KH - 0.09]];
  const kg = L(profil);
  { // leicht unregelmäßiger Rand und Wachstropfen
    const p = kg.attributes.position, uv = kg.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i);
      if (y > KH - 0.09 && Math.hypot(p.getX(i), p.getZ(i)) > 0.2) p.setY(i, y - 0.05 * fbm(Math.cos(a) * 1.5 + 4, Math.sin(a) * 1.5 + 4, 2));
      uv.setY(i, klemme(y / KH, 0.004, 0.996));
    }
    kg.computeVertexNormals();
  }
  const wachs = new THREE.MeshPhysicalMaterial({ color: 0x7d6d54, roughness: 0.42, emissive: 0xffffff, emissiveMap: glut, emissiveIntensity: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  an(kg, wachs);
  const rnd = zufall(9);
  for (let i = 0; i < 7; i++) {
    const a = rnd() * 6.28, l = 0.16 + rnd() * 0.5;
    const t = an(new THREE.CapsuleGeometry(0.024 + rnd() * 0.014, l, 6, 12), wachs); t.scale.z = 0.7;
    t.position.set(Math.cos(a) * 0.362, KH - 0.06 - l / 2, Math.sin(a) * 0.362); t.rotation.y = -a + Math.PI / 2;
    const uv = t.geometry.attributes.uv, p = t.geometry.attributes.position;
    for (let k = 0; k < uv.count; k++) uv.setY(k, klemme((p.getY(k) + t.position.y) / KH, 0.004, 0.98));
  }
  an(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, KH - 0.1, 0], [0, KH, 0], [0.012, KH + 0.06, 0], [0.03, KH + 0.09, 0]].map((v) => new THREE.Vector3(...v))), 10, 0.012, 8), new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 1 }));
  const flammenProfil = [[0, 0], [0.035, 0.015], [0.062, 0.07], [0.07, 0.13], [0.058, 0.22], [0.034, 0.33], [0.014, 0.43], [0, 0.5]];
  const fk = new THREE.SplineCurve(flammenProfil.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(28);
  fk.forEach((p) => { p.x = Math.max(0, p.x); });
  const flamme = new THREE.Mesh(new THREE.LatheGeometry(fk, 28), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { zeit: { value: 0 }, staerke: { value: 1 } },
    vertexShader: `uniform float zeit; varying vec3 n, b; varying float h;
      void main(){ vec3 p=position; h=p.y/.5; float w=h*h;
        p.x+=w*(.035*sin(zeit*3.1)+.02*sin(zeit*7.7+1.)); p.z+=w*.025*sin(zeit*4.3+2.); p.y*=1.+.07*sin(zeit*5.3)+.04*sin(zeit*11.);
        vec4 v=modelViewMatrix*vec4(p,1.); n=normalize(normalMatrix*normal); b=normalize(-v.xyz); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform float staerke; varying vec3 n, b; varying float h;
      void main(){ float k=pow(clamp(abs(dot(n,b)),0.,1.),1.6);
        vec3 c=mix(vec3(1.,.36,.07),vec3(1.,.8,.42),k)*mix(1.,5.2,smoothstep(.05,.45,h)*(1.-smoothstep(.7,1.,h)*.5));
        c=mix(vec3(.12,.25,1.)*.9,c,smoothstep(.02,.22,h));
        gl_FragColor=vec4(c*k*staerke,1.); }`,
  }));
  flamme.position.set(0.02, KH + 0.03, 0); flamme.name = 'flamme'; stand.add(flamme);
  const kerzenlicht = new THREE.PointLight(0xff9a45, 17, 26, 2);
  kerzenlicht.position.set(0.02, KH + 0.42, 0);
  kerzenlicht.castShadow = true; kerzenlicht.shadow.mapSize.set(1024, 1024); kerzenlicht.shadow.camera.near = 0.45; kerzenlicht.shadow.camera.far = 16;
  kerzenlicht.shadow.radius = 7; kerzenlicht.shadow.bias = -0.002; kerzenlicht.shadow.normalBias = 0.02;
  stand.add(kerzenlicht);
  stuecke.push({ name: 'kerze', art: 'kerze', gruppe: kerze, masse: 5, hoehe: SCHWERPUNKT, aufrecht: true, greif: 0.95, formen: [['zylinder', 0.37, 0.37, 1.6, [0, 0.83 - SCHWERPUNKT, 0]], ['zylinder', 0.72, 0.56, 0.14, [0, 0.07 - SCHWERPUNKT, 0]]] });

  // Christbaumkugeln
  const kugel = (name, x, z, r, farbe, o = {}, dreh = 0) => {
    const k = new THREE.Group(); k.position.set(x, r, z); k.rotation.set(0.5, dreh, -0.75); g.add(k);
    const teil = (geo, mat) => { const n = new THREE.Mesh(geo, mat); n.castShadow = n.receiveShadow = true; k.add(n); };
    const glas = new THREE.MeshPhysicalMaterial({ color: farbe, metalness: 0.9, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, ...o });
    teil(new THREE.SphereGeometry(r, 64, 48), glas);
    stuecke.push({ name, art: 'glas', glas, gruppe: k, masse: 0.8, hoehe: r, greif: r * 1.12, formen: [['kugel', r], ['kugel', r * 0.2, [0, r * 1.08, 0]]] });
    teil(new THREE.CylinderGeometry(r * 0.2, r * 0.22, r * 0.24, 24).translate(0, r * 1.06, 0), messing());
    teil(new THREE.TorusGeometry(r * 0.12, r * 0.024, 8, 24).translate(0, r * 1.28, 0), messing());
  };
  kugel('rot', 3.15, 1.15, 0.52, 0xa50d1c);
  kugel('gold', 4.1, 0.55, 0.42, 0xd9a03c, { roughness: 0.34 }, 1.4);
  kugel('dunkelrot', -4.45, -0.35, 0.46, 0x8f0c18, { roughness: 0.4 }, 2.2);

  // Tannenzweige, Zapfen, Lebkuchenstern
  const stueck = (o, { x, y, z, ry = 0, rz = 0 }, bau) => {
    const s = new Sammler(mats); bau(s); const k = s.fertig(); k.position.set(x, y, z); k.rotation.set(0, ry, rz, 'YXZ'); g.add(k); stuecke.push({ ...o, gruppe: k });
  };
  [[2.3, -1.2, -0.25, 3.4, 5], [2.5, -0.4, 0.42, 2.9, 6], [2.9, 0.2, -0.75, 2.2, 14], [-2.35, -1.1, 3.4, 3.3, 7], [-2.7, -0.3, 2.75, 2.7, 8]].forEach(([x, z, ry, l, sa], i) => {
    const mx = x + (Math.cos(ry) * l) / 2, mz = z - (Math.sin(ry) * l) / 2;
    stueck({ name: `zweig${i}`, art: 'zweig', masse: 0.5, hoehe: 0.13, greif: 'quader', formen: [['quader', l, 0.24, 0.6]] }, { x: mx, y: 0.13, z: mz, ry }, (s) => s.ort({ x: -l / 2 }, () => zweig(s, l, sa)));
  });
  const zapfen = (name, x, z, ry, r) => stueck({ name, art: 'holz', masse: 0.7, hoehe: r, greif: r * 1.5, formen: [['kugel', r * 0.95], ['kugel', r * 0.72, [r * 0.8, 0, 0]], ['kugel', r * 0.72, [-r * 0.8, 0, 0]]] }, { x, y: r, z, ry }, (s) => s.ort({ rz: Math.PI / 2 }, () => {
    for (let i = 0; i < 95; i++) {
      const f = i / 95, a = i * 2.399963, rr = r * Math.sin(Math.PI * (0.12 + 0.82 * f)) ** 0.8;
      s.ort({ y: (f - 0.5) * r * 3.3, ry: a }, () => s.ort({ x: rr * 0.55, rz: 0.55 - f * 0.9 }, () => {
        const sch = new THREE.SphereGeometry(1, 8, 6); sch.scale(rr * 0.55, r * 0.07, rr * 0.36);
        s.form('holz', sch, (px, py, pz, c) => c.set(0x3a2214).lerp(new THREE.Color(0xa87a4c), klemme(px / (rr * 0.55)) ** 2));
      }));
    }
  }));
  zapfen('zapfen1', -2.55, 1.95, 0.5, 0.27); zapfen('zapfen2', 2.55, 2.0, -0.7, 0.24);
  const st = (r1, r2) => { const f = new THREE.Shape(); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28318, r = i % 2 ? r2 : r1; f[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } f.closePath(); return f; };
  const keks = new THREE.ExtrudeGeometry(st(0.4, 0.25), { depth: 0.06, bevelSize: 0.05, bevelThickness: 0.045, bevelSegments: 5 }).rotateX(-Math.PI / 2);
  const guss = new THREE.ExtrudeGeometry(st(0.36, 0.215), { depth: 0.008, bevelSize: 0.03, bevelThickness: 0.018, bevelSegments: 4 }).rotateX(-Math.PI / 2);
  [[-1.72, 2.72, 0.3, 0.1, 0], [-1.22, 3.02, 0.85, 0.34, 0.12]].forEach(([x, z, ry, y, kipp], i) => stueck({ name: `keks${i}`, art: 'keks', masse: 0.5, hoehe: 0.1, greif: 0.44, formen: [['zylinder', 0.36, 0.36, 0.18]] }, { x, y, z, ry, rz: kipp }, (s) => s.ort({ y: -0.045 }, () => {
    s.form('putz', keks, 0x7a4320);
    s.ort({ y: 0.105 }, () => s.form('schnee', guss, 0xf6f1ea));
    for (let i = 0; i < 7; i++) { const a = (i / 6) * 6.283, r = i === 6 ? 0 : 0.2; s.ort({ x: Math.cos(a) * r, y: 0.138, z: Math.sin(a) * r }, () => s.form('metall', new THREE.SphereGeometry(0.02, 12, 8), 0xe9edf2)); }
  })));

  // Mondlicht durchs Fenster
  const mond = new THREE.SpotLight(0xa9c4ff, 250, 40, 0.36, 0.7, 2);
  mond.position.set(-8, 11, 9); mond.target.position.set(0, 2.5, 0);
  mond.castShadow = true; mond.shadow.mapSize.set(2048, 2048); mond.shadow.camera.near = 6; mond.shadow.camera.far = 26;
  mond.shadow.bias = -0.0004; mond.shadow.normalBias = 0.012; mond.shadow.radius = 3;
  g.add(mond, mond.target);
  const lampe = new THREE.SpotLight(0xffc48a, 120, 40, 0.5, 1, 2);
  lampe.position.set(9, 8, 7); lampe.target.position.set(0, 2, 0); g.add(lampe, lampe.target);

  let an_ = 1, soll = 1;
  const wachsHell = new THREE.Color(0x7d6d54), wachsKalt = new THREE.Color(0xd8cbb2);
  return {
    gruppe: g, stuecke, tisch, dunst, flamme, kerze, kerzenlicht, wachs, mond, lampe, wand,
    get brennt() { return soll > 0; },
    schalteKerze() { soll = soll ? 0 : 1; },
    loesche() { soll = 0; },
    kerzenspitze: (v) => flamme.getWorldPosition(v),
    bewege(dt, zeit) {
      wu.wandZeit.value = zeit;
      an_ += (soll - an_) * Math.min(1, dt * (soll ? 3 : 9));
      const f = 1 + 0.05 * Math.sin(zeit * 9.1) + 0.04 * Math.sin(zeit * 13.7 + 2) + 0.05 * Math.sin(zeit * 3.3);
      kerzenlicht.intensity = 17 * an_ * f;
      kerzenlicht.position.x = 0.02 + 0.014 * Math.sin(zeit * 3.1);
      wachs.color.lerpColors(wachsKalt, wachsHell, an_);
      wachs.emissiveIntensity = 0.62 * an_ * (0.5 + 0.5 * f);
      flamme.material.uniforms.zeit.value = zeit;
      flamme.material.uniforms.staerke.value = an_ * f;
      flamme.visible = an_ > 0.02;
      flamme.scale.setScalar(0.35 + 0.65 * an_);
      flamme.quaternion.copy(kerze.quaternion).invert(); // Feuer zeigt immer nach oben
    },
  };
}
