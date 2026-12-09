'use strict';
(()=>{
 const maxBytes=18*1024*1024,maxPixels=40000000,maxEdge=12000;
 const ok=(width,height)=>Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&width<=maxEdge&&height<=maxEdge&&width*height<=maxPixels;
 function dimensions(buffer){
  const b=new Uint8Array(buffer);
  const d=new DataView(buffer);
  const ascii=(i,n)=>String.fromCharCode(...b.subarray(i,i+n));
  if(b.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)&&ascii(12,4)==='IHDR')return [d.getUint32(16),d.getUint32(20)];
  if(b.length>=30&&ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'){
   if(ascii(12,4)==='VP8X')return [1+b[24]+(b[25]<<8)+(b[26]<<16),1+b[27]+(b[28]<<8)+(b[29]<<16)];
   if(ascii(12,4)==='VP8L'&&b[20]===47){const p=d.getUint32(21,true);return [1+(p&16383),1+((p>>>14)&16383)]}
   if(ascii(12,4)==='VP8 '&&b[23]===157&&b[24]===1&&b[25]===42)return [d.getUint16(26,true)&16383,d.getUint16(28,true)&16383];
  }
  if(b.length>=4&&b[0]===255&&b[1]===216){
   let i=2;
   while(i+3<b.length&&b[i]===255){
    while(b[i]===255)i++;
    const code=b[i++];
    if(code===218||code===217||i+1>=b.length)break;
    const length=d.getUint16(i);
    if(length<2||i+length>b.length)break;
    if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(code)&&length>=8)return [d.getUint16(i+5),d.getUint16(i+3)];
    i+=length;
   }
  }
  return null;
 }
 async function check(file){
  if(file.size>maxBytes)return 'Choose a photo smaller than 18 MB.';
  const size=dimensions(await file.slice(0,1048576).arrayBuffer());
  if(!size)return 'Choose a readable JPG, PNG, or WebP photo. If needed, save a screenshot of the receipt first.';
  if(!ok(...size))return 'This photo is too large to scan safely. Crop it to the receipt or save a smaller image.';
  return '';
 }
 window.billfoldPhotoCheck={check,ok,dimensions};
})();
