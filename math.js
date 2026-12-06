/* Maths everywhere: write LaTeX between $ ... $ (inline) or $$ ... $$ (own line), e.g. $\dfrac{1+\sin\theta}{\cos\theta}$.
   Any text that appears on a page (question, answer, solution, list, previews, topic names...) is drawn with KaTeX automatically.
   KaTeX is loaded from the CDN only when some text contains a formula, and the service worker keeps a copy for offline use.
   If KaTeX cannot load, the formula simply stays as typed. RVMath.render(el) returns a promise that resolves when el is drawn. */
(function(){
  const BASE='https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';
  const FORM=/\$|\\[(\[]/,SKIP='script,style,textarea,input,select,.katex,[data-nomath]';
  const OPTS={delimiters:[{left:'$$',right:'$$',display:true},{left:'\\[',right:'\\]',display:true},{left:'\\(',right:'\\)',display:false},{left:'$',right:'$',display:false}],throwOnError:false,macros:{'\\frac':'\\dfrac'}};   // \frac is drawn full size, like \dfrac
  let ready=null;
  function tag(t,attrs){const e=document.createElement(t);Object.assign(e,attrs);e.crossOrigin='anonymous';return e}
  function load(){
    if(ready)return ready;
    const st=document.createElement('style');
    st.textContent='.has-math{line-height:1.9!important}.katex{font-size:1.1em}.katex-display{margin:.5em 0;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch}';
    document.head.appendChild(st);
    ready=new Promise((res,rej)=>{
      document.head.appendChild(tag('link',{rel:'stylesheet',href:BASE+'katex.min.css'}));
      const a=tag('script',{src:BASE+'katex.min.js'});
      a.onload=()=>{const b=tag('script',{src:BASE+'contrib/auto-render.min.js'});b.onload=res;b.onerror=rej;document.head.appendChild(b)};
      a.onerror=rej;document.head.appendChild(a);
    });
    ready.catch(()=>{ready=null});   // try again next time if the network was down
    return ready;
  }
  /* does this element hold visible text that looks like a formula? (script and style text does not count) */
  function hasF(n){
    const w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT,{acceptNode:t=>t.parentElement&&t.parentElement.closest(SKIP)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
    while(w.nextNode())if(FORM.test(w.currentNode.nodeValue))return true;
    return false;
  }
  function render(el){
    if(!el||!hasF(el))return Promise.resolve();
    el.classList.add('has-math');
    return load().then(()=>window.renderMathInElement(el,OPTS)).catch(()=>{});
  }
  /* automatic: watch the page and draw formulas in anything that is added or changed */
  const pend=new Set();let tm=0;
  function flush(){tm=0;const l=[...pend];pend.clear();l.forEach(e=>{if(e.isConnected)render(e)})}
  function note(n){
    if(n&&n.nodeType===3)n=n.parentElement;
    if(!n||n.nodeType!==1||n.closest(SKIP))return;
    if(hasF(n)){pend.add(n);if(!tm)tm=setTimeout(flush,120)}
  }
  function watch(){
    new MutationObserver(ms=>ms.forEach(m=>{m.addedNodes.forEach(note);note(m.target)})).observe(document.body,{childList:true,subtree:true,characterData:true});
    note(document.body);
  }
  if(document.body)watch();else document.addEventListener('DOMContentLoaded',watch);
  window.RVMath={render};
})();
