{
const $=i=>document.getElementById(i),SR=44100,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),fmtT=s=>{s=Math.max(0,s);return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')},sg=v=>(v>0?'+':v<0?'−':'')+Math.abs(v);
const KEYS=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],keyName=k=>k<12?KEYS[k]+' major':KEYS[k-12]+' minor';

/* ---------- worker ---------- */
let W=null,local=null,jid=0;const jobs={};
try{W=new Worker(URL.createObjectURL(new Blob(['('+DSP+')()'],{type:'text/javascript'})));W.onmessage=({data:d})=>{const j=jobs[d.id];delete jobs[d.id];if(j)d.err?j[1](new Error(d.err)):j[0](d.r)};W.onerror=()=>{W=null;for(const k in jobs){const j=jobs[k];delete jobs[k];j[2]()}}}catch(e){W=null}
const inline=o=>{local=local||DSP();return local[o.op](o)};
const run=o=>W?new Promise((ok,no)=>{const id=++jid;jobs[id]=[ok,no,()=>ok(inline(o))];W.postMessage({...o,id})}):new Promise(r=>setTimeout(()=>r(inline(o)),20));

/* ---------- state ---------- */
const DEF=()=>({a:null,b:null,clips:[],snapA:true,snapB:true,mT:true,mK:true,part:{pitch:0,vol:0,low:140,air:2,verb:18,echo:0},beat:{vol:-2,bass:0,room:45},fx:{speed:100,pitch:0,tape:true,verb:0,size:3},m:{on:true,target:-11,warm:1,bright:1.5,glue:35,fade:false},mk:BEAT.make('dreamy',11)});
let S=DEF();const SRC={a:null,b:null}; // SRC.x={name,buf,peaks,id}
let sel=0,past=[],future=[],last='';
const path=(p,v)=>{const k=p.split('.');let o=S;while(k.length>1)o=o[k.shift()];if(v!==undefined)o[k[0]]=v;return o[k[0]]};
const save=()=>{try{localStorage.setItem('mashdeck1',JSON.stringify(S))}catch(e){}};
function commit(){const j=JSON.stringify(S);if(j!==last){if(last)past.push(last);if(past.length>80)past.shift();last=j;future=[];save()}hist()}
function hist(){$('undo').disabled=!past.length;$('redo').disabled=!future.length}
function travel(from,to){if(!from.length)return;to.push(JSON.stringify(S));last=from.pop();S=JSON.parse(last);save();hist();paint();refresh()}

/* ---------- musical maths ---------- */
const hasA=()=>S.a&&SRC.a,hasB=()=>S.b&&SRC.b;
const gridBpm=()=>hasB()?S.b.bpm:hasA()?S.a.bpm:100,bs=()=>60/gridBpm();
const ratio=()=>{if(!hasA()||!hasB()||!S.mT)return 1;let r=S.b.bpm/S.a.bpm;while(r>1.42)r/=2;while(r<.71)r*=2;return r};
const rel=k=>k<12?k:(k-9)%12;
const keyShift=()=>{if(!hasA()||!hasB()||!S.mK)return 0;let d=(rel(S.b.key)-rel(S.a.key)+24)%12;return d>6?d-12:d};
const partLen=()=>hasA()?(S.a.e-S.a.s)/ratio():0,beatLen=()=>hasB()?S.b.e-S.b.s:0;
const songLen=()=>{const c=hasA()?Math.max(0,...S.clips.map(t=>t*bs()+partLen())):0;return hasB()?beatLen()*S.b.loops:c};
const speed=()=>S.fx.speed/100,pit=()=>2**(S.fx.pitch/12)*(S.fx.tape?speed():1),pk=()=>2**((S.part.pitch+keyShift())/12);

/* ---------- buffers ---------- */
const mk=ch=>{const b=new AudioBuffer({length:Math.max(1,ch[0].length),numberOfChannels:ch.length,sampleRate:SR});ch.forEach((c,i)=>b.copyToChannel(c,i));return b};
const cut=(b,s,e)=>{const i=Math.max(0,Math.round(s*SR)),j=Math.min(b.length,Math.max(i+64,Math.round(e*SR)));return[0,b.numberOfChannels>1?1:0].map(c=>b.getChannelData(c).slice(i,j))};
const cache={a:{},b:{}},cutC={a:{},b:{}},buf={a:null,b:null};
const covers=(k,s,e)=>{const v=SRC[k]&&SRC[k].v;if(!v)return false;if(v.all)return true;const z=v.done.length-1;for(let i=clamp(Math.floor((s*SR-XF)/GEN),0,z);i<=clamp(Math.floor((e*SR+XF)/GEN),0,z);i++)if(!v.done[i])return false;return true};
const vocals=(k,s,e)=>cut(SRC[k].v.buf,s,e),minus=(x,y)=>{for(let c=0;c<2;c++)for(let i=0,p=x[c],q=y[c];i<p.length;i++)p[i]-=q[i];return x};
// The chosen section with everything, vocals only or music only. Uses the AI split when it is ready for this section.
async function section(k){const r=S[k],mode=r.keep||'all',ai=mode!=='all'&&covers(k,r.s,r.e),key=[SRC[k].id,r.s,r.e,mode,ai].join();if(cutC[k].k!==key){let ch=cut(SRC[k].buf,r.s,r.e);if(ai)ch=mode==='voc'?vocals(k,r.s,r.e):minus(ch,vocals(k,r.s,r.e));else if(mode!=='all')ch=(await run({op:'split',ch,mode,sr:SR})).ch;cutC[k]={k:key,ch}}return cutC[k]}
async function prep(){const P=pit(),s=speed(),got={a:null,b:null},al={a:pk()*P/s/ratio(),b:P/s};
 for(const k of['a','b']){if(k==='a'?!(hasA()&&S.clips.length):!hasB())continue;const c=await section(k),key=c.k+'|'+al[k].toFixed(5);if(cache[k].k!==key){const r=await run({op:'stretch',ch:c.ch,a:al[k]});cache[k]={k:key,buf:mk(r.ch)}}got[k]=cache[k].buf}
 return got}

/* ---------- AI separation ---------- */
const CS=1024*255,MG=8192,GEN=CS-2*MG,XF=512;let team=null,job=null;
async function getFile(u,on){const r=await fetch(u);if(!r.ok)throw new Error(u+' '+r.status);if(!r.body||!r.body.getReader)return r.arrayBuffer();const rd=r.body.getReader(),p=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;p.push(value);n+=value.length;on(value.length)}const o=new Uint8Array(n);let q=0;for(const c of p){o.set(c,q);q+=c.length}return o.buffer}
function getTeam(on){if(!team){team=(async()=>{let n=0;const add=v=>{n+=v;on(n)},[js,wasm,m1,m2]=await Promise.all(['vendor/ort.wasm.min.js','vendor/ort-wasm-simd.wasm','models/vocals-1.onnx','models/vocals-2.onnx'].map(u=>getFile(u,add)));
  const whole=new Uint8Array(m1.byteLength+m2.byteLength);whole.set(new Uint8Array(m1));whole.set(new Uint8Array(m2),m1.byteLength);const model=whole.buffer; // the model is stored in two files to stay under GitHub's upload limit
  const src=URL.createObjectURL(new Blob([js,'\n;('+SEP+')()'],{type:'text/javascript'})),phone=matchMedia('(pointer:coarse)').matches,c=navigator.hardwareConcurrency||2,m=navigator.deviceMemory||4,size=phone?1:c>=8&&m>=8?3:c>=4?2:1,out=[];
  for(let i=0;i<size;i++){const w=new Worker(src),q={};let id=0;w.onmessage=({data:d})=>{const j=q[d.id];delete q[d.id];if(j)d.err?j[1](new Error(d.err)):j[0](d.r)};w.onerror=e=>{for(const k in q)q[k][1](new Error(e.message||'worker'))};const ask=(o,t)=>new Promise((a,b)=>{const n=++id;q[n]=[a,b];w.postMessage({...o,id:n},t||[])});
   try{await ask({op:'init',wasm:wasm.slice(0),model});out.push(ask)}catch(e){if(!i)throw e;break}}
  return out})();team.catch(()=>team=null)}return team}
function prog(k,t,f){$(k+'Prog').hidden=t==null;if(t!=null){$(k+'Prog').querySelector('span').textContent=t;if(f!=null)$(k+'Prog').querySelector('i').style.transform=`scaleX(${f})`}}
const blank=b=>{const v=new AudioBuffer({length:b.length,numberOfChannels:2,sampleRate:SR});return{buf:v,ch:[v.getChannelData(0),v.getChannelData(1)],done:new Uint8Array(Math.ceil(b.length/GEN)),all:false}};
function stemPeaks(k){const x=SRC[k],mx=x.max;x.pv=peaks(x.v.buf,mx);x.pi=peaks(x.buf,mx,x.v.buf)}
function finishStems(k){const x=SRC[k];x.v.all=true;x.v.done.fill(1);stemPeaks(k);paint()}
async function separate(k){const x=SRC[k];if(!x||x.v&&x.v.all||job&&job.x===x)return;if(job){$(k+'Note').textContent='The other track is still being separated. This one starts after it.';job.next=k;return}
 const me=job={k,x,stop:false,next:null},v=x.v=x.v||blank(x.buf),todo=()=>[...v.done.keys()].filter(i=>!v.done[i]&&!busy.has(i)),busy=new Set(),live=()=>!me.stop&&SRC[k]===x;let was=false;paint();
 try{prog(k,'Loading the separator…',0);const ts=await getTeam(n=>{if(live())prog(k,`Loading the separator, ${Math.round(n/1e6)} of 41 MB (first time only)`,Math.min(1,n/40.5e6))});
  if(live()){prog(k,'Separating…',0);const t0=performance.now(),h0=v.done.reduce((a,b)=>a+b,0),L=x.buf.getChannelData(0),R=x.buf.getChannelData(x.buf.numberOfChannels>1?1:0);
  await Promise.all(ts.map(async ask=>{for(;;){if(!live())return;const q=todo();if(!q.length)return;const r=S[k],a=(r.s*SR-XF)/GEN,z=(r.e*SR+XF)/GEN,i=q.find(i=>i+1>a&&i<z)??q[0];busy.add(i);
   const p=i*GEN-MG,l=new Float32Array(CS),rr=new Float32Array(CS),s0=Math.max(0,p),e0=Math.min(L.length,p+CS);l.set(L.subarray(s0,e0),s0-p);rr.set(R.subarray(s0,e0),s0-p);
   const o=await ask({op:'chunk',L:l,R:rr},[l.buffer,rr.buffer]);if(SRC[k]!==x)return;
   for(const[c,y]of[[0,o.L],[1,o.R]]){const d=v.ch[c];for(let j=-XF;j<GEN+XF;j++){const q=i*GEN+j;if(q<0||q>=d.length)continue;const f=j<XF&&i?(j+XF)/(2*XF):j>=GEN-XF&&i<v.done.length-1?(GEN+XF-j)/(2*XF):1;d[q]+=y[MG+j]*f}}
   v.done[i]=1;busy.delete(i);const n=v.done.reduce((a,b)=>a+b,0),left=(performance.now()-t0)/(n-h0)*(v.done.length-n)/1000,ok=covers(k,S[k].s,S[k].e);
   prog(k,`${Math.round(n/v.done.length*100)}%, about ${left>90?Math.round(left/60)+' min':Math.max(1,Math.round(left))+' s'} left${ok?'. Your selection is ready':''}`,n/v.done.length);
   if(ok&&!was){was=true;if(S[k].keep!=='all')refresh();if(aud&&aud.wait===k)hear(k,false)}}}))}
  if(live()&&v.done.every(d=>d)){finishStems(k);if(S[k].keep!=='all')refresh();if(aud&&aud.wait===k)hear(k,aud.whole);const n=x.buf.length,o=[0,1].map(c=>{const a=new Int16Array(n),y=v.ch[c];for(let i=0;i<n;i++)a[i]=clamp(Math.round(y[i]*24000),-32768,32767);return a});if(!x.demo)store(k+'v',{n,name:x.name,L:o[0],R:o[1]})}
 }catch(e){console.error(e);if(SRC[k]===x){prog(k,'Using the quick split…',1);const q=await run({op:'split',ch:cut(x.buf,0,x.buf.duration),mode:'voc',sr:SR});if(SRC[k]===x){x.v=blank(x.buf);x.v.quick=true;q.ch.forEach((c,i)=>x.v.ch[i].set(c.subarray(0,x.v.ch[i].length)));finishStems(k);refresh();if(aud&&aud.wait===k)hear(k,aud.whole)}}}
 if(aud&&aud.wait===k)stopAud();job=null;prog(k,null);paint();if(me.next)separate(me.next)}

/* ---------- audio graph, the same for listening and exporting ---------- */
const irs={};
function ir(sec){const k=sec.toFixed(1);if(irs[k])return irs[k];const n=Math.round(SR*sec*1.15),pre=Math.round(SR*.022),b=new AudioBuffer({length:n+pre,numberOfChannels:2,sampleRate:SR});let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/1073741823.5-1;
 for(let c=0;c<2;c++){const d=b.getChannelData(c);let y=0;for(let i=0;i<n;i++){const t=i/n,k2=.62*Math.exp(-3.2*t)+.05;y+=(rnd()-y)*k2;d[i+pre]=y*Math.exp(-6.2*t)*Math.min(1,i/900)}}for(const q in irs)if(Object.keys(irs).length>3)delete irs[q];return irs[k]=b}
const db=v=>10**(v/20);
function build(x,dst,B,from,when,tap){const s=speed(),P=pit(),rt=T=>when+(T-from)/s,len=songLen(),n={src:[]};
 const G=(v=1)=>{const g=x.createGain();g.gain.value=v;return g},F=(t,f,g=0,q=.7)=>{const b=x.createBiquadFilter();b.type=t;b.frequency.value=f;b.gain.value=g;b.Q.value=q;return b},link=(...a)=>{a.reduce((p,c)=>(p.connect(c),c))};
 n.sum=G();n.bus=G();n.bv=G();n.bass=F('lowshelf',110);n.duck=G();n.dip=F('peaking',1700,0,.6);link(n.bv,n.bass,n.dip,n.duck,n.sum);
 n.hp=F('highpass',140);n.air=F('highshelf',7500);n.pc=x.createDynamicsCompressor();n.pc.threshold.value=-20;n.pc.ratio.value=2.5;n.pc.attack.value=.012;n.pc.release.value=.18;n.pv=G();link(n.hp,n.air,n.pc,n.pv,n.sum);
 n.pr=G(0);n.cv1=x.createConvolver();n.cv1.buffer=ir(1.8);link(n.pv,n.pr,n.cv1,n.sum);
 n.ec=G(0);n.dl=x.createDelay(4);n.dl.delayTime.value=clamp(.75*bs()/s,.05,3.9);n.fb=G(.42);n.el=F('lowpass',3200);link(n.pv,n.ec,n.dl,n.el,n.sum);link(n.el,n.fb,n.dl);
 n.wet=G(0);n.dry=G();n.wh=F('highpass',220);n.cv=x.createConvolver();link(n.sum,n.dry,n.bus);link(n.sum,n.wh,n.cv,n.wet,n.bus);
 n.sub=F('highpass',28);n.warm=F('lowshelf',220);n.brt=F('highshelf',6000);n.gl=x.createDynamicsCompressor();n.gl.attack.value=.02;n.gl.release.value=.2;n.gl.knee.value=8;n.end=G();link(n.bus,n.sub,n.warm,n.brt,n.gl,n.end);
 if(tap)n.end.connect(dst);else{n.mg=G();n.lim=x.createDynamicsCompressor();n.lim.threshold.value=-2;n.lim.knee.value=0;n.lim.ratio.value=20;n.lim.attack.value=.001;n.lim.release.value=.08;n.out=G(db(-1.6));link(n.end,n.mg,n.lim,n.out,dst)}
 params(n,x,true);
 const start=(b,r,to,T0,L,off)=>{const o=x.createBufferSource();o.buffer=b;o.playbackRate.value=r;o.connect(to);o.start(rt(Math.max(T0,from)),off/L*b.duration);n.src.push(o)};
 if(B.b)for(let i=0,L=beatLen();i<S.b.loops;i++){const T0=i*L;if(T0+L>from+.005)start(B.b,P,n.bv,T0,L,Math.max(0,from-T0))}
 const iv=[];if(B.a){const L=partLen();for(const t of[...S.clips].sort((a,b)=>a-b)){const T0=t*bs();if(T0>=len-.02||T0+L<=from+.005)continue;const g=G(0),f=.012,a=rt(Math.max(T0,from)),z=rt(Math.min(T0+L,len));g.gain.setValueAtTime(0,a);g.gain.linearRampToValueAtTime(1,a+f);g.gain.setValueAtTime(1,Math.max(a+f,z-.02));g.gain.linearRampToValueAtTime(0,Math.max(a+f+.001,z));g.connect(n.hp);start(B.a,P*pk(),g,T0,L,Math.max(0,from-T0));const l=iv[iv.length-1];if(l&&T0<=l[1]+.3)l[1]=Math.max(l[1],T0+L);else iv.push([T0,T0+L])}}
 const r=S.beat.room/100;if(r&&B.b)for(const[par,lo,hi]of[[n.duck.gain,db(-5*r),1],[n.dip.gain,-8*r,0]]){par.setValueAtTime(iv[0]&&iv[0][0]<=from?lo:hi,when);for(const[a,z]of iv){if(a>from){const t=rt(a);par.setValueAtTime(hi,Math.max(when,t-.06));par.linearRampToValueAtTime(lo,t+.02)}par.setValueAtTime(lo,rt(z));par.linearRampToValueAtTime(hi,rt(z)+.2)}}
 if(S.m.fade&&len){const d=Math.min(6,len/3),a=len-d,v=clamp((len-from)/d,0,1);n.end.gain.setValueAtTime(from>a?v:1,rt(Math.max(a,from)));n.end.gain.linearRampToValueAtTime(0,rt(len))}
 return n}
let mgain=0; // measured gain that reaches the loudness target, in dB
function params(n,x,now){const set=(p,v)=>{if(now)p.value=v;else{p.cancelScheduledValues(x.currentTime);p.setTargetAtTime(v,x.currentTime,.02)}},p=S.part,b=S.beat,f=S.fx,m=S.m;
 set(n.bv.gain,b.vol<=-40?0:db(b.vol));set(n.bass.gain,b.bass);set(n.pv.gain,p.vol<=-40?0:db(p.vol));set(n.hp.frequency,p.low);set(n.air.gain,p.air);set(n.pr.gain,(p.verb/100)**1.4*2.2);set(n.ec.gain,(p.echo/100)*.8);
 const v=f.verb/100;set(n.wet.gain,v**1.4*2.6);set(n.dry.gain,1-.45*v);if(n.sz!==f.size){n.sz=f.size;n.cv.buffer=ir(f.size)}
 set(n.warm.gain,m.on?m.warm:0);set(n.brt.gain,m.on?m.bright:0);set(n.gl.threshold,m.on?-6-m.glue*.2:0);set(n.gl.ratio,m.on?1+m.glue*.025:1);if(n.mg)set(n.mg.gain,m.on?db(clamp(mgain,-24,24)):1)}
const tail=()=>S.m.fade?.1:Math.max(.6,(S.fx.verb?S.fx.size:0),(S.part.verb?1.6:0));

/* ---------- transport ---------- */
let ac=null,an=null,vus=null,live=null,playing=false,pos=0,t0=0,loop=false,aud=null;
function ctx(){if(!ac){ac=new AudioContext({sampleRate:SR,latencyHint:'interactive'});an=ac.createAnalyser();an.fftSize=1024;an.connect(ac.destination);const sp=ac.createChannelSplitter(2);an.connect(sp);vus=[0,1].map(c=>{const v=ac.createAnalyser();v.fftSize=2048;sp.connect(v,c);return v})}ac.resume();return ac}
const now=()=>playing?pos+Math.max(0,ac.currentTime-t0)*speed0:pos;let speed0=1;
function kill(){if(!live)return;const n=live,g=n.out.gain,t=ac.currentTime;live=null;g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(0,t+.03);setTimeout(()=>{n.src.forEach(o=>{try{o.stop()}catch(e){}});n.out.disconnect()},90)}
function start(p){const x=ctx();kill();const g=x.createGain();pos=clamp(p,0,Math.max(0,songLen()-.02));t0=x.currentTime+.06;speed0=speed();live=build(x,an,buf,pos,t0);playing=true;$('play').textContent='Pause'}
function pause(){if(playing)pos=Math.min(now(),songLen());playing=false;kill();$('play').textContent='Play'}
async function toggle(){stopMk();stopAud();if(playing)return pause();ctx();if(!songLen()){say(hasA()?'Add the part to the arrangement first':'Load a song or a beat first');return}await refresh(true);if(pos>=songLen()-.05)pos=0;start(pos)}
function seek(p){p=clamp(p,0,songLen());if(playing)start(p);else pos=p}
function stopAud(){if(aud){(aud.o||[]).forEach(o=>{try{o.stop()}catch(e){}});const k=aud.k;$(k+'Play').textContent='Hear selection';$(k+'Whole').textContent=k==='a'?'Hear whole song':'Hear whole beat';$(k+'Seek').hidden=true;aud=null;drawWave(k)}}
const mixOf={all:[1,0],voc:[0,1],ins:[1,-1]};
// Full track and vocal track play in sync, so switching between them is instant. Music = full minus vocals.
function hear(k,whole,from=0){const x=ctx(),r=S[k],mode=r.keep||'all',src=SRC[k];stopMk();stopAud();pause();$(k+(whole?'Whole':'Play')).textContent='Stop';
 if(mode!=='all'&&!(whole?src.v&&src.v.all:covers(k,r.s,r.e))){aud={k,whole,wait:k};separate(k);return}
 const has=whole?src.v&&src.v.all:covers(k,r.s,r.e),t=x.currentTime+.05,g=x.createGain();g.gain.value=.85;g.connect(an);const L=whole?src.buf.duration:r.e-r.s,gs=[],o=[];
 [whole?src.buf:mk(cut(src.buf,r.s,r.e)),has?whole?src.v.buf:mk(vocals(k,r.s,r.e)):null].forEach((b,i)=>{if(!b)return;const q=x.createBufferSource(),h=x.createGain();q.buffer=b;q.loop=!whole;h.gain.value=mixOf[mode][i];q.connect(h).connect(g);q.start(t,from);gs.push(h);o.push(q)});
 aud={k,whole,o,gs,t:t-from,s:whole?0:r.s,L};const me=aud;if(whole){$(k+'Seek').hidden=false;$(k+'Seek').max=L;o[0].onended=()=>{if(aud===me)stopAud()}}}
const audPos=()=>{const t=Math.max(0,ac.currentTime-aud.t);return aud.s+(aud.whole?Math.min(t,aud.L):t%aud.L)};
function setKeep(k,m){S[k].keep=m;commit();paint();if(m!=='all'&&!(SRC[k].v&&SRC[k].v.all))separate(k);if(aud&&aud.k===k){if(aud.o&&(m==='all'||aud.gs.length>1))aud.gs.forEach((g,i)=>g.gain.setTargetAtTime(mixOf[m][i],ac.currentTime,.015));else hear(k,aud.whole,aud.o&&aud.whole?audPos():0)}refresh()}
async function saveStem(k,m){const n=$(k+'Note'),x=SRC[k],B=[$(k+'SV'),$(k+'SI')];B.forEach(b=>b.disabled=true);try{let ch=cut(x.v.buf,0,x.buf.duration);if(m==='ins')ch=minus(cut(x.buf,0,x.buf.duration),ch);let p=0;for(const c of ch)for(const v of c)p=Math.max(p,Math.abs(v));if(p>.98)for(const c of ch)for(let i=0;i<c.length;i++)c[i]*=.98/p;
  const b=await mp3(ch,p=>n.textContent='Making the MP3… '+Math.round(p*100)+'%'),f=(x.name.replace(/[^\p{L}\p{N} ._-]/gu,'').trim().slice(0,90)||'song')+(m==='voc'?' vocals.mp3':' instrumental.mp3');if(!dls)await Promise.race([dlp,new Promise(r=>setTimeout(r,2500))]);if(!dls)n.textContent='Saving files is not available in this view.';else try{await dls.save({filename:f,data:b});n.textContent='Saved '+f+'.'}catch(e){n.textContent=e&&e.code==='declined'?'Not saved.':'The file could not be saved in this view.'}}catch(e){console.error(e);n.textContent=e.message==='mp3'?'The MP3 encoder could not load. Reload the page.':'That file could not be made, likely from low memory.'}B.forEach(b=>b.disabled=false)}

/* ---------- keep sound in step with the state ---------- */
let tok=0,tm=0,msgT=0;
function say(t,hold){$('busy').textContent=t;clearTimeout(msgT);if(t&&!hold)msgT=setTimeout(()=>$('busy').textContent='',4000)}
async function refresh(quiet){const my=++tok;let slow=setTimeout(()=>say('Matching the audio…',true),120);try{const g=await prep();if(my!==tok)return;buf.a=g.a;buf.b=g.b;if(playing&&!quiet){const p=now();songLen()?start(p<songLen()?p:0):pause()}measureSoon()}catch(e){console.error(e);say('That change could not be applied')}finally{clearTimeout(slow);if($('busy').textContent.startsWith('Match'))say('')}}
let rf=0;const refreshSoon=()=>{clearTimeout(rf);rf=setTimeout(refresh,140)};
const measureSoon=()=>{clearTimeout(tm);tm=setTimeout(measure,500)};
async function measure(){const L=songLen();if(!L||!S.m.on)return;const c=hasA()&&S.clips.length?Math.min(...S.clips)*bs():0,from=clamp(c,0,Math.max(0,L-4)),s=speed(),d=Math.min(24,(L-from)/s);const my=tok;const o=new OfflineAudioContext(2,Math.ceil(d*SR)+1,SR);build(o,o.destination,buf,from,0,true);const r=await o.startRendering(),q=await run({op:'lufs',ch:[r.getChannelData(0).slice(),r.getChannelData(1).slice()],sr:SR});if(my!==tok)return;if(q.lufs>-69)mgain=S.m.target-q.lufs;if(live)params(live,ac)}

/* ---------- waveforms ---------- */
const PK=256;function peaks(b,ref,sub){const n=Math.ceil(b.length/PK),o=new Float32Array(n),L=b.getChannelData(0),R=b.getChannelData(b.numberOfChannels>1?1:0),A=sub&&sub.getChannelData(0),B=sub&&sub.getChannelData(1);let mx=.01;for(let i=0;i<n;i++){let m=0;for(let j=i*PK,z=Math.min(b.length,j+PK);j<z;j+=2){const v=Math.abs(L[j]+R[j]-(A?A[j]+B[j]:0))/2;if(v>m)m=v}o[i]=m;if(m>mx)mx=m}peaks.max=mx;const d=ref||mx;for(let i=0;i<n;i++)o[i]=Math.min(1,o[i]/d);return o}
const pks=k=>{const x=SRC[k],m=S[k].keep;return m==='voc'&&x.pv||m==='ins'&&x.pi||x.peaks};
const V={a:{z:1,p:0},b:{z:1,p:0},t:{z:1,p:0}},dur=k=>k==='t'?Math.max(songLen(),1):SRC[k]?SRC[k].buf.duration:1;
const win=k=>{const D=dur(k),w=D/V[k].z;return[V[k].p*(D-w),w]};
function zoom(k,f,at){const D=dur(k),v=V[k];v.z=clamp(v.z*f,1,Math.max(1,D/2));const w=D/v.z;v.p=D-w>0?clamp((at-w/2)/(D-w),0,1):0;const r=$(k+'Scr');r.hidden=v.z<=1.01;r.value=v.p;draw()}
function cv(c){const r=c.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1),w=Math.round(r.width*d),h=Math.round(r.height*d);if(c.width!==w||c.height!==h){c.width=w;c.height=h}const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,r.width,r.height);return[g,r.width,r.height]}
const COL={a:{bar:'#dfa57f',dim:'#7d5c4a',fill:'#432f26'},b:{bar:'#97bdb0',dim:'#55716b',fill:'#273c3a'}},INK='#e4d9c3',WHEAT='#d9ba76';
function bars(g,pks,x0,x1,tx,mid,h,col){g.fillStyle=col;for(let x=Math.floor(x0/3)*3;x<x1;x+=3){if(x<x0)continue;const i=Math.floor(tx(x)*SR/PK),j=Math.max(i+1,Math.floor(tx(x+3)*SR/PK));let m=0;for(let q=Math.max(0,i);q<j&&q<pks.length;q++)if(pks[q]>m)m=pks[q];const y=Math.max(1,m*h);g.fillRect(x,mid-y,2,2*y)}}
function drawWave(k){const c=$(k+'Wave');if(!SRC[k]){cv(c);return}const[g,w,h]=cv(c),[v0,vw]=win(k),r=S[k],X=t=>(t-v0)/vw*w,tx=x=>v0+x/w*vw,xs=X(r.s),xe=X(r.e);
 const C=COL[k];g.fillStyle=C.fill;g.fillRect(xs,0,xe-xs,h);
 const b=60/r.bpm,px=b/vw*w,step=px>9?1:px*4>9?4:px*16>9?16:64;g.globalAlpha=.24;g.fillStyle=INK;for(let i=Math.ceil((v0-r.s)/b/step)*step;r.s+i*b<v0+vw;i+=step){const x=X(r.s+i*b),bar=i%(step*4)===0;g.fillRect(x,bar?0:h-10,1,bar?h:10)}g.globalAlpha=1;
 const pq=pks(k),H=h/2-8;bars(g,pq,0,Math.min(w,xs),tx,h/2,H,C.dim);bars(g,pq,Math.max(0,xe),w,tx,h/2,H,C.dim);bars(g,pq,Math.max(0,xs),Math.min(w,xe),tx,h/2,H,C.bar);
 g.fillStyle=INK;for(const x of[xs,xe]){g.fillRect(x-2,0,4,h);g.beginPath();g.arc(x,h/2,8,0,7);g.fill()}
 if(aud&&aud.k===k&&aud.o){const t=audPos();g.fillStyle=WHEAT;g.fillRect(X(t)-1,0,3,h)}}
function drawTl(){const[g,w,h]=cv($('tl')),L=songLen();if(!L)return;const[v0,vw]=win('t'),X=t=>(t-v0)/vw*w,b=bs()*4,px=b/vw*w;let st=1;while(px*st<34)st*=2;
 g.font='500 13px Lexend,sans-serif';for(let i=Math.floor(v0/b/st)*st;i*b<v0+vw;i+=st){const x=X(i*b);g.fillStyle='#3d372e';g.fillRect(x,20,1,h);g.fillStyle='#b9ad96';g.fillText(i+1,x+3,14)}
 if(hasB()){const bl=beatLen(),off=S.b.s;for(let i=0;i<S.b.loops;i++){const a=X(i*bl),z=X((i+1)*bl);if(z<0||a>w)continue;g.fillStyle=COL.b.bar;g.globalAlpha=.16;g.fillRect(a+1,98,z-a-2,h-102);g.globalAlpha=1;bars(g,pks('b'),Math.max(0,a+1),Math.min(w,z-1),x=>off+v0+x/w*vw-i*bl,98+(h-102)/2,(h-108)/2,COL.b.bar)}}
 if(hasA()){const pl=partLen(),q=ratio();for(const t of S.clips){const T=t*bs(),a=X(T),z=X(Math.min(T+pl,L));if(z<0||a>w)continue;g.fillStyle=COL.a.bar;g.globalAlpha=.18;g.fillRect(a,24,z-a,66);g.globalAlpha=1;bars(g,pks('a'),Math.max(0,a+3),Math.min(w,z-3),x=>S.a.s+(v0+x/w*vw-T)*q,57,27,COL.a.bar)}}
 const x=X(now());g.fillStyle=WHEAT;g.fillRect(x-1,0,3,h)}
function clipEls(){const box=$('clips');if(!hasA()){box.replaceChildren();return}const[v0,vw]=win('t'),pl=partLen(),L=songLen();while(box.children.length>S.clips.length)box.lastChild.remove();while(box.children.length<S.clips.length){const b=document.createElement('button');b.className='clip';box.append(b)}
 S.clips.forEach((t,i)=>{const b=box.children[i],T=t*bs();b.style.left=(T-v0)/vw*100+'%';b.style.width=(Math.min(T+pl,L)-T)/vw*100+'%';b.classList.toggle('on',i===sel);b.dataset.i=i;b.setAttribute('aria-label','Part at bar '+(Math.floor(t/4)+1)+'. Arrow keys move it, Delete removes it.')})}
function draw(){drawWave('a');drawWave('b');drawTl();clipEls()}

/* select on the source waveforms */
const snapT=(k,t)=>{const r=S[k],D=dur(k);if(S[k==='a'?'snapA':'snapB']){const b=60/r.bpm;t=r.off+Math.round((t-r.off)/b)*b;if(t<0)t+=b;if(t>D)t-=b}return clamp(t,0,D)};
for(const k of['a','b']){const c=$(k+'Wave');let d=null;const at=e=>{const r=c.getBoundingClientRect(),[v0,vw]=win(k);return v0+clamp((e.clientX-r.left)/r.width,0,1)*vw};
 c.onpointerdown=e=>{if(!SRC[k])return;const t=at(e),r=S[k],[,vw]=win(k),near=14/c.clientWidth*vw;d=Math.abs(t-r.s)<near?{m:'s'}:Math.abs(t-r.e)<near?{m:'e'}:t>r.s&&t<r.e?{m:'v',o:t-r.s,l:r.e-r.s}:{m:'n',t:snapT(k,t),x:e.clientX};c.setPointerCapture(e.pointerId)};
 c.onpointermove=e=>{if(!SRC[k])return;if(!d){const t=at(e),r=S[k],[,vw]=win(k),n=14/c.clientWidth*vw;c.style.cursor=Math.abs(t-r.s)<n||Math.abs(t-r.e)<n?'ew-resize':t>r.s&&t<r.e?'grab':'crosshair';return}
  const r=S[k],t=at(e),mn=S[k==='a'?'snapA':'snapB']?60/r.bpm:.1;if(d.m==='s')r.s=Math.min(snapT(k,t),r.e-mn);else if(d.m==='e')r.e=Math.max(snapT(k,t),r.s+mn);else if(d.m==='v'){r.s=clamp(snapT(k,t-d.o),0,Math.max(0,dur(k)-d.l));r.e=r.s+d.l}else{if(Math.abs(e.clientX-d.x)<5)return;const u=snapT(k,t);r.s=Math.min(d.t,u);r.e=Math.max(d.t,u);if(r.e-r.s<mn)r.e=Math.min(dur(k),r.s+mn)}d.ch=1;r.s=Math.max(0,r.s);paint()};
 c.onpointerup=c.onpointercancel=()=>{if(d&&d.ch){after(k)}d=null};
 c.onwheel=e=>{if(!SRC[k]||!(e.ctrlKey||e.metaKey||e.shiftKey))return;e.preventDefault();if(e.shiftKey){V[k].p=clamp(V[k].p+(e.deltaY||e.deltaX)/3000,0,1);$(k+'Scr').value=V[k].p;draw()}else zoom(k,e.deltaY<0?1.25:.8,at(e))}}
function after(k){commit();stopAud();refresh()}

/* move blocks on the timeline */
{let d=null;const box=$('clips'),lane=$('lane'),bt=e=>{const r=lane.getBoundingClientRect(),[v0,vw]=win('t');return(v0+(e.clientX-r.left)/r.width*vw)/bs()};
box.onpointerdown=e=>{const b=e.target.closest('.clip');if(!b)return;sel=+b.dataset.i;d={i:sel,o:bt(e)-S.clips[sel],w:JSON.stringify(S.clips)};b.setPointerCapture(e.pointerId);clipEls();ends()};
box.onpointermove=e=>{if(!d)return;S.clips[d.i]=lim(Math.round(bt(e)-d.o));drawTl();clipEls()};
box.onpointerup=box.onpointercancel=()=>{if(d&&d.w!==JSON.stringify(S.clips)){commit();refresh()}d=null};
box.onfocusin=e=>{const b=e.target.closest('.clip');if(b&&!d){sel=+b.dataset.i;clipEls();ends()}};
box.onkeydown=e=>{const m={ArrowLeft:-1,ArrowRight:1}[e.key];if(m){e.preventDefault();S.clips[sel]=lim(S.clips[sel]+m*(e.shiftKey?4:1));paint();commit();refreshSoon()}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();$('del').click()}};
$('tl').onpointerdown=e=>{if(songLen())seek(bt(e)*bs());draw()}}
const lim=t=>clamp(t,0,hasB()?Math.max(0,Math.ceil(songLen()/bs()-.01)-1):999);
const ends=()=>{const n=hasA()&&S.clips.length&&sel>=0&&sel<S.clips.length;$('del').disabled=!n;$('rep').disabled=!n;$('add').disabled=!hasA()};
$('add').onclick=()=>{S.clips.push(hasB()||!S.clips.length?lim(Math.round(now()/bs())):Math.round(songLen()/bs()));sel=S.clips.length-1;paint();commit();refresh()};
$('rep').onclick=()=>{const n=Math.max(1,Math.round(partLen()/bs()));let t=S.clips[sel]+n;while(S.clips.includes(t))t+=n;if(hasB()&&t*bs()>=songLen()-.05){say('No room after this block. Repeat the beat more times.');return}S.clips.push(t);sel=S.clips.length-1;paint();commit();refresh()};
$('del').onclick=()=>{S.clips.splice(sel,1);sel=Math.max(0,sel-1);paint();commit();refresh()};

/* ---------- controls ---------- */
const dB=v=>v<=-40?'Off':sg(v)+' dB',pc=v=>v+'%',st=v=>v?sg(v)+' st':'0';
const SL={vibe:[['fx.speed','Speed',50,150,1,pc,1],['fx.pitch','Pitch',-12,12,.5,st,1],['fx.verb','Reverb',0,100,1,pc],['fx.size','Room size',.5,8,.5,v=>v+' s']],
sPart:[['part.vol','Volume',-40,12,.5,dB],['part.pitch','Pitch',-12,12,.5,st,1],['part.low','Cut lows below',20,600,10,v=>v+' Hz'],['part.air','Air',-6,10,.5,dB],['part.verb','Reverb',0,100,1,pc],['part.echo','Echo',0,100,1,pc]],
sBeat:[['beat.vol','Volume',-40,12,.5,dB],['beat.bass','Bass',-10,10,.5,dB],['beat.room','Make room for the part',0,100,1,pc,1]],
sMk:[['mk.v.drums','Drums',-40,6,1,dB],['mk.v.bass','808',-40,6,1,dB],['mk.v.chords','Chords',-40,6,1,dB],['mk.v.mel','Melody',-40,6,1,dB],['mk.fx.drive','808 grit',0,100,1,pc],['mk.fx.decay','808 length',0,100,1,pc],['mk.fx.verb','Space',0,100,1,pc],['mk.fx.wob','Tape wobble',0,100,1,pc],['mk.fx.swing','Swing',0,100,1,pc]],
sMst:[['m.warm','Warmth',-6,6,.5,dB],['m.bright','Brightness',-6,6,.5,dB],['m.glue','Glue',0,100,1,pc]]};
for(const box in SL){$(box).innerHTML=SL[box].map(([p,l,a,b,s])=>`<label class="sl" for="r-${p}"><b>${l}</b><output id="o-${p}"></output><input type="range" id="r-${p}" min="${a}" max="${b}" step="${s}"></label>`).join('');
 for(const[p,,,,,,re]of SL[box]){const i=$('r-'+p);i.oninput=()=>{path(p,+i.value);if(p.startsWith('mk.')){lbl();kDirty();if(mkn)BEAT.params(mkn.n,S.mk);return}if(p==='part.pitch'||re)fitText();lbl();if(re)refreshSoon();else{if(live)params(live,ac);measureSoon()}};i.onchange=commit;i.ondblclick=()=>{i.value=p.split('.').reduce((o,k)=>o[k],DEF());i.oninput();commit()}}}
const PRE=[['Clean',{speed:100,pitch:0,tape:true,verb:0,size:3}],['Slowed + reverb',{speed:85,pitch:0,tape:true,verb:34,size:4}],['Super slowed',{speed:72,pitch:0,tape:true,verb:46,size:6}],['Sped up',{speed:122,pitch:0,tape:true,verb:10,size:2}],['Deep, same speed',{speed:100,pitch:-3,tape:true,verb:18,size:3}],['Slow, same pitch',{speed:85,pitch:0,tape:false,verb:28,size:4}]];
$('pre').innerHTML=PRE.map((p,i)=>`<button data-i="${i}" id="pre${i}">${p[0]}</button>`).join('');$('pre').onclick=e=>{const b=e.target.closest('button');if(!b)return;S.fx={...PRE[b.dataset.i][1]};paint();commit();refresh()};
function lbl(){for(const box in SL)for(const[p,,,,,f]of SL[box]){$('o-'+p).textContent=f(path(p));const i=$('r-'+p);i.style.setProperty('--p',(path(p)-i.min)/(i.max-i.min)*100+'%')}PRE.forEach((p,i)=>$('pre'+i).setAttribute('aria-pressed',Object.keys(p[1]).every(k=>p[1][k]===S.fx[k])))}
const chk=(id,get,set,re=true)=>{$(id).onchange=e=>{set(e.target.checked);paint();commit();re?refresh():(live&&params(live,ac),measureSoon())}};
chk('mT',0,v=>S.mT=v);chk('mK',0,v=>S.mK=v);chk('tape',0,v=>S.fx.tape=v);chk('mOn',0,v=>S.m.on=v,false);chk('fo',0,v=>S.m.fade=v);chk('aSnap',0,v=>S.snapA=v,false);chk('bSnap',0,v=>S.snapB=v,false);
$('mT2').onchange=e=>{S.m.target=+e.target.value;commit();measureSoon()};
const LEN=[1,2,4,8,16,32,64,128];
for(const k of['a','b']){$(k+'Key').innerHTML=Array.from({length:24},(_,i)=>`<option value="${i}">${keyName(i)}</option>`).join('');$(k+'Len').innerHTML='<option value="0" id="'+k+'Cus"></option>'+LEN.map(n=>`<option value="${n}">${n===1?'1 bar':n+' bars'}</option>`).join('')+'<option value="-1">To the end</option>';
 const mv=d=>{const r=S[k],L=r.e-r.s,st=S[k==='a'?'snapA':'snapB']?60/r.bpm:.01;r.s=clamp(r.s+d*st,0,Math.max(0,dur(k)-L));r.e=r.s+L;paint();commit();stopAud();refreshSoon()};$(k+'L').onclick=()=>mv(-1);$(k+'R').onclick=()=>mv(1);
 $(k+'Len').onchange=e=>{const v=+e.target.value,r=S[k],b=240/r.bpm;if(v>0)r.e=Math.min(dur(k),r.s+v*b);else if(v<0)r.e=r.s+Math.max(1,Math.floor((dur(k)-r.s)/b+.02))*b;r.e=Math.min(r.e,dur(k));paint();after(k)};
 const bpm=v=>{if(!(v>=40&&v<=240)){paint();return}S[k].bpm=Math.round(v*100)/100;paint();after(k)};$(k+'Bpm').onchange=e=>bpm(+e.target.value);$(k+'Half').onclick=()=>bpm(S[k].bpm/2);$(k+'Dbl').onclick=()=>bpm(S[k].bpm*2);
 $(k+'Key').onchange=e=>{S[k].key=+e.target.value;paint();after(k)};$(k+'Play').onclick=()=>aud&&aud.k===k&&!aud.whole?stopAud():hear(k,false);$(k+'Whole').onclick=()=>aud&&aud.k===k&&aud.whole?stopAud():hear(k,true);$(k+'Seek').oninput=e=>hear(k,true,Math.min(+e.target.value,dur(k)-.05));$(k+'Stem').onclick=e=>{const b=e.target.closest('[data-m]');if(b&&S[k])setKeep(k,b.dataset.m)};$(k+'Stop').onclick=()=>{if(job){job.stop=true;if(aud&&aud.wait)stopAud();prog(k,'Stopping…')}};$(k+'SV').onclick=()=>saveStem(k,'voc');$(k+'SI').onclick=()=>saveStem(k,'ins');const mid=()=>(S[k].s+S[k].e)/2;$(k+'In').onclick=()=>zoom(k,2,mid());$(k+'Out').onclick=()=>zoom(k,.5,mid());
 $(k+'Clear').onclick=()=>{stopAud();SRC[k]=null;S[k]=null;cache[k]={};cutC[k]={};store(k,null);store(k+'v',null);past=[];last='';commit();paint();refresh()};
 $(k+'File').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)load(k,f)};
 const sec=$(k.toUpperCase());sec.ondragover=e=>{e.preventDefault();sec.classList.add('drop')};sec.ondragleave=e=>{if(!sec.contains(e.relatedTarget))sec.classList.remove('drop')};sec.ondrop=e=>{e.preventDefault();sec.classList.remove('drop');const f=e.dataTransfer.files[0];if(f)load(k,f)}}
$('bLoops').innerHTML=[1,2,3,4,5,6,8,10,12,16,24,32].map(n=>`<option value="${n}">${n===1?'Once':n+' times'}</option>`).join('');$('bLoops').onchange=e=>{S.b.loops=+e.target.value;trim();paint();after('b')};
$('tIn').onclick=()=>zoom('t',2,now());$('tOut').onclick=()=>zoom('t',.5,now());for(const k of['a','b','t'])$(k+'Scr').oninput=e=>{V[k].p=+e.target.value;draw()};
function trim(){if(hasB())S.clips=S.clips.filter(t=>t*bs()<songLen()-.05);sel=clamp(sel,0,Math.max(0,S.clips.length-1))}
function fitText(){let t='';if(hasA()&&hasB()){const r=ratio(),k=keyShift(),n=v=>Math.round(v*10)/10;t=(S.mT?Math.abs(r-1)<.003?'Tempos already match':`Part tempo ${n(S.a.bpm)} → ${n(S.a.bpm*r)} BPM`:'Part keeps its own tempo')+', '+(S.mK?k?`key moved ${sg(k)} semitone${Math.abs(k)>1?'s':''}`:'keys already fit':'key not matched')+'.';if(S.mT&&(r>1.25||r<.8))t+=' That is a big stretch, so expect some smearing.'}else t=hasA()?'No beat loaded. The part plays on its own.':hasB()?'Only this track is loaded. You can still slow it and add reverb.':'Load a song and a beat to start.';$('fit').textContent=t}
const short=t=>t.length>30?t.slice(0,29)+'…':t;
function paint(){paintMk();$('lA').textContent=hasA()?short(SRC.a.name):'No song yet';$('lB').textContent=hasB()?'on '+short(SRC.b.name):'No beat yet';for(const k of['a','b']){const h=!!(S[k]&&SRC[k]);$(k+'Empty').hidden=h;$(k+'Ctl').hidden=$(k+'Stem').hidden=!h;$(k+'Play').disabled=$(k+'Whole').disabled=$(k+'Clear').disabled=!h;$(k+'Name').textContent=h?SRC[k].name:'';$(k+'Note').textContent='';if(!h){$(k+'Scr').hidden=true;continue}
  const r=S[k],v=SRC[k].v;for(const[m,i]of[['all','All'],['voc','Voc'],['ins','Ins']])$(k+i).setAttribute('aria-pressed',(r.keep||'all')===m);$(k+'Save').hidden=!(v&&v.all);const on=job&&job.k===k&&job.x===SRC[k];if(!on)$(k+'Prog').hidden=true;$(k+'Note').textContent=r.keep&&r.keep!=='all'&&v&&v.quick?'The AI separator could not run here, so this is a rougher split. Try a desktop browser for a cleaner one.':r.keep&&r.keep!=='all'&&!on&&!(v&&v.all)?'Separation has not finished, so parts of this track use a rougher split. Press Vocals or Instrumental to continue.':'';const bars=(r.e-r.s)*r.bpm/240,hit=LEN.find(n=>Math.abs(n-bars)<.03);$(k+'Cus').textContent=Math.round(bars*100)/100+' bars';$(k+'Cus').hidden=!!hit;$(k+'Len').value=hit||0;$(k+'Bpm').value=r.bpm;$(k+'Key').value=r.key;const sn=S[k==='a'?'snapA':'snapB'];$(k+'Snap').checked=sn;$(k+'L').title=$(k+'R').title=sn?'Moves by 1 beat':'Moves by 10 ms'}
 if(hasB()){$('bLoops').value=S.b.loops;if(Math.abs((S.b.e-S.b.s)*S.b.bpm/60%1-.5)<.45&&S.b.loops>1)$('bNote').textContent+=' This selection is not a whole number of beats, so the repeat may stumble.'}
 $('mT').checked=S.mT;$('mK').checked=S.mK;$('tape').checked=S.fx.tape;$('mOn').checked=S.m.on;$('mT2').value=S.m.target;$('fo').checked=S.m.fade;for(const b in SL)for(const[p]of SL[b])$('r-'+p).value=path(p);lbl();fitText();ends();hist();draw()}

/* ---------- loading ---------- */
const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open('mashdeck',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>ok(r.result);r.onerror=no});
async function store(k,v){try{const d=await idb(),t=d.transaction('f','readwrite').objectStore('f');v?t.put(v,k):t.delete(k)}catch(e){}}
async function fetchF(k){try{const d=await idb();return await new Promise(ok=>{const r=d.transaction('f').objectStore('f').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null)})}catch(e){return null}}
const decode=async f=>new OfflineAudioContext(2,1,SR).decodeAudioData(await f.arrayBuffer());let fid=0;
const put=(k,name,b)=>{const p=peaks(b);cache[k]={};cutC[k]={};SRC[k]={name,buf:b,peaks:p,max:peaks.max,id:++fid};V[k]={z:1,p:0};$(k+'Scr').hidden=true};
function place(fresh){const pb=Math.max(4,Math.round(partLen()/bs()/4)*4);trim();if(fresh||!S.clips.length)S.clips=hasA()?[16,16+2*pb,16+3*pb,16+5*pb].filter(t=>!hasB()||(t+pb)*bs()<=songLen()+.1):[];if(hasA()&&!S.clips.length)S.clips=[0]}
async function load(k,f){stopMk();stopAud();pause();$(k+'Name').textContent='Reading '+f.name+'…';let b;try{b=await decode(f)}catch(e){paint();$(k+'Note').textContent='Could not read '+f.name+'. Use an MP3, WAV, M4A, FLAC or OGG file saved on this device.';return}
 if(b.duration<1){paint();$(k+'Note').textContent=f.name+' is shorter than a second.';return}
 $(k+'Name').textContent='Finding the tempo and key…';const c=cut(b,Math.max(0,b.duration/2-50),Math.min(b.duration,b.duration/2+50)),m=c[0];for(let i=0;i<m.length;i++)m[i]=(m[i]+c[1][i])/2;const r=await run({op:'analyze',m,sr:SR});
 const t1=Math.max(0,b.duration/2-50),bt=60/r.bpm,off=(t1+r.off)%bt;put(k,f.name.replace(/\.[^.]+$/,''),b);store(k,{name:f.name,blob:f});store(k+'v',null);$('demo').hidden=!Object.values(SRC).some(s=>s&&s.demo);
 const D=b.duration,s=k==='a'?off+Math.round((D*.3-off)/bt/4)*4*bt:off,st0=Math.max(0,s),nb=Math.max(1,Math.floor((D-st0)/bt/4+.02))*4,e=Math.min(D,st0+(k==='a'?Math.min(16,nb):nb)*bt);
 S[k]={s:st0,e,bpm:r.bpm,off,key:r.key,keep:'all',...(k==='a'?{}:{loops:1})};if(k==='b'){const L=e-st0;S.b.loops=[1,2,3,4,5,6,8,10,12,16,24,32].find(n=>n*L>=75)||32}
 place(k==='b');sel=0;pos=0;V.t={z:1,p:0};$('tScr').hidden=true;past=[];last='';commit();paint();$(k+'Note').textContent=`Found ${r.bpm} BPM and ${keyName(r.key)}. If the lines miss the beat, correct the tempo or move the selection.`;refresh()}

/* sample tracks, synthesised so nothing has to be downloaded */
async function demo(){const mkx=s=>new OfflineAudioContext(2,Math.round(s*SR),SR),hz=n=>440*2**((n-69)/12),env=(g,t,a,p,d,r)=>{g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(p,t+a);g.gain.setValueAtTime(p,t+d);g.gain.linearRampToValueAtTime(0,t+d+r)};
 const nz=x=>{const b=x.createBuffer(1,SR,SR),d=b.getChannelData(0);let q=3;for(let i=0;i<SR;i++)d[i]=(q=q*16807%2147483647)/1073741823.5-1;return b};
 const kick=(x,o,t,v=.8)=>{const s=x.createOscillator(),g=x.createGain();s.frequency.setValueAtTime(150,t);s.frequency.exponentialRampToValueAtTime(46,t+.09);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+.32);s.connect(g).connect(o);s.start(t);s.stop(t+.34)};
 const hit=(x,o,n,t,f,d,v,q=.8,ty='highpass')=>{const s=x.createBufferSource(),h=x.createBiquadFilter(),g=x.createGain();s.buffer=n;h.type=ty;h.frequency.value=f;h.Q.value=q;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(h).connect(g).connect(o);s.start(t,(t*7.3)%.5,d+.02)};
 const tone=(x,o,n,t,d,ty,v,cut,pan=0,a=.02,r=.1)=>{const s=x.createOscillator(),f=x.createBiquadFilter(),g=x.createGain(),p=x.createStereoPanner();s.type=ty;s.frequency.value=hz(n);s.detune.value=pan*9;f.type='lowpass';f.frequency.value=cut;p.pan.value=pan;env(g,t,a,v,d,r);s.connect(f).connect(g).connect(p).connect(o);s.start(t);s.stop(t+d+r+.02)};
 const q=60/78,A=mkx(48*q),VX=mkx(48*q),na=nz(A);
 [[57,60,64],[53,57,60],[48,55,64],[55,59,62]].forEach((c,i)=>{for(let r=0;r<3;r++){const t=(r*4+i)*4*q;for(const n of c)for(const p of[-.8,.8])tone(A,A.destination,n,t,3.7*q,'sawtooth',.045,1100,p,.15,.3);tone(A,A.destination,c[0]-12,t,3.6*q,'triangle',.22,500)}});
 for(let b=0;b<48;b++){if(b%2===0)kick(A,A.destination,b*q,.4);else hit(A,A.destination,na,b*q,1800,.14,.13);hit(A,A.destination,na,(b+.5)*q,8000,.05,.06)}
 const voc=[[0,1,76],[1,.5,74],[1.5,1.5,72],[3,1,69],[4,1.5,72],[5.5,.5,74],[6,2,69],[8,1,76],[9,1,79],[10,1.5,76],[11.5,.5,74],[12,1,74],[13,.5,72],[13.5,2.2,71]];
 for(const b0 of[16,32])for(const[t,d,n]of voc){const s=VX.createOscillator(),l=VX.createOscillator(),lg=VX.createGain(),g=VX.createGain(),T=(b0+t)*q;s.type='sawtooth';s.frequency.setValueAtTime(hz(n)*.965,T);s.frequency.exponentialRampToValueAtTime(hz(n),T+.07);l.frequency.value=5.4;lg.gain.setValueAtTime(0,T);lg.gain.linearRampToValueAtTime(18,T+d*q);l.connect(lg).connect(s.detune);env(g,T,.05,1,d*q-.05,.09);for(const[f,v,Q]of[[720,.34,5],[1150,.24,7],[2700,.12,9]]){const b=VX.createBiquadFilter(),k=VX.createGain();b.type='bandpass';b.frequency.value=f;b.Q.value=Q;k.gain.value=v;s.connect(b).connect(k).connect(g)}g.connect(VX.destination);s.start(T);l.start(T);s.stop(T+d*q+.1);l.stop(T+d*q+.1)}
 const w=60/88,B=mkx(32*w),nb=nz(B),bus=B.destination,rt=[36,36,32,34,36,36,32,31];
 for(let b=0;b<8;b++){const t=b*4*w;for(const k of[0,.75,2.5])kick(B,bus,t+k*w,.75);if(b%2)kick(B,bus,t+3.5*w,.6);for(const k of[1,3]){hit(B,bus,nb,t+k*w,1500,.17,.36);hit(B,bus,nb,t+k*w,220,.1,.4,2,'bandpass')}for(let h=0;h<16;h++)hit(B,bus,nb,t+(h+(h%2?.14:0))*w/4,9000,h%4===2?.12:.035,h%2?.07:.12);
  tone(B,bus,rt[b],t,.65*w,'sine',.42,900,0,.008,.08);tone(B,bus,rt[b],t+2.5*w,1.2*w,'sine',.4,900,0,.008,.15);const c=[[60,63,67,70],[60,63,67,70],[56,60,63,67],[58,62,65,68]][b%4];c.forEach((n,i)=>{tone(B,bus,n,t+(.02*i)*w,1.6*w,'triangle',.07,2600,i%2?.5:-.5,.006,.6);tone(B,bus,n+12,t+(2+.5*(i%3))*w,.2,'sine',.035,4000,i%2?-.6:.6,.004,.5)})}
 const[a,b,v]=await Promise.all([A.startRendering(),B.startRendering(),VX.startRendering()]);for(let c=0;c<2;c++){const x=a.getChannelData(c),y=v.getChannelData(c);for(let i=0;i<x.length;i++)x[i]+=y[i]}return{a,b,v}}
function sampleStems(k,v){const x=SRC[k];x.v=blank(x.buf);if(v)for(let c=0;c<2;c++)x.v.ch[c].set(v.getChannelData(c));x.v.all=true;x.v.done.fill(1);stemPeaks(k);x.demo=1}
async function boot(){let saved=null;try{saved=JSON.parse(localStorage.getItem('mashdeck1'))}catch(e){}
 const d=DEF();if(saved&&saved.fx)for(const k in d)S[k]=d[k]&&typeof d[k]==='object'&&!Array.isArray(d[k])?{...d[k],...saved[k]}:saved[k]??d[k];
 let left={};for(const k of['a','b'])if(S[k]&&S[k].made){try{putMade(S[k].name||'My beat',await BEAT.render(JSON.parse(S[k].made),SR))}catch(e){console.error(e);S[k]=null;left[k]=1}}else if(S[k]&&!S[k].demo){const f=await fetchF(k);let b=null;if(f)try{b=await decode(f.blob)}catch(e){}if(b){put(k,f.name.replace(/\.[^.]+$/,''),b);const q=await fetchF(k+'v');if(q&&q.n===b.length&&q.name===SRC[k].name){const v=SRC[k].v=blank(b);[q.L,q.R].forEach((c,j)=>{for(let i=0;i<c.length;i++)v.ch[j][i]=c[i]/24000});v.all=true;v.done.fill(1);stemPeaks(k)}}else{S[k]=null;left[k]=1}}
 const fresh=!saved||!saved.fx||(!S.a&&!S.b&&(left.a||left.b));if(fresh||S.a?.demo||S.b?.demo){const t=await demo();if(fresh||S.a?.demo){put('a','Sample song',t.a);sampleStems('a',t.v)}if(fresh||S.b?.demo){put('b','Sample beat',t.b);sampleStems('b')}$('demo').hidden=false;
  if(fresh){const q=60/78,w=60/88;S=DEF();S.a={s:16*q,e:32*q,bpm:78,off:0,key:21,keep:'all',demo:1};S.b={s:0,e:32*w,bpm:88,off:0,key:12,loops:2,demo:1};S.clips=[16,32,48]}}
 last=JSON.stringify(S);paint();refresh()}

/* ---------- export ---------- */
const crcT=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n>>>0});
function wav(ch){const n=ch[0].length,b=new ArrayBuffer(44+n*4),v=new DataView(b),s=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));s(0,'RIFF');v.setUint32(4,36+n*4,true);s(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,SR,true);v.setUint32(28,SR*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,n*4,true);const o=new Int16Array(b,44);for(let i=0;i<n;i++)for(let c=0;c<2;c++)o[i*2+c]=clamp(Math.round(ch[c][i]*32767+Math.random()-Math.random()),-32768,32767);return new Uint8Array(b)}
function zip(name,d){let c=0xFFFFFFFF;for(let i=0;i<d.length;i++)c=crcT[(c^d[i])&255]^(c>>>8);c=(c^0xFFFFFFFF)>>>0;const nm=new TextEncoder().encode(name),h=new DataView(new ArrayBuffer(30)),e=new DataView(new ArrayBuffer(46)),z=new DataView(new ArrayBuffer(22)),t=new Date(),dt=((t.getFullYear()-1980)<<9)|((t.getMonth()+1)<<5)|t.getDate(),tm=(t.getHours()<<11)|(t.getMinutes()<<5);
 h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,2048,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,c,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,nm.length,true);
 e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint16(8,2048,true);e.setUint16(12,tm,true);e.setUint16(14,dt,true);e.setUint32(16,c,true);e.setUint32(20,d.length,true);e.setUint32(24,d.length,true);e.setUint16(28,nm.length,true);
 z.setUint32(0,0x06054b50,true);z.setUint16(8,1,true);z.setUint16(10,1,true);z.setUint32(12,46+nm.length,true);z.setUint32(16,30+nm.length+d.length,true);return new Blob([h,nm,d,e,nm,z],{type:'application/zip'})}
let lame=null;const getLame=()=>lame||(lame=new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/lame.min.js';s.onload=()=>ok(window.lamejs);s.onerror=()=>{lame=null;no(new Error('mp3'))};document.head.append(s)}));
async function mp3(ch,tick){const L=await getLame(),e=new L.Mp3Encoder(2,SR,320),n=ch[0].length,out=[],B=1152,q=c=>{const o=new Int16Array(n);for(let i=0;i<n;i++)o[i]=clamp(Math.round(c[i]*32767),-32768,32767);return o},l=q(ch[0]),r=q(ch[1]);let t=performance.now();for(let i=0;i<n;i+=B){const d=e.encodeBuffer(l.subarray(i,i+B),r.subarray(i,i+B));if(d.length)out.push(new Uint8Array(d));if(performance.now()-t>60){tick(i/n);await new Promise(r=>setTimeout(r));t=performance.now()}}const d=e.flush();if(d.length)out.push(new Uint8Array(d));return new Blob(out,{type:'audio/mpeg'})}
let dls=null;const ownSite=!self.claude?.use;
// On claude.ai files are saved through its downloads feature; on any other site, with a normal browser download.
const linkSave={save:async({filename,data})=>{const u=URL.createObjectURL(data),l=document.createElement('a');l.href=u;l.download=filename;document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);return{status:'saved'}}};
const dlp=(ownSite?Promise.resolve(linkSave):claude.use('downloads').catch(()=>null)).then(d=>dls=d);if(ownSite)$('xWav').textContent='Export WAV';let url='';
async function exportAs(kind){const m=t=>$('exMsg').textContent=t,B=[$('xMp3'),$('xWav')];if(!songLen()){m('Nothing to export yet. Load a song or a beat first.');return}pause();stopMk();stopAud();B.forEach(b=>b.disabled=true);
 try{m('Rendering the song…');const g=await prep(),len=songLen()/speed()+tail(),o=new OfflineAudioContext(2,Math.ceil(len*SR),SR);build(o,o.destination,g,0,0,true);const r=await o.startRendering();m(S.m.on?'Mastering…':'Checking peaks…');const f=await run({op:'finish',ch:[r.getChannelData(0).slice(),r.getChannelData(1).slice()],sr:SR,on:S.m.on,target:S.m.target});
  const nm=((hasA()&&S.clips.length?SRC.a.name:'')+(hasA()&&S.clips.length&&hasB()?' x ':'')+(hasB()?SRC.b.name:'')).replace(/[^\p{L}\p{N} ._-]/gu,'').trim().slice(0,90)||'mashup';let blob,file,listen;
  if(kind==='mp3'){m('Encoding MP3…');blob=listen=await mp3(f.ch,p=>m('Encoding MP3… '+Math.round(p*100)+'%'));file=nm+'.mp3'}else{const w=wav(f.ch);listen=new Blob([w],{type:'audio/wav'});blob=ownSite?listen:zip(nm+'.wav',w);file=nm+(ownSite?'.wav':'.zip')}
  if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(listen);$('exA').src=url;$('exA').hidden=false;const info=`${fmtT(len)} long, ${f.lufs.toFixed(1).replace('-','−')} LUFS, peak ${f.peak.toFixed(1).replace('-','−')} dB.`;m('Ready. '+info);
  if(!dls)await Promise.race([dlp,new Promise(r=>setTimeout(r,2500))]);
  if(dls)try{await dls.save({filename:file,data:blob});m('Exported '+file+'. '+info)}catch(e){m(e&&e.code==='declined'?'Not saved. Press export again when you want the file. '+info:'The file could not be saved in this view. Open this page in a browser on claude.ai and export again. '+info)}
  else m('Ready to play below. Saving files is not available in this view. '+info)}
 catch(e){console.error(e);m(e.message==='mp3'?'The MP3 encoder could not load. Reload the page, or export WAV.':'The export failed, likely from low memory. Try a shorter song or fewer repeats.')}B.forEach(b=>b.disabled=false)}
$('xMp3').onclick=()=>exportAs('mp3');$('xWav').onclick=()=>exportAs('wav');

/* ---------- beat maker ---------- */
let kT='d',kB=0,kTool={d:1,bass:0},kPaint=null;const kNote=t=>$('kNote').textContent=t;
const ROW={d:['Kick','Clap','Hat','Open hat','Perc']},TOOLS={d:[[1,'Hit'],[2,'Soft'],[3,'Double'],[4,'Triplet']],bass:[[0,'Note'],[10,'Slide into it']],mel:[]};
const kDirty=()=>{const used=S.b&&S.b.made;$('kUse').textContent=used?'Update the new beat':'Use as the new beat';$('kUse').classList.toggle('key',!!used&&S.b.made!==JSON.stringify(S.mk))};
$('kSty').innerHTML=Object.entries(BEAT.STY).map(([k,v])=>`<button data-s="${k}">${v.name}</button>`).join('')+'<button id="kDice">Surprise me</button>';
$('kKey').innerHTML=Array.from({length:24},(_,i)=>`<option value="${i}">${keyName(i)}</option>`).join('');
function kRows(){if(kT==='d')return BEAT.DR.map((k,i)=>({id:k,l:ROW.d[i]}));const n=kT==='bass'?8:10;return Array.from({length:n},(_,i)=>{const d=n-1-i,m=(kT==='bass'?BEAT.bassNote:BEAT.melNote)(S.mk.key,d);return{id:d,l:KEYS[m%12],rt:d%7===0}})}
const kGet=(r,i)=>{const M=S.mk;if(kT==='d')return M.d[r][i];if(kT==='mel')return M.mel[i]>>r&1;const v=M.bass[i];return v&&(v-1)%10===+r?v>10?10:1:0};
function kSet(r,i,v){const M=S.mk;if(kT==='d')M.d[r][i]=v;else if(kT==='mel')M.mel[i]=v?M.mel[i]|1<<r:M.mel[i]&~(1<<r);else if(v)M.bass[i]=+r+1+(v===10?10:0);else if(kGet(r,i))M.bass[i]=0}
const MARK={d:{3:'2',4:'3'},bass:{10:'~'},mel:{}},SAY={d:{0:'off',1:'hit',2:'soft',3:'double',4:'triplet'},bass:{0:'off',1:'note',10:'slide'},mel:{0:'off',1:'note'}};
function kCells(){$('kGrid').querySelectorAll('button').forEach(b=>{const v=kGet(b.dataset.r,kB*16+ +b.dataset.i);b.className=(v?'on ':'')+(kT==='d'&&v===2?'lo':'');b.textContent=MARK[kT][v]||'';b.setAttribute('aria-label',`${b.dataset.l}, step ${+b.dataset.i+1}, ${SAY[kT][v]}`)})}
let kSig='';function paintMk(){const M=S.mk;document.querySelectorAll('#kSty [data-s]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===M.st));$('kBpm').value=M.bpm;$('kKey').value=M.key;$('kCs').value=M.cs;$('kMs').value=M.ms;$('kLen').value=M.len;$('kFit').disabled=!hasA();
 for(let i=0;i<4;i++)$('kC'+i).innerHTML=Array.from({length:7},(_,d)=>{const n=BEAT.note(M.key,d,48),t=BEAT.note(M.key,d+2,48)-n,f=BEAT.note(M.key,d+4,48)-n;return`<option value="${d}"${d===M.ch[i]?' selected':''}>${KEYS[n%12]}${f===6?' dim':t===3?'m':''}</option>`}).join('');
 const nb=BEAT.bars(M.len);$('kInfo').textContent=`${M.bpm} BPM, ${keyName(M.key)}, ${M.len==='loop'?'4-bar loop':fmtT(nb*240/M.bpm)+' long'}`;
 document.querySelectorAll('#kTab button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===kT));document.querySelectorAll('#kBar button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.b===kB));
 $('kTL').hidden=$('kTool').hidden=!TOOLS[kT].length;$('kTool').innerHTML=TOOLS[kT].map(([v,l])=>`<button data-v="${v}" aria-pressed="${kTool[kT]===v}">${l}</button>`).join('');
 const sig=kT+M.key;if(sig!==kSig){kSig=sig;$('kGrid').className=kT==='d'?'':'nt';$('kGrid').innerHTML=kRows().map((r,y)=>`<div class="kr"><span class="${r.rt?'rt':''}">${r.l}</span>${Array.from({length:16},(_,i)=>`<button class="" style="--q:${['#c1705a','#d39a6a','#d9ba76','#d8ccb1'][i>>2]}" data-r="${r.id}" data-l="${r.l}" data-y="${y}" data-i="${i}" tabindex="${y||i?-1:0}"></button>`).join('')}</div>`).join('')}
 kCells();kDirty()}
const kDone=()=>{paintMk();lbl();commit()};
{const g=$('kGrid'),cell=e=>{const b=document.elementFromPoint(e.clientX,e.clientY);return b&&g.contains(b)?b.closest('button'):null},put1=b=>{const i=kB*16+ +b.dataset.i;kSet(b.dataset.r,i,kPaint.v);kPaint.seen.add(b);kCells();kDirty()},want=()=>kT==='d'?kTool.d:kT==='bass'&&kTool.bass?10:1;
 g.onpointerdown=e=>{const b=e.target.closest('button');if(!b||e.button)return;const v=kGet(b.dataset.r,kB*16+ +b.dataset.i);kPaint={v:v===want()?0:want(),seen:new Set()};put1(b);if(b.hasPointerCapture&&b.hasPointerCapture(e.pointerId))b.releasePointerCapture(e.pointerId)};
 g.onpointermove=e=>{if(!kPaint)return;if(!e.buttons){kPaint=null;commit();return}const b=cell(e);if(b&&!kPaint.seen.has(b))put1(b)};
 const up=()=>{if(kPaint){kPaint=null;commit()}};addEventListener('pointerup',up);addEventListener('pointercancel',up);
 g.onclick=e=>{const b=e.target.closest('button');if(b&&e.detail===0){const v=kGet(b.dataset.r,kB*16+ +b.dataset.i);kPaint={v:v===want()?0:want(),seen:new Set()};put1(b);kPaint=null;commit()}};
 g.onkeydown=e=>{const m={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key],b=e.target.closest('button');if(!m||!b)return;e.preventDefault();const n=g.querySelector(`[data-y="${+b.dataset.y+m[0]}"][data-i="${+b.dataset.i+m[1]}"]`);if(n){b.tabIndex=-1;n.tabIndex=0;n.focus()}}}
const kPick=(st,seed,keep)=>{S.mk=BEAT.make(st,seed,keep);kSig='';kNote('');for(const[p]of SL.sMk)$('r-'+p).value=path(p);kDone();if(mkn)BEAT.params(mkn.n,S.mk)};
const rs=()=>Math.floor(Math.random()*1e9);
$('kSty').onclick=e=>{const b=e.target.closest('button');if(!b)return;const len=S.mk.len;if(b.id==='kDice')kPick(S.mk.st,rs(),{len});else kPick(b.dataset.s,{dreamy:11,rage:4,dark:8,rnb:3,lofi:6}[b.dataset.s],{len})};
$('kTab').onclick=e=>{const b=e.target.closest('button');if(b){kT=b.dataset.t;paintMk()}};$('kBar').onclick=e=>{const b=e.target.closest('button');if(b){kB=+b.dataset.b;paintMk()}};$('kTool').onclick=e=>{const b=e.target.closest('button');if(b){kTool[kT]=+b.dataset.v;paintMk()}};
$('kNew').onclick=()=>{const M=S.mk,r=BEAT.rngOf(rs());if(kT==='d')M.d=BEAT.gen.drums(M.st,r);else if(kT==='bass')M.bass=BEAT.gen.bass(M.st,r,M.d.kick,M.ch);else M.mel=BEAT.gen.melody(M.st,r,M.ch);kDone()};
const kArr=()=>kT==='d'?Object.values(S.mk.d):[S.mk[kT]];
$('kCopy').onclick=()=>{for(const a of kArr()){const q=a.slice(kB*16,kB*16+16);for(let b=0;b<4;b++)a.splice(b*16,16,...q)}kDone()};$('kClr').onclick=()=>{for(const a of kArr())a.fill(0,kB*16,kB*16+16);kDone()};
$('kBpm').onchange=e=>{const v=Math.round(+e.target.value);if(v>=60&&v<=200)S.mk.bpm=v;if(mkn)BEAT.params(mkn.n,S.mk);kDone()};$('kKey').onchange=e=>{S.mk.key=+e.target.value;kDone()};$('kCs').onchange=e=>{S.mk.cs=e.target.value;kDone()};$('kMs').onchange=e=>{S.mk.ms=e.target.value;kDone()};$('kLen').onchange=e=>{S.mk.len=e.target.value;kDone()};
for(let i=0;i<4;i++)$('kC'+i).onchange=e=>{const M=S.mk,o=M.ch[i],n=+e.target.value;M.ch[i]=n;for(let s=i*16;s<i*16+16;s++){const v=M.bass[s];if(v){const sl=v>10?10:0;let d=v-sl-1+n-o;while(d<0)d+=7;while(d>7)d-=7;M.bass[s]=sl+d+1}}kDone()};
$('kFit').onclick=()=>{const M=S.mk;let b=S.a.bpm;while(b<(M.st==='lofi'?66:112))b*=2;while(b>(M.st==='lofi'?112:200))b/=2;M.bpm=Math.round(b*100)/100;M.key=S.a.key;if(mkn)BEAT.params(mkn.n,M);kDone();kNote('The beat now has the same tempo and key as your song, so the part needs no stretching.')};
// Live loop: schedules a little ahead, reading the pattern as it goes, so every change is heard at once
let mkn=null;function stopMk(){if(!mkn)return;const m=mkn;mkn=null;clearInterval(m.iv);m.g.gain.setTargetAtTime(0,ac.currentTime,.02);setTimeout(()=>{m.g.disconnect();try{m.n.lfo.stop()}catch(e){}},200);$('kPlay').textContent='Play this beat';$('kGrid').querySelectorAll('.now').forEach(b=>b.classList.remove('now'))}
$('kPlay').onclick=()=>{if(mkn)return stopMk();const x=ctx();stopAud();pause();const g=x.createGain();g.gain.value=.55;g.connect(an);mkn={g,n:BEAT.bus(x,S.mk,g),i:0,t:x.currentTime+.08,q:[]};const tick=()=>{if(!mkn)return;if(mkn.t<x.currentTime)mkn.t=x.currentTime+.05;while(mkn.t<x.currentTime+.18){BEAT.step(mkn.n,S.mk,mkn.i,mkn.t);mkn.q.push([mkn.t,mkn.i]);mkn.t+=15/S.mk.bpm;mkn.i=(mkn.i+1)%64}};tick();mkn.iv=setInterval(tick,40);$('kPlay').textContent='Stop'};
function mkFrame(){if(!mkn)return;let i=-1;while(mkn.q.length&&mkn.q[0][0]<=ac.currentTime)i=mkn.q.shift()[1];if(i<0)return;const b=i>>4,g=$('kGrid');g.querySelectorAll('.now').forEach(c=>c.classList.remove('now'));if(b===kB)g.querySelectorAll(`[data-i="${i%16}"]`).forEach(c=>c.classList.add('now'))}
const mkName=()=>'My '+BEAT.STY[S.mk.st].name.toLowerCase()+' beat';
function putMade(name,b){put('b',name,b);const x=SRC.b;x.v=blank(b);x.v.all=true;x.v.done.fill(1);stemPeaks('b')}
$('kUse').onclick=async()=>{const M=JSON.parse(JSON.stringify(S.mk)),btn=$('kUse'),was=S.b&&S.b.made,name=mkName();btn.disabled=true;kNote('Recording your beat…');stopMk();stopAud();pause();try{const b=await BEAT.render(M,SR),D=b.duration,same=was&&SRC.b&&Math.abs(SRC.b.buf.duration-D)<.01,old=S.b;putMade(name,b);store('b',null);store('bv',null);$('demo').hidden=!Object.values(SRC).some(s=>s&&s.demo);
 S.b=same?{...old,bpm:M.bpm,key:M.key,name,made:JSON.stringify(M)}:{s:0,e:D,bpm:M.bpm,off:0,key:M.key,keep:'all',loops:M.len==='loop'?8:1,name,made:JSON.stringify(M)};if(!same){place(true);sel=0;V.t={z:1,p:0};$('tScr').hidden=true}pos=0;past=[];last='';commit();paint();await refresh();kNote('Your beat is loaded below as the new beat. Press Play at the bottom to hear it with your part.')}catch(e){console.error(e);kNote('The beat could not be recorded, likely from low memory. Try a shorter song shape.')}btn.disabled=false};
$('kSave').onclick=async()=>{const btn=$('kSave');btn.disabled=true;stopMk();try{kNote('Recording your beat…');const M=JSON.parse(JSON.stringify(S.mk)),b=await BEAT.render(M,SR),d=await mp3(cut(b,0,b.duration),p=>kNote('Making the MP3… '+Math.round(p*100)+'%')),f=`${mkName()} ${M.bpm} BPM.mp3`;if(!dls)await Promise.race([dlp,new Promise(r=>setTimeout(r,2500))]);if(!dls)kNote('Saving files is not available in this view.');else try{await dls.save({filename:f,data:d});kNote('Saved '+f+'.')}catch(e){kNote(e&&e.code==='declined'?'Not saved.':'The file could not be saved in this view.')}}catch(e){console.error(e);kNote('That file could not be made. Try a shorter song shape.')}btn.disabled=false};

/* ---------- transport buttons, keys, animation ---------- */
$('play').onclick=toggle;$('home').onclick=()=>{seek(0);draw()};$('loop').onclick=()=>{loop=!loop;$('loop').setAttribute('aria-pressed',loop)};$('undo').onclick=()=>travel(past,future);$('redo').onclick=()=>travel(future,past);
addEventListener('keydown',e=>{const t=e.target,typing=t.matches('input[type=number],select');if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!typing){e.preventDefault();e.shiftKey?travel(future,past):travel(past,future)}else if(e.code==='Space'&&!t.matches('button,input,select,audio')){e.preventDefault();toggle()}});
const reels=document.querySelectorAll('.reel'),still=matchMedia('(prefers-reduced-motion:reduce)'),needle=[$('vuL'),$('vuR')],nv=[0,0],td=new Float32Array(2048);let ang=0,lt=0,was='',pks0=-1;
function frame(t){requestAnimationFrame(frame);const dt=Math.min(.1,(t-lt)/1000);lt=t;mkFrame();const L=songLen();if(playing){const p=now();if(p>=L+(loop?0:tail()*speed0)){if(loop)start(0);else{pause();pos=0}}if(!still.matches){ang+=dt*95*speed0;reels.forEach(r=>r.style.transform=`rotate(${-ang}deg)`)}const[v0,vw]=win('t');if(V.t.z>1&&p<L&&(p>v0+vw||p<v0)){V.t.p=clamp(p/(L-vw),0,1);$('tScr').value=V.t.p;clipEls()}}
 // Needle meters: average level with the slow swing of a real VU meter. 0 VU sits at −14 dBFS.
 if(vus)vus.forEach((v,i)=>{let q=0;if(playing||aud||mkn){v.getFloatTimeDomainData(td);for(const x of td)q+=x*x;q=Math.sqrt(q/td.length)*5}nv[i]+=(q-nv[i])*Math.min(1,dt*9);needle[i].style.transform=`rotate(${clamp(-46+92*(nv[i]-.1)/1.313,-48,48)}deg)`});
 // Tape winds from the left reel to the right one as the song plays
 const f=aud&&aud.o?(audPos()-aud.s)/aud.L:L?clamp(now()/L,0,1):0,pr=Math.round(f*400);if(pr!==pks0){pks0=pr;$('pkL').setAttribute('r',Math.sqrt(3844-2944*f).toFixed(1));$('pkR').setAttribute('r',Math.sqrt(900+2944*f).toFixed(1))}
 if((aud&&aud.o||mkn)&&!still.matches){ang+=dt*95;reels.forEach(r=>r.style.transform=`rotate(${-ang}deg)`)}
 if(playing)drawTl();else if(aud){drawWave(aud.k);if(aud.o&&aud.whole&&document.activeElement!==$(aud.k+'Seek'))$(aud.k+'Seek').value=audPos()}const s=fmtT(Math.min(now(),L)/speed())+' / '+fmtT(L/speed());if(s!==was){$('time').textContent=was=s;if(!playing)drawTl()}}
const ro=new ResizeObserver(draw);ro.observe($('aWave'));ro.observe($('lane'));
boot().then(()=>requestAnimationFrame(frame)).catch(e=>{console.error(e);paint();requestAnimationFrame(frame)});
}
