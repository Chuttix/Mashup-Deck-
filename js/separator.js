// AI vocal separation: runs the MDX-Net model from the Ultimate Vocal Remover project (vocals.onnx) in a worker.
function SEP(){
const N=6144,M=2048,H=1024,T=256,F=2048,CS=H*(T-1),c1=new Float64Array(M/2),s1=new Float64Array(M/2),cw=new Float64Array(N),sw=new Float64Array(N),w=new Float64Array(N);
for(let i=0;i<M/2;i++){c1[i]=Math.cos(-2*Math.PI*i/M);s1[i]=Math.sin(-2*Math.PI*i/M)}for(let i=0;i<N;i++){cw[i]=Math.cos(-2*Math.PI*i/N);sw[i]=Math.sin(-2*Math.PI*i/N);w[i]=.5-.5*Math.cos(2*Math.PI*i/N)}
function f2(re,im){for(let i=1,j=0;i<M;i++){let b=M>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}for(let L=2;L<=M;L<<=1){const h=L>>1,q=M/L;for(let i=0;i<M;i+=L)for(let k=0;k<h;k++){const c=c1[k*q],s=s1[k*q],a=i+k,b=a+h,x=re[b]*c-im[b]*s,y=re[b]*s+im[b]*c;re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y}}}
const R3=[0,1,2].map(()=>new Float64Array(M)),I3=[0,1,2].map(()=>new Float64Array(M));
function fft(re,im){for(let i=0,j=0;i<M;i++)for(let t=0;t<3;t++,j++){R3[t][i]=re[j];I3[t][i]=im[j]}for(let t=0;t<3;t++)f2(R3[t],I3[t]);for(let k=0;k<N;k++){const j=k%M,k2=2*k%N;re[k]=R3[0][j]+R3[1][j]*cw[k]-I3[1][j]*sw[k]+R3[2][j]*cw[k2]-I3[2][j]*sw[k2];im[k]=I3[0][j]+R3[1][j]*sw[k]+I3[1][j]*cw[k]+R3[2][j]*sw[k2]+I3[2][j]*cw[k2]}}
let ses=null;
async function init(d){ort.env.wasm.numThreads=1;ort.env.wasm.simd=true;ort.env.wasm.proxy=false;/* hand the runtime its bytes directly, so nothing is requested from the network */self.fetch=async()=>new Response(d.wasm,{headers:{'Content-Type':'application/wasm'}});ort.env.wasm.wasmPaths='https://local.invalid/';ses=await ort.InferenceSession.create(new Uint8Array(d.model),{executionProviders:['wasm'],graphOptimizationLevel:'all'});return{}}
async function chunk({L,R}){const X=new Float32Array(4*F*T),re=new Float64Array(N),im=new Float64Array(N),at=i=>i<0?-i:i>=CS?2*CS-2-i:i,P=F*T;
 for(let t=0;t<T;t++){for(let i=0;i<N;i++){const j=at(t*H+i-N/2);re[i]=L[j]*w[i];im[i]=R[j]*w[i]}fft(re,im);for(let k=3;k<F;k++){const j=N-k,o=k*T+t;X[o]=(re[k]+re[j])/2;X[P+o]=(im[k]-im[j])/2;X[2*P+o]=(im[k]+im[j])/2;X[3*P+o]=(re[j]-re[k])/2}}
 const inp=new ort.Tensor('float32',X,[1,4,F,T]),res=await ses.run({[ses.inputNames[0]]:inp}),Y=res[ses.outputNames[0]].data,a=new Float32Array(CS),b=new Float32Array(CS),W=new Float32Array(CS);
 for(let t=0;t<T;t++){re.fill(0);im.fill(0);for(let k=0;k<F;k++){const o=k*T+t,lr=Y[o],li=k?Y[P+o]:0,rr=Y[2*P+o],ri=k?Y[3*P+o]:0;re[k]=lr-ri;im[k]=-(li+rr);if(k){re[N-k]=lr+ri;im[N-k]=li-rr}}
  fft(re,im);for(let i=0;i<N;i++){const j=t*H+i-N/2;if(j<0||j>=CS)continue;const g=w[i]/N*1.02;a[j]+=re[i]*g;b[j]-=im[i]*g;W[j]+=w[i]*w[i]}}
 for(let i=0;i<CS;i++){const q=1/(W[i]+1e-8);a[i]*=q;b[i]*=q}return{L:a,R:b}}
onmessage=async({data:d})=>{try{const r=d.op==='init'?await init(d):await chunk(d);postMessage({id:d.id,r},r.L?[r.L.buffer,r.R.buffer]:[])}catch(e){postMessage({id:d.id,err:String(e&&e.message||e)})}}}
