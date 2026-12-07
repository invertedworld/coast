/* Birds for the fauna testbench: swifts, barn swallows, feral pigeons, Italian sparrows, a little egret and a shag.

   Every species is built from the same parts, each a part number in the geometry:
     0 body, 1 arm (shoulder to wrist), 2 hand (wrist to tip), 3 legs, 4 neck and head, 5 tail.
   Each bird carries two vec4s (lib.js makeKind):
     iA = (shoulder angle, wrist angle, sweep of the hand, fold)    as the gulls' wings, fold 0 spread to 1 folded
     iB = (head pitch, head forward, legs, leg swing)
          head pitch and head forward act along the neck in proportion to a weight of each vertex (aPiv.w, 0 at the
          base of the neck to 1 at the head), so that the neck bends and stretches rather than the head coming loose;
          legs 0 drawn up into the belly, 1 standing, 2 trailing behind (flight of a heron, a diving shag);
          leg swing −1..1 swings the left leg forward and the right back, lifting the foot that comes forward.
   A plumage of a species that differs in pattern (a chequered pigeon, a female sparrow) is a mesh of its own; a
   plumage that differs only in tone is the same mesh with an instance colour. */
import { THREE, Geo, makeKind, lerp, clamp, smooth, ease, wrap, hex, mulberry, TAU } from './lib.js';

const R=mulberry(77);
const rr=(a,b)=>a+(b-a)*R();
const pick=a=>a[(R()*a.length)|0];

/* ---------------- geometry helpers ---------------- */
// a tube along a path of points [x, y, z, half width, half height], its rings square to the path, which lies in the
// plane x = 0 or near it; colour(ring, ny, nx) with ny, nx the direction round the ring; the end is closed to tip
function tube(G,pts,K,colour,tip=null,startCap=false){
  const n=pts.length, rings=[];
  for (let i=0;i<n;i++){
    const a=pts[Math.max(0,i-1)], b=pts[Math.min(n-1,i+1)];
    let t=[b[0]-a[0],b[1]-a[1],b[2]-a[2]]; const l=Math.hypot(...t); t=t.map(v=>v/l);
    let Y=[t[1]*0-t[2]*0, t[2]*1-t[0]*0, t[0]*0-t[1]*1]; const ly=Math.hypot(...Y); Y=Y.map(v=>v/ly);
    const X=[Y[1]*t[2]-Y[2]*t[1], Y[2]*t[0]-Y[0]*t[2], Y[0]*t[1]-Y[1]*t[0]];
    const P=pts[i];
    rings.push(Array.from({length:K},(_,k)=>{ const an=k/K*TAU, s=Math.sin(an)*P[3], c=Math.cos(an)*P[4];
      return [P[0]+X[0]*s+Y[0]*c, P[1]+X[1]*s+Y[1]*c, P[2]+X[2]*s+Y[2]*c]; }));
  }
  for (let i=0;i<n-1;i++){ const hint=[(pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2,(pts[i][2]+pts[i+1][2])/2];
    for (let k=0;k<K;k++){ const an=(k+0.5)/K*TAU;
      G.quad(rings[i][k],rings[i][(k+1)%K],rings[i+1][(k+1)%K],rings[i+1][k],colour(i+0.5,Math.cos(an),Math.sin(an)),hint); } }
  if (tip) for (let k=0;k<K;k++){ const an=(k+0.5)/K*TAU; const P=pts[n-1], Q=pts[n-2];
    G.tri(rings[n-1][k],rings[n-1][(k+1)%K],tip,colour(n-1,Math.cos(an),Math.sin(an)),[(P[0]+Q[0])/2,(P[1]+Q[1])/2,(P[2]+Q[2])/2]); }
  if (startCap){ const P=pts[0], Q=pts[1]; for (let k=0;k<K;k++){ const an=(k+0.5)/K*TAU;
    G.tri(rings[0][k],rings[0][(k+1)%K],[P[0],P[1],P[2]],colour(0,Math.cos(an),Math.sin(an)),[(P[0]+Q[0])/2,(P[1]+Q[1])/2,(P[2]+Q[2])/2]); } }
}
// one wing each side: stations [x, leading z, trailing z, raised height]; chord fractions F; colour(u, f, top, s) with
// u 0..1 along the span and f 0 at the leading edge to 1 at the trailing edge
function wings(G,st,WX,Y0,F,colour){
  const span=st[st.length-1][0];
  for (const s of [-1,1]){
    for (let i=0;i<st.length-1;i++){
      const A=st[i], B=st[i+1]; G.part((A[0]+B[0])/2<WX?1:2);
      const pt=(S,f,top)=>{ const z=S[1]+(S[2]-S[1])*f; const y=top?Y0+S[3]*(f<0.3?f/0.3:(1-f)/0.7):Y0-S[3]*0.25*(f<0.3?f/0.3:(1-f)/0.7); return [s*S[0],y,z]; };
      const u=((A[0]+B[0])/2)/span;
      for (let j=0;j<F.length-1;j++){
        const fm=(F[j]+F[j+1])/2;
        G.quad(pt(A,F[j],true),pt(B,F[j],true),pt(B,F[j+1],true),pt(A,F[j+1],true),colour(u,fm,true,s,i,j),[s*(A[0]+B[0])/2,Y0-0.5,(A[1]+A[2])/2]);
        G.quad(pt(A,F[j],false),pt(B,F[j],false),pt(B,F[j+1],false),pt(A,F[j+1],false),colour(u,fm,false,s,i,j),[s*(A[0]+B[0])/2,Y0+0.5,(A[1]+A[2])/2]);
      }
    }
  }
}
// a flat tail of rows [z, half width, y]; fork (m) the depth of the notch at the end; colour(v, xf, top) with v 0 at
// the base to 1 at the end and xf 0 in the middle to 1 at the edge
function tail(G,rows,fork,colour,thick=0.002){
  const NX=4, n=rows.length;
  const P=(i,j)=>{ const r=rows[i], xf=j/NX*2-1, end=i===n-1; return [r[1]*xf, r[2], r[0]+(end?fork*(1-Math.abs(xf)):0)]; };
  for (let i=0;i<n-1;i++) for (let j=0;j<NX;j++){
    const v=(i+0.5)/(n-1), xf=Math.abs(((j+0.5)/NX)*2-1);
    for (const top of [true,false]){ const o=top?thick:-thick, f=p=>[p[0],p[1]+o,p[2]];
      G.quad(f(P(i,j)),f(P(i,j+1)),f(P(i+1,j+1)),f(P(i+1,j)),colour(v,xf,top),[0,rows[i][2]+(top?-1:1),rows[i][0]]); } }
}
// a leg: points from the hip down to the foot, and toes from the foot
function leg(G,side,hip,pts,rad,col,toes,toeR,toeCol){
  G.part(3,hip,side);
  for (let i=0;i<pts.length-1;i++) G.limb(pts[i],pts[i+1],rad[i],rad[i+1],col,5);
  const f=pts[pts.length-1];
  for (const t of toes) G.limb(f,[f[0]+t[0],f[1]+t[1],f[2]+t[2]],toeR,toeR*0.6,toeCol,4);
}
// after building: the weight along the neck of each vertex of part 4
// the weight along the neck from its path [[y, z]], base to head: the fraction of the path's length to the nearest
// point on it, so that each ring of the neck moves as one; the head beyond the path's end has weight 1
function neckPath(G,path){
  const L=[0]; for (let i=1;i<path.length;i++) L.push(L[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
  neckWeights(G,p=>{ let best=1e9, w=0;
    for (let i=0;i<path.length-1;i++){ const a=path[i], b=path[i+1], dy=b[0]-a[0], dz=b[1]-a[1], l2=dy*dy+dz*dz;
      let t=((p[1]-a[0])*dy+(p[2]-a[1])*dz)/l2; const last=i===path.length-2; t=Math.max(0,last?t:Math.min(1,t));
      const d=Math.hypot(p[1]-a[0]-dy*t,p[2]-a[1]-dz*t); if (d<best){ best=d; w=(L[i]+t*Math.sqrt(l2))/L[L.length-1]; } }
    return w; });
}
function neckWeights(G,wf){ for (let i=0;i<G.S.length;i++) if (G.S[i]===4){ const p=[G.P[i*3],G.P[i*3+1],G.P[i*3+2]]; G.V[i*4+3]=clamp(wf(p),0,1); } }

/* ---------------- the vertex shader ---------------- */
function birdGLSL(S){
  const f=v=>Number(v).toFixed(5);
  return `
  const float SX=${f(S.SX)}, SY=${f(S.Y0)}, SZ=${f(S.SZ)}, WX=${f(S.WX)}, KU=${f(S.KU)}, KC=${f(S.KC)}, TUCK=${f(S.TUCK)};
  const float TF=${f(S.TF)}, TL=${f(S.TL)}, SWING=${f(S.SWING)}, LIFT=${f(S.LIFT)}, LEGL=${f(S.LEGL)};
  const vec3 FO=vec3(${f(S.FO[0])},${f(S.FO[1])},${f(S.FO[2])}), RD=vec3(0.0,${f(S.RD?S.RD[0]:0)},${f(S.RD?S.RD[1]:-1)});
  vec2 r2(vec2 v,float a){ float c=cos(a), s=sin(a); return vec2(c*v.x-s*v.y, s*v.x+c*v.y); }
  void deform(inout vec3 p, inout vec3 n){
    float fold=clamp(iA.w,0.0,1.0);
    if (aSeg>4.5){ float k=clamp((aPiv.z-p.z)/TL,0.0,1.0); p.x*=1.0+TF*(1.0-fold)*k; return; }
    if (aSeg>3.5){ float w=aPiv.w; p=rotX(p,aPiv.xyz,iB.x*w); n=rotX(n,vec3(0.0),iB.x*w); p+=w*(iB.y>0.0?vec3(0.0,0.0,iB.y):-iB.y*RD); return; }
    if (aSeg>2.5){
      vec3 o=aPiv.xyz; float sw=iB.w*aPiv.w, L=iB.z, below=clamp((o.y-p.y)/LEGL,0.0,1.0);
      vec3 q=rotX(p,o,-sw*SWING), m=rotX(n,vec3(0.0),-sw*SWING);
      q.y+=max(0.0,sw)*LIFT*below; q.z+=max(0.0,sw)*LIFT*0.4*below*below;
      if (L<1.0){ vec3 t=o+(q-o)*vec3(1.0,0.12,0.5); q=mix(t,q,L); }
      else { float a=(L-1.0)*1.7; q=rotX(q,o,a); m=rotX(m,vec3(0.0),a); }
      p=q; n=m; return; }
    if (aSeg<0.5) return;
    float s=sign(p.x);
    vec3 sh=vec3(s*SX,SY,SZ), q=p-sh, m=n;
    if (aSeg>1.5){
      vec3 w=vec3(s*(WX-SX),0.0,0.0), r=q-w; float k=tan(iA.z);
      r.z-=abs(r.x)*k; m.x+=k*s*m.z;
      r.xy=r2(r.xy,s*iA.y); m.xy=r2(m.xy,s*iA.y);
      q=w+r;
    }
    q.xy=r2(q.xy,s*iA.x); m.xy=r2(m.xy,s*iA.x);
    vec3 spread=sh+q;
    // folded: the wing lies back along the flank, its upper side out and its leading edge uppermost
    float u=abs(p.x)-SX, c=p.z-SZ, t=p.y-SY;
    vec3 sF=normalize(vec3(-s*${f(S.SFI??0.1)},${f(-(S.SFD??0.06))},-1.0)), cF=normalize(vec3(s*${f(S.CX??0.8)},${f(S.CY??-0.6)},0.0)), nF=normalize(vec3(-s*${f(S.CY??-0.6)},${f(S.CX??0.8)},0.0));
    vec3 folded=vec3(s*FO.x,FO.y,FO.z)+sF*(u*KU)+cF*(c*KC)+nF*(t*0.6+abs(c)*0.04)-vec3(s*u*TUCK,0.0,0.0);
    vec3 nFold=sF*(n.x*s)+nF*n.y+cF*n.z;
    p=mix(spread,folded,fold);
    n=normalize(mix(normalize(m),nFold,fold));
  }`;
}
function makeBird(scene,name,G,S,max){
  const k=makeKind({geo:G,deform:birdGLSL(S),max,name});
  k.S=S; scene.add(k.mesh);
  return k;
}

/* ---------------- colours ---------------- */
const c=hex;
const mixc=(a,b,t)=>a.clone().lerp(b,t);
const jit=(col,k,seed)=>col.clone().multiplyScalar(1+k*(((Math.sin(seed*91.7)*43758.5)%1+1)%1-0.5));

/* ================= the feral pigeon ================= */
// Rock dove of the towns: about 32 cm long and 66 cm across the wings; blue-grey, the neck glossed green and purple,
// two black bars across the inner wing (or the wing chequered dark), dark primaries, a black band at the end of the
// tail, a white cere over a dark bill, an orange eye and short red legs.
function buildPigeon(chequer){
  const G=new Geo();
  const BODY=c('#8d95a1'), BELLY=c('#99a0ab'), HEAD=c('#727a88'), RUMP=c('#c3c8cf'), GREEN=c('#4f8a6e'), PURPLE=c('#7d5c8e'),
    WING=c('#aab2bd'), BAR=c('#22242a'), PRIM=c('#4c515b'), PRIM2=c('#6a707b'), UNDER=c('#d9dde2'), TAILC=c('#7f8794'), BAND=c('#26272c'),
    BILL=c('#2e2a2b'), CERE=c('#f1efe8'), EYE=c('#e2752b'), PUP=c('#151313'), LEG=c('#c84a55'), CHQ=c('#5a5e68');
  G.part(0);
  G.loft([[-0.105,0.022,0.015,0.016],[-0.075,0.04,0.036,0.006],[-0.035,0.053,0.05,-0.002],[0.01,0.058,0.056,-0.004],[0.05,0.054,0.054,0.004],[0.08,0.044,0.046,0.016],[0.098,0.034,0.036,0.03]],10,
    (z,ny,nx)=>{ if (z<-0.06&&ny>0.4) return chequer?BODY:RUMP; if (z>0.06&&ny>-0.55) return mixc(mixc(GREEN,PURPLE,clamp(-ny*0.9+0.4,0,1)),BODY,0.35); return ny<-0.3?BELLY:BODY; },[0,0.016,-0.1090],[0,0.03,0.1010]);
  // the neck and head, rising from the breast
  G.part(4,[0,0.03,0.085]);
  tube(G,[[0,0.022,0.085,0.036,0.038],[0,0.048,0.106,0.029,0.031],[0,0.07,0.121,0.024,0.025],[0,0.085,0.133,0.021,0.022],[0,0.093,0.147,0.02,0.021],[0,0.092,0.161,0.017,0.017],[0,0.087,0.172,0.0105,0.01]],10,
    (i,ny,nx)=>{ if (i<2.5){ const g=Math.abs(nx)>0.35||ny>0.3; return g?mixc(GREEN,PURPLE,clamp(i/2.5*0.3+(ny<0?0.6:0),0,1)):PURPLE; } return HEAD; },null,true);
  tube(G,[[0,0.0855,0.171,0.0062,0.006],[0,0.083,0.182,0.0042,0.004],[0,0.0805,0.192,0.0028,0.0026]],6,()=>BILL,[0,0.078,0.198]);
  G.ellipsoid([0,0.0895,0.179],[0.0055,0.0035,0.0075],CERE,3,6);
  for (const s of [-1,1]){ G.ellipsoid([s*0.0135,0.0955,0.158],[0.0035,0.0055,0.0055],EYE,3,6); G.ellipsoid([s*0.0163,0.0958,0.1585],[0.0012,0.0028,0.0028],PUP,2,5); }
  // wings: [x, leading z, trailing z, height]
  const ST=[[0.03,0.055,-0.045,0.012],[0.09,0.06,-0.065,0.012],[0.165,0.05,-0.075,0.01],[0.24,0.03,-0.08,0.006],[0.3,0.0,-0.07,0.004],[0.335,-0.04,-0.06,0.002]];
  wings(G,ST,0.165,0.035,[0,0.2,0.4,0.52,0.62,0.74,0.84,1],(u,f,top,s,i,j)=>{
    if (!top) return u>0.6?mixc(UNDER,PRIM2,0.4):UNDER;
    if (u>0.55) return f<0.2&&u<0.75?WING:(u>0.85?PRIM:PRIM2);
    if (i>=1&&i<=2&&(j===3||j===5)) return BAR;
    if (chequer&&f<0.72&&u<0.5&&((i*3+j)%3===1)) return CHQ;
    return f>0.84?PRIM2:WING; });
  G.part(5,[0,0.012,-0.085]);
  tail(G,[[-0.085,0.026,0.014],[-0.14,0.04,0.006],[-0.18,0.047,0.0],[-0.21,0.048,-0.004]],0.0,(v,xf,top)=>v>0.8?BAND:(top?TAILC:mixc(TAILC,BAND,0.3)));
  for (const s of [-1,1]){ const hx=s*0.016;
    leg(G,s,[hx,-0.035,0.005],[[hx,-0.05,0.01],[hx*1.05,-0.072,0.004],[hx*1.1,-0.089,0.006]],[0.0055,0.0045,0.004],LEG,
      [[s*0.012,-0.002,0.026],[0,-0.002,0.032],[-s*0.006,-0.002,0.026],[0,-0.001,-0.015]],0.0022,LEG); }
  neckPath(G,[[0.022,0.085],[0.048,0.106],[0.07,0.121],[0.085,0.133]]);
  return G;
}
const PIGEON_S={SX:0.03,Y0:0.035,SZ:0.03,WX:0.165,KU:0.6,KC:0.45,TUCK:0.02,FO:[0.036,0.04,0.04],TF:1.2,TL:0.12,SWING:0.55,LIFT:0.018,LEGL:0.055,LEGH:0.091};

/* ================= the Italian sparrow ================= */
// About 15 cm long and 24 cm across. The cock has a chestnut crown and nape, white cheeks, a black bib, a brown back
// streaked black, a white wing bar and grey-white underparts; the hen is buff-brown with a pale stripe over the eye.
function buildSparrow(male){
  const G=new Geo();
  const BACK=c('#8a6640'), STREAK=c('#3a2a1c'), BUFF=c('#b49a74'), UNDER=male?c('#cfcbc3'):c('#d2c6ae'), CROWN=male?c('#8e4524'):c('#8a7558'),
    CHEEK=male?c('#ecebe4'):c('#c7b796'), BIB=c('#1d1b1a'), BILL=male?c('#26221f'):c('#b6a07a'), EYE=c('#151212'),
    WING=c('#7e5c38'), COV=c('#9a4f2c'), BAR=c('#efe9dc'), PRIM=c('#4a3a2a'), LEG=c('#b9927a'), SUPER=c('#d9caa8');
  G.part(0);
  G.loft([[-0.04,0.012,0.01,0.008],[-0.025,0.02,0.019,0.003],[0,0.025,0.025,0],[0.022,0.025,0.025,0.002],[0.038,0.02,0.02,0.008],[0.046,0.016,0.016,0.013]],9,
    (z,ny,nx,i,k)=>{ if (ny>0.35) return (k&1)&&z<0.03?STREAK.clone().lerp(BACK,0.35):BACK; if (male&&z>0.025&&ny<0&&Math.abs(nx)<0.75) return BIB; return ny>-0.2&&Math.abs(nx)>0.6?BUFF:UNDER; },[0,0.008,-0.0440],[0,0.013,0.0490]);
  G.part(4,[0,0.012,0.04]);
  tube(G,[[0,0.006,0.03,0.018,0.018],[0,0.008,0.042,0.019,0.019],[0,0.016,0.053,0.019,0.019],[0,0.02,0.064,0.017,0.017],[0,0.019,0.073,0.012,0.012],[0,0.016,0.078,0.007,0.0065]],9,
    (i,ny,nx)=>{ if (ny>0.55) return CROWN; if (male&&ny<-0.2&&i<3&&Math.abs(nx)<0.8) return BIB;
      if (Math.abs(nx)>0.55&&ny<0.55&&ny>-0.5) return i>3.6?CROWN:(!male&&ny>0.2&&i>2?SUPER:CHEEK); return male?UNDER:BUFF; },null,true);
  tube(G,[[0,0.015,0.0775,0.0055,0.0055],[0,0.0135,0.084,0.0035,0.0038]],6,()=>BILL,[0,0.0125,0.0885]);
  for (const s of [-1,1]){ G.ellipsoid([s*0.0118,0.0215,0.067],[0.002,0.003,0.003],EYE,3,5);
    if (male) G.box(s*0.0095,0.0185,0.074,0.004,0.004,0.012,c('#1d1b1a')); }
  const ST=[[0.018,0.03,-0.03,0.006],[0.045,0.032,-0.038,0.006],[0.07,0.026,-0.042,0.005],[0.1,0.01,-0.04,0.003],[0.12,-0.012,-0.032,0.0015]];
  wings(G,ST,0.07,0.015,[0,0.22,0.42,0.52,0.7,1],(u,f,top,s,i,j)=>{
    if (!top) return c('#c9c0b0');
    if (u<0.55&&j===2) return BAR;
    if (u<0.55&&j<2) return male?COV:WING;
    if (u>0.65) return PRIM;
    return (j&1)?STREAK.clone().lerp(WING,0.55):WING; });
  G.part(5,[0,0.008,-0.035]);
  tail(G,[[-0.033,0.008,0.008],[-0.058,0.011,0.005],[-0.078,0.0125,0.002]],0.004,(v,xf,top)=>top?c('#5e4630'):c('#8c7a62'),0.0012);
  for (const s of [-1,1]){ const hx=s*0.008;
    leg(G,s,[hx,-0.012,0.004],[[hx,-0.02,0.006],[hx,-0.03,0.0]],[0.0022,0.0018],LEG,[[s*0.005,-0.001,0.011],[0,-0.001,0.013],[0,-0.001,-0.007]],0.001,LEG); }
  neckPath(G,[[0.006,0.03],[0.008,0.042],[0.016,0.053]]);
  return G;
}
const SPARROW_S={SX:0.018,Y0:0.015,SZ:0.005,WX:0.07,KU:0.6,KC:0.45,TUCK:0.01,FO:[0.016,0.017,0.014],TF:0.9,TL:0.05,SWING:0.4,LIFT:0.006,LEGL:0.02,LEGH:0.0315};

/* ================= the swift ================= */
// Common and pallid swifts: 17 cm long and 42 cm across long narrow wings swept back like a sickle, a short forked
// tail, dull dark brown with a pale throat; they never come to the ground.
function buildSwift(pallid){
  const G=new Geo();
  const D=pallid?c('#5b4c40'):c('#2e2723'), D2=pallid?c('#6a5a4c'):c('#3a322c'), THROAT=pallid?c('#cfc4b4'):c('#bdb5ab'), EYE=c('#0e0c0b');
  G.part(0);
  G.loft([[-0.055,0.008,0.007,0.002],[-0.03,0.015,0.014,0.0],[0,0.019,0.017,0],[0.03,0.019,0.017,0.001],[0.05,0.017,0.015,0.003]],8,(z,ny)=>ny>0?D:D2,[0,0.002,-0.0590],[0,0.003,0.0530]);
  G.part(4,[0,0.002,0.05]);
  tube(G,[[0,0.003,0.05,0.017,0.015],[0,0.004,0.062,0.016,0.014],[0,0.003,0.072,0.012,0.011],[0,0.0015,0.078,0.0065,0.006]],8,
    (i,ny,nx)=>ny<-0.3&&i>0.4&&Math.abs(nx)<0.8?THROAT:D,[0,0.0,0.082],true);
  for (const s of [-1,1]) G.ellipsoid([s*0.012,0.007,0.069],[0.0022,0.0028,0.0032],EYE,3,5);
  // the arm is short; the long hand makes the sickle
  const ST=[[0.015,0.022,-0.02,0.004],[0.045,0.026,-0.026,0.004],[0.09,0.012,-0.028,0.003],[0.14,-0.016,-0.04,0.002],[0.18,-0.052,-0.062,0.0012],[0.205,-0.085,-0.09,0.0005]];
  wings(G,ST,0.045,0.006,[0,0.35,0.7,1],(u,f,top)=>top?(f>0.6&&u<0.5?D2:D):D2.clone().multiplyScalar(1.15));
  G.part(5,[0,0.0,-0.05]);
  tail(G,[[-0.05,0.009,0.001],[-0.075,0.016,0.0],[-0.095,0.022,-0.001]],0.018,()=>D,0.001);
  neckPath(G,[[0.003,0.045],[0.004,0.062]]);
  return G;
}
const SWIFT_S={SX:0.015,Y0:0.006,SZ:0.0,WX:0.045,KU:0.5,KC:0.5,TUCK:0.02,FO:[0.016,0.01,0.0],TF:1.6,TL:0.04,SWING:0,LIFT:0,LEGL:0.01,LEGH:0};

/* ================= the barn swallow ================= */
// 17–19 cm with the streamers, 33 cm across; glossy steel-blue above, a dark red forehead and throat, a blue band
// across the breast, cream below, and a deeply forked tail with long outer streamers and a row of white spots.
function buildSwallow(){
  const G=new Geo();
  const BLUE=c('#1f2d5c'), BLUE2=c('#172146'), RED=c('#9c3b26'), CREAM=c('#efe0c8'), EYE=c('#0e0c0b'), BLACK=c('#141414'), WHITE=c('#f4f2ea'), LEG=c('#3a302b');
  G.part(0);
  G.loft([[-0.045,0.008,0.007,0.004],[-0.025,0.014,0.013,0.001],[0,0.017,0.016,0],[0.025,0.017,0.016,0.001],[0.042,0.015,0.014,0.004]],8,
    (z,ny,nx)=>{ if (ny>0.1) return BLUE; if (z>0.028&&Math.abs(nx)<0.9) return BLUE2; return ny>-0.1&&Math.abs(nx)>0.7?mixc(CREAM,BLUE,0.25):CREAM; },[0,0.004,-0.0490],[0,0.004,0.0450]);
  G.part(4,[0,0.004,0.042]);
  tube(G,[[0,0.004,0.042,0.015,0.014],[0,0.006,0.053,0.0145,0.014],[0,0.006,0.063,0.012,0.0115],[0,0.004,0.07,0.0065,0.006]],8,
    (i,ny,nx)=>{ if (ny<-0.2&&Math.abs(nx)<0.85) return i<0.6?BLUE2:RED; if (i>1.6&&ny>-0.2&&Math.abs(nx)<0.6) return RED; return BLUE; },[0,0.0025,0.0755],true);
  for (const s of [-1,1]) G.ellipsoid([s*0.0108,0.0095,0.0605],[0.002,0.0025,0.003],EYE,3,5);
  const ST=[[0.015,0.022,-0.024,0.004],[0.05,0.026,-0.03,0.004],[0.085,0.016,-0.033,0.003],[0.125,-0.008,-0.04,0.002],[0.152,-0.035,-0.052,0.001],[0.165,-0.058,-0.066,0.0005]];
  wings(G,ST,0.05,0.007,[0,0.35,0.7,1],(u,f,top)=>top?(u>0.4?BLACK.clone().lerp(BLUE,0.3):BLUE):c('#d9ccb6').lerp(BLACK,u>0.4?0.55:0.05));
  G.part(5,[0,0.002,-0.044]);
  tail(G,[[-0.044,0.008,0.002],[-0.065,0.016,0.0],[-0.08,0.02,-0.001]],0.022,(v,xf,top)=>top?(v>0.5&&xf>0.2&&xf<0.75?WHITE:BLUE2):(v>0.5&&xf>0.2&&xf<0.75?WHITE:c('#2a2a32')),0.001);
  // the streamers: the outermost tail feathers, long and thin
  for (const s of [-1,1]) G.poly([[s*0.017,0.0,-0.078],[s*0.021,-0.001,-0.08],[s*0.029,-0.0015,-0.135],[s*0.027,-0.0015,-0.135]],BLUE2);
  for (const s of [-1,1]){ const hx=s*0.006; leg(G,s,[hx,-0.01,0.008],[[hx,-0.014,0.01],[hx,-0.019,0.008]],[0.0015,0.0012],LEG,[[s*0.003,0,0.007],[0,0,0.008],[0,0,-0.005]],0.0008,LEG); }
  neckPath(G,[[0.004,0.04],[0.006,0.055]]);
  return G;
}
const SWALLOW_S={SX:0.015,Y0:0.007,SZ:0.0,WX:0.05,KU:0.62,KC:0.5,TUCK:0.03,FO:[0.015,0.011,0.004],TF:1.0,TL:0.04,SWING:0,LIFT:0,LEGL:0.01,LEGH:0.0195};

/* ================= the little egret ================= */
// About 60 cm long and 95 cm across, wholly white, with a black dagger bill, grey-blue skin before the eye, two long
// plumes on the nape in summer, a long neck carried in an S, long black legs and yellow feet.
function buildEgret(){
  const G=new Geo();
  const W=c('#f6f6f1'), W2=c('#e7e7e1'), BILL=c('#1c1c1f'), LORE=c('#8a9bb0'), EYE=c('#e8cf3a'), LEGC=c('#1c1c1e'), FOOT=c('#e2c637');
  G.part(0);
  G.loft([[-0.15,0.02,0.016,0.03],[-0.11,0.045,0.04,0.015],[-0.05,0.062,0.058,0.0],[0.02,0.064,0.062,0.0],[0.08,0.052,0.054,0.012],[0.13,0.034,0.04,0.035]],10,(z,ny)=>ny<-0.3?W2:W,[0,0.03,-0.1540],[0,0.035,0.1330]);
  G.part(4,[0,0.04,0.12]);
  const NECK=[[0,0.035,0.12,0.032,0.034],[0,0.08,0.165,0.022,0.024],[0,0.13,0.17,0.017,0.018],[0,0.175,0.15,0.016,0.016],[0,0.215,0.145,0.016,0.016],[0,0.25,0.165,0.016,0.016],[0,0.268,0.19,0.018,0.018],[0,0.274,0.212,0.018,0.018],[0,0.272,0.232,0.013,0.013],[0,0.268,0.243,0.008,0.008]];
  tube(G,NECK,9,(i,ny,nx)=>i>7.2&&Math.abs(nx)>0.4&&ny>-0.5?LORE:(ny<0?W2:W),null,true);
  tube(G,[[0,0.268,0.242,0.0065,0.0075],[0,0.265,0.27,0.0045,0.005],[0,0.262,0.3,0.0028,0.003],[0,0.259,0.322,0.0012,0.0014]],6,()=>BILL,[0,0.257,0.33]);
  for (const s of [-1,1]){ G.ellipsoid([s*0.0128,0.278,0.231],[0.003,0.0045,0.0045],EYE,3,6); G.ellipsoid([s*0.0148,0.2782,0.2315],[0.0011,0.0022,0.0022],c('#111'),2,5); }
  // the nape plumes
  for (const s of [-0.004,0.004]) G.poly([[s,0.285,0.205],[s,0.281,0.2],[s+0.002,0.262,0.1],[s+0.002,0.265,0.098]],W);
  const ST=[[0.04,0.1,-0.11,0.018],[0.15,0.11,-0.15,0.018],[0.28,0.095,-0.16,0.014],[0.38,0.06,-0.15,0.008],[0.45,0.015,-0.12,0.004],[0.48,-0.03,-0.08,0.002]];
  wings(G,ST,0.28,0.04,[0,0.25,0.5,0.75,1],(u,f,top)=>top?(f>0.75?W2:W):W2);
  G.part(5,[0,0.025,-0.13]);
  tail(G,[[-0.13,0.04,0.028],[-0.18,0.05,0.02],[-0.215,0.045,0.015]],0.0,()=>W,0.003);
  for (const s of [-1,1]){ const hx=s*0.028;
    leg(G,s,[hx,-0.035,0.0],[[hx,-0.05,0.01],[hx,-0.11,0.02],[hx*1.05,-0.175,0.012],[hx*1.1,-0.3,0.004]],[0.008,0.0055,0.005,0.004],LEGC,
      [[s*0.025,-0.002,0.05],[0,-0.002,0.06],[-s*0.016,-0.002,0.048],[0,-0.001,-0.03]],0.0028,FOOT);
    G.part(3,[hx,-0.035,0.0],s); G.ellipsoid([hx*1.1,-0.293,0.004],[0.006,0.007,0.006],FOOT,3,5); }
  neckPath(G,NECK.slice(0,7).map(q=>[q[1],q[2]]));
  return G;
}
const EGRET_S={SX:0.04,Y0:0.04,SZ:0.0,WX:0.28,KU:0.52,KC:0.3,TUCK:0.02,FO:[0.048,0.03,0.03],RD:[-0.95,-0.3],TF:0.6,TL:0.08,SWING:0.38,LIFT:0.045,LEGL:0.27,LEGH:0.304};

/* ================= the shag ================= */
// European shag: 72 cm long and a metre across, black with an oily green gloss, a thin hooked bill with a yellow
// gape, a green eye and a short crest in spring; the legs are set far back, with broad black webbed feet. It stands
// upright and holds its wings out to dry, swims low, and dives from the surface to chase fish along the bottom.
function buildShag(){
  const G=new Geo();
  const BLK=c('#1b2321'), GLOSS=c('#26382f'), EDGE=c('#151c1a'), BILL=c('#2a2622'), GAPE=c('#e7c13a'), EYE=c('#3fa25a'), FEET=c('#121212');
  G.part(0);
  G.loft([[-0.17,0.02,0.015,0.02],[-0.13,0.045,0.04,0.01],[-0.06,0.065,0.058,0.0],[0.02,0.068,0.06,0.0],[0.09,0.055,0.052,0.01],[0.135,0.035,0.036,0.03]],10,(z,ny,nx,i,k)=>ny>0.2?(k&1?GLOSS:BLK):BLK,[0,0.02,-0.1740],[0,0.03,0.1380]);
  G.part(4,[0,0.03,0.12]);
  tube(G,[[0,0.025,0.13,0.034,0.036],[0,0.07,0.165,0.025,0.026],[0,0.12,0.19,0.021,0.021],[0,0.165,0.21,0.02,0.02],[0,0.2,0.228,0.022,0.022],[0,0.215,0.25,0.022,0.022],[0,0.218,0.272,0.018,0.018],[0,0.214,0.288,0.011,0.011]],9,
    (i,ny)=>ny>0.3?GLOSS:BLK,null,true);
  G.part(4,[0,0.03,0.12]); G.poly([[0,0.236,0.27],[0.002,0.255,0.262],[0,0.24,0.25]],BLK);   // the crest
  tube(G,[[0,0.213,0.286,0.0075,0.008],[0,0.21,0.31,0.0048,0.0052],[0,0.207,0.335,0.0036,0.004],[0,0.205,0.352,0.003,0.0035],[0,0.2,0.36,0.002,0.0025]],6,(i,ny,nx)=>i<0.6&&Math.abs(nx)>0.6&&ny<0.3?GAPE:BILL,[0,0.194,0.362]);
  for (const s of [-1,1]){ G.ellipsoid([s*0.0135,0.222,0.278],[0.003,0.0042,0.0042],EYE,3,6); G.ellipsoid([s*0.0158,0.2222,0.2785],[0.001,0.002,0.002],c('#050505'),2,5); }
  const ST=[[0.05,0.09,-0.1,0.016],[0.17,0.095,-0.13,0.016],[0.27,0.08,-0.13,0.012],[0.38,0.045,-0.11,0.006],[0.46,0.0,-0.075,0.003],[0.5,-0.04,-0.05,0.0015]];
  wings(G,ST,0.27,0.035,[0,0.2,0.4,0.55,0.7,0.85,1],(u,f,top,s,i,j)=>{ if (!top) return c('#232826'); if (u<0.55&&(j===2||j===4)) return EDGE; if (u<0.55&&f<0.7) return c('#2e3d34'); return BLK; });
  G.part(5,[0,0.02,-0.16]);
  tail(G,[[-0.16,0.03,0.02],[-0.24,0.042,0.01],[-0.3,0.04,0.0]],0.0,()=>c('#161b1a'),0.003);
  for (const s of [-1,1]){ const hx=s*0.035;
    leg(G,s,[hx,-0.03,-0.08],[[hx,-0.045,-0.075],[hx*1.1,-0.09,-0.07],[hx*1.15,-0.125,-0.07]],[0.008,0.006,0.005],FEET,[[s*0.03,-0.002,0.05],[s*0.01,-0.002,0.065],[-s*0.012,-0.002,0.06],[-s*0.03,-0.002,0.045]],0.003,FEET);
    // the web between the toes
    G.part(3,[hx,-0.03,-0.08],s); const f=[hx*1.15,-0.127,-0.07];
    G.poly([f,[f[0]+s*0.03,f[1]-0.001,f[2]+0.05],[f[0]+s*0.01,f[1]-0.001,f[2]+0.066],[f[0]-s*0.012,f[1]-0.001,f[2]+0.06],[f[0]-s*0.03,f[1]-0.001,f[2]+0.045]],FEET); }
  neckPath(G,[[0.025,0.13],[0.07,0.165],[0.12,0.19],[0.165,0.21],[0.2,0.228],[0.215,0.25]]);
  return G;
}
const SHAG_S={SX:0.05,Y0:0.035,SZ:0.0,WX:0.27,KU:0.55,KC:0.3,TUCK:0.045,FO:[0.045,0.026,0.03],TF:0.5,TL:0.1,SWING:0.5,LIFT:0.03,LEGL:0.1,LEGH:0.128};

/* ================= motion helpers ================= */
const _f=new THREE.Vector3(), _u=new THREE.Vector3(), _u0=new THREE.Vector3(), _x=new THREE.Vector3(), _p=new THREE.Vector3(), _m=new THREE.Matrix4(), _q=new THREE.Quaternion();
const dirv=(yaw,pitch,out)=>out.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
function upv(fwd,bank,out){ _u0.set(0,1,0).addScaledVector(fwd,-fwd.y); if (_u0.lengthSq()<1e-8) _u0.set(0,0,-1); _u0.normalize(); _x.crossVectors(_u0,fwd).normalize();
  return out.copy(_u0).multiplyScalar(Math.cos(bank)).addScaledVector(_x,Math.sin(bank)); }
// fly towards a point: the heading turns at most turn rad/s, the bird banks into the turn as a coordinated turn needs
function flyTo(b,tx,ty,tz,spd,turn,dt,climb=0.7){
  const dx=tx-b.p.x, dy=ty-b.p.y, dz=tz-b.p.z;
  const want=Math.atan2(dx,dz), dy0=wrap(want-b.yaw), rate=clamp(dy0*3,-turn,turn);
  b.yaw=wrap(b.yaw+rate*dt);
  const wp=clamp(Math.atan2(dy,Math.hypot(dx,dz)),-climb,climb); b.pitch+=(wp-b.pitch)*ease(3,dt);
  b.spd+=(spd-b.spd)*ease(2,dt);
  const bt=clamp(Math.atan(rate*b.spd/9.8),-1.25,1.25); b.bank+=(bt-b.bank)*ease(6,dt);
  dirv(b.yaw,b.pitch,_f); b.p.addScaledVector(_f,b.spd*dt);
  return Math.hypot(dx,dy,dz);
}
// a wingbeat: phase advanced at freq Hz, amplitude amp about bias; the hand flexes back on the upstroke
function flap(b,dt,freq,amp,bias=0.1,flex=0.5){
  b.fp+=dt*freq*TAU; const s=Math.sin(b.fp), up=Math.max(0,Math.cos(b.fp));
  b.A[0]=bias+amp*s; b.A[1]=-flex*amp*up-0.15*amp*s; b.A[2]=flex*0.9*up; b.A[3]=0;
}
function glidePose(b,sweep=0.15,dihedral=0.06){ b.A[0]+=(dihedral-b.A[0])*0.15; b.A[1]+=(-0.05-b.A[1])*0.15; b.A[2]+=(sweep-b.A[2])*0.15; b.A[3]=0; }
function folded(b,k=1){ b.A[0]+=(0-b.A[0])*k; b.A[1]+=(0-b.A[1])*k; b.A[2]+=(0-b.A[2])*k; b.A[3]+=(1-b.A[3])*k; }
// the modes whose timer counts the time spent in them; in every other mode it counts down to the next change
const UP=new Set(['takeoff','flare','fly','return','hop','dive','climb']);
const hDist=(a,x,z)=>Math.hypot(a.x-x,a.z-z);

/* ================= the module ================= */
export function create(place,opts={}){
  const scene=place.parent||place.scene;
  const want=k=>!opts.only||opts.only.includes(k);
  const SPECIES={}, REG=[];
  // a species: its meshes (plumage variants), its birds, and how a bird is placed
  function species(key,label,variants,S,n,opts={}){
    const sp={key,label,S,on:true,birds:[],kinds:variants.map(v=>makeBird(scene,key,v.geo,S,v.max)),scale:opts.scale||1,views:opts.views||[],followDist:opts.followDist||0.6};
    const used=sp.kinds.map(()=>0);
    for (let i=0;i<n;i++){ const vi=opts.variantOf?opts.variantOf(i):0; const b={i,vi,slot:used[vi]++,p:new THREE.Vector3(),yaw:R()*TAU,pitch:0,bank:0,spd:0,fp:R()*TAU,
      A:[0,0,0,1],B:[0,0,1,0],mode:'',t:0,tone:1,sc:sp.scale*(opts.size?opts.size():1),hide:false}; sp.birds.push(b); }
    sp.kinds.forEach((k,vi)=>{ k.count=used[vi]; });
    if (opts.tone){ const col=new THREE.Color(); for (const b of sp.birds){ b.tone=opts.tone(b); col.copy(b.tone); sp.kinds[b.vi].mesh.setColorAt(b.slot,col); }
      for (const k of sp.kinds) if (k.mesh.instanceColor) k.mesh.instanceColor.needsUpdate=true; }
    SPECIES[key]=sp; return sp;
  }
  // write a bird to its mesh: standing birds are placed by their feet (b.foot set), flying ones by their body
  function draw(sp,b){
    const k=sp.kinds[b.vi];
    if (b.hide||!sp.on){ k.hide(b.slot); return; }
    dirv(b.yaw,b.pitch,_f); upv(_f,b.bank,_u);
    if (b.foot){ // the point between the feet is put on b.foot
      _m.makeBasis(_x.crossVectors(_u,_f).normalize(),_u,_f); _p.set(0,-sp.S.LEGH,0).applyMatrix4(_m).multiplyScalar(b.sc);
      b.p.copy(b.foot).sub(_p); }
    k.set(b.slot,b.p,_f,_u,b.sc,b.A,b.B);
  }
  const night=ctx=>ctx.daylight<0.3;

  // the testbench's square, eaves and ridge, for the species that are still only there
  const SQ=place.square, EAV=place.eaves, RID=place.ridge;
  const perchSlots=[]; if (EAV&&RID){ for (let x=EAV.x0+0.4;x<EAV.x1-0.4;x+=0.42) perchSlots.push({x,y:EAV.y,z:EAV.z,yaw:0,taken:null}); for (let x=RID.x0+0.4;x<RID.x1-0.4;x+=0.38) perchSlots.push({x,y:RID.y,z:RID.z,yaw:0,taken:null}); }

  /* ---------- pigeons ---------- */
  if (want('pigeons')){
    const pigeons=species('pigeons','Pigeons',[{geo:buildPigeon(false),max:16},{geo:buildPigeon(true),max:16}],PIGEON_S,14,{
    variantOf:i=>i%3===1?1:0, size:()=>rr(0.94,1.06),
    tone:b=>new THREE.Color(1,1,1).multiplyScalar(b.i===4?0.55:b.i===9?0.62:b.i===6?1.28:b.i===11?1.18:rr(0.92,1.06)).multiply(new THREE.Color(1,b.i===11?0.93:1,b.i===11?0.86:1)),
    views:[{label:'Pigeons on the square',cam:[-4.8,2.8,-1.0],target:[-8.6,2.1,-4.4]},{label:'Pigeons on the roof',cam:[-4.2,7.9,-5.6],target:[-6.2,8.6,-9.4]}],followDist:0.9});
  // where pigeons feed: the west half of the square, clear of the house's bench and pots
  const PZ={x0:-12.5,x1:-5.6,z0:-8.3,z1:0.5};
  const freeSlot=(b,near)=>{ let best=null, bd=1e9; for (const s of perchSlots){ if (s.taken&&s.taken!==b) continue; const d=Math.abs(s.x-near.x)+R()*3; if (d<bd){ bd=d; best=s; } } return best; };
  pigeons.flushX=-2; pigeons.flushZ=-3;
  for (const b of pigeons.birds){ b.foot=new THREE.Vector3(rr(PZ.x0,PZ.x1),SQ.y,rr(PZ.z0,PZ.z1)); b.mode='walk'; b.t=rr(1,4); b.tgt=b.foot.clone(); b.male=R()<0.45; b.step=R(); b.dispT=0; }
  for (const b of pigeons.birds.slice(0,3)){ const sl=perchSlots[8+b.i*3]; sl.taken=b; b.dest=sl; b.foot=new THREE.Vector3(sl.x,sl.y,sl.z); b.mode='perch'; b.t=rr(25,60); b.yaw=rr(-0.4,0.4); }
  function pigeonStartFly(b,dest){ b.mode='takeoff'; b.t=0; if (b.foot){ b.p.copy(b.foot).y+=PIGEON_S.LEGH*b.sc; } b.foot=null; b.spd=1.5; b.pitch=0.9; b.dest=dest; b.circ=rr(5,14); b.yaw=Math.atan2(b.p.x-pigeons.flushX,b.p.z-pigeons.flushZ)+rr(-0.6,0.6); b.cA=Math.atan2(b.p.z-(-3),b.p.x-(-7)); }
  function updatePigeons(dt,ctx){
    const pl=ctx.player;
    for (const b of pigeons.birds){
      b.t+=UP.has(b.mode)?dt:-dt;
      const pd=b.foot?hDist(pl,b.foot.x,b.foot.z):99;
      // flushed by the player, or by the others going up
      if ((b.mode==='walk'||b.mode==='peck'||b.mode==='display') && Math.abs(pl.y-SQ.y)<1.5 && (pd<3||(pigeons.alarm>0&&pd<7&&R()<dt*5))){ if (pd<3){ pigeons.flushX=pl.x; pigeons.flushZ=pl.z; } pigeons.alarm=1.2; pigeonStartFly(b,null); }
      if (b.mode==='walk'||b.mode==='peck'||b.mode==='display'){
        if (night(ctx)&&R()<dt*0.3){ pigeonStartFly(b,freeSlot(b,b.foot)); continue; }
        b.A=[0,0,0,1];
        if (b.mode==='walk'){
          const dx=b.tgt.x-b.foot.x, dz=b.tgt.z-b.foot.z, d=Math.hypot(dx,dz);
          if (d<0.05||b.t<0){ if (R()<0.55){ b.mode='peck'; b.t=rr(1,3.5); b.pk=0; } else if (b.male&&R()<0.25){ b.mode='display'; b.t=rr(4,8); b.dA=R()<0.5?1:-1; }
            const a=R()*TAU, r=rr(0.3,1.6); b.tgt.set(clamp(b.foot.x+Math.cos(a)*r,PZ.x0,PZ.x1),SQ.y,clamp(b.foot.z+Math.sin(a)*r,PZ.z0,PZ.z1)); if (b.mode==='walk') b.t=rr(2,5); }
          else { const want=Math.atan2(dx,dz); b.yaw+=clamp(wrap(want-b.yaw),-4*dt,4*dt);
            const v=0.28; b.step+=dt*3.4; const ph=b.step%1;
            // the head is thrust forward fast at the start of each step and then held still in space as the body walks on under it
            b.B[1]=ph<0.22?lerp(-0.011,0.013,ph/0.22):lerp(0.013,-0.011,(ph-0.22)/0.78); b.B[0]=-0.05;
            b.B[3]=Math.sin(b.step*Math.PI); b.foot.x+=Math.sin(b.yaw)*v*dt; b.foot.z+=Math.cos(b.yaw)*v*dt; }
        } else if (b.mode==='peck'){
          b.pk+=dt*2.6; const ph=b.pk%1; const down=ph<0.35?Math.sin(ph/0.35*Math.PI):0;
          b.B[0]=1.05*down; b.B[1]=0.012*down; b.B[3]*=0.8;
          if (b.t<0){ b.mode='walk'; b.t=rr(1,4); }
        } else { // the cock's display: he turns about in circles, bowing and cooing with his neck swelled
          b.yaw+=b.dA*dt*1.6; b.step+=dt*2.4; const bow=Math.max(0,Math.sin(b.step*1.3)); b.B[0]=-0.35+0.95*bow; b.B[1]=-0.006+0.012*bow; b.B[3]=Math.sin(b.step*Math.PI)*0.5;
          b.A=[0,0,0,1];
          b.foot.x+=Math.sin(b.yaw)*0.08*dt; b.foot.z+=Math.cos(b.yaw)*0.08*dt;
          if (b.t<0){ b.mode='walk'; b.t=rr(1,3); }
        }
        b.B[2]=1; b.pitch=-0.12; b.bank=0; b.foot.y=SQ.y;
        // keep apart
        for (const o of pigeons.birds){ if (o===b||!o.foot) continue; const dx=b.foot.x-o.foot.x, dz=b.foot.z-o.foot.z, d=Math.hypot(dx,dz); if (d<0.2&&d>1e-4){ b.foot.x+=dx/d*(0.2-d)*0.5; b.foot.z+=dz/d*(0.2-d)*0.5; } }
      } else if (b.mode==='takeoff'){ // a steep clattering climb
        b.foot=null; flap(b,dt,8.5,0.95,0.25,0.55); b.B[2]=Math.max(0,1-b.t*3); b.B[0]=-0.2; b.B[1]=0; b.B[3]=0;
        b.pitch+=(0.7-b.pitch)*ease(3,dt); b.spd=Math.min(6,b.spd+dt*7); dirv(b.yaw,b.pitch,_f); b.p.addScaledVector(_f,b.spd*dt);
        if (b.t>0.9){ b.mode='circle'; b.t=b.circ; }
      } else if (b.mode==='circle'){ // a circuit over the square
        b.cA+=dt*0.62; const tx=-6+Math.cos(b.cA)*8, tz=-1+Math.sin(b.cA)*6.5, ty=SQ.y+7.5+1.2*Math.sin(b.cA*2+b.i);
        flyTo(b,tx,ty,tz,8,2.2,dt); b.B=[-0.15,0,0,0];
        if (Math.sin(b.fp*0.13+b.i)>0.3) glidePose(b,0.1,0.32); else flap(b,dt,6,0.7,0.2,0.4);
        if (b.t<0){ const down=!night(ctx)&&hDist(pl,(PZ.x0+PZ.x1)/2,(PZ.z0+PZ.z1)/2)>4.5&&R()<0.5;
          b.dest=down?null:(b.dest||freeSlot(b,b.p)); if (b.dest) b.dest.taken=b;
          b.land=down?new THREE.Vector3(rr(PZ.x0,PZ.x1),SQ.y,rr(PZ.z0,PZ.z1)):new THREE.Vector3(b.dest.x,b.dest.y,b.dest.z); b.mode='approach'; }
      } else if (b.mode==='approach'){ // glide in to a point above the landing, then drop on to it with wings forward and tail spread
        const L=b.land, ax=L.x, az=L.z+(b.dest?2.5:0), ay=L.y+0.9;
        const d=flyTo(b,ax+(L.x-ax)*0,ay,az,Math.max(2.5,Math.min(7,hDist(b.p,ax,az)*1.2)),2.6,dt,0.9);
        if (d>3) { if (Math.sin(b.fp*0.2)>0) glidePose(b,0.05,0.3); else flap(b,dt,6,0.6,0.25,0.4); } else flap(b,dt,7,0.8,0.35,0.6);
        b.B=[-0.25,0,clamp(1-d/3,0,1),0];
        if (d<0.5){ b.mode='flare'; b.t=0; b.from=b.p.clone(); }
      } else if (b.mode==='flare'){
        const k=smooth(b.t/0.55), L=b.land;
        b.p.lerpVectors(b.from,_p.set(L.x,L.y+PIGEON_S.LEGH*b.sc,L.z),k); b.pitch=lerp(0.5,-0.1,k); b.bank*=0.9;
        flap(b,dt,8,0.9*(1-k*0.6),0.6,0.2); b.A[2]=-0.35; b.B=[-0.3,0,1,0];
        if (b.dest) b.yaw+=wrap(0-b.yaw)*ease(3,dt);
        if (b.t>0.55){ b.foot=L.clone(); b.A=[0,0,0,1]; b.t=rr(1,3); b.mode=b.dest?'perch':'walk'; b.tgt=b.foot.clone(); }
      } else if (b.mode==='perch'){
        folded(b,ease(8,dt)); b.B[2]=1; b.B[3]=0; b.pitch=-0.05; b.B[0]=night(ctx)?0.25:-0.1+0.08*Math.sin(ctx.t*0.7+b.i); b.B[1]=night(ctx)?-0.012:0;
        if (b.t<0){ b.t=rr(15,45);
          if (!night(ctx)&&hDist(pl,(PZ.x0+PZ.x1)/2,(PZ.z0+PZ.z1)/2)>4.5&&R()<0.6){ if (b.dest) b.dest.taken=null; b.dest=null; b.mode='drop'; b.p.copy(b.foot).y+=PIGEON_S.LEGH*b.sc; b.foot=null; b.spd=2; b.pitch=-0.3;
            b.land=new THREE.Vector3(rr(PZ.x0,PZ.x1),SQ.y,rr(PZ.z0,PZ.z1)); b.yaw=Math.atan2(b.land.x-b.p.x,b.land.z-b.p.z); } }
      } else if (b.mode==='drop'){ // down from the roof in a glide
        flap(b,dt,5,0.5,0.3,0.4); b.B=[-0.2,0,0.5,0];
        const L=b.land, d=flyTo(b,L.x,L.y+0.9,L.z,5,3,dt,0.9); if (d<0.6){ b.mode='flare'; b.t=0; b.from=b.p.clone(); }
      }
      draw(pigeons,b);
    }
    pigeons.alarm=Math.max(0,(pigeons.alarm||0)-dt);
  }

  REG.push({sp:pigeons,upd:updatePigeons});
  }

  /* ---------- sparrows ---------- */
  if (want('sparrows')){
  const TP=place.treePerches;
  const sparrows=species('sparrows','Sparrows',[{geo:buildSparrow(true),max:12},{geo:buildSparrow(false),max:12}],SPARROW_S,12,{
    variantOf:i=>i%2, size:()=>rr(0.95,1.05),
    views:[{label:'Sparrows by the house',cam:[-10.6,2.4,-6.4],target:[-11.5,2.05,-8.4]},{label:'Sparrows under the olive',cam:[16.0,2.45,-9.2],target:[17.4,2.05,-11.4]}],followDist:0.45});
  // two feeding grounds: along the foot of the house's west end, and under the olive
  const SPZ=[{x0:-13.4,x1:-9.5,z0:-9.4,z1:-7.2,y:SQ.y},{x0:15.6,x1:19.4,z0:-12.8,z1:-10.2,y:place.LAND}];
  for (const b of sparrows.birds){ b.zone=SPZ[b.i<7?0:1]; b.foot=new THREE.Vector3(rr(b.zone.x0,b.zone.x1),b.zone.y,rr(b.zone.z0,b.zone.z1)); b.mode='forage'; b.t=rr(0.2,1); b.hop=0; }
  function sparrowFly(b,dest){ b.mode='fly'; b.p.copy(b.foot).y+=SPARROW_S.LEGH*b.sc; b.foot=null; b.spd=3; b.pitch=0.5; b.dest=dest; b.t=0; b.fl=0; }
  function updateSparrows(dt,ctx){
    const pl=ctx.player;
    for (const b of sparrows.birds){
      b.t+=UP.has(b.mode)?dt:-dt;
      if (b.mode==='forage'){
        const pd=hDist(pl,b.foot.x,b.foot.z);
        if ((pd<5&&Math.abs(pl.y-b.foot.y)<2)||(sparrows.alarm>0&&R()<dt*6&&pd<10)||(night(ctx)&&R()<dt*0.4)){ sparrows.alarm=0.8;
          const tp=pick(b.zone===SPZ[0]?perchSlots.slice(0,10):TP); sparrowFly(b,tp); continue; }
        b.A=[0,0,0,1]; b.B[2]=1; b.B[3]=0; b.bank=0;
        if (b.hop>0){ // a hop with both feet together
          b.hop-=dt; const k=1-b.hop/0.13; b.foot.x+=Math.sin(b.yaw)*0.6*dt; b.foot.z+=Math.cos(b.yaw)*0.6*dt; b.foot.y=b.zone.y+0.025*Math.sin(k*Math.PI); b.pitch=0.1; b.B[0]=-0.1; b.B[1]=0;
          if (b.hop<=0){ b.foot.y=b.zone.y; b.t=rr(0.15,0.6); } }
        else { b.pitch=0.25;
          if (b.t<0){ const r=R(); if (r<0.5){ b.hop=0.13; if (R()<0.5) b.yaw+=rr(-1.2,1.2); if (b.foot.x<b.zone.x0||b.foot.x>b.zone.x1||b.foot.z<b.zone.z0||b.foot.z>b.zone.z1) b.yaw=Math.atan2((b.zone.x0+b.zone.x1)/2-b.foot.x,(b.zone.z0+b.zone.z1)/2-b.foot.z); }
            else if (r<0.85){ b.pk=0.45; b.t=rr(0.4,1.2); } else { b.yaw+=rr(-1.5,1.5); b.t=rr(0.3,0.8); b.look=rr(-0.4,0.2); } }
          if (b.pk>0){ b.pk-=dt; const d=Math.sin(clamp(b.pk/0.45,0,1)*Math.PI); b.B[0]=0.45*d; b.B[1]=0.003*d; b.pitch=0.25-0.75*d; /* a sparrow tips its whole body forward to peck */ } else b.B[0]+=((b.look??-0.15)-b.B[0])*ease(10,dt);
        }
      } else if (b.mode==='fly'){ // short bursts of whirring wingbeats with the wings closed between, rising and dipping
        const D=b.dest, d=flyTo(b,D.x,D.y+0.1,D.z,6,5,dt,1.0);
        if (((b.t*2.5)%1)<0.6||d<1.5) flap(b,dt,17,0.85,0.2,0.6); else folded(b,ease(25,dt));
        b.B=[-0.1,0,0,0];
        if (d<0.35){ b.mode='perched'; b.foot=new THREE.Vector3(D.x,D.y,D.z); b.t=rr(night(ctx)?1e9:8,night(ctx)?1e9:30); }
      } else if (b.mode==='perched'){
        folded(b,ease(10,dt)); b.B[2]=1; b.B[3]=0; b.pitch=0.15; b.bank=0; b.B[0]=night(ctx)?0.3:-0.15+0.25*Math.sin(ctx.t*1.3+b.i*2);
        if (night(ctx)) b.t=Math.max(b.t,2);
        if (b.t<0&&!night(ctx)){ b.mode='return'; b.p.copy(b.foot).y+=SPARROW_S.LEGH*b.sc; b.foot=null; b.land=new THREE.Vector3(rr(b.zone.x0,b.zone.x1),b.zone.y,rr(b.zone.z0,b.zone.z1)); b.t=0; b.spd=3; }
      } else if (b.mode==='return'){
        const L=b.land, d=flyTo(b,L.x,L.y+0.04,L.z,5.5,5,dt,1.2);
        if (((b.t*2.5)%1)<0.6||d<1.2) flap(b,dt,17,0.85,0.25,0.6); else folded(b,ease(25,dt));
        b.B=[-0.1,0,d<1.5?1:0,0];
        if (d<0.12){ b.mode='forage'; b.foot=L.clone(); b.t=0.5; b.hop=0; }
      }
      draw(sparrows,b);
    }
    sparrows.alarm=Math.max(0,(sparrows.alarm||0)-dt);
  }

  REG.push({sp:sparrows,upd:updateSparrows});
  }

  /* ---------- swifts ---------- */
  // Screaming parties race round and over the roofs of the town about the player, each after a leader on a circuit
  // of its own: high by day, low over the roofs in the evening, gone at night. Away from any town two smaller parties
  // sweep over the open country and along the hillsides, 8 to 25 m up by day and lower in the evening. They keep above the ground and, over a building, above its ridge.
  if (want('swifts')){
  const SW_MAX=20, SW_CLEAR=3, ROOF_CLEAR=3.5, PARTY_MAX=3;
  const swifts=species('swifts','Swifts',[{geo:buildSwift(false),max:15},{geo:buildSwift(true),max:5}],SWIFT_S,SW_MAX,{
    variantOf:i=>i%4===3?1:0, size:()=>rr(0.96,1.04),
    views:[{label:'Swifts over the house',cam:[0,9.5,3],target:[-7,13.5,-6],hour:16.3}],followDist:1.2});
  // a party's circuit: centre, half widths, its base height by day and in the evening, its phase and speed
  const parties=[]; for (let k=0;k<PARTY_MAX;k++) parties.push({cx:0,cz:0,rx:20,rz:14,top:0,on:false,T:R()*TAU,w:0.45,x:0,y:0,z:0,ph:R()*TAU});
  let H=place, active=SW_MAX, town=false, swT=0;
  const roofR=r=>Math.hypot(r.hw,r.hd);
  // the lowest a swift may fly at (x, z): clear of the ground or sea, and of the ridge of any building it is over
  function floorAt(x,z){
    let f=Math.max(H.ground(x,z),H.seaY??-1e9)+SW_CLEAR; const R0=H.roofs;
    if (R0) for (let i=0;i<R0.length;i++){ const r=R0[i], dx=x-r.x, dz=z-r.z, rr0=roofR(r)+ROOF_CLEAR; if (dx*dx+dz*dz<rr0*rr0&&r.top+ROOF_CLEAR>f) f=r.top+ROOF_CLEAR; }
    return f;
  }
  // the parties are placed on the town: each on a building chosen from those near the player, its circuit taking in
  // the roofs round it, its height reckoned from the highest ridge and the ground under the circuit
  function placeParties(){
    const R0=H.roofs||[], rad=H.radius||200; town=R0.length>0;
    const n=town?Math.min(PARTY_MAX,1+Math.floor(R0.length/12)):2;
    active=town?Math.min(SW_MAX,12+Math.floor(R0.length/5)):12;
    for (let k=0;k<PARTY_MAX;k++){ const P=parties[k]; P.on=k<n; if (!P.on) continue;
      if (town){ // a building near the middle, nearer ones more often
        let best=null, bv=1e9; for (let t=0;t<12;t++){ const r=R0[(R()*R0.length)|0]; const v=Math.hypot(r.x,r.z)*(0.5+R()); if (v<bv){ bv=v; best=r; } }
        P.cx=best.x; P.cz=best.z; P.rx=rr(16,30); P.rz=P.rx*rr(0.55,0.9); }
      else { P.cx=rr(-0.3,0.3)*rad; P.cz=rr(-0.3,0.3)*rad; P.rx=rr(18,30); P.rz=P.rx*rr(0.6,0.9); }
      // the highest ground or ridge on and about the circuit
      let top=-1e9; for (let a=0;a<16;a++){ const an=a/16*TAU; for (const f of [0,0.5,1,1.25]){ const v=floorAt(P.cx+Math.cos(an)*P.rx*f,P.cz+Math.sin(an)*P.rz*f); if (v>top) top=v; } }
      P.top=top; P.w=11/((P.rx+P.rz)/2);
    }
    for (const b of swifts.birds){ b.party=b.i<active?(b.i%n):-1; b.off=b.i<active?b.i:0; }
  }
  // a swift out of range is put back in the new area, high above it, where its arrival is not seen
  function bring(b,far){
    const P=parties[Math.max(0,b.party)];
    if (!far&&Math.hypot(b.p.x,b.p.z)<=(H.radius||200)) return;
    const an=R()*TAU; b.p.set(P.cx+Math.cos(an)*P.rx,P.top+rr(45,70),P.cz+Math.sin(an)*P.rz); b.wp.copy(b.p); b.pitch=-0.2; b.yaw=R()*TAU; b.spd=10;
  }
  placeParties(); for (const P of parties) P.y=P.top+20;
  for (const b of swifts.birds){ b.mode='fly'; b.wp=new THREE.Vector3(); b.burst=rr(0,1); b.ph=R()*TAU; bring(b,true); b.p.y=parties[Math.max(0,b.party)].top+rr(10,30); }
  function updateSwifts(dt,ctx){
    const sun=H.sun, sy=sun?sun.y/Math.max(1e-6,sun.length()):0.5;
    const eve=ctx.hour>12?smooth((0.35-sy)/0.22):0, dark=sun?sy<-0.03:ctx.daylight<0.18, low=eve>0.3;
    swT+=dt;
    for (let k=0;k<PARTY_MAX;k++){ const P=parties[k]; if (!P.on) continue;
      // the leader: a circuit that weaves in and out, rising and dipping; in the evening it sweeps low over the roofs
      P.T+=dt*P.w*(low?1.15:0.8);
      const T=P.T, rx=P.rx*(low?1:1.5), rz=P.rz*(low?1:1.5);
      P.x=P.cx+Math.cos(T)*rx+0.2*rx*Math.sin(T*2.3+P.ph); P.z=P.cz+Math.sin(T)*rz+0.15*rz*Math.sin(T*1.7);
      // its height follows the ground and the roofs under it and a little ahead of it, so that over a town on a slope
      // the party keeps low over the roofs in the evening rather than at the height of the highest of them
      let f=floorAt(P.x,P.z);
      for (let k2=1;k2<=2;k2++){ const T2=T+k2*0.12; const v=floorAt(P.cx+Math.cos(T2)*rx+0.2*rx*Math.sin(T2*2.3+P.ph),P.cz+Math.sin(T2)*rz+0.15*rz*Math.sin(T2*1.7)); if (v>f) f=v; }
      const want=f+(town?(low?2+2.5*(1+Math.sin(T*1.7)):20+8*Math.sin(T*1.3)):(low?6+3*Math.sin(T*1.7):15+6*Math.sin(T*1.3)));
      P.y+=(want-P.y)*ease(1.2,dt); if (P.y<f+1) P.y=f+1;
    }
    for (const b of swifts.birds){
      b.hide=dark||b.party<0;
      if (b.hide){ draw(swifts,b); continue; }
      const P=parties[b.party];
      let tx,ty,tz;
      if (b.off<10){ // in the party, strung out behind the leader along its circuit
        const lag=(b.off>>1)*0.07+(b.off&1)*0.035;
        const T=P.T-lag, rx=P.rx*(low?1:1.5), rz=P.rz*(low?1:1.5);
        tx=P.cx+Math.cos(T)*rx+0.2*rx*Math.sin(T*2.3+P.ph)+Math.sin(b.ph+swT*0.9)*1.5;
        tz=P.cz+Math.sin(T)*rz+0.15*rz*Math.sin(T*1.7)+Math.cos(b.ph+swT*1.1)*1.5;
        ty=P.y+Math.sin(b.ph*3+swT)*1.2;
      } else { // hunting on its own about the party's circuit
        if (b.p.distanceToSquared(b.wp)<36){ const x=P.cx+rr(-1.4,1.4)*P.rx, z=P.cz+rr(-1.4,1.4)*P.rz; b.wp.set(x,floorAt(x,z)+(town?(low?rr(3,12):rr(15,40)):(low?rr(4,12):rr(8,25))),z); }
        tx=b.wp.x; ty=b.wp.y; tz=b.wp.z; }
      // keep clear of the ground and the roofs, looking ahead along the way it is going
      dirv(b.yaw,b.pitch,_f);
      const fl=Math.max(floorAt(b.p.x,b.p.z),floorAt(b.p.x+_f.x*b.spd*0.7,b.p.z+_f.z*b.spd*0.7));
      if (ty<fl+1) ty=fl+1;
      flyTo(b,tx,ty,tz,b.off<10?11.5:10,b.off<10?3.2:2.4,dt,0.5);
      if (b.p.y<fl){ b.p.y=fl; if (b.pitch<0.15) b.pitch=0.15; }
      // flickering wingbeats in bursts, then a glide with the wings swept back
      b.burst-=dt; if (b.burst<-rr(0.6,1.6)) b.burst=rr(0.4,1.1);
      if (b.burst>0){ b.fp+=dt*9*TAU; const s=Math.sin(b.fp); b.A[0]=0.05+0.42*s; b.A[1]=-0.12*s; b.A[2]=0.35+0.12*Math.cos(b.fp); b.A[3]=0; }
      else glidePose(b,b.bank>0.5||b.bank<-0.5?0.75:0.5,0.02);
      b.B[0]=0; b.B[1]=0; b.B[2]=0; b.B[3]=0;
      draw(swifts,b);
    }
  }
  REG.push({sp:swifts,upd:updateSwifts,
    setHabitat(h){ H=h; placeParties(); for (const b of swifts.birds) bring(b,false); },
    shift(dx,dz){ for (const b of swifts.birds){ b.p.x-=dx; b.p.z-=dz; b.wp.x-=dx; b.wp.z-=dz; } for (const P of parties){ P.cx-=dx; P.cz-=dz; P.x-=dx; P.z-=dz; } }});
  }

  /* ---------- swallows ---------- */
  if (want('swallows')){
  const POND=place.pond;
  const swallows=species('swallows','Swallows',[{geo:buildSwallow(),max:10}],SWALLOW_S,8,{
    size:()=>rr(0.96,1.04),
    views:[{label:'Swallows over the garden',cam:[8,3.4,-1],target:[13,2.6,-5.5]},{label:'Swallows on the ridge',cam:[-3.3,10.55,-13.1],target:[-4.0,10.2,-14]}],followDist:0.7});
  const SWZ=[{x0:5,x1:19,z0:-9,z1:1.5,y0:2.6,y1:4.5},{x0:-12,x1:2,z0:-8,z1:1.5,y0:2.8,y1:5},{x0:-24,x1:20,z0:5,z1:16,y0:0.7,y1:3},{x0:-20,x1:20,z0:14,z1:30,y0:0.5,y1:2.5}];
  const ridgeSlots=[]; for (let k=0;k<8;k++) ridgeSlots.push({x:-4.6+k*0.17+(k>3?0.4:0),y:RID.y,z:RID.z,taken:null});
  for (const b of swallows.birds){ b.p.set(rr(-10,18),rr(3,5),rr(-6,8)); b.mode='hawk'; b.spd=8; b.wp=b.p.clone(); b.burst=0; b.t=rr(10,40); if (b.i<4){ const s=ridgeSlots[b.i]; s.taken=b; b.mode='ridge'; b.slot0=s; b.foot=new THREE.Vector3(s.x,s.y,s.z); b.t=rr(6,20); b.yaw=Math.PI+rr(-0.2,0.2); } }
  function newSwallowWp(b){ const Z=pick(SWZ); b.wp.set(rr(Z.x0,Z.x1),rr(Z.y0,Z.y1),rr(Z.z0,Z.z1)); }
  function updateSwallows(dt,ctx){
    const dark=ctx.daylight<0.2;
    for (const b of swallows.birds){
      b.hide=dark; b.t+=UP.has(b.mode)?dt:-dt;
      if (b.mode==='ridge'){
        folded(b,ease(10,dt)); b.B=[-0.1+0.15*Math.sin(ctx.t*1.7+b.i*1.9),0,1,0]; b.pitch=0.12; b.bank=0;
        b.yaw+=wrap(Math.PI+0.1*Math.sin(b.i)-b.yaw)*ease(2,dt);
        if (b.t<0||hDist(ctx.player,b.foot.x,b.foot.z)<2&&Math.abs(ctx.player.y-b.foot.y)<2){ b.slot0.taken=null; b.mode='hawk'; b.p.copy(b.foot).y+=0.03; b.foot=null; b.spd=4; b.pitch=-0.2; b.t=rr(25,60); newSwallowWp(b); }
        draw(swallows,b); continue;
      }
      let ty=b.wp.y, tx=b.wp.x, tz=b.wp.z, spd=8.5;
      if (b.mode==='drink'){ // a long shallow run over the pond, the bill dipped into the surface in passing
        tx=b.wp.x; tz=b.wp.z; const d=hDist(b.p,POND.x,POND.z); ty=d<POND.r*0.8?POND.y+0.035:POND.y+0.6+d*0.15; spd=6.5;
        if (hDist(b.p,b.wp.x,b.wp.z)<1){ b.mode='hawk'; newSwallowWp(b); } }
      else if (b.mode==='toRidge'){ const s=b.slot0; tx=s.x; tz=s.z+0.6; ty=s.y+0.25; spd=Math.min(7,1+hDist(b.p,s.x,s.z)*1.5);
        if (b.p.distanceTo(_p.set(tx,ty,tz))<0.25){ b.mode='ridge'; b.foot=new THREE.Vector3(s.x,s.y,s.z); b.t=rr(8,25); } }
      else if (b.p.distanceTo(b.wp)<2.5){
        if (R()<0.2&&b.t<0){ const free=ridgeSlots.filter(s=>!s.taken); if (free.length){ b.slot0=pick(free); b.slot0.taken=b; b.mode='toRidge'; } else newSwallowWp(b); }
        else if (R()<0.22){ // a drink: across the pond from one side to the other
          const a=R()*TAU; b.mode='drink'; b.wp.set(POND.x-Math.cos(a)*5,POND.y+1.2,POND.z-Math.sin(a)*5);
          b.p.distanceTo(b.wp); }
        else newSwallowWp(b); }
      const d=flyTo(b,tx,ty,tz,spd,b.mode==='drink'?2.2:3.6,dt,0.8);
      // keep above the ground and out of the house
      const gh=place.groundHeight(b.p.x,b.p.z); const floor=b.mode==='drink'&&hDist(b.p,POND.x,POND.z)<POND.r?POND.y+0.03:gh+0.35;
      if (b.p.y<floor){ b.p.y=floor; b.pitch=Math.max(b.pitch,0.1); }
      // a few quick beats, then a glide with the wings half closed
      b.burst-=dt; if (b.burst<-rr(0.3,0.9)) b.burst=rr(0.25,0.6);
      if (b.mode==='toRidge'&&d<1.2){ flap(b,dt,11,0.8,0.45,0.3); b.A[2]=-0.2; b.B=[-0.1,0,1,0]; }
      else if (b.burst>0){ flap(b,dt,9,0.6,0.1,0.75); b.B=[0,0,0,0]; } else { glidePose(b,0.45,0.05); b.B=[0,0,0,0]; }
      if (b.mode==='drink'&&b.p.y<POND.y+0.06){ b.B[0]=0.5; b.A=[0.55,-0.2,0.2,0]; }
      draw(swallows,b);
    }
  }

  REG.push({sp:swallows,upd:updateSwallows});
  }

  /* ---------- the egret ---------- */
  if (want('egret')){
  const SH=place.shallows;
  const egrets=species('egret','Egret',[{geo:buildEgret(),max:2}],EGRET_S,1,{
    views:[{label:'Egret in the shallows',cam:[-14.6,1.2,9.6],target:[-17,0.35,12.2]}],followDist:1.6});
  const depthAt=(x,z,sy)=>sy-place.groundHeight(x,z);
  function egretSpot(nearX){ for (let k=0;k<60;k++){ const x=clamp(nearX+rr(-6,6),-23,-11), z=place.shoreZ(x)+rr(-0.4,2.5); const d=depthAt(x,z,0); if (d>-0.04&&d<0.13) return new THREE.Vector3(x,place.groundHeight(x,z),z); } return new THREE.Vector3(-17,place.groundHeight(-17,place.shoreZ(-17)+0.6),place.shoreZ(-17)+0.6); }
  const roostRock=(()=>{ let best=null, bv=-1e9; for (const Rk of place.rocks){ if (Rk.offshore||Rk.x>4) continue; const top=Rk.base+Rk.h*0.92; const v=top-Math.abs(Rk.x+3)*0.05; if (top>0.6&&v>bv){ bv=v; best=Rk; } } return best; })();
  for (const b of egrets.birds){ b.foot=egretSpot(-17); b.mode='stalk'; b.tgt=egretSpot(b.foot.x); b.t=rr(3,6); b.step=0; b.neck=0.02; b.np=0.35; b.yaw=-1.2; }
  function egretFly(b,dest,roost=false){ b.mode='fly'; b.p.copy(b.foot).y+=EGRET_S.LEGH; b.foot=null; b.spd=2; b.pitch=0.4; b.dest=dest; b.roost=roost; b.t=0; }
  function updateEgret(dt,ctx){
    for (const b of egrets.birds){
      b.t+=UP.has(b.mode)?dt:-dt;
      const pd=b.foot?hDist(ctx.player,b.foot.x,b.foot.z):99;
      if ((b.mode==='stalk'||b.mode==='freeze'||b.mode==='strike')){
        if (pd<6||R()<dt/80||(night(ctx)&&roostRock)){ const nd=night(ctx)&&roostRock?new THREE.Vector3(roostRock.x,place.groundHeight(roostRock.x,roostRock.z),roostRock.z):egretSpot(b.foot.x+(b.foot.x>-17?-8:8)); egretFly(b,nd,night(ctx)); draw(egrets,b); continue; }
        b.A=[0,0,0,1]; b.B[2]=1; b.pitch=0.38; b.bank=0;
        if (b.mode==='stalk'){ // slow deliberate steps, each foot lifted clear of the water
          const dx=b.tgt.x-b.foot.x, dz=b.tgt.z-b.foot.z, d=Math.hypot(dx,dz);
          b.yaw+=clamp(wrap(Math.atan2(dx,dz)-b.yaw),-0.8*dt,0.8*dt);
          b.step+=dt*0.75; b.B[3]=Math.sin(b.step*Math.PI);
          const v=0.16*(0.35+0.65*Math.abs(Math.cos(b.step*Math.PI))); b.foot.x+=Math.sin(b.yaw)*v*dt; b.foot.z+=Math.cos(b.yaw)*v*dt;
          b.neck+=(0.0-b.neck)*ease(2,dt); b.np+=(0.25+0.06*Math.sin(b.step*Math.PI*2)-b.np)*ease(2,dt);
          if (d<0.15) b.tgt=egretSpot(b.foot.x);
          if (b.t<0){ b.mode='freeze'; b.t=rr(2,6); }
        } else if (b.mode==='freeze'){ // still, the neck drawn forward and the head down over the water
          b.B[3]+=(0-b.B[3])*ease(4,dt); b.neck+=(0.05-b.neck)*ease(1.5,dt); b.np+=(0.75-b.np)*ease(1.5,dt);
          if (b.t<0){ if (R()<0.6){ b.mode='strike'; b.t=0.75; } else { b.mode='stalk'; b.t=rr(3,7); } }
        } else { // the strike: the neck shot out and the bill into the water, then drawn back with the catch
          const k=0.75-b.t; const out=k<0.12?k/0.12:Math.max(0,1-(k-0.12)/0.5);
          b.neck=0.05+0.1*out; b.np=0.75+0.55*out;
          if (b.t<0){ b.mode='stalk'; b.t=rr(3,7); }
        }
        b.B[0]=b.np; b.B[1]=b.neck; b.foot.y=place.groundHeight(b.foot.x,b.foot.z);
      } else if (b.mode==='fly'){ // slow deep beats, the neck drawn back and the legs trailing
        const D=b.dest, d=flyTo(b,D.x,D.y+EGRET_S.LEGH+(hDist(b.p,D.x,D.z)>3?1.5:0.6),D.z,d0(b,D),1.6,dt,0.6);
        const near=hDist(b.p,D.x,D.z);
        if (b.t<0.8){ flap(b,dt,3.4,0.9,0.25,0.4); b.B=[0,-0.17*clamp(b.t/0.8,0,1),lerp(1,2,clamp(b.t/0.8,0,1)),0]; }
        else if (near<2.5){ flap(b,dt,3.6,0.9,0.4,0.3); b.A[2]=-0.3; b.B=[0,-0.12,lerp(1,2,clamp((near-0.6)/1.5,0,1)),0]; b.pitch=lerp(0.35,b.pitch,0.9); }
        else { flap(b,dt,2.9,0.75,0.12,0.35); b.B=[0,-0.17,2,0]; }
        if (near<0.25&&Math.abs(b.p.y-(D.y+EGRET_S.LEGH))<0.8){ b.foot=D.clone(); b.mode=b.roost?'roost':'stalk'; b.tgt=egretSpot(D.x); b.t=rr(3,6); }
      } else if (b.mode==='roost'){
        folded(b,ease(6,dt)); b.B=[0.1,-0.15,1,0]; b.pitch=0.2;
        if (!night(ctx)){ egretFly(b,egretSpot(-17)); }
      }
      draw(egrets,b);
    }
  }
  const d0=(b,D)=>clamp(hDist(b.p,D.x,D.z)*0.9,1.8,5.5);

  REG.push({sp:egrets,upd:updateEgret});
  }

  /* ---------- the shag ---------- */
  if (want('shag')){
  // the rock offshore: where it does not stand clear of the sea, a stack of rock is put up for the shag to stand on
  let SR=new THREE.Vector3(place.shagRock.x,place.shagRock.y,place.shagRock.z);
  if (SR.y<0.45){
    const g=new THREE.IcosahedronGeometry(1,2), pp=g.attributes.position, col=[], r=mulberry(3);
    for (let i=0;i<pp.count;i++){ const x=pp.getX(i), y=pp.getY(i), z=pp.getZ(i), j=1+0.12*Math.sin(x*4.1+1)*Math.sin(z*3.3+y*2.2)+0.07*Math.sin(x*11.3+y*7.1)*Math.sin(z*9.7);
      pp.setXYZ(i,x*j,y>0.55?0.55+(y-0.55)*0.35:y,z*j); }
    g.computeVertexNormals();
    const S=new THREE.Vector3(1.6,4.6,1.35), base=new THREE.Vector3(SR.x+0.4,1.05-0.71*S.y,SR.z);   // its top about a metre above the sea
    for (let i=0;i<pp.count;i++){ const wy=base.y+pp.getY(i)*S.y; const cc=hex('#8f877c').lerp(hex('#b4a089'),0.4).multiplyScalar(0.88+0.18*r());
      if (wy>0.8&&r()<0.5) cc.lerp(hex('#e4e0d4'),0.5*smooth((wy-0.8)/0.2));          // streaked white by the birds
      if (wy<0.35) cc.lerp(hex('#5d6b3e'),0.5*clamp((0.35-wy)/0.5,0,1)); if (wy<0) cc.lerp(hex('#3d7f86'),clamp(-wy/5,0,0.5)); col.push(cc.r,cc.g,cc.b); }
    g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true})); m.position.copy(base); m.scale.copy(S); m.rotation.y=0.4; m.castShadow=m.receiveShadow=true; scene.add(m);
    m.updateMatrixWorld(true);
    const rc=new THREE.Raycaster(new THREE.Vector3(SR.x,10,SR.z),new THREE.Vector3(0,-1,0)); const hit=rc.intersectObject(m)[0]; SR=hit?hit.point.clone():new THREE.Vector3(SR.x,1,SR.z);
    SR.rock=m;
  }
  const shags=species('shag','Shag',[{geo:buildShag(),max:2}],SHAG_S,1,{
    views:[{label:'Shag on the rock',cam:[SR.x+1.6,SR.y+0.55,SR.z-2.0],target:[SR.x,SR.y+0.35,SR.z]},{label:'Shag under water',cam:[SR.x+4.5,-1.1,SR.z-8],target:[SR.x-0.5,-2.0,SR.z-3.5]}],followDist:1.8});
  const S2=new THREE.Vector3();
  for (const b of shags.birds){ b.foot=SR.clone(); b.mode='dry'; b.t=rr(15,25); b.yaw=Math.PI*0.85; }
  function seabedAt(x,z){ return place.groundHeight(x,z); }
  // it hunts along the bottom on the landward side of the rock
  const hunt=()=>new THREE.Vector3(SR.x+rr(-5,4),0,SR.z+rr(-6.5,-1.5));
  function updateShag(dt,ctx){
    const sy=ctx.seaY;
    for (const b of shags.birds){
      b.t+=UP.has(b.mode)?dt:-dt;
      if (b.mode==='dry'||b.mode==='stand'){
        b.pitch=0.85; b.bank=0; b.B=[0.8,0.0,1,0];   // upright, the head brought level
        if (b.mode==='dry'){ // the wings held out to the side, the hands hanging; now and then they are fanned
          const fan=Math.max(0,Math.sin(ctx.t*0.9))**8;
          b.A[0]+=(0.12+0.15*fan-b.A[0])*ease(4,dt); b.A[1]+=(-0.95+0.35*fan-b.A[1])*ease(4,dt); b.A[2]+=(-0.35-b.A[2])*ease(4,dt); b.A[3]+=(0-b.A[3])*ease(4,dt);
          b.yaw+=wrap(Math.PI*0.85+0.15*Math.sin(ctx.t*0.1)-b.yaw)*ease(1,dt);
          if (b.t<0){ b.mode='stand'; b.t=rr(4,8); }
        } else { folded(b,ease(5,dt)); b.B[0]=0.8+0.15*Math.sin(ctx.t*0.6);
          if (b.t<0){ if (night(ctx)){ b.t=5; } else { b.mode='hop'; b.t=0; b.from=b.foot.clone(); b.p.copy(b.foot).y+=0.3; b.foot=null; b.to=new THREE.Vector3(SR.x-1.4,sy-0.04,SR.z-2.2); } } }
      } else if (b.mode==='hop'){ // off the rock into the sea
        const k=clamp(b.t/0.9,0,1); b.p.lerpVectors(b.from,b.to,k); b.p.y+=Math.sin(k*Math.PI)*0.35+0.12*(1-k);
        flap(b,dt,4,0.8,0.3,0.4); b.pitch=lerp(0.6,-0.1,k); b.yaw+=wrap(Math.atan2(b.to.x-b.from.x,b.to.z-b.from.z)-b.yaw)*ease(6,dt); b.B=[-0.3,0,1.6,0];
        if (k>=1){ b.mode='swim'; b.t=rr(5,9); b.wp=new THREE.Vector3(SR.x+rr(-6,4),0,SR.z+rr(-6,-2)); }
      } else if (b.mode==='swim'||b.mode==='swimBack'){ // low in the water, the neck upright
        const T=b.mode==='swimBack'?_p.set(SR.x-0.9,0,SR.z-1.5):b.wp; const dx=T.x-b.p.x, dz=T.z-b.p.z, d=Math.hypot(dx,dz);
        b.yaw+=clamp(wrap(Math.atan2(dx,dz)-b.yaw),-1.2*dt,1.2*dt); const v=d>0.3?0.45:0;
        b.p.x+=Math.sin(b.yaw)*v*dt; b.p.z+=Math.cos(b.yaw)*v*dt; b.p.y=sy-0.045; b.pitch=-0.04; b.bank=0; folded(b,ease(6,dt));
        b.kick=(b.kick||0)+dt*2.2; b.B=[-0.2+0.06*Math.sin(ctx.t),0,2,Math.sin(b.kick*Math.PI)*0.6];
        if (b.mode==='swim'&&b.t<0){ b.mode='dive'; b.t=0; b.from=b.p.clone(); }
        if (b.mode==='swimBack'&&d<0.35){ b.mode='climb'; b.t=0; b.from=b.p.clone(); }
      } else if (b.mode==='dive'){ // a little forward leap and down, head first
        const k=clamp(b.t/0.8,0,1);
        b.p.x+=Math.sin(b.yaw)*0.8*dt; b.p.z+=Math.cos(b.yaw)*0.8*dt; b.p.y=b.from.y+0.22*Math.sin(Math.min(1,k*1.6)*Math.PI)-Math.max(0,k-0.5)*1.4;
        b.pitch=lerp(0.4,-1.0,smooth(k)); folded(b,ease(10,dt)); b.B=[0.6*k,0.04*k,2,0];
        if (k>=1){ b.mode='under'; b.t=rr(18,28); b.wp=hunt(); b.spd=1.2; }
      } else if (b.mode==='under'){ // under water: driven by the feet together, the wings shut, the neck stretched ahead
        const bed=seabedAt(b.wp.x,b.wp.z); const ty=Math.min(sy-0.8,bed+0.45);
        if (hDist(b.p,b.wp.x,b.wp.z)<0.8) b.wp=hunt();
        if (b.t<0){ b.wp.set(SR.x-1.2,0,SR.z-2); }
        flyTo(b,b.wp.x,b.t<0?sy:ty,b.wp.z,b.t<0?1.4:1.7,1.6,dt,0.8);
        const fl=seabedAt(b.p.x,b.p.z)+0.2; if (b.p.y<fl) b.p.y=fl;
        b.bank*=0.6; folded(b,ease(10,dt));
        b.kick=(b.kick||0)+dt*1.6; const kk=Math.sin(b.kick*TAU);
        b.B=[0.5,0.05,2,0]; b.B[3]=kk*0.7;
        if (b.t<0&&b.p.y>sy-0.12){ b.mode='swimBack'; b.p.y=sy-0.045; }
      } else if (b.mode==='climb'){ // a scramble up on to the rock with a beat of the wings
        const k=clamp(b.t/1.0,0,1); b.p.lerpVectors(b.from,_p.set(SR.x,SR.y+SHAG_S.LEGH+0.06,SR.z),smooth(k)); b.p.y+=Math.sin(k*Math.PI)*0.25;
        flap(b,dt,4.5,0.9,0.35,0.3); b.pitch=lerp(0.2,0.9,k); b.B=[-0.5,0,lerp(2,1,k),0];
        b.yaw+=wrap(Math.atan2(SR.x-b.from.x,SR.z-b.from.z)-b.yaw)*ease(4,dt);
        if (k>=1){ b.foot=SR.clone(); b.mode='dry'; b.t=rr(20,40); }
      }
      draw(shags,b);
    }
  }

  REG.push({sp:shags,upd:updateShag});
  }

  // the habitat's species are those that live by it; the testbench's other species keep to their own places
  return {
    groups:REG.map(({sp:s})=>({key:s.key,label:s.label,views:s.views,followDist:s.followDist})),
    update(dt,ctx){
      if (dt<=0){ for (const r of REG) for (const b of r.sp.birds) draw(r.sp,b); return; }
      const h=Math.min(dt,1/30); for (let t=0;t<dt-1e-9;t+=h){ const st=Math.min(h,dt-t); for (const r of REG) if (r.sp.on) r.upd(st,ctx); }
      for (const r of REG) if (!r.sp.on) for (const b of r.sp.birds) draw(r.sp,b); },
    setEnabled(key,on){ const s=SPECIES[key]; if (s) s.on=on; },
    count(key){ const s=SPECIES[key]; if (!s||!s.on) return 0; let n=0; for (const b of s.birds) if (!b.hide) n++; return n; },
    position(key,i,out){ const s=SPECIES[key]; if (!s) return out; let n=0; for (const b of s.birds) if (!b.hide) n++; if (!n) return out;
      i%=n; for (const b of s.birds) if (!b.hide&&i--===0) return out.copy(b.p); return out; },
    setHabitat(h){ for (const r of REG) if (r.setHabitat) r.setHabitat(h); },
    shift(dx,dz){ for (const r of REG){ if (r.shift){ r.shift(dx,dz); continue; }
      for (const b of r.sp.birds) for (const v of [b.p,b.foot,b.tgt,b.land,b.wp,b.from,b.to]) if (v&&v.isVector3){ v.x-=dx; v.z-=dz; } } },
  };
}
