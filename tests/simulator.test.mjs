import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as companion from '../preview/domain/Companion.js';
import {MotionTracker} from '../preview/domain/Motion.js';

function load(path) {
  const code=readFileSync(new URL(path,import.meta.url),'utf8');
  const js=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
  const exports={};
  new Function('exports','require',js.outputText)(exports,id=>{
    if(id==='./Listening')return {};
    assert.equal(id,'../domain/Companion');
    return companion;
  });
  return exports;
}
const demo=load('../tools/simulator/Simulator.ets');

test('only the isolated simulator source enables sample input',()=>{
  const normal=load('../harmony/entry/src/main/ets/platform/Simulator.ets');
  assert.equal(normal.SIMULATOR,false);
  assert.equal(demo.SIMULATOR,true);
  for(const key of ['phrases','plans','shots','movements'])assert.deepEqual(normal[key],[]);
  assert.deepEqual(normal.skeleton(0,400),[]);
  assert.equal(normal.sticker(0,false),'');
});

test('sample transcripts and screenshot lines use the usual command and reading rules',()=>{
  const commands=demo.phrases.flat().map(companion.commandFor);
  assert.deepEqual(commands.map(cmd=>cmd.kind),['pet','spin','feed','sleep','timer','record']);
  assert.equal(commands[4].seconds,1500);
  assert.deepEqual(commands[5].readings,[{key:'reading',value:30}]);
  const metrics=demo.shots.slice(0,2).map(text=>Object.fromEntries(
    companion.extractReadings(text).map(entry=>[entry.key,entry.value])));
  assert.deepEqual(metrics,[{steps:8652,reading:32,video:60,screen:135},{steps:6120,reading:60,video:15,screen:105}]);
});

test('sample plans and timetable use local calendar dates and preserve locations',async()=>{
  const inputs=[...demo.plans,...demo.shots[2].split('\n')];
  const expected=[[1,15,0,'图书馆'],[2,9,30,'操场'],[1,10,0,'教学楼'],[1,19,0,'体育馆']];
  for(const [i,input] of inputs.entries()){
    const [days,hours,minutes,place]=expected[i];
    const draft=await demo.understand(input);
    const date=new Date();
    date.setDate(date.getDate()+days);
    date.setHours(hours,minutes,0,0);
    assert.equal(draft.deadline,date.getTime());
    assert.equal(draft.location,place);
    assert.ok(draft.title.includes(place));
  }
  assert.equal((await demo.understand('下午三点到五点开会')).deadline,0);
});

test('playback feeds the real tracker, counting only full cycles and preserving counts across modes',()=>{
  const tracker=new MotionTracker();
  const actions=new Set();
  let pose,now=0;
  for(const [mode,duration] of [12000,4000,2000,2000].entries()){
    tracker.update([],now);
    for(let ms=0;ms<=duration;ms+=50){
      const points=demo.skeleton(mode,ms);
      for(const p of points)assert.ok(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1.4);
      pose=tracker.update(points,now+=50);
      actions.add(pose.action);
    }
    assert.equal(pose.jacks,10);
    assert.equal(pose.squats,mode===0?0:2);
  }
  for(const name of ['jump','squat','wave','leanLeft','leanRight'])assert.ok(actions.has(name),name);
});
