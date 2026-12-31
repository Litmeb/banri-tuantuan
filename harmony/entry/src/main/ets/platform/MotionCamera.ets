import { common } from '@kit.AbilityKit';
import { mediaPermission } from './MediaPermission';
import { camera } from '@kit.CameraKit';
import { image } from '@kit.ImageKit';
import { display } from '@kit.ArkUI';
import { skeletonDetection, visionBase } from '@kit.CoreVisionKit';
import { cameraPixels, Joint } from '../domain/Motion';

// One instance per workout. Frames stay in memory, with at most one model request in flight.
export class MotionCamera {
  private detector?:skeletonDetection.SkeletonDetector;
  private receiver?:image.ImageReceiver;
  private input?:camera.CameraInput;
  private output?:camera.PreviewOutput;
  private session?:camera.PhotoSession;
  private starting?:Promise<void>;
  private reading?:Promise<void>;
  private processing?:Promise<void>;
  private stopped:boolean=false;
  private last:number=0;
  private watchdog:number=-1;
  private report:(points:Joint[],aspect:number)=>void=()=>{};
  private fail:(message:string)=>void=()=>{};

  start(context:common.UIAbilityContext,report:(points:Joint[],aspect:number)=>void,fail:(message:string)=>void):void {
    this.report=report;this.fail=fail;
    this.starting=this.open(context).catch(()=>{
      if(!this.stopped)this.fail('前置相机或骨骼模型不可用，请检查设备和权限');
    });
  }

  private async open(context:common.UIAbilityContext):Promise<void> {
    const denied=await mediaPermission(context,'ohos.permission.CAMERA',()=>!this.stopped);
    if(this.stopped)return;
    if(denied){this.fail(denied);return;}
    this.detector=await skeletonDetection.SkeletonDetector.create();
    if(this.stopped)return;
    const manager=camera.getCameraManager(context);
    const front=manager.getSupportedCameras().find(c=>c.cameraPosition===camera.CameraPosition.CAMERA_POSITION_FRONT);
    if(!front)throw new Error();
    const mode=camera.SceneMode.NORMAL_PHOTO;
    const profiles=manager.getSupportedOutputCapability(front,mode).previewProfiles
      .filter(p=>p.format===camera.CameraFormat.CAMERA_FORMAT_YUV_420_SP&&p.size.width<=1920);
    profiles.sort((a,b)=>Math.abs(a.size.width-640)-Math.abs(b.size.width-640));
    const profile=profiles[0];
    if(!profile)throw new Error();
    this.receiver=image.createImageReceiver(profile.size,image.ImageFormat.JPEG,4);
    const surface=await this.receiver.getReceivingSurfaceId();
    if(this.stopped)return;
    this.input=manager.createCameraInput(front);
    await this.input.open();
    if(this.stopped)return;
    this.output=manager.createPreviewOutput(profile,surface);
    this.session=manager.createSession(camera.SceneMode.NORMAL_PHOTO);
    this.session.beginConfig();
    this.session.addInput(this.input);
    this.session.addOutput(this.output);
    await this.session.commitConfig();
    if(this.stopped)return;
    this.receiver.on('imageArrival',()=>{
      if(this.stopped||this.reading)return;
      this.reading=this.receive().catch(()=>{}).finally(()=>{this.reading=undefined;});
    });
    await this.session.start();
    if(!this.stopped)this.armTimeout();
  }

  private armTimeout():void {
    clearTimeout(this.watchdog);
    this.watchdog=setTimeout(()=>{if(!this.stopped)this.fail('未收到相机画面，请重新开始');},8000);
  }
  private async receive():Promise<void> {
    if(!this.receiver)return;
    const frame=await this.receiver.readLatestImage();
    if(!frame)return;
    const now=Date.now();
    if(this.stopped||this.processing||now-this.last<95){await frame.release();return;}
    this.last=now;
    this.processing=this.analyze(frame).catch(()=>{
      if(!this.stopped)this.fail('动作识别失败，请检查相机与模型支持');
    }).finally(()=>{this.processing=undefined;});
  }
  private async toMap(frame:image.Image):Promise<image.PixelMap> {
    try{
      // ImageReceiver only exposes ComponentType.JPEG; preview actually supplies NV21.
      const part=await frame.getComponent(image.ComponentType.JPEG);
      const size=frame.size;
      const pixels=cameraPixels(part.byteBuffer,size.width,size.height,part.rowStride);
      return await image.createPixelMap(pixels,{size,editable:true,srcPixelFormat:image.PixelMapFormat.NV21,
        pixelFormat:image.PixelMapFormat.NV21});
    }finally{await frame.release();}
  }
  private async analyze(frame:image.Image):Promise<void> {
    const pixelMap=await this.toMap(frame);
    try{
      if(this.stopped||!this.detector||!this.output)return;
      await pixelMap.convertPixelFormat(image.PixelMapFormat.RGBA_8888);
      const rotation=this.output.getPreviewRotation(display.getDefaultDisplaySync().rotation);
      if(rotation)await pixelMap.rotate(rotation);
      const size=(await pixelMap.getImageInfo()).size;
      const request:visionBase.Request={inputData:{pixelMap}};
      const result=await this.detector.process(request);
      if(this.stopped)return;
      this.armTimeout();
      const joints:Joint[]=[];
      if(result.skeletons.length===1){
        for(const p of result.skeletons[0].points){
          joints.push({type:p.type,x:p.point.x/size.width,y:p.point.y/size.width,score:p.score});
        }
      }
      this.report(joints,size.height/size.width);
    }finally{await pixelMap.release();}
  }

  async stop():Promise<void> {
    if(this.stopped)return;
    this.stopped=true;
    clearTimeout(this.watchdog);
    await this.starting;
    try{this.receiver?.off('imageArrival');}catch(error){}
    try{await this.session?.stop();}catch(error){}
    await this.reading;
    try{await this.session?.release();}catch(error){}
    try{await this.output?.release();}catch(error){}
    try{await this.input?.close();}catch(error){}
    await this.processing;
    try{await this.receiver?.release();}catch(error){}
    try{await this.detector?.destroy();}catch(error){}
  }
}
