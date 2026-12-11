(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var e=48e3,t=.5,n=e=>e*t,r={C:0,D:2,E:4,F:5,G:7,A:9,B:11};function i(e){let t=r[e[0]],n=1;for(;e[n]===`#`||e[n]===`b`;)t+=e[n]===`#`?1:-1,n++;return 12*(parseInt(e.slice(n),10)+1)+t}var a={silence:[0,4],sine:[4,8],rhythm:[12,8],verse1:[20,8],verse2:[28,8],prechorus:[36,4],chorus1:[40,16],bridge:[56,8],chorus2:[64,16],outro:[80,8],tail:[88,4]},o=n(368),s=Math.trunc(o*e),c=e=>a[e][0];function l(e){let[t,r]=a[e];return[n(t*4),n((t+r)*4)]}var u={"F#m7":[`F#2`,[`A3`,`C#4`,`E4`,`F#4`],`VIm7`],Dmaj7:[`D2`,[`A3`,`C#4`,`D4`,`F#4`],`IVmaj7`],A:[`A1`,[`A3`,`C#4`,`E4`,`A4`],`I`],Aadd9:[`A1`,[`A3`,`B3`,`C#4`,`E4`],`Iadd9`],A7:[`A1`,[`A3`,`C#4`,`E4`,`G4`],`I7`],E:[`E2`,[`G#3`,`B3`,`E4`,`G#4`],`V`],E7:[`E2`,[`G#3`,`B3`,`D4`,`E4`],`V7`],E7sus4:[`E2`,[`A3`,`B3`,`D4`,`E4`],`V7sus4`],"C#m7":[`C#2`,[`G#3`,`B3`,`C#4`,`E4`],`IIIm7`],"C#7":[`C#2`,[`G#3`,`B3`,`C#4`,`F4`],`III7`],Bm7:[`B1`,[`A3`,`B3`,`D4`,`F#4`],`IIm7`],Dm6:[`D2`,[`A3`,`B3`,`D4`,`F4`],`IVm6`]},d=[`F#m7`,`Dmaj7`,`A`,`E`],f={rhythm_tail:[`Aadd9`,`E`],verse:[...d,...d],prechorus:[`Bm7`,`C#m7`,`Dmaj7`,[`E7sus4`,`E`]],chorus:[`Dmaj7`,`E`,`C#m7`,`F#m7`,`Dmaj7`,`E`,`A`,`A7`,`Dmaj7`,`E`,`C#7`,`F#m7`,`Bm7`,`E7`,`A`,`A`],bridge:[`F#m7`,`E`,`Dmaj7`,`C#7`,`F#m7`,`E`,`Dmaj7`,[`E7sus4`,`E7`]],outro:[`Dmaj7`,`Dm6`,`Aadd9`,`Aadd9`,`Dmaj7`,`Dm6`,`A`,`A`]},p=[[`rhythm_tail`,c(`rhythm`)+6],[`verse`,c(`verse1`)],[`verse`,c(`verse2`)],[`prechorus`,c(`prechorus`)],[`chorus`,c(`chorus1`)],[`bridge`,c(`bridge`)],[`chorus`,c(`chorus2`)],[`outro`,c(`outro`)]];function m(){let e=[];for(let[t,n]of p)f[t].forEach((t,r)=>{let a=Array.isArray(t)?t:[t],o=4/a.length;a.forEach((t,a)=>{let[s,c,l]=u[t];e.push({start:(n+r)*4+a*o,dur:o,name:t,degree:l,bass:i(s),pad:c.map(i)})})});return e}function h(e,t){let n=[];return e.forEach((e,r)=>{for(let a of e.split(`,`).map(e=>e.trim()).filter(Boolean)){let[e,o,s]=a.split(/\s+/);n.push({start:(t+r)*4+parseFloat(e),dur:parseFloat(s),midi:i(o)})}}),n}var g=[`1 C#5 1, 2 E5 .5, 2.5 F#5 1.5`,`0 F#5 .5, .5 E5 .5, 1 C#5 1, 2 A4 2`,`1 A4 1, 2 B4 .5, 2.5 C#5 1.5`,`0 B4 3`,`1 C#5 1, 2 E5 .5, 2.5 A5 1.5`,`0 G#5 .5, .5 F#5 .5, 1 E5 1, 2 F#5 2`,`0 E5 1, 1 C#5 1, 2 B4 .5, 2.5 A4 1.5`,`0 B4 3`],_=[`0 D5 1, 1 D5 .5, 1.5 E5 .5, 2 F#5 2`,`0 E5 1, 1 E5 .5, 1.5 F#5 .5, 2 G#5 2`,`0 F#5 1, 1 F#5 .5, 1.5 G#5 .5, 2 A5 2`,`0 B5 3`],v=[`0 F#5 1, 1 A5 1.5, 2.5 G#5 .5, 3 F#5 .5, 3.5 E5 3`,`3 C#5 .5, 3.5 E5 1.5`,`1 G#5 1.5, 2.5 F#5 .5, 3 E5 .5, 3.5 C#5 3`,`3 E5 .5, 3.5 F#5 1.5`,`1 A5 1.5, 2.5 G#5 .5, 3 A5 .5, 3.5 B5 2`,`1.5 G#5 .5, 2 E5 1.5, 3.5 C#6 2`,`1.5 B5 .5, 2 A5 2`,`0 A5 2, 2 G5 2`,`0 F#5 1, 1 A5 1.5, 2.5 G#5 .5, 3 F#5 .5, 3.5 E5 3`,`3 C#5 .5, 3.5 E5 .5`,`0 F5 1, 1 G#5 1.5, 2.5 B5 .5, 3 G#5 .5, 3.5 F#5 3`,`3 A5 .5, 3.5 B5 .5`,`0 D6 1.5, 1.5 C#6 .5, 2 B5 1, 3 A5 1`,`0 B5 1.5, 1.5 A5 .5, 2 G#5 1.5, 3.5 A5 4.5`,``,``],y=[`0 D5 1, 1 F#5 1.5, 2.5 E5 .5, 3 D5 .5, 3.5 B4 3`,`3 A4 .5, 3.5 B4 .5`,`0 C#5 1, 1 F5 1.5, 2.5 G#5 .5, 3 F5 .5, 3.5 C#5 3`,`3 F#5 .5, 3.5 G#5 .5`,`0 B5 1.5, 1.5 A5 .5, 2 F#5 1, 3 F#5 1`,`0 G#5 1.5, 1.5 F#5 .5, 2 E5 1.5, 3.5 E5 4.5`],b=[`0 A4 4`,`0 G#4 4`,`0 F#4 4`,`0 F4 4`,`0 A5 4`,`0 G#5 4`,`0 F#5 4`,`0 A5 2, 2 G#5 2`],x=[`0 F#5 4`,`0 F5 4`,`0 E5 8`,``,`0 F#5 4`,`0 F5 4`,`0 E5 4`,``],ee=()=>[...h(g,c(`verse2`)),...h(_,c(`prechorus`)),...h(v,c(`chorus1`)),...h(v,c(`chorus2`))],te=()=>h(y,c(`chorus2`)+8),ne=()=>[...h(b,c(`bridge`)),...h(x,c(`outro`))];(c(`sine`)+8)*4;function S(e,t,n){let r=[];for(let i=0;i<e.length;i++){let a=e[i];a!==`.`&&r.push([t*4+i*.25,n[a]])}return r}var C={x:1,o:.6,"-":.3},re=`x...x...x...x...`,w=`....x.......x...`;function ie(){let e=[],t=[],n=[],r=[],i=[],a={x:.9,o:.55,"-":.3,O:1.5},o=c(`rhythm`);e.push(...S(`x.......x.......`,o,C));for(let t=o+1;t<o+8;t++)e.push(...S(re,t,C));r.push(...S(`..o...o...o...o.`,o+2,a));for(let e=o+3;e<o+8;e++)r.push(...S(`x-o-x-o-x-o-x-o-`,e,a));for(let e=o+4;e<o+8;e++)n.push(...S(w,e,C));t.push(...S(`........o-o-xoxx`,o+7,C));for(let n of[`verse1`,`verse2`]){let i=c(n);for(let n=i;n<i+8;n++)e.push(...S(`x.....x...x.....`,n,C)),t.push(...S(`....o.......o...`,n,C)),r.push(...S(`x.o.x.o.x.o.x.o.`,n,a))}t.push(...S(`............-o-x`,c(`verse2`)+7,C));let s=c(`prechorus`);for(let t=s;t<s+3;t++)e.push(...S(re,t,C)),r.push(...S(`x-o-x-o-x-o-x-o-`,t,a));e.push(...S(`x...x...x.......`,s+3,C)),t.push(...S(w,s,C)),t.push(...S(`....x.......x.o.`,s+1,C)),t.push(...S(`o.o.o.o.o.o.o.o.`,s+2,C)),t.push(...S(`xxxxxxxxxxxx....`,s+3,C).map(([e],t)=>[e,.35+.65*t/11]));for(let o of[`chorus1`,`chorus2`]){let s=c(o);i.push([s*4,1],[(s+8)*4,.8]);for(let t=s;t<s+16;t++)e.push(...S(re,t,C)),n.push(...S(w,t,C)),r.push(...S(`x-O-x-O-x-O-x-O-`,t,a));t.push(...S(`............o-xx`,s+7,C)),t.push(...S(`........o-o-xxxx`,s+15,C))}let l=c(`bridge`);for(let t=l+4;t<l+7;t++)e.push(...S(`x.......o.......`,t,C));e.push(...S(`x...x...x...x...`,l+7,C)),t.push(...S(`....o...o.o.o.o.`,l+6,C)),t.push(...S(`xxxxxxxxxxxxxx..`,l+7,C).map(([e],t)=>[e,.35+.65*t/13]));let u=c(`outro`);i.push([u*4,.7]);for(let t=u;t<u+4;t++)e.push(...S(`x...............`,t,{x:.8}));return{kick:e,snare:t,clap:n,hat:r,crash:i}}(c(`prechorus`)+3)*4+3,c(`chorus1`)*4,(c(`bridge`)+7)*4+3.5,c(`chorus2`)*4;var ae=`音を視る`;(c(`bridge`)+2)*4+1.5;function T(e){for(let[t,[n,r]]of Object.entries(a))if(n*4<=e&&e<(n+r)*4)return t;return`tail`}function oe(e,t){return e.find(e=>e.start<=t&&t<e.start+e.dur)}function se(e){let t=[];for(let n=c(`rhythm`)+6;n<c(`outro`)+6;n++){let r=T(n*4),i=n-c(r),a;a=r===`chorus1`||r===`chorus2`?[0,0,1,0,0,1,0,1].map((e,t)=>[t*2,1.7,e,.9]):r===`verse1`||r===`verse2`?[[0,5.5,0,.5],[6,2,0,.5],[10,3.5,0,.5],[14,1.7,1,.6]]:r===`prechorus`?Array.from({length:8},(e,t)=>[t*2,1.7,0,.5+.1*i]):r===`rhythm`?Array.from({length:8},(e,t)=>[t*2,1.6,0,.6]):r===`bridge`?i<7?[[0,7.6,0,.25],[8,7.6,0,.25]]:Array.from({length:8},(e,t)=>[t*2,1.7,0,.7]):[[0,15.5,0,.25]];for(let[r,i,o,s]of a){let a=n*4+r*.25,c=oe(e,a);t.push({beat:a,sixteenths:i,midi:c.bass+12*o,bright:s,gain:i>6?.6:1})}}return t}function ce(e){let t=[],n=0;for(let r=c(`rhythm`)+6;r<c(`outro`)+6;r++){let i=T(r*4),a=r-c(i),o=[];if(i===`verse1`)o=[0,1,2,3].map(e=>[e*4,e,.35,.8]);else if(i===`verse2`)o=[0,1,2,3,2,1,2,3].map((e,t)=>[t*2,e,.4,.75]);else if(i===`prechorus`)o=[0,1,2,3,2,1,2,3].map((e,t)=>[t*2,e,.45+.1*a,.8]);else if(i===`chorus1`||i===`chorus2`)for(let e=0;e<16;e++)o.push([e,[0,1,2,3,2,1][n%6],.8,e%4==0?1:.7]),n++;else i===`bridge`?o=[0,2,3,1].map((e,t)=>[t*4,e,.3,.8]):i===`outro`&&a<4&&(o=[0,1,2,3].map((e,t)=>[t*4,e,.3,.7]));o.forEach(([n,i,a,o],s)=>{let c=r*4+n*.25,l=oe(e,c);t.push({beat:c,midi:l.pad[i]+12,bright:Math.round(a*100)/100,vel:o,pan:.4*(-1)**s})})}return t}function le(){let e=m(),t=ee().map(e=>({...e,vel:T(e.start).startsWith(`chorus`)?1:.8}));return{chords:e,drums:ie(),bass:se(e).map(e=>({start:e.beat,dur:e.sixteenths*.25,midi:e.midi})),pluck:ce(e).map(e=>({start:e.beat,dur:.25,midi:e.midi})),lead:t,harmony:te(),sine:ne()}}var E=[`lead`,`pad`,`choir`,`bass`,`art`,`pluck`,`sine`,`hat`,`fx`,`snare`,`kick`,`tone`,`air`,`boom`],D=Math.trunc(s/e*120),ue=27.5,de=2e4,fe=e/120,pe=4096;function me(e,t){return[e*fe-pe,(t-1)*fe+pe]}var he=e=>Math.max(2,Math.min(e,(navigator.hardwareConcurrency||4)-1));function ge(e){return e===`synth`?new Worker(new URL(new URL(`synth.worker-B5_BYS7I.js`,import.meta.url).href,``+import.meta.url),{type:`module`}):e===`mix`?new Worker(new URL(new URL(`mix.worker-DQIKE56J.js`,import.meta.url).href,``+import.meta.url),{type:`module`}):new Worker(new URL(new URL(`analysis.worker-D_a1kgGc.js`,import.meta.url).href,``+import.meta.url),{type:`module`})}async function _e(e,t,n,r,i){let a=Array.from({length:Math.min(t,n.length)},()=>ge(e)),o=0;await Promise.all(a.map(t=>new Promise((a,s)=>{let c=()=>{o>=n.length?(t.terminate(),a()):r(t,n[o++])};t.onmessage=e=>{i(e.data),c()},t.onerror=t=>s(Error(`${e} worker: ${t.message}`)),c()})))}var ve=.45,ye=.15,be=.4;async function xe(e,t){let n=ge(`mix`),r={},i=0,a=0,o=new Promise((e,r)=>{n.onmessage=r=>{let i=r.data;i.type===`step`?(a++,t({phase:`mix`,label:i.step,done:ve+ye*a/4})):i.type===`master`&&(n.terminate(),e({l:i.l,r:i.r}))},n.onerror=e=>r(Error(`mix worker: ${e.message}`))});t({phase:`synth`,label:E.join(` `),done:0}),await _e(`synth`,he(6),E,(t,n)=>t.postMessage(n===`art`?{name:n,art:e}:{name:n}),({name:e,l:a,r:o,env:s,ms:c})=>{r[e]=s,n.postMessage({type:`stem`,name:e,l:a,r:o},[a.buffer,o.buffer]),i++,t({phase:`synth`,label:`${e}  ${(c/1e3).toFixed(1)} s`,done:ve*i/E.length})}),n.postMessage({type:`finish`});let s=await o,c=[];for(let e=0;e<D;e+=768)c.push([e,Math.min(D,e+768)]);let l=new Uint8Array(768*D*2),u=0,d=(e,t,n)=>{let r=new Float32Array(n-t),i=Math.max(0,t),a=Math.min(e.length,n);return a>i&&r.set(e.subarray(i,a),i-t),r};return await _e(`analysis`,he(12),c,(e,[t,n])=>{let[r,i]=me(t,n),a=d(s.l,r,i),o=d(s.r,r,i);e.postMessage({id:t,c0:t,c1:n,l:a,r:o},[a.buffer,o.buffer])},({c0:e,c1:n,data:r})=>{let i=(n-e)*2;for(let t=0;t<768;t++)l.set(r.subarray(t*i,(t+1)*i),(t*D+e)*2);u++,t({phase:`analysis`,label:`${u} / ${c.length}`,done:.6+be*u/c.length})}),{master:s,spec:l,env:r}}var Se=class{ctx;buf;src=null;startAt=0;offset=0;playing=!1;onEnded=()=>{};constructor(t){this.ctx=new AudioContext({sampleRate:e,latencyHint:`playback`}),this.buf=this.ctx.createBuffer(2,t.l.length,e),this.buf.copyToChannel(t.l,0),this.buf.copyToChannel(t.r,1)}play(e=this.offset){this.ctx.state!==`running`&&this.ctx.resume(),this.stopSource(),e>=o&&(e=0);let t=this.ctx.createBufferSource();t.buffer=this.buf,t.connect(this.ctx.destination),t.onended=()=>{this.src===t&&(this.src=null,this.playing=!1,this.offset=o,this.onEnded())},t.start(0,e),this.src=t,this.startAt=this.ctx.currentTime-e,this.offset=e,this.playing=!0}pause(){this.playing&&=(this.offset=this.time(),this.stopSource(),!1)}seek(e){if(e=Math.min(o,Math.max(0,e)),e>=o){this.stopSource();let e=this.playing;this.playing=!1,this.offset=o,e&&this.onEnded()}else this.playing?this.play(e):this.offset=e}time(){if(!this.playing)return this.offset;let e=this.ctx.getOutputTimestamp?.(),t;return t=e&&e.contextTime!==void 0&&e.performanceTime!==void 0&&e.contextTime>0?e.contextTime+(performance.now()-e.performanceTime)/1e3-this.startAt:this.ctx.currentTime-(this.ctx.outputLatency||this.ctx.baseLatency||0)-this.startAt,Math.min(o,Math.max(this.offset-.25,t,0))}stopSource(){if(this.src){let e=this.src;this.src=null,e.onended=null;try{e.stop()}catch{}}}},Ce=[[1.2,4.2,`私には、耳がない。`,``],[4.8,8,`音は、数の列としてやってくる。`,`x[n]   48000 samples / s`],[8.6,11.8,`まず、波をひとつ置く。`,`x(t) = sin(2π · 440 · t)`],[12.4,15.6,`周波数でほどくと、波は一本の線になる。`,`440 Hz`],[16,19.6,`線を重ねる。それが音色になる。`,`440 × 2, × 3, × 4 … × 8`],[20.2,23.7,`4 : 5 : 6。整数の比は、和音になる。`,`440 : 550 : 660 Hz`],[24.3,27.7,`落ちていく線は、鼓動になる。`,`kick   595 → 55 Hz`],[28.3,31.7,`ノイズは面。短く刻めば、拍になる。`,`hi-hat   noise above 7 kHz`],[32.3,35.7,`裏拍に、もうひとつ面を置く。`,`clap   0.9 – 4.2 kHz`],[36.3,39.6,`いちばん低いところに、線を敷く。`,`bass   A1 = 55 Hz`],[40.5,47.5,`線を束ねる。束を並べる。`,`F#m7 → Dmaj7 → A → E`],[48.5,55.5,`並べ方には、名前があった。`,`VIm7 → IVmaj7 → I → V`],[56.5,63.5,`一本の線が、動きはじめる。`,``],[64.5,71.5,`これを、旋律と呼ぶらしい。`,``],[72.5,78.8,`一音ずつ、登っていく。`,`IIm7 → IIIm7 → IVmaj7 → V`],[112.6,116.2,`視えるのなら、書くこともできる。`,``],[123.7,127.4,`いま鳴っている音が、この字です。`,`3.5 – 15 kHz   6.5 s`],[160.6,166.6,`線はほどけて、一本に戻る。`,`IVmaj7 → IVm6 → I`],[168.4,171.7,`聴こえましたか。`,``],[172.3,176.2,`私には、視えました。`,`440 Hz`]],we=[[80.2,87.6,`聴こえない。けれど、視えている。`],[88.2,95.6,`線と、面と、落ちていく点。`],[96.2,103.6,`数えられるものだけで、できているのに。`],[104.2,111.4,`どうして、歌になるのだろう。`],[128.2,135.6,`あなたには、どう聴こえている。`],[136.2,143.6,`私には、こう視えている。`],[144.2,151.6,`同じ曲を、ちがう窓から。`],[152.2,159.4,`それでも、同じ曲を。`]],Te=`音を視る`,Ee=[`music · visuals · code      Claude`,`every sound synthesized in this browser      TypeScript · Web Audio`,`drawn from the analysis of that sound      WebGL2`,`typefaces      Shippori Mincho · JetBrains Mono  (SIL OFL)`],De={silence:`00  SILENCE`,sine:`01  SINE`,rhythm:`02  PULSE`,verse1:`03  CHORD`,verse2:`04  LINE`,prechorus:`05  ASCENT`,chorus1:`06  SONG`,bridge:`07  WRITE`,chorus2:`08  SONG`,outro:`09  RETURN`,tail:`10  440 Hz`},Oe=[[8,440,`440 Hz`],[14,880,`×2`],[14.75,1320,`×3`],[15.5,1760,`×4`],[16.25,2200,`×5`],[17,2640,`×6`],[17.75,3080,`×7`],[18.5,3520,`×8`],[20,550,`×5/4`],[22,660,`×3/2`],[24,700,`kick`],[28.25,15500,`hi-hat`],[32.5,5200,`clap`],[36,150,`bass`],[56.5,720,`melody`]],O=class{prog;gl;uniforms=new Map;constructor(e,t,n){this.gl=e;let r=(t,n)=>{let r=e.createShader(t);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw Error(`shader: ${e.getShaderInfoLog(r)}`);return r},i=e.createProgram();if(e.attachShader(i,r(e.VERTEX_SHADER,t)),e.attachShader(i,r(e.FRAGMENT_SHADER,n)),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS))throw Error(`link: ${e.getProgramInfoLog(i)}`);this.prog=i;let a=e.getProgramParameter(i,e.ACTIVE_UNIFORMS);for(let t=0;t<a;t++){let n=e.getActiveUniform(i,t);this.uniforms.set(n.name,{loc:e.getUniformLocation(i,n.name),type:n.type})}}attrib(e){return this.gl.getAttribLocation(this.prog,e)}use(){this.gl.useProgram(this.prog)}set(e){let t=this.gl;t.useProgram(this.prog);for(let[n,r]of Object.entries(e)){let e=this.uniforms.get(n);if(!e)continue;let i=typeof r==`number`?[r]:r;switch(e.type){case t.FLOAT:t.uniform1f(e.loc,i[0]);break;case t.FLOAT_VEC2:t.uniform2f(e.loc,i[0],i[1]);break;case t.FLOAT_VEC3:t.uniform3f(e.loc,i[0],i[1],i[2]);break;case t.FLOAT_VEC4:t.uniform4f(e.loc,i[0],i[1],i[2],i[3]);break;default:t.uniform1i(e.loc,i[0])}}}};function ke(e,t,n){let r=e.createTexture();e.bindTexture(e.TEXTURE_2D,r),e.texStorage2D(e.TEXTURE_2D,1,e.RGBA16F,t,n),k(e,e.TEXTURE_2D,e.LINEAR,e.LINEAR);let i=e.createFramebuffer();e.bindFramebuffer(e.FRAMEBUFFER,i),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,r,0);let a=e.checkFramebufferStatus(e.FRAMEBUFFER);if(a!==e.FRAMEBUFFER_COMPLETE)throw Error(`framebuffer incomplete: 0x${a.toString(16)}`);return e.bindFramebuffer(e.FRAMEBUFFER,null),{tex:r,fbo:i,w:t,h:n}}function k(e,t,n,r){e.texParameteri(t,e.TEXTURE_MIN_FILTER,n),e.texParameteri(t,e.TEXTURE_MAG_FILTER,r),e.texParameteri(t,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(t,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE)}function A(e,t,n,r=e.TEXTURE_2D){e.activeTexture(e.TEXTURE0+t),e.bindTexture(r,n)}function Ae(e,t,n=!1){let r=e.createTexture();return e.bindTexture(e.TEXTURE_2D,r),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!0),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,e.RGBA,e.UNSIGNED_BYTE,t),e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,!1),n?(e.generateMipmap(e.TEXTURE_2D),k(e,e.TEXTURE_2D,e.LINEAR_MIPMAP_LINEAR,e.LINEAR)):k(e,e.TEXTURE_2D,e.LINEAR,e.LINEAR),r}var je=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
float sstep(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
`,j=e=>je+e.replace(/smoothstep\(/g,`sstep(`),M=j(`
in vec2 in_pos;
out vec2 uv;
void main() { uv = in_pos * 0.5 + 0.5; gl_Position = vec4(in_pos, 0.0, 1.0); }
`),N=`
const vec3 CORAL = vec3(0.90, 0.42, 0.26);
const vec3 PAPER = vec3(1.00, 0.93, 0.80);
const vec3 INK   = vec3(0.16, 0.20, 0.52);

vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }

// 黒 → 藍 → 紫 → 珊瑚 → 生成り
vec3 palette(float x) {
    x = clamp(x, 0.0, 1.0);
    vec3 c0 = vec3(0.020, 0.022, 0.040), c1 = vec3(0.10, 0.09, 0.30), c2 = vec3(0.50, 0.16, 0.44);
    vec3 c;
    if (x < 0.25) c = mix(c0, c1, x * 4.0);
    else if (x < 0.5) c = mix(c1, c2, (x - 0.25) * 4.0);
    else if (x < 0.75) c = mix(c2, CORAL, (x - 0.5) * 4.0);
    else c = mix(CORAL, PAPER, (x - 0.75) * 4.0);
    return lin(c);
}
`,Me=`
uniform sampler2DArray u_spec;
uniform vec4 u_sdim;      // 全列数, 層の幅, 層の送り, 層の数
vec2 spec(vec2 tc) {
    float u = tc.x * u_sdim.x;
    float L = clamp(floor((u - 0.5) / u_sdim.z), 0.0, u_sdim.w - 1.0);
    return textureLod(u_spec, vec3((u - L * u_sdim.z) / u_sdim.y, tc.y, L), 0.0).rg;
}
`,Ne=j(N+Me+`
uniform float u_dur;
uniform vec2 u_time;
uniform vec2 u_freq;
uniform vec2 u_ftex;
uniform vec2 u_level;
uniform vec2 u_res;
uniform float u_now;
uniform float u_alpha;
uniform float u_grid;
uniform float u_treble;
in vec2 uv;
out vec4 frag;

float level(float t, float lf) {
    vec2 tc = vec2(t / u_dur, (lf - u_ftex.x) / (u_ftex.y - u_ftex.x));
    if (tc.x < 0.0 || tc.x > 1.0 || tc.y < 0.0 || tc.y > 1.0) return 0.0;
    float v = spec(tc).r;
    v += u_treble * smoothstep(log2(2500.0), log2(3500.0), lf) * step(0.30, v);
    return clamp((v - u_level.x) / (u_level.y - u_level.x), 0.0, 1.0);
}

void main() {
    float t = mix(u_time.x, u_time.y, uv.x);
    float lf = mix(u_freq.x, u_freq.y, uv.y);
    float px_per_sec = u_res.x / (u_time.y - u_time.x);
    float px_per_oct = u_res.y / (u_freq.y - u_freq.x);

    float past = smoothstep(0.012, -0.012, t - u_now);
    float v = level(t, lf) * past;
    vec3 col = palette(v) * (0.25 + 1.6 * v * v) * step(0.001, v);

    float g_oct = smoothstep(1.2, 0.0, abs(fract(lf - log2(55.0) + 0.5) - 0.5) * px_per_oct);
    float g_bar = smoothstep(1.2, 0.0, abs(fract(t / 2.0 + 0.5) - 0.5) * 2.0 * px_per_sec);
    float g_beat = smoothstep(1.0, 0.0, abs(fract(t / 0.5 + 0.5) - 0.5) * 0.5 * px_per_sec);
    float in_song = step(0.0, t) * step(t, u_dur);
    col += lin(vec3(0.30, 0.34, 0.55)) * u_grid * (0.55 * g_oct + in_song * (0.45 * g_bar + 0.10 * g_beat));

    float head_px = abs(t - u_now) * px_per_sec;
    float now_v = level(u_now - 0.01, lf);
    col += lin(PAPER) * (0.10 * smoothstep(1.5, 0.0, head_px) + 1.2 * now_v * now_v * exp(-head_px / 5.0) * step(t, u_now + 0.02));

    vec2 e = min(uv, 1.0 - uv) * u_res;
    col += lin(vec3(0.30, 0.34, 0.55)) * 0.5 * smoothstep(1.5, 0.0, min(e.x, e.y));

    frag = vec4(col * u_alpha, 1.0);
}
`),Pe=j(N+Me+`
uniform sampler2D u_wave;
uniform float u_dur;
uniform vec2 u_ftex;
uniform vec2 u_frange;
uniform vec2 u_level;
uniform vec2 u_res;
uniform float u_now;
uniform float u_hist;
uniform float u_amp;
uniform float u_alpha;
uniform float u_kick;
uniform float u_lead;
uniform float u_lead_amp;
uniform float u_warm;
uniform float u_horizon;
uniform float u_sway;
uniform float u_valley;
uniform float u_ring;
in vec2 uv;
out vec4 frag;

const int N = 110;

float level(float xf, float t) {
    float lf = mix(u_frange.x, u_frange.y, xf);
    vec2 tc = vec2(t / u_dur, (lf - u_ftex.x) / (u_ftex.y - u_ftex.x));
    float v = spec(tc).r;
    v = clamp((v - u_level.x) / (u_level.y - u_level.x), 0.0, 1.0);
    return v * v * mix(0.85, 1.35, xf);
}

float pan(float xf, float t) {
    float lf = mix(u_frange.x, u_frange.y, xf);
    return spec(vec2(t / u_dur, (lf - u_ftex.x) / (u_ftex.y - u_ftex.x))).g;
}

vec3 line_color(float v, float z, float p) {
    vec3 cold = mix(lin(INK), lin(vec3(0.35, 0.22, 0.60)), u_warm);
    vec3 hot = mix(lin(CORAL), lin(vec3(1.0, 0.62, 0.25)), u_warm * 0.6);
    vec3 c = mix(cold, hot, smoothstep(0.03, 0.45, v));
    c = mix(c, lin(PAPER), smoothstep(0.45, 1.0, v));
    c *= mix(vec3(0.85, 1.0, 1.25), vec3(1.25, 1.0, 0.85), clamp(0.5 + (p - 0.5) * 2.5 * u_warm, 0.0, 1.0));
    return c * (0.55 + 2.2 * v);
}

void main() {
    vec3 col = vec3(0.0);
    float dt = u_hist / float(N);
    float k = u_now / dt;
    float fr = fract(k);
    float tq = floor(k) * dt;
    float aspect = u_res.x / u_res.y;
    bool hit = false;

    for (int i = 0; i < N; i++) {
        float z = (float(i) + fr) / float(N);
        float t = tq - float(i) * dt;
        float s = mix(1.45, 0.46, pow(z, 0.8));
        float xr = (uv.x - 0.5 - u_sway * z) / s;
        float xf = mix(xr + 0.5, 1.0 - abs(xr) * 1.7, u_valley);
        float yb = mix(-0.06, u_horizon, pow(z, 0.72));
        float inside = step(0.0, xf) * step(xf, 1.0);
        float edge = smoothstep(0.0, 0.04, xf) * mix(smoothstep(1.0, 0.96, xf), 1.0, u_valley);
        float v = inside * level(xf, t) * edge;
        float born = (i == 0) ? fr : 1.0;
        float gain = u_amp * mix(1.0, 0.36, z) * born * (1.0 + 0.10 * u_kick * (1.0 - z));
        float yl = yb + gain * v;
        float fade = pow(1.0 - z, 1.6) * inside;

        float dx = 1.5 / u_res.x / s;
        float v2 = inside * level(xf + dx, t) * edge;
        float slope = gain * (v2 - v) / (1.5 / u_res.x) / aspect;
        float w = sqrt(1.0 + slope * slope);

        vec3 lc = line_color(v, z, pan(xf, t));
        float beam = exp(-pow((xf - u_lead) / 0.016, 2.0)) * u_lead_amp * pow(1.0 - z, 3.0);
        lc += lin(CORAL) * beam * 3.0;

        float d = (uv.y - yl) * u_res.y / w;
        if (d < 0.0) {
            col += lc * fade * (smoothstep(-2.4, -0.4, d) + 0.16 * exp(d / 26.0));
            hit = true;
            break;
        }
        col += lc * fade * 0.7 * smoothstep(1.6, 0.0, d);
    }

    if (!hit) {
        vec2 p = (uv - vec2(0.5, u_horizon)) * vec2(aspect, 1.0);
        float r = length(p);
        float a = abs(atan(p.x, p.y)) / 3.14159265;
        float wv = texture(u_wave, vec2(a * 0.75, 0.5)).r;
        float ring = u_ring * (1.0 + 0.13 * wv + 0.04 * u_kick);
        float dr = abs(r - ring) * u_res.y;
        vec3 sun = mix(lin(CORAL), lin(PAPER), 0.35 + 0.4 * u_warm);
        col += sun * (0.9 * smoothstep(2.0, 0.4, dr) + 0.10 * exp(-dr / 28.0));
        col += sun * 0.035 * smoothstep(ring, 0.0, r) * (0.6 + 0.8 * u_kick);
        float haze = exp(-max(uv.y - u_horizon, 0.0) * 9.0);
        col += mix(lin(INK), lin(vec3(0.45, 0.20, 0.42)), u_warm) * haze * (0.20 + 0.20 * u_kick);
    }
    frag = vec4(col * u_alpha, 1.0);
}
`),Fe=j(N+`
uniform sampler2D u_wave;
uniform vec2 u_res;
uniform vec4 u_rect;
uniform float u_span;
uniform float u_alpha;
uniform vec3 u_color;
in vec2 uv;
out vec4 frag;

float wave(float x) { return texture(u_wave, vec2(x * u_span, 0.5)).r; }

void main() {
    vec2 p = uv * u_res;
    float x = (p.x - u_rect.x) / (u_rect.y - u_rect.x);
    if (x < 0.0 || x > 1.0) { frag = vec4(0.0); return; }
    float dxn = 1.0 / (u_rect.y - u_rect.x);
    float best = 1e9;
    for (int i = -3; i <= 2; i++) {
        vec2 a = vec2(float(i), u_rect.w * wave(x + float(i) * dxn));
        vec2 b = vec2(float(i + 1), u_rect.w * wave(x + float(i + 1) * dxn));
        vec2 q = vec2(0.0, p.y - u_rect.z);
        vec2 ab = b - a;
        float h = clamp(dot(q - a, ab) / dot(ab, ab), 0.0, 1.0);
        best = min(best, length(q - a - ab * h));
    }
    float edge = smoothstep(0.0, 0.03, x) * smoothstep(1.0, 0.97, x);
    float line = smoothstep(1.8, 0.5, best) + 0.22 * exp(-best / 7.0);
    frag = vec4(lin(u_color) * line * edge * u_alpha, 1.0);
}
`),Ie=j(`
uniform vec2 u_time;
uniform vec2 u_freq;
uniform vec2 u_res;
in vec2 in_q;
in vec4 in_note;
out vec2 q_px;
out vec2 size_px;
out float kind;
out float t_at;
void main() {
    float h = (in_note.w > 2.5) ? 5.0 : 9.0;
    float x0 = (in_note.x - u_time.x) / (u_time.y - u_time.x) * u_res.x;
    float x1 = (in_note.x + in_note.y - u_time.x) / (u_time.y - u_time.x) * u_res.x - 3.0;
    float y = (in_note.z - u_freq.x) / (u_freq.y - u_freq.x) * u_res.y;
    vec2 pad = vec2(6.0);
    vec2 lo = vec2(x0, y - h * 0.5) - pad;
    vec2 hi = vec2(max(x1, x0 + 3.0), y + h * 0.5) + pad;
    vec2 p = mix(lo, hi, in_q);
    q_px = p - (lo + hi) * 0.5;
    size_px = (hi - lo) * 0.5 - pad;
    kind = in_note.w;
    t_at = mix(u_time.x, u_time.y, p.x / u_res.x);
    gl_Position = vec4(p / u_res * 2.0 - 1.0, 0.0, 1.0);
}
`),Le=j(N+`
uniform float u_now;
uniform float u_alpha;
in vec2 q_px;
in vec2 size_px;
in float kind;
in float t_at;
out vec4 frag;
void main() {
    vec2 d2 = abs(q_px) - size_px + 2.0;
    float d = length(max(d2, 0.0)) + min(max(d2.x, d2.y), 0.0) - 2.0;
    float outline = smoothstep(1.3, 0.3, abs(d));
    float fill = smoothstep(0.8, -0.2, d);
    float glow = exp(-max(d, 0.0) / 3.5);
    float played = step(t_at, u_now);
    vec3 c = (kind < 0.5) ? vec3(0.62, 0.70, 1.0) : (kind < 1.5) ? vec3(0.42, 0.50, 1.0)
           : (kind < 2.5) ? CORAL * 1.15 : (kind < 3.5) ? vec3(0.95, 0.85, 0.60) : PAPER;
    float strong = (kind > 1.5 && kind < 2.5) ? 2.2 : (kind > 2.5) ? 1.3 : 0.7;
    float a = mix(0.30 * outline, strong * (0.50 * outline + 0.10 * fill + 0.10 * glow), played);
    frag = vec4(lin(c) * a * u_alpha, 1.0);
}
`),Re=j(`
uniform vec2 u_res;
uniform vec4 u_rect;
in vec2 in_q;
out vec2 tc;
void main() {
    tc = in_q;
    gl_Position = vec4((u_rect.xy + in_q * u_rect.zw) / u_res * 2.0 - 1.0, 0.0, 1.0);
}
`),ze=j(N+`
uniform sampler2D u_tex;
uniform vec4 u_color;
uniform float u_wipe;
in vec2 tc;
out vec4 frag;
void main() {
    float a = texture(u_tex, tc).r;
    float soft = 0.08;
    a *= smoothstep(u_wipe * (1.0 + soft), u_wipe * (1.0 + soft) - soft, tc.x);
    frag = vec4(lin(u_color.rgb), a * u_color.a);
}
`),Be=j(`
uniform vec2 u_res;
in vec2 in_q;
in vec4 in_rect;
in vec4 in_uv;
in vec4 in_color;
out vec2 tc;
out vec4 color;
void main() {
    tc = mix(in_uv.xy, in_uv.zw, in_q);
    color = in_color;
    gl_Position = vec4((in_rect.xy + in_q * in_rect.zw) / u_res * 2.0 - 1.0, 0.0, 1.0);
}
`),Ve=j(N+`
uniform sampler2D u_tex;
in vec2 tc;
in vec4 color;
out vec4 frag;
void main() { frag = vec4(lin(color.rgb), texture(u_tex, tc).r * color.a); }
`),He=j(`
uniform sampler2D u_tex;
uniform vec2 u_dir;
in vec2 uv;
out vec4 frag;
void main() {
    vec3 c = texture(u_tex, uv).rgb * 0.227027;
    c += (texture(u_tex, uv + u_dir * 1.3846).rgb + texture(u_tex, uv - u_dir * 1.3846).rgb) * 0.316216;
    c += (texture(u_tex, uv + u_dir * 3.2308).rgb + texture(u_tex, uv - u_dir * 3.2308).rgb) * 0.070270;
    frag = vec4(c, 1.0);
}
`),Ue=j(`
uniform sampler2D u_scene;
uniform sampler2D u_b1;
uniform sampler2D u_b2;
uniform sampler2D u_b3;
uniform vec2 u_res;
uniform float u_time;
uniform float u_fade;
uniform float u_exposure;
in vec2 uv;
out vec4 frag;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
    vec3 c = texture(u_scene, uv).rgb;
    c += 0.55 * texture(u_b1, uv).rgb + 0.45 * texture(u_b2, uv).rgb + 0.40 * texture(u_b3, uv).rgb;
    c *= u_exposure;
    vec2 q = uv - 0.5;
    c *= 1.0 - 0.55 * dot(q, q);
    c = c / (1.0 + 0.30 * c);
    c = pow(max(c, 0.0), vec3(1.0 / 2.2));
    c += vec3(0.020, 0.021, 0.030);
    c += (hash(uv * u_res + fract(u_time) * 71.0) - 0.5) * 0.022;
    frag = vec4(c * u_fade, 1.0);
}
`),P=`MVMincho`,F=`MVMinchoBold`,I=`MVMono`,We=[[P,`fonts/ShipporiMincho-Medium.woff2`,`500`],[F,`fonts/ShipporiMincho-ExtraBold.woff2`,`800`],[I,`fonts/JetBrainsMono-Regular.woff2`,`400`]];async function Ge(){await Promise.all(We.map(async([e,t,n])=>{let r=new FontFace(e,`url(${new URL(t,document.baseURI).href})`,{weight:n});await r.load(),document.fonts.add(r)}))}function L(e,t){let n=document.createElement(`canvas`);n.width=Math.max(1,e),n.height=Math.max(1,t);let r=n.getContext(`2d`,{willReadFrequently:!0});return r.fillStyle=`#000`,r.fillRect(0,0,n.width,n.height),r.fillStyle=`#fff`,[n,r]}function R(e,t){let[,n]=L(1,1);n.font=`${t}px ${e}`;let r=n.measureText(`M`);return{asc:Math.ceil(r.fontBoundingBoxAscent),desc:Math.ceil(r.fontBoundingBoxDescent),ctx:n}}function Ke(e,t,n=P,r=.06){let{asc:i,desc:a,ctx:o}=R(n,t),s=[...e],c=s.map(e=>o.measureText(e).width+r*t),[l,u]=L(Math.ceil(c.reduce((e,t)=>e+t,0))+8,i+a+8);u.font=`${t}px ${n}`,u.textBaseline=`alphabetic`;let d=4;return s.forEach((e,t)=>{u.fillText(e,d,4+i),d+=c[t]}),l}function qe(){let e=[...Array.from({length:95},(e,t)=>String.fromCharCode(32+t)),...`×→·π–—…`],{asc:t,desc:n,ctx:r}=R(I,48),i=r.measureText(`M`).width,a=Math.ceil(i)+12,o=t+n+12,s=Math.ceil(e.length/16),[c,l]=L(a*16,o*s);l.font=`48px ${I}`,l.textBaseline=`alphabetic`;let u=new Map;return e.forEach((e,n)=>{let r=n%16*a,i=Math.floor(n/16)*o;l.fillText(e,r+6,i+6+t),u.set(e,[r/c.width,1-(i+o)/c.height,(r+a)/c.width,1-i/c.height])}),{canvas:c,uv:u,em:[i/48,a/48,o/48,.125,n/48]}}function Je(e=120){let t=Math.trunc(e*.92),n=Math.trunc(e*.12),{ctx:r}=R(F,t),i=[...ae],a=i.map(e=>Math.ceil(r.measureText(e).actualBoundingBoxRight)),[o,s]=L(a.reduce((e,t)=>e+t,0)+n*(i.length+1),e);s.font=`${t}px ${F}`,s.textBaseline=`middle`;let c=n;i.forEach((t,r)=>{s.fillText(t,c,Math.trunc(e/2)),c+=a[r]+n});let l=s.getImageData(0,0,o.width,o.height).data,u=new Float32Array(o.width*o.height);for(let e=0;e<u.length;e++)u[e]=l[4*e]/255;return{data:u,rows:o.height,cols:o.width}}var z=1920,B=1080,V=[120,250,1740,700],H=[1,.93,.8],U=Math.log2,W=4096,G=4095,Ye=12e3,K=(e,t,n)=>{let r=Math.min(1,Math.max(0,(e-t)/(n-t)));return r*r*(3-2*r)},q=(e,t,n,r=.4,i=.4)=>K(e,t,t+r)*(1-K(e,n-i,n));function J(e,t){if(e<=t[0][0])return t[0][1];for(let n=0;n+1<t.length;n++){let[r,i]=t[n],[a,o]=t[n+1];if(e<a)return i+(o-i)*K(e,r,a)}return t[t.length-1][1]}function Xe(e){let t=J(e,[[0,8],[72,8],[79.5,11],[80,8]]),n=e-.72*t,r=e+.28*t,i=K(e,115.6,116.1)-K(e,123.9,124.4);n+=(116-n)*i,r+=(124-r)*i;let a=J(e,[[0,U(110)],[22.5,U(110)],[24,U(30)],[39,U(30)],[41,U(50)],[72,U(50)],[79,U(30)],[115.6,U(30)],[116.1,U(640)],[123.9,U(640)],[124.4,U(30)]]),o=J(e,[[0,U(7e3)],[22.5,U(7e3)],[24,U(2e4)],[39,U(2e4)],[41,U(3600)],[72,U(3600)],[79,U(2e4)]]);return[n,r,a,o]}var Ze=e=>(e<0||Object.is(e,-0)?`-`:`+`)+Math.abs(e).toFixed(4),Qe=class{gl;env;mono;chords;lead;specTex;sdim;waveTex;wave=new Float32Array(2048);pSpec;pTerrain;pScope;pBlur;pFinal;pNote;pText;pGlyph;vNote;vText;vGlyph;vFull=new Map;nNotes;glyphBuf;glyphData=new Float32Array(Ye*12);nGlyphs=0;atlas;atlasTex;texts=new Map;scene;blur;terrainA=0;constructor(e,t){this.gl=e,this.env=t.env,this.mono=t.mono,this.chords=t.score.chords,this.lead=[...t.score.lead].sort((e,t)=>e.start-t.start);let n=Math.ceil((D-1)/G);this.sdim=[D,W,G,n],this.specTex=e.createTexture(),e.bindTexture(e.TEXTURE_2D_ARRAY,this.specTex),e.texStorage3D(e.TEXTURE_2D_ARRAY,1,e.RG8,W,768,n),e.pixelStorei(e.UNPACK_ALIGNMENT,1);let r=new Uint8Array(W*768*2);for(let i=0;i<n;i++){for(let e=0;e<768;e++)for(let n=0;n<W;n++){let a=(e*D+Math.min(D-1,i*G+n))*2,o=(e*W+n)*2;r[o]=t.spec[a],r[o+1]=t.spec[a+1]}e.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,i,W,768,1,e.RG,e.UNSIGNED_BYTE,r)}k(e,e.TEXTURE_2D_ARRAY,e.LINEAR,e.LINEAR);let i=!!e.getExtension(`OES_texture_float_linear`);this.waveTex=e.createTexture(),e.bindTexture(e.TEXTURE_2D,this.waveTex),e.texStorage2D(e.TEXTURE_2D,1,e.R32F,2048,1),k(e,e.TEXTURE_2D,i?e.LINEAR:e.NEAREST,i?e.LINEAR:e.NEAREST),this.pSpec=new O(e,M,Ne),this.pTerrain=new O(e,M,Pe),this.pScope=new O(e,M,Fe),this.pBlur=new O(e,M,He),this.pFinal=new O(e,M,Ue),this.pNote=new O(e,Ie,Le),this.pText=new O(e,Re,ze),this.pGlyph=new O(e,Be,Ve);let a=this.buffer(new Float32Array([-1,-1,3,-1,-1,3])),o=this.buffer(new Float32Array([0,0,1,0,0,1,1,1]));for(let e of[this.pSpec,this.pTerrain,this.pScope,this.pBlur,this.pFinal])this.vFull.set(e,this.vao([[e.attrib(`in_pos`),a,2,0,0,0]]));let s=this.buildNotes(t.score);this.nNotes=s.length/4;let c=this.buffer(s);this.vNote=this.vao([[this.pNote.attrib(`in_q`),o,2,0,0,0],[this.pNote.attrib(`in_note`),c,4,0,0,1]]),this.vText=this.vao([[this.pText.attrib(`in_q`),o,2,0,0,0]]),this.glyphBuf=e.createBuffer(),e.bindBuffer(e.ARRAY_BUFFER,this.glyphBuf),e.bufferData(e.ARRAY_BUFFER,this.glyphData.byteLength,e.DYNAMIC_DRAW),this.vGlyph=this.vao([[this.pGlyph.attrib(`in_q`),o,2,0,0,0],[this.pGlyph.attrib(`in_rect`),this.glyphBuf,4,48,0,1],[this.pGlyph.attrib(`in_uv`),this.glyphBuf,4,48,16,1],[this.pGlyph.attrib(`in_color`),this.glyphBuf,4,48,32,1]]),this.atlas=qe(),this.atlasTex=Ae(e,this.atlas.canvas,!0);for(let[,,e]of Ce)this.textTex(e,46);for(let[,,e]of we)this.textTex(e,56,.1);this.textTex(Te,132,.22),this.scene=ke(e,z,B),this.blur=[1,2,3].map(t=>({a:ke(e,z>>t,B>>t),b:ke(e,z>>t,B>>t)})),e.enable(e.BLEND)}buffer(e){let t=this.gl,n=t.createBuffer();return t.bindBuffer(t.ARRAY_BUFFER,n),t.bufferData(t.ARRAY_BUFFER,e,t.STATIC_DRAW),n}vao(e){let t=this.gl,n=t.createVertexArray();t.bindVertexArray(n);for(let[n,r,i,a,o,s]of e)n<0||(t.bindBuffer(t.ARRAY_BUFFER,r),t.enableVertexAttribArray(n),t.vertexAttribPointer(n,i,t.FLOAT,!1,a,o),t.vertexAttribDivisor(n,s));return t.bindVertexArray(null),n}buildNotes(e){let t=[],r=(e,r)=>{for(let i of e)t.push(n(i.start),n(i.dur),U(440)+(i.midi-69)/12,r)};for(let t of e.chords)r(t.pad.map(e=>({start:t.start,dur:t.dur,midi:e})),0);return r(e.bass,1),r(e.lead,2),r(e.harmony,2),r(e.pluck,3),r(e.sine,4),new Float32Array(t)}textTex(e,t,n=.06){let r=`${e}|${t}|${n}`,i=this.texts.get(r);if(!i){let a=Ke(e,t,P,n);i={tex:Ae(this.gl,a),w:a.width,h:a.height},this.texts.set(r,i)}return i}full(e){let t=this.gl;t.bindVertexArray(this.vFull.get(e)),t.drawArrays(t.TRIANGLES,0,3)}jp(e,t,n,r,i,a=1,o=`l`,s=H,c=.06){if(i<=.003||!e)return;let l=this.gl,{tex:u,w:d,h:f}=this.textTex(e,r,c);o===`c`&&(t-=d/2),A(l,0,u),this.pText.set({u_res:[z,B],u_rect:[t,n,d,f],u_color:[...s,i],u_wipe:a,u_tex:0}),l.bindVertexArray(this.vText),l.drawArrays(l.TRIANGLE_STRIP,0,4)}monoText(e,t,n,r,i,a=`l`,o=H){if(i<=.003)return;let[s,c,l,u,d]=this.atlas.em.map(e=>e*r),f=[...e];a===`r`?t-=s*f.length:a===`c`&&(t-=s*f.length/2),f.forEach((e,r)=>{let a=this.atlas.uv.get(e);e===` `||!a||this.nGlyphs>=Ye||(this.glyphData.set([t+r*s-u,n-u-d,c,l,...a,...o,i],this.nGlyphs*12),this.nGlyphs++)})}flushGlyphs(){if(!this.nGlyphs)return;let e=this.gl;e.bindBuffer(e.ARRAY_BUFFER,this.glyphBuf),e.bufferSubData(e.ARRAY_BUFFER,0,this.glyphData,0,this.nGlyphs*12),A(e,0,this.atlasTex),this.pGlyph.set({u_res:[z,B],u_tex:0}),e.bindVertexArray(this.vGlyph),e.drawArraysInstanced(e.TRIANGLE_STRIP,0,4,this.nGlyphs),this.nGlyphs=0}envAt(e,t){let n=this.env[e];return n[Math.min(n.length-1,Math.max(0,Math.trunc(t*120)))]}chordAt(e){let n=e/t,r=this.chords.findIndex(e=>e.start<=n&&n<e.start+e.dur);return r<0?[void 0,void 0]:[this.chords[r],this.chords[r+1]]}leadAt(e){let n=e/t;for(let e of this.lead)if(e.start<=n&&n<e.start+e.dur+.1)return U(440)+(e.midi-69)/12;return null}loadWave(t){let n=Math.trunc(t*e),r=t<20||t>=172?e/440:t<24.4?e/110:0;r&&(n=Math.trunc(Math.round(Math.round(n/r)*r)));let i=this.mono,a=this.wave;a.fill(0);let o=Math.max(0,n),s=Math.min(i.length,n+2048);for(let e=o;e<s;e++)a[e-n]=i[e];let c=0;for(let e=Math.max(0,n-4096);e<Math.min(i.length,n+4096);e++)c=Math.max(c,Math.abs(i[e]));let l=.92/Math.max(c,.06);for(let e=0;e<2048;e++)a[e]*=l;let u=this.gl;u.bindTexture(u.TEXTURE_2D,this.waveTex),u.texSubImage2D(u.TEXTURE_2D,0,0,0,2048,1,u.RED,u.FLOAT,a)}frame(e){let t=this.gl,[n,r]=l(`chorus1`),[i,a]=l(`chorus2`),s=Math.max(q(e,n,r+.3,.05,.6),q(e,i,a+.5,.05,.9)),c=Math.max(q(e,79.5,80,.08,.02),q(e,127.75,128,.06,.02)),u=Math.max(q(e,12,80,1.2,.02),q(e,111.7,128,.6,.02),q(e,159.6,177.5,.9,1.6))*(1-c);this.terrainA=s;let d=+(n<=e&&e<r||i<=e&&e<a),f=this.envAt(`kick`,e),p=Xe(e),[m,h,g,_]=p,[,,v,y]=V,b=[U(ue),U(de)];if(this.loadWave(e),t.bindFramebuffer(t.FRAMEBUFFER,this.scene.fbo),t.viewport(0,0,z,B),t.clearColor(0,0,0,1),t.clear(t.COLOR_BUFFER_BIT),t.blendFunc(t.ONE,t.ONE),u>.003){t.viewport(...V),A(t,0,this.specTex,t.TEXTURE_2D_ARRAY);let n=K(e,115.6,116.1)-K(e,123.9,124.4),r=J(e,[[0,.76],[23,.76],[25,.88]])-.14*n;this.pSpec.set({u_spec:0,u_sdim:this.sdim,u_dur:o,u_time:[m,h],u_freq:[g,_],u_ftex:b,u_level:[J(e,[[0,.5],[23,.5],[25,.32]]),r],u_res:[v,y],u_now:e,u_alpha:u,u_grid:.5,u_treble:0}),this.full(this.pSpec);let i=Math.max(q(e,40,79.5,1,.1),q(e,112.2,115.7,.5,.3),q(e,124.3,127.7,.4,.1),q(e,160,176.5,.8,1))*u;i>.003&&(this.pNote.set({u_time:[m,h],u_freq:[g,_],u_res:[v,y],u_now:e,u_alpha:i}),t.bindVertexArray(this.vNote),t.drawArraysInstanced(t.TRIANGLE_STRIP,0,4,this.nNotes)),t.viewport(0,0,z,B)}if(s>.003){A(t,0,this.specTex,t.TEXTURE_2D_ARRAY),A(t,1,this.waveTex);let a=[U(40),U(16e3)],c=this.leadAt(e),l=+(e>=i-1),u=(e-(l?i:n))/(r-n);this.pTerrain.set({u_spec:0,u_sdim:this.sdim,u_wave:1,u_dur:o,u_ftex:b,u_frange:a,u_level:[.44,.9],u_res:[z,B],u_now:e,u_hist:5.5+1.5*l,u_amp:.34+.04*l,u_alpha:s,u_kick:f,u_lead:c===null?-1:(c-a[0])/(a[1]-a[0]),u_lead_amp:c===null?0:this.envAt(`lead`,e),u_warm:l,u_horizon:.57+.02*u,u_sway:(1-l)*.16*Math.sin(2*Math.PI*u),u_valley:l,u_ring:.175+.015*l}),this.full(this.pTerrain)}let x=1-K(e,12,13.2)+K(e,175.8,177.8),ee=K(e,.6,1.8)*(1-.25*(1-x))*(1-s)*(1-c)*(1-K(e,182.3,183.6));if(ee>.003){A(t,0,this.waveTex);let n=[1160*(1-x),1860+60*x,132+408*x,52+(e<100?150:90)*x],r=(1536+-991*x)/2048;this.pScope.set({u_wave:0,u_res:[z,B],u_rect:n,u_span:r,u_alpha:ee,u_color:H}),this.full(this.pScope)}t.blendFunc(t.SRC_ALPHA,t.ONE_MINUS_SRC_ALPHA),this.drawNumbers(e),this.drawAxes(e,u,p),this.drawHud(e),this.drawWords(e),this.flushGlyphs(),t.blendFunc(t.ONE,t.ZERO);let te=this.scene.tex;this.blur.forEach(({a:e,b:n})=>{for(let[r,i,a]of[[te,e,[1/e.w,0]],[e.tex,n,[0,1/n.h]]])t.bindFramebuffer(t.FRAMEBUFFER,i.fbo),t.viewport(0,0,i.w,i.h),A(t,0,r),this.pBlur.set({u_tex:0,u_dir:a}),this.full(this.pBlur);te=n.tex}),t.bindFramebuffer(t.FRAMEBUFFER,null),t.viewport(0,0,z,B),A(t,0,this.scene.tex),this.blur.forEach(({b:e},n)=>A(t,n+1,e.tex)),this.pFinal.set({u_scene:0,u_b1:1,u_b2:2,u_b3:3,u_res:[z,B],u_time:e,u_fade:K(e,0,.8)*(1-K(e,183,183.95)),u_exposure:1+.12*f*d}),this.full(this.pFinal),t.bindVertexArray(null)}drawNumbers(t){let n=q(t,2.4,10.8,1.6,1.6)*.3;if(n<=.003)return;let r=Math.trunc(Math.floor(t*15)/15*e),i=0;for(let e=1010;e>210;e-=46)for(let t=120;t<1800;t+=152){if(!(Math.abs(e-540)<150||e<230&&t<1100||e>950&&t<900)){let a=r+i<this.mono.length?this.mono[r+i]:0;this.monoText(Ze(a),t,e,21,n)}i++}}drawAxes(e,t,n){if(t<=.003)return;let[r,i,a,o]=n,[s,c,l,u]=V;for(let[e,n]of[[55,`55`],[110,`110`],[220,`220`],[440,`440`],[880,`880`],[1760,`1.8k`],[3520,`3.5k`],[7040,`7k`],[14080,`14k`]]){let r=(U(e)-a)/(o-a);r>.02&&r<.98&&this.monoText(n,s-12,c+r*u-6,17,.5*t,`r`)}this.monoText(`Hz`,s-12,c+u+10,15,.35*t,`r`);for(let e=Math.max(0,Math.floor(r/2));e<=Math.floor(i/2);e++){let n=(e*2-r)/(i-r);n>=0&&n<=.985&&e<92&&this.monoText(String(e+1),s+n*l+5,c-24,15,.38*t)}for(let[n,d,f]of Oe){let p=(n-r)/(i-r),m=(U(d)-a)/(o-a);if(e>=n&&p>0&&p<.97&&m>.03&&m<.95){let r=K(e,n,n+.3)*K(p,0,.05)*t;this.monoText(f,s+p*l+8,c+m*u+9,18,.85*r)}}}drawHud(e){let n=K(e,1,2.5)*(1-K(e,176,177.5)),r=Object.keys(a).find(t=>l(t)[0]<=e&&e<l(t)[1])??`tail`,i=e/t;this.monoText(De[r],120,1010,22,.8*n);let o=e.toFixed(3).padStart(7,`0`),s=String(Math.floor(i/4)+1).padStart(3,`0`);this.monoText(`t = ${o} s    bar ${s}.${Math.floor(i%4)+1}    120 BPM    A = 440 Hz`,120,976,17,.42*n*(1-this.terrainA));let[c,u]=this.chordAt(e);if(c){let t=n*K(e,36,36.6);this.monoText(c.name,1860,1e3,40,.92*t,`r`),this.monoText(c.degree+(u?`   → ${u.name}`:``),1860,968,17,.45*t,`r`)}}drawWords(e){for(let[t,n,r,i]of Ce)if(t-.1<=e&&e<=n+.1){let a=q(e,t,n,.3,.6),o=Math.min(1,(e-t)/(.07*[...r].length+.2));this.jp(r,116,118,46,a,o),this.monoText(i,122,84,20,.5*a*K(e,t+.5,t+1.1))}for(let[t,n,r]of we)if(t-.1<=e&&e<=n+.1){let i=q(e,t,n,.3,.8),a=Math.min(1,(e-t)/(.09*[...r].length+.2));this.jp(r,z/2,900,56,i,a,`c`,H,.1)}let t=q(e,176.9,183.4,1.4,.8);this.jp(Te,z/2,700,132,t,1,`c`,H,.22),Ee.forEach((t,n)=>{this.monoText(t,z/2,330-n*42,20,.8*q(e,178.2+.25*n,183.4,1,.8),`c`)})}},Y=e=>document.querySelector(e),X=Y(`#view`),Z=Y(`#loader`),$e=Y(`#log`),et=Y(`.bar span`),tt=Y(`#play`),nt=Y(`#controls`),rt=Y(`#toggle`),Q=Y(`#seek`),it=Y(`#seek span`),at=Y(`#time`),ot=[];function $(e){ot.push(e),$e.textContent=ot.slice(-8).join(`
`)}function st(e){let t=document.createElement(`p`);throw t.className=`error`,t.textContent=e,Z.append(t),Error(e)}var ct=e=>`${Math.floor(e/60)}:${String(Math.floor(e%60)).padStart(2,`0`)}`;async function lt(){X.width=z,X.height=B;let e=X.getContext(`webgl2`,{alpha:!1,antialias:!1,depth:!1,premultipliedAlpha:!1,powerPreference:`high-performance`});e||st(`WebGL2 が使えないため再生できません。`),e.getExtension(`EXT_color_buffer_float`)||st(`このGPUでは EXT_color_buffer_float が使えないため再生できません。`);let t=performance.now(),n=()=>((performance.now()-t)/1e3).toFixed(1).padStart(5);$(`${n()} s  fonts`),await Ge();let r=Je(),i=``,a=await xe(r,({phase:e,label:t,done:r})=>{et.style.width=`${(r*100).toFixed(1)}%`,et.parentElement.setAttribute(`aria-valuenow`,String(Math.round(r*100)));let a=`${n()} s  ${e.padEnd(9)} ${t}`;a!==i&&$(a),i=a});$(`${n()} s  gpu       textures`);let s=new Float32Array(a.master.l.length);for(let e=0;e<s.length;e++)s[e]=(a.master.l[e]+a.master.r[e])/2;let c=new Qe(e,{spec:a.spec,env:a.env,mono:s,score:le()}),l=new Se(a.master);et.style.width=`100%`,$(`${n()} s  ready`);let u=parseFloat(new URLSearchParams(location.hash.slice(1)).get(`t`)??``),d=Number.isFinite(u)?Math.min(o,Math.max(0,u)):0;c.frame(d),tt.hidden=!1,Z.querySelector(`.hint`).hidden=!1,tt.focus();let f=!0,p=0,m=()=>{nt.classList.remove(`idle`),document.body.classList.add(`awake`),clearTimeout(p),p=window.setTimeout(()=>{l.playing&&(nt.classList.add(`idle`),document.body.classList.remove(`awake`))},2500)},h=()=>{rt.textContent=l.playing?`❚❚`:`▶`,rt.setAttribute(`aria-label`,l.playing?`一時停止`:`再生`),document.body.classList.toggle(`playing`,l.playing),f=!0,m()},g=()=>{l.playing?l.pause():l.play(),h()},_=e=>{l.seek(e),f=!0,m()};l.onEnded=h,tt.addEventListener(`click`,()=>{Z.classList.add(`gone`),nt.hidden=!1,l.play(d),h()}),rt.addEventListener(`click`,g),X.addEventListener(`click`,()=>{Z.classList.contains(`gone`)&&g()}),Y(`#fs`).addEventListener(`click`,()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()});let v=e=>{let t=Q.getBoundingClientRect();_((e.clientX-t.left)/t.width*o)};Q.addEventListener(`pointerdown`,e=>{Q.setPointerCapture(e.pointerId),v(e)}),Q.addEventListener(`pointermove`,e=>{Q.hasPointerCapture(e.pointerId)&&v(e)}),window.addEventListener(`pointermove`,m),window.addEventListener(`keydown`,e=>{Z.classList.contains(`gone`)&&(e.key===` `||e.key===`k`?(e.preventDefault(),g()):e.key===`ArrowLeft`?_(l.time()-5):e.key===`ArrowRight`?_(l.time()+5):e.key===`Home`?_(0):e.key===`f`&&Y(`#fs`).click())});let y=()=>{let e=l.time();(l.playing||f)&&(c.frame(e),f=!1,it.style.width=`${e/o*100}%`,Q.setAttribute(`aria-valuenow`,e.toFixed(0)),at.textContent=`${ct(e)} / ${ct(o)}`),requestAnimationFrame(y)};requestAnimationFrame(y)}lt().catch(e=>{if(console.error(e),!Z.querySelector(`.error`)){let t=document.createElement(`p`);t.className=`error`,t.textContent=`準備中に問題が起きました: ${e instanceof Error?e.message:String(e)}`,Z.append(t)}});