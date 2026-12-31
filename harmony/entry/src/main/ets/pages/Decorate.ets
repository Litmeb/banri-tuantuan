import { RoomView } from '../pet/PetView';
import { cutSticker, selectPhoto } from '../platform/Photos';
import { SIMULATOR, sticker } from '../platform/Simulator';

@Component
export struct Decorate {
  @Prop initial:string[]=[];
  @Prop animated:boolean=true;
  @State slots:string[]=['','',''];
  @State selected:number=0;
  @State busy:boolean=false;
  @State status:string=SIMULATOR?'样例图片 · 纯色去底，不使用相册':'贴纸仅在本机可见，原图不会保存到应用。';
  private samples:string[]=[];
  private alive:boolean=false;
  onSave:(slots:string[])=>Promise<void>=async()=>{};

  aboutToAppear():void{
    this.alive=true;this.slots=[...this.initial];
    if(SIMULATOR)this.samples=[0,1,2].map((i:number)=>sticker(i,true));
  }
  aboutToDisappear():void{this.alive=false;}
  private replace(png:string):void {
    const next=[...this.slots];
    next[this.selected]=png;this.slots=next;
  }
  private applySample(index:number):void {
    try{
      const png=sticker(index,false);
      if(!png.startsWith('data:image/png;base64,'))throw new Error();
      this.replace(png);this.status='已去除样例底色，保存后仅自己可见';
    }catch(error){this.status='样例图片处理失败，请重试';}
  }
  private async pick():Promise<void> {
    this.busy=true;
    let selected=false;
    try{
      const uri=await selectPhoto();
      if(!this.alive||!uri)return;
      selected=true;
      this.status='正在提取主体…';
      const png=await cutSticker(uri);
      if(!this.alive)return;
      if(!png){this.status='没有找到清晰主体，换张照片试试';return;}
      this.replace(png);this.status='新贴纸已放好，保存后仅自己可见';
    }catch(error){
      if(this.alive)this.status=selected?(error as Error).message:'无法打开相册，请重试';
    }
    finally{this.busy=false;}
  }
  private async save():Promise<void> {
    this.busy=true;
    try{await this.onSave([...this.slots]);}
    catch(error){this.status='保存失败，请检查存储空间';}
    finally{this.busy=false;}
  }
  build(){
    Column({space:SIMULATOR?9:14}){
      RoomView({stickers:this.slots,animated:this.animated})
      Row({space:6}){
        ForEach(['左侧','墙上','右侧'],(label:string,index:number)=>{
          Button(label).layoutWeight(1).fontSize(14).enabled(!this.busy)
            .backgroundColor(this.selected===index?'#5b7d65':'#e9eddb')
            .fontColor(this.selected===index?'#ffffff':'#506549').onClick(()=>{this.selected=index;})
        })
      }
      Text(this.status).fontColor('#657456').fontSize(13).lineHeight(20)
      Row({space:8}){
        if(SIMULATOR){
          ForEach(this.samples,(png:string,i:number)=>{
            Button({type:ButtonType.Normal}){
              Image(png).objectFit(ImageFit.Contain).width('100%').height(48)
            }.layoutWeight(1).borderRadius(8).backgroundColor('#c3e4ee').enabled(!this.busy)
              .accessibilityText(['花盆','挂钟','台灯'][i]).onClick(()=>this.applySample(i))
          },(png:string,i:number)=>String(i))
        }else{
          Button(this.slots[this.selected]?'更换照片':'从照片抠图').layoutWeight(2).enabled(!this.busy)
            .backgroundColor('#e9eddb').fontColor('#506549').onClick(()=>this.pick())
        }
        Button('移除').layoutWeight(1).enabled(!this.busy&&!!this.slots[this.selected])
          .backgroundColor('#efdfd3').fontColor('#936d55').onClick(()=>{this.replace('');this.status='保存后移除贴纸';})
      }
      Button('保存布置').width('100%').height(48).enabled(!this.busy).backgroundColor('#5b7d65').onClick(()=>this.save())
    }.width('100%')
  }
}
