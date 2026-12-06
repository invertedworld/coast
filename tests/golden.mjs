/* Golden data for the Unreal port: loads the game in headless Chrome for each seed and writes what the generator's pure
   functions return over fixed sets of arguments, so that a port of the generator can be checked against the game
   value for value. The functions are read through window.__village.__gen.

   Usage (from the repository):   cd tests && npm install && node golden.mjs [options]
     --seeds A,B,C     islands to sample (default: COAST,8BO29PK7,LANTERN,12345)
     --out DIR         where the data goes (default out/golden)
     --check           sample every seed twice, the second time in reverse order, and report any value that differs
   For each seed, DIR/<seed>.json holds one object; every number is written as JavaScript writes it, which reads back
   to the same double. DIR/manifest.json names the seeds, the sets sampled and the SHA-256 of index.html. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const SEEDS = String(arg('seeds', 'COAST,8BO29PK7,LANTERN,12345')).split(',').filter(Boolean);
const OUT = path.resolve(HERE, arg('out', 'out/golden')), CHECK = process.argv.includes('--check');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.css': 'text/css' };
const server = http.createServer((q, r) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); r.end(); return; }
  // the page is served with a probe that evaluates an expression in the module's own scope, so that any function of the
  // generator, not only those the debug hooks carry, can be sampled; the game in the repository is not changed
  if (path.basename(p) === 'index.html') { const t = fs.readFileSync(p, 'utf8'), k = 'window.__village={';
    if (!t.includes(k)) { r.writeHead(500); r.end('no hook'); return; }
    r.writeHead(200, { 'Content-Type': 'text/html' }); r.end(t.replace(k, 'window.__gx=s=>eval(s); ' + k)); return; }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

/* The sets sampled. Kept here, outside the page, so that the manifest records them and the port's tests can rebuild
   the same arguments. Distances in metres; x runs along the island, z across it; blocks are 40 m. */
/* Probes: further functions of the generator, each sampled over one of the sets of arguments below, through the
   probe in the page's scope. fn is the source of a function of those arguments. Values that are objects are written
   without their functions and without the records they link back to. Arguments: x (xLine), xz (the grid), sxz (each
   shore and the grid at 40 m), cxz (blocks), chunks (the blocks built whole), n:A:B (the integers A to B), sn:A:B (each
   shore and the integers A to B). pre, where given, is evaluated in the page once before the probe is made. */
/* The hash of the pieces a block adds (GB.add), the same in the port: two lanes of 32-bit FNV-1a over 32-bit words.
   Each piece gives: its template's name (the key of T, or 'tpl' and its number of vertices), each character's code
   and then the name's length; the 16 elements of its matrix; its colour's r, g and b; aoBase (null as the word
   0xfffffffe); surf (a window pane's 10, dark, as 5, glazed: addWin chooses between them with Math.random); loc (the word 0 where there is none, else 1 and then each key in sorted order, its characters and
   length, and its value, a boolean as 0 or 1); and the builder's oy. A number is its float64's two words, low first. */
const GB_HASH = `globalThis.gbHash=()=>{ const names=new Map(Object.entries(T).map(([k,v])=>[v,k])), dv=new DataView(new ArrayBuffer(8));
  let a=0x811c9dc5, b=0x01000193^0x9e3779b9, n=0;
  const w=x=>{ x>>>=0; a=Math.imul(a^x,16777619)>>>0; b=Math.imul(b^x,16777619)>>>0; b=(b<<5|b>>>27)>>>0; };
  const f=v=>{ dv.setFloat64(0,v,true); w(dv.getUint32(0,true)); w(dv.getUint32(4,true)); };
  const s=t=>{ for (let i=0;i<t.length;i++) w(t.charCodeAt(i)); w(t.length); };
  return { get n(){ return n; }, hex:()=>a.toString(16).padStart(8,'0')+b.toString(16).padStart(8,'0'),
    add(g,[t,m,c,ao=0,surf=0,loc=null]){ n++; s(names.get(t)||('tpl'+t.p.length/3));
      for (let i=0;i<16;i++) f(m.elements[i]); f(c.r); f(c.g); f(c.b);
      if (ao===null) w(0xfffffffe); else f(ao); f(surf===10?5:surf);
      if (!loc) w(0); else { w(1); for (const k of Object.keys(loc).sort()){ s(k); const v=loc[k]; f(typeof v==='boolean'?(v?1:0):v); } }
      f(g.oy); } }; };`;

const PROBES = [
  { name: 'ridgeZ', fn: 'ridgeZ', args: 'x' }, { name: 'halfW', fn: 'halfW', args: 'x' },
  { name: 'mtLevel', fn: 'mtLevel', args: 'x' }, { name: 'mtCrest', fn: 'mtCrest', args: 'x' }, { name: 'mtSpine', fn: 'mtSpine', args: 'x' },
  { name: 'mtnH', fn: '(x,z)=>mtnH(x,z)', args: 'xz' }, { name: 'peakAdd', fn: 'peakAdd', args: 'xz' },
  { name: 'islandH', fn: 'islandH', args: 'sxz' }, { name: 'seaRockH', fn: 'seaRockH', args: 'sxz' },
  { name: 'seaRockInfo', fn: 'seaRockInfo', args: 'sn:-3:3' }, { name: 'ferryPortInfo', fn: 'ferryPortInfo', args: 'sn:-12:12' },
  { name: 'basinInfo', fn: 'basinInfo', args: 'n:-3:3' }, { name: 'basinLevel', fn: 'basinLevel', args: 'x' },
  { name: 'baseHnoCove', fn: '(x,z)=>{ NO_COVE++; try{ return baseHr(x,z); } finally{ NO_COVE--; } }', args: 'xz' },
  { name: 'coastRoadZS', fn: 'x=>coastRoadZ(1,x)', args: 'x' }, { name: 'coastRoadZN', fn: 'x=>coastRoadZ(-1,x)', args: 'x' },
  { name: 'coastRoadHS', fn: 'x=>coastRoadH(1,x)', args: 'x' }, { name: 'coastRoadHN', fn: 'x=>coastRoadH(-1,x)', args: 'x' },
  { name: 'harbourInfo', fn: 'harbourInfo', args: 'sn:-12:12' }, { name: 'stationInfo', fn: 'stationInfo', args: 'n:-6:6' },
  { name: 'railState', fn: 'railState', args: 'x' }, { name: 'coveInfo', fn: 'coveInfo', args: 'sn:-12:12' },
  { name: 'cutW', fn: 'cutW', args: 'x' }, { name: 'portalDist', fn: 'portalDist', args: 'x' }, { name: 'roadDist', fn: 'roadDist', args: 'xz' },
  { name: 'headlandLight', fn: 'headlandLight', args: 'sn:-6:6' }, { name: 'islandLight', fn: 'islandLight', args: 'sn:-8:8' }, { name: 'rockLight', fn: 'rockLight', args: 'sn:-3:3' },
  { name: 'islandRoute', fn: '(sd,m)=>{ const R=islandRoute(sd,m), p=R&&R.loop.pts; return R&&{stops:R.stops,jetty:R.jetty,len:R.loop.len,n:p.length,stopI:R.loop.stopI,p0:p[0],pm:p[p.length>>1]}; }', args: 'sn:-8:8' },
  { name: 'chunkKind', fn: 'chunkKind', args: 'cxz' }, { name: 'piazzaInfo', fn: 'piazzaInfo', args: 'cxz' },
  { name: 'alleyInfo', fn: '(cx,cz)=>alleyInfo(cx,cz).map(A=>({dir:A.dir,hw:A.hw,f0:A.f(cx*C),f1:A.f(cx*C+17)}))', args: 'cxz' },
  { name: 'citadel', fn: 'i=>{ const r=[]; for (let j=-9;j<=9;j++){ const P=peakInfo(i,j), c=P&&citadelOf(P); r.push(c&&{N:c.N,f:c.f,x0:c.x0,x1:c.x1,z0:c.z0,z1:c.z1,gates:c.gates.map(g=>[g.k,g.x,g.z,g.r,g.rot,g.main?1:0]),foot:c.foot.map(o=>[o.x,o.z,o.hw,o.hd,o.rot]),tops:c.pts.map(p=>p.top),stairs:c.stairs.map(S=>S.length)}); } return r; }', args: 'n:-14:14' },
  { name: 'heightAtWide', fn: '(x,z)=>heightAt(x*4+7,z*1.5+3)', args: 'xz' },
  // a block built whole at full detail: how many pieces it adds to its geometry and a hash of every argument of each
  // (gbHash), with its colliders
  { name: 'chunk', fn: '(cx,cz)=>{ const H=gbHash(), add=GB.prototype.add; GB.prototype.add=function(...a){ H.add(this,a); return add.apply(this,a); }; let ch; try { ch=genChunk(cx,cz,0); } finally { GB.prototype.add=add; } return {kind:ch.kind,n:H.n,h:H.hex(),obbs:ch.obbs,circles:ch.circles,boats:ch.boats.length,reach:ch.reach}; }', args: 'chunks', pre: GB_HASH },
];

const SETS = {
  seedStrings: ['COAST', 'coast', '  lantern ', '8BO29PK7', '12345', '000000123', '1234567890', 'A', '', 'ÉTÉ', 'A VERY LONG SEED TEXT OF MORE THAN THIRTY-TWO CHARACTERS'],
  mathPts: { n: 20000, seed: 3 },          // Math's functions, as the browser computes them
  hashArgs: { n: 4000, seed: 1 },          // pseudo-random integer triples, small and large, negative and positive
  rngSeeds: [0, 1, 2, 12345, 4294967295, 2147483648, 987654321], rngLen: 64,
  noisePts: { n: 4000, seed: 2 },          // pseudo-random points, with fbm at 1 to 6 octaves
  xLine: { x0: -6000, x1: 6000, dx: 5 },   // coastZ(±1,x), railZ(x), railY(x)
  grid: { x0: -3000, x1: 3000, z0: -4000, z1: 4000, d: 20 },   // heightAt, baseH, seaDist
  blocks: { cx0: -75, cx1: 75, cz0: -100, cz1: 100 },          // isVillage, highGround, kind0
  islands: { m0: -5, m1: 5 },
  peaks: { i0: -14, i1: 14, j0: -9, j1: 9 },
  chunks: { cx0: -10, cx1: 10, cz0: -25, cz1: 25 },              // the blocks built whole (genChunk)
};

// runs in the page: every value for one seed, in the order given (1) or reversed (-1)
function sample(S, dir, PR) {
  const G = window.__village.__gen, out = {};
  const seq = n => { const a = [...Array(n).keys()]; return dir < 0 ? a.reverse() : a; };
  // a small generator of its own for the arguments, independent of the game's
  const mk = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const put = (key, n, f) => { const a = new Array(n); for (const i of seq(n)) a[i] = f(i); out[key] = a; };
  // Math's functions as this browser computes them, over arguments of the ranges the generator gives them
  { const R = mk(S.mathPts.seed), n = S.mathPts.n, m = {};
    const one = { sin: () => (R() - 0.5) * 2e4, cos: () => (R() - 0.5) * 2e4, tan: () => (R() - 0.5) * 10, asin: () => (R() - 0.5) * 2, atan: () => (R() - 0.5) * 100,
      exp: () => (R() - 0.5) * 40, log: () => R() * 1000, log1p: () => R() * 50, tanh: () => (R() - 0.5) * 10, sqrt: () => R() * 1e4, round: () => (R() - 0.5) * 20 };
    for (const k in one) { const a = [], r = []; for (let i = 0; i < n; i++) { const x = one[k](); a.push(x); r.push(Math[k](x)); } m[k] = { a, r }; }
    { const a = [], r = []; for (let i = 0; i < n; i++) { const x = (R() - 0.5) * 100, y = (R() - 0.5) * 100; a.push([x, y]); r.push(Math.atan2(x, y)); } m.atan2 = { a, r }; }
    { const a = [], r = []; for (let i = 0; i < n; i++) { const x = R() * 3, y = R() * 4 - 1; a.push([x, y]); r.push(Math.pow(x, y)); } m.pow = { a, r }; }
    { const a = [], r = []; for (let i = 0; i < n; i++) { const x = (R() - 0.5) * 1e4, y = (R() - 0.5) * 1e4, z = (R() - 0.5) * 1e3; a.push([x, y, z]); r.push(i & 1 ? Math.hypot(x, y, z) : Math.hypot(x, y)); } m.hypot = { a, r }; }
    out.math = m; }
  out.seedText = S.seedStrings.map(G.seedText); out.seedNumber = S.seedStrings.map(G.seedNumber);
  { const R = mk(S.hashArgs.seed), args = [];
    for (let i = 0; i < S.hashArgs.n; i++) { const sc = [10, 1000, 1e6, 3e9][i & 3]; args.push([Math.floor((R() - 0.5) * 2 * sc), Math.floor((R() - 0.5) * 2 * sc), Math.floor(R() * 5000)]); }
    out.hashArgs = args; put('hash', args.length, i => G.hash(...args[i])); }
  out.rng = S.rngSeeds.map(s => { const r = G.rng(s), a = []; for (let i = 0; i < S.rngLen; i++) a.push(r()); return a; });
  { const R = mk(S.noisePts.seed), pts = [];
    for (let i = 0; i < S.noisePts.n; i++) { const sc = [1, 50, 3000, 1e5][i & 3]; pts.push([(R() - 0.5) * 2 * sc, (R() - 0.5) * 2 * sc, Math.floor(R() * 2000), 1 + (i % 6)]); }
    out.noisePts = pts; put('vnoise', pts.length, i => G.vnoise(pts[i][0], pts[i][1], pts[i][2])); put('fbm', pts.length, i => G.fbm(...pts[i])); }
  { const L = S.xLine, n = Math.round((L.x1 - L.x0) / L.dx) + 1, X = i => L.x0 + i * L.dx;
    put('coastZS', n, i => G.coastZ(1, X(i))); put('coastZN', n, i => G.coastZ(-1, X(i)));
    put('railZ', n, i => G.railZ(X(i))); put('railY', n, i => G.railY(X(i))); }
  { const g = S.grid, nx = Math.round((g.x1 - g.x0) / g.d) + 1, nz = Math.round((g.z1 - g.z0) / g.d) + 1, P = i => [g.x0 + (i % nx) * g.d, g.z0 + Math.floor(i / nx) * g.d];
    put('heightAt', nx * nz, i => G.heightAt(...P(i))); put('baseH', nx * nz, i => G.baseH(...P(i))); put('seaDist', nx * nz, i => G.seaDist(...P(i))); }
  { const b = S.blocks, nx = b.cx1 - b.cx0 + 1, nz = b.cz1 - b.cz0 + 1, P = i => [b.cx0 + (i % nx), b.cz0 + Math.floor(i / nx)];
    put('isVillage', nx * nz, i => G.isVillage(...P(i)) ? 1 : 0); put('highGround', nx * nz, i => G.highGround(...P(i)) ? 1 : 0); put('kind0', nx * nz, i => G.kind0(...P(i))); }
  // an island's or a peak's record, without its functions and without the records it links back to (a town's P is
  // its peak): an object met again within its own branch is written as its path's key, '^'
  const plain = (o, up = []) => { if (o === null || typeof o !== 'object') return typeof o === 'function' ? undefined : o;
    if (up.includes(o)) return '^'; if (o instanceof Map || o instanceof Set) return `[${o.constructor.name} ${o.size}]`;
    if (ArrayBuffer.isView(o)) return Array.from(o);
    const u = [...up, o]; if (Array.isArray(o)) return o.map(v => plain(v, u) ?? null);
    const r = {}; for (const k of Object.keys(o)) { const v = plain(o[k], u); if (v !== undefined) r[k] = v; } return r; };
  { const I = S.islands, ms = []; for (let m = I.m0; m <= I.m1; m++) ms.push(m); if (dir < 0) ms.reverse();
    out.islandInfo = {}; for (const sd of [1, -1]) for (const m of ms) out.islandInfo[`${sd},${m}`] = plain(G.islandInfo(sd, m)); }
  { const P = S.peaks; out.peakInfo = {}; const ij = [];
    for (let i = P.i0; i <= P.i1; i++) for (let j = P.j0; j <= P.j1; j++) ij.push([i, j]); if (dir < 0) ij.reverse();
    for (const [i, j] of ij) out.peakInfo[`${i},${j}`] = plain(G.peakInfo(i, j)); }
  out.state = { HG: window.__gx('HG'), KO: window.__gx('KO'), NO_COVE: window.__gx('NO_COVE') };
  out.probes = {};
  for (const P of PR) {
    if (P.pre) window.__gx(P.pre);
    const f = window.__gx('(' + P.fn + ')'), a = P.args, r = [];
    const val = v => typeof v === 'boolean' ? (v ? 1 : 0) : v && typeof v === 'object' ? plain(v) : v;
    if (a === 'x') { const L = S.xLine, n = Math.round((L.x1 - L.x0) / L.dx) + 1; for (const i of seq(n)) r[i] = val(f(L.x0 + i * L.dx)); }
    else if (a === 'xz') { const g = S.grid, nx = Math.round((g.x1 - g.x0) / g.d) + 1, nz = Math.round((g.z1 - g.z0) / g.d) + 1; for (const i of seq(nx * nz)) r[i] = val(f(g.x0 + (i % nx) * g.d, g.z0 + Math.floor(i / nx) * g.d)); }
    else if (a === 'sxz') { const g = S.grid, d = g.d * 2, nx = Math.round((g.x1 - g.x0) / d) + 1, nz = Math.round((g.z1 - g.z0) / d) + 1, n = nx * nz;
      for (const i of seq(2 * n)) { const j = i % n; r[i] = val(f(i < n ? 1 : -1, g.x0 + (j % nx) * d, g.z0 + Math.floor(j / nx) * d)); } }
    else if (a === 'chunks') { const b = S.chunks, nx = b.cx1 - b.cx0 + 1, nz = b.cz1 - b.cz0 + 1; for (const i of seq(nx * nz)) r[i] = val(f(b.cx0 + (i % nx), b.cz0 + Math.floor(i / nx))); }
    else if (a === 'cxz') { const b = S.blocks, nx = b.cx1 - b.cx0 + 1, nz = b.cz1 - b.cz0 + 1; for (const i of seq(nx * nz)) r[i] = val(f(b.cx0 + (i % nx), b.cz0 + Math.floor(i / nx))); }
    else { const [k, A, B] = a.split(':'), lo = +A, n = +B - lo + 1;
      if (k === 'n') for (const i of seq(n)) r[i] = val(f(lo + i)) ?? null;
      else for (const i of seq(2 * n)) r[i] = val(f(i < n ? 1 : -1, lo + i % n)) ?? null; }
    out.probes[P.name] = r; }
  return out;
}

const canon = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(q => [q, v[q]])) : v);
function diff(a, b, at = '', out = []) {
  if (out.length > 20) return out;
  if (Object.is(a, b)) return out;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) { out.push(`${at}: ${a} != ${b}`); return out; }
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${at}.${k}`, out);
  return out;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--use-angle=metal', '--window-size=640,360'] });
fs.mkdirSync(OUT, { recursive: true });
let bad = 0;
async function run(seed, dir) {
  const p = await browser.newPage(); await p.setViewport({ width: 640, height: 360 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(`${ORIGIN}/index.html?seed=${encodeURIComponent(seed)}`);
  await p.waitForFunction(() => window.__village && window.__village.__gen && window.__gx, { timeout: 180000 });
  const got = await p.evaluate(s => window.__village.seed, seed);
  const d = await p.evaluate(sample, SETS, dir, PROBES); await p.close();
  if (errs.length) console.warn(`  page errors on ${seed}:`, errs.slice(0, 3));
  return { pageSeed: got, ...d };
}
for (const seed of SEEDS) {
  const t = Date.now(), d = await run(seed, 1);
  fs.writeFileSync(path.join(OUT, `${seed}.json`), canon({ seed, ...d }));
  console.log(`${seed}: ${d.heightAt.length} heights, ${d.kind0.length} blocks (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  if (CHECK) { const e = await run(seed, -1), D = diff(d, e); if (D.length) { bad++; console.log(`  differs in reverse order:\n   ${D.join('\n   ')}`); } else console.log('  same in reverse order'); }
}
const html = fs.readFileSync(path.join(ROOT, 'index.html'));
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ seeds: SEEDS, sets: SETS, probes: PROBES, indexSha256: crypto.createHash('sha256').update(html).digest('hex'), made: new Date().toISOString() }, null, 1));
await browser.close(); server.close();
process.exit(bad ? 1 : 0);
