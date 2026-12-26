// A number is held like a button on the standard controller. A name is a single menu action.
export function layout(s){
  const {mode,menu,crouch,paused,astern,manual}=s;
  const swim=mode==='swim', flight=mode==='flight', helm=mode==='dinghy', street=mode==='street';
  const walk=street || mode==='coach' || mode==='ferry'&&!astern;
  const move=swim?'Swim':flight?'Fly':helm?'Helm':walk?'Move':'';
  const view=(title,keys,left=move,right='Look')=>({title,keys:keys.filter(Boolean),left,right});
  if (mode==='busy') return view('On computer',[],'','');
  if (mode==='camera') return view('Camera',[[4,'Zoom −'],[5,'Zoom +'],[13,'Near'],[12,'Far'],
    ['darker','EV −'],['lighter','EV +'],['auto','Autofocus'],['camera','Lower'],['photo','Photo']],s.move?'Move':'');
  if (menu) return view('Scene',[
    ['origin','Origin'],['ptrain','Passenger train'],['gtrain','Goods train'],['ferry','Ferry'],
    ['dinghy',helm?'Leave boat':'Dinghy'],['wreck',s.returning?'Return':'Shipwreck'],['whale','Whale'],['dolphin','Dolphin'],
    ['compass','Compass'],['pause',paused?'Resume':'Pause'],['fly',flight?'Land':'Fly'],['menu','Back']
  ],'','');
  const distance=astern || mode==='follow';
  return view(({street:'On foot',swim:'Swimming',flight:'Flight',train:'Train',coach:'Coach',ferry:'Ferry',
    dinghy:'Dinghy',chase:'Train',follow:'Following'})[mode]||'Coast',[
    ['menu','Scene'],['fly',flight?'Land':'Fly'],!swim&&['camera','Camera'],
    !flight&&!swim&&['next','Next view'],(street||flight||swim)&&[0,street?'Jump':'Rise'],
    flight||swim?[1,swim?'Dive':'Descend']:walk&&['crouch',crouch?'Stand':'Crouch'],
    (street||swim)&&['torch','Torch'],(walk||mode==='train')&&['sit',s.seated?'Stand up':'Sit'],
    helm&&manual&&[6,'Ease'],helm&&manual&&[7,'Haul in'],helm&&!(manual&&astern)&&['dinghy','Leave boat'],
    (helm||mode==='ferry')&&['jump','Overboard'],swim&&['dinghy','Dinghy'],
    distance&&[4,'Further'],distance&&[5,'Nearer'],['photo','Photo']
  ]);
}

// The SDK refreshes a held stick every 400 ms. Forget it if the computer stops hearing from the host.
// A tap between two frames counts as a jump, but never carry it through a change of view or connection.
export function phonePad(){
  let input=null, at=0, jump=false, ready=false;
  return {
    clear(){ input=null; jump=false; ready=false; },
    receive(v,mode,now){
      // A fresh layout sends neutral first. Ignore controls still down from the last view.
      if (!ready && (v.axes.some(Boolean) || v.buttons.some(Boolean))) return;
      ready=true;
      if (mode==='street' && !input?.buttons[0] && v.buttons[0]) jump=true;
      input=v; at=now; },
    read(page,now){
      if (!input || now-at>1200){ input=null; jump=false; return null; }
      const axes=[...input.axes], buttons=[];
      if (!page.left) axes[0]=axes[1]=0;
      if (!page.right) axes[2]=axes[3]=0;
      for (const [i] of page.keys) if (typeof i==='number') buttons[i]=input.buttons[i];
      if (jump){ buttons[0]=1; jump=false; }
      return {axes,buttons}; }
  };
}
