export function actionDuration(name       )        {
  return name==='feed'?4200:name==='dizzy'?4400:name==='pet'?2800:name==='sleep'?6000:2000;
}
export function actionBusy(name       )         {return name==='feed'||name==='dizzy';}
export function easeRange(value       ,start       ,end       )        {
  const u=Math.max(0,Math.min(1,(value-start)/(end-start)));return u*u*(3-2*u);
}
                                                                                                                        
export function actionPose(name       ,age       )            {
  const a=Math.max(0,age);
  const p           ={tilt:0,x:0,y:0,squash:0,soften:0,chew:0,bowl:0};
  if(name==='pet'){
    const e=easeRange(a,0,.2)*(1-easeRange(a,2.25,2.8));
    p.tilt=(Math.sin(a*4.2)*.12-.035)*e;p.x=Math.sin(a*4.2)*5*e;
    p.y=(2+Math.sin(a*8.4)*1.4)*e;p.squash=.035*e;p.soften=e;
  }else if(name==='dizzy'){
    const fall=easeRange(a,.65,1.35),rise=easeRange(a,3.15,4.4),down=fall*(1-rise);
    p.tilt=Math.sin(a*11)*.13*(1-fall)*(1-rise)+1.32*down;
    p.x=7*down;p.y=11*down;p.squash=.09*down;p.soften=down;
  }else if(name==='sleep'){
    const rest=easeRange(a,0,.5)*(1-easeRange(a,5.5,6));
    p.tilt=.15*rest;p.y=8*rest;p.soften=rest;p.squash=.09*rest;
  }else if(name==='leanLeft'||name==='leanRight'){
    p.tilt=(name==='leanLeft'?-1:1)*.29;
  }else if(name==='squat'){
    p.y=18;p.squash=.28;
  }else if(name==='jump'){
    p.y=-16;
  }else if(name==='feed'){
    const eating=easeRange(a,.8,1.15)*(1-easeRange(a,3.1,3.55));
    p.chew=(.5+.5*Math.sin((a-1)*13))*eating;p.y=(5+p.chew*3)*eating;
    p.squash=.025*eating;p.soften=.75*eating;
    p.bowl=easeRange(a,.28,.85)*(1-easeRange(a,3.55,4.2));
  }
  return p;
}
