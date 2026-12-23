// Build the scroll-scrubbed frame sequence.
//   1. node vec.js poseN.png mN.json sil      (for N = 0..6; TW=1800 T=140)
//   2. node assemble.js [outDir]               -> outDir/frame-N.webp
// Poses: 0 dull ache, 1 in-between, 2 pain hits, 3 in-between, 4 doubled-over peak, 5 in-between, 6 ebbing.
// Frames are rasterised from the vector traces so every frame shares the same clean ink + paper colour,
// and are never blended at runtime (blending two different poses is what produced the "extra arms").
const fs=require('fs'),path=require('path');
const {Resvg}=require('@resvg/resvg-js');const sharp=require('sharp');
const out=process.argv[2]||path.join(__dirname,'../../kidney-stone');
const N=7,W=895,H=1120,PAPER='#ffffff',INK='#1b1b1b',OUT_W=1080; // 1080x1350: crisp at 2x DPR up to ~675 css px tall
fs.mkdirSync(out,{recursive:true});
(async()=>{let total=0;
 for(let i=0;i<N;i++){
  const f=JSON.parse(fs.readFileSync(`m${i}.json`));
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${PAPER}"/><g transform="scale(${f.scale})"><path fill="${PAPER}" d="${f.sil}"/><path fill="${INK}" fill-rule="evenodd" d="${f.ink}"/></g></svg>`;
  const png=new Resvg(svg,{fitTo:{mode:'width',value:OUT_W}}).render().asPng();
  const file=path.join(out,`frame-${i}.webp`);
  await sharp(png).webp({quality:78,effort:6,smartSubsample:true}).toFile(file);
  const sz=fs.statSync(file).size;total+=sz;console.log(file,(sz/1024|0)+'KB');
 }
 console.log('total',(total/1024|0)+'KB');
})();
