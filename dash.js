const WIN=30,SOLW=0.6;
const dayStart=ms=>{const d=new Date(ms);return new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime()};
const daysSince=ts=>Math.round((dayStart(Date.now())-dayStart(ts))/864e5);
const recency=d=>d>=WIN?0:d<=21?100-50*d/21:50-50*(d-21)/9;
const strengthAt=(d,src)=>Math.max(0,1-d/WIN)*(src==='sol'?SOLW:1);
const lastOf=(rows,id)=>rows.reduce((m,l)=>l.t===id&&l.ts>m?l.ts:m,0);
const agoLabel=d=>d==null?'Not practiced yet':d===0?'Today':d===1?'1 day ago':d+' days ago';
/* per question of a topic: {s: best strength, d: days since latest practice} (only questions practiced at least once) */
function qState(t,bank,att){
  const ids=new Set(bank.filter(b=>b.t===t.id).map(b=>b.id)),m=new Map();
  for(const a of att){
    if(a.t!==t.id||!ids.has(a.q))continue;
    const d=daysSince(a.ts),s=strengthAt(d,a.src),o=m.get(a.q);
    if(!o)m.set(a.q,{s,d});else{if(s>o.s)o.s=s;if(d<o.d)o.d=d}
  }
  return m;
}
function scoreOf(t,bank,att){
  let sum=0,cov=0,days=null;
  for(const v of qState(t,bank,att).values()){sum+=v.s;if(v.d<WIN)cov++;if(days===null||v.d<days)days=v.d}
  const R=days==null?0:recency(days);
  const C=t.n>0?Math.min(1,sum/t.n):0;
  const S=Math.max(1,Math.min(100,Math.round(0.4*R+0.6*100*C)));
  return{S,R,C,pct:Math.round(C*100),days,label:agoLabel(days),covered:cov,cov:t.n>0?Math.round(100*Math.min(1,cov/t.n)):0};
}
/* score -> colour: 1 black, 30 red, 60 orange, 80 yellow, 100 bright green */
const STOPS=[[1,[0,0,0]],[30,[220,38,38]],[60,[234,122,12]],[80,[250,204,21]],[100,[34,229,94]]];
function colourOf(S){
  for(let i=1;i<STOPS.length;i++){
    const[a,ca]=STOPS[i-1],[b,cb]=STOPS[i];
    if(S<=b){const f=Math.max(0,(S-a)/(b-a));return'rgb('+ca.map((v,j)=>Math.round(v+(cb[j]-v)*f)).join(',')+')'}
  }
  return'rgb(34,229,94)';
}
let T=[],L=[],BK=[],AT=[],S=[],Q=[],mode='deck',pendSec='';
const topicUrl=id=>'#d='+encodeURIComponent(id);
const secList=()=>[{id:'',name:'Main'},...S];
const paceKey=sid=>'rv-pace'+(sid?'-'+sid:'');
const paceOf=sid=>{try{return localStorage.getItem(paceKey(sid))||''}catch(e){return''}};

function boxHTML(t){
  const s=scoreOf(t,BK,AT),uq=Q.filter(q=>q.t===t.id).length;
  return `<button class="box${s.S>75?' lite':''}${uq?' hasq':''}" data-id="${esc(t.id)}" style="--c:${colourOf(s.S)}" aria-label="${esc(t.name)}, ${s.pct}% complete, ${t.n||0} cards, ${uq} unsolved, ${esc(s.label)}. Tap to open.">
    <a class="go" href="${topicUrl(t.id)}" aria-label="Open ${esc(t.name)} page">&#8599;</a>${uq?`<span class="uq">${uq} unsolved</span>`:''}
    <span class="p">${s.pct}%</span><span class="n">${esc(t.name)}</span><span class="d">${esc(s.label)}</span><span class="q">${t.n||0} cards</span></button>`;
}
function secHTML(sec,head){
  const ts=T.filter(t=>(t.s||'')===sec.id);
  return `<section class="sec" data-sec="${esc(sec.id)}">
    ${head?`<div class="sechead"><h2>${esc(sec.name)}</h2>${sec.id?`<button class="mini" data-act="ren" type="button">Rename</button><button class="mini" data-act="delsec" type="button">Delete</button>`:''}</div>`:''}
    <div class="grid">${ts.map(boxHTML).join('')}<button class="box add" aria-label="Add a new revision deck">+<small>New deck</small></button>${ts.length?'':'<p class="empty">No decks yet. Tap + to import your first one.</p>'}</div>
    ${histHTML(sec,ts)}
    <section class="plan">
      <h3>Finish-line planner</h3>
      <div class="note">How long until every deck${head?' in '+esc(sec.name):''} is fully revised (100%) at the same time?</div>
      <label>Number of cards per day</label>
      <input class="qpd" data-sec="${esc(sec.id)}" type="number" inputmode="numeric" min="1" step="1" placeholder="e.g. 60" value="${esc(paceOf(sec.id))}">
      <div class="planOut" role="status"></div>
      <div class="planChart"></div>
    </section></section>`;
}
function render(){
  const a=document.activeElement,keep=a&&a.classList&&a.classList.contains('qpd')?a.dataset.sec:null;
  const head=S.length>0,scr={};
  document.querySelectorAll('.sec').forEach(x=>{const l=x.querySelector('.ddlist');if(l)scr[x.dataset.sec]=l.scrollTop});
  $('#secs').innerHTML=secList().map(s=>secHTML(s,head)).join('');
  if(keep!==null){const el=document.querySelector('.qpd[data-sec="'+keep+'"]');if(el)el.focus()}
  document.querySelectorAll('.sec').forEach(x=>{const l=x.querySelector('.ddlist');if(l&&scr[x.dataset.sec])l.scrollTop=scr[x.dataset.sec]});
  document.querySelectorAll('.sec').forEach(updateSec);
  $('#legend').innerHTML=`<span>Revision score</span><span style="flex:1;min-width:140px;height:11px;border-radius:6px;align-self:center;background:linear-gradient(90deg,#000 0%,#DC2626 29%,#EA7A0C 59%,#FACC15 80%,#22E55E 100%);border:1px solid var(--line)"></span><span>1 &rarr; 100 &middot; % on a box = completion</span>`;
}
/* ----- finish-line planner (per section) ----- */
/* Model for one section. qNeed[D] = fewest cards/day that finish every deck exactly on day D.
   (Everything that needs q is independent of q, so the table is built once and the chart reads from it.) */
function buildModel(all){
  const ts=all.filter(t=>t.n>0),skipped=all.length-ts.length;
  if(!ts.length)return null;
  const MAXD=WIN,by=ts.map(t=>[...qState(t,BK,AT).values()].map(v=>v.d));
  const qNeed=[0];let need1=0;
  for(let D=1;D<=MAXD;D++){
    /* on day D a card is inside the window if its age then (d+D-1) is under 30; everything else must be practiced within the D days */
    let need=0;ts.forEach((t,i)=>{const ok=by[i].filter(d=>d+D-1<WIN).length;need+=Math.max(0,t.n-ok)});
    if(D===1)need1=need;
    qNeed[D]=need/D;
  }
  const qmin=Math.min(...qNeed.slice(1));
  const daysFor=q=>{for(let D=1;D<=MAXD;D++)if(qNeed[D]<=q+1e-9)return D;return null};
  return{skipped,need1,qmin,qlim:Math.ceil(qmin-1e-9),daysFor};
}
function plan(q,all){
  const m=buildModel(all);
  if(!m)return{k:'none'};
  if(m.need1<=0)return{k:'done',skipped:m.skipped};
  const D=m.daysFor(q);
  return D?{k:'ok',D,skipped:m.skipped}:{k:'never',min:m.qlim,skipped:m.skipped};
}
function tickStep(max,n){const raw=max/n,p=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/p;return(f<=1?1:f<=2?2:f<=5?5:10)*p}
const charts={};
function drawChart(sid,box,all,uq){
  const m=buildModel(all);
  if(!m||m.need1<=0){box.innerHTML='';delete charts[sid];return}
  const W=Math.max(260,box.clientWidth||320),H=250,l=44,r=14,t=26,b=40,pw=W-l-r,ph=H-t-b,qlim=m.qlim;
  const userD=uq>0?m.daysFor(uq):null;
  const xs0=Math.max(qlim*2.2,uq>0?uq*1.25:0,qlim+30),xst=tickStep(xs0,5),xmax=Math.ceil(xs0/xst)*xst;
  const yref=m.daysFor(Math.max(qlim*1.15,qlim+1))||5,ys0=Math.max(yref,userD||0,5),yst=tickStep(ys0,4),ymax=Math.ceil(ys0/yst)*yst;
  const X=q=>l+q/xmax*pw,Y=d=>t+(1-d/ymax)*ph,N=90,pts=[];
  for(let i=0;i<=N;i++){const q=qlim+(xmax-qlim)*i/N;const d=m.daysFor(q);if(d)pts.push(X(q).toFixed(1)+','+Y(d).toFixed(1))}
  let g='';
  for(let v=0;v<=ymax+1e-9;v+=yst)g+=`<line class="grid-l" x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l-6}" y="${Y(v)+4}" text-anchor="end">${Math.round(v)}</text>`;
  for(let v=0;v<=xmax+1e-9;v+=xst)g+=`<text x="${X(v)}" y="${H-b+16}" text-anchor="middle">${Math.round(v)}</text>`;
  const lx=X(qlim),right=lx>W-90;
  g+=`<rect class="imp" x="${l}" y="${t}" width="${Math.max(0,lx-l)}" height="${ph}"/>`;
  g+=`<clipPath id="cp${esc(sid||'main')}"><rect x="${l}" y="${t}" width="${pw}" height="${ph}"/></clipPath>`;
  g+=`<polyline class="curve" clip-path="url(#cp${esc(sid||'main')})" points="${pts.join(' ')}"/>`;
  g+=`<line class="lim" x1="${lx}" x2="${lx}" y1="${t}" y2="${t+ph}"/><text class="limt" x="${right?lx-5:lx+5}" y="${t+13}" text-anchor="${right?'end':'start'}">min ${qlim}/day</text>`;
  if(uq>0&&uq<=xmax){
    g+=`<line class="me" x1="${X(uq)}" x2="${X(uq)}" y1="${t}" y2="${t+ph}"/>`;
    if(userD)g+=`<circle class="dot" cx="${X(uq)}" cy="${Y(userD)}" r="5"/>`;
  }
  g+=`<line class="axis" x1="${l}" x2="${W-r}" y1="${t+ph}" y2="${t+ph}"/><line class="axis" x1="${l}" x2="${l}" y1="${t}" y2="${t+ph}"/>`;
  g+=`<text x="${l+pw/2}" y="${H-6}" text-anchor="middle">Cards per day</text><text x="12" y="${t+ph/2}" text-anchor="middle" transform="rotate(-90 12 ${t+ph/2})">Days to cover all cards</text>`;
  g+=`<line class="tipl" x1="0" x2="0" y1="${t}" y2="${t+ph}" style="display:none"/><text class="tipt" x="${l}" y="14"></text>`;
  box.innerHTML=`<svg class="cht" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart: days until every deck is fully revised against cards per day. Not possible below ${qlim} cards per day.">${g}</svg>
    <div class="chtkey"><span><i style="background:var(--acc)"></i>Days needed</span><span><i style="background:var(--rec);opacity:.35"></i>Not possible (below ${qlim}/day)</span>${uq>0?'<span><i style="background:none;border:1px dashed var(--acc)"></i>Your pace</span>':''}</div>`;
  charts[sid]={m,l,pw,xmax,qlim,W};
}
function updatePlan(sec){
  const sid=sec.dataset.sec,inp=sec.querySelector('.qpd'),out=sec.querySelector('.planOut'),q=parseFloat(inp.value);
  try{localStorage.setItem(paceKey(sid),inp.value)}catch(e){}
  const all=T.filter(t=>(t.s||'')===sid);
  drawChart(sid,sec.querySelector('.planChart'),all,q>0?q:0);
  if(!(q>0)){out.innerHTML='<div class="sub">Enter how many cards you can do per day.</div>';return}
  const r=plan(q,all);
  if(r.k==='none'){out.innerHTML='<div class="sub">Import a deck first.</div>';return}
  const skip=r.skipped?`<div class="sub">${r.skipped} deck${r.skipped>1?'s have':' has'} no total cards yet and ${r.skipped>1?'are':'is'} left out.</div>`:'';
  if(r.k==='done'){out.innerHTML='<div class="big">Already complete</div><div class="sub">Every card has been practiced in the last 30 days.</div>'+skip;return}
  if(r.k==='never'){out.innerHTML=`<div class="warn">Not reachable at ${q} cards/day.</div><div class="sub">Practice fades over 30 days, so to keep every card inside that window you need at least ${r.min} cards/day.</div>`+skip;return}
  const d=new Date();d.setDate(d.getDate()+r.D-1);
  out.innerHTML=`<div class="big">${r.D} day${r.D>1?'s':''}</div>
    <div>Every card is back inside the 30-day window on <b>${d.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</b> (counting today as day 1).</div>
    <div class="sub">${Math.round(r.D*q)} cards in total at ${q} a day. Counts each card's latest practice and the 30-day window.</div>`+skip;
}
/* hover / touch the chart to read any point */
function chartTip(e){
  const svg=e.target.closest('.cht');if(!svg)return;
  const sid=svg.closest('.sec').dataset.sec,c=charts[sid];if(!c)return;
  const rc=svg.getBoundingClientRect(),px=(e.clientX-rc.left)*(c.W/rc.width);
  const q=Math.max(0,Math.min(c.xmax,Math.round((px-c.l)/c.pw*c.xmax)));
  const ln=svg.querySelector('.tipl'),tx=svg.querySelector('.tipt'),x=c.l+q/c.xmax*c.pw;
  ln.setAttribute('x1',x);ln.setAttribute('x2',x);ln.style.display='';
  const d=q>=c.qlim?c.m.daysFor(q):null;
  tx.textContent=d?`${q} cards/day → ${d} day${d>1?'s':''}`:`${q} cards/day → not possible`;
  tx.setAttribute('text-anchor',x>c.W/2?'end':'start');tx.setAttribute('x',x>c.W/2?Math.min(x,c.W-4):Math.max(x,4));
}
/* ----- tap = revised now; long press = open deck page ----- */
let lp=null,lpFired=false,sx=0,sy=0,lastLog=null,tt=null;
function toast(m,undo){clearTimeout(tt);$('#tmsg').textContent=m;$('#undo').style.display=undo?'':'none';$('#toast').classList.add('on');tt=setTimeout(()=>$('#toast').classList.remove('on'),5000)}
const secs=$('#secs');
secs.addEventListener('pointermove',chartTip);secs.addEventListener('pointerdown',chartTip);
secs.addEventListener('pointerleave',()=>document.querySelectorAll('.cht .tipl').forEach(x=>x.style.display='none'));
let rz=null;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>document.querySelectorAll('.sec').forEach(updateSec),150)});
secs.addEventListener('input',e=>{const i=e.target.closest('.qpd');if(i)updatePlan(i.closest('.sec'))});
secs.addEventListener('pointerdown',e=>{
  const b=e.target.closest('.box[data-id]');if(!b||e.target.closest('.go'))return;
  lpFired=false;sx=e.clientX;sy=e.clientY;b.classList.add('holding');
  lp=setTimeout(()=>{lpFired=true;b.classList.remove('holding');if(navigator.vibrate)try{navigator.vibrate(30)}catch(x){}location.href=topicUrl(b.dataset.id)},550);
});
const cancel=()=>{clearTimeout(lp);document.querySelectorAll('.box.holding').forEach(x=>x.classList.remove('holding'))};
secs.addEventListener('pointermove',e=>{if(lp&&Math.hypot(e.clientX-sx,e.clientY-sy)>10)cancel()});
['pointerup','pointercancel','pointerleave'].forEach(ev=>secs.addEventListener(ev,cancel));
secs.addEventListener('contextmenu',e=>{if(e.target.closest('.box'))e.preventDefault()});

/* ----- history chart (per section): total cards done on the selected decks, from all logged history ----- */
const hKey=(k,sid)=>'rv-'+k+(sid?'-'+sid:'');
const lsGet=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:v}catch(e){return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
/* we remember the DESELECTED decks, so decks you add later are included automatically */
const getDesel=sid=>{try{return new Set(JSON.parse(lsGet(hKey('hdesel',sid),'[]')))}catch(e){return new Set()}};
const setDesel=(sid,s)=>lsSet(hKey('hdesel',sid),JSON.stringify([...s]));
const hMode=sid=>lsGet(hKey('hmode',sid),'cum')==='day'?'day':'cum';
const ddOpen=new Set(),hcharts={};
function histHTML(sec,ts){
  const ds=getDesel(sec.id),m=hMode(sec.id),open=ddOpen.has(sec.id);
  return `<section class="plan hist" data-sec="${esc(sec.id)}">
    <h3>Cards done over time</h3>
    <div class="note">Choose which decks to include. The chart follows your logged history and updates as you log more.</div>
    <button class="ddb" type="button" data-h="toggle" aria-expanded="${open}"><span class="ddl"></span><span aria-hidden="true">${open?'&#9652;':'&#9662;'}</span></button>
    <div class="ddp"${open?'':' hidden'}>
      <div class="ddtools"><button type="button" class="mini" data-h="all">Select all</button><button type="button" class="mini" data-h="none">Deselect all</button></div>
      <div class="ddlist">${ts.length?ts.map(t=>`<label class="ddi"><input type="checkbox" data-t="${esc(t.id)}"${ds.has(t.id)?'':' checked'}><i style="background:${colourOf(scoreOf(t,BK,AT).S)}"></i><span>${esc(t.name)}</span></label>`).join(''):'<div class="note">No decks yet.</div>'}</div>
    </div>
    <div class="seg" role="group" aria-label="Chart type"><button type="button" data-h="cum" class="${m==='cum'?'on':''}">Running total</button><button type="button" data-h="day" class="${m==='day'?'on':''}">Per day</button></div>
    <div class="hsum" role="status"></div>
    <div class="histChart"></div></section>`;
}
function updateSec(sec){updatePlan(sec);updateHist(sec)}
function updateHist(sec){
  const sid=sec.dataset.sec,hs=sec.querySelector('.hist');if(!hs)return;
  const ts=T.filter(t=>(t.s||'')===sid),ds=getDesel(sid),sel=ts.filter(t=>!ds.has(t.id)),ids=new Set(sel.map(t=>t.id)),mode=hMode(sid);
  hs.querySelector('.ddl').textContent=!ts.length?'No decks yet':!sel.length?'No decks selected':sel.length===ts.length?`All decks (${ts.length})`:`${sel.length} of ${ts.length} decks selected`;
  const sum=hs.querySelector('.hsum'),box=hs.querySelector('.histChart');delete hcharts[sid];
  const logs=AT.filter(l=>ids.has(l.t));
  if(!logs.length){sum.textContent='';box.innerHTML=`<p class="note">${!ts.length?'Add a deck to start tracking.':!sel.length?'Select at least one deck above.':'No practice logged yet for the selected decks.'}</p>`;return}
  const days=logs.map(l=>dayStart(l.ts)),day0=Math.min(...days),day1=Math.max(dayStart(Date.now()),...days);
  const n=Math.round((day1-day0)/864e5)+1,per=new Array(n).fill(0);
  days.forEach(d=>{per[Math.round((d-day0)/864e5)]+=1});
  const cum=[];per.reduce((a,v,i)=>(cum[i]=a+v),0);
  const total=cum[n-1],active=per.filter(v=>v>0).length,vals=mode==='day'?per:cum;
  const d0=new Date(day0),dayAt=i=>new Date(d0.getFullYear(),d0.getMonth(),d0.getDate()+i).getTime();
  const multiY=new Date(day0).getFullYear()!==new Date(day1).getFullYear();
  const fmt=(ms,full)=>new Date(ms).toLocaleDateString(undefined,full?{day:'numeric',month:'short',year:'numeric'}:multiY?{day:'numeric',month:'short',year:'2-digit'}:{day:'numeric',month:'short'});
  sum.innerHTML=`<b>${total.toLocaleString()}</b> cards done &middot; ${active} active day${active===1?'':'s'}<div class="note">${fmt(day0,1)} &rarr; ${fmt(dayAt(n-1),1)}</div>`;
  const ymx=Math.max(...vals,1),yst=tickStep(ymx,4),ymax=Math.ceil(ymx/yst-1e-9)*yst;
  const W=Math.max(260,box.clientWidth||320),H=250,l=Math.max(44,String(ymax).length*7+34),r=14,t=26,b=40,pw=W-l-r,ph=H-t-b,span=Math.max(1,n-1);
  const X=i=>l+i/span*pw,Y=v=>t+(1-v/ymax)*ph;
  let g='';
  for(let v=0;v<=ymax+1e-9;v+=yst)g+=`<line class="grid-l" x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l-6}" y="${Y(v)+4}" text-anchor="end">${Math.round(v)}</text>`;
  const step=Math.max(1,Math.ceil(span/5));
  for(let i=0;i<=span;i+=step)g+=`<text x="${X(i)}" y="${H-b+16}" text-anchor="${i===0?'start':'middle'}">${fmt(dayAt(i))}</text>`;
  const pts=vals.map((v,i)=>X(i).toFixed(1)+','+Y(v).toFixed(1));
  if(mode==='cum'&&n>1)g+=`<polygon class="area" points="${X(0)},${Y(0)} ${pts.join(' ')} ${X(n-1)},${Y(0)}"/>`;
  if(n>1)g+=`<polyline class="curve" points="${pts.join(' ')}"/>`;
  per.forEach((v,i)=>{if(v>0)g+=`<circle class="pt" cx="${X(i)}" cy="${Y(vals[i])}" r="${n>120?2:3}"/>`});
  g+=`<line class="axis" x1="${l}" x2="${W-r}" y1="${t+ph}" y2="${t+ph}"/><line class="axis" x1="${l}" x2="${l}" y1="${t}" y2="${t+ph}"/>`;
  g+=`<text x="${l+pw/2}" y="${H-6}" text-anchor="middle">Date</text><text x="12" y="${t+ph/2}" text-anchor="middle" transform="rotate(-90 12 ${t+ph/2})">${mode==='day'?'Cards that day':'Total cards done'}</text>`;
  g+=`<line class="tipl" x1="0" x2="0" y1="${t}" y2="${t+ph}" style="display:none"/><circle class="dot tipd" r="5" cx="0" cy="0" style="display:none"/><text class="tipt" x="${l}" y="14"></text>`;
  box.innerHTML=`<svg class="cht2" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart of ${mode==='day'?'cards done per day':'running total of cards done'} for the selected decks. ${total} cards in total.">${g}</svg>`;
  hcharts[sid]={W,l,t,pw,ph,span,n,vals,per,cum,ymax,mode,dayAt,fmt};
}
function histTip(e){
  const svg=e.target.closest('.cht2');if(!svg)return;
  const c=hcharts[svg.closest('.sec').dataset.sec];if(!c)return;
  const rc=svg.getBoundingClientRect(),px=(e.clientX-rc.left)*(c.W/rc.width);
  const i=Math.max(0,Math.min(c.n-1,Math.round((px-c.l)/c.pw*c.span)));
  const x=c.l+i/c.span*c.pw,y=c.t+(1-c.vals[i]/c.ymax)*c.ph;
  const ln=svg.querySelector('.tipl'),dt=svg.querySelector('.tipd'),tx=svg.querySelector('.tipt');
  ln.setAttribute('x1',x);ln.setAttribute('x2',x);ln.style.display='';
  dt.setAttribute('cx',x);dt.setAttribute('cy',y);dt.style.display='';
  const when=c.fmt(c.dayAt(i),1);
  tx.textContent=c.mode==='day'?`${when}: ${c.per[i]} cards`:`${when}: ${c.cum[i]} total${c.per[i]?` (+${c.per[i]})`:''}`;
  tx.setAttribute('text-anchor',x>c.W/2?'end':'start');tx.setAttribute('x',x>c.W/2?Math.min(x,c.W-4):Math.max(x,4));
}
const histLeave=()=>document.querySelectorAll('.cht2').forEach(s=>{s.querySelector('.tipl').style.display='none';s.querySelector('.tipd').style.display='none';s.querySelector('.tipt').textContent=''});
secs.addEventListener('pointermove',histTip);secs.addEventListener('pointerdown',histTip);secs.addEventListener('pointerleave',histLeave);
secs.addEventListener('click',e=>{
  const b=e.target.closest('[data-h]');if(!b)return;
  const hs=b.closest('.hist'),sec=hs.closest('.sec'),sid=sec.dataset.sec,a=b.dataset.h;
  if(a==='toggle'){
    const p=hs.querySelector('.ddp');p.hidden=!p.hidden;
    p.hidden?ddOpen.delete(sid):ddOpen.add(sid);
    b.setAttribute('aria-expanded',String(!p.hidden));b.lastElementChild.innerHTML=p.hidden?'&#9662;':'&#9652;';return;
  }
  if(a==='all'||a==='none'){
    const ts=T.filter(t=>(t.s||'')===sid);
    setDesel(sid,a==='all'?new Set():new Set(ts.map(t=>t.id)));
    hs.querySelectorAll('.ddi input').forEach(i=>{i.checked=a==='all'});
  }else{
    lsSet(hKey('hmode',sid),a);
    hs.querySelectorAll('.seg button').forEach(x=>x.classList.toggle('on',x.dataset.h===a));
  }
  updateHist(sec);
});
secs.addEventListener('change',e=>{
  const i=e.target.closest('.ddi input');if(!i)return;
  const sec=i.closest('.sec'),sid=sec.dataset.sec,ds=getDesel(sid);
  i.checked?ds.delete(i.dataset.t):ds.add(i.dataset.t);setDesel(sid,ds);updateHist(sec);
});
function openDlg(m,sid){
  mode=m;pendSec=sid||'';
  $('#dh').textContent=m==='section'?'New section':'New revision deck';
  $('#nm').placeholder=m==='section'?'Section name (e.g. SSC English)':'Deck name';
  $('#nm').value='';$('#dlg').showModal();setTimeout(()=>$('#nm').focus(),50);
}
secs.addEventListener('click',e=>{
  if(e.target.closest('.go'))return;
  const act=e.target.closest('[data-act]');
  if(act){
    const sid=act.closest('.sec').dataset.sec,sec=S.find(x=>x.id===sid);if(!sec)return;
    if(act.dataset.act==='ren'){const n=prompt('Rename section',sec.name);if(n&&n.trim())RV.put({...sec,name:n.trim().slice(0,80)}).then(load)}
    else{
      const tids=T.filter(t=>t.s===sid).map(t=>t.id),lids=[...L.filter(l=>tids.includes(l.t)).map(l=>l.id),...Q.filter(q=>tids.includes(q.t)).map(q=>q.id)];
      if(confirm('Delete section "'+sec.name+'" with its '+tids.length+' deck(s) and all their history?'))RV.del([sid,...tids,...lids]).then(load);
    }
    return;
  }
  const b=e.target.closest('.box');if(!b)return;
  if(b.classList.contains('add')){pendSec=b.closest('.sec').dataset.sec;$('#file').click();return}
  if(lpFired){lpFired=false;return}
  const t=T.find(x=>x.id===b.dataset.id);if(!t)return;
  location.href=topicUrl(t.id);
});
$('#undo').onclick=()=>{if(lastLog){RV.del(lastLog).then(load);lastLog=null}$('#toast').classList.remove('on')};
$('#addsec').onclick=()=>openDlg('section');

/* ----- add deck / section ----- */
function addItem(){
  const name=$('#nm').value.trim();if(!name){$('#nm').focus();return}
  const rec=mode==='section'?{id:RV.uid(),k:'s',name,c:Date.now()}
    :{id:RV.uid(),k:'t',name,n:0,...(pendSec?{s:pendSec}:{}),c:Date.now()};
  RV.put(rec).then(()=>{$('#dlg').close();load()});
}
$('#ok').onclick=addItem;$('#cx').onclick=()=>$('#dlg').close();
$('#nm').addEventListener('keydown',e=>{if(e.key==='Enter')addItem()});

