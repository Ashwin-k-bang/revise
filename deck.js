/* deck page: question list, viewer, tags, timed flashcard practice */
let find='',view=null,filt='';
const plain=h=>new DOMParser().parseFromString(h.replace(/<(br|hr|\/div|\/p)[^>]*>/g,' $&'),'text/html').body.textContent.trim();
async function cardsOf(d){const c=await get('cards',d.id);if(!c)return null;
 const m=new Map(c.cards.map(x=>[x.i,x]));
 for(const r of(await all('recs')).filter(r=>r.k=='e'&&r.base==d.base))r.gone?m.delete(r.card):m.set(r.card,{...m.get(r.card),i:r.card,q:r.q,a:r.a});
 return[...m.values()]}
/* tags: one synced list (order = outermost line first) plus one record per tagged card */
const DEF=[{id:'time',name:'Time Consuming',col:'#F97316'},{id:'doubt',name:'Doubt/CNS',col:'#E5484D'},{id:'important',name:'Important',col:'#F59E0B'},{id:'mastered',name:'Mastered',col:'#16A34A'}];
const tagList=async()=>(await get('recs','tags'))?.list||DEF;
const tagMap=async base=>new Map((await all('recs')).filter(r=>r.k=='g'&&r.base==base).map(r=>[r.card,r.tg]));
const setTags=(base,card,tg)=>change({id:`g:${base}:${card}`,k:'g',base,card,tg});
const lines=(T,tg)=>{const c=T.filter(t=>tg.includes(t.id)).map(t=>t.col);return c.length?` style="border:2px solid ${c[0]};box-shadow:${c.slice(1).map((x,i)=>`inset 0 0 0 ${2*(i+1)}px ${x}`).join(',')||'none'};padding:${10+2*c.length}px"`:''};
const chips=(T,tg)=>`<div class="tags">${T.map(t=>`<button data-tag="${t.id}" aria-pressed="${tg.includes(t.id)}" style="--t:${t.col}">${esc(t.name)}</button>`).join('')}<button data-tags>Edit tags</button></div>`;
async function home(){
 session=null;const id=location.hash.slice(3),d=id&&await get('recs',id),on=!!d&&!d.del;
 $('#dash').hidden=on;$('#app').hidden=!on;if(!on){view=null;if(location.hash)history.replaceState(null,'',location.pathname);return load()}
 await load();const cards=await cardsOf(d);if(!cards)return $('#app').innerHTML='<p><button data-home>Back</button> Cards are still downloading.</p>';
 if(d.n!=cards.length){await change({...d,n:cards.length});await load()}
 const T_=await tagList(),G=await tagMap(d.base),of=c=>G.get(c.i)||[];
 if(view&&view.deck==id){const i=cards.findIndex(c=>c.i==view.card),c=cards[i];
  if(c)return $('#app').innerHTML=`<div class="bar"><button data-list>All questions</button><span class="sp"></span><button data-edit="${c.i}">Edit</button><button data-one="${c.i}">Practice this</button></div>
  <p>Question ${i+1} of ${cards.length}</p><div class="card"${lines(T_,of(c))}>${view.show?c.a:c.q}</div><button class="wide" data-reveal>${view.show?'Show question':'Show answer'}</button>${chips(T_,of(c))}
  <div class="bar"><button data-go="${cards[i-1]?.i||''}"${i?'':' disabled'}>Previous</button><span class="sp"></span><button data-go="${cards[i+1]?.i||''}"${i<cards.length-1?'':' disabled'}>Next</button></div>`}
 view=null;
 const t=T.find(x=>x.id==id),s=scoreOf(t,BK,AT),mine=AT.filter(a=>a.t==id),by={};mine.forEach(a=>(by[a.q]??=[]).push(a.ts));
 const today=mine.filter(a=>daysSince(a.ts)==0).length,fresh=cards.filter(c=>!by[c.i]).length;
 if(!T_.some(x=>x.id==filt))filt='';
 $('#app').innerHTML=`<div class="bar"><button data-home>Back</button><span class="sp"></span><input id="find" placeholder="Search cards" value="${esc(find)}"></div>
 <div class="hero${s.S>75?' lite':''}" style="background:${colourOf(s.S)}"><div class="today"><b>${today}</b>reviewed today</div><h2>${esc(d.name)}</h2><button data-ren>Rename</button>
 <p><button data-new="${id}">Learn new (${fresh})</button> <button data-study="${id}">Practice all</button></p><div>Last reviewed: ${s.label}</div>
 <small>Score ${s.S}, completion ${s.pct}%, ${s.covered} of ${cards.length} reviewed in 30 days</small></div>
 <section class="box2"><h3>Cards (${cards.length})</h3><div class="tags"><button data-filt="" aria-pressed="${!filt}">All</button>${T_.map(x=>`<button data-filt="${x.id}" aria-pressed="${filt==x.id}" style="--t:${x.col}">${esc(x.name)} ${cards.filter(c=>of(c).includes(x.id)).length}</button>`).join('')}<button data-tags>Edit tags</button></div>
 ${filt?'<button class="wide" data-tagged>Practice these</button>':''}<button class="wide pri" data-edit="">Add a card</button>
 <div id="list">${cards.map((c,i)=>{if(filt&&!of(c).includes(filt))return'';const h=by[c.i];return`<div class="row2" data-open="${c.i}"${lines(T_,of(c))}><b>${i+1}</b><div>${esc(plain(c.q))||'(image card)'}<br><small>${h?`${h.length} review${h.length>1?'s':''}, ${agoLabel(daysSince(Math.max(...h)))}`:'New'}</small></div><button data-one="${c.i}">Practice</button><button data-edit="${c.i}">Edit</button><button data-cdel="${c.i}">×</button></div>`}).join('')}</div></section>
 <p>Section <select data-move="${id}">${secList().map(x=>`<option value="${x.id}"${x.id==t.s?' selected':''}>${esc(x.name)}</option>`).join('')}</select> <button data-del="${id}">Delete deck</button></p>`;
 filter()}
function filter(){const q=find.toLowerCase();document.querySelectorAll('.row2').forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(q))}
const curDeck=()=>get('recs',location.hash.slice(3));

/* practice order as in Revise: overdue Important first, then every 4th slot mastered-important, every 6th doubt, others hardest-first */
async function study(id,which,only){
 const deck=await get('recs',id),list=await cardsOf(deck);if(!list)return status('Cards are still downloading.');
 const last=new Map((await all('recs')).filter(r=>!r.del&&(r.k=='a'||r.k=='r')&&r.base==deck.base).sort((a,b)=>a.ts-b.ts).map(r=>[r.card,r]));
 const G=await tagMap(deck.base),has=(c,t)=>(G.get(c.i)||[]).includes(t),rank=c=>[4,2,1,0][last.get(c.i)?.g]??3;
 const pool=list.filter(c=>(!which||!last.has(c.i))&&(!only||only.includes(c.i))).sort((a,b)=>rank(a)-rank(b));
 const P=pool.filter(c=>has(c,'important')&&!(last.get(c.i)?.ts>Date.now()-14*864e5)),rest=pool.filter(c=>!P.includes(c));
 const M=rest.filter(c=>has(c,'important')&&has(c,'mastered')),D=rest.filter(c=>has(c,'doubt')&&!M.includes(c)),F=rest.filter(c=>!M.includes(c)&&!D.includes(c)),queue=[...P];
 for(let p=1;M.length+D.length+F.length;p++)queue.push((p%4==0&&M.shift())||(p%6==0&&D.shift())||F.shift()||D.shift()||M.shift());
 session={deck,queue,done:0,flip:false,past:[],start:0,ms:0};show()}
const fmt=ms=>{const s=Math.floor(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
setInterval(()=>{const e=$('#clock');if(e&&session&&!session.flip)e.textContent=fmt(Date.now()-session.start)},500);
async function show(){
 const ss=session,c=ss.queue[0],T_=await tagList(),tg=c?(await tagMap(ss.deck.base)).get(c.i)||[]:[];if(session!==ss)return;
 if(c&&!ss.flip&&ss.shown!==c){ss.shown=c;ss.start=Date.now();ss.ms=0}
 if(c&&ss.flip&&!ss.ms)ss.ms=Date.now()-ss.start;
 $('#app').innerHTML=`<div class="bar"><button data-home>Back</button><button data-undo${ss.past.length?'':' disabled'}>Undo</button><span class="sp"></span><b id="clock">${fmt(ss.flip?ss.ms:Date.now()-ss.start)}</b></div><p>${esc(ss.deck.name)}: ${ss.queue.length} left, ${ss.done} easy</p>`+(c?
 `<div class="card"${lines(T_,tg)}>${ss.flip?c.a:c.q}</div>${ss.flip?`<div class="rate">${LABEL.map((l,i)=>`<button data-g="${i}" style="background:${HUE[i]}">${l}</button>`).join('')}</div><p><button class="wide" data-cns>CNS: could not solve</button></p>`:'<button class="wide" data-flip>Show answer</button>'}${chips(T_,tg)}`
 :'<div class="card"><h2>Session complete</h2>No cards left in this session.</div>')}
/* auto tags: CNS adds Doubt; over 35 s adds Time Consuming; Easy under 20 s adds Mastered and clears Time Consuming */
async function rate(g,cns){
 const ss=session;if(!ss?.flip||ss.busy)return;ss.busy=true;
 const c=ss.queue[0],base=ss.deck.base,old=(await tagMap(base)).get(c.i)||[],have=(await tagList()).map(t=>t.id);
 const add=cns?'doubt':ss.ms>35000?'time':(!g&&ss.ms<20000)?'mastered':'';
 let tg=old;if(add&&have.includes(add)&&!old.includes(add))tg=[...old,add];if(add=='mastered')tg=tg.filter(t=>t!='time');
 const rec={id:'a:'+RV.uid(),k:'a',base,card:c.i,g,ts:Date.now()};
 ss.past.push({queue:[...ss.queue],done:ss.done,rec,old,card:c.i});
 ss.queue.shift();if(g)ss.queue.splice(Math.min(GAP[g],ss.queue.length),0,c);else ss.done++;
 Object.assign(ss,{flip:false,shown:null});if(tg!==old)await setTags(base,c.i,tg);await change(rec);ss.busy=false;show()}
async function undo(){const p=session?.past.pop();if(!p)return;const base=session.deck.base;Object.assign(session,{queue:p.queue,done:p.done,flip:false,shown:null});await setTags(base,p.card,p.old);await change({...p.rec,del:true});show()}

const dlg=html=>{const g=$('#edlg');g.innerHTML=html;if(!g.open)g.showModal();return g};
const toText=h=>h.replace(/<br\s*\/?>/gi,'\n');
async function editCard(card){
 const d=await curDeck(),c=(await cardsOf(d)).find(x=>x.i==card)||{q:'',a:''},T_=await tagList();let tg=(await tagMap(d.base)).get(card)||[];
 const g=dlg(`<h3>${card?'Edit':'Add'} card</h3><label>Front<textarea id="eq" rows="4">${esc(toText(c.q))}</textarea></label><label>Back<textarea id="ea" rows="5">${esc(toText(c.a))}</textarea></label>
 <div class="tags">${T_.map(t=>`<button data-t="${t.id}" aria-pressed="${tg.includes(t.id)}" style="--t:${t.col}">${esc(t.name)}</button>`).join('')}</div><button id="ex">Cancel</button> <button id="eok">Save</button>`);
 g.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{const t=b.dataset.t;tg=tg.includes(t)?tg.filter(x=>x!=t):[...tg,t];b.setAttribute('aria-pressed',tg.includes(t))});
 $('#ex').onclick=()=>g.close();
 $('#eok').onclick=async()=>{const val=async(el,was)=>{const v=$(el).value.trim();return v==toText(was).trim()?was:clean(v.replace(/\n/g,'<br>'),async()=>'')};
  if(!$('#eq').value.trim()||!$('#ea').value.trim())return;const i=card||RV.uid();
  await change({id:`e:${d.base}:${i}`,k:'e',base:d.base,card:i,q:await val('#eq',c.q),a:await val('#ea',c.a)});await setTags(d.base,i,tg);g.close();home()}}
async function editTags(){
 let list=(await tagList()).map(t=>({...t}));
 const read=()=>$('#edlg').querySelectorAll('.tr').forEach((r,i)=>{list[i].name=r.children[0].value.trim()||list[i].name;list[i].col=r.children[1].value});
 const draw=()=>{const g=dlg(`<h3>Tags</h3>${list.map((t,i)=>`<div class="tr"><input value="${esc(t.name)}" maxlength="30" aria-label="Tag name"><input type="color" value="${t.col}" aria-label="Tag colour"><button data-x="${i}" aria-label="Delete tag">×</button></div>`).join('')}<p><button id="tadd">New tag</button></p><button id="ex">Cancel</button> <button id="eok">Save tags</button>`);
  g.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{read();list.splice(+b.dataset.x,1);draw()});
  $('#tadd').onclick=()=>{read();list.push({id:RV.uid(),name:'New tag',col:'#8B5CF6'});draw()};
  $('#ex').onclick=()=>g.close();
  $('#eok').onclick=async()=>{read();await change({id:'tags',k:'tags',list});g.close();session?show():home()}};
 draw()}
async function renameDeck(){
 const d=await curDeck(),g=dlg(`<h3>Rename topic</h3><input id="rn" maxlength="120" value="${esc(d.name)}" aria-label="Topic name"> <p><button id="ex">Cancel</button> <button id="eok">Save name</button></p>`);
 $('#ex').onclick=()=>g.close();
 $('#eok').onclick=async()=>{const name=$('#rn').value.trim();if(!name)return;await change({...d,name,orig:d.orig||d.name});g.close();home()}}

document.body.insertAdjacentHTML('beforeend','<dialog id="edlg"></dialog>');
document.head.insertAdjacentHTML('beforeend',`<style>.tags{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
#app .tags button,#edlg .tags button{font:inherit;cursor:pointer;background:var(--card);border-radius:10px;padding:8px 12px;border:2px solid var(--t,var(--line));color:var(--t,var(--ink))}
#app .tags button[aria-pressed=true],#edlg .tags button[aria-pressed=true]{background:var(--t,var(--acc));color:#fff}
#edlg button{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 14px}
#edlg{width:min(94vw,520px)}.tr{display:flex;gap:8px;margin:8px 0}#edlg .tr input[type=color]{width:52px;padding:2px;flex:none}.row2{cursor:pointer}#clock{font-variant-numeric:tabular-nums;font-size:20px}</style>`);
$('#app').addEventListener('input',e=>{if(e.target.id=='find'){find=e.target.value;filter()}});
$('#app').addEventListener('click',async e=>{
 const b=e.target.closest('button'),id=location.hash.slice(3);
 if(!b){const r=e.target.closest('[data-open]');if(r){view={deck:id,card:r.dataset.open};home()}return}
 const k=b.dataset;
 if('new'in k)study(id,'new');else if('edit'in k)editCard(k.edit);else if('ren'in k)renameDeck();else if('tags'in k)editTags();
 else if('one'in k)study(id,'',[k.one]);else if('cns'in k)rate(3,true);
 else if('filt'in k){filt=k.filt;home()}
 else if('tagged'in k){const d=await curDeck(),G=await tagMap(d.base);study(id,'',[...G].filter(x=>x[1].includes(filt)).map(x=>x[0]))}
 else if('list'in k){view=null;home()}else if('go'in k){view={deck:id,card:k.go};home()}else if('reveal'in k){view.show=!view.show;home()}
 else if('tag'in k){const d=await curDeck(),card=session?session.queue[0].i:view.card,tg=(await tagMap(d.base)).get(card)||[];
  await setTags(d.base,card,tg.includes(k.tag)?tg.filter(x=>x!=k.tag):[...tg,k.tag]);session?show():home()}
 else if('cdel'in k){if(b.textContent=='×'){b.textContent='Delete?';return}const d=await curDeck();await change({id:`e:${d.base}:${k.cdel}`,k:'e',base:d.base,card:k.cdel,gone:true});home()}});
/* dark mode: follows the device until you tap the button */
const theme=t=>{document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t};
let saved;try{saved=localStorage.getItem('ak-theme')}catch(e){}
theme(saved||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'));
$('#themeb').onclick=()=>{const t=document.documentElement.dataset.theme=='dark'?'light':'dark';theme(t);try{localStorage.setItem('ak-theme',t)}catch(e){}};
