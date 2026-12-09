/* The small creatures of Coast in the game: butterflies, bees and moths (insects.js), swifts (birds.js), wall lizards
   (lizards.js) and rock crabs (crabs.js). The kinds were developed in testbench/fauna.html, which uses the same modules
   with a habitat of its own; the habitat, the interface between the world and the creatures, is described at the head
   of lib.js.

   createFauna(ctx) returns { update(dt), reset(), group, habitat, stats() }. The creatures hang in one group placed at
   an anchor near the player (group.position = anchor, inside the world group, which is shifted by -ORIGIN), and are
   kept by the modules in coordinates relative to that anchor, so that a crab's legs, a few millimetres across, keep
   their precision however far the player is from the world's origin. When the player has gone more than MOVE metres
   from the anchor, or the blocks round them have been built afresh, the anchor is moved to the player, the modules
   are told the move (shift) and are given a new habitat gathered from the blocks within RADIUS of the player.

   ctx: world, block(cx, cz) (the block of those indices or null), C (a block's size), walkGround(x, z, y),
   topAt(x, z, yhi) (the highest surface at or below yhi, or null), seaDist(x, z), harbourAt(x, z), tide() (the sea's
   level), swell(x, z) (the swell's height above it), player() ({x, y, z}), hour(), night() (0 by day to 1), sunDir
   (a Vector3), wind(out) (the wind at the player, as a Vector3 in m/s), camera, chunkVer() (a number that changes when
   a block is built or dropped); and, optionally, rocky(x, z, y) (whether the ground there is drawn as rock), foot(x, z)
   (the ground in front of a cove's face, or null) and offshore(x, z) (whether the block there is an island's or a sea
   rock's). */
import * as THREE from 'three';
import { uTime, KINDS } from './lib.js';
import * as insects from './insects.js';
import * as birds from './birds.js';
import * as lizards from './lizards.js';
import * as crabs from './crabs.js';

const RADIUS=55, MOVE=24, MAX_FLOWERS=700, MAX_WALLS=48;
const DOOR_HW=0.6, DOOR_H=2.45;

export function createFauna(ctx){
  const group=new THREE.Group(); group.name='fauna'; ctx.world.add(group);
  const A={x:NaN,z:NaN};   // the anchor
  const _n=new THREE.Vector3();
  const H={
    parent:group,
    ground:(x,z)=>ctx.walkGround(x+A.x,z+A.z,1e3),
    // the top of what stands at (x, z) no higher than y, or null where something stands over it there. At the foot of a
    // cove's face the game gives the face's top for a height below its middle; in front of the face (ctx.foot) the ground
    // at its foot is taken, and within the face it is rock overhead
    // at the foot of a face and in a sea cave, a top is taken only where the game gives the same top from just above it
    surface:(x,z,y)=>{ const gx=x+A.x, gz=z+A.z, s=ctx.topAt(gx,gz,y);
      if (s===null || s>y+0.05){ const f=s===null||!ctx.foot?null:ctx.foot(gx,gz); return f!==null && f<=y+0.05?f:null; }
      const s2=ctx.topAt(gx,gz,s+0.3); return s2!==null && Math.abs(s2-s)<0.05?s:null; },
    normal:(x,z,out=_n)=>{ const e=0.05, gx=x+A.x, gz=z+A.z;
      return out.set(ctx.walkGround(gx-e,gz,1e3)-ctx.walkGround(gx+e,gz,1e3),2*e,ctx.walkGround(gx,gz-e,1e3)-ctx.walkGround(gx,gz+e,1e3)).normalize(); },
    get seaY(){ return ctx.tide(); },
    swell:(x,z)=>ctx.swell(x+A.x,z+A.z),
    shoreDist:(x,z)=>ctx.seaDist(x+A.x,z+A.z),
    sun:ctx.sunDir,
    flowers:[], walls:[], lamps:[], boulders:[], shore:[], roofs:[], radius:RADIUS,
  };
  let made=false, mods=[], ver=-1, lastGather=-1e9, clock=0;

  /* ---------------- gathering the habitat ---------------- */
  // the blocks within reach of (px, pz), those built at full detail only (they alone record flowers and walls)
  function blocks(px,pz,r){ const C=ctx.C, out=[];
    for (let i=Math.floor((px-r)/C);i<=Math.floor((px+r)/C);i++) for (let j=Math.floor((pz-r)/C);j<=Math.floor((pz+r)/C);j++){
      const ch=ctx.block(i,j); if (ch && ch.lod===0) out.push(ch); }
    return out; }
  // the buildings of the blocks given, in a grid of 4 m cells, each building entered in every cell its bounds touch
  const BG=4;
  function buildingGrid(chs){ const G=new Map();
    for (const ch of chs) for (const o of ch.obbs){ if (o.top!==Infinity || !o.roof) continue; const r=Math.hypot(o.hw,o.hd);
      for (let i=Math.floor((o.x-r)/BG);i<=Math.floor((o.x+r)/BG);i++) for (let j=Math.floor((o.z-r)/BG);j<=Math.floor((o.z+r)/BG);j++){
        const k=i+','+j; let L=G.get(k); if (!L) G.set(k,L=[]); L.push(o); } }
    return G; }
  // whether a point lies inside a building (walls hidden against a neighbour are left out)
  function inBuilding(G,x,z){ const L=G.get(Math.floor(x/BG)+','+Math.floor(z/BG)); if (!L) return false;
    for (const o of L){ const dx=x-o.x, dz=z-o.z, c=Math.cos(o.rot), s=Math.sin(o.rot), u=dx*c-dz*s, v=dx*s+dz*c; if (Math.abs(u)<o.hw && Math.abs(v)<o.hd) return true; }
    return false; }
  function gather(){
    const P=ctx.player(), chs=blocks(P.x,P.z,RADIUS+20), R2=RADIUS*RADIUS, near=(x,z)=>(x-P.x)**2+(z-P.z)**2<R2;
    const L=(x,z)=>[x-A.x,z-A.z];
    // flowers: the heads recorded as the blocks were built, the nearest kept where there are very many
    let fl=[]; for (const ch of chs) for (const f of (ch.flowers||[])) if (near(f.x,f.z)) fl.push(f);
    if (fl.length>MAX_FLOWERS){ fl.sort((a,b)=>((a.x-P.x)**2+(a.z-P.z)**2)-((b.x-P.x)**2+(b.z-P.z)**2)); fl.length=MAX_FLOWERS; }
    H.flowers=fl.map(f=>{ const [x,z]=L(f.x,f.z); return {kind:f.kind,x,y:f.y,z}; });
    // the walls of houses: each face of each house, unless it stands against another building
    const walls=[], bg=buildingGrid(chs);
    for (const ch of chs) for (const F of (ch.faces||[])){
      if (!near(F.x,F.z) && (F.x-P.x)**2+(F.z-P.z)**2>(RADIUS+12)**2) continue;
      const c=Math.cos(F.rot), s=Math.sin(F.rot), U=[c,-s], V=[s,c], wd=F.hw*2, dp=F.hd*2;
      // [normal, half width along it, offset to the face, face width, the face's coordinate of a point (x, z) of the house's frame]
      const sides=[[V,F.hd,wd,(x,z)=>x+F.hw,0],[[-V[0],-V[1]],F.hd,wd,(x,z)=>F.hw-x,Math.PI],[U,F.hw,dp,(x,z)=>F.hd-z,Math.PI/2],[[-U[0],-U[1]],F.hw,dp,(x,z)=>z+F.hd,-Math.PI/2]];
      for (const [n,off,w,coord,ry] of sides){
        if (w<2.2) continue;
        const cx=F.x+n[0]*off, cz=F.z+n[1]*off, ax=n[1], az=-n[0];   // along = n × up turned: (n.z, 0, -n.x)
        let hidden=0; for (const t of [-0.38,0,0.38]) if (inBuilding(bg,cx+ax*w*t+n[0]*0.35,cz+az*w*t+n[1]*0.35)) hidden++;
        if (hidden>=2) continue;
        const ox=cx-ax*w/2, oz=cz-az*w/2, [lx,lz]=L(ox,oz);
        const holes=[];
        if (ry===0 && F.doorX!==null) holes.push({u:F.doorX+F.hw-DOOR_HW,v:-0.1,w:DOOR_HW*2,h:DOOR_H+0.1});
        for (const o of F.open){ if (Math.abs(((o.ry-ry+Math.PI*3)%(Math.PI*2))-Math.PI)>0.2) continue;
          const u=coord(o.x,o.z); holes.push({u:u-o.w/2-0.12,v:o.y-o.h/2-0.15,w:o.w+0.24,h:o.h+0.3}); }
        walls.push({o:new THREE.Vector3(lx,F.base,lz),u:new THREE.Vector3(ax,0,az),v:new THREE.Vector3(0,1,0),n:new THREE.Vector3(n[0],0,n[1]),w,h:F.h,holes,cracks:[],
          key:`${Math.round(ox*10)},${Math.round(oz*10)},${Math.round(F.base*10)}`,d:(cx-P.x)**2+(cz-P.z)**2}); } }
    walls.sort((a,b)=>a.d-b.d); if (walls.length>MAX_WALLS) walls.length=MAX_WALLS;
    // keep the same objects for faces that were already there, so that a lizard on one is not moved off it
    const old=new Map(H.walls.map(w=>[w.key,w]));
    H.walls=walls.map(w=>{ const o=old.get(w.key); if (o){ o.o.copy(w.o); return o; } return w; });
    // lamps: the glows of the door lamps and street lamps (sizes up to 3.2; the lighthouses are larger)
    const lamps=[];
    for (const ch of chs){ const g=ch.glow||[]; for (let k=0;k+6<g.length;k+=7){ const x=g[k], y=g[k+1], z=g[k+2], sz=g[k+3]; if (sz>3.2 || sz<2 || !near(x,z)) continue;
      let n=null; for (const w of walls){ const px=x-A.x-w.o.x, pz=z-A.z-w.o.z, dist=px*w.n.x+pz*w.n.z, along=px*w.u.x+pz*w.u.z;
        if (dist>-0.05 && dist<0.7 && along>-0.2 && along<w.w+0.2){ n=w.n.clone(); break; } }
      const [lx,lz]=L(x,z); lamps.push({x:lx,y,z:lz,n}); } }
    H.lamps=lamps;
    // boulders: the stones and rocks of the blocks (finite tops, not pots or posts)
    const bo=[]; for (const ch of chs) for (const c of ch.circles){ if (!(c.top<1e6) || c.r<0.35 || c.r>4 || !near(c.x,c.z)) continue;
      const g=ctx.walkGround(c.x,c.z,1e3); if (c.top-g<0.15 || c.top-g>3.5) continue; const [x,z]=L(c.x,c.z); bo.push({x,z,r:c.r,top:c.top}); }
    H.boulders=bo;
    // the rocky waterline: where the ground crosses the sea's level on a grid of 0.75 m, the ground rising steeply
    // inland, no harbour there, and the ground drawn as rock (ctx.rocky, where the game gives it)
    const shore=[], sea=ctx.tide();
    if (ctx.seaDist(P.x,P.z)<RADIUS+30 || ctx.offshore && ctx.offshore(P.x,P.z)){
      const S=0.75, n=Math.ceil(RADIUS/S), gh=new Float32Array((2*n+1)*(2*n+1)), X0=Math.round(P.x/S)*S, Z0=Math.round(P.z/S)*S;
      // (in blocks of 8 by 8 points, those whose middle lies far from the band about the waterline left out whole)
      gh.fill(NaN);
      // (islands and sea rocks, the blocks ctx.offshore names, lie far out from the coast and are taken whole)
      for (let bj=-n;bj<=n;bj+=8) for (let bi=-n;bi<=n;bi+=8){ const mx=X0+(bi+3.5)*S, mz=Z0+(bj+3.5)*S, off=!!ctx.offshore&&ctx.offshore(mx,mz);
        if (!off && Math.abs(ctx.seaDist(mx,mz)-4)>16+8*S) continue;
        for (let j=bj;j<Math.min(bj+8,n+1);j++) for (let i=bi;i<Math.min(bi+8,n+1);i++){ const x=X0+i*S, z=Z0+j*S, d=off?0:ctx.seaDist(x,z); if (d>-12&&d<20) gh[(j+n)*(2*n+1)+i+n]=ctx.walkGround(x,z,1e3)-sea; } }
      const at=(i,j)=>gh[(j+n)*(2*n+1)+i+n];
      for (let j=-n+1;j<n;j++) for (let i=-n+1;i<n;i++){ const h=at(i,j); if (!(h>=0) || h>1.5) continue;   // (up to 1.5 m, for the ledges of a steep face)
        const x=X0+i*S, z=Z0+j*S; if (!near(x,z)) continue;
        // a neighbour under water
        let ox=0, oz=0, wet=0; for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){ const q=at(i+di,j+dj); if (q<0){ ox+=di; oz+=dj; wet++; } }
        if (!wet) continue;
        const l=Math.hypot(ox,oz)||1; ox/=l; oz/=l;
        const back=ctx.walkGround(x-ox*4,z-oz*4,1e3)-sea; if (back<1.0) continue;   // a beach rises gently
        if (ctx.harbourAt && ctx.harbourAt(x,z)) continue;
        if (ctx.rocky && !ctx.rocky(x,z,h+sea)) continue;   // rock, not sand or shingle
        const [lx,lz]=L(x,z); shore.push({x:lx,y:h+sea,z:lz,out:{x:ox,z:oz}}); } }
    H.shore=shore;
    // the buildings, for the swifts
    const roofs=[]; for (const ch of chs) for (const o of ch.obbs){ if (!o.roof || !near(o.x,o.z)) continue; const [x,z]=L(o.x,o.z);
      roofs.push({x,z,hw:o.hw,hd:o.hd,rot:o.rot,top:o.roof.y0+(o.roof.rise||0)}); }
    H.roofs=roofs;
  }

  function relocate(force){
    const P=ctx.player(), nx=Math.round(P.x), nz=Math.round(P.z);
    if (made && !Number.isNaN(A.x)){ const dx=nx-A.x, dz=nz-A.z; if (dx||dz) for (const m of mods) m.shift(dx,dz); }
    A.x=nx; A.z=nz; group.position.set(A.x,0,A.z);
    gather();
    if (!made){ made=true;
      mods=[insects.create(H,{only:['butterflies','bees','moths']}), birds.create(H,{only:['swifts']}), lizards.create(H,{only:['lizards'],cracks:false}), crabs.create(H,{only:['rockCrabs']})]; }
    else for (const m of mods) m.setHabitat(H);
    ver=ctx.chunkVer(); lastGather=clock;
  }

  const fctx={t:0,dt:0,player:new THREE.Vector3(),daylight:1,hour:12,wind:new THREE.Vector3(),seaY:0,camera:ctx.camera,lampsOn:false,sunDir:ctx.sunDir};
  function update(dt){
    clock+=dt;
    const P=ctx.player();
    const far=Number.isNaN(A.x) || Math.hypot(P.x-A.x,P.z-A.z)>MOVE;
    // the blocks round the player change as they are built at full detail; they are looked at again at most every 4 s
    if (far || (ctx.chunkVer()!==ver && clock-lastGather>4)) relocate();
    uTime.value+=dt;
    const night=ctx.night();
    // (calm: for checks close up, the creatures do not see the player)
    fctx.t=uTime.value; fctx.dt=dt; fctx.player.set(P.x-A.x,P.y,P.z-A.z); if (api.calm) fctx.player.set(1e5,P.y,1e5);
    fctx.daylight=1-night; fctx.hour=ctx.hour();
    ctx.wind(fctx.wind); fctx.seaY=ctx.tide(); fctx.lampsOn=night>0.3;
    for (const m of mods) m.update(dt,fctx);
    for (const k of KINDS) k.commit();
  }
  // a jump of the world (its wrap, or a journey): the creatures are made afresh about the player
  function reset(){ A.x=NaN; A.z=NaN; if (made) relocate(true); }
  function stats(){ const o={}; for (const m of mods) for (const g of m.groups) o[g.key]=m.count(g.key);
    return {anchor:{...A},flowers:H.flowers.length,walls:H.walls.length,lamps:H.lamps.length,boulders:H.boulders.length,shore:H.shore.length,roofs:H.roofs.length,counts:o}; }
  const api={ update, reset, group, habitat:H, stats, calm:false, get mods(){ return mods; } };
  return api;
}
