import { type Appearance, clamp, sanitizeAppearance } from './Model';
export const ROOM_VERSION=2;
export const ROOM_WIDTH=720,ROOM_HEIGHT=640,PET_RADIUS=43;
export interface Member { id:number; nickname:string; x:number;y:number;vx:number;vy:number;sequence:number;lastInput:number;appearance:Appearance; }
export interface Input { sequence:number; x:number; y:number }
export class Room {
  members:Member[]=[]; nextId=1; sequence=0; closed=false; code:string; session:string;
  constructor(code:string,session:string){this.code=code;this.session=session;}
  join(version:number,code:string,nickname:string,look:Appearance,now:number):Member {
    if(this.closed)throw new Error('房间已关闭');if(version!==ROOM_VERSION)throw new Error('房间版本不匹配');
    if(code!==this.code)throw new Error('加入码不正确');if(this.members.length>=8)throw new Error('房间已满');
    if(!nickname.trim()||nickname.trim().length>12)throw new Error('昵称须为 1～12 字');
    let slot=0;for(;slot<8;slot++){const x=110+slot%4*155,y=160+Math.floor(slot/4)*280;if(!this.members.some(m=>Math.hypot(m.x-x,m.y-y)<PET_RADIUS*2)){break;}}
    if(slot===8)throw new Error('出生点被占用，请稍后加入');
    const m:Member={id:this.nextId++,nickname:nickname.trim(),x:110+slot%4*155,y:160+Math.floor(slot/4)*280,vx:0,vy:0,sequence:-1,lastInput:now,appearance:sanitizeAppearance(look)};
    this.members.push(m);return m;
  }
  input(id:number,input:Input,now:number):void{
    const m=this.members.find(p=>p.id===id);if(!m||this.closed)return;
    if(!Number.isInteger(input.sequence)||input.sequence<=m.sequence||!Number.isFinite(input.x)||!Number.isFinite(input.y))return;
    const length=Math.max(1,Math.hypot(input.x,input.y));m.vx=input.x/length;m.vy=input.y/length;m.sequence=input.sequence;m.lastInput=now;
  }
  tick(dt:number,now:number):void{
    if(this.closed)return;dt=clamp(dt,0,0.05);
    for(const m of this.members){if(now-m.lastInput>500){m.vx=0;m.vy=0;}m.x=clamp(m.x+m.vx*160*dt,PET_RADIUS,ROOM_WIDTH-PET_RADIUS);m.y=clamp(m.y+m.vy*160*dt,PET_RADIUS,ROOM_HEIGHT-PET_RADIUS);}
    for(let iteration=0;iteration<8;iteration++)for(let i=0;i<this.members.length;i++)for(let j=i+1;j<this.members.length;j++){
      const a=this.members[i],b=this.members[j];let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d>=PET_RADIUS*2)continue;
      if(d<0.001){dx=1;dy=0;d=1;}const push=(PET_RADIUS*2-d)/2;
      a.x=clamp(a.x-dx/d*push,PET_RADIUS,ROOM_WIDTH-PET_RADIUS);a.y=clamp(a.y-dy/d*push,PET_RADIUS,ROOM_HEIGHT-PET_RADIUS);
      b.x=clamp(b.x+dx/d*push,PET_RADIUS,ROOM_WIDTH-PET_RADIUS);b.y=clamp(b.y+dy/d*push,PET_RADIUS,ROOM_HEIGHT-PET_RADIUS);
    }
    this.sequence++;
  }
  leave(id:number):void{if(this.members[0]?.id===id){this.closed=true;this.members=[];}else this.members=this.members.filter(m=>m.id!==id);}
}
// TCP carries length-prefixed UTF-8 JSON frames; partial/coalesced messages are normal.
export class FrameDecoder {
  bytes:Uint8Array=new Uint8Array(0);
  push(chunk:Uint8Array):string[]{
    if(chunk.length>65536)throw new Error('消息缓冲超限');
    const joined=new Uint8Array(this.bytes.length+chunk.length);joined.set(this.bytes);joined.set(chunk,this.bytes.length);this.bytes=joined;
    const out:string[]=[];let offset=0;
    while(this.bytes.length-offset>=4){const size=new DataView(this.bytes.buffer,this.bytes.byteOffset+offset,4).getUint32(0);
      if(size<2||size>8192)throw new Error('消息长度不合法');if(this.bytes.length-offset<4+size)break;
      out.push(decodeURIComponent(Array.from(this.bytes.slice(offset+4,offset+4+size),b=>'%'+b.toString(16).padStart(2,'0')).join('')));offset+=4+size;}
    this.bytes=this.bytes.slice(offset);if(this.bytes.length>8196)throw new Error('消息缓冲超限');return out;
  }
}
export function encodeFrame(text:string):Uint8Array {const utf8=encodeURIComponent(text);const list:number[]=[];for(let i=0;i<utf8.length;i++){if(utf8[i]==='%'){list.push(parseInt(utf8.slice(i+1,i+3),16));i+=2;}else list.push(utf8.charCodeAt(i));}const payload=new Uint8Array(list);if(payload.length>8192)throw new Error('消息过长');const out=new Uint8Array(payload.length+4);new DataView(out.buffer).setUint32(0,payload.length);out.set(payload,4);return out;}

