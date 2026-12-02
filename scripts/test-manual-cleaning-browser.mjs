// End-to-end checks use the real scene, pointer gestures and measured path.
// Phone dimensions and touch are emulated; this is not an iPhone Safari test.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { enterStory, nativeJump, openInterdentalCleaning } from './browser-camera-probes.mjs';
import { inspectCleaningGap } from './fullstage-annotation-probe.mjs';
import { DENTAL_CHAPTERS, STORY_TIMING } from '../src/experience/story-config.js';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const url=process.env.DENTAL_STORY_TEST_URL||'http://127.0.0.1:4173/';
const out=process.env.DENTAL_STORY_REVIEW_DIR;
const map=DENTAL_CHAPTERS.find(chapter=>chapter.id==='map');
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
  const cases=[[390,844,true],[1440,900,false]].filter(([, ,mobile])=>
    (process.env.MANUAL_CLEANING_MOBILE_ONLY!=='1'||mobile)&&
    (process.env.MANUAL_CLEANING_DESKTOP_ONLY!=='1'||!mobile));
  for(const [width,height,mobile] of cases) {
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile});
    try {
      const page=await context.newPage(),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      const cdp=mobile?await context.newCDPSession(page):null;
      const state=()=>page.evaluate(()=>window.__dentalExperience.report());
      const wait=predicate=>page.waitForFunction(predicate,null,{timeout:20000});
      await page.goto(new URL('?qa=1',url).href);
      await enterStory(page);
      await wait(()=>window.__dentalExperience?.report().assetsReady);
      assert.equal(await page.locator('.journey-step').count(),6);
      await page.locator('.full-arch-brushing-toggle').click();
      const regular=page.locator('.full-arch-brushing-regular'),interdental=page.locator('.full-arch-brushing-interdental');
      assert.ok(await regular.isVisible() && await interdental.isVisible(),'Both brushes are available in the same chooser');
      await regular.click();
      await page.locator('.full-arch-brushing-next').waitFor({state:'visible'});
      await page.locator('.full-arch-brushing-toggle').click();
      await page.locator('.full-arch-brushing-next').waitFor({state:'hidden'});
      if(!mobile) {
        // The saved view can be the visitor's own orbit, not just the default.
        await page.mouse.move(width*.55,height*.7);await page.mouse.down();
        await page.mouse.move(width*.55+48,height*.7+10,{steps:6});await page.mouse.up();
        await page.waitForTimeout(600);
        assert.ok(Math.abs((await state()).view.desiredYaw)>.01,'Desktop orbit changes the view');
      }
      const before=await state(),scrollBefore=await page.evaluate(()=>window.scrollY);
      const windowToggle=page.locator('.cleaning-window-toggle');
      const materialIds=()=>page.evaluate(()=>[36,37].map(fdi=>window.__dentalExperience.arch.teeth.get(fdi).mesh.material.uuid));
      async function assertRegisteredWindow(){
        const errors=await page.evaluate(()=>{
          const {rig,renderer,arch,path}=window.__dentalExperience;
          const material=arch.teeth.get(37).mesh.material;
          const u=renderer.properties.get(material).uniforms;
          return [[u.windowEntry,path.contactRangeMm[0]-1.1],[u.windowEnd,path.tipRangeMm[1]+.45]].map(([uniform,arc])=>
            uniform.value.clone().applyMatrix4(rig.camera.matrixWorld).distanceTo(path.sample(arc).position));
        });
        assert.ok(errors.every(error=>error<1e-5),'The live shader in this view opens at the registered 3D working corridor');
      }
      await page.evaluate(()=>{
        const samples=[];
        window.__approachSamples=samples;
        const observe=()=>{
          const r=window.__dentalExperience.report(), m=r.manualCleaning;
          if(m?.transition==='entering')samples.push({
            stage:m.approachStage,amount:m.approach,camera:r.camera,brush:r.story.brush.visible,
            gap:r.annotations.labels.some(label=>label.id==='space'&&label.visible),
          });
          if(m?.transition!=='active')requestAnimationFrame(observe);
        };
        requestAnimationFrame(observe);
      });
      await page.locator('.full-arch-brushing-toggle').click();
      await page.locator('.full-arch-brushing-interdental').click();
      const gap=await inspectCleaningGap(page);
      assert.deepEqual(gap.terms.map(term=>term.fdi).sort(),[36,37]);
      assert.ok(gap.on && gap.leaderOn && gap.labelInsideLayer && gap.obstacleOverlaps.length===0);
      assert.ok(gap.weights.every(weight=>Math.abs(weight-.5)<1e-5));
      assert.ok(gap.physicalFeature.bilateralStationErrorMm<=.02);
      await page.locator('.manual-cleaning-grip:not(:disabled)').waitFor();
      const arrival=await page.evaluate(()=>window.__approachSamples);
      assert.deepEqual([...new Set(arrival.map(s=>s.stage))],['context','gap','working']);
      assert.ok(arrival.some(s=>s.gap),'The selected brush shows the measured 36/37 gap before cleaning');
      assert.ok(arrival.every((s,i)=>!s.brush && (!i||s.amount>=arrival[i-1].amount)),
        'The approach plays forward with the brush out of the way');
      assert.ok(new Set(arrival.map(s=>JSON.stringify(s.camera))).size>=3,'The camera moves continuously to the gap');
      await wait(()=>window.__dentalExperience.report().cleaningWindow.amount===0);
      const closed=await materialIds();
      if(mobile)await windowToggle.tap();else await windowToggle.click();
      await wait(()=>window.__dentalExperience.report().cleaningWindow.amount===1);
      const open=await materialIds();
      assert.equal(open[0],closed[0],'FDI 36 retains its opaque enamel material');
      assert.notEqual(open[1],closed[1],'Only the obstructing FDI 37 gains an optical window');
      await assertRegisteredWindow();
      assert.ok(await page.locator('#cleaning-window-caption').isVisible(),'The window explains the transparent part of tooth 37');
      let s=await state();
      assert.equal(s.manualCleaning.phase,'ready');
      assert.ok(s.story.plaque.visible && s.story.plaque.deposition > .99);
      assert.deepEqual(s.story.plaque.patches.map(patch=>patch.fdi).sort(),[36,37]);
      assert.ok(s.story.plaque.patches.every(patch=>patch.triangles>0 && patch.maxRegistrationErrorMm<=.04));
      assert.ok(s.cleaningWindow.enabled,'A released toggle remains on when entering manual cleaning');
      await assertRegisteredWindow();
      assert.equal(s.manualCleaning.cleaningProgress,0);
      assert.equal(s.healthyAnatomy.active,false);
      if(out&&mobile)await page.screenshot({path:`${out}/01-before.png`});
      const axis=await page.evaluate(()=>{
        const e=window.__dentalExperience,path=e.path,camera=e.rig.camera,rect=document.querySelector('canvas').getBoundingClientRect();
        const a=path.sample(path.tipArcMm(0,0)).position.clone().project(camera);
        const b=path.sample(path.tipArcMm(1,1)).position.clone().project(camera);
        return {x:(b.x-a.x)*rect.width*.5,y:-(b.y-a.y)*rect.height*.5};
      });
      async function drag(fraction) {
        const box=await page.locator('.manual-cleaning-grip').boundingBox();
        assert.ok(box,'The grip is available while brushing');
        const x=box.x+box.width/2,y=box.y+box.height/2;
        let dx=axis.x*fraction,dy=axis.y*fraction,scale=1;
        for(const [start,delta,limit] of [[x,dx,width],[y,dy,height]]) {
          if(delta>0)scale=Math.min(scale,(limit-2-start)/delta);
          if(delta<0)scale=Math.min(scale,(start-2)/-delta);
        }
        assert.ok(scale>0,'A touch starts inside the viewport');dx*=scale;dy*=scale;
        assert.ok(x+dx>=1&&x+dx<width&&y+dy>=1&&y+dy<height,'All pointer coordinates stay on screen');
        if(mobile) {
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
          for(let i=1;i<=4;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/4,y:y+dy*i/4,id:1}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        } else {
          await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:4});await page.mouse.up();
        }
        await page.waitForTimeout(90);
      }
      // A touch alone must not remove plaque.
      await drag(0);assert.equal((await state()).manualCleaning.cleaningProgress,0);
      async function moveTo(destination) {
        for(let i=0;i<70;i++) {
          const current=(await state()).manualCleaning;
          if(current.phase==='result'||Math.abs(current.target-destination)<.02)return;
          await drag(Math.sign(destination-current.target)*Math.min(.07,Math.abs(destination-current.target)));
        }
        throw new Error('The projected brush grip could not reach its limit within the viewport');
      }
      await moveTo(.55);await page.waitForTimeout(300);
      if(out&&mobile)await page.screenshot({path:`${out}/02-cleaning.png`});
      await moveTo(1);await page.waitForTimeout(300);s=await state();
      assert.ok(s.manualCleaning.position>.96,'Dragging inserts the brush');
      assert.ok(s.manualCleaning.cleaningProgress>0,'Actual travel cleans reachable plaque');
      assert.ok(Math.abs(s.storyProgress-before.storyProgress)<.004,'Manual cleaning freezes the story');
      assert.ok(Math.abs((await page.evaluate(()=>window.scrollY))-scrollBefore)<1,'Dragging the grip does not scroll the page');
      await page.evaluate(()=>{
        const trace=window.__manualResultTrace=[];
        function capture(){
          const {manualCleaning,story}=window.__dentalExperience.report();
          if(!manualCleaning)return;
          if(manualCleaning.phase==='result'){
            const {insertion,visibility,tipArcMm}=story.brush;
            trace.push({insertion,visibility,tipArcMm});
            if(!visibility)return;
          }
          requestAnimationFrame(capture);
        }
        requestAnimationFrame(capture);
      });
      for(let pass=0;pass<4&&(await state()).manualCleaning.phase!=='result';pass++) {await moveTo(0);await moveTo(1);}
      s=await state();assert.equal(s.manualCleaning.phase,'result');assert.ok(s.manualCleaning.passes>=3);
      assert.ok(s.story.plaque.cleaningProgress>0);
      await wait(()=>window.__manualResultTrace.at(-1)?.visibility===0);
      const withdrawal=await page.evaluate(()=>window.__manualResultTrace);
      const first=withdrawal[0];
      assert.ok(withdrawal.some(frame=>frame.visibility>.8&&first.tipArcMm-frame.tipArcMm>2),
        'The working end visibly retracts along the measured path before it fades');
      assert.equal(withdrawal.at(-1).insertion,0);
      assert.equal((await state()).cleaningWindow.amount,1,'The clean surface remains visible after withdrawal');
      if(mobile)await windowToggle.tap();else await windowToggle.click();
      await wait(()=>window.__dentalExperience.report().cleaningWindow.amount===0);
      assert.deepEqual(await materialIds(),closed,'Closing restores the original surfaces');
      if(out&&mobile){await page.waitForTimeout(500);await page.screenshot({path:`${out}/03-result.png`});}
      if(mobile){
        await page.locator('.manual-cleaning-exit').tap();
        await wait(()=>{const s=window.__dentalExperience.report();return !s.manualCleaning&&s.story.chapterId==='dentition';});
        s=await state();
        assert.equal(s.story.cleaningProgress,0);
        assert.equal(s.story.brush.visible,false);
        await nativeJump(page,map.at);
        await wait(()=>window.__dentalExperience.report().map.active);
        await page.locator('#journey-mobile-next').tap();
      }else{
        await page.locator('.manual-cleaning-repeat').click();
        await wait(()=>window.__dentalExperience.report().manualCleaning?.phase==='ready');
        assert.equal((await state()).manualCleaning.cleaningProgress,0);
        await page.locator('.manual-cleaning-exit').click();
        await wait(()=>window.__dentalExperience.report().manualCleaning===null);
        s=await state();assert.ok(Math.abs(s.storyProgress-before.storyProgress)<.004);assert.equal(s.story.chapterId,'dentition');
        const distance=(a,b)=>Math.hypot(...a.map((value,i)=>value-b[i]));
        assert.ok(distance(s.camera,before.camera)<.04,'The camera returns to its previous position');
        assert.ok(distance(s.target,before.target)<.04,'The camera returns to its previous orientation');
        await nativeJump(page,1);
      }
      await wait(()=>{const s=window.__dentalExperience.report();return s.story.chapterId==='closing'&&s.story.finalSmile===1&&s.crownMix===1;});
      assert.equal(await windowToggle.isVisible(),false,'The optical window belongs only to the working site');
      await page.evaluate(()=>{
        window.__returnedThroughOpening=false;
        const observer=new MutationObserver(()=>{
          if(document.body.hasAttribute('data-journey-loading'))window.__returnedThroughOpening=true;
        });
        observer.observe(document.body,{attributes:true,attributeFilter:['data-journey-loading']});
      });
      const atlas=page.locator('#journey-show-all');
      if(mobile)await atlas.tap();else await atlas.click();
      await wait(()=>{const s=window.__dentalExperience.report();return s.story.chapterId==='dentition'&&s.crownMix===1&&s.renderProgress<.00002;});
      assert.equal(await page.evaluate(()=>window.__returnedThroughOpening),false,'Returning from the finished smile does not replay startup');
      await openInterdentalCleaning(page);
      await page.locator('.manual-cleaning-play').click();
      await wait(()=>window.__dentalExperience.report().manualCleaning?.automatic);
      await wait(()=>{const s=window.__dentalExperience.report();return s.manualCleaning?.position>.1&&s.story.brush.bentFilaments>0;});
      await wait(()=>window.__dentalExperience.report().manualCleaning?.phase==='result');
      await wait(()=>!window.__dentalExperience.report().story.brush.visible);
      const cleaned=(await state()).story.plaque.patches;
      assert.ok(cleaned.some(p=>p.currentWeightedRemoval>0)&&cleaned.every(p=>p.outsideRemovedWeight===0),
        'Playback cleans reachable surfaces and withdraws its brush');
      await page.locator('.manual-cleaning-play').click();
      await wait(()=>{const m=window.__dentalExperience.report().manualCleaning;return m&&!m.automatic&&m.phase==='ready';});
      await page.locator('.manual-cleaning-exit').click();
      await wait(()=>!window.__dentalExperience.report().manualCleaning);
      await nativeJump(page,STORY_TIMING.heroHold[0]);
      await wait(()=>window.__dentalExperience.report().story.chapterId==='hero');
      assert.equal((await state()).cleaningWindow.enabled,false,'Reverse scrolling clears the window');
      assert.deepEqual(await materialIds(),closed);
      assert.deepEqual(errors,[]);
      console.log(`Manual cleaning passed: ${width}×${height}, ${mobile?'emulated touch':'mouse'}`);
      await cdp?.detach();
    } finally {await context.close();}
  }
} finally {await browser.close();}
