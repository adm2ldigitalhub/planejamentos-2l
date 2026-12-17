/* Calendário da AURIA (o mesmo em todo o sistema e na Esteira):
   - data: dd/mm/aaaa com o mini calendário;
   - hora: 24 h (hh:mm) com a lista de horários;
   - data e hora (datetime-local): os dois lado a lado.
   O campo nativo fica escondido e continua sendo o valor que o código lê (AAAA-MM-DD, HH:MM ou AAAA-MM-DDTHH:MM). */
const calPad=n=>String(n).padStart(2,"0");
const calCap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const CAL_MESES=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
/* datas sempre dd/mm/aaaa e horas 24h, qualquer que seja o idioma do navegador: cada campo de data/hora nativo
   fica escondido (continua sendo o valor que o código lê, em AAAA-MM-DD / HH:MM) e no lugar aparece um campo de texto com máscara */
function brCampos(root){
  root.querySelectorAll('input[type="datetime-local"]:not([data-br])').forEach(calDataHora);
  root.querySelectorAll('input[type="date"]:not([data-br]),input[type="time"]:not([data-br])').forEach(orig=>{
    const isD=orig.type==="date";orig.dataset.br="1";
    const t=document.createElement("input");t.type="text";t.className=orig.className;t.inputMode="numeric";t.autocomplete="off";
    t.placeholder=isD?"dd/mm/aaaa":"hh:mm";t.maxLength=isD?10:5;t.dataset.brDe="1";
    const al=orig.getAttribute("aria-label");if(al)t.setAttribute("aria-label",al);
    const txt=v=>isD?(/^\d{4}-\d{2}-\d{2}$/.test(v||"")?v.split("-").reverse().join("/"):""):String(v||"").slice(0,5);
    const fmt=s=>{const d=s.replace(/\D/g,"").slice(0,isD?8:4);return isD?d.replace(/^(\d{2})(\d)/,"$1/$2").replace(/^(\d{2})\/(\d{2})(\d)/,"$1/$2/$3"):d.replace(/^(\d{2})(\d)/,"$1:$2")};
    const val=s=>{if(isD){const m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);if(!m)return null;const dt=new Date(+m[3],+m[2]-1,+m[1]);
        return dt.getDate()===+m[1]&&dt.getMonth()===+m[2]-1?`${m[3]}-${m[2]}-${m[1]}`:null}
      const m=s.match(/^(\d{2}):(\d{2})$/);return m&&+m[1]<24&&+m[2]<60?s:null};
    const desc=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value");
    Object.defineProperty(orig,"value",{configurable:true,get(){return desc.get.call(this)},set(v){desc.set.call(this,v);if(document.activeElement!==t)t.value=txt(desc.get.call(this))}});
    t.value=txt(orig.value);t.disabled=orig.disabled;
    const pinta=()=>t.classList.toggle("bad",orig.classList.contains("bad")||(!!t.value&&!val(t.value)));
    const manda=v=>{if(desc.get.call(orig)===v)return;desc.set.call(orig,v);orig.dispatchEvent(new Event("input",{bubbles:true}));orig.dispatchEvent(new Event("change",{bubbles:true}));pinta()};
    // digitar por cima: com o campo completo, o número digitado troca o que está no cursor (07/12 → troca o 7 por 8 = 08/12), sem empurrar o resto
    const max=isD?10:5,sep=isD?"/":":";
    t.addEventListener("beforeinput",e=>{
      if(e.inputType!=="insertText"||!/^\d$/.test(e.data||""))return;
      let a=t.selectionStart,b=t.selectionEnd;const v=t.value;
      if(v.length<max)return;   // ainda digitando a data: segue normal (o cursor fica no lugar)
      e.preventDefault();
      if(v.charAt(a)===sep&&a===b)a++;
      if(a>=max)return;
      const ch=v.split("");if(ch[a]===sep)a++;ch[a]=e.data;
      t.value=ch.join("");let pos=a+1;if(t.value.charAt(pos)===sep)pos++;t.setSelectionRange(pos,pos);
      t.dispatchEvent(new Event("input",{bubbles:true}));
    });
    // apagar com o campo completo: só volta o cursor, sem embaralhar os números (aí é só digitar o novo)
    t.addEventListener("keydown",e=>{
      if(e.key!=="Backspace"||t.value.length<max||t.selectionStart!==t.selectionEnd)return;
      e.preventDefault();let a=t.selectionStart-1;if(t.value.charAt(a)===sep)a--;if(a<0)return;t.setSelectionRange(a,a+1);
    });
    t.addEventListener("input",e=>{e.stopPropagation();const pos=t.selectionStart,antes=t.value.slice(0,pos).replace(/\D/g,"").length;
      const f=fmt(t.value);if(f!==t.value){t.value=f;let i=0,n=0;while(i<f.length&&n<antes){if(/\d/.test(f[i]))n++;i++}if(document.activeElement===t)t.setSelectionRange(i,i)}
      const v=val(t.value);if(v)manda(v);else if(!t.value)manda("");pinta()});
    t.addEventListener("change",e=>e.stopPropagation());
    t.addEventListener("blur",()=>{if(t.value&&!val(t.value))t.value=txt(desc.get.call(orig));pinta()});
    new MutationObserver(()=>{t.disabled=orig.disabled;pinta()}).observe(orig,{attributes:true,attributeFilter:["disabled","class"]});
    orig.style.display="none";
    if(isD){const w=document.createElement("span");w.className="dwrap";orig.after(w);w.appendChild(t);
      const bt=document.createElement("button");bt.type="button";bt.className="dcal";bt.setAttribute("aria-label","Abrir calendário");bt.tabIndex=-1;
      bt.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
      w.appendChild(bt);bt.onclick=e=>{e.preventDefault();if(!t.disabled)miniCal(w,desc.get.call(orig),v=>{desc.set.call(orig,"");manda(v);t.value=txt(v);pinta()})};
      new MutationObserver(()=>{bt.disabled=orig.disabled}).observe(orig,{attributes:true,attributeFilter:["disabled"]});bt.disabled=orig.disabled}
    else{const w=document.createElement("span");w.className="dwrap";orig.after(w);w.appendChild(t);
      const bt=document.createElement("button");bt.type="button";bt.className="dcal";bt.setAttribute("aria-label","Escolher horário");bt.tabIndex=-1;
      bt.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
      w.appendChild(bt);bt.onclick=e=>{e.preventDefault();if(!t.disabled)miniHora(w,desc.get.call(orig),v=>{desc.set.call(orig,"");manda(v);t.value=txt(v);pinta()})};
      new MutationObserver(()=>{bt.disabled=orig.disabled}).observe(orig,{attributes:true,attributeFilter:["disabled"]});bt.disabled=orig.disabled}
    pinta();
  });
}
/* mini calendário: abre embaixo do campo de data; setas trocam o mês, Esc fecha, "Hoje" marca o dia de hoje */
function miniCal(anchor,iso,pick){
  document.querySelectorAll(".mcal").forEach(x=>x.remove());
  const hoje=new Date(),hIso=`${hoje.getFullYear()}-${calPad(hoje.getMonth()+1)}-${calPad(hoje.getDate())}`;
  let ref=/^\d{4}-\d{2}-\d{2}$/.test(iso||"")?new Date(iso+"T12:00:00"):new Date(hoje);ref.setDate(1);
  const c=document.createElement("div");c.className="mcal";c.setAttribute("role","dialog");c.setAttribute("aria-label","Escolher data");
  const pinta=()=>{const y=ref.getFullYear(),m=ref.getMonth(),ini=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate();
    let cel="";for(let i=0;i<ini;i++)cel+="<i></i>";
    for(let d=1;d<=n;d++){const k=`${y}-${calPad(m+1)}-${calPad(d)}`;cel+=`<button type="button" data-d="${k}" class="${k===iso?"on":""} ${k===hIso?"hj":""}">${d}</button>`}
    c.innerHTML=`<div class="mh"><button type="button" data-n="-1" aria-label="Mês anterior">‹</button><b>${calCap(CAL_MESES[m])} ${y}</b><button type="button" data-n="1" aria-label="Próximo mês">›</button></div>
      <div class="mw">${["D","S","T","Q","Q","S","S"].map(x=>`<span>${x}</span>`).join("")}</div><div class="md">${cel}</div>
      <div class="mf"><button type="button" data-hoje="1">Hoje</button>${iso?`<button type="button" data-limpa="1">Limpar</button>`:""}</div>`};
  // fica no body (por cima de tudo), posicionado junto do campo
  pinta();document.body.appendChild(c);
  const ar=anchor.getBoundingClientRect(),cw=c.offsetWidth,ch=c.offsetHeight;
  c.style.left=Math.max(8,Math.min(ar.left,innerWidth-cw-8))+"px";
  c.style.top=(ar.bottom+6+ch>innerHeight-8&&ar.top-6-ch>8?ar.top-6-ch:ar.bottom+6)+"px";
  const fecha=()=>{c.classList.add("out");setTimeout(()=>c.remove(),140);document.removeEventListener("pointerdown",fora,true);document.removeEventListener("keydown",esc_,true);removeEventListener("scroll",rola);removeEventListener("resize",fecha)};
  const y0=scrollY,rola=()=>{if(Math.abs(scrollY-y0)>40)fecha()};
  const fora=e=>{if(!anchor.contains(e.target)&&!c.contains(e.target))fecha()};
  setTimeout(()=>{addEventListener("scroll",rola,{passive:true});addEventListener("resize",fecha)},50);
  const esc_=e=>{if(e.key==="Escape"){e.stopPropagation();fecha()}};
  setTimeout(()=>{document.addEventListener("pointerdown",fora,true);document.addEventListener("keydown",esc_,true)});
  c.onclick=e=>{const b=e.target.closest("button");if(!b)return;e.preventDefault();e.stopPropagation();
    if(b.dataset.n){ref.setMonth(ref.getMonth()+ +b.dataset.n);pinta();return}
    if(b.dataset.hoje){pick(hIso);fecha();return}
    if(b.dataset.limpa){pick("");fecha();return}
    if(b.dataset.d){pick(b.dataset.d);fecha()}};
}

/* data e hora: o campo nativo (AAAA-MM-DDTHH:MM) fica escondido; no lugar, um campo de data e um de hora */
function calDataHora(orig){
  orig.dataset.br="1";
  const w=document.createElement("span");w.className="dtwrap";
  const d=document.createElement("input");d.type="date";d.className=orig.className;
  const h=document.createElement("input");h.type="time";h.className=orig.className;
  const al=orig.getAttribute("aria-label");if(al){d.setAttribute("aria-label",al+" (dia)");h.setAttribute("aria-label",al+" (hora)")}
  const desc=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value");
  const reparte=v=>{const m=String(v||"").match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);d.value=m?m[1]:"";h.value=m?m[2]:""};
  Object.defineProperty(orig,"value",{configurable:true,get(){return desc.get.call(this)},set(v){desc.set.call(this,v);reparte(desc.get.call(this))}});
  reparte(desc.get.call(orig));
  const junta=()=>{if(d.value&&!h.value)h.value="09:00";
    const v=d.value&&h.value?`${d.value}T${h.value}`:"";if(desc.get.call(orig)===v)return;
    desc.set.call(orig,v);orig.dispatchEvent(new Event("input",{bubbles:true}));orig.dispatchEvent(new Event("change",{bubbles:true}))};
  [d,h].forEach(x=>{x.addEventListener("input",e=>{e.stopPropagation();junta()});x.addEventListener("change",e=>{e.stopPropagation();junta()})});
  w.addEventListener("focusin",()=>orig.dispatchEvent(new FocusEvent("focus")));
  const trava=()=>{d.disabled=h.disabled=orig.disabled};trava();
  new MutationObserver(trava).observe(orig,{attributes:true,attributeFilter:["disabled"]});
  orig.style.display="none";orig.after(w);w.append(d,h);
}
/* lista de horários (24 h, de 30 em 30 minutos): abre embaixo do campo de hora */
function miniHora(anchor,val,pick){
  document.querySelectorAll(".mcal").forEach(x=>x.remove());
  const c=document.createElement("div");c.className="mcal mhora";c.setAttribute("role","dialog");c.setAttribute("aria-label","Escolher horário");
  const hs=[];for(let i=6*2;i<=22*2;i++)hs.push(`${calPad(Math.floor(i/2))}:${i%2?"30":"00"}`);
  const atual=/^\d{2}:\d{2}/.test(val||"")?String(val).slice(0,5):"";
  c.innerHTML=`<div class="mh"><b>Horário</b></div><div class="mt">${hs.map(x=>`<button type="button" data-h="${x}" class="${x===atual?"on":""}">${x}</button>`).join("")}</div>
    <div class="mf"><span class="hint" style="font-size:12px;color:var(--muted);padding:6px 8px">Ou digite, ex.: 14:15</span>${atual?`<button type="button" data-limpa="1">Limpar</button>`:""}</div>`;
  document.body.appendChild(c);
  const ar=anchor.getBoundingClientRect(),cw=c.offsetWidth,ch=c.offsetHeight;
  c.style.left=Math.max(8,Math.min(ar.left,innerWidth-cw-8))+"px";
  c.style.top=(ar.bottom+6+ch>innerHeight-8&&ar.top-6-ch>8?ar.top-6-ch:ar.bottom+6)+"px";
  const on=c.querySelector(".on")||c.querySelector('[data-h="09:00"]');if(on)on.scrollIntoView({block:"center"});
  const fecha=()=>{c.classList.add("out");setTimeout(()=>c.remove(),140);document.removeEventListener("pointerdown",fora,true);document.removeEventListener("keydown",esc_,true);removeEventListener("scroll",rola);removeEventListener("resize",fecha)};
  const y0=scrollY,rola=()=>{if(Math.abs(scrollY-y0)>40)fecha()};
  const fora=e=>{if(!anchor.contains(e.target)&&!c.contains(e.target))fecha()};
  setTimeout(()=>{addEventListener("scroll",rola,{passive:true});addEventListener("resize",fecha)},50);
  const esc_=e=>{if(e.key==="Escape"){e.stopPropagation();fecha()}};
  setTimeout(()=>{document.addEventListener("pointerdown",fora,true);document.addEventListener("keydown",esc_,true)});
  c.onclick=e=>{const b=e.target.closest("button");if(!b)return;e.preventDefault();e.stopPropagation();
    if(b.dataset.limpa){pick("");fecha();return}
    if(b.dataset.h){pick(b.dataset.h);fecha()}};
}
