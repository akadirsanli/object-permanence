/* shaders.js - GLSL ES 3.00 */
(function () {
  'use strict';
  const OP = (globalThis.OP = globalThis.OP || {});
  const S = (OP.SH = {});
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`;
  const NOISE = `
uint hsh(uvec3 v){ uint h=v.x*374761393u ^ v.y*668265263u ^ v.z*1274126177u; h=(h^(h>>13u))*1103515245u; return h^(h>>16u); }
float h3(ivec3 v){ return float(hsh(uvec3(v))&0xffffu)/65535.; }
float cellHash(vec3 p){ return h3(ivec3(floor((p+.13)/.5))); }
float vn(vec2 p){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h3(ivec3(i,7)),h3(ivec3(i+ivec2(1,0),7)),f.x),mix(h3(ivec3(i+ivec2(0,1),7)),h3(ivec3(i+ivec2(1,1),7)),f.x),f.y); }
float vn3(vec3 p){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p); f=f*f*(3.-2.*f);
  #define H(a,b,c) h3(i+ivec3(a,b,c))
  return mix(mix(mix(H(0,0,0),H(1,0,0),f.x),mix(H(0,1,0),H(1,1,0),f.x),f.y),mix(mix(H(0,0,1),H(1,0,1),f.x),mix(H(0,1,1),H(1,1,1),f.x),f.y),f.z); }
`;
  const SKY = `
uniform vec3 uTop,uHor,uBot,uSunCol,uSunDir;
vec3 sky(vec3 d){ return d.y>0. ? mix(uHor,uTop,pow(d.y,.55)) : mix(uHor,uBot,min(1.,pow(-d.y,.45)*1.15)); }
`;
  const TONE = `
vec3 tone(vec3 c){ float m=max(max(c.r,c.g),max(c.b,1e-4)); float t=1.-exp(-1.22*m);
  vec3 a=c*(t/m), b=1.-exp(-1.22*c); return clamp(mix(a,b,.4),0.,1.); }
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055, step(.0031308,c)); }
`;

  const VERT = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol;
layout(location=3) in vec2 aLm; layout(location=4) in vec4 aFace; layout(location=5) in float aMat;
uniform mat4 uVP,uModel;
out vec3 vPos,vNor,vCol; out vec2 vLm; out vec4 vFace; flat out float vMat;
void main(){ vec4 p=uModel*vec4(aPos,1.); vPos=p.xyz; vNor=normalize(mat3(uModel)*aNor); vCol=aCol; vLm=aLm; vFace=aFace; vMat=aMat; gl_Position=uVP*p; }`;

  S.depth = [HEAD + `layout(location=0) in vec3 aPos; uniform mat4 uVP,uModel; void main(){ gl_Position=uVP*uModel*vec4(aPos,1.); }`, HEAD + `void main(){}`];

  S.world = [VERT, HEAD + NOISE + SKY + `
in vec3 vPos,vNor,vCol; in vec2 vLm; in vec4 vFace; flat in float vMat;
uniform sampler2D uLight; uniform sampler2DShadow uShadow; uniform mat4 uSunVP; uniform vec3 uEye; uniform float uTexel,uTime,uGlow,uHasLm; uniform vec4 uLamp; uniform vec3 uLampCol;
out vec4 o;
float shade(vec3 p,vec3 n){ vec4 q=uSunVP*vec4(p+n*.035,1.); vec3 s=q.xyz*.5+.5; if(s.x<0.||s.y<0.||s.x>1.||s.y>1.||s.z>1.) return 1.;
  float a=0.; for(int i=0;i<8;i++){ float t=float(i)*2.4,r=sqrt((float(i)+.5)/8.)*1.7; a+=texture(uShadow,vec3(s.xy+vec2(cos(t),sin(t))*r*uTexel,s.z-.0004)); } return a/8.; }
void main(){
  vec3 n=normalize(vNor), toE=uEye-vPos; float dist=length(toE); vec3 alb=vCol;
  if(vMat>1.5&&vMat<2.5){ vec2 q=vFace.xy/vFace.zw; o=vec4(vCol*(1.9+.5*vn(q*3.+uTime*.4))*(.75+.45*smoothstep(1.,.0,abs(q.x-.5)*1.6)),1.); return; }
  if(vMat>.5&&vMat<1.5){ float l=.92+.25*uGlow; o=vec4(vCol*l+vCol*uGlow*.35*(.5+.5*sin(uTime*2.4+vPos.x*.6)),1.); return; }
  float px=fwidth(vFace.x)+fwidth(vFace.y);
  float g=vn(vFace.xy*1.1+vPos.yz*.31)*.6+vn(vFace.xy*4.3)*.25; float fine=vn(vFace.xy*38.)*exp(-px*60.);
  alb*=.93+.1*g+.05*fine;
  if(vMat>2.5&&n.y>.5){ vec2 t=vPos.xz/.6, c=abs(fract(t)-.5); float ln=smoothstep(.485-px*1.2,.492,max(c.x,c.y)); alb=mix(alb*(.95+.08*h3(ivec3(floor(t),3))),alb*.62,ln*exp(-px*14.)); }
  vec2 ed=min(vFace.xy,vFace.zw-vFace.xy); float e=min(ed.x,ed.y); alb*=1.+.16*(1.-smoothstep(.0,.03+px,e))*exp(-px*10.);
  vec3 amb=sky(normalize(n+vec3(0.,.15,0.)))*(.55+.2*n.y);
  if(uHasLm>.5&&vLm.x>=0.){ vec4 l=texture(uLight,vLm); if(l.a>.02) amb=l.rgb/l.a; }
  float nl=dot(n,uSunDir), sh=nl>0.?shade(vPos,n)*nl:0.;
  vec3 c=alb*(amb+uSunCol*sh);
  if(uLamp.w>0.){ vec3 l=uLamp.xyz-vPos; float d2=dot(l,l); c+=alb*uLampCol*(.25+.75*max(dot(n,l)/sqrt(d2),0.))*uLamp.w/(1.+d2); }
  float low=clamp((-vPos.y-6.)/26.,0.,1.); float f=1.-exp(-dist*.0062)*(1.-low*low*(3.-2.*low));
  c=mix(c,sky(-toE/dist),f);
  o=vec4(c,1.); }`];

  S.sky = [HEAD + `uniform mat3 uBasis; uniform vec2 uTan; out vec3 vD; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vD=uBasis*vec3(p*uTan,1.); gl_Position=vec4(p,.99999,1.); }`,
    HEAD + NOISE + SKY + `in vec3 vD; uniform float uTime,uStars; out vec4 o;
void main(){ vec3 d=normalize(vD); vec3 c=sky(d); float s=dot(d,uSunDir);
  float cl=vn3(vec3(d.xz/(abs(d.y)+.22)*1.4+uTime*.008,2.))*.6+vn3(vec3(d.xz/(abs(d.y)+.22)*3.7+uTime*.012,5.))*.4;
  c=mix(c,c*.55+uHor*.62,smoothstep(.52,.8,cl)*smoothstep(.02,.3,d.y)*.55*(1.-uStars));
  c+=uSunCol*(smoothstep(.9993,.9996,s)*3.+pow(max(s,0.),180.)*.35+pow(max(s,0.),14.)*.07);
  if(uStars>.5){ vec3 q=d*140.; ivec3 i=ivec3(floor(q)); float h=h3(i); float r=length(fract(q)-.5); c+=vec3(.8,.9,1.)*smoothstep(.985,1.,h)*smoothstep(.4,.05,r)*(1.2+sin(uTime*2.+h*900.)*.4)*smoothstep(-.1,.3,d.y); }
  o=vec4(c,1.); }`];

  S.glass = [VERT, HEAD + NOISE + SKY + `in vec3 vPos,vNor,vCol; in vec4 vFace; uniform vec3 uEye; uniform float uMirror; out vec4 o;
void main(){ vec3 v=normalize(vPos-uEye), n=normalize(vNor); float c=abs(dot(v,n)); vec3 r=reflect(v,n); float fr=.04+.96*pow(1.-c,5.);
  float st=smoothstep(.35,.65,vn(vec2(vFace.x*.55+vFace.y*.55,1.3)))*.09; vec2 ed=min(vFace.xy,vFace.zw-vFace.xy); float e=1.-smoothstep(.0,.035,min(ed.x,ed.y));
  vec3 col=sky(r)*(1.+.3*st)+vec3(.02,.09,.08); float a=clamp(fr*.75+st+.05+e*.55,0.,.92);
  if(uMirror>.5){ col=vec3(.78,.86,.88); a=.07+st*.7+e*.6; }
  o=vec4(col,a); }`];

  S.decal = [HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; uniform mat4 uVP; out vec2 vUv; void main(){ vUv=aUv; gl_Position=uVP*vec4(aPos,1.); }`,
    HEAD + `in vec2 vUv; uniform sampler2D uTex; uniform vec3 uPaint; out vec4 o; void main(){ float a=texture(uTex,vUv).a; o=vec4(mix(vec3(1.),uPaint,a),1.); }`];

  /* Path traced light. Each texel of the atlas is a point on a wall; it looks
     around, sees sky, sun and other walls, and averages for a few seconds. */
  S.bake = [HEAD + `layout(location=0) in vec2 aXY; layout(location=1) in vec3 aPos; layout(location=2) in vec3 aNor; layout(location=3) in vec3 aMin; layout(location=4) in vec3 aMax;
out vec3 vP; flat out vec3 vN,vMn,vMx; void main(){ vP=aPos; vN=aNor; vMn=aMin; vMx=aMax; gl_Position=vec4(aXY*2.-1.,0.,1.); }`,
  HEAD + SKY + `in vec3 vP; flat in vec3 vN,vMn,vMx; uniform highp sampler2D uBoxes; uniform int uN; uniform int uSample; out vec4 o;
uint st; float rnd(){ st=st*747796405u+2891336453u; uint w=((st>>((st>>28u)+4u))^st)*277803737u; w=(w>>22u)^w; return float(w>>8u)/16777216.; }
bool hit(vec3 ro,vec3 rd,float mt,out float t,out int id,out vec3 n){ vec3 inv=1./rd; t=mt; id=-1; 
  for(int i=0;i<uN;i++){ vec3 a=(texelFetch(uBoxes,ivec2(i,0),0).xyz-ro)*inv,b=(texelFetch(uBoxes,ivec2(i,1),0).xyz-ro)*inv; vec3 lo=min(a,b),hi=max(a,b);
    float t0=max(max(lo.x,lo.y),lo.z),t1=min(min(hi.x,hi.y),hi.z); if(t1>t0&&t0>1e-4&&t0<t){ t=t0; id=i; n=-sign(rd)*step(lo.yzx,lo.xyz)*step(lo.zxy,lo.xyz); } }
  return id>=0; }
vec3 cosine(vec3 n,vec2 u){ float r=sqrt(u.x),a=6.2831853*u.y; vec3 t=abs(n.y)>.5?vec3(1,0,0):vec3(0,1,0); vec3 b=normalize(cross(n,t)); t=cross(b,n); return normalize(t*cos(a)*r+b*sin(a)*r+n*sqrt(max(0.,1.-u.x))+1e-5); }
void main(){
  vec3 n=vN, p=clamp(vP,vMn,vMx)+n*.004; ivec2 px=ivec2(gl_FragCoord.xy);
  for(int i=0;i<uN;i++){ vec3 a=texelFetch(uBoxes,ivec2(i,0),0).xyz,b=texelFetch(uBoxes,ivec2(i,1),0).xyz; if(all(greaterThan(p,a+1e-3))&&all(lessThan(p,b-1e-3))){ o=vec4(0.); return; } }
  st=uint(px.x)*1973u+uint(px.y)*9277u+26699u; vec2 base=vec2(rnd(),rnd()); vec2 u=fract(base+float(uSample)*vec2(.7548776662,.5698402910)); st+=uint(uSample)*7919u; rnd();
  vec3 L=vec3(0.), T=vec3(1.); vec3 d=cosine(n,u);
  for(int k=0;k<3;k++){ float t; int id; vec3 hn; if(!hit(p,d,1e4,t,id,hn)){ L+=T*sky(d); break; }
    vec4 c=texelFetch(uBoxes,ivec2(id,2),0); if(c.a>.5){ L+=T*c.rgb*2.2; break; }
    p+=d*t+hn*.004; T*=c.rgb; float nl=dot(hn,uSunDir); if(nl>0.){ float t2; int i2; vec3 n2; if(!hit(p,normalize(uSunDir+1e-5),1e4,t2,i2,n2)) L+=T*uSunCol*nl; }
    d=cosine(hn,vec2(rnd(),rnd())); }
  o=vec4(min(L,vec3(12.)),1.); }`];

  /* What is left when the eyes are closed. */
  const MEM = `
uniform sampler2D uCap; uniform highp sampler2D uCapD; uniform mat4 uCapVP; uniform vec3 uCapEye; uniform vec2 uCapPx; uniform vec2 uCapTan;
uniform float uMem,uTime,uAge,uDim;
float linz(float d){ return 2.*.05*400./(400.05-(d*2.-1.)*399.95); }
vec3 after(vec3 hdr){ vec3 c=tone(hdr); float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b)); vec3 k=(mx+mn)-c; k=mix(vec3(dot(k,vec3(.3,.59,.11))),k,1.35); return max(k,0.)*(.35+.75*mx); }
`;
  S.memory = [VERT, HEAD + NOISE + TONE + MEM + `
in vec3 vPos,vNor,vCol; in vec4 vFace; flat in float vMat; uniform vec3 uEye; uniform vec4 uFelt; uniform vec2 uErode; out vec4 o;
void main(){
  vec3 n=normalize(vNor), toC=uCapEye-vPos; float dc=length(toC), c=dot(n,toC)/dc; bool seen=false; vec3 col=vec3(0.); float rim=0.;
  vec4 q=uCapVP*vec4(vPos,1.); float cell=cellHash(vPos-n*.01*0.); float gone=uErode.x>0.?uAge-(uErode.x+uErode.y*cell):-1.;
  if(c>0.&&q.w>.02&&gone<0.){ vec2 s=q.xy/q.w*.5+.5;
    if(s.x>0.&&s.y>0.&&s.x<1.&&s.y<1.){
      float tol=min(.35,.012+q.w*.0012+q.w*uCapPx.y*2.*uCapTan.y/max(c,.02)); float z=linz(texture(uCapD,s).r);
      if(q.w<z+tol){ seen=true; col=after(textureLod(uCap,s,0.).rgb);
        vec2 e=uCapPx*5.; for(int i=0;i<4;i++){ vec2 w=s+vec2(i==0?e.x:i==1?-e.x:0.,i==2?e.y:i==3?-e.y:0.); if(linz(texture(uCapD,w).r)<q.w-tol*6.-.15) rim=1.; }
        vec2 b=min(s,1.-s); rim=max(rim,1.-smoothstep(0.,.006,min(b.x,b.y))); } } }
  float de=distance(uEye,vPos); vec3 V=(uEye-vPos)/de; bool front=dot(n,V)>0.;
  if(!seen){ float r=length(vPos.xz-uFelt.xz); if(n.y>.5&&abs(vPos.y-uFelt.y)<.12&&r<uFelt.w){ float w=.5+.5*cos(r*17.-uTime*2.2); float f=(1.-r/uFelt.w); o=vec4(vec3(1.,.62,.38)*(.02+.3*pow(w,6.))*f*uMem,1.); return; } discard; }
  float lod=max(-3.,log2(de*.32)); float s0=.018*exp2(floor(lod)); vec2 fu=vFace.xy;
  float ga=h3(ivec3(floor(fu/s0),11)), gb=h3(ivec3(floor(fu/(s0*2.)),11)); float gr=mix(ga,gb,fract(lod));
  vec2 ed=min(vFace.xy,vFace.zw-vFace.xy); float px=fwidth(vFace.x)+fwidth(vFace.y); float edge=1.-smoothstep(px*.6,px*1.6+.006,min(ed.x,ed.y));
  float fl=.93+.07*sin(uTime*1.7+vPos.x*.4+vPos.z*.3);
  col*=(.5+.85*gr*gr)*fl; col+=(col*1.4+.03)*edge; col+=vec3(1.,.9,.75)*rim*.5;
  if(!front){ float hs=step(.5,fract((fu.x+fu.y)*3.)); col*=.3+.3*hs; }
  if(uErode.x>0.){ float near=smoothstep(-.5,0.,gone); col=mix(col,vec3(1.)*(.4+gr),near*.8); col*=1.-.55*smoothstep(0.,uErode.x+uErode.y,uAge); }
  col*=mix(1.,.72,smoothstep(0.,25.,uAge));
  o=vec4(col*.82*uMem*uDim,1.); }`];

  S.void = [S.sky[0], HEAD + NOISE + TONE + SKY + MEM + `in vec3 vD; uniform vec3 uCF,uCR,uCU; out vec4 o;
void main(){ vec3 d=normalize(vD); float s=.5+.5*dot(d,uSunDir);
  vec3 w=d*2.2+vec3(0.,uTime*.07,uTime*.04); float a=vn3(w+vn3(w*1.7+uTime*.05)*1.6), b=vn3(w*2.6-uTime*.06);
  vec3 c=mix(vec3(.006,.004,.014),vec3(.075,.012,.012),s*s*s)*(.5+a);
  c+=vec3(.05,.02,.09)*smoothstep(.62,.95,a)*b+vec3(.01,.05,.045)*smoothstep(.66,.95,b)*a;
  vec3 q=d*190.; c+=vec3(.5,.45,.7)*step(.9965,h3(ivec3(floor(q))+int(uTime*9.)))*.12;
  float z=dot(d,uCF); if(z>.01){ vec2 t=vec2(dot(d,uCR)/uCapTan.x,dot(d,uCU)/uCapTan.y)/z; if(abs(t.x)<1.&&abs(t.y)<1.){ vec2 u=t*.5+.5; if(texture(uCapD,u).r>.99999){ float g=h3(ivec3(floor(d*160.))+5); c+=after(textureLod(uCap,u,0.).rgb)*.1*(.4+g)*uMem*uDim; } } }
  o=vec4(c,1.); }`];

  /* Drifting specks: dust in daylight, sparks behind the eyelids. */
  S.motes = [HEAD + NOISE + `uniform mat4 uVP; uniform vec3 uEye; uniform float uTime,uDark,uPx; out float vA; out vec3 vC;
void main(){ int i=gl_VertexID; vec3 r=vec3(h3(ivec3(i,1,1)),h3(ivec3(i,2,1)),h3(ivec3(i,3,1))); vec3 v=(r-.5)*vec3(.5,.16,.5)+vec3(.12,-.05-.1*(1.-uDark),.07); vec3 B=vec3(22.,12.,22.);
  vec3 p=r.zxy*B+v*uTime*(1.-.4*uDark)+vec3(sin(uTime*.5+r.x*40.),0.,cos(uTime*.4+r.y*40.))*.3; p=mod(p-uEye,B)-B*.5; float d=length(p); gl_Position=uVP*vec4(p+uEye,1.);
  gl_PointSize=clamp(uPx*(.012+.016*r.y)/max(d,.4),1.,uPx*.02); vA=smoothstep(10.,5.,d)*smoothstep(.4,1.2,d)*(.4+.6*sin(uTime*(1.+r.x*2.)+r.z*50.)); vC=mix(vec3(1.6,1.5,1.3),mix(vec3(1.,.5,.3),vec3(.3,.8,1.),r.x),uDark); }`,
  HEAD + `in float vA; in vec3 vC; uniform float uDark; out vec4 o; void main(){ float r=length(gl_PointCoord-.5); float a=smoothstep(.5,.1,r)*max(vA,0.)*.5; o=vec4(vC*a,a*(1.-uDark)*.6); }`];

  /* Lights under the feet, in the last chapter. */
  S.steps = [HEAD + `uniform mat4 uVP; uniform vec4 uStep[32]; out vec2 vQ; flat out float vAge; void main(){ vec4 s=uStep[gl_InstanceID]; vec2 q=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1); vQ=q; vAge=s.w; float k=1.5; gl_Position=uVP*vec4(s.x+q.x*k,s.y+.02,s.z+q.y*k,1.); }`,
    HEAD + `in vec2 vQ; flat in float vAge; uniform float uTime; out vec4 o; void main(){ float r=length(vQ); float grow=min(1.,vAge*1.6); float c=exp(-r*r*26.)*1.6; float ring=exp(-pow((r-grow*.85)*13.,2.))*.7*exp(-vAge*1.1); float inn=exp(-pow((r-.25)*22.,2.))*.5; float a=(c+inn)*exp(-vAge*.16)*min(1.,vAge*6.)+ring; o=vec4(vec3(1.,.66,.3)*a,0.); }`];

  const QUAD = HEAD + `out vec2 vUv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vUv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
  S.bright = [QUAD, HEAD + `in vec2 vUv; uniform sampler2D uTex; uniform vec2 uPx; uniform float uKnee; out vec4 o; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec3 s=min(texture(uTex,vUv+uPx*vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.)).rgb,vec3(6.)); c+=s*smoothstep(uKnee,uKnee*2.2,max(s.r,max(s.g,s.b))); } o=vec4(c*.25,1.); }`];
  S.blur = [QUAD, HEAD + `in vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o; void main(){ vec3 c=texture(uTex,vUv).rgb*.2; float w[4]=float[4](.17,.12,.07,.04); for(int i=0;i<4;i++){ vec2 d=uDir*(float(i)*2.+1.5); c+=(texture(uTex,vUv+d).rgb+texture(uTex,vUv-d).rgb)*w[i]; } o=vec4(c,1.); }`];
  S.post = [QUAD, HEAD + NOISE + TONE + `in vec2 vUv; uniform sampler2D uTex,uBloom; uniform vec2 uRes; uniform float uLid,uDarkness,uTime,uFade,uSat; uniform vec3 uFadeCol,uLidCol; out vec4 o;
void main(){ vec2 p=vUv*2.-1.; vec3 c=texture(uTex,vUv).rgb+texture(uBloom,vUv).rgb*mix(.3,.75,uDarkness);
  c=mix(tone(c),c/(1.+c*.35),uDarkness); float v=dot(p*vec2(.8,.9),p*vec2(.8,.9)); c*=1.-mix(.16,.45,uDarkness)*smoothstep(.35,1.7,v);
  c=mix(vec3(dot(c,vec3(.25,.65,.1))),c,uSat);
  if(uLid>.001){ float open=(1.-uLid)*1.55; float up=open*(1.-.3*p.x*p.x)-p.y, dn=open*.8*(1.-.22*p.x*p.x)+p.y; float e=min(up,dn); float k=smoothstep(-.02,.2,e); float lash=.0; vec3 lid=uLidCol*(.25+.75*smoothstep(-1.6,.0,e))*(.8+.3*vn(p*7.)); c=mix(lid,c*mix(vec3(1.),vec3(1.,.72,.6),smoothstep(.7,.1,e)*.6),k); }
  c=mix(c,uFadeCol,uFade); c=srgb(clamp(c,0.,1.));
  c+=(h3(ivec3(gl_FragCoord.xy,int(uTime*24.)))-.5)*mix(.018,.045,uDarkness); o=vec4(c,1.); }`];
})();
