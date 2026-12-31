                                                                 
                                                  
                                                                                                 
                                                                                                                         
                                                                                
                                                                                                                                 
                                                                                       
                                                                    
                                                                                                                                                          
                                                                                                  
                                                                                                                                                                       
                                                                                                                            
export function sanitizeAppearance(a           )            {
  const value=(v       )       =>Number.isFinite(v)?clamp(v,0,1):0;
  return {legs:value(a.legs),glasses:value(a.glasses),neck:value(a.neck),eyes:value(a.eyes),belly:value(a.belly),traveling:a.traveling===true};
}
export function clamp(n        , min        , max        )         { return Math.max(min, Math.min(max, n)); }
export function dateKey(time        )         { const d = new Date(time); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
export function dayIndex(key        )         { const p = key.split('-').map(Number); return Math.floor(Date.UTC(p[0], p[1]-1, p[2])/86400000); }
export function missing()         { return {value: 0, available: false, source: 'manual', capturedAt: 0}; }
export function emptyDay(date        )            { return {date, steps: missing(), reading: missing(), video: missing(), screen: missing(), feeds: 0}; }
export function newTravel()         { return {home: null, candidate: null, lastDate: '', stableDays: 0, traveling: false}; }
export function newTimer()            { return {id:'', phase:'idle', duration:0, remaining:0, deadline:0, notified:false, reminderId:-1}; }
export function newState(now        )        { return {version:1, epoch:now, days:[], travel:newTravel(), plans:[], timer:newTimer(), settings:{sound:true,music:false,animation:true,nickname:'团团'},lastReminder:0}; }

