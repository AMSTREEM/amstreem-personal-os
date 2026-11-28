/* CI guard for §2.5: WCAG text contrast, semantic colour separation, and CVD simulation. */
const fs=require('node:fs'); const path=require('node:path');
const dir=path.join(__dirname,'../client/src/design/tokens/themes');
const files=fs.readdirSync(dir).filter(f=>f.endsWith('.css')).sort();
const expected=['abyss','aurum','blush-linen','ember','mist-lavender','parchment','porcelain','rose-dusk','sage-paper','verdant'];
const errors=[];
if(JSON.stringify(files.map(f=>f.replace('.css',''))) !== JSON.stringify(expected)) errors.push('Expected exactly ten named theme token files.');
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)}
function lin(v){return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}
function lum(h){const [r,g,b]=rgb(h).map(lin);return .2126*r+.7152*g+.0722*b}
function contrast(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function lab(h){const [r,g,b]=rgb(h).map(lin);const x=(.4124564*r+.3575761*g+.1804375*b)/.95047,y=(.2126729*r+.7151522*g+.072175*b),z=(.0193339*r+.119192*g+.9503041*b)/1.08883;const f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;const X=f(x),Y=f(y),Z=f(z);return [116*Y-16,500*(X-Y),200*(Y-Z)]}
function delta(a,b){const A=lab(a),B=lab(b);return Math.hypot(A[0]-B[0],A[1]-B[1],A[2]-B[2])}
function simulated(hex,type){const [r,g,b]=rgb(hex);const m={protanopia:[[.152286,1.052583,-.204868],[.114503,.786281,.099216],[-.003882,-.048116,1.051998]],deuteranopia:[[.367322,.860646,-.227968],[.280085,.672501,.047413],[-.01182,.04294,.968881]],tritanopia:[[1.255528,-.076749,-.178779],[-.078411,.930809,.147602],[.004733,.691367,.3039]]}[type];return m.map(row=>Math.max(0,Math.min(1,row[0]*r+row[1]*g+row[2]*b))).map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('')}
for(const file of files){const source=fs.readFileSync(path.join(dir,file),'utf8');const get=name=>{const m=source.match(new RegExp('--am-'+name+'\\s*:\\s*#([0-9a-fA-F]{6})'));return m&&('#'+m[1]).toUpperCase()};const names=['bg-1','bg-2','tx-0','tx-1','tx-2','accent-500','observed','suspected','recommended','danger'];const v=Object.fromEntries(names.map(n=>[n,get(n)]));for(const n of names)if(!v[n])errors.push(file+': missing --am-'+n);if(names.some(n=>!v[n]))continue;
 for(const tx of ['tx-0','tx-1','tx-2'])for(const bg of ['bg-1','bg-2'])if(contrast(v[tx],v[bg])<4.5)errors.push(file+': '+tx+' on '+bg+' contrast '+contrast(v[tx],v[bg]).toFixed(2)+' < 4.5');
 const roles=['accent-500','observed','suspected','recommended','danger'];for(let i=0;i<roles.length;i++)for(let j=i+1;j<roles.length;j++){const d=delta(v[roles[i]],v[roles[j]]);if(d<20)errors.push(file+': '+roles[i]+' vs '+roles[j]+' ΔE '+d.toFixed(1)+' < 20')}
 for(const cvd of ['protanopia','deuteranopia','tritanopia'])for(let i=0;i<roles.length;i++)for(let j=i+1;j<roles.length;j++){const d=delta('#'+simulated(v[roles[i]],cvd),'#'+simulated(v[roles[j]],cvd));if(d<2)errors.push(file+': '+cvd+' simulation indistinguishable: '+roles[i]+' / '+roles[j])}
}
const ink=fs.readFileSync(path.join(__dirname,'../client/src/design/Ink.tsx'),'utf8');
if(!ink.includes("confirmed: '◉'") || !ink.includes("suspected: '◌'") || !ink.includes("recommended: '›'") || !ink.includes('data-state={state}')) errors.push('Epistemic Ink must retain non-colour glyph/state cues.');
if(errors.length){console.error(errors.join('\n'));process.exit(1)}console.log('Theme audit passed: ten themes, WCAG AA text contrast, ΔE semantic separation, and protanopia/deuteranopia/tritanopia simulations.');
