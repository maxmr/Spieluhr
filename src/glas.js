import * as THREE from 'three';

/** Dünnes Glas für die Echtzeit-Ansicht: Fresnel-Spiegelung der Stube, dunkler Rand, zarter Gegenreflex der Rückwand */
export function glas(umwelt, { rand = 0.5, spiegel = 1 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { umwelt: { value: umwelt }, rand: { value: rand }, spiegel: { value: spiegel }, licht: { value: 1 } },
    vertexShader: `varying vec3 n, w; void main(){ n=normalize(mat3(modelMatrix)*normal); vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `uniform sampler2D umwelt; uniform float rand, spiegel, licht; varying vec3 n, w;
      vec3 stube(vec3 d){ vec2 u=vec2(atan(d.z,d.x)*.15915494+.5, asin(clamp(d.y,-1.,1.))*.31830989+.5); return min(textureLod(umwelt,u,0.).rgb,vec3(9.)); }
      void main(){ vec3 N=normalize(n), V=normalize(cameraPosition-w); float c=clamp(dot(N,V),0.,1.);
        float f=.04+.96*pow(1.-c,5.);
        vec3 r=stube(reflect(-V,N))*(f*1.15+.012);
        vec3 z=reflect(-V,-N); z.xy*=-1.; r+=stube(normalize(z))*.018*smoothstep(.0,.5,c);
        float a=rand*smoothstep(.36,.02,c);
        gl_FragColor=vec4(r*spiegel*licht+a*vec3(.035,.05,.08),a); }`,
  });
}
