import {                             dateKey } from './Model.js';
import { prune, recordMetric } from './Rules.js';
                                                                                 
                                                                                               
// A disabled adapter is explicit. It never manufactures numbers or wipes manual entries.
export class UnavailableSource                        {
  async readInterval(start       ,end       )                          { return []; }
}
export class DailyCoordinator {
  busy        =false;
  async refresh(getState          ,now       ,source            )                {
    if(this.busy)return 0;this.busy=true;const epoch=getState().epoch;let changed=0;
    try{
      prune(getState(),now);
      const first=new Date(now);first.setHours(0,0,0,0);first.setDate(first.getDate()-29);
      for(let day=new Date(first);day.getTime()<=now;day.setDate(day.getDate()+1)){
        const next=new Date(day);next.setDate(next.getDate()+1);
        const start=Math.max(epoch,day.getTime()),end=Math.min(now,next.getTime()-1);if(start>end)continue;
        const readings=await source.readInterval(start,end);const state=getState();if(state.epoch!==epoch)return changed;
        for(const reading of readings){if(!reading.available)continue;
          const existing=state.days.find(d=>d.date===dateKey(end));
          if(existing?.[reading.key].available&&existing[reading.key].source!=='system')continue;
          recordMetric(state,reading.key,reading.value,'system',start,end);changed++;
        }
      }
      return changed;
    }finally{this.busy=false;}
  }
}

