import { Euler, MathUtils, Matrix4, Quaternion, Vector2, Vector3 } from 'three';
import { prepareFlightGeometry } from './flight-geometry.js';

const { smoothstep, smootherstep, lerp } = MathUtils;
const tau = Math.PI * 2;
// Alternate front and back teeth along both edges. Each lane wraps beyond
// the visible frame, so scrolling backwards retraces the very same flight.
const stations = [6, 2, 5, 0, 4, 3, 1];
function flightFor(fdi) {
  const quadrant = Math.floor(fdi / 10), number = fdi % 10;
  const side = quadrant === 1 || quadrant === 4 ? -1 : 1;
  const upper = quadrant < 3;
  const station = (stations[number-1] * 2 + Number(upper) + (side < 0 ? 4 : 0)) % 14;
  const near = [13, 24, 36, 47].includes(fdi);
  const variation = ((number * 19 + quadrant * 11) % 23) / 22;
  const depth = near ? .96 : .11 + ((station * 3 + quadrant) % 8) * .10;
  return {
    side, upper, depth, phase: (station + .08 + .83 * variation) / 14,
    speed: .61 + depth * .51 + quadrant * .017,
    delay: (7 - number) * .012 + Number(upper) * .014,
    lane: near ? .82 : .48 + variation * .66,
    yaw: side * (.25 + ((number + quadrant) % 4) * .38),
    roll: side * (.32 + ((number * 3 + quadrant) % 5) * .19),
  };
}

function slotFor(item) {
  const flight = flightFor(item.entry.fdi);
  const restRoll = (flight.upper ? Math.PI : 0) + flight.roll;
  const rest = new Quaternion().setFromEuler(new Euler(.50,flight.yaw,restRoll,'ZXY'));
  return {
    item, fdi:item.entry.fdi, ...flight, restRoll, rest, inverseRest: rest.clone().invert(),
    crownCenter: item.crown.geometry.boundingBox.getCenter(new Vector3()),
    rootCenter: item.mesh.geometry.boundingBox.getCenter(new Vector3()),
    rootHeight: item.mesh.geometry.boundingBox.getSize(new Vector3()).y,
    crownMatrix: new Matrix4(), rootMatrix: new Matrix4(),
    screen: new Vector2(), radius: 0, focus: 0,
  };
}

/** Repose the actual registered crown/root pairs for one render pass. Both
 * surfaces travel on the same transform while their original shader uncovers
 * the roots. No mesh, texture, camera or light is duplicated for the clinic. */
export function createClinicTeeth(arch,signal) {
  const teeth = Array.from(arch.teeth.values(), slotFor);
  if (typeof arch.compact === 'boolean') {
    // A missing optional index file leaves the full story meshes usable.
    prepareFlightGeometry(teeth,arch.compact,signal).catch(() => {});
  }
  const backing = arch.object.getObjectByName('Discreet enamel-coloured smile contact backing');
  const smileCenter = arch.landmarks.smile().getCenter(new Vector3());
  const cameraToArch = new Matrix4(), matrix = new Matrix4();
  const cameraRotation = new Quaternion(), rotation = new Quaternion(), endRotation = new Quaternion();
  const angles = new Euler(0,0,0,'ZXY');
  const pivot = new Vector3(), position = new Vector3(), target = new Vector3(), scale = new Vector3();
  const projected = new Vector3(), offset = new Vector3();
  let selected = null, moving = false;

  function pointAt(x, y, toggle=false) {
    let hit = null, best = 1;
    for (const tooth of teeth) {
      if (!tooth.radius) continue;
      const distance = Math.hypot(x - tooth.screen.x, y - tooth.screen.y) / tooth.radius;
      if (distance < best) { best = distance; hit = tooth.fdi; }
    }
    if (toggle && hit === selected) hit = null;
    if (selected === hit) return false;
    selected = hit;
    return true;
  }
  function clearFocus() {
    if (selected === null) return false;
    selected = null;
    return true;
  }

  function render(renderer, scene, camera, release, approach, width, height, dt) {
    camera.updateMatrixWorld(true);
    arch.object.updateWorldMatrix(true,false);
    cameraToArch.copy(arch.object.matrixWorld).invert().multiply(camera.matrixWorld);
    cameraToArch.decompose(position,cameraRotation,scale);
    const worldScale = scale.y;
    const smileDepth = -projected.copy(smileCenter).applyMatrix4(arch.object.matrixWorld)
      .applyMatrix4(camera.matrixWorldInverse).z;
    const lens = camera.projectionMatrix.elements;
    const narrow = width < 700;
    const drift = approach < 0 ? .43 * Math.tanh(approach/.43) : approach;
    const previousBacking = backing?.material.opacity;
    const backingVisible = backing?.visible;
    if (backing) {
      backing.material.opacity *= 1 - smoothstep(release,0,.18);
      backing.visible = backingVisible && backing.material.opacity > .001;
    }
    moving = false;
    for (const tooth of teeth) {
      const { item, side, depth } = tooth;
      const { crown, mesh, smilePose } = item;
      tooth.previousGeometry = mesh.geometry;
      if (release >= .94 && tooth.flightGeometry) mesh.geometry = tooth.flightGeometry;
      tooth.crownMatrix.copy(crown.matrix); tooth.rootMatrix.copy(mesh.matrix);
      tooth.mix = item.smileMix.value; tooth.opacity = mesh.material.opacity;
      tooth.crownVisible = crown.visible; tooth.rootVisible = mesh.visible;
      tooth.crownShadow = crown.castShadow; tooth.rootShadow = mesh.castShadow;

      const t = smootherstep(release,tooth.delay,.94);
      // Reveal the root while its crown is just leaving the bite, before the
      // silhouettes separate enough for a partial root to read as a cut cap.
      const roots = smoothstep(release,.018 + tooth.delay * .28,.22 + tooth.delay * .45);
      // Use unwrapped trajectories during the breakup. They meet the scrolling
      // field with the same first derivative; the only wrap is well offscreen.
      const flight = tooth.phase + drift * tooth.speed;
      const travel = approach < 0 ? flight : flight % 1;
      const angle = tau * travel, swing = Math.sin(t * Math.PI);
      const active = selected === tooth.fdi && release > .73 ? 1 : 0;
      tooth.focus = MathUtils.damp(tooth.focus,active,18,dt);
      if (Math.abs(tooth.focus-active) < .002) tooth.focus = active;
      else moving = true;

      // These are positions on the actual shifted story camera sensor. Use
      // its principal point too: a rotated or zoomed smile must not recenter.
      const y = (travel - .5) * 4.65 + .035 * tooth.focus;
      const margin = tooth.lane + (narrow ? .06 : 0) +
        .18 * Math.sin(angle + tooth.yaw) + .08 * Math.cos(angle * 2 + tooth.roll);
      const x = side * (margin - smoothstep(Math.abs(y),.28,.97) * (1-depth) * .25);
      const z = Math.max(camera.near * 2, smileDepth * (1.45 - depth * .75 + .08 * Math.cos(angle)));
      const size = Math.min(height * (.061 + .31 * depth), width * (.085 + .31 * depth));
      const localScale = size / height * (2*z / lens[5]) * worldScale / tooth.rootHeight;
      target.set((x+lens[8])*z/lens[0], (y+lens[9])*z/lens[5], -z).applyMatrix4(cameraToArch);

      pivot.copy(tooth.crownCenter).lerp(tooth.rootCenter,roots);
      position.copy(pivot).applyMatrix4(smilePose.matrix).lerp(target,t);
      offset.set(side * .10 * swing * z/lens[0], (tooth.upper ? 1 : -1) * .17 * swing * z/lens[5],
        depth * .065 * swing * z).applyQuaternion(cameraRotation);
      position.addScaledVector(offset,worldScale);
      // Keep the seat-to-flight turn on one arc. Slerping directly to a moving
      // endpoint can reverse the shortest arc when that endpoint passes 180°.
      endRotation.copy(cameraRotation).multiply(tooth.rest);
      rotation.copy(smilePose.rotation).slerp(endRotation,t);
      const tilt = Math.cos(angle + tooth.yaw);
      endRotation.setFromEuler(angles.set(.50 + t * (.33 * tilt - tooth.focus * .18),
        tooth.yaw + t * (Math.sin(angle) * .79 + side * tooth.focus * .48),
        tooth.restRoll + t * .26 * tilt)).premultiply(tooth.inverseRest);
      rotation.multiply(endRotation);
      scale.setScalar(localScale).lerp(smilePose.scale,1-t);
      projected.copy(position).applyMatrix4(arch.object.matrixWorld).project(camera);
      tooth.screen.set((projected.x+1)*width*.5,(1-projected.y)*height*.5);
      tooth.radius = release > .73 ? Math.max(19,size * .48) : 0;
      position.sub(offset.copy(pivot).multiply(scale).applyQuaternion(rotation));
      matrix.compose(position,rotation,scale);
      crown.matrix.copy(matrix); mesh.matrix.copy(matrix);
      crown.matrixWorldNeedsUpdate = mesh.matrixWorldNeedsUpdate = true;

      const mix = 1 - roots;
      item.smileMix.value = mix;
      crown.visible = mix > item.crownThreshold;
      mesh.visible = roots > 0;
      mesh.material.opacity = lerp(1, .49 + .50 * depth, t);
      crown.castShadow = crown.visible && release < .46;
      mesh.castShadow = false;
    }
    // Let the seated contact shadow dissolve as the arches open. Once apart
    // the teeth cast no contact shadows, so no additional depth pass is needed.
    const shadow = scene.children.find(light => light.isDirectionalLight && light.castShadow)?.shadow;
    const shadowMap = renderer.shadowMap;
    const reuseShadow = shadowMap?.enabled && shadow && (shadow.map || release >= .13);
    const shadowAuto = shadowMap?.autoUpdate, shadowNeeds = shadowMap?.needsUpdate;
    const shadowStrength = shadow?.intensity;
    if (reuseShadow) {
      shadowMap.autoUpdate = shadowMap.needsUpdate = false;
      shadow.intensity *= 1 - smoothstep(release,0,.13);
    }
    try {
      renderer.info.reset();
      renderer.render(scene,camera);
    } finally {
      if (reuseShadow) {
        shadowMap.autoUpdate = shadowAuto; shadowMap.needsUpdate = shadowNeeds;
        shadow.intensity = shadowStrength;
      }
      if (backing) { backing.material.opacity = previousBacking; backing.visible = backingVisible; }
      for (const tooth of teeth) {
        const { item } = tooth, { crown, mesh } = item;
        mesh.geometry = tooth.previousGeometry;
        item.smileMix.value = tooth.mix;
        mesh.material.opacity = tooth.opacity;
        crown.visible = tooth.crownVisible; mesh.visible = tooth.rootVisible;
        crown.castShadow = tooth.crownShadow; mesh.castShadow = tooth.rootShadow;
        crown.matrix.copy(tooth.crownMatrix); mesh.matrix.copy(tooth.rootMatrix);
        crown.updateMatrixWorld(true); mesh.updateMatrixWorld(true);
      }
    }
    return moving;
  }
  function reset() {
    selected = null; moving = false;
    for (const tooth of teeth) { tooth.focus = 0; tooth.radius = 0; }
  }
  return { render, pointAt, clearFocus, reset };
}
