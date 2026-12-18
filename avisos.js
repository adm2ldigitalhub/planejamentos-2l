/* =================== CENTRAL DE AVISOS (sino do topo) ===================
   O sino abre um resumo: o mais urgente primeiro, com sinal vermelho no que é urgente, "Limpar" (apaga todas)
   e um ✕ em cada uma (apaga só aquela). Apagadas somem do resumo e da janela; "Apagadas" na janela mostra e restaura. "Ver tudo" abre uma janela flutuante com todas as notificações e
   todas as pendências, com filtro (tipo e prioridade), busca e ordem (mais urgente, mais recente, por área).
   Prioridade: 3 urgente · 2 importante · 1 normal. "Limpo até" e as escolhas da janela ficam no navegador, por login.
   Usa o que inicio.js já carrega (NT.lista, iniPendencias) e substitui ntAbrir. */
const AV={ordem:"urgencia",fonte:"tudo",prio:0,busca:""};
const avK=k=>k+":"+((typeof glEmail==="function"&&glEmail())||"anon");
const AV_PRIO={3:["Urgente","urg"],2:["Importante","imp"],1:["Normal","nor"]};
try{Object.assign(AV,JSON.parse(localStorage.getItem(avK("avPref"))||"{}"),{busca:""})}catch(e){}
const avGravaPref=()=>{try{localStorage.setItem(avK("avPref"),JSON.stringify({ordem:AV.ordem,fonte:AV.fonte,prio:AV.prio}))}catch(e){}};
const avLimpoAte=()=>{try{return localStorage.getItem(avK("ntLimpo"))||""}catch(e){return""}};
// notificações apagadas (no ✕ de cada uma ou no "Limpar"): somem do resumo e da janela; "Apagadas" mostra e restaura
function avGravaAp(s){try{localStorage.setItem(avK("ntApagadas"),JSON.stringify([...s].slice(-800)))}catch(e){}}
function avApagadas(){let s;try{s=new Set(JSON.parse(localStorage.getItem(avK("ntApagadas"))||"[]").map(String))}catch(e){s=new Set()}
  // o "Limpar" antigo guardava só a data: vira a lista de apagadas
  const ate=avLimpoAte();if(ate&&(NT.lista||[]).length){NT.lista.forEach(n=>{if(n.criado_em<=ate)s.add(String(n.id))});avGravaAp(s);try{localStorage.removeItem(avK("ntLimpo"))}catch(e){}}
  return s}
function avApaga(ids,volta){const s=avApagadas();ids.forEach(i=>volta?s.delete(String(i)):s.add(String(i)));avGravaAp(s)}
const avNorm=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase();

function ntPrio(n){const t=avNorm((n.titulo||"")+" "+(n.texto||""));
  if(n.tipo==="lembrete")return 3;
  if(n.tipo==="demanda")return /atrasad|vencend|vence hoje|venceu|hoje/.test(t)?3:2;
  // mudança de situação é aviso, não urgência: saída do cliente (inativo, aviso prévio, pausa) fica como importante
  if(n.tipo==="status")return /→\s*(inativo|em aviso|em pausa)/i.test(n.texto||"")?2:1;
  if(n.tipo==="form"||n.tipo==="contrato"||n.tipo==="cobranca"||n.tipo==="apresentacao"||n.tipo==="clickup")return 2;
  return 1}
function avPendencias(){if(typeof iniPendencias!=="function")return[];
  try{return iniPendencias(typeof iniMeus==="function"?iniMeus():[]).map((p,i)=>({fonte:"pend",id:"p"+i,prio:p.tom==="alerta"?3:p.tom==="ok"?1:2,
    titulo:p.t,texto:p.sub||"",area:p.g||"Pendência",quando:"",go:p.go}))}catch(e){console.warn("pendências:",e);return[]}}
function avNotifs(){const lido=NT.lidoAte||"",ap=avApagadas();return(NT.lista||[]).map(n=>({fonte:"nt",id:n.id,apagada:ap.has(String(n.id)),prio:ntPrio(n),titulo:n.titulo,texto:n.texto||"",
  area:(NT_TIPO[n.tipo]||["","Aviso"])[1],tipo:n.tipo,quando:n.criado_em,nova:n.criado_em>lido,client_id:n.client_id||"",por:n.por||""}))}
function avOrdena(ls,ordem){const rec=(a,b)=>String(b.quando||"").localeCompare(String(a.quando||""));
  return ls.slice().sort(ordem==="recente"?(a,b)=>rec(a,b)||b.prio-a.prio
    :ordem==="area"?(a,b)=>a.area.localeCompare(b.area,"pt-BR")||b.prio-a.prio||rec(a,b)
    :(a,b)=>b.prio-a.prio||(b.nova?1:0)-(a.nova?1:0)||rec(a,b))}
function avItemHTML(x){const[ic]=x.fonte==="nt"?(NT_TIPO[x.tipo]||["•"]):["!"],[pr,pc]=AV_PRIO[x.prio];
  const xis=x.fonte!=="nt"?"":x.apagada?`<button class="av-x volta" data-avx="${esc(String(x.id))}" title="Restaurar" aria-label="Restaurar notificação">↺</button>`
    :`<button class="av-x" data-avx="${esc(String(x.id))}" title="Apagar esta" aria-label="Apagar esta notificação">✕</button>`;
  return`<li class="av-li${x.apagada?" apagada":""}"><button class="av-it p${x.prio} ${x.nova&&!x.apagada?"nova":""}" data-av="${esc(x.fonte+":"+x.id)}">
    <i class="nt-ic ${esc(x.fonte==="nt"?x.tipo:"pend")}">${ic}</i>
    <span><b>${esc(x.titulo)}</b>${x.texto?`<small>${esc(x.texto)}</small>`:""}
    <em>${x.prio>1?`<span class="av-tag ${pc}">${pr}</span>`:""}${esc(x.area)}${x.quando?` · ${ntQuando(x.quando)}`:""}${x.por?` · ${esc(x.por)}`:""}</em></span></button>${xis}</li>`}
// abre o que o aviso aponta (mesma regra do Início)
function avAbre(x){avFechaJan();ntFechaPop();
  if(x.fonte==="pend"){try{x.go&&x.go()}catch(e){}return}
  if((x.tipo==="demanda"||x.tipo==="lembrete")&&typeof renderTrafego==="function"){renderTrafego("demandas");return}
  const id=x.client_id;if(id&&S.clients.some(c=>c.id===id)){if(canClients())openFicha(id);else if(can("planejamentos"))openClient(id)}}
function avLiga(root,ls,depois){root.querySelectorAll("[data-av]").forEach(b=>b.onclick=()=>{const x=ls.find(y=>y.fonte+":"+y.id===b.dataset.av);if(x)avAbre(x)});
  // ✕ apaga só aquela; ↺ traz de volta
  root.querySelectorAll("[data-avx]").forEach(b=>b.onclick=e=>{e.stopPropagation();const volta=b.classList.contains("volta"),li=b.closest("li");
    avApaga([b.dataset.avx],volta);if(!volta&&li){li.classList.add("saindo");setTimeout(()=>depois&&depois(),170)}else depois&&depois()})}

/* ---------- resumo (ao clicar no sino) ---------- */
// fecha todos os resumos abertos (se abrir e fechar rápido, nenhum fica esquecido na tela)
function ntFechaPop(){document.querySelectorAll(".nt-pop:not(.out)").forEach(p=>{p.classList.add("out");setTimeout(()=>p.remove(),150)})}
function ntAbrir(){
  ntFechaPop();const b=document.getElementById("ntBtn");if(!b)return;avEstilo();
  const p=document.createElement("div");p.className="nt-pop av-pop";document.body.appendChild(p);
  const pinta=()=>{const nts=avNotifs().filter(x=>!x.apagada),pend=avPendencias();
    const urg=nts.filter(x=>x.prio===3).length,pu=pend.filter(x=>x.prio===3).length;   // as pendências urgentes aparecem na linha delas
    const ls=avOrdena(nts,"urgencia").slice(0,8);
    p.innerHTML=`<header><h3>Notificações</h3>${urg?`<span class="av-tag urg forte">${urg} urgente${urg>1?"s":""}</span>`:""}<span class="sp"></span>
        ${nts.length?`<button class="av-lnk" id="avLimpa">Limpar</button>`:""}<button class="av-lnk av-ver" id="avTudo">Ver tudo</button></header>
      ${ls.length?`<ul class="nt-lista">${ls.map(avItemHTML).join("")}</ul>`:`<p class="hint nt-vazio">Tudo limpo por aqui.</p>`}
      ${nts.length>ls.length?`<p class="av-mais">+ ${nts.length-ls.length} em “Ver tudo”</p>`:""}
      ${pend.length?`<button class="av-pendlinha" id="avPend"><b>${pend.length}</b> pendência${pend.length>1?"s":""}${pu?` · <span class="av-tag urg">${pu} urgente${pu>1?"s":""}</span>`:""}<span>›</span></button>`:""}`;
    avLiga(p,ls,pinta);
    p.querySelector("#avTudo").onclick=()=>{ntFechaPop();avJanela()};
    const bp=p.querySelector("#avPend");if(bp)bp.onclick=()=>{ntFechaPop();avJanela({fonte:"pend"})};
    const bl=p.querySelector("#avLimpa");if(bl)bl.onclick=()=>{avApaga(nts.map(x=>x.id));ntMarcaLidas();pinta();
      if(typeof toast==="function")toast("Notificações limpas. Para ver de novo: Ver tudo › Apagadas.")}};
  pinta();const r=b.getBoundingClientRect();
  p.style.top=(r.bottom+8)+"px";p.style.left=Math.max(8,Math.min(r.right-p.offsetWidth,innerWidth-p.offsetWidth-8))+"px";
  const fora=e=>{if(!p.isConnected){document.removeEventListener("pointerdown",fora,true);return}
    if(!p.contains(e.target)&&e.target!==b&&!b.contains(e.target)){ntFechaPop();document.removeEventListener("pointerdown",fora,true)}};
  setTimeout(()=>document.addEventListener("pointerdown",fora,true),0);
  document.addEventListener("keydown",function k(e){if(e.key==="Escape"){ntFechaPop();document.removeEventListener("keydown",k)}});
  setTimeout(ntMarcaLidas,1200);
}

/* ---------- janela flutuante com tudo ---------- */
function avFechaJan(){const j=document.querySelector(".av-fundo");if(j){j.classList.add("out");setTimeout(()=>j.remove(),180)}}
function avJanela(op){avEstilo();avFechaJan();if(op&&op.fonte)AV.fonte=op.fonte;let verAp=false;
  const f=document.createElement("div");f.className="av-fundo";
  f.innerHTML=`<div class="av-jan" role="dialog" aria-label="Notificações e pendências">
    <header><div><h3>Notificações e pendências</h3><p class="av-res"></p></div><div class="av-acoes"><button class="av-lnk" id="avLimpaJ">Limpar</button><button class="av-lnk" id="avAp" aria-pressed="false">Apagadas</button>
      <button class="iconbtn round" id="avX" aria-label="Fechar">✕</button></div></header>
    <div class="av-barra"><div class="gl-sub" id="avFonte"></div><input class="in av-busca" id="avBusca" placeholder="Buscar" value="${esc(AV.busca)}"></div>
    <div class="av-barra"><div class="gl-sub" id="avPrio"></div>
      <label class="av-ord">Ordenar <select class="in" id="avOrd"><option value="urgencia">Mais urgente primeiro</option><option value="recente">Mais recente primeiro</option><option value="area">Por área</option></select></label></div>
    <ul class="nt-lista av-lista" id="avLista"></ul></div>`;
  document.body.appendChild(f);
  const pinta=()=>{const tn=avNotifs(),nAp=tn.filter(x=>x.apagada).length,q=avNorm(AV.busca);
    const tudo=[...tn.filter(x=>verAp||!x.apagada),...avPendencias()];
    const bAp=f.querySelector("#avAp");bAp.textContent=verAp?"Esconder apagadas":`Apagadas${nAp?` · ${nAp}`:""}`;bAp.setAttribute("aria-pressed",String(verAp));bAp.disabled=!nAp&&!verAp;
    f.querySelector("#avLimpaJ").hidden=!tn.some(x=>!x.apagada);
    const naFonte=tudo.filter(x=>AV.fonte==="tudo"||x.fonte===AV.fonte),cont=k=>naFonte.filter(x=>!k||x.prio===k).length;
    const ls=avOrdena(naFonte.filter(x=>(!AV.prio||x.prio===AV.prio)&&(!q||avNorm(x.titulo+" "+x.texto+" "+x.area).includes(q))),AV.ordem);
    const nNt=tudo.filter(x=>x.fonte==="nt"&&!x.apagada).length,nP=tudo.filter(x=>x.fonte==="pend").length,urg=tudo.filter(x=>x.prio===3&&!x.apagada).length;
    f.querySelector(".av-res").textContent=`${nNt} notificaç${nNt===1?"ão":"ões"} · ${nP} pendência${nP===1?"":"s"}${urg?` · ${urg} urgente${urg>1?"s":""}`:""}${nAp?` · ${nAp} apagada${nAp>1?"s":""}`:""}`;
    f.querySelector("#avFonte").innerHTML=[["tudo","Tudo",tudo.length],["nt","Notificações",nNt],["pend","Pendências",nP]].map(([k,r,n])=>`<button data-f="${k}" aria-pressed="${AV.fonte===k}">${r} <i class="av-n">${n}</i></button>`).join("");
    f.querySelector("#avPrio").innerHTML=[[0,"Todas"],[3,"Urgentes"],[2,"Importantes"],[1,"Normais"]].map(([k,r])=>`<button data-p="${k}" aria-pressed="${AV.prio===k}">${k===3?`<i class="av-ponto"></i>`:""}${r} <i class="av-n">${cont(k)}</i></button>`).join("");
    let html="",ult="";
    for(const x of ls){if(AV.ordem==="area"&&x.area!==ult){ult=x.area;html+=`<li class="av-grupo">${esc(x.area)}</li>`}
      else if(AV.ordem==="urgencia"&&AV_PRIO[x.prio][0]!==ult){ult=AV_PRIO[x.prio][0];html+=`<li class="av-grupo p${x.prio}">${ult}</li>`}
      html+=avItemHTML(x)}
    const L=f.querySelector("#avLista");L.innerHTML=html||`<li><p class="hint nt-vazio">${AV.fonte==="nt"&&!AV.prio&&!q?"Tudo limpo por aqui.":"Nada com esse filtro."}</p></li>`;avLiga(L,ls,pinta);
    f.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{AV.fonte=b.dataset.f;avGravaPref();pinta()});
    f.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{AV.prio=+b.dataset.p;avGravaPref();pinta()})};
  const sel=f.querySelector("#avOrd");sel.value=AV.ordem;sel.onchange=()=>{AV.ordem=sel.value;avGravaPref();pinta()};
  f.querySelector("#avBusca").oninput=e=>{AV.busca=e.target.value;pinta()};
  f.querySelector("#avAp").onclick=()=>{verAp=!verAp;pinta()};
  f.querySelector("#avLimpaJ").onclick=()=>{avApaga(avNotifs().filter(x=>!x.apagada).map(x=>x.id));ntMarcaLidas();pinta();
    if(typeof toast==="function")toast("Notificações limpas. Em “Apagadas” dá para trazer de volta.")};
  f.querySelector("#avX").onclick=avFechaJan;f.onclick=e=>{if(e.target===f)avFechaJan()};
  document.addEventListener("keydown",function k(e){if(e.key==="Escape"){avFechaJan();document.removeEventListener("keydown",k)}});
  pinta();setTimeout(ntMarcaLidas,1200);
}

/* ---------- sino: vermelho e pulsando quando há urgente não visto ---------- */
if(typeof ntSino==="function"){const ntSinoBase=ntSino;
  ntSino=function(){ntSinoBase();const b=document.getElementById("ntBtn");if(!b)return;avEstilo();
    const urg=(NT.lista||[]).some(n=>n.criado_em>(NT.lidoAte||"")&&ntPrio(n)===3);b.classList.toggle("av-urg",urg);
    b.setAttribute("aria-label",urg?"Notificações (há urgentes)":"Notificações")}}
// a tela Início usa "Ver todas" das Novidades: abre a janela nova
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("#hxNtTudo")){e.stopImmediatePropagation();e.preventDefault();avJanela({fonte:"nt"})}},true);

function avEstilo(){if(document.getElementById("av-style"))return;const st=document.createElement("style");st.id="av-style";st.textContent=`
  .av-pop>header{gap:8px}.av-pop>header .sp{flex:1}
  .av-lnk{border:0;background:none;color:var(--muted);font:600 12.5px Poppins,system-ui,sans-serif;cursor:pointer;padding:4px 8px;border-radius:8px}
  .av-lnk:hover{color:var(--text);background:var(--surface2)}
  .av-tag{display:inline-block;font-style:normal;font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:1px 7px;border-radius:999px;margin-right:6px;vertical-align:1px}
  .av-tag.urg{background:color-mix(in srgb,var(--danger,#e5484d) 18%,transparent);color:var(--danger,#e5484d)}
  .av-tag.urg.forte{background:var(--danger,#e5484d);color:#fff;font-size:10.5px;padding:2px 9px;animation:avPulsa 2s ease-in-out infinite}
  .av-tag.imp{background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
  .av-it{display:flex;gap:10px;align-items:flex-start;width:100%;padding:9px 8px 9px 10px;border:0;border-radius:var(--r-sm,10px);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;transition:background .15s;position:relative}
  .av-it:hover{background:var(--surface2)}
  .av-it>span{display:flex;flex-direction:column;min-width:0}
  .av-pop .av-it{padding-top:7px;padding-bottom:7px}.av-pop .av-it small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .av-it b{font-size:13px;font-weight:600}.av-it small{font-size:12px;opacity:.85}.av-it em{font-style:normal;font-size:11px;color:var(--muted);margin-top:3px}
  .av-it.nova b::after{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--accent);margin-left:6px;vertical-align:middle}
  .av-it.p3{background:color-mix(in srgb,var(--danger,#e5484d) 7%,transparent)}
  .av-it.p3::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:3px;background:var(--danger,#e5484d)}
  .av-it.p3:hover{background:color-mix(in srgb,var(--danger,#e5484d) 12%,transparent)}
  .av-it.p2::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:3px;background:var(--accent);opacity:.8}
  .nt-ic.pend{background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent)}
  .av-it.p3 .nt-ic{background:color-mix(in srgb,var(--danger,#e5484d) 16%,transparent);color:var(--danger,#e5484d)}
  .av-mais{margin:4px 8px 0;font-size:12px;color:var(--muted)}
  .av-pendlinha{display:flex;align-items:center;gap:6px;width:100%;margin-top:8px;padding:10px 12px;border:1px solid var(--line);border-radius:var(--r-sm,10px);background:var(--surface2);color:var(--text);font:inherit;font-size:13px;cursor:pointer}
  .av-pendlinha>span:last-child{margin-left:auto;color:var(--muted);font-size:16px}.av-pendlinha .av-tag{margin:0}
  .av-lnk.av-ver{color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);padding:3px 10px;border-radius:999px}
  .av-lnk.av-ver:hover{background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent)}
  .av-lnk[aria-pressed="true"]{color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
  .av-lnk:disabled{opacity:.45;cursor:default;background:none}
  .av-acoes{display:flex;align-items:center;gap:4px}.av-acoes .iconbtn{margin-left:4px}
  .av-pop .nt-lista,.av-lista{grid-template-columns:minmax(0,1fr)}
  .av-li{position:relative;list-style:none;min-width:0;transition:opacity .16s,transform .16s}
  .av-li .av-it{padding-right:36px}
  .av-li.saindo{opacity:0;transform:translateX(14px)}
  .av-x{position:absolute;top:6px;right:4px;width:26px;height:26px;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:var(--muted);font-size:12px;cursor:pointer;opacity:.5;transition:opacity .15s,background .15s,color .15s}
  .av-li:hover .av-x,.av-x:focus-visible{opacity:1}
  .av-x:hover{background:var(--surface2);color:var(--text)}
  .av-x.volta{opacity:1;color:var(--accent);font-size:15px}
  .av-li.apagada .av-it{opacity:.5}
  .av-li.apagada .av-it::before{display:none}
  .nt-btn.av-urg .nt-n{background:var(--danger,#e5484d);color:#fff;box-shadow:0 0 0 0 color-mix(in srgb,var(--danger,#e5484d) 60%,transparent);animation:avOnda 1.8s ease-out infinite}
  .nt-btn.av-urg{color:var(--danger,#e5484d)}
  @keyframes avOnda{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--danger,#e5484d) 55%,transparent)}100%{box-shadow:0 0 0 9px transparent}}
  @keyframes avPulsa{50%{opacity:.75}}
  .av-fundo{position:fixed;inset:0;z-index:96;display:grid;place-items:center;padding:20px;background:rgba(10,10,14,.38);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:gl-fade .2s ease both}
  .av-fundo.out{opacity:0;transition:opacity .18s}
  .av-jan{width:min(760px,100%);max-height:min(82vh,860px);display:flex;flex-direction:column;gap:10px;padding:18px;border-radius:24px;
    background:var(--glass-strong,var(--surface));-webkit-backdrop-filter:saturate(180%) blur(28px);backdrop-filter:saturate(180%) blur(28px);border:1px solid var(--glass-line,var(--line));
    box-shadow:var(--vbrilho,none),0 30px 80px -20px rgba(0,0,0,.55);animation:gl-sheet .32s var(--ease,ease) both}
  .av-jan>header{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
  .av-jan h3{margin:0;font-size:18px}.av-res{margin:3px 0 0;font-size:12.5px;color:var(--muted)}
  .av-barra{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.av-barra .gl-sub{margin:0}
  .av-busca{flex:1;min-width:140px;height:38px}
  .av-ord{display:flex;align-items:center;gap:8px;margin-left:auto;font-size:12.5px;color:var(--muted)}.av-ord select{height:38px;width:auto}
  .av-n{font-style:normal;font-size:11px;font-weight:700;opacity:.75;margin-left:2px}
  .av-ponto{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--danger,#e5484d);margin-right:6px;vertical-align:1px;font-style:normal}
  .av-lista{overflow:auto;margin:0;padding:2px 2px 4px;min-height:120px}
  .av-grupo{list-style:none;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);padding:12px 8px 4px}
  .av-grupo.p3{color:var(--danger,#e5484d)}.av-grupo:first-child{padding-top:2px}
  @media (max-width:640px){.av-fundo{place-items:end stretch;padding:0}.av-jan{border-radius:22px 22px 0 0;max-height:88vh;padding:16px 14px}.av-ord{margin-left:0}}
  @media (prefers-reduced-motion:reduce){.nt-btn.av-urg .nt-n,.av-tag.urg.forte{animation:none}}
`;document.head.appendChild(st)}
