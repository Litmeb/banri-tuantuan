// Presentation state only: never sent to the room or saved as a pet attribute.
export class PetTurn {
  angle       =0;
  target       =0;
          pointer       =-1;
          startX       =0;
          startY       =0;
          startAngle       =0;
          width       =1;
          axis       =0;
  begin(id       ,x       ,y       ,width       )         {
    if(this.pointer!==-1)return false;
    this.pointer=id;this.startX=x;this.startY=y;this.width=Math.max(1,width);
    this.startAngle=this.angle;this.target=this.angle;this.axis=0;return true;
  }
  move(id       ,x       ,y       )         {
    if(id!==this.pointer)return false;
    const dx=x-this.startX,dy=y-this.startY;
    if(this.axis===0&&Math.max(Math.abs(dx),Math.abs(dy))>=8)this.axis=Math.abs(dx)>Math.abs(dy)?1:2;
    if(this.axis!==1)return false;
    this.target=this.startAngle+dx/this.width*Math.PI*2;return true;
  }
  end(id       )         {
    if(id!==this.pointer)return false;
    const tap=this.axis===0;this.pointer=-1;this.axis=0;return tap;
  }
  cancel(id       =-1)      {if(id!==-1&&id!==this.pointer)return;this.pointer=-1;this.axis=0;this.target=this.angle;}
  step(seconds       ,animated        )        {
    this.angle=animated?this.angle+(this.target-this.angle)*(1-Math.exp(-20*Math.max(0,Math.min(.1,seconds)))):this.target;
    if(Math.abs(this.target-this.angle)<.0001)this.angle=this.target;
    if(this.pointer===-1&&this.angle===this.target&&Math.abs(this.angle)>Math.PI){this.angle=((this.angle+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;this.target=this.angle;}
    return this.angle;
  }
}
