import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { enterStory, mouseDrag, touchDrag, pinchOut, wheelOnCanvas, projectedFootprints, restingRaster } from './browser-camera-probes.mjs';
import { DENTAL_CHAPTERS, DENTAL_STORY, STORY_TIMING } from '../src/experience/story-config.js';
import { sampleDentalStory } from '../src/experience/dental-story.js';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const url=process.env.DENTAL_STORY_TEST_URL||'http://127.0.0.1:4173/';
const out=process.env.DENTAL_STORY_REVIEW_DIR||'../professional-review/tooth-approach-review';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const results=[];
const atlasIndex=DENTAL_CHAPTERS.findIndex(chapter=>chapter.id==='dentition');
const atlasAt=DENTAL_CHAPTERS[atlasIndex].at;
const [atlasChapter,assemblyChapter,heroChapter]=DENTAL_CHAPTERS;
const plaqueAt=DENTAL_CHAPTERS.find(chapter=>chapter.id==='plaque').at;
const [dissolveFrom,dissolveTo]=STORY_TIMING.assemblyCrowns;
const dissolveAt=fraction=>dissolveFrom+(dissolveTo-dissolveFrom)*fraction;
const seatedAt=assemblyChapter.at;
const liftedAt=heroChapter.at;
try {
 for(const [width,height] of [[1440,900],[390,844]]) {
  const mobile=width<700;
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await page.goto(url+'?qa=1',{waitUntil:'domcontentloaded'});
  await enterStory(page);
  await page.waitForFunction(()=>window.__dentalExperience?.report().assetsReady,null,{timeout:90000});
  await page.locator('#journey-startup').waitFor({state:'hidden'});
  assert.equal(await page.locator('#journey-step-number').innerText(),'01 / 08');
  assert.equal(await page.evaluate(()=>window.__dentalExperience.report().story.chapterId),'dentition');
  assert.equal(await page.locator('#journey-title').innerText(),'Celý chrup.');
  assert.equal(await page.locator('#journey-hero-explore').isVisible(),false);
  async function seek(progress) {
   await page.evaluate(p=>{const r=document.querySelector('#dental-journey').getBoundingClientRect();
    const h=document.querySelector('#journey-stage').clientHeight;
    window.scrollTo({top:scrollY+r.top+(r.height-h)*p,behavior:'instant'});},progress);
   await page.waitForFunction(p=>{const r=window.__dentalExperience.report();
    return Math.abs(r.progress-p)<.002&&Math.abs(r.renderProgress-r.storyProgress)<.00002;},progress,{timeout:15000});
  }
  const smile=await readState();
  expectMeshes(smile,28,0);
  assert.equal(smile.crownMix,1);
  assert.equal(smile.backingVisible,true);
  assert.equal(smile.backingOpacity,1);
  await page.screenshot({path:`${out}/${width}-smile.png`});

  // The last lower incisors used to flash back for one or two draws:
  // their JS easing was below one while their WebGL uniform rounded up.
  const finalPixels=await page.evaluate(state=>{
    const {arch,renderer,scene,rig}=window.__dentalExperience;
    const gl=renderer.getContext(), width=gl.drawingBufferWidth, height=gl.drawingBufferHeight;
    function draw(mix){
      arch.setState({...state,assemblyCrownCoverage:mix});
      renderer.render(scene,rig.camera);
      const pixels=new Uint8Array(width*height*4);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    }
    const reference=draw(1);
    let bottom=height;
    for(let y=0;y<height&&bottom===height;y++)for(let x=0;x<width;x++){
      if(reference[(y*width+x)*4+3]>128){bottom=y;break;}
    }
    const near=draw(.99997);
    let below=0;
    for(let i=3;i<(bottom-2)*width*4;i+=4)if(near[i]>128)below++;
    const stray=[...arch.teeth.values()].filter(t=>t.mesh.visible&&Math.fround(t.smileMix.value)===1).map(t=>t.entry.fdi);
    arch.setState(state);
    return {bottom,height,below,stray};
  },sampleDentalStory(atlasAt));
  assert.ok(finalPixels.bottom>0&&finalPixels.bottom<finalPixels.height);
  assert.deepEqual(finalPixels.stray,[],'A fully covered root is hidden in CPU and GPU precision');
  assert.equal(finalPixels.below,0,'No incisor root reappears below the seated smile on its last moving frame');

  const motion=await page.evaluate(async({start,end})=>{
   const box=document.querySelector('#dental-journey').getBoundingClientRect();
   const length=box.height-document.querySelector('#journey-stage').clientHeight,base=scrollY+box.top;
   const intervals=[];let previous=0;
   for(let i=0;i<=120;i++) {
    const time=await new Promise(requestAnimationFrame);
    if(previous)intervals.push(time-previous);
    previous=time;
    scrollTo({top:base+length*(start+(end-start)*i/120),behavior:'instant'});
   }
   intervals.sort((a,b)=>a-b);
   return {samples:intervals.length,p50Ms:intervals[60],p95Ms:intervals[114],over33ms:intervals.filter(v=>v>33.4).length};
  },{start:atlasAt,end:assemblyChapter.at});
  async function readState() {
   const state=await page.evaluate(()=>{
    const {arch,report}=window.__dentalExperience,r=report(),teeth=[...arch.teeth.values()];
    const backing=arch.object.getObjectByName('Discreet enamel-coloured smile contact backing');
    return {chapter:r.story.chapterId,crownMix:arch.crownMix,
     crowns:teeth.filter(t=>t.crown?.visible).length,anatomy:teeth.filter(t=>t.mesh?.visible).length,
     coveredSeats:teeth.filter(t=>t.crown?.visible||t.mesh?.visible).length,
     crownIds:teeth.filter(t=>t.crown?.visible).map(t=>t.entry.fdi),
     healthy:teeth.every(t=>!t.mesh.geometry.hasAttribute('lesionRegion')&&!t.mesh.geometry.morphAttributes.position?.length),
     backingVisible:backing?.visible??false,backingOpacity:backing?.material.opacity??0,
     fdis:teeth.map(t=>t.entry.fdi),matrices:teeth.map(t=>t.mesh.matrix.toArray()),
     crownMatrices:teeth.map(t=>t.crown?.matrix.toArray()),shaderErrors:r.shaderErrors};
   });
   assert.equal(state.healthy,true);
   assert.equal(state.shaderErrors,0);
   return state;
  }
  function expectMeshes(state,crowns,anatomy) {
   assert.equal(state.crowns,crowns);
   assert.equal(state.anatomy,anatomy);
  }
  async function navigateTo(selector,chapter,index) {
   const button=page.locator(selector);
   if(mobile)await button.tap();else await button.click();
   await page.waitForFunction(({id,at})=>{const r=window.__dentalExperience.report();
    return r.story.chapterId===id&&Math.abs(r.progress-at)<.002&&Math.abs(r.renderProgress-r.storyProgress)<.00002;},chapter);
   assert.equal(await page.locator('#journey-step-number').innerText(),`0${index} / 08`);
  }

  await seek(seatedAt);
  const seated=await readState();
  expectMeshes(seated,0,28);
  assert.equal(seated.crownMix,0);

  await seek(liftedAt);
  const lifted=await readState();
  expectMeshes(lifted,0,1);
  assert.equal(lifted.crownMix,0);
  assert.equal(lifted.backingVisible,false);
  assert.ok(lifted.matrices.every((matrix,i)=>{
   const fdi=lifted.fdis[i];
   return matrix.every((value,j)=>{
    const delta=fdi===36&&j>=12&&j<=14?DENTAL_STORY.extractionOffset[j-12]:0;
    return Math.abs(value-seated.matrices[i][j]-delta)<1e-5;
   });
  }), 'Only 36 translates out from its seat for the anatomy shot');

  await seek(dissolveAt(.25));
  const dissolveStart=await readState();
  expectMeshes(dissolveStart,28,14);
  assert.equal(dissolveStart.coveredSeats,28);
  assert.ok(dissolveStart.crownMix>.5&&dissolveStart.crownMix<1);
  await seek(dissolveAt(.55));
  const crossing=await readState();
  assert.equal(crossing.coveredSeats,28);
  assert.equal(crossing.anatomy,28);
  assert.ok(crossing.crownIds.includes(17)&&crossing.crownIds.includes(27));
  assert.ok(!crossing.crownIds.some(fdi=>fdi%10===1),'The rear crowns appear before the central pair');
  await seek(dissolveAt(.80));
  const dissolveEnd=await readState();
  expectMeshes(dissolveEnd,0,28);
  assert.ok(dissolveEnd.crownMix>0&&dissolveEnd.crownMix<.5);

  await seek(atlasAt);
  expectMeshes(await readState(),28,0);

  await page.locator('#journey-view-anatomy').click();await page.waitForTimeout(700);
  const anatomy=await readState();
  expectMeshes(anatomy,0,28);
  assert.equal(anatomy.crownMix,0);
  assert.equal(anatomy.backingVisible,false);
  await page.screenshot({path:`${out}/${width}-anatomy.png`});
  await page.locator('#journey-view-smile').click();await page.waitForTimeout(700);
  expectMeshes(await readState(),28,0);

  await seek(dissolveAt(.25));
  const reversedDissolve=await readState();
  assert.equal(reversedDissolve.crownMix,dissolveStart.crownMix);
  assert.deepEqual(reversedDissolve.crownIds,dissolveStart.crownIds);
  assert.equal(reversedDissolve.anatomy,dissolveStart.anatomy);
  await seek(liftedAt);
  const reversed=await readState();
  expectMeshes(reversed,0,1);
  assert.equal(reversed.backingVisible,false);
  for(let i=0;i<reversed.matrices.length;i++) for(let j=0;j<16;j++)
   assert.ok(Math.abs(reversed.matrices[i][j]-lifted.matrices[i][j])<1e-5,'Reverse restores the same approach transforms');
  await seek(plaqueAt);
  const beforeDrag=await page.evaluate(()=>window.__dentalExperience.report().view.desiredYaw);
  if(mobile)await touchDrag(context,page,60,0);else await mouseDrag(page,60,20);
  const afterDrag=await page.evaluate(()=>window.__dentalExperience.report().view.desiredYaw);
  assert.ok(Math.abs(afterDrag-beforeDrag)>.01,'Direct drag rotates the model');
  await page.locator('#journey-explore').click();
  assert.equal(await page.evaluate(()=>window.__dentalExperience.report().exploring),true);
  const beforeZoom=await page.evaluate(()=>window.__dentalExperience.report().view.desiredZoom);
  if(mobile)await pinchOut(context,page);else await wheelOnCanvas(page,-100);
  const afterZoom=await page.evaluate(()=>window.__dentalExperience.report().view.desiredZoom);
  assert.ok(Math.abs(afterZoom-beforeZoom)>.01,'Free-mode gesture zooms the model');
  await page.locator('#journey-explore').click();await page.waitForTimeout(700);
  assert.equal(await page.evaluate(()=>window.__dentalExperience.report().exploring),false);
  await page.setViewportSize({width:height,height:width});await page.waitForTimeout(500);
  assert.ok(Math.abs((await page.evaluate(()=>window.__dentalExperience.report().progress))-plaqueAt)<.01);
  await navigateTo('.journey-step:first-child',atlasChapter,1);
  expectMeshes(await readState(),28,0);
  await navigateTo('#journey-mobile-next',assemblyChapter,2);
  expectMeshes(await readState(),0,28);
  assert.equal(await page.locator('[data-annotation-id="molar"]').isVisible(),true);
  assert.equal(await page.locator('#journey-view-anatomy').isVisible(),false);
  await page.screenshot({path:`${out}/${width}-molar-in-arch.png`});
  await navigateTo('#journey-mobile-next',heroChapter,3);
  expectMeshes(await readState(),0,1);
  assert.equal(await page.locator('#journey-hero-explore').isVisible(),true);
  assert.equal(await page.locator('#journey-view-anatomy').isVisible(),false);
  const heldCamera=await page.evaluate(()=>window.__dentalExperience.report().camera);
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(()=>window.__dentalExperience.report().camera),heldCamera,'A paused tooth keeps the same camera');
  await navigateTo('#journey-mobile-previous',assemblyChapter,2);
  expectMeshes(await readState(),0,28);
  await navigateTo('#journey-mobile-previous',atlasChapter,1);
  expectMeshes(await readState(),28,0);
  await page.locator('#journey-view-anatomy').click();await page.waitForTimeout(700);
  expectMeshes(await readState(),0,28);
  await seek((STORY_TIMING.map.lower[0]+STORY_TIMING.finalCrowns[0])/2);
  const lower=await readState();
  assert.equal(lower.crowns,0);
  assert.ok(lower.anatomy>3&&lower.anatomy<=14,'The lower arch appears before the upper arch');
  await seek(STORY_TIMING.map.at);
  const map=await readState();
  expectMeshes(map,28,0);
  assert.ok(map.crownMatrices.every((matrix,i)=>matrix.some((value,j)=>Math.abs(value-smile.crownMatrices[i][j])>.1)),
    'All 28 smile crowns turn to show their occlusal surfaces');
  await seek(1);
  const closing=await readState();
  expectMeshes(closing,28,0);
  assert.equal(closing.chapter,'closing');
  assert.equal(closing.crownMix,1,'The last smile does not depend on the selected atlas view');
  assert.deepEqual(closing.crownMatrices,smile.crownMatrices,'Both smiles use the same approved crown seating');
  await page.screenshot({path:`${out}/${width}-zaverecny-usmev.png`});
  if(mobile){
    for(const finalHeight of [844,690]){
      await page.setViewportSize({width,height:finalHeight});
      await page.waitForFunction(h=>window.__dentalExperience.report().composition.fullSensor[1]===h,finalHeight);
      await seek(1);
      await restingRaster(page);
      const {geometry}=await projectedFootprints(page);
      const room=await page.evaluate(()=>({
        copy:document.querySelector('.journey-copy').getBoundingClientRect().bottom,
        dock:document.querySelector('.model-controls').getBoundingClientRect().top,
      }));
      assert.equal(geometry.clipped,0);
      assert.ok(geometry.width>width*.91 && geometry.left>5 && geometry.right<width-5,
        'The final front view fills the phone width with both ends of the arch in frame');
      assert.ok(geometry.top>=room.copy+12 && geometry.bottom<=room.dock-12,
        'The guiding text, replay action and dock leave the full crown silhouette clear');
    }
  }
  assert.deepEqual(errors,[]);
  const stages=Object.entries({seated,lifted,dissolveStart,dissolveEnd,smile,anatomy,lower,map,closing})
   .map(([name,{chapter,crownMix,crowns,anatomy}])=>({name,chapter,crownMix,crowns,anatomy}));
  results.push({width,height,motion,stages,errors});
  console.log(width, 'passed');
  await context.close();
 }
 await writeFile(out+'/report.json',JSON.stringify({passed:true,browser:browser.version(),results},null,2));
} finally {await browser.close();}
