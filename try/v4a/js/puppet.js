import * as T from 'three';
import { layers } from './puppet-layers.js';

const {sin,cos,atan2,acos,hypot,min,max,PI,sign,abs}=Math;
const mix=(a,b,t)=>a+(b-a)*t, smooth=(a,b,x)=>(x=min(1,max(0,(x-a)/(b-a))),x*x*(3-2*x));
const p={x:0,y:0};
function turn(cx,cy,a){
  const c=cos(a),n=sin(a),x=p.x-cx,y=p.y-cy;
  p.x=cx+c*x-n*y;
  p.y=cy+n*x+c*y;
}
// hip, knee, fetlock: joints. bend: side the knee folds to. walk/trot: place in the step cycle.
const legs={
  nearHind:{hip:[240,420],knee:[155,645],fetlock:[118,835],top:[370,560],bend:1,walk:0,trot:0},
  farHind:{hip:[325,430],knee:[245,650],fetlock:[275,825],top:[400,560],bend:1,walk:.5,trot:.5},
  nearFore:{hip:[625,460],knee:[612,670],fetlock:[590,835],top:[390,540],bend:-1,walk:.25,trot:.5},
  farFore:{hip:[685,460],knee:[702,660],fetlock:[712,835],top:[400,540],bend:-1,walk:.75,trot:1},
};
const bone=(x,y)=>({ox:x,oy:y,x,y,c:1,s:0});
const aim=(b,x,y,a)=>{b.x=x;b.y=y;b.c=cos(a);b.s=sin(a)};
const bx=(b,x,y)=>b.x+b.c*(x-b.ox)-b.s*(y-b.oy), by=(b,x,y)=>b.y+b.s*(x-b.ox)+b.c*(y-b.oy);
const body=bone(430,420);
for(const l of Object.values(legs)){
  const [h,k,f]=[l.hip,l.knee,l.fetlock];
  l.a=hypot(k[0]-h[0],k[1]-h[1]);
  l.b=hypot(f[0]-k[0],f[1]-k[1]);
  l.upA=atan2(k[1]-h[1],k[0]-h[0]);
  l.lowA=atan2(f[1]-k[1],f[0]-k[0]);
  l.bones=[body,bone(...h),bone(...k),bone(...f)];
  l.lift=0;
}


const limbs = Object.values(legs);
const shell={hind:{at:[92,128],in:[45,-30],walk:0},fore:{at:[345,122],in:[-50,-30],walk:.5},
  farHind:{at:[92,128],in:[40,-34],walk:.5,far:[30,-7]},farFore:{at:[345,122],in:[-40,-34],walk:0,far:[-30,-7]}};
const feet=Object.values(shell), zero=[0,0];
export const ANIMALS={
  unicorn:{ground:925,centre:440,width:982,pose:gallop,move:horse},
  saddle:{ground:512,centre:445,width:260,move:accessory},
  girl:{ground:692,centre:141,width:283,move:accessory},
  rider:{ground:925,centre:440,width:306,move:accessory},
  tortoise:{ground:203,centre:200,width:427,stride:62,cadence:2.6,
    pose(s,time){
      s.tuck+=((s.hide>0?1:0)-s.tuck)*s.ease(s.hide>0?.07:.45);
      s.out=1-s.tuck;
      s.sway=s.go*sin(2*PI*s.phase);
      s.look=sin(time*.6)*5+sin(time*.23)*4;
      for(let i=0;i<feet.length;i++){
        const l=feet[i];
        const q=(s.phase+l.walk)%1, swing=q<.6?.5-q/.6:smooth(0,1,(q-.6)/.4)-.5;
        l.a=-swing*s.stride/78*s.go*s.out;
        l.lift=q<.6?0:11*sin(PI*(q-.6)/.4)*s.go*s.out;
      }
    },
    move(v,s){
      const l=shell[v.part];
      if(l){
        const far=l.far||zero;
        turn(l.at[0],l.at[1],l.a);
        const small=1-.6*s.tuck;
        p.x=l.at[0]+(p.x-l.at[0])*small;
        p.y=l.at[1]+(p.y-l.at[1])*small;
        p.x+=far[0]+l.in[0]*s.tuck;
        p.y+=far[1]-l.lift+l.in[1]*s.tuck+26*s.tuck;
      }else{
        if(v.part==='head'){
          const t=smooth(345,385,v.x);
          turn(352,90,t*(-.06*s.out+s.look*.008*s.out));
          p.x+=t*(s.look+s.go*(6+5*s.sway))*s.out-82*s.tuck;
        }
        turn(200,130,.022*s.sway);
        p.y+=-2.5*abs(s.sway)+36*s.tuck;
      }
    }},
  rabbit:{ground:583,centre:330,width:699,stride:520,cadence:3,
    pose(s,time){
      const q=s.leap>0?1-s.leap:s.phase, a=max(0,min(1,(q-.22)/.66)), power=s.leap>0?1.5:s.go*mix(.55,1.1,s.fast);
      s.lift=125*power*sin(PI*a);
      s.pitch=(a>0&&a<1?-.2*cos(PI*a):-.2*(a?-1:1)*(1-smooth(0,.22,a?q-.88:.22-q)))*min(1,power);
      s.long=1+min(1.1,power)*(.09*sin(PI*a)-.06*(1-smooth(0,.2,sin(PI*a))));
      s.breath=sin(time*5)*1.6;
      const push=smooth(0,.12,a)*(1-smooth(.25,.75,a)), reach=smooth(.35,.75,a)*(1-smooth(.93,1,a));
      s.fx=power*(-105*push+75*smooth(.5,.9,a)*(1-smooth(.96,1,a)));
      s.fy=push*min(95,s.lift*1.1);
      s.fa=power*.55*push;
      s.px=power*(40*reach-35*push);
      s.py=reach*min(70,s.lift*.8)-30*power*push;
      s.pa=power*(-.25*reach+.4*push);
      s.ear+=((-.42*power*sin(PI*a)+sin(time*.7)*.04)-s.ear)*s.ease(.06);
      s.flick=max(0,sin(time*.9+1)-.93)*14*sin(time*34)*.12;
      s.nose=smooth(-.2,.3,sin(time*.8))*sin(time*17)*2.4;
    },
    move(v,s){
      if(v.part==='body'){
        const ear=v.ear, head=v.head;
        if(ear)turn(545,205,ear*(s.ear+(v.x<560?s.flick:0)));
        if(head)turn(490,330,head*(-s.pitch*.7+.02*s.breath/1.6*.5));
        p.y+=s.nose*v.nose+s.breath*v.breath;
      }else if(v.part==='foot'){
        const w=smooth(400,525,v.y);
        if(w){
          turn(160,520,w*s.fa);
          p.x+=w*s.fx;
          p.y+=w*s.fy;
        }
      }else{
        const w=smooth(395,505,v.y), late=v.part==='farPaws'?.75:1;
        if(v.part==='farPaws')p.x+=26;
        if(w){
          turn(560,470,w*s.pa*late);
          p.x+=w*s.px*late;
          p.y+=w*s.py*late;
        }
      }
      p.x=330+(p.x-330)*s.long;
      p.y=583+(p.y-583)*(2-s.long);
      turn(300,430,s.pitch);
      p.y-=s.lift;
    }},
};

function gallop(s,time){
  const {go,trot,phase}=s, bob=go*mix(5,13,trot)*cos(4*PI*phase+(trot>.5?1:0)), breath=sin(time*1.7)*2*(1-go);
  aim(body,430,420+go*mix(13,17,trot)+bob+breath,go*.014*sin(4*PI*phase));
  for(let i=0;i<limbs.length;i++){
    const l=limbs[i];
    const p=(phase+mix(l.walk,l.trot,trot))%1, duty=mix(.62,.46,trot), S=s.stride;
    let dx,lift=0,roll=0;
    if(p<duty)dx=S*(.5-p/duty);                                // planted: moves back exactly as fast as the ground
    else{
      const q=(p-duty)/(1-duty);
      dx=S*(smooth(0,1,q)-.5);
      lift=mix(48,85,trot)*sin(PI*q);
      roll=sin(PI*min(1,q*1.25))*mix(.7,1.05,trot);
    }
    dx*=go;
    lift*=go;
    roll*=go;
    l.lift=lift;
    l.dx=dx;
    const up=l.bones[1],low=l.bones[2],hoof=l.bones[3];
    const hx=bx(body,l.hip[0],l.hip[1]), hy=by(body,l.hip[0],l.hip[1]);
    let tx=l.fetlock[0]+dx, ty=l.fetlock[1]-lift, d=hypot(tx-hx,ty-hy), r=min(d,l.a+l.b-.5);
    tx=hx+(tx-hx)*r/d;
    ty=hy+(ty-hy)*r/d;
    const A=atan2(ty-hy,tx-hx)+l.bend*acos(max(-1,min(1,(l.a*l.a+r*r-l.b*l.b)/(2*l.a*r))));
    const kx=hx+l.a*cos(A), ky=hy+l.a*sin(A);
    aim(up,hx,hy,A-l.upA);
    aim(low,kx,ky,atan2(ty-ky,tx-kx)-l.lowA);
    aim(hoof,tx,ty,roll);
  }
  s.neck=s.head+.16*s.shake*sin(s.shake*22)+sin(time*.9)*.018*(1-go)+go*.035*sin(4*PI*phase+.8);
  s.swish=sin(time*1.6)*.09+go*.07*sin(2*PI*phase);
  s.seat=.05+go*mix(.02,.055,trot)*sin(4*PI*phase+2.2)+go*.04*trot;
  s.wave=.16*sin(time*9)*smooth(.35,.6,sin(time*.8));
  s.plait=.03+go*mix(.05,.16,trot)*(1+sin(4*PI*phase+.6));
  s.shin=go*.06*sin(4*PI*phase+1);

}

function horse(v,s){
  if(v.leg){
    p.x=p.y=0;
    for(let n=0;n<4;n++){
      const b=v.leg.bones[n], w=v.w[n];
      if(!w) continue;
      p.x+=w*bx(b,v.x,v.y);
      p.y+=w*by(b,v.x,v.y);
    }
  }else{
    const {go,trot,swish,neck}=s;
      const tail=v.part==='tail', cx=tail?185:650, cy=tail?325:350;
      const a=tail?v.t*(swish*(.4+v.t)+go*mix(.12,.5,trot)):v.t*neck, c=cos(a), n=sin(a);
      const x=cx+c*(v.x-cx)-n*(v.y-cy), y=cy+n*(v.x-cx)+c*(v.y-cy);
      p.x=bx(body,x,y);
      p.y=by(body,x,y);

  }
}

function accessory(v,s){
  const {plait,shin,seat,wave}=s.uni;
  if(v.part==='rider'){
    if(v.plait)turn(386,-10,v.plait*plait);
    if(v.shin)turn(563,337,v.shin*shin);
    turn(430,308,v.up*seat-body.s*.6);
  }else if(v.hand)turn(197,255,v.hand*wave);
  if(s.kind==='rider'||s.kind==='saddle'&&s.mount){
    const x=p.x;
    p.x=bx(body,x,p.y);
    p.y=by(body,x,p.y);
  }
}

function grid(L,verts,uv,index){
  const step=L.animal==='unicorn'?28:24, first=verts.length;
  const nx=Math.ceil(L.w/step)+1, ny=Math.ceil(L.h/step)+1;
  const leg=L.animal==='unicorn' && legs[L.name];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const lx=min(i*step,L.w), ly=min(j*step,L.h), x=L.x+lx, y=L.y+ly, v={x,y,part:L.name,leg};
    if(L.animal==='rabbit'&&L.name==='body'){
      v.ear=x>452?smooth(215,70,y):0;
      v.head=smooth(450,600,x)*smooth(470,380,y);
      v.nose=max(0,1-hypot(x-680,y-315)/45);
      v.breath=smooth(420,200,y)*smooth(0,200,x)*smooth(520,400,x);
    }else if(leg){
      const a=smooth(...leg.top,y), k=smooth(leg.knee[1]-50,leg.knee[1]+50,y), f=smooth(leg.fetlock[1]-25,leg.fetlock[1]+30,y);
      v.w=[1-a,a*(1-k),a*k*(1-f),a*k*f];
    }else if(L.name==='saddle')v.y+=30*smooth(.78,1,ly/L.h);      // longer girth, so it reaches under the belly
    else if(L.name==='rider'){
      v.up=smooth(330,120,y);
      v.shin=smooth(325,370,y)*smooth(470,500,x);
      v.plait=smooth(412,386,x)*smooth(30,200,y);
    }else if(L.name==='stand')v.hand=smooth(194,214,x)*smooth(262,220,y);
    else if(L.name==='tail') v.t=max(0,min(1,(hypot(x-185,y-325)-25)/330));
    else v.t=smooth(0,1,((x-600)*.6+(400-y)*.8)/330);          // neck and head
    verts.push(v);
    uv.push((L.u+lx*L.tw/L.w)/2048,1-(L.v+ly*L.th/L.h)/2048);
    if(i<nx-1&&j<ny-1){
      const k=first+j*nx+i;
      index.push(k,k+1,k+nx,k+1,k+nx+1,k+nx);
    }
  }
}

function build(kindName,atlas){
  const verts=[],uv=[],index=[];
  for(const L of layers){
    const kind=L.name==='stand'?'girl':L.name==='saddle'||L.name==='rider'?L.name:L.animal;
    if(kind===kindName) grid(L,verts,uv,index);
  }
  const geometry=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(verts.length*3),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',pos);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  const material=new T.MeshBasicMaterial({map:atlas,transparent:true,depthWrite:false,alphaTest:.018,side:T.DoubleSide});
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  return {mesh,pos,verts};
}

export function puppet(s,atlas,previous){
  const {mesh,pos,verts}=previous||build(s.kind,atlas);
  if(s.kind==='unicorn') s.legs=limbs;
  const side=s.item.side || (s.kind==='girl'||s.kind==='rabbit'?-1:1);
  Object.assign(s,{mesh,verts,pos,side,face:side,go:0,turn:0,fast:0,phase:0,stride:120,speed:0,
    tuck:0,hide:0,leap:0,ear:0,trot:0,head:0,shake:0,bob:0,ox:s.x,oz:s.z,beat:0,held:false,shelter:false,
    ease:t=>1-Math.exp(-s.dt/t), mount:0,settle:0});
}

function step(s,dt,yaw){
  const A=ANIMALS[s.kind], k=A.ground/s.realHeight;
  const x=s.x-s.ox, z=s.z-s.oz, uni=s.kind==='unicorn';
  const dx=(x*cos(yaw)-z*sin(yaw))*k;
  const dy=(x*sin(yaw)+z*cos(yaw))*k*(uni?1.6:1.5)*s.pitchScale;
  const dist=hypot(dx,dy), ease=s.ease;
  s.ox=s.x;
  s.oz=s.z;
  s.speed+=(dist/dt-s.speed)*ease(.07);
  if(abs(dx)>(uni?1.2:1.5)&&abs(dx)>.25*abs(dy))s.side=sign(dx);
  const t=s.side-s.face;
  s.face+=sign(t)*min(abs(t),dt*8);
  if(uni){
    s.turn+=((s.speed>60?.2*Math.abs(dy)/(dist||1):0)-s.turn)*ease(.15);
    s.go+=(smooth(15,130,s.speed)-s.go)*ease(.09);
    s.trot+=(smooth(420,950,s.speed)-s.trot)*ease(.15);
    s.stride+=(mix(70,175,smooth(30,420,s.speed))+s.trot*45-s.stride)*ease(.12);
    s.phase=(s.phase+min(dist*mix(.62,.46,s.trot)/s.stride,dt*2.8))%1;
    s.shake=max(0,s.shake-dt*1.1);
    s.head+=((s.drink>performance.now()?.86:s.held?-.07:0)+s.trot*.05-s.head)*ease(.2);
  }else{
    s.go+=(smooth(12,150,s.speed)-s.go)*ease(.09);
    s.fast+=(smooth(300,1500,s.speed)-s.fast)*ease(.15);
    s.stride=A.stride;
    s.phase=(s.phase+min(dist/(A.stride*(s.kind==='tortoise'?1.67:mix(.75,1.5,s.fast))),dt*A.cadence))%1;
    if(s.go<.05&&!s.held)s.phase*=1-ease(.1);
    s.hide=max(0,s.hide-dt);
    s.leap=max(0,s.leap-dt*1.5);
  }
}

function bend(s,A){
  const {verts,pos}=s, data=pos.array;
  for(let i=0;i<verts.length;i++){
    const v=verts[i];
    p.x=v.x;
    p.y=v.y;
    A.move(v,s);
    data[i*3]=(p.x-A.centre)/A.ground;
    data[i*3+1]=1-p.y/A.ground;
  }
  pos.needsUpdate=true;
}

export function animate(s,time,dt,view){
  const A=ANIMALS[s.kind];
  s.dt=dt;
  if(A.pose){
    s.pitchScale=sin(view.pitch);
    step(s,dt,view.yaw);
    A.pose(s,time);
    const wide=(sign(s.face)||1)*max(.16,sin(abs(s.face)*PI/2))*(1-s.turn);
    s.mesh.scale.set(wide*s.realHeight,s.realHeight,1);
  }else attach(s,dt,view);
  if(!s.mesh.visible) return;
  // Breathing changes slowly. Keep full-rate deformation for steps, gestures and the rider.
  if(A.pose && s!==s.uni && !s.held && !s.leap && !s.hide && s.go<.01 && time<s.nextIdle) return;
  s.nextIdle=time+.04;
  bend(s,A);
}

// The boot and stirrup share the same point throughout the crossfade.
function attach(s,dt,view){
  const u=s.uni, m=s.mesh, saddle=s.kind==='saddle', rider=s.kind==='rider';
  const a=rider?s.girl:s;
  if(!rider){
    const rate=dt*(saddle?3.2:1.45);
    a.mount=a.on?min(1,a.mount+rate):max(0,a.mount-rate);
    a.bob=a.held?a.bob+dt*9:a.bob*(1-a.ease(.1));
  }
  const t=smooth(0,1,a.mount), fade=smooth(.42,.62,t);
  m.material.opacity=saddle?1:rider?fade:1-fade;
  m.visible=m.material.opacity>0;
  if(!m.visible) return;
  const angle=u.mesh.rotation.y, k=u.realHeight/925;
  if(!a.held&&!t) a.face=saddle?1:sign((u.x-a.x)*cos(view.yaw)-(u.z-a.z)*sin(view.yaw))||1;
  const hop=abs(sin(a.bob))*26*min(1,a.bob*3);
  const rise=saddle?40*sin(PI*t)*(1-t):680*t*(1-t)+hop;
  const bootHeight=380;
  const shift=(saddle?5*t:rider?160*(t-1):70*t)*u.side*k;
  m.position.set(mix(a.x,u.x,t)+cos(angle)*shift,.03+k*(rise+(rider||saddle?0:bootHeight*t)),
    mix(a.z,u.z,t)-sin(angle)*shift);
  m.rotation.y=a.angle+atan2(sin(angle-a.angle),cos(angle-a.angle))*t;
  const w=mix(a.face,u.mesh.scale.x/u.realHeight,saddle||rider?t:smooth(0,.3,t));
  m.scale.set(w*k*ANIMALS[s.kind].ground,k*ANIMALS[s.kind].ground,1);
  if(saddle||rider){
    const off=(saddle?413*t:bootHeight*(t-1))*k;
    m.position.y+=off;
    m.translateZ((saddle?.012:.024)*t);
  }
  m.renderOrder=a.held?4:0;
  m.material.depthTest=!a.held;
}
