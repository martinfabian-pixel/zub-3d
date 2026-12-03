import {
  Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PerspectiveCamera, Scene, Vector3,
} from 'three';

// Each lane is outside the column used for reading. The nearer molar travels
// farther and turns more than the small, distant premolar.
const flights = [
  { fdi: 36, side: 1, lane: .77, start: .59, travel: 1.48, height: .35, depth: .85, yaw: .85, roll: -.47 },
  { fdi: 21, side: -1, lane: .80, start: .27, travel: 1.17, height: .25, depth: -.55, yaw: -.45, roll: .36 },
  { fdi: 24, side: 1, lane: .85, start: .06, travel: .94, height: .25, depth: -1.30, yaw: .38, roll: .38 },
  { fdi: 13, side: -1, lane: .83, start: .80, travel: .76, height: .31, depth: .28, yaw: -.9, roll: -.32 },
];

function enamel(source) {
  // The G channel stores tissue roughness, R separates enamel and cementum,
  // and A carries the model's contact detail. Borrow the existing texture.
  const tissue = source.material.userData.ownedUniforms?.toothRegions.value;
  const material = new MeshStandardMaterial({
    name: 'Ambulancia · sklovina a koreň',
    color: new Color('#fafaf7'),
    roughness: tissue ? .85 : .43,
    roughnessMap: tissue ?? null,
    metalness: 0,
  });
  if (tissue) {
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
        vec4 tissue = texture2D(roughnessMap, vRoughnessMapUv);
        float roughnessFactor = clamp(roughness * tissue.g, 0.32, 0.77);
        diffuseColor.rgb *= mix(vec3(0.84, 0.81, 0.76), vec3(1.0), tissue.r);
        diffuseColor.rgb *= mix(0.86, 1.0, tissue.a);
      `);
    };
  }
  return material;
}

export function createClinicTeeth() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, .1, 24);
  camera.position.z = 8;
  const halfField = Math.tan(camera.fov * Math.PI / 360);
  scene.add(new HemisphereLight(0xfffdfa, 0xc3dce6, 1.55));
  const key = new DirectionalLight(0xfffaf4, 2.25);
  key.position.set(-4, 6, 5);
  const rim = new DirectionalLight(0xe4f6ff, 1.5);
  rim.position.set(4, 2, -3);
  scene.add(key, rim);

  const teeth = flights.map(flight => {
    const pivot = new Group();
    pivot.name = `Clinic FDI ${flight.fdi}`;
    scene.add(pivot);
    return { flight, pivot, mesh: null, nativeHeight: 0 };
  });
  const center = new Vector3();

  function render(renderer, arch, progress, width, height) {
    if (!(width > 0 && height > 0)) return;
    const aspect = width / height;
    if (camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    const narrow = width < 680;
    const p = Math.min(1, Math.max(0, progress));
    for (const tooth of teeth) {
      const { flight, pivot } = tooth;
      const source = arch?.teeth.get(flight.fdi)?.mesh;
      pivot.visible = Boolean(source) && (!narrow || flight.fdi !== 13);
      if (!pivot.visible) continue;

      if (tooth.mesh?.geometry !== source.geometry) {
        if (tooth.mesh) {
          pivot.remove(tooth.mesh);
          tooth.mesh.material.dispose();
        }
        // createArch computes the local bounds when it attaches a tooth.
        // All native models point crown-up along +Y before seating in the jaw.
        const bounds = source.geometry.boundingBox;
        tooth.nativeHeight = bounds.max.y - bounds.min.y;
        tooth.mesh = new Mesh(source.geometry, enamel(source));
        tooth.mesh.position.copy(bounds.getCenter(center)).negate();
        pivot.add(tooth.mesh);
      }

      // Wrap only once the entire tooth has travelled beyond the viewport.
      // The path has no elapsed-time state, including on reverse and direct jumps.
      const path = (flight.start + p * flight.travel) % 1;
      const turn = 2 * Math.PI * path;
      const z = flight.depth + .32 * Math.sin(turn);
      const halfHeight = (camera.position.z - z) * halfField;
      const lane = narrow ? .83 : flight.lane;
      const x = flight.side * (lane + .12 * Math.cos(turn + flight.yaw));
      pivot.position.set(x * halfHeight * aspect, (path - .5) * 3.2 * halfHeight, z);
      pivot.rotation.set(.38 + .29 * Math.sin(turn), flight.yaw + (path - .5) * 2.6,
        flight.roll + .31 * Math.cos(turn + flight.yaw), 'ZXY');
      const screenHeight = Math.min(height * flight.height, width * flight.height * 1.45);
      // Perspective supplies the gentle size change as the tooth moves in depth.
      pivot.scale.setScalar(screenHeight / height * (2 * camera.position.z * halfField) / tooth.nativeHeight);
    }
    renderer.render(scene, camera);
  }

  function dispose() {
    for (const tooth of teeth) tooth.mesh?.material.dispose();
    scene.clear();
  }
  return { render, dispose };
}
