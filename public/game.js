const $=s=>document.querySelector(s), KEY='gofish-v1';
/* ---------- words and pieces ---------- */
const NAMES=['You','Octavia','Shelly','Pinch'], COL=['Red','Green','Blue','Pink'];
const CARDS='images/cards/', PLAYERS='images/players/';
const ONE=['','one','two','three','four','five','six','seven','eight','nine','ten'];
const MANY=ONE.map(w=>w==='six'?'sixes':w+'s');
const ANIMAL=['','sea urchin','clownfish','starfish','stingray','seahorse','angelfish','pufferfish','swordfish','anglerfish','shark'];
const rank=id=>(id>>2)+1;
const file=id=>CARDS+COL[id&3].toLowerCase()+'-'+rank(id)+'.jpg';
const card=(id,st='')=>`<img class="card" src="${file(id)}" alt="" style="${st}">`;
const back=`<img class="card back" src="${CARDS}back.jpg" alt="">`;
/* Load every card up front so none pops in late. */
const ready=[CARDS+'back.jpg',...Array.from({length:40},(_,id)=>file(id))].map(src=>Object.assign(new Image(),{src}));
const fan=ids=>`<div class="fan" aria-hidden="true">${ids.map((id,i)=>card(id,`--i:${i-(ids.length-1)/2}`)).join('')}</div>`;
const four=r=>[0,1,2,3].map(c=>(r-1)*4+c);
/* Seats run clockwise from you at the bottom: Octavia left, Shelly top, Pinch right.
   Everyone asks the next seat, and the turn passes to that same seat.
   S.in lists the seats in play: always 0, plus the one to three opponents of this game. */
/* Two players start with seven cards each, three or four players with five. */
const start=seats=>seats.length===2?7:5;
const seatAfter=(seats,p)=>[1,2,3,4].map(k=>(p+k)%4).find(q=>seats.includes(q));
const after=p=>seatAfter(S.in,p);
/* The other players who still hold cards, clockwise from p. */
const others=p=>[1,2,3].map(k=>(p+k)%4).filter(q=>S.hands[q].length);
/* S.far is 0 (the next player) except in a stuck endgame: see settle(). */
const target=p=>{const o=others(p);return o[S.far%o.length]};
const list=a=>a.length>1?a.slice(0,-1).join(', ')+' and '+a.at(-1):a[0];
const count=(n,w)=>`${n} ${w}${n===1?'':'s'}`;

/* ---------- state ---------- */
let S, gen=0, pick=0, choosing=null, drawing=null, hurry=null, voice=false;
try{voice=localStorage.getItem(KEY+'-voice')==='1'}catch{}
function shuffle(d){for(let i=d.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[d[i],d[j]]=[d[j],d[i]]}return d}
/* n opponents, drawn at random. The deal moves clockwise from game to game; in the first one, you start. */
function deal(n,last){
  const seats=[0,...shuffle([1,2,3]).slice(0,n).sort()],dealer=last==null?seats.at(-1):seatAfter(seats,last);
  const d=shuffle([...Array(40).keys()]);
  const grid=()=>Array.from({length:4},()=>Array(11).fill(0));
  S={in:seats,hands:[0,1,2,3].map(p=>seats.includes(p)?d.splice(0,start(seats)):[]),pile:d,sets:[[],[],[],[]],turn:seatAfter(seats,dealer),dealer,know:grid(),none:grid(),log:[],far:0,misses:0,over:false,fresh:true};
}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}};
const log=t=>S.log.unshift(t);

/* A stale game's promises never resolve, so its loop simply stops. */
const later=f=>{const g=gen;return new Promise(res=>f(v=>{if(g===gen)res(v)}))};
/* Every delay in the game is a clock, so that pausing can stop them all and resuming finishes what was left. */
let held=false, frozen=[];
const clocks=new Set();
function clock(ms,fn){
  const c={left:ms,
    go(){c.at=performance.now();c.id=setTimeout(()=>{clocks.delete(c);fn()},c.left)},
    stop(){clearTimeout(c.id);c.left=Math.max(0,c.left-(performance.now()-c.at))},
    cancel(){clearTimeout(c.id);clocks.delete(c)}};
  clocks.add(c);if(!held)c.go();return c;
}
function hold(on){
  if(held===on)return;held=on;
  for(const c of clocks)on?c.stop():c.go();
  if(on){frozen=document.getAnimations().filter(a=>a.playState==='running');frozen.forEach(a=>a.pause())}
  else{frozen.forEach(a=>a.play());frozen=[]}
  try{on?speechSynthesis.pause():speechSynthesis.resume()}catch{}
}
const wait=ms=>later(ok=>{const c=clock(ms,done);function done(){c.cancel();hurry=null;ok()}hurry=done});

/* ---------- drawing the table ---------- */
$('#foes').innerHTML=[1,2,3].map(p=>`<div class="foe" id="p${p}"><img class="av" src="${PLAYERS+NAMES[p].toLowerCase()}.jpg" alt="" style="--mask:url(${PLAYERS+NAMES[p].toLowerCase()}-mask.jpg)"><span class="name">${NAMES[p]}</span><span class="minis"></span><span class="info"></span></div>`).join('');
function render(){
  $('#foes').style.setProperty('--n',S.in.length-1);
  for(const p of [1,2,3]){
    const n=S.hands[p].length,el=$('#p'+p);
    el.hidden=!S.in.includes(p);
    el.querySelector('.minis').innerHTML=back.repeat(Math.min(n,9));
    el.querySelector('.info').textContent=`${count(n,'card')}, ${count(S.sets[p].length,'set')}`;
  }
  $('.deck').innerHTML=[0,4,8].slice(0,Math.ceil(S.pile.length/7)).map(y=>`<img class="card back" src="${CARDS}back.jpg" alt="" style="top:${8-y}px">`).join('');
  $('#left').textContent=S.pile.length?S.pile.length+' left':'Pile empty';
  const by={};for(const id of [...S.hands[0]].sort((a,b)=>a-b))(by[rank(id)]??=[]).push(id);
  $('#hand').innerHTML=Object.entries(by).map(([r,ids])=>`<button class="grp" data-r="${r}" aria-label="${count(ids.length,'card')} numbered ${r}, ${ANIMAL[r]}: ${ids.map(i=>COL[i&3]).join(', ')}">${ids.map(i=>card(i)).join('')}</button>`).join('')||(S.over?'':'<p>You have no cards left. The others are finishing the last sets.</p>');
  $('#mysets').innerHTML=`<span>${S.sets[0].length?count(S.sets[0].length,'set'):'No sets yet'}</span>`+(S.sets[0].length?`<span style="padding-left:10px;display:flex">${back.repeat(S.sets[0].length)}</span>`:'');
  marks();
}
function marks(lit=0){
  $('#turn').textContent=S.over?'':S.turn?`${NAMES[S.turn]} is playing`:'Your turn';
  for(const p of [1,2,3]){$('#p'+p).classList.toggle('target',(choosing?target(0):lit)===p)}
  $('#bPause').disabled=S.over;
  for(const e of document.querySelectorAll('.grp')){e.classList.toggle('can',!!choosing);e.setAttribute('aria-pressed',!!choosing&&pick==e.dataset.r)}
  $('#pile').disabled=!drawing;$('#pile').classList.toggle('ready',!!drawing);
}
/* One bubble for everything said. Its tail points at whoever is speaking. */
function say(who,{small='',big,cards=[],tone='',acts='',extra='',still=false}){
  const b=$('#say');
  b.className=(who?'':'me ')+tone;
  b.innerHTML=`<div><p class="small">${small}</p><p class="big">${big}</p>${extra}<div class="acts">${acts}</div></div>${cards.length?fan(cards):''}`;
  for(const p of [1,2,3])$('#p'+p).classList.toggle('speaking',who===p);
  tail(who);
  if(!still){void b.offsetWidth;b.classList.add('pop')}
}
let tailOf=0;
function tail(who=tailOf){tailOf=who;const b=$('#say').getBoundingClientRect(),a=(who?$('#p'+who):$('#you')).getBoundingClientRect();
  $('#say').style.setProperty('--tx',Math.max(50,Math.min(b.width-50,a.left+a.width/2-b.left))+'px')}
addEventListener('resize',()=>tail());
function speak(who,text){
  if(!voice||!self.speechSynthesis)return;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.pitch=[1,1.5,.7,1.9][who];u.rate=1.05;speechSynthesis.speak(u)}catch{}
}
const next='<button class="go soft" data-next>Next</button>';
const button=(label,cls='')=>`<button class="go ${cls}" data-ok>${label}</button>`;
let okd=null;const press=()=>later(ok=>{okd=ok;$('[data-ok]')?.focus({preventScroll:true})});

const spot=p=>p==='pile'?$('.deck'):p?$('#p'+p+' .minis'):$('#hand');
function fly(ids,from,to,shown){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return wait(50);
  const a=spot(from).getBoundingClientRect(),z=spot(to).getBoundingClientRect();
  ids.forEach((id,i)=>{
    const t=document.createElement('div');t.innerHTML=shown?card(id):back;const c=t.firstChild;c.classList.add('fly');document.body.append(c);
    const w=c.offsetWidth,h=c.offsetHeight,at=r=>`translate(${r.left+r.width/2-w/2+i*18}px,${r.top+r.height/2-h/2}px)`;
    c.style.left=c.style.top=0;
    c.animate([{transform:at(a)+' scale(.6)'},{transform:at(z)+' rotate(8deg)'}],{duration:620,delay:i*80,easing:'ease-in-out',fill:'both'});
    clock(660+i*80,()=>c.remove());
  });
  return wait(680+ids.length*80);
}

/* ---------- your question ---------- */
function compose(still){
  const to=target(0),t=NAMES[to];
  const why=to===after(0)?'':S.hands[after(0)].length?`No cards moved for a whole round, so you ask ${t} this time`:`${NAMES[after(0)]} has no cards, so you ask ${t}`;
  say(0,{still,small:pick?'Ready to ask':why?why+'. Tap a card in your hand':'Your turn: tap a card in your hand',
    big:`${t}, do you have any ${pick?`<u>${MANY[pick]}</u>`:'<span class="gap"></span>'}?`,cards:pick?four(pick):[],
    acts:`<button class="go" data-ask ${pick?'':'disabled'}>Ask ${t}</button>`});
  marks();
}
const human=()=>later(ok=>{pick=0;choosing=ok;compose()});

/* ---------- computer players: only public knowledge, and a patchy memory ---------- */
function think(p){
  const t=target(p);let best;
  for(const r of new Set(S.hands[p].map(rank))){
    const own=S.hands[p].filter(i=>rank(i)===r).length,recall=Math.random()<.7;
    let v=own+Math.random()*2.5;
    if(recall&&S.know[t][r])v+=8+S.know[t][r]*2; else if(recall&&S.none[t][r])v-=8;
    if(!best||v>best.v)best={v,r};
  }
  return best.r;
}

/* ---------- play ---------- */
const poss=p=>p?NAMES[p]:'you';
async function book(p){
  for(let r=1;r<=10;r++)if(S.hands[p].filter(i=>rank(i)===r).length===4){
    S.hands[p]=S.hands[p].filter(i=>rank(i)!==r);S.sets[p].push(r);
    for(let q=0;q<4;q++){S.know[q][r]=0;S.none[q][r]=1}
    log(`${NAMES[p]} completed the ${MANY[r]}`);render();
    say(p,{small:p?`${NAMES[p]} puts four cards face down`:'You put four cards face down',big:`I have all four ${MANY[r]}!`,cards:four(r),tone:'yes',acts:next});
    speak(p,`I have all four ${MANY[r]}!`);await wait(2200);
  }
}
const ended=()=>S.over=S.sets.flat().length===10;
/* After every question: refill empty hands, then see who plays next. */
async function settle(p,hit){
  for(const q of [0,1,2,3].map(k=>(p+k)%4).filter(q=>S.in.includes(q)))if(!S.hands[q].length&&S.pile.length){
    say(q,{small:`${q?NAMES[q]+' has':'You have'} no cards left`,big:'I draw a new card.',acts:next});await wait(900);
    const id=S.pile.pop();await fly([id],'pile',q,!q);S.hands[q].push(id);
    S.none[q]=S.none[q].map((v,k)=>S.sets.some(s=>s.includes(k))?1:0);
    log(`${NAMES[q]} ran out of cards and drew one`);render();
  }
  if(ended())return;
  /* One question per turn: play always moves on, even after getting a card. */
  S.turn=others(p)[0];
  /* With the pile empty, two players sitting opposite could hold halves of a set forever.
     So after a whole round in which no card moved, everyone asks one seat further along. */
  if(hit)S.far=S.misses=0;
  else if(!S.pile.length&&++S.misses>=S.hands.filter(h=>h.length).length){S.far++;S.misses=0}
}

async function turn(p){
  if(p)await wait(500);
  const t=target(p),r=p?think(p):await human();
  choosing=null;
  const q=`${p&&!t?'Do':NAMES[t]+', do'} you have any ${MANY[r]}?`;
  const got=S.hands[t].filter(i=>rank(i)===r),n=got.length;
  S.know[p][r]=Math.max(1,S.know[p][r]);S.none[p][r]=0;
  const label=n===1?ONE[r]:MANY[r];
  say(p,{small:p?`${NAMES[p]} asks ${poss(t)}`:`You ask ${NAMES[t]}`,big:q.replace(MANY[r],`<u>${MANY[r]}</u>`),cards:four(r),
    acts:t?(p?next:''):button(n?`Yes, give my ${n===1?'':n+' '}${label}`:'Go Fish!')});
  marks(t);speak(p,q);
  if(t)await wait(p?2300:1300);
  else{document.querySelector(`.grp[data-r="${r}"]`)?.classList.add('asked');await press()}
  const asked=`${p?NAMES[p]:'You'} asked ${poss(t)} for ${MANY[r]}`;
  if(n){
    say(t,{small:asked,big:`Yes! Here ${n===1?'is':'are'} my ${n===1?'':ONE[n]+' '}${label}.`,cards:got,tone:'yes'});marks(p);
    speak(t,`Yes! Here you go.`);await wait(1000);
    await fly(got,t,p,true);
    S.hands[t]=S.hands[t].filter(i=>rank(i)!==r);S.hands[p].push(...got);
    S.know[p][r]+=n;S.know[t][r]=0;S.none[t][r]=1;
    log(`${asked} and got ${n}`);render();await book(p);await settle(p,true);return;
  }
  S.none[t][r]=1;S.know[t][r]=0;
  if(!S.pile.length){
    say(t,{small:`${asked}. The pile is empty, so nobody draws`,big:'Go Fish!',tone:'no',acts:next});speak(t,'Go Fish!');marks(p);
    log(`${asked}: Go Fish, but the pile is empty`);await wait(1700);await settle(p,false);return;
  }
  say(t,{small:asked,big:'Go Fish!',tone:'no',acts:p?'':'<button class="go" data-draw>Draw a card</button>'});speak(t,'Go Fish!');marks(p);
  /* Fishing the number asked for earns one more draw, for as long as it keeps happening and the pile lasts. */
  let hit=false;
  for(let more=true;more;){
    if(p)await wait(hit?2000:1200);else{await later(ok=>{drawing=ok;marks()});drawing=null;marks()}
    const id=S.pile.pop(),d=rank(id),lucky=d===r,name=`${d===8?'an':'a'} ${ONE[d]}`;
    await fly([id],'pile',p,!p||lucky);
    S.hands[p].push(id);
    if(lucky)S.know[p][r]++;else S.none[p]=S.none[p].map((v,k)=>S.sets.some(s=>s.includes(k))?1:0);
    log(hit?`${p?NAMES[p]:'You'} drew one more${lucky?', and fished another':''}`:`${asked}: Go Fish${lucky?', and fished one':''}`);
    render();
    more=lucky&&S.pile.length>0;hit||=lucky;
    if(lucky){
      say(p,{small:(p?`${NAMES[p]} shows the card and `:'You show the card and ')+(more?(p?'draws one more':'draw one more'):(p?'keeps it':'keep it')),
        big:`I fished ${name}!`,cards:[id],tone:'yes',acts:more&&!p?'<button class="go" data-draw>Draw one more</button>':next});
      speak(p,`I fished ${name}!`);if(!more)await wait(2000);
    }else if(!p){say(0,{small:'You keep the card',big:`You fished ${name}.`,cards:[id],acts:next});await wait(1900)}
  }
  await book(p);await settle(p,hit);
}

function finish(){
  const top=Math.max(...S.sets.map(s=>s.length)),win=S.in.filter(p=>S.sets[p].length===top);
  const who=list(win.map(p=>NAMES[p])),big=win.length>1?`${who} tie!`:win[0]?`${who} wins!`:'You win!';
  render();
  say(win[0],{small:'All ten sets are made, so the game is over',big,tone:'yes',
    extra:`<ul class="score">${S.in.map(p=>`<li><span>${NAMES[p]}</span><i style="width:${S.sets[p].length/top*100}%"></i><b>${S.sets[p].length}</b></li>`).join('')}</ul>`,acts:'<button class="go" data-again>Play again</button>'});
  save();
}
async function play(){
  gen++;choosing=drawing=okd=hurry=null;
  for(const c of clocks)c.cancel();document.querySelectorAll('.fly').forEach(c=>c.remove());
  render();
  if(S.over)return finish();
  if(S.fresh){
    const s=S.turn,d=S.dealer;
    say(0,{small:S.in.length>2?'Your opponents are here':'Your opponent is here',big:`You play against ${list(S.in.slice(1).map(p=>NAMES[p]))}.`,acts:next});
    await wait(2000);
    say(d,{small:`${d?NAMES[d]+' deals':'You deal'} ${ONE[start(S.in)]} cards to each player`,big:s?`${NAMES[s]} starts.`:'You start!',acts:next});
    await wait(1700);
    for(const p of S.in)await book(p);
    S.fresh=false;ended();
  }
  while(!S.over){save();render();await turn(S.turn)}
  finish();
}
const fresh=n=>{deal(n,S?.dealer);save();play()};

/* ---------- controls ---------- */
$('#hand').onclick=e=>{const g=e.target.closest('.grp');if(g&&choosing){pick=+g.dataset.r;compose(true)}};
$('#say').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if('next' in b.dataset)hurry?.();
  if('ok' in b.dataset){const f=okd;okd=null;f?.()}
  if('ask' in b.dataset&&choosing&&pick){const f=choosing;choosing=null;f(pick)}
  if('draw' in b.dataset)draw();
  if('again' in b.dataset)choose();
};
const draw=()=>{const f=drawing;drawing=null;f?.()};
$('#pile').onclick=draw;
/* The game stands still behind any open window: pause, rules, cards, moves or new game. */
const open=id=>{if(!document.querySelector('dialog[open]')){hold(true);$(id).showModal()}};
for(const d of document.querySelectorAll('dialog'))d.addEventListener('close',()=>hold(false));
const pause=()=>{if(S&&!S.over)open('#dPause')};
$('#bPause').onclick=pause;
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='p'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat&&!document.querySelector('dialog[open]')){e.preventDefault();pause()}});
$('#bRules').onclick=()=>open('#dRules');
/* Cards: all ten animals, and the four colors of the one tapped. */
$('#kinds').innerHTML=ANIMAL.slice(1).map((a,i)=>`<button class="kind" data-r="${i+1}">${card(i*4+2)}<span>${i+1} ${a}</span></button>`).join('');
const colors=r=>{
  $('#colors').innerHTML=`<h3>${r} ${ANIMAL[r]}</h3>`+four(r).map(id=>`<span>${card(id)}${COL[id&3]}</span>`).join('');
  for(const k of document.querySelectorAll('.kind'))k.setAttribute('aria-pressed',k.dataset.r==r);
};
colors(1);
$('#kinds').onclick=e=>{const k=e.target.closest('.kind');if(k)colors(+k.dataset.r)};
$('#bCards').onclick=()=>open('#dCards');
$('#bMoves').onclick=()=>{$('#moves').innerHTML=S.log.map(t=>`<li>${t}</li>`).join('')||'<li>No moves yet</li>';open('#dMoves')};
/* The popup that picks how many opponents. It opens when the app starts and for every new game.
   With a game already on the table, closing it carries on with that game. */
function choose(){
  const keep=$('#keep');
  keep.hidden=!S;keep.autofocus=!!S;
  keep.textContent=S?.over?'Back to the result':'Keep playing';
  $('#lose').hidden=!S||S.over;
  open('#dNew');
}
$('#bNew').onclick=choose;
$('#dNew').addEventListener('close',e=>{const n=+e.target.returnValue;e.target.returnValue='';if(n)fresh(n);else if(!S)choose()});
const vb=()=>{$('#bVoice').textContent=voice?'Voice on':'Voice off';$('#bVoice').setAttribute('aria-pressed',voice)};vb();
if(!self.speechSynthesis)$('#bVoice').hidden=true;
$('#bVoice').onclick=()=>{voice=!voice;vb();try{localStorage.setItem(KEY+'-voice',voice?'1':'0')}catch{}if(voice)speak(0,'Do you have any sevens?');else self.speechSynthesis?.cancel()};

/* ---------- start, or carry on from the start of the last turn ---------- */
const good=s=>s&&Array.isArray(s.hands)&&s.hands.length===4&&Array.isArray(s.pile)&&s.know&&s.none&&s.log;
let saved=null;
try{saved=JSON.parse(localStorage.getItem(KEY))}catch{}
/* A game that ended under the older, shorter rules is not worth reopening. */
if(good(saved)&&!(saved.over&&saved.sets.flat().length<10)){S={far:0,misses:0,in:[0,1,2,3],...saved};play()}
choose();
document.fonts?.ready.then(()=>tail());
