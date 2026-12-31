import type { Joint } from '../domain/Motion';
import { Draft, planDraft } from '../domain/Companion';

export const SIMULATOR:boolean=true;
export const phrases:string[][]=[
  ['摸摸头','转个圈','吃饭啦','晚安'],
  ['开始专注二十五分钟','今天读了三十分钟书']
];
export const plans:string[]=['明天下午三点去图书馆复习高数','后天上午九点半去操场跑步'];
export const shots:string[]=[
  '今日步数 8,652\n阅读时长 32 分钟\n视频 60 分钟\n屏幕使用时间 2 小时 15 分钟',
  '目标 10,000 步\n今日步数 6,120\n阅读时长 1 小时\n视频 15 分钟\n屏幕总计 1 小时 45 分钟',
  '明天上午十点到教学楼上课\n明晚七点在体育馆打球'
];
export const movements:string[]=['开合跳','深蹲','挥手','伸展'];

export async function understand(text:string):Promise<Draft> {
  const draft=planDraft(text,[],Date.now());
  const place=text.match(/(?:去|在|到)(图书馆|操场|教学楼|体育馆|食堂|宿舍|实验室)/);
  if(place)draft.location=place[1];
  return draft;
}

// Generate only coordinates. The regular tracker decides poses and counts cycles.
export function skeleton(mode:number,ms:number):Joint[] {
  const phase=2*Math.PI*ms/(mode===0?1200:2000);
  const amount=(1-Math.cos(phase))/2;
  const jump=mode===0?amount:0;
  const down=mode===1?amount:0;
  const lean=mode===3?.16*Math.sin(phase):0;
  const shoulder=.5+.23*down-.045*jump;
  const hip=.86+.23*down-.045*jump;
  const points:Joint[]=[{type:0,x:.5+lean*1.25,y:shoulder-.16,score:1}];
  for(let i=0;i<2;i++){
    const side=i===0?-1:1;
    const x=.5+side*.12+lean;
    const waving=mode===2&&i===0;
    const angle=.16+2.57*jump+.88*down;
    const elbow=x+side*(waving?.10:.18*Math.sin(angle));
    const elbowY=shoulder+(waving?-.1:.18*Math.cos(angle));
    const wrist=waving?x+.135*Math.sin(phase*2):elbow+side*.17*Math.sin(angle);
    const wristY=waving?shoulder-.29:elbowY+.17*Math.cos(angle);
    points.push({type:5+i,x,y:shoulder+side*lean*.25,score:1},
      {type:7+i,x:elbow,y:elbowY,score:1},{type:9+i,x:wrist,y:wristY,score:1},
      {type:11+i,x:.5+side*.1,y:hip,score:1},
      {type:13+i,x:.5+side*(.10+.11*down+.095*jump),y:1.09-.045*jump,score:1},
      {type:15+i,x:.5+side*(.1+.21*jump),y:1.32-.045*jump,score:1});
  }
  return points;
}

function oval(c:OffscreenCanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string,angle:number=0):void {
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.fill();
}

// Solid-color keying on three original sample drawings, not subject segmentation.
export function sticker(index:number,original:boolean):string {
  const c=new OffscreenCanvasRenderingContext2D(160,160,new RenderingContextSettings(true));
  c.fillStyle='#c3e4ee';c.fillRect(0,0,160,160);
  if(index===0){
    c.fillStyle='#3f714b';c.fillRect(76,33,8,82);
    oval(c,55,80,26,12,'#548751',.54);oval(c,105,72,27,12,'#79a24c',-.58);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      oval(c,80+Math.cos(a)*21,42+Math.sin(a)*21,14,10,'#fff1ae',a);
    }
    oval(c,80,42,17,17,'#e99a2d');
    c.fillStyle='#b85d3c';c.beginPath();c.moveTo(44,105);c.lineTo(116,105);
    c.lineTo(106,149);c.lineTo(54,149);c.closePath();c.fill();
    c.fillStyle='#ed9063';c.fillRect(38,97,84,14);c.fillRect(57,129,46,5);
  }else if(index===1){
    oval(c,80,80,69,69,'#874a2c');oval(c,80,80,62,62,'#e3a347');oval(c,80,80,55,55,'#fff5d3');
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      oval(c,80+Math.cos(a)*46,80+Math.sin(a)*46,4,4,'#925434');
    }
    c.strokeStyle='#456549';c.lineWidth=9;c.lineCap='round';
    c.beginPath();c.moveTo(59,61);c.lineTo(80,80);c.lineTo(110,60);c.stroke();
    oval(c,80,80,7,7,'#d6603c');
  }else{
    oval(c,80,140,45,10,'#704628');c.fillStyle='#a96837';c.fillRect(72,70,16,68);
    oval(c,80,91,20,20,'#ffe9a5');
    c.fillStyle='#f7b849';c.beginPath();c.moveTo(44,18);c.lineTo(116,18);
    c.lineTo(144,90);c.lineTo(16,90);c.closePath();c.fill();
    c.fillStyle='#fff0a3';c.fillRect(30,69,100,7);
    oval(c,80,18,36,7,'#c57b3d');oval(c,80,90,64,7,'#ffd484');
  }
  if(!original){
    const pixels=c.getImageData(0,0,160,160);
    const data=pixels.data;
    for(let i=0;i<data.length;i+=4){
      const distance=Math.abs(data[i]-195)+Math.abs(data[i+1]-228)+Math.abs(data[i+2]-238);
      if(distance<70)data[i+3]=0;
    }
    c.clearRect(0,0,160,160);c.putImageData(pixels,0,0);
  }
  return c.toDataURL('image/png');
}
