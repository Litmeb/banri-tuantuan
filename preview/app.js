import {newState,dateKey,newTimer} from './domain/Model.js';
import {appearance,recordMetric,feed,resetPet,updateTravel,addPlan,completePlan,nearestPlan,planReminder,startTimer,pauseTimer,resumeTimer,finishTimer,timerDisplay,validTimerSeconds,StableClock} from './domain/Rules.js';
import {Room,ROOM_VERSION} from './domain/Room.js';
import {drawPet} from './pet.js';
import {CabinPainter} from './cabin.js';
import {PetTurn} from './domain/PetTurn.js';
import {actionDuration,actionBusy} from './domain/PetAction.js';
let actionStarted=0;
const petTurn=new PetTurn();
const cabinPainter=new CabinPainter(),cabinImage=new Image();
cabinImage.src='assets/chat_cabin.png';
const $=s=>document.querySelector(s), key='banri-preview-v1';
let state=newState(Date.now()),tab=new URLSearchParams(location.search).get('tab')==='room'?1:0,action='',actionUntil=0,frame=0,clock=new StableClock(Date.now(),performance.now());
let duration='1500';
try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved?.version===1&&Array.isArray(saved.days)&&Array.isArray(saved.plans)&&saved.timer&&saved.settings&&saved.travel)state=saved;}catch{localStorage.setItem(`${key}-recovery`,localStorage.getItem(key)||'');}
function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch{toast('本地保存失败，请检查浏览器存储空间');}}
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),2600);}
function escape(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let audio;function sound(type='touch'){if(!state.settings.sound)return;audio??=new Audio();audio.src=`audio/${type}.wav`;audio.volume=.45;audio.play().catch(()=>{});}
let music;function syncMusic(){music??=new Audio('audio/room.wav');music.loop=true;music.volume=.15;if(state.settings.music&&!document.hidden)music.play().catch(()=>{});else music.pause();}
function animate(name){if(actionBusy(action)&&performance.now()<actionUntil&&name!=='alarm')return;action=name;actionStarted=performance.now();actionUntil=actionStarted+actionDuration(name);if(actionBusy(name))petTurn.cancel();if(name==='feed')sound('feed');else if(name==='alarm')sound('alarm');else sound();}
function modal(html){$('#dialog-content').innerHTML=html;$('#dialog').showModal();}
const titles=['今天也有团团陪你','来小屋坐一会儿','慢慢做，也很好','留一段时间给自己'];
const eyebrows=['A LITTLE COMPANION','OUR LITTLE ROOM','ONE THING AT A TIME','A MOMENT FOR YOU'];
function switchTab(next){stopMove();petTurn.cancel();tab=next;render();}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>switchTab(Number(b.dataset.tab)));
function render(){
 $('#heading').textContent=titles[tab];$('#eyebrow').textContent=eyebrows[tab];document.querySelectorAll('nav button').forEach((b,i)=>b.classList.toggle('active',i===tab));
 if(tab===0)renderPet();if(tab===1)renderRoom();if(tab===2)renderPlans();if(tab===3)renderTimer();
}
function renderPet(){
 petTurn.cancel();
 const d=state.days.find(d=>d.date===dateKey(Date.now())),p=nearestPlan(state);
 $('#page').innerHTML=`<div class="scene"><span class="tag">${state.travel.traveling?'旅行中的团团':'团团的小小日常'}</span><canvas id="pet" aria-label="团团，点击抚摸"></canvas></div><div class="speech" id="speech">${p?escape((p.deadline<Date.now()?'这个计划到时间啦：':'一起记着这件事：')+p.text):'今天过得怎么样？摸摸我，说给我听吧。'}</div><div class="actions"><button class="primary" id="feed">♡ 给团团喂一口</button><button class="secondary" id="shake">摇一摇</button></div><div class="section-head"><h3>生活的小印记</h3><button class="text-btn" id="record">记录今天 ↗</button></div><div class="metrics">${[['steps','走过的路','步'],['reading','读过的书','分钟'],['video','看过的视频','分钟'],['screen','屏幕时光','分钟']].map(([k,label,unit])=>`<div class="metric"><label>${label}</label><strong>${d?.[k].available?d[k].value:'—'} <small>${unit}</small></strong><small>${d?.[k].available?(d[k].source==='demo'?'课堂演示数据':d[k].source==='manual'?'手动记录':'系统授权数据'):'还没有记录'}</small></div>`).join('')}</div><p class="note">最近 30 天，慢慢影响团团。没有记录的日子不算零。<br>本页是浏览器演示；系统数据须在鸿蒙真机授权。</p>`;
 $('#feed').onclick=()=>{if(actionBusy(action)&&performance.now()<actionUntil)return;feed(state,Date.now());save();animate('feed');$('#speech').textContent='嚼嚼……谢谢你，我吃得好开心！';};
 bindPetTurn($('#pet'));$('#shake').onclick=()=>{if(action==='dizzy'&&performance.now()<actionUntil)return;animate('dizzy');};$('#record').onclick=recordDialog;
}
function bindPetTurn(canvas){
 canvas.setAttribute('aria-label','团团，左右滑动转身，轻点抚摸');
 canvas.setAttribute('role','img');
 const hint=document.createElement('span');hint.className='turn-hint';hint.textContent='左右滑动转身 · 轻点抚摸';canvas.parentElement.append(hint);
 canvas.onpointerdown=e=>{if(e.button!==0||!e.isPrimary||actionBusy(action))return;if(petTurn.begin(e.pointerId,e.clientX,e.clientY,canvas.clientWidth))canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(petTurn.move(e.pointerId,e.clientX,e.clientY))canvas.classList.add('turning');};
 canvas.onpointerup=e=>{petTurn.move(e.pointerId,e.clientX,e.clientY);const tap=petTurn.end(e.pointerId);if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);canvas.classList.remove('turning');if(tap)animate('pet');};
 canvas.onpointercancel=e=>{petTurn.cancel(e.pointerId);canvas.classList.remove('turning');};
 canvas.onlostpointercapture=e=>{petTurn.cancel(e.pointerId);canvas.classList.remove('turning');};
}
function recordDialog(){
 const d=state.days.find(d=>d.date===dateKey(Date.now()));
 modal(`<h3>记录今天的小日常</h3><p class="note">仅记录养成开始后的数值。空白表示暂无数据，不会当作零。</p>${[['steps','步数',200000],['reading','阅读分钟',1440],['video','视频分钟',1440],['screen','屏幕总分钟',1440]].map(([k,l,max])=>`<label class="field">${l}<input class="input" id="m-${k}" type="number" min="0" max="${max}" value="${d?.[k].available?d[k].value:''}" placeholder="暂无记录"></label>`).join('')}<button class="primary full" id="save-record">保存手动记录</button>`);
 $('#save-record').onclick=()=>{try{const now=Date.now(),midnight=new Date().setHours(0,0,0,0),candidate=structuredClone(state);for(const k of ['steps','reading','video','screen']){const value=$(`#m-${k}`).value;if(value!=='')recordMetric(candidate,k,Number(value),'manual',Math.max(midnight,candidate.epoch),now);}state=candidate;save();$('#dialog').close();render();toast('已保存，仅保存在这台设备');}catch(e){toast(e.message);}};
}
function renderPlans(){
 const plans=[...state.plans].sort((a,b)=>a.deadline-b.deadline);
 $('#page').innerHTML=`<div class="banner">给重要的小事，留一个位置。<br>团团会替你记着最近的一件。 ${plans.length}/30</div><button class="primary full" id="add-plan">＋ 写一个新计划</button><div style="height:20px"></div>${plans.length?plans.map(p=>`<article class="plan" data-id="${p.id}"><button class="check" aria-label="完成 ${escape(p.text)}"></button><div class="content"><p>${escape(p.text)}</p><small class="${p.deadline<Date.now()?'late':''}">${p.deadline<Date.now()?'已逾期 · ':''}${new Date(p.deadline).toLocaleString('zh-CN',{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'})}</small></div></article>`).join(''):'<div class="empty"><b>☷</b>还没有待办的小事<br>从一件简单的事开始吧</div>'}`;
 $('#add-plan').onclick=()=>{modal('<h3>写下你的小计划</h3><label class="field">想做什么<input class="input" id="task" maxlength="80" placeholder="例如：读完今天的二十页"></label><label class="field">截止时间<input class="input" id="deadline" type="datetime-local"></label><button id="save-plan" class="primary full">交给团团记住</button>');$('#save-plan').onclick=()=>{try{addPlan(state,$('#task').value,new Date($('#deadline').value).getTime(),Date.now());save();$('#dialog').close();render();toast('团团已经记住啦');}catch(e){toast(e.message);}};};
 document.querySelectorAll('.plan .check').forEach(b=>b.onclick=()=>{const item=b.closest('.plan');completePlan(state,item.dataset.id);save();sound('success');item.classList.add('done');b.disabled=true;setTimeout(render,state.settings.animation?400:0);});
}
function renderTimer(){const active=['running','paused'].includes(state.timer.phase);
 $('#page').innerHTML=`<p class="note" style="text-align:center">不用着急。团团会在时间到时叫你。</p><div class="timer-circle"><strong id="timer-text">${timerDisplay(state.timer,clock.now(performance.now()),duration)}</strong><p id="timer-label">${state.timer.phase==='running'?'专注于此刻':state.timer.phase==='paused'?'稍作休息':'准备好就开始'}</p></div>${active?`<div class="actions"><button class="primary" id="timer-toggle">${state.timer.phase==='running'?'暂停一下':'继续计时'}</button><button class="secondary" id="timer-cancel">取消</button></div>`:`<div class="presets">${[300,1500,3600].map(s=>`<button data-seconds="${s}" aria-pressed="false">${s/60} 分钟</button>`).join('')}</div><label class="field">自定义时长（秒，最多 10 小时）<input class="input" id="seconds" type="number" min="1" max="36000" value="${escape(duration)}"></label><button class="primary full" id="timer-start">开始这段时光</button>`}<div class="banner">浏览器演示不能保证后台准时提醒。正式鸿蒙应用需开通系统代理提醒并取得授权。</div>`;
 if(active){$('#timer-toggle').onclick=()=>{state.timer.phase==='running'?pauseTimer(state.timer,clock.now(performance.now())):resumeTimer(state.timer,clock.now(performance.now()));save();render();};$('#timer-cancel').onclick=()=>{state.timer=newTimer();save();render();};}
 else{
  const presets=document.querySelectorAll('[data-seconds]');
  const update=()=>{$('#timer-text').textContent=timerDisplay(state.timer,clock.now(performance.now()),duration);$('#timer-start').disabled=!validTimerSeconds(Number(duration));presets.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.seconds)===Number(duration))));};
  presets.forEach(b=>b.onclick=()=>{duration=b.dataset.seconds;$('#seconds').value=duration;update();});
  $('#seconds').oninput=e=>{duration=e.target.value;update();};
  $('#timer-start').onclick=()=>{try{state.timer=startTimer(Number(duration),clock.now(performance.now()));save();syncMusic();render();}catch(e){toast(e.message);}};
  update();
 }
}
$('#settings').onclick=()=>{
 modal(`<h3>团团的小设置</h3><label class="field">我的昵称<input id="nickname" class="input" maxlength="12" value="${escape(state.settings.nickname)}"></label>${[['sound','互动音效'],['music','轻柔背景音乐'],['animation','装饰动画']].map(([k,l])=>`<label class="setting">${l}<input type="checkbox" data-setting="${k}" ${state.settings[k]?'checked':''}></label>`).join('')}<p class="note">步数与使用时长：浏览器不支持读取。<br>定位：只在你主动允许后读取当前采样。<br>所有生活记录仅保存在本机。</p><button class="secondary full" id="locate">读取一次当前位置</button><button class="secondary full" id="demo">载入课堂演示记录</button><button class="secondary full" id="reset">重新养成团团</button><button class="danger full secondary" id="clear">清除本机演示数据</button>`);
 $('#nickname').onchange=e=>{const name=e.target.value.trim();if(name)state.settings.nickname=name;save();};
 document.querySelectorAll('[data-setting]').forEach(e=>e.onchange=()=>{state.settings[e.dataset.setting]=e.checked;save();syncMusic();});
 $('#locate').onclick=()=>{if(!navigator.geolocation)return toast('浏览器不支持定位');navigator.geolocation.getCurrentPosition(p=>{updateTravel(state.travel,{latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy},dateKey(Date.now()));save();toast('位置已保存在本机');render();},()=>toast('未取得位置；旅行状态保持不变'),{enableHighAccuracy:false,timeout:10000});};
 $('#demo').onclick=()=>{const now=Date.now();for(const [k,v]of Object.entries({steps:6820,reading:58,video:85,screen:268}))recordMetric(state,k,v,'demo',Math.max(state.epoch,new Date().setHours(0,0,0,0)),now);save();$('#dialog').close();render();toast('已载入明确标记的课堂演示数据');};
 $('#reset').onclick=()=>{if(confirm('重新养成团团？会清除养成与旅行记录，计划和倒计时保留。')){resetPet(state,Date.now());save();$('#dialog').close();render();toast('从现在开始，一起重新长大');}};
 $('#clear').onclick=()=>{if(confirm('清除这台浏览器内的全部演示记录，包括计划和倒计时？')){leaveRoom();state=newState(Date.now());save();$('#dialog').close();render();syncMusic();}};
};
// Preview transport is explicitly same-browser BroadcastChannel, not a fake hotspot implementation.
const clientId=crypto.randomUUID();const channel=new BroadcastChannel(`banri-room-preview-v${ROOM_VERSION}`);
let host=null,members=[],myId=0,joined=false,roomCode='',session='',seq=0,hostBeat=0,lastSent=0,pendingJoin=false;
let dx=0,dy=0,owners=new Map(),lastSeen=new Map();
function transmit(payload){channel.postMessage({...payload,client:clientId,version:ROOM_VERSION});}
function stopMove(){dx=dy=0;const knob=$('.joystick span');if(knob)knob.style.transform='';}
function sendInput(){const input={sequence:++seq,x:dx,y:dy};if(host)host.input(myId,input,Date.now());else transmit({type:'input',session,input});}
function leaveRoom(){if(host)transmit({type:'closed',session});else if(joined)transmit({type:'leave',session});host=null;joined=false;myId=0;members=[];session='';owners.clear();lastSeen.clear();stopMove();}
channel.onmessage=({data:m})=>{
 if(m.version!==ROOM_VERSION)return;
 if(host){
  if(m.type==='join'&&m.code===roomCode){try{let id=owners.get(m.client);if(!id){const member=host.join(m.version,m.code,m.nickname,m.look,Date.now());id=member.id;owners.set(m.client,id);}lastSeen.set(m.client,Date.now());transmit({type:'accepted',target:m.client,id,session,code:roomCode});}catch(e){transmit({type:'error',target:m.client,text:e.message});}}
  else if(m.session===session){const id=owners.get(m.client);if(!id)return;lastSeen.set(m.client,Date.now());if(m.type==='input')host.input(id,m.input,Date.now());if(m.type==='leave'){host.leave(id);owners.delete(m.client);lastSeen.delete(m.client);}}return;
 }
 if(m.type==='accepted'&&m.target===clientId&&pendingJoin){myId=m.id;session=m.session;roomCode=m.code;joined=true;pendingJoin=false;hostBeat=Date.now();render();}
 else if(m.type==='error'&&m.target===clientId){toast(m.text);}
 else if(joined&&m.session===session){
  if(m.type==='snapshot'){members=m.members;hostBeat=Date.now();if(!members.some(p=>p.id===myId)){leaveRoom();render();toast('你已离开房间');}}
  if(m.type==='closed'){leaveRoom();render();toast('房主已关闭房间');}
 }
};
function renderRoom(){
 $('#page').innerHTML=`<div class="banner">${joined?`小屋 ${escape(roomCode)} · ${host?'你是房主':'已加入'} · 最多 8 人`:'浏览器体验：在另一个同地址标签页加入。正式手机端使用同一热点 / Wi-Fi。'}</div><div class="room-stage"><span class="tag" id="member-count">${joined?members.length:0} 位朋友</span><canvas id="room-canvas"></canvas></div>${joined?'<div class="joystick" aria-label="按住拖动移动团团"><span></span></div><div class="actions"><button id="members" class="secondary">房间成员</button><button id="leave" class="secondary">离开小屋</button></div>':'<div class="actions"><button class="primary" id="host">开一间小屋</button><button class="secondary" id="join">拜访朋友</button></div>'}`;
 if(!joined){$('#host').onclick=()=>{roomCode=String(100000+Math.floor(Math.random()*900000));session=crypto.randomUUID();host=new Room(roomCode,session);myId=host.join(ROOM_VERSION,roomCode,state.settings.nickname,appearance(state,Date.now()),Date.now()).id;joined=true;members=host.members;render();};$('#join').onclick=()=>{modal('<h3>拜访朋友的小屋</h3><label class="field">6 位加入码<input class="input" id="room-code" inputmode="numeric" maxlength="6"></label><button class="primary full" id="join-now">进入小屋</button>');$('#join-now').onclick=()=>{const code=$('#room-code').value;if(!/^\d{6}$/.test(code))return toast('请输入 6 位加入码');pendingJoin=true;transmit({type:'join',code,nickname:state.settings.nickname,look:appearance(state,Date.now())});$('#dialog').close();setTimeout(()=>{if(pendingJoin){pendingJoin=false;toast('未找到房间，请确认房主标签页仍打开');}},2500);};};return;}
 const stick=$('.joystick');function move(e){const r=stick.getBoundingClientRect();const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,l=Math.max(36,Math.hypot(x,y));dx=x/l;dy=y/l;stick.querySelector('span').style.transform=`translate(${dx*32}px,${dy*32}px)`;}
 stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);move(e);};stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))move(e);};stick.onpointerup=stopMove;stick.onpointercancel=stopMove;stick.onlostpointercapture=stopMove;
 $('#leave').onclick=()=>{leaveRoom();render();};
 $('#members').onclick=()=>{modal(`<h3>小屋里的朋友</h3>${members.map(m=>`<div class="room-member"><span>${escape(m.nickname)}${m.id===myId?'（我）':''}</span>${m.id!==myId&&host?`<button data-kick="${m.id}">移出</button>`:''}</div>`).join('')}`);document.querySelectorAll('[data-kick]').forEach(b=>b.onclick=()=>{const id=Number(b.dataset.kick);for(const [client,member] of owners){if(member===id){owners.delete(client);lastSeen.delete(client);break;}}host?.leave(id);$('#dialog').close();toast('已移出房间');});};
}
function setupCanvas(canvas){const r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio,2);if(canvas.width!==Math.floor(r.width*dpr)||canvas.height!==Math.floor(r.height*dpr)){canvas.width=Math.floor(r.width*dpr);canvas.height=Math.floor(r.height*dpr);}const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,r.width,r.height);return [c,r];}
let lastFrame=performance.now(),lastHost=0;
function loop(time){frame=requestAnimationFrame(loop);if(document.hidden)return;const dt=Math.min(.05,(time-lastFrame)/1000);lastFrame=time;if(time>actionUntil)action='';const t=state.settings.animation?time/1000:0;
 const pet=$('#pet');if(pet){const[c,r]=setupCanvas(pet),yaw=petTurn.step(dt,state.settings.animation);pet.dataset.angle=yaw.toFixed(4);pet.dataset.action=action;drawPet(c,r.width/2,r.height*.59,Math.min(r.width/260,r.height/240),t,appearance(state,Date.now()),state.settings.animation?action:'',false,0,yaw,(time-actionStarted)/1000);const hint=$('.turn-hint');if(hint)hint.textContent=action==='feed'?'端碗吃饭中…':action==='dizzy'?'晕乎乎的，休息一下…':'左右滑动转身 · 轻点抚摸';}
 if(host){host.tick(dt,Date.now());members=host.members;if(time-lastHost>100){for(const [client,last] of lastSeen){if(Date.now()-last>5000){host.leave(owners.get(client));owners.delete(client);lastSeen.delete(client);}}transmit({type:'snapshot',session,members});lastHost=time;}}
 if(joined&&time-lastSent>120){sendInput();lastSent=time;}if(joined&&!host&&Date.now()-hostBeat>5000){leaveRoom();if(tab===1)render();toast('与房主的连接已断开');}
 const room=$('#room-canvas');if(room){const[c,r]=setupCanvas(room),layout=cabinPainter.layout(r.width,r.height);
  if(cabinImage.complete&&cabinImage.naturalWidth){c.drawImage(cabinImage,layout.x,layout.y,layout.width,layout.height);cabinPainter.draw(c,r.width,r.height,t);}
  for(const m of members){const x=layout.floorX+m.x*layout.unit,y=layout.floorY+m.y*layout.unit;drawPet(c,x,y,layout.unit,t,m.appearance,'',true,state.settings.animation?Math.hypot(m.vx,m.vy):0);c.font='10px Microsoft YaHei';c.textAlign='center';c.lineWidth=3;c.strokeStyle='#fff5df';c.strokeText(m.nickname,x,y+21);c.fillStyle='#51412e';c.fillText(m.nickname,x,y+21);}
  $('#member-count').textContent=`${members.length} 位朋友`;
 }
}
setInterval(()=>{const now=clock.now(performance.now());if(finishTimer(state.timer,now)){save();if(!document.hidden){switchTab(0);animate('alarm');$('#speech').textContent='时间到啦！伸个懒腰，看看窗外吧。';}toast('时间到了，团团来提醒你啦');}const display=$('#timer-text');if(display)display.textContent=timerDisplay(state.timer,now,duration);if(tab===0){const text=planReminder(state,Date.now());if(text&&$('#speech')){$('#speech').textContent=text;save();}}},250);
document.addEventListener('visibilitychange',()=>{petTurn.cancel();stopMove();syncMusic();if(document.hidden&&host){leaveRoom();if(tab===1)render();}if(!document.hidden){lastFrame=performance.now();clock=new StableClock(Date.now(),performance.now());}});
window.addEventListener('pagehide',()=>{leaveRoom();save();});
render();loop(performance.now());
