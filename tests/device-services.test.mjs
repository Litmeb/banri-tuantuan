import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import * as companion from '../preview/domain/Companion.js';
import * as motion from '../preview/domain/Motion.js';

// Run the platform adapters with test doubles, never the device or its permissions.
function adapter(name, kits) {
  const file=new URL(`../harmony/entry/src/main/ets/platform/${name}.ets`,import.meta.url);
  const source=readFileSync(file,'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
  const exports={};
  const dependencies={'../domain/Companion':companion,'../domain/Motion':motion,'@kit.StoreKit':{privacyManager:{}},...kits};
  if(name==='Listening'||name==='MotionCamera')dependencies['./MediaPermission']=adapter('MediaPermission',kits);
  new Function('exports','require',js.outputText)(exports,id=>{
    assert.ok(id in dependencies,`Unexpected dependency ${id}`);
    return dependencies[id];
  });
  return exports;
}
function permission(value){
  return {abilityAccessCtrl:{createAtManager:()=>({requestPermissionsFromUser:async()=>({authResults:[value]})})}};
}
function speech(value,createEngine){
  return adapter('Listening',{
    '@kit.AbilityKit':permission(value),'@kit.CoreSpeechKit':{speechRecognizer:{createEngine}},'@kit.NaturalLanguageKit':{}
  }).Listening;
}
test('a denied microphone never starts the engine or returns a command',async()=>{
  let opened=false;
  const Listening=speech(-1,()=>{opened=true;});
  const calls=[];
  await new Listening().start({},()=>{},(...args)=>calls.push(args));
  assert.equal(opened,false);
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],'');
  assert.match(calls[0][1],/未授权/);
});
test('offline recognition ignores partial and stale results, dispatches one final phrase, releases engine',async()=>{
  const events=[];
  const Listening=speech(0,async options=>{
    assert.equal(options.online,1);
    const event={shutdown:0,cancel:0};
    events.push(event);
    return {setListener:listener=>event.listener=listener,startListening:params=>event.params=params,
      isBusy:()=>true,cancel:()=>event.cancel++,shutdown:()=>event.shutdown++};
  });
  const results=[];
  const voice=new Listening();
  const start=()=>voice.start({},()=>{},text=>results.push(text));
  await start();
  const first=events[0];
  first.listener.onResult(first.params.sessionId,{result:'吃饭啦',isLast:false,isFinal:false});
  voice.cancel();
  await start();
  first.listener.onResult(first.params.sessionId,{result:'晚安',isLast:true,isFinal:true});
  assert.deepEqual(results,[]);
  const {params,listener}=events[1];
  assert.equal(params.extraParams.recognitionMode,0);
  listener.onResult(params.sessionId,{result:'摸摸头',isFinal:true,isLast:true});
  listener.onComplete(params.sessionId,'');
  assert.deepEqual(results,['摸摸头']);
  assert.deepEqual(events.map(e=>e.shutdown),[1,1]);
});
test('cancel while the voice engine is loading never opens the microphone',async()=>{
  let ready;
  const pending=new Promise(resolve=>{ready=resolve});
  const Listening=speech(0,()=>pending);
  const voice=new Listening();
  let released=false;
  const started=voice.start({},()=>{},()=>assert.fail('unexpected result'));
  await new Promise(resolve=>setImmediate(resolve));
  voice.cancel();
  ready({shutdown(){released=true;}});
  await started;
  assert.ok(released);
});
test('OCR errors release the file, image source, pixel map and engine',async()=>{
  const released=[];
  const pixelMap={release:async()=>released.push('map')};
  const source={getImageInfo:async()=>({size:{width:1080,height:2400}}),
    createPixelMap:async options=>{assert.equal(options.desiredSize.height,1920);return pixelMap;},
    release:async()=>released.push('source')};
  const {readShot}=adapter('Photos',{
    '@kit.MediaLibraryKit':{},'@kit.ArkTS':{},
    '@kit.CoreFileKit':{fileIo:{open:async()=>({fd:2}),OpenMode:{READ_ONLY:0},close:async()=>released.push('file')}},
    '@kit.ImageKit':{image:{createImageSource:()=>source,PixelMapFormat:{RGBA_8888:3}}},
    '@kit.CoreVisionKit':{textRecognition:{init:async()=>true,recognizeText:async()=>{throw Error('no model');},
      release:async()=>released.push('ocr')}}
  });
  await assert.rejects(readShot('selected-photo'),/no model/);
  assert.deepEqual(released,['source','file','ocr','map']);
});
test('camera stop during detector startup destroys it without opening the camera',async()=>{
  let resolve,opened=false,destroyed=false;
  const pending=new Promise(done=>{resolve=done});
  const {MotionCamera}=adapter('MotionCamera',{
    '@kit.AbilityKit':permission(0),'@kit.ArkUI':{},'@kit.ImageKit':{},
    '@kit.CameraKit':{camera:{getCameraManager:()=>{opened=true;}}},
    '@kit.CoreVisionKit':{skeletonDetection:{SkeletonDetector:{create:()=>pending}}}
  });
  const camera=new MotionCamera();
  camera.start({},()=>assert.fail('unexpected frame'),()=>assert.fail('unexpected error'));
  await new Promise(done=>setImmediate(done));
  const ended=camera.stop();
  resolve({destroy:async()=>{destroyed=true;}});
  await ended;
  assert.ok(destroyed);
  assert.equal(opened,false);
});
test('the NLP adapter requests only time and place, and releases the engine',async()=>{
  let released=false;
  const timestamp=new Date(2039,11,1,15).getTime();
  const {understand}=adapter('Listening',{
    '@kit.AbilityKit':{},'@kit.CoreSpeechKit':{},
    '@kit.NaturalLanguageKit':{EntityType:{DATETIME:'datetime',LOCATION:'location'},textProcessing:{
      init:async()=>true,
      getEntity:async(text,opts)=>{
        assert.deepEqual(opts.entityTypes,['datetime','location']);
        return [{type:'datetime',charOffset:0,text:'2039年12月1日15点',jsonObject:JSON.stringify({
          time:[{startTimestamp:timestamp,start:'2039-12-01T15:00:00'}]})},
          {type:'location',text:'图书馆'}];
      },release:async()=>{released=true;}
    }}
  });
  const plan=await understand('2039年12月1日15点去图书馆');
  assert.equal(plan.deadline,timestamp);
  assert.equal(plan.title,'去图书馆');
  assert.equal(plan.location,'图书馆');
  assert.ok(released);
});
test('cloud restriction 3/4 requires full privacy consent, then a separate live grant exactly once',async()=>{
  for(const scenario of ['agree','decline','cancel','unavailable','stillRestricted','grantDenied','error']){
    const calls=[];
    let active=true;
    const privacyManager={AppPrivacyType:{PRIVACY_AGREEMENT:1},AppPrivacyResultType:{FULL_MODE_AGREED:1}};
    if(scenario!=='unavailable')privacyManager.requestAppPrivacyConsent=async()=>{
      calls.push('privacy');
      if(scenario==='cancel')active=false;
      if(scenario==='error')throw {code:1006700003};
      return {results:[{type:1,result:scenario==='decline'?0:1},{type:2,result:1}]};
    };
    const manager={requestPermissionsFromUser:async(ctx,permissions)=>{
      assert.deepEqual(permissions,['ohos.permission.CAMERA']);
      calls.push('camera');
      if(calls.length===1||scenario==='stillRestricted')return {authResults:[3],errorReasons:[4],dialogShownResults:[false]};
      return {authResults:[scenario==='grantDenied'?-1:0],dialogShownResults:[true]};
    }};
    const {mediaPermission}=adapter('MediaPermission',{'@kit.AbilityKit':{abilityAccessCtrl:{createAtManager:()=>manager}},
      '@kit.StoreKit':{privacyManager}});
    const answer=await mediaPermission({},'ohos.permission.CAMERA',()=>active);
    assert.equal(answer==='',scenario==='agree',scenario);
    assert.deepEqual(calls,scenario==='unavailable'?['camera']:['agree','grantDenied','stillRestricted'].includes(scenario)?
      ['camera','privacy','camera']:['camera','privacy'],scenario);
  }
});
test('permission recovery distinguishes refusal, restriction, invalid requests and a missing dialog',async()=>{
  let prompts=0;
  const data={authResults:[-1],dialogShownResults:[true]};
  let state=-1;
  const manager={requestPermissionsFromUser:async()=>data,getSelfPermissionStatus:()=>state,
    requestPermissionOnSetting:async()=>{prompts++;return [0];}};
  const {mediaPermission}=adapter('MediaPermission',{'@kit.AbilityKit':{abilityAccessCtrl:{createAtManager:()=>manager}}});
  const run=(active=true)=>mediaPermission({},'ohos.permission.CAMERA',()=>active);
  assert.match(await run(),/相机未授权/);
  data.dialogShownResults=[false];
  assert.match(await run(false),/未授权/);
  state=3;
  assert.match(await run(),/限制/);
  data.authResults=[2];data.errorReasons=[2];
  assert.match(await run(),/无效/);
  assert.equal(prompts,0);
  state=-1;data.authResults=[-1];data.errorReasons=[0];
  assert.equal(await run(),'');
  assert.equal(prompts,1);
});
test('sticker uses soft segmentation mask, trims blank pixels and releases resources even on service failure',async()=>{
  const released=[];
  const size={width:514,height:2};
  const source={getImageInfo:async()=>({size}),createPixelMap:async()=>({getImageInfo:async()=>({size,alphaType:1}),
    readPixelsToBuffer:async buffer=>new Uint8Array(buffer).fill(255),release:async()=>released.push('original')}),
    release:async()=>released.push('source')};
  const output={scale:async ratio=>assert.equal(ratio,.5),release:async()=>released.push('copy')};
  const mask=new Int32Array(1028);
  mask[1]=128;mask[512]=255;
  const framed={release:async()=>released.push('frame')};
  let retry=false,attempts=0;
  let fail=false;
  const {cutSticker}=adapter('Photos',{
    '@kit.MediaLibraryKit':{},'@kit.ArkTS':{util:{Base64Helper:class{async encodeToString(){return 'test';}}}},
    '@kit.CoreFileKit':{fileIo:{open:async()=>({fd:2}),OpenMode:{READ_ONLY:0},close:async()=>released.push('file')}},
    '@kit.ImageKit':{image:{createImageSource:()=>source,PixelMapFormat:{RGBA_8888:3},AlphaType:{OPAQUE:1,PREMUL:2,UNPREMUL:3},
      createPixelMap:async(buffer,options)=>{
        if(options.size.width===900){
          assert.deepEqual(options.size,{width:900,height:4});
          assert.deepEqual([...new Uint8Array(buffer).slice(0,4)],[88,113,111,255]);
          return framed;
        }
        assert.deepEqual(options.size,{width:512,height:1});
        assert.deepEqual([...new Uint8Array(buffer).slice(0,8)],[128,128,128,128,0,0,0,0]);
        return output;
      },
      createImagePacker:()=>({packToData:async(map,options)=>{
        assert.equal(map,output);assert.equal(options.format,'image/png');return new ArrayBuffer(1);
      },release:async()=>released.push('packer')})}},
    '@kit.CoreVisionKit':{subjectSegmentation:{init:async()=>true,doSegmentation:async(data,opts)=>{
      if(retry){
        attempts++;
        if(data.pixelMap!==framed||fail)throw {code:1011000001};
        const padded=new Int32Array(3600);
        padded[0]=255;
        padded.set(mask.slice(0,514),900+193);
        return {subjectCount:1,fullSubject:{mattingList:padded}};
      }
      if(fail)throw {code:1011000002};
      assert.equal(opts.enableSubjectForegroundImage,false);
      return {subjectCount:1,fullSubject:{mattingList:mask}};
    },release:async()=>released.push('model')}}
  });
  assert.equal(await cutSticker('selected-photo'),'data:image/png;base64,test');
  assert.deepEqual(released,['source','file','packer','copy','model','original']);
  released.length=0;fail=true;
  await assert.rejects(cutSticker('selected-photo'),/主体分割失败（1011000002）/);
  assert.deepEqual(released,['source','file','model','original']);
  released.length=0;retry=true;fail=false;
  assert.equal(await cutSticker('selected-photo'),'data:image/png;base64,test');
  assert.equal(attempts,2);
  assert.deepEqual(released,['source','file','frame','packer','copy','model','original']);
  released.length=0;attempts=0;fail=true;
  await assert.rejects(cutSticker('selected-photo'),/主体分割失败（1011000001）/);
  assert.equal(attempts,2);
  assert.deepEqual(released,['source','file','frame','model','original']);
});
