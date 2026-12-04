import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const url = new URL(process.env.DENTAL_STORY_TEST_URL || 'http://127.0.0.1:4173/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
url.searchParams.set('qa','1');
url.searchParams.set('pohlad','usmev');
const browser = await chromium.launch({ channel:'chrome' });
const dpr=Number(process.env.CLINIC_TEST_DPR || 3);
const page = await browser.newPage({ viewport:{width:390,height:844}, hasTouch:true, isMobile:true, deviceScaleFactor:dpr });
const errors=[];
page.on('pageerror', error => errors.push(error.message));

// Sample submitted WebGL frames. Timing DOM scroll events alone will miss a
// held tooth pose or a jump between two otherwise correct settled positions.
function installTrace() {
  const { arch, renderer, rig } = window.__dentalExperience;
  const item = arch.teeth.get(36), point=rig.camera.position.clone();
  const centres = new Map([item.mesh,item.crown].map(mesh => [mesh,mesh.geometry.boundingBox.getCenter(point.clone())]));
  const roots = new Map([...arch.teeth].map(([fdi,tooth]) => [tooth.mesh, {
    fdi, centre:tooth.mesh.geometry.boundingBox.getCenter(point.clone()),
  }]));
  const trace={ frames:[], inputs:[], phase:'setup' };
  window.motionTrace = trace;
  let pose, visible;
  const drawMesh=renderer.renderBufferDirect, render=renderer.render;
  renderer.renderBufferDirect=function(camera,scene,geometry,mat,mesh,group) {
    if(centres.has(mesh)) {
      point.copy(centres.get(mesh)).applyMatrix4(mesh.matrixWorld).project(camera);
      pose=[(point.x+1)*innerWidth/2,(1-point.y)*innerHeight/2];
    }
    if (visible && roots.has(mesh)) {
      const {fdi, centre} = roots.get(mesh);
      point.copy(centre).applyMatrix4(mesh.matrixWorld).project(camera);
      if (Math.abs(point.x)<1 && Math.abs(point.y)<1) {
        visible[fdi] = [(point.x+1)*innerWidth/2, (1-point.y)*innerHeight/2];
      }
    }
    return drawMesh.call(this,camera,scene,geometry,mat,mesh,group);
  };
  renderer.render=function(...args) {
    pose=undefined;
    visible = trace.phase.startsWith('reading-') ? {} : undefined;
    const time=performance.now(), result=render.apply(this,args);
    trace.frames.push({time,cpu:performance.now()-time,y:scrollY,pose,visible,
      phase:trace.phase, release:document.querySelector('#dental-journey').clinicFlight.release,
      calls:renderer.info.render.calls, triangles:renderer.info.render.triangles,
      buffer:renderer.domElement.width, ratio:renderer.getPixelRatio() });
    return result;
  };
  for(const name of ['scroll','touchstart','touchmove','touchend']) {
    addEventListener(name, event => {
      if(event.isTrusted) trace.inputs.push({name,time:performance.now(),y:scrollY,phase:trace.phase});
    }, {passive:true});
  }
}

const phase=name=>page.evaluate(n=>window.motionTrace.phase=n,name);
const top=()=>page.evaluate(()=>scrollY);
const setTop=y=>page.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y);
const pause=ms=>page.waitForTimeout(ms);

function summary(frames) {
  function quantile(values, q) {
    if(!values.length) return null;
    values.sort((a,b)=>a-b);
    return Number(values[Math.floor((values.length-1)*q)].toFixed(1));
  }
  const gaps=[], shifts=[], cpu=[], triangles=[], calls=[], widths=[];
  for(let i=1;i<frames.length;i++) {
    const a=frames[i-1], b=frames[i];
    cpu.push(b.cpu);
    triangles.push(b.triangles);
    calls.push(b.calls);
    widths.push(b.buffer);
    if(!a.pose||!b.pose) continue;
    const displacement=Math.hypot(b.pose[0]-a.pose[0],b.pose[1]-a.pose[1]);
    if(displacement>.05) {
      gaps.push(b.time-a.time);
      shifts.push(displacement);
    }
  }
  return {frames:frames.length,moving:gaps.length,drawGapP50:quantile(gaps,.5),
    drawGapP95:quantile(gaps,.95),cpuP95:quantile(cpu,.95),shiftP95:quantile(shifts,.95),
    medianTriangles:quantile(triangles,.5),medianCalls:quantile(calls,.5),bufferWidthP50:quantile(widths,.5)};
}

try {
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__dentalExperience?.report().assetsReady,null,{timeout:90000});
  const {start,length}=await page.evaluate(()=>{
    const track=document.querySelector('#clinic-handoff-track');
    return {start:Math.round(scrollY+track.getBoundingClientRect().top-document.querySelector('#journey-stage').offsetHeight),
      length:track.offsetHeight};
  });
  const settleSmile=async()=>{
    await setTop(start-1);
    await page.waitForFunction(()=>{
      const {renderer,profile}=window.__dentalExperience;
      return renderer.domElement.closest('#journey-stage') && renderer.getPixelRatio()===profile.pixelRatio;
    });
    await pause(500);
    return page.evaluate(()=>{
      const {renderer}=window.__dentalExperience;
      return {ratio:renderer.getPixelRatio(),width:renderer.domElement.width,height:renderer.domElement.height};
    });
  };
  const smileBefore=await settleSmile();
  await setTop(start+Math.round(.1*length)); await pause(500);
  await page.evaluate(installTrace);
  const cdp=await page.context().newCDPSession(page);
  async function swipe(direction) {
    const x=195, y=direction>0?610:200, distance=-direction*380;
    const touch=(type,at)=>cdp.send('Input.dispatchTouchEvent',{type,
      touchPoints:at==null?[]:[{x,y:at,id:2,radiusX:4,radiusY:4,force:.6}]});
    await touch('touchStart',y);
    for(let i=1;i<=12;i++) {
      await touch('touchMove',y+distance*i/12);
      await pause(24);
    }
    await pause(145); // A held fingertip suppresses a variable post-release fling.
    await touch('touchEnd',null);
  }
  await phase('forward');
  for(let i=0;i<4;i++)await swipe(1);
  const far=await top();
  assert.ok(far>start+length,`Four native drags should carry the teeth into the clinic (${far}, ${start}, ${length})`);
  await pause(750);
  await phase('idle'); await pause(500);
  await phase('reverse');
  for(let i=0;i<4;i++)await swipe(-1);
  assert.ok(await top()<start+length*.25,'Reverse drags should bring the smile back');
  await phase('setup');

  // Deliberately coarse document positions like keyboard/wheel packets.
  // Each position is held long enough to expose missing in-between poses.
  const base=start+Math.round(length*.22), stride=Math.round(length*.065);
  await setTop(base); await pause(850);
  const original=await page.evaluate(()=>window.motionTrace.frames.at(-1)?.pose);
  await phase('steps');
  for(let i=1;i<=7;i++) {
    await setTop(base+stride*i);
    await pause(140);
  }
  await pause(700); await phase('rewind');
  for(let i=6;i>=0;i--) {
    await setTop(base+stride*i);
    await pause(140);
  }
  await pause(800);

  // Test the reading area itself, well after the crown-to-root handoff. A
  // single compositor-generated gesture supplies real continuous scrolling.
  await phase('setup');
  const practice = await page.locator('#ambulancia').evaluate(el =>
    Math.round(scrollY + el.getBoundingClientRect().top - innerHeight*.38));
  const readingTravel = 470;
  await setTop(practice);
  await pause(650);
  for (const [label, direction] of [['reading-forward',1], ['reading-reverse',-1]]) {
    await phase(label);
    await cdp.send('Input.synthesizeScrollGesture', {
      x:178, y:435, yDistance:-readingTravel*direction, speed:190,
      gestureSourceType:'mouse', preventFling:true,
    });
    await pause(550);
  }
  await phase('reading-idle');
  await pause(350);

  const trace=await page.evaluate(()=>window.motionTrace);
  const by=name=>trace.frames.filter(f=>f.phase===name);
  const metrics=Object.fromEntries(['forward','reverse','steps','rewind','idle'].map(k=>[k,summary(by(k))]));
  for(const name of ['steps','rewind']) {
    const packets=trace.inputs.filter(i=>i.name==='scroll'&&i.phase===name);
    const posesPerPacket=packets.map((packet,i)=>{
      const end=packets[i+1]?.time??Infinity;
      const samples=by(name).filter(f=>f.pose && f.time>=packet.time && f.time<end);
      return new Set(samples.map(f=>f.pose.map(v=>v.toFixed(1)).join(','))).size;
    });
    metrics[name].posesPerPacket=posesPerPacket;
    assert.equal(packets.length,7,'Seven discrete document positions must reach the native scroll handler');
    assert.ok(posesPerPacket.filter(n=>n>1).length>=5,
      'Most coarse scroll packets must display intermediate tooth positions, including on reverse');
  }
  const events=trace.inputs.filter(i=>i.name==='touchmove').length;
  assert.equal(trace.inputs.filter(i=>i.name==='touchstart').length,8);
  assert.equal(trace.inputs.filter(i=>i.name==='touchend').length,8);
  assert.ok(events>=24,'All eight native gestures must produce a substantial movement trace');
  assert.ok(by('forward').length>=12 && by('reverse').length>=12,'Teeth must be drawn throughout both directions');
  assert.equal(by('idle').length,0,'The clinic should come to rest after touch ends');
  const restored=by('rewind').at(-1)?.pose;
  assert.ok(original && restored && Math.hypot(restored[0]-original[0],restored[1]-original[1])<1,
    'At the same scroll position, the tooth should return to within one CSS pixel of its starting pose');
  for (const key of ['reading-forward','reading-reverse']) {
    const samples = by(key);
    const scroll = trace.inputs.filter(i => i.name === 'scroll' && i.phase === key);
    const pageDistance = Math.abs(scroll.at(-1).y - scroll[0].y);
    assert.ok(pageDistance > readingTravel*.92, 'The native gesture must carry the practice text through the viewport');
    let path = 0;
    for (let i=1; i<samples.length; i++) {
      const a=samples[i-1], b=samples[i];
      const moves = Object.entries(b.visible).filter(([id]) => a.visible[id]).map(([id,[x,y]]) =>
        Math.hypot(x-a.visible[id][0], y-a.visible[id][1])).sort((x,y) => x-y);
      assert.ok(moves.length >= 3 && b.release === 1, 'Multiple actual teeth must remain visible behind the practice');
      path += moves[Math.floor(moves.length/2)];
    }
    const relativeMotion = path/pageDistance;
    assert.ok(relativeMotion>.08 && relativeMotion<.67,
      `Visible background teeth should travel more slowly than the readable text in ${key}: ${relativeMotion}`);
    metrics[key] = {frames:samples.length, pageDistance, relativeMotion};
  }
  assert.equal(by('reading-idle').length,0,'The field must settle after reading scroll comes to rest');
  const smileAfter=await settleSmile();
  assert.deepEqual(smileAfter,smileBefore,'After returning to the smile restore its actual backing buffer and pixel ratio');
  if(dpr>=2) assert.ok(metrics.forward.bufferWidthP50<smileBefore.width && metrics.reverse.bufferWidthP50<smileBefore.width,
    'High-density mobile scrolling should use the interactive framebuffer in both directions');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({touchMoves:events,dpr,smileBefore,smileAfter,...metrics},null,2));
  if(process.env.CLINIC_TRACE_FILE)await writeFile(process.env.CLINIC_TRACE_FILE,JSON.stringify({metrics,trace,smileBefore,smileAfter,dpr}));
} finally { await browser.close(); }
