import {ImageManipulator,SaveFormat} from 'expo-image-manipulator';
import * as FS from 'expo-file-system/legacy';
import {normalizePhotoEdit,pixelCrop} from './photoEdits';
export async function removeRenderedPhoto(uri){
 if(uri&&FS.cacheDirectory&&uri.startsWith(FS.cacheDirectory))await FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});
}
// Start from the untouched image each time. Render physically rotated/cropped
// pixels, then resize for preview/PDF. Markup is separately rendered on top.
export async function renderPhoto(uri,raw,{full=false,maxEdge=1250,base64=false}={}){
 if(!uri||!uri.startsWith('file://'))throw Error('Bilddatei konnte nicht lokal geöffnet werden.');
 const edit=normalizePhotoEdit(raw);
 const ctx=ImageManipulator.manipulate(uri);
 if(edit.rotation)ctx.rotate(edit.rotation);
 let image=await ctx.renderAsync();
 if(!full){
  const crop=pixelCrop(edit,image.width,image.height);
  if(crop.originX||crop.originY||crop.width!==image.width||crop.height!==image.height){
   ctx.crop(crop);image=await ctx.renderAsync();
  }
 }
 if(Math.max(image.width,image.height)>maxEdge){
  ctx.resize(image.width>=image.height?{width:maxEdge}:{height:maxEdge});
  image=await ctx.renderAsync();
 }
 const result=await image.saveAsync({format:SaveFormat.JPEG,compress:.78,base64});
 return {...result,width:image.width,height:image.height};
}
