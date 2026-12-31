import test from 'node:test';
import assert from 'node:assert/strict';
import { commandFor, extractReadings, planDraft } from '../preview/domain/Companion.js';
import { MotionTracker, cameraPixels } from '../preview/domain/Motion.js';
import { actionPose } from '../preview/domain/PetAction.js';

test('pet commands are anchored, and starting a focus timer understands Chinese numerals',()=>{
  for(const [text,kind] of [['团团，吃饭啦！','feed'],['转个圈','spin'],['摸摸头','pet'],['晚安，团团','sleep'],
    ['今天还有什么任务？','plans'],['今天不要喂食','unknown'],['明天下午三点提醒我吃饭','plan']]){
    assert.equal(commandFor(text).kind,kind);
  }
  assert.equal(commandFor('开始专注二十五分钟').seconds,1500);
  assert.equal(commandFor('倒计时半小时').seconds,1800);
  assert.equal(commandFor('专注1小时15分钟').seconds,4500);
  assert.equal(commandFor('倒计时四十秒').seconds,40);
  assert.equal(commandFor('提醒我明天专注25分钟').kind,'plan');
  assert.deepEqual(commandFor('今天读了三十分钟书').readings,[{key:'reading',value:30}]);
  assert.deepEqual(commandFor('今天走了八千六百五十二步').readings,[{key:'steps',value:8652}]);
});

test('OCR preserves units, handles separate lines, and discards conflicting or invalid values',()=>{
  assert.deepEqual(extractReadings('今日步数\n8,652\n屏幕使用时间 2小时15分钟\n阅读时长 ３２分钟\n视频 60分钟'),[
    {key:'steps',value:8652},{key:'screen',value:135},{key:'reading',value:32},{key:'video',value:60}
  ]);
  assert.deepEqual(extractReadings('目标 10,000步\n昨天走了500步\n今日步数200001\n阅读 1441 分钟'),[]);
  assert.deepEqual(extractReadings('今日步数 120\n步数 150\n阅读 0分钟'),[{key:'reading',value:0}]);
  assert.deepEqual(extractReadings('今日步数\n阅读 25分钟\n其他 1小时'),[{key:'reading',value:25}]);
  assert.deepEqual(extractReadings('昨日步数\n9,500步\n今日步数\n6,000步'),[{key:'steps',value:6000}]);
  assert.deepEqual(extractReadings('视频使用时长 1小时20分钟'),[{key:'video',value:80}]);
});

const now=new Date(2026,11,31,13).getTime(),future=new Date(2027,0,1,15).getTime();
const time={type:'datetime',text:'明天下午三点',charOffset:0,jsonObject:JSON.stringify({time:[{startTimestamp:future,start:'2027-01-01T15:00:00'}]})};
test('campus place hints are marked as inferred and never override model entities',()=>{
  const draft=planDraft('明天下午三点去图书馆复习高数',[time],now);
  assert.equal(draft.location,'图书馆');
  assert.match(draft.note,/地点按文字推断/);
  assert.equal(planDraft('去食堂再去图书馆',[],now).location,'');
  assert.equal(planDraft('去图书馆',[{type:'location',text:'大学图书馆'}],now).location,'大学图书馆');
});
test('datetime entity uses model milliseconds and location remains part of the plan',()=>{
  const draft=planDraft('明天下午三点去图书馆复习高数。',[time,{type:'location',text:'图书馆'}],now);
  assert.equal(draft.deadline,future);
  assert.equal(draft.location,'图书馆');
  assert.equal(draft.title,'去图书馆复习高数');
  const custom={...time,text:'元旦下午',jsonObject:JSON.stringify({time:[{startTimestamp:future}]})};
  assert.equal(planDraft('元旦下午写作业',[custom],now).deadline,future);
});
test('fallback uses local calendar time and keeps unclear, invalid or past dates for review',()=>{
  const raw='提醒我明天下午三点半交作业';
  assert.equal(planDraft(raw,[],now).deadline,future+1800000);
  assert.equal(planDraft(raw,[],now).title,'交作业');
  assert.equal(planDraft('明天 15:00 写作业',[],now).deadline,future);
  for(const input of ['明天开会','上午九点吃饭','下周三下午两点上课','下午3点到5点开会','明天25点写作业','今天24:61交作业']){
    assert.equal(planDraft(input,[],now).deadline,0,input);
  }
  assert.equal(planDraft(raw,[time,time],now).deadline,0);
  for(const detail of [{isPlusTwelveHour:true},{repeat:'WEEKLY'},{isChangedIllegal:true},{start:'2027-01-01'},
      {start:'2027-01-01T15:00:00',end:'2027-01-01T18:00:00'}]){
    const uncertain={...time,jsonObject:JSON.stringify({time:[{startTimestamp:future,...detail}]})};
    assert.equal(planDraft('明天下午三点开会',[uncertain],now).deadline,0);
  }
  assert.equal(planDraft('明天下午三点开会',[{...time,jsonObject:'invalid'}],now).deadline,future);
});

function stand(open=false,down=false){
  const joints=[];
  for(let i=0;i<2;i++){
    const x=.4+i*.2;
    function add(type,y,column=x){joints.push({x:column,y,type:type+i,score:.95});}
    add(5,.3);add(9,open?.1:.57);add(11,down?.76:.55);add(13,.8);add(15,1,open?.25+.5*i:x);
  }
  return joints;
}
test('counts completed jack and squat cycles only and does not reward holding a pose',()=>{
  const tracker=new MotionTracker();
  let t=10000;
  const update=(points)=>tracker.update(points,t+=250);
  update(stand());
  for(let i=0;i<10;i++){
    assert.equal(update(stand(true)).action,'jump');
    assert.equal(update(stand(true)).jacks,i);
    assert.equal(update(stand()).jacks,i+1);
  }
  assert.equal(update(stand(false,true)).action,'squat');
  assert.equal(update(stand(false,true)).squats,0);
  assert.equal(update(stand()).squats,1);
  update(stand(true));update([]);
  assert.equal(update(stand()).jacks,10);
  update(stand(true));t+=1100;
  assert.equal(update(stand()).jacks,10);
});
test('rejects low score points and responds to waving and stretching',()=>{
  const tracker=new MotionTracker();
  const points=stand(true);
  for(const p of points)if(p.type===9)p.score=.02;
  assert.equal(tracker.update(points,10000).action,'right');
  points.find(p=>p.type===10).x=.4;
  tracker.update(points,10200);
  points.find(p=>p.type===10).x=.8;
  assert.equal(tracker.update(points,10400).action,'wave');
  assert.equal(tracker.update(stand(true).filter(p=>p.type<15),10600).action,'raise');
  const tilted=stand();
  for(const p of tilted)if(p.type===5||p.type===6)p.x+=.16;
  assert.equal(tracker.update(tilted,10700).action,'leanLeft');
  assert.ok(actionPose('leanLeft',1).tilt<0);
  assert.equal(actionPose('sleep',1).soften,1);
});
test('camera copy accounts for NV21 row padding including chroma rows',()=>{
  const data=new Uint8Array([1,2,0,0,3,4,0,0,5,6,0,0]);
  assert.deepEqual(new Uint8Array(cameraPixels(data.buffer,2,2,4)),new Uint8Array([1,2,3,4,5,6]));
  assert.throws(()=>cameraPixels(data.buffer,4,4,4));
});
