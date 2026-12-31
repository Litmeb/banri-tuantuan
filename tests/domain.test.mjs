import test from 'node:test';import assert from 'node:assert/strict';
import {newState,newTimer,newTravel,dateKey,emptyDay}from'../preview/domain/Model.js';
import {appearance,recordMetric,feed,resetPet,updateTravel,addPlan,completePlan,startTimer,pauseTimer,resumeTimer,finishTimer,remainingMs,timerDisplay,StableClock,prune}from'../preview/domain/Rules.js';
import {Room,FrameDecoder,encodeFrame,PET_RADIUS,ROOM_VERSION}from'../preview/domain/Room.js';
import {DailyCoordinator,UnavailableSource}from'../preview/domain/Daily.js';
const start=new Date(2026,8,1,0,0,0).getTime(), day=86400000;
const look={legs:0,glasses:0,neck:0,eyes:0,belly:0,traveling:false};
test('appearance is read-only and filters old, future and pre-reset records',()=>{
  const s=newState(start+2*day),now=start+31*day;
  for(const offset of [0,1,2,31,32]){
    const record=emptyDay(dateKey(start+offset*day));
    record.steps={value:offset===2||offset===31?6000:12000,source:'manual',available:true,capturedAt:start+offset*day};
    record.feeds=3;s.days.push(record);
  }
  const days=s.days,before=JSON.stringify(s);
  for(const record of days){Object.freeze(record.steps);Object.freeze(record);}
  Object.freeze(days);Object.freeze(s);
  const result=appearance(s,now);
  assert.equal(result.legs,.5);assert.equal(result.belly,6/90);
  assert.equal(s.days,days);assert.equal(JSON.stringify(s),before);
  assert.deepEqual(appearance(s,now),result);
});
test('daily overwrite is idempotent and missing metrics are not zero',()=>{const s=newState(start);recordMetric(s,'steps',6000,'manual',start,start+1);recordMetric(s,'steps',7000,'manual',start,start+2);s.days.push(emptyDay(dateKey(start+day)));assert.equal(s.days.length,2);assert.equal(appearance(s,start+day).legs,7000/12000);assert.equal(s.days[0].reading.available,false);});
test('30 calendar days exclude older and future days',()=>{const s=newState(start);for(let i=0;i<32;i++)recordMetric(s,'steps',6000,'manual',start+i*day,start+i*day+1);assert.equal(s.days.length,30);prune(s,start+30*day);assert.equal(s.days.length,29);assert.ok(s.days.every(d=>d.date<=dateKey(start+30*day)));});
test('normal use stays mild and extreme values are bounded',()=>{const s=newState(start);for(const [k,v]of Object.entries({steps:6000,reading:45,video:120,screen:360}))recordMetric(s,k,v,'manual',start,start+1);const a=appearance(s,start);assert.equal(a.eyes,0);assert.equal(a.neck,0);assert.equal(a.legs,.5);assert.throws(()=>recordMetric(s,'screen',1441,'manual',start,start+1));assert.throws(()=>recordMetric(s,'steps',NaN,'manual',start,start+1));});
test('only first three feeds count; reset keeps plans and countdown',()=>{const s=newState(start);for(let i=0;i<9;i++)feed(s,start+1);assert.equal(s.days[0].feeds,3);addPlan(s,'读书',start+day,start);s.timer=startTimer(60,start);resetPet(s,start+1000);assert.equal(s.days.length,0);assert.equal(s.plans.length,1);assert.equal(s.timer.phase,'running');assert.throws(()=>recordMetric(s,'steps',6000,'system',start,start+2000));});
const home={latitude:30,longitude:120,accuracy:50},away={latitude:31,longitude:120,accuracy:50};
test('travel trigger, return, duplicate sample and ten-day relocation',()=>{const t=newTravel();updateTravel(t,home,'2026-09-01');updateTravel(t,away,'2026-09-02');assert.equal(t.traveling,true);assert.equal(t.stableDays,1);updateTravel(t,home,'2026-09-02');assert.equal(t.traveling,true);updateTravel(t,home,'2026-09-03');assert.equal(t.traveling,false);for(let i=4;i<=13;i++)updateTravel(t,away,`2026-09-${String(i).padStart(2,'0')}`);assert.equal(t.traveling,false);assert.equal(t.home.latitude,31);});
test('missing/low accuracy position breaks streak, never teleports home',()=>{const t=newTravel();updateTravel(t,home,'2026-09-01');updateTravel(t,away,'2026-09-02');updateTravel(t,null,'2026-09-03');assert.equal(t.traveling,true);assert.equal(t.stableDays,0);updateTravel(t,away,'2026-09-05');assert.equal(t.stableDays,1);updateTravel(t,{...home,accuracy:5000},'2026-09-06');assert.equal(t.traveling,true);assert.equal(t.stableDays,0);});
test('plans are limited to 30, validation and completion release capacity',()=>{const s=newState(start);for(let i=0;i<30;i++)addPlan(s,`任务${i}`,start+day,start+i);assert.throws(()=>addPlan(s,'第31条',start+day,start));completePlan(s,s.plans[0].id);addPlan(s,'可以添加',start+day,start);assert.throws(()=>addPlan(newState(start),' ',start+day,start));assert.throws(()=>addPlan(newState(start),'过期',start,start+1));});
test('timer deadline, pause/resume, restart and once-only finish',()=>{let t=startTimer(10,start);pauseTimer(t,start+2000);assert.equal(remainingMs(t,start+90000),8000);resumeTimer(t,start+100000);t=JSON.parse(JSON.stringify(t));assert.equal(finishTimer(t,start+107999),false);assert.equal(finishTimer(t,start+108000),true);assert.equal(finishTimer(t,start+109000),false);assert.throws(()=>startTimer(36001,start));assert.throws(()=>startTimer(.5,start));});
test('timer display shares the idle selection, but uses the running or paused deadline',()=>{
  for(const [seconds,display] of [['300','00:05:00'],['1500','00:25:00'],['3600','01:00:00'],['42','00:00:42'],['36000','10:00:00']]){
    assert.equal(timerDisplay(newTimer(),start,seconds),display);
    assert.equal(timerDisplay(startTimer(Number(seconds),start),start,'1'),display);
  }
  for(const invalid of ['','0','-1','1.5','36001','abc'])assert.equal(timerDisplay(newTimer(),start,invalid),'--:--:--');
  const t=startTimer(10,start);pauseTimer(t,start+2000);
  assert.equal(timerDisplay(t,start+30000,'300'),'00:00:08');
  resumeTimer(t,start+30000);finishTimer(t,start+38000);
  assert.equal(timerDisplay(t,start+38000,'300'),'00:05:00');
});
test('monotonic clock ignores wall changes within process',()=>{const c=new StableClock(start,100);assert.equal(c.now(5100),start+5000);});
test('room capacity, version, code and names',()=>{const r=new Room('123456','session');assert.throws(()=>r.join(1,'123456','a',look,start),/版本/);assert.throws(()=>r.join(ROOM_VERSION,'bad','a',look,start),/加入码/);for(let i=0;i<8;i++)r.join(ROOM_VERSION,'123456',String(i),look,start);assert.throws(()=>r.join(ROOM_VERSION,'123456','9',look,start),/已满/);r.leave(1);assert.equal(r.closed,true);assert.equal(r.members.length,0);});
test('host enforces collision, speed clamp, stale input and timeout stop',()=>{const r=new Room('123456','s'),a=r.join(ROOM_VERSION,'123456','甲',look,start),b=r.join(ROOM_VERSION,'123456','乙',look,start);for(let i=0;i<60;i++){r.input(a.id,{sequence:i,x:5,y:0},start+i*50);r.input(b.id,{sequence:i,x:-5,y:0},start+i*50);r.tick(.05,start+i*50);}assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=PET_RADIUS*2-.001);r.input(a.id,{sequence:2,x:0,y:1},start);assert.equal(a.vy,0);r.tick(.05,start+9999);assert.equal(a.vx,0);});
test('room has no chat state or methods, and releasing input stops a guest',()=>{
  const r=new Room('123456','s');r.join(ROOM_VERSION,'123456','房主',look,start);
  const m=r.join(ROOM_VERSION,'123456','团团',look,start);
  r.input(m.id,{sequence:1,x:1,y:0},start);r.tick(.05,start+50);assert.equal(m.x,273);
  r.input(m.id,{sequence:2,x:0,y:0},start+100);r.tick(.05,start+100);assert.equal(m.x,273);assert.equal(m.vx,0);
  assert.ok(!('chat'in r)&&!('messages'in r)&&!('lastChat'in m)&&!('latitude'in m)&&!('steps'in m));
});
test('TCP partial frame, coalescing and UTF-8 split preserve Chinese and emoji',()=>{const a=encodeFrame('{"text":"你好🐾"}'),b=encodeFrame('{"text":"二"}');const all=new Uint8Array(a.length+b.length);all.set(a);all.set(b,a.length);const decoder=new FrameDecoder(),out=[];for(const byte of all)out.push(...decoder.push(new Uint8Array([byte])));assert.deepEqual(out,['{"text":"你好🐾"}','{"text":"二"}']);assert.deepEqual(new FrameDecoder().push(all),out);});
test('invalid frame length and malformed UTF-8 rejected',()=>{assert.throws(()=>new FrameDecoder().push(new Uint8Array([0,1,0,0])));assert.throws(()=>new FrameDecoder().push(new Uint8Array([0,0,0,2,255,255])));});
test('unavailable data source keeps manual records and returns no fabricated metrics',async()=>{const s=newState(start);recordMetric(s,'steps',6800,'manual',start,start+1);const n=await new DailyCoordinator().refresh(()=>s,start+1000,new UnavailableSource());assert.equal(n,0);assert.equal(s.days[0].steps.value,6800);});
test('daily sync bounds intervals after reset, preserves manual override, is idempotent',async()=>{const s=newState(start+500),ranges=[];const source={readInterval:async(a,b)=>{ranges.push([a,b]);return[{key:'steps',value:1234,available:true}];}};const coordinator=new DailyCoordinator();await coordinator.refresh(()=>s,start+day+1000,source);assert.equal(ranges[0][0],start+500);assert.equal(s.days.length,2);await coordinator.refresh(()=>s,start+day+1000,source);assert.equal(s.days.length,2);recordMetric(s,'steps',999,'manual',start+day,start+day+1000);await coordinator.refresh(()=>s,start+day+2000,source);assert.equal(s.days[1].steps.value,999);});
test('late system response after reset cannot resurrect old pet records',async()=>{let s=newState(start);let release;const source={readInterval:()=>new Promise(resolve=>{release=resolve;})};const pending=new DailyCoordinator().refresh(()=>s,start+1000,source);s=newState(start+500);release([{key:'steps',value:9000,available:true}]);await pending;assert.equal(s.days.length,0);});
test('room strips unknown appearance fields and clamps visual values',()=>{const r=new Room('123456','s'),m=r.join(ROOM_VERSION,'123456','a',{...look,legs:900,latitude:30,steps:9000},start);assert.equal(m.appearance.legs,1);assert.equal('latitude'in m.appearance,false);assert.equal('steps'in m.appearance,false);});

