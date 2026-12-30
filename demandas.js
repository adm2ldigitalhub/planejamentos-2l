/* =================== DEMANDAS (todas as equipes) ===================
   Uma tela só: três colunas (Pendente, Em andamento, Concluído) e um caminho para cada coisa.
   - Arrastar o cartão muda só a situação. No celular: segurar o cartão e soltar numa das três faixas que aparecem embaixo.
     Sem arrastar: os botões de situação dentro da janela.
   - Clicar abre a janela (data, responsável, descrição). Rotina de estoque, verba ou Google abre a aba dela no Tráfego;
     nesses cartões a janela abre no "⋯". A janela de uma demanda de offboarding leva ao
     passo a passo de saída do cliente (plSaida, em planejar.js): os passos do cliente ficam só lá.
   - Filtros: equipe (só a direção: Tráfego pago, Criativo e Direção), responsável (quem coordena) e ordem (data ou urgência). No celular ficam num botão.
   - Modo eu (todos têm): só o que tem a pessoa como responsável, de qualquer equipe. Fica ligado até ela desligar.
   - Início: uma linha com o que vence hoje e o que atrasou da própria pessoa; clicar abre aqui no Modo eu. Sem nada, não aparece.
   - Responsável: a direção escolhe qualquer pessoa; se for de outra equipe, o filtro passa para "Todas as equipes".
   - Selecionar: marca várias (só as abertas em que a pessoa pode mexer) para concluir ou passar para alguém de uma vez.
   - Concluiu ou passou: aparece "Desfazer" por 10 segundos. Depois disso, "Reabrir" no cartão concluído volta à situação de antes.
   - O banco guarda 5 situações: "com_cliente" fica em Em andamento e "nao_se_aplica" em Concluído, as duas com um selo.
   - Criativo junta social (com design) e audiovisual só na tela: no banco continuam separados, cada um com quem coordena.
     Ao criar em Criativo ou em Todas as equipes, a equipe sai da pessoa responsável. Direção só existe para quem é da direção (reuniao_direcao no banco).
   Quem vê: a direção escolhe a equipe; quem coordena vê a equipe dele; os demais, só as próprias (o banco confere).
   Mesma tabela do tráfego (trafego_demandas), com o campo "equipe". Quem é de cada equipe: função demandas_equipe. */

const DM={lista:null,pessoas:[],eu:null,equipe:null,em:0,depois:false,col:"a_fazer",resp:"",ordem:null,filtros:false,soltou:0,sel:null,meu:null};
const DM_GR={trafego:["Tráfego pago",["trafego"]],criativo:["Criativo",["social","audiovisual"]],direcao:["Direção",["direcao","todas"]],tudo:["Todas as equipes",["trafego","social","audiovisual","direcao","todas"]]};   // grupo da tela → equipes no banco
const dmEqs=eq=>DM_GR[eq]?DM_GR[eq][1]:[eq];   // aceita o grupo ou uma equipe só
const dmGrupo=eq=>DM_GR[eq]?eq:Object.keys(DM_GR).find(k=>DM_GR[k][1].includes(eq));
const dmGente=eq=>DM.pessoas.filter(p=>dmEqs(eq).includes(p.equipe));
const dmOpc=(gente,at)=>{const o=p=>`<option value="${esc(p.email)}" ${p.email===at?"selected":""}>${esc(p.nome)}</option>`,gs=["trafego","criativo","direcao"].map(k=>[DM_GR[k][0],gente.filter(p=>dmGrupo(p.equipe)===k)]).filter(g=>g[1].length);
  return gs.length>1?gs.map(g=>`<optgroup label="${g[0]}">${g[1].map(o).join("")}</optgroup>`).join(""):gente.map(o).join("")};
const DM_COL=[["a_fazer","Pendente",["a_fazer"]],["fazendo","Em andamento",["fazendo","com_cliente"]],["feito","Concluído",["feito","nao_se_aplica"]]];
const DM_SELO={com_cliente:"Esperando o cliente",nao_se_aplica:"Não se aplica"};
// cores e ícones iguais aos do ClickUp, que a equipe já conhece: tracejado = não começou, bolinha = em andamento, ✓ = terminou
const DM_COR={a_fazer:"#8f7063",fazendo:"#5f55ee",com_cliente:"#c4621f",feito:"#22855a",nao_se_aplica:"#737b89"};
const DM_DES={a_fazer:'<circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2.6 2.27"/>',
  fazendo:'<circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="8" cy="8" r="4" fill="currentColor"/>',
  feito:'<path fill="currentColor" fill-rule="evenodd" d="M8 .8a7.2 7.2 0 1 0 0 14.4A7.2 7.2 0 0 0 8 .8Zm3.9 5.3-4.6 4.7a.9.9 0 0 1-1.3 0L4.1 8.9a.9.9 0 0 1 1.3-1.3l1.3 1.3 3.9-4a.9.9 0 0 1 1.3 1.2Z"/>'};
const dmIco=s=>`<svg class="dm-i" viewBox="0 0 16 16" aria-hidden="true" style="--c:${DM_COR[s]}">${DM_DES[dmCol(s)[0]]}</svg>`;
const DM_BAN='<svg class="dm-i" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M3 1.5a.8.8 0 0 1 1.6 0V2h7.9c.6 0 1 .7.6 1.2L11.2 6l1.9 2.8c.4.5 0 1.2-.6 1.2H4.6v4.5a.8.8 0 0 1-1.6 0Z"/></svg>';
const DM_CAL='<svg class="dm-i" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" d="M5 1.5v2.6M11 1.5v2.6M2.2 6.6h11.6M3.7 2.9h8.6c.8 0 1.5.7 1.5 1.5v7.9c0 .8-.7 1.5-1.5 1.5H3.7c-.8 0-1.5-.7-1.5-1.5V4.4c0-.8.7-1.5 1.5-1.5Z"/></svg>';
const DM_URG={urgente:0,alta:1,normal:2,baixa:3};
const dmCol=s=>DM_COL.find(c=>c[2].includes(s))||DM_COL[0];
const dmDono=()=>can("acessos")||!!(DM.eu&&DM.eu.equipe==="todas");   // administrador ou quem vê todas as equipes
const dmLidera=eq=>dmDono()||!!(DM.eu&&DM.eu.coordena&&DM.eu.equipe===eq)||eq==="trafego"&&can("trafego_lider");
const dmMinha=d=>{const eu=tdEu();return d.responsavel===eu||d.criado_por===eu||(d.envolvidos||[]).includes(eu)};
const dmPode=d=>dmLidera(d.equipe||"trafego")||dmMinha(d)||(d.equipe||"trafego")==="trafego"&&!d.responsavel&&can("trafego");
const dmNome=e=>{if(!e)return"Sem responsável";const p=DM.pessoas.find(x=>x.email===e);return p?p.nome:tdNomePessoa(e)};
const dmCurto=e=>e?dmNome(e).split(" ")[0]:"Sem responsável";
const dmErro=e=>toast("Não foi possível salvar: "+((e&&e.message)||e),6000);

async function dmPessoas(){
  if(DM.pessoas.length)return;
  const{data,error}=await store.sb.rpc("demandas_equipe");if(error)throw error;
  DM.pessoas=data||[];const eu=tdEu();DM.eu=DM.pessoas.find(p=>p.email===eu)||null;
}
async function dmCarregar(){
  const desde=new Date(Date.now()-7*864e5).toISOString();
  const[a]=await Promise.all([store.sb.from("trafego_demandas").select("*").or(`status.in.(a_fazer,fazendo,com_cliente),concluida_em.gte.${desde},and(status.eq.nao_se_aplica,atualizado_em.gte.${desde})`)
    .order("prazo",{ascending:true,nullsFirst:false}).limit(2000),dmPessoas()]);
  if(a.error)throw a.error;
  // cliente pausado ou encerrado sai da operação (menos o que é para desligar o cliente), como no Tráfego
  DM.lista=(a.data||[]).filter(d=>d.processo==="offboarding"||!(typeof trInativoId==="function"&&trInativoId(d.client_id)));DM.em=Date.now();
}
// se = só grava se a demanda ainda estiver assim (para o Desfazer não passar por cima da mudança de outra pessoa)
async function dmSalvar(d,patch,se){
  // quem passa adiante uma demanda que recebeu continua envolvido: sem isso o banco recusa, porque a pessoa deixaria de ver
  const eu=tdEu(),eq=d.equipe||"trafego",env=d.envolvidos||[];
  if("responsavel"in patch&&!patch.envolvidos&&patch.responsavel!==eu&&d.criado_por!==eu&&!env.includes(eu)&&!dmLidera(eq)&&!(eq==="trafego"&&trVe()))patch={...patch,envolvidos:[...env,eu]};
  let c=store.sb.from("trafego_demandas").update(patch).eq("id",d.id);for(const k in se||{})c=c.eq(k,se[k]);
  const{data,error}=await c.select().maybeSingle();
  if(error)throw error;if(!data)throw new Error(se?"outra pessoa já mudou esta demanda.":"seu login não pode mudar esta demanda.");
  dmTroca(data);return data;
}
// a mesma demanda pode estar nesta tela e nas telas do Tráfego
function dmTroca(n){for(const l of[DM.lista,TD.lista]){const i=(l||[]).findIndex(x=>x.id===n.id);if(i>=0)l[i]=n}}

/* ---------- a tela ---------- */
async function renderDemandas(){
  flushTimers();S.view="demandas";S.fichaId=null;renderTop();$("#layer").innerHTML="";dmEstilo();TD.foco=null;DM.sel=null;
  const m=$("#main");
  if(DM.lista)dmPinta();else m.innerHTML=`<div class="loading">Carregando…</div>`;
  if(!store.sb){m.innerHTML=`<div class="empty"><strong>Demandas</strong>Esta tela precisa do banco de dados ligado.</div>`;return}
  if(DM.lista&&Date.now()-DM.em<5e3)return;
  try{await dmCarregar()}catch(e){console.error(e);if(S.view==="demandas"&&!DM.lista)m.innerHTML=`<div class="empty"><strong>Não foi possível carregar as demandas</strong>${esc(e.message||"")}</div>`;return}
  if(S.view==="demandas"&&!document.querySelector(".dm-voa"))dmPinta();
}
function dmEquipeAtual(){
  if(!dmDono())return DM.eu?DM.eu.equipe:can("trafego")||can("trafego_lider")?"trafego":null;
  if(!DM.equipe){try{DM.equipe=localStorage.getItem("dm-equipe")}catch(e){}}
  const g=DM.equipe&&dmGrupo(DM.equipe);return g||"tudo";
}
function dmPinta(){
  if(DM.meu==null){try{DM.meu=localStorage.getItem("dm-meu")==="1"}catch(e){DM.meu=false}}
  const m=$("#main"),meu=DM.meu,eu=tdEu(),eq=meu&&dmDono()?"tudo":dmEquipeAtual(),hoje=tdHoje();if(!m||S.view!=="demandas")return;
  if(!eq){m.innerHTML=`<div class="empty"><strong>Seu login ainda não está em uma equipe</strong>Peça para o administrador escolher a sua.</div>`;return}
  const lid=dmLidera(eq),gente=dmGente(dmDono()?"tudo":eq);
  if(DM.ordem==null){try{DM.ordem=localStorage.getItem("dm-ordem")||"data"}catch(e){DM.ordem="data"}}
  if(!lid||DM.resp!=="sem"&&!gente.some(p=>p.email===DM.resp))DM.resp="";
  const urg=DM.ordem==="urgencia",todas=DM.lista.filter(d=>meu?d.responsavel===eu:dmEqs(eq).includes(d.equipe||"trafego")&&(lid?!DM.resp||(DM.resp==="sem"?!d.responsavel:d.responsavel===DM.resp):dmMinha(d)));
  const adiante=d=>d.aparece_em&&d.aparece_em>hoje&&tdAberta(d),nAd=todas.filter(adiante).length,ls=todas.filter(d=>DM.depois||!adiante(d));
  const pega=d=>tdAberta(d)&&dmPode(d);if(DM.sel)DM.sel=new Set(ls.filter(d=>DM.sel.has(d.id)&&pega(d)).map(d=>d.id));
  const n={},corpo=c=>{const it=ls.filter(d=>c[2].includes(d.status));
    if(c[0]==="feito")it.sort((a,b)=>String(b.concluida_em||b.atualizado_em).localeCompare(String(a.concluida_em||a.atualizado_em)));
    else it.sort((a,b)=>(urg?DM_URG[a.prioridade]-DM_URG[b.prioridade]:0)||String(a.prazo||"9999").localeCompare(String(b.prazo||"9999")));
    n[c[0]]=it.length;return`<section class="dm-col ${DM.col===c[0]?"vis":""}" data-col="${c[0]}" aria-label="${c[1]}" style="--c:${DM_COR[c[0]]}"><h2><b>${dmIco(c[0])}${c[1]}</b> <span>${it.length}</span></h2>
      <div class="dm-ls">${it.map(d=>dmCartao(d,lid)).join("")||`<p class="dm-vz">${c[0]==="feito"?"Nada concluído nos últimos 7 dias":"Nada aqui"}</p>`}</div>
      ${c[0]==="a_fazer"&&nAd?`<button class="dm-ad" id="dmAd">${DM.depois?"Esconder as programadas":`Ver ${nAd} programada${nAd>1?"s":""} para depois`}</button>`:""}</section>`};
  const op=(v,t,at)=>`<option value="${esc(v)}" ${v===at?"selected":""}>${esc(t)}</option>`,quadro=DM_COL.map(corpo).join("");
  // só dá para passar para quem é da mesma equipe da demanda (social e audiovisual têm coordenação separada)
  const eqSel=DM.sel?[...new Set(ls.filter(d=>DM.sel.has(d.id)).map(d=>d.equipe||"trafego"))]:[],mist=eqSel.length>1,passa=eqSel.length===1?dmGente(eqSel[0]):[];
  const esco=meu?"":[dmDono()&&eq!=="tudo"?DM_GR[eq][0]:"",DM.resp?DM.resp==="sem"?"Sem responsável":dmCurto(DM.resp):""].filter(Boolean).join(" · ");   // só no celular, onde os filtros ficam fechados
  m.innerHTML=`<div class="dm-topo"><h1>${lid?"Demandas":"Minhas demandas"}</h1>
      ${lid&&!dmDono()?`<span class="dm-eq">${DM_GR[dmGrupo(eq)][0]}</span>`:""}
      ${esco?`<span class="dm-eq dm-esc">${esc(esco)}</span>`:""}
      <button class="btn ghost dm-eu" id="dmEu" aria-pressed="${meu}" title="Mostra só o que é minha responsabilidade"><i>${esc((dmCurto(eu)[0]||"").toUpperCase())}</i>Modo eu</button>
      <button class="btn ghost dm-fb" id="dmFb" aria-expanded="${DM.filtros}">Filtros <i>▾</i></button>
      <div class="dm-fl ${DM.filtros?"ab":""}">
        ${dmDono()&&!meu?`<select class="in" id="dmEq" aria-label="Equipe">${["tudo","trafego","criativo","direcao"].map(k=>op(k,DM_GR[k][0],eq)).join("")}</select>`:""}
        ${lid&&!meu?`<select class="in" id="dmRe" aria-label="Responsável">${op("","Todos os responsáveis",DM.resp)}${dmOpc(gente,DM.resp)}${op("sem","Sem responsável",DM.resp)}</select>`:""}
        <select class="in" id="dmOr" aria-label="Ordem">${op("data","Por data",DM.ordem)}${op("urgencia","Por urgência",DM.ordem)}</select></div>
      <button class="btn ghost" id="dmSel" aria-pressed="${!!DM.sel}">${DM.sel?"Cancelar":"Selecionar"}</button>
      <button class="btn primary" id="dmNova">Nova demanda</button></div>
    <div class="dm-sts dm-abas" role="group" aria-label="Coluna">${DM_COL.map(c=>`<button data-ab="${c[0]}" aria-pressed="${DM.col===c[0]}" style="--c:${DM_COR[c[0]]}">${c[1]} <span>${n[c[0]]}</span></button>`).join("")}</div>
    <div class="dm-quadro ${DM.sel?"sel":""}">${quadro}</div>${DM.sel?`<div class="dm-lote"><b>${DM.sel.size} selecionada${DM.sel.size===1?"":"s"}</b><button class="btn ghost" id="dmTd">Todas</button>
      <select class="in" id="dmPa" aria-label="Passar para" ${DM.sel.size&&!mist?"":"disabled"}><option value="">${mist?"Uma equipe por vez":"Passar para…"}</option>${passa.map(p=>op(p.email,p.nome)).join("")}</select>
      <button class="btn primary" id="dmCo" ${DM.sel.size?"":"disabled"}>Concluir</button></div>`:""}<div class="dm-voz" id="dmVoz" aria-live="polite"></div>`;
  const s=$("#dmEq");if(s)s.onchange=()=>{DM.equipe=s.value;DM.depois=false;DM.resp="";try{localStorage.setItem("dm-equipe",s.value)}catch(e){}dmPinta()};
  const re=$("#dmRe");if(re)re.onchange=()=>{DM.resp=re.value;if(dmDono()&&DM.resp&&DM.resp!=="sem"&&!dmGente(eq).some(p=>p.email===DM.resp))DM.equipe="tudo";dmPinta();$("#dmRe").focus()};
  $("#dmEu").onclick=()=>{DM.meu=!meu;try{localStorage.setItem("dm-meu",DM.meu?"1":"0")}catch(e){}dmPinta();$("#dmEu").focus()};
  $("#dmOr").onchange=e=>{DM.ordem=e.target.value;try{localStorage.setItem("dm-ordem",DM.ordem)}catch(x){}dmPinta();$("#dmOr").focus()};
  $("#dmFb").onclick=()=>{DM.filtros=!DM.filtros;dmPinta();$("#dmFb").focus()};
  $("#dmSel").onclick=()=>{DM.sel=DM.sel?null:new Set();dmPinta();$("#dmSel").focus()};
  if(DM.sel){
    // "Todas" = o que está à vista (no celular, a coluna aberta); de novo, limpa
    const vis=ls.filter(d=>pega(d)&&(innerWidth>760||dmCol(d.status)[0]===DM.col)),tem=vis.length>0&&vis.every(d=>DM.sel.has(d.id)),td=$("#dmTd");
    td.disabled=!vis.length;if(tem)td.textContent="Limpar";td.onclick=()=>{vis.forEach(d=>tem?DM.sel.delete(d.id):DM.sel.add(d.id));dmPinta();$("#dmTd").focus()};
    const os=()=>DM.lista.filter(d=>DM.sel.has(d.id));
    $("#dmCo").onclick=()=>dmLote(os(),{status:"feito"});$("#dmPa").onchange=e=>{if(e.target.value)dmLote(os(),{responsavel:e.target.value})};
  }
  $("#dmNova").onclick=()=>dmJanela(null,{equipe:eq,resp:DM.resp});
  m.querySelectorAll("[data-ab]").forEach(b=>b.onclick=()=>{DM.col=b.dataset.ab;dmPinta()});   // só no celular: uma coluna por vez
  const ad=$("#dmAd");if(ad)ad.onclick=()=>{DM.depois=!DM.depois;dmPinta()};
  m.querySelectorAll("[data-dm]").forEach(el=>{const d=DM.lista.find(x=>x.id===el.dataset.dm);
    if(DM.sel){const t=el.querySelector(".dm-t");if(!pega(d)){el.classList.add("nao");t.disabled=true;return}
      const m=DM.sel.has(d.id);el.classList.toggle("marc",m);t.setAttribute("role","checkbox");t.setAttribute("aria-checked",String(m));
      t.onclick=()=>{m?DM.sel.delete(d.id):DM.sel.add(d.id);dmPinta();$(`[data-dm="${CSS.escape(d.id)}"] .dm-t`)?.focus({preventScroll:true})};return}
    const rb=el.querySelector(".dm-re");if(rb)rb.onclick=()=>{rb.disabled=true;dmReabre(d)};
    el.querySelector(".dm-t").onclick=()=>{if(Date.now()-DM.soltou<400)return;const v=dmDestino(d);v?v.go():dmJanela(d)};
    const mais=el.querySelector(".dm-mais");if(mais)mais.onclick=()=>{if(Date.now()-DM.soltou>400)dmJanela(d)};
    if(dmPode(d))dmArrasta(el,d)});
}
// para onde o clique leva: rotina com aba própria no Tráfego, ou nada (abre a janela)
function dmDestino(d){
  const k=trVe()&&tdDestino(d);return k?{t:`Abre a aba ${k[1]} do Tráfego`,go:()=>{TD.foco={aba:k[0],d};TR.so=null;window.scrollTo(0,0);renderTrafego(k[0])}}:null;
}
// "hj" vence hoje, "atr" atrasada; esperando o cliente não conta como atraso
const dmVence=(d,hoje)=>d.prazo&&tdAberta(d)&&d.status!=="com_cliente"&&d.prazo<=hoje?d.prazo<hoje?"atr":"hj":"";
function dmCartao(d,lid){
  const hoje=tdHoje(),p=tdPassos(d),cli=tdNomeCli(d.client_id),ab=tdAberta(d),ir=dmDestino(d);
  const res=String((DM_SELO[d.status]&&d.motivo)||d.descricao||"").replace(/\s+/g," ").trim();
  const q=dmVence(d,hoje);
  const pz=!d.prazo?"":q==="atr"?`Atrasada, ${trDiaMes(d.prazo)}`:d.prazo===hoje?"Hoje":trDiaMes(d.prazo);
  return`<article class="dm-c ${dmPode(d)?"mv":""}" data-dm="${esc(d.id)}">
    <button class="dm-t" ${ir?`title="${ir.t}"`:""}>${dmIco(d.status)}<span>${esc(d.titulo)}</span></button>
    ${cli?`<div class="dm-cl">${esc(cli)}</div>`:""}
    ${ab&&d.prioridade==="urgente"?`<span class="dm-selo urg">${DM_BAN}Urgente</span>`:""}${DM_SELO[d.status]?` <span class="dm-selo" style="--c:${DM_COR[d.status]}">${DM_SELO[d.status]}</span>`:""}
    ${res?`<p class="dm-rs">${esc(res.slice(0,180))}</p>`:""}
    <div class="dm-pe"><span>${esc(lid||!d.responsavel?dmCurto(d.responsavel):"")}${p.t?`${lid||!d.responsavel?" · ":""}${p.f} de ${p.t}`:""}</span>${pz?`<b class="${q}">${DM_CAL}${pz}</b>`:""}${!ab&&dmPode(d)?`<button class="dm-re" aria-label="Reabrir ${esc(d.titulo)}">Reabrir</button>`:""}</div>
    ${ir?`<button class="dm-mais" aria-label="Detalhes de ${esc(d.titulo)}" title="Detalhes">⋯</button>`:""}</article>`;
}

/* ---------- a linha do dia no Início (entra pelo fim do desenho do Início; o inicio.js não muda) ---------- */
async function dmInicio(){
  const hero=$("#main .hx-hero>div");if(!hero||!store.sb)return;
  const pinta=()=>{if(S.view!=="inicio"||!hero.isConnected)return;hero.querySelector(".dm-dia")?.remove();
    const hoje=tdHoje(),eu=tdEu(),ls=(DM.lista||[]).filter(d=>d.responsavel===eu&&!(d.aparece_em&&d.aparece_em>hoje)&&dmVence(d,hoje)),a=ls.filter(d=>dmVence(d,hoje)==="atr").length,h=ls.length-a;if(!ls.length)return;
    const b=document.createElement("button");b.type="button";b.className="dm-dia";
    b.innerHTML=`${DM_CAL}<span>${[h?`${h} demanda${h>1?"s":""} para hoje`:"",a?`<b>${a} ${h?"":`demanda${a>1?"s":""} `}atrasada${a>1?"s":""}</b>`:""].filter(Boolean).join(" e ")}</span>`;
    b.onclick=()=>{DM.meu=true;try{localStorage.setItem("dm-meu","1")}catch(e){}DM.col=ls.some(d=>d.status==="a_fazer")?"a_fazer":"fazendo";window.scrollTo(0,0);renderDemandas()};hero.append(b)};
  dmEstilo();if(DM.lista)pinta();
  if(Date.now()-DM.em>6e4)try{await dmCarregar();pinta()}catch(e){console.warn("demandas do dia:",e)}
}
document.addEventListener("DOMContentLoaded",()=>{if(typeof iniAnima!=="function")return;const base=iniAnima;iniAnima=function(...a){const r=base.apply(this,a);if(S.view==="inicio")dmInicio();return r}});

/* ---------- mudar a situação (arrastando): muda na hora; se não salvar, o cartão volta ---------- */
async function dmMover(d,st){
  const de=d.status;if(dmCol(de)[0]===st)return;
  const t=tdPassos(d);if(st==="feito"&&t.f<t.t&&!await dmPergunta(`Faltam ${t.t-t.f} de ${t.t} itens`,"Concluir mesmo assim?","Concluir"))return;
  const antes={status:de,motivo:d.motivo??null};d.status=st;dmPinta();
  try{await dmSalvar(d,{status:st});dmPinta();if(st==="feito")dmDesfazer("Concluída.",[{id:d.id,antes,depois:{status:st}}]);const v=$("#dmVoz");if(v)v.textContent=`${d.titulo}: ${dmCol(st)[1]}`}
  catch(e){d.status=de;dmPinta();toast(`Não foi possível salvar. "${d.titulo}" voltou para ${dmCol(de)[1]}.`,6000);console.error(e)}
}
/* ---------- várias de uma vez, desfazer e reabrir ---------- */
async function dmLote(ds,patch){
  const fim=patch.status==="feito",ls=fim?ds:ds.filter(d=>d.responsavel!==patch.responsavel);
  if(!ls.length){toast(`Já ${ds.length>1?"estavam":"estava"} com ${dmCurto(patch.responsavel)}.`);dmPinta();return}
  const inc=fim?ls.filter(d=>{const t=tdPassos(d);return t.f<t.t}).length:0;
  if(inc&&!await dmPergunta(inc===1?"1 demanda tem itens em aberto":`${inc} demandas têm itens em aberto`,"Concluir mesmo assim?","Concluir"))return;
  const bar=$(".dm-lote");if(bar){bar.querySelectorAll("button,select").forEach(b=>b.disabled=true);bar.firstElementChild.textContent="Salvando…"}
  const sb=$("#dmSel");if(sb)sb.disabled=true;$(".dm-quadro")?.setAttribute("inert","");
  const ok=[],nao=[],fila=[...ls];
  await Promise.all(Array.from({length:5},async()=>{for(let d;d=fila.shift();){
    const antes=fim?{status:d.status,motivo:d.motivo??null}:{responsavel:d.responsavel??null,envolvidos:d.envolvidos||[]};
    try{await dmSalvar(d,patch);ok.push({id:d.id,antes,depois:patch})}catch(e){console.error(e);nao.push(d)}}}));
  DM.sel=nao.length?new Set(nao.map(d=>d.id)):null;dmRedesenha();   // as que falharam continuam marcadas, para tentar de novo
  const n=ok.length,pl=n===1?"":"s";if(n)dmDesfazer(fim?`${n} concluída${pl}.`:`${n} passada${pl} para ${dmCurto(patch.responsavel)}${ds.length>ls.length?` (${ds.length-ls.length} já ${ds.length-ls.length===1?"estava":"estavam"})`:""}.`,ok);
  if(nao.length)dmNaoMudou(n,nao);
}
function dmNaoMudou(n,nao){const w=modal(`<h2 style="margin-bottom:6px">${nao.length===1?"1 não mudou":nao.length+" não mudaram"}</h2><p style="margin:0">${n?`${n===1?"1 mudou":n+" mudaram"}. `:""}Estas continuam como estavam:</p>
  <ul class="dm-nm">${nao.map(d=>`<li>${esc(d.titulo)}${tdNomeCli(d.client_id)?` <span>${esc(tdNomeCli(d.client_id))}</span>`:""}</li>`).join("")}</ul><div class="foot"><button class="btn primary">Entendi</button></div>`);
  w.onclick=e=>{if(e.target===w)w.remove()};const b=w.querySelector(".foot .btn");b.onclick=()=>w.remove();b.focus()}
const dmRedesenha=()=>{if(S.view==="demandas")dmPinta();else tdPinta()};
// ops = [{id, antes, depois}]: volta cada uma para o "antes", se ainda estiver como ficou
function dmDesfazer(txt,ops){
  document.querySelector(".dm-dz")?.remove();dmEstilo();
  const t=document.createElement("div");t.className="toast dm-dz";t.setAttribute("role","status");t.innerHTML=`<span>${esc(txt)}</span><button>Desfazer</button>`;document.body.append(t);
  const some=setTimeout(()=>t.remove(),10e3);
  t.lastElementChild.onclick=async()=>{clearTimeout(some);t.lastElementChild.disabled=true;const nao=[];
    for(const o of ops){const d=[...(DM.lista||[]),...(TD.lista||[])].find(x=>x.id===o.id)||{id:o.id};
      try{await dmSalvar(d,o.antes,o.depois.status?{status:o.depois.status}:{responsavel:o.depois.responsavel})}catch(e){console.error(e);nao.push(d)}}
    t.remove();dmRedesenha();if(nao.length)dmNaoMudou(ops.length-nao.length,nao);else toast("Desfeito.")};
}
// volta para a situação de antes de concluir, que está no histórico
async function dmReabre(d){
  try{const{data,error}=await store.sb.from("trafego_demandas_hist").select("*").eq("demanda_id",d.id).order("em",{ascending:false}).limit(50);if(error)throw error;
    const h=(data||[]).find(r=>r.campo==="status"&&dmCol(r.para)[0]==="feito"&&dmCol(r.de)[0]!=="feito");
    const p={status:h&&h.de||"a_fazer"};
    if(d.status==="nao_se_aplica"){p.motivo=null;if(p.status==="com_cliente")p.status="fazendo"}   // o motivo guardado era o de não se aplicar
    await dmSalvar(d,p,{status:d.status});toast(`Reaberta em ${dmCol(p.status)[1]}.`)}
  catch(e){dmErro(e)}
  dmRedesenha();
}
/* Mouse: começa depois de 6 px. Toque: segurar 300 ms (antes disso o dedo rola a tela). Esc ou soltar fora cancela. */
function dmArrasta(el,d){
  let ini=null,ghost=null,barra=null,alvo=null,timer=0,rola=0,y=0,sobe=0;
  const zona=(cx,cy)=>{const z=document.elementFromPoint(cx,cy)?.closest(barra?".dm-solta [data-col]":".dm-col");return z||null};
  const comeca=()=>{
    const r=el.getBoundingClientRect();ghost=el.cloneNode(true);ghost.className="dm-c dm-voa";ghost.removeAttribute("data-dm");
    ghost.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px`;document.body.append(ghost);
    sobe=ini.toque?ini.y-r.bottom-26:0;   // no toque o cartão vai acima do dedo, para não tampar o destino
    if(sobe)ghost.style.transform=`translateY(${sobe}px) rotate(1.5deg)`;
    el.classList.add("indo");document.documentElement.classList.add("dm-arr");
    if(ini.toque||innerWidth<=760){barra=document.createElement("div");barra.className="dm-solta";const c0=dmCol(d.status)[0];
      barra.innerHTML=DM_COL.map(c=>`<div data-col="${c[0]}" class="${c[0]===c0?"aqui":""}" style="--c:${DM_COR[c[0]]}"><span>${dmIco(c[0])}${c[1]}</span></div>`).join("");document.body.append(barra);
      if(navigator.vibrate)try{navigator.vibrate(12)}catch(e){}}
    // perto da borda a tela rola sozinha (só com o mouse: no toque o destino já está embaixo)
    if(!barra)rola=setInterval(()=>{if(y<90)scrollBy(0,-14);else if(y>innerHeight-60)scrollBy(0,14)},16);
  };
  const anda=e=>{if(!ini||e.pointerId!==ini.id)return;const dx=e.clientX-ini.x,dy=e.clientY-ini.y;y=e.clientY;
    if(!ghost){if(ini.toque){if(Math.hypot(dx,dy)>9)fim();return}if(Math.hypot(dx,dy)<6)return;comeca()}
    e.preventDefault();ghost.style.transform=`translate(${dx}px,${dy+sobe}px) rotate(1.5deg)`;
    const z=zona(e.clientX,e.clientY);if(z!==alvo){alvo?.classList.remove("sobre");alvo=z;alvo?.classList.add("sobre")}};
  const solta=e=>{if(!ini||e.pointerId!==ini.id)return;const foi=!!ghost,c=alvo&&alvo.dataset.col;if(foi)DM.soltou=Date.now();fim();if(foi&&c)dmMover(d,c)};
  const cancela=e=>{if(ini&&(!e||e.pointerId===ini.id)){if(ghost)DM.soltou=Date.now();fim()}};
  const tecla=e=>{if(e.key==="Escape"&&ghost){e.stopPropagation();cancela()}};
  const trava=e=>{if(ghost)e.preventDefault()};   // depois de segurar, o dedo leva o cartão em vez de rolar a tela
  function fim(){clearTimeout(timer);clearInterval(rola);ghost?.remove();barra?.remove();alvo?.classList.remove("sobre");el.classList.remove("indo");document.documentElement.classList.remove("dm-arr");
    ini=ghost=barra=alvo=null;removeEventListener("pointermove",anda);removeEventListener("pointerup",solta);removeEventListener("pointercancel",cancela);removeEventListener("keydown",tecla,true)}
  el.addEventListener("pointerdown",e=>{if(e.button||ini||e.target.closest(".dm-mais,.dm-re"))return;
    ini={id:e.pointerId,x:e.clientX,y:e.clientY,toque:e.pointerType!=="mouse"};
    addEventListener("pointermove",anda,{passive:false});addEventListener("pointerup",solta);addEventListener("pointercancel",cancela);addEventListener("keydown",tecla,true);
    if(ini.toque)timer=setTimeout(()=>{if(ini)comeca()},300)});
  el.addEventListener("touchmove",trava,{passive:false});
  el.addEventListener("contextmenu",e=>{if(ini&&ini.toque||ghost)e.preventDefault()});
  el.addEventListener("dragstart",e=>e.preventDefault());
}

function dmPergunta(tit,txt,sim){return new Promise(ok=>{
  const w=modal(`<h2 style="margin-bottom:6px">${esc(tit)}</h2><p style="margin:0">${esc(txt)}</p><div class="foot"><button class="btn ghost" data-n>Voltar</button><button class="btn primary" data-s>${esc(sim)}</button></div>`);
  w.style.zIndex=30;const f=v=>{removeEventListener("keydown",k,true);w.remove();ok(v)},k=e=>{if(e.key==="Escape"){e.stopPropagation();f(false)}};addEventListener("keydown",k,true);
  w.onclick=e=>{if(e.target===w)f(false)};w.querySelector("[data-n]").onclick=()=>f(false);const s=w.querySelector("[data-s]");s.onclick=()=>f(true);s.focus()})}

/* ---------- a janela: a mesma para abrir e para criar ----------
   o.equipe, o.cliente e o.lembrete servem para criar; o.depois redesenha a tela de quem chamou. */
async function dmJanela(d,o={}){
  dmEstilo();try{await dmPessoas()}catch(e){console.error(e)}
  const novo=!d,eq=novo?o.equipe||"trafego":d.equipe||"trafego",pode=novo||dmPode(d),x=d||{},tr=eq==="trafego",dis=pode?"":"disabled",eu=tdEu();
  const gente=dmGente(eq),cria=novo&&(eq==="criativo"||eq==="tudo"),fora=x.responsavel&&!gente.some(p=>p.email===x.responsavel);
  const resp=novo?gente.some(p=>p.email===o.resp)?o.resp:gente.some(p=>p.email===eu)?eu:"":x.responsavel||"";
  const clis=S.clients.filter(c=>["ativo","onboarding","pausado"].includes(c.status)).sort((a,b)=>a.name.localeCompare(b.name));
  const local=v=>{if(!v)return"";const t=new Date(v);t.setMinutes(t.getMinutes()-t.getTimezoneOffset());return t.toISOString().slice(0,16)};
  const am9=()=>{const t=new Date(Date.now()+864e5);t.setHours(9,0,0,0);return local(t)};
  const lemb0=novo?o.lembrete?am9():"":local(x.lembrar_em);
  const cx=S.clients.find(c=>c.id===x.client_id),saida=x.processo==="offboarding"&&cx&&["aviso","encerrado"].includes(cx.status)&&typeof plSaida==="function"&&(can("clientes")||coord());
  let passos=(x.passos||[]).map(p=>({...p})),st=x.status||"a_fazer";
  const w=modal(`<div class="dm-j">
    ${novo?`<h2>${o.lembrete?"Novo lembrete":"Nova demanda"}${dmDono()&&eq!=="tudo"?` <span class="dm-eq">${DM_GR[dmGrupo(eq)][0]}</span>`:""}</h2><label class="field"><span>O que precisa ser feito</span><input class="in" id="djT" maxlength="160"></label>
      <label class="field"><span>Cliente</span><select class="in" id="djC"><option value="">Nenhum (interno)</option>${clis.map(c=>`<option value="${esc(c.id)}" ${o.cliente===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select></label>`
      :`<h2>${esc(x.titulo)}</h2>${tdNomeCli(x.client_id)?`<p class="dm-sub">${canClients()?`<a href="#" id="djCli">${esc(tdNomeCli(x.client_id))}</a>`:esc(tdNomeCli(x.client_id))}${saida?` · <a href="#" id="djSa">Passo a passo de saída</a>`:""}</p>`:""}
      <div class="dm-sts" role="group" aria-label="Situação">${DM_COL.map(c=>`<button data-st="${c[0]}" style="--c:${DM_COR[c[0]]}" ${dis}>${dmIco(c[0])}${c[1]}</button>`).join("")}</div>
      <label class="dm-ck" id="djEB"><input type="checkbox" id="djE" ${dis}><span></span></label>
      <label class="field" id="djMB"><span></span><input class="in" id="djM" value="${esc(x.motivo||"")}" ${dis}></label>`}
    <div class="dm-2">
      <label class="field"><span>Responsável</span><select class="in" id="djR" ${dis}><option value="">${cria?"Escolha…":"Sem responsável"}</option>${dmOpc(gente,resp)}${fora?`<option value="${esc(x.responsavel)}" selected>${esc(dmNome(x.responsavel))}</option>`:""}</select></label>
      <label class="field"><span>Prazo</span><input class="in" type="date" id="djP" value="${esc(novo?tdHoje():x.prazo||"")}" ${dis}></label></div>
    <label class="field"><span>Descrição</span><textarea class="in" id="djD" rows="3" ${dis}>${esc(x.descricao||"")}</textarea></label>
    <div id="djI"></div>
    <details class="dm-op" ${o.lembrete?"open":""}><summary>Mais opções</summary>
      ${novo?`<label class="field"><span>Itens (um por linha)</span><textarea class="in" id="djIt" rows="2"></textarea></label>`:pode?`<div class="dm-add"><input class="in" id="djNI" placeholder="Novo item" aria-label="Novo item"><button class="btn small ghost" id="djAI">Adicionar</button></div>`:""}
      <div class="dm-2"><label class="field"><span>Prioridade</span><select class="in" id="djPr" ${dis}>${Object.keys(TD_PRI).map(k=>`<option value="${k}" ${(x.prioridade||"normal")===k?"selected":""}>${TD_PRI[k]}</option>`).join("")}</select></label>
        ${tr?`<label class="field"><span>Categoria</span><select class="in" id="djCa" ${dis}>${TD_CAT.map(k=>`<option ${(x.categoria||"Meta Ads")===k?"selected":""}>${esc(k)}</option>`).join("")}</select></label>`:""}
        <label class="field"><span>Me lembrar em</span><input class="in" type="datetime-local" id="djL" value="${lemb0}" ${dis}></label></div>
      <div class="dm-h" id="djH"></div>
      ${!novo&&dmLidera(eq)?`<button class="btn small danger" id="djX">Apagar</button>`:""}</details>
    <div class="foot"><button class="btn ghost" id="djF">${pode?"Cancelar":"Fechar"}</button>${pode?`<button class="btn primary" id="djOk">${novo?"Criar":"Salvar"}</button>`:""}</div></div>`);
  const q=i=>w.querySelector("#"+i),v=i=>{const e=q(i);return e?e.value.trim():""};
  const foto=()=>["djT","djC","djM","djR","djP","djD","djIt","djPr","djCa","djL"].map(v).join("¦")+st;let f0="";
  const volta=()=>{removeEventListener("keydown",esc_,true);w.remove();if(o.depois)o.depois();else if(S.view==="demandas")dmPinta();else tdPinta()};
  const sai=async()=>{if(pode&&foto()!==f0&&!await dmPergunta("Sair sem salvar?","O que você mudou aqui será perdido.","Sair"))return;volta()};
  const esc_=e=>{if(e.key==="Escape"&&document.body.contains(w)&&[...document.querySelectorAll(".modal")].pop()===w){e.stopPropagation();sai()}};
  addEventListener("keydown",esc_,true);w.onclick=e=>{if(e.target===w)sai()};q("djF").onclick=sai;
  const cl=q("djCli");if(cl)cl.onclick=async e=>{e.preventDefault();if(foto()!==f0&&!await dmPergunta("Sair sem salvar?","O que você mudou aqui será perdido.","Sair"))return;removeEventListener("keydown",esc_,true);w.remove();openFicha(x.client_id)};
  const sa=q("djSa");if(sa)sa.onclick=e=>{e.preventDefault();plSaida(cx)};   // abre por cima; ao fechar, volta para cá
  // situação: três botões; "esperando o cliente" e "não se aplica" são uma marca dentro da coluna
  const pintaSt=()=>{if(novo)return;const c=dmCol(st)[0],esp=c==="fazendo"?"com_cliente":c==="feito"?"nao_se_aplica":null;
    w.querySelectorAll("[data-st]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.st===c)));
    q("djEB").hidden=!esp;if(esp){q("djEB").lastElementChild.textContent=DM_SELO[esp];q("djE").checked=st===esp}
    q("djMB").hidden=st!==esp||!esp;q("djMB").firstElementChild.textContent=st==="com_cliente"?"O que falta do cliente":"Por que não se aplica"};
  w.querySelectorAll("[data-st]").forEach(b=>b.onclick=()=>{if(dmCol(st)[0]!==b.dataset.st)st=b.dataset.st;pintaSt()});
  if(!novo)q("djE").onchange=()=>{const c=dmCol(st)[0];st=q("djE").checked?c==="fazendo"?"com_cliente":"nao_se_aplica":c;pintaSt();if(q("djE").checked)q("djM").focus()};
  // itens: cada marca salva na hora, com o nome de quem fez
  const pintaI=()=>{const b=q("djI");if(!passos.length){b.innerHTML="";return}
    b.innerHTML=`<div class="dm-ih">Itens <span>${passos.filter(p=>p.feito).length} de ${passos.length}</span></div><ul class="dm-it">${passos.map((p,i)=>`<li><label class="${p.feito?"ok":""}"><input type="checkbox" data-i="${i}" ${p.feito?"checked":""} ${dis}><span>${esc(p.texto)}</span></label></li>`).join("")}</ul>`;
    b.querySelectorAll("[data-i]").forEach(c=>c.onchange=()=>{const n=passos.map(p=>({...p})),p=n[+c.dataset.i];p.feito=c.checked;p.feito_por=c.checked?eu:null;p.feito_em=c.checked?new Date().toISOString():null;salvaI(n,+c.dataset.i)})};
  const salvaI=async(n,foco)=>{const y=b=>w.querySelectorAll("[data-i]").forEach(c=>c.disabled=b);y(true);
    try{const r=await dmSalvar(d,{passos:n});passos=(r.passos||[]).map(p=>({...p}))}catch(e){dmErro(e)}
    pintaI();w.querySelector(`[data-i="${foco}"]`)?.focus({preventScroll:true})};
  const ai=q("djAI");if(ai){const add=async()=>{const t=v("djNI");if(!t)return;ai.disabled=true;await salvaI([...passos,{texto:t,feito:false}],-1);ai.disabled=false;q("djNI").value="";q("djNI").focus()};
    ai.onclick=add;q("djNI").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();add()}}}
  // a descrição cresce com o texto: nada de barra de rolagem dentro da janela
  const cresce=()=>{const t=q("djD"),s=w.querySelector(".sheet"),y=s?s.scrollTop:0;t.style.height="auto";t.style.height=t.scrollHeight+t.offsetHeight-t.clientHeight+"px";if(s)s.scrollTop=y};
  q("djD").addEventListener("input",cresce);let larg=0;new ResizeObserver(e=>{const l=e[0].contentRect.width;if(l!==larg){larg=l;cresce()}}).observe(q("djD").parentElement);
  pintaSt();pintaI();cresce();f0=foto();
  if(novo)setTimeout(()=>q("djT")?.focus(),50);
  const ok=q("djOk");if(ok)ok.onclick=async()=>{
    const lv=v("djL"),lemb=lv?new Date(lv):null,p={responsavel:v("djR")||null,prazo:v("djP")||null,descricao:v("djD")||null,prioridade:v("djPr")};
    if(tr)p.categoria=v("djCa");
    if(novo){
      if(!v("djT")){toast("Escreva o que precisa ser feito.");q("djT").focus();return}
      if(cria&&!p.responsavel){toast("Escolha o responsável.");q("djR").focus();return}
      if(o.lembrete&&!lemb){toast("Escolha o dia e a hora do lembrete.");return}
      const dia=lemb&&lemb.toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
      Object.assign(p,{titulo:v("djT"),client_id:v("djC")||null,equipe:cria?gente.find(g=>g.email===p.responsavel).equipe.replace("todas","direcao"):eq,passos:v("djIt").split("\n").map(s=>s.trim()).filter(Boolean).map(texto=>({texto,feito:false}))});
      if(lemb)p.lembrar_em=lemb.toISOString();
      if(o.lembrete)Object.assign(p,{prazo:dia,aparece_em:dia,prioridade:"urgente"});
      ok.disabled=true;const{data,error}=await store.sb.from("trafego_demandas").insert(p).select().single();
      if(error){ok.disabled=false;dmErro(error);return}
      if(DM.lista)DM.lista.push(data);if(TD.lista&&data.equipe==="trafego")TD.lista.push(data);
      if(lemb&&typeof tlPedePermissao==="function")tlPedePermissao();toast(o.lembrete?"Lembrete criado.":"Demanda criada.");volta();return}
    p.status=st;
    if(DM_SELO[st]){p.motivo=v("djM")||null;if(!p.motivo){toast("Escreva o motivo.");q("djM").focus();return}}
    if(lv!==lemb0)p.lembrar_em=lemb?lemb.toISOString():null;
    const t=passos.filter(i=>!i.feito).length;
    if(st==="feito"&&d.status!=="feito"&&t&&!await dmPergunta(`Faltam ${t} de ${passos.length} itens`,"Concluir mesmo assim?","Concluir"))return;
    for(const k in p)if(p[k]===(d[k]??null))delete p[k];   // só o que mudou: os robôs também gravam aqui
    if(!Object.keys(p).length){volta();return}
    ok.disabled=true;try{const fez=dmCol(st)[0]==="feito"&&tdAberta(d),antes={status:d.status,motivo:d.motivo??null};await dmSalvar(d,p);volta();
      if(fez)dmDesfazer(st==="feito"?"Concluída.":"Marcada como não se aplica.",[{id:d.id,antes,depois:{status:st}}]);else toast("Salvo.")}catch(e){ok.disabled=false;dmErro(e)}};
  const ap=q("djX");if(ap)ap.onclick=async()=>{if(!await dmPergunta("Apagar esta demanda?","Não dá para desfazer. Se ela só não for mais necessária, marque como Não se aplica.","Apagar"))return;
    const{error}=await store.sb.from("trafego_demandas").delete().eq("id",d.id);if(error){dmErro(error);return}
    for(const l of[DM.lista,TD.lista]){const i=(l||[]).findIndex(y=>y.id===d.id);if(i>=0)l.splice(i,1)}toast("Apagada.");volta()};
  if(!novo){const{data:h}=await store.sb.from("trafego_demandas_hist").select("*").eq("demanda_id",d.id).order("em",{ascending:false}).limit(20),b=q("djH");
    const val=(c,y)=>c==="status"?DM_SELO[y]||(y?dmCol(y)[1]:""):c==="responsavel"?dmNome(y):c==="prazo"?y?trDiaMes(y):"sem prazo":c==="prioridade"?TD_PRI[y]||y:y;
    const cr=`<li>Criada ${x.criado_por==="robô"?"pelo robô":"por "+esc(dmNome(x.criado_por))}${x.criado_em?" · "+trHora(x.criado_em):""}</li>`;
    if(b)b.innerHTML=`<b>Histórico</b><ul>${(h||[]).map(r=>`<li>${esc(dmCurto(r.quem))}: ${esc({status:"situação",responsavel:"responsável",prazo:"prazo",prioridade:"prioridade"}[r.campo]||r.campo)} de ${esc(val(r.campo,r.de)||"vazio")} para ${esc(val(r.campo,r.para)||"vazio")} · ${trHora(r.em)}</li>`).join("")}${cr}</ul>`}
}

function dmEstilo(){if($("#dm-style"))return;const st=document.createElement("style");st.id="dm-style";st.textContent=`
  .dm-topo{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:4px 0 20px}.dm-topo h1{margin:0;font-size:26px;letter-spacing:-.02em}
  .dm-topo .in{width:auto;min-width:0;min-height:40px;font-size:13.5px}.dm-fl{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.dm-eu{display:inline-flex;align-items:center;gap:8px;padding-left:8px}.dm-eu i{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--surface2);font-style:normal;font-size:12px;font-weight:700}.dm-eu[aria-pressed=true]{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,transparent)}.dm-eu[aria-pressed=true] i{background:var(--accent);color:var(--accent-ink)}.dm-fb,.dm-esc{display:none}.dm-fb i{font-style:normal;font-size:11px;opacity:.6}.dm-topo #dmSel{margin-left:auto}.dm-eq{color:var(--muted);font-size:15px;font-weight:400;letter-spacing:0}
  .dm-dia{display:inline-flex;align-items:center;gap:8px;min-height:40px;margin-top:12px;padding:6px 14px;border:1px solid var(--line);border-radius:var(--r-ctl,12px);background:var(--bg2);color:var(--text);font:inherit;font-size:14.5px;text-align:left;cursor:pointer}.dm-dia:hover{border-color:var(--accent)}.dm-dia b{color:var(--danger,#d64545);font-weight:600}
  .dm-quadro{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:stretch}
  .dm-i{width:16px;height:16px;flex:none;color:var(--c,currentColor)}
  .dm-col{background:color-mix(in srgb,var(--c) 11%,var(--surface2));border-radius:var(--r,18px);padding:14px 12px;min-height:58vh;outline:2px solid transparent;outline-offset:-2px;transition:outline-color .12s}
  .dm-col.sobre{outline-color:var(--c)}
  .dm-col h2{display:flex;align-items:center;gap:10px;margin:0 2px 12px;font-size:13px}.dm-col h2 span{color:color-mix(in srgb,var(--c) 45%,var(--text));font-size:14px;font-weight:600}
  .dm-col h2 b{display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 7px;border-radius:7px;background:var(--c);color:#fff;font-size:12.5px;font-weight:600;letter-spacing:.03em;text-transform:uppercase}.dm-col h2 .dm-i{color:#fff}
  .dm-ls{display:grid;gap:8px}.dm-vz{margin:4px;color:var(--muted);font-size:13.5px}
  .dm-ad{border:0;background:none;color:var(--muted);font:inherit;font-size:13px;padding:12px 4px 2px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
  .dm-c{position:relative;background:var(--bg2);border:1px solid var(--line);border-radius:var(--r-ctl,12px);padding:12px 14px;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
  .dm-c:hover{border-color:color-mix(in srgb,var(--text) 28%,transparent)}.dm-c.mv{cursor:grab}.dm-c.indo{opacity:.35}
  .dm-t{display:flex;gap:8px;align-items:flex-start;width:100%;border:0;background:none;padding:0;margin:0;color:var(--text);font:inherit;font-size:14.5px;font-weight:600;line-height:1.35;text-align:left;cursor:inherit;overflow-wrap:anywhere}
  .dm-t .dm-i{margin-top:2px}.dm-t::after{content:"";position:absolute;inset:0;border-radius:inherit}.dm-t:focus-visible{outline:none}.dm-t:focus-visible::after{outline:2px solid var(--accent);outline-offset:2px}
  .dm-c:has(.dm-mais) .dm-t{padding-right:26px}
  .dm-cl{color:var(--muted);font-size:13px;margin-top:3px}
  .dm-selo{display:inline-flex;vertical-align:top;align-items:center;gap:5px;margin-top:7px;padding:2px 9px;border-radius:999px;background:color-mix(in srgb,var(--c) 22%,transparent);color:color-mix(in srgb,var(--c) 45%,var(--text));font-size:12px}
  .dm-selo.urg{--c:var(--danger,#d64545);padding:2px 0;margin-right:8px;background:none;color:var(--text)}.dm-selo .dm-i{width:14px;height:14px;color:var(--c)}
  .dm-pe{display:flex;justify-content:space-between;gap:10px;margin-top:9px;font-size:13px;color:var(--muted)}.dm-pe b{display:inline-flex;align-items:center;gap:5px;font-weight:400;white-space:nowrap}.dm-pe .dm-i{width:14px;height:14px;color:inherit}
  .dm-pe b.atr{color:var(--danger,#d64545);font-weight:600}.dm-pe b.hj{color:color-mix(in srgb,var(--warn) 72%,var(--text));font-weight:600}
  .dm-mais{position:absolute;right:4px;top:4px;width:36px;height:36px;border:0;border-radius:var(--r-xs,8px);background:none;color:var(--muted);font-size:18px;line-height:1;cursor:pointer}.dm-mais:hover{background:var(--surface2);color:var(--text)}
  .dm-voa{position:fixed;z-index:40;margin:0;pointer-events:none;box-shadow:var(--shadow);border-color:var(--accent)}
  .dm-arr,.dm-arr *{cursor:grabbing!important}
  .dm-solta{position:fixed;z-index:35;left:0;right:0;bottom:0;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:12px 12px calc(14px + env(safe-area-inset-bottom,0px));background:var(--bg2);border-top:1px solid var(--line);box-shadow:var(--shadow)}
  .dm-solta span{display:grid;justify-items:center;gap:7px}.dm-solta .dm-i{width:20px;height:20px}.dm-solta .sobre .dm-i{color:#fff}
  .dm-solta div{display:grid;place-items:center;min-height:84px;border-radius:var(--r-ctl,12px);border:1.5px dashed var(--c);background:color-mix(in srgb,var(--c) 14%,transparent);font-size:14px;font-weight:600;text-align:center}
  .dm-solta .aqui{opacity:.4}.dm-solta .sobre{background:var(--c);border-color:var(--c);color:#fff;opacity:1}
  .dm-rs{margin:7px 0 0;color:var(--muted);font-size:13px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
  .dm-pe>b{margin-left:auto}.dm-re{position:relative;z-index:1;border:0;background:none;padding:8px 6px;margin:-8px -6px;color:var(--text);font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
  .dm-quadro.sel{padding-bottom:90px}.sel .dm-c{cursor:pointer;padding-right:46px}.sel .dm-mais,.sel .dm-re{display:none}.sel .nao{opacity:.45;cursor:default}
  .sel .dm-c:not(.nao)::after{content:"";position:absolute;right:14px;top:13px;width:20px;height:20px;border-radius:6px;border:1.5px solid color-mix(in srgb,var(--text) 45%,transparent);pointer-events:none;display:grid;place-items:center;font-size:13px;font-weight:700;line-height:1}
  .sel .marc{border-color:var(--accent)}.sel .marc:not(.nao)::after{content:"✓";background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
  .dm-lote{position:fixed;z-index:19;left:50%;bottom:22px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:10px 12px 10px 18px;border-radius:var(--r,18px);background:var(--bg2);border:1px solid var(--line);box-shadow:var(--shadow)}
  .dm-lote b{font-weight:600;font-size:14px;white-space:nowrap;margin-right:8px}.dm-lote .in{width:auto;max-width:210px;min-height:40px;font-size:14px}
  .dm-dz{display:flex;align-items:center;gap:6px;width:max-content}.dm-dz button{border:0;background:none;color:inherit;font:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px;padding:10px 8px;margin:-8px -8px -8px 6px;cursor:pointer}
  .dm-nm{margin:12px 0 0;padding:0;list-style:none;max-height:40vh;overflow:auto}.dm-nm li{padding:8px 0;border-top:1px solid var(--line);font-size:14px}.dm-nm span{color:var(--muted)}
  .dm-voz{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .sheet:has(.dm-j){background:var(--bg2);max-width:720px}.dm-j #djD{resize:none;overflow:hidden;line-height:1.55}
  .dm-j{display:grid;gap:14px}.dm-j [hidden]{display:none!important}.dm-j h2{margin:0;overflow-wrap:anywhere}.dm-j .dm-sub{margin:-8px 0 0;color:var(--muted)}.dm-j .foot{margin-top:4px;position:sticky;bottom:-20px;padding-bottom:12px;margin-bottom:-12px;background:var(--bg2)}.dm-j a{color:inherit;text-underline-offset:3px}
  .dm-2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .dm-sts{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;border-radius:var(--r-ctl,12px);background:var(--surface2)}
  .dm-sts button{display:flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap;border:0;border-radius:var(--r-xs,8px);background:none;color:var(--muted);font:inherit;font-size:14px;min-height:40px;padding:4px;cursor:pointer}
  .dm-sts button[aria-pressed=true]{background:var(--c);color:#fff;font-weight:600}.dm-sts button[aria-pressed=true] .dm-i{color:#fff}
  .dm-abas{display:none}.dm-abas button{font-size:13.5px}.dm-abas button{gap:5px}.dm-abas span{opacity:.75}
  .dm-ck{display:flex;gap:10px;align-items:center;font-size:14px}.dm-ck input,.dm-it input{width:18px;height:18px;flex:none;accent-color:var(--accent)}
  .dm-ih{font-size:14px;font-weight:600;margin-bottom:6px}.dm-ih span{color:var(--muted);font-weight:400;margin-left:4px}
  .dm-it{list-style:none;margin:0;padding:0}.dm-it label{display:flex;gap:10px;padding:8px 0;font-size:14px}.dm-it .ok span{color:var(--muted);text-decoration:line-through}
  .dm-op summary{cursor:pointer;color:var(--muted);font-size:14px;padding:4px 0}.dm-op .field,.dm-op .dm-2,.dm-op .dm-add{margin-top:10px}.dm-op .dm-2 .field{margin:0}
  .dm-add{display:flex;gap:8px}.dm-h{font-size:12.5px;color:var(--muted);margin:14px 0}.dm-h ul{margin:4px 0 0;padding:0;list-style:none;line-height:1.7}.dm-h:empty{display:none}
  @media (max-width:760px){
    .dm-topo{gap:10px;margin:0 0 14px}.dm-topo h1{font-size:23px}.dm-eq{white-space:nowrap;font-size:14px}.dm-esc{display:block;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.dm-topo .in{width:100%;font-size:16px}
    .dm-topo .dm-eu{order:2;margin:0;padding:0 10px 0 6px;gap:6px}.dm-topo .btn{white-space:nowrap}.dm-topo .dm-fb{display:inline-flex;overflow:hidden;padding-inline:10px;order:2;margin:0;flex:1;min-width:0}.dm-topo #dmNova{order:3;margin:0;padding-inline:12px}.dm-topo #dmSel{border:0;background:none;box-shadow:none;padding:8px 0;min-height:0;font-size:14px;text-decoration:underline;text-underline-offset:3px}.dm-topo::after{content:"";order:1;flex:0 0 100%;margin-top:-10px}.dm-fl{display:none;order:4;width:100%}.dm-fl.ab{display:grid}.dm-quadro{grid-template-columns:1fr}.dm-col{display:none;min-height:0;padding:0;background:none}.dm-col.vis{display:block}.dm-col h2{display:none}
    .dm-abas{display:grid;margin-bottom:12px}
    .dm-quadro.sel{padding-bottom:130px}.dm-lote{left:0;right:0;bottom:0;transform:none;border-width:1px 0 0;border-radius:0;display:grid;grid-template-columns:1fr 1fr;padding:12px 16px calc(14px + env(safe-area-inset-bottom,0px))}.dm-lote b{align-self:center}.dm-lote .in{width:100%;max-width:none;min-height:44px;font-size:16px}}
  @media (max-width:420px){.dm-2{grid-template-columns:1fr}.dm-sts{grid-template-columns:1fr 1.25fr 1fr}.dm-sts button{font-size:13px;padding:4px 2px;gap:4px}.dm-sts .dm-i{width:14px;height:14px}}`;document.head.appendChild(st)}
