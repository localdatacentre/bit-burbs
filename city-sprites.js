/* Shared live-game animation atlases. Decode once; cache small frames, never fetch on taps. */
window.CitySprites=(()=>{
 const bounds={"cat": [[29, 54, 138, 114], [211, 54, 133, 114], [391, 52, 131, 116], [571, 50, 129, 118], [753, 52, 124, 117], [932, 53, 126, 116], [1110, 50, 127, 119], [1288, 53, 132, 116], [29, 234, 139, 114], [211, 235, 134, 114], [391, 233, 132, 115], [572, 231, 129, 119], [753, 234, 124, 117], [932, 234, 126, 117], [1110, 231, 127, 120], [1288, 233, 131, 118], [29, 416, 139, 115], [211, 417, 136, 115], [392, 416, 132, 115], [572, 413, 128, 119], [753, 416, 126, 117], [932, 417, 127, 115], [1110, 413, 128, 120], [1288, 417, 133, 116], [29, 590, 136, 115], [211, 592, 136, 113], [391, 591, 131, 115], [572, 589, 129, 117], [753, 591, 125, 117], [931, 592, 128, 116], [1110, 587, 127, 122], [1288, 594, 133, 115], [29, 758, 140, 115], [211, 761, 136, 114], [391, 758, 132, 116], [572, 756, 129, 119], [753, 758, 127, 118], [932, 760, 128, 116], [1110, 755, 127, 122], [1287, 761, 134, 118], [28, 933, 141, 115], [210, 936, 137, 116], [391, 934, 132, 114], [571, 932, 130, 117], [753, 934, 124, 118], [931, 935, 128, 117], [1109, 931, 129, 121], [1287, 935, 134, 117]], "wildlife": [[20, 81, 183, 125], [233, 91, 177, 115], [444, 62, 168, 144], [643, 84, 182, 122], [849, 91, 188, 115], [1068, 69, 181, 137], [23, 268, 176, 145], [230, 280, 176, 133], [445, 260, 164, 153], [637, 315, 199, 98], [850, 324, 193, 89], [1060, 305, 193, 108], [15, 474, 191, 147], [229, 484, 181, 137], [433, 469, 186, 151], [645, 485, 180, 136], [849, 495, 183, 126], [1076, 472, 171, 149], [13, 679, 184, 144], [223, 690, 180, 133], [439, 670, 175, 150], [656, 663, 160, 162], [863, 668, 176, 157], [1063, 649, 188, 175], [23, 883, 179, 134], [231, 891, 178, 127], [430, 869, 184, 149], [663, 912, 147, 110], [875, 923, 150, 99], [1076, 886, 156, 131], [0, 1116, 207, 96], [211, 1128, 203, 85], [431, 1095, 191, 116], [649, 1062, 175, 157], [856, 1082, 177, 137], [1070, 1053, 165, 168]], "item": [[51, 82, 210, 182], [358, 73, 178, 198], [610, 73, 260, 195], [947, 54, 176, 222], [1207, 61, 237, 216], [1513, 63, 213, 211], [48, 350, 224, 206], [341, 338, 199, 223], [601, 365, 269, 179], [913, 319, 232, 247], [1199, 319, 220, 251], [1508, 342, 217, 215], [42, 627, 230, 232], [327, 652, 244, 185], [612, 615, 247, 237], [924, 609, 218, 250], [1253, 610, 130, 250], [1480, 615, 263, 245]], "kangaroo": [[71, 139, 422, 435], [574, 208, 477, 366], [1117, 106, 452, 372], [1643, 202, 477, 372]], "streetFind": [[9, 3, 46, 57], [67, 10, 57, 50], [135, 3, 49, 57], [195, 14, 57, 46], [5, 67, 53, 57], [67, 74, 57, 50], [142, 67, 36, 57], [195, 80, 57, 44], [3, 139, 57, 49], [68, 131, 56, 57], [131, 142, 57, 46], [196, 131, 56, 57], [3, 195, 57, 57], [70, 195, 52, 57], [134, 195, 52, 57], [195, 200, 57, 52]], "bushFind": [[4, 11, 56, 49], [67, 11, 57, 49], [131, 6, 57, 54], [196, 7, 55, 53], [260, 10, 56, 50], [323, 4, 57, 56], [3, 77, 57, 47], [67, 76, 57, 48], [132, 72, 56, 52], [196, 69, 56, 55], [259, 70, 57, 54], [323, 68, 57, 56], [4, 153, 56, 35], [68, 141, 56, 47], [131, 139, 57, 49], [196, 134, 55, 54], [261, 134, 54, 54], [325, 131, 54, 57], [5, 214, 53, 38], [69, 214, 53, 38], [131, 207, 57, 45], [201, 200, 45, 52], [265, 199, 45, 53], [330, 195, 44, 57]]};
 const files={cat:'cats',wildlife:'wildlife',item:'items',kangaroo:'kangaroo',streetFind:'street-finds',bushFind:'bush-finds'};
 const poseCounts={cat:8,wildlife:3,item:1,kangaroo:4,streetFind:1,bushFind:3};
 const images={},cache={};
 for(const [group,file] of Object.entries(files)){
  const image=new Image();images[group]=image;cache[group]=[];
  image.src='./sprites/'+file+(group==='wildlife'?'-v2':'-v1')+'.png';
 }
 function frame(group,index,pose){
  const image=images[group];if(!image?.complete||!image.naturalWidth)return null;
  const count=poseCounts[group],first=index*count;
  const n=first+Math.max(0,Math.floor(pose))%count;
  const cached=cache[group][n];if(cached)return cached;
  const boxes=bounds[group],box=boxes[n];if(!box)return null;
  let width=0,height=0;
  for(let f=first;f<first+count;f++){width=Math.max(width,boxes[f][2]);height=Math.max(height,boxes[f][3]);}
  const factor=Math.min(1,128/Math.max(width,height)),w=Math.max(1,Math.round(width*factor)),h=Math.max(1,Math.round(height*factor));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
  const dw=Math.round(box[2]*factor),dh=Math.round(box[3]*factor);
  c.drawImage(image,...box,Math.round((w-dw)/2),h-dh,dw,dh);cache[group][n]=canvas;return canvas;
 }
 function pose(group,t,moving=false,found=false){
  if(group==='cat')return found?(t<200?7:6):moving?Math.floor(t/140)%4:t%3500>3270?5:4;
  if(group==='kangaroo')return moving||found?Math.floor(t/160)%4:0;
  if(group==='wildlife'||group==='bushFind')return found?2:t%3800>3550?1:0;
  return 0;
 }
 function draw(c,group,index,pose,x,y,width,height,flip=false,night=false){
  const sprite=frame(group,index,pose);if(!sprite)return false;
  const ratio=Math.min(width/sprite.width,height/sprite.height),w=sprite.width*ratio,h=sprite.height*ratio;
  c.save();c.imageSmoothingEnabled=false;c.translate(Math.round(x+width/2),Math.round(y+height));
  if(flip)c.scale(-1,1);if(night)c.globalAlpha*=.82;
  c.drawImage(sprite,Math.round(-w/2),Math.round(-h),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)));c.restore();return true;
 }
 return {draw,pose,ready:group=>!!(images[group]?.complete&&images[group].naturalWidth)};
})();
