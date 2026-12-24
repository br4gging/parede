// Cena do dragão: água simulada na GPU e um dragão em 3D nadando dentro da área.

const Q=new URLSearchParams(location.search),WALL=true,AT=Q.get('at');
const cv=document.getElementById('c'),gl=cv.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:!!AT});
gl.getExtension('EXT_color_buffer_float');gl.getExtension('OES_texture_float_linear');
const TAU=Math.PI*2,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},mix=(a,b,k)=>a+(b-a)*k;
let W,H,A,t0=null,cfg={entryX:.5,areas:[]},box=[0,0,1,1],fps=0;
if(AT&&Q.get('areas'))cfg.areas=JSON.parse(Q.get('areas'));
const SOLO=true;let bot=1,AREA=[0,0,1,1];if(SOLO){const a=(Q.get('a')||'').split(',').map(Number),r=a.length===4&&a.every(v=>v>=0&&v<=1)?a:[0,0,1,1];AREA=r;cfg={entryX:(r[0]+r[2])/2,areas:[{on:true,pts:[[r[0],r[1]],[r[2],r[1]],[r[2],r[3]],[r[0],r[3]]]}]}}
const T={drop:1,wall:5.6,dragon:2.6,exit:9};            // roteiro, em segundos
// ---------- GPU ----------
function prog(vs,fs){const p=gl.createProgram();for(const[k,s]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const o=gl.createShader(k);gl.shaderSource(o,'#version 300 es\nprecision highp float;precision highp sampler2D;\n'+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))console.error('SHADER',gl.getShaderInfoLog(o));gl.attachShader(p,o)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))console.error('LINK',gl.getProgramInfoLog(p));const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i).name;u[a.replace('[0]','')]=gl.getUniformLocation(p,a)}return{p,u}}
function tex(w,h,i,f,t,filter=gl.LINEAR,data=null){const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texImage2D(gl.TEXTURE_2D,0,i,w,h,0,f,t,data);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return x}
const bind=(n,x,u)=>{gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,x);gl.uniform1i(u,n)};
const QUAD='out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}'; // uv.y cresce para baixo
const NOISE=`float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
float fb(vec2 p){return ns(p)*.55+ns(p*2.1+7.)*.28+ns(p*4.3+3.)*.17;}
uniform vec2 src;uniform float rad,asp;float front(vec2 uv){vec2 p=vec2(uv.x*asp,uv.y);return rad-length(p-vec2(src.x*asp,src.y))*(.72+.62*fb(p*4.2+2.));}`;
const SIM=prog(QUAD,`in vec2 uv;out vec4 o;uniform sampler2D st,mk;uniform vec2 px;uniform vec4 sp[16];uniform float tm;${NOISE}
float hh(vec2 q,float c){return texture(mk,q).r<.5?c:texture(st,vec2(q.x,1.-q.y)).r;}
void main(){vec4 s=texture(st,vec2(uv.x,1.-uv.y));float h=s.r;float a=(hh(uv+vec2(px.x,0),h)+hh(uv-vec2(px.x,0),h)+hh(uv+vec2(0,px.y),h)+hh(uv-vec2(0,px.y),h))*.25;
 float v=(s.g+(a-h)*.55)*.9945;for(int i=0;i<16;i++){vec2 d=(uv-sp[i].xy)*vec2(asp,1);v+=sp[i].w*exp(-dot(d,d)/(sp[i].z*sp[i].z));}
 float f=front(uv);v+=exp(-f*f*900.)*.012*(ns(uv*40.+tm*3.)-.35);h=mix(h+v,a,.05)*.9992;float k=step(.5,texture(mk,uv).r)*smoothstep(-.02,.02,f);o=vec4(clamp(h,-2.,2.)*k,clamp(v,-1.,1.)*k,0,1);}`);
const OUT=prog(QUAD,`in vec2 uv;out vec4 o;uniform sampler2D st,mk,dr;uniform vec2 px;uniform float tm,glow;${NOISE}
float H(vec2 q){return texture(st,vec2(q.x,1.-q.y)).r;}
float caus(vec2 p,float t){vec2 q=mod(p*6.2831,6.2831)-250.,i=q;float c=1.;for(int n=0;n<5;n++){float k=t*(1.-3.5/float(n+1));i=q+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x));c+=1./length(vec2(q.x/(sin(i.x+k)/.005),q.y/(cos(i.y+k)/.005)));}c=1.17-pow(c/5.,1.4);return pow(abs(c),8.);}
void main(){float m=texture(mk,uv).r;float f=front(uv);if(m<.02||f<-.03){o=vec4(0,0,0,1);return;}
 float h=H(uv);vec2 g=vec2(H(uv+vec2(px.x,0))-H(uv-vec2(px.x,0)),H(uv+vec2(0,px.y))-H(uv-vec2(0,px.y)));float lap=H(uv+vec2(px.x,0))+H(uv-vec2(px.x,0))+H(uv+vec2(0,px.y))+H(uv-vec2(0,px.y))-4.*h;
 vec2 p=vec2(uv.x*asp,uv.y);vec2 w=vec2(ns(p*3.+tm*.35),ns(p*3.-tm*.3+9.))-.5;vec2 r=g*.35+w*.02;
 float c=caus(p*.62+r*1.4,tm*.55+3.),c2=caus(p*1.05-r+.37,tm*.4+11.);
 float dp=fb(p*1.3+tm*.05);vec3 col=mix(vec3(.0,.055,.10),vec3(.0,.15,.20),dp)+vec3(.20,.72,.82)*c*.75+vec3(.08,.35,.55)*c2*.35;
 col+=vec3(.55,.95,1.)*clamp(-lap*1.6,0.,1.2);vec3 n=normalize(vec3(-g*3.-w*.5,1.));col+=vec3(.9,1.,1.)*pow(max(dot(n,normalize(vec3(-.35,-.5,.8))),0.),60.)*.35;
 vec2 du=vec2(uv.x,1.-uv.y)+clamp(vec2(r.x/asp,-r.y)*.3,-.006,.006);vec2 sh=du+vec2(-.012,.03);
 col*=1.-.65*textureLod(dr,sh,3.5).a;vec4 d=texture(dr,du);col=col*(1.-d.a)+d.rgb*(1.+c*.8);
 col+=(textureLod(dr,du,4.).rgb*.22+textureLod(dr,du,6.).rgb*.22)*glow;
 float e=smoothstep(-.004,.012,f);col=col*e+vec3(.6,.95,1.)*exp(-pow((f-.008)*110.,2.))*.9+vec3(.2,.6,.7)*exp(-max(f,0.)*22.)*.25*e;
 float ed=1.-textureLod(mk,uv,0.).r;col*=smoothstep(.02,.6,m);o=vec4(pow(max(col,0.),vec3(.9)),1);}`);
const NS=128,DRG=prog(`layout(location=0)in float s;layout(location=1)in vec3 pos;layout(location=2)in vec3 nor;layout(location=3)in vec4 dat;uniform sampler2D sp;uniform float len,scl,asp,tm;out vec3 N,V;out vec4 D;out float S;
vec4 at(float r,float k){float x=clamp(k,0.,1.)*float(${NS-1});int i=int(x);return mix(texelFetch(sp,ivec2(i,int(r)),0),texelFetch(sp,ivec2(min(i+1,${NS-1}),int(r)),0),x-float(i));}
void main(){float k=s/len;vec3 C=at(0.,k).xyz,F=normalize(at(1.,k).xyz),U=at(2.,k).xyz;U=normalize(U-F*dot(U,F));vec3 Z=cross(F,U);
 vec3 q=pos;float w=dat.w;q.y+=sin(tm*3.1+dat.z*9.+w*2.4)*w*.32;q.z+=cos(tm*2.6+dat.z*13.+w*2.)*w*.28;
 vec3 P=C+(F*q.x+U*q.y+Z*q.z)*scl;N=F*nor.x+U*nor.y+Z*nor.z;V=P;D=dat;S=s;gl_Position=vec4(P.x/asp*2.-1.,1.-P.y*2.,-P.z*.8,1);}`,
`in vec3 N,V;in vec4 D;in float S;out vec4 o;uniform float tm,fade;
void main(){vec3 n=normalize(N);if(n.z<0.)n=-n;float df=max(dot(n,normalize(vec3(-.35,-.65,.7))),0.),rim=pow(1.-n.z,2.5);vec3 c;int m=int(D.x*10.+.5);vec3 gold=vec3(1.,.66,.18),red=vec3(.78,.09,.04);
 if(m==0){float a=D.y;float px=S*2.5,q=2.,al=0.;for(int k=0;k<2;k++){float rw=floor(px)-float(k);vec2 f=vec2((px-rw)/1.65,(fract(a*16.+.5*mod(rw,2.))-.5)/.5);q=dot(f,f);al=f.x;if(q<1.)break;}
  float edge=smoothstep(.55,.98,q);c=mix(red,gold,clamp(.25+al*.95,0.,1.))*(1.-.72*edge);if(q>=1.)c=red*.3;float belly=smoothstep(.13,.11,abs(a-.5));float rb=.55+.45*smoothstep(.0,.35,abs(fract(S*3.2)-.5));c=mix(c,vec3(1.,.82,.48)*rb,belly);}
 else if(m==1)c=mix(red,gold,.42);else if(m==2)c=vec3(1.,.9,.62);else if(m==3)c=mix(vec3(.95,.22,.04),vec3(1.,.72,.2),D.w*.4);else if(m==4){o=vec4(vec3(.75,1.,.85)*1.3,1)*fade;return;}else c=vec3(1.,.5,.1);
 c=c*(.16+1.05*df)+vec3(.25,.8,.9)*rim*.45+vec3(1.,.9,.6)*pow(df,24.)*.5;o=vec4(c,1)*fade;}`);
// ---------- malha do dragão (unidade = raio do corpo; x frente, y cima, z lado) ----------
const LEN=46;let nIdx;const spineTex=tex(NS,3,gl.RGBA32F,gl.RGBA,gl.FLOAT,gl.NEAREST);
const prof=s=>{const u=s/LEN;return(.72+.33*ss(0,.22,u))*Math.pow(1-Math.pow(u,2.1),.85)+.05};
(function mesh(){const v=[],ix=[];let n=0;const add=(s,p,q,m,a=0,ph=0,w=0)=>{v.push(s,...p,...q,m/10,a,ph,w);return n++};const quad=(a,b,c,d)=>ix.push(a,b,c,b,d,c);
 const rings=420,seg=36;for(let i=0;i<=rings;i++){const s=i/rings*LEN,r=prof(s);for(let j=0;j<=seg;j++){const a=j/seg*TAU;add(s,[0,r*Math.cos(a),r*.92*Math.sin(a)],[0,Math.cos(a),Math.sin(a)],0,j/seg)}}
 for(let i=0;i<rings;i++)for(let j=0;j<seg;j++){const a=i*(seg+1)+j;quad(a,a+1,a+seg+1,a+seg+2)}
 const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 function tube(s,P,R,m,o={}){const N=o.n||18,K=o.k||12,ph=o.ph||0,wv=o.w||0,sq=o.sq||1,b0=n,at=u=>{u*=P.length-1;const i=Math.min(P.length-2,u|0),f=u-i,q=j=>P[clamp(j,0,P.length-1)],[a,b,c,d]=[q(i-1),q(i),q(i+1),q(i+2)];return[0,1,2].map(k=>.5*(2*b[k]+(c[k]-a[k])*f+(2*a[k]-5*b[k]+4*c[k]-d[k])*f*f+(3*b[k]-a[k]-3*c[k]+d[k])*f*f*f))},rad=u=>{u*=R.length-1;const i=Math.min(R.length-2,u|0);return mix(R[i],R[i+1],ss(0,1,u-i))};
  for(let i=0;i<=N;i++){const u=i/N,c=at(u),d=norm(at(Math.min(1,u+.01)).map((x,k)=>x-at(Math.max(0,u-.01))[k])),e=norm(cross(Math.abs(d[2])>.9?[0,1,0]:[0,0,1],d)),f=cross(d,e),r=rad(u);for(let j=0;j<=K;j++){const a=j/K*TAU,q=[0,1,2].map(k=>e[k]*Math.cos(a)*sq+f[k]*Math.sin(a));add(s,c.map((x,k)=>x+q[k]*r),norm(q),m,0,ph,wv*u)}}
  for(let i=0;i<N;i++)for(let j=0;j<K;j++){const a=b0+i*(K+1)+j;quad(a,a+1,a+K+1,a+K+2)}}
 // cabeça
 tube(0,[[-1.4,0,0],[-.3,.22,0],[.7,.3,0],[1.5,.22,0],[2.5,.1,0],[3.15,.16,0],[3.4,.1,0]],[.7,.95,.93,.66,.5,.46,.05],1,{n:34,k:22,sq:.82});
 tube(0,[[-.3,-.3,0],[.8,-.62,0],[1.8,-.98,0],[2.65,-1.02,0],[2.95,-.9,0]],[.55,.5,.36,.28,.04],1,{n:22,k:16,sq:.55});
 tube(0,[[.3,-.35,0],[1.4,-.55,0],[2.3,-.62,0],[2.9,-.45,0]],[.2,.2,.15,.02],5,{sq:.4,w:.12});
 for(const z of[-1,1]){
  tube(0,[[2.95,.42,z*.2],[3.12,.55,z*.3],[3.25,.42,z*.34]],[.14,.2,.06],1);
  tube(0,[[.25,.98,z*.5],[1,.98,z*.66],[1.6,.62,z*.55]],[.1,.23,.05],3);
  tube(0,[[.88,.66,z*.62],[1.08,.68,z*.78],[1.28,.62,z*.62]],[.06,.2,.06],4);
  tube(0,[[-.2,.85,z*.4],[-1.3,1.55,z*.72],[-2.6,1.8,z*.95],[-3.9,2.7,z*1.1]],[.24,.2,.14,.02],2,{n:24});
  tube(0,[[-1.7,1.65,z*.8],[-2.1,2.3,z*.95],[-2.9,2.75,z*1.05]],[.13,.09,.01],2);
  tube(0,[[2.75,.05,z*.42],[3.5,.5,z*1],[2.6,1.3,z*1.6],[0,1.1,z*2],[-3.2,.3,z*2]],[.1,.085,.07,.05,.01],3,{n:44,k:8,w:2.6,ph:z*.3});
  for(let i=0;i<6;i++){const x=1.35+i*.3;tube(0,[[x,-.22+.02*i,z*.34],[x+.03,-.5-(i===5?.26:i===4?.12:0),z*.34]],[.075,.005],2,{n:4,k:6})}
  for(let i=0;i<4;i++){const x=1.55+i*.32;tube(0,[[x,-.82,z*.24],[x+.03,-.56,z*.24]],[.06,.005],2,{n:4,k:6})}
  for(let i=0;i<4;i++)tube(0,[[-.2-i*.12,-.1-i*.12,z*.7],[-1.1,-.1-i*.3,z*1.25],[-2-i*.2,.1-i*.45,z*1.5]],[.2,.13,.01],3,{w:.5,ph:i*.21});}
 for(let i=0;i<34;i++){const a=(i/33-.5)*3.6,l=2.2+1.6*Math.abs(Math.sin(i*7.3)),b=i%3*.5;tube(b,[[-.4,.72*Math.cos(a),.72*Math.sin(a)],[-.4-l*.45,1.35*Math.cos(a),1.35*Math.sin(a)],[-.4-l,1.5*Math.cos(a)+.2,1.5*Math.sin(a)]],[.19,.14,.01],3,{w:1.1,ph:i*.13,k:7})}
 for(let i=0;i<5;i++)tube(0,[[1.9-i*.3,-1.15,(i%2-.5)*.25],[1.5-i*.3,-1.8,(i%2-.5)*.4],[.8-i*.3,-2.2-.2*(i%2),(i%2-.5)*.5]],[.12,.09,.01],3,{w:.7,ph:i*.2,k:7});
 // crista, patas e cauda
 for(let s=1.6;s<LEN-2;s+=.62){const r=prof(s),h=r*(1.75+.2*Math.sin(s*2)),a=add(s,[0,r*.85,.07],[0,.3,1],3),b=add(s+.72,[0,prof(s+.72)*.85,.07],[0,.3,1],3),c=add(s+1.05,[0,h,0],[0,.4,.9],3,0,0,.25),d=add(s,[0,r*.85,-.07],[0,.3,-1],3),e=add(s+.72,[0,prof(s+.72)*.85,-.07],[0,.3,-1],3);ix.push(a,b,c,d,e,c)}
 for(const[s,f]of[[LEN*.2,1],[LEN*.58,-.6]])for(const z of[-1,1]){const y=-2.5,x=z*.35;tube(s,[[0,-.3,z*.6],[-.5,-1.1,z*1.25],[.35+x,-1.8,z*1.5],[.7+x,y,z*1.5]],[.5,.42,.26,.2],1,{n:20});
  for(let i=0;i<4;i++){const q=(i-1.5)*.42,bk=i===3;tube(s,[[.7+x,y,z*1.5],[.7+x+(bk?-.4:.55),y-.12,z*1.5+q],[.7+x+(bk?-.75:1.05),y-.5,z*1.5+q*1.3]],[.17,.13,.01],i%4>4?1:2,{n:8,k:8})}
  for(let i=0;i<4;i++)tube(s,[[-.45,-1.1,z*1.3],[-1.3,-1.1+i*.2,z*1.5],[-2.1,-.9+i*.35,z*1.5]],[.15,.1,.01],3,{w:.6,ph:i*.3,k:7,n:10})}
 for(let i=0;i<16;i++){const a=i/16*TAU;tube(LEN-1.2,[[0,0,0],[-1.6,.7*Math.cos(a),.7*Math.sin(a)],[-3.6-(i%3)*.6,.45*Math.cos(a),.45*Math.sin(a)]],[.2,.22,.01],3,{w:1.2,ph:i*.17,k:7})}
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);let o=0;[1,3,3,4].forEach((c,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,c,gl.FLOAT,false,44,o);o+=c*4});gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(ix),gl.STATIC_DRAW);nIdx=ix.length;DRG.vao=vao;gl.bindVertexArray(null)})();
const VOID=gl.createVertexArray();
// ---------- trajeto ----------
let intro,loop,R0,speed,dBase;
function curve(p,closed){const o=[],n=p.length,q=j=>closed?p[(j+n)%n]:p[clamp(j,0,n-1)];for(let i=0;i<(closed?n:n-1);i++)for(let k=0;k<24;k++){const f=k/24,[a,b,c,d]=[q(i-1),q(i),q(i+1),q(i+2)];o.push([0,1,2].map(k=>.5*(2*b[k]+(c[k]-a[k])*f+(2*a[k]-5*b[k]+4*c[k]-d[k])*f*f+(3*b[k]-a[k]-3*c[k]+d[k])*f*f*f)))}o.push(closed?o[0]:p[n-1]);const l=[0];for(let i=1;i<o.length;i++)l.push(l[i-1]+Math.hypot(o[i][0]-o[i-1][0],o[i][1]-o[i-1][1]));return{o,l,n:l[l.length-1]}}
function pt(c,d){let a=0,b=c.l.length-1;while(b-a>1){const m=a+b>>1;c.l[m]<=d?a=m:b=m}const f=clamp((d-c.l[a])/(c.l[b]-c.l[a]||1));return c.o[a].map((x,k)=>mix(x,c.o[b][k],f))}
const pos=d=>!loop||d<=intro.n?pt(intro,Math.max(0,d)):pt(loop,(d-intro.n)%loop.n);
function route(){const[x0,y0,x1,y1]=box,cx=(x0+x1)/2*A,cy=(y0+y1)/2,bw=(x1-x0)*A,bh=y1-y0;
 if(!WALL){R0=.034;loop=null;const a=Math.min(A,1.7);intro=curve([[-4,0],[-2,.05],[-1.1,.1],[-.35,.27],[.28,.24],[.5,-.06],[.18,-.29],[-.3,-.22],[-.46,.06],[-.18,.27],[.02,.05],[0,-.3],[0,-.7],[0,-2],[0,-4]].map(([x,y],i)=>[A/2+x*a*.85,.52+y,.12*Math.sin(i*1.9)]));
  let i=intro.o.findIndex((p,k)=>k>200&&p[1]<0);speed=.5;dBase=intro.l[i];return}
 R0=.034*Math.min(bh,bw/1.25);const m=R0*3.6,ax=Math.max(.05,bw/2-m),ay=Math.max(.05,bh/2-m),L=[];for(let i=0;i<16;i++){const q=i/16*TAU;L.push([cx+ax*Math.sin(q),cy-ay*Math.sin(2*q),.16*Math.cos(q)])}
 loop=curve(L,true);const ex=clamp(cfg.entryX,x0,x1)*A,g=curve([[ex,y1+3,.16],[ex,y1+1,.16],[ex,y1+.05,.16],[mix(ex,cx,.6),cy+bh*.2,.16],L[0],L[1]]);const cut=g.o.length-25;intro={o:g.o.slice(0,cut+1),l:g.l.slice(0,cut+1)};intro.n=intro.l[cut];speed=.3*Math.sqrt(bh)+.08;dBase=intro.l[intro.o.findIndex(p=>p[1]<bot)]}
const headD=t=>dBase+speed*((t-T.exit)-.35*(Math.cos(t*.8)-Math.cos(T.exit*.8)));
const spine=new Float32Array(NS*12);function buildSpine(t){const hd=headD(t),L=LEN*R0,C=[],F=[];for(let i=0;i<NS;i++){const u=i/(NS-1),d=hd-u*L,p=pos(d),q=pos(d+.01),r=pos(d-.01),x=q[0]-r[0],y=q[1]-r[1],l=Math.hypot(x,y)||1,w=R0*1.5*ss(.03,.3,u)*Math.sin(u*17-t*2.6);C.push([p[0]-y/l*w,p[1]+x/l*w,p[2]+R0*Math.cos(u*17-t*2.6)*ss(.03,.3,u)])}
 for(let i=0;i<NS;i++){const a=C[Math.max(0,i-1)],b=C[Math.min(NS-1,i+1)],v=[a[0]-b[0],a[1]-b[1],a[2]-b[2]],l=Math.hypot(...v)||1;F.push(v.map(x=>x/l))}
 for(let i=0;i<NS;i++){let tx=0,n=0;for(let j=Math.max(0,i-7);j<=Math.min(NS-1,i+7);j++){tx+=F[j][0];n++}const roll=(1-tx/n)*Math.PI/2*.94+.18,f=F[i],l=Math.hypot(f[0],f[1])||1,nx=f[1]/l,ny=-f[0]/l;spine.set([...C[i],1],i*4);spine.set([...f,0],(NS+i)*4);spine.set([nx*Math.cos(roll),ny*Math.cos(roll),Math.sin(roll),0],(NS*2+i)*4)}return C}
// ---------- alvos e máscara ----------
const SW=512,SH=288;let sim=[],drFB,drTex,drDep,mask;const mc=document.createElement('canvas');
for(let i=0;i<2;i++){const x=tex(SW,SH,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT),f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,x,0);sim.push({x,f})}
const clearSim=()=>sim.forEach(s=>{gl.bindFramebuffer(gl.FRAMEBUFFER,s.f);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT)});
function areas(){mc.width=W;mc.height=H;const c=mc.getContext('2d'),on=WALL?cfg.areas.filter(a=>a.on&&a.pts.length>2):[],off=WALL?cfg.areas.filter(a=>!a.on&&a.pts.length>2):[];const poly=a=>{c.beginPath();a.pts.forEach(([x,y])=>c.lineTo(x*W,y*H));c.closePath();c.fill()};
 c.fillStyle=on.length?'#000':'#fff';c.fillRect(0,0,W,H);c.filter='blur(1.5px)';c.fillStyle='#fff';on.forEach(poly);c.fillStyle='#000';off.forEach(poly);c.filter='none';
 box=on.length?[0,1].map(k=>Math.min(...on.flatMap(a=>a.pts.map(p=>p[k])))).concat([0,1].map(k=>Math.max(...on.flatMap(a=>a.pts.map(p=>p[k]))))):[0,0,1,1];bot=box[3];box=AREA;
 if(mask)gl.deleteTexture(mask);mask=tex(1,1,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,mc);route()}
function size(){W=cv.width=innerWidth;H=cv.height=innerHeight;A=W/H;if(drTex){gl.deleteTexture(drTex);gl.deleteRenderbuffer(drDep)}else drFB=gl.createFramebuffer();
 drTex=tex(W,H,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);drDep=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,drDep);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,W,H);
 gl.bindFramebuffer(gl.FRAMEBUFFER,drFB);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,drTex,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,drDep);areas();clearSim()}
// ---------- quadro ----------
const src=()=>WALL?[clamp(cfg.entryX,box[0],box[2]),bot+.01]:[.5,.52];
const radius=(t,now)=>{if(WALL)return t===null||t<T.wall?-1:3.4*Math.pow(clamp((t-T.wall)/9),1.35)+.03*ss(T.wall,T.wall+.4,t);const idle=.035+.004*Math.sin(now*2);return t===null?idle:idle+2.4*Math.pow(clamp((t-T.drop)/8),1.5)};
const sp=new Float32Array(64);let C=null;
function common(p,r){gl.uniform2f(p.u.src,...src());gl.uniform1f(p.u.rad,r);gl.uniform1f(p.u.asp,A);gl.uniform2f(p.u.px,1/SW,1/SH)}
function step(t,now){const r=radius(t,now);sp.fill(0);let k=0;const put=(x,y,rad,f)=>{if(k<16)sp.set([x,y,rad,f],4*k++)};
 if(t!==null){C=buildSpine(t);if(t>T.dragon)for(let i=0;i<11;i++){const c=C[Math.min(NS-1,i*11)];put(c[0]/A,c[1],R0*(i?1:1.8),(i?.0014:.005)*Math.sin(now*7+i*2))}
  if(!WALL&&Math.abs(t-T.drop)<.1)put(.5,.52,.03,-.12);if(!WALL&&t>T.drop&&t<T.drop+3)put(.5,.52,.02,.03*Math.sin(t*13));
  if(WALL&&t>T.wall&&t<T.wall+5)put(src()[0],bot-.02,.04,.05*Math.sin(t*10));if(Math.abs(t-T.exit-.1)<.12)put(WALL?src()[0]:.5,WALL?bot-.05:.04,.07,.09)}else C=null;
 if(Math.random()<.02)put(mix(box[0],box[2],Math.random()),mix(box[1],box[3],Math.random()),.012,-.12);
 gl.viewport(0,0,SW,SH);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(VOID);gl.useProgram(SIM.p);common(SIM,r);gl.uniform1f(SIM.u.tm,now);bind(1,mask,SIM.u.mk);
 for(let i=0;i<2;i++){gl.uniform4fv(SIM.u.sp,i?new Float32Array(64):sp);gl.bindFramebuffer(gl.FRAMEBUFFER,sim[1].f);bind(0,sim[0].x,SIM.u.st);gl.drawArrays(gl.TRIANGLES,0,3);sim.reverse()}}
function draw(t,now){gl.bindFramebuffer(gl.FRAMEBUFFER,drFB);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const fade=t===null||!C?0:WALL?ss(T.exit-.6,T.exit,t):ss(T.dragon,T.dragon+2.4,t);
 if(fade>0){gl.enable(gl.DEPTH_TEST);gl.useProgram(DRG.p);gl.bindVertexArray(DRG.vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,spineTex);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,NS,3,gl.RGBA,gl.FLOAT,spine);gl.uniform1i(DRG.u.sp,0);gl.uniform1f(DRG.u.len,LEN);gl.uniform1f(DRG.u.scl,R0);gl.uniform1f(DRG.u.asp,A);gl.uniform1f(DRG.u.tm,now);gl.uniform1f(DRG.u.fade,fade);gl.drawElements(gl.TRIANGLES,nIdx,gl.UNSIGNED_INT,0)}
 gl.disable(gl.DEPTH_TEST);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,drTex);gl.generateMipmap(gl.TEXTURE_2D);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);gl.bindVertexArray(VOID);gl.useProgram(OUT.p);common(OUT,radius(t,now));gl.uniform1f(OUT.u.tm,now);gl.uniform1f(OUT.u.glow,1);bind(0,sim[0].x,OUT.u.st);bind(1,mask,OUT.u.mk);bind(2,drTex,OUT.u.dr);gl.drawArrays(gl.TRIANGLES,0,3)}
// ---------- início ----------
const still=()=>{const a=+AT;clearSim();for(let t=Math.max(0,a-5);t<a;t+=1/60)step(t,t);draw(a,a)};
addEventListener('resize',()=>{size();if(AT)still()});size();
if(AT)still();else{t0=Date.now()-5300;
 let last=performance.now(),acc=0;(function frame(n){const dt=Math.min(.05,(n-last)/1000);last=n;fps=fps*.95+.05/(dt||.016);let t=t0===null?null:(Date.now()-t0)/1000;if(t!==null&&t<0)t=null;acc=Math.min(acc+dt,.05);while(acc>=1/60-.002){step(t,n/1000);acc=Math.max(0,acc-1/60)}draw(t,n/1000);requestAnimationFrame(frame)})(last)}
