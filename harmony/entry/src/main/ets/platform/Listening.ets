import { common } from '@kit.AbilityKit';
import { mediaPermission } from './MediaPermission';
import { speechRecognizer } from '@kit.CoreSpeechKit';
import { textProcessing, EntityType } from '@kit.NaturalLanguageKit';
import { Draft, planDraft } from '../domain/Companion';

export class Listening {
  private engine:speechRecognizer.SpeechRecognitionEngine|null=null;
  private key:string='';
  private serial:number=0;
  private timeout:number=-1;

  cancel():void {
    const key=this.key;
    this.key='';
    clearTimeout(this.timeout);
    const engine=this.engine;
    this.engine=null;
    if(!engine)return;
    try{if(engine.isBusy())engine.cancel(key);}catch(error){}
    try{engine.shutdown();}catch(error){}
  }

  finish():void {
    if(this.engine)this.engine.finish(this.key);
  }

  async start(context:common.UIAbilityContext,progress:(text:string)=>void,
    complete:(text:string,error:string)=>void):Promise<void> {
    this.cancel();
    const key=`tuantuan_${Date.now()}_${++this.serial}`;
    this.key=key;
    let finalText='';
    const end=(message:string):void=>{
      if(this.key!==key)return;
      this.cancel();
      complete(finalText.trim(),message);
    };
    try{
      const denied=await mediaPermission(context,'ohos.permission.MICROPHONE',()=>this.key===key);
      if(this.key!==key)return;
      if(denied){end(denied+'，仍可手动输入');return;}
      this.timeout=setTimeout(()=>end('没有听清，请再说一次'),26000);
      const engine=await speechRecognizer.createEngine({language:'zh-CN',online:1,
        extraParams:{'recognizerMode':'short','sysGeneralLexicon':['团团','伴日','喂食','专注']}});
      if(this.key!==key){engine.shutdown();return;}
      this.engine=engine;
      const listener:speechRecognizer.RecognitionListener={
        onStart:(id:string)=>{if(id===this.key)progress('');},
        onEvent:()=>{},
        onResult:(id:string,result:speechRecognizer.SpeechRecognitionResult)=>{
          if(id!==this.key)return;
          if(result.result)progress(result.result);
          if((result.isFinal||result.isLast)&&result.result)finalText=result.result;
          if(result.isLast)end('');
        },
        onComplete:(id:string)=>{if(id===this.key)end('');},
        onError:(id:string,code:number)=>{if(id===this.key)end(`离线语音识别失败（${code}）`);}
      };
      engine.setListener(listener);
      engine.startListening({sessionId:key,audioInfo:{audioType:'pcm',sampleRate:16000,soundChannel:1,sampleBit:16},
        extraParams:{'recognitionMode':0,'maxAudioDuration':20000,'vadBegin':5000,'vadEnd':1200}});
    }catch(error){end('离线语音不可用，请检查麦克风权限和设备支持');}
  }
}

export async function understand(text:string):Promise<Draft> {
  const now=Date.now();
  try{
    if(!await textProcessing.init())throw new Error();
    try{
      const entities=await textProcessing.getEntity(text,{entityTypes:[EntityType.DATETIME,EntityType.LOCATION]});
      return planDraft(text,entities,now);
    }finally{await textProcessing.release().catch(()=>false);}
  }catch(error){
    const draft=planDraft(text,[],now);
    draft.note='实体识别不可用。'+draft.note;
    return draft;
  }
}
