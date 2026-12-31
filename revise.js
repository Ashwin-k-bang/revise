/* ===== Revise: standalone revision tracker. Local storage + GitHub sync (data/revise.json) =====
   Has its own sync settings (localStorage key 'rv-sync'), independent of Daylog.
   Records: topic {id,k:'t',name,n(total questions),c,u}   revision log {id,k:'r',t:topicId,ts,u}   unsolved question {id,k:'q',t:topicId,text,c,u}   delete marker {id,del:true,u}
   Each record is merged on its own (newest u wins), so two devices logging at once never lose a revision. */
/* ----- small helpers ----- */
const $=s=>document.querySelector(s), pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseD=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ----- one-link device setup: open  .../revise/#token=github_pat_xxx  once on a device ----- */
(()=>{const m=location.hash.match(/^#token=([^&]+)/);if(!m)return;
  let o={};try{o=JSON.parse(localStorage.getItem('rv-sync')||'{}')}catch(e){}
  o.token=decodeURIComponent(m[1]).trim();localStorage.setItem('rv-sync',JSON.stringify(o));
  history.replaceState(null,'',location.pathname+location.search)})();


/* ----- remember scroll position per page; restore it after a refresh or when coming back (works even though content loads late) -----
   Pages that scroll inside their own #app box (notes, solution) are handled too. Nothing is saved until the restore has finished,
   so a half-loaded page can never overwrite the remembered position with 0. */
if('scrollRestoration' in history)history.scrollRestoration='manual';
(()=>{
  const key='sc:'+location.pathname+location.search;
  const pane=()=>{const a=document.getElementById('app');return a&&/auto|scroll/.test(getComputedStyle(a).overflowY)?a:null};
  const get=()=>{const a=pane();return a?a.scrollTop:scrollY};
  const set=v=>{const a=pane();if(a)a.scrollTop=v;else scrollTo(0,v)};
  const max=()=>{const a=pane();return a?a.scrollHeight-a.clientHeight:document.documentElement.scrollHeight-innerHeight};
  let ready=false,tm=0;
  const save=()=>{if(!ready)return;try{sessionStorage.setItem(key,String(Math.round(get())))}catch(e){}};
  addEventListener('pagehide',save);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')save()});
  document.addEventListener('scroll',()=>{if(ready&&!tm)tm=setTimeout(()=>{tm=0;save()},200)},true);   // also while scrolling, in case the page is closed without a pagehide
  const nav=performance.getEntriesByType&&performance.getEntriesByType('navigation')[0];
  let y=0;try{y=+sessionStorage.getItem(key)||0}catch(e){}
  /* remember which question this page is about, so the topic page can put it in the middle of the screen when you come back */
  const qp=new URLSearchParams(location.search);
  if(qp.get('q')&&qp.get('t')&&!/topic\.html$/.test(location.pathname))try{sessionStorage.setItem('rv-focus',JSON.stringify({t:qp.get('t'),q:qp.get('q')}))}catch(e){}
  const focusPage=/topic\.html$/.test(location.pathname)&&sessionStorage.getItem('rv-focus');   // topic page centres the question itself
  if(focusPage||!y||!nav||(nav.type!=='reload'&&nav.type!=='back_forward')){ready=true;return}
  let n=0,iv=0;
  const done=()=>{clearInterval(iv);ready=true};
  iv=setInterval(()=>{   // keep putting the page back for about 4 s, because lists, pictures and formulas appear a little at a time
    n++;if(max()>=y-2&&Math.abs(get()-y)>2)set(y);
    if(n>80)done();
  },50);
  ['wheel','touchstart','pointerdown','keydown'].forEach(v=>addEventListener(v,done,{passive:true,once:true}));   // you started scrolling or tapping: stop interfering
})();

const RV=(()=>{
  let db,rev=0,etag=null,sha=null,remote=[],busy=false,again=false,kt=null,pt=null,st='off',msg='',last=0,pause=0,remoteSer=null,pend=false,needFull=true,shas={},rtext={},rit={};
  const dataL=[],statL=[],BCr=window.BroadcastChannel?new BroadcastChannel('daylog-revise'):null;
  const tabsR=()=>{try{BCr&&BCr.postMessage(1)}catch(e){}};
  const cfg=()=>{
    let s={};try{s=JSON.parse(localStorage.getItem('rv-sync')||'{}')}catch(e){}
    const m=location.hostname.match(/^([^.]+)\.github\.io$/);
    return{owner:s.owner||(m?m[1]:''),repo:s.repo||(m?(location.pathname.split('/')[1]||''):''),
      branch:s.branch||'',path:'data/revise.json',token:(s.token||'').trim()};
  };
  const save=o=>{localStorage.setItem('rv-sync',JSON.stringify(o));etag=null;sha=null;remote=[];shas={};rtext={};rit={};needFull=true;pause=0;last=0};
  const set=(s,m)=>{if(s===st&&(m||'')===msg)return;st=s;msg=m||'';statL.forEach(f=>f(st,msg))};
  const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);

  /* local storage (IndexedDB, works offline) */
  const open=()=>new Promise((res,rej)=>{const r=indexedDB.open('daylog-revise',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('items',{keyPath:'id'});
    r.onsuccess=()=>{db=r.result;res()};r.onerror=()=>rej(r.error)});
  const tx=(mode,f)=>new Promise((res,rej)=>{const t=db.transaction('items',mode);const o=f(t.objectStore('items'));t.oncomplete=()=>res(o&&o.result);t.onerror=()=>rej(t.error)});
  const allRaw=()=>tx('readonly',s=>s.getAll());
  const putRaw=l=>tx('readwrite',s=>{l.forEach(e=>s.put(e))});
  /* same timestamp: a copy that has the handwritten solution beats one that lost it (older versions of this app dropped it when syncing) */
  const has=v=>!!v&&(typeof v==='string'||v.length>0);
  const richer=(e,o)=>(e.u||0)===(o.u||0)&&['img','ink','xi','xs','s'].some(f=>has(e[f])&&!has(o[f]));
  const putNewer=l=>new Promise((res,rej)=>{let n=0;const t=db.transaction('items','readwrite'),s=t.objectStore('items');
    l.forEach(e=>{const g=s.get(e.id);g.onsuccess=()=>{const o=g.result;if(!o||(e.u||0)>(o.u||0)||richer(e,o)){s.put(e);n++}}});
    t.oncomplete=()=>res(n>0);t.onerror=()=>rej(t.error)});
  const put=e=>{const r=putRaw([{...e,u:Date.now()}]);kick();tabsR();return r};
  const putMany=l=>{const n=Date.now();const r=putRaw(l.map(e=>({...e,u:n})));kick();tabsR();return r};
  const del=ids=>{const n=Date.now();const r=putRaw([].concat(ids).map(id=>({id,del:true,u:n})));kick();tabsR();return r};

  /* read helpers: returns {topics:[...], logs:[...]} without deleted items */
  async function all(){
    const raw=(await allRaw()).filter(e=>!e.del);
    const topics=raw.filter(e=>e.k==='t').sort((a,b)=>(a.c||0)-(b.c||0)||(a.id<b.id?-1:1));
    const sections=raw.filter(e=>e.k==='s').sort((a,b)=>(a.c||0)-(b.c||0)||(a.id<b.id?-1:1));
    const ids=new Set(topics.map(t=>t.id));
    const logs=raw.filter(e=>e.k==='r'&&ids.has(e.t)).sort((a,b)=>b.ts-a.ts);
    const questions=raw.filter(e=>e.k==='q'&&ids.has(e.t)).sort((a,b)=>(a.c||0)-(b.c||0)||(a.id<b.id?-1:1));
    const bank=raw.filter(e=>e.k==='b'&&ids.has(e.t)).sort((a,b)=>{const sa=(a.x||a.xi)?1:0,sb=(b.x||b.xi)?1:0;if(sa!==sb)return sb-sa;/* solved questions first, oldest solution first; the rest in your own order */const ka=sa?(a.xt||a.c||0):(a.c||0),kb=sb?(b.xt||b.c||0):(b.c||0);return ka-kb||(a.id<b.id?-1:1)});
    const attempts=raw.filter(e=>e.k==='a'&&ids.has(e.t)).sort((a,b)=>b.ts-a.ts);
    const notes=raw.filter(e=>e.k==='n'&&ids.has(e.t)).sort((a,b)=>(a.c||0)-(b.c||0)||(a.id<b.id?-1:1));
    return{topics,logs,sections,questions,bank,attempts,notes};
  }

  /* GitHub */
  const b64d=b=>new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g,'')),c=>c.charCodeAt(0)));
  const b64e=s=>{const u=new TextEncoder().encode(s);let o='';for(let i=0;i<u.length;i+=8192)o+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(o)};
  const dirOf=c=>c.path.split('/').slice(0,-1).map(encodeURIComponent).join('/');
  const dirUrl=c=>`https://api.github.com/repos/${c.owner}/${c.repo}/contents/${dirOf(c)}`;
  const furl=(c,n)=>dirUrl(c)+'/'+encodeURIComponent(n);
  const hdr=(c,x)=>({Accept:'application/vnd.github+json',...(c.token?{Authorization:'Bearer '+c.token}:{}),...x});
  const fail=r=>{
    const e=new Error(r.status===401?'GitHub rejected the token. Make a new one.':
      r.status===403?(r.headers.get('x-ratelimit-remaining')==='0'?(pause=(+r.headers.get('x-ratelimit-reset')||0)*1000||Date.now()+36e5,'GitHub rate limit reached. Retrying later.'):'Token lacks permission. It needs Contents: Read and write on this repo.'):
      r.status===404?'Repo or file not found (check owner and repo name, and that the token covers this repo).':
      r.status===409||r.status===422?'conflict':`GitHub error ${r.status}`);
    e.status=r.status;return e;
  };
  const nEnt=e=>e.del?{id:e.id,del:true,u:e.u||0}
    :e.k==='q'?{id:e.id,k:'q',t:e.t,text:e.text||'',c:e.c||0,u:e.u||0}
    :e.k==='b'?{id:e.id,k:'b',t:e.t,text:e.text||'',o:e.o||[],a:e.a==null?-1:e.a,x:e.x||'',...(e.ans?{ans:e.ans}:{}),...(e.img?{img:e.img}:{}),...(e.ink?{ink:e.ink}:{}),...(e.xi?{xi:e.xi}:{}),...(e.xs&&e.xs.length?{xs:e.xs}:{}),...(e.xh?{xh:e.xh}:{}),...(e.xt?{xt:e.xt}:{}),...(e.tg?{tg:e.tg}:{}),c:e.c||0,u:e.u||0}
    :e.k==='a'?{id:e.id,k:'a',t:e.t,q:e.q,ms:e.ms||0,sel:e.sel==null?-1:e.sel,ok:e.ok?1:0,ts:e.ts,...(e.cl?{cl:1}:{}),...(e.src?{src:e.src}:{}),u:e.u||0}
    :e.k==='n'?{id:e.id,k:'n',t:e.t,h:e.h||1400,s:e.s||[],c:e.c||0,u:e.u||0}
    :e.k==='s'?{id:e.id,k:'s',name:e.name||'',c:e.c||0,u:e.u||0}
    :e.k==='t'?{id:e.id,k:'t',name:e.name||'',n:e.n||0,...(e.s?{s:e.s}:{}),c:e.c||0,u:e.u||0}
    :{id:e.id,k:'r',t:e.t,ts:e.ts,u:e.u||0};
  /* FAST SYNC layout, with NO FILE OVER 3 MB:
       data/revise.json, revise-1.json, ...   small text records
       data/ink-0.json ... ink-7.json, ink-8.json, ...   pictures, handwriting and note strokes; a new file is started when the others are full
       data/big-<id>-<time>-<i>of<n>.txt   pieces of one record that is too large for a single file
     A record stays in the file it is already in, so a normal edit re-uploads only the file(s) it touched. */
  const HARD=2900000,SOFT=2700000,PIECE=900000;   // bytes, bytes, characters. A file is never larger than HARD; new records only go into files below SOFT
  const LIGHT=/^revise(?:-(\d+))?\.json$/,HEAVY=/^ink-(\d+)\.json$/,BIG=/^big-(.+)-(\d+)-(\d+)of(\d+)\.txt$/;
  const lightName=i=>i?'revise-'+i+'.json':'revise.json',heavyName=i=>'ink-'+i+'.json';
  const ours=n=>LIGHT.test(n)||HEAVY.test(n)||BIG.test(n);
  const HK={b:['img','ink','xi','xs'],n:['s']};
  const enc=new TextEncoder(),size=t=>/[^\x00-\x7f]/.test(t)?enc.encode(t).length:t.length;
  const wrap=a=>'{\n"v":1,\n"items":[\n'+a.sort((x,y)=>x.id<y.id?-1:1).map(x=>x.j).join(',\n')+'\n]\n}\n';
  /* share entries {id,j} out over files. prev = what each file holds now; base = how many files to spread over before adding more */
  function pack(entries,nameOf,re,base,prev){
    const files=new Map(),home=new Map(),full=new Set(),moving=[];
    const add=n=>{if(!files.has(n))files.set(n,{list:[],bytes:32});return files.get(n)};
    Object.keys(prev).filter(n=>re.test(n)).sort((a,b)=>(+re.exec(a)[1]||0)-(+re.exec(b)[1]||0)).forEach(n=>{
      add(n);(prev[n]||[]).forEach(e=>{if(!home.has(e.id))home.set(e.id,n)})});
    const place=(n,e)=>{const f=add(n);f.list.push(e);f.bytes+=e.b+2};
    entries.sort((a,b)=>a.id<b.id?-1:1).forEach(e=>{
      e.b=size(e.j);const n=home.get(e.id);
      if(n&&files.get(n).bytes+e.b+2<=HARD)place(n,e);else{if(n)full.add(n);moving.push(e)}});
    moving.forEach(e=>{
      for(let i=0;i<base;i++)add(nameOf(i));
      let best=null;
      for(const[n,f]of files)if(!full.has(n)&&f.bytes+e.b+2<=SOFT&&(!best||f.bytes<files.get(best).bytes))best=n;
      if(!best){let i=base;while(files.has(nameOf(i)))i++;best=nameOf(i)}
      place(best,e)});
    return files;
  }
  /* turns the merged records into the files to write. prev = parsed remote files by name */
  function split(list,prev){
    const L=[],H=[],big=[],stamp=new Map();
    for(const e of list){const n=nEnt(e),o={};let any=false;
      stamp.set(n.id,n.u);
      for(const f of HK[n.k]||[]){const v=n[f];if(has(v)){o[f]=v;any=true}delete n[f]}
      if(any){const j=JSON.stringify({id:n.id,u:n.u,...o});
        if(size(j)<=SOFT-64)H.push({id:n.id,j});
        else{const of=Math.ceil(j.length/PIECE);for(let i=0;i<of;i++)big.push(['big-'+n.id+'-'+n.u+'-'+(i+1)+'of'+of+'.txt',j.slice(i*PIECE,(i+1)*PIECE)])}}
      L.push({id:n.id,j:JSON.stringify(n)})}
    const text=files=>[...files].map(([name,f])=>({name,out:wrap(f.list),ids:new Set(f.list.map(e=>e.id)),n:f.list.length}));
    return{big,stamp,heavy:text(pack(H,heavyName,HEAVY,8,prev)),light:text(pack(L,lightName,LIGHT,1,prev))};
  }
  /* files that gain records are written first and files that give records away last, so a half-finished upload never loses anything */
  function ordered(group,prev){
    const all=new Set();group.forEach(f=>f.ids.forEach(id=>all.add(id)));
    const gives=f=>(prev[f.name]||[]).some(e=>!f.ids.has(e.id)&&all.has(e.id))?1:0;
    return group.sort((a,b)=>gives(a)-gives(b));
  }
  function assemble(items,texts){
    const L=new Map(),H=new Map(),P=new Map();
    for(const n of Object.keys(items)){
      if(LIGHT.test(n))for(const e of items[n]){const o=L.get(e.id);if(!o||(e.u||0)>(o.u||0))L.set(e.id,e)}
      const m=BIG.exec(n);if(m){const k=m[1]+' '+m[2]+' '+m[4];if(!P.has(k))P.set(k,[]);P.get(k)[m[3]-1]=texts[n]}
    }
    const better=h=>{const e=L.get(h.id),o=H.get(h.id);if(!e)return;if(!o||(o.u!==e.u&&(h.u===e.u||h.u>o.u)))H.set(h.id,h)};
    for(const n of Object.keys(items))if(HEAVY.test(n))items[n].forEach(better);
    for(const[k,parts]of P){const[id,u,of]=k.split(' ');
      if((L.get(id)?.u||0)!==+u||parts.filter(x=>x!==undefined).length!==+of)continue;
      H.set(id,JSON.parse(parts.join('')))}
    return[...L.values()].map(e=>{const h=!e.del&&H.get(e.id);return h?{...e,...h,id:e.id,k:e.k,u:e.u}:e});
  }
  function parse(t){
    if(!t.trim())return[];
    let j;try{j=JSON.parse(t)}catch(e){throw new Error('A data file in the repo is not valid JSON. Sync stopped so nothing gets overwritten.')}
    return Array.isArray(j.items)?j.items:[];
  }
  /* newest timestamp wins; on a tie the remote copy wins, so every device converges */
  function merge(a,b){const m=new Map();a.forEach(e=>m.set(e.id,e));b.forEach(e=>{const o=m.get(e.id);if(!o||(e.u||0)>(o.u||0)||richer(e,o))m.set(e.id,e)});return[...m.values()]}
  /* one tiny request (the data folder listing, with ETag) tells whether ANYTHING changed; only files whose sha changed are downloaded */
  async function pull(c){
    const q=c.branch?'?ref='+encodeURIComponent(c.branch):'';
    const r=await fetch(dirUrl(c)+q,{headers:hdr(c,etag?{'If-None-Match':etag}:{}),cache:'no-store'});
    if(r.status===304)return false;
    let list=[];if(r.status!==404){if(!r.ok)throw fail(r);list=await r.json()}
    const e=r.headers.get('ETag'),sh=new Map((Array.isArray(list)?list:[]).filter(x=>ours(x.name)).map(x=>[x.name,x.sha]));
    const stale=[...new Set([...sh.keys(),...Object.keys(shas)])].filter(n=>(sh.get(n)||null)!==(shas[n]||null));
    if(!stale.length){etag=e;return false}
    /* files are fetched by their sha, so everything we read belongs to the same moment as the listing */
    const got=await Promise.all(stale.map(async n=>{
      if(!sh.has(n))return[n,null,null];
      const r2=await fetch(`https://api.github.com/repos/${c.owner}/${c.repo}/git/blobs/${sh.get(n)}`,{headers:hdr(c,{Accept:'application/vnd.github.raw+json'}),cache:'no-store'});
      if(!r2.ok)throw fail(r2);return[n,await r2.text(),sh.get(n)]}));
    got.forEach(([n,t,s])=>{if(t==null){delete shas[n];delete rtext[n];delete rit[n]}else{shas[n]=s;rtext[n]=t;rit[n]=BIG.test(n)?[]:parse(t)}});
    etag=e;return true;
  }
  async function pushF(c,n,out){
    const body={message:'Revise sync '+new Date().toISOString().slice(0,16).replace('T',' ')+' '+n,content:b64e(out)};
    if(shas[n])body.sha=shas[n];if(c.branch)body.branch=c.branch;
    const r=await fetch(furl(c,n),{method:'PUT',headers:hdr(c,{'Content-Type':'application/json'}),body:JSON.stringify(body)});
    if(r.status===409||r.status===422)return false;
    if(!r.ok)throw fail(r);
    shas[n]=(await r.json()).content.sha;rtext[n]=out;rit[n]=BIG.test(n)?[]:parse(out);etag=null;return true;
  }
  async function removeF(c,n){
    const body={message:'Revise sync remove '+n,sha:shas[n]};if(c.branch)body.branch=c.branch;
    const r=await fetch(furl(c,n),{method:'DELETE',headers:hdr(c,{'Content-Type':'application/json'}),body:JSON.stringify(body)});
    if(r.status===409||r.status===422)return false;
    if(!r.ok&&r.status!==404)throw fail(r);
    delete shas[n];delete rtext[n];delete rit[n];etag=null;return true;
  }
  async function run(force){
    const c=cfg();
    if(!c.owner||!c.repo){set('off','Sync is not set up.');return}
    if(!navigator.onLine){set('err','Offline. Changes are kept on this device and sync later.');return}
    if(force!==true){if(Date.now()<pause)return;if(!c.token&&Date.now()-last<60000)return}
    if(busy){again=true;return}
    last=Date.now();busy=true;if(pend||needFull)set('busy');let changed=false;
    try{
      for(let i=0;i<4;i++){
        const r0=rev,ch=await pull(c);
        if(ch)remote=assemble(rit,rtext);
        if(!pend&&!needFull){   // nothing of ours to send: only take what changed remotely, no full local read
          if(ch&&remote.length&&await putNewer(remote))changed=true;
          break}
        const local=await allRaw();
        if(rev!==r0)continue;
        const merged=merge(remote,local);
        if(merged.length&&await putNewer(merged.map(nEnt)))changed=true;
        if(rev!==r0)continue;
        if(c.token){
          const o=split(merged,rit);
          const changedFiles=g=>ordered(g,rit).filter(f=>f.out!==rtext[f.name]&&!(rtext[f.name]===undefined&&!f.n)).map(f=>[f.name,f.out]);
          const outs=[...o.big.filter(([n])=>shas[n]===undefined),...changedFiles(o.heavy),...changedFiles(o.light)];   // big pieces and heavy files first, the small index last
          let bad=null;for(const[n,t]of outs){if(!await pushF(c,n,t)){bad=n;break}}
          if(!bad)for(const n of Object.keys(shas)){const m=BIG.exec(n);   // pieces of an older version of a record are no longer needed
            if(m&&(o.stamp.get(m[1])||0)>+m[2]&&!await removeF(c,n)){bad=n;break}}
          if(bad){delete shas[bad];etag=null;continue}
          remote=merged;
        }
        pend=false;needFull=false;break;
      }
      set(c.token?'ok':'ro',c.token?'':'Read-only. Add a GitHub token to save from this device.');
    }catch(e){set('err',e.message||String(e));pause=Math.max(pause,Date.now()+8000)}
    finally{busy=false;if(changed){dataL.forEach(f=>f());tabsR()}if(again){again=false;run()}}
  }
  function kick(){rev++;pend=true;clearTimeout(kt);kt=setTimeout(()=>run(true),350)}
  /* re-save every question that has handwriting with a fresh timestamp, so this device's copy wins on every other device */
  async function bumpInk(){const l=(await allRaw()).filter(e=>!e.del&&e.k==='b'&&(e.xi||(e.xs&&e.xs.length)));if(l.length)await putMany(l);return l.length}
  function start(ms){
    try{if(!localStorage.getItem('rv-xfix2')){localStorage.setItem('rv-xfix2','1');bumpInk()}}catch(e){}
    run(true);clearInterval(pt);pt=setInterval(()=>{if(document.visibilityState==='visible')run()},2500);   // a poll is one tiny cached request, so every 2.5 s is cheap
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')run(true)});
    addEventListener('focus',()=>run());addEventListener('pageshow',()=>run(true));
    addEventListener('online',()=>{needFull=true;run(true)});
  }
  /* backup: as many files as needed, each under 3 MB */
  function backupParts(items,settings){
    const at=Date.now(),parts=[];let cur=null;
    const room=HARD-size(JSON.stringify(settings))-200;
    const add=(key,j)=>{const b=size(j)+1;if(!cur||cur.bytes+b>room){cur={bytes:0,items:[],pieces:[]};parts.push(cur)}cur[key].push(j);cur.bytes+=b};
    for(const e of items){const j=JSON.stringify(e);
      if(size(j)<=SOFT)add('items',j);
      else{const of=Math.ceil(j.length/PIECE);for(let i=0;i<of;i++)add('pieces',JSON.stringify({id:e.id,i,of,d:j.slice(i*PIECE,(i+1)*PIECE)}))}}
    if(!parts.length)parts.push({items:[],pieces:[]});
    return parts.map((p,i)=>`{"app":"revise","v":2,"at":${at},"part":${i+1},"of":${parts.length},"settings":${JSON.stringify(i?{}:settings)},"pieces":[${p.pieces.join(',\n')}],"items":[\n${p.items.join(',\n')}\n]}`);
  }
  /* takes the text of every selected backup file (old single-file backups work too) */
  function readBackup(texts){
    const js=texts.map(t=>JSON.parse(t));
    if(!js.length||js.some(j=>j.app!=='revise'))throw new Error('This is not a Revise backup file.');
    if(js.some(j=>(j.of||1)>1)){
      const of=js[0].of,at=js[0].at,got=new Set(js.map(j=>j.part));
      if(js.some(j=>j.at!==at||j.of!==of))throw new Error('These files come from different backups.');
      const miss=[...Array(of).keys()].map(i=>i+1).filter(i=>!got.has(i));
      if(miss.length)throw new Error('Select all '+of+' parts together. Missing part '+miss.join(', ')+'.');
    }else if(js.length>1)throw new Error('Select one backup at a time.');
    js.sort((a,b)=>(a.part||1)-(b.part||1));
    const items=[],P=new Map();let settings={};
    for(const j of js){items.push(...(j.items||[]));Object.assign(settings,j.settings||{});
      for(const p of j.pieces||[]){if(!P.has(p.id))P.set(p.id,[]);P.get(p.id)[p.i]=p.d}}
    for(const d of P.values())items.push(JSON.parse(d.join('')));
    return{items,settings};
  }
  if(BCr)BCr.onmessage=()=>dataL.forEach(f=>f());
  return{version:'17',backupParts,readBackup,raw:allRaw,bumpInk,open,all,put,putMany,del,uid,start,cfg,save,run:()=>run(true),on:f=>dataL.push(f),onStatus:f=>{statL.push(f);f(st,msg)},state:()=>({st,msg})};
})();

/* ===== shared revision logic =====
   Every practice is one attempt record {k:'a', q:question, t:topic, ts, ms (time taken, 0 = Nil), src:'sol' when it was logged by adding a solution}.
   A question's strength = (1 - days since practice / 30), floored at 0. Solution-only practice counts 0.6 of that. The best value over all its attempts is used.
   Completion C = sum of question strengths / total questions (n), max 100%.   Recency R = freshness of the latest practice in the topic.
   Revision score S = 0.4*R + 0.6*(100*C), clamped 1..100. S decides the colour. */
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
document.documentElement.dataset.theme=localStorage.getItem('rv-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
/* keep a topic's total question count equal to its question list */
async function syncCount(tid){const d=await RV.all();const n=d.bank.filter(b=>b.t===tid).length;const tp=d.topics.find(x=>x.id===tid);if(n>0&&tp&&tp.n!==n)await RV.put({...tp,n})}
function bindSyncButton(){
  const css=document.createElement('style');
  css.textContent='#sdlg{border:1px solid var(--line);border-radius:var(--r);background:var(--card);color:var(--ink);padding:18px;width:min(92vw,420px)}#sdlg::backdrop{background:rgba(0,0,0,.45)}#sdlg h3{margin:0}#sdlg label{display:block;font-size:13px;color:var(--mute);margin:10px 0 4px}#sdlg input{font:inherit;color:inherit;width:100%;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 10px;min-width:0}#sdlg ol{font-size:13px;color:var(--mute);padding-left:20px;margin:10px 0}#sdlg .btns{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:10px}#sdlg .btns button{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--line);background:var(--card);border-radius:10px;padding:8px 14px}#sdlg .btns .pri{background:var(--acc);border-color:var(--acc);color:var(--bg);font-weight:600;width:auto;margin:0}#sMsg{font-size:13px;min-height:18px;margin-top:8px}';
  document.head.appendChild(css);
  const d=document.createElement('dialog');d.id='sdlg';
  d.innerHTML=`<h3>Sync across devices</h3>
    <p class="note" style="margin:6px 0 0">Your revision data is saved in this GitHub repo (<code>data/</code> folder), so every device shows the same boxes. Each device needs the token once.</p>
    <label>GitHub username<input id="sOwner" autocomplete="off" autocapitalize="off"></label>
    <label>Repository name<input id="sRepo" autocomplete="off" autocapitalize="off"></label>
    <label>Branch (leave empty for the default)<input id="sBranch" autocomplete="off" autocapitalize="off"></label>
    <label>Access token<input id="sTok" type="password" autocomplete="off" placeholder="github_pat_..."></label>
    <ol><li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com/settings/personal-access-tokens/new</a></li>
      <li>Repository access: <b>Only select repositories</b>, pick this repo</li>
      <li>Permissions &rarr; Repository &rarr; <b>Contents: Read and write</b></li>
      <li>Generate, copy, paste above</li></ol>
    <div id="sMsg" role="status"></div>
    <div class="btns"><button type="button" id="sOff">Remove token</button><button type="button" id="sX">Close</button><button type="button" class="pri" id="sGo">Save &amp; sync</button></div>`;
  document.body.appendChild(d);
  const open=()=>{const c=RV.cfg();$('#sOwner').value=c.owner;$('#sRepo').value=c.repo;$('#sBranch').value=c.branch;$('#sTok').value=c.token;$('#sMsg').textContent=RV.state().msg;d.showModal()};
  $('#syncb').addEventListener('click',e=>{e.preventDefault();open()});
  $('#sX').onclick=()=>d.close();
  $('#sGo').onclick=()=>{if(!$('#sTok').value.trim()){$('#sMsg').textContent='The token box is empty. Paste your github_pat_... token first.';$('#sTok').focus();return}
    RV.save({owner:$('#sOwner').value.trim(),repo:$('#sRepo').value.trim(),branch:$('#sBranch').value.trim(),token:$('#sTok').value.trim()});$('#sMsg').textContent='Connecting...';RV.run()};
  $('#sOff').onclick=()=>{const c=RV.cfg();RV.save({...c,token:''});$('#sTok').value='';$('#sMsg').textContent='Token removed from this device.';RV.run()};
  RV.onStatus((s,m)=>{const b=$('#syncb');if(!b)return;b.className=s;
    b.textContent={ok:'● Synced',busy:'● Syncing...',ro:'Set up sync',off:'Set up sync',err:'⚠ Sync issue'}[s]||'Sync';b.title=m||'';
    if(d.open)$('#sMsg').textContent=s==='ok'?'Connected. Your data is saved to GitHub.':(m||'')});
  if(location.hash==='#sync')setTimeout(open,300);
}

/* installable app: runtime manifest + offline service worker */
if(location.protocol.startsWith('http')){
  const base=new URL('./',location.href).href;
  const mf={name:'Revise',short_name:'Revise',start_url:base,scope:base,display:'standalone',orientation:'portrait',background_color:'#EEF1EF',theme_color:'#D9822B',
    icons:[{src:base+'icon-192.png',sizes:'192x192',type:'image/png',purpose:'any maskable'},{src:base+'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]};
  const l=document.createElement('link');l.rel='manifest';l.href=URL.createObjectURL(new Blob([JSON.stringify(mf)],{type:'application/manifest+json'}));document.head.appendChild(l);
  navigator.serviceWorker?.register('sw.js').catch(()=>{});
}
