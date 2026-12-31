import { socket, mdns } from '@kit.NetworkKit';
import { common } from '@kit.AbilityKit';
import { util } from '@kit.ArkTS';
import { Appearance } from '../domain/Model';
import { Room, Member, Input, FrameDecoder, encodeFrame, ROOM_VERSION } from '../domain/Room';
interface Wire {
  type:string; version:number; session?:string; code?:string; nickname?:string; look?:Appearance;
  input?:Input; id?:number; members?:Member[]; error?:string; sequence?:number;
}
class Peer {
  socket:socket.TCPSocketConnection; decoder:FrameDecoder=new FrameDecoder(); id:number=0;
  seen:number=Date.now(); connected:number=Date.now(); count:number=0; window:number=Date.now(); pending:boolean=false; rejecting:boolean=false;
  constructor(connection:socket.TCPSocketConnection){this.socket=connection;}
}
export interface FoundRoom { name:string; address:string; port:number }
export class LanRoom {
  members:Member[]=[]; myId:number=0; code:string=''; session:string=''; isHost:boolean=false;
  onChange:()=>void=()=>{}; onError:(message:string)=>void=()=>{};
  private room:Room|null=null; private server:socket.TCPSocketServer|null=null; private client:socket.TCPSocket|null=null;
  private peers:Peer[]=[]; private ticker:number=-1; private pulse:number=0;private seq:number=0;private lastSnapshot:number=-1;
  private clientSeen:number=0;private decoder:FrameDecoder=new FrameDecoder();private closing:boolean=false;
  private completeJoin:((error?:Error)=>void)|null=null;
  private inputPending:boolean=false;
  private generation:number=0;
  private teardown:Promise<void>=Promise.resolve();
  private service:mdns.LocalServiceInfo|null=null;private discovery:mdns.DiscoveryService|null=null;private context:common.UIAbilityContext|null=null;
  private dx:number=0;private dy:number=0;
  async host(context:common.UIAbilityContext,nickname:string,look:Appearance):Promise<void>{
    const reset=this.close();const generation=this.generation;await reset;
    if(generation!==this.generation)throw new Error('已取消开启小屋');
    this.context=context;this.closing=false;this.isHost=true;this.session=util.generateRandomUUID(true);
    this.code=String(100000+Math.floor(Math.random()*900000));this.room=new Room(this.code,this.session);
    this.myId=this.room.join(ROOM_VERSION,this.code,nickname,look,Date.now()).id;
    this.server=socket.constructTCPSocketServerInstance();this.server.on('connect',(connection:socket.TCPSocketConnection)=>this.accept(connection));
    try{await this.server.listen({address:'0.0.0.0',port:43821,family:1});}
    catch(error){if(generation===this.generation)await this.close();throw new Error('无法创建房间，请确认网络连接并重试');}
    if(generation!==this.generation)throw new Error('已取消开启小屋');
    this.startTicker();this.members=this.room.members;this.onChange();
    mdns.addLocalService(context,{serviceType:'_banri._tcp',serviceName:`团团的小屋-${this.session.slice(0,5)}`,port:43821})
      .then(async (service:mdns.LocalServiceInfo)=>{
        if(generation===this.generation)this.service=service;
        else await mdns.removeLocalService(context,service);
      }).catch(()=>{if(generation===this.generation)this.onError('自动发现不可用，朋友仍可使用本机局域网 IP 加入');});
  }
  private accept(connection:socket.TCPSocketConnection):void{
    if(this.closing||this.peers.length>=10){connection.close().catch(()=>{});return;}
    const peer=new Peer(connection);this.peers.push(peer);
    connection.on('message',(info:socket.SocketMessageInfo)=>{
      if(this.closing||peer.rejecting||!this.peers.includes(peer))return;
      try{for(const text of peer.decoder.push(new Uint8Array(info.message))){
        if(Date.now()-peer.window>1000){peer.window=Date.now();peer.count=0;}if(++peer.count>30)throw new Error('发送过于频繁');
        const message=JSON.parse(text) as Wire;this.handle(peer,message);
      }}catch(error){
        peer.rejecting=true;
        const reply:Wire={type:'error',version:ROOM_VERSION,error:(error as Error).message};
        peer.socket.send({data:encodeFrame(JSON.stringify(reply)).buffer as ArrayBuffer})
          .catch(()=>{}).finally(()=>this.drop(peer));
      }
    });connection.on('close',()=>this.drop(peer));connection.on('error',()=>this.drop(peer));
  }
  private handle(peer:Peer,m:Wire):void{
    if(!this.room)return;if(m.version!==ROOM_VERSION)throw new Error('请使用相同版本的伴日·团团');peer.seen=Date.now();
    if(!peer.id){
      if(m.type!=='join'||typeof m.code!=='string'||typeof m.nickname!=='string'||!m.look)throw new Error('请先加入房间');
      peer.id=this.room.join(m.version,m.code,m.nickname,m.look,Date.now()).id;
      this.sendPeer(peer,{type:'accepted',version:ROOM_VERSION,id:peer.id,session:this.session});return;
    }
    if(m.session!==this.session)throw new Error('房间会话已失效');
    if(m.type==='input'&&m.input)this.room.input(peer.id,m.input,Date.now());
    if(m.type==='leave')this.drop(peer);
  }
  private sendPeer(peer:Peer,message:Wire):void{
    if(message.type==='snapshot'&&peer.pending)return;
    peer.pending=true;peer.socket.send({data:encodeFrame(JSON.stringify(message)).buffer as ArrayBuffer})
      .catch(()=>this.drop(peer)).finally(()=>{peer.pending=false;});
  }
  private broadcast(message:Wire):void{for(const peer of this.peers)if(peer.id&&!peer.rejecting)this.sendPeer(peer,message);}
  private drop(peer:Peer):void{if(!this.peers.includes(peer))return;this.peers=this.peers.filter(p=>p!==peer);if(peer.id)this.room?.leave(peer.id);peer.socket.close().catch(()=>{});}
  async join(address:string,port:number,code:string,nickname:string,look:Appearance):Promise<void>{
    if(!/^(\d{1,3}\.){3}\d{1,3}$/.test(address)||address.split('.').some(p=>Number(p)>255))throw new Error('请输入房主的 IPv4 地址');
    if(!/^\d{6}$/.test(code))throw new Error('请输入 6 位加入码');
    const reset=this.close();const generation=this.generation;await reset;
    if(generation!==this.generation)throw new Error('已取消加入小屋');
    this.closing=false;this.code=code;
    const client=socket.constructTCPSocketInstance();this.client=client;this.decoder=new FrameDecoder();this.lastSnapshot=-1;
    client.on('message',(info:socket.SocketMessageInfo)=>{
      if(this.client!==client||this.closing)return;
      try{for(const text of this.decoder.push(new Uint8Array(info.message))){const m=JSON.parse(text) as Wire;
        if(m.version!==ROOM_VERSION){this.clientFailed(client,'小屋版本不匹配，请双方更新');return;}
        if(m.type==='error'){const reason=m.error||'房间请求失败';if(this.completeJoin){this.completeJoin(new Error(reason));return;}this.onError(reason);continue;}
        if(m.type==='accepted'&&m.session&&m.id&&this.completeJoin){this.session=m.session;this.myId=m.id;this.completeJoin();}
        else if(!this.myId||m.session!==this.session)continue;
        if(m.type==='snapshot'&&m.members&&m.sequence!==undefined&&m.sequence>this.lastSnapshot){this.lastSnapshot=m.sequence;this.members=m.members;if(!this.members.some(p=>p.id===this.myId)){this.close();this.onError('你已离开房间');return;}}
        if(m.type==='closed'){this.close();this.onError('房主已关闭小屋');return;}
        this.clientSeen=Date.now();this.onChange();
      }}catch(error){this.clientFailed(client,'收到无效消息，已断开连接');}
    });
    client.on('close',()=>this.clientFailed(client,'房间连接已断开'));
    client.on('error',()=>this.clientFailed(client,'网络连接异常'));
    try{
      try{await client.connect({address:{address,port,family:1},timeout:5000});}
      catch(error){throw new Error('无法连接房主，请检查热点和地址');}
      if(this.client!==client||this.closing)throw new Error('已取消加入小屋');
      await new Promise<void>((resolve,reject)=>{
        const timeout=setTimeout(()=>this.completeJoin?.(new Error('房主未确认加入，请检查地址和加入码')),5000);
        this.completeJoin=(error?:Error):void=>{clearTimeout(timeout);this.completeJoin=null;if(error)reject(error);else resolve();};
        this.sendClient({type:'join',version:ROOM_VERSION,code,nickname,look}).catch(()=>{
          if(this.client===client)this.completeJoin?.(new Error('无法发送加入请求'));
        });
      });
      if(this.client!==client||this.closing)throw new Error('小屋连接已关闭');
      this.clientSeen=Date.now();this.startTicker();
    }catch(error){if(this.client===client)await this.close();throw error as Error;}
  }
  private clientFailed(client:socket.TCPSocket,reason:string):void{
    if(this.client!==client||this.closing)return;
    if(this.completeJoin){this.completeJoin(new Error(reason));return;}
    if(this.myId){this.onError(reason);this.close();}
  }
  private async sendClient(message:Wire):Promise<void>{if(this.client)await this.client.send({data:encodeFrame(JSON.stringify(message)).buffer as ArrayBuffer});}
  move(x:number,y:number):void{this.dx=x;this.dy=y;}
  private sendInput():void{
    if(this.closing)return;
    const input:Input={sequence:++this.seq,x:this.dx,y:this.dy};
    if(this.room){this.room.input(this.myId,input,Date.now());return;}
    const client=this.client;
    if(!client||!this.myId||this.inputPending)return;
    this.inputPending=true;
    this.sendClient({type:'input',version:ROOM_VERSION,session:this.session,input})
      .catch(()=>this.clientFailed(client,'无法同步小屋移动'))
      .finally(()=>{if(this.client===client)this.inputPending=false;});
  }
  kick(id:number):void{if(!this.isHost||id===this.myId)return;const peer=this.peers.find(p=>p.id===id);if(peer)this.drop(peer);}
  private startTicker():void{
    this.ticker=setInterval(()=>{
      if(this.room){this.room.tick(.05,Date.now());this.members=this.room.members;for(const peer of [...this.peers])if(Date.now()-peer.seen>5000||(!peer.id&&Date.now()-peer.connected>3000))this.drop(peer);}
      else if(Date.now()-this.clientSeen>5000){this.onError('与房主的连接超时');this.close();return;}
      if(++this.pulse%2===0){this.sendInput();if(this.room)this.broadcast({type:'snapshot',version:ROOM_VERSION,session:this.session,sequence:this.room.sequence,members:this.members});this.onChange();}
    },50);
  }
  discover(context:common.UIAbilityContext,callback:(room:FoundRoom)=>void):void{
    this.stopDiscovery();this.discovery=mdns.createDiscoveryService(context,'_banri._tcp');
    this.discovery.on('serviceFound',(info:mdns.LocalServiceInfo)=>{mdns.resolveLocalService(context,info).then((found:mdns.LocalServiceInfo)=>{
      const port=found.port;
      if(found.host&&port!==undefined&&Number.isInteger(port)&&port>0&&port<=65535){
        callback({name:found.serviceName,address:found.host.address,port});
      }
    }).catch(()=>{});});
    this.discovery.startSearchingMDNS();
  }
  stopDiscovery():void{if(this.discovery){try{this.discovery.stopSearchingMDNS();this.discovery.off('serviceFound');}catch(error){}this.discovery=null;}}
  close():Promise<void>{
    this.generation++;
    if(this.closing)return this.teardown;
    this.closing=true;this.completeJoin?.(new Error('已取消加入小屋'));this.inputPending=false;
    this.dx=0;this.dy=0;this.stopDiscovery();if(this.ticker>=0)clearInterval(this.ticker);this.ticker=-1;
    this.teardown=this.finishClose();
    return this.teardown;
  }
  private async finishClose():Promise<void>{
    if(this.isHost)this.broadcast({type:'closed',version:ROOM_VERSION,session:this.session});
    if(this.client){const client=this.client;this.client=null;try{await client.close();}catch(error){}}
    for(const peer of [...this.peers])this.drop(peer);if(this.server){try{await this.server.close();}catch(error){}this.server=null;}
    if(this.context&&this.service){try{await mdns.removeLocalService(this.context,this.service);}catch(error){}this.service=null;}
    this.room=null;this.members=[];this.myId=0;this.session='';this.isHost=false;this.onChange();
  }
}
