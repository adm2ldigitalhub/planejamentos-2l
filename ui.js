/* =================== INTERFACE: cor de destaque, progresso, transições, sub-abas e Esteira =================== */

/* ---------- cor de destaque de cada pessoa (fica neste navegador, separada por login) ---------- */
const GL_CORES=[["laranja","Laranja 2L","#ff6b1a"],["rosa","Rosa","#ff5c95"],["roxo","Roxo","#a07cff"],["azul","Azul","#4f97ff"],["verde","Verde","#34c77b"],["turquesa","Turquesa","#2cc4cf"]];
function glEmail(){try{for(const k of Object.keys(localStorage))if(/^sb-.*-auth-token$/.test(k)){const o=JSON.parse(localStorage.getItem(k));const e=o?.user?.email||o?.currentSession?.user?.email;if(e)return e.toLowerCase()}}catch(e){}return""}
const glChaveCor=()=>"accent:"+(glEmail()||"demo");
function glAplicaCor(c){c=c||localStorage.getItem(glChaveCor())||localStorage.getItem("accent")||"laranja";
  if(c==="laranja")delete document.documentElement.dataset.accent;else document.documentElement.dataset.accent=c}
function glSalvaCor(c){try{localStorage.setItem(glChaveCor(),c);localStorage.setItem("accent",c)}catch(e){}glAplicaCor(c)}
glAplicaCor();

// Ajustes: a escolha da cor fica em cima de tudo
const glSettingsOrig=settingsModal;
settingsModal=function(){
  glSettingsOrig();
  const ws=document.querySelectorAll(".modal"),w=ws[ws.length-1];if(!w)return;
  const f=w.querySelector(".form")||w.querySelector(".sheet");
  const atual=document.documentElement.dataset.accent||"laranja";
  const box=document.createElement("div");
  box.innerHTML=`<h3 style="margin-top:0">Sua cor de destaque</h3><p class="hint" style="margin:-4px 0 10px">Só no seu acesso. O link do cliente continua com as cores da 2L.</p>
    <div class="gl-cores">${GL_CORES.map(([k,n,c])=>`<button type="button" class="gl-cor" data-cor="${k}" style="--c:${c}" title="${n}" aria-label="${n}" aria-pressed="${k===atual}"></button>`).join("")}</div>`;
  f.prepend(box);
  box.onclick=e=>{const b=e.target.closest("[data-cor]");if(!b)return;glSalvaCor(b.dataset.cor);box.querySelectorAll("[data-cor]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))};
};
$("#openSettings").onclick=settingsModal;

/* ---------- barra de progresso no topo: aparece em toda leitura/gravação que passa de 200 ms ---------- */
(()=>{
  const bar=document.createElement("div");bar.id="glBar";const pct=document.createElement("div");pct.id="glPct";document.body.append(bar,pct);
  let ativos=0,ini=0,v=0,timer=null,mostrar=null;
  const pinta=()=>{bar.style.width=v+"%";pct.textContent=Math.round(v)+"%"};
  const anda=()=>{const t=(Date.now()-ini)/1000;v=Math.min(92,100*(1-Math.exp(-t/1.6)));pinta()};
  const comeca=()=>{if(ativos++>0)return;ini=Date.now();v=0;clearTimeout(mostrar);
    mostrar=setTimeout(()=>{bar.classList.add("on");pct.classList.add("on");timer=setInterval(anda,120);anda()},200)};
  const acaba=()=>{if(--ativos>0)return;ativos=0;clearTimeout(mostrar);clearInterval(timer);
    if(!bar.classList.contains("on"))return;v=100;pinta();setTimeout(()=>{bar.classList.remove("on");pct.classList.remove("on");setTimeout(()=>{if(!ativos){v=0;pinta()}},300)},250)};
  const f0=window.fetch.bind(window);
  window.fetch=function(...a){comeca();return f0(...a).finally(acaba)};
  window.glProgresso={comeca,acaba};
})();

/* ---------- botões ocupados ("Gerando…", "Salvando…") ganham um indicador girando ---------- */
new MutationObserver(ms=>{for(const m of ms){const b=m.target;if(b.classList&&b.classList.contains("btn"))b.classList.toggle("busy",!!b.disabled&&/…\s*$/.test(b.textContent||""))}})
  .observe(document.body,{subtree:true,attributes:true,attributeFilter:["disabled"],characterData:false});

/* ---------- Clientes | CS e Postagens | Esteira ficam juntas ---------- */
const GL_GRUPOS={
  clientes:{views:["clients","cs"],itens:()=>[["clients","Clientes",()=>renderClients()],...(can("cs")?[["cs","CS",()=>renderCS()]]:[])]},
  postagens:{views:["postagens","esteira"],itens:()=>[["postagens","Postagens",()=>renderPostagens()],...(can("esteira")?[["esteira","Templates",()=>renderEsteira()]]:[])]},
};
const glGrupoDe=v=>Object.entries(GL_GRUPOS).find(([,g])=>g.views.includes(v))?.[0];
function glSubAbas(){
  const m=$("#main"),g=glGrupoDe(S.view);if(!g||!m||m.querySelector(":scope>.gl-sub"))return;
  // só nas telas principais (não dentro da ficha ou de um cliente do CS)
  if(S.view==="clients"&&S.fichaId)return;if(S.view==="cs"&&typeof CSX!=="undefined"&&CSX.cid&&m.querySelector("#back"))return;
  const its=GL_GRUPOS[g].itens();if(its.length<2)return;
  const n=document.createElement("div");n.className="gl-sub";n.setAttribute("role","tablist");
  n.innerHTML=its.map(([k,t])=>`<button role="tab" data-v="${k}" aria-pressed="${S.view===k}">${t}</button>`).join("");
  n.onclick=e=>{const b=e.target.closest("[data-v]");if(!b||b.dataset.v===S.view)return;flushTimers();window.scrollTo(0,0);its.find(x=>x[0]===b.dataset.v)[2]()};
  const banner=m.querySelector(":scope>.banner");(banner||m.firstChild)?(banner?banner.after(n):m.prepend(n)):m.append(n);
}
new MutationObserver(()=>glSubAbas()).observe($("#main"),{childList:true});

/* ---------- textos explicativos longos ficam numa linha só; um toque abre o resto ---------- */
(()=>{
  const LIM=110,SEL="#main p.hint:not([data-gl-r]),#main p.sub:not([data-gl-r])";
  const passa=()=>document.querySelectorAll(SEL).forEach(p=>{
    if(p.closest(".gl-fechado,details:not([open])"))return;   // parte fechada: mede quando ela abrir
    p.dataset.glR="1";
    if(p.closest(".login,.pub,.hx-hero,.sheet,.gl-resumo-nao")||(p.textContent||"").trim().length<LIM)return;
    p.classList.add("gl-resumo");
    if(p.scrollHeight<=p.clientHeight+2){p.classList.remove("gl-resumo");return}
    p.title="Toque para ler tudo";
  });
  let t=0;new MutationObserver(()=>{cancelAnimationFrame(t);t=requestAnimationFrame(passa)}).observe($("#main"),{childList:true,subtree:true});
  $("#main").addEventListener("click",e=>{if(e.target.closest(".sechead,summary,[data-onb]")){cancelAnimationFrame(t);t=requestAnimationFrame(()=>requestAnimationFrame(passa))}});
  $("#main").addEventListener("click",e=>{const p=e.target.closest("p.gl-resumo");if(!p||e.target.closest("a,button,input,select,textarea"))return;
    const ab=p.classList.toggle("gl-aberto");p.title=ab?"":"Toque para ler tudo"});
})();

/* ---------- telas longas (ficha do cliente e parecidas): cada seção vira um cartão que abre e fecha ----------
   Na ficha do cliente e na da equipe tudo abre fechado e fica como você deixou só enquanto está naquela ficha.
   Nas outras telas só a primeira começa aberta e a escolha de cada pessoa fica guardada neste navegador. */
(()=>{
  const daFicha=()=>S.view==="ficha"||S.view==="colab",CH="gl-cartoes",chave=()=>"glFecha:"+(glEmail()||"demo");
  const le=()=>{try{return JSON.parse(localStorage.getItem(chave())||"{}")}catch(e){return{}}};
  const grava=o=>{try{localStorage.setItem(chave(),JSON.stringify(o))}catch(e){}};
  const nome=s=>daFicha()&&s.id?s.id:(s.querySelector(":scope>.sechead h2")?.textContent||"").trim();
  const passa=()=>{
    const ss=[...document.querySelectorAll("#main section.sec")].filter(s=>s.querySelector(":scope>.sechead h2"));
    const ficha=daFicha();
    if(ss.length<3&&!ficha)return;
    const g=le(),ab=S._secAb||(S._secAb=new Set());
    ss.forEach((s,i)=>{if(s.dataset.glC)return;s.dataset.glC="1";s.classList.add(CH);
      const n=nome(s),fechado=ficha?!ab.has(n):n in g?g[n]:i>0;
      if(fechado&&!s.classList.contains("editing"))s.classList.add("gl-fechado")});
  };
  // fichas (cliente e equipe): fecha na hora, antes de aparecer. Outras telas: espera montar (as seções chegam aos poucos) para saber qual é a primeira
  let t=0;new MutationObserver(()=>{clearTimeout(t);if(daFicha())passa();else t=setTimeout(passa,300)}).observe($("#main"),{childList:true,subtree:true});
  $("#main").addEventListener("click",e=>{const h=e.target.closest("section.gl-cartoes>.sechead");
    if(!h||e.target.closest("button,a,input,select,textarea,label"))return;
    const s=h.parentElement,f=s.classList.toggle("gl-fechado");
    if(daFicha()){const ab=S._secAb||(S._secAb=new Set());f?ab.delete(nome(s)):ab.add(nome(s));return}
    const g=le();g[nome(s)]=f;grava(g)});
  window.glCartoes=passa;
  window.glAbreCartao=s=>{if(!s.classList.contains(CH))return;s.classList.remove("gl-fechado");if(daFicha())(S._secAb||(S._secAb=new Set())).add(nome(s))};
  // ao clicar em Editar numa seção fechada, ela abre
  $("#main").addEventListener("click",e=>{const s=e.target.closest("section.gl-fechado");if(s&&e.target.closest(".sechead button")){s.classList.remove("gl-fechado");if(daFicha())(S._secAb||(S._secAb=new Set())).add(nome(s))}},true);
})();

// a Esteira abre aqui dentro (mesmo login), sem sair da AURIA
function renderEsteira(tela){
  flushTimers();S.view="esteira";renderTop();$("#layer").innerHTML="";
  $("#main").innerHTML=`<iframe class="gl-est" id="glEst" title="Esteira de posts" src="esteira/?embed=1${typeof tela==="string"&&/^[a-z]+$/.test(tela)?"#"+tela:""}"></iframe>`;
  const f=$("#glEst"),alto=()=>{if(!f.isConnected)return;f.style.height=Math.max(520,innerHeight-f.getBoundingClientRect().top-24)+"px"};
  requestAnimationFrame(alto);addEventListener("resize",alto);
  f.onload=()=>glSincEst();
}

/* ---------- topo: abas juntas, aba certa marcada e a tela nova entra com um movimento curto ---------- */
const glTopOrig=renderTop;let glUltima=null;
renderTop=function(){
  glTopOrig();
  const tabs=$("#tabs");if(!tabs)return;
  const tem=k=>{const b=tabs.querySelector(`[data-tab="${k}"]`);return b&&!b.classList.contains("hidden")};
  if(tem("clients")){const b=tabs.querySelector('[data-tab="cs"]');if(b)b.classList.add("hidden")}
  if(tem("postagens")){const b=tabs.querySelector('[data-tab="esteira"]');if(b)b.classList.add("hidden")}
  const g=glGrupoDe(S.view),alvo=g==="clientes"&&tem("clients")?"clients":g==="postagens"&&tem("postagens")?"postagens":null;
  if(alvo)tabs.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tab===alvo)));
  const chave=S.view+"|"+(S.fichaId||S.clientId||"");
  if(chave!==glUltima){glUltima=chave;const m=$("#main");m.classList.remove("gl-entra");
    requestAnimationFrame(()=>{m.classList.add("gl-entra");setTimeout(()=>m.classList.remove("gl-entra"),450)})}
};
// sem a aba Postagens (só Esteira), o link continua abrindo a Esteira inteira
$("#tabs").addEventListener("click",e=>{const a=e.target.closest('[data-tab="esteira"]');if(a&&can("postagens")){e.preventDefault();renderEsteira()}},true);

// tema claro/escuro e cor valem também para a Esteira aberta aqui dentro
const glTemaOrig=applyTheme;
applyTheme=function(t){glTemaOrig(t);glSincEst()};
function glSincEst(){const f=document.getElementById("glEst");if(!f)return;try{const h=f.contentDocument.documentElement,r=document.documentElement;
  if(r.dataset.theme)h.dataset.theme=r.dataset.theme;else delete h.dataset.theme;if(r.dataset.accent)h.dataset.accent=r.dataset.accent;else delete h.dataset.accent}catch(e){}}
const glCorOrig=glAplicaCor;glAplicaCor=function(c){glCorOrig(c);glSincEst()};
