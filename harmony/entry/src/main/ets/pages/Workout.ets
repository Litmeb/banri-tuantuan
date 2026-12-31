import { common } from '@kit.AbilityKit';
import { Appearance } from '../domain/Model';
import { Joint, MotionTracker } from '../domain/Motion';
import { MotionCamera } from '../platform/MotionCamera';
import { SIMULATOR, movements, skeleton } from '../platform/Simulator';
import { PetPainter } from '../pet/PetPainter';

@Component
export struct Workout {
  @Prop look:Appearance;
  @Prop animated:boolean=true;
  @StorageLink('foreground') @Watch('onForeground') foreground:boolean=true;
  @State active:boolean=false;
  @State status:string='准备好了就一起动一动吧';
  @State jacks:number=0;
  @State squats:number=0;
  @State reward:string='';
  @State inFrame:boolean=false;
  @State mode:number=0;
  private playback:number=-1;
  private elapsed:number=0;
  private cycleStart:number=0;
  onReward:()=>string=()=>'';
  private camera?:MotionCamera;
  private tracker:MotionTracker=new MotionTracker();
  private canvas:CanvasRenderingContext2D=new CanvasRenderingContext2D(new RenderingContextSettings(true));
  private painter:PetPainter=new PetPainter();
  private canvasWidth:number=300;
  private joints:Joint[]=[];
  private aspect:number=1;
  private action:string='';
  private bones:number[][]=[[5,6],[5,7],[7,9],[6,8],[8,10],[5,11],[6,12],[11,12],[11,13],[12,14],[13,15],[14,16],[0,5],[0,6]];

  aboutToDisappear():void{this.stop();}
  onForeground():void{if(!this.foreground)this.stop();}
  private stop(message:string='运动已结束'):void {
    clearInterval(this.playback);this.playback=-1;
    const camera=this.camera;
    this.camera=undefined;
    camera?.stop();
    this.active=false;this.status=message;
    this.joints=[];this.inFrame=false;this.action='';this.draw();
  }
  private start():void {
    if(!this.foreground||this.active)return;
    this.active=true;this.status='正在准备前置相机…';
    this.tracker=new MotionTracker();this.jacks=0;this.squats=0;this.reward='';
    if(SIMULATOR){
      this.elapsed=0;this.cycleStart=0;
      this.frame(skeleton(this.mode,0),1.4,0);
      this.playback=setInterval(()=>{
        if(!this.active||!this.foreground)return;
        this.elapsed+=50;
        this.frame(skeleton(this.mode,this.elapsed-this.cycleStart),1.4,this.elapsed);
      },50);
      return;
    }
    const camera=new MotionCamera();
    this.camera=camera;
    camera.start(getContext(this) as common.UIAbilityContext,(points:Joint[],aspect:number)=>{
      if(this.camera!==camera||!this.foreground)return;
      this.frame(points,aspect,Date.now());
    },(message:string)=>{if(this.camera===camera)this.stop(message);});
  }
  private frame(points:Joint[],aspect:number,now:number):void {
    const pose=this.tracker.update(points,now);
    this.joints=points;this.aspect=aspect;this.inFrame=points.some(p=>p.score>=.35);
    this.status=pose.name;this.action=pose.action;
    this.jacks=pose.jacks;this.squats=pose.squats;
    if(this.jacks>=10&&!this.reward)this.reward=this.onReward();
    this.draw();
  }
  private selectMode(index:number):void {
    if(this.mode===index)return;
    this.mode=index;
    this.cycleStart=this.elapsed;
    // A partial movement must not count as a completed rep when switching.
    this.tracker.update([],this.elapsed);
  }
  private draw():void {
    const c=this.canvas,w=this.canvasWidth;
    if(w<1)return;
    c.clearRect(0,0,w,220);
    this.painter.draw(c,w*.74,127,Math.min(.9,w/380),this.animated?Date.now()/1000:0,this.look,this.action);
    const scale=Math.min(w*.46,198/this.aspect);
    const points:Joint[]=[];
    for(const p of this.joints)if(p.score>=.35)points[p.type]=p;
    c.save();c.translate(w*.25+scale/2,110-scale*this.aspect/2);c.scale(-scale,scale);
    c.strokeStyle='#5b7d65';c.lineWidth=3/scale;c.lineCap='round';
    for(const bone of this.bones){
      const a=points[bone[0]],b=points[bone[1]];
      if(a&&b){c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();}
    }
    c.fillStyle='#c58c64';
    for(const p of points)if(p){c.beginPath();c.arc(p.x,p.y,3.5/scale,0,Math.PI*2);c.fill();}
    c.restore();
  }
  build(){
    Column({space:14}){
      Stack({alignContent:Alignment.Start}){
        Canvas(this.canvas).width('100%').height(220)
          .onAreaChange((old:Area,area:Area)=>{this.canvasWidth=Number(area.width);this.draw();})
          .onReady(()=>this.draw())
        if(!this.inFrame){
          Text(SIMULATOR?'骨骼样例':this.active?'等待入镜':'你的位置').width('50%').textAlign(TextAlign.Center).fontSize(14).fontColor('#597552')
        }
      }.width('100%').height(220).backgroundColor('#e9eddb').borderRadius(8)
      Text(this.status).fontSize(16).fontColor('#465740')
      Row(){
        Text(`开合跳  ${this.jacks} 次`).layoutWeight(1).textAlign(TextAlign.Center)
        Text(`深蹲  ${this.squats} 次`).layoutWeight(1).textAlign(TextAlign.Center)
      }.width('100%')
      Text(this.reward||'完成 10 次开合跳，奖励团团一口饭').fontSize(13).fontColor('#886641')
      if(SIMULATOR){
        Row({space:6}){
          ForEach(movements,(label:string,i:number)=>{
            Button(label).layoutWeight(1).fontSize(14).height(36)
              .backgroundColor(this.mode===i?'#5b7d65':'#e9eddb').fontColor(this.mode===i?'#ffffff':'#506549')
              .onClick(()=>this.selectMode(i))
          })
        }.width('100%')
      }
      Button(SIMULATOR?(this.active?'结束演示':'播放动作样例'):(this.active?'结束运动':'开始运动')).width('100%').height(48)
        .backgroundColor(this.active?'#a4715c':'#5b7d65').onClick(()=>{if(this.active)this.stop();else this.start();})
      Text(SIMULATOR?'动态骨骼样例 · 不使用相机':'单人全身入镜 · 举手、挥手、侧身伸展\n前置相机仅在本机识别动作，不保存画面。')
        .fontSize(13).lineHeight(22).fontColor('#657456').textAlign(TextAlign.Center)
    }.width('100%')
  }
}
