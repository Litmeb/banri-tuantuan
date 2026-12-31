                                                  
import { actionPose, easeRange } from './domain/PetAction.js';
export class PetPainter {
          oval(c                         ,x       ,y       ,rx       ,ry       ,fill                      ,angle       =0)     {
    c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.fill();
  }
          eye(c                         ,x       ,y       ,blink        ,action       ,age       )      {
    c.strokeStyle='#655043';c.lineWidth=2.3;c.lineCap='round';
    if(action==='dizzy'&&age>.55&&age<3.8){
      c.beginPath();for(let i=0;i<=28;i++){const a=i*.36+age*2,r=i*.22;const xx=x+Math.cos(a)*r,yy=y+Math.sin(a)*r;if(i===0)c.moveTo(xx,yy);else c.lineTo(xx,yy);}c.stroke();
    }else if(blink){c.beginPath();c.moveTo(x-6,y-1);c.quadraticCurveTo(x,y+5,x+6,y-1);c.stroke();}
    else{this.oval(c,x,y,5.1,7,'#4d4339');this.oval(c,x-1.3,y-2.6,1.8,2.1,'#fffaf2');}
  }
          star(c                         ,x       ,y       ,r       ,angle       )      {
    c.fillStyle='#deb766';c.beginPath();for(let i=0;i<10;i++){const a=angle+i*Math.PI/5,rr=i%2?r*.45:r;if(i===0)c.moveTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);else c.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);}c.closePath();c.fill();
  }
          feeding(c                         ,age       ,visible       )      {
    if(visible<=0)return;c.save();c.translate((1-visible)*142,0);c.globalAlpha=visible;
    this.oval(c,10,85,51,7,'#7968461c');
    // A sage sleeve, warm skin, palm and four softly outlined fingers.
    c.fillStyle='#97ac8d';c.beginPath();c.moveTo(139,54);c.lineTo(83,47);c.quadraticCurveTo(77,58,81,73);c.lineTo(139,87);c.closePath();c.fill();
    c.fillStyle='#f7ecd4';c.beginPath();c.moveTo(83,47);c.lineTo(92,49);c.lineTo(90,76);c.lineTo(80,73);c.closePath();c.fill();
    const skin=c.createLinearGradient(40,42,75,79);skin.addColorStop(0,'#f9dbc0');skin.addColorStop(1,'#ddb495');
    c.fillStyle=skin;c.beginPath();c.moveTo(82,52);c.quadraticCurveTo(68,44,58,48);c.lineTo(37,57);c.quadraticCurveTo(31,63,38,69);c.lineTo(58,76);c.quadraticCurveTo(72,80,82,71);c.closePath();c.fill();
    for(let i=0;i<4;i++)this.oval(c,41+i*6,66+i*2,9,4.5,'#edc7a8',-.12);
    // Ceramic bowl: curved body, shaded rim, food bed and a small paw emblem.
    const ceramic=c.createLinearGradient(0,53,0,83);ceramic.addColorStop(0,'#d8e1c8');ceramic.addColorStop(1,'#8fa580');
    c.fillStyle=ceramic;c.beginPath();c.moveTo(-38,54);c.quadraticCurveTo(-34,83,0,84);c.quadraticCurveTo(34,83,38,54);c.closePath();c.fill();
    this.oval(c,0,54,38,11,'#e9ecd8');this.oval(c,0,54,32,8,'#a58a64');
    for(let i=0;i<15;i++){const xx=Math.sin(i*2.4)*27,yy=53+Math.cos(i*2.1)*4;if(age>2.2&&i%3===0)continue;this.oval(c,xx,yy,3.2,2.3,i%2?'#d8ad73':'#c48f58',i);}
    c.strokeStyle='#f8f2dd';c.lineWidth=2;c.beginPath();c.ellipse(0,54,37,10,0,0,Math.PI);c.stroke();
    this.oval(c,0,72,5,4,'#f4e8c9');for(let i=0;i<3;i++)this.oval(c,-6+i*6,66,2,2.5,'#f4e8c9');
    // Thumb wraps over the bowl; it does not float on top of the pet's face.
    this.oval(c,35,56,12,5,'#f5d3b6',-.35);this.oval(c,29,54,3.8,2.5,'#fae4ce',-.35);
    if(age>1.05&&age<3.15){
      const bite=((age-1.05)*2.1)%1;
      this.oval(c,Math.sin(bite*Math.PI)*6,50-bite*24,3*(1-bite*.4),2.5,'#d2a36e');
      if(bite>.5)for(let i=0;i<3;i++){c.globalAlpha=visible*(1-bite);this.oval(c,(i-1)*11,32+(bite-.5)*29,1.5,1.7,'#c69b64');}
    }
    c.restore();
  }
  draw(c                         ,x       ,y       ,scale       ,t       ,look           ,action       ='',top        =false,speed       =0,yaw       =0,actionAge       =0)     {
    c.save();c.translate(x,y);c.scale(scale,scale);const bob=Math.sin(t*2.3)*1.8;
    this.oval(c,0,top?8:69,top?39:63,top?27:12,'#7b826625');
    c.translate(0,bob);
    if(top){
      const stride=Math.min(1,speed/160);
      for(let i=0;i<4;i++){const a=i*Math.PI/2;this.oval(c,Math.cos(a)*34,Math.sin(a)*30+Math.sin(t*14+i*Math.PI)*stride*4,11,9,'#dfc7a0');}
      this.oval(c,0,0,43,38,'#e4cfa8');this.oval(c,-2,-4,41,34,'#fff2d4');
      this.oval(c,-23,-27,13,14,'#f5e2bf');this.oval(c,23,-27,13,14,'#f5e2bf');
      this.oval(c,-23,-27,6,8,'#e9bca0');this.oval(c,23,-27,6,8,'#e9bca0');this.oval(c,0,8,13,9,'#e9af78');
      if(look.traveling)this.oval(c,0,-14,31,19,'#c7a374');c.restore();return;
    }
    const pose=actionPose(action,actionAge);
    // Feeding turns toward the bowl, then returns to the user's selected angle.
    const face=action==='feed'?easeRange(actionAge,0,.55)*(1-easeRange(actionAge,3.65,4.2)):0;
    const spin=action==='spin'?Math.PI*2*easeRange(actionAge,0,1.9):0;
    const viewYaw=yaw*(1-face)+spin,co=Math.cos(viewYaw),si=Math.sin(viewYaw),side=Math.abs(co),bodyWidth=(68+look.belly*6)*(.87+.13*side);
    const raised=(sign       )        =>action==='raise'||action==='jump'||(sign===1&&(action==='wave'||action==='right'))||(sign===-1&&action==='left');
    c.save();c.translate(pose.x,pose.y);c.rotate(pose.tilt);c.scale(1+pose.squash*.5,1-pose.squash);
    for(const sign of [-1,1]){
      this.oval(c,sign*(action==='jump'?55:33)*co+si*11,56+sign*si*3,11+side*5,12+look.legs*3,'#d9c09b');
      const earX=sign*49*co-si*10,earWidth=14+side*10;
      this.oval(c,earX,-49,earWidth,29,'#e4c89e',sign*.4*co);
      this.oval(c,earX,-49,earWidth*.7,21,'#fcebd0',sign*.4*co);
      if(co>0){c.globalAlpha=Math.min(1,co*2);this.oval(c,earX,-48,earWidth*.38,13,'#e7b9a0',sign*.4*co);c.globalAlpha=1;}
      if(!raised(sign))this.oval(c,sign*64*co+si*9,23,12,22,'#dbc39e',sign*.3*co);
    }
    const g=c.createRadialGradient(-22,-39,8,0,3,92);g.addColorStop(0,'#fffdf0');g.addColorStop(.65,'#fff0d2');g.addColorStop(1,'#dcc39c');
    this.oval(c,0,0,bodyWidth,73,g);
    if(co<0){
      this.oval(c,-si*44,39,17+12*(-co),24,'#e7cca4');
      this.oval(c,-si*44-2,35,14+11*(-co),21,'#fff1d4');
      for(let i=0;i<3;i++){c.strokeStyle='#d8bd983b';c.lineWidth=1.5;c.beginPath();c.moveTo(-12+i*12-si*8,-28);c.quadraticCurveTo(-8+i*12-si*8,-21,-11+i*12-si*8,-17);c.stroke();}
    }
    for(const sign of [-1,1]){
      if(raised(sign)){
        const wave=action==='wave'?Math.sin(t*11)*.48:0;
        this.oval(c,sign*70+wave*12,-18,14,30,'#efdaba',sign*.52+wave);
        this.oval(c,sign*78+wave*24,-33,7,9,'#e9bca0',sign*.52+wave);
      }else if(-sign*si>=-.01)this.oval(c,sign*64*co+si*9,23,12,22,'#efdaba',sign*.3*co+(action==='feed'&&sign===1?.6:0));
    }
    if(side<.7){
      c.globalAlpha=Math.min(1,(.7-side)/.4);
      this.oval(c,-si*24,-49,13,24,'#e4c89e',-.2*si);
      this.oval(c,-si*24,-49,8,17,'#fcebd0',-.2*si);
      this.oval(c,-si*24,-49,4,10,'#e7b9a0',-.2*si);
      this.oval(c,si*13,65,17,10+look.legs*2,'#e4c9a3');c.globalAlpha=1;
    }
    // Project face and bib around the torso, clipping features behind its edge.
    c.save();c.beginPath();c.ellipse(0,0,bodyWidth,73,0,0,Math.PI*2);c.clip();
    if(co>0){
    c.globalAlpha=Math.min(1,co/.35);
    c.translate(si*54,0);c.scale(Math.max(.025,co),1);
    this.oval(c,0,33,40+look.belly*6,31,'#fff8e657');
    const ey=look.neck*5+pose.chew*1.7;const blink=t%4.7>4.52||pose.soften>.3;
    if(look.eyes>.05){this.oval(c,-23,ey+8,12,5,`rgba(136,119,133,${look.eyes*.3})`);this.oval(c,23,ey+8,12,5,`rgba(136,119,133,${look.eyes*.3})`);}
    this.eye(c,-24,ey,blink,action,actionAge);this.eye(c,24,ey,blink,action,actionAge);
    this.oval(c,-39,ey+14,12,7,'#edb9a067');this.oval(c,39,ey+14,12,7,'#edb9a067');this.oval(c,0,ey+11,4.6,3.4,'#8f7055');
    c.strokeStyle='#8f7055';c.lineWidth=2;c.lineCap='round';c.beginPath();c.moveTo(0,ey+14);c.quadraticCurveTo(-3,ey+23,-10,ey+19);c.moveTo(0,ey+14);c.quadraticCurveTo(3,ey+23,10,ey+19);c.stroke();
    if(look.glasses>.2){c.strokeStyle='#918870';c.lineWidth=2.4;for(const dx of [-24,24]){c.beginPath();c.arc(dx,ey+1,15,0,Math.PI*2);c.stroke();}c.beginPath();c.moveTo(-9,ey);c.quadraticCurveTo(0,ey-5,9,ey);c.stroke();}
    c.fillStyle='#80997c';c.beginPath();c.moveTo(-22,36);c.quadraticCurveTo(0,43,22,36);c.lineTo(14,51);c.lineTo(-14,51);c.closePath();c.fill();this.oval(c,0,43,4,4,'#d9b974');
    if(action==='feed'&&actionAge>1&&actionAge<3.3){this.oval(c,0,22,4+pose.chew*3,2+pose.chew*3,'#9e7458');this.oval(c,-34,13,9+pose.chew*2,5,'#efb89955');this.oval(c,34,13,9+pose.chew*2,5,'#efb89955');}
    }
    c.restore();
    if(side<.4){
      c.globalAlpha=Math.min(1,(.4-side)/.28);const direction=Math.sign(si),ey=look.neck*5;
      this.eye(c,direction*(bodyWidth-19),ey,t%4.7>4.52||pose.soften>.3,action,actionAge);
      this.oval(c,direction*(bodyWidth-26),ey+15,9,6,'#edb9a067');
      this.oval(c,direction*(bodyWidth-1),ey+11,4,3.4,'#8f7055');
      c.strokeStyle='#8f7055';c.lineWidth=1.5;c.beginPath();c.moveTo(direction*(bodyWidth-5),ey+19);c.quadraticCurveTo(direction*(bodyWidth-12),ey+23,direction*(bodyWidth-15),ey+19);c.stroke();
      if(look.glasses>.2){c.strokeStyle='#918870';c.lineWidth=2;c.beginPath();c.ellipse(direction*(bodyWidth-19),ey+1,7,14,0,0,Math.PI*2);c.stroke();}
      c.globalAlpha=1;
    }
    if(look.traveling){this.oval(c,0,-64,45+5*side,9,'#c4a271');this.oval(c,0,-77,27+4*side,19,'#d5b687');c.fillStyle='#9ca788';c.fillRect(-27,-68,54,6);}
    c.restore();
    if(action==='pet'){
      for(let i=0;i<3;i++){const u=(actionAge*.55+i*.3)%1;c.globalAlpha=Math.sin(u*Math.PI)*pose.soften*.65;const xx=(i-1)*53+Math.sin(actionAge*2+i)*5,yy=-66-u*25;
        c.fillStyle='#d9a491';c.beginPath();c.moveTo(xx,yy+4);c.bezierCurveTo(xx-12,yy-3,xx-5,yy-12,xx,yy-6);c.bezierCurveTo(xx+5,yy-12,xx+12,yy-3,xx,yy+4);c.fill();}c.globalAlpha=1;
    }
    if(action==='alarm')for(let i=0;i<5;i++){const a=t+i*1.26;this.oval(c,Math.cos(a)*90,-30+Math.sin(a)*45,2.5,4,'#d7ad64',a);}
    if(action==='dizzy'){
      const e=easeRange(actionAge,.5,1)*(1-easeRange(actionAge,3.4,4.35));c.globalAlpha=e;
      const hx=pose.x+Math.sin(pose.tilt)*74,hy=pose.y-Math.cos(pose.tilt)*74;
      for(let i=0;i<3;i++){const a=actionAge*3+i*Math.PI*2/3;this.star(c,hx+Math.cos(a)*24,hy-17+Math.sin(a)*7,4.5,a*.3);}c.globalAlpha=1;
    }
    if(action==='feed')this.feeding(c,actionAge,pose.bowl);
    c.restore();
  }
}
