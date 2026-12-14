'use strict';
// Both street and emergency sprite tests read the original RGBA frames.
const fs=require('node:fs'),path=require('node:path');
const zlib=require('node:zlib'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..','..');
const png=fs.readFileSync(path.join(root,'binlink-streets.png'));
const width=png.readUInt32BE(16),height=png.readUInt32BE(20),stride=width*4;
assert.deepEqual([width,height,png[24],png[25],png[28]],[8*224,12*144,8,6,0]);
const chunks=[];
for(let p=8;p<png.length;){
  const size=png.readUInt32BE(p);
  if(png.toString('ascii',p+4,p+8)==='IDAT')chunks.push(png.subarray(p+8,p+8+size));
  p+=size+12;
}
const data=zlib.inflateSync(Buffer.concat(chunks)),pixels=Buffer.alloc(stride*height);
for(let y=0;y<height;y++){
  const filter=data[y*(stride+1)];
  assert(filter<=4);
  for(let i=0;i<stride;i++){
    const j=y*stride+i,a=i>=4?pixels[j-4]:0,b=y?pixels[j-stride]:0,c=y&&i>=4?pixels[j-stride-4]:0;
    const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c);
    const paeth=pa<=pb&&pa<=pc?a:pb<=pc?b:c;
    pixels[j]=data[j+y+1]+(filter===0?0:filter===1?a:filter===2?b:filter===3?(a+b)>>1:paeth);
  }
}
const streetArt={naturalWidth:width};
function crop(x,y,w,h){
  const d=Buffer.alloc(w*h*4);
  for(let r=0;r<h;r++)pixels.copy(d,r*w*4,(r+y)*stride+x*4,(r+y)*stride+(x+w)*4);
  return d;
}
module.exports={crop,streetArt};
