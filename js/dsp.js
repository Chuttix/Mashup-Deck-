// Signal processing. Runs inside a Web Worker made from this function's source.
function DSP(){
const api={};
function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
 for(let L=2;L<=n;L<<=1){const h=L>>1,st=n/L,T=tw(n);for(let i=0;i<n;i+=L)for(let k=0;k<h;k++){const c=T.c[k*st],s=T.s[k*st],a=i+k,b=a+h,x=re[b]*c-im[b]*s,y=re[b]*s+im[b]*c;re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y}}}
const TW={};function tw(n){if(!TW[n]){const c=new Float64Array(n/2),s=new Float64Array(n/2);for(let i=0;i<n/2;i++){c[i]=Math.cos(-2*Math.PI*i/n);s[i]=Math.sin(-2*Math.PI*i/n)}TW[n]={c,s}}return TW[n]}
const hann=n=>Float32Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/n));
const mono=ch=>{const m=new Float32Array(ch[0].length);for(const c of ch)for(let i=0;i<m.length;i++)m[i]+=c[i]/ch.length;return m};
const avg=(x,d)=>{const o=new Float32Array(Math.floor(x.length/d));for(let i=0;i<o.length;i++){let s=0;for(let k=0;k<d;k++)s+=x[i*d+k];o[i]=s/d}return o};

// Change length by a without changing pitch (WSOLA: overlap frames where the waves line up best)
api.stretch=({ch,a})=>{const n=ch[0].length,O=Math.max(1,Math.round(n*a));if(Math.abs(a-1)<1e-4)return{ch};
 const N=3072,H=1536,R=904,D=8,w=hann(N),m=mono(ch),q=avg(m,D),out=ch.map(()=>new Float32Array(O));let prev=0;
 for(let k=0;k*H-H<O;k++){let p=0;if(k){const ip=Math.round(k*H/a),tg=prev+H;p=ip;
   if(tg+H<n&&ip-R<n){let best=-1e9,bd=0;const qt=Math.floor(tg/D),qi=Math.floor(ip/D),QH=H/D;
    for(let d=-R/D;d<=R/D;d++){const b=qi+d;if(b<0||b+QH>=q.length)continue;let c=0,e=1e-9;for(let i=0;i<QH;i++){const v=q[b+i];c+=v*q[qt+i];e+=v*v}c/=Math.sqrt(e);c-=Math.abs(c)*1e-4*Math.abs(d);if(c>best){best=c;bd=d*D}}
    let f=-1e9,fd=bd;for(let d=bd-D;d<=bd+D;d++){const b=ip+d;if(b<0||b+H>=n)continue;let c=0,e=1e-9;for(let i=0;i<H;i+=3){const v=m[b+i];c+=v*m[tg+i];e+=v*v}c/=Math.sqrt(e);if(c>f){f=c;fd=d}}p=ip+fd}}
  const o=k*H;for(let c=0;c<ch.length;c++){const x=ch[c],y=out[c];for(let i=0;i<N;i++){const oi=o+i,ii=p+i;if(oi>=O)break;if(ii>=0&&ii<n)y[oi]+=x[ii]*(k===0&&i<H?1:w[i])}}
  prev=p}
 return{ch:out}};

// Rough vocal split: vocals usually sit in the centre of a stereo mix
api.split=({ch,mode,sr})=>{if(ch.length<2||mode==='all')return{ch};const n=ch[0].length,N=4096,H=1024,w=hann(N),L=new Float32Array(n),R=new Float32Array(n),re=new Float64Array(N),im=new Float64Array(N),lo=130*N/sr,hi=11000*N/sr;
 for(let p=-N+H;p<n;p+=H){for(let i=0;i<N;i++){const j=p+i,ok=j>=0&&j<n;re[i]=ok?ch[0][j]*w[i]:0;im[i]=ok?ch[1][j]*w[i]:0}fft(re,im);
  for(let k=0;k<=N/2;k++){const j=(N-k)%N,lr=(re[k]+re[j])/2,li=(im[k]-im[j])/2,rr=(im[k]+im[j])/2,ri=(re[j]-re[k])/2,cr=(lr+rr)/2,ci=(li+ri)/2,sr2=(lr-rr)/2,si=(li-ri)/2,M=Math.hypot(cr,ci),S=Math.hypot(sr2,si);
   let g=(k>lo&&k<hi)?Math.max(0,(M-S*1.6)/(M+S+1e-12)):0;g=Math.pow(g,.8);let a,b,c,d;
   if(mode==='voc'){a=c=cr*g;b=d=ci*g}else{a=lr-cr*g;b=li-ci*g;c=rr-cr*g;d=ri-ci*g}
   re[k]=a-d;im[k]=b+c;if(j!==k){re[j]=a+d;im[j]=-b+c}}
  for(let i=0;i<N;i++)im[i]=-im[i];fft(re,im);for(let i=0;i<N;i++){const j=p+i;if(j>=0&&j<n){const g=w[i]/(N*1.5);L[j]+=re[i]*g;R[j]-=im[i]*g}}}
 return{ch:[L,R]}};

// Tempo, beat position and key
api.analyze=({m,sr})=>{const x=avg(m,4),r=sr/4,N=512,H=110,er=r/H,w=hann(N),F=Math.max(0,Math.floor((x.length-N)/H)),env=new Float32Array(F),pm=new Float32Array(N/2),re=new Float64Array(N),im=new Float64Array(N);
 for(let f=0;f<F;f++){for(let i=0;i<N;i++){re[i]=x[f*H+i]*w[i];im[i]=0}fft(re,im);let s=0;for(let k=1;k<N/2;k++){const v=Math.log1p(60*Math.hypot(re[k],im[k])/N*4);if(f&&v>pm[k])s+=v-pm[k];pm[k]=v}env[f]=s}
 const e=new Float32Array(F),W=40;let run=0;for(let i=0;i<F+W;i++){if(i<F)run+=env[i];if(i>=2*W)run-=env[i-2*W];const j=i-W;if(j>=0&&j<F)e[j]=Math.max(0,env[j]-run/(2*W))}
 let bpm=100,off=0,conf=0;
 if(F>400){const max=Math.ceil(er*60/50*4)+2,ac=new Float32Array(Math.min(max,F-1));for(let l=1;l<ac.length;l++){let s=0;for(let i=l;i<F;i++)s+=e[i]*e[i-l];ac[l]=s/(F-l)}
  const at=l=>{const i=Math.floor(l);return i+1<ac.length?ac[i]*(1-l+i)+ac[i+1]*(l-i):0};let best=0;
  for(let b=60;b<=180;b+=.25){const l=er*60/b;const v=(at(l)+.6*at(2*l)+.6*at(4*l)+.25*at(l/2))*Math.exp(-.5*(Math.log2(b/108)/.75)**2);if(v>best){best=v;bpm=b}}
  const mag=f=>{let a=0,b=0;const d=2*Math.PI*f/er,c=Math.cos(d),s=Math.sin(d);let cr=1,ci=0;for(let i=0;i<F;i++){a+=e[i]*cr;b+=e[i]*ci;const t=cr*c-ci*s;ci=cr*s+ci*c;cr=t}return Math.hypot(a,b)};
  let bs=-1,bb=bpm;for(let b=bpm*.975;b<=bpm*1.025;b+=.02){const v=mag(b/60)+mag(b/30)+mag(b/15);if(v>bs){bs=v;bb=b}}bpm=Math.abs(bb-Math.round(bb))<.08?Math.round(bb):Math.round(bb*100)/100;
  const T=er*60/bpm;let bo=0,bv=-1;for(let o=0;o<T;o+=.25){let s=0;for(let t=o;t<F-1;t+=T){const i=Math.floor(t);s+=e[i]*(1-t+i)+e[i+1]*(t-i)}if(s>bv){bv=s;bo=o}}
  off=((bo*H+N*.68)/r)%(60/bpm);conf=best}
 const K=4096,kw=hann(K),kr=new Float64Array(K),ki=new Float64Array(K),chr=new Float64Array(12);
 for(let p=0;p+K<x.length;p+=K){for(let i=0;i<K;i++){kr[i]=x[p+i]*kw[i];ki[i]=0}fft(kr,ki);const c=new Float64Array(12);let t=1e-9;for(let k=Math.ceil(100*K/r);k<1600*K/r;k++){const a=Math.hypot(kr[k],ki[k]);if(a<Math.hypot(kr[k-1],ki[k-1])||a<Math.hypot(kr[k+1],ki[k+1]))continue;const n=12*Math.log2(k*r/K/440)+69;const v=Math.sqrt(a);c[((Math.round(n)%12)+12)%12]+=v;t+=v}for(let i=0;i<12;i++)chr[i]+=c[i]/t}
 const MJ=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],MN=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
 const cor=(p,s)=>{let ma=0,mb=0;for(let i=0;i<12;i++){ma+=p[i]/12;mb+=chr[i]/12}let a=0,b=0,c=1e-12;for(let i=0;i<12;i++){const u=p[i]-ma,v=chr[(i+s)%12]-mb;a+=u*v;b+=u*u;c+=v*v}return a/Math.sqrt(b*c)};
 let key=0,kb=-9;for(let s=0;s<12;s++)[MJ,MN].forEach((p,i)=>{const v=cor(p,s);if(v>kb){kb=v;key=s+12*i}});
 return{bpm,off,key}};

// Loudness (ITU-R BS.1770 with gating)
function lufs(ch,sr){const bq=(b,a)=>({b,a});const A=(f0,Q,G)=>{const K=Math.tan(Math.PI*f0/sr),V=Math.pow(10,G/20),B=Math.pow(V,.4996667741545416),d=1+K/Q+K*K;return bq([(V+B*K/Q+K*K)/d,2*(K*K-V)/d,(V-B*K/Q+K*K)/d],[2*(K*K-1)/d,(1-K/Q+K*K)/d])};
 const f1=A(1681.974450955533,.7071752369554196,3.999843853973347),K=Math.tan(Math.PI*38.13547087602444/sr),Q=.5003270373238773,d=1+K/Q+K*K,f2=bq([1,-2,1],[2*(K*K-1)/d,(1-K/Q+K*K)/d]);
 const h=Math.round(sr/10),nb=Math.floor(ch[0].length/h),P=new Float64Array(nb);
 for(const x of ch){let a1=0,a2=0,b1=0,b2=0;for(let j=0;j<nb;j++){let s=0;for(let i=j*h;i<j*h+h;i++){const v=x[i],y=f1.b[0]*v+a1;a1=f1.b[1]*v-f1.a[0]*y+a2;a2=f1.b[2]*v-f1.a[1]*y;const z=y+b1;b1=-2*y-f2.a[0]*z+b2;b2=y-f2.a[1]*z;s+=z*z}P[j]+=s/h}}
 if(ch.length===1)for(let i=0;i<nb;i++)P[i]*=2;
 const B=[];for(let i=0;i+4<=nb;i++)B.push((P[i]+P[i+1]+P[i+2]+P[i+3])/4);const L=p=>-.691+10*Math.log10(p+1e-20),mean=a=>a.reduce((s,v)=>s+v,0)/a.length;let g=B.filter(p=>L(p)>-70);if(!g.length)return-70;const t=L(mean(g))-10;g=g.filter(p=>L(p)>t);return L(mean(g))}
api.lufs=({ch,sr})=>({lufs:lufs(ch,sr)});

// Look-ahead limiter, also watches peaks between samples
function limit(ch,gain,sr){const C=.875,n=ch[0].length,LA=Math.round(sr*.005),g=new Float32Array(n).fill(1);
 for(const x of ch)for(let i=0;i<n;i++){const a=x[i],b=x[i+1]||0,p=x[i-1]||0,q=x[i+2]||0,mid=(-p+9*a+9*b-q)/16,pk=Math.max(Math.abs(a),Math.abs(b),Math.abs(mid)*1.03)*gain;if(pk>C)g[i]=Math.min(g[i],C/pk)}
 const h=new Float32Array(n),dq=new Int32Array(n);let qs=0,qe=0;for(let i=n-1;i>=0;i--){while(qe>qs&&g[dq[qe-1]]>=g[i])qe--;dq[qe++]=i;while(dq[qs]>i+LA)qs++;h[i]=g[dq[qs]]}
 const rc=1-Math.exp(-1/(sr*.09));let r=1;for(let i=0;i<n;i++){r=Math.min(h[i],r+(1-r)*rc);h[i]=r}
 const out=ch.map(()=>new Float32Array(n));const h0=h[0];let s=(LA+1)*h0;for(let i=0;i<n;i++){s+=h[i]-(i>LA?h[i-LA-1]:h0);const v=s/(LA+1)*gain;for(let c=0;c<ch.length;c++)out[c][i]=ch[c][i]*v}return out}
api.finish=({ch,sr,on,target})=>{let db=0,L=lufs(ch,sr),o;if(on&&L>-69)db=Math.min(30,target-L);o=limit(ch,10**(db/20),sr);let F=lufs(o,sr);if(on&&L>-69)for(let i=0;i<3&&target-F>.2;i++){db+=Math.min(3,(target-F)*1.3);o=limit(ch,10**(db/20),sr);F=lufs(o,sr)}
 let pk=0;for(const c of o)for(let i=0;i<c.length;i++){const v=Math.abs(c[i]);if(v>pk)pk=v}return{ch:o,lufs:F,peak:20*Math.log10(pk+1e-9)}};
if(typeof self!=='undefined'&&typeof document==='undefined'&&typeof WorkerGlobalScope!=='undefined')onmessage=({data:d})=>{try{const r=api[d.op](d);postMessage({id:d.id,r},(r.ch||[]).map(c=>c.buffer))}catch(e){postMessage({id:d.id,err:String(e)})}};
return api}
