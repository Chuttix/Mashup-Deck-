// Beat maker: synthesised drums, 808, chords and melody, plus the pattern generator.
// A pattern is 4 bars of 16 steps. Everything here is plain data in, Web Audio out.
const BEAT=(()=>{
const DR=['kick','clap','hat','open','perc'],STEPS=64;
const SC=[[0,2,4,5,7,9,11],[0,2,3,5,7,8,10]]; // major, minor
const note=(key,deg,base)=>base+key%12+12*Math.floor(deg/7)+SC[key<12?0:1][((deg%7)+7)%7];
const hz=m=>440*2**((m-69)/12),db=v=>v<=-40?0:10**(v/20);
const bassNote=(key,deg)=>note(key,deg,key%12<4?36:24),melNote=(key,deg)=>note(key,deg,key%12>7?48:60);
const chord=(key,d)=>[0,2,4,6].map(o=>{let n=note(key,d+o,48);while(n>70)n-=12;while(n<54)n+=12;return n});

/* ---------- pattern generator ---------- */
const STY={
 dreamy:{name:'Dreamy trap',bpm:[142,150],cs:'pad',ms:'bell',prog:[[0,5,2,6],[5,6,0,0],[3,5,0,6]],drive:35,decay:60,verb:48,wob:40,swing:0,
  kick:[[0,7,16,22,26],[0,6,16,19,26],[0,10,16,23,26]],roll:.35,mel:[[0,3,6,10,12],[0,3,6,8,11,14],[2,4,7,10,12]]},
 rage:{name:'Rage synths',bpm:[152,160],cs:'saw',ms:'lead',prog:[[0,0,5,6],[0,5,0,6],[0,2,5,4]],drive:78,decay:50,verb:26,wob:14,swing:0,
  kick:[[0,3,10,16,19,26],[0,6,10,16,22,26],[0,3,6,16,19,22,30]],roll:.5,mel:[[0,2,3,6,8,10,11,14],[0,3,6,8,11,14],[0,2,4,6,8,11,14]]},
 dark:{name:'Dark trap',bpm:[136,144],cs:'off',ms:'pluck',prog:[[0,0,5,4],[0,5,0,4],[0,0,3,4]],drive:55,decay:70,verb:32,wob:20,swing:0,
  kick:[[0,10,16,19,26],[0,3,16,26],[0,7,10,16,26,30]],roll:.45,mel:[[0,4,6,8,12,14],[0,3,6,8,11,14],[0,2,6,8,10,14]]},
 rnb:{name:'Slow R&B',bpm:[124,132],cs:'keys',ms:'pluck',prog:[[5,4,0,2],[3,4,2,5],[5,6,2,0]],drive:22,decay:55,verb:42,wob:34,swing:14,
  kick:[[0,11,16,27],[0,6,16,22,27],[0,11,14,16,26]],roll:.2,mel:[[0,6,8,14],[2,6,10,12],[0,3,6,12]]},
 lofi:{name:'Lo-fi',bpm:[78,86],cs:'keys',ms:'bell',prog:[[3,6,2,5],[0,3,6,2],[5,3,0,4]],drive:16,decay:30,verb:28,wob:62,swing:34,
  kick:[[0,7,10,16,26],[0,10,16,23,26],[0,3,10,16,19,26]],roll:.05,mel:[[0,3,6,12],[2,6,8,14],[0,6,10,12]]}};
const rngOf=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const gen={
 drums(st,r){const y=STY[st],p=a=>a[Math.floor(r()*a.length)],d={};for(const k of DR)d[k]=Array(STEPS).fill(0);const kick=p(y.kick),lofi=st==='lofi',op=p([[10],[26],[6,26],[]]),pc=p([[5,13,29],[3,21],[11,19,27],[]]);
  const roll={};for(const s of[6,14,22,30])if(r()<y.roll)roll[s]=r()<.5?3:4;
  for(let h=0;h<64;h+=32){for(const s of kick)d.kick[h+s]=1;for(const s of lofi?[4,12,20,28]:[8,24])d.clap[h+s]=1;for(let s=0;s<32;s+=2)d.hat[h+s]=roll[s]||(s%4&&(lofi||st==='rnb')?2:1);for(const s of op){d.open[h+s]=2;d.hat[h+s]=0}for(const s of pc)d.perc[h+s]=2}
  if(!lofi){d.hat[60]=3;d.hat[61]=1;d.hat[62]=4;d.hat[63]=1;if(r()<.5)d.clap[62]=2}else d.kick[62]=2;return d},
 bass(st,r,kick,ch){const b=Array(STEPS).fill(0);kick.forEach((v,i)=>{const c=ch[i>>4];if(v&&(i%16===0||r()>.14))b[i]=c+1});for(let i=0;i<64;i+=16)if(!b[i])b[i]=ch[i>>4]+1;
  if(st!=='lofi')for(const i of[30,62])if(r()<.75){const c=ch[i>>4];b[i]=10+(c+4<=7?c+4:c-3)+1}return b},
 melody(st,r,ch){const y=STY[st],p=a=>a[Math.floor(r()*a.length)],m=Array(STEPS).fill(0),rh=p(y.mel),tones=c=>[0,1,2,3,4,5,6,7,8,9].filter(d=>[0,2,4].includes(((d-c)%7+7)%7)),snap=(d,c)=>tones(c).reduce((a,b)=>Math.abs(b-d)<Math.abs(a-d)?b:a);
  let d=4+Math.floor(r()*4);const mot=rh.map((s,i)=>{if(i)d+=p([-1,1,-2,2,0,-1,1]);d=Math.max(0,Math.min(9,d));return d});
  for(let b=0;b<4;b++){const c=ch[b],R=b===3?rh.slice(0,Math.max(2,rh.length-2)).concat(12):rh;[...new Set(R)].forEach((s,i)=>{const w=mot[Math.min(i,mot.length-1)]+(b===1&&i>1?1:0);m[b*16+s]|=1<<(s%4===0||i===0?snap(w,c):Math.min(9,w))})}return m}};
function make(st,seed,keep){const y=STY[st],r=rngOf(seed),R=a=>Math.round(a[0]+r()*(a[1]-a[0])),ch=y.prog[Math.floor(r()*y.prog.length)].slice(),d=gen.drums(st,r);
 return{st,bpm:R(y.bpm),key:12+[6,5,9,1,4,8,0][Math.floor(r()*7)],ch,cs:y.cs,ms:y.ms,d,bass:gen.bass(st,r,d.kick,ch),mel:gen.melody(st,r,ch),v:{drums:0,bass:0,chords:-3,mel:-2},fx:{drive:y.drive,decay:y.decay,verb:y.verb,wob:y.wob,swing:y.swing},len:'short',...keep}}

/* ---------- song shapes ---------- */
const SH={loop:[[4,'dbcm']],short:[[4,'cml'],[8,'dbcm'],[4,'cmh'],[8,'dbcm']],full:[[8,'cml'],[8,'dbcm'],[8,'dbc'],[8,'dbcm'],[4,'cml'],[8,'dbcm'],[4,'cml']]};
const bars=len=>SH[len].reduce((a,s)=>a+s[0],0),partsAt=(len,bar)=>{for(const[n,p]of SH[len]){if(bar<n)return p;bar-=n}return'dbcm'};

/* ---------- sound ---------- */
const NB=new Map();
function bufs(x){if(NB.has(x.sampleRate))return NB.get(x.sampleRate);const R=x.sampleRate,rnd=rngOf(9),n=new AudioBuffer({length:R,numberOfChannels:1,sampleRate:R}),h=new AudioBuffer({length:Math.round(R*.7),numberOfChannels:1,sampleRate:R}),ir=new AudioBuffer({length:Math.round(R*2.6),numberOfChannels:2,sampleRate:R});
 const a=n.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=rnd()*2-1;
 const b=h.getChannelData(0),F=[821,1217,1478,2091,2160,3200];let p=0,q=0,mx=0;for(let i=0;i<b.length;i++){let v=(rnd()*2-1)*2.4;for(const f of F)v+=(i*f/R)%1<.5?1:-1;const e=v-p;p=v;const g=e-q;q=e;b[i]=g;mx=Math.max(mx,Math.abs(g))}for(let i=0;i<b.length;i++)b[i]/=mx;
 for(let c=0;c<2;c++){const d=ir.getChannelData(c);let y=0;for(let i=0;i<d.length;i++){const t=i/d.length;y+=((rnd()*2-1)-y)*(.5*Math.exp(-3*t)+.06);d[i]=y*Math.exp(-6*t)*Math.min(1,i/700)}}
 const o={n,h,ir};NB.set(R,o);return o}
const curve=k=>Float32Array.from({length:2049},(_,i)=>Math.tanh(k*(i/1024-1))/Math.tanh(k));
function bus(x,M,out){const G=v=>{const g=x.createGain();g.gain.value=v;return g},F=(t,f,q=.7)=>{const b=x.createBiquadFilter();b.type=t;b.frequency.value=f;b.Q.value=q;return b},S=k=>{const s=x.createWaveShaper();s.curve=curve(k);return s},B=bufs(x),n={x,last:null,bf:0,oh:null};
 n.mix=G(.8);n.clip=S(1.3);n.out=G(.86);n.mix.connect(n.clip).connect(n.out).connect(out);
 n.drums=G(1);n.drums.connect(n.mix);
 n.pre=G(1);n.bs=S(2.2);n.blp=F('lowpass',3400);n.bass=G(1);n.pre.connect(n.bs).connect(n.blp).connect(n.bass).connect(n.mix);
 n.mus=G(1);n.hp=F('highpass',170);n.lp=F('lowpass',16000);n.wd=x.createDelay(.1);n.wd.delayTime.value=.012;n.lfo=x.createOscillator();n.lfo.frequency.value=.7;n.wg=G(0);n.lfo.connect(n.wg).connect(n.wd.delayTime);n.lfo.start();n.dk=G(1);n.mus.connect(n.hp).connect(n.lp).connect(n.wd).connect(n.dk).connect(n.mix);
 n.cv=x.createConvolver();n.cv.buffer=B.ir;n.rv=G(0);n.dk.connect(n.rv).connect(n.cv).connect(n.mix);
 n.ds=G(.2);n.dl=x.createDelay(2);n.fb=G(.36);n.df=F('lowpass',2800);n.ds.connect(n.dl).connect(n.df).connect(n.mix);n.df.connect(n.fb).connect(n.dl);
 n.chords=G(1);n.chords.connect(n.mus);n.mel=G(1);n.mel.connect(n.mus);n.mel.connect(n.ds);params(n,M,true);return n}
function params(n,M,now){const s=(p,v)=>now?p.value=v:p.setTargetAtTime(v,n.x.currentTime,.02);s(n.drums.gain,db(M.v.drums));s(n.bass.gain,db(M.v.bass)*.3);s(n.chords.gain,db(M.v.chords)*2.3);s(n.mel.gain,db(M.v.mel)*2.1);s(n.pre.gain,.5+(M.fx.drive/100)**1.5*4.5);s(n.rv.gain,(M.fx.verb/100)**1.3*1.7);s(n.wg.gain,M.fx.wob/100*.0016);s(n.dl.delayTime,Math.min(1.9,45/M.bpm))}
const env=(g,t,a,p,d)=>{g.setValueAtTime(0,t);g.linearRampToValueAtTime(p,t+a);g.exponentialRampToValueAtTime(Math.max(p*.001,1e-5),t+a+d)};
function drum(n,k,t,v){const x=n.x,B=bufs(x),G=()=>x.createGain(),osc=(f0,f1,ft,d,p,ty='sine')=>{const o=x.createOscillator(),g=G();o.type=ty;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+ft);env(g.gain,t,.001,p*v,d);o.connect(g).connect(n.drums);o.start(t);o.stop(t+d+.03)},
 nz=(b,ty,f,q,d,p,at=t)=>{const s=x.createBufferSource(),h=x.createBiquadFilter(),g=G();s.buffer=b;h.type=ty;h.frequency.value=f;h.Q.value=q;env(g.gain,at,.001,p*v,d);s.connect(h).connect(g).connect(n.drums);s.start(at,(at*3.7)%.2);s.stop(at+d+.03);return g};
 if(k==='kick'){osc(170,47,.075,.27,.72);nz(B.n,'lowpass',3200,.7,.014,.35);n.dk.gain.setTargetAtTime(.72,t,.006);n.dk.gain.setTargetAtTime(1,t+.07,.07)}
 else if(k==='clap'){for(const o of[0,.011,.022])nz(B.n,'bandpass',1500,1.1,.022,1.15,t+o);nz(B.n,'bandpass',1900,.6,.2,1,t+.03);osc(230,165,.05,.11,.34,'triangle')}
 else if(k==='hat'){if(n.oh){n.oh.gain.cancelScheduledValues(t);n.oh.gain.setTargetAtTime(0,t,.008);n.oh=null}nz(B.h,'highpass',7600,.8,.05,.75)}
 else if(k==='open')n.oh=nz(B.h,'highpass',6800,.8,.36,.7);
 else{osc(860,800,.02,.05,.3,'triangle');osc(1720,1650,.02,.03,.14)}}
function tone(n,to,kind,m,t,len,vel){const x=n.x,f=hz(m),G=v=>{const g=x.createGain();g.gain.value=v;return g},O=(ty,fr,det,o,pan)=>{const s=x.createOscillator();s.type=ty;s.frequency.value=fr;s.detune.value=det;if(pan){const p=x.createStereoPanner();p.pan.value=pan;s.connect(p).connect(o)}else s.connect(o);return s},go=(L,...a)=>a.forEach(s=>{s.start(t);s.stop(t+L)}),out=G(0),g=out.gain;out.connect(to);
 const fm=(ratio,ix,id,d,p)=>{const c=O('sine',f,0,out),q=x.createGain();const mo=O('sine',f*ratio,0,q);env(q.gain,t,.001,f*ix,id);q.connect(c.frequency);env(g,t,.003,p*vel,d);go(d+.05,c,mo)};
 const lp=(f0,f1,d,q)=>{const b=x.createBiquadFilter();b.type='lowpass';b.Q.value=q;b.frequency.setValueAtTime(f0,t);b.frequency.exponentialRampToValueAtTime(f1,t+d);b.connect(out);return b};
 if(kind==='bell'){fm(3.5,1.5,.5,1.5,.2);const h=O('sine',f*2,4,out);go(.8,h)}
 else if(kind==='keys'){fm(1,1.1,.9,1.7,.17);const o2=G(0);env(o2.gain,t,.001,.03*vel,.12);o2.connect(to);const h=O('sine',f*7,0,o2);go(.2,h)}
 else if(kind==='pluck'){const b=lp(Math.min(9000,f*11),f*1.6,.24,3);env(g,t,.003,.3*vel,.55);go(.62,O('sawtooth',f,-7,b,-.4),O('sawtooth',f,7,b,.4))}
 else if(kind==='lead'){const b=lp(Math.min(12000,f*16),f*5,.3,1.4),L=.3;g.setValueAtTime(0,t);g.linearRampToValueAtTime(.1*vel,t+.006);g.setTargetAtTime(.068*vel,t+.03,.08);g.setTargetAtTime(0,t+L-.05,.03);go(L+.15,...[-19,-9,0,9,19].map((d,i)=>O('sawtooth',f,d,b,(i-2)*.4)))}
 else{const saw=kind==='saw',b=lp(saw?2600:1150,saw?1700:800,len,.8),p=(saw?.044:.045)*vel;g.setValueAtTime(0,t);g.linearRampToValueAtTime(p,t+(saw?.03:.18));g.setValueAtTime(p,t+Math.max(.2,len-.12));g.linearRampToValueAtTime(0,t+len+.18);go(len+.2,...(saw?[-14,0,14]:[-8,8]).map((d,i)=>O('sawtooth',f,d,b,saw?(i-1)*.7:i?.7:-.7)))}}
function bass(n,M,i,t,sd){const v=M.bass[i],x=n.x,sl=v>10,f=hz(bassNote(M.key,(sl?v-10:v)-1));let k=1;while(k<64&&!M.bass[(i+k)%64])k++;const d=Math.min(k*sd,.18+M.fx.decay/100*1.9),o=x.createOscillator(),o2=x.createOscillator(),g=x.createGain(),h=x.createGain();o2.type='triangle';h.gain.value=.22;
 for(const q of[o,o2]){if(sl&&n.bf){q.frequency.setValueAtTime(n.bf,t);q.frequency.exponentialRampToValueAtTime(f,t+.1)}else{q.frequency.setValueAtTime(f*2.1,t);q.frequency.exponentialRampToValueAtTime(f,t+.045)}}
 if(n.last){n.last.gain.cancelScheduledValues(t);n.last.gain.setTargetAtTime(0,t,.004)}g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.95,t+.004);g.gain.setTargetAtTime(.0001,t+.05+d*.45,d*.28);o.connect(g);o2.connect(h).connect(g);g.connect(n.pre);o.start(t);o2.start(t);o.stop(t+d+.5);o2.stop(t+d+.5);n.last=g;n.bf=f}
// Schedule everything that happens on step i (0 to 63) at time t
function step(n,M,i,t,parts='dbcm'){const sd=15/M.bpm;if(i%2)t+=sd*M.fx.swing/100*.66;const has=c=>parts.includes(c);
 if(i%16===0)n.lp.frequency.setTargetAtTime(has('l')?1100:has('h')?5000:16000,t,.05);
 for(const k of DR){const v=M.d[k][i];if(!v||!(has('d')||has('h')&&(k==='hat'||k==='clap')))continue;const c=v===3?2:v===4?3:1;for(let q=0;q<c;q++)drum(n,k,t+q*sd/c,v===2?.45:c>1?.7+.12*q:1)}
 if(has('b')&&M.bass[i])bass(n,M,i,t,sd);
 if(has('c')&&i%16===0&&M.cs!=='off')for(const m of chord(M.key,M.ch[i>>4]))tone(n,n.chords,M.cs,m,t,16*sd,1);
 if(has('m'))for(let d=0;d<10;d++)if(M.mel[i]>>d&1)tone(n,n.mel,M.ms,melNote(M.key,d),t,sd*3,i%4?.85:1)}
async function render(M,SR){const sd=15/M.bpm,loop=M.len==='loop',nb=bars(M.len),tot=loop?8:nb,L=Math.round(nb*16*sd*SR),x=new OfflineAudioContext(2,Math.ceil(tot*16*sd*SR)+SR*(loop?0:2),SR),n=bus(x,M,x.destination),bar=b=>{const p=partsAt(M.len,loop?0:b);for(let s=0;s<16;s++)step(n,M,(b*16+s)%64,.005+(b*16+s)*sd,p)};
 bar(0);for(let b=1;b<tot;b++){const at=b*16*sd-.12;if(x.suspend)x.suspend(at).then(()=>{bar(b);x.resume()}).catch(()=>{});else bar(b)}
 const r=await x.startRendering(),off=Math.round(.005*SR)+(loop?L:0),o=new AudioBuffer({length:L,numberOfChannels:2,sampleRate:SR});let pk=.01;for(let c=0;c<2;c++){const d=r.getChannelData(c).subarray(off,off+L);for(const v of d)pk=Math.max(pk,Math.abs(v));o.getChannelData(c).set(d)}const g=.92/pk;for(let c=0;c<2;c++){const d=o.getChannelData(c);for(let i=0;i<L;i++)d[i]*=g;for(let i=0;i<64&&!loop;i++)d[L-1-i]*=i/64}return o}
return{DR,STY,gen,make,rngOf,bus,params,step,render,bars,partsAt,note,melNote,bassNote}})();
