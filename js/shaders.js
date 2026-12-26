/* shaders.js - all GLSL. */
(function () {
  'use strict';
  const LT = (globalThis.LT = globalThis.LT || {}), H = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DShadow;\n';
  const QUAD = H + 'out vec2 vUv;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUv=p;gl_Position=vec4(p*2.-1.,0.,1.);}';

  const NOISE = `
float h1(float n){return fract(sin(n)*43758.5453);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}
`;
  const SKY = NOISE + `
uniform vec3 uTop,uHor,uGlow,uKey,uKeyDir;uniform float uDay,uTime,uDawn;
vec3 sky(vec3 d,float blur){
  float e=d.y,az=atan(d.x,-d.z);
  vec3 c=mix(uHor*mix(.75,1.,uDay),uTop,pow(clamp(e*1.35,0.,1.),mix(.42,.6,uDay)));
  float cl=fbm(vec2(az*2.2,e*7.)+uTime*.004);
  c+=mix(uGlow*.10,vec3(.16,.13,.1),uDay)*smoothstep(.42,.8,cl)*smoothstep(-.02,.2,e)*(1.-smoothstep(.35,.9,e));
  c+=uGlow*.22*(1.-uDay)*exp(-abs(e-.02)*9.)*(.55+.45*sin(az*2.+1.));
  float s=max(dot(d,uKeyDir),0.);
  c+=uKey*(uDawn*(pow(s,900.)*14.+pow(s,24.)*.55+pow(s,5.)*.25)+uDay*(pow(s,700.)*8.+pow(s,8.)*.15));
  if(blur<.6)for(int i=2;i>=0;i--){
    float fi=float(i),n=34.+fi*22.,a=az/6.2831853*n+fi*7.3,id=floor(a),r=h1(id+fi*91.7),w=fract(a);
    float hgt=(.05+.17*r*r)*(1.+fi*.55)-.02; if(w<.06||w>.55+.45*h1(id*3.1))hgt-=.03+.05*r;
    if(e<hgt){float t=.34+.26*fi;vec3 b=mix(uTop*.25,uHor*.8,mix(t,t*.6+.35,max(uDay,uDawn)));
      vec2 g=vec2(w*(7.+4.*r),e*150.);vec2 q=fract(g);float on=step(.72,h2(floor(g)+id*3.7+fi*50.))*step(.25,q.x)*step(.3,q.y);
      b+=on*mix(vec3(1.,.72,.4),uGlow,step(.7,r))*(.5-.13*fi)*(1.-max(uDay,uDawn*.8))*(1.-blur);
      if(r>.86&&e>hgt-.006)b+=vec3(1.,.1,.06)*step(.5,fract(uTime*.4+r*9.))*(1.-uDay);
      c=b;}
  }
  return mix(c,uHor*mix(.16,.75,max(uDay,uDawn*.7)),smoothstep(.0,-.32,e));
}
`;
  /* The sky is costly and changes slowly, so reflections and haze read it from
     a small picture: upper half with the city, lower half without. */
  const SKY_FS = H + SKY + `
in vec2 vUv;out vec4 o;
void main(){float b=vUv.y<.5?1.:0.,v=fract(vUv.y*2.)*2.-1.,e=sign(v)*v*v,az=(vUv.x-.5)*6.2831853,c=sqrt(max(1.-e*e,0.));o=vec4(sky(vec3(sin(az)*c,e,-cos(az)*c),b),1.);}`;
  const SKYTEX = `
uniform sampler2D uSky;vec3 skyT(vec3 d,float b){float v=(.5+.5*sign(d.y)*sqrt(abs(d.y)))*.5;return textureLod(uSky,vec2(atan(d.x,-d.z)/6.2831853+.5,clamp(v,.004,.496)+(b>.5?0.:.5)),0.).rgb;}
`;
  const LIGHTS = `
uniform vec4 uLP[20];uniform vec3 uLC[20];uniform int uLN;
`;

  const SCENE_VS = H + `
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNor;layout(location=2) in vec2 aUv;layout(location=3) in vec3 aCol;layout(location=4) in vec4 aMat;
uniform mat4 uVP;uniform vec3 uOff,uEye;invariant gl_Position;out vec3 vP,vN,vC;out vec2 vUv;flat out vec4 vM;
void main(){vP=aPos+uOff;if(aMat.w>.5)vP+=normalize(vP-uEye)*.02;vN=aNor;vC=aCol;vUv=aUv;vM=aMat;gl_Position=uVP*vec4(vP,1.);}`;
  // aMat: material, env (1 = daylight of 1989), can be photographed, cut face
  const SCENE_FS = H + SKY + LIGHTS + `
in vec3 vP,vN,vC;in vec2 vUv;flat in vec4 vM;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
uniform vec3 uEye;uniform float uKeyPow,uRain,uAmb,uTexel;uniform mat4 uSVP;uniform sampler2DShadow uShadow;uniform sampler2D uAtlas;
vec2 oct(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);vec2 p=n.xy;if(n.z<0.)p=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);return p;}
float shade(vec3 p,vec3 n){vec4 s=uSVP*vec4(p+n*.06,1.);vec3 q=s.xyz*.5+.5;if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  float a=0.,k=uTexel;for(int i=0;i<9;i++)a+=textureLod(uShadow,vec3(q.xy+vec2(float(i%3)-1.,float(i/3)-1.)*k*1.2,q.z-.0006),0.);return a/9.;}
float ripple(vec2 p,out vec2 g){g=vec2(0.);float s=0.;for(int k=0;k<2;k++){vec2 q=p*(1.3+float(k)*.8)+float(k)*5.7,c=floor(q);for(int j=0;j<9;j++){vec2 o=c+vec2(float(j%3)-1.,float(j/3)-1.);float r=h2(o+float(k)*31.),t=fract(uTime*.9+r*7.);
  vec2 v=q-o-vec2(h2(o+3.1),h2(o+9.7));float d=length(v),w=(d-t*.9)*26.;float a=exp(-w*w*.12)*(1.-t)*(1.-t);g+=normalize(v+1e-4)*cos(w)*a;s+=a;}}return s;}
void main(){
  int m=int(vM.x+.5);vec3 N=normalize(vN),V=normalize(uEye-vP),C=vC;float dist=length(uEye-vP);
  float refl=.04,rough=.6,em=0.;vec3 E=vec3(0.);bool up=N.y>.7;
  if(m==0){ // wet black structure
    vec2 p=up?vP.xz:(abs(N.x)>abs(N.z)?vP.zy:vP.xy);
    float n=fbm(p*.55),f=vn(p*19.);C*=.65+.7*n;C*=.86+.28*f;
    vec2 cell=up?vec2(2.):vec2(2.,1.55),q=abs(fract(p/cell)-.5)*cell,aw=fwidth(p)*1.2;vec2 ln=smoothstep(cell*.5-.012-aw,cell*.5-.004,q);float seam=max(ln.x,ln.y)*clamp(1.-dist/45.,0.,1.);C*=1.-.65*seam;
    float pud=smoothstep(.40,.62,fbm(p*.33+3.7));
    if(up){rough=mix(.34,.03,pud);refl=mix(.26,.52,pud);if(uRain>0.){if(dist<16.){vec2 g;ripple(vP.xz,g);float k=1.-dist/16.;N=normalize(N+vec3(g.x,0.,g.y)*.055*k*(.4+.6*pud));}}else{rough=mix(.5,.24,pud);refl*=mix(.6,.16,uDay);}
      N=normalize(N+vec3(vn(p*7.)-.5,0.,vn(p*7.+40.)-.5)*.03*(1.-pud));}
    else{rough=.38+.2*n;refl=.10;C*=1.15;}
  } else if(m==1){rough=.34;refl=.05;float n=fbm(vUv*1.7);C*=.9+.2*n;}
  else if(m==2){E=C*2.6;C*=.2;rough=.3;}
  else if(m==3){ // towers far away
    vec2 p=abs(N.x)>abs(N.z)?vP.zy:vP.xy,g=p/vec2(1.5,2.6),q=fract(g),id=floor(g);float r=h2(id+floor(vUv.x*7.)),aa=clamp(1.-max(fwidth(g.x),fwidth(g.y))*1.4,0.,1.);
    float on=step(.80,r)*step(.18,q.x)*step(q.x,.8)*step(.25,q.y)*step(q.y,.8);vec3 w=mix(vec3(1.,.66,.34),mix(vec3(.4,.8,1.),uGlow,step(.5,vUv.y)),step(.93,r));
    if(!up)E=w*mix(.055,on,aa)*(.35+.65*h2(id+4.))*(1.-max(uDay,uDawn*.9))*1.1;refl=.03;rough=.7;C=mix(C,vec3(.25,.24,.26),uDay);}
  else if(m==4){vec4 t=texture(uAtlas,vUv);float edge=0.;E=vC*t.r*2.2+vC*t.g*.55+vec3(1.)*t.r*t.r*.5;float fl=.93+.07*step(.12,fract(sin(floor(uTime*14.)+vC.x*9.)*91.7));E*=fl;C=vec3(.008);refl=.05;rough=.25;}
  else if(m==5){float y=vUv.y;float w=.8+.2*sin(y*26.-uTime*3.)*sin(vUv.x*3.1416);E=vec3(1.,.95,.86)*3.6*w;C=vec3(0.);refl=0.;}
  bool wrong=abs(vM.y-uDay)>.5&&m!=2;
  if(vM.w>.5){float l=.5+.5*sin((vUv.x+vUv.y)*46.);C=vec3(.93,.90,.82)*(.86+.1*l);refl=.03;rough=.8;E+=C*.16;}
  vec3 L=vec3(0.),S=vec3(0.);
  if(wrong){ // a piece of another time keeps its own weather
    if(vM.y>.5){float k=max(dot(N,normalize(vec3(.6,.55,.5))),0.);L=vec3(1.25,.95,.62)*k*1.5+mix(vec3(.30,.24,.2),vec3(.32,.40,.52),N.y*.5+.5)*.9;}
    else L=vec3(.10,.09,.17)*(1.+N.y*.5);
  } else {
    L=mix(mix(uGlow*.35+uHor*.3,uHor,uDay),uTop*1.4+uHor*.45,N.y*.5+.5)*uAmb;
    float nl=max(dot(N,uKeyDir),0.);if(nl>0.&&uKeyPow>0.){float s=shade(vP,normalize(vN))*nl;L+=uKey*uKeyPow*s;vec3 h=normalize(V+uKeyDir);S+=uKey*uKeyPow*s*pow(max(dot(N,h),0.),mix(400.,12.,rough))*mix(3.,.15,rough);}
  }
  for(int i=0;i<uLN;i++){vec3 d=uLP[i].xyz-vP;float q=dot(d,d);if(q>676.)continue;float l=sqrt(q);d/=l;float a=1./(.8+q)*smoothstep(26.,8.,l),nl=max(dot(N,d)*.85+.15,0.)*step(-.02,dot(normalize(vN),d));L+=uLC[i]*a*nl;vec3 h=normalize(V+d);S+=uLC[i]*a*nl*pow(max(dot(N,h),0.),mix(500.,10.,rough))*mix(5.,.2,rough);}
  if(vM.z>.5&&!wrong)L+=.10; // things that can be photographed never go quite dark
  if(m==1&&vM.z>.5){L=L/(1.+.42*max(L.r,max(L.g,L.b)));float g=dot(C,vec3(.3,.59,.11));C=max(mix(vec3(g),C,1.18),vec3(0.));} // paint keeps its colour in bright light
  vec3 c=C*L+S*(refl+.02)*4.+E;
  o0=vec4(min(c,vec3(60.)),1.);
  o1=vec4(oct(N),refl,rough+(vM.z>.5?2.:0.));
}`;

  const SHADOW_VS = H + 'layout(location=0) in vec3 aPos;uniform mat4 uVP;uniform vec3 uOff;void main(){gl_Position=uVP*vec4(aPos+uOff,1.);}';
  const SHADOW_FS = H + 'void main(){}';

  /* Sky, wet reflections, occlusion, haze round the lights, rain. */
  const AIR_FS = H + SKY + SKYTEX + LIGHTS + `
in vec2 vUv;out vec4 o;
uniform sampler2D uCol,uNor,uDep;uniform mat4 uVP;uniform vec3 uEye,uF,uR,uU;uniform vec2 uTan,uPx,uClip;uniform float uFog,uRain,uSteps,uDust,uAo;
float lin(float d){float z=d*2.-1.;return 2.*uClip.x*uClip.y/(uClip.y+uClip.x-z*(uClip.y-uClip.x));}
vec3 unoct(vec2 e){vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);return normalize(n);}
vec3 at(vec2 uv,float z){vec2 q=(uv*2.-1.)*uTan;return uEye+(uF+uR*q.x+uU*q.y)*z;}
vec3 haze(vec3 ro,vec3 rd,float t){vec3 s=vec3(0.);for(int i=0;i<uLN;i++){vec3 q=ro-uLP[i].xyz;float b=dot(rd,q),h=sqrt(max(dot(q,q)-b*b,.03));s+=uLC[i]*(atan((t+b)/h)-atan(b/h))/h;}return s;}
void main(){
  float d=textureLod(uDep,vUv,0.).r;vec2 q=(vUv*2.-1.)*uTan;vec3 ray=uF+uR*q.x+uU*q.y;float rl=length(ray);vec3 rd=ray/rl;
  float dz=h2(gl_FragCoord.xy+fract(uTime*7.)*61.);
  vec3 c;float t;
  if(d>=.999999){c=sky(rd,0.);t=220.;}
  else{
    float z=lin(d);t=z*rl;vec3 P=uEye+ray*z;vec4 g=texture(uNor,vUv);vec3 N=unoct(g.xy);float ro=g.w>1.?max(g.w-2.,0.):g.w;
    c=texture(uCol,vUv).rgb;
    float ao=0.;if(z<70.)for(float i=0.;i<uAo;i++){float a=(i+dz)*2.399,r=(.25+i)/uAo;vec2 uv=vUv+vec2(cos(a),sin(a))*r*.55/z/uTan*.5;float s=lin(textureLod(uDep,uv,0.).r);vec3 v=at(uv,s)-P;float l=length(v);ao+=max(dot(N,v)/(l+.001)-.12,0.)*smoothstep(1.6,.2,l);}
    c*=1.-clamp(ao/uAo*1.9,0.,.75);
    float nv=max(dot(N,-rd),0.),F=g.z+(1.-g.z)*pow(1.-nv,5.)*(1.-ro)*.9;
    if(F>.02){
      vec3 R=reflect(rd,N);if(R.y<0.&&N.y>.7)R.y=-R.y;vec3 hit=skyT(R,step(.6,ro))*mix(.8,1.,uDay);float len=.35+.05*z,s=len*(.4+dz*.9);bool ok=false;vec2 huv=vec2(0.);float hd=0.;
      vec3 O=P+N*.03;float prev=0.;
      if(z<90.)for(float i=0.;i<uSteps;i++){vec3 X=O+R*s;vec4 k=uVP*vec4(X,1.);if(k.w<.05)break;vec2 uv=k.xy/k.w*.5+.5;if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)break;
        float sz=lin(textureLod(uDep,uv,0.).r),df=k.w-sz;
        if(df>0.&&df<.35+(s-prev)*1.6){float a=prev,b=s;for(int j=0;j<5;j++){float mm=(a+b)*.5;vec4 kk=uVP*vec4(O+R*mm,1.);vec2 u2=kk.xy/kk.w*.5+.5;if(kk.w>lin(textureLod(uDep,u2,0.).r))b=mm;else a=mm;}
          vec4 kk=uVP*vec4(O+R*b,1.);huv=kk.xy/kk.w*.5+.5;hd=b;ok=true;break;}
        prev=s;len*=1.17;s+=len;}
      if(ok){vec2 e=smoothstep(vec2(0.),vec2(.09),huv)*smoothstep(vec2(0.),vec2(.09),1.-huv);float lod=clamp(ro*2.4*log2(1.+hd*3.)+ro*1.5,0.,6.);
        vec2 st=vec2(uPx.x*2.,uPx.y*6.)*(ro*4.+.2);vec3 a=vec3(0.);for(int j=-2;j<=2;j++)a+=min(textureLod(uCol,huv+st*float(j),lod).rgb,vec3(8.));hit=mix(hit,a/5.,e.x*e.y);}
      c+=hit*F*(1.-ao*.1)*(1.-ro*.45);
    }
  }
  vec3 fc=skyT(normalize(vec3(rd.x,max(rd.y,.0)*.35+.03,rd.z)),1.)*mix(.42,1.,max(uDay,uDawn));float low=smoothstep(0.,-45.,uEye.y+rd.y*min(t,120.));
  float f=1.-exp(-t*uFog*(1.+low*3.));if(d>=.999999)f=low*.5;c=mix(c,fc*(1.-low*.55),f);
  c+=haze(uEye,rd,min(t,60.))*(.004+uFog*.13)*(1.-uDay*.7);
  if(uRain>0.&&rd.y<.96){float az=atan(rd.x,-rd.z),pit=rd.y/max(length(rd.xz),.1);vec3 gl=uTop*.6+uHor*.5+uGlow*.12;
    for(int i=0;i<4;i++){float D=2.2+float(i)*float(i)*2.6;if(D>t*length(rd.xz))break;float n=floor(70.+float(i)*46.);vec2 p=vec2(az/6.2831853*n*2.,pit*D*.32);float col=floor(p.x),r=h1(col+float(i)*77.);p.y+=uTime*(2.6+r*.7)+r*17.;float cel=floor(p.y),k=h1(cel*1.7+col*13.1);
      float x=abs(fract(p.x)-.5-(k-.5)*.6),y=fract(p.y);float w=.05+.02*float(i);c+=gl*step(.45,k)*smoothstep(w,0.,x)*smoothstep(0.,.1,y)*smoothstep(.42,.1,y)*.34*uRain;}}
  if(uDust>0.){for(int i=0;i<3;i++){float D=1.6+float(i)*2.2;if(D>t)break;vec2 p=vec2(atan(rd.x,-rd.z)*D*3.,rd.y*D*4.)+vec2(uTime*.05,uTime*.03)*float(i+1);vec2 id=floor(p);vec2 e=fract(p)-vec2(.2+.6*h2(id),.2+.6*h2(id+7.));c+=uKey*smoothstep(.035,0.,length(e))*step(.7,h2(id+3.))*.25;}}
  o=vec4(max(c,vec3(0.)),1.);
}`;

  const DOWN_FS = H + 'in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uFirst;vec3 s(vec2 d){return min(texture(uTex,vUv+d*uPx).rgb,vec3(24.));}void main(){vec3 c=s(vec2(0))*4.+s(vec2(-1))+s(vec2(1))+s(vec2(1,-1))+s(vec2(-1,1));c/=8.;if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.9,l);}o=vec4(c,1.);}';
  const UP_FS = H + 'in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uK;vec3 s(float x,float y){return texture(uTex,vUv+vec2(x,y)*uPx).rgb;}void main(){vec3 c=s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.)+2.*(s(-1.,1.)+s(1.,1.)+s(1.,-1.)+s(-1.,-1.));o=vec4(c/12.*uK,1.);}';

  /* uMode: 0 eye, 1 viewfinder, 2 print. uFrame: half size of the picture in
     units of half the screen. */
  const POST_FS = H + NOISE + `
in vec2 vUv;out vec4 o;uniform sampler2D uCol,uBloom,uNor;uniform vec2 uFrame,uPx;uniform float uTime,uMode,uK,uNeg,uExp,uMono,uBulb,uFade,uWarm,uRoll;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 p=vUv*2.-1.;float r=dot(p,p);vec2 ca=p*r*.0011*(uMode>1.5?.6:1.);
  vec3 c=vec3(texture(uCol,vUv+ca).r,texture(uCol,vUv).g,texture(uCol,vUv-ca).b);c+=texture(uBloom,vUv).rgb*.55;
  float lit=smoothstep(.8,1.2,texture(uNor,vUv).w);
  c=aces(c*uExp);c=pow(c,vec3(1./2.2));
  float l=dot(c,vec3(.3,.59,.11));
  c=mix(c,vec3(l),uMono*(1.-smoothstep(.12,.3,c.r-max(c.g,c.b))));
  c=mix(c,c*vec3(1.04,1.,.93)+vec3(.02,.012,.0),uWarm);
  vec2 f=p/uFrame;f=vec2(cos(uRoll)*f.x+sin(uRoll)*f.y,cos(uRoll)*f.y-sin(uRoll)*f.x);vec2 a=abs(f);if(uMode>2.5&&max(a.x,a.y)>1.)discard;float in_=step(max(a.x,a.y),1.);float vf=uMode>1.5&&uMode<2.5?1.:min(uMode,1.)*in_;
  c=mix(c,mix(vec3(l)*mix(vec3(.62),vec3(.80,.65,.46),uWarm)+vec3(.018,.02,.026),c*1.06,lit),vf*uK);
  if(uMode>.5&&uMode<1.5)c*=mix(mix(1.,.42,uK),1.,in_);
  if(uNeg>.5&&vf>.5){float n=1.-l;c=mix(vec3(n)*vec3(1.,.72,.46)*.42,mix(1.-c,vec3(1.,.93,.84)*n,.35),lit);}
  c*=1.-uBulb*.35*vf;
  float g=h2(gl_FragCoord.xy+fract(uTime*3.7)*719.)-.5;c+=g*(uMode>1.5?.05:.034)*(1.15-l);
  c*=1.-.30*smoothstep(.5,2.2,r)*(uMode>1.5?.7:1.);
  c=mix(c,vec3(1.,.97,.92),uFade);
  o=vec4(c,lit);
}`;
  const DEPTH_FS = H + 'void main(){}';
  LT.GLSL = { DEPTH_FS, SKY_FS, QUAD, SCENE_VS, SCENE_FS, SHADOW_VS, SHADOW_FS, AIR_FS, DOWN_FS, UP_FS, POST_FS };
})();
