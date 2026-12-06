/* Maths in questions: write LaTeX between $ ... $ (inline) or $$ ... $$ (own line), e.g. $\dfrac{1+\sin\theta}{\cos\theta}$.
   KaTeX is loaded from the CDN only when some text actually contains a formula, and the service worker keeps a copy for offline use.
   Usage: RVMath.render(element) after putting text into it. If KaTeX cannot load, the formula simply stays as typed. */
(function(){
  const BASE='https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';
  let ready=null;
  function tag(t,attrs){const e=document.createElement(t);Object.assign(e,attrs);e.crossOrigin='anonymous';return e}
  function load(){
    if(ready)return ready;
    const st=document.createElement('style');
    st.textContent='.katex{font-size:1.1em}.katex-display{margin:.5em 0;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch}';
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
  const OPTS={delimiters:[{left:'$$',right:'$$',display:true},{left:'\\[',right:'\\]',display:true},{left:'\\(',right:'\\)',display:false},{left:'$',right:'$',display:false}],throwOnError:false};
  function render(el){
    if(!el||!/\$|\\[(\[]/.test(el.textContent))return;   // nothing that looks like a formula: do not even load KaTeX
    load().then(()=>window.renderMathInElement(el,OPTS)).catch(()=>{});
  }
  window.RVMath={render};
})();
