'use strict';
// Geometría en centímetros. Z coincide con el eje del casco, Y apunta hacia el soporte.
function drumRenderer(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
 if(!gl)throw Error('Activa la aceleración gráfica y WebGL 2 en tu navegador para ver el bombo.');
 const program=gl.createProgram();
 function shader(type,src){
   const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
   gl.attachShader(program,sh);
 }
 shader(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 norm;
 layout(location=2) in vec2 uv;
 uniform vec3 eye,shift,dir,right,up;
 uniform vec2 ratio,pan;
 out vec3 P,N;
 out vec2 st;
 void main(){
   P=pos+shift;N=norm;st=uv;
   vec3 d=P-eye;
   float z=-dot(d,dir);
   gl_Position=vec4(vec2(dot(d,right),dot(d,up))*ratio+pan*z,z*1.002-2.002,z);
 }`);
 shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 in vec3 P,N;
 in vec2 st;
 uniform vec3 eye,paint,dir,right,up;
 uniform float led,night,radius,spread,clearcoat,reveal;
 uniform int kind;
 uniform sampler2D decal;
 out vec4 frag;
 float sat(float x){return clamp(x,0.,1.);}
 float sq(float x){return x*x;}
 float band(float x,float center,float width,float blur){
   return 1.-smoothstep(width,width+blur,abs(x-center));
 }
 float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
 // Reflejos de paneles de estudio, con techo, suelo y bandas oscuras.
 vec3 studio(vec3 r,float b){
   float y=r.y;
   float x=atan(r.x,r.z);
   vec3 col=mix(vec3(.07,.085,.13),vec3(.74,.79,.9),smoothstep(.06,.96,y));
   col+=vec3(.86,.89,.95)*(1.-smoothstep(-.52,.03,y))*.86;
   col*=1.-.72*band(y,-.43,.085,b+.018);
   col+=vec3(1.25)*band(y,.53,.135,b)*band(x,-.63,1.12,b*2.);
   col+=vec3(1.2,1.24,1.29)*band(x,1.34,.24,b)*band(y,.27,.54,b);
   col+=vec3(1.65)*band(x,-1.89,.15,b)*band(y,.04,.51,b);
   col+=vec3(.93,.98,1.1)*band(min(abs(x-2.71),6.2831853-abs(x-2.71)),0.,.48,b)*band(y,.1,.63,b);
   col+=vec3(.84,.87,.94)*band(y,-.16,.015,b);
   col+=vec3(.95)*band(y,.91,.046,b);
   return col;
 }
 void main(){
   vec3 V=normalize(eye-P),n=normalize(N);
   bool reverse=dot(n,V)<0.;
   if(reverse) n=-n;
   float nv=sat(dot(n,V)),f=pow(1.-nv,4.);
   vec3 refl=reflect(-V,n);
   vec3 r=vec3(dot(refl,right),dot(refl,up),dot(refl,dir));
   vec3 shade=studio(r,.042);
   float diff=sat(.57+.32*dot(n,normalize(vec3(-.52,.87,.62)))+.12*n.y+.12*nv);
   float glitter=grain(gl_FragCoord.xy)-.5;
   vec3 color=paint;float alpha=1.;
   float heat=0.,metal=0.;
   float d=abs(P.z),rad=length(P.xy);
   float ringDist=abs(d-11.9);
   if(kind==1 || kind==2 || kind==3){
     vec4 tex=texture(decal,st);
     if(reveal<1.){
       float progress=kind==3?length(st-.5)*2.:fract(st.x+.43);
       tex.a*=1.-smoothstep(reveal*1.08-.08,reveal*1.08,progress);
     }
     color=mix(paint,tex.rgb,tex.a);
     if(distance(paint,vec3(187.,193.,201.)/255.)<.005)metal=1.-tex.a;
     if(kind==3){
       float fringe=sat((rad-radius+4.)*.25);
       float haze=band(r.x+r.y*.54,-.48,.05,.15)+.5*band(r.x+r.y*.54,-.69,.04,.1);
       float edge=pow(fringe,2.);
       vec3 film=mix(vec3(.40,.52,.68),vec3(.92,.96,1.),.32+haze*.58);
       float a=sat(clearcoat+f*.56+.15*haze+edge*.3);
       color=mix(film,tex.rgb,tex.a);
       alpha=mix(a,1.,tex.a);
       color*=.97-.17*edge;
       color+=.085*haze+.048*band(r.x*.75+r.y,-.05,.014,.07);
       heat=(.25+edge*1.6)*(1.-tex.a*.8)*exp(-.09*spread);
     }
   }
   if(kind==4){ // Acero cromado
      color=paint*(pow(shade,vec3(1.36))*.77+vec3(.026))+vec3(.061)*diff+.035*glitter;
      color*=.80+.20*sat((rad-radius)*.4);
      heat=.13;
   }else if(kind==5){ // Bronce torneado
      float t=length(P.xz);
      float ray=atan(P.z,P.x)+.18;
      float fan=pow(.5+.5*cos(ray*4.+.6),4.);
      float lathe=.03*sin(t*75.)+.02*sin(t*37.)+.045*glitter;
      color=paint*(.24+diff*.30+fan*.40+lathe+.29*studio(r,.17))+.17*fan;
      color*=mix(.48,1.,smoothstep(1.5,3.,t));
      if(abs(n.y)<.45)color*=.76;
   }else if(kind==6){
      color=mix(vec3(.27,.23,.22),vec3(1.,.08,.035),sat(led*3.));
      color+=vec3(.45,.42,.31)*led*pow(.5+.5*cos(atan(P.y,P.x)*120.),4.);
   }else if(kind==7){
      color*=diff+.13+glitter*.13;
   }else if(kind==8){
      vec3 satin=studio(r,.20);
      color=paint*(.18+.40*diff+.31*satin)+.02*glitter;
      color*=.76+.24*smoothstep(12.,14.6,d);
   }else if(kind==9){
      float wood=sin(P.x*37.+.6*sin(P.z*1.6)+P.y*.78);
      color=paint*(1.22*diff+.27+.042*wood)+vec3(.02,.048,.115)+.055*shade;
   }else if(kind==10){
      float threads=sin(58.*P.x)+sin(68.*P.y+sin(P.z*5.));
      color=paint*(diff+.05+.075*threads+glitter*.23);
   }else if(kind==2){
      float occl=1.-.38*smoothstep(6.,14.,d);
      color*=occl*(.63-.25*n.y+.09*n.x+.12*(1.-nv));
      color+=.028*shade;
      vec3 reflection=studio(r,.29);
      color=mix(color,(.19+.32*reflection+.21*diff-.15*n.y)*paint*occl+.02*glitter,metal);
      heat=.27+1.47*exp(-ringDist*.85);
   }else if(kind!=3){
      float ao=1.;
      if(kind==1){
        float ang=atan(P.x,P.y);
        float da=(.5+.5*cos(ang*8.));
        ao=1.-.27*pow(1.-da,32.)-.095*pow(1.-da,4.);
        ao*=1.-.54*smoothstep(9.,14.,d);
        ao*=1.-.48*exp(-.012*(P.x*P.x+P.z*P.z))*step(.0,P.y);
      }
      color=(color*(diff+.095)+studio(r,.075)*(.108+f*.32))*ao;
      if(kind==1){
        float brush=grain(vec2(floor(P.z*32.),floor(P.y*.13)))-.5;
        vec3 broad=studio(r,.26);
        vec3 silver=paint*(.29+.39*broad+.25*diff)+.055*shade+.021*glitter+.026*brush;
        silver=min(silver,vec3(.8))+.2*(1.-exp(-max(silver-.8,vec3(0.))*4.));
        color=mix(color,silver*ao,metal);
      }
      if(kind==0)heat=.19*sat(radius-rad+1.);
   }
   color*=mix(vec3(1.),vec3(.40,.45,.61),night);
   color+=vec3(1.,.021,.013)*led*heat;
   if(kind==6)color+=vec3(.95,.19,.1)*led;
   frag=vec4(clamp(color+glitter*.005,0.,1.),alpha);
 }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const u={};for(const name of 'eye shift dir right up ratio pan led night radius spread clearcoat paint kind reveal'.split(' '))u[name]=gl.getUniformLocation(program,name);
 const textures={};
 function texture(key,img){
   const t=textures[key]??=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,key==='outer'||key==='inner'?gl.REPEAT:gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.generateMipmap(gl.TEXTURE_2D);
   const ext=gl.getExtension('EXT_texture_filter_anisotropic');
   if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
 }
 const {PI,sin,cos,hypot}=Math,tau=2*PI;
 let R,groups=[],current;
 const steel='#eef3ff',gold='#e8c477',black='#191923';
 function group(part,kind,color,move=[0,0,0],map=''){
   const id=[part,kind,color,move,map].join('/');
   current=groups.find(g=>g.id===id);
   if(!current){current={id,part,kind,color,move,map,v:[],i:[]};groups.push(current)}
 }
 // Superficie de revolución definida por secciones de radio y altura.
 function turn(profile,x=0,y=0,z=0,axis='z',segments=144,uvType='',phi=0){
  const {v,i}=current;
  for(let j=1;j<profile.length;j++){
   const [ra,ha]=profile[j-1],[rb,hb]=profile[j];
   const dr=rb-ra,dh=hb-ha,len=hypot(dr,dh);if(!len)continue;
   const base=v.length/8;
   for(let k=0;k<=segments;k++){
     const a=k*tau/segments-PI+phi;
     const X=sin(a),Y=cos(a),nx=X*dh/len,ny=Y*dh/len,nz=-dr/len;
     for(let m=0;m<2;m++){
       const radius=m?rb:ra,h=m?hb:ha,px=X*radius,py=Y*radius;
       if(axis==='y')v.push(x+px,y+h,z-py,nx,nz,-ny);
       else v.push(x+px,y+py,z+h,nx,ny,nz);
       if(uvType==='outer'||uvType==='inner')v.push(uvType==='outer'?k/segments:1-k/segments,.5-h/28);
       else if(uvType)v.push(.5+px/(R*2)*(uvType==='left'?1:-1),.5+py/(R*2));
       else v.push(0,0);
     }
     if(k<segments){const l=base+2*k;i.push(l,l+1,l+2,l+2,l+1,l+3)}
   }
  }
 }
 function bolt(x,y,z,r,h,axis='z',n=24,b=.06){
   const e=Math.min(b,r*.3,h*.24),a=h/2;
   turn([[0,-a],[r-e,-a],[r,-a+e],[r,a-e],[r-e,a],[0,a]],x,y,z,axis,n)
 }
 function bead(rad,h,r,x=0,y=0,axis='z',n=144){
   const pts=[];for(let j=0;j<=12;j++)pts.push([rad+r*cos(j*tau/12),r*sin(j*tau/12)]);
   turn(pts,x,axis==='y'?h:y,axis==='y'?0:h,axis,n)
 }
 function block(x,y,z,w,h,d,a=0){
   let {i,v}=current;
   const c=cos(a),s=sin(a),rot=(p,q)=>[p*c+q*s,q*c-p*s];
   for(let j=0;j<3;j++)for(let sign of [-1,1]){
    const n=[0,0,0];n[j]=sign;const base=v.length/8;
    for(let k=0;k<4;k++){
     let p=[...n];p[(j+1)%3]=k%2?1:-1;p[(j+2)%3]=k<2?1:-1;
     const [X,Y]=rot(p[0]*w/2,p[1]*h/2);v.push(x+X,y+Y,z+p[2]*d/2,...rot(n[0],n[1]),n[2],0,0);
    }
    i.push(base,base+1,base+2,base+2,base+1,base+3)
   }
 }
 function build(size){
   for(const g of groups){gl.deleteBuffer(g.b);gl.deleteBuffer(g.e);gl.deleteVertexArray(g.vao)}
   groups=[];R=size===24?30:32.5;
   group('shell',1,'shell',undefined,'outer');turn([[R,-14],[R,14]],0,0,0,'z',224,'outer');
   group('shell',2,'lining',undefined,'inner');turn([[R-.8,14],[R-.8,-14]],0,0,0,'z',224,'inner');
   group('shell',0,'shell');for(const s of [-1,1])turn([[R-.8,14*s],[R,14*s]]);
   group('strip',6,'#eeeeee');
   for(const s of [-1,1])bead(R-.98,s*11.9,.19);
   for(const side of [-1,1]){
     const part=side===1?'left':'right',motion=[0,0,side*8],rimMove=[0,0,side*16];
     group(part,3,'#ffffff',motion,part);
     turn([[R,14.09*side],[0,14.09*side]],0,0,0,'z',192,part);
     group(part,4,steel,motion);bead(R,14.04*side,.24);
     group('rims',0,'rims',rimMove);
     const p=[[R-.65,13.5],[R+.57,13.5],[R+.77,13.71],[R+.77,16.24],[R+.72,16.39],[R+.55,16.5],[R-.49,16.5],[R-.66,16.4],[R-.72,16.2],[R-.72,13.5]];
     turn(p.map(([r,h])=>[r,h*side]),0,0,0,'z',192);
     group('rims',4,steel,rimMove);bead(R+.74,13.87*side,.082);bead(R-.69,15.99*side,.07);
   }
   // Los casquillos se ensanchan hacia el aro. El extremo de ajuste lleva una perilla negra.
   for(let k=0;k<8;k++){
     const a=(k+.5)*tau/8,x=sin(a),y=cos(a),q=R+1.85,X=x*q,Y=y*q;
     const m=[x*10,y*10,0];
     group('rods',4,steel,m);
     bolt(X,Y,0,.245,36.4,'z',24);
     for(const s of [-1,1]){
       group('rods',8,'#c1c8d0',m);
       const taper=[[.29,11.95],[.5,12.03],[.8,12.4],[1.19,13.28],[1.52,14.57],[1.69,15.58],[1.72,16.18],[1.64,16.42],[1.43,16.52],[0,16.52]];
       turn(taper.map(([r,z])=>[r,z*s]),X,Y,0,'z',48);
       block((R+.72)*x,(R+.72)*y,s*16.71,2.74,2.86,.5,a);
       block((R-.55)*x,(R-.55)*y,s*16.09,2.74,.43,1.62,a);
       group('rods',4,steel,m);
       for(let j=0;j<8;j++)bead(.247,s*(11.05+j*.11),.026,X,Y,'z',14);
       bead(1.66,s*16.31,.075,X,Y,'z',52);
       bolt(X,Y,s*16.93,1.03,.23);
       if(s<0){
        bolt(X,Y,-17.39,.73,.74,'z',6);bolt(X,Y,-17.92,.39,.38)
       }else{
        group('rods',7,'#151a23',m);
        turn([[0,17],[1.32,17],[1.52,17.23],[1.48,17.68],[1.23,18.62],[1.08,18.82],[.58,18.87],[.48,18.76],[0,18.76]],X,Y,0,'z',24);
        for(let j=0;j<12;j++){
         const t=tau*j/12;
         bolt(X+1.305*sin(t),Y+1.305*cos(t),17.87,.113,1.01,'z',8)
        }
        group('rods',4,steel,m);bolt(X,Y,18.8,.32,.19,'z',6)
       }
     }
   }
   // Puente de madera pintado sobre el casco. Cantos redondeados y extremos rebajados.
   const mount=[0,5,0],base=[0,11,0],hand=[0,18,0];
   const H=R+6.55;
   group('support',9,'rims',mount);
   function section(u){
    const z=13.45*u,dy=2.35-1.51*u*u,w=2.46-.2*u*u-.35*Math.pow(u,12);
    return [[-w+.19,0],[w-.19,0],[w,.15],[w,dy-.22],[w-.08,dy-.07],[w-.22,dy],[-w+.22,dy],[-w+.08,dy-.07],[-w,dy-.22],[-w,.15]].map(([x,y])=>[x,R+y-.035,z])
   }
   const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
   const sub=(a,b)=>a.map((x,j)=>x-b[j]);
   function quad(a,b,c,d){
     const normal=cross(sub(b,a),sub(c,a)),len=hypot(...normal);
     if(!len)return;
     const n=normal.map(v=>v/len),idx=current.v.length/8;
     for(const p of [a,b,c,d])current.v.push(...p,...n,0,0);
     current.i.push(idx,idx+1,idx+2,idx,idx+2,idx+3)
   }
   let prev=section(-1);
   for(let j=1;j<=52;j++){
    const next=section(j/26-1);
    for(let i=0;i<prev.length;i++){const k=(i+1)%prev.length;quad(prev[i],prev[k],next[k],next[i])}
    prev=next
   }
   for(const side of [-1,1]){
     const p=section(side);for(let i=1;i<p.length-1;i++)quad(p[0],p[i],p[i+1],p[0])
   }
   group('support',4,steel,mount);
   for(const z of [-11,11]){
    bolt(0,R+1.35,z,.81,.20,'y');
    bolt(0,R+1.68,z,.56,.51,'y',6);
    bolt(0,R+2.37,z,.235,1.38,'y');
    for(let j=0;j<9;j++){
     turn([[.23,0],[.27,.03],[.23,.068]],0,R+1.94+j*.117,z,'y',14)
    }
   }
   bolt(0,R+4.41,0,.235,4.46,'y');
   group('support',7,'#151720',mount);
   bolt(0,R+2.56,0,1.66,.48,'y',48);bolt(0,H-.28,0,1.58,.51,'y',48);
   // Resorte continuo de sección circular.
   let last;
   for(let i=0;i<=160;i++){
    const t=i/160,angle=t*tau*2.72;
    const ring=[];
    for(let j=0;j<12;j++){
     const phi=j*tau/12,r=1.49+.186*cos(phi);
     ring.push([sin(angle)*r,R+2.76+3.39*t+.186*sin(phi),cos(angle)*r])
    }
    if(last)for(let j=0;j<12;j++)quad(last[j],last[(j+1)%12],ring[(j+1)%12],ring[j]);
    last=ring
   }
   group('base',5,gold,base);
   const bottom=[[0,0],[1.41,0],[2.65,.14],[3.6,.39],[4.7,.91],[5.58,1.21],[6.6,1.32],[9.6,1.42],[11.92,1.52]];
   turn([...bottom,[12,1.62],[12,1.7],...bottom.slice().reverse().map(([r,h])=>[r,h+.25])],0,H,0,'y',192);
   group('base',4,steel,base);bolt(0,H+.34,0,.68,.23,'y',36);bolt(0,H+.51,0,.44,.28,'y',6);
   group('hand',5,gold,hand);
   const top=[[0,4.78],[1.15,4.76],[1.68,4.65],[2.17,4.43],[3.55,3.43],[4.29,2.98],[4.95,2.75],[6.2,2.68],[8.42,2.55]];
   turn([...top,[8.5,2.63],[8.5,2.69],...top.slice().reverse().map(([r,h])=>[r,h+.2])],0,H,0,'y',192);
   group('hand',4,steel,hand);bolt(0,H+5.08,0,1.12,.21,'y');bolt(0,H+5.43,0,.52,.6,'y',6);
   // Asa tejida del platillo de golpe. La abertura atraviesa todo el ancho de la cinta.
   group('hand',10,'#928854',hand);
   const loop=(angle,r,x)=>[x,H+6.71+1.09*r*cos(angle),r*sin(angle)];
   for(let i=0;i<80;i++){
    const a=i*tau/80,b=(i+1)*tau/80;
    for(const r of [1.12,1.48])quad(loop(a,r,-1.33),loop(a,r,1.33),loop(b,r,1.33),loop(b,r,-1.33));
    for(const x of [-1.33,1.33])quad(loop(a,1.12,x),loop(a,1.48,x),loop(b,1.48,x),loop(b,1.12,x))
   }
   block(0,H+5.26,.42,2.68,.28,2.65);

   for(const g of groups){
     g.vao=gl.createVertexArray();gl.bindVertexArray(g.vao);
     g.b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,g.b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g.v),gl.STATIC_DRAW);
     g.e=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(g.i),gl.STATIC_DRAW);
     for(let j=0;j<3;j++){gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,j===2?2:3,gl.FLOAT,false,32,j*12)}
     g.count=g.i.length;delete g.v;delete g.i;
   }
 }
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 function render(state,cam,light,spread,anim=null){
   const {width:w,height:h}=canvas;
   gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   const {a,b,zoom}=cam;
   const dir=[sin(a)*cos(b),sin(b),cos(a)*cos(b)],right=[cos(a),0,-sin(a)],up=[-sin(a)*sin(b),cos(b),-cos(a)*sin(b)];
   const portrait=canvas.clientWidth<=600,dist=(166+spread*70)/Math.pow(zoom,.42);
   const focal=Math.min(h*(portrait?1.307:1.358)*(R===30?1:.963),w*1.79)*Math.pow(zoom,.58);
   const cy=5+spread*6;
   const offset=portrait?.003:.061;
   gl.uniform3fv(u.eye,dir.map((d,i)=>d*dist+(i===1?cy:0)));
   gl.uniform3fv(u.right,right);gl.uniform3fv(u.up,up);gl.uniform3fv(u.dir,dir);
   gl.uniform2f(u.ratio,2*focal/w,2*focal/h);gl.uniform2f(u.pan,cam.x,offset+cam.y);
   gl.uniform1f(u.led,light);gl.uniform1f(u.night,cam.dark?1:0);gl.uniform1f(u.radius,R);
   gl.uniform1f(u.spread,spread*16);gl.uniform1f(u.clearcoat,state.film/100);
   function draw(g){
     if(state.visible[g.part]===false)return;
     gl.uniform3fv(u.shift,g.move.map(v=>spread*v));
     gl.uniform3fv(u.paint,rgb(state.colors[g.color]||g.color));
     gl.uniform1i(u.kind,g.kind);
     gl.uniform1f(u.reveal,anim?.keys.includes(g.map)?anim.progress:1);
     gl.bindTexture(gl.TEXTURE_2D,textures[g.map||'left']);gl.bindVertexArray(g.vao);
     gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_INT,0);
   }
   groups.filter(g=>g.kind!==3).forEach(draw);
   gl.depthMask(false);
   const heads=groups.filter(g=>g.kind===3);if(dir[2]<0)heads.reverse();heads.forEach(draw);
   gl.depthMask(true);
   return {scale:focal/dist,y:(1-offset-cam.y)/2+(R+cy+3.6)*cos(b)*focal/dist/h,x:(1+cam.x)/2};
 }
 return {texture,build,render,maxTexture:gl.getParameter(gl.MAX_TEXTURE_SIZE)}
}
