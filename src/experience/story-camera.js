import { Box3, MathUtils, Vector3 } from 'three';
import { CLEANING_APPROACH, DENTAL_CHAPTERS, DENTAL_STORY, STORY_TIMING } from './story-config.js';
import { sampleToothExtraction } from './dental-story.js';
import { flightProgress } from './floating-teeth.js';

const molarOffset = new Vector3(...DENTAL_STORY.extractionOffset);

function followTeachingMolar(target, progress) {
  target.addScaledVector(molarOffset, sampleToothExtraction(progress));
}

function region(center, halfExtent) {
  return new Box3(center.clone().sub(halfExtent), center.clone().add(halfExtent));
}

function toothFrames(base, keys, range) {
  const direction=base.camera.directions.hero;
  const padding=base.camera.padding?.hero, portraitPadding=base.camera.portraitPadding?.hero;
  return keys.map((key,index)=>({key,at:range[index],landmark:'hero',direction,padding,portraitPadding}));
}

function flightFrames(base, settings) {
  // Use the smile's lens throughout the gather. Once the rooted arches
  // settle, the optical centre, distance and angle match the live atlas.
  // Only the teeth should change silhouette during the crown handover.
  return [
    ['flight-lift', .820, [.63,.19,1], 10.6],
    ['flight-entry', .844, [.55,.16,1], 12.1],
    ['flight-pass', .884, [.44,.13,1], 13.4],
    ['flight-arc', .907, [.31,.10,1], 12.1],
    ['flight-approach', .931, [.17,.06,1], 9.8],
    ['flight-seat', .969, settings.smileDirection, settings.smileDistanceCm],
  ].reverse().map(([key,at,direction,distance])=>({
    ...archFrame(base,settings,{key,at:flightProgress(at)}),direction,distance,
  }));
}

export function createIntroCameraOptions(base) {
  return { ...base.camera,keyframes:openingFrames(base,base.storyCamera,true) };
}

function archFrame(base,settings,{key,at,roots=false}) {
  return {key,at,landmark:roots?'full':'smile',
    direction:roots?base.camera.directions.full:settings.smileDirection,
    distance:roots?undefined:settings.smileDistanceCm,
    portraitFitAspect:roots?undefined:2.20};
}

function openingFrames(base,settings,roots) {
  const [atlasStart,atlasEnd]=STORY_TIMING.atlas;
  return [
    archFrame(base,settings,{key:'atlas-open',at:atlasStart,roots}),
    archFrame(base,settings,{key:'atlas-hold',at:atlasEnd,roots}),
  ];
}

function isolatedToothFrames(base,entryAt) {
  const boundary=DENTAL_CHAPTERS.find(chapter=>chapter.id==='hero').start;
  const transition=toothFrames(base,['isolated-tooth','transition-hold'],[entryAt,boundary])
    .map(frame=>({...frame,framing:'transition-tooth'}));
  return [...transition,...toothFrames(base,['hero','hero-hold'],STORY_TIMING.heroHold)];
}

function siteApproachFrames() {
  const locate={landmark:'neighbors',direction:[.98,.32,.82],distance:8.2,framing:'locate-molar'};
  const isolated={landmark:'hero',direction:[.96,.41,.40],framing:'teaching-molar'};
  return [
    {key:'find-six',at:STORY_TIMING.teachingSite.identify[1],...locate},
    {key:'hold-six',at:STORY_TIMING.teachingSite.identified[0],...locate},
    {key:'isolated-six',at:STORY_TIMING.teachingSite.lift[1],...isolated},
    // A single, held optical setup from the first full silhouette through
    // enamel, dentin and pulp. Manual orbit still pivots on the lifted molar.
    {key:'section-closed',at:STORY_TIMING.teachingSite.reseat[0],...isolated},
  ];
}

// The introduction still finishes front-on. Only subsequent story scroll
// turns the assembled arch, so its patient-left buccal faces become visible
// before the camera singles out 36 or moves closer.
function teachingOpeningFrames(base,settings,roots) {
  const site=STORY_TIMING.teachingSite;
  const full=(key,at)=>archFrame(base,settings,{key,at,roots});
  const oblique={...full('survey-left',site.smileTurn[1]),direction:[.98,.24,.82],distance:8.45,padding:1.22};
  return [full('atlas-open',0),full('atlas-hold',site.smileTurn[0]),oblique,
    {...oblique,key:'survey-hold',at:STORY_TIMING.atlas[1]}];
}

export function createOpeningCameraOptions(base,{compact=false}={}) {
  const settings=compact?{...base.storyCamera,...base.storyCamera.compact}:base.storyCamera;
  // This is also the physical camera used to photograph the transparent loading still.
  const molarFrames=isolatedToothFrames(base,STORY_TIMING.flight[1]).map(frame=>({
    ...frame,direction:[1,.56,.44],distance:7.2,minimumFitAspect:1,centerTarget:true,
  }));
  return {...base.camera,keyframes:[...openingFrames(base,settings,false),
    ...flightFrames(base,settings),...molarFrames]};
}

export function createStoryCameraConfig(site, base, { finalView = 'smile', compact = false, crownsReady = true } = {}) {
  const settings = compact ? { ...base.storyCamera, ...base.storyCamera.compact } : base.storyCamera;
  const roots=finalView==='anatomy'||!crownsReady;
  const keyframes=[
    ...teachingOpeningFrames(base,settings,roots),...siteApproachFrames(),
    // As the molar returns, pull back to its entire lower arch. The hinges
    // open only after the tooth is seated, in either direction of travel.
    {key:'map-arch',at:STORY_TIMING.teachingSite.reseat[1],landmark:'arch',direction:[.58,.62,1]},
    {key:'map-lower-first',at:STORY_TIMING.map.lower[1],landmark:'mapLower',direction:[.14,.12,1],targetOffset:[0,.84,0]},
    {key:'map-open',at:STORY_TIMING.map.hold[0],landmark:'map',direction:[0,0,1]},
    {key:'map-hold',at:STORY_TIMING.map.hold[1],landmark:'map',direction:[0,0,1]},
  ];
  for (const [i,key] of ['final-smile','final-hold'].entries()) {
    const frame=archFrame(base,settings,{key,at:STORY_TIMING.finalHold[i],roots:!crownsReady});
    if(crownsReady)frame.framing='final-smile';
    keyframes.push(frame);
  }
  const camera={...base.camera,keyframes,followTarget:followTeachingMolar};
  if(!site)return {landmarks:{},camera};
  // The first actual bilateral bristle contact, looking in from the cheek.
  // Use the matching LOD measurements. This is the landmark for BOTH the
  // incoming camera and the working head, including manual cleaning.
  const contactKey=compact?'contactsMobile':'contacts';
  const bilateral=site.brush.centerline.find(row=>[36,37].every(fdi=>
    row[contactKey]?.some(wall=>wall.fdi===fdi && wall.distanceMm<=site.brush.dimensionsMm.bristleRadius)));
  if(!bilateral)throw new Error('The teaching camera requires a measured bilateral brush contact.');
  const contact=new Vector3().fromArray(bilateral.position);
  const buccal = new Vector3().fromArray(site.basisWorld.buccal);
  const occlusal = new Vector3().fromArray(site.basisWorld.occlusal);
  const distal = new Vector3().fromArray(site.basisWorld['36DistalToward37']);
  // From the cheek and just distal, the two proximal walls separate in
  // projection. Lower the lens slightly to see beneath the contact point.
  const lateral=buccal.addScaledVector(distal, Math.tan(MathUtils.degToRad(settings.workingAzimuth))).normalize();
  const spaceDirection=lateral.clone().addScaledVector(occlusal, Math.tan(MathUtils.degToRad(4))).normalize().toArray();
  const brushDirection=lateral.clone().addScaledVector(occlusal, Math.tan(MathUtils.degToRad(settings.workingElevation))).normalize().toArray();
  const landmarks = {
    space: region(contact, new Vector3(0.35, 0.35, 0.49)),
    cleaning: region(contact, new Vector3(0.19, 0.13, 0.21)),
  };
  const {identify,gap,working}=CLEANING_APPROACH;
  const siteFrame={landmark:'neighbors',direction:[.98,.32,.82],distance:8.2,framing:'locate-molar'};
  const gapFrame={landmark:'space',direction:spaceDirection,distance:settings.spaceDistanceCm,centerTarget:true};
  const cleaningFrame={landmark:'cleaning', direction:brushDirection, distance:settings.cleaningDistanceCm,
    minimumFitAspect:.72, centerTarget:true};
  const cleaningCamera={...base.camera,keyframes:[
    archFrame(base,settings,{key:'cleaning-overview',at:0,roots:!crownsReady}),
    {...siteFrame,key:'cleaning-identify',at:identify[0]}, {...siteFrame,key:'cleaning-identify-hold',at:identify[1]},
    {...gapFrame,key:'cleaning-gap',at:gap[0]}, {...gapFrame,key:'cleaning-gap-hold',at:gap[1]},
    {...cleaningFrame,key:'cleaning-work',at:working[0]}, {...cleaningFrame,key:'cleaning-hold',at:working[1]},
  ]};
  return { landmarks, camera, cleaningCamera };
}
