import { common } from '@kit.AbilityKit';
import { BusinessError, systemDateTime } from '@kit.BasicServicesKit';
import { promptAction } from '@kit.ArkUI';
import { State, Plan, MetricKey, newState, newTimer, dateKey } from '../domain/Model';
import { appearance, feed, resetPet, recordMetric, updateTravel, addPlan, completePlan, planReminder, startTimer, pauseTimer, resumeTimer, finishTimer, remainingMs, timerDisplay, validTimerSeconds, StableClock, prune } from '../domain/Rules';
import { Member } from '../domain/Room';
import { LocalStore } from '../platform/LocalStore';
import { DeviceCapabilities, CAPABILITIES, Capability } from '../platform/Capabilities';
import { Sound } from '../platform/Sound';
import { PetView, RoomView } from '../pet/PetView';
import { actionDuration, actionBusy } from '../domain/PetAction';
import { LanRoom, FoundRoom } from '../network/LanRoom';
import { DailyCoordinator, UnavailableSource } from '../domain/Daily';
import { commandFor, extractReadings, Reading } from '../domain/Companion';
import { Listening } from '../platform/Listening';
import { SIMULATOR, phrases, plans, shots, understand } from '../platform/Simulator';
import { readShot, selectPhoto } from '../platform/Photos';
import { Workout } from './Workout';
import { Decorate } from './Decorate';

@Entry
@Component
struct Index {
  @State data:State=newState(Date.now());
  @State tab:number=0;
  @State @Watch('panelChanged') panel:string='';
  @State loaded:boolean=false;
  @State error:string='';
  @State action:string='';
  @State actionStarted:number=0;
  @State speech:string='今天过得怎么样？摸摸我，说给我听吧。';
  @State now:number=Date.now();
  @State taskText:string='';
  @State due:number=Date.now()+3600000;
  @State duration:string='1500';
  @State stepText:string='';
  @State readText:string='';
  @State videoText:string='';
  @State screenText:string='';
  @State address:string='';
  @State joinCode:string='';
  @State joinPort:number=43821;
  @State roomBusy:boolean=false;
  @State members:Member[]=[];
  @State found:FoundRoom[]=[];
  @State roomReady:boolean=false;
  @State roomTitle:string='小屋还没有开启';
  @State stickX:number=0;
  @State stickY:number=0;
  @State moving:boolean=false;
  @State reminderStatus:string='系统提醒尚未开启';
  @State removing:string='';
  @State completedVisual:Plan[]=[];
  @State stickers:string[]=['','',''];
  @State listening:boolean=false;
  @State heard:string='';
  @State processing:boolean=false;
  @State note:string='';
  @State extracted:string='';
  @State dueMissing:boolean=false;
  private voice:Listening=new Listening();
  private decorRevision:number=0;
  private request:number=0;
  private closed:boolean=false;
  @StorageLink('foreground') @Watch('foregroundChanged') foreground:boolean=true;
  private store:LocalStore=new LocalStore();private device:DeviceCapabilities=new DeviceCapabilities();private sounds:Sound=new Sound();private lan:LanRoom=new LanRoom();
  private clock:StableClock=new StableClock(Date.now(),systemDateTime.getUptime(systemDateTime.TimeType.STARTUP,false));
  private ticker:number=-1;private animationTimer:number=-1;private operation:number=0;private lastDaily:string='';private movingPointer:number=-1;
  private dailyCoordinator:DailyCoordinator=new DailyCoordinator();private dailySource:UnavailableSource=new UnavailableSource();
  private context():common.UIAbilityContext{return getContext(this) as common.UIAbilityContext;}
  private toast(message:string):void{promptAction.showToast({message,duration:2500});}
  private syncShake():void{
    if(!this.loaded||!this.foreground){this.device.stopShake();return;}
    try{this.device.startShake(()=>{if(this.foreground&&this.tab===0&&this.panel==='')this.act('dizzy');});}catch(error){}
  }
  aboutToAppear():void{this.closed=false;this.load();}
  private async load():Promise<void>{
    try{this.data=await this.store.open(this.context());prune(this.data,Date.now());
      try{this.stickers=await this.store.decorations();}catch(error){this.toast('小屋贴纸暂时无法读取');}
      this.loaded=true;
      this.lan.onChange=()=>{this.members=[...this.lan.members];this.roomReady=this.lan.myId>0;this.roomTitle=this.roomReady?`小屋 ${this.lan.code} · ${this.members.length}/8 位朋友`:'小屋还没有开启';};
      this.lan.onError=(message:string)=>this.toast(message);
      this.ticker=setInterval(()=>this.tick(),250);this.foregroundChanged();this.persist();
    }catch(error){this.error=(error as Error).message;}
  }
  aboutToDisappear():void{this.closed=true;this.request++;this.stopVoice();clearInterval(this.ticker);clearTimeout(this.animationTimer);this.device.stopShake();this.lan.close();this.sounds.stopAll();}
  private panelChanged():void {
    this.request++;this.stopVoice();this.note='';this.processing=false;this.heard='';this.extracted='';
    this.stepText='';this.readText='';this.videoText='';this.screenText='';
    this.dueMissing=false;this.taskText='';
    if(this.panel==='plan')this.due=Date.now()+3600000;
  }
  onBackPress():boolean {
    if(!this.panel)return false;
    this.back();
    return true;
  }
  private back():void {
    this.stopMove();
    if(this.panel==='join'&&this.roomBusy)this.lan.close();
    this.panel='';this.lan.stopDiscovery();
  }
  private persist():void{if(!this.loaded)return;this.data=JSON.parse(JSON.stringify(this.data)) as State;this.store.save(this.data).catch(()=>this.toast('保存失败，请检查手机存储空间'));}
  private foregroundChanged():void{
    if(!this.loaded)return;
    if(this.foreground){this.clock=new StableClock(Date.now(),systemDateTime.getUptime(systemDateTime.TimeType.STARTUP,false));this.tick();
      this.syncShake();this.daily();
      if(this.data.settings.sound)this.sounds.prepareEffects(this.context());
      if(this.data.settings.music)this.sounds.startMusic(this.context());
    }else{
      if(this.listening){this.note='已停止语音输入';this.heard='';}
      this.stopVoice();this.stopMove();this.device.stopShake();this.sounds.stopAll();this.lan.close();
    }
  }
  private tick():void{
    this.now=this.clock.now(systemDateTime.getUptime(systemDateTime.TimeType.STARTUP,false));
    const published=this.data.timer.reminderId>=0;
    if(finishTimer(this.data.timer,this.now)){
      const id=this.data.timer.reminderId;this.data.timer.reminderId=-1;this.operation++;this.persist();
      this.device.cancel(id).catch(()=>{});
      if(this.foreground){this.tab=0;this.panel='';this.speech='时间到啦！伸个懒腰，看看窗外吧。';this.act('alarm',!published);}
    }
    if(!this.foreground)return;
    const date=new Date();if(date.getHours()===23&&date.getMinutes()===59)this.daily();
    if(this.tab===0&&this.panel===''){const message=planReminder(this.data,Date.now());if(message){this.speech=message;this.persist();}}
  }
  private async daily():Promise<void>{
    if(!this.foreground)return;
    const date=new Date();const stamp=`${dateKey(Date.now())}-${date.getHours()===23&&date.getMinutes()===59?'close':'resume'}`;
    if(this.lastDaily===stamp)return;this.lastDaily=stamp;
    const epoch=this.data.epoch;
    // Wire an approved Health/ScreenTime provider here after verifying its actual interval contract.
    try{await this.dailyCoordinator.refresh(()=>this.data,Date.now(),this.dailySource);if(this.data.epoch!==epoch)return;
      if(this.foreground&&this.data.travel.lastDate!==dateKey(Date.now())){
        try{const point=await this.device.locateIfAuthorized(this.context(),()=>this.foreground&&this.data.epoch===epoch);if(point&&this.foreground&&this.data.epoch===epoch)updateTravel(this.data.travel,point,dateKey(Date.now()));}catch(error){}
      }
      this.persist();
    }catch(error){this.toast('生活记录同步暂未完成，已有记录保留');}
  }
  private act(name:string,playSound:boolean=true):void{
    if(this.action===name||(actionBusy(this.action)&&name!=='alarm'))return;clearTimeout(this.animationTimer);this.actionStarted=Date.now();this.action=name;
    if(this.data.settings.sound&&playSound)this.sounds.playEffect(this.context(),name==='alarm'?'alarm':name==='feed'?'feed':'touch');
    this.animationTimer=setTimeout(()=>{this.action='';},actionDuration(name));
  }
  private feedPet():void {
    if(actionBusy(this.action))return;
    feed(this.data,Date.now());this.persist();this.act('feed');this.speech='嚼嚼……谢谢你，我吃得好开心！';
  }
  private reward():string {
    const today=this.data.days.find(d=>d.date===dateKey(Date.now()));
    if(today&&today.feeds>=3)return '完成挑战！团团今天已经吃饱啦';
    feed(this.data,Date.now());this.persist();
    if(this.data.settings.sound)this.sounds.playEffect(this.context(),'success');
    return '完成挑战，团团吃到一口饭啦！';
  }
  private async saveDecor(slots:string[]):Promise<void> {
    const id=this.request;
    const revision=++this.decorRevision;
    await this.store.saveDecorations(slots);
    if(this.closed||revision!==this.decorRevision)return;
    this.stickers=slots;
    if(id===this.request){this.panel='';this.toast('小屋布置已保存');}
  }
  private clearData():void {
    this.operation++;this.decorRevision++;
    const id=this.data.timer.reminderId;
    this.device.cancel(id).catch(()=>this.toast('系统提醒取消失败'));
    this.lan.close();this.sounds.stopAll();
    this.data=newState(Date.now());this.persist();
    this.speech='今天过得怎么样？摸摸我，说给我听吧。';
    this.taskText='';this.stickers=['','',''];this.panel='';
    this.store.saveDecorations(this.stickers).catch(()=>this.toast('贴纸清除失败，请重试'));
  }
  private stopVoice():void {
    this.voice.cancel();
    if(this.listening&&this.data.settings.music&&this.foreground&&!this.closed)this.sounds.startMusic(this.context());
    this.listening=false;
  }
  private speak():void {
    if(this.listening){
      try{this.voice.finish();}catch(error){this.stopVoice();this.note='识别已中止';}
      return;
    }
    if(!this.foreground||this.processing)return;
    this.listening=true;this.heard='';this.note='正在准备麦克风…';
    this.sounds.stopMusic();
    this.voice.start(this.context(),(text:string)=>{
      this.note='团团在听…';this.heard=text;
    },(text:string,error:string)=>{
      this.stopVoice();
      this.note=error||(!text?'没有听清，请再试一次':'');
      if(error||!text||!this.foreground)return;
      this.heard=text;
      if(this.panel==='plan')this.parsePlan(text);
      else if(this.panel==='voice')this.runCommand(text);
    });
  }
  private runCommand(text:string):void {
    const cmd=commandFor(text);
    if(cmd.kind==='unknown'){this.note='没有匹配的指令，可以修改文字或转成计划';return;}
    if(cmd.kind==='plan'){this.tab=2;this.panel='plan';this.parsePlan(text);return;}
    if(cmd.kind==='plans'){this.panel='';this.tab=2;return;}
    if(cmd.kind==='motion'){this.panel='motion';return;}
    if(cmd.kind==='record'&&cmd.readings){
      this.panel='record';this.fillReadings(cmd.readings);return;
    }
    if(cmd.kind==='timer'){
      if(this.data.timer.phase==='running'||this.data.timer.phase==='paused'){
        this.note='已有倒计时，先在倒计时页结束它吧';return;
      }
      if(!cmd.seconds||!validTimerSeconds(cmd.seconds)){this.note='倒计时范围为 1 秒至 10 小时';return;}
      this.duration=String(cmd.seconds);this.panel='';this.tab=3;this.beginTimer();return;
    }
    if(actionBusy(this.action)){this.note='团团还在忙，稍等一下再试';return;}
    this.panel='';
    if(cmd.kind==='feed'){this.feedPet();return;}
    this.act(cmd.kind);
    this.speech=cmd.kind==='sleep'?'晚安，做个好梦。':cmd.kind==='spin'?'转一圈，又见到你啦！':cmd.kind==='pet'?'好舒服呀！':'有一点晕乎乎…';
  }
  private beginTimer():void {
    try{
      this.data.timer=startTimer(Number(this.duration),this.clock.now(systemDateTime.getUptime(systemDateTime.TimeType.STARTUP,false)));
      this.persist();this.updateReminder();
    }catch(error){this.toast((error as Error).message);}
  }
  private async parsePlan(raw:string):Promise<void> {
    const text=raw.trim();
    if(!text){this.note='先写下计划内容吧';return;}
    if(text.length>80){this.note='请先精简至 80 字以内';this.extracted=text;return;}
    const id=++this.request;
    this.processing=true;this.note='正在提取时间与地点…';this.taskText=text;
    const draft=await understand(text);
    if(id!==this.request)return;
    this.processing=false;
    this.note=draft.note+(draft.location?` · 地点：${draft.location}`:'');
    this.dueMissing=!draft.deadline;
    if(draft.deadline)this.due=draft.deadline;
    this.taskText=draft.title;
  }
  private fillReadings(readings:Reading[]):void {
    for(const entry of readings){
      const text=String(entry.value);
      if(entry.key==='steps')this.stepText=text;
      if(entry.key==='reading')this.readText=text;
      if(entry.key==='video')this.videoText=text;
      if(entry.key==='screen')this.screenText=text;
    }
    this.note=readings.length?`填入 ${readings.length} 项，请核对今天的数值`:'未找到明确的数值，请核对原文或手动填写';
  }
  private async applyShot(text:string):Promise<void> {
    if(!text){this.note='没有识别到文字，换张截图试试';return;}
    this.extracted=text;
    if(this.panel==='record')this.fillReadings(extractReadings(text));
    else if(this.panel==='plan'){
      const lines=text.split('\n').filter(line=>line.trim().length>0);
      if(lines.length===1&&text.length<=80)await this.parsePlan(text);
      else this.note='选择含有任务的文字，可再编辑并识别时间';
    }
  }
  private async screenshot():Promise<void> {
    const id=++this.request;
    this.processing=true;this.note='';this.extracted='';
    try{
      const uri=await selectPhoto();
      if(!uri||id!==this.request)return;
      this.note='正在识别截图…';
      const text=await readShot(uri);
      if(id!==this.request)return;
      await this.applyShot(text);
    }catch(error){
      if(id===this.request)this.note=(error as BusinessError).code===200?'文字识别超时，请重试或手动填写':'截图识别不可用，可换图重试或手动填写';
    }
    finally{if(id===this.request)this.processing=false;}
  }
  private async updateReminder():Promise<void>{
    if(SIMULATOR){this.reminderStatus='演示版仅在前台提醒';return;}
    const op=++this.operation;const old=this.data.timer.reminderId;this.data.timer.reminderId=-1;this.persist();
    try{await this.device.cancel(old);}catch(error){this.reminderStatus='旧提醒取消失败，请检查系统提醒';return;}
    if(op!==this.operation)return;
    if(this.data.timer.phase!=='running'){this.reminderStatus='系统提醒尚未开启';return;}
    const timerId=this.data.timer.id;
    try{const id=await this.device.schedule(Math.ceil(remainingMs(this.data.timer,this.now)/1000),this.data.settings.sound,()=>op===this.operation);
      if(op!==this.operation||timerId!==this.data.timer.id||this.data.timer.phase!=='running'){await this.device.cancel(id);return;}
      this.data.timer.reminderId=id;this.reminderStatus='系统已接受后台提醒';this.persist();
    }catch(error){if(op===this.operation)this.reminderStatus='后台提醒未获支持或授权；当前仅能前台提醒';}
  }
  private metricText(key:MetricKey,unit:string):string{const d=this.data.days.find(d=>d.date===dateKey(Date.now()));return d&&d[key].available?`${d[key].value} ${unit}`:'暂无记录';}
  private saveRecords():void{
    if(![this.stepText,this.readText,this.videoText,this.screenText].some(v=>v.trim()!=='')){this.toast('至少填写一项记录');return;}
    try{const next=JSON.parse(JSON.stringify(this.data)) as State;const keys:MetricKey[]=['steps','reading','video','screen'];const values=[this.stepText,this.readText,this.videoText,this.screenText];const now=Date.now();const start=Math.max(new Date().setHours(0,0,0,0),next.epoch);
      for(let i=0;i<keys.length;i++)if(values[i].trim()!=='')recordMetric(next,keys[i],Number(values[i]),'manual',start,now);
      this.data=next;this.persist();this.panel='';this.toast('生活记录已保存');
    }catch(error){this.toast((error as Error).message);}
  }
  private chooseDate():void{DatePickerDialog.show({start:new Date(),end:new Date(2100,11,31),selected:new Date(this.due),onAccept:(value:DatePickerResult)=>{const date=new Date(this.due);date.setFullYear(value.year??date.getFullYear(),value.month??date.getMonth(),value.day??date.getDate());this.due=date.getTime();this.dueMissing=false;}});}
  private chooseTime():void{TimePickerDialog.show({selected:new Date(this.due),useMilitaryTime:true,onAccept:(value:TimePickerResult)=>{const date=new Date(this.due);date.setHours(value.hour??0,value.minute??0,0,0);this.due=date.getTime();this.dueMissing=false;}});}
  private addTask():void{try{addPlan(this.data,this.taskText,this.due,Date.now());this.taskText='';this.persist();this.panel='';this.toast('团团记住啦');}catch(error){this.toast((error as Error).message);}}
  private finishTask(plan:Plan):void{
    if(this.removing!=='')return;this.completedVisual=[plan];completePlan(this.data,plan.id);this.persist();
    this.removing=plan.id;if(this.data.settings.sound)this.sounds.playEffect(this.context(),'success');
    setTimeout(()=>{this.removing='';this.completedVisual=[];},this.data.settings.animation?350:0);
  }
  private stopMove():void{this.movingPointer=-1;this.moving=false;this.stickX=0;this.stickY=0;this.lan.move(0,0);}
  private stickTouch(event:TouchEvent):void{
    if(event.type===TouchType.Up||event.type===TouchType.Cancel){this.stopMove();return;}
    if(event.touches.length===0)return;const touch=event.touches[0];
    if(event.type===TouchType.Down&&this.movingPointer<0){this.movingPointer=touch.id;this.moving=true;}
    if(touch.id!==this.movingPointer)return;
    const x=touch.x-45,y=touch.y-45,length=Math.max(26,Math.sqrt(x*x+y*y));this.stickX=x/length*24;this.stickY=y/length*24;this.lan.move(x/length,y/length);
  }
  private async locate():Promise<void>{
    const epoch=this.data.epoch;
    try{
      const point=await this.device.locate(this.context(),()=>this.data.epoch===epoch);
      if(this.data.epoch!==epoch)return;
      if(point.accuracy>1000){this.toast('定位精度不足，旅行外观保持不变');return;}
      updateTravel(this.data.travel,point,dateKey(Date.now()));this.persist();this.toast('当天位置已记录；不补造历史位置');
    }catch(error){if(this.data.epoch===epoch)this.toast((error as Error).message);}
  }
  private async createRoom():Promise<void>{
    if(this.roomBusy)return;
    this.roomBusy=true;
    try{await this.lan.host(this.context(),this.data.settings.nickname,appearance(this.data,Date.now()));}
    catch(error){if(this.foreground)this.toast((error as Error).message);}
    finally{this.roomBusy=false;}
  }
  private discoverRooms():void{
    if(this.roomBusy)return;
    this.panel='join';this.found=[];
    try{this.lan.discover(this.context(),(room:FoundRoom)=>{
      if(this.foreground&&this.panel==='join'&&!this.found.some(r=>r.address===room.address&&r.port===room.port))this.found=[...this.found,room];
    });}catch(error){this.toast('自动发现不可用，请手动输入地址');}
  }
  private async joinRoom():Promise<void>{
    if(this.roomBusy)return;
    this.roomBusy=true;
    try{await this.lan.join(this.address,this.joinPort,this.joinCode,this.data.settings.nickname,appearance(this.data,Date.now()));if(this.panel==='join')this.panel='';}
    catch(error){if(this.foreground&&this.panel==='join')this.toast((error as Error).message);}
    finally{this.roomBusy=false;}
  }

  @Builder private caption(text:string){Text(text).fontSize(12).fontColor('#87917b').lineHeight(21).width('100%')}
  @Builder private mic(){
    Button(this.listening?'说完了':'语音输入').layoutWeight(1).height(42).fontSize(15)
      .backgroundColor(this.listening?'#a4715c':'#5b7d65').enabled(!this.processing).onClick(()=>this.speak())
  }
  @Builder private pickText(){
    Button('截图识别').layoutWeight(1).height(42).fontSize(15).fontColor('#506549')
      .backgroundColor('#e9eddb').enabled(!this.processing&&!this.listening).onClick(()=>this.screenshot())
  }
  private metricValue(key:MetricKey):string {
    if(key==='steps')return this.stepText;
    if(key==='reading')return this.readText;
    if(key==='video')return this.videoText;
    return this.screenText;
  }
  @Builder private metricInput(label:string,unit:string,key:MetricKey,change:(text:string)=>void){
    Row({space:10}){
      Text(label).fontSize(15).fontColor('#465740').width(66)
      TextInput({text:this.metricValue(key),placeholder:'未填写'}).type(InputType.Number).layoutWeight(1)
        .enabled(!this.processing).onChange(change)
      Text(unit).fontSize(14).fontColor('#657456').width(32)
    }.width('100%')
  }
  @Builder private status(){
    if(this.note){Text(this.note).fontSize(14).fontColor('#765a3e').lineHeight(21).width('100%')}
    if(this.processing||this.listening){
      Row({space:10}){
        LoadingProgress().width(22).height(22).color('#5b7d65')
        Text(this.listening?this.heard:'').layoutWeight(1).maxLines(2).fontSize(14).fontColor('#465740')
        if(this.listening){Button('取消').backgroundColor(Color.Transparent).fontColor('#886641').onClick(()=>{this.stopVoice();this.note='';this.heard='';})}
      }.width('100%')
    }
  }
  @Builder private voicePanel(){
    Column({space:14}){
      PetView({look:appearance(this.data,this.now),action:this.action,actionStarted:this.actionStarted,animated:this.data.settings.animation})
      this.status()
      if(SIMULATOR){
        this.caption('语音转写样例 · 不使用麦克风')
        ForEach(phrases,(group:string[])=>{
          Row({space:6}){
            ForEach(group,(text:string)=>{
              Button(){
                Text(text).minFontSize(11).maxFontSize(14).maxLines(1).fontColor('#466045')
              }.layoutWeight(1).height(38).backgroundColor('#e0eada').onClick(()=>this.runCommand(text))
            })
          }.width('100%')
        })
      }
      if(!this.listening){
        TextInput({text:this.heard,placeholder:'例如：团团，开始专注二十五分钟'}).maxLength(80)
          .onChange((s:string)=>{this.heard=s;this.note='';})
      }
      Row({space:10}){
        if(!SIMULATOR){this.mic()}
        if(!this.listening){
          Button('执行指令').layoutWeight(1).fontSize(15).height(42).backgroundColor(SIMULATOR?'#5b7d65':'#e9eddb').fontColor(SIMULATOR?'#ffffff':'#506549')
            .enabled(!!this.heard.trim()).onClick(()=>this.runCommand(this.heard))
        }
      }
      if(!this.listening&&this.heard.trim()){
        Button('转成计划').backgroundColor(Color.Transparent).fontColor('#5b7d65').onClick(()=>{
          const text=this.heard;this.tab=2;this.panel='plan';this.parsePlan(text);
        })
      }
      if(!SIMULATOR){
        this.caption('“团团，吃饭啦”  ·  “摸摸头”  ·  “转个圈”\n“今天读了三十分钟书”  ·  “明天下午三点去图书馆”')
        this.caption('普通话离线识别。仅在语音输入时使用麦克风，不保留录音。')
      }
    }.width('100%')
  }
  @Builder private planPanel(){
    Column({space:13}){
      if(SIMULATOR){
        this.caption('计划样例 · 本地文字规则')
        Row({space:6}){
          ForEach(['图书馆复习','操场跑步'],(label:string,i:number)=>{
            Button(label).layoutWeight(1).fontSize(14).backgroundColor('#e0eada').fontColor('#466045')
              .onClick(()=>{this.extracted='';this.parsePlan(plans[i]);})
          })
          Button('课表截图').layoutWeight(1).fontSize(14).backgroundColor('#efe4ce').fontColor('#805e3e')
            .onClick(()=>this.applyShot(shots[2]))
        }.width('100%')
      }else{
        Row({space:8}){this.mic();this.pickText()}
      }
      this.status()
      if(SIMULATOR&&this.extracted){
        this.caption('截图文字样例')
        ForEach(this.extracted.split('\n'),(line:string)=>{
          Button(line).width('100%').fontSize(14).backgroundColor('#eeefe2').fontColor('#506549')
            .onClick(()=>{this.extracted='';this.parsePlan(line);})
        })
      }
      TextArea({text:this.taskText,placeholder:'明天下午三点去图书馆复习高数'}).maxLength(80).height(88)
        .enabled(!this.processing&&!this.listening).onChange((v:string)=>{this.taskText=v;})
      Button('识别时间和地点').width('100%').fontColor('#506549').backgroundColor('#e9eddb')
        .enabled(!this.processing&&!this.listening&&!!this.taskText.trim()).onClick(()=>this.parsePlan(this.taskText))
      Text(new Date(this.due).toLocaleString()).fontColor(this.dueMissing?'#a4715c':'#657456').fontSize(17)
      Row({space:10}){
        Button('选择日期').layoutWeight(1).fontSize(15).backgroundColor('#ececdf').fontColor('#657456').onClick(()=>this.chooseDate())
        Button('选择时分').layoutWeight(1).fontSize(15).backgroundColor('#ececdf').fontColor('#657456').onClick(()=>this.chooseTime())
      }.enabled(!this.processing&&!this.listening)
      Button('交给团团记住').width('100%').backgroundColor('#5b7d65')
        .enabled(!this.processing&&!this.listening&&!this.dueMissing&&!!this.taskText.trim()).onClick(()=>this.addTask())
      if(!SIMULATOR&&this.extracted){
        this.caption('截图文字')
        ForEach(this.extracted.split('\n').slice(0,60),(line:string)=>{
          Text(line).fontSize(14).fontColor('#506549').padding(8).width('100%').backgroundColor('#eeefe2')
            .enabled(!this.processing&&!this.listening).onClick(()=>{this.taskText=line.slice(0,80);this.note='请核对计划内容与时间';})
        },(line:string,i:number)=>String(i))
      }
    }.width('100%')
  }
  private heading():string {
    if(this.panel==='voice')return '和团团说话';
    if(this.panel==='record')return '今天的生活印记';
    if(this.panel==='plan')return '写一个新计划';
    if(this.panel==='motion')return '一起运动';
    if(this.panel==='decor')return '布置小屋';
    if(this.panel==='join')return '拜访朋友';
    if(this.panel==='members')return '房间成员';
    if(this.panel==='settings')return '团团的小设置';
    return ['今天也有团团陪你','来小屋坐一会儿','慢慢做，也很好','留一段时间给自己'][this.tab];
  }
  @Builder private metric(label:string,key:MetricKey,unit:string){Column({space:4}){Text(label).fontSize(12).fontColor('#7d8873');Text(this.metricText(key,unit)).fontSize(18).fontColor('#465740')}.alignItems(HorizontalAlign.Start).padding(9).layoutWeight(1).backgroundColor('#eeefe2').borderRadius(8)}
  @Builder private petPage(){
    Column({space:10}){
      PetView({look:appearance(this.data,this.now),action:this.action,actionStarted:this.actionStarted,animated:this.data.settings.animation,onPet:()=>this.act('pet')})
      Text(this.speech).fontSize(13).fontColor('#6c785f').textAlign(TextAlign.Center).padding(12).width('100%').backgroundColor('#fffdf5').borderRadius(16)
      Row({space:10}){
        Button('♡ 给团团喂一口').layoutWeight(1).backgroundColor('#5b7d65').height(48).onClick(()=>this.feedPet())
        Button('摇一摇').backgroundColor('#ececdf').fontColor('#657456').height(48).onClick(()=>this.act('dizzy'))
      }
      Row({space:10}){
        Button('和团团说话').layoutWeight(1).fontSize(15).height(42).backgroundColor('#e0eada').fontColor('#466045').onClick(()=>{this.panel='voice';})
        Button('一起运动').layoutWeight(1).fontSize(15).height(42).backgroundColor('#efe4ce').fontColor('#805e3e').onClick(()=>{this.panel='motion';})
      }
      Row(){Text('生活的小印记').fontSize(18).fontColor('#44553e').layoutWeight(1);Button('记录今天 ↗').fontSize(12).backgroundColor(Color.Transparent).fontColor('#79906a').onClick(()=>{this.panel='record';})}.width('100%')
      Row({space:10}){this.metric('走过的路','steps','步');this.metric('读过的书','reading','分钟')}
      Row({space:10}){this.metric('看过的视频','video','分钟');this.metric('屏幕时光','screen','分钟')}
      this.caption('最近 30 天，慢慢影响团团。缺失数据不算零。步数和时长来自你确认的记录。')
      if(this.data.travel.traveling){Text('团团正在旅行，戴上小帽子啦').fontSize(13).fontColor('#a18760')}
    }.width('100%')
  }
  @Builder private plansPage(){
    Column({space:15}){
      Text(`给重要的小事留个位置 · ${this.data.plans.length}/30`).fontSize(12).fontColor('#87917b').lineHeight(21).width('100%')
      Button('＋ 写一个新计划').width('100%').height(48).backgroundColor('#5b7d65').onClick(()=>{this.due=Date.now()+3600000;this.panel='plan';})
      if(this.data.plans.length===0){Text('还没有待办计划').fontSize(15).fontColor('#66765e').padding({top:24,bottom:24})}
      ForEach([...this.data.plans,...this.completedVisual].sort((a:Plan,b:Plan)=>a.deadline-b.deadline),(plan:Plan)=>{
        Row({space:12}){
          Button('✓').width(32).height(32).backgroundColor('#e4ead9').fontColor('#749064').enabled(this.removing!==plan.id).onClick(()=>this.finishTask(plan))
          Column({space:7}){Text(plan.text).fontSize(16).fontColor('#44553e');Text(`${plan.deadline<this.now?'已逾期 · ':''}${new Date(plan.deadline).toLocaleString()}`).fontSize(11).fontColor(plan.deadline<this.now?'#ab785f':'#8b947f')}.alignItems(HorizontalAlign.Start).layoutWeight(1)
        }.padding(16).width('100%').backgroundColor('#fffdf5').borderRadius(16).opacity(this.removing===plan.id?0:1).translate({x:this.removing===plan.id?25:0}).animation({duration:this.data.settings.animation?350:0})
      },(plan:Plan)=>plan.id)
    }
  }
  @Builder private timerPage(){
    Column({space:18}){
      this.caption('不用着急。团团会在时间到时叫你。')
      Column({space:12}){Text(timerDisplay(this.data.timer,this.now,this.duration)).fontSize(42).fontColor('#4b6046');Text(this.data.timer.phase==='paused'?'稍作休息':this.data.timer.phase==='running'?'专注于此刻':'准备好就开始').fontSize(13).fontColor('#687960')}.width(232).height(232).justifyContent(FlexAlign.Center).borderRadius(116).backgroundColor('#eeefdf').border({width:10,color:'#dce4d3'}).margin({top:12,bottom:8})
      if(this.data.timer.phase==='running'||this.data.timer.phase==='paused'){
        Button(this.data.timer.phase==='running'?'暂停一下':'继续计时').width('100%').height(48).backgroundColor('#5b7d65').onClick(()=>{if(this.data.timer.phase==='running')pauseTimer(this.data.timer,this.now);else resumeTimer(this.data.timer,this.now);this.persist();this.updateReminder();})
        Button('取消倒计时').width('100%').backgroundColor('#ececdf').fontColor('#657456').onClick(()=>{const id=this.data.timer.reminderId;this.operation++;this.data.timer=newTimer();this.reminderStatus='系统提醒尚未开启';this.persist();this.device.cancel(id).catch(()=>this.toast('系统提醒取消失败，请检查系统提醒列表'));})
      }else{
        Row({space:8}){ForEach([300,1500,3600],(seconds:number)=>{Button(`${seconds/60} 分钟`).layoutWeight(1).fontSize(13).backgroundColor(Number(this.duration)===seconds?'#5b7d65':'#ececdf').fontColor(Number(this.duration)===seconds?'#ffffff':'#657456').onClick(()=>{this.duration=String(seconds);})})}
        TextInput({text:this.duration,placeholder:'自定义秒数，最多 36000 秒'}).type(InputType.Number).onChange((v:string)=>{this.duration=v;}).backgroundColor('#eeefe2')
        Button('开始这段时光').width('100%').height(48).backgroundColor('#5b7d65').enabled(validTimerSeconds(Number(this.duration))).onClick(()=>this.beginTimer())
      }
      Text(this.reminderStatus).fontSize(12).fontColor('#87917b').lineHeight(21).width('100%')
    }.width('100%')
  }
  @Builder private roomPage(){
    Column({space:14}){
      Text(this.roomTitle).fontSize(12).fontColor('#627256').lineHeight(21).width('100%')
      RoomView({members:this.members,animated:this.data.settings.animation,stickers:this.stickers})
      Button('布置小屋').width('100%').backgroundColor('#e9eddb').fontColor('#506549').enabled(!this.roomBusy)
        .onClick(()=>{this.stopMove();this.panel='decor';})
      if(this.roomReady){
        Stack(){Row(){}.width(40).height(40).backgroundColor('#91a584').borderRadius(20).translate({x:this.stickX,y:this.stickY}).hitTestBehavior(HitTestMode.None)}.width(90).height(90).backgroundColor('#e5e9d8').borderRadius(45).accessibilityText('移动摇杆').onTouch((event:TouchEvent)=>this.stickTouch(event))
        Row({space:10}){Button('房间成员').layoutWeight(1).backgroundColor('#ececdf').fontColor('#657456').onClick(()=>{this.stopMove();this.panel='members';});Button('离开小屋').layoutWeight(1).backgroundColor('#ececdf').fontColor('#657456').onClick(()=>{this.stopMove();this.lan.close();})}
      }else{
        Row({space:10}){Button('开一间小屋').layoutWeight(1).backgroundColor('#5b7d65').enabled(!this.roomBusy).onClick(()=>this.createRoom());Button('拜访朋友').layoutWeight(1).backgroundColor('#ececdf').fontColor('#657456').enabled(!this.roomBusy).onClick(()=>this.discoverRooms())}
        this.caption('先在系统中开启或连接同一热点，也支持同一 Wi-Fi。房主须保持应用前台。小屋最多容纳 8 位朋友。')
      }
    }.width('100%')
  }
  @Builder private settingsPanel(){
    Column({space:16}){
      TextInput({text:this.data.settings.nickname,placeholder:'给自己取个昵称'}).maxLength(12).onChange((v:string)=>{if(v.trim()){this.data.settings.nickname=v.trim();this.persist();}})
      Row(){Text('互动音效').layoutWeight(1);Toggle({type:ToggleType.Switch,isOn:this.data.settings.sound}).selectedColor('#799674').onChange((value:boolean)=>{this.data.settings.sound=value;this.persist();if(value)this.sounds.prepareEffects(this.context());else this.sounds.stopEffects();if(this.data.timer.phase==='running')this.updateReminder();})}.width('100%')
      Row(){Text('轻柔背景音乐').layoutWeight(1);Toggle({type:ToggleType.Switch,isOn:this.data.settings.music}).selectedColor('#799674').onChange((value:boolean)=>{this.data.settings.music=value;this.persist();if(value)this.sounds.startMusic(this.context());else this.sounds.stopMusic();})}.width('100%')
      Row(){Text('装饰动画').layoutWeight(1);Toggle({type:ToggleType.Switch,isOn:this.data.settings.animation}).selectedColor('#799674').onChange((value:boolean)=>{this.data.settings.animation=value;this.persist();})}.width('100%')
      if(SIMULATOR){
        this.caption('本地演示 · 使用转写文字、截图文字和骨骼样例，计划按规则解析，贴纸使用纯色去底。数据与原版分开保存。')
      }else{
        ForEach(CAPABILITIES,(capability:Capability)=>{Column({space:6}){Text(`${capability.name} · ${capability.status}`).fontSize(14).fontColor('#5a7050');this.caption(capability.detail)}.alignItems(HorizontalAlign.Start).width('100%')})
      }
      Button('记录当前位置').width('100%').backgroundColor('#ececdf').fontColor('#657456').onClick(()=>this.locate())
      Button('重新养成团团').width('100%').backgroundColor('#ececdf').fontColor('#657456').onClick(()=>{AlertDialog.show({title:'重新养成团团？',message:'清除宠物养成与旅行状态，从现在重新累计。计划和倒计时保留。',primaryButton:{value:'取消',action:()=>{}},secondaryButton:{value:'重新养成',action:()=>{resetPet(this.data,Date.now());this.persist();this.panel='';}}});})
      Button('清除本机全部数据').width('100%').backgroundColor('#efdfd3').fontColor('#936d55').onClick(()=>{AlertDialog.show({title:'清除全部本地记录？',message:'包含宠物、计划、倒计时和小屋贴纸。此操作不能撤销。',primaryButton:{value:'取消',action:()=>{}},secondaryButton:{value:'清除',action:()=>this.clearData()}});})
    }.width('100%')
  }
  @Builder private subPanel(){
    Column({space:15}){
      if(this.panel==='settings'){this.settingsPanel()}
      if(this.panel==='voice'){this.voicePanel()}
      if(this.panel==='motion'){Workout({look:appearance(this.data,this.now),animated:this.data.settings.animation,onReward:()=>this.reward()})}
      if(this.panel==='decor'){Decorate({initial:this.stickers,animated:this.data.settings.animation,onSave:(slots:string[])=>this.saveDecor(slots)})}
      if(this.panel==='record'){
        if(SIMULATOR){
          this.caption('截图识别 · 使用样例文字，不读取相册')
          Row({space:8}){
            ForEach(['日常截图','运动日截图'],(label:string,i:number)=>{
              Button(label).layoutWeight(1).height(42).fontSize(15)
                .backgroundColor(this.extracted===shots[i]?'#5b7d65':'#e9eddb')
                .fontColor(this.extracted===shots[i]?'#ffffff':'#506549').onClick(()=>this.applyShot(shots[i]))
            })
          }.width('100%')
        }else{
          Row(){this.pickText()}
        }
        this.status()
        this.caption('仅填写今天、本次养成开始后的量。空白项不修改，保存前请核对截图日期及单位。')
        this.metricInput('今日步数','步','steps',(v:string)=>{this.stepText=v;})
        this.metricInput('阅读时长','分钟','reading',(v:string)=>{this.readText=v;})
        this.metricInput('视频时长','分钟','video',(v:string)=>{this.videoText=v;})
        this.metricInput('屏幕总计','分钟','screen',(v:string)=>{this.screenText=v;})
        Button('确认保存').enabled(!this.processing).backgroundColor('#5b7d65').width('100%').onClick(()=>this.saveRecords())
        if(this.extracted){this.caption('截图文字');Text(this.extracted).fontSize(13).fontColor('#657456').width('100%').copyOption(CopyOptions.InApp)}
      }
      if(this.panel==='plan'){this.planPanel()}
      if(this.panel==='join'){
        this.caption('同一热点或 Wi-Fi 内自动发现。若没有结果，请从房主系统网络设置查看 IPv4 地址。')
        ForEach(this.found,(room:FoundRoom)=>{Button(`${room.name} · ${room.address}`).fontSize(12).backgroundColor('#ececdf').fontColor('#657456').onClick(()=>{this.address=room.address;this.joinPort=room.port;})})
        TextInput({text:this.address,placeholder:'房主 IPv4 地址，例如 192.168.1.10'}).onChange((v:string)=>{if(v!==this.address)this.joinPort=43821;this.address=v;})
        TextInput({text:this.joinCode,placeholder:'房主显示的 6 位加入码'}).maxLength(6).type(InputType.Number).onChange((v:string)=>{this.joinCode=v;})
        Button(this.roomBusy?'等待房主确认…':'进入小屋').width('100%').backgroundColor('#5b7d65').enabled(!this.roomBusy).onClick(()=>this.joinRoom())
      }
      if(this.panel==='members'){
        ForEach(this.members,(member:Member)=>{Row({space:6}){Text(member.id===this.lan.myId?`${member.nickname}（我）`:member.nickname).layoutWeight(1);if(member.id!==this.lan.myId&&this.lan.isHost){Button('移出').fontSize(12).backgroundColor('#efdfd3').fontColor('#936d55').onClick(()=>this.lan.kick(member.id));}}.width('100%')})
      }
    }.width('100%')
  }
  build(){
    Column(){
      Row(){
        Column({space:8}){Text(SIMULATOR?'伴日 · 团团    模拟器演示版':'伴日 · 团团').fontSize(11).fontColor(SIMULATOR?'#865633':'#8b9b7e');Text(this.heading()).fontSize(22).fontColor('#3e513d')}.alignItems(HorizontalAlign.Start).layoutWeight(1)
        Button(this.panel!==''?'返回':'⚙').fontSize(15).backgroundColor('#eeeee2').fontColor('#617559').onClick(()=>{if(this.panel!=='')this.back();else{this.stopMove();this.panel='settings';}})
      }.padding({left:22,right:22,top:22,bottom:18}).width('100%')
      if(this.error!==''){Text(this.error).fontColor('#a7755c').padding(24).layoutWeight(1)}
      else if(!this.loaded){Text('团团正在整理小屋…').fontColor('#87917b').layoutWeight(1)}
      else{Scroll(){Column(){if(this.panel!==''){this.subPanel()}else if(this.tab===0){this.petPage()}else if(this.tab===1){this.roomPage()}else if(this.tab===2){this.plansPage()}else{this.timerPage()}}.padding({left:20,right:20,bottom:24}).width('100%')}.layoutWeight(1).width('100%').align(Alignment.Top).enableScrollInteraction(!this.moving)}
      Row(){ForEach(['◉\n团团','♧\n小屋','☷\n计划','◷\n倒计时'],(label:string,index:number)=>{Text(label).fontSize(14).lineHeight(25).textAlign(TextAlign.Center).fontColor(this.tab===index?'#4e7458':'#929b88').layoutWeight(1).padding({top:12,bottom:14}).onClick(()=>{this.stopMove();if(this.panel==='join'&&this.roomBusy)this.lan.close();this.panel='';this.tab=index;this.lan.stopDiscovery();})})}.width('100%').backgroundColor('#fffdf6')
    }.width('100%').height('100%').backgroundColor('#faf8ef')
  }
}

