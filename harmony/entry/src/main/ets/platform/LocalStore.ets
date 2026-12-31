import { relationalStore } from '@kit.ArkData';
import { common } from '@kit.AbilityKit';
import { State, newState } from '../domain/Model';
export class LocalStore {
  private db: relationalStore.RdbStore | null = null;
  private queue: Promise<void> = Promise.resolve();
  async open(context:common.UIAbilityContext):Promise<State>{
    this.db=await relationalStore.getRdbStore(context,{name:'banri.db',securityLevel:relationalStore.SecurityLevel.S1});
    await this.db.executeSql('CREATE TABLE IF NOT EXISTS app_state (id INTEGER PRIMARY KEY, body TEXT NOT NULL)');
    await this.db.executeSql('CREATE TABLE IF NOT EXISTS recovery (created_at INTEGER, body TEXT NOT NULL)');
    await this.db.executeSql('CREATE TABLE IF NOT EXISTS cabin_decor (slot INTEGER PRIMARY KEY, png TEXT NOT NULL)');
    const rows=await this.db.querySql('SELECT body FROM app_state WHERE id=1');
    let body='';try{if(rows.goToFirstRow())body=rows.getString(0);}finally{rows.close();}
    if(!body)return newState(Date.now());
    try{
      const state=JSON.parse(body) as State;
      if(state.version!==1||!Array.isArray(state.days)||!Array.isArray(state.plans)||!state.timer||!state.travel||!state.settings)throw new Error('存储版本或内容不正确');
      return {version:state.version,epoch:state.epoch,days:state.days,travel:state.travel,plans:state.plans,timer:state.timer,settings:state.settings,lastReminder:state.lastReminder};
    }
    catch(error){await this.db.executeSql('INSERT INTO recovery(created_at,body) VALUES (?,?)',[Date.now(),body]);throw new Error('本地记录异常，已保留恢复副本；请先导出检查');}
  }
  async decorations():Promise<string[]> {
    if(!this.db)throw new Error('数据库尚未打开');
    const slots=['','',''];
    const rows=await this.db.querySql('SELECT slot,png FROM cabin_decor');
    try{
      while(rows.goToNextRow()){
        const slot=rows.getLong(0),png=rows.getString(1);
        if(slot>=0&&slot<slots.length&&png.startsWith('data:image/png;base64,'))slots[slot]=png;
      }
    }finally{rows.close();}
    return slots;
  }
  saveDecorations(slots:string[]):Promise<void> {
    const next=this.queue.then(async()=>{
      if(!this.db)throw new Error('数据库尚未打开');
      this.db.beginTransaction();
      try{
        await this.db.executeSql('DELETE FROM cabin_decor');
        for(let i=0;i<slots.length;i++){
          if(slots[i])await this.db.executeSql('INSERT INTO cabin_decor(slot,png) VALUES(?,?)',[i,slots[i]]);
        }
        this.db.commit();
      }catch(error){this.db.rollBack();throw new Error('贴纸保存失败');}
    });
    this.queue=next.catch(()=>{});return next;
  }
  save(state:State):Promise<void>{
    const body=JSON.stringify(state);
    const next=this.queue.then(async()=>{if(!this.db)throw new Error('数据库尚未打开');await this.db.executeSql('INSERT OR REPLACE INTO app_state(id,body) VALUES(1,?)',[body]);});
    this.queue=next.catch(()=>{});return next;
  }
}
