// usage: node gen.js out.png "prompt" [input images...]
const fs=require('fs');
const [out,prompt,...imgs]=process.argv.slice(2);
const parts=imgs.map(f=>({inline_data:{mime_type:'image/png',data:fs.readFileSync(f).toString('base64')}}));
parts.push({text:prompt});
(async()=>{
 const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},
  body:JSON.stringify({contents:[{parts}],generationConfig:{responseModalities:['IMAGE','TEXT'],imageConfig:Object.assign({aspectRatio:'4:5'},process.env.SIZE?{imageSize:process.env.SIZE}:{})}})});
 const j=await r.json(); if(j.error){console.error(JSON.stringify(j.error));process.exit(1);}
 let n=0;for(const p of j.candidates?.[0]?.content?.parts||[]){const d=p.inline_data||p.inlineData; if(d){fs.writeFileSync(out,Buffer.from(d.data,'base64'));n++;} else if(p.text) console.log('text:',p.text.slice(0,300));}
 console.log(n?'saved '+out:'NO IMAGE '+JSON.stringify(j).slice(0,500));
})();
