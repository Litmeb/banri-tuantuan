// Shared by ArkUI and the browser preview (tools/build-preview.mjs).
// Anchor coordinates refer to the generated cabin illustration, never the viewport.
export interface CabinLayout {
  x:number; y:number; width:number; height:number;
  floorX:number; floorY:number; unit:number;
}
export class CabinPainter {
  layout(width:number,height:number):CabinLayout {
    const scale=Math.min(width/1330,height/1182);
    const w=1330*scale,h=1182*scale,x=(width-w)/2,y=(height-h)/2;
    // The room's unchanged 720 x 640 simulation fits wholly on the clear floor.
    // Uniform scaling preserves the pets' circular collision silhouettes.
    const unit=Math.min(w*.70/720,h*.60/640);
    return {x:x,y:y,width:w,height:h,unit:unit,
      floorX:x+(w-720*unit)/2,floorY:y+h*.29+(h*.60-640*unit)/2};
  }
  private oval(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient):void {
    c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();
  }
  draw(c:CanvasRenderingContext2D,width:number,height:number,time:number):void {
    const r=this.layout(width,height),scale=r.width/1330;
    c.save();c.translate(r.x,r.y);c.scale(scale,scale);
    const breath=.90+.06*Math.sin(time*3.9)+.04*Math.sin(time*7.1);
    // Additive blending froze the API 26 emulator; retain alpha-blended effects.
    c.globalCompositeOperation='source-over';
    // A broad, feathered reflection across the hearth; no hard disk edge.
    const floor=c.createRadialGradient(986,188,8,986,188,180);
    floor.addColorStop(0,`rgba(255,134,37,${.20*breath})`);
    floor.addColorStop(.38,`rgba(255,159,54,${.10*breath})`);
    floor.addColorStop(1,'rgba(255,146,35,0)');
    this.oval(c,986,188,180,135,floor);
    c.translate(994,163);
    const halo=c.createRadialGradient(0,-15,0,0,-15,83);
    halo.addColorStop(0,`rgba(255,190,78,${.36*breath})`);
    halo.addColorStop(.38,`rgba(255,125,25,${.17*breath})`);
    halo.addColorStop(1,'rgba(255,101,15,0)');
    this.oval(c,0,-15,83,83,halo);
    c.globalCompositeOperation='source-over';
    // Ember bed leaves parts of the illustrated logs visible.
    const bed=c.createRadialGradient(0,7,1,0,7,44);
    bed.addColorStop(0,'rgba(255,137,26,.72)');bed.addColorStop(.6,'rgba(232,68,10,.30)');bed.addColorStop(1,'rgba(151,38,9,0)');
    this.oval(c,0,7,44,22,bed);
    // Overlapping independent tongues: changing tip, waist, width and length.
    // Continuous deterministic motion instead of per-frame random flicker.
    for(let i=0;i<7;i++){
      const phase=i*2.37,x=(i-3)*10,y=6+Math.sin(i*1.7)*6;
      const sway=Math.sin(time*4.6+phase)*9+Math.sin(time*2.1+phase)*4;
      const height=(40+(3-Math.abs(i-3))*9)*(1+.16*Math.sin(time*5.2+phase));
      const w=10+3*Math.sin(time*3+phase),tipX=x+sway,tipY=y-height;
      const flame=c.createLinearGradient(x,y,x,tipY);
      flame.addColorStop(0,'rgba(255,107,14,.82)');flame.addColorStop(.27,'rgba(255,177,33,.95)');
      flame.addColorStop(.68,'rgba(255,208,84,.92)');flame.addColorStop(1,'rgba(255,131,28,0)');
      c.fillStyle=flame;c.beginPath();c.moveTo(x-w,y);
      c.bezierCurveTo(x-w*1.7,y-height*.38,tipX-w*.4,tipY+height*.2,tipX,tipY);
      c.bezierCurveTo(tipX+w*.9,tipY+height*.41,x+w*1.5,y-height*.33,x+w,y);
      c.quadraticCurveTo(x,y+9,x-w,y);c.fill();
      const core=c.createLinearGradient(x,y,x,y-height*.73);
      core.addColorStop(0,'rgba(255,244,178,.94)');core.addColorStop(.5,'rgba(255,227,119,.75)');core.addColorStop(1,'rgba(255,222,101,0)');
      c.fillStyle=core;c.beginPath();c.moveTo(x-w*.48,y);
      c.quadraticCurveTo(x-w*.6,y-height*.3,x+sway*.6,y-height*.73);
      c.quadraticCurveTo(x+w*.7,y-height*.3,x+w*.48,y);c.closePath();c.fill();
    }
    // Fixed-size procedural particle pool, without allocating scene nodes.
    c.globalCompositeOperation='source-over';
    for(let i=0;i<10;i++){
      const age=(time*(.37+i*.017)+i*.173)%1;
      const x=Math.sin(i*3.1)*29+Math.sin(age*5+i)*age*13;
      const y=2-age*(67+i*3),alpha=Math.sin(age*Math.PI)*.78;
      this.oval(c,x,y,1.1+(i%3)*.35,1.8,`rgba(255,210,102,${alpha})`);
    }
    c.restore();
  }
}
