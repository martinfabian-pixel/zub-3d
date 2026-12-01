import { DENTAL_CHAPTERS, DENTAL_STORY as story, INTERDENTAL_CLEANING, STORY_TIMING as timing } from './story-config.js';
import { flightReveal } from './floating-teeth.js';

const unit = p => typeof p === 'number' && !Number.isNaN(p) ? Math.max(0, Math.min(1, p)) : 0;
const smooth = (a, b, p) => { const t = unit((p - a) / (b - a)); return t * t * (3 - 2 * t); };
const ramp = (range, p) => smooth(range[0], range[1], p);

function indexAt(p) {
  for (let i = DENTAL_CHAPTERS.length - 1; i > 0; --i) if (p >= DENTAL_CHAPTERS[i].start) return i;
  return 0;
}

/** Half-open chapter intervals; the final one includes progress 1. */
export function getDentalChapter(progress) {
  return DENTAL_CHAPTERS[indexAt(unit(progress))];
}

export function sampleToothExtraction(p) {
  return ramp(timing.teachingSite.lift, p) * (1 - ramp(timing.teachingSite.reseat, p));
}

function sampleBrush(p, pose) {
  const {keys, appear, align, work, withdraw, fade} = story.brush;
  // Evaluate the absolute path, never advance an animation or keep a previous
  // maximum. Completed keyframes give the furthest tip reach even after seeks.
  let insertion = 0, stroke = 0, maxReach = 0;
  for (let i = 1; i < keys.length; ++i) {
    const a = keys[i - 1], b = keys[i];
    if (p < a[0]) break;
    if (p >= b[0]) {
      insertion = b[1]; stroke = b[2]; maxReach = Math.max(maxReach, insertion);
    } else {
      const t = smooth(a[0], b[0], p);
      insertion = a[1] + (b[1] - a[1]) * t;
      stroke = a[2] + (b[2] - a[2]) * t;
      maxReach = Math.max(maxReach, insertion);
      break;
    }
  }
  pose.visibility = ramp(appear, p) * (1 - ramp(fade, p));
  pose.alignment = ramp(align, p) * (1 - smooth(withdraw[1], fade[1], p));
  pose.insertion = insertion; // Complete axial travel, including backoffs and withdrawal.
  pose.stroke = stroke;       // Articulation signal, not additional axial displacement.
  pose.withdrawal = ramp(withdraw, p);
  pose.phase = p < appear[0] || p >= fade[1] ? 'hidden' : p < align[1] ? 'align'
    : p < work[0] ? 'insert' : p <= work[1] ? 'stroke' : 'withdraw';
  // The first 10% of travel brings the tip to the beginning of the depicted
  // plaque patch. Working front can never exceed the furthest physical reach.
  return unit((maxReach - keys[1][1]) / (1 - keys[1][1]));
}

function evaluate(progress, reduced, out, sceneLimit=1, mode='story') {
  const openingFlight = mode === 'opening', cleaning = mode === 'cleaning';
  const raw = unit(progress), index = cleaning ? -1 : indexAt(raw);
  const ch = cleaning ? INTERDENTAL_CLEANING : DENTAL_CHAPTERS[index];
  const p = cleaning ? timing.manualCamera : reduced ? Math.min(ch.reducedAt,sceneLimit) : raw;
  out.progress = raw;
  out.sceneProgress = p;
  out.chapterIndex = index;
  out.chapterId = ch.id;
  out.chapter = ch;
  out.chapterProgress = unit((raw - ch.start) / (ch.end - ch.start));
  const site = timing.teachingSite;
  out.neighborsReveal = openingFlight ? flightReveal(p)
    : 1 - ramp(site.releaseNeighbors,p) + ramp(site.returnNeighbors,p);
  out.gapFocus = ramp(story.gapFocus, p) * (1 - ramp(story.gapRelease, p));
  out.lowerReveal = ramp(story.lower, p);
  out.upperReveal = ramp(story.upper, p);
  out.finaleReveal = Math.max(out.lowerReveal,out.upperReveal);
  out.openingFlight = openingFlight;
  out.assemblyReveal = openingFlight ? flightReveal(p) : 1 - ramp(timing.teachingSite.background,p);
  out.assemblyCrownCoverage = 1 - ramp(timing.assemblyCrowns,p);
  out.finalCrownCoverage = ramp(timing.finalCrowns,p);
  const unfold = 1 - ramp(timing.map.close, p);
  out.mapLower = ramp(timing.map.lower, p) * unfold;
  out.mapUpper = ramp(timing.map.upper, p) * unfold;
  out.mapSite = smooth(timing.manualCamera,timing.map.lower[0],p) * (1-ramp(timing.map.upper,p));
  out.toothExtraction = openingFlight ? 0 : sampleToothExtraction(p);
  out.locate36 = openingFlight ? 0 : ramp(site.crownLocator,p) * (1 - ramp(site.identified,p));
  const [resultStart,resultEnd] = timing.result;
  const fade = (resultEnd-resultStart)*.25;
  out.resultVisibility = cleaning ? smooth(resultStart,resultStart+fade,raw) * (1-smooth(resultEnd-fade,resultEnd,raw)) : 0;
  out.finalSmile = ramp(timing.finalCopy,p);
  out.plaqueDeposition = ramp(story.deposition, p);
  out.plaqueVisibility = 1 - ramp(story.plaqueExit, p);
  const pose = out.brushPose ?? (out.brushPose = {});
  out.cleaningProgress = sampleBrush(cleaning ? raw : 0, pose);
  // Remaining fraction in the reachable subset only; NOT the full biofilm's
  // opacity. The renderer applies plaqueDeposition and a spatial bristle-reach
  // mask; sites outside that mask keep their deposited plaque even at p = 1.
  out.plaqueCoverage = out.plaqueDeposition * (1 - out.cleaningProgress);
  out.brushVisibility = pose.visibility; out.brushAlignment = pose.alignment;
  out.brushInsertion = pose.insertion; out.brushStroke = pose.stroke; out.brushPhase = pose.phase;
  return out;
}

/** Pure absolute sampling. With an optional reusable output, no frame allocations. */
export function sampleDentalStory(progress, out = {}) { return evaluate(progress, false, out); }

/** A separate playback clock drives the bristles while the teaching site stays seated. */
export function sampleInterdentalCleaning(clock, out = {}) { return evaluate(clock, false, out, 1, 'cleaning'); }

/** The opening reuses its authored flight independently of the teaching-molar lift. */
export function sampleOpeningDentalStory(progress, out = {}) { return evaluate(progress, false, out, 1, 'opening'); }

/** Raw scroll selects a settled view for each reduced-motion chapter. */
export function sampleReducedDentalStory(progress, out = {}, sceneLimit=1) { return evaluate(progress, true, out, sceneLimit); }
