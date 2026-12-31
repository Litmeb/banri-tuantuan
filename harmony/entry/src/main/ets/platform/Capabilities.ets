import { abilityAccessCtrl, common } from '@kit.AbilityKit';
import { geoLocationManager } from '@kit.LocationKit';
import { sensor } from '@kit.SensorServiceKit';
import { reminderAgentManager } from '@kit.BackgroundTasksKit';
import { notificationManager } from '@kit.NotificationKit';
import { privacyManager } from '@kit.StoreKit';
import { Point } from '../domain/Model';
export interface Capability { name:string; status:string; detail:string }
// No unsupported usage-statistics call is replaced with made-up data.
export const CAPABILITIES:Capability[]=[
 {name:'步数与使用时长',status:'由你确认',detail:'可手动填写或从自选截图、语音提取，不直接读取运动健康或系统使用记录。'},
 {name:'离线语音与运动',status:'按需授权',detail:'语音指令使用麦克风，一起运动使用前置相机。不保存录音、相机画面或骨骼数据。'},
 {name:'照片与截图',status:'仅处理所选图片',detail:'在本机识别文字、提取主体，不保存原图。确认后的记录、计划和贴纸保存在本机，可在布置小屋中移除贴纸。'},
 {name:'局域网小屋',status:'仅房间内共享',detail:'同屋成员可见昵称、团团外观和移动状态。不会分享贴纸、计划、录音或相机画面。退出小屋即可停止共享。'},
 {name:'当前位置',status:'按需授权',detail:'位置用于本机旅行判断，不发送给小屋中的朋友；应用关闭期间不采样。'},
 {name:'后台倒计时',status:'需代理提醒资格',detail:'发布系统代理提醒成功后才显示已开启后台提醒。'},
 {name:'权限管理',status:'可随时撤回',detail:'在系统设置中找到伴日·团团的权限管理，可关闭相机、麦克风或位置权限。仍可手动记录和添加计划。撤回权限不会删除已有记录。'}
];
export class DeviceCapabilities {
  private shakeAt:number=0;
  private shakeActive:boolean=false;
  async locate(context:common.UIAbilityContext,allowed:()=>boolean):Promise<Point>{
    const result=await abilityAccessCtrl.createAtManager().requestPermissionsFromUser(context,['ohos.permission.APPROXIMATELY_LOCATION','ohos.permission.LOCATION']);
    if(!allowed())throw new Error('已取消定位');
    if(result.authResults[0]!==0)throw new Error('未允许定位，旅行状态不会改变');
    const loc=await geoLocationManager.getCurrentLocation({priority:geoLocationManager.LocationRequestPriority.FIRST_FIX,scenario:geoLocationManager.LocationRequestScenario.UNSET,maxAccuracy:1000,timeoutMs:10000});
    return {latitude:loc.latitude,longitude:loc.longitude,accuracy:loc.accuracy};
  }
  async locateIfAuthorized(context:common.UIAbilityContext,allowed:()=>boolean):Promise<Point|null>{
    const grant=await abilityAccessCtrl.createAtManager().verifyAccessToken(context.applicationInfo.accessTokenId,'ohos.permission.APPROXIMATELY_LOCATION');
    if(!allowed()||grant!==abilityAccessCtrl.GrantStatus.PERMISSION_GRANTED)return null;
    const loc=await geoLocationManager.getCurrentLocation({priority:geoLocationManager.LocationRequestPriority.FIRST_FIX,scenario:geoLocationManager.LocationRequestScenario.UNSET,maxAccuracy:1000,timeoutMs:10000});
    return {latitude:loc.latitude,longitude:loc.longitude,accuracy:loc.accuracy};
  }
  private hasPrivacyConsent():boolean{
    try{
      return privacyManager.getAppPrivacyResult().some(result=>
        result.type===privacyManager.AppPrivacyType.PRIVACY_AGREEMENT&&
        result.result===privacyManager.AppPrivacyResultType.FULL_MODE_AGREED);
    }catch(error){return false;}
  }
  startShake(callback:()=>void):void{
    if(!this.hasPrivacyConsent()){this.stopShake();return;}
    if(this.shakeActive)return;
    sensor.on(sensor.SensorId.ACCELEROMETER,this.onShake,{interval:100000000});
    this.shakeCallback=callback;this.shakeActive=true;
  }
  private shakeCallback:()=>void=()=>{};
  private onShake=(data:sensor.AccelerometerResponse):void=>{
    if(!this.shakeActive)return;
    const power=Math.sqrt(data.x*data.x+data.y*data.y+data.z*data.z);
    if(power>23&&Date.now()-this.shakeAt>3000){this.shakeAt=Date.now();this.shakeCallback();}
  };
  stopShake():void{
    if(!this.shakeActive)return;
    this.shakeActive=false;this.shakeCallback=()=>{};
    try{sensor.off(sensor.SensorId.ACCELEROMETER,this.onShake);}catch(error){}
  }
  async schedule(seconds:number,sound:boolean,allowed:()=>boolean):Promise<number>{
    await notificationManager.requestEnableNotification();
    if(!allowed())throw new Error('已取消系统提醒');
    const reminder:reminderAgentManager.ReminderRequestTimer={
      reminderType:reminderAgentManager.ReminderType.REMINDER_TYPE_TIMER,triggerTimeInSeconds:Math.max(1,Math.ceil(seconds)),
      title:'团团来提醒你',content:'时间到了，伸个懒腰吧。',expiredContent:'这段时间已经结束',notificationId:1,ringDuration:sound?5:0,
      wantAgent:{pkgName:'com.banri.tuantuan',abilityName:'EntryAbility'}
    };
    return await reminderAgentManager.publishReminder(reminder);
  }
  async cancel(id:number):Promise<void>{if(id>=0)await reminderAgentManager.cancelReminder(id);}
}
