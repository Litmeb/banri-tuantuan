                                                                        
                                                                                 

// Strip camera row padding before passing the NV21 buffer to ImageKit.
export function cameraPixels(buffer            ,width       ,height       ,stride       )             {
  if(stride<=0)stride=width;
  const rows=height*3/2;
  if(stride<width||width%2||height%2||buffer.byteLength<stride*(rows-1)+width)throw new Error('预览流尺寸不符');
  if(stride===width&&buffer.byteLength===width*rows)return buffer;
  const source=new Uint8Array(buffer),target=new Uint8Array(width*rows);
  for(let row=0;row<rows;row++)target.set(source.subarray(row*stride,row*stride+width),row*width);
  return target.buffer;
}

function kneeAngle(hip      ,knee      ,ankle      )        {
  const a=Math.atan2(hip.y-knee.y,hip.x-knee.x);
  const b=Math.atan2(ankle.y-knee.y,ankle.x-knee.x);
  return Math.acos(Math.cos(a-b))*180/Math.PI;
}

export class MotionTracker {
          jacks       =0;
          squats       =0;
          jackPhase       =0;
          squatPhase       =0;
          lastFrame       =0;
          opened       =0;
          lowered       =0;
          waveSide       =0;
          waveAt       =0;

          resetCycle()      {
    this.jackPhase=0;this.squatPhase=0;this.waveSide=0;
  }
          pose(action       ,name       )      {
    return {action,name,jacks:this.jacks,squats:this.squats};
  }
  update(joints        ,now       )      {
    if(now-this.lastFrame>1000)this.resetCycle();
    this.lastFrame=now;
    const points        =[];
    for(const joint of joints)if(joint.score>=.35)points[joint.type]=joint;
    // Core Vision Kit uses the 17-point COCO order.
    const left=points[5],right=points[6],lw=points[9],rw=points[10];
    if(!left||!right){this.resetCycle();return this.pose('','请面向前置相机');}
    const span=Math.abs(left.x-right.x);
    if(span<.035){this.resetCycle();return this.pose('','请正对镜头');}
    const upLeft=lw&&lw.y<left.y-span*.25,upRight=rw&&rw.y<right.y-span*.25;
    const feet=points[15]&&points[16];
    const gap=feet?Math.abs(points[15].x-points[16].x)/span:0;
    if(lw&&rw&&feet){
      const closed=gap<1.2&&lw.y>left.y&&rw.y>right.y;
      if(closed){
        if(this.jackPhase===2&&now-this.opened>=100&&now-this.opened<4000)this.jacks++;
        this.jackPhase=1;
      }else if(this.jackPhase===1&&upLeft&&upRight&&gap>1.5){
        this.jackPhase=2;this.opened=now;
      }
    }else this.jackPhase=0;
    if(feet&&points[11]&&points[12]&&points[13]&&points[14]){
      const angle=(kneeAngle(points[11],points[13],points[15])+kneeAngle(points[12],points[14],points[16]))/2;
      const height=(points[13].y+points[14].y-points[11].y-points[12].y)/2;
      if(angle>150&&height>span*.48){
        if(this.squatPhase===2&&now-this.lowered>=200&&now-this.lowered<8000)this.squats++;
        this.squatPhase=1;
      }else if((angle<125||height<span*.3)&&gap<1.6&&!(upLeft&&upRight)){
        if(this.squatPhase===1){this.squatPhase=2;this.lowered=now;}
        return this.pose('squat','蹲下');
      }
    }else this.squatPhase=0;
    if(upLeft&&upRight)return this.pose(this.jackPhase===2?'jump':'raise',this.jackPhase===2?'开合跳':'举起双手');
    if(upLeft||upRight){
      const offset=upLeft?lw.x-left.x:rw.x-right.x;
      const side=offset>span*.1?1:offset<-span*.1?-1:0;
      if(side&&side!==this.waveSide){if(this.waveSide)this.waveAt=now;this.waveSide=side;}
      if(this.waveAt&&now-this.waveAt<1200)return this.pose('wave','挥挥手');
      return this.pose(upLeft?'left':'right','单手上举');
    }
    this.waveSide=0;
    if(points[11]&&points[12]){
      const lean=(left.x+right.x-points[11].x-points[12].x)/2;
      if(Math.abs(lean)>span*.22)return this.pose(lean>0?'leanLeft':'leanRight','侧身伸展');
    }
    return this.pose('',feet?'准备好了':'请让全身入镜');
  }
}
