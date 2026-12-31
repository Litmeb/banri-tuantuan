import { Appearance } from '../domain/Model';
import { Member } from '../domain/Room';
import { PetPainter } from './PetPainter';
import { CabinPainter } from './CabinPainter';
import { PetTurn } from '../domain/PetTurn';
import { actionBusy } from '../domain/PetAction';
@Component
export struct PetView {
  onPet:()=>void=()=>{};
  @Prop look:Appearance;
  @Prop action:string='';
  @Prop actionStarted:number=0;
  @Prop animated:boolean=true;
  @StorageLink('foreground') @Watch('foregroundChanged') foreground:boolean=true;
  private context:CanvasRenderingContext2D=new CanvasRenderingContext2D(new RenderingContextSettings(true));
  private painter:PetPainter=new PetPainter();private timer:number=-1;private canvasWidth:number=340;private canvasHeight:number=310;
  private displayed:Appearance={legs:0,glasses:0,neck:0,eyes:0,belly:0,traveling:false};
  private turn:PetTurn=new PetTurn();
  private drawTime:number=0;
  aboutToAppear():void{this.start();}
  aboutToDisappear():void{clearInterval(this.timer);this.turn.cancel();}
  foregroundChanged():void{clearInterval(this.timer);this.turn.cancel();if(this.foreground)this.start();}
  private start():void{this.timer=setInterval(()=>this.draw(),33);}
  private draw():void{
    const k=this.animated?.08:1;
    this.displayed.legs+=(this.look.legs-this.displayed.legs)*k;this.displayed.glasses+=(this.look.glasses-this.displayed.glasses)*k;
    this.displayed.neck+=(this.look.neck-this.displayed.neck)*k;this.displayed.eyes+=(this.look.eyes-this.displayed.eyes)*k;
    this.displayed.belly+=(this.look.belly-this.displayed.belly)*k;this.displayed.traveling=this.look.traveling;
    const c=this.context;c.clearRect(0,0,this.canvasWidth,this.canvasHeight);c.fillStyle='#e9eddb';c.fillRect(0,0,this.canvasWidth,this.canvasHeight);
    c.fillStyle='#eee4cd';c.fillRect(0,this.canvasHeight*.68,this.canvasWidth,this.canvasHeight*.32);
    c.fillStyle='#fcfaf1';c.fillRect(25,25,75,100);c.fillStyle='#d3e6d9';c.fillRect(33,33,59,84);
    c.fillStyle='#fcfaf1';c.fillRect(60,33,5,84);c.fillRect(33,72,59,5);
    const now=Date.now(),yaw=this.turn.step(this.drawTime?(now-this.drawTime)/1000:0,this.animated);this.drawTime=now;
    if(actionBusy(this.action))this.turn.cancel();
    this.painter.draw(c,this.canvasWidth/2,this.canvasHeight*.59,Math.min(this.canvasWidth/260,this.canvasHeight/240),this.animated?now/1000:0,this.displayed,this.animated?this.action:'',false,0,yaw,(now-this.actionStarted)/1000);
    c.font='11px sans-serif';c.fillStyle='#7d8a74';c.textAlign='center';c.fillText(this.action==='feed'?'端碗吃饭中…':this.action==='dizzy'?'晕乎乎的，休息一下…':'左右滑动转身 · 轻点抚摸',this.canvasWidth/2,actionBusy(this.action)?20:this.canvasHeight-12);
  }
  build(){
    Canvas(this.context).width('100%').height(184).borderRadius(24)
    .onAreaChange((oldArea:Area,newArea:Area)=>{this.canvasWidth=Number(newArea.width);this.canvasHeight=Number(newArea.height);this.draw();})
    .gesture(GestureGroup(GestureMode.Exclusive,
      PanGesture({fingers:1,direction:PanDirection.Horizontal,distance:8})
        .onActionStart((event:GestureEvent)=>{if(actionBusy(this.action))return;this.turn.begin(0,0,0,this.canvasWidth);this.turn.move(0,event.offsetX,0);})
        .onActionUpdate((event:GestureEvent)=>{this.turn.move(0,event.offsetX,0);})
        .onActionEnd((event:GestureEvent)=>{this.turn.move(0,event.offsetX,0);this.turn.end(0);})
        .onActionCancel(()=>this.turn.cancel()),
      TapGesture().onAction(()=>this.onPet())
    ))
  }
}
@Component
export struct RoomView {
  @Prop members:Member[]=[];
  @Prop stickers:string[]=[];
  @State roomWidth:number=340;
  @Prop animated:boolean=true;
  @StorageLink('foreground') @Watch('foregroundChanged') foreground:boolean=true;
  private context:CanvasRenderingContext2D=new CanvasRenderingContext2D(new RenderingContextSettings(true));
  private painter:PetPainter=new PetPainter();private timer:number=-1;private canvasWidth:number=340;
  private display:Map<number,Member>=new Map();
  private cabin:CabinPainter=new CabinPainter();
  private readonly cabinHeight:number=265;
  aboutToAppear():void{this.start();}
  aboutToDisappear():void{clearInterval(this.timer);}
  foregroundChanged():void{clearInterval(this.timer);if(this.foreground)this.start();}
  private start():void{this.timer=setInterval(()=>this.draw(),33);}
  private draw():void{
    const c=this.context;c.clearRect(0,0,this.canvasWidth,this.cabinHeight);
    const layout=this.cabin.layout(this.canvasWidth,this.cabinHeight),unit=layout.unit;
    this.cabin.draw(c,this.canvasWidth,this.cabinHeight,this.animated?Date.now()/1000:0);
    for(const m of this.members){let p=this.display.get(m.id);if(!p){p=JSON.parse(JSON.stringify(m)) as Member;this.display.set(m.id,p);}p.x+=(m.x-p.x)*.35;p.y+=(m.y-p.y)*.35;
      const x=layout.floorX+p.x*unit,y=layout.floorY+p.y*unit;
      this.painter.draw(c,x,y,unit,this.animated?Date.now()/1000:0,m.appearance,'',true,this.animated?Math.sqrt(m.vx*m.vx+m.vy*m.vy):0);
      c.font='10px sans-serif';c.textAlign='center';c.lineWidth=3;c.strokeStyle='#fff5df';c.strokeText(m.nickname,x,y+21);c.fillStyle='#51412e';c.fillText(m.nickname,x,y+21);
    }
    for(const id of this.display.keys())if(!this.members.some(m=>m.id===id))this.display.delete(id);
  }
  @Builder private sticker(slot:number,x:number,y:number){
    if(this.stickers[slot]){
      Image(this.stickers[slot]).objectFit(ImageFit.Contain)
        .width(this.cabin.layout(this.roomWidth,this.cabinHeight).width*.165)
        .height(this.cabin.layout(this.roomWidth,this.cabinHeight).height*.18)
        .position({x:this.cabin.layout(this.roomWidth,this.cabinHeight).x+this.cabin.layout(this.roomWidth,this.cabinHeight).width*x,
          y:this.cabin.layout(this.roomWidth,this.cabinHeight).y+this.cabin.layout(this.roomWidth,this.cabinHeight).height*y})
    }
  }
  build(){
    Stack(){
      Image($r('app.media.chat_cabin')).width('100%').height(this.cabinHeight).objectFit(ImageFit.Contain)
      this.sticker(0,.085,.55)
      this.sticker(1,.418,.10)
      this.sticker(2,.755,.55)
      Canvas(this.context).width('100%').height(this.cabinHeight)
    }.width('100%').height(this.cabinHeight).backgroundColor('#62432b').borderRadius(20).clip(true)
    .onAreaChange((oldArea:Area,newArea:Area)=>{this.canvasWidth=Number(newArea.width);this.roomWidth=this.canvasWidth;this.draw();})
  }
}
