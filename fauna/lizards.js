/* Lizards: Italian wall lizards (Podarcis siculus) by day and Moorish geckos (Tarentola mauritanica) at night by a lamp.

   create(habitat, opts) makes them from the habitat (fauna/lib.js): the faces in habitat.walls, the boulders in
   habitat.boulders (their height from habitat.surface) and the sun; opts.only lists the groups to make ('lizards',
   'geckos'), and opts.cracks:false (the game) leaves the cracks undrawn, the lizards hiding instead at the foot of the
   face and beside its door. The geckos need a lamp on a face (habitat.lamps) and are for the testbench as yet.

   Each lizard lives on one surface: a face, or the top of a boulder. Its place is kept as two coordinates (a, b) in
   the surface's frame (e1, e2 along it, n out of it) and a heading h in that frame, so that a lizard on a wall walks
   up and down it as one on the ground walks over it. On a face it lies flat on the face's plane; on a boulder the
   body is tilted to the plane through five points round it, found from habitat.surface(), and raised until none of
   them stands above it, so that it neither sinks into the rock nor floats.

   About one lizard is given to each face turned to the sun (two to a face wider than 8 m), in its lower 2.5 m, and the
   boulders take the places the faces leave, at least three, the largest first and two to a boulder over 1.2 m in
   radius, up to ten in all, so that in open country the lizards live on the rocks. Each comes out of a crack in its
   face: the face's own (habitat cracks) or, where it gives none, four chosen at its foot and in its plaster, drawn
   as dark jagged slits. setHabitat(h) keeps the lizards whose face or boulder is still there and within h.radius, and
   gives the rest new homes, where they come out of a crack; shift(dx, dz) moves everything with the anchor.

   The body is one mesh per kind (male, female, gecko), posed in the vertex shader: a travelling wave down the body
   and tail and a rest curl of the tail (lzBend), the head turned and raised at the neck, the four legs swung
   forward and lifted in diagonal pairs (the left fore with the right hind), and the body pressed down to the
   surface while basking. The patterns are painted into the atlas: the male's green back and reticulated flanks with
   a blue spot behind the shoulder; the female's brown back between pale stripes over dark flanks; the gecko's
   grey-brown bands, with rows of raised tubercles on its back and tail. */
import { THREE, Geo, makeKind, atlasRegion, TAU, lerp, clamp, smooth, ease, wrap, hex, mulberry } from './lib.js';

/* ---------------- painting the patterns ---------------- */
function hash2(i,j,s){ let h=(Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(s,1442695041))|0; h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967296; }
function vor(x,y,seed){ const ix=Math.floor(x), iy=Math.floor(y); let f1=9, f2=9, id=0;
  for (let dj=-1;dj<=1;dj++) for (let di=-1;di<=1;di++){ const cx=ix+di, cy=iy+dj, px=cx+hash2(cx,cy,seed), py=cy+hash2(cx,cy,seed+7), d=Math.hypot(px-x,py-y);
    if (d<f1){ f2=f1; f1=d; id=hash2(cx,cy,seed+13); } else if (d<f2) f2=d; }
  return [f1,f2,id]; }
function vnoise(x,y,s){ const ix=Math.floor(x), iy=Math.floor(y), fx=x-ix, fy=y-iy, u=fx*fx*(3-2*fx), v=fy*fy*(3-2*fy);
  return lerp(lerp(hash2(ix,iy,s),hash2(ix+1,iy,s),u),lerp(hash2(ix,iy+1,s),hash2(ix+1,iy+1,s),u),v); }
const rgb=h=>{ const c=new THREE.Color(h); return [c.r,c.g,c.b]; };   // in the working (linear) space; painted back as sRGB
const mixc=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const mulc=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
/** paint a w×h region from fn(X, Y) → linear rgb, X along the body (tail tip 0, snout 1), Y round it (belly 0, back 0.5, belly 1) */
function paintRegion(w,h,fn){
  return atlasRegion(w,h,(ctx)=>{ const img=ctx.createImageData(w,h), D=img.data, c=new THREE.Color();
    for (let y=0;y<h;y++) for (let x=0;x<w;x++){ const v=fn((x+0.5)/w,(y+0.5)/h); c.setRGB(clamp(v[0],0,1),clamp(v[1],0,1),clamp(v[2],0,1)); c.convertLinearToSRGB();
      const o=(y*w+x)*4; D[o]=c.r*255; D[o+1]=c.g*255; D[o+2]=c.b*255; D[o+3]=255; }
    ctx.putImageData(img,0,0); });
}

/* ---------------- the bodies ---------------- */
// stations: [z, half width, half height, centre height]; z forward, metres, the surface at y = 0
const WALL_LIZARD={
  st:[[-0.150,0.0006,0.0006,0.0007],[-0.130,0.0011,0.0010,0.0011],[-0.105,0.0017,0.0015,0.0016],[-0.080,0.0024,0.0021,0.0022],
      [-0.055,0.0031,0.0027,0.0028],[-0.032,0.0039,0.0034,0.0036],[-0.014,0.0050,0.0042,0.0047],[-0.002,0.0061,0.0049,0.0058],
      [0.008,0.0074,0.0055,0.0072],[0.020,0.0087,0.0060,0.0081],[0.031,0.0089,0.0061,0.0084],[0.040,0.0079,0.0059,0.0084],
      [0.046,0.0061,0.0052,0.0086],[0.050,0.0073,0.0058,0.0090],[0.055,0.0071,0.0055,0.0091],[0.060,0.0062,0.0050,0.0089],
      [0.0640,0.0051,0.0043,0.0086],[0.0672,0.0038,0.0034,0.0082],[0.0692,0.0024,0.0023,0.0078]],
  tip:[0,0.0007,-0.152], snout:[0,0.0076,0.0702], neckA:0.040, neckB:0.0465, neck:[0,0.0085,0.0465],
  fore:{sh:[0.0064,0.0080,0.040], el:[0.0160,0.0088,0.0355], wr:[0.0192,0.0010,0.0425], r:[0.0029,0.0019,0.0012],
    toes:[[-0.15,0.0024],[0.25,0.0038],[0.6,0.0048],[0.95,0.0050],[1.4,0.0031]], fwd:true},
  hind:{sh:[0.0060,0.0070,0.007], el:[0.0195,0.0088,0.0165], wr:[0.0228,0.0010,0.0025], r:[0.0044,0.0024,0.0014],
    toes:[[-0.35,0.0034],[0.0,0.0058],[0.32,0.0082],[0.62,0.0105],[1.15,0.0056]], fwd:false},
  eye:{p:[0.0061,0.0104,0.0572], r:[0.0013,0.0012,0.0016]}, pad:false, tub:false,
};
const GECKO={
  st:[[-0.066,0.0007,0.0006,0.0007],[-0.052,0.0020,0.0014,0.0015],[-0.037,0.0034,0.0022,0.0023],[-0.022,0.0047,0.0029,0.0030],
      [-0.009,0.0058,0.0034,0.0037],[0.000,0.0070,0.0038,0.0044],[0.010,0.0096,0.0043,0.0055],[0.022,0.0110,0.0047,0.0061],
      [0.034,0.0110,0.0047,0.0062],[0.044,0.0096,0.0045,0.0061],[0.050,0.0080,0.0044,0.0062],[0.056,0.0092,0.0049,0.0066],
      [0.063,0.0093,0.0049,0.0066],[0.069,0.0082,0.0043,0.0063],[0.075,0.0062,0.0034,0.0058],[0.080,0.0036,0.0024,0.0053],[0.083,0.0015,0.0013,0.0050]],
  tip:[0,0.0007,-0.0675], snout:[0,0.0050,0.0843], neckA:0.044, neckB:0.0515, neck:[0,0.0065,0.0515],
  fore:{sh:[0.0080,0.0064,0.041], el:[0.0175,0.0072,0.0355], wr:[0.0218,0.0010,0.0450], r:[0.0034,0.0026,0.0017],
    toes:[[-0.55,0.0040],[-0.12,0.0046],[0.3,0.0048],[0.72,0.0046],[1.15,0.0040]], fwd:true},
  hind:{sh:[0.0072,0.0060,0.006], el:[0.0195,0.0072,0.0140], wr:[0.0242,0.0010,0.0005], r:[0.0042,0.0029,0.0018],
    toes:[[-0.5,0.0042],[-0.08,0.0050],[0.35,0.0054],[0.78,0.0050],[1.2,0.0044]], fwd:false},
  eye:{p:[0.0074,0.0080,0.0655], r:[0.0022,0.0021,0.0025]}, pad:true, tub:true,
};

function buildBody(S,uv,col){
  const g=new Geo(), WHITE=new THREE.Color(1,1,1), K=12, st=S.st, z0=S.tip[2], z1=S.snout[2];
  const X=z=>(z-z0)/(z1-z0);
  const ring=s=>Array.from({length:K+1},(_,k)=>{ const a=-Math.PI+k/K*TAU; return [s[1]*Math.sin(a), s[3]+s[2]*Math.cos(a), s[0]]; });
  const R=st.map(ring);
  const part=zm=>{ if (zm>=S.neckB) g.part(1,S.neck,S.neckB-S.neckA); else if (zm>=S.neckA) g.part(3,S.neck,S.neckB-S.neckA); else g.part(0,[0,0,0]); };
  for (let i=0;i<st.length-1;i++){ const zm=(st[i][0]+st[i+1][0])/2; part(zm);
    const hint=[0,(st[i][3]+st[i+1][3])/2,zm];
    for (let k=0;k<K;k++) g.quad(R[i][k],R[i][k+1],R[i+1][k+1],R[i+1][k],WHITE,hint,
      [uv(X(st[i][0]),k/K),uv(X(st[i][0]),(k+1)/K),uv(X(st[i+1][0]),(k+1)/K),uv(X(st[i+1][0]),k/K)]); }
  const n=st.length-1;
  g.part(0,[0,0,0]); for (let k=0;k<K;k++) g.tri(R[0][k],R[0][k+1],S.tip,WHITE,[0,st[0][3],st[0][0]+0.002],[uv(X(st[0][0]),k/K),uv(X(st[0][0]),(k+1)/K),uv(0,0.5)]);
  g.part(1,S.neck,S.neckB-S.neckA); for (let k=0;k<K;k++) g.tri(R[n][k],R[n][k+1],S.snout,WHITE,[0,st[n][3],st[n][0]-0.002],[uv(1,k/K),uv(1,(k+1)/K),uv(1,0.5)]);
  // the eyes: dark and small in the wall lizard, large, pale and slit in the gecko
  for (const s of [-1,1]){ const E=S.eye, c=[s*E.p[0],E.p[1],E.p[2]];
    g.part(1,S.neck,S.neckB-S.neckA).ellipsoid(c,E.r,col.eye,4,8);
    if (S.pad){ const ox=c[0]+s*E.r[0]*1.01; g.poly([[ox,c[1]-E.r[1]*0.75,c[2]-0.0003],[ox,c[1]-E.r[1]*0.75,c[2]+0.0003],[ox,c[1]+E.r[1]*0.75,c[2]+0.0003],[ox,c[1]+E.r[1]*0.75,c[2]-0.0003]],col.pupil); }
    else g.ellipsoid([c[0]+s*0.0006,c[1]+0.0001,c[2]+0.0002],[E.r[0]*0.55,E.r[1]*0.8,E.r[2]*0.8],col.pupil,3,6); }
  // tubercles: low keeled cones in rows down the back and in rings round the tail
  if (S.tub){ const at=z=>{ for (let i=0;i<st.length-1;i++) if (z>=st[i][0]&&z<=st[i+1][0]){ const t=(z-st[i][0])/(st[i+1][0]-st[i][0]); return st[i].map((v,j)=>lerp(v,st[i+1][j],t)); } return st[0]; };
    g.part(0,[0,0,0]); const r=mulberry(3);
    const tub=(z,a,sz)=>{ const s=at(z), p=[s[1]*Math.sin(a),s[3]+s[2]*Math.cos(a),z], nn=[Math.sin(a)*s[2],Math.cos(a)*s[1],0], l=Math.hypot(nn[0],nn[1]); nn[0]/=l; nn[1]/=l;
      const tx=[Math.cos(a),-Math.sin(a),0], apex=[p[0]+nn[0]*sz*0.8,p[1]+nn[1]*sz*0.8,p[2]-sz*0.2];
      const b=[[p[0]+tx[0]*sz*0.7,p[1]+tx[1]*sz*0.7,p[2]-sz*0.6],[p[0]-tx[0]*sz*0.7,p[1]-tx[1]*sz*0.7,p[2]-sz*0.6],[p[0],p[1],p[2]+sz*0.9]];
      const cc=col.tub.clone().multiplyScalar(0.85+r()*0.3), in_=[p[0]-nn[0]*0.001,p[1]-nn[1]*0.001,p[2]];
      g.tri(b[0],b[1],apex,cc,in_); g.tri(b[1],b[2],apex,cc,in_); g.tri(b[2],b[0],apex,cc,in_); };
    for (let z=0.002;z<0.043;z+=0.0042) for (const a of [0.42,0.85,1.22]) for (const s of [-1,1]) tub(z+(a>1?0.002:0),s*a,0.0007);
    for (let z=-0.006;z>-0.05;z-=0.0072) for (const a of [0.5,1.15]) for (const s of [-1,1]) tub(z,s*a,0.0006*(1+z/0.07)); }
  // the legs: upper limb, lower limb, a palm or sole and five toes, each leg posed about its shoulder or hip
  const legs=[[S.fore,0],[S.fore,1],[S.hind,2],[S.hind,3]];
  for (const [L,idx] of legs){ const s=idx%2?1:-1, m=p=>[s*p[0],p[1],p[2]], sh=m(L.sh), el=m(L.el), wr=m(L.wr);
    g.part(2,sh,idx);
    g.limb(sh,el,L.r[0],L.r[1]*1.05,col.leg,8).limb(el,wr,L.r[1],L.r[2],col.leg,8);
    g.ellipsoid(el,[L.r[1]*1.05,L.r[1]*1.05,L.r[1]*1.05],col.leg,3,8);
    g.ellipsoid([wr[0],0.0011,wr[2]],[S.pad?0.0022:0.0019,0.0009,S.pad?0.0022:0.0019],col.foot,3,6);
    for (const [th,len] of L.toes){
      const dir=L.fwd?[s*Math.sin(th),0,Math.cos(th)]:[s*Math.cos(th),0,-Math.sin(th)];
      const b=[wr[0]+dir[0]*0.0012,0.0009,wr[2]+dir[2]*0.0012], e=[wr[0]+dir[0]*(0.0012+len),0.0005,wr[2]+dir[2]*(0.0012+len)];
      if (S.pad){ // a gecko's toe: thin, ending in a broad flat pad of lamellae
        g.limb(b,[lerp(b[0],e[0],0.55),0.0007,lerp(b[2],e[2],0.55)],0.00045,0.00038,col.foot,4);
        g.ellipsoid([lerp(b[0],e[0],0.75),0.00055,lerp(b[2],e[2],0.75)],[0.0009,0.0004,0.0009],col.pad,3,6);
      } else { g.limb(b,e,0.00042,0.00022,col.foot,4);
        g.limb(e,[e[0]+dir[0]*0.0006,0.0003,e[2]+dir[2]*0.0006],0.0002,0.00005,col.claw,3); } } }
  return g;
}

/* the deformation, in the lizard's own frame: iA = (gait phase, gait amplitude, wave amplitude, wave phase),
   iB = (head turn, head raise, tail curl, press: 1 flat on the surface, negative raised on the fore legs) */
const DEFORM=`
  float lzBend(float z){
    float und=iA.z*sin(iA.w+z*34.0)*(0.35+1.4*smoothstep(0.05,-0.13,z));
    float t=max(-z,0.0)/0.15;
    return und+iB.z*t*t*0.06;
  }
  void deform(inout vec3 p, inout vec3 n){
    float low=iB.w*0.0022; vec3 pv=aPiv.xyz;
    if (aSeg>1.5 && aSeg<2.5){
      float s=sign(pv.x), front=step(aPiv.w,1.5);
      float ph=iA.x+(1.0-front)*3.14159+step(0.0,s)*3.14159;
      float sw=-iA.y*0.6*cos(ph), lf=iA.y*0.55*max(0.0,sin(ph));
      p=rotY(p,pv,-s*sw); n=rotY(n,vec3(0.0),-s*sw);
      p=rotZ(p,pv,s*lf); n=rotZ(n,vec3(0.0),s*lf);
      float t=clamp((abs(p.x)-abs(pv.x))/0.013,0.0,1.0);
      p.y-=low*(1.0-t);
      p.x+=lzBend(pv.z);
      return;
    }
    // the head turns and rises about the neck; the neck's rings pass from the body's bend to the head's pose
    float kN=aSeg>2.5?clamp((p.z-(pv.z-aPiv.w))/aPiv.w,0.0,1.0):1.0;
    if (aSeg>0.5){
      vec3 h=p, hn=n;
      h=rotX(h,pv,-iB.y); hn=rotX(hn,vec3(0.0),-iB.y);
      h=rotY(h,pv,iB.x); hn=rotY(hn,vec3(0.0),iB.x);
      float ah=atan((lzBend(pv.z+0.002)-lzBend(pv.z-0.002))/0.004);
      h=rotY(h,vec3(0.0,0.0,pv.z),ah); hn=rotY(hn,vec3(0.0),ah);
      h.x+=lzBend(pv.z); h.y-=low;
      vec3 b=p; float ab=atan((lzBend(p.z+0.002)-lzBend(p.z-0.002))/0.004);
      b.x+=lzBend(p.z); vec3 bn=rotY(n,vec3(0.0),ab); b.y-=low;
      p=mix(b,h,kN); n=normalize(mix(bn,hn,kN));
      return;
    }
    float a=atan((lzBend(p.z+0.002)-lzBend(p.z-0.002))/0.004);
    p.x+=lzBend(p.z); n=rotY(n,vec3(0.0),a);
    p.y-=low*smoothstep(-0.035,0.0,p.z);
  }`;

/* ---------------- the patterns ---------------- */
function malePattern(S){ const z0=S.tip[2], z1=S.snout[2];
  const G1=rgb('#3d7428'), G2=rgb('#5c9632'), OL=rgb('#5d6a34'), BR=rgb('#6a5a3e'), TAIL=rgb('#7d725e'), DK=rgb('#262519'), BELLY=rgb('#e3e4c6'), BLUE=rgb('#3a72bd'), PALE=rgb('#b9bb86');
  return (X,Y)=>{ const z=lerp(z0,z1,X), yd=Math.abs(Y-0.5), xm=X*(z1-z0)*1000, ym=(Y-0.5)*52;
    const nz=vnoise(xm*0.25,ym*0.25,1);
    let c=mixc(G1,G2,nz*0.8+0.1);
    c=mixc(c,OL,smooth((yd-0.08)/0.14)*0.6);
    c=mixc(c,BR,smooth((0.01-z)/0.035)*0.75); c=mixc(c,TAIL,smooth((-0.03-z)/0.05));
    // reticulation on the flanks, a broken dark line down the spine
    const [f1,f2,id]=vor(xm/2.3,ym/2.3,5), edge=f2-f1;
    let dark=(1-smooth((edge-0.08)/0.18))*(0.55+0.45*smooth((yd-0.08)/0.05))*(1-smooth((yd-0.31)/0.04));
    c=mixc(c,BR,smooth((yd-0.11)/0.05)*(1-smooth((yd-0.29)/0.03))*0.75);
    if (id>0.86 && yd>0.12 && yd<0.29) c=mixc(c,PALE,0.55*(1-smooth((f1-0.25)/0.2)));
    const [g1,,gid]=vor(xm/2.0,ym/1.3,9);
    if (yd<0.06 && gid<0.55) dark=Math.max(dark,1-smooth((g1-0.28)/0.2));
    dark*=1-smooth((-0.025-z)/0.05)*0.85;
    if (z>S.neckA) dark*=0.25;
    c=mixc(c,DK,dark*0.92);
    // the blue spot behind the shoulder
    const bd=Math.hypot((z-0.0435)*1000/1.5,(yd-0.255)*52/1.4); if (bd<1) c=mixc(c,BLUE,smooth((1-bd)/0.35));
    // head: olive above, finely speckled; pale lips and throat
    if (z>S.neckB-0.002){ c=mixc(c,OL,0.55); if (hash2(Math.floor(xm*1.6),Math.floor(ym*1.6),3)<0.12) c=mulc(c,0.55); }
    c=mixc(c,BELLY,smooth((yd-0.29)/0.05));
    // scales: whorls on the tail, transverse rows under the belly, a fine grain above
    if (z<0) c=mulc(c,0.9+0.1*smooth(Math.abs(((xm/1.25)%1)-0.5)*4-0.6));
    if (yd>0.32 && z>0 && z<S.neckA) c=mulc(c,0.93+0.07*smooth(Math.abs(((xm/1.1)%1)-0.5)*4-0.8));
    return mulc(c,0.92+0.12*hash2(Math.floor(xm*2.2),Math.floor(ym*2.2),11)); };
}
function femalePattern(S){ const z0=S.tip[2], z1=S.snout[2];
  const B1=rgb('#86784e'), B2=rgb('#9a8a5c'), STR=rgb('#cdbf8c'), FL=rgb('#4b3b29'), DK=rgb('#2a2219'), BELLY=rgb('#e8e2c8'), TAIL=rgb('#8c7d62'), PALE=rgb('#c2b48a');
  return (X,Y)=>{ const z=lerp(z0,z1,X), yd=Math.abs(Y-0.5), xm=X*(z1-z0)*1000, ym=(Y-0.5)*52;
    let c=mixc(B1,B2,vnoise(xm*0.3,ym*0.3,2));
    const tailK=smooth((-0.02-z)/0.06);
    // the dark flank band, spotted pale, and the pale stripe above it
    const fb=smooth((yd-0.15)/0.02)*(1-smooth((yd-0.28)/0.03));
    c=mixc(c,FL,fb*0.85*(1-tailK*0.7));
    const [f1,,id]=vor(xm/2.0,ym/1.6,4); if (fb>0.5 && id>0.65) c=mixc(c,PALE,(1-smooth((f1-0.18)/0.2))*0.75*(1-tailK));
    const sd=Math.abs(yd-0.135); c=mixc(c,STR,(1-smooth((sd-0.008)/0.012))*(0.75+0.25*vnoise(xm*0.4,ym,6))*(1-tailK*0.6));
    // a row of dark spots down the spine
    const [g1,,gid]=vor(xm/2.2,ym/1.2,8); if (yd<0.07 && gid<0.5) c=mixc(c,DK,(1-smooth((g1-0.25)/0.2))*0.7*(1-tailK*0.8));
    c=mixc(c,TAIL,tailK*0.6);
    if (z>S.neckB-0.002){ c=mixc(c,B1,0.6); if (hash2(Math.floor(xm*1.6),Math.floor(ym*1.6),3)<0.1) c=mulc(c,0.6); }
    c=mixc(c,BELLY,smooth((yd-0.29)/0.05));
    if (z<0) c=mulc(c,0.9+0.1*smooth(Math.abs(((xm/1.25)%1)-0.5)*4-0.6));
    return mulc(c,0.92+0.12*hash2(Math.floor(xm*2.2),Math.floor(ym*2.2),12)); };
}
function geckoPattern(S){ const z0=S.tip[2], z1=S.snout[2];
  const B1=rgb('#8a8070'), B2=rgb('#9d9382'), DK=rgb('#554d42'), LT=rgb('#bdb4a2'), BELLY=rgb('#ddd6c5');
  return (X,Y)=>{ const z=lerp(z0,z1,X), yd=Math.abs(Y-0.5), xm=X*(z1-z0)*1000, ym=(Y-0.5)*56;
    let c=mixc(B1,B2,vnoise(xm*0.35,ym*0.35,4));
    // irregular dark cross-bands on the back, rings on the tail
    const wob=1.6*(vnoise(xm*0.2,ym*0.25,7)-0.5);
    const per=z<0?7.5:9.5, band=Math.sin((xm+wob*2)/per*TAU);
    c=mixc(c,DK,smooth((band-0.3+0.5*(vnoise(xm*0.5,ym*0.5,3)-0.5))/0.5)*0.6*(1-smooth((yd-0.27)/0.06)));
    c=mixc(c,LT,smooth((-band-0.7)/0.25)*0.3*(1-smooth((yd-0.2)/0.06)));
    if (z>S.neckB-0.002){ c=mixc(B1,DK,smooth(vnoise(xm*0.6,ym*0.6,9)-0.35)*0.6); }
    c=mixc(c,BELLY,smooth((yd-0.31)/0.05));
    return mulc(c,0.88+0.18*hash2(Math.floor(xm*3),Math.floor(ym*3),13)); };
}

/* ---------------- the module ---------------- */
const GROUP_KEYS=['lizards','geckos'];
const MAX_LIZARDS=10, MAX_GECKOS=3;

export function create(habitat, opts={}){
  const only=opts.only||GROUP_KEYS, makeL=only.includes('lizards'), makeG=only.includes('geckos');
  const drawn=opts.cracks!==false;   // whether hiding places are drawn as cracks, or kept to the foot of the face and its door
  const parent=habitat.parent;
  const R=mulberry(77), V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
  let H=habitat, offX=0, offZ=0;            // the habitat in use, and how far the anchor has moved since it was given
  const sun=V();                            // towards the sun, from the habitat (or ctx.sunDir)

  /* ---- surfaces: faces of buildings and walls, and the tops of boulders ----
     A face keeps its own copy of the face's frame (o, e1 along, e2 up, n out), moved by shift(); its lizards are
     placed by face coordinates (a, b). A boulder's lizards are placed by local (x, z), and their height comes from
     habitat.surface(). */
  function faceSurf(W){
    const S={ kind:'face', src:W, o:W.o.clone(), e1:W.u.clone(), e2:W.v.clone(), n:W.n.clone(), w:W.w, h:W.h,
      holes:[...(W.holes||[])], cracks:(W.cracks||[]).map(c=>({a:c.u,b:c.v})), bmax:Math.min(W.h,2.6),
      P(a,b,out){ return out.copy(this.o).addScaledVector(this.e1,a).addScaledVector(this.e2,b); },
      d(){ return 0; },
      inside(a,b,m=0.06){ if (a<m||a>this.w-m||b<m||b>this.bmax-m) return false;
        for (const Ho of this.holes) if (a>Ho.u-m&&a<Ho.u+Ho.w+m&&b>Ho.v-m&&b<Ho.v+Ho.h+m) return false; return true; } };
    if (!S.cracks.length) makeCracks(S);
    return S;
  }
  // where a face gives no places to hide, three or four are chosen: gaps at its foot and cracks in its plaster
  function makeCracks(S){
    if (!drawn){ // undrawn: the gap at the foot of the face, beside each jamb of a door and at three or four places along it
      for (const Ho of S.holes) if (Ho.v<0.05) for (const a of [Ho.u-0.04,Ho.u+Ho.w+0.04]) if (a>0.2&&a<S.w-0.2) S.cracks.push({a,b:0.03,own:true});
      for (let k=0,n=0;k<16&&n<3;k++){ const a=0.3+R()*(S.w-0.6);
        if (S.holes.some(Ho=>a>Ho.u-0.15&&a<Ho.u+Ho.w+0.15&&Ho.v<0.05) || S.cracks.some(c=>Math.abs(c.a-a)<0.8)) continue;
        S.cracks.push({a,b:0.03,own:true}); n++; }
      return; }
    const want=[[0.035,0.035],[0.035,0.035],[0.35,Math.min(1.9,S.bmax-0.15)],[0.35,Math.min(1.9,S.bmax-0.15)]];
    for (const [b0,b1] of want){ if (b1<b0) continue;
      for (let k=0;k<12;k++){ const a=0.3+R()*(S.w-0.6), b=lerp(b0,b1,R()); if (a<0.2||a>S.w-0.2) continue;
        let ok=true; for (const Ho of S.holes) if (a>Ho.u-0.15&&a<Ho.u+Ho.w+0.15&&b>Ho.v-0.15&&b<Ho.v+Ho.h+0.15) ok=false;
        for (const c of S.cracks) if (Math.hypot(c.a-a,c.b-b)<0.8) ok=false;
        if (ok){ S.cracks.push({a,b,own:true}); break; } } } }
  function boulderSurf(B){
    const S={ kind:'boulder', src:B, cx:B.x, cz:B.z, r:B.r, top:B.top, o:new THREE.Vector3(), e1:new THREE.Vector3(1,0,0), e2:new THREE.Vector3(0,0,1), n:new THREE.Vector3(0,1,0),
      P(a,b,out){ return out.set(a,0,b); },
      d(a,b){ const y=H.surface(a+offX,b+offZ,this.top+0.3); return y==null?-1e9:y; },
      inside(a,b,m=0.06){ if (Math.hypot(a-this.cx,b-this.cz)>this.r*0.62-m*0.3) return false; return this.d(a,b)>this.top-this.r*0.9; },
      cracks:[] };
    for (const t of [0,1.6,3.2,4.7]) S.cracks.push({a:B.x+Math.cos(t)*B.r*0.6,b:B.z+Math.sin(t)*B.r*0.6,edge:true});
    return S;
  }

  /* ---- the cracks drawn as dark jagged slits, rebuilt with each habitat ---- */
  const crackMat=new THREE.MeshLambertMaterial({color:hex('#211c17'),side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const crackMesh=new THREE.Mesh(new THREE.BufferGeometry(),crackMat); crackMesh.receiveShadow=true; crackMesh.frustumCulled=false; parent.add(crackMesh);
  function drawCracks(faces){
    const P=[], r=mulberry(5), c=V(), ax=V(), ay=V(), t1=V(), t2=V();
    for (const S of faces) for (const k of S.cracks){ S.P(k.a,k.b,c).addScaledVector(S.n,0.002);
      const len=k.b<0.06?0.09:(k.gecko?0.07:0.085), wid=k.b<0.06?0.018:0.014, N=7; ax.copy(S.e1); ay.copy(S.e2);
      let pt=null, pb=null;
      for (let i=0;i<=N;i++){ const t=i/N-0.5, w=wid*(1-4*t*t)*(0.6+0.8*r()), j=(r()-0.5)*wid*0.5;
        t1.copy(c).addScaledVector(ax,t*len).addScaledVector(ay,j+w*0.5); t2.copy(c).addScaledVector(ax,t*len).addScaledVector(ay,j-w*0.5);
        if (pt) for (const p of [pt,pb,t1,t1,pb,t2]) P.push(p.x,p.y,p.z);
        pt=(pt||V()).copy(t1); pb=(pb||V()).copy(t2); } }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.computeVertexNormals();
    crackMesh.geometry.dispose(); crackMesh.geometry=g; crackMesh.position.set(0,0,0);
  }

  /* ---- kinds ---- */
  const kinds=[];
  let kM=null, kF=null, kG=null;
  if (makeL){
    const uvM=paintRegion(512,96,malePattern(WALL_LIZARD)), uvF=paintRegion(512,96,femalePattern(WALL_LIZARD));
    kM=makeKind({name:'wall lizard male',max:MAX_LIZARDS,deform:DEFORM,
      geo:buildBody(WALL_LIZARD,uvM,{eye:hex('#2a1d14'),pupil:hex('#0c0907'),leg:hex('#6b7646'),foot:hex('#5f6140'),claw:hex('#2b2a22'),tub:hex('#fff')})});
    kF=makeKind({name:'wall lizard female',max:MAX_LIZARDS,deform:DEFORM,
      geo:buildBody(WALL_LIZARD,uvF,{eye:hex('#2a1d14'),pupil:hex('#0c0907'),leg:hex('#7d6e4c'),foot:hex('#6d6046'),claw:hex('#2b2a22'),tub:hex('#fff')})});
    kinds.push(kM,kF); }
  if (makeG){
    const uvG=paintRegion(384,104,geckoPattern(GECKO));
    kG=makeKind({name:'gecko',max:MAX_GECKOS,deform:DEFORM,
      geo:buildBody(GECKO,uvG,{eye:hex('#a39470'),pupil:hex('#15120d'),leg:hex('#a39985'),foot:hex('#aaa08d'),claw:hex('#333'),pad:hex('#a59c8a'),tub:hex('#aea592')})});
    kinds.push(kG); }
  for (const k of kinds){ parent.add(k.mesh); k.count=k.max; for (let i=0;i<k.max;i++) k.hide(i); }

  /* ---- the lizards: a fixed pool, each record kept for good and given homes as habitats come and go ---- */
  function record(kind,slot,o){ return { kind, slot, male:!!o.male, gecko:!!o.gecko, scale:o.scale??1, live:false, S:null, home:{a:0,b:0,ra:0.8,rb:0.5},
    a:0,b:0,h:0,state:'hidden',t:0,v:0,ph:R()*TAU,amp:0,und:0,hy:0,hp:0,hyT:0,hpT:0,curl:0,curlT:(R()-0.5)*1.2,press:1,pressT:1,vis:0,
    ta:0,tb:0,runV:0.8,rival:null,crack:null,hT:null,nextLook:0,gait:0,pos:V(),fwd:V(),up:V(0,1,0),upT:V(0,1,0),off:0,offT:0,fresh:true,
    lastA:1e9,lastB:1e9,lastH:1e9,iA:[0,0,0,0],iB:[0,0,0,0] }; }
  const LZ=[], GK=[];
  if (makeL) for (let i=0;i<MAX_LIZARDS;i++){ const male=i%2===0; LZ.push(record(male?kM:kF,i>>1,{male,scale:i===9?0.55:male?1:0.9+R()*0.05})); }
  if (makeG) for (let i=0;i<MAX_GECKOS;i++) GK.push(record(kG,i,{gecko:true,scale:0.95+R()*0.1}));
  for (let i=0;i<LZ.length;i++) LZ[i].slot=LZ[i].male?(i>>1):(i>>1);   // males and females each fill their own kind's slots
  const liveL=[], liveG=[];

  let faces=[], boulders=[], lampFace=null, lampA=0, lampB=0;

  function placeHome(L,S){
    L.S=S; L.live=true;
    if (S.kind==='boulder'){ L.home.a=S.cx; L.home.b=S.cz; L.home.ra=S.r*0.4; L.home.rb=S.r*0.4; }
    else if (L.gecko){ L.home.a=lampA+(R()-0.5)*1.4; L.home.b=lampB+(R()-0.5)*1.0; L.home.ra=0.5; L.home.rb=0.4; }
    else { for (let k=0;k<20;k++){ const a=0.4+R()*(S.w-0.8), b=S.h<1.2?S.h/2:0.25+R()*(S.bmax-0.5); L.home.a=a; L.home.b=b; if (S.inside(a,b,0.2)) break; }
      L.home.ra=Math.min(0.9,S.w*0.3); L.home.rb=S.h<1.2?S.h*0.3:0.6; }
    // the lizard comes out of a crack near its home after a few seconds
    L.crack=nearestCrackTo(L,L.home.a,L.home.b); L.state='hidden'; L.vis=0; L.t=1+R()*6; L.fresh=true; L.lastA=1e9;
    if (L.crack){ L.a=L.crack.a; L.b=L.crack.b; }
  }
  function nearestCrackTo(L,a,b){ let best=null, bd=1e9; for (const c of L.S.cracks){ if (L.gecko!==!!c.gecko) continue; const d=Math.hypot(c.a-a,c.b-b); if (d<bd){ bd=d; best=c; } } return best; }
  const nearestCrack=L=>nearestCrackTo(L,L.a,L.b);

  /* ---- a new habitat: keep the lizards whose face or boulder is still there, re-home the rest ---- */
  function sameFace(S,W){ return Math.abs(S.o.x-W.o.x)<0.05&&Math.abs(S.o.y-W.o.y)<0.05&&Math.abs(S.o.z-W.o.z)<0.05&&S.n.dot(W.n)>0.99&&Math.abs(S.w-W.w)<0.05; }
  function setHabitat(h){
    H=h; offX=0; offZ=0; if (h.sun) sun.copy(h.sun);
    const rad=h.radius??60;
    // faces: a face already known keeps its frame, its cracks and its lizards
    const nf=[];
    for (const W of (h.walls||[])){ if (W.w<0.8||W.h<0.4) continue;
      const old=faces.find(S=>sameFace(S,W)); if (old){ old.src=W; old.o.copy(W.o); nf.push(old); } else nf.push(faceSurf(W)); }
    const nb=[];
    for (const B of (h.boulders||[])){ if (B.r<0.5) continue; if (h.seaY!=null && B.top<h.seaY+0.5) continue; if (h.shoreDist && h.shoreDist(B.x,B.z)<-0.3) continue;
      const old=boulders.find(S=>Math.abs(S.cx-B.x)<0.1&&Math.abs(S.cz-B.z)<0.1); nb.push(old||boulderSurf(B)); }
    faces=nf; boulders=nb;
    const known=new Set([...faces,...boulders]);
    // the lamp the geckos keep to: the face it hangs on
    if (makeG){ lampFace=null;
      for (const Lp of (h.lamps||[])){ if (!Lp.n) continue; const _l=V(Lp.x,Lp.y,Lp.z);
        for (const S of faces){ const q=_l.clone().sub(S.o); if (Math.abs(q.dot(S.n))>0.4||S.n.dot(Lp.n)<0.9) continue;
          const a=q.dot(S.e1), b=q.dot(S.e2); if (a<0.5||a>S.w-0.5||b<0.5||b>S.h) continue;
          lampFace=S; lampA=a; lampB=b; break; } if (lampFace) break; }
      if (lampFace && !lampFace.lampDone){ const S=lampFace; S.lampDone=true; S.bmax=Math.max(S.bmax,Math.min(S.h-0.2,lampB+1.2));
        S.holes.push({u:lampA-0.16,v:lampB-0.22,w:0.32,h:0.42});
        for (let k=0,n=0;k<40&&n<3;k++){ const a=lampA+(R()-0.5)*2.2, b=lampB+(R()-0.5)*1.8, d=Math.hypot(a-lampA,b-lampB);
          if (d<0.6||!S.inside(a,b,0.1)||S.cracks.some(c=>Math.hypot(c.a-a,c.b-b)<0.4)) continue; S.cracks.push({a,b,gecko:true,own:true}); n++; } } }
    // how many lizards: about one to each face turned to the sun (two to a wide one), and a few on boulders
    const sunny=faces.filter(S=>S.n.dot(sun)>-0.15||sun.y<0).sort((p,q)=>q.n.dot(sun)-p.n.dot(sun));
    const slots=[]; for (const S of sunny){ slots.push(S); if (S.w>8) slots.push(S); }
    // the boulders take the places the faces leave, at least three: one to each, the largest first, then a second to
    // each over 1.2 m in radius
    const bs=boulders.slice().sort((p,q)=>q.r-p.r), nB=Math.max(3,MAX_LIZARDS-slots.length); let added=0;
    for (const B of bs){ if (added>=nB) break; slots.push(B); added++; }
    for (const B of bs){ if (added>=nB || B.r<=1.2) break; slots.push(B); added++; }
    const want=Math.min(MAX_LIZARDS,slots.length);
    // the lizards still at home stay; their homes are taken from the list
    const keep=[];
    for (const L of LZ){ if (!L.live) continue;
      L.S.P(L.a,L.b,_p); const far=Math.hypot(_p.x,_p.z)>rad;
      if (known.has(L.S)&&!far&&keep.length<want){ keep.push(L); const i=slots.indexOf(L.S); if (i>=0) slots.splice(i,1); }
      else { L.live=false; L.kind.hide(L.slot); } }
    for (const L of LZ){ if (keep.length>=want||!slots.length) break; if (L.live) continue; placeHome(L,slots.shift()); keep.push(L); }
    liveL.length=0; for (const L of LZ) if (L.live) liveL.push(L);
    // geckos: all three at the lamp, if there is one on a face
    liveG.length=0;
    for (const G of GK){ if (lampFace){ if (!G.live||G.S!==lampFace) placeHome(G,lampFace); liveG.push(G); } else if (G.live){ G.live=false; G.kind.hide(G.slot); } }
    if (drawn) drawCracks(faces);
  }

  /* ---- the move of the anchor ---- */
  function shift(dx,dz){
    offX+=dx; offZ+=dz;
    for (const S of faces){ S.o.x-=dx; S.o.z-=dz; }
    for (const S of boulders){ S.cx-=dx; S.cz-=dz; for (const c of S.cracks){ c.a-=dx; c.b-=dz; } }
    for (const L of LZ.concat(GK)){ L.pos.x-=dx; L.pos.z-=dz;
      if (L.S&&L.S.kind==='boulder'){ L.a-=dx; L.b-=dz; L.ta-=dx; L.tb-=dz; L.home.a-=dx; L.home.b-=dz; L.lastA=1e9; } }
    crackMesh.position.x-=dx; crackMesh.position.z-=dz;
  }

  /* ---- motion over a surface ---- */
  function steer(L,ta,tb,v,dt,turn=14,free=false){
    const da=ta-L.a, db=tb-L.b, dist=Math.hypot(da,db); if (dist<0.004) return 0;
    const want=Math.atan2(db,da), err=wrap(want-L.h); L.h+=clamp(err,-turn*dt,turn*dt);
    const step=Math.min(dist,v*dt*(Math.abs(err)>1.1?0.25:1)), na=L.a+Math.cos(L.h)*step, nb=L.b+Math.sin(L.h)*step;
    if (!free && !L.S.inside(na,nb,0.04)) return -1;
    L.a=na; L.b=nb; L.v=step/Math.max(dt,1e-6); return dist-step; }
  const spot=[0,0];
  function pickSpot(L,dmin,dmax){ for (let k=0;k<20;k++){ const a=L.home.a+(R()-0.5)*2*L.home.ra, b=L.home.b+(R()-0.5)*2*L.home.rb;
      const d=Math.hypot(a-L.a,b-L.b); if (d<dmin||d>dmax||!L.S.inside(a,b,0.1)) continue;
      if (!L.S.inside((a+L.a)/2,(b+L.b)/2,0.05)) continue; spot[0]=a; spot[1]=b; return spot; } return null; }
  // the heading to bask at: on a steep face mostly head up or down, on the level broadside to the sun
  function baskHeading(L){ if (L.S.n.y<0.5) return R()<0.65?Math.PI/2+(R()-0.5)*0.9:-Math.PI/2+(R()-0.5)*0.9;
    const sx=sun.dot(L.S.e1), sz=sun.dot(L.S.e2); return Math.atan2(sz,sx)+(R()<0.5?1:-1)*Math.PI/2+(R()-0.5)*0.5; }

  // where the lizard rests: on a face, flat on its plane; on a boulder, the plane through five points round the body
  // from surface(), raised until none of them stands above it
  const _f=V(), _s=V(), _p=V(), FP=[0,0.065,-0.055,0.012,0.012], SP=[0,0,0,0.02,-0.02], DD=[0,0,0,0,0];
  function fit(L,dt){
    const S=L.S, ch=Math.cos(L.h), sh=Math.sin(L.h);
    if (S.kind==='boulder'){
      const moved=Math.abs(L.a-L.lastA)+Math.abs(L.b-L.lastB)>0.0015||Math.abs(wrap(L.h-L.lastH))>0.03;
      if (moved){ L.lastA=L.a; L.lastB=L.b; L.lastH=L.h; const sc=L.scale;
        for (let i=0;i<5;i++){ const f=FP[i]*sc, s=SP[i]*sc; DD[i]=S.d(L.a+f*ch-s*sh,L.b+f*sh+s*ch); }
        for (let i=1;i<5;i++) if (DD[i]<-1e8) DD[i]=DD[0];
        const gf=clamp((DD[1]-DD[2])/(0.12*sc),-1.5,1.5), gs=clamp((DD[3]-DD[4])/(0.04*sc),-1.5,1.5);
        let off=-1e9; for (let i=0;i<5;i++) off=Math.max(off,DD[i]-gf*FP[i]*sc-gs*SP[i]*sc);
        _f.set(ch,0,sh); _s.set(-sh,0,ch);
        L.upT.set(0,1,0).addScaledVector(_f,-gf).addScaledVector(_s,-gs).normalize(); L.offT=off; }
      const k=L.fresh?1:ease(25,dt); L.fresh=false;
      L.up.lerp(L.upT,k).normalize(); L.off=lerp(L.off,L.offT,k);
    } else { L.up.copy(S.n); L.off=0; L.fresh=false; }
    S.P(L.a,L.b,L.pos).addScaledVector(S.n,L.off);
    L.fwd.copy(S.e1).multiplyScalar(ch).addScaledVector(S.e2,sh);
    L.fwd.addScaledVector(L.up,-L.fwd.dot(L.up)).normalize();
  }

  /* ---- behaviour ---- */
  const enabled={lizards:true,geckos:true};
  function startHide(L,v){ L.crack=nearestCrack(L); L.state='flee'; L.runV=v; }
  function headIdle(L,dt,every){ L.nextLook-=dt; if (L.nextLook<=0){ L.nextLook=every*(0.4+R()); L.hyT=(R()-0.5)*0.8; L.hpT+=R()*0.12; } }
  function startMove(L,kind,dmin,dmax){ const s=pickSpot(L,dmin,dmax); if (!s){ L.state='bask'; L.t=2+R()*4; return; }
    L.state=kind; L.ta=s[0]; L.tb=s[1]; L.runV=L.gecko?0.35+R()*0.25:0.6+R()*0.6; }
  function startStalk(L){ let s=null;
    if (L.gecko){ for (let k=0;k<20&&!s;k++){ const a=lampA+(R()-0.5)*1.4, b=lampB+(R()-0.5)*1.1;
        if (Math.hypot(a-lampA,b-lampB)>0.28 && L.S.inside(a,b,0.08) && Math.hypot(a-L.a,b-L.b)<0.7){ spot[0]=a; spot[1]=b; s=spot; } } }
    else s=pickSpot(L,0.12,0.45);
    if (!s){ L.state='bask'; L.t=3; return; } L.state='stalk'; L.ta=s[0]; L.tb=s[1]; L.t=8; }

  function step(L,dt,ctx,active){
    const fleeR=L.gecko?1.4:2.5;
    const pd=Math.hypot(ctx.player.x-L.pos.x,ctx.player.z-L.pos.z)+Math.max(0,Math.abs(ctx.player.y+0.8-L.pos.y)-1.2);
    if (dt>0) L.t-=dt;
    L.v=0;
    const st=L.state;
    if (st!=='hidden'&&st!=='enter'&&st!=='flee'&&(pd<fleeR||!active)) startHide(L,pd<fleeR?(L.gecko?0.7:1.15):(L.gecko?0.15:0.25));
    switch (L.state){
      case 'hidden':
        if (L.t<=0 && active){ const c=L.crack||nearestCrack(L); if (!c){ L.t=5; break; } L.S.P(c.a,c.b,_p);
          if (Math.hypot(ctx.player.x-_p.x,ctx.player.z-_p.z)>fleeR+1.5){ L.a=c.a; L.b=c.b; L.h=Math.atan2(L.home.b-c.b,L.home.a-c.a)+(R()-0.5)*0.6; L.state='emerge'; L.t=0.8+R(); L.fresh=true; L.lastA=1e9; L.hpT=0.25; }
          else L.t=2; }
        break;
      case 'emerge': { L.vis=Math.min(1,L.vis+dt/0.7); const na=L.a+Math.cos(L.h)*0.05*dt, nb=L.b+Math.sin(L.h)*0.05*dt;
        if (L.S.inside(na,nb,0.02)||L.vis<1){ L.a=na; L.b=nb; L.v=0.05; }
        if (L.vis>=1 && L.t<=0){ const sp=pickSpot(L,0,3.5); if (sp){ L.state='dash'; L.ta=sp[0]; L.tb=sp[1]; L.runV=L.gecko?0.22:0.45; } else { L.state='pause'; L.t=1+R()*2; } } break; }
      case 'bask':
        L.pressT=1; L.hpT=0.02;
        if (L.t<=0){ const r=R();
          if (L.gecko){ if (r<0.5) startMove(L,'dash',0.1,0.45); else startStalk(L); }
          else if (r<0.55) startMove(L,'dash',0.15,1.0); else if (r<0.8) startStalk(L); else L.t=4+R()*8; }
        headIdle(L,dt,2.5); break;
      case 'pause':
        L.pressT=L.gecko?0.7:-0.35; L.hpT=L.gecko?0.08:0.3;
        if (L.t<=0){ if (R()<0.5){ L.state='bask'; L.t=(L.gecko?4:6)+R()*14; L.hT=baskHeading(L); } else if (R()<0.6) startMove(L,'dash',0.1,L.gecko?0.4:0.8); else startStalk(L); }
        headIdle(L,dt,0.6); break;
      case 'dash': {
        L.pressT=0.15; L.hpT=0.12; L.hyT=0;
        const left=steer(L,L.ta,L.tb,L.runV,dt,L.gecko?10:16);
        if (left<=0.005){ L.state='pause'; L.t=0.6+R()*2.5; L.curlT=(R()-0.5)*1.4; } break; }
      case 'stalk': {
        L.pressT=0.4; L.hpT=-0.05; L.hyT=0;
        L.gait+=dt; const go=Math.sin(L.gait*2.2)>-0.2;
        const left=go?steer(L,L.ta,L.tb,L.gecko?0.035:0.08,dt,6):Math.hypot(L.ta-L.a,L.tb-L.b);
        if (left<=0.04||L.t<=0){ L.state='snap'; L.t=0.12; L.hpT=-0.15; } break; }
      case 'snap': {
        L.pressT=0; const na=L.a+Math.cos(L.h)*0.55*dt, nb=L.b+Math.sin(L.h)*0.55*dt; if (L.S.inside(na,nb,0.03)){ L.a=na; L.b=nb; L.v=0.55; }
        L.hpT=0.1; L.hp=-0.25;
        if (L.t<=0){ L.state='pause'; L.t=1+R()*2; } break; }
      case 'chase': {
        L.pressT=0; L.hpT=0.15; const Rv=L.rival;
        if (!Rv||Rv.state==='hidden'||Rv.S!==L.S||L.t<=0){ L.state='pause'; L.t=1+R(); L.rival=null; break; }
        if (steer(L,Rv.a,Rv.b,0.85,dt,18)<0.05){ L.state='pause'; L.t=1.5+R(); } break; }
      case 'flee': {
        L.pressT=0; L.hpT=0.1; L.hyT=0; const c=L.crack;
        if (!c){ L.state='pause'; L.t=1; break; }
        if (steer(L,c.a,c.b,L.runV,dt,20,true)<=0.01){ L.state='enter'; L.t=0.4; } break; }
      case 'enter': {
        L.vis=Math.max(0,L.vis-dt/0.35); L.a+=Math.cos(L.h)*0.12*dt; L.b+=Math.sin(L.h)*0.12*dt; L.v=0.12;
        if (L.vis<=0){ L.state='hidden'; L.t=active?(L.gecko?8:12)+R()*25:1+R()*4; } break; }
    }
    // a male that sees another close by on its own surface chases it off
    if (L.male && L.state==='bask' && dt>0 && R()<0.12*dt){ for (const M of liveL) if (M!==L && M.male && M.S===L.S && M.state!=='hidden' && M.state!=='flee' && M.state!=='enter' && Math.hypot(M.a-L.a,M.b-L.b)<1.2){
        L.state='chase'; L.rival=M; L.t=1.5+R(); const away=Math.atan2(M.b-L.b,M.a-L.a), ta=M.a+Math.cos(away)*0.7, tb=M.b+Math.sin(away)*0.7;
        if (M.S.inside(ta,tb,0.1)){ M.state='dash'; M.ta=ta; M.tb=tb; M.runV=1.0; } break; } }
    if (L.state==='bask' && L.hT!=null){ const e=wrap(L.hT-L.h); if (Math.abs(e)>0.05){ L.h+=clamp(e,-3*dt,3*dt); L.v=Math.max(L.v,0.03); } else L.hT=null; }

    // the pose
    const sp=L.v, k=ease(10,dt);
    L.amp=lerp(L.amp,clamp(sp/(L.gecko?0.15:0.25),0,1),ease(sp>0.01?30:18,dt));
    L.ph+=sp/(0.07*L.scale)*TAU*dt*(L.gecko?0.9:1);
    L.und=lerp(L.und,(L.gecko?0.0025:0.0045)*clamp(sp/0.6,0,1)+(sp>0.01?0.001:0),k);
    L.curl=lerp(L.curl,sp>0.05?L.curlT*0.15:L.curlT,ease(3,dt));
    L.press=lerp(L.press,L.pressT,ease(6,dt)); L.hy=lerp(L.hy,L.hyT,ease(20,dt)); L.hp=lerp(L.hp,L.hpT,ease(14,dt));
    if (L.state==='hidden'||!(L.gecko?enabled.geckos:enabled.lizards)){ L.kind.hide(L.slot); if (L.state==='hidden'&&L.crack) L.S.P(L.crack.a,L.crack.b,L.pos); return; }
    fit(L,dt);
    _p.copy(L.pos).addScaledVector(L.up,-(1-L.vis)*0.03*L.scale);
    L.iA[0]=L.ph; L.iA[1]=L.amp; L.iA[2]=L.und; L.iA[3]=L.ph;
    L.iB[0]=L.hy; L.iB[1]=L.hp; L.iB[2]=L.curl; L.iB[3]=L.press;
    L.kind.set(L.slot,_p,L.fwd,L.up,L.scale*(0.6+0.4*L.vis),L.iA,L.iB);
  }
  function update(dt,ctx){
    if (ctx.sunDir) sun.copy(ctx.sunDir); else if (H.sun) sun.copy(H.sun);
    const dayActive=ctx.daylight>0.55, nightActive=!!ctx.lampsOn||ctx.daylight<0.3;
    for (let i=0;i<liveL.length;i++) step(liveL[i],dt,ctx,dayActive);
    for (let i=0;i<liveG.length;i++) step(liveG[i],dt,ctx,nightActive);
  }

  setHabitat(habitat);
  // the first lizards are out already, so that a view opened at once finds them
  for (const L of liveL){ const c=L.crack; L.state='bask'; L.vis=1; L.t=2+R()*6; L.a=L.home.a; L.b=L.home.b; L.h=L.S.kind==='face'?baskHeading(L):R()*TAU; L.hT=null; }

  /* ---- views, for the testbench: worked out from the homes the lizards were given ---- */
  const views=[], gviews=[];
  { const wallL=liveL.find(L=>L.S.kind==='face'&&L.S.n.y<0.5), topL=liveL.find(L=>L.S.kind==='face'&&L.S.n.y>0.7), rockL=liveL.find(L=>L.S.kind==='boulder');
    const at=(L,dist,lift)=>{ const p=L.S.P(L.home.a,L.home.b,V()); const c=p.clone().addScaledVector(L.S.n,dist).add(V(0,lift,0)); return {cam:c.toArray(),target:p.toArray()}; };
    if (wallL) views.push({label:'Lizards on a wall',...at(wallL,1.2,0.25),hour:10.5});
    if (topL){ const v=at(topL,0.9,0); const p=topL.S.P(topL.home.a,topL.home.b,V()); v.cam=[p.x+0.3,p.y+0.8,p.z+0.6]; views.push({label:'Lizards on a wall top',...v,hour:11}); }
    if (rockL){ const p=V(rockL.home.a,0,rockL.home.b); p.y=rockL.S.d(p.x,p.z); views.push({label:'Lizards on the rocks',cam:[p.x-0.3,p.y+0.45,p.z+0.75],target:[p.x,p.y-0.05,p.z],hour:11.5}); }
    if (lampFace){ const p=lampFace.P(lampA,lampB,V()); gviews.push({label:'Geckos at the lamp (night)',cam:p.clone().addScaledVector(lampFace.n,1.15).add(V(0.2,-0.1,0)).toArray(),target:p.clone().add(V(0,-0.1,0)).toArray(),hour:22}); } }

  const groups=[];
  if (makeL) groups.push({key:'lizards',label:'Wall lizards',views,followDist:0.42});
  if (makeG) groups.push({key:'geckos',label:'Geckos',views:gviews,followDist:0.32});
  const lists={lizards:liveL,geckos:liveG};
  return {
    groups, update, setHabitat, shift,
    setEnabled(key,on){ enabled[key]=on; },
    count(key){ return lists[key]?lists[key].length:0; },
    position(key,i,out){ const L=lists[key]&&lists[key][i]; return L?out.copy(L.pos):out; },
    _debug:{LZ,GK,liveL,liveG,get faces(){ return faces; },get boulders(){ return boulders; }},
  };
}
