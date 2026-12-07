/* Crabs of the rocky shore, for the game and the fauna testbench.

   Three kinds, each one InstancedMesh posed in the vertex shader:
   - marbled rock crabs (Pachygrapsus marmoratus), carapace 3–4 cm, on the shelf and the boulders about the waterline,
     a few in the splash zone above it and a few just under it. They run sideways in an alternating gait, stop to pick
     at the algae with their claws, keep their height above the swash as it rises and falls, and at the approach of the
     player crouch, then run for the water or the foot of a boulder and stay there until the player has gone. At night
     they are busier and go higher up the rocks.
   - hermit crabs (Clibanarius erythropus), with red-orange legs, in borrowed top shells, in the rock pool and on the
     shallow seabed. They amble forward with the shell rocking, and withdraw into it when the player comes near.
   - spiny spider crabs (Maja squinado), carapace about 15 cm, walking slowly on the deeper seabed, with weed on their backs.

   A rock crab stands on the habitat's surface (surface(x, z, y), boulders included) and is tilted to its slope there,
   found from two more samples 1.5 cm off while it moves. The hermit and spider crabs, which are only in the testbench,
   stand on its drawn meshes: the ground's triangles (fauna.html's grid) and the boulders, found by a ray down.

   Instance data: iA = (gait phase, gait amplitude, picking, crouch), iB = (threat or withdrawal, eyes up, side of
   travel ±1, seed). */
import { THREE, Geo, makeKind, atlasRegion, mulberry, clamp, lerp, smooth, ease, wrap, TAU } from './lib.js';

/* ---------------- textures ---------------- */
// a region of the atlas, drawn only when a kind that uses it is built
function lazyRegion(w,h,draw){ let f=null; return (x,y)=>(f||(f=atlasRegion(w,h,draw)))(x,y); }
function noiseField(seed){
  const r=mulberry(seed), G=64, v=new Float32Array(G*G).map(()=>r());
  const at=(x,y)=>v[((y%G+G)%G)*G+((x%G+G)%G)];
  const n=(x,y)=>{ const ix=Math.floor(x), iy=Math.floor(y), fx=x-ix, fy=y-iy, sx=fx*fx*(3-2*fx), sy=fy*fy*(3-2*fy);
    return lerp(lerp(at(ix,iy),at(ix+1,iy),sx),lerp(at(ix,iy+1),at(ix+1,iy+1),sx),sy); };
  return (x,y,oct=4)=>{ let s=0, a=0.5, f=1, t=0; for (let o=0;o<oct;o++){ s+=a*n(x*f,y*f); t+=a; a*=0.5; f*=2; } return s/t; };
}
function pixels(ctx,w,h,fn){ const img=ctx.createImageData(w,h), d=img.data;
  for (let y=0;y<h;y++) for (let x=0;x<w;x++){ const c=fn(x/w,y/h), i=(y*w+x)*4; d[i]=c[0]; d[i+1]=c[1]; d[i+2]=c[2]; d[i+3]=c[3]??255; }
  const off=document.createElement('canvas'); off.width=w; off.height=h; off.getContext('2d').putImageData(img,0,0); ctx.drawImage(off,0,0); }
const mixc=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];

// the marbled rock crab's back: dark olive-purple, crossed by fine wavy pale lines and marbled in yellow-green
const UV_PACHY=lazyRegion(256,256,(ctx,w,h)=>{
  const n=noiseField(31), m=noiseField(77);
  pixels(ctx,w,h,(u,v)=>{
    const x=u*2-1, z=1-v*2;   // z: +1 at the front
    let c=mixc([52,46,36],[62,40,58],smooth(n(u*3,v*3,3)*1.6-0.4));
    // transverse ridges on the back's sides and rear, curving forward towards the margins
    const ridge=Math.sin((z*9+x*x*3.2+n(u*6,v*6,2)*1.6)*TAU*0.5);
    const side=smooth((Math.abs(x)-0.25)/0.5)*0.85+smooth((-z-0.2)/0.6)*0.6;
    if (ridge>0.72) c=mixc(c,[150,146,96],clamp(side,0,1)*0.75);
    // marbling: thin pale veins where a second field crosses its middle
    const vein=Math.abs(m(u*5+3,v*5,4)-0.5);
    if (vein<0.03) c=mixc(c,[168,160,104],0.65*(1-vein/0.03));
    // the front margin and the gastric region a little paler; the edge dark
    c=mixc(c,[110,104,70],0.25*smooth((z-0.75)/0.25));
    const e=Math.max(Math.abs(x),Math.abs(z)); c=mixc(c,[30,26,24],0.5*smooth((e-0.86)/0.14));
    const g=0.85+0.3*n(u*40,v*40,2); return [c[0]*g,c[1]*g,c[2]*g];
  });
});
// the top shell (Phorcus turbinatus): cream-grey with spiral rows of purple-brown blocks
const UV_SHELL=lazyRegion(512,64,(ctx,w,h)=>{
  const n=noiseField(5);
  pixels(ctx,w,h,(u,v)=>{
    let c=[196,186,160];
    const col=u*64, row=v*6;
    const cx=col-Math.floor(col), ry=row-Math.floor(row), off=Math.floor(row)%2?0.5:0;
    const bx=((col+off)%1);
    if (bx<0.5 && ry>0.15 && ry<0.85) c=mixc(c,[82,52,62],0.85);
    c=mixc(c,[150,140,120],n(u*30,v*4,3)*0.5);
    if (v<0.12) c=mixc(c,[230,224,210],0.5);   // the suture's pale band
    const g=0.9+0.2*n(u*120,v*12,2); return [c[0]*g,c[1]*g,c[2]*g];
  });
});
// the spider crab's back: orange-red to brown, knobbly, worn paler on the knobs, with patches of fine weed
const UV_MAJA=lazyRegion(256,256,(ctx,w,h)=>{
  const n=noiseField(91), k=noiseField(13), q=noiseField(57);
  pixels(ctx,w,h,(u,v)=>{
    let c=mixc([112,96,74],[92,84,70],n(u*3,v*3,3));
    const knob=k(u*14,v*14,2); if (knob>0.6) c=mixc(c,[150,136,108],smooth((knob-0.6)/0.12)*0.7);
    if (knob<0.3) c=mixc(c,[64,56,46],0.45);
    const silt=q(u*5,v*5,3); if (silt>0.52) c=mixc(c,[138,132,116],smooth((silt-0.52)/0.15)*0.7);
    const weed=n(u*4+7,v*4+2,4); if (weed>0.56) c=mixc(c,[84,90,54],smooth((weed-0.56)/0.08)*0.75);
    const g=0.85+0.3*n(u*50,v*50,2); return [c[0]*g,c[1]*g,c[2]*g];
  });
});

/* ---------------- geometry helpers ---------------- */
const col=(h)=>new THREE.Color(h);
/** a carapace: a domed top (textured), sides down to a flat underside. outline(θ) → [x, z] at the margin, θ=0 at the front. */
function carapace(g,{outline,yTop,yEdge,yBot,uv,ext,sideCol,botCol,rings=6,segs=28,dome=0.75}){
  const top=(r,t)=>{ const [ox,oz]=outline(t); return [ox*r,yEdge+(yTop-yEdge)*Math.pow(1-r*r,dome),oz*r]; };
  const tuv=p=>uv(clamp((p[0]/ext[0]+1)/2,0,1),clamp(1-(p[2]/ext[1]+1)/2,0,1));
  const white=col('#ffffff'), hint=[0,yBot-0.5*(yTop-yBot),0];
  for (let i=0;i<rings;i++) for (let j=0;j<segs;j++){
    const r0=i/rings, r1=(i+1)/rings, t0=j/segs*TAU, t1=(j+1)/segs*TAU;
    const a=top(r0,t0), b=top(r1,t0), c=top(r1,t1), d=top(r0,t1);
    if (i===0) g.tri(a,b,c,white,hint,[tuv(a),tuv(b),tuv(c)]);
    else g.quad(a,b,c,d,white,hint,[tuv(a),tuv(b),tuv(c),tuv(d)]);
  }
  const ctr=[0,(yEdge+yBot)/2,0];
  for (let j=0;j<segs;j++){ const t0=j/segs*TAU, t1=(j+1)/segs*TAU;
    const a=top(1,t0), d=top(1,t1), [bx0,bz0]=outline(t0), [bx1,bz1]=outline(t1);
    const b=[bx0*0.9,yBot,bz0*0.9], c=[bx1*0.9,yBot,bz1*0.9];
    g.quad(a,b,c,d,sideCol,ctr,[tuv(a),tuv(a),tuv(d),tuv(d)]);
    g.tri(b,c,[0,yBot,0],botCol,[0,yTop,0]); }
}
/** a jointed leg: upper part from base to knee (part 1), lower part knee → mid → tip (part 2), both pivoting at base */
function leg(g,idx,base,knee,mid,tip,r,cols){
  g.part(1,base,idx); g.limb(base,knee,r[0],r[1],cols[0],5);
  g.part(2,base,idx); g.limb(knee,mid,r[1],r[2],cols[1],5); g.limb(mid,tip,r[2],r[3],cols[2],4);
}
/** a limb of elliptical section, w across and h up (the section's long axis kept level), tapering by k to the far end */
function flatLimb(g,a,b,w,h,k,c,K=6){
  const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], L=Math.hypot(...d); if (L<1e-9) return; const z=d.map(v=>v/L);
  let x=[z[2],0,-z[0]]; const lx=Math.hypot(...x)||1; x=x.map(v=>v/lx); const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];
  const ring=(o,s)=>Array.from({length:K},(_,i)=>{ const t=i/K*TAU, cw=Math.cos(t)*w*s, sh=Math.sin(t)*h*s; return [o[0]+x[0]*cw+y[0]*sh,o[1]+x[1]*cw+y[1]*sh,o[2]+x[2]*cw+y[2]*sh]; });
  const A=ring(a,1), B=ring(b,k), m=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
  for (let i=0;i<K;i++){ g.quad(A[i],A[(i+1)%K],B[(i+1)%K],B[i],c,m); g.tri(A[i],A[(i+1)%K],a,c,m); g.tri(B[i],B[(i+1)%K],b,c,m); }
}
const v3=a=>`vec3(${a.map(x=>x.toFixed(5)).join(',')})`;

/** the vertex shader's deform for a crab with the legs given: [{b: base, k: knee, g: phase offset}].
    o: {fwd (0 sideways, 1 forward), lift, knee, swing, crouchH, crouchL, crouchK, mouthDrop, hermit: {ap, wd} | null} */
function crabDeform(legs,o){
  const N=legs.length;
  return `
  const int NL=${N};
  const vec3 LB[NL]=vec3[NL](${legs.map(l=>v3(l.b)).join(',')});
  const vec3 LK[NL]=vec3[NL](${legs.map(l=>v3(l.k)).join(',')});
  const float LG[NL]=float[NL](${legs.map(l=>l.g.toFixed(4)).join(',')});
  vec3 rotA(vec3 v,vec3 o,vec3 k,float a){ v-=o; float c=cos(a), s=sin(a); return o+v*c+cross(k,v)*s+k*dot(k,v)*(1.0-c); }
  void deform(inout vec3 p, inout vec3 n){
    float ph=iA.x, amp=iA.y, pick=iA.z, crouch=iA.w, threat=iB.x, eye=iB.y, dir=iB.z, seed=iB.w;
    vec3 O=vec3(0.0);
    if (aSeg>0.5 && aSeg<2.5){
      int i=int(aPiv.w+0.5); vec3 b=LB[i], k=LK[i];
      vec3 d=normalize(vec3(k.x-b.x,0.0,k.z-b.z)), t=vec3(-d.z,0.0,d.x);
      float side=sign(b.x), f=ph+LG[i], up=max(0.0,sin(f));
      float lift=amp*${o.lift.toFixed(3)}*up + crouch*${o.crouchL.toFixed(3)};
      float knee=${(1-o.fwd).toFixed(1)}*(-cos(f)*amp*${o.knee.toFixed(3)}*side*dir) - crouch*${o.crouchK.toFixed(3)};
      float sw=-side*(-cos(f))*amp*${o.swing.toFixed(3)}*${o.fwd>0?'1.0':'0.25'};
      if (aSeg>1.5){ p=rotA(p,k,t,knee); n=rotA(n,O,t,knee); }
      p=rotA(p,b,t,lift); n=rotA(n,O,t,lift);
      p=rotY(p,b,sw); n=rotY(n,O,sw);
    } else if (aSeg>2.5 && aSeg<4.5){
      // the claws: picking brings each hand down to the rock and up to the mouth in turn; a threat raises them wide
      vec3 b=aPiv.xyz; float side=sign(b.x);
      float c=sin(uTime*${(o.pickRate||6.5).toFixed(2)}+seed*20.0+(side>0.0?3.1416:0.0));
      float a=pick*mix(0.3,-0.55,0.5+0.5*c)-threat*${o.hermit?'0.0':'1.0'};
      p=rotX(p,b,a); n=rotX(n,O,a);
      float s=side*threat*${o.hermit?'0.0':'0.6'}; p=rotY(p,b,s); n=rotY(n,O,s);
    } else if (aSeg>4.5 && aSeg<5.5){
      float a=(1.0-eye)*1.3; p=rotX(p,aPiv.xyz,a); n=rotX(n,O,a);
    }
    p.y-=crouch*${o.crouchH.toFixed(4)};
    ${o.hermit?`if (aSeg>3.5&&aSeg<4.5&&aPiv.x>0.0){ vec3 ap=${v3(o.hermit.ap)}, hc=${v3(o.hermit.hc)}; p=mix(p,ap+(p-hc)*1.9+${v3(o.hermit.plug)},threat); } else if (aSeg>0.5){ vec3 ap=${v3(o.hermit.ap)}; p=mix(p,ap+(p-ap)*0.18+${v3(o.hermit.wd)},threat); }`:''}
  }`;
}

/* ---------------- the marbled rock crab ---------------- */
function buildPachy(){
  const g=new Geo();
  // the body sits a few millimetres above the rock on legs splayed low and wide, about 2.2 times its width across
  const A=0.0185, B=0.0158, e=3.0, YT=0.0108, YE=0.0068, YB=0.0036;
  const outline=t=>{ const c=Math.cos(t), s=Math.sin(t); let x=A*Math.sign(s)*Math.pow(Math.abs(s),2/e), z=B*Math.sign(c)*Math.pow(Math.abs(c),2/e); x*=1+0.07*z/B; return [x,z]; };
  g.part(0);
  carapace(g,{outline,yTop:YT,yEdge:YE,yBot:YB,uv:UV_PACHY,ext:[A*1.08,B],sideCol:col('#7c7266'),botCol:col('#b9ae8e'),dome:0.55});
  const dark=col('#2c2622');
  for (const s of [-1,1]){
    g.limb([s*0.0165,YE,0.012],[s*0.0198,YE+0.0004,0.0105],0.0011,0.0002,dark,3);
    g.limb([s*0.0178,YE,0.006],[s*0.0207,YE+0.0003,0.0045],0.001,0.0002,dark,3);
  }
  g.box(0,YB+0.001,0.0152,0.011,0.0026,0.0024,col('#6c5a48'));
  // eyes on short stalks in the front corners
  for (const s of [-1,1]){
    g.part(5,[s*0.0115,YE+0.0008,0.0156]);
    g.limb([s*0.0115,YE+0.0008,0.0156],[s*0.0134,YE+0.0032,0.0168],0.0012,0.0011,col('#4a4236'),5);
    g.ellipsoid([s*0.0136,YE+0.0041,0.0172],[0.0017,0.0018,0.0017],col('#191716'),4,7);
  }
  // the claws: short and stout, the hands held before the front, purple-brown with pale fingers
  for (const s of [-1,1]){
    const b=[s*0.0085,YB+0.0012,0.0148], el=[s*0.0135,YB+0.0012,0.0188];
    g.part(3,b); flatLimb(g,b,el,0.0032,0.0024,0.95,col('#4a3445'));
    g.part(4,b);
    g.ellipsoid([s*0.0112,YB+0.0018,0.0232],[0.0058,0.0042,0.0046],c=>col('#553650'),6,10);
    g.ellipsoid([s*0.0118,YB+0.0036,0.0228],[0.0034,0.0016,0.003],col('#6a4a5c'),3,8);
    flatLimb(g,[s*0.0068,YB+0.0026,0.0262],[s*0.0012,YB+0.0024,0.0282],0.0018,0.0014,0.35,col('#d9cbb0'),5);
    flatLimb(g,[s*0.0068,YB+0.0004,0.026],[s*0.0016,YB-0.0002,0.0278],0.0016,0.0012,0.35,col('#e3d6bd'),5);
  }
  // four walking legs a side: a broad flattened merus banded pale and dark, then a short carpus and a dark-tipped dactyl
  const legs=[], angs=[0.72,0.24,-0.22,-0.66], L1=[0.0082,0.0098,0.0098,0.0088], L2=[0.0118,0.0145,0.0145,0.0128];
  const band=[col('#57414f'),col('#9a8a6a'),col('#4e3c46')], lower=col('#5a4c3c'), tipC=col('#2c241e');
  let idx=0;
  for (const s of [-1,1]) for (let j=0;j<4;j++){
    const a=angs[j], dx=Math.cos(a)*s, dz=Math.sin(a);
    const [ox,oz]=outline(Math.atan2(s*Math.cos(a),Math.sin(a)));
    const base=[ox*0.9,YB+0.0012,oz*0.9];
    const knee=[base[0]+dx*L1[j],0.0084,base[2]+dz*L1[j]];
    const mid=[knee[0]+dx*L2[j]*0.5,0.0052,knee[2]+dz*L2[j]*0.5];
    const tip=[knee[0]+dx*L2[j]*0.86,0.0,knee[2]+dz*L2[j]*0.86];
    const grp=((j+(s>0?1:0))%2)?Math.PI:0;
    legs.push({b:base,k:knee,g:grp+j*0.35});
    const q=t=>base.map((v,i)=>v+(knee[i]-v)*t);
    g.part(1,base,idx);
    flatLimb(g,base,q(0.4),0.0032,0.0017,1.0,band[0]); flatLimb(g,q(0.4),q(0.62),0.0032,0.0017,1.0,band[1]); flatLimb(g,q(0.62),knee,0.0032,0.0017,0.85,band[2]);
    g.part(2,base,idx);
    const q2=mid.map((v,i)=>v+(tip[i]-v)*0.55); flatLimb(g,knee,mid,0.0025,0.0015,0.85,lower); flatLimb(g,mid,q2,0.0021,0.0013,0.8,lower); flatLimb(g,q2,tip,0.0017,0.0011,0.2,tipC);
    idx++;
  }
  return {g,legs};
}

/* ---------------- the hermit crab in a top shell ---------------- */
function buildHermit(){
  const g=new Geo();
  // the shell: a tube wound four turns about +y in shell space, each whorl 1.6 times the one before
  const r1=0.0062, TURNS=4.2, TH=TURNS*TAU, bk=Math.log(1.6)/TAU;
  const rad=th=>r1*Math.exp(bk*(th-TH));
  const ctr=th=>{ const r=rad(th); return [Math.cos(th)*r*1.02,-2.1*r,Math.sin(th)*r*1.02]; };
  const tang=th=>{ const a=ctr(th-0.01), b=ctr(th); return [b[0]-a[0],b[1]-a[1],b[2]-a[2]]; };
  const nrm=v=>{ const l=Math.hypot(...v); return v.map(x=>x/l); };
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  // shell space to crab space: the aperture faces forward and a little down, the apex up and back
  const e1=nrm(tang(TH)), Y=[0,1,0]; let e2=nrm(Y.map((y,i)=>y-dot(Y,e1)*e1[i])); const e3=cross(e1,e2);
  const F=nrm([0,-0.3,1]), U=[0,0.55,-0.83]; let E2=nrm(U.map((u,i)=>u-dot(U,F)*F[i])); const E3=cross(F,E2);
  const AP=ctr(TH);
  const map=p=>{ const q=[p[0]-AP[0],p[1]-AP[1],p[2]-AP[2]], a=dot(q,e1), b=dot(q,e2), c=dot(q,e3);
    return [F[0]*a+E2[0]*b+E3[0]*c, F[1]*a+E2[1]*b+E3[1]*c, F[2]*a+E2[2]*b+E3[2]*c]; };
  const NT=Math.round(TURNS*22), NP=10, pts=[], uvs=[];
  for (let i=0;i<=NT;i++){ const th=i/NT*TH, r=rad(th), c=ctr(th), rd=nrm([Math.cos(th),0,Math.sin(th)]), ax=[0,1,0];
    const row=[], urow=[];
    for (let j=0;j<=NP;j++){ const ph=j/NP*TAU, p=[c[0]+r*(Math.cos(ph)*rd[0]),c[1]+r*Math.sin(ph),c[2]+r*(Math.cos(ph)*rd[2])];
      row.push(map(p)); urow.push(UV_SHELL(i/NT,(j/NP))); }
    pts.push(row); uvs.push(urow); }
  let minY=1; for (const row of pts) for (const p of row) minY=Math.min(minY,p[1]);
  const lift=-minY;   // the shell rests on the ground
  for (const row of pts) for (const p of row) p[1]+=lift;
  const ap=[0,lift,0];
  g.part(0);
  const white=col('#ffffff'), worn=col('#e7b79a');
  for (let i=0;i<NT;i++) for (let j=0;j<NP;j++){
    const th=(i+0.5)/NT*TH, c=map(ctr(th)); c[1]+=lift;
    const k=th<TAU*1.2?worn:white;
    g.quad(pts[i][j],pts[i+1][j],pts[i+1][j+1],pts[i][j+1],k,c,[uvs[i][j],uvs[i+1][j],uvs[i+1][j+1],uvs[i][j+1]]);
  }
  // the inside of the aperture: a pale lip round a dark interior
  { const ring=pts[NT], C=ap.slice(); C[2]-=0.0012;
    for (let j=0;j<NP;j++) g.tri(ring[j],ring[j+1],C,col('#2a201c'),[C[0],C[1],C[2]+0.01]);
    for (let j=0;j<NP;j++){ const a=ring[j], b=ring[j+1], a2=a.map((v,q)=>v+(C[q]-v)*0.2), b2=b.map((v,q)=>v+(C[q]-v)*0.2);
      g.quad(a,b,b2,a2,col('#efe6d8'),[C[0],C[1],C[2]+0.01]); } }
  // the crab coming out of the aperture: head, eyes on long stalks, antennae, claws and two pairs of legs a side
  const y0=ap[1], z0=ap[2]+0.002;
  const olive=col('#4b4a2c'), red=col('#c4431f'), red2=col('#d8582a'), tipC=col('#e6c28a');
  g.part(6,ap); g.ellipsoid([0,y0+0.0005,z0+0.003],[0.0034,0.0026,0.004],olive,4,8);
  for (const s of [-1,1]){
    g.part(5,[s*0.0012,y0+0.0018,z0+0.0055]);
    g.limb([s*0.0012,y0+0.0018,z0+0.0055],[s*0.0024,y0+0.0072,z0+0.0098],0.0007,0.0006,col('#c46a2c'),4);
    g.ellipsoid([s*0.0025,y0+0.0078,z0+0.0102],[0.0011,0.0012,0.0011],col('#1c1c22'),3,6);
    g.part(6,ap);
    g.limb([s*0.0008,y0+0.0012,z0+0.006],[s*0.0055,y0+0.008,z0+0.016],0.00035,0.00012,col('#e07a2a'),3);
    g.limb([s*0.0055,y0+0.008,z0+0.016],[s*0.011,y0+0.006,z0+0.025],0.00012,0.00006,col('#e07a2a'),3);
  }
  for (const s of [-1,1]){
    const b=[s*0.0028,y0-0.0008,z0+0.004];
    g.part(3,b); g.limb(b,[s*0.0045,y0-0.0018,z0+0.0085],0.0016,0.0015,red,5);
    g.part(4,b); g.ellipsoid([s*0.0034,y0-0.0026,z0+0.0112],[0.0022,0.0018,0.0031],col('#7a3a24'),4,7);
    g.limb([s*0.0028,y0-0.0028,z0+0.0138],[s*0.0012,y0-0.0034,z0+0.0168],0.0009,0.0003,tipC,4);
    g.limb([s*0.0036,y0-0.0036,z0+0.0135],[s*0.002,y0-0.0044,z0+0.0162],0.0008,0.0003,tipC,4);
  }
  const legs=[]; let idx=0;
  for (const s of [-1,1]) for (let j=0;j<2;j++){
    const base=[s*0.0035,y0-0.0012-j*0.0006,z0+0.001-j*0.0028];
    const knee=[s*(0.0085+j*0.001),y0+0.0035,z0+0.006-j*0.003];
    const mid=[s*(0.0115+j*0.0015),y0*0.45,z0+0.0105-j*0.0035];
    const tip=[s*(0.0125+j*0.002),0,z0+0.013-j*0.004];
    legs.push({b:base,k:knee,g:((j+(s>0?1:0))%2)?Math.PI:0});
    leg(g,idx++,base,knee,mid,tip,[0.0011,0.0009,0.0007,0.00025],[red,red2,tipC]);
  }
  return {g,legs,ap,height:lift,hc:[0.0034,y0-0.0026,z0+0.0112]};
}

/* ---------------- the spiny spider crab ---------------- */
function buildMaja(){
  const g=new Geo(), R=mulberry(17);
  // a large domed pear-shaped back, broad behind and narrowing to two horns, on legs short and stout for its size
  const W=0.08, LZ=0.095, YT=0.128, YE=0.074, YB=0.05;
  const outline=t=>{ const c=Math.cos(t), s=Math.sin(t), z=LZ*c, w=W*(1-0.48*Math.pow(Math.max(0,c),1.4))*(1-0.12*Math.pow(Math.max(0,-c),3)); return [w*s,z]; };
  g.part(0);
  carapace(g,{outline,yTop:YT,yEdge:YE,yBot:YB,uv:UV_MAJA,ext:[W*1.02,LZ],sideCol:col('#857560'),botCol:col('#a08c70'),rings:8,segs:36,dome:0.5});
  const sp=col('#7a6a52'), spTip=col('#a39376'), silt=col('#8f8a78');
  for (const s of [-1,1]) g.limb([s*0.012,YE+0.006,LZ*0.9],[s*0.026,YE+0.014,LZ*1.28],0.0068,0.0012,sp,5);
  // spines round the margin and knobs over the back, many dusted with silt
  for (let k=0;k<10;k++) for (const s of [-1,1]){ const t=0.45+k*0.25, [ox,oz]=outline(s*t), d=Math.hypot(ox,oz);
    const b=[ox*0.96,YE,oz*0.96], tip=[ox*(1+0.1/d*0.08),YE+0.008+R()*0.006,oz*(1+0.1/d*0.08)];
    g.limb(b,tip,0.0055,0.0009,R()<0.4?silt:(k%2?sp:spTip),4); }
  const topY=(x,z)=>{ const r=Math.min(1,Math.hypot(x/W,z/LZ)); return YE+(YT-YE)*Math.pow(1-r*r,0.5); };
  for (let k=0;k<46;k++){ const a=R()*TAU, r=Math.sqrt(R())*0.85, x=Math.sin(a)*r*W*0.9, z=Math.cos(a)*r*LZ*0.85, y=topY(x,z);
    g.limb([x,y-0.003,z],[x*1.03,y+0.004+R()*0.004,z*1.03],0.0055,0.0012,R()<0.45?silt:(R()<0.5?sp:spTip),4); }
  // weed: short tufts and ribbons of brown-green algae over the back
  const weed=[col('#5f6438'),col('#6f6a3c'),col('#4e5530'),col('#7a7448')];
  for (let k=0;k<34;k++){ const a=R()*TAU, r=Math.sqrt(R())*0.8, x=Math.sin(a)*r*W*0.85, z=Math.cos(a)*r*LZ*0.8-0.01, y=topY(x,z)-0.002;
    const h=0.006+R()*0.01, bx=(R()-0.5)*0.022, bz=(R()-0.5)*0.022, w=0.003+R()*0.004;
    g.tri([x-w,y,z],[x+w,y,z],[x+bx,y+h,z+bz],weed[k%4],null); g.tri([x,y,z-w],[x,y,z+w],[x+bx*0.7,y+h*0.85,z+bz*1.3],weed[(k+1)%4],null); }
  for (const s of [-1,1]){ g.part(5,[s*0.024,YE+0.002,LZ*0.68]); g.limb([s*0.024,YE+0.002,LZ*0.68],[s*0.029,YE+0.006,LZ*0.74],0.003,0.0026,col('#6e5e48'),5); g.ellipsoid([s*0.030,YE+0.007,LZ*0.75],[0.003,0.003,0.003],col('#1a1a18'),3,6); }
  g.part(0); g.box(0,YB+0.004,LZ*0.74,0.034,0.01,0.014,col('#7a6a52'));
  // claws: slender, held forward and down, pale at the tips
  const arm=col('#75654e'), arm2=col('#827056');
  for (const s of [-1,1]){ const b=[s*0.024,YB+0.004,LZ*0.72];
    g.part(3,b); flatLimb(g,b,[s*0.046,YB+0.006,LZ*1.06],0.0085,0.0068,0.9,arm); flatLimb(g,[s*0.046,YB+0.006,LZ*1.06],[s*0.04,0.036,LZ*1.32],0.0072,0.006,0.9,arm2);
    g.part(4,b); flatLimb(g,[s*0.04,0.036,LZ*1.32],[s*0.032,0.02,LZ*1.6],0.0075,0.0058,0.75,arm);
    g.limb([s*0.032,0.02,LZ*1.6],[s*0.026,0.008,LZ*1.82],0.0034,0.001,spTip,4); g.limb([s*0.035,0.016,LZ*1.6],[s*0.031,0.004,LZ*1.79],0.003,0.001,spTip,4); }
  // four legs a side, thick and hairy-looking, mottled with silt
  const legs=[], angs=[0.72,0.24,-0.22,-0.66]; let idx=0; const LC=[col('#6c5d49'),col('#776650'),col('#5d5040')];
  for (const s of [-1,1]) for (let j=0;j<4;j++){
    const a=angs[j], dx=Math.cos(a)*s, dz=Math.sin(a), [ox,oz]=outline(Math.atan2(s*Math.cos(a),Math.sin(a)));
    const base=[ox*0.9,YB+0.006,oz*0.9], L=j===0?1.08:1;
    const knee=[base[0]+dx*0.045*L,0.105,base[2]+dz*0.045*L], mid=[knee[0]+dx*0.034*L,0.058,knee[2]+dz*0.034*L], tip=[knee[0]+dx*0.056*L,0,knee[2]+dz*0.056*L];
    legs.push({b:base,k:knee,g:j*1.57+(s>0?Math.PI:0)});
    g.part(1,base,idx); flatLimb(g,base,knee,0.0115,0.009,0.88,LC[0]);
    g.part(2,base,idx); flatLimb(g,knee,mid,0.0098,0.0078,0.85,LC[1]); flatLimb(g,mid,tip,0.0082,0.0066,0.3,LC[2]);
    idx++;
  }
  return {g,legs};
}

/* ---------------- the surface as drawn ---------------- */
function surfaceOf(place){
  const scene=place.scene, T=place.terrain;
  // the ground mesh: 0.5 m cells from x −70, z −50, each split from (x, z+0.5) to (x+0.5, z), heights from terrain
  const ground=(x,z)=>{ const gx=(x+70)/0.5, gz=(z+50)/0.5, ix=Math.floor(gx), iz=Math.floor(gz), fx=gx-ix, fz=gz-iz;
    const X=-70+ix*0.5, Z=-50+iz*0.5, ha=T(X,Z), hb=T(X,Z+0.5), hc=T(X+0.5,Z+0.5), hd=T(X+0.5,Z);
    return fx+fz<=1 ? ha+(hd-ha)*fx+(hb-ha)*fz : hc+(hb-hc)*(1-fx)+(hd-hc)*(1-fz); };
  const rocks=[];
  scene.traverse(o=>{ if (o.isMesh && o.geometry && o.geometry.type==='IcosahedronGeometry' && o.material.flatShading){ o.updateMatrixWorld(true); o.geometry.computeBoundingSphere();
    const s=o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); rocks.push({o,s}); } });
  const ray=new THREE.Raycaster(), org=new THREE.Vector3(), down=new THREE.Vector3(0,-1,0), hits=[];
  const height=(x,z)=>{ let h=ground(x,z);
    for (const R of rocks){ const dx=x-R.s.center.x, dz=z-R.s.center.z; if (dx*dx+dz*dz>R.s.radius*R.s.radius) continue;
      org.set(x,R.s.center.y+R.s.radius+1,z); ray.set(org,down); hits.length=0; R.o.raycast(ray,hits); for (const H of hits) if (H.point.y>h) h=H.point.y; }
    return h; };
  const normal=(x,z,out,e=0.012)=>out.set(height(x-e,z)-height(x+e,z),2*e,height(x,z-e)-height(x,z+e)).normalize();
  return {height,normal};
}

/* ---------------- behaviour ----------------
   create(habitat, opts) makes the groups named in opts.only (all three if it is not given):
     rockCrabs    the marbled rock crabs, from the habitat alone: parent, shore, boulders, surface, seaY, swell and
                  radius. They live along the shore's points, each crab keeping to within 2.6 m of its own point (its
                  home) and to the band of heights about the water's level (seaY + swell) that it prefers; their number
                  follows the length of rocky shore offered, one to 1.5 m of waterline, up to 40.
     hermitCrabs, spiderCrabs   for the testbench only: they use its rock pool and seabed (pool, shoreZ, terrain,
                  scene) and stand on its drawn meshes.
   It returns { groups, update, setEnabled, count, position, setHabitat, shift }. */
const ROCK_MAX=40, ROCK_PER_M=1/1.5, HOME_R=2.6;
export function create(habitat, opts={}){
  const want=k=>!opts.only||opts.only.includes(k);
  let H=habitat; const parent=H.parent||H.scene, R=mulberry(opts.seed??2027);
  const kinds={}, enabled={rockCrabs:true,hermitCrabs:true,spiderCrabs:true};
  if (want('rockCrabs')){ const P=buildPachy();
    kinds.rockCrabs=makeKind({geo:P.g,name:'rock crabs',max:ROCK_MAX,deform:crabDeform(P.legs,{fwd:0,lift:0.42,knee:0.32,swing:0.3,crouchH:0.0018,crouchL:0.1,crouchK:0.0})}); }
  if (want('hermitCrabs')){ const Hm=buildHermit();
    kinds.hermitCrabs=makeKind({geo:Hm.g,name:'hermit crabs',max:24,deform:crabDeform(Hm.legs,{fwd:1,lift:0.45,knee:0.2,swing:0.4,crouchH:0,crouchL:0,crouchK:0,pickRate:4.0,hermit:{ap:Hm.ap,wd:[0,0.0005,-0.0035],hc:Hm.hc,plug:[0,-0.0004,0.0016]}})}); }
  if (want('spiderCrabs')){ const Mj=buildMaja();
    kinds.spiderCrabs=makeKind({geo:Mj.g,name:'spider crabs',max:8,deform:crabDeform(Mj.legs,{fwd:1,lift:0.3,knee:0.15,swing:0.28,crouchH:0.015,crouchL:0.2,crouchK:0,pickRate:2.5})}); }
  for (const k of Object.values(kinds)) parent.add(k.mesh);
  const byKind={rockCrabs:[],hermitCrabs:[],spiderCrabs:[]};
  const newCrab=(kind,x,z,o)=>Object.assign({kind,x,z,y:0,h:R()*TAU,th:0,state:'rest',timer:R()*3,tx:x,tz:z,speed:0,phase:R()*TAU,amp:0,pick:0,crouch:0,threat:0,eye:1,dir:1,
    scale:1,seed:R(),pref:0,home:0,nx:0,ny:1,nz:0,n:new THREE.Vector3(0,1,0),fwd:new THREE.Vector3(),pos:new THREE.Vector3()},o);

  /* ---------- rock crabs, from the habitat ---------- */
  // the shore kept as flat arrays in local coordinates, so that shift moves it with the crabs
  let SN=0, SX=new Float32Array(0), SZ=new Float32Array(0), SOX=new Float32Array(0), SOZ=new Float32Array(0);
  const rocks=byKind.rockCrabs;
  const level=(x,z)=>H.seaY+(H.swell?H.swell(x,z):0);
  const surf=(x,z,y)=>{ const s=H.surface(x,z,y); return s==null?null:s; };
  // a place for crab c near (x, z): within HOME_R of its home, between 2.2 m inland and 1.8 m out from the waterline
  function inRange(c,x,z){ const i=c.home, dx=x-SX[i], dz=z-SZ[i];
    if (dx*dx+dz*dz>HOME_R*HOME_R) return false; const o=dx*SOX[i]+dz*SOZ[i]; return o>-2.2&&o<1.8; }
  // try a few spots about (cx, cz) between r0 and r1 away; the one with the best score whose surface lies between
  // lo and hi of the water's level is written to c.tx, c.tz. mode: 0 nearest, 1 random, 2 away from the player and low
  let _px=0, _pz=0;
  function pickSpot(c,cx,cz,r0,r1,lo,hi,mode,tries){ let found=false, bs=-1e9;
    for (let t=0;t<tries;t++){ const a=R()*TAU, d=r0+R()*(r1-r0), x=cx+Math.cos(a)*d, z=cz+Math.sin(a)*d;
      if (!inRange(c,x,z)) continue;
      const lv=level(x,z), y=surf(x,z,lv+3); if (y==null || y-lv<lo || y-lv>hi) continue;   // a top above the band is a boulder too high to stand on
      const sc=mode===0?-d:mode===1?R():Math.hypot(x-_px,z-_pz)*0.6-(y-lv)*3;
      if (sc>bs){ bs=sc; c.tx=x; c.tz=z; found=true; } }
    return found; }
  // a new crab, or one moved to a new home: somewhere about the waterline at a shore point, at a height it keeps to
  function settle(c,i){
    c.home=i; c.pref=-0.45+R()*0.9;
    for (let t=0;t<12;t++){ const along=(R()-0.5)*1.6, out=-1.4+R()*1.8;
      const x=SX[i]+SOX[i]*out-SOZ[i]*along, z=SZ[i]+SOZ[i]*out+SOX[i]*along, lv=level(x,z), y=surf(x,z,lv+3);
      if (y==null || y-lv>1.2) continue; c.x=c.tx=x; c.z=c.tz=z; c.y=y; if (Math.abs(y-lv-c.pref)<0.3) break; }
    c.state='rest'; c.timer=R()*3; c.speed=0; c.amp=0; c.crouch=0; c.threat=0; c.eye=1; c.nx=0; c.ny=1; c.nz=0;
  }
  function setHabitat(h){
    H=h;
    const pts=(h.shore||[]).filter(p=>p.x*p.x+p.z*p.z<=(h.radius||1e9)**2);
    SN=pts.length; SX=new Float32Array(SN); SZ=new Float32Array(SN); SOX=new Float32Array(SN); SOZ=new Float32Array(SN);
    pts.forEach((p,i)=>{ SX[i]=p.x; SZ[i]=p.z; const l=Math.hypot(p.out.x,p.out.z)||1; SOX[i]=p.out.x/l; SOZ[i]=p.out.z/l; });
    if (!kinds.rockCrabs) return;
    // the length of waterline: each point stands for the distance to its nearest neighbour, at most 3 m
    let L=0; for (let i=0;i<SN;i++){ let d=3; for (let j=0;j<SN;j++) if (j!==i){ const e=Math.hypot(SX[i]-SX[j],SZ[i]-SZ[j]); if (e<d) d=e; } L+=d; }
    const n=SN?Math.min(ROCK_MAX,Math.round(L*ROCK_PER_M)):0;
    // keep the crabs still near a shore point, homed on the nearest; the rest are moved or let go
    const keep=[];
    for (const c of rocks){ let best=-1, bd=HOME_R*HOME_R;
      for (let i=0;i<SN;i++){ const d=(c.x-SX[i])**2+(c.z-SZ[i])**2; if (d<bd){ bd=d; best=i; } }
      if (best>=0){ c.home=best; keep.push(c); } }
    keep.length=Math.min(keep.length,n);
    rocks.length=0; for (const c of keep) rocks.push(c);
    while (rocks.length<n){ const c=newCrab('rockCrabs',0,0,{scale:0.75+R()*0.4}); settle(c,(R()*SN)|0); rocks.push(c); }
  }

  function rockCrab(c,dt,ctx){
    const pl=ctx.player, night=1-ctx.daylight, lv=level(c.x,c.z);
    const dP=Math.hypot(pl.x-c.x,pl.z-c.z,(pl.y-c.y)*0.6);
    const rel=c.y-lv, pref=c.pref+night*0.55;
    if (c.state==='hidden'){ c.crouch=lerp(c.crouch,1,ease(6,dt)); c.eye=lerp(c.eye,dP<3?0.2:1,ease(3,dt)); c.amp=lerp(c.amp,0,ease(10,dt)); c.pick=0;
      if ((c.timer-=dt)<0 && dP>3.5){ c.state='rest'; c.timer=0.5+R()*2; } return; }
    if (c.state!=='flee' && c.state!=='freeze' && dP<2.1){ c.state='freeze'; c.timer=0.15+R()*0.5; c.speed=0; }
    if (c.state==='freeze'){ c.crouch=lerp(c.crouch,1,ease(14,dt)); c.eye=lerp(c.eye,0.4,ease(8,dt)); c.threat=lerp(c.threat,dP<0.9?1:0,ease(8,dt));
      c.amp=lerp(c.amp,0,ease(14,dt)); c.pick=0;
      if ((c.timer-=dt)<0){ // run for the water, away from the player; failing that, for the foot of the nearest boulder
        _px=pl.x; _pz=pl.z; let ok=pickSpot(c,c.x,c.z,0.4,2.2,-3,-0.12,2,20);
        if (ok && Math.hypot(c.tx-pl.x,c.tz-pl.z)<dP) ok=false;
        if (!ok && H.boulders){ let best=null, bd=9; for (const b of H.boulders){ const d=(b.x-c.x)**2+(b.z-c.z)**2; if (d<bd){ bd=d; best=b; } }
          if (best){ const a=Math.atan2(best.z-pl.z,best.x-pl.x); c.tx=best.x+Math.cos(a)*best.r*1.02; c.tz=best.z+Math.sin(a)*best.r*1.02; ok=true; } }
        if (ok){ c.state='flee'; c.speed=0.75+R()*0.3; } else { c.state='hidden'; c.timer=6+R()*8; } }
      return; }
    c.threat=lerp(c.threat,0,ease(3,dt));
    if (c.state==='walk'||c.state==='flee'){
      const dx=c.tx-c.x, dz=c.tz-c.z, d=Math.hypot(dx,dz);
      if (d<0.02){ if (c.state==='flee'){ c.state='hidden'; c.timer=10+R()*15; } else { c.state=R()<0.55?'pick':'rest'; c.timer=c.state==='pick'?2+R()*5:0.6+R()*3*(1-night*0.6); } c.speed=0; }
      else { // turn side-on to the way it goes, whichever side is nearer, and run
        const mx=dx/d, mz=dz/d, hA=Math.atan2(-mz,mx), hB=wrap(hA+Math.PI);
        if (c.state==='walk'||Math.abs(wrap(c.th-c.h))>1.2) c.th=Math.abs(wrap(hA-c.h))<Math.abs(wrap(hB-c.h))?hA:hB;
        const turn=wrap(c.th-c.h); c.h+=clamp(turn,-9*dt,9*dt);
        c.dir=Math.sign(Math.cos(c.h)*mx-Math.sin(c.h)*mz)||1;
        const go=Math.abs(turn)<0.6?c.speed:c.speed*0.15, step=Math.min(d,go*dt);
        if (step>0 && surf(c.x+mx*step,c.z+mz*step,c.y+0.3)==null){ c.state='rest'; c.timer=0.5+R(); c.speed=0; c.tx=c.x; c.tz=c.z; return; }   // rock in the way
        c.x+=mx*step; c.z+=mz*step; c.phase+=step/(0.022*c.scale)*TAU;   // about 2.5 cm of ground a stride
        c.amp=lerp(c.amp,go>0.01?1:0,ease(12,dt)); }
      c.crouch=lerp(c.crouch,c.state==='flee'?0.4:0,ease(8,dt)); c.eye=lerp(c.eye,1,ease(4,dt)); c.pick=lerp(c.pick,0,ease(10,dt));
      return; }
    // resting or picking: it stays unless the water comes over it or leaves it too far above
    c.amp=lerp(c.amp,0,ease(10,dt)); c.crouch=lerp(c.crouch,0,ease(4,dt)); c.eye=lerp(c.eye,1,ease(4,dt));
    c.pick=lerp(c.pick,c.state==='pick'?1:0,ease(5,dt));
    c.timer-=dt;
    if (rel<pref-0.1 || rel>pref+0.22){   // (a crab that finds nowhere better waits a little before it looks again)
      if ((c.retry=(c.retry||0)-dt)>0) return;
      if (pickSpot(c,c.x,c.z,0.08,0.9,pref-0.04,pref+0.08,0,10)){ c.state='walk'; c.speed=0.2+R()*0.15; } else c.retry=0.7+R()*0.8;
      return; }
    if (c.timer<0){ if (R()<0.5+night*0.3 && pickSpot(c,c.x,c.z,0.12,0.9,pref-0.1,pref+0.18,1,8)){ c.state='walk'; c.speed=0.2+R()*0.35+night*0.1; }
      if (c.state!=='walk'){ c.state=R()<0.5?'pick':'rest'; c.timer=1+R()*4; } }
  }
  // the crab's height from the surface under it, and its tilt from two more samples 1.5 cm off, when it has moved
  function standRock(c){
    if (c.sx===c.x && c.sz===c.z){ c.n.set(c.nx,c.ny,c.nz); return; }   // not moved: the height and tilt it has still hold
    c.sx=c.x; c.sz=c.z;
    const y=surf(c.x,c.z,c.y+0.3); if (y!=null) c.y=y;
    { const e=0.015*c.scale;
      const yx=surf(c.x+e,c.z,c.y+0.1), yz=surf(c.x,c.z+e,c.y+0.1);
      let nx=yx==null?0:(c.y-yx)/e, nz=yz==null?0:(c.y-yz)/e; const l=Math.hypot(nx,1,nz);
      c.nx=nx/l; c.ny=1/l; c.nz=nz/l; if (c.ny<0.3){ c.ny=0.3; const k=Math.sqrt((1-0.09)/(c.nx*c.nx+c.nz*c.nz)); c.nx*=k; c.nz*=k; } }
    c.n.set(c.nx,c.ny,c.nz);
  }

  /* ---------- hermit and spider crabs: the testbench's pool and seabed ---------- */
  let SURF=null, HH=null;
  if (kinds.hermitCrabs||kinds.spiderCrabs){
    SURF=surfaceOf(habitat); HH=SURF.height;
    const pool=habitat.pool, shoreZ=habitat.shoreZ;
    const inPool=(x,z,m=0)=>Math.hypot(x-pool.x,(z-pool.z)*1.3)<pool.r-m;
    var hermitOK=(c,x,z)=>c.pool?inPool(x,z,0.2):(x>-9&&x<4&&z>shoreZ(x)+0.3&&HH(x,z)<-0.32&&HH(x,z)>-1.3);
    var spiderOK=(x,z)=>x>-4&&x<20&&z>shoreZ(x)+4&&z<shoreZ(x)+16&&HH(x,z)<-1.1;
    const mk=(kind,x,z,o)=>{ const c=newCrab(kind,x,z,o); c.y=HH(x,z); byKind[kind].push(c); };
    if (kinds.hermitCrabs){
      for (let k=0;k<9;k++) for (let t=0;t<300;t++){ const x=pool.x+(R()-0.5)*2*pool.r, z=pool.z+(R()-0.5)*2*pool.r/1.3; if (!inPool(x,z,0.25)) continue; mk('hermitCrabs',x,z,{pool:true,scale:0.8+R()*0.4}); break; }
      for (let k=0;k<9;k++) for (let t=0;t<300;t++){ const x=-6+R()*9, z=shoreZ(x)+0.5+R()*4; if (!hermitOK({pool:false},x,z)) continue; mk('hermitCrabs',x,z,{pool:false,scale:0.8+R()*0.4}); break; } }
    if (kinds.spiderCrabs) for (let k=0;k<4;k++) for (let t=0;t<300;t++){ const x=4+R()*9, z=shoreZ(x)+5+R()*5; if (!spiderOK(x,z)) continue; mk('spiderCrabs',x,z,{scale:0.85+R()*0.25}); break; }
  }
  const pickNear=(c,ok,r0,r1,tries=14)=>{ for (let t=0;t<tries;t++){ const a=R()*TAU, d=r0+R()*(r1-r0), x=c.x+Math.cos(a)*d, z=c.z+Math.sin(a)*d; if (ok(x,z)){ c.tx=x; c.tz=z; return true; } } return false; };

  function hermit(c,dt,ctx){
    const pl=ctx.player, dP=Math.hypot(pl.x-c.x,pl.z-c.z,pl.y-c.y);
    if (dP<1.3 && c.state!=='in'){ c.state='in'; c.timer=4+R()*8; }
    if (c.state==='in'){ c.threat=lerp(c.threat,1,ease(12,dt)); c.amp=lerp(c.amp,0,ease(12,dt));
      if ((c.timer-=dt)<0 && dP>1.8){ c.state='rest'; c.timer=1+R()*2; } return; }
    c.threat=lerp(c.threat,0,ease(1.5,dt));
    if (c.threat>0.3) return;
    if (c.state==='walk'){ const dx=c.tx-c.x, dz=c.tz-c.z, d=Math.hypot(dx,dz);
      if (d<0.01){ c.state=R()<0.6?'pick':'rest'; c.timer=2+R()*6; c.speed=0; }
      else { const th=Math.atan2(dx,dz), turn=wrap(th-c.h); c.h+=clamp(turn,-1.2*dt,1.2*dt);
        const go=Math.abs(turn)<0.8?c.speed:c.speed*0.3, step=Math.min(d,go*dt); c.x+=Math.sin(c.h)*step; c.z+=Math.cos(c.h)*step;
        if (!hermitOK(c,c.x,c.z)){ c.x-=Math.sin(c.h)*step; c.z-=Math.cos(c.h)*step; c.state='rest'; c.timer=0.5; }
        c.phase+=step/(0.011*c.scale)*TAU; c.amp=lerp(c.amp,1,ease(6,dt)); }
      c.pick=lerp(c.pick,0,ease(4,dt)); return; }
    c.amp=lerp(c.amp,0,ease(6,dt)); c.pick=lerp(c.pick,c.state==='pick'?0.7:0,ease(3,dt));
    if ((c.timer-=dt)<0){ if (pickNear(c,(x,z)=>hermitOK(c,x,z),0.05,0.35)){ c.state='walk'; c.speed=0.012+R()*0.014; } else c.timer=1; }
  }
  function spider(c,dt,ctx){
    const pl=ctx.player, dP=Math.hypot(pl.x-c.x,pl.z-c.z,pl.y-c.y);
    c.threat=lerp(c.threat,dP<0.8?0.6:0,ease(3,dt)); c.crouch=lerp(c.crouch,dP<1.2?0.6:0,ease(3,dt));
    if (c.state==='walk'){ const dx=c.tx-c.x, dz=c.tz-c.z, d=Math.hypot(dx,dz);
      if (d<0.03){ c.state=R()<0.5?'pick':'rest'; c.timer=3+R()*8; }
      else { const th=Math.atan2(dx,dz), turn=wrap(th-c.h); c.h+=clamp(turn,-0.5*dt,0.5*dt);
        const go=(Math.abs(turn)<0.6?c.speed:c.speed*0.3)*(dP<1.2?0.3:1), step=Math.min(d,go*dt); c.x+=Math.sin(c.h)*step; c.z+=Math.cos(c.h)*step;
        c.phase+=step/(0.09*c.scale)*TAU; c.amp=lerp(c.amp,1,ease(3,dt)); }
      c.pick=lerp(c.pick,0,ease(3,dt)); return; }
    c.amp=lerp(c.amp,0,ease(3,dt)); c.pick=lerp(c.pick,c.state==='pick'?0.6:0,ease(2,dt));
    if ((c.timer-=dt)<0){ if (pickNear(c,spiderOK,0.4,1.6)){ c.state='walk'; c.speed=0.03+R()*0.025; } else c.timer=1; }
  }

  /* ---------- drawing ---------- */
  const A=[0,0,0,0], B=[0,0,0,0], up=new THREE.Vector3(), X=new THREE.Vector3();
  function place1(kind,i,c){
    if (kind==='rockCrabs') standRock(c);
    else { c.y=HH(c.x,c.z); SURF.normal(c.x,c.z,c.n,kind==='spiderCrabs'?0.06:0.012*c.scale); }
    c.pos.set(c.x,c.y,c.z);
    c.fwd.set(Math.sin(c.h),0,Math.cos(c.h)); c.fwd.addScaledVector(c.n,-c.fwd.dot(c.n));
    up.copy(c.n);
    if (kind==='hermitCrabs'){ X.crossVectors(up,c.fwd).normalize(); up.addScaledVector(X,Math.sin(c.phase)*0.12*c.amp).normalize(); }   // the shell rocks with the stride
    A[0]=c.phase; A[1]=c.amp; A[2]=c.pick; A[3]=c.crouch; B[0]=c.threat; B[1]=c.eye; B[2]=c.dir; B[3]=c.seed;
    kinds[kind].set(i,c.pos,c.fwd,up,c.scale,A,B);
  }
  const KEYS=Object.keys(kinds);
  function update(dt,ctx){
    for (let k=0;k<KEYS.length;k++){ const key=KEYS[k], L=byKind[key], on=enabled[key];
      if (on && dt>0) for (let i=0;i<L.length;i++){ const c=L[i]; if (key==='rockCrabs') rockCrab(c,dt,ctx); else if (key==='hermitCrabs') hermit(c,dt,ctx); else spider(c,dt,ctx); }
      kinds[key].count=on?L.length:0;
      if (on) for (let i=0;i<L.length;i++) place1(key,i,L[i]); }
    if (VIEWS.length) frameViews();
  }
  function shift(dx,dz){
    for (const key of KEYS) for (const c of byKind[key]){ c.x-=dx; c.z-=dz; c.tx-=dx; c.tz-=dz; }
    for (let i=0;i<SN;i++){ SX[i]-=dx; SZ[i]-=dz; }
  }

  /* ---------- views, for the testbench: each keeps framing one live crab of the sort it names ---------- */
  const fitRocks=c=>c.y-H.seaY>0.12&&c.state!=='hidden', fitLine=c=>Math.abs(c.y-H.seaY)<0.08, fitUnder=c=>c.y-H.seaY<-0.3;
  const VIEWS=[];
  const view=(label,key,fit,off,o={})=>{ const v={label,cam:[0,0,0],target:[0,0,0],key,fit,off,i:0,...o}; VIEWS.push(v); return v; };
  const G=[];
  if (kinds.rockCrabs) G.push({key:'rockCrabs',label:'Rock crabs',followDist:0.3,views:opts.views===false?[]:[
    view('Crabs on the rocks','rockCrabs',fitRocks,[0.16,0.13,-0.2]),
    view('Crabs at the waterline','rockCrabs',fitLine,[-0.12,0.2,-0.3]),
    view('Crabs under water','rockCrabs',fitUnder,[0.12,0.09,0.2],{wet:true})]});
  if (kinds.hermitCrabs) G.push({key:'hermitCrabs',label:'Hermit crabs',followDist:0.2,views:[
    view('Rock pool','hermitCrabs',c=>c.pool,[0.07,0.12,0.13],{above:habitat.pool.y+0.05}),
    view('Hermit crabs under water','hermitCrabs',c=>!c.pool,[0.06,0.05,0.11],{wet:true})]});
  if (kinds.spiderCrabs) G.push({key:'spiderCrabs',label:'Spider crabs',followDist:0.7,views:[view('Spider crabs','spiderCrabs',()=>true,[0.45,0.25,0.4],{wet:true})]});
  function frameViews(){ const sea=H.seaY;
    for (const v of VIEWS){ const L=byKind[v.key]; let c=L[v.i];
      if (!c||!v.fit(c)){ v.i=0; for (let i=0;i<L.length;i++) if (v.fit(L[i])){ v.i=i; break; } c=L[v.i]; }
      if (!c) continue;
      v.target[0]=c.x; v.target[1]=c.y+0.01*c.scale; v.target[2]=c.z;
      v.cam[0]=c.x+v.off[0]; v.cam[1]=c.y+v.off[1]; v.cam[2]=c.z+v.off[2];
      if (v.wet) v.cam[1]=Math.min(v.cam[1],sea-0.18);
      if (v.above) v.cam[1]=Math.max(v.cam[1],v.above); }
  }

  setHabitat(habitat);
  for (const c of rocks) standRock(c);
  frameViews();
  return {
    groups:G, update, setHabitat, shift,
    setEnabled(key,on){ enabled[key]=on; },
    count(key){ return enabled[key]&&byKind[key]?byKind[key].length:0; },
    position(key,i,out){ const c=byKind[key]&&byKind[key][i]; return c?out.set(c.x,c.y+0.012*c.scale,c.z):out; },
    crabs:byKind, byKind,
  };
}
