/* =================== AURIA NO CELULAR ===================
   Só na tela de celular (CELMQ, em relogio.js); no computador nada daqui aparece.
   - Topo: só a marca e o perfil (tema, ajustes e sair ficam dentro dele).
   - Menu fixo embaixo: Início, Clientes, Tráfego ou Esteira (conforme a pessoa), Avisos e Mais.
     O menu usa as abas do topo (#tabs): só mostra o que elas já mostram para aquele login.
   - Início: notificações, pendências e agenda de hoje; os números viram uma linha pequena.
   - Fora do celular: pomodoro (relogio.js), gráficos, Mapa, Ecossistema, Templates e configurações dos agentes. */
const CEL={mais:false};
const celOn=()=>CELMQ.matches;
const CEL_FORA=["eco","plan"];   // abas que não existem no celular
const celSvg=d=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CEL_IC={
  inicio:'<path d="M3 11l9-7 9 7"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
  clients:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.900 1.900 6.500 5.500"/><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18.500 15c1.700.8 2.700 2.500 3 5"/>',
  cs:'<path d="M20 12a8 8 0 1 0-3.500 6.600L20 20l-1-3.600A8 8 0 0 0 20 12z"/>',
  demandas:'<rect x="3.5" y="4" width="4.6" height="16" rx="1.4"/><rect x="9.7" y="4" width="4.6" height="10" rx="1.4"/><rect x="15.9" y="4" width="4.6" height="13" rx="1.4"/>',
  trafego:'<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  postagens:'<rect x="3.500" y="3.500" width="17" height="17" rx="4"/><path d="M4 16l4.500-4.500 4 4 2.500-2.500 5 5"/><circle cx="15.500" cy="8.500" r="1.300"/>',
  avisos:'<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.300 21a1.940 1.940 0 0 0 3.400 0"/>',
  mais:'<circle cx="5" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="19" cy="12" r="1.300"/>',
  comercial:'<path d="M4 5h16v11H4z"/><path d="M12 16v4M8 20h8M8 12l3-3 2 2 3-3"/>',
  contracts:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  team:'<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.300 4-6.500 8-6.500s7.200 2.200 8 6.500"/>',
  cofre:'<rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  tema:'<path d="M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z"/>',
  ajustes:'<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>',
  sair:'<path d="M14 4H6v16h8M10 12h11M18 9l3 3-3 3"/>'};
CEL_IC.esteira=CEL_IC.postagens;
const celBt=k=>document.querySelector(`#tabs [data-tab="${k}"]`);
// abas que este login pode usar (as mesmas do topo, menos as que saíram do celular)
const celAbas=()=>[...document.querySelectorAll("#tabs [data-tab]")].filter(b=>!b.classList.contains("hidden")&&!CEL_FORA.includes(b.dataset.tab)).map(b=>({k:b.dataset.tab,t:b.textContent.trim()}));
function celMenuItens(){
  const abas=celAbas(),tem=k=>abas.find(a=>a.k===k),prin=[];
  const poe=a=>{if(a&&!prin.includes(a)&&prin.length<3)prin.push(a)};
  poe(tem("inicio"));poe(tem("clients")||tem("cs"));
  // terceiro lugar: quem é do tráfego vê Tráfego; os outros, Esteira
  const gestor=(can("trafego")||can("trafego_lider"))&&!coord();
  poe(gestor?tem("trafego"):tem("postagens")||tem("trafego"));
  abas.forEach(poe);
  let resto=abas.filter(a=>!prin.includes(a));
  if(resto.length===1){prin.push(resto[0]);resto=[]}   // sobrou uma só: ela vai direto no menu, sem o "Mais"
  return{prin,resto};
}
const celVai=k=>{celFecha();if(typeof avFechaJan==="function")avFechaJan();celBt(k)?.click()};

/* ---------- menu de baixo ---------- */
function celMenu(){
  let n=document.getElementById("celMenu");const on=celOn()&&!!S.loaded&&(S.perms||[]).length>0;
  document.documentElement.classList.toggle("cel",celOn());document.documentElement.classList.toggle("cel-menu",on);
  if(!on){n?.remove();celFecha();return}
  if(!n){n=document.createElement("nav");n.id="celMenu";n.setAttribute("aria-label","Menu");document.body.appendChild(n);
    n.onclick=e=>{const b=e.target.closest("[data-c]");if(!b)return;const k=b.dataset.c;
      if(k==="avisos"){celFecha();if(document.querySelector(".av-fundo:not(.out)"))avFechaJan();else{celAvisos("tudo")}}
      else if(k==="mais"){avFechaJan();celMais()}else celVai(k)}}
  const{prin,resto}=celMenuItens(),at=document.querySelector('#tabs button[aria-pressed="true"]')?.dataset.tab,nv=ntNovas();
  const its=[...prin,{k:"avisos",t:"Avisos",n:nv},...(resto.length?[{k:"mais",t:"Mais"}]:[])];
  const html=its.map(i=>{const on=i.k===at||i.k==="mais"&&resto.some(r=>r.k===at);
    return`<button type="button" data-c="${i.k}"${on?' aria-current="page"':""}${i.n?` aria-label="Avisos, ${i.n} ${i.n>1?"novos":"novo"}"`:""}><i>${celSvg(CEL_IC[i.k]||CEL_IC.mais)}${i.n?`<b class="${celUrg()?"urg":""}">${i.n>9?"9+":i.n}</b>`:""}</i><span>${esc(i.t)}</span></button>`}).join("");
  if(n._h!==html){n._h=html;n.innerHTML=html}
}
// a janela de avisos no celular não tem busca, prioridade nem ordem: abre sempre com o mais urgente em cima
function celAvisos(fonte){AV.prio=0;AV.busca="";AV.ordem="urgencia";avJanela({fonte});const h=document.querySelector(".av-fundo:not(.out) .av-jan h3");if(h)h.textContent="Avisos"}
const celUrg=()=>(NT.lista||[]).some(x=>x.criado_em>(NT.lidoAte||"")&&ntPrio(x)===3);

/* ---------- folhas que sobem de baixo: Mais e Perfil ---------- */
function celFecha(){const f=document.getElementById("celFolha");if(!f||f.classList.contains("out"))return;f.classList.add("out");f.removeAttribute("id");setTimeout(()=>f.remove(),180)}
function celFolha(tit,linhas){
  if(document.getElementById("celFolha")){celFecha();return}
  const f=document.createElement("div");f.id="celFolha";f.className="cel-fundo";
  f.innerHTML=`<div class="cel-folha" role="dialog" aria-label="${esc(tit)}"><h3>${esc(tit)}</h3>${linhas.map((l,i)=>`<button type="button" data-l="${i}"${l.on?' aria-current="page"':""}>${celSvg(CEL_IC[l.ic]||CEL_IC.mais)}<span>${esc(l.t)}</span>${l.nota?`<em>${esc(l.nota)}</em>`:""}</button>`).join("")}</div>`;
  document.body.appendChild(f);
  f.onclick=e=>{const b=e.target.closest("[data-l]");if(b){celFecha();linhas[+b.dataset.l].go()}else if(e.target===f)celFecha()};
}
document.addEventListener("keydown",e=>{if(e.key==="Escape")celFecha()});
function celMais(){const at=document.querySelector('#tabs button[aria-pressed="true"]')?.dataset.tab;
  celFolha("Mais",celMenuItens().resto.map(a=>({ic:a.k,t:a.t,on:a.k===at,go:()=>celVai(a.k)})))}
function celPerfil(){const p=INI.perfil||{};
  celFolha(p.nome||"Seu perfil",[{ic:"tema",t:"Tema",nota:isDark()?"Escuro":"Claro",go:()=>document.getElementById("themeBtn").click()},
    {ic:"ajustes",t:"Ajustes",go:()=>settingsModal()},
    ...(store.demo?[]:[{ic:"sair",t:"Sair",go:async()=>{if(!confirm("Sair da AURIA neste celular?"))return;await store.signOut();location.reload()}}])])}
{const b=document.createElement("button");b.id="celPerfil";b.type="button";b.setAttribute("aria-label","Perfil, tema e ajustes");b.onclick=celPerfil;document.querySelector(".top-in")?.appendChild(b)}
function celAvatar(){const b=document.getElementById("celPerfil");if(!b)return;const l=(INI.perfil?.nome||"").trim().charAt(0).toUpperCase();
  const h=l?esc(l):celSvg(CEL_IC.team);if(b._h!==h){b._h=h;b.innerHTML=h}}

/* ---------- Início ---------- */
const CEL_KPI={ativo:["ativo","ativos"],onboarding:["em iniciação","em iniciação"],aviso:["em aviso","em aviso"],pausado:["em pausa","em pausa"],meus:["cliente seu","clientes seus"]};
function celInicio(){
  const m=document.getElementById("main"),hero=m?.querySelector(":scope>.hx-hero");
  if(!celOn()||S.view!=="inicio"||!hero||m.querySelector(":scope>.cel-ini"))return;
  // números: uma linha pequena, cada um abre a lista de clientes como o cartão grande abria
  const ks=[...m.querySelectorAll(".hx-kpis .hx-kpi")].map(b=>({b,k:b.dataset.k,n:+(b.querySelector("[data-n]")?.dataset.n||0)})).filter(x=>CEL_KPI[x.k]&&(x.n||x.k==="ativo"||x.k==="meus"));
  const nums=document.createElement("div");nums.className="cel-nums";
  ks.forEach(x=>{const b=document.createElement("button");b.type="button";b.innerHTML=`<b>${x.n}</b> ${CEL_KPI[x.k][x.n===1?0:1]}`;b.onclick=()=>x.b.click();nums.append(b)});
  hero.after(nums);
  const box=document.createElement("div");box.className="cel-ini";
  box.innerHTML=`<section id="celNt"></section><section id="celPd"></section>${celVeAgenda()?`<section id="celAg"></section>`:""}`;
  nums.after(box);
  const meus=m.querySelector(".hx-meus");
  if(meus){const d=document.createElement("details");d.className="cel-meus";d.innerHTML=`<summary>Seus clientes <span>${meus.children.length}</span></summary>`;d.append(meus);box.append(d)}
  celAvatar();celNotifs();celPend();celAgenda();
}
function celBloco(el,tit,n,corpo,ver){el.innerHTML=`<header><h2>${tit}</h2>${n?`<span class="cel-n">${n}</span>`:""}${ver?`<button type="button" class="av-lnk av-ver">Ver tudo</button>`:""}</header>${corpo}`}
function celNotifs(){const el=document.getElementById("celNt");if(!el)return;avEstilo();
  const nts=avNotifs().filter(x=>!x.apagada),ls=avOrdena(nts,"urgencia").slice(0,4);
  celBloco(el,"Notificações",nts.filter(x=>x.nova).length,ls.length?`<ul class="nt-lista">${ls.map(avItemHTML).join("")}</ul>`:`<p class="cel-vazio">Tudo limpo por aqui.</p>`,nts.length>ls.length);
  avLiga(el,ls,()=>{celNotifs();celMenu()});
  const v=el.querySelector(".av-ver");if(v)v.onclick=()=>celAvisos("nt")}
function celPend(){const el=document.getElementById("celPd");if(!el)return;
  const ps=avPendencias(),ls=avOrdena(ps,"urgencia").slice(0,4);
  celBloco(el,"Pendências",ps.length,ls.length?`<ul class="nt-lista">${ls.map(avItemHTML).join("")}</ul>`:`<p class="cel-vazio">Tudo em dia.</p>`,ps.length>ls.length);
  avLiga(el,ls);const v=el.querySelector(".av-ver");if(v)v.onclick=()=>celAvisos("pend")}
// agenda: a coordenação vê todas as gravações; quem tem Postagens (e já abre a Agenda) vê as suas e as dos seus clientes
const celVeAgenda=()=>typeof agAgenda==="function"&&(coord()||can("postagens"));
async function celAgenda(){const el=document.getElementById("celAg");if(!el)return;
  celBloco(el,"Agenda de hoje",0,`<p class="cel-vazio">Carregando…</p>`);
  let a;try{a=await agAgenda()}catch(e){if(el.isConnected)celBloco(el,"Agenda de hoje",0,`<p class="cel-vazio">Não foi possível ler a agenda agora.</p>`);return}
  if(!el.isConnected)return;
  const hoje=isoDe(new Date()),meus=coord()?null:new Set(iniMeus().map(c=>c.id)),eu=norm(INI.perfil?.nome||"").split(" ")[0];
  const evs=(a.pessoas||[]).flatMap(p=>(p.eventos||[]).map(e=>({e,p,c:typeof gvClienteDo==="function"?gvClienteDo(e):null})))
    .filter(x=>(x.e.dia?x.e.ini:isoDe(new Date(x.e.ini)))===hoje&&(!meus||x.c&&meus.has(x.c.id)||eu&&norm(x.p.nome)===eu)).sort((x,y)=>(x.e.dia?0:1)-(y.e.dia?0:1)||x.e.ini.localeCompare(y.e.ini));
  const h=e=>e.dia?"Dia todo":new Date(e.ini).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  const abre=can("postagens")&&typeof renderAgenda==="function";
  celBloco(el,"Agenda de hoje",evs.length,evs.length?`<ul class="cel-ag">${evs.map(x=>`<li style="--c:${esc(x.p.cor||"var(--accent)")}"><b>${h(x.e)}</b><span>${esc(x.c?x.c.name:x.e.titulo)}<small>${esc([x.p.nome,x.e.local].filter(Boolean).join(" · "))}</small></span></li>`).join("")}</ul>`:`<p class="cel-vazio">Nenhuma gravação hoje.</p>`,abre||coord());
  const v=el.querySelector(".av-ver");if(v){v.textContent="Abrir agenda";v.onclick=()=>{window.scrollTo(0,0);renderAgenda()}}}
// monta antes de a tela ser desenhada, assim que o Início normal fica pronto
new MutationObserver(celInicio).observe(document.getElementById("main"),{childList:true});

/* ---------- listas: cartões menores, o resto aparece ao tocar ----------
   O desenho das telas é o de sempre; aqui só se recolhe. Busca fica à vista e os filtros abrem no botão "Filtro".
   O que está aberto fica guardado (CEL.ab), porque as telas se redesenham sozinhas. */
CEL.ab=new Set();CEL.fl="";CEL.cs={};
function celListas(){
  const m=document.getElementById("main");if(!celOn()||!S.loaded||!m)return;
  // filtros e ordem atrás de um botão que diz o filtro em uso
  m.querySelectorAll(":scope>.tools,:scope>.pt-fl").forEach(b=>{if(b.dataset.cel||!b.querySelector(".search")||b.children.length<2)return;b.dataset.cel="1";
    b.classList.add("cel-fl");b.classList.toggle("aberto",CEL.fl===S.view);
    const at=b.querySelector('[data-f][aria-pressed="true"]'),n=at?.querySelector("b,.k")?.textContent||"",rot=at?at.textContent.replace(n,"").trim():"Filtros";
    const bt=document.createElement("button");bt.type="button";bt.className="cel-fbt";bt.setAttribute("aria-expanded",String(CEL.fl===S.view));
    bt.innerHTML=`${celSvg(CEL_IC.ajustes)}<span>${esc(rot)}</span>${n?`<b>${esc(n)}</b>`:""}`;b.querySelector(".search").after(bt);
    bt.onclick=()=>{const ab=b.classList.toggle("aberto");CEL.fl=ab?S.view:"";bt.setAttribute("aria-expanded",String(ab))}});
  // botões secundários no título (quando há um principal ou são vários): ficam atrás do "⋯"
  const h=m.querySelector(":scope>.listhead"),gs=h?[...h.querySelectorAll(":scope>.btn.ghost")]:[];
  if(gs.length>(h?.querySelector(":scope>.btn.primary")?0:1)&&!h.dataset.cel){h.dataset.cel="1";h.classList.add("cel-acoes");
    const bt=document.createElement("button");bt.type="button";bt.className="cel-tres";bt.setAttribute("aria-label","Mais ações");bt.setAttribute("aria-expanded","false");bt.innerHTML=celSvg(CEL_IC.mais);
    bt.onclick=()=>bt.setAttribute("aria-expanded",String(h.classList.toggle("aberto")));h.append(bt)}
  // cartões que abrem no lugar: Postagens, Senhas e o cartão da 2L
  m.querySelectorAll(CEL_CARD).forEach(c=>{const ab=CEL.ab.has(celChave(c));c.classList.toggle("aberto",ab);c.querySelector(".cn")?.setAttribute("aria-expanded",String(ab))});
  // CS: "Feito" começa recolhido; com busca ou filtro tudo abre
  const cs=m.querySelectorAll(".cs-board>.cs-col"),livre=typeof CSX!=="undefined"&&!CSX.q&&!CSX.filtro;
  cs.forEach((c,i)=>{const t=c.querySelector("h2");c.classList.toggle("fechado",livre&&(CEL.cs[i]??i===2));
    if(!t.dataset.cel){t.dataset.cel="1";t.onclick=()=>{if(celOn())CEL.cs[i]=c.classList.toggle("fechado")}}});
}
const CEL_CARD=".pt-card,.cf-row,.ag-2l";
const celChave=c=>c.matches(".pt-card")?"pt:"+c.querySelector("[data-e]")?.dataset.e:c.matches(".cf-row")?"cf:"+c.dataset.id:"2l";
document.getElementById("main").addEventListener("click",e=>{if(!celOn())return;
  // escolheu um filtro: a barra recolhe
  if(e.target.closest(".cel-fl [data-f]"))CEL.fl="";
  const c=e.target.closest(CEL_CARD);if(!c)return;const nome=e.target.closest(".pt-ch .cn");
  if(!nome&&e.target.closest("button,a,input,select,label"))return;
  e.preventDefault();e.stopPropagation();const k=celChave(c),ab=c.classList.toggle("aberto");ab?CEL.ab.add(k):CEL.ab.delete(k);c.querySelector(".cn")?.setAttribute("aria-expanded",String(ab))},true);
document.getElementById("main").addEventListener("change",e=>{if(celOn()&&e.target.closest(".cel-fl select"))CEL.fl=""},true);
new MutationObserver(celListas).observe(document.getElementById("main"),{childList:true});

/* ---------- Mapa e Templates saem das sub-abas ---------- */
for(const[g,fora]of[["clientes","mapa"],["postagens","esteira"]]){const o=GL_GRUPOS[g]?.itens;if(o)GL_GRUPOS[g].itens=()=>o().filter(x=>!(celOn()&&x[0]===fora))}

/* ---------- ligações com o resto ---------- */
{const base=renderTop;renderTop=function(...a){const r=base.apply(this,a);celMenu();celAvatar();return r}}
{const base=ntSino;ntSino=function(...a){const r=base.apply(this,a);if(celOn()){celMenu();celNotifs()}return r}}
{const base=updateSaveState;updateSaveState=function(...a){const r=base.apply(this,a);const s=document.getElementById("saveState");s.classList.toggle("salvando",/Salvando/.test(s.textContent));return r}}
// girou o aparelho ou mudou o tamanho da janela: refaz o menu e, no Início, a tela
CELMQ.addEventListener("change",()=>{celMenu();celAvatar();if(typeof rlPinta==="function")rlPinta();if(S.loaded&&S.view==="inicio")renderInicio();else celListas()});
celMenu();

{const st=document.createElement("style");st.id="cel-style";st.textContent=`
#celPerfil{display:none}
.cel{--cel-h:calc(60px + env(safe-area-inset-bottom,0px))}
.cel .top-in{flex-wrap:wrap;gap:10px;padding:9px 16px}
.cel .top-in>.tabs,.cel #ntBtn,.cel #themeBtn,.cel #openSettings,.cel #relogio{display:none!important}
.cel .brand img,.cel .brand span{display:none}
.cel .savestate:not(.salvando){display:none}
.cel .top-acoes{margin-left:auto}
.cel-menu #celPerfil{display:grid;place-items:center;width:36px;height:36px;padding:0;border:1px solid var(--line);border-radius:50%;background:var(--surface2);color:var(--text);font-weight:700;font-size:14px}
#celPerfil svg{width:18px;height:18px}
.cel .month{order:9}
.cel-menu main{padding:14px 16px calc(var(--cel-h) + 28px)}
.cel-menu .actions{bottom:var(--cel-h);padding-bottom:12px}
.cel-menu .toast{bottom:calc(var(--cel-h) + 16px)}
#celMenu{position:fixed;left:0;right:0;bottom:0;z-index:15;display:flex;height:var(--cel-h);padding:0 6px env(safe-area-inset-bottom,0px);background:linear-gradient(var(--surface),var(--surface)) var(--bg);border-top:1px solid var(--line)}
#celMenu button{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:0;background:none;color:var(--muted);font-size:11px;font-weight:500;padding:0;-webkit-tap-highlight-color:transparent}
#celMenu button span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#celMenu i{position:relative;display:grid;place-items:center;width:50px;height:28px;border-radius:999px;transition:background .2s}
#celMenu [aria-current]{color:var(--text);font-weight:600}
#celMenu [aria-current] i{background:var(--accent);color:var(--accent-ink)}
#celMenu i b{position:absolute;top:-3px;right:3px;min-width:17px;height:17px;padding:0 4px;border-radius:999px;background:var(--accent);color:var(--accent-ink);font:700 10px/17px Poppins,system-ui,sans-serif;text-align:center}
#celMenu i b.urg{background:var(--danger,#e5484d);color:#fff}
.cel-fundo{position:fixed;inset:0 0 var(--cel-h);z-index:14;display:flex;align-items:flex-end;background:rgba(10,10,14,.5);animation:gl-fade .18s ease both}
.cel-fundo.out{opacity:0;transition:opacity .16s}
.cel-folha{width:100%;padding:18px 12px 12px;border-radius:22px 22px 0 0;background:linear-gradient(var(--surface),var(--surface)) var(--bg);animation:gl-sheet .26s var(--ease,ease) both}
.cel-folha h3{margin:0 10px 8px;font-size:16px}
.cel-folha button{display:flex;align-items:center;gap:14px;width:100%;min-height:50px;padding:0 10px;border:0;border-radius:var(--r-ctl,12px);background:none;color:var(--text);font-size:15px;font-weight:500;text-align:left}
.cel-folha button svg{color:var(--muted)}.cel-folha button em{margin-left:auto;font-style:normal;font-size:13px;color:var(--muted)}
.cel-folha [aria-current]{background:var(--surface2)}.cel-folha [aria-current] svg{color:var(--accent)}
.cel-menu .av-fundo{inset:0 0 var(--cel-h);z-index:14;padding:0;grid-template:minmax(0,1fr)/minmax(0,1fr)}
.cel .av-jan{width:100%;min-width:0;max-height:88%;border-width:1px 0 0;border-radius:22px 22px 0 0;padding:16px 12px 0;background:linear-gradient(var(--surface),var(--surface)) var(--bg)}
.cel .av-jan>header{align-items:center}.cel .av-jan h3{font-size:16px}.cel .av-res,.cel .av-busca,.cel .av-barra:has(#avPrio){display:none}
.cel .av-jan .iconbtn{width:36px;height:36px}.cel .av-jan .gl-sub{display:flex;width:100%}.cel .av-jan .gl-sub button{flex:1;padding:0 6px;justify-content:center}
.cel .av-lnk{padding:8px}.cel .av-lnk.av-ver{padding:6px 12px}.cel .av-jan .av-x{width:36px;height:36px;top:2px;right:0}
.cel [data-tav="gerenciar"]{display:none!important}
.cel-nums,.cel-ini{display:none}
.cel .hx-kpis,.cel .hx-grid,.cel .hx-acts,.cel .hx-hero .hx-sub{display:none}
.cel .hx-hero{padding:0;margin:0 0 6px;border:0;background:none;box-shadow:none;border-radius:0;overflow:visible}
.cel .hx-hero::before,.cel .hx-hero::after{display:none!important}
.cel .hx-hero h1{font-size:23px;margin:0}
.cel .hx-hoje{font-size:12.5px}
.cel .cel-nums{display:flex;flex-wrap:wrap;gap:0 14px;margin-bottom:10px}
.cel-nums button{border:0;background:none;padding:6px 0;font-size:12.5px;color:var(--muted)}.cel-nums b{color:var(--text)}
.cel .cel-ini{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.cel-ini>section,.cel-meus{padding:14px 10px 10px;border:1px solid var(--line);border-radius:var(--r,18px);background:var(--surface)}
.cel-ini header{display:flex;align-items:center;gap:8px;padding:0 6px 8px;min-height:32px}
.cel-ini header h2{font-size:16px}.cel-ini header .av-lnk{margin-left:auto}
.cel-n{min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--surface2);color:var(--muted);font-size:11.5px;font-weight:700;line-height:20px;text-align:center}
.cel-ini .nt-lista{grid-template-columns:minmax(0,1fr)}
.cel-ini .av-it small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cel-ini .av-x{width:36px;height:36px;top:2px;right:0}
.cel-ini #celPd .av-it{padding-right:8px}
.cel-vazio{margin:0;padding:2px 6px 6px;font-size:13px;color:var(--muted)}
.cel-ag{list-style:none;margin:0;padding:0 6px;display:grid;gap:2px}
.cel-ag li{display:flex;gap:12px;align-items:baseline;padding:8px 0 8px 12px;position:relative;font-size:13.5px}
.cel-ag li::before{content:"";position:absolute;left:0;top:10px;bottom:10px;width:3px;border-radius:3px;background:var(--c)}
.cel-ag b{flex:0 0 auto;min-width:44px;font-variant-numeric:tabular-nums}.cel-ag span{min-width:0;font-weight:500}.cel-ag small{display:block;font-size:12px;font-weight:400;color:var(--muted)}
.cel-meus{padding:0}.cel-meus summary{padding:14px 16px;font-size:16px;font-weight:600;cursor:pointer}.cel-meus summary span{color:var(--muted);font-size:13px;font-weight:500}
.cel-meus .hx-meus{grid-template-columns:1fr;gap:6px;padding:0 10px 12px}.cel-meus .hx-cli{flex-direction:row;align-items:center;justify-content:space-between;padding:11px 12px}
.cel-fbt,.cel-tres{display:none}
.cel .listhead{flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:12px}
.cel .listhead .grow{min-width:0;flex:1 1 0}.cel .listhead h1{font-size:22px}.cel .listhead .sub{font-size:12.5px;margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cel .listhead .btn{height:38px;padding:0 14px;font-size:13px}
.cel .cel-acoes>.btn.ghost{display:none;order:5;flex:1 1 auto}.cel .cel-acoes.aberto>.btn.ghost{display:inline-flex;align-items:center;justify-content:center}
.cel .cel-acoes.aberto::after{content:"";order:4;flex:0 0 100%;height:0;margin-top:-8px}
.cel .cel-tres{display:grid;place-items:center;width:38px;height:38px;padding:0;border:1px solid var(--line);border-radius:50%;background:var(--surface);color:var(--muted)}
.cel #main>.gl-sub{margin-bottom:12px}
.cel .cel-fl{gap:8px;margin-bottom:12px;align-items:center}
.cel .cel-fl:not(.aberto)>:not(.search):not(.cel-fbt){display:none!important}.cel .cel-fl>.search{flex:1 1 0;min-width:0;max-width:none;margin:0;height:42px;order:-2}
.cel .cel-fl>.cel-fbt{display:flex;align-items:center;gap:6px;flex:0 1 auto;max-width:48%;height:42px;padding:0 12px;order:-1;border:1px solid var(--line);border-radius:var(--r-ctl,12px);background:var(--surface);font-size:12.5px;font-weight:500}
.cel-fbt svg{flex:none;width:17px;height:17px;color:var(--muted)}.cel-fbt span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cel-fbt b{color:var(--accent)}
.cel .cel-fl.aberto>.search{flex-basis:52%}.cel .pt-fl.cel-fl>.pt-chip .k{background:none!important}
.cel .sec .row .pkg{white-space:normal}
.cel .cel-fl.aberto>select{flex:1 1 100%;max-width:none;height:42px}
.cel .pt-fl.cel-fl{display:flex!important;flex-wrap:wrap!important;width:100%!important;max-width:none!important;padding:0!important;gap:8px!important;border:0!important;background:none!important;box-shadow:none!important;overflow:visible!important}
.cel .pt-fl.cel-fl>.tab-pilula{display:none!important}.cel .pt-fl.cel-fl>.pt-chip{border:1px solid var(--line)!important;background:var(--surface)!important;color:var(--text)!important;border-radius:999px!important}
.cel .pt-fl.cel-fl>.cel-fbt{border:1px solid var(--line)!important;background:var(--surface)!important;color:var(--text)!important;height:42px!important}.cel .pt-fl.cel-fl>.pt-chip[aria-pressed="true"]{background:var(--accent)!important;color:var(--accent-ink)!important}
.cel .clients{gap:6px}
.cel .row{padding:9px 12px;gap:8px;grid-template-columns:minmax(0,1fr) auto}
.cel .row .name{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cel .row .pkg{font-size:12px;margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cel .row .pkg+.pkg:not(.cf-senha){display:none}
.cel .row .pill{font-size:10.5px;padding:2px 8px}
.cel .cl-id{gap:10px;min-width:0}.cel .cl-id>div:last-child{min-width:0}
.cel .cl-item .rowr{flex-wrap:nowrap}
.cel .cl-item:not(.open) .pill.ativo,.cel .cl-item:not(.open) .pill.parc{display:none}
.cel .cl-item:not(.open) .pill.semct{width:9px;height:9px;padding:0;border:0;border-radius:50%;background:var(--warn);font-size:0;overflow:hidden}
.cel .cl-item.open .row{grid-template-columns:minmax(0,1fr)}.cel .cl-item.open .rowr{flex-wrap:wrap;justify-content:flex-start}
.cel .cl-item.open .name,.cel .cl-item.open .pkg{white-space:normal}.cel .cl-item.open .pkg+.pkg{display:block}
.cel .cl-painel{padding:12px}.cel .cl-grid{grid-template-columns:repeat(2,minmax(0,1fr));align-items:end}.cel .cl-passos{grid-template-columns:1fr}
.cel .ag-2l{margin-bottom:8px;padding:1px;border-radius:var(--r-md,14px)}.cel .ag-2l-in{padding:8px 12px;gap:10px;border-radius:var(--r-md,14px)}
.cel .ag-2l .ag-logo{width:34px;height:34px;border-radius:10px}.cel .ag-2l .ag-ico{width:20px;height:20px}.cel .ag-2l b{font-size:14px}.cel .ag-2l span{font-size:12px}
.cel .ag-2l:not(.aberto) :is(.ag-acts,small){display:none}.cel .ag-2l .grow{min-width:0}
.cel .cf-row:not(.aberto) .rowr{display:none!important}.cel .cf-row{grid-template-columns:minmax(0,1fr)}.cel .cf-row .rowr{justify-content:flex-start!important}
.cel .cf-row.aberto :is(.name,.pkg){white-space:normal}.cel .cf-row .cf-senha{white-space:normal;overflow-wrap:anywhere;font-size:14px}
.cel .cs-chips{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.cel .cs-chips>*{flex:none}
.cel .cs-board{gap:8px}.cel .cs-col{padding:6px 8px}.cel .cs-col h2{margin:0;padding:8px 4px;font-size:14px}
.cel .cs-col h2::after{content:"›";font-size:20px;line-height:1;margin-left:auto;color:var(--muted);transform:rotate(90deg);transition:transform .18s}.cel .cs-col.fechado h2::after{transform:none}
.cel .cs-col.fechado>:not(h2){display:none}
.cel .cs-card{padding:8px 10px;margin-bottom:5px}.cel .cs-card .n{font-size:13.5px}.cel .cs-card .m{display:inline;font-size:11.5px}.cel .cs-card .m+.m:not(:empty)::before{content:" · "}
.cel .pt-kpis{gap:6px;margin-bottom:10px}.cel .pt-k{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:var(--r-ctl,12px)}
.cel .pt-k .n{font-size:19px;white-space:nowrap}.cel .pt-k .n small{display:none}.cel .pt-k .l{font-size:11px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cel .pt-top{margin:0 0 10px;gap:6px}.cel .pt-nav b{font-size:13.5px;min-width:0}.cel .pt-top>.grow{display:none}.cel .pt-nav{order:5;flex:1 1 100%;justify-content:space-between}.cel .pt-top>.btn{flex:1 1 0;min-width:0;padding:0 8px;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cel .pt-upd{font-size:12px}
.cel .pt-grid{grid-template-columns:minmax(0,1fr);gap:6px}.cel .pt-gh{margin:12px 0 6px;font-size:11.5px}
.cel .pt-card{padding:9px 12px;gap:7px;border-radius:var(--r-ctl,12px)}
.cel .pt-card:not(.aberto)>:not(.pt-ch){display:none}
.cel .pt-ch{align-items:center}.cel .pt-ch .cn{min-height:28px;font-size:14px;flex:1;text-align:left}
@media (prefers-reduced-motion:reduce){.cel-fundo,.cel-folha{animation:none}#celMenu i{transition:none}}
`;document.head.appendChild(st)}
