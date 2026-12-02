// Pure narrative/clinical invariants, independent of renderer, DOM, and frame rate.
import assert from 'node:assert/strict';
import { CLEANING_APPROACH, DENTAL_CHAPTERS, DENTAL_STORY, INTERDENTAL_CLEANING, STORY_TIMING, brushProgress } from '../src/experience/story-config.js';
import { getDentalChapter, sampleDentalStory, sampleInterdentalApproach, sampleInterdentalCleaning, sampleReducedDentalStory } from '../src/experience/dental-story.js';
import { createStoryAnatomy } from '../src/experience/story-anatomy.js';
import { DENTAL_ATLAS_TEETH } from '../src/experience/dental-atlas-data.js';

const atlas = [...DENTAL_ATLAS_TEETH.values()];
assert.equal(atlas.length, 28);
assert.equal(new Set(atlas.map(tooth => tooth.patientName)).size, 28);
const sourceTeeth = atlas.filter(tooth => tooth.fdi >= 21 && tooth.fdi <= 37);
assert.equal(new Set(sourceTeeth.map(tooth => tooth.landmark)).size, 14, 'Each anatomical model has its own identifying features');
assert.equal(new Set(sourceTeeth.map(tooth => tooth.fact)).size, 14);
const toothTypes = ['Rezák', 'Rezák', 'Očný zub', 'Črenový zub', 'Črenový zub', 'Stolička', 'Stolička'];
for (const [quadrant, location] of [[1, 'Horná pravá'], [2, 'Horná ľavá'], [3, 'Dolná ľavá'], [4, 'Dolná pravá']]) {
  for (const [index, type] of toothTypes.entries()) {
    const tooth = DENTAL_ATLAS_TEETH.get(quadrant * 10 + index + 1);
    assert.ok(tooth.patientName.startsWith(location + ' '));
    assert.equal(tooth.type, type);
    for (const field of ['name', 'landmark', 'fact', 'purpose']) assert.ok(tooth[field]?.trim());
    if (type === 'Očný zub') assert.ok(tooth.patientName.endsWith('trojka'));
  }
}

const eq = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} ≠ ${b}`);
const ids = ['dentition', 'assembly', 'hero', 'anatomy', 'map', 'closing'];
const visual = s => [s.sceneProgress, s.neighborsReveal, s.gapFocus, s.lowerReveal, s.upperReveal,
  s.assemblyReveal, s.locate36, s.toothExtraction, s.finaleReveal, s.assemblyCrownCoverage, s.finalCrownCoverage,
  s.mapLower, s.mapUpper, s.mapSite, s.plaqueDeposition, s.plaqueCoverage, s.cleaningProgress, { ...s.brushPose }];
const chapter = id => DENTAL_CHAPTERS.find(c => c.id === id);
const { identify, identified, background, lift, releaseNeighbors, returnNeighbors, reseat } = STORY_TIMING.teachingSite;
const [dissolveStart, dissolveEnd] = STORY_TIMING.assemblyCrowns;
const [returnStart, returnEnd] = STORY_TIMING.return;
const [finalDissolveStart, finalDissolveEnd] = STORY_TIMING.finalCrowns;
const [resultStart, resultEnd] = STORY_TIMING.result;
assert.deepEqual(DENTAL_CHAPTERS.map(c => c.id), ids);
assert.deepEqual(DENTAL_CHAPTERS.map(c => c.label), ['Celý chrup', 'Poloha šestky', 'Detail šestky', 'Stavba zuba', 'Mapa chrupu', 'Záverečný úsmev']);
for (const [i, c] of DENTAL_CHAPTERS.entries()) {
  assert.strictEqual(getDentalChapter(c.start), c);
  assert.strictEqual(getDentalChapter(c.at), c);
  if (i) assert.strictEqual(getDentalChapter(c.start - 1e-8), DENTAL_CHAPTERS[i - 1]);
  for (const fraction of [0, .01, .25, .75, .999999]) {
    const p = c.start + fraction * (c.end - c.start);
    const still = sampleReducedDentalStory(p);
    assert.deepEqual(visual(still), visual(sampleDentalStory(c.reducedAt)), `Stable reduced-motion ${c.id}`);
    assert.equal(still.chapterId, c.id);
    eq(still.progress, p, 'Raw navigation remains available in reduced motion');
  }
}
assert.equal(sampleDentalStory(-2).progress, 0);
assert.equal(sampleDentalStory(4).progress, 1);
assert.equal(sampleDentalStory(NaN).chapterId, 'dentition');
assert.equal(getDentalChapter(1).id, 'closing');
const {map} = STORY_TIMING;
const lowerFirst = sampleDentalStory(map.upper[0]);
assert.ok(lowerFirst.mapLower > 0 && lowerFirst.lowerReveal > 0);
assert.equal(lowerFirst.mapSite,0);
assert.equal(lowerFirst.mapUpper,0);
for (const at of [map.hold[0],map.at,map.hold[1]]) {
  const state=sampleDentalStory(at);
  assert.deepEqual([state.mapLower,state.mapUpper,state.finalCrownCoverage,state.brushVisibility],[1,1,1,0]);
}
const folding=sampleDentalStory((map.close[0]+map.close[1])/2);
assert.ok(folding.mapLower>0 && folding.mapLower<1 && folding.mapUpper===folding.mapLower);
assert.deepEqual([sampleDentalStory(1).mapLower,sampleDentalStory(1).mapUpper],[0,0]);

// Inspect the actual sampled axial path independently of its keyframe table.
// A retained maximum here is a test oracle; the sampler itself has no history.
let previous = sampleDentalStory(0), maxReach = 0, forwards = 0, backwards = 0, direction = 0;
let previousBrush = sampleInterdentalCleaning(0);
// Include each authored reversal even when the compressed working phase lands
// between evenly spaced test samples.
const samples = [...new Set([...Array.from({length:10000}, (_, i) => (i + 1) / 10000),
  ...DENTAL_STORY.brush.keys.map(([at]) => at)])].sort((a, b) => a - b);
for (const p of samples) {
  const s = sampleDentalStory(p);
  const demo = sampleInterdentalCleaning(p);
  assert.equal(s.brushVisibility, 0, 'Story scrolling never starts a cleaning demonstration');
  assert.deepEqual([s.gapFocus,s.mapSite],[0,0],'The main story never focuses or highlights the cleaning corridor');
  assert.deepEqual([s.plaqueVisibility,s.plaqueDeposition,s.cleaningProgress], [0,0,0], 'Only the optional cleaning lesson has disclosed plaque');
  assert.equal(s.resultVisibility, 0, 'Only the optional demonstration has a cleaning result');
  assert.equal(demo.chapter, INTERDENTAL_CLEANING);
  assert.deepEqual([demo.toothExtraction,demo.mapLower,demo.mapUpper,demo.plaqueVisibility], [0,0,0,1]);
  maxReach = Math.max(maxReach, demo.brushPose.insertion);
  for (const k of ['neighborsReveal', 'lowerReveal', 'upperReveal', 'plaqueDeposition', 'plaqueCoverage',
    'cleaningProgress', 'brushVisibility', 'brushAlignment', 'brushInsertion', 'brushStroke',
    'assemblyReveal', 'locate36', 'toothExtraction', 'finaleReveal', 'assemblyCrownCoverage', 'finalCrownCoverage']) {
    for (const state of [s, demo]) assert.ok(Number.isFinite(state[k]) && state[k] >= 0 && state[k] <= 1, `${k} is normalized`);
  }
  assert.ok(demo.cleaningProgress >= previousBrush.cleaningProgress);
  assert.ok(demo.cleaningProgress <= maxReach + 1e-9, 'Removal front may not outrun previous physical contact');
  if (demo.cleaningProgress > previousBrush.cleaningProgress + 1e-10) {
    assert.ok(demo.brushPose.visibility > .99 && demo.brushPose.phase === 'stroke', 'Only actual engaged passes remove plaque');
    assert.ok(demo.brushInsertion >= previousBrush.brushInsertion, 'Partial backoffs cannot clear new area');
  }
  if (p <= brushProgress(.56)) assert.equal(demo.cleaningProgress, 0);
  if (p < brushProgress(.68)) assert.ok(demo.cleaningProgress < 1);
  if (p >= brushProgress(.68)) assert.equal(demo.cleaningProgress, 1);
  if (p < brushProgress(.48) || p >= brushProgress(.72)) assert.equal(demo.brushVisibility, 0);
  assert.equal(s.openingFlight, false, 'Scroll never plays the introduction');
  if (p <= background[0]) assert.equal(s.assemblyReveal, 1, 'The molar is identified in the complete arch');
  if (p >= background[1]) assert.equal(s.assemblyReveal, 0, 'The background teeth recede from the lifting tooth');
  if (p <= releaseNeighbors[0] || p >= returnNeighbors[1]) assert.equal(s.neighborsReveal, 1);
  if (p >= releaseNeighbors[1] && p <= returnNeighbors[0]) assert.equal(s.neighborsReveal, 0);
  if (p >= dissolveEnd) assert.equal(s.assemblyCrownCoverage, 0, 'The tooth is shown in full during the approach');
  if (p >= identify[1] && p <= identified[0]) assert.equal(s.locate36, 1, 'The locator holds before the close-up');
  if (p <= lift[0] || p >= reseat[1]) assert.equal(s.toothExtraction, 0);
  if (p >= lift[0] && p <= lift[1]) assert.ok(s.toothExtraction >= previous.toothExtraction);
  if (p >= lift[1] && p <= reseat[0]) assert.equal(s.toothExtraction, 1, 'The molar holds its extracted pose during sectioning');
  if (p >= reseat[0] && p <= reseat[1]) assert.ok(s.toothExtraction <= previous.toothExtraction);
  if (demo.brushVisibility > 0) assert.equal(demo.toothExtraction, 0, 'The working head uses the registered seated molar');
  if (p < returnStart) assert.equal(s.finaleReveal, 0);
  if (p >= returnEnd) assert.equal(s.finaleReveal, 1, 'All teeth remain visible for the end hold');
  if (p < finalDissolveStart) assert.equal(s.finalCrownCoverage, 0);
  if (p >= finalDissolveEnd) assert.equal(s.finalCrownCoverage, 1);
  if (p > brushProgress(.56) && p <= brushProgress(.68)) {
    const delta = demo.brushInsertion - previousBrush.brushInsertion;
    const sign = Math.sign(delta);
    if (sign && sign !== direction) { if (sign > 0) forwards++; else backwards++; direction = sign; }
  }
  previous = s;
  previousBrush = demo;
}
assert.deepEqual([forwards, backwards], [3, 2], 'Three forward passes, with two partial returns before complete withdrawal');

const assembly = sampleDentalStory((dissolveStart + dissolveEnd) / 2);
assert.ok(assembly.assemblyCrownCoverage > 0 && assembly.assemblyCrownCoverage < 1);
assert.equal(chapter('dentition').at, 0, 'The first settled screen is the atlas');
assert.equal(sampleDentalStory(chapter('dentition').at).assemblyCrownCoverage, 1);
assert.equal(sampleDentalStory(chapter('assembly').at).assemblyReveal, 1, 'Chapter two identifies the molar among the surrounding teeth');
assert.equal(sampleDentalStory(chapter('assembly').at).locate36, 1);
const hero = sampleDentalStory(chapter('hero').at);
assert.equal(hero.assemblyReveal, 0, 'Chapter three has released the opening arch');
assert.equal(hero.assemblyCrownCoverage, 0, 'Chapter three uses the original rooted tooth');
assert.equal(hero.toothExtraction, 1);
assert.equal(hero.neighborsReveal, 0);
const anatomy = sampleDentalStory(chapter('anatomy').at);
assert.equal(anatomy.chapter.title, 'Čo je vo vnútri zuba?');
assert.equal(anatomy.cleaningProgress, 0);
assert.equal(anatomy.brushVisibility, 0);
assert.equal(anatomy.neighborsReveal, 0);
assert.equal(reseat[0], STORY_TIMING.anatomy.close[1], 'The section closes before the molar moves back to its seat');
assert.equal(anatomy.plaqueDeposition, 0);
assert.equal(sampleDentalStory(reseat[0]).toothExtraction, 1);
assert.equal(sampleDentalStory(reseat[1]).toothExtraction, 0);
assert.equal(sampleDentalStory(chapter('anatomy').end).chapterId, 'map');
const seated=sampleDentalStory(reseat[1]);
assert.equal(seated.mapLower,0,'The map starts unfolding only once the molar is seated');
assert.ok(seated.neighborsReveal===1 && seated.lowerReveal>.5,'The seated molar returns to a broad lower arch');
const approachStops=[0,...CLEANING_APPROACH.identify,...CLEANING_APPROACH.gap,...CLEANING_APPROACH.working];
const arrival=approachStops.map(p=>sampleInterdentalApproach(p));
assert.deepEqual(approachStops.toReversed().map(p=>sampleInterdentalApproach(p)).reverse(),arrival);
for(const state of arrival){
  assert.equal(state.toothExtraction,0,'Cleaning approaches the actual seated molar');
  assert.deepEqual([state.brushVisibility,state.cleaningProgress,state.mapLower,state.mapUpper],[0,0,0,0]);
}
assert.deepEqual([arrival[0].assemblyCrownCoverage,arrival[0].assemblyClosure,arrival[0].assemblyReveal],[1,1,1]);
for(const state of arrival.slice(1,3))assert.deepEqual([state.mapSite,state.assemblyReveal,state.plaqueDeposition],[1,1,0]);
for(const state of arrival.slice(3))assert.deepEqual([state.mapSite,state.assemblyReveal,state.gapFocus],[0,0,1]);
assert.equal(arrival[3].plaqueDeposition,0);
assert.equal(arrival[4].plaqueDeposition,1);
assert.deepEqual(arrival.at(-1),sampleInterdentalCleaning(0),'The end of the approach is the exact starting pose of the working site');
const clean = sampleInterdentalCleaning((resultStart + resultEnd) / 2);
assert.equal(clean.plaqueCoverage, 0, 'Depicted reachable subset has been swept');
assert.equal(clean.plaqueDeposition, 1, 'Unreached spatial patches can remain; do not globally fade plaque');
const reducedMap = sampleReducedDentalStory(map.start), reducedAnatomy = sampleReducedDentalStory(chapter('anatomy').start);
assert.equal(reducedMap.sceneProgress,map.at);
assert.equal(reducedAnatomy.sceneProgress, chapter('anatomy').reducedAt); assert.equal(reducedAnatomy.cleaningProgress, 0);
const heldBrush = sampleInterdentalCleaning(INTERDENTAL_CLEANING.reducedAt);
assert.equal(heldBrush.brushVisibility, 1); assert.ok(heldBrush.brushInsertion > .6);
assert.ok(heldBrush.cleaningProgress > 0 && heldBrush.cleaningProgress < 1);
assert.equal(clean.resultVisibility, 1);
assert.equal(sampleReducedDentalStory(1).finalCrownCoverage, 1);

// Reuse one output in deliberately discontinuous and reverse order. This catches
// retained brush poses/removal after a seek, including mode changes mid-story.
const fresh = Array.from({length: 501}, (_, i) => sampleDentalStory(i / 500));
const reusable = {}, pose = sampleDentalStory(1, reusable).brushPose;
for (const i of [...fresh.keys()].reverse().concat([8, 499, 120, 351, 310, 20, 340, 0])) {
  sampleReducedDentalStory((i + 137) % 501 / 500, reusable);
  sampleInterdentalCleaning(INTERDENTAL_CLEANING.at, reusable);
  sampleInterdentalApproach(i/500,reusable);
  assert.strictEqual(sampleDentalStory(i / 500, reusable), reusable);
  assert.strictEqual(reusable.brushPose, pose);
  assert.deepEqual(reusable, fresh[i], 'One absolute story position always reconstructs the same scene');
}

const anatomyController = createStoryAnatomy();
const atLayer = (progress, now = 0, reducedMotion = false) =>
  ({ ...anatomyController.update({ progress, now, reducedMotion }) });
const layers = [
  [STORY_TIMING.anatomy.enamel[0], 'whole', 0],
  [STORY_TIMING.anatomy.enamel[1], 'enamel', 1],
  [STORY_TIMING.anatomy.dentin[1], 'dentin', 2],
  [STORY_TIMING.anatomy.pulp[1], 'pulp', 3],
];
const forwardLayers = layers.map(([at, layer, amount]) => {
  const state = atLayer(at);
  assert.equal(state.layer, layer);
  assert.equal(state.amount, amount);
  assert.equal(state.cut > 0, amount > 0);
  return state;
});
assert.deepEqual(layers.toReversed().map(([at]) => atLayer(at)).reverse(), forwardLayers,
  'The anatomy section is identical in reverse');
const closingAt = (STORY_TIMING.anatomy.close[0] + STORY_TIMING.anatomy.close[1]) / 2;
assert.ok(atLayer(closingAt).cut > 0 && atLayer(closingAt).cut < 1, 'The cut closes before the molar returns to the arch');
assert.equal(atLayer(STORY_TIMING.anatomy.close[1]).cut, 0);
atLayer(chapter('anatomy').at);
anatomyController.select('enamel', 100);
const midBlend = atLayer(chapter('anatomy').at, 330);
assert.ok(midBlend.moving && midBlend.manual && midBlend.amount > 1 && midBlend.amount < 3);
assert.equal(atLayer(chapter('anatomy').at, 800).amount, 1);
assert.equal(atLayer(chapter('anatomy').at, 800).highlight, 'enamel', 'The preset identifies its own visible surface');
anatomyController.follow(801);
assert.equal(atLayer(chapter('anatomy').at, 801, true).amount, 3);
assert.equal(atLayer(map.start, 802).manual, false);

const anatomyAt = chapter('anatomy').at;
atLayer(anatomyAt, 900);
for (const level of [0, .24, .67, 1, 1.64, 2, 2.82, 3, 2.39, 1.27, .42, 0]) {
  anatomyController.scrub(level);
  const state = atLayer(anatomyAt, 900);
  eq(state.amount, level, 'Scrubbing renders fractional amounts immediately in both directions');
  eq(state.cut, Math.min(1, level), 'Scrubbing keeps amount and cut together');
  assert.equal(state.preset, layers[Math.round(level)][1]);
  assert.ok(state.manual && !state.moving);
}
anatomyController.scrub(2.36);
const exposed = atLayer(anatomyAt, 902);
anatomyController.inspect('enamel');
const inspected = atLayer(anatomyAt, 903);
assert.equal(inspected.layer, 'enamel');
assert.equal(inspected.highlight, 'enamel');
assert.equal(inspected.preset, 'dentin');
eq(inspected.amount, exposed.amount, 'Inspecting a visible layer leaves the slider unchanged');
eq(inspected.cut, exposed.cut, 'Inspecting a visible layer leaves the cut unchanged');
anatomyController.follow(910);
const handedBack = atLayer(anatomyAt, 910);
eq(handedBack.amount, exposed.amount, 'Returning to scroll starts from the displayed section');
assert.ok(!handedBack.manual && handedBack.moving && handedBack.highlight === null);
assert.equal(atLayer(anatomyAt, 1370).amount, 3);
anatomyController.inspect('pulp');
assert.equal(atLayer(STORY_TIMING.anatomy.close[0] + .002, 1380).highlight, 'pulp',
  'Inspection persists through a moving reveal while the layer can remain visible');
assert.equal(atLayer(closingAt, 1390).highlight, null, 'Inspection clears when the selected pulp is covered');
atLayer(closingAt, 1400);
anatomyController.scrub(3);
assert.equal(atLayer(closingAt, 1400).amount, 3, 'The full range remains usable on the closing beat');
const almostClosed = atLayer((closingAt + STORY_TIMING.anatomy.close[1]) / 2, 1410);
assert.ok(almostClosed.cut > 0 && almostClosed.cut < 1, 'Scroll can still close a manually reopened section');
const afterChapter = atLayer(map.start, 1500);
assert.deepEqual([afterChapter.amount, afterChapter.cut, afterChapter.highlight, afterChapter.manual], [0, 0, null, false]);
assert.equal(atLayer(anatomyAt, 1510).manual, false, 'A direct return reconstructs the guided section');

console.log('Dental story: six chapters, reversible optional cleaning approach, brush clock, anatomy and occlusal map passed.');
