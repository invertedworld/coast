// Optional local preview. Only the computer serves the island and issues invitations.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { isIPv4 } from 'node:net';
import { resolve, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [ip,kit,three]=process.argv.slice(2);
if (!three || !isIPv4(ip) || !/^(127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip))
  throw Error('Usage: node phone/serve.mjs PRIVATE_IPV4 SDK_DIRECTORY THREE_DIRECTORY');
const root=fileURLToPath(new URL('../',import.meta.url)), local='http://127.0.0.1:8765', origin='http://'+ip+':8766';
const version=async dir=>JSON.parse(await readFile(resolve(dir,'package.json'),'utf8')).version;
if (await version(kit)!=='0.40.5' || await version(three)!=='0.160.0') throw Error('Check the SDK and three.js versions');
const { ControllerHost }=await import(pathToFileURL(resolve(kit,'adapters/node-host.mjs')));
// As in the published copy, serve three.js locally. Use the fallback fonts here.
const html=(await readFile(resolve(root,'index.html'),'utf8'))
  .replace(/<link [^>]*https:\/\/fonts[^>]*>/g,'')
  .replaceAll('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js','./three.js')
  .replace('<title>Coast</title>','<title>Coast</title><meta name="coast-phone">');

const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
  '.mp3':'audio/mpeg','.jpg':'image/jpeg','.json':'application/json'};
function serve(base,computer){
  return createServer(async (req,res)=>{
    const end=(status,body='',type='text/plain; charset=utf-8')=>{
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
        'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'}); res.end(body); };
    if ('http://'+req.headers.host!==base) return end(403);
    try{
      const path=decodeURIComponent(new URL(req.url,base).pathname);
      if (computer && path==='/invite' && req.method==='POST'){
        if (req.headers.origin!==local) return end(403);
        if (room) return end(409);
        return end(200,JSON.stringify(await invite()),types['.json']); }
      if (req.method!=='GET') return end(405);
      let file;
      if (/^\/sdk\/[a-z0-9-]+\.mjs$/.test(path)) file=resolve(kit,'src',path.slice(5));
      if (path==='/sdk/LICENSE.md') file=resolve(kit,'LICENSE.md');
      if (!computer && path==='/join') file=resolve(root,'phone/controller.html');
      if (computer && path==='/phone/controls.mjs') file=resolve(root,'phone/controls.mjs');
      if (computer){
        if (path==='/' || path==='/index.html') return end(200,html,types['.html']);
        if (path==='/three.js') file=resolve(three,'build/three.module.js');
        if (path==='/three-LICENSE') file=resolve(three,'LICENSE');
        if (path==='/phone/monitor.mjs' || path==='/sounds.json' ||
            /^\/(cat|photo|people|fauna|sky|sounds|village sounds)\/[^/]+\.(js|jpg|mp3)$/.test(path)) file=resolve(root,path.slice(1)); }
      if (!file) return end(404);
      end(200,await readFile(file),types[extname(file)]);
    }catch{ end(503); }
  });
}

let room=null;
async function invite(){
  const server=serve(origin,false);
  const host=room=new ControllerHost({server,origin,allowedOrigins:[local],maxPlayers:1,game:{id:'coast',name:'Coast',controls:{}}});
  let seen=Date.now();
  const watch=setInterval(()=>{
    if (host.hosts.size) seen=Date.now();
    if (Date.now()-seen>15000 || Date.now()>host.expires) stop();
  },1000);
  function stop(){
    if (room!==host) return;
    clearInterval(watch); room=null; server.close();
    for (const id of host.players.keys()) host.remove(id);
    host.close(); }
  host.on('command',({command})=>{ if (command==='end') stop(); });
  host.on('event',({playerId,event})=>{ if (event==='controller-leave') host.remove(playerId); });
  try{
    await new Promise((ok,fail)=>server.once('error',fail).listen(8766,ip,ok));
    const {room,hostToken,endpoint,joinURL}=host.credentials();
    return {room,hostToken,endpoint,joinURL};
  }catch(e){ stop(); throw e; }
}
serve(local,true).listen(8765,'127.0.0.1',()=>console.log('Open '+local));
