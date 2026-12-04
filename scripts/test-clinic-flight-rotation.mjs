import assert from 'node:assert/strict';
import { Box3, BoxGeometry, Group, MathUtils, Matrix4, Mesh, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { createSmileLayout } from '../src/experience/smile-layout.js';
import { createClinicTeeth } from '../src/clinic/floating-teeth.js';

// Use the production seat rotations. Only the bounds are needed to sample
// rotation, so this regression does not need to decode or render the GLBs.
const geometry = new BoxGeometry(.8,1.4,.8);
geometry.computeBoundingBox();
const teeth = new Map(), object = new Group(), scene = new Scene();
scene.add(object);
for (let quadrant=1; quadrant<=4; quadrant++) {
  for (let number=1; number<=7; number++) {
    const fdi = quadrant*10+number, crown = new Mesh(geometry), mesh = new Mesh(geometry);
    crown.matrixAutoUpdate = mesh.matrixAutoUpdate = false;
    object.add(crown,mesh);
    teeth.set(fdi,{entry:{fdi}, crown, mesh, matrix:new Matrix4(), smileMix:{value:1}, crownThreshold:.3});
  }
}
const bounds = new Box3();
for (const [fdi,matrix] of createSmileLayout(teeth)) {
  const item = teeth.get(fdi), rotation = new Quaternion(), scale = new Vector3();
  matrix.decompose(new Vector3(),rotation,scale);
  item.smilePose = {matrix,rotation,scale};
  item.mesh.matrix.copy(matrix); item.crown.matrix.copy(matrix);
  bounds.union(geometry.boundingBox.clone().applyMatrix4(matrix));
}
const camera = new PerspectiveCamera(35,390/844,.1,100);
const flight = createClinicTeeth({teeth,object,landmarks:{smile:()=>bounds}});
const steps = 600, p = new Vector3(), q = new Quaternion(), s = new Vector3();
const cameraTarget = bounds.getCenter(new Vector3());
for (const yaw of [0,.68,-.95]) {
  camera.position.set(12*Math.sin(yaw),1,12*Math.cos(yaw)).add(cameraTarget);
  camera.lookAt(cameraTarget);
  const previous = new Map(), midway = new Map();
  let step = 0, backwards = false, maxAngle = 0;
  const renderer = {info:{reset(){}},render() {
    for (const [id,{mesh}] of teeth) {
      mesh.matrix.decompose(p,q,s);
      if (previous.has(id)) maxAngle = Math.max(maxAngle,MathUtils.radToDeg(q.angleTo(previous.get(id))));
      previous.set(id,q.clone());
      if (step === steps/2) {
        if (backwards) assert.ok(q.angleTo(midway.get(id)) < 1e-6,`FDI ${id} retraces its forward pose`);
        else midway.set(id,q.clone());
      }
    }
  }};
  function sample() {
    const release = step/steps;
    flight.render(renderer,scene,camera,release,(release-1)*.68,390,844,1/60);
  }
  for (step=0; step<=steps; step++) sample();
  backwards = true;
  for (step=steps-1; step>=0; step--) sample();
  assert.ok(maxAngle < 2,`A 1/600 scroll step rotated a tooth by ${maxAngle.toFixed(2)}° at yaw ${yaw}`);
  console.log(`28 teeth, yaw ${yaw}, forward and reverse: maximum angular step ${maxAngle.toFixed(2)}°`);
}
