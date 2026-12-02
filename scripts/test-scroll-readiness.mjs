import assert from 'node:assert/strict';
import { createScrollReadiness } from '../src/experience/scroll-readiness.js';
import { DENTAL_CHAPTERS } from '../src/experience/story-config.js';

const openingStop = 0;
const intermediateStop = DENTAL_CHAPTERS.find(chapter => chapter.id === 'anatomy').start;
const mapAt = DENTAL_CHAPTERS.find(c => c.id==='map').at;
const gate = createScrollReadiness(openingStop);
assert.deepEqual(gate.sample(.9), { progress: openingStop, blocked: true });
assert.deepEqual(gate.sample(openingStop), { progress: openingStop, blocked: false });
assert.equal(gate.pendingTarget, null, 'native flings are not queued');
assert.equal(gate.advance(1), null, 'loading the opening smile never replays a native fling');
assert.deepEqual(gate.sample(openingStop), { progress: openingStop, blocked: false });
assert.deepEqual(gate.sample(mapAt), { progress: mapAt, blocked: false });

const journey = createScrollReadiness(openingStop);
assert.equal(journey.plan(mapAt), openingStop, 'button travel starts up to the available point');
assert.equal(journey.pendingTarget, mapAt);
assert.equal(journey.advance(intermediateStop), intermediateStop, 'advance the same journey to the next gate');
assert.equal(journey.pendingTarget, mapAt);
assert.equal(journey.advance(openingStop), null, 'a stale load notification cannot rewind readiness');
assert.equal(journey.limit, intermediateStop);
assert.equal(journey.advance(1), mapAt);
assert.equal(journey.pendingTarget, null);
assert.equal(journey.advance(1), null, 'the requested stop is delivered once');

const cancellation = createScrollReadiness(openingStop);
assert.equal(cancellation.plan(mapAt), openingStop);
cancellation.cancel();
assert.equal(cancellation.advance(intermediateStop), null);
assert.equal(cancellation.plan(1), intermediateStop);
assert.equal(cancellation.plan(.17), .17, 'a new destination replaces the blocked one');
assert.equal(cancellation.advance(1), null);
assert.deepEqual(cancellation.sample(-.5), { progress: 0, blocked: false });
assert.deepEqual(cancellation.sample(2), { progress: 1, blocked: false });

console.log('Scroll readiness: native overruns discarded, explicit navigation resumes through checkpoints, and cancellation preserved.');
