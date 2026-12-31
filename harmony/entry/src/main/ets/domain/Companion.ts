import type { MetricKey } from './Model';

export interface Reading { key:MetricKey; value:number }
export interface Command { kind:string; seconds?:number; readings?:Reading[] }
export interface EntityHint { type:string; text:string; charOffset:number; jsonObject:string }
export interface Draft { title:string; deadline:number; location:string; note:string }
interface TimeValue {
  startTimestamp?:number; start?:string; isIllegal?:boolean; isChangedIllegal?:boolean;
  isPlusTwelveHour?:boolean; repeat?:string; end?:string;
}
interface TimeData { time:TimeValue[] }

function chineseNumber(raw:string):number {
  const text=raw.replace(/两/g,'二').replace(/〇/g,'零');
  const digits='零一二三四五六七八九';
  let value=0, part=0, digit=0;
  for(const char of text){
    const index=digits.indexOf(char);
    if(index>=0){digit=digit*10+index;continue;}
    if(char==='万'){value+=(part+digit)*10000;part=0;}
    else part+=(digit||1)*(char==='千'?1000:char==='百'?100:10);
    digit=0;
  }
  return value+part+digit;
}

function normalize(raw:string):string {
  return raw.replace(/[０-９]/g,(c:string)=>String(c.charCodeAt(0)-65296))
    .replace(/(\d)[,，](?=\d{3}(?!\d))/g,'$1')
    .replace(/半个?小时/g,'30分钟')
    .replace(/[零〇一二三四五六七八九十百千万两]+(?=个?小时|分钟|步|秒|点|分)/g,
      (s:string)=>String(chineseNumber(s)));
}

function minutes(text:string):number {
  const match=text.match(/^(\d+)个?(小时|时|h|分钟|分|min)(?:(\d+)(?:分钟|分|min))?/i);
  if(!match)return NaN;
  if(/小时|时|h/i.test(match[2]))return Number(match[1])*60+Number(match[3]||0);
  return Number(match[1]);
}

// Match adjacent label/value pairs only. Never borrow another row's number or a goal.
export function extractReadings(raw:string):Reading[] {
  const lines=normalize(raw).replace(/[ \t:：]/g,'').split(/[\r\n;；。]+/).filter(s=>s.length>0);
  const values=new Map<MetricKey,number>();
  const conflicting=new Set<MetricKey>();
  function add(key:MetricKey,n:number):void {
    if(!Number.isInteger(n)||n<0||n>(key==='steps'?200000:1440))return;
    if(values.has(key)&&values.get(key)!==n)conflicting.add(key);
    values.set(key,n);
  }
  for(let i=0;i<lines.length;i++){
    let line=lines[i];
    if(!/\d/.test(line)&&/^\d/.test(lines[i+1]||'')&&/步数|阅读|视频|屏幕|使用|时长|昨日|目标|平均|日均/.test(line)){
      line+=lines[++i];
    }
    if(/昨日|昨天|上周|日均|本周|平均|目标|还差|明天|计划/.test(line))continue;
    const steps=line.match(/(?:步数|走了?|行走|步行)(?:[（(]步[）)])?(\d+)(?![\d.万分钟小时])|(\d+)步(?!数)/);
    if(steps)add('steps',Number(steps[1]||steps[2]));
    const labels=/(阅读|看书|读书|读了|视频|看了|屏幕|亮屏|使用手机|手机使用|使用设备|使用时间|使用时长)/g;
    let label:RegExpExecArray|null;
    while((label=labels.exec(line))!==null){
      const tail=line.slice(labels.lastIndex);
      const rest=tail.replace(/^(?:使用|总计|总|观看|时长|时间|了|累计|共|达|用时)*/,'');
      labels.lastIndex+=tail.length-rest.length;
      const n=minutes(rest);
      if(label[0]==='读了'||label[0]==='看了'){
        if(/(?:分钟|分|小时)(?:的)?书/.test(rest))add('reading',n);
        else if(/(?:分钟|分|小时)(?:的)?视频/.test(rest))add('video',n);
      }else if(/阅读|看书|读书/.test(label[0]))add('reading',n);
      else if(label[0]==='视频')add('video',n);
      else add('screen',n);
    }
  }
  const results:Reading[]=[];
  values.forEach((value:number,key:MetricKey)=>{if(!conflicting.has(key))results.push({key,value});});
  return results;
}

export function commandFor(raw:string):Command {
  const text=normalize(raw.replace(/[\s，,。！!？?]/g,'')).replace(/^(?:你好)?团团/,'').replace(/团团$/,'');
  if(/^(?:给团团|请|快)?(?:喂食|喂一口|吃饭|开饭|吃东西)[啦吧呀啊了]*$/.test(text))return {kind:'feed'};
  if(/^(摸摸头?|抚摸|摸头)$/.test(text))return {kind:'pet'};
  if(/^(转个圈|转一圈|转圈)$/.test(text))return {kind:'spin'};
  if(/^(摇一摇|摇摇)$/.test(text))return {kind:'dizzy'};
  if(/^(晚安|睡觉了?|睡吧)$/.test(text))return {kind:'sleep'};
  if(/^(今天)?(还有什么|有哪些|查看|看看|打开|我的)(待办|计划|任务)$/.test(text))return {kind:'plans'};
  if(/^(一起运动|陪我运动|开始运动)$/.test(text))return {kind:'motion'};
  const timer=text.match(/^(?:开始|设置|开启)?(?:专注|倒计时|计时)(\d+个?(?:分钟|分|秒钟?|小时)(?:\d+分钟?)?)$/);
  if(timer)return {kind:'timer',seconds:timer[1].includes('秒')?parseInt(timer[1],10):minutes(timer[1])*60};
  if(/提醒|计划|明天|后天|星期|下周|\d+点|[一二三四五六七八九十]+点/.test(text))return {kind:'plan'};
  const readings=extractReadings(raw);
  return readings.length?{kind:'record',readings}:{kind:'unknown'};
}

function fallbackTime(raw:string,now:number):number {
  const time=normalize(raw).match(/(今天|明天|后天|今晚|明晚)?\s*(上午|早上|中午|下午|晚上|凌晨)?\s*(\d{1,2})(?:点(半|\d{1,2}分?)?|[:：](\d{2}))/);
  if(!time)return 0;
  const day=time[1]||'', period=time[2]||'';
  let hour=Number(time[3]);
  const minute=time[4]==='半'?30:parseInt(time[4]||time[5]||'0',10);
  if(hour>23||minute>59)return 0;
  if(/下午|晚上|晚/.test(day+period)&&hour<12)hour+=12;
  if(period==='中午'&&hour<6)hour+=12;
  if(period==='凌晨'&&hour===12)hour=0;
  const result=new Date(now);
  result.setDate(result.getDate()+(day==='后天'?2:day.startsWith('明')?1:0));
  result.setHours(hour,minute,0,0);
  return result.getTime();
}

export function planDraft(raw:string,entities:EntityHint[],now:number):Draft {
  const times=entities.filter(e=>e.type==='datetime');
  const modelPlace=entities.find(e=>e.type==='location')?.text;
  const places=raw.match(/[去到在](?:图书馆|教学楼|自习室|体育馆|实验室|食堂|操场|宿舍)/g);
  const location=modelPlace||(places?.length===1?places[0].slice(1):'');
  const draft:Draft={title:raw.trim(),location,deadline:0,note:'请手动确认截止时间'};
  if(times.length>1){draft.note='识别到多个时间，请选择截止时间';return draft;}
  const entity=times[0];
  let span=entity?.text||'';
  if(entity){
    try{
      const data=JSON.parse(entity.jsonObject) as TimeData;
      if(data.time.length>1)return draft;
      const entry=data.time[0];
      if(entry.isIllegal||entry.isChangedIllegal||entry.repeat||entry.isPlusTwelveHour)return draft;
      if(entry.end&&entry.end!==entry.start){draft.note='识别到时间段，请选择截止时间';return draft;}
      if(entry.start&&!/^\d{4}-\d\d-\d\dT\d{2}:\d{2}/.test(entry.start))return draft;
      if(entry.startTimestamp)draft.deadline=entry.startTimestamp;
      else if(entry.start)draft.deadline=new Date(entry.start).getTime();
    }catch(error){ /* Some devices only report the source span. */ }
  }
  if(!draft.deadline){
    const match=raw.match(/(?:今天|明天|后天|今晚|明晚)?\s*(?:上午|早上|中午|下午|晚上|凌晨)?\s*[零〇一二三四五六七八九十两\d]{1,3}(?:点(?:半|[零〇一二三四五六七八九十两\d]+分?)?|[:：]\d{2})/g);
    if(!match||match.length!==1||/星期|周[一二三四五六日天]|[年月号]|每天|昨天|\d[./-]\d|大后天|[天日]后|点[一二三四五六七八九十]+刻/.test(raw))return draft;
    span=match[0];
    draft.deadline=fallbackTime(span,now);
  }
  if(!Number.isFinite(draft.deadline)||draft.deadline<=now||draft.deadline>new Date(2100,11,31,23,59).getTime()){
    draft.deadline=0;
    return draft;
  }
  const offset=entity&&entity.text===span?entity.charOffset:raw.indexOf(span);
  if(span&&offset>=0&&raw.slice(offset,offset+span.length)===span){
    draft.title=(raw.slice(0,offset)+raw.slice(offset+span.length)).trim()
      .replace(/^(?:团团[，, ]*)?(?:请|帮我)?(?:提醒我|添加计划|新建计划|记得)?[，,：: ]*/,'')
      .replace(/[。，, ]+$/,'');
  }
  draft.note=`${entity?'识别到':'按文字推算'}：${span}，请核对`;
  if(location&&!modelPlace)draft.note+='（地点按文字推断）';
  return draft;
}
