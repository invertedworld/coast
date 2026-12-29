import { layout, phonePad } from './controls.mjs';

export function install({state,actions,close,draw,toast}){
  const box=document.createElement('dialog');
  box.className='share'; box.id='phone'; box.style.margin='0'; box.style.color='var(--plaster)';
  box.setAttribute('aria-labelledby','phoneTitle');
  box.innerHTML=`<h2 id="phoneTitle">Phone controls</h2>
    <p style="color:var(--verdigris)">P1 Phone</p>
    <canvas style="max-width:min(260px,44vh)" aria-label="Controller+ invitation" title="Scan with the phone camera"></canvas>
    <div role="status"></div>
    <div class="foot"><button>Cancel</button><button style="background:var(--accent-deep)">Connect</button></div>`;
  document.body.append(box);
  const qr=box.querySelector('canvas'), status=box.querySelector('[role=status]'), [back,connect]=box.querySelectorAll('button');
  let session=null, attempt=0, player=null, menu=false, last='', acting=false;
  let page, current;
  const pad=phonePad();
  function show(text,button='',cancel='Cancel'){
    connect.onclick=button==='Disconnect'?()=>{ stop(); box.close(); }:start;
    back.onclick=()=>{ if (cancel==='Cancel') stop(); box.close(); };
    status.textContent=text; connect.hidden=!button; connect.textContent=button; back.textContent=cancel;
    qr.style.display='none'; qr.width=0; }
  function open(){ close(); box.showModal(); sync(); }
  function notify(text){
    if (document.pointerLockElement || state().mode==='busy') toast('P1 Phone',text);
    else open(); }
  const group=document.createElement('div');
  group.className='group';
  group.innerHTML=`<h3>Phone controls</h3>
    <div class="row"><span>Left and right sticks</span><span>Move and look</span></div>
    <div class="row"><span>Scene</span><span>Places and pause</span></div>
    <div class="row"><span>Camera</span><span>Lens controls</span></div>`;
  document.querySelector('#help [data-pane=keys] .controls:last-child').append(group);
  for (const foot of document.querySelectorAll('#help .foot,.tmenu .foot')){
    const b=document.createElement('button'); b.textContent='Phone controls'; b.type='button';
    b.onclick=()=>{ b.blur(); open(); }; foot.prepend(b); }
  function stop(){
    attempt++; pad.clear(); player=null; menu=false; last='';
    const old=session; session=null;
    if (old){ old.command('end'); old.close(); }
    show('Controller+ · Local network only · HTTP','Connect','Play here'); }
  function fail(text){ stop(); show(text,'Retry'); if (!box.open) notify(text); }
  function sync(){
    if (!player) return;
    const s=state(), blocked=box.open || document.hidden || s.mode==='busy';
    if (blocked || s.mode==='camera') menu=false;
    const next=blocked?{mode:'busy'}:{...s,menu};
    const key=JSON.stringify(next);
    if (key===last) return;
    pad.clear(); page=layout(next); current=next;
    try{ if (session.command('view',{playerId:player,view:{kind:'gamepad',title:'Coast',playerLabel:'P1 Phone',
        playerColor:'#7cc3ad',coast:{...page,paused:s.paused}}})) last=key; }
    catch{ fail('Phone controls unavailable'); }
  }
  function join(s,link){
    const on=(type,f)=>s.on(type,e=>{ if (session===s) f(e); });
    const away=()=>{ pad.clear(); player=null; menu=false; last=''; };
    on('state',({room})=>{
      const p=room.players[0];
      if (p?.connected){
        if (player===p.id) return;
        away(); player=p.id; show('Paired','Disconnect','Back');
        box.close(); toast('P1 Phone','Paired'); sync();
      } else if (p){
        away(); show('Reconnecting','Disconnect','Back'); notify('Reconnecting');
      } else {
        away(); show('Waiting for phone'); draw(qr,link); qr.style.display='block'; if (!box.open) notify('Disconnected');
      }
    });
    on('join-token',e=>{ link=e.joinURL; });
    on('device-left',away);
    on('disconnected',()=>{
      away(); if (!s.reconnect) return fail('Connection closed');
      show('Reconnecting'); notify('Reconnecting'); });
    on('error',()=>{ if (!s.reconnect || s.ready) fail('Connection failed'); });
    on('device-input',({playerId,input:v})=>{
      if (playerId!==player) return;
      sync();
      if (!player || current.mode==='busy' || current.menu) return;
      pad.receive(v,current.mode,performance.now());
    });
    on('player-event',({playerId,event,payload})=>{
      if (playerId!==player || event!=='coast') return;
      const a=payload?.action;
      sync();
      if (!player || typeof a!=='string' || payload.title!==page.title || !page.keys.some(([key])=>key===a)) return;
      acting=true;
      try{ menu=a==='menu' && !menu; if (a!=='menu') actions[a](); }
      finally{ acting=false; sync(); }
    });
  }
  async function start(){
    const id=++attempt;
    show('Connecting…');
    try{
      const {Session}=await import('/sdk/client.mjs');
      if (id!==attempt) return;
      const r=await fetch('/invite',{method:'POST',signal:AbortSignal.timeout(8000)});
      if (!r.ok) throw Error();
      const {room,hostToken,endpoint,joinURL}=await r.json();
      if (id!==attempt) return;
      const s=session=new Session({role:'host',room,token:hostToken,endpoint,peer:false,relayMove:false,features:['seat-lifecycle']});
      join(s,joinURL); await s.connect();
    }catch{ if (id===attempt) fail('Local controller unavailable'); }
  }
  box.oncancel=e=>{ e.preventDefault(); back.click(); };
  box.onclose=sync;
  document.addEventListener('visibilitychange',sync);
  addEventListener('pagehide',stop);
  stop(); open();

  return {
    get open(){ return box.open; },
    get acting(){ return acting; },
    poll(){ sync(); return pad.read(page,performance.now()); }
  };
}
