import * as THREE from 'three';

/**
 * Lackierter Tisch: Die Szene wird ein zweites Mal von unterhalb der Tischplatte gerendert
 * und mit rauheitsabhängiger Unschärfe in das Tischmaterial gemischt.
 */
export class Tischspiegel {
  constructor(renderer, szene, tisch, versteckt) {
    Object.assign(this, { renderer, szene, versteckt: [tisch, ...versteckt], an: true });
    this.bild = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.kamera = new THREE.PerspectiveCamera();
    this.u = { spiegelBild: { value: this.bild.texture }, spiegelMatrix: { value: new THREE.Matrix4() }, spiegelAn: { value: 1 } };
    tisch.material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vOrt;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvOrt=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'varying vec3 vOrt; uniform sampler2D spiegelBild; uniform mat4 spiegelMatrix; uniform float spiegelAn;\nvoid main() {')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n clearcoatSpecularIndirect*=1.-spiegelAn;')
        .replace('#include <opaque_fragment>', `
          if(spiegelAn>.5){
            vec4 q=spiegelMatrix*vec4(vOrt,1.); vec2 p=q.xy/q.w*.5+.5;
            float maser=diffuseColor.r; p.y+=(maser-.12)*.012;
            float c=clamp(dot(normalize(vViewPosition),normal),0.,1.);
            float f=.055+.95*pow(1.-c,4.2);
            float lod=1.6+roughnessFactor*2.4; vec3 r=vec3(0.);
            for(int i=0;i<7;i++){ float a=float(i)*2.4, w=sqrt(float(i)/7.)*exp2(lod)*.0011; r+=min(textureLod(spiegelBild,p+vec2(cos(a),sin(a)*1.7)*w,lod).rgb,vec3(6.)); }
            outgoingLight+=r/7.*f*(1.15-.5*roughnessFactor);
          }
          #include <opaque_fragment>`);
    };
    tisch.material.customProgramCacheKey = () => 'tischspiegel';
  }

  passe(b, h) { this.bild.setSize(Math.max(8, Math.round(b * 0.6)), Math.max(8, Math.round(h * 0.6))); }

  zeichne(k) {
    this.u.spiegelAn.value = this.an ? 1 : 0;
    if (!this.an) return;
    const v = this.kamera, r = this.renderer;
    k.updateMatrixWorld();
    const p = new THREE.Vector3().setFromMatrixPosition(k.matrixWorld), vor = k.getWorldDirection(new THREE.Vector3()), oben = new THREE.Vector3(0, 1, 0).applyQuaternion(k.quaternion);
    v.position.set(p.x, -p.y, p.z); v.up.set(oben.x, -oben.y, oben.z); v.lookAt(p.x + vor.x, -p.y - vor.y, p.z + vor.z);
    v.near = k.near; v.far = k.far; v.updateMatrixWorld(); v.projectionMatrix.copy(k.projectionMatrix); v.projectionMatrixInverse.copy(k.projectionMatrixInverse);
    this.u.spiegelMatrix.value.multiplyMatrices(v.projectionMatrix, v.matrixWorldInverse);
    const sicht = this.versteckt.map((o) => o.visible), auto = r.shadowMap.autoUpdate;
    this.versteckt.forEach((o) => { o.visible = false; });
    r.setRenderTarget(this.bild); r.clear(); r.render(this.szene, v); r.setRenderTarget(null);
    r.shadowMap.autoUpdate = auto; this.versteckt.forEach((o, i) => { o.visible = sicht[i]; });
  }
}
