// Yerleşimlerin gölge haritası. Köy ve mezra durağan olduğundan gölgeleri güneş yönünden bir kez çizilir;
// her karede yeniden hesaplanmaz. Her yerleşimin kendi haritası ve kendi gölge katmanı vardır.
import * as THREE from 'three';
import { KOY_GOLGE_GLSL } from './arazi.js';

// katman: gölge düşüren ağların açık olduğu three.js katmanı (köy 2, mezra 3)
export function yerGolgesi(katman) {
  const u = { koyGolge: { value: null }, koyGolgeMat: { value: new THREE.Matrix4() }, koyGolgeAyar: { value: new THREE.Vector2(0, 1) } };

  // Hazır (three.js) malzemeye gölgeyi bağlar: pusBagla(malzeme, golge.ek) olarak verilir.
  const ek = (shader) => {
    shader.uniforms.koyGolge = u.koyGolge; shader.uniforms.koyGolgeMat = u.koyGolgeMat; shader.uniforms.koyGolgeAyar = u.koyGolgeAyar;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 koyGolgeMat;\nvarying vec3 vKoyGolge;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      {
        vec4 kgYer = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          kgYer = instanceMatrix * kgYer;
        #endif
        vKoyGolge = ( koyGolgeMat * modelMatrix * kgYer ).xyz;
      }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKoyGolge;\n' + KOY_GOLGE_GLSL)
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n{\n#if NUM_DIR_LIGHTS > 0\n float kg = koyGolgeOku( vKoyGolge, dot( normal, directionalLights[ 0 ].direction ) ); reflectedLight.directDiffuse *= kg; reflectedLight.directSpecular *= kg;\n#endif\n}');
  };

  // aglar: gölge düşürenler. Birinin `userData.golgeMalzeme`si varsa (yaprak gibi delikli dokular) o kullanılır.
  function hazirla({ scene, renderer, gunesYon, aglar, boyut = 2048 }) {
    const kutu = new THREE.Box3(), k1 = new THREE.Box3();
    for (const m of aglar) {
      if (m.userData.golgeKutu) k1.copy(m.userData.golgeKutu);
      else { m.updateMatrixWorld(true); if (m.isInstancedMesh) { m.computeBoundingBox(); k1.copy(m.boundingBox); } else { m.geometry.computeBoundingBox(); k1.copy(m.geometry.boundingBox); } k1.applyMatrix4(m.matrixWorld); }
      kutu.union(k1);
    }
    const kure = kutu.getBoundingSphere(new THREE.Sphere()), R = kure.radius * 1.02;
    const kam = new THREE.OrthographicCamera(-R, R, R, -R, 1, R * 2 + 1);
    kam.position.copy(kure.center).addScaledVector(gunesYon, R + 1);
    kam.lookAt(kure.center); kam.updateMatrixWorld(); kam.updateProjectionMatrix();
    kam.layers.set(katman);
    const hedef = new THREE.WebGLRenderTarget(boyut, boyut, { depthBuffer: true });
    hedef.depthTexture = new THREE.DepthTexture(boyut, boyut);
    hedef.depthTexture.type = THREE.UnsignedIntType;
    hedef.depthTexture.minFilter = hedef.depthTexture.magFilter = THREE.NearestFilter;
    const duz = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const eski = { arka: scene.background, ortam: scene.environment, sis: scene.fog, golge: renderer.shadowMap.enabled };
    const geri = aglar.map((m) => [m, m.material, m.layers.mask, m.visible, m.frustumCulled]);
    scene.background = null; scene.fog = null; renderer.shadowMap.enabled = false;
    for (const m of aglar) { m.material = m.userData.golgeMalzeme || duz; m.layers.set(katman); m.visible = true; m.frustumCulled = false; }
    renderer.setRenderTarget(hedef); renderer.clear(); renderer.render(scene, kam); renderer.setRenderTarget(null);
    for (const [m, mal, kat, gor, kes] of geri) { m.material = mal; m.layers.mask = kat; m.visible = gor; m.frustumCulled = kes; }
    scene.background = eski.arka; scene.fog = eski.sis; scene.environment = eski.ortam; renderer.shadowMap.enabled = eski.golge;
    duz.dispose();
    u.koyGolge.value = hedef.depthTexture;
    u.koyGolgeMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(kam.projectionMatrix).multiply(kam.matrixWorldInverse);
    u.koyGolgeAyar.value.set(1, 1 / (R * 2));
    return { yaricap: R, metreTexel: R * 2 / boyut };
  }
  return { u, ek, hazirla, katman };
}
