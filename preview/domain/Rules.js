import {                                                                                                                               clamp, dateKey, dayIndex, emptyDay, newTravel, newTimer } from './Model.js';

export const BASELINES = { steps:6000, reading:45, video:120, screen:360 };
export function prune(state       , now        )       {
  const today = dayIndex(dateKey(now));
  state.days = state.days.filter(d => dayIndex(d.date) > today-30 && dayIndex(d.date) <= today && dayIndex(d.date) >= dayIndex(dateKey(state.epoch)));
}
export function ensureDay(state       , now        )            {
  const key=dateKey(now); let day=state.days.find(d=>d.date===key);
  if (!day) { day=emptyDay(key); state.days.push(day); } return day;
}
// Interval start matters: a full pre-reset calendar day must never be reimported after a reset.
export function recordMetric(state       , key           , value        , source        , intervalStart        , intervalEnd        )       {
  if (!Number.isFinite(value) || value < 0 || intervalStart < state.epoch || intervalEnd < intervalStart) throw new Error('记录必须来自重置后的有效时间段');
  const ceiling = key==='steps' ? 200000 : 1440;
  if (value > ceiling) throw new Error('记录超过每日允许范围');
  const day=ensureDay(state,intervalEnd);
  if (dayIndex(dateKey(intervalStart))!==dayIndex(day.date)) throw new Error('请按自然日拆分记录');
  day[key]={value,source,available:true,capturedAt:intervalEnd};
  // Backfilling yesterday must not prune today's already-saved manual values.
  const latest=state.days.reduce((time,d)=>Math.max(time,new Date(d.date+'T12:00:00').getTime()),intervalEnd);
  prune(state,latest);
}
export function appearance(state       , now        )             {
  // Rendering must not mutate observed state, including replacing the days array.
  const today=dayIndex(dateKey(now)),epoch=dayIndex(dateKey(state.epoch));
  const days=state.days.filter(d=>dayIndex(d.date)>today-30&&dayIndex(d.date)<=today&&dayIndex(d.date)>=epoch);
  const average=(key           )        => { const values=days.filter(d=>d[key].available).map(d=>d[key].value); return values.length? values.reduce((a,b)=>a+b,0)/values.length:0; };
  const excess=(key          )       =>clamp((average(key)/BASELINES[key]-1)/2,0,1);
  return {legs:clamp(average('steps')/12000,0,1),glasses:clamp(average('reading')/90,0,1),neck:excess('video'),eyes:excess('screen'),belly:clamp(days.reduce((n,d)=>n+Math.min(d.feeds,3),0)/90,0,1),traveling:state.travel.traveling};
}
export function feed(state       , now        )       { prune(state,now);const day=ensureDay(state,now); day.feeds=Math.min(3,day.feeds+1); }
export function resetPet(state       , now        )       { state.epoch=now;state.days=[];state.travel=newTravel(); }
export function distanceKm(a      ,b      )        {
  const r=Math.PI/180, dl=(b.latitude-a.latitude)*r, dn=(b.longitude-a.longitude)*r;
  const h=Math.sin(dl/2)**2+Math.cos(a.latitude*r)*Math.cos(b.latitude*r)*Math.sin(dn/2)**2;
  return 6371*2*Math.asin(Math.sqrt(clamp(h,0,1)));
}
export function updateTravel(t       ,p           ,date       )      {
  if(t.lastDate && dayIndex(date)<=dayIndex(t.lastDate)) return;
  const consecutive=t.lastDate!=='' && dayIndex(date)-dayIndex(t.lastDate)===1;
  t.lastDate=date;
  if(!p || !Number.isFinite(p.latitude)||!Number.isFinite(p.longitude)||Math.abs(p.latitude)>90||Math.abs(p.longitude)>180||!Number.isFinite(p.accuracy)||p.accuracy<0||p.accuracy>1000){t.stableDays=0;t.candidate=null;return;}
  if(!t.home){t.home=p;return;}
  if(distanceKm(t.home,p)<=5){t.traveling=false;t.stableDays=0;t.candidate=null;return;}
  if(distanceKm(t.home,p)>50)t.traveling=true;
  if(!t.traveling)return;
  if(!consecutive||!t.candidate||distanceKm(t.candidate,p)>5){t.candidate=p;t.stableDays=1;}
  else t.stableDays++;
  if(t.stableDays>=10){t.home=p;t.candidate=null;t.stableDays=0;t.traveling=false;}
}
export function addPlan(state      ,text       ,deadline       ,now       )      {
  text=text.trim();if(!text||text.length>80)throw new Error('任务内容须为 1～80 字');
  if(!Number.isFinite(deadline)||deadline<=now)throw new Error('请选择未来的截止时间');
  if(state.plans.length>=30)throw new Error('最多保留 30 个未完成计划');
  const plan={id:`${now}-${Math.random().toString(36).slice(2,9)}`,text,deadline,createdAt:now};state.plans.push(plan);return plan;
}
export function completePlan(state      ,id       )      {state.plans=state.plans.filter(p=>p.id!==id);}
export function nearestPlan(state      )           {return [...state.plans].sort((a,b)=>a.deadline-b.deadline)[0]??null;}
export function planReminder(state      ,now       )        {
  const p=nearestPlan(state);if(!p||now-state.lastReminder<60000)return '';
  state.lastReminder=now;return `${p.deadline<now?'有个计划已经到时间了':'记得你的下一个计划'}：${p.text}`;
}
export function validTimerSeconds(seconds       )         {return Number.isInteger(seconds)&&seconds>=1&&seconds<=36000;}
export function formatTimer(ms       )        {
  const s=Math.ceil(ms/1000);
  return `${String(Math.floor(s/3600)).padStart(2,'0')}:${String(Math.floor(s%3600/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
}
export function timerDisplay(t          ,now       ,selection       )        {
  if(t.phase==='running'||t.phase==='paused')return formatTimer(remainingMs(t,now));
  return validTimerSeconds(Number(selection))?formatTimer(Number(selection)*1000):'--:--:--';
}
export function startTimer(seconds       ,now       )           {
  if(!validTimerSeconds(seconds))throw new Error('倒计时范围为 1 秒至 10 小时');
  return {id:`timer-${now}`,phase:'running',duration:seconds*1000,remaining:seconds*1000,deadline:now+seconds*1000,notified:false,reminderId:-1};
}
export function pauseTimer(t          ,now       )      {if(t.phase!=='running')return;t.remaining=Math.max(0,t.deadline-now);t.phase='paused';t.deadline=0;}
export function resumeTimer(t          ,now       )      {if(t.phase!=='paused')return;t.phase='running';t.deadline=now+t.remaining;}
export function finishTimer(t          ,now       )         {
  if(t.phase!=='running'||now<t.deadline)return false;
  t.phase='finished';t.remaining=0;if(t.notified)return false;t.notified=true;return true;
}
export function remainingMs(t          ,now       )       {return t.phase==='running'?Math.max(0,t.deadline-now):t.remaining;}
export function cancelTimer(state      )      {state.timer=newTimer();}
export class StableClock {
  wall       ; mono       ;
  constructor(wall       ,mono       ){this.wall=wall;this.mono=mono;}
  now(monotonic       )       {return this.wall+Math.max(0,monotonic-this.mono);}
}

