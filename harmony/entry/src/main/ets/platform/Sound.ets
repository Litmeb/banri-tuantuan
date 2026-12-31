import { media } from '@kit.MediaKit';
import { audio } from '@kit.AudioKit';
import { common } from '@kit.AbilityKit';

const EFFECTS:string[]=['touch','feed','success','alarm'];
const MIX_WINDOW_MS:number=3500;

class EffectBank {
  pool:media.SoundPool;
  ids:Map<string,number>=new Map();
  ready:Set<number>=new Set();
  constructor(pool:media.SoundPool){this.pool=pool;}
}

export class Sound {
  private bank:Promise<EffectBank>|null=null;
  private effectsQueue:Promise<void>=Promise.resolve();
  private effectGeneration:number=0;
  private session:audio.AudioSessionManager|null=null;
  private sessionTimeout:number=-1;
  private music:media.AVPlayer|null=null;
  private musicContext:common.UIAbilityContext|null=null;
  private musicGeneration:number=0;
  private musicQueue:Promise<void>=Promise.resolve();

  prepareEffects(context:common.UIAbilityContext):void{
    if(this.bank)return;
    const bank=this.openEffects(context);
    this.bank=bank;
    bank.catch(()=>{if(this.bank===bank)this.bank=null;});
  }

  private async openEffects(context:common.UIAbilityContext):Promise<EffectBank>{
    const pool=await media.createSoundPool(4,{usage:audio.StreamUsage.STREAM_USAGE_GAME,rendererFlags:0});
    const bank=new EffectBank(pool);
    pool.on('loadComplete',(id:number)=>{bank.ready.add(id);});
    pool.on('error',()=>{});
    await Promise.all(EFFECTS.map(async (name:string)=>{
      const path=`audio/${name}.wav`;
      try{
        const fd=await context.resourceManager.getRawFd(path);
        try{bank.ids.set(name,await pool.load(fd.fd,fd.offset,fd.length));}
        finally{await context.resourceManager.closeRawFd(path);}
      }catch(error){}
    }));
    return bank;
  }

  playEffect(context:common.UIAbilityContext,name:string):void{
    this.prepareEffects(context);
    const bank=this.bank;
    const generation=this.effectGeneration;
    const requested=Date.now();
    this.effectsQueue=this.effectsQueue.then(async()=>{
      if(!bank||generation!==this.effectGeneration)return;
      const loaded=await bank;
      const id=loaded.ids.get(name);
      if(id===undefined||!loaded.ready.has(id)||generation!==this.effectGeneration||Date.now()-requested>500)return;
      if(!this.session||!this.session.isAudioSessionActivated()){
        const session=audio.getAudioManager().getSessionManager();
        await session.activateAudioSession({concurrencyMode:audio.AudioConcurrencyMode.CONCURRENCY_MIX_WITH_OTHERS});
        this.session=session;
      }
      if(generation!==this.effectGeneration){await this.endMix();return;}
      clearTimeout(this.sessionTimeout);
      // All packaged effects end within three seconds.
      this.sessionTimeout=setTimeout(()=>{
        this.effectsQueue=this.effectsQueue.then(()=>this.endMix()).catch(()=>{});
      },MIX_WINDOW_MS);
      await loaded.pool.play(id,{leftVolume:0.45,rightVolume:0.45,priority:name==='alarm'?1:0});
    }).catch(()=>{});
  }

  private async endMix():Promise<void>{
    clearTimeout(this.sessionTimeout);this.sessionTimeout=-1;
    const session=this.session;this.session=null;
    if(session?.isAudioSessionActivated())await session.deactivateAudioSession();
  }

  stopEffects():void{
    this.effectGeneration++;
    const bank=this.bank;this.bank=null;
    this.effectsQueue=this.effectsQueue.then(async()=>{
      try{if(bank){const loaded=await bank;await loaded.pool.release();}}
      finally{await this.endMix();}
    }).catch(()=>{});
  }

  startMusic(context:common.UIAbilityContext):void{
    const generation=++this.musicGeneration;
    this.musicQueue=this.musicQueue.then(async()=>{
      await this.releaseMusic();
      if(generation!==this.musicGeneration)return;
      const player=await media.createAVPlayer();
      if(generation!==this.musicGeneration){await player.release();return;}
      this.music=player;
      const path='audio/room.wav';
      try{
        const fd=await context.resourceManager.getRawFd(path);
        this.musicContext=context;
        if(generation!==this.musicGeneration){await this.releaseMusic(player);return;}
        player.on('stateChange',(state:string)=>{
          if(this.music!==player||generation!==this.musicGeneration)return;
          if(state==='initialized')player.prepare().catch(()=>this.releaseMusic(player));
          if(state==='prepared'){player.loop=true;player.setVolume(0.15);player.play().catch(()=>this.releaseMusic(player));}
        });
        player.on('error',()=>{this.releaseMusic(player);});
        player.fdSrc={fd:fd.fd,offset:fd.offset,length:fd.length};
      }catch(error){await this.releaseMusic(player);}
    }).catch(()=>{});
  }

  private async releaseMusic(expected?:media.AVPlayer):Promise<void>{
    const player=this.music;
    if(!player||(expected&&expected!==player))return;
    const context=this.musicContext;this.music=null;this.musicContext=null;
    try{await player.release();}catch(error){}
    if(context){try{await context.resourceManager.closeRawFd('audio/room.wav');}catch(error){}}
  }

  stopMusic():void{
    this.musicGeneration++;
    this.musicQueue=this.musicQueue.then(()=>this.releaseMusic()).catch(()=>{});
  }

  stopAll():void{this.stopEffects();this.stopMusic();}
}
