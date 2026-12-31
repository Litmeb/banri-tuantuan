import { abilityAccessCtrl, common, Permissions } from '@kit.AbilityKit';
import type { BusinessError } from '@kit.BasicServicesKit';
import { privacyManager } from '@kit.StoreKit';

export async function mediaPermission(context:common.UIAbilityContext,permission:Permissions,
  current:()=>boolean):Promise<string> {
  const manager=abilityAccessCtrl.createAtManager();
  const name=permission==='ohos.permission.CAMERA'?'相机':'麦克风';
  try{
    let result=await manager.requestPermissionsFromUser(context,[permission]);
    // A restricted permission with reason 4 has not reached the runtime permission dialog.
    if(result.authResults[0]!==0&&result.errorReasons?.[0]===4){
      if(!current()||typeof privacyManager.requestAppPrivacyConsent!=='function'){
        return `请重新打开应用并查看隐私声明，再使用${name}`;
      }
      try{
        const consent=await privacyManager.requestAppPrivacyConsent(context);
        if(!current()||!consent.results.some(item=>
          item.type===privacyManager.AppPrivacyType.PRIVACY_AGREEMENT&&
          item.result===privacyManager.AppPrivacyResultType.FULL_MODE_AGREED)){
          return `未同意完整模式，${name}未启用`;
        }
      }catch(error){
        return `无法打开隐私声明（${(error as BusinessError).code??'未知'}），请重新打开应用`;
      }
      result=await manager.requestPermissionsFromUser(context,[permission]);
    }
    const auth=result.authResults[0];
    if(auth===0)return '';
    const reason=result.errorReasons?.[0];
    if(reason===4)return `请先确认隐私声明，再使用${name}`;
    if(reason===5)return `系统限制了${name}授权`;
    if(reason===6)return `请在系统设置中授权${name}`;
    if(reason===12)return `${name}权限服务异常，请稍后重试`;
    if(auth!==-1)return `${name}权限请求无效（${auth}/${reason??'-'}）`;
    const denied=`${name}未授权`;
    if(result.dialogShownResults?.[0]!==false||!current())return denied;
    // Never follow a visible denial with another prompt. Only a later user action can reopen it.
    if(typeof manager.getSelfPermissionStatus==='function'){
      const state=manager.getSelfPermissionStatus(permission);
      if(state===3)return `系统限制了${name}授权`;
      if(state!==-1)return `${denied}，系统未弹窗（${state}）`;
    }
    const granted=await manager.requestPermissionOnSetting(context,[permission]);
    return granted[0]===0?'':`${denied}，请检查应用权限`;
  }catch(error){
    const code=(error as BusinessError).code;
    return `${name}权限申请失败（${code??'未知'}），请检查系统设置`;
  }
}
