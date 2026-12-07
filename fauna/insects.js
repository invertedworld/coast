/* Insects: butterflies, bees and moths at the lamps for the game and the testbench, and dragonflies and fireflies for the
   testbench (testbench/fauna.html) only.

   Each species is one instanced kind (lib.js makeKind) whose wings are textured quads cut out by the alpha of an atlas
   region drawn here on a canvas. The parts (aSeg) are 0 the body, 1 the forewings, 2 the hindwings, 4 the abdomen
   (bent about its base), and 5 and 6 faint copies of the fore and hind wings spread over the stroke, which stand for
   the blur of a fast wingbeat (bees and dragonflies). The two vec4s of an instance are
     iA = (forewing angle, hindwing angle, sweep back, abdomen bend), iB = (blur shown 0..1, stroke low, stroke high, 0).
   A wing's angle is its rotation about the body's long axis, positive upwards (π/2 upright); its sweep turns it back
   along the body about the vertical through its root, as a resting bee or moth folds its wings.
   The butterflies and the moth have an underside of their own: each wing region holds the upper side in its left half
   and the underside in its right half, and the back faces of the wings read from the right half. */
import { THREE, Geo, makeKind, atlasRegion, TAU, lerp, clamp, smooth, ease, wrap, hex, mulberry } from './lib.js';

const MM=0.001, UP=new THREE.Vector3(0,1,0), WHITE=new THREE.Color(1,1,1);
const R=mulberry(77);
const rnd=(a,b)=>a+(b-a)*R();

/* ---------------- the wing deform, shared by every insect ---------------- */
const DEFORM=`
  varying float vWingSeg;
  void deform(inout vec3 p, inout vec3 n){
    vWingSeg=aSeg;
    if (aSeg<0.5 || (aSeg>2.5 && aSeg<3.5)) return;
    if (aSeg>3.5 && aSeg<4.5){ p=rotX(p,aPiv.xyz,iA.w); n=rotX(n,vec3(0.0),iA.w); return; }
    float s=aPiv.x>=0.0?1.0:-1.0, ang;
    vec3 o=aPiv.xyz;
    if (aSeg<1.5) ang=iA.x; else if (aSeg<2.5){ ang=iA.y; p=mix(o,p,1.0-0.72*iB.w); }   // iB.w tucks a resting moth's hindwings under its forewings
    else { ang=mix(iB.y,iB.z,aPiv.w)+(aSeg>5.5?-0.12:0.0); p=mix(o,p,iB.x); }
    p=rotY(p,o,s*iA.z); n=rotY(n,vec3(0.0),s*iA.z);
    p=rotZ(p,o,s*ang); n=rotZ(n,vec3(0.0),s*ang);
  }`;
// the back faces of the wings read the underside, drawn 256 px (0.125 of the atlas) to the right of the upper side
function undersides(kind){
  const m=kind.mesh.material, ob=m.onBeforeCompile;
  m.onBeforeCompile=(sh,r)=>{ ob(sh,r);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vWingSeg;')
      .replace('#include <map_fragment>',`vec2 mUv=vMapUv; if (!gl_FrontFacing && vWingSeg>0.5 && vWingSeg<2.5) mUv.x+=0.125;
        vec4 sampledDiffuseColor=texture2D(map,mUv); diffuseColor*=sampledDiffuseColor;`); };
}

/* ---------------- drawing the wings ---------------- */
// a shape is a list of cubic segments [p0, c1, c2, p1] in the wing's square: u from the root (0) to the tip (1),
// v from the leading edge (0) to the trailing edge (1); outer lists the segments of the outer margin
const bz=(s,t)=>{ const u=1-t; return [u*u*u*s[0][0]+3*u*u*t*s[1][0]+3*u*t*t*s[2][0]+t*t*t*s[3][0], u*u*u*s[0][1]+3*u*u*t*s[1][1]+3*u*t*t*s[2][1]+t*t*t*s[3][1]]; };
function tracePath(c,sh){ c.beginPath(); c.moveTo(...sh.segs[0][0]); for (const s of sh.segs) c.bezierCurveTo(...s[1],...s[2],...s[3]); c.closePath(); }
function centroid(sh){ let x=0,y=0,n=0; for (const s of sh.segs) for (let t=0;t<1;t+=0.1){ const p=bz(s,t); x+=p[0]; y+=p[1]; n++; } return [x/n,y/n]; }
/** n points along the outer margin, set in by inset towards the middle of the wing */
function along(sh,n,inset,t0=0.04,t1=0.96){
  const pts=[], segs=sh.outer.map(i=>sh.segs[i]), c=centroid(sh);
  for (let k=0;k<n;k++){ const f=lerp(t0,t1,n>1?k/(n-1):0.5)*segs.length, si=Math.min(segs.length-1,Math.floor(f)), p=bz(segs[si],f-si);
    const dx=c[0]-p[0], dy=c[1]-p[1], l=Math.hypot(dx,dy); pts.push([p[0]+dx/l*inset,p[1]+dy/l*inset]); }
  return pts;
}
function strokeOuter(c,sh,w,col){ c.save(); c.strokeStyle=col; c.lineWidth=w; c.lineJoin='round'; c.beginPath();
  for (const i of sh.outer){ const s=sh.segs[i]; if (i===sh.outer[0]) c.moveTo(...s[0]); c.bezierCurveTo(...s[1],...s[2],...s[3]); } c.stroke(); c.restore(); }
/** veins fanning from the root to the margins */
function veins(c,sh,col,w,n=9,root=[0.02,0.32]){
  c.save(); c.strokeStyle=col; c.lineWidth=w; c.lineCap='round';
  // the veins leave the root in a bundle, run out along the discal cell and branch to the margin from its end
  const cell=[0.42,0.38], ends=[...along({segs:sh.segs,outer:[0]},2,0.03,0.6,0.92),...along(sh,n,0.0)];
  ends.forEach((e,k)=>{ c.beginPath(); c.moveTo(...root);
    const f=k/(ends.length-1), sx=lerp(cell[0]*0.9,cell[0]*1.1,f), sy=lerp(cell[1]-0.18,cell[1]+0.2,f);
    c.quadraticCurveTo(lerp(root[0],sx,0.6),lerp(root[1],sy,0.9),sx,sy); c.quadraticCurveTo((sx+e[0])/2,(sy+e[1])/2,e[0],e[1]); c.stroke(); });
  c.restore();
}
const dot=(c,x,y,r,col,ry=r)=>{ c.fillStyle=col; c.beginPath(); c.ellipse(x,y,r,ry,0,0,TAU); c.fill(); };
function rgrad(c,x,y,r,stops){ const g=c.createRadialGradient(x,y,0,x,y,r); for (const [o,col] of stops) g.addColorStop(o,col); return g; }
const scratch=document.createElement('canvas'); scratch.width=scratch.height=256; const sc=scratch.getContext('2d');
/** paint one side of a wing into a 256 px square, cut to its shape with soft edges, and copy it to (x, 0) */
function side(ctx,x,sh,paint,edge=null){
  sc.setTransform(1,0,0,1,0,0); sc.globalCompositeOperation='source-over'; sc.clearRect(0,0,256,256);
  sc.save(); sc.scale(256,256); paint(sc); if (edge) strokeOuter(sc,sh,0.014,edge);
  sc.globalCompositeOperation='destination-in'; tracePath(sc,sh); sc.fillStyle='#fff'; sc.fill(); sc.restore();
  ctx.drawImage(scratch,x,0);
}
/** a region with the wing's upper side on the left and its underside (or blur copy) on the right */
const wingRegion=(sh,upper,lower,edge=null,edge2=edge)=>atlasRegion(512,256,(c)=>{ side(c,0,sh,upper,edge); side(c,256,sh,lower,edge2); });

// shapes
const FORE=(ax=0.97,ay=0.05,tx=0.64,ty=0.93,hook=0)=>({segs:[
  [[0.03,0.14],[0.35,0.02],[0.75,0.0],[ax,ay]],
  [[ax,ay],[ax-0.01-hook,0.4],[tx+0.12,ty-0.2],[tx,ty]],
  [[tx,ty],[0.42,ty-0.02],[0.15,0.74],[0.03,0.52]],
  [[0.03,0.52],[0.0,0.42],[0.0,0.22],[0.03,0.14]]],outer:[1]});
const HIND=(px=1.0)=>({segs:[
  [[0.03,0.05],[0.3,0.0],[0.62,0.0],[0.82,0.1]],
  [[0.82,0.1],[px,0.28],[0.98,0.72],[0.6,0.93]],
  [[0.6,0.93],[0.38,1.0],[0.14,0.98],[0.06,0.78]],
  [[0.06,0.78],[0.0,0.55],[0.0,0.22],[0.03,0.05]]],outer:[1]});
const HIND_TAIL={segs:[
  [[0.03,0.04],[0.3,0.0],[0.62,0.0],[0.82,0.08]],
  [[0.82,0.08],[0.99,0.24],[0.94,0.52],[0.74,0.66]],
  [[0.74,0.66],[0.73,0.8],[0.7,0.97],[0.64,0.985]],
  [[0.64,0.985],[0.58,0.99],[0.6,0.82],[0.5,0.74]],
  [[0.5,0.74],[0.34,0.8],[0.16,0.8],[0.06,0.66]],
  [[0.06,0.66],[0.0,0.48],[0.0,0.2],[0.03,0.04]]],outer:[1,2,3]};
const MOTH_FORE={segs:[
  [[0.03,0.12],[0.35,0.04],[0.75,0.02],[0.97,0.1]],
  [[0.97,0.1],[1.0,0.4],[0.95,0.75],[0.86,0.94]],
  [[0.86,0.94],[0.55,0.97],[0.2,0.9],[0.03,0.82]],
  [[0.03,0.82],[0.0,0.6],[0.0,0.3],[0.03,0.12]]],outer:[1]};
const DF_FORE={segs:[
  [[0.02,0.3],[0.3,0.06],[0.7,0.03],[0.97,0.1]],
  [[0.97,0.1],[1.01,0.3],[0.98,0.58],[0.86,0.72]],
  [[0.86,0.72],[0.6,0.92],[0.3,0.9],[0.02,0.62]],
  [[0.02,0.62],[0.0,0.52],[0.0,0.38],[0.02,0.3]]],outer:[1]};
const DF_HIND={segs:[
  [[0.02,0.12],[0.3,0.03],[0.7,0.03],[0.97,0.1]],
  [[0.97,0.1],[1.01,0.3],[0.98,0.52],[0.86,0.62]],
  [[0.86,0.62],[0.6,0.82],[0.25,1.0],[0.05,0.93]],
  [[0.05,0.93],[0.0,0.6],[0.0,0.3],[0.02,0.12]]],outer:[1]};
const BEE_FORE={segs:[
  [[0.02,0.22],[0.3,0.05],[0.7,0.04],[0.96,0.2]],
  [[0.96,0.2],[1.01,0.42],[0.96,0.72],[0.8,0.82]],
  [[0.8,0.82],[0.55,0.95],[0.25,0.85],[0.02,0.6]],
  [[0.02,0.6],[0.0,0.5],[0.0,0.32],[0.02,0.22]]],outer:[1]};
const BEE_HIND={segs:[
  [[0.02,0.15],[0.3,0.06],[0.7,0.08],[0.95,0.22]],
  [[0.95,0.22],[1.01,0.42],[0.94,0.66],[0.78,0.76]],
  [[0.78,0.76],[0.5,0.92],[0.2,0.9],[0.02,0.62]],
  [[0.02,0.62],[0.0,0.5],[0.0,0.3],[0.02,0.15]]],outer:[1]};

/* --- the species' wings --- */
function swallowtailWings(){
  const Y='#f0d04c', YL='#efdf98', K='#1c1a18';
  const fu=c=>{ c.fillStyle=Y; c.fillRect(0,0,1,1);
    c.fillStyle=rgrad(c,0.0,0.36,0.34,[[0,'rgba(28,26,24,1)'],[0.55,'rgba(28,26,24,0.85)'],[1,'rgba(28,26,24,0)']]); c.fillRect(0,0,1,1);
    c.fillStyle=K; for (const [u,w] of [[0.16,0.07],[0.33,0.07],[0.52,0.06]]){ c.beginPath(); c.moveTo(u,0); c.lineTo(u+w,0); c.lineTo(u+w*0.8,0.34); c.lineTo(u+w*0.1,0.3); c.fill(); }
    veins(c,FORE(),K,0.012,9);
    strokeOuter(c,FORE(),0.34,K);
    for (const p of along(FORE(),8,0.085,0.1,0.9)) dot(c,p[0],p[1],0.028,Y,0.022);
    for (const p of along(FORE(),9,0.02,0.06,0.94)) dot(c,p[0],p[1],0.012,'#e8cf70'); };
  const fl=c=>{ c.fillStyle=YL; c.fillRect(0,0,1,1);
    c.fillStyle=rgrad(c,0.0,0.36,0.2,[[0,'rgba(40,36,30,0.8)'],[1,'rgba(40,36,30,0)']]); c.fillRect(0,0,1,1);
    c.fillStyle='rgba(28,26,24,0.75)'; for (const [u,w] of [[0.16,0.05],[0.33,0.05],[0.52,0.045]]){ c.beginPath(); c.moveTo(u,0); c.lineTo(u+w,0); c.lineTo(u+w*0.8,0.28); c.lineTo(u+w*0.1,0.25); c.fill(); }
    veins(c,FORE(),'rgba(28,26,24,0.85)',0.01,9); strokeOuter(c,FORE(),0.2,'rgba(28,26,24,0.7)');
    for (const p of along(FORE(),8,0.05,0.1,0.9)) dot(c,p[0],p[1],0.022,YL,0.018); };
  const hu=c=>{ c.fillStyle=Y; c.fillRect(0,0,1,1);
    veins(c,HIND_TAIL,K,0.013,8,[0.03,0.2]);
    strokeOuter(c,HIND_TAIL,0.36,K);
    c.strokeStyle=K; c.lineWidth=0.14; c.beginPath(); c.moveTo(0.03,0.1); c.lineTo(0.06,0.66); c.lineTo(0.3,0.78); c.stroke();
    for (const p of along(HIND_TAIL,6,0.13,0.05,0.62)) dot(c,p[0],p[1],0.04,'rgba(80,120,200,0.85)',0.03);
    for (const p of along(HIND_TAIL,6,0.035,0.04,0.6)) dot(c,p[0],p[1],0.034,Y,0.024);
    dot(c,0.2,0.72,0.07,K); dot(c,0.2,0.725,0.055,'#d2432e'); c.fillStyle='rgba(80,120,200,0.9)'; c.beginPath(); c.ellipse(0.2,0.7,0.055,0.03,0,Math.PI,TAU); c.fill(); };
  const hl=c=>{ c.fillStyle=YL; c.fillRect(0,0,1,1); veins(c,HIND_TAIL,'rgba(28,26,24,0.85)',0.011,8,[0.03,0.2]);
    strokeOuter(c,HIND_TAIL,0.24,'rgba(28,26,24,0.8)');
    for (const p of along(HIND_TAIL,6,0.1,0.05,0.62)){ dot(c,p[0],p[1],0.036,'rgba(110,150,210,0.8)',0.026); dot(c,p[0]-0.01,p[1]-0.03,0.022,'rgba(230,140,60,0.8)',0.014); }
    dot(c,0.2,0.725,0.05,'#d2432e'); };
  return { fore:wingRegion(FORE(),fu,fl,'#3a3020'), hind:wingRegion(HIND_TAIL,hu,hl,'#3a3020') };
}
function cleopatraWings(){
  const L='#f5e23c', LG='#e6e7a2';
  const F=FORE(0.98,0.02,0.7,0.95,0.05), H=HIND(1.04);
  const fu=c=>{ c.fillStyle=L; c.fillRect(0,0,1,1);
    c.fillStyle=rgrad(c,0.44,0.42,0.38,[[0,'rgba(240,128,30,0.95)'],[0.55,'rgba(242,140,34,0.8)'],[1,'rgba(242,150,40,0)']]); c.fillRect(0,0,1,1);
    veins(c,F,'rgba(190,150,40,0.35)',0.008,9); dot(c,0.47,0.3,0.018,'#c8601c');
    c.strokeStyle='#b04a28'; c.lineWidth=0.014; c.beginPath(); c.moveTo(0.05,0.12); c.bezierCurveTo(0.35,0.01,0.75,-0.01,0.98,0.02); c.stroke(); };
  const fl=c=>{ c.fillStyle=LG; c.fillRect(0,0,1,1); c.fillStyle=rgrad(c,0.45,0.45,0.3,[[0,'rgba(240,170,80,0.35)'],[1,'rgba(240,170,80,0)']]); c.fillRect(0,0,1,1);
    veins(c,F,'rgba(150,160,60,0.45)',0.01,9); dot(c,0.47,0.32,0.016,'#b0703a'); };
  const hu=c=>{ c.fillStyle=L; c.fillRect(0,0,1,1); veins(c,H,'rgba(190,150,40,0.35)',0.008,8,[0.03,0.2]); dot(c,0.46,0.42,0.024,'#e8821e'); };
  const hl=c=>{ c.fillStyle=LG; c.fillRect(0,0,1,1); veins(c,H,'rgba(150,160,60,0.5)',0.011,8,[0.03,0.2]); dot(c,0.46,0.42,0.02,'#b0703a'); };
  return { fore:wingRegion(F,fu,fl,'#c9a64a','#b9b878'), hind:wingRegion(H,hu,hl,'#c9a64a','#b9b878') };
}
function smallWhiteWings(){
  const W='#f6f4ec', F=FORE(0.96,0.05,0.7,0.95), H=HIND(0.98);
  const base=c=>{ c.fillStyle=rgrad(c,0.0,0.32,0.3,[[0,'rgba(70,70,74,0.75)'],[1,'rgba(70,70,74,0)']]); c.fillRect(0,0,1,1); };
  const fu=c=>{ c.fillStyle=W; c.fillRect(0,0,1,1); base(c);
    c.fillStyle=rgrad(c,0.98,0.02,0.32,[[0,'rgba(52,52,56,0.95)'],[0.6,'rgba(60,60,64,0.85)'],[1,'rgba(60,60,64,0)']]); c.fillRect(0,0,1,1);
    dot(c,0.56,0.55,0.05,'#3a3a3e'); dot(c,0.5,0.78,0.038,'rgba(60,60,64,0.8)'); veins(c,F,'rgba(120,120,110,0.25)',0.006,9); };
  const fl=c=>{ c.fillStyle=W; c.fillRect(0,0,1,1); c.fillStyle=rgrad(c,0.98,0.05,0.4,[[0,'rgba(236,222,150,1)'],[1,'rgba(236,222,150,0)']]); c.fillRect(0,0,1,1);
    dot(c,0.56,0.55,0.045,'#4a4a4e'); dot(c,0.5,0.78,0.036,'#4a4a4e'); veins(c,F,'rgba(150,150,120,0.3)',0.006,9); };
  const hu=c=>{ c.fillStyle=W; c.fillRect(0,0,1,1); base(c); dot(c,0.46,0.07,0.04,'#3c3c40'); veins(c,H,'rgba(120,120,110,0.25)',0.006,8,[0.03,0.2]); };
  const hl=c=>{ c.fillStyle='#ece3a8'; c.fillRect(0,0,1,1);
    const r=mulberry(3); c.fillStyle='rgba(90,95,80,0.22)'; for (let k=0;k<260;k++) dot(c,r(),r(),0.006+r()*0.006,'rgba(90,95,80,0.22)');
    veins(c,H,'rgba(140,140,100,0.4)',0.008,8,[0.03,0.2]); };
  return { fore:wingRegion(F,fu,fl,'#d8d4c8'), hind:wingRegion(H,hu,hl,'#d8d4c8') };
}
function paintedLadyWings(){
  const O='#e98a4c', F=FORE(0.97,0.06,0.68,0.94), H=HIND(0.99), K='#1f1b19';
  const apex=(c,col)=>{ c.fillStyle=col; c.beginPath(); c.moveTo(0.6,0); c.lineTo(1.1,0); c.lineTo(1.1,0.46); c.bezierCurveTo(0.95,0.5,0.8,0.5,0.72,0.42); c.bezierCurveTo(0.66,0.32,0.66,0.15,0.6,0); c.fill(); };
  // the irregular black band across the middle of the forewing
  const median=(c,col)=>{ c.fillStyle=col; for (const [x,y,rx,ry,a] of [[0.47,0.1,0.05,0.09,0.3],[0.52,0.28,0.05,0.1,0.1],[0.53,0.43,0.07,0.05,0.5],[0.45,0.2,0.03,0.05,0]]){ c.beginPath(); c.ellipse(x,y,rx,ry,a,0,TAU); c.fill(); } };
  const fu=c=>{ c.fillStyle=O; c.fillRect(0,0,1,1);
    c.fillStyle=rgrad(c,0.0,0.36,0.34,[[0,'rgba(90,70,55,1)'],[0.6,'rgba(110,80,60,0.6)'],[1,'rgba(110,80,60,0)']]); c.fillRect(0,0,1,1);
    apex(c,K); for (const [x,y,r,ry] of [[0.83,0.1,0.045,0.03],[0.92,0.22,0.03,0.024],[0.74,0.24,0.05,0.026],[0.92,0.08,0.022,0.018],[0.85,0.36,0.025,0.02],[0.96,0.34,0.018,0.016]]) dot(c,x,y,r,'#f4f0e8',ry);
    median(c,K); dot(c,0.6,0.62,0.055,K,0.045); dot(c,0.4,0.7,0.045,K,0.035);
    veins(c,F,'rgba(60,40,30,0.4)',0.008,9); };
  const fl=c=>{ c.fillStyle='#eaa07c'; c.fillRect(0,0,1,1); apex(c,'#7a6c52');
    for (const [x,y,r] of [[0.83,0.1,0.04],[0.92,0.22,0.03],[0.74,0.24,0.04],[0.88,0.38,0.025]]) dot(c,x,y,r,'#f6f2ea',r*0.75);
    median(c,'#2a2420'); dot(c,0.6,0.62,0.05,'#2a2420',0.04);
    dot(c,0.4,0.72,0.045,'#7a6a5a',0.04); veins(c,F,'rgba(80,60,50,0.35)',0.008,9); };
  const hu=c=>{ c.fillStyle=O; c.fillRect(0,0,1,1);
    c.fillStyle=rgrad(c,0.0,0.4,0.5,[[0,'rgba(90,72,58,1)'],[0.55,'rgba(100,78,60,0.7)'],[1,'rgba(100,78,60,0)']]); c.fillRect(0,0,1,1);
    strokeOuter(c,H,0.05,K); for (const p of along(H,5,0.07,0.08,0.92)) dot(c,p[0],p[1],0.026,K);
    for (const p of along(H,5,0.16,0.1,0.9)) dot(c,p[0],p[1],0.03,'rgba(30,25,22,0.85)',0.024);
    veins(c,H,'rgba(60,40,30,0.35)',0.008,8,[0.03,0.2]); };
  const hl=c=>{ c.fillStyle='#c4b498'; c.fillRect(0,0,1,1); const r=mulberry(9);
    for (let k=0;k<70;k++){ const x=r(), y=r(); dot(c,x,y,0.03+r()*0.05,r()<0.5?'rgba(246,242,232,0.7)':'rgba(120,95,70,0.55)',0.02+r()*0.03); }
    veins(c,H,'rgba(250,248,240,0.75)',0.012,8,[0.03,0.2]);
    for (const p of along(H,4,0.15,0.12,0.88)){ dot(c,p[0],p[1],0.042,K); dot(c,p[0],p[1],0.032,'#e8b84a'); dot(c,p[0],p[1],0.016,'#5a7fc0'); }
    strokeOuter(c,H,0.03,'rgba(90,80,70,0.8)'); };
  return { fore:wingRegion(F,fu,fl,'#3a2a20','#6a5a48'), hind:wingRegion(H,hu,hl,'#3a2a20','#6a5a48') };
}
function mothWings(){   // the large yellow underwing, Noctua pronuba
  const F=MOTH_FORE, H=HIND(0.98);
  const fu=c=>{ c.fillStyle='#8c7458'; c.fillRect(0,0,1,1); const r=mulberry(12);
    for (let k=0;k<160;k++) dot(c,r(),r(),0.01+r()*0.025,r()<0.5?'rgba(70,55,40,0.3)':'rgba(170,150,120,0.25)',0.008+r()*0.01);
    c.strokeStyle='rgba(60,45,32,0.7)'; c.lineWidth=0.014; for (const u of [0.3,0.62]){ c.beginPath(); c.moveTo(u,0.06); c.bezierCurveTo(u+0.05,0.35,u-0.04,0.6,u+0.04,0.9); c.stroke(); }
    c.strokeStyle='rgba(200,180,150,0.7)'; c.lineWidth=0.012; c.beginPath(); c.ellipse(0.4,0.32,0.05,0.04,0,0,TAU); c.stroke(); c.beginPath(); c.ellipse(0.55,0.42,0.045,0.08,0.2,0,TAU); c.stroke();
    dot(c,0.9,0.16,0.025,'#2a2018'); strokeOuter(c,F,0.03,'rgba(70,55,40,0.6)'); };
  const fl=c=>{ c.fillStyle='#9a8466'; c.fillRect(0,0,1,1); c.fillStyle=rgrad(c,0.2,0.6,0.5,[[0,'rgba(60,45,35,0.6)'],[1,'rgba(60,45,35,0)']]); c.fillRect(0,0,1,1); dot(c,0.88,0.16,0.022,'#2a2018'); };
  const hu=c=>{ c.fillStyle='#eea72a'; c.fillRect(0,0,1,1); c.fillStyle=rgrad(c,0.0,0.3,0.3,[[0,'rgba(120,90,50,0.7)'],[1,'rgba(120,90,50,0)']]); c.fillRect(0,0,1,1);
    strokeOuter(c,H,0.2,'#1a1614'); strokeOuter(c,H,0.03,'#d8952a'); };
  const hl=c=>{ c.fillStyle='#e0b25a'; c.fillRect(0,0,1,1); strokeOuter(c,H,0.12,'rgba(40,32,26,0.6)'); };
  return { fore:wingRegion(F,fu,fl,'#5a4632'), hind:wingRegion(H,hu,hl,'#2a2018','#7a6040') };
}
/** clear wings with their veins, and the blur copy on the right */
function clearWings(sh,{membrane,vein,costa,blur,stigma=null,amber=null,cross=26,longs=6}){
  const upper=c=>{ c.fillStyle=membrane; c.fillRect(0,0,1,1);
    if (amber){ c.fillStyle=rgrad(c,0.0,0.3,0.26,[[0,amber],[1,'rgba(232,144,42,0)']]); c.fillRect(0,0,1,1); }
    c.strokeStyle=vein; c.lineWidth=0.006; const L=[];
    for (let k=0;k<longs;k++){ const v=lerp(0.06,0.85,k/(longs-1)); L.push(v); c.beginPath(); c.moveTo(0.02,lerp(0.3,0.55,k/(longs-1))); c.bezierCurveTo(0.3,v,0.7,v*0.9,1.0,v*0.75); c.stroke(); }
    const r=mulberry(longs*7+cross);
    c.lineWidth=0.004; for (let k=0;k<cross;k++){ const u=0.05+0.93*k/cross; for (let j=0;j<longs-1;j++){ const t=u+(r()-0.5)*0.02; c.beginPath(); c.moveTo(t,lerp(L[j],L[j]*0.75,t)); c.lineTo(t+(r()-0.5)*0.015,lerp(L[j+1],L[j+1]*0.75,t)); c.stroke(); } }
    c.strokeStyle=costa; c.lineWidth=0.018; c.beginPath(); c.moveTo(0.02,0.3); c.bezierCurveTo(0.3,0.05,0.7,0.03,0.98,0.09); c.stroke();
    if (stigma){ c.fillStyle=stigma; c.save(); c.translate(0.86,0.075); c.rotate(0.05); c.fillRect(-0.035,-0.014,0.07,0.032); c.restore(); } };
  const ghost=c=>{ c.fillStyle=blur; c.fillRect(0,0,1,1); };
  return wingRegion(sh,upper,ghost,null,null);
}

/* ---------------- bodies ---------------- */
function wing(g,seg,side,hx,hy,hz,span,zf,chord,uv,half,w=0){
  const s=side, x0=s*hx, x1=s*(hx+span), z0=zf, z1=zf-chord;
  const A=[x0,hy,z0], B=[x1,hy,z0], C=[x1,hy,z1], D=[x0,hy,z1];
  const u0=half*0.5, ua=uv(u0,0), ub=uv(u0+0.5,0), uc=uv(u0+0.5,1), ud=uv(u0,1);
  g.part(seg,[x0,hy,hz],w);
  if (s>0){ g.tri(A,B,C,WHITE,null,[ua,ub,uc]); g.tri(A,C,D,WHITE,null,[ua,uc,ud]); }
  else { g.tri(A,C,B,WHITE,null,[ua,uc,ub]); g.tri(A,D,C,WHITE,null,[ua,ud,uc]); }
}
const cf=c=>typeof c==='function'?c:()=>c;
/** a butterfly's or moth's body, in mm × o.s; o: thorax, head, eye, ant, antTip, leg (colours or functions), abd(z, ny, nx) */
function lepBody(g,o){
  const s=o.s*MM, P=(x,y,z)=>[x*s,y*s,z*s], hairy=o.hairy||1;
  g.part(0);
  g.ellipsoid(P(0,0,0),[1.9*s*hairy,2.1*s*hairy,3.1*s],cf(o.thorax),6,10);
  g.ellipsoid(P(0,0.1,3.9),[1.45*s*hairy,1.45*s*hairy,1.35*s],cf(o.head),5,8);
  for (const k of [-1,1]) g.ellipsoid(P(k*1.1,0.3,4.4),[0.85*s,0.95*s,0.9*s],cf(o.eye),4,7);
  // the palps and the coiled proboscis under the head
  g.ellipsoid(P(0,-0.9,4.6),[0.5*s,0.6*s,0.7*s],cf(o.head),3,5);
  for (const k of [-1,1]){ const a=P(k*0.5,1.0,4.8), b=P(k*3.4*o.antSpread,3.6*o.antUp,4.8+11*o.antLen);
    g.limb(a,b,0.17*s,0.13*s,cf(o.ant)(),4); if (o.club) g.ellipsoid(b,[0.42*s,0.42*s,1.1*s],cf(o.antTip),3,5); }
  // three pairs of legs, the front pair short and held up against the body
  for (const k of [-1,1]) for (const [z,dz,front] of [[1.8,1.6,1],[0.3,0.6,0],[-1.2,-1.4,0]]){
    const a=P(k*0.8,-1.4,z), m=P(k*2.5,-1.2,z+dz*0.5), b=front?P(k*1.6,-2.4,z+2.0):P(k*3.4,-o.foot,z+dz);
    g.limb(a,m,0.24*s,0.2*s,cf(o.leg)(),4); g.limb(m,b,0.2*s,0.12*s,cf(o.leg)(),4); }
  g.part(4,P(0,0,-2.0));
  const st=[[-1.6,1.25,1.35,-0.1],[-3.5,1.55,1.6,-0.25],[-7,1.6,1.65,-0.45],[-11,1.35,1.45,-0.65],[-14,0.95,1.05,-0.8],[-15.8,0.45,0.5,-0.85]]
    .map(([z,w,h,y])=>[z*s*o.abdLen,w*s*o.abdW,h*s*o.abdW,y*s]);
  g.loft(st,10,o.abd,null,P(0,-0.85,-16.4*o.abdLen));
}
function lepKind(name,max,o,wings,dims){
  const g=new Geo(); lepBody(g,o);
  const s=o.s*MM;
  for (const side of [-1,1]){
    wing(g,2,side,dims.hx*s,dims.hy*s-0.00002,dims.hz*s,dims.hs*MM,dims.hzf*MM,dims.hc*MM,wings.hind,0);
    wing(g,1,side,dims.hx*s,dims.hy*s,dims.hz*s,dims.fs*MM,dims.fzf*MM,dims.fc*MM,wings.fore,0); }
  const k=makeKind({geo:g,deform:DEFORM,max,transparent:true,name}); undersides(k);
  k.foot=o.foot*s; return k;
}
const ringCol=(a,b,split)=>(z,ny)=>ny>split?a:b;

function beeKind(name,max,o){
  const g=new Geo(), s=o.s*MM, P=(x,y,z)=>[x*s,y*s,z*s];
  g.part(0);
  g.ellipsoid(P(0,0.3,0.6),[2.0*s,2.0*s,2.3*s],cf(o.thorax),6,10);
  g.ellipsoid(P(0,0.0,3.3),[1.6*s,1.75*s,1.05*s],cf(o.head),5,8);
  for (const k of [-1,1]) g.ellipsoid(P(k*1.2,0.25,3.35),[0.62*s,1.35*s,0.9*s],cf(o.eye),4,7);
  for (const k of [-1,1]){ const a=P(k*0.45,0.8,4.1), m=P(k*0.95,1.9,5.2), b=P(k*1.5,1.5,6.6);
    g.limb(a,m,0.16*s,0.14*s,o.ant,4); g.limb(m,b,0.14*s,0.12*s,o.ant,4); }
  for (const k of [-1,1]) for (const [z,dz,hind] of [[1.6,1.6,0],[0.6,0,0],[-0.4,-2.0,1]]){
    const a=P(k*0.9,-1.4,z), m=P(k*2.3,-1.9,z+dz*0.4), b=P(k*(hind?2.4:2.9),-o.foot,z+dz);
    g.limb(a,m,0.3*s,0.24*s,o.leg,4); g.limb(m,b,(hind?0.42:0.22)*s,(hind?0.3:0.13)*s,o.leg,4);
    if (hind&&o.pollen) g.ellipsoid([(m[0]+b[0])/2,(m[1]+b[1])/2,(m[2]+b[2])/2],[0.55*s,0.55*s,0.7*s],o.pollen,3,6); }
  g.part(4,P(0,0,-1.3));
  const st=[[-1.2,0.7,0.7,0.0],[-1.8,1.6,1.5,-0.1],[-3.2,2.1,1.95,-0.3],[-5,2.15,2.0,-0.5],[-6.8,1.85,1.75,-0.7],[-8.2,1.2,1.15,-0.85],[-9.1,0.4,0.4,-0.95]]
    .map(([z,w,h,y])=>[z*s,w*s,h*s,y*s]);
  g.loft(st,10,o.abd,null,P(0,-0.95,-9.5));
  const wf=o.wings.fore, wh=o.wings.hind;
  for (const side of [-1,1]){
    wing(g,2,side,0.9*s,1.95*s,-0.4*s,6.4*s,-0.1*s,2.4*s,wh,0);
    wing(g,1,side,0.9*s,2.05*s,1.4*s,9.0*s,1.9*s,3.3*s,wf,0);
    for (const f of [0.08,0.36,0.64,0.92]){ wing(g,6,side,0.9*s,1.95*s,-0.4*s,6.4*s,-0.1*s,2.4*s,wh,1,f); wing(g,5,side,0.9*s,2.05*s,1.4*s,9.0*s,1.9*s,3.3*s,wf,1,f); } }
  const k=makeKind({geo:g,deform:DEFORM,max,transparent:true,name}); k.foot=o.foot*s; return k;
}
function dragonflyKind(name,max,o){
  const g=new Geo(), s=MM, P=(x,y,z)=>[x*s,y*s,z*s];
  g.part(0);
  // the thorax, sloping back, and the head with its two great eyes meeting on top
  g.loft([[0.2,1.6,1.8,0.2],[1.5,2.5,2.9,0.6],[4,2.7,3.3,0.6],[6.5,2.5,3.0,0.2],[8.2,1.7,2.0,-0.3],[9.0,1.0,1.2,-0.4]].map(([z,w,h,y])=>[z*s,w*s,h*s,y*s]),10,o.thorax,P(0,0.2,-0.3),P(0,-0.4,9.3));
  for (const k of [-1,1]) g.ellipsoid(P(k*1.75,1.1,11.0),[2.25*s,2.5*s,2.25*s],cf(o.eye),6,10);
  g.ellipsoid(P(0,-0.6,12.5),[2.0*s,1.6*s,1.0*s],cf(o.face),4,8);
  g.ellipsoid(P(0,-1.6,12.0),[1.3*s,0.8*s,1.0*s],cf(o.face),3,6);
  for (const k of [-1,1]) for (const [z,dz] of [[7.5,2.5],[5.5,1.0],[3.5,-0.5]]){
    const a=P(k*1.2,-2.4,z), m=P(k*3.0,-3.0,z+dz*0.3), b=P(k*2.4,-o.foot,z+dz);
    g.limb(a,m,0.28*s,0.22*s,o.leg,4); g.limb(m,b,0.2*s,0.12*s,o.leg,4); }
  g.part(4,P(0,0.2,-0.3));
  const st=[[-0.3,1.4,1.5,0.2],[-2.5,1.3,1.3,0.2],[-4.5,1.6,1.25,0.15],[-9,2.35,1.3,0.1],[-15,2.5,1.25,0.05],[-20,2.1,1.1,0.0],[-24,1.45,0.95,0.0],[-26.5,0.9,0.75,0.0],[-28,0.55,0.55,0.05]]
    .map(([z,w,h,y])=>[z*s,w*s,h*s,y*s]);
  g.loft(st,10,o.abd,null,P(0,0.05,-28.6));
  for (const k of [-1,1]) g.limb(P(k*0.3,0.2,-28.2),P(k*0.4,0.1,-30),0.22*s,0.1*s,o.leg,4);
  for (const side of [-1,1]){
    wing(g,2,side,1.0*s,2.85*s,2.0*s,29*s,3.2*s,10.5*s,o.wings.hind,0);
    wing(g,1,side,1.0*s,2.95*s,6.0*s,30*s,7.8*s,7.6*s,o.wings.fore,0);
    for (const f of [0.1,0.37,0.63,0.9]){ wing(g,6,side,1.0*s,2.85*s,2.0*s,29*s,3.2*s,10.5*s,o.wings.hind,1,f); wing(g,5,side,1.0*s,2.95*s,6.0*s,30*s,7.8*s,7.6*s,o.wings.fore,1,f); } }
  const k=makeKind({geo:g,deform:DEFORM,max,transparent:true,name}); k.foot=o.foot*s; return k;
}

/* ================= the module =================
   create(habitat, opts) makes the groups butterflies, bees, moths, dragonflies and fireflies (or those in opts.only).
   Butterflies and bees live on habitat.flowers and moths at habitat.lamps; their numbers follow what the habitat
   offers (about one butterfly and one bee for every three flower heads, three moths for each lamp within 25 m).
   Dragonflies and fireflies need the testbench's pond and reeds and are not made without them. Positions are kept
   in the habitat's local frame; shift(dx, dz) moves them with the anchor and setHabitat re-homes them. The update
   makes no allocations and looks at the flowers only through a grid of 4 m cells, when a creature chooses where to
   go next. */
const CELL=4, gk=(ix,iz)=>(ix+4096)*8192+(iz+4096);
const BEE_KINDS=new Set(['lavender','wild','valerian','geranium','petunia','pot','poppy','daisy','marigold','scabious']);
// how far the top of a testbench flower stands above the point the testbench gives for it
const TOP={lavender:0.01,poppy:0.009,daisy:0.009,marigold:0.01,scabious:0.002};
// the species of each butterfly in turn, so that any number of them has a fair mixture
const SEQ=[2,3,1,2,0,3,2,1,2,3,0,1,2,3], NB=SEQ.length, NHONEY=9, NCARP=2, NMOTH=12;

export function create(habitat, opts={}){
  const only=opts.only?new Set(opts.only):null, want=k=>!only||only.has(k);
  let H=habitat;
  const parent=H.parent||H.scene;
  const C=h=>hex(h);
  const T=new THREE.Vector3(), J=new THREE.Vector3(), A4=new Float32Array(4), B4=new Float32Array(4);
  const setA=(a,b,c,d)=>{ A4[0]=a; A4[1]=b; A4[2]=c; A4[3]=d; return A4; }, setB=(a,b,c,d)=>{ B4[0]=a; B4[1]=b; B4[2]=c; B4[3]=d; return B4; };
  const ref={x:0,z:0};   // where the player was last seen, about which counts and re-homing are reckoned

  /* ---------- the flowers, indexed by cells ---------- */
  let FL=[], busy=new Uint8Array(0), beeIdx=[], gridAll=new Map(), gridBee=new Map();
  function grid(idx){ const g=new Map(); for (const i of idx){ const f=FL[i], k=gk(Math.floor(f.x/CELL),Math.floor(f.z/CELL)); let a=g.get(k); if (!a){ a=[]; g.set(k,a); } a.push(i); } return g; }
  function indexFlowers(){
    FL=H.flowers||[]; busy=new Uint8Array(FL.length); beeIdx=[];
    const all=[]; for (let i=0;i<FL.length;i++){ all.push(i); if (BEE_KINDS.has(FL[i].kind)) beeIdx.push(i); }
    gridAll=grid(all); gridBee=grid(beeIdx);
  }
  const top=f=>f.y+(TOP[f.kind]||0);
  /** a free flower between rMin and rMax of (x, z), chosen at random, or -1 */
  function pickNear(g,x,z,rMax,rMin=0){
    let n=0, ch=-1; const x0=Math.floor((x-rMax)/CELL), x1=Math.floor((x+rMax)/CELL), z0=Math.floor((z-rMax)/CELL), z1=Math.floor((z+rMax)/CELL);
    for (let ix=x0;ix<=x1;ix++) for (let iz=z0;iz<=z1;iz++){ const a=g.get(gk(ix,iz)); if (!a) continue;
      for (let k=0;k<a.length;k++){ const i=a[k]; if (busy[i]) continue; const f=FL[i], d=Math.hypot(f.x-x,f.z-z); if (d>rMax||d<rMin) continue; n++; if (R()*n<1) ch=i; } }
    return ch;
  }
  /** a free flower anywhere in the list (or in all of them), by a few tries at random, or -1 */
  function pickAny(list){ const n=list?list.length:FL.length; for (let k=0;k<24&&n;k++){ const i=list?list[(R()*n)|0]:(R()*n)|0; if (!busy[i]) return i; } return -1; }
  /** the flower standing at (x, y, z), as a new habitat gives it, or -1 */
  function flowerAt(g,x,y,z){ const a=g.get(gk(Math.floor(x/CELL),Math.floor(z/CELL))); if (!a) return -1;
    for (let k=0;k<a.length;k++){ const f=FL[a[k]]; if (Math.abs(f.x-x)<0.03&&Math.abs(f.z-z)<0.03&&Math.abs(top(f)-y)<0.08) return a[k]; } return -1; }
  const take=i=>{ if (i>=0) busy[i]=1; return i; }, free=i=>{ if (i>=0&&i<busy.length) busy[i]=0; return -1; };
  const floorAt=(x,z,y)=>{ const s=H.surface?H.surface(x,z,y+0.3):null; return s==null?H.ground(x,z):s; };
  const inRange=(x,z,m=1)=>Math.hypot(x-ref.x,z-ref.z)<H.radius*m;
  indexFlowers();

  const made={};
  /* ---------- butterflies ---------- */
  const K_='#1d1b19';
  let SPECIES=[], bf=[], nB=0;
  if (want('butterflies')){
    SPECIES=[
      { name:'swallowtail', hz:6, speed:1.5, jit:0.55, glide:true, flutterFeed:true, opens:0.5, size:1.35,
        kind:lepKind('swallowtail',4,{s:1.35,thorax:(ct,ph)=>Math.abs(Math.cos(ph))>0.8&&ct<0.6?C('#e8cf5a'):C(K_),head:C(K_),eye:C('#2b2a26'),ant:C(K_),antTip:C(K_),leg:C('#2a2622'),
          abd:(z,ny,nx)=>ny>0.55?C(K_):Math.abs(nx)>0.85?C('#2e2a20'):C('#e6cc5c'),club:true,antSpread:1,antUp:1,antLen:1,abdLen:1.05,abdW:1,foot:4.0},swallowtailWings(),
          {hx:1.6,hy:1.6,hz:0,fs:36,fzf:4.5,fc:21,hs:29,hzf:1,hc:30}) },
      { name:'cleopatra', hz:9, speed:1.8, jit:0.6, glide:false, opens:0, size:1.1,
        kind:lepKind('cleopatra',4,{s:1.1,thorax:C('#c9c6a0'),head:C('#b8a57a'),eye:C('#4a4a38'),ant:C('#c87a5a'),antTip:C('#b0603a'),leg:C('#c8a080'),abd:(z,ny)=>ny>0.4?C('#7a7458'):C('#d8d6a6'),club:true,antSpread:0.9,antUp:1,antLen:0.95,abdLen:1,abdW:0.95,foot:4.0},cleopatraWings(),
          {hx:1.6,hy:1.6,hz:0,fs:28,fzf:3.8,fc:18,hs:23,hzf:0.8,hc:20}) },
      { name:'small white', hz:11, speed:1.3, jit:1.0, glide:false, opens:0.55, size:0.95,
        kind:lepKind('small white',6,{s:0.95,thorax:C('#3a3a3c'),head:C('#3a3a3c'),eye:C('#5a5a40'),ant:(()=>C('#e8e4da')),antTip:C('#3a3a3a'),leg:C('#b0aca0'),abd:(z,ny)=>ny>0.2?C('#3c3c40'):C('#e6e2d6'),club:true,antSpread:0.9,antUp:1,antLen:0.9,abdLen:0.95,abdW:0.95,foot:4.0},smallWhiteWings(),
          {hx:1.6,hy:1.6,hz:0,fs:23,fzf:3.2,fc:15,hs:19,hzf:0.7,hc:17}) },
      { name:'painted lady', hz:10, speed:2.2, jit:0.45, glide:true, opens:1, size:1.15,
        kind:lepKind('painted lady',4,{s:1.15,thorax:C('#5a4a3a'),head:C('#4a3a2e'),eye:C('#3a3026'),ant:C('#2a2420'),antTip:C('#e8e0d0'),leg:C('#8a7a6a'),abd:(z,ny)=>ny>0.2?C('#5c4a38'):C('#b8a68e'),club:true,antSpread:0.9,antUp:1,antLen:0.95,abdLen:1,abdW:1,foot:4.0},paintedLadyWings(),
          {hx:1.6,hy:1.6,hz:0,fs:29,fzf:3.8,fc:19,hs:22,hzf:0.8,hc:20}) },
    ];
    const seen=[0,0,0,0];
    for (let k=0;k<NB;k++){ const sp=SPECIES[SEQ[k]];
      bf.push({sp,i:seen[SEQ[k]]++,active:false,p:new THREE.Vector3(),v:new THREE.Vector3(),rp:new THREE.Vector3(),tg:new THREE.Vector3(),fi:-1,mode:'fly',after:'feed',landing:false,
        timer:0,yaw:R()*TAU,pitch:0.3,phase:R()*TAU,seed:R()*100,fa:0.5,ha:0.5,ab:0,glideT:rnd(1,3),gliding:0,openT:rnd(2,6),open:0,
        chase:{c:new THREE.Vector3(),a:0},cc:null,chaseK:0,chaseT:0,chaseCool:rnd(5,15),F:new THREE.Vector3(0,0,1),U:UP.clone()}); }
    made.butterflies=SPECIES.map(s=>s.kind);
  }
  function setTarget(b,mode){
    b.fi=free(b.fi); b.landing=false; b.mode='fly';
    if (mode==='flower'||mode==='roost'){
      let i=pickNear(gridAll,b.p.x,b.p.z,mode==='roost'?10:6,0.3); if (i<0) i=pickAny(null);
      if (i>=0){ b.fi=take(i); const f=FL[i]; b.tg.set(f.x,top(f)+b.sp.kind.foot,f.z); b.landing=true; b.after=mode==='roost'?'roost':'feed'; return; }
    } else if (mode==='bask'){ // a sunny place on the ground or a low wall near where it is
      for (let k=0;k<5;k++){ const a=R()*TAU, d=rnd(1,4), x=b.p.x+Math.cos(a)*d, z=b.p.z+Math.sin(a)*d;
        if (!inRange(x,z,0.9)||(H.shoreDist&&H.shoreDist(x,z)<0.5)) continue;
        const y=floorAt(x,z,b.p.y+1.2); if (y>b.p.y+1.2||y<H.ground(x,z)-0.05) continue;
        b.tg.set(x,y+b.sp.kind.foot,z); b.landing=true; b.after='bask'; return; }
    }
    // otherwise wander, back towards the player if it has strayed
    let x=b.p.x+rnd(-3,3), z=b.p.z+rnd(-3,3);
    if (!inRange(x,z,0.7)){ x=lerp(b.p.x,ref.x,0.4); z=lerp(b.p.z,ref.z,0.4); }
    b.tg.set(x,H.ground(x,z)+rnd(0.4,2.2),z);
  }
  /** a butterfly placed at once at rest on a free flower, or false if there is none */
  function seedButterfly(b){
    b.fi=free(b.fi); let i=pickNear(gridAll,ref.x,ref.z,H.radius*0.8); if (i<0) i=pickAny(null); if (i<0) return false;
    b.fi=take(i); const f=FL[i]; b.p.set(f.x,top(f)+b.sp.kind.foot,f.z); b.rp.copy(b.p); b.tg.copy(b.p); b.v.set(0,0,0);
    b.mode='feed'; b.landing=false; b.timer=rnd(2,10); b.fa=b.ha=1.47; return true;
  }
  function lepUpdate(dt,ctx){
    const t=ctx.t, night=ctx.daylight<0.3, P=ctx.player;
    for (let k=0;k<nB;k++){ const b=bf[k], sp=b.sp;
      const near=Math.hypot(P.x-b.p.x,P.z-b.p.z)<1.5&&Math.abs(P.y+1-b.p.y)<2;
      if (b.mode==='fly'||b.mode==='chase'){
        b.phase+=TAU*sp.hz*dt*(b.landing&&b.p.distanceTo(b.tg)<0.12?1.4:1);
        if (b.mode==='chase'){ // two of a kind spiral up round each other
          b.chaseT-=dt; const o=b.cc; if (b.chaseK===0){ o.c.y+=0.35*dt; o.a+=dt*5.5; }
          T.set(o.c.x+Math.cos(o.a+b.chaseK*Math.PI)*0.22,o.c.y+Math.sin(o.a*1.7+b.chaseK)*0.08,o.c.z+Math.sin(o.a+b.chaseK*Math.PI)*0.22);
          b.v.lerp(J.subVectors(T,b.p).multiplyScalar(8),ease(6,dt)); b.p.addScaledVector(b.v,dt);
          if (b.chaseT<=0){ b.chaseCool=rnd(12,30); setTarget(b,R()<0.6?'flower':'wander'); }
        } else {
          T.subVectors(b.tg,b.p); const d=T.length();
          const slow=b.landing?clamp(d/0.45,0.18,1):1, jA=sp.jit*(b.landing?clamp(d/0.35,0,1):1);
          J.set(Math.sin(t*1.7+b.seed)+0.5*Math.sin(t*4.3+b.seed*1.7),0.8*Math.sin(t*2.3+b.seed*2.1)+0.5*Math.sin(t*5.9+b.seed),Math.sin(t*1.9+b.seed*3.1)+0.5*Math.sin(t*3.7+b.seed*0.7)).multiplyScalar(jA);
          T.multiplyScalar(sp.speed*slow/Math.max(d,1e-3)).add(J);
          b.v.lerp(T,ease(b.landing&&d<0.3?8:3.5,dt)); b.p.addScaledVector(b.v,dt);
          if (b.landing&&d<0.025){ b.p.copy(b.tg); b.v.set(0,0,0); b.mode=b.after; b.timer=b.after==='feed'?rnd(3,9):b.after==='bask'?rnd(4,12):1e9; b.landing=false;
            if (b.after==='bask'&&H.sun) b.yaw=Math.atan2(-H.sun.x,-H.sun.z)+rnd(-0.4,0.4); }
          else if (!b.landing&&d<0.3) setTarget(b,night?'roost':R()<0.65?'flower':R()<0.5?'bask':'wander');
          b.timer-=dt; if (!b.landing&&b.timer<0){ b.timer=rnd(2,5); setTarget(b,night?'roost':'flower'); }
          if (night&&b.after!=='roost') setTarget(b,'roost');
        }
        if (!b.landing){ const g=floorAt(b.p.x,b.p.z,b.p.y)+0.06; if (b.p.y<g){ b.p.y=g; b.v.y=Math.abs(b.v.y)*0.5; } }
        // the wingbeat, with glides between bursts for the swallowtail and the painted lady
        if (sp.glide){ b.glideT-=dt; if (b.glideT<0){ if (b.gliding>0){ b.gliding=0; b.glideT=rnd(0.8,2.5); } else { b.gliding=rnd(0.3,0.8); b.glideT=b.gliding; } } }
        const gl=b.gliding>0&&!b.landing;
        b.fa=gl?lerp(b.fa,0.12,ease(10,dt)):0.55+0.88*Math.sin(b.phase);
        b.ha=gl?lerp(b.ha,0.08,ease(10,dt)):0.5+0.82*Math.sin(b.phase-0.4);
        const hv=Math.hypot(b.v.x,b.v.z); if (hv>0.05) b.yaw+=wrap(Math.atan2(b.v.x,b.v.z)-b.yaw)*ease(7,dt);
        b.pitch=lerp(b.pitch,clamp(0.3+b.v.y*0.25,-0.2,0.7),ease(5,dt));
        b.rp.copy(b.p); if (!gl) b.rp.y+=0.006*sp.size*Math.cos(b.phase);
        b.ab=-0.05+0.08*Math.sin(b.phase+1);
        // pairs of a kind chase now and then
        if (b.mode==='fly'&&!night){ b.chaseCool-=dt;
          if (b.chaseCool<0) for (let j=0;j<nB;j++){ const o=bf[j]; if (o===b||o.sp!==sp||o.mode!=='fly'||o.chaseCool>=0||o.p.distanceTo(b.p)>=1.2) continue;
            b.chase.c.copy(b.p).add(o.p).multiplyScalar(0.5); b.chase.a=0; b.cc=o.cc=b.chase;   // they share one centre while the chase lasts
            b.mode=o.mode='chase'; b.chaseK=0; o.chaseK=1; b.chaseT=o.chaseT=rnd(4,6); b.landing=o.landing=false; b.fi=free(b.fi); o.fi=free(o.fi); break; } }
      } else { // at rest: feeding, basking or roosting
        b.timer-=dt; b.v.set(0,0,0); b.pitch=lerp(b.pitch,b.mode==='roost'?-0.25:0.0,ease(4,dt));
        if (b.mode==='feed'){
          if (sp.flutterFeed){ b.phase+=TAU*8*dt; b.fa=0.95+0.4*Math.sin(b.phase); b.ha=0.8+0.25*Math.sin(b.phase-0.4); }
          else { b.openT-=dt; if (b.openT<0){ b.open=b.open?0:1; b.openT=b.open?rnd(0.8,2):rnd(3,7); }
            const tgt=b.open&&sp.opens?lerp(1.45,0.35,sp.opens):1.47; b.fa=lerp(b.fa,tgt,ease(6,dt)); b.ha=lerp(b.ha,tgt-0.03,ease(6,dt)); }
          b.yaw+=0.25*Math.sin(t*0.5+b.seed)*dt;
          if (night) b.timer=Math.min(b.timer,0.5);
        } else if (b.mode==='bask'){ const tgt=sp.opens>0.4||sp.name==='swallowtail'?-0.04:1.47; b.fa=lerp(b.fa,tgt,ease(4,dt)); b.ha=lerp(b.ha,tgt,ease(4,dt));
          if (night) b.timer=-1;
        } else { b.fa=lerp(b.fa,1.5,ease(3,dt)); b.ha=lerp(b.ha,1.48,ease(3,dt)); if (!night&&b.timer>30) b.timer=rnd(0,30); }
        b.ab=-0.04;
        if (near || b.timer<0){
          if (b.mode==='roost'&&night&&!near){ b.timer=1e9; }
          else { b.mode='fly'; b.v.set(rnd(-0.5,0.5),0.9,rnd(-0.5,0.5)); b.timer=rnd(2,5);
            if (near){ b.tg.set(b.p.x+(b.p.x-P.x)*1.5,b.p.y+1,b.p.z+(b.p.z-P.z)*1.5); b.fi=free(b.fi); b.landing=false; }
            else setTarget(b,night?'roost':R()<0.75?'flower':'bask'); } }
        b.rp.copy(b.p);
      }
      b.F.set(Math.sin(b.yaw)*Math.cos(b.pitch),Math.sin(b.pitch),Math.cos(b.yaw)*Math.cos(b.pitch));
      sp.kind.set(b.i,b.rp,b.F,UP,1,setA(b.fa,b.ha,0,b.ab),setB(0,0,0,0));
    }
  }

  /* ---------- bees ---------- */
  let honey=null, carp=null; const bees=[]; let nH=0, nC=0;
  if (want('bees')){
    const honeyWings={fore:clearWings(BEE_FORE,{membrane:'rgba(214,220,226,0.26)',vein:'rgba(70,50,30,0.8)',costa:'rgba(80,55,30,0.9)',blur:'rgba(220,225,232,0.11)',cross:5,longs:4}),
      hind:clearWings(BEE_HIND,{membrane:'rgba(214,220,226,0.24)',vein:'rgba(70,50,30,0.7)',costa:'rgba(80,55,30,0.8)',blur:'rgba(220,225,232,0.09)',cross:3,longs:3})};
    const carpWings={fore:clearWings(BEE_FORE,{membrane:'rgba(52,34,82,0.86)',vein:'rgba(20,14,26,0.9)',costa:'rgba(20,14,26,1)',blur:'rgba(46,30,72,0.22)',cross:5,longs:4}),
      hind:clearWings(BEE_HIND,{membrane:'rgba(58,40,90,0.82)',vein:'rgba(20,14,26,0.9)',costa:'rgba(20,14,26,1)',blur:'rgba(46,30,72,0.18)',cross:3,longs:3})};
    honey=beeKind('honeybee',NHONEY,{s:1,thorax:(ct)=>ct>0.2?C('#6e5434'):C('#8a7048'),head:C('#2e2418'),eye:C('#2a221c'),ant:C('#241c14'),leg:C('#2c2218'),pollen:C('#e2a43c'),
      abd:(z,ny)=>{ const zz=-z/MM, band=((zz-1.8)/1.3)|0; if (zz<2) return C('#7a5a34'); return (band%2===0)?(ny>-0.2?C('#c4862e'):C('#a8742a')):C('#3a2818'); },wings:honeyWings,foot:3.2});
    carp=beeKind('carpenter bee',NCARP,{s:2.05,thorax:(ct)=>ct>0.3?C('#34303a'):C('#221f26'),head:C('#1e1b22'),eye:C('#2a2630'),ant:C('#18161a'),leg:C('#1e1b20'),pollen:null,abd:(z,ny,nx)=>ny>0.5?C('#3d3852'):ny>-0.2?C('#2b2836'):C('#1c1a22'),wings:carpWings,foot:3.2});
    for (let i=0;i<NHONEY;i++) bees.push({kind:honey,i,carp:false});
    for (let i=0;i<NCARP;i++) bees.push({kind:carp,i,carp:true});
    for (const b of bees) Object.assign(b,{active:false,visible:true,p:new THREE.Vector3(),v:new THREE.Vector3(),rp:new THREE.Vector3(),fi:-1,mode:'fly',timer:0,yaw:R()*TAU,
      seed:R()*100,F:new THREE.Vector3(),hov:new THREE.Vector3(),con:new THREE.Vector3(),out:new THREE.Vector3()});
    made.bees=[honey,carp];
  }
  /** the bee's next flower: most often one close to the last, otherwise any near it; false if there is none */
  function beeNext(b,anywhere=false){
    const last=b.fi>=0?FL[b.fi]:null; b.fi=free(b.fi);
    let i=-1;
    if (!anywhere&&last&&R()<0.75) i=pickNear(gridBee,last.x,last.z,b.carp?1.2:0.45,0.005);
    if (i<0) i=pickNear(gridBee,b.p.x,b.p.z,8); if (i<0) i=pickAny(beeIdx); if (i<0) return false;
    b.fi=take(i); const f=FL[i];
    const a=R()*TAU; b.out.set(Math.cos(a),0,Math.sin(a));
    if (f.kind==='lavender') b.con.set(f.x+b.out.x*(b.carp?0.026:0.019),top(f)-0.038,f.z+b.out.z*(b.carp?0.026:0.019));
    else b.con.set(f.x,top(f)+b.kind.foot,f.z);
    b.hov.copy(b.con).addScaledVector(b.out,b.carp?0.12:0.05); b.hov.y+=b.carp?0.05:0.02;
    b.mode='fly'; return true;
  }
  function seedBee(b){ b.p.set(ref.x,0,ref.z); if (!beeNext(b,true)) return false; b.p.copy(b.con); b.rp.copy(b.p); b.v.set(0,0,0); b.mode='feed'; b.timer=rnd(0.5,3); return true; }
  function beeUpdate(dt,ctx){
    const t=ctx.t, gone=ctx.daylight<0.25, P=ctx.player;
    for (let k=0;k<bees.length;k++){ const b=bees[k]; if (!b.active) continue;
      if (gone){ b.visible=false; b.kind.hide(b.i); continue; }
      if (!b.visible){ b.visible=true; if (!beeNext(b,true)){ b.kind.hide(b.i); continue; } b.p.copy(b.hov); b.p.y+=1; }
      let flying=true;
      if (b.mode==='fly'){ T.subVectors(b.hov,b.p); const d=T.length(), sp=b.carp?1.6:1.1;
        J.set(Math.sin(t*7+b.seed),0.6*Math.sin(t*5.3+b.seed*2),Math.cos(t*6.1+b.seed)).multiplyScalar(b.carp?0.15:0.25*clamp(d/0.2,0,1));
        T.multiplyScalar(sp*clamp(d/0.15,0.15,1)/Math.max(d,1e-3)).add(J); b.v.lerp(T,ease(7,dt)); b.p.addScaledVector(b.v,dt);
        if (d<0.012){ b.mode='hover'; b.timer=b.carp?rnd(0.6,1.8):rnd(0.2,0.6); }
      } else if (b.mode==='hover'){ b.timer-=dt; b.v.multiplyScalar(1-ease(8,dt)); b.p.lerp(b.hov,ease(6,dt)); if (b.timer<0) b.mode='in'; }
      else if (b.mode==='in'){ b.p.lerp(b.con,ease(9,dt)); if (b.p.distanceTo(b.con)<0.002){ b.mode='feed'; b.timer=b.carp?rnd(1.5,4):rnd(1.2,3.5); } }
      else if (b.mode==='feed'){ flying=false; b.timer-=dt; b.p.copy(b.con); if (b.timer<0) beeNext(b); }
      if (b.mode==='feed'&&Math.hypot(P.x-b.p.x,P.z-b.p.z)<0.5&&Math.abs(P.y+1-b.p.y)<1.5) beeNext(b,true);
      const hz=flying?(b.carp?0.004:0.0025):0;
      b.rp.copy(b.p); if (flying) b.rp.y+=hz*Math.sin(t*23+b.seed)+0.5*hz*Math.sin(t*9+b.seed);
      if (flying){ const hv=Math.hypot(b.v.x,b.v.z); const wantY=b.mode==='fly'&&hv>0.15?Math.atan2(b.v.x,b.v.z):Math.atan2(-b.out.x,-b.out.z); b.yaw+=wrap(wantY-b.yaw)*ease(8,dt);
        const pt=0.3; b.F.set(Math.sin(b.yaw)*Math.cos(pt),Math.sin(pt),Math.cos(b.yaw)*Math.cos(pt));
        const ph=R()*TAU, lo=-0.7, hi=1.15;
        b.kind.set(b.i,b.rp,b.F,UP,1,setA(lerp(lo,hi,0.5+0.5*Math.sin(ph)),lerp(lo,hi,0.5+0.5*Math.sin(ph-0.2)),0.15,-0.25),setB(1,lo,hi,0));
      } else { // clinging to the spike, head in, wings folded back over the abdomen
        b.yaw=Math.atan2(-b.out.x,-b.out.z); const lav=b.fi>=0&&FL[b.fi].kind==='lavender', pt=lav?-0.55:0.05;
        b.F.set(Math.sin(b.yaw)*Math.cos(pt),Math.sin(pt),Math.cos(b.yaw)*Math.cos(pt));
        b.kind.set(b.i,b.rp,b.F,UP,1,setA(0.14,0.1,1.38+0.02*Math.sin(t*3+b.seed),-0.1+0.08*Math.sin(t*4+b.seed)),setB(0,0,0,0)); }
    }
  }

  /* ---------- moths at the lamps ---------- */
  let mothK=null; const moths=[]; let nM=0, LAMPS=[];
  if (want('moths')){
    mothK=lepKind('moth',NMOTH,{s:1.25,hairy:1.25,thorax:C('#7a6450'),head:C('#6a5442'),eye:C('#2a2420'),ant:C('#8a7660'),antTip:C('#8a7660'),leg:C('#7a6a58'),abd:(z,ny)=>ny>0.2?C('#8a7a62'):C('#a8967a'),
      club:false,antSpread:1.0,antUp:0.8,antLen:0.75,abdLen:1.05,abdW:1.3,foot:4.0},mothWings(),{hx:1.9,hy:2.2,hz:0,fs:22,fzf:4,fc:10.5,hs:17,hzf:1.0,hc:13});
    for (let i=0;i<NMOTH;i++) moths.push({i,L:null,p:new THREE.Vector3(),v:new THREE.Vector3(),rp:new THREE.Vector3(),tg:new THREE.Vector3(),rest:new THREE.Vector3(),rF:new THREE.Vector3(),rU:new THREE.Vector3(),
      mode:'rest',timer:rnd(0,3),seed:R()*100,phase:R()*TAU,F:new THREE.Vector3(),U:new THREE.Vector3(),yaw:0,fa:-0.1,ha:-0.1,sw:1.5,tuck:1});
    made.moths=[mothK];
  }
  /** the lamps within 25 m, nearest first, at most four, each with the frame of the wall it hangs on (or of its post) */
  function findLamps(){
    const list=(H.lamps||[]).map(l=>({l,d:Math.hypot(l.x-ref.x,l.z-ref.z)})).filter(o=>o.d<25).sort((a,b)=>a.d-b.d).slice(0,4);
    return list.map(({l})=>{ const L={src:l,p:new THREE.Vector3(l.x,l.y,l.z),post:!l.n,n:null,u:null,v:UP.clone(),d:0.18,wall:null};
      if (l.n){ L.n=new THREE.Vector3(l.n.x,0,l.n.z).normalize(); L.u=new THREE.Vector3().crossVectors(UP,L.n).normalize();
        // the wall face it hangs on, if the habitat has it, gives the distance to the wall and the openings to keep clear of
        for (const w of (H.walls||[])){ if (w.n.dot(L.n)<0.95) continue; T.copy(L.p).sub(w.o); const dn=T.dot(w.n), du=T.dot(w.u), dv=T.dot(w.v);
          if (dn>0&&dn<0.8&&du>-0.2&&du<w.w+0.2&&dv>-0.2&&dv<w.h+0.5){ L.d=dn; L.wall=w; break; } } }
      return L; });
  }
  /** a resting place for a moth by its lamp: on the wall beside it, clear of the lamp and of any window, or on the post below the head */
  function mothSpot(m){
    const L=m.L, foot=mothK.foot;
    if (L.post){ const a=R()*TAU, r=0.07; m.rU.set(Math.cos(a),0,Math.sin(a)); m.rest.set(L.p.x+m.rU.x*(r+foot),L.p.y-rnd(0.35,1.3),L.p.z+m.rU.z*(r+foot));
      const ra=rnd(-0.4,0.4); m.rF.set(-m.rU.z*Math.sin(ra),Math.cos(ra),m.rU.x*Math.sin(ra)); return; }
    let du=0, dv=0;
    for (let k=0;k<10;k++){ du=rnd(-0.8,0.8); dv=rnd(-0.6,0.7); if (Math.hypot(du,dv)<0.25) continue;
      const w=L.wall; if (!w) break;
      T.copy(L.p).addScaledVector(L.n,-L.d).addScaledVector(L.u,du).addScaledVector(UP,dv).sub(w.o); const uu=T.dot(w.u), vv=T.dot(w.v);
      if (uu<0.05||uu>w.w-0.05||vv<0.1||vv>w.h-0.05) continue;
      if ((w.holes||[]).some(h=>uu>h.u-0.65&&uu<h.u+h.w+0.65&&vv>h.v-0.1&&vv<h.v+h.h+0.1)) continue;   // the window and its open shutters
      break; }
    m.rest.copy(L.p).addScaledVector(L.n,foot-L.d).addScaledVector(L.u,du).addScaledVector(UP,dv);
    const ra=rnd(-0.6,0.6); m.rF.copy(UP).multiplyScalar(Math.cos(ra)).addScaledVector(L.u,Math.sin(ra)); m.rU.copy(L.n);
  }
  function seedMoth(m){ mothSpot(m); m.p.copy(m.rest); m.rp.copy(m.p); m.F.copy(m.rF); m.U.copy(m.rU); m.mode='rest'; m.timer=rnd(0,3); m.fa=-0.1; m.ha=-0.1; m.sw=1.5; m.tuck=1; }
  function mothUpdate(dt,ctx){
    const t=ctx.t, on=!!ctx.lampsOn;
    for (let k=0;k<nM;k++){ const m=moths[k], L=m.L;
      if (m.mode==='rest'){ m.timer-=dt;
        m.p.copy(m.rest); m.rp.copy(m.p); m.F.copy(m.rF); m.U.copy(m.rU);
        m.fa=lerp(m.fa,-0.1,ease(4,dt)); m.ha=lerp(m.ha,-0.1,ease(4,dt));   // the wings held as a low roof, the edges lowest
        m.tuck=lerp(m.tuck,1,ease(4,dt)); m.sw=lerp(m.sw,1.5,ease(4,dt));
        if (on&&m.timer<0){ m.mode='fly'; m.timer=rnd(4,14); if (L.n) m.v.copy(L.n).multiplyScalar(0.8); else m.v.set(0,0.6,0); m.tg.copy(L.p); }
      } else {
        m.timer-=dt; m.phase+=TAU*16*dt;
        if (m.mode==='fly'&&R()<dt*4){ J.set(rnd(-1,1),rnd(-0.6,1),rnd(-1,1)); if (L.n&&J.dot(L.n)<0.1) J.addScaledVector(L.n,0.1-J.dot(L.n)); m.tg.copy(L.p).addScaledVector(J.normalize(),rnd(0.08,0.5)); }
        T.subVectors(m.tg,m.p); const d=T.length(); T.multiplyScalar(1.8/Math.max(d,0.05)).add(J.set(Math.sin(t*9+m.seed),Math.sin(t*7+m.seed*2),Math.sin(t*8+m.seed*3)).multiplyScalar(0.8));
        m.v.lerp(T,ease(6,dt)); m.p.addScaledVector(m.v,dt);
        // the lamp itself and the wall are bumped against
        if (m.p.distanceTo(L.p)<0.13){ J.subVectors(m.p,L.p).normalize(); m.p.copy(L.p).addScaledVector(J,0.13); m.v.reflect(J).multiplyScalar(0.6); }
        if (L.n){ const dn=T.subVectors(m.p,L.p).dot(L.n)+L.d; if (dn<0.03){ m.p.addScaledVector(L.n,0.03-dn); const vn=m.v.dot(L.n); if (vn<0) m.v.addScaledVector(L.n,-2*vn); } }
        const hv=Math.hypot(m.v.x,m.v.z); if (hv>0.05) m.yaw+=wrap(Math.atan2(m.v.x,m.v.z)-m.yaw)*ease(10,dt);
        const pt=0.35; m.F.set(Math.sin(m.yaw)*Math.cos(pt),Math.sin(pt),Math.cos(m.yaw)*Math.cos(pt)); m.U.copy(UP);
        m.fa=0.5+0.9*Math.sin(m.phase); m.ha=0.45+0.85*Math.sin(m.phase-0.4); m.sw=0.15; m.tuck=0; m.rp.copy(m.p);
        if (m.mode==='fly'&&(m.timer<0||!on)){ mothSpot(m); m.mode='land'; }
        if (m.mode==='land'){ m.tg.copy(m.rest); if (m.p.distanceTo(m.rest)<0.03){ m.mode='rest'; m.timer=on?rnd(2,8):rnd(30,90); } }
      }
      mothK.set(m.i,m.rp,m.F,m.U,1,setA(m.fa,m.ha,m.sw,0),setB(0,0,0,m.tuck));
    }
  }

  /* ---------- dragonflies at the testbench's pond ---------- */
  const pond=H.pond, reeds=H.reeds;
  let dMale=null, dFem=null; const dfs=[];
  const WP=4;
  if (want('dragonflies')&&pond&&reeds&&reeds.length){
    const dfWings=(male)=>({fore:clearWings(DF_FORE,{membrane:'rgba(232,238,244,0.2)',vein:'rgba(40,30,30,0.75)',costa:male?'rgba(170,50,40,0.95)':'rgba(140,100,50,0.95)',blur:'rgba(230,234,240,0.07)',stigma:'#d8b468',cross:30,longs:6}),
      hind:clearWings(DF_HIND,{membrane:'rgba(232,238,244,0.2)',vein:'rgba(40,30,30,0.75)',costa:male?'rgba(170,50,40,0.95)':'rgba(140,100,50,0.95)',blur:'rgba(230,234,240,0.07)',stigma:'#d8b468',amber:'rgba(232,144,42,0.75)',cross:30,longs:7})});
    dMale=dragonflyKind('scarlet darter male',4,{thorax:(z,ny,nx)=>ny<-0.4?C('#8a2a20'):C('#c23a26'),eye:(ct)=>ct>0.1?C('#b52a24'):C('#6a4a48'),face:C('#d04a30'),leg:C('#1e1a18'),
      abd:(z,ny,nx)=>Math.abs(nx)<0.2&&ny>0.7?C('#7a1a14'):ny<-0.5?C('#a8261c'):C('#d8281e'),wings:dfWings(true),foot:4.6});
    dFem=dragonflyKind('scarlet darter female',2,{thorax:(z,ny,nx)=>ny>0.75&&Math.abs(nx)<0.25?C('#e8d8a4'):ny<-0.4?C('#8a6a3a'):C('#b8904e'),eye:(ct)=>ct>0.1?C('#8a6040'):C('#a8a080'),face:C('#c8a878'),leg:C('#1e1a18'),
      abd:(z,ny,nx)=>Math.abs(nx)>0.75&&ny<0.3?C('#3a2a1a'):ny<-0.5?C('#9a7a48'):C('#c9a058'),wings:dfWings(false),foot:4.6});
    dMale.count=3; dFem.count=1;
    for (let i=0;i<3;i++) dfs.push({kind:dMale,i,male:true}); dfs.push({kind:dFem,i:0,male:false});
    dfs.forEach((d,k)=>{ const r=reeds[(k*3)%reeds.length]; Object.assign(d,{home:r,perch:r,p:new THREE.Vector3(r.x,r.y+d.kind.foot,r.z),v:new THREE.Vector3(),rp:new THREE.Vector3(),mode:'perch',timer:rnd(1,6),yaw:R()*TAU,seed:R()*100,
      wps:Array.from({length:WP},()=>new THREE.Vector3()),nw:0,tg:new THREE.Vector3(),hold:0,F:new THREE.Vector3(),ab:0,chase:null,chaseT:0}); });
    made.dragonflies=[dMale,dFem];
  }
  const overPond=(out,h0=0.15,h1=1.2)=>{ const a=R()*TAU, r=Math.sqrt(R())*(pond.r+1.2); return out.set(pond.x+Math.cos(a)*r,pond.y+rnd(h0,h1),pond.z+Math.sin(a)*r); };
  const goHome=(d,any)=>{ d.mode='home'; if (any) d.perch=reeds[(R()*reeds.length)|0]; d.tg.set(d.perch.x,d.perch.y+d.kind.foot,d.perch.z); };
  function dfSally(d){ d.mode='fly'; d.nw=2+((R()*3)|0); for (let k=0;k<d.nw;k++) overPond(d.wps[k]); d.tg.copy(d.wps[--d.nw]); d.hold=0;
    if (!d.male&&R()<0.5){ d.mode='ovi'; d.timer=rnd(5,9); overPond(d.tg,0.12,0.2); } }
  function dfUpdate(dt,ctx){
    const t=ctx.t, night=ctx.daylight<0.3, P=ctx.player;
    for (let k=0;k<dfs.length;k++){ const d=dfs[k]; let flying=true;
      if (d.mode==='perch'){ flying=false; d.timer-=dt; d.p.set(d.perch.x,d.perch.y+d.kind.foot,d.perch.z);
        d.yaw+=(Math.sin(t*0.7+d.seed)*0.25)*dt;
        const near=Math.hypot(P.x-d.p.x,P.z-d.p.z)<1.2;
        if ((d.timer<0&&!night)||near){ dfSally(d); d.v.set(Math.sin(d.yaw),0.6,Math.cos(d.yaw)).multiplyScalar(2); }
      } else if (d.mode==='fly'||d.mode==='home'){
        T.subVectors(d.tg,d.p); const dist=T.length();
        if (d.hold>0){ d.hold-=dt; d.v.multiplyScalar(1-ease(10,dt)); }
        else { const sp=d.mode==='home'?2.2:3.6; T.multiplyScalar(sp*clamp(dist/0.35,0.12,1)/Math.max(dist,1e-3)); d.v.lerp(T,ease(7,dt)); }
        d.p.addScaledVector(d.v,dt);
        if (d.mode==='home'&&dist<0.02){ d.mode='perch'; d.timer=rnd(3,10); d.v.set(0,0,0); }
        else if (d.mode==='fly'&&dist<0.1&&d.hold<=0){ if (d.nw>0){ d.tg.copy(d.wps[--d.nw]); d.hold=R()<0.6?rnd(0.3,1.2):0; }
          else { d.perch=d.home; goHome(d,R()>0.7); } }
        // a male meeting another on the wing chases it off
        if (d.male&&d.mode==='fly'&&!d.chase) for (let j=0;j<dfs.length;j++){ const o=dfs[j];
          if (o!==d&&o.male&&o.mode==='fly'&&!o.chase&&o.p.distanceTo(d.p)<1.4&&R()<dt*3){ d.chase=o; d.chaseT=rnd(1.5,3); o.nw=2; overPond(o.wps[0]); overPond(o.wps[1]); overPond(o.tg); o.hold=0; break; } }
        if (d.chase){ d.chaseT-=dt; d.tg.copy(d.chase.p); d.tg.y+=0.05; d.hold=0; if (d.chaseT<0){ d.chase=null; d.nw=0; overPond(d.tg); } }
      } else if (d.mode==='ovi'){ // the female taps her abdomen on the water again and again
        d.timer-=dt; T.subVectors(d.tg,d.p); d.v.lerp(T.multiplyScalar(2),ease(5,dt)); d.p.addScaledVector(d.v,dt);
        if (d.p.distanceTo(d.tg)<0.08) d.tg.set(clamp(d.tg.x+rnd(-0.25,0.25),pond.x-pond.r*0.8,pond.x+pond.r*0.8),pond.y+0.1,clamp(d.tg.z+rnd(-0.25,0.25),pond.z-pond.r*0.8,pond.z+pond.r*0.8));
        const tap=Math.max(0,Math.sin(t*TAU*1.6)); d.p.y=lerp(d.p.y,pond.y+0.1-0.035*tap,ease(12,dt)); d.ab=-0.55*tap;
        if (d.timer<0){ goHome(d,true); d.ab=0; }
      }
      if (night&&d.mode!=='perch'&&d.mode!=='home'){ d.chase=null; goHome(d,false); }
      if (flying){ const hv=Math.hypot(d.v.x,d.v.z); if (hv>0.4) d.yaw+=wrap(Math.atan2(d.v.x,d.v.z)-d.yaw)*ease(9,dt);
        const pt=clamp(d.v.y*0.15,-0.3,0.3)+0.05; d.F.set(Math.sin(d.yaw)*Math.cos(pt),Math.sin(pt),Math.cos(d.yaw)*Math.cos(pt));
        const ph=R()*TAU;
        if (d.mode!=='ovi') d.ab=lerp(d.ab,0.04,ease(4,dt));
        d.rp.copy(d.p); d.kind.set(d.i,d.rp,d.F,UP,1,setA(lerp(-0.55,0.75,0.5+0.5*Math.sin(ph)),lerp(-0.55,0.75,0.5+0.5*Math.sin(ph+1.4)),0,d.ab),setB(1,-0.55,0.75,0));
      } else { d.F.set(Math.sin(d.yaw),0,Math.cos(d.yaw)); d.rp.copy(d.p).addScaledVector(d.F,-0.004); d.ab=lerp(d.ab,0.05,ease(4,dt));
        d.kind.set(d.i,d.rp,d.F,UP,1,setA(-0.1,-0.06,-0.14,d.ab),setB(0,0,0,0)); }
    }
  }

  /* ---------- fireflies: points that glow and blink low over the flowers after dark (testbench only) ---------- */
  const NF=36; let ffPts=null; const ffs=[];
  const ffPos=new Float32Array(NF*3), ffOn=new Float32Array(NF), ffU={uScale:{value:600}};
  const ffGeo=new THREE.BufferGeometry();
  if (want('fireflies')&&pond&&FL.length){
    for (let i=0;i<NF;i++){ const f=FL[(R()*FL.length)|0]; ffs.push({b:new THREE.Vector3(f.x+rnd(-1.5,1.5),H.ground(f.x,f.z)+rnd(0.2,1.3),f.z+rnd(-1.5,1.5)),seed:R()*100,rate:rnd(1.2,1.8),ph:R()}); }
    ffGeo.setAttribute('position',new THREE.BufferAttribute(ffPos,3)); ffGeo.setAttribute('aOn',new THREE.BufferAttribute(ffOn,1));
    const ffMat=new THREE.ShaderMaterial({uniforms:ffU,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
      vertexShader:`attribute float aOn; uniform float uScale; varying float vOn; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=max(4.0,uScale*0.2/-mv.z); vOn=aOn; }`,
      fragmentShader:`varying float vOn; void main(){ float d=length(gl_PointCoord-0.5); float a=exp(-d*d*90.0)*2.2+exp(-d*d*14.0)*0.5; gl_FragColor=vec4(vec3(0.78,1.0,0.36)*a*vOn,1.0); }`});
    ffPts=new THREE.Points(ffGeo,ffMat); ffPts.frustumCulled=false; parent.add(ffPts);
    made.fireflies=[];
  }
  function ffUpdate(dt,ctx){
    const t=ctx.t, dark=clamp((0.32-ctx.daylight)/0.22,0,1), cam=ctx.camera;
    if (cam) ffU.uScale.value=innerHeight*Math.min(devicePixelRatio,2)/(2*Math.tan(cam.fov*Math.PI/360));
    for (let i=0;i<ffs.length;i++){ const f=ffs[i];
      const x=f.b.x+0.6*Math.sin(t*0.21+f.seed)+0.2*Math.sin(t*0.73+f.seed*2), z=f.b.z+0.6*Math.cos(t*0.17+f.seed*1.3)+0.2*Math.sin(t*0.61+f.seed);
      ffPos[i*3]=x; ffPos[i*3+1]=Math.max(H.ground(x,z)+0.12,f.b.y+0.25*Math.sin(t*0.4+f.seed*3)); ffPos[i*3+2]=z;
      const c=(t*f.rate+f.ph)%1, flash=c<0.18?Math.sin(c/0.18*Math.PI):0; ffOn[i]=dark*(0.03+flash); }
    ffGeo.attributes.position.needsUpdate=true; ffGeo.attributes.aOn.needsUpdate=true;
  }

  /* ---------- numbers and homes, from the habitat ---------- */
  function rehome(){
    indexFlowers();
    // butterflies: about one for every three flower heads; those on a flower that is still there, or in the air within
    // range, carry on, and the rest are placed at rest on flowers about the player
    if (bf.length){
      const old=nB; nB=Math.min(NB,Math.round(FL.length/3));
      const per=[0,0,0,0];
      for (let k=0;k<NB;k++){ const b=bf[k];
        if (k>=nB){ b.active=false; b.fi=-1; continue; }
        per[SEQ[k]]++;
        let keep=k<old&&b.active&&inRange(b.p.x,b.p.z);
        if (keep){ b.fi=-1;
          if (b.mode==='feed'||b.mode==='roost'){ const i=flowerAt(gridAll,b.p.x,b.p.y-b.sp.kind.foot,b.p.z); if (i>=0&&!busy[i]) b.fi=take(i); else keep=false; }
          else if (b.mode==='chase'){ b.mode='fly'; b.chaseCool=rnd(5,15); setTarget(b,'flower'); }
          else if (b.mode==='fly'&&b.landing) setTarget(b,b.after==='roost'?'roost':b.after==='bask'?'bask':'flower'); }
        if (!keep&&!seedButterfly(b)){ nB=k; per[SEQ[k]]--; break; }
        b.active=true; }
      for (let k=nB;k<NB;k++){ bf[k].active=false; }
      SPECIES.forEach((s,si)=>{ s.kind.count=per[si]; });
    }
    // bees: about one for every three heads of the kinds they visit, one in five or so a carpenter bee
    if (bees.length){
      const n=Math.min(NHONEY+NCARP,Math.round(beeIdx.length/3)), c=n>=8?2:n>=3?1:0;
      nH=n-c; nC=c;
      for (const b of bees){ const on=b.carp?b.i<nC:b.i<nH;
        if (!on){ b.active=false; b.fi=-1; continue; }
        let keep=b.active&&inRange(b.p.x,b.p.z);
        if (keep){ b.fi=-1; const f=flowerAt(gridBee,b.con.x,b.con.y,b.con.z); // the flower it was working
          if (f>=0) b.fi=take(f); else if (!beeNext(b,true)) keep=false; }
        b.active=keep||seedBee(b); }
      honey.count=nH; carp.count=nC;
    }
    // moths: three for each lamp within 25 m, at most four lamps; a moth whose lamp is still there stays with it
    if (moths.length){
      const prev=moths.map(m=>m.L&&m.L.src);
      LAMPS=findLamps(); nM=Math.min(NMOTH,3*LAMPS.length);
      for (let k=0;k<NMOTH;k++){ const m=moths[k];
        if (k>=nM){ m.L=null; continue; }
        const L=LAMPS[k%LAMPS.length], same=prev[k]===L.src||(prev[k]&&Math.hypot(prev[k].x-L.src.x,prev[k].z-L.src.z)<0.1&&Math.abs(prev[k].y-L.src.y)<0.1&&m.L&&inRange(m.p.x,m.p.z));
        m.L=L; if (!same) seedMoth(m); }
      mothK.count=nM;
    }
  }
  if (bf.length||bees.length||moths.length){ rehome();
    // half the butterflies set off at once, so that the air has some in it from the start
    for (let k=0;k<nB;k++) if (k%2) bf[k].timer=rnd(0,1.5); }

  /* ---------- the interface ---------- */
  for (const key in made) for (const k of made[key]) parent.add(k.mesh);
  const on={butterflies:true,bees:true,moths:true,dragonflies:true,fireflies:true};
  // the views open on a creature that starts at rest, seen from the south-east
  const near=(p,label,d,h)=>p?{label,cam:[p.x+d*0.55,p.y+h,p.z+d*0.83],target:[p.x,p.y,p.z]}:null;
  const restOn=lav=>{ for (let k=0;k<nB;k++){ const b=bf[k]; if (b.mode==='feed'&&b.fi>=0&&(FL[b.fi].kind==='lavender')===lav) return b.p; } return null; };
  const firstBee=bees.find(b=>b.active);
  const lampView=LAMPS[0]&&{label:'Moths at the lamp (night)',hour:22,
    cam:LAMPS[0].n?[LAMPS[0].p.x+LAMPS[0].n.x*0.85+LAMPS[0].u.x*0.4,LAMPS[0].p.y-0.12,LAMPS[0].p.z+LAMPS[0].n.z*0.85+LAMPS[0].u.z*0.4]:[LAMPS[0].p.x+1,LAMPS[0].p.y,LAMPS[0].p.z+1],
    target:[LAMPS[0].p.x,LAMPS[0].p.y,LAMPS[0].p.z]};
  const groups=[];
  if (bf.length) groups.push({key:'butterflies',label:'Butterflies',followDist:0.3,views:[near(restOn(true),'Butterflies at the lavender',0.55,0.18),near(restOn(false),'Butterflies in the flower bed',0.55,0.18)].filter(Boolean)});
  if (bees.length) groups.push({key:'bees',label:'Bees',followDist:0.15,views:[firstBee&&near(firstBee.con,'Bees at the lavender',0.22,0.05)].filter(Boolean)});
  if (moths.length) groups.push({key:'moths',label:'Moths',followDist:0.25,views:[lampView].filter(Boolean)});
  if (dfs.length) groups.push({key:'dragonflies',label:'Dragonflies',followDist:0.3,views:[near(T.set(dfs[0].home.x,dfs[0].home.y,dfs[0].home.z).clone(),'Dragonflies at the pond',0.9,0.15)]});
  if (ffPts) groups.push({key:'fireflies',label:'Fireflies',followDist:0.5,views:[{label:'Fireflies in the garden (night)',hour:22,cam:[4.6,2.9,1.6],target:[12,2.3,-6]}]});
  const activeBee=i=>{ for (let k=0;k<bees.length;k++){ const b=bees[k]; if (b.active&&b.visible&&i--===0) return b; } return null; };
  return {
    groups,
    update(dt,ctx){
      ref.x=ctx.player.x; ref.z=ctx.player.z;
      if (on.butterflies&&bf.length) lepUpdate(dt,ctx); if (on.bees&&bees.length) beeUpdate(dt,ctx); if (on.moths&&nM) mothUpdate(dt,ctx);
      if (on.dragonflies&&dfs.length) dfUpdate(dt,ctx); if (on.fireflies&&ffPts) ffUpdate(dt,ctx);
    },
    setEnabled(key,v){ if (!(key in on)) return; on[key]=v; for (const k of (made[key]||[])) k.mesh.visible=v; if (key==='fireflies'&&ffPts) ffPts.visible=v; },
    count(key){ if (key==='butterflies') return nB; if (key==='bees'){ let n=0; for (const b of bees) if (b.active&&b.visible) n++; return n; }
      if (key==='moths') return nM; if (key==='dragonflies') return dfs.length; if (key==='fireflies') return ffs.length; return 0; },
    position(key,i,out){
      const b=key==='butterflies'?(i<nB?bf[i]:null):key==='bees'?activeBee(i):key==='moths'?(i<nM?moths[i]:null):key==='dragonflies'?dfs[i]:null;
      if (key==='fireflies'&&i<ffs.length) return out.set(ffPos[i*3],ffPos[i*3+1],ffPos[i*3+2]);
      return b?out.copy(b.rp):out; },
    setHabitat(h){ H=h; rehome(); },
    shift(dx,dz){
      const s=v=>{ v.x-=dx; v.z-=dz; };
      for (const b of bf){ s(b.p); s(b.rp); s(b.tg); s(b.chase.c); }
      for (const b of bees){ s(b.p); s(b.rp); s(b.hov); s(b.con); }
      for (const m of moths){ s(m.p); s(m.rp); s(m.tg); s(m.rest); }
      for (const L of LAMPS) s(L.p);
      for (const d of dfs){ s(d.p); s(d.rp); s(d.tg); for (const w of d.wps) s(w); }
      for (const f of ffs) s(f.b);
      ref.x-=dx; ref.z-=dz;
    },
  };
}
