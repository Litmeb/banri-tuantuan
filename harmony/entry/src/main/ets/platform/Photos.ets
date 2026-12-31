import { photoAccessHelper } from '@kit.MediaLibraryKit';
import { fileIo as fs } from '@kit.CoreFileKit';
import { image } from '@kit.ImageKit';
import { util } from '@kit.ArkTS';
import { textRecognition, subjectSegmentation } from '@kit.CoreVisionKit';
import type { BusinessError } from '@kit.BasicServicesKit';

export async function selectPhoto():Promise<string> {
  const result=await new photoAccessHelper.PhotoViewPicker().select({
    MIMEType:photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE,maxSelectNumber:1
  });
  return result.photoUris[0]||'';
}

async function decode(uri:string,limit:number):Promise<image.PixelMap> {
  const file=await fs.open(uri,fs.OpenMode.READ_ONLY);
  try{
    const source=image.createImageSource(file.fd);
    try{
      const size=(await source.getImageInfo(0)).size;
      const ratio=Math.min(1,limit/Math.max(size.width,size.height));
      return await source.createPixelMap({desiredPixelFormat:image.PixelMapFormat.RGBA_8888,
        desiredSize:{width:Math.max(1,Math.round(size.width*ratio)),height:Math.max(1,Math.round(size.height*ratio))}});
    }finally{await source.release();}
  }finally{await fs.close(file);}
}

export async function readShot(uri:string):Promise<string> {
  const pixelMap=await decode(uri,1920);
  try{
    if(!await textRecognition.init())throw new Error();
    try{
      const result=await textRecognition.recognizeText({pixelMap});
      const lines:string[]=[];
      for(const block of result.blocks)for(const line of block.lines)lines.push(line.value);
      return (lines.join('\n')||result.value).trim();
    }finally{await textRecognition.release().catch(()=>{});}
  }finally{await pixelMap.release();}
}

async function transparentPng(original:image.PixelMap,mask:Int32Array):Promise<string> {
  const info=await original.getImageInfo();
  const w=info.size.width,h=info.size.height;
  if(!mask||mask.length!==w*h)throw new Error('蒙版尺寸不符');
  let left=w,right=-1,top=h,bottom=-1;
  for(let i=0;i<mask.length;i++){
    if(mask[i]<8)continue;
    const x=i%w,y=Math.floor(i/w);
    left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom);
  }
  if(right<left)return '';
  const width=right-left+1,height=bottom-top+1;
  const rgba=new Uint8Array(w*h*4);
  await original.readPixelsToBuffer(rgba.buffer);
  const output=new Uint8Array(width*height*4);
  // Use the model's soft matte, retaining any transparency already in the source.
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(top+y)*w+left+x,j=(y*width+x)*4;
    const a=info.alphaType===image.AlphaType.OPAQUE?255:rgba[i*4+3];
    const factor=mask[i]/255*(info.alphaType===image.AlphaType.UNPREMUL?a/255:1);
    for(let c=0;c<3;c++)output[j+c]=Math.round(rgba[i*4+c]*factor);
    output[j+3]=Math.round(a*mask[i]/255);
  }
  const map=await image.createPixelMap(output.buffer,{size:{width,height},editable:true,alphaType:image.AlphaType.PREMUL,
    srcPixelFormat:image.PixelMapFormat.RGBA_8888,pixelFormat:image.PixelMapFormat.RGBA_8888});
  try{
    const scale=Math.min(1,256/Math.max(width,height));
    if(scale<1)await map.scale(scale,scale);
    return await encodeSticker(map);
  }finally{await map.release();}
}

async function encodeSticker(map:image.PixelMap):Promise<string> {
  const packer=image.createImagePacker();
  try{
    const bytes=await packer.packToData(map,{format:'image/png',quality:100});
    return 'data:image/png;base64,'+await new util.Base64Helper().encodeToString(new Uint8Array(bytes));
  }finally{
    await packer.release();
  }
}

async function segment(pixelMap:image.PixelMap):Promise<Int32Array|undefined> {
  const result=await subjectSegmentation.doSegmentation({pixelMap},{maxCount:1,enableSubjectForegroundImage:false});
  return result.subjectCount?result.fullSubject.mattingList:undefined;
}

async function stickerMask(original:image.PixelMap):Promise<Int32Array|undefined> {
  try{return await segment(original);}
  catch(error){
    if((error as BusinessError).code!==1011000001)throw error as Error;
  }
  // One retry with extra context for edge-to-edge subjects. Keep the original for PNG output.
  const info=await original.getImageInfo();
  const w=info.size.width,h=info.size.height;
  const dx=Math.ceil(w*3/8),dy=Math.ceil(h*3/8);
  const width=w+2*dx,height=h+2*dy;
  const pixels=new Uint8Array(w*h*4);
  await original.readPixelsToBuffer(pixels.buffer);
  const canvas=new Uint8Array(width*height*4);
  const bg=[88,113,111];
  for(let i=0;i<canvas.length;i+=4){
    canvas[i]=bg[0];canvas[i+1]=bg[1];canvas[i+2]=bg[2];canvas[i+3]=255;
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4,j=((y+dy)*width+x+dx)*4;
    const a=info.alphaType===image.AlphaType.OPAQUE?1:pixels[i+3]/255;
    const scale=info.alphaType===image.AlphaType.UNPREMUL?a:1;
    for(let c=0;c<3;c++)canvas[j+c]=Math.min(255,Math.round(pixels[i+c]*scale+bg[c]*(1-a)));
  }
  const framed=await image.createPixelMap(canvas.buffer,{size:{width,height},alphaType:image.AlphaType.OPAQUE,
    srcPixelFormat:image.PixelMapFormat.RGBA_8888,pixelFormat:image.PixelMapFormat.RGBA_8888});
  try{
    const mask=await segment(framed);
    if(!mask)return undefined;
    if(mask.length!==width*height)throw new Error('蒙版尺寸不符');
    const cropped=new Int32Array(w*h);
    for(let y=0;y<h;y++){
      const start=(y+dy)*width+dx;
      cropped.set(mask.subarray(start,start+w),y*w);
    }
    return cropped;
  }finally{await framed.release();}
}

export async function cutSticker(uri:string):Promise<string> {
  let stage='图片解码';
  try{
    const pixelMap=await decode(uri,1024);
    try{
      stage='主体分割初始化';
      if(!await subjectSegmentation.init())throw new Error();
      try{
        stage='主体分割';
        const mask=await stickerMask(pixelMap);
        if(!mask)return '';
        stage='透明贴纸生成';
        return await transparentPng(pixelMap,mask);
      }finally{await subjectSegmentation.release().catch(()=>{});}
    }finally{await pixelMap.release();}
  }catch(error){
    const code=(error as BusinessError).code;
    throw new Error(`${stage}失败${code?`（${code}）`:''}，请换图或稍后重试`);
  }
}
