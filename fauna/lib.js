/* Shared tools for the fauna testbench (testbench/fauna.html).

   Every kind of creature is one InstancedMesh built from fixed geometry and posed in the vertex shader, as the gulls
   are: the geometry carries for each vertex a part number (aSeg) and a pivot with one spare number (aPiv, xyz the
   point the part turns about, w free for the kind's own use, such as the index of a leg); each instance carries two
   vec4s (iA, iB) that the kind's deform function reads, besides its matrix. A frame therefore costs one draw call and
   eight floats per creature beyond the matrix, and the shadow pass poses the creatures in the same way.

   Geometry is built with Geo, in metres, the creature facing +z with +y up. Faces are flat shaded. A face may carry
   a texture: a region of the shared atlas (atlasRegion), drawn on a canvas, which wings use for their pattern and
   veins; faces without one use the atlas's white corner, so that their vertex colour alone shows.

   makeKind({ geo, deform, max, transparent, shadow, name }) returns
     { mesh, count, set(i, pos, fwd, up, scale, a, b), hide(i), commit() }
   where deform is GLSL defining  void deform(inout vec3 p, inout vec3 n)  in the creature's own frame, with iA, iB,
   aSeg, aPiv and the uniform uTime (seconds) in scope, and the helpers rotX, rotY, rotZ (rotate a vec3 about an axis
   through a pivot: rotX(v, pivot, angle)).

   THE HABITAT. The game and the testbench both give each module a habitat, the world near the player as the creatures
   need it, in the module's local frame: metres, x and z relative to the habitat's anchor (the game moves the anchor
   with the player and keeps the creatures' group there, so that their small sizes keep their precision kilometres
   from the world's origin), y the true height. A module is made with create(habitat, opts) and is given a new
   habitat with setHabitat(habitat) when the player has moved on or the blocks about them have changed; before that
   shift(dx, dz) is called with the move of the anchor, by which it moves every creature it keeps (creatures are kept
   in local coordinates, so they move by -dx, -dz). opts.only, if given, lists the group keys to make; the others are
   not made at all. A habitat has:
     ground(x, z)          the height of the ground drawn there, buildings left out
     surface(x, z, y)      the highest surface to stand on at or below y, walls, steps and boulders included, or null
     normal(x, z, out)     the ground's normal there, into the Vector3 out
     seaY                  the level of the sea (with the tide), a getter; swell(x, z) the swell's height above it
     shoreDist(x, z)       the distance inland from the shoreline, 0 or less at sea
     sun                   a Vector3 towards the sun (below the horizon at night)
     flowers  [{x,y,z,kind}]       flower heads a butterfly or bee may visit, y the top of the head; kinds include
                                   lavender, wild, geranium, petunia, ivy, pot, valerian and the testbench's poppy,
                                   daisy, marigold and scabious
     walls    [{o,u,v,n,w,h,holes,cracks}]   faces of buildings and walls a lizard may climb: o the lower left corner,
                                   u along and v up the face (unit Vector3s), n out of it, w and h its size, holes the
                                   openings [{u,v,w,h}] in face coordinates, cracks [{u,v}] the places to hide (may be
                                   empty, in which case the module chooses its own at the foot of the face and draws them)
     lamps    [{x,y,z,n}]          outdoor lamps, y the lamp's head, n out of the wall it hangs on (or null for a post);
                                   they are lit while ctx.lampsOn
     boulders [{x,z,r,top}]        boulders and rocks standing on the ground
     shore    [{x,y,z,out}]        points on rocky shores at the waterline, out {x,z} the unit direction out to sea
     roofs    [{x,z,hw,hd,rot,top}] buildings near the player, as boxes turned by rot, top the height of the ridge
     radius                        the habitat covers the disc of this radius about (0, 0)
   ctx, given to update(dt, ctx) each frame: t (seconds), dt, player (a Vector3 of the player's feet, local),
   daylight (0 at night to 1), hour, wind (Vector3, m/s), seaY, camera, lampsOn, sunDir.
   A module returns { groups, update, setEnabled, count, position, setHabitat, shift }.
*/
import * as THREE from 'three';
export { THREE };

export const TAU=Math.PI*2;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const smooth=t=>{ t=clamp(t,0,1); return t*t*(3-2*t); };
export const ease=(k,dt)=>1-Math.exp(-k*dt);
export const wrap=a=>{ a=(a+Math.PI)%TAU; if (a<0) a+=TAU; return a-Math.PI; };
export const hex=h=>new THREE.Color(h);
export function mulberry(a){ return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

/* ---------------- the atlas ---------------- */
const ATLAS_N=2048;
const atlasCanvas=document.createElement('canvas'); atlasCanvas.width=atlasCanvas.height=ATLAS_N;
const actx=atlasCanvas.getContext('2d');
actx.fillStyle='#fff'; actx.fillRect(0,0,16,16);
export const atlas=new THREE.CanvasTexture(atlasCanvas);
atlas.colorSpace=THREE.SRGBColorSpace; atlas.anisotropy=8; atlas.generateMipmaps=true;
let ax=16, ay=0, rowH=16;
/** Reserve a w×h pixel region and draw it with draw(ctx, w, h) in local pixels (origin top left).
    Returns uv(x, y): x, y in 0..1 across the region (y down, as drawn) to atlas uv. */
export function atlasRegion(w,h,draw){
  if (ax+w+2>ATLAS_N){ ax=0; ay+=rowH+2; rowH=0; }
  const x0=ax+1, y0=ay+1; ax+=w+2; rowH=Math.max(rowH,h);
  // drawn on a canvas of its own and copied in, so that putImageData, which ignores a translation, lands in place too
  const cv=document.createElement('canvas'); cv.width=w; cv.height=h; draw(cv.getContext('2d'),w,h); actx.drawImage(cv,x0,y0);
  atlas.needsUpdate=true;
  return (x,y)=>[(x0+x*w)/ATLAS_N, 1-(y0+y*h)/ATLAS_N];
}
const WHITE_UV=[8/ATLAS_N,1-8/ATLAS_N];

/* ---------------- geometry ---------------- */
export class Geo{
  constructor(){ this.P=[]; this.N=[]; this.C=[]; this.U=[]; this.S=[]; this.V=[]; this.seg=0; this.piv=[0,0,0,0]; }
  /** part number and pivot for the faces that follow */
  part(seg,piv=[0,0,0],w=0){ this.seg=seg; this.piv=[piv[0],piv[1],piv[2],w]; return this; }
  /** a triangle; the normal is turned away from hint (a point inside the solid), or kept as wound if hint is null */
  tri(a,b,c,col,hint=null,uv=null){
    const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2], vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2];
    let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const l=Math.hypot(nx,ny,nz); if (l<1e-14) return this;
    if (hint){ const mx=(a[0]+b[0]+c[0])/3-hint[0], my=(a[1]+b[1]+c[1])/3-hint[1], mz=(a[2]+b[2]+c[2])/3-hint[2];
      if (nx*mx+ny*my+nz*mz<0){ [b,c]=[c,b]; if (uv) uv=[uv[0],uv[2],uv[1]]; nx=-nx; ny=-ny; nz=-nz; } }
    const pts=[a,b,c];
    for (let k=0;k<3;k++){ const p=pts[k]; this.P.push(p[0],p[1],p[2]); this.N.push(nx/l,ny/l,nz/l); this.C.push(col.r,col.g,col.b);
      const t=uv?uv[k]:WHITE_UV; this.U.push(t[0],t[1]); this.S.push(this.seg); this.V.push(...this.piv); }
    return this;
  }
  quad(a,b,c,d,col,hint=null,uv=null){ this.tri(a,b,c,col,hint,uv&&[uv[0],uv[1],uv[2]]); this.tri(a,c,d,col,hint,uv&&[uv[0],uv[2],uv[3]]); return this; }
  box(cx,cy,cz,sx,sy,sz,col){
    const v=(i,j,k)=>[cx+i*sx/2,cy+j*sy/2,cz+k*sz/2], h=[cx,cy,cz];
    for (const [a,b,c,d] of [[v(-1,-1,1),v(1,-1,1),v(1,1,1),v(-1,1,1)],[v(-1,-1,-1),v(1,-1,-1),v(1,1,-1),v(-1,1,-1)],
      [v(-1,1,-1),v(1,1,-1),v(1,1,1),v(-1,1,1)],[v(-1,-1,-1),v(1,-1,-1),v(1,-1,1),v(-1,-1,1)],
      [v(1,-1,-1),v(1,1,-1),v(1,1,1),v(1,-1,1)],[v(-1,-1,-1),v(-1,1,-1),v(-1,1,1),v(-1,-1,1)]]) this.quad(a,b,c,d,col,h);
    return this;
  }
  /** a body lofted along z through rings: stations [z, half width, half height, centre y, (centre x)]; colour(z, ny, nx, i, k) → Color,
      ny and nx the ring direction (−1..1). The ends are closed with a point at capA and capB if given ([x,y,z]). */
  loft(st,K,colour,capA=null,capB=null){
    const ring=s=>Array.from({length:K},(_,k)=>{ const a=k/K*TAU; return [(s[4]||0)+s[1]*Math.sin(a), s[3]+s[2]*Math.cos(a), s[0]]; });
    const R=st.map(ring);
    for (let i=0;i<st.length-1;i++){
      const hint=[((st[i][4]||0)+(st[i+1][4]||0))/2,(st[i][3]+st[i+1][3])/2,(st[i][0]+st[i+1][0])/2];
      for (let k=0;k<K;k++){ const a=(k+0.5)/K*TAU;
        const col=colour((st[i][0]+st[i+1][0])/2,Math.cos(a),Math.sin(a),i,k);
        this.quad(R[i][k],R[i][(k+1)%K],R[i+1][(k+1)%K],R[i+1][k],col,hint); }
    }
    const n=st.length-1;
    for (let k=0;k<K;k++){ const a=(k+0.5)/K*TAU;
      if (capA) this.tri(R[0][k],R[0][(k+1)%K],capA,colour(st[0][0],Math.cos(a),Math.sin(a),-1,k),[(st[0][4]||0),st[0][3],st[0][0]+(st[1][0]-st[0][0])*0.5]);
      if (capB) this.tri(R[n][k],R[n][(k+1)%K],capB,colour(st[n][0],Math.cos(a),Math.sin(a),n,k),[(st[n][4]||0),st[n][3],st[n][0]-(st[n][0]-st[n-1][0])*0.5]); }
    return this;
  }
  /** an ellipsoid of rings×K facets */
  ellipsoid(c,r,col,rings=5,K=8){
    const colf=typeof col==='function'?col:()=>col;
    for (let i=0;i<rings;i++){ const t0=i/rings*Math.PI, t1=(i+1)/rings*Math.PI;
      for (let k=0;k<K;k++){ const p0=k/K*TAU, p1=(k+1)/K*TAU;
        const pt=(t,p)=>[c[0]+r[0]*Math.sin(t)*Math.cos(p), c[1]+r[1]*Math.cos(t), c[2]+r[2]*Math.sin(t)*Math.sin(p)];
        const cc=colf(Math.cos((t0+t1)/2),(p0+p1)/2);
        if (i===0) this.tri(pt(t0,p0),pt(t1,p0),pt(t1,p1),cc,c);
        else if (i===rings-1) this.tri(pt(t0,p0),pt(t1,p0),pt(t0,p1),cc,c);
        else this.quad(pt(t0,p0),pt(t1,p0),pt(t1,p1),pt(t0,p1),cc,c); } }
    return this;
  }
  /** a tapered limb from a to b, radius ra to rb, K sides */
  limb(a,b,ra,rb,col,K=5){
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], L=Math.hypot(...d); if (L<1e-9) return this; const z=d.map(v=>v/L);
    const up=Math.abs(z[1])<0.9?[0,1,0]:[1,0,0];
    let x=[up[1]*z[2]-up[2]*z[1],up[2]*z[0]-up[0]*z[2],up[0]*z[1]-up[1]*z[0]]; const lx=Math.hypot(...x); x=x.map(v=>v/lx);
    const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];
    const ring=(o,r)=>Array.from({length:K},(_,k)=>{ const t=k/K*TAU, cs=Math.cos(t)*r, sn=Math.sin(t)*r; return [o[0]+x[0]*cs+y[0]*sn,o[1]+x[1]*cs+y[1]*sn,o[2]+x[2]*cs+y[2]*sn]; });
    const A=ring(a,ra), B=ring(b,rb), m=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];
    for (let k=0;k<K;k++) this.quad(A[k],A[(k+1)%K],B[(k+1)%K],B[k],col,m);
    for (let k=0;k<K;k++){ this.tri(A[k],A[(k+1)%K],a,col,m); this.tri(B[k],B[(k+1)%K],b,col,m); }
    return this;
  }
  /** a flat polygon (fan from the first point) in any plane, textured: pts [[x,y,z]], uvs [[u,v]] from an atlas uv() */
  poly(pts,col,uvs=null){ for (let i=1;i<pts.length-1;i++) this.tri(pts[0],pts[i],pts[i+1],col,null,uvs&&[uvs[0],uvs[i],uvs[i+1]]); return this; }
  build(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.P,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(this.N,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.C,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.U,2));
    g.setAttribute('aSeg',new THREE.Float32BufferAttribute(this.S,1));
    g.setAttribute('aPiv',new THREE.Float32BufferAttribute(this.V,4));
    g.computeBoundingSphere(); g.boundingSphere.radius*=1.5;
    return g;
  }
}

/* ---------------- instanced kinds ---------------- */
export const uTime={value:0};
const GLSL_HEAD=`
  attribute vec4 iA; attribute vec4 iB; attribute float aSeg; attribute vec4 aPiv; uniform float uTime;
  vec3 rotX(vec3 v,vec3 o,float a){ v-=o; float c=cos(a), s=sin(a); return o+vec3(v.x, c*v.y-s*v.z, s*v.y+c*v.z); }
  vec3 rotY(vec3 v,vec3 o,float a){ v-=o; float c=cos(a), s=sin(a); return o+vec3(c*v.x+s*v.z, v.y, -s*v.x+c*v.z); }
  vec3 rotZ(vec3 v,vec3 o,float a){ v-=o; float c=cos(a), s=sin(a); return o+vec3(c*v.x-s*v.y, s*v.x+c*v.y, v.z); }
`;
function patch(sh,deform,lit){
  sh.uniforms.uTime=uTime;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+GLSL_HEAD+deform);
  if (lit) sh.vertexShader=sh.vertexShader
    .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(normal); vec3 fP=vec3(position); deform(fP,objectNormal); objectNormal=normalize(objectNormal);')
    .replace('#include <begin_vertex>','vec3 transformed=fP;');
  else sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','vec3 fP=vec3(position), fN=vec3(0.0,1.0,0.0); deform(fP,fN); vec3 transformed=fP;');
}
let kindN=0;
export const KINDS=[];
export function makeKind({geo,deform,max=64,transparent=false,shadow=true,name='kind'}){
  const g=geo instanceof THREE.BufferGeometry?geo:geo.build();
  const A=new THREE.InstancedBufferAttribute(new Float32Array(max*4),4).setUsage(THREE.DynamicDrawUsage);
  const B=new THREE.InstancedBufferAttribute(new Float32Array(max*4),4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iA',A); g.setAttribute('iB',B);
  const key='fauna'+(kindN++);
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,map:atlas,side:THREE.DoubleSide,transparent,alphaTest:transparent?0.02:0.5,depthWrite:true});
  mat.onBeforeCompile=sh=>patch(sh,deform,true); mat.customProgramCacheKey=()=>key;
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:atlas,alphaTest:0.35});
  depth.onBeforeCompile=sh=>patch(sh,deform,false); depth.customProgramCacheKey=()=>key+'d';
  const mesh=new THREE.InstancedMesh(g,mat,max); mesh.name=name;
  mesh.customDepthMaterial=depth; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow=shadow; mesh.receiveShadow=!transparent; mesh.frustumCulled=false; mesh.count=0;
  if (transparent) mesh.renderOrder=2;
  const M=new THREE.Matrix4(), X=new THREE.Vector3(), Y=new THREE.Vector3(), Z=new THREE.Vector3();
  const k={ mesh, max, name,
    get count(){ return mesh.count; }, set count(n){ mesh.count=Math.min(n,max); },
    /** place instance i at pos, its +z along fwd and +y towards up (made square to fwd), scaled by scale */
    set(i,pos,fwd,up,scale=1,a=null,b=null){
      Z.copy(fwd).normalize(); X.crossVectors(up,Z); if (X.lengthSq()<1e-10) X.set(1,0,0).cross(Z); X.normalize(); Y.crossVectors(Z,X);
      M.makeBasis(X.multiplyScalar(scale),Y.multiplyScalar(scale),Z.multiplyScalar(scale)); M.setPosition(pos);
      mesh.setMatrixAt(i,M);
      if (a) A.array.set(a,i*4); if (b) B.array.set(b,i*4);
    },
    setMatrix(i,m,a=null,b=null){ mesh.setMatrixAt(i,m); if (a) A.array.set(a,i*4); if (b) B.array.set(b,i*4); },
    hide(i){ M.makeScale(0,0,0); mesh.setMatrixAt(i,M); },
    commit(){ mesh.instanceMatrix.needsUpdate=true; A.needsUpdate=true; B.needsUpdate=true; },
  };
  KINDS.push(k);
  return k;
}

/* ---------------- small helpers for behaviour ---------------- */
export const V3=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
/** the position of instance i of a kind in world space, for the views that follow a creature */
export function instancePos(kind,i,out){ const m=new THREE.Matrix4(); kind.mesh.getMatrixAt(i,m); return out.setFromMatrixPosition(m); }
