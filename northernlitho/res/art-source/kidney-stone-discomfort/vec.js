// vectorize: node vec.js in.png out.json [silhouette]
const J=require('jimp'),potrace=require('potrace'),fs=require('fs');
const [inp,out,sil]=process.argv.slice(2);const T=+(process.env.T||150);
const trace=(img,o)=>new Promise((res,rej)=>{const p=new potrace.Potrace(o);p.loadImage(img,e=>e?rej(e):res(p.getPathTag()));});
(async()=>{
 const im=await J.read(inp);const W=im.bitmap.width,H=im.bitmap.height;
 im.greyscale(); const SC=+(process.env.TW||2400)/W;
 im.scale(SC,J.RESIZE_BILINEAR);
 const buf=await im.getBufferAsync(J.MIME_PNG);
 let ink=await trace(buf,{threshold:T,turdSize:3,optTolerance:0.35,alphaMax:1,color:'#1a1a1a'});
 const r={ink:ink.match(/ d="([^"]+)"/)[1]};
 if(sil){ // silhouette mask
  const w=900,h=Math.round(900*H/W);const s=im.clone().resize(w,h);const m=new Uint8Array(w*h);
  s.scan(0,0,w,h,function(x,y,i){m[y*w+x]=this.bitmap.data[i]<200?1:0;});
  const dil=(a,r)=>{const o=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(!a[y*w+x])continue;for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&dx*dx+dy*dy<=r*r)o[Y*w+X]=1;}}return o;};
  let d=dil(m,6);const ext=new Uint8Array(w*h);const st=[0];ext[0]=1;while(st.length){const p=st.pop(),x=p%w,y=(p/w)|0;for(const [X,Y] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){if(X<0||Y<0||X>=w||Y>=h)continue;const q=Y*w+X;if(!ext[q]&&!d[q]){ext[q]=1;st.push(q);}}}
  const inside=new Uint8Array(w*h);for(let i=0;i<w*h;i++)inside[i]=ext[i]?0:1;
  const er=dil(ext,4);const fin=new J(w,h,0xffffffff);for(let i=0;i<w*h;i++){const v=inside[i]&&!er[i]?0:255;fin.bitmap.data[i*4]=fin.bitmap.data[i*4+1]=fin.bitmap.data[i*4+2]=v;}
  fin.resize(Math.round(W*SC),Math.round(H*SC));
  const sp=await trace(await fin.getBufferAsync(J.MIME_PNG),{threshold:128,turdSize:50,optTolerance:1,color:'#fff'});
  r.sil=sp.match(/ d="([^"]+)"/)[1];
 }
 r.scale=895/(W*SC);fs.writeFileSync(out,JSON.stringify(r));console.log(out,(r.ink.length/1024|0)+'KB ink',r.sil?(r.sil.length/1024|0)+'KB sil':'');
})();
