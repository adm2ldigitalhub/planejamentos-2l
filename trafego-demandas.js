/* =================== TRÁFEGO → DEMANDAS ===================
   Lista simples do que fazer: atrasadas, hoje e próximos dias. O trabalho é feito na aba certa: clicar numa rotina de
   estoque, verba ou Google abre a aba dela, com uma faixa no topo (concluir, passar para outra pessoa, voltar).
   As outras abrem uma janela com os itens de check; o resto dos campos fica em "Mais detalhes".
   Quem mexe: Head/Sênior e administrador em tudo; os demais no que é deles (o banco confere). */

const TD={lista:null,equipe:[],quem:null,vista:"lista",programadas:false,em:0,foco:null};
const TD_ST={a_fazer:"A fazer",fazendo:"Fazendo",com_cliente:"Com o cliente",feito:"Feito",nao_se_aplica:"Não se aplica"};
const TD_PRI={urgente:"Urgente",alta:"Alta",normal:"Normal",baixa:"Baixa"};
const TD_CAT=["Meta Ads","Google Ads","Financeiro / verba","Criativos","Relatórios","Estoque","Google Meu Negócio","Rastreamento","Presença digital","Atendimento ao cliente","Onboarding","Offboarding","Interno 2L","Outros"];
const TD_PROC={ciclo_mes:"Ciclo do mês",semanal:"Rotina da semana",onboarding:"Onboarding",offboarding:"Offboarding"};
const tdHoje=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
const tdSomaDias=(iso,n)=>{const d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)};
const tdEu=()=>(typeof glEmail==="function"&&glEmail())||"";
const tdLider=()=>S.admin||can("trafego_lider");
const tdAberta=d=>d.status!=="feito"&&d.status!=="nao_se_aplica";
const tdNomeCli=id=>(S.clients.find(c=>c.id===id)||{}).name||"";
const tdNomePessoa=e=>{if(!e)return"Sem responsável";const p=TD.equipe.find(x=>x.email===e);return p?p.nome:e.split("@")[0]};
const tdPodeMexer=d=>tdLider()||!d.responsavel||[d.responsavel,d.criado_por].includes(tdEu())||(d.envolvidos||[]).includes(tdEu());
const tdPassos=d=>{const p=d.passos||[];return{t:p.length,f:p.filter(x=>x.feito).length}};

// rotina com aba própria: a demanda só mostra, o trabalho é na aba
const TD_ABA={"Estoque":["estoque","Estoque"],"Financeiro / verba":["financeiro","Verba"],"Google Meu Negócio":["google","Google"]};
const tdDestino=d=>d.processo==="semanal"&&tdAberta(d)?TD_ABA[d.categoria]||null:null;
function tdIr(id){const d=TD.lista.find(x=>x.id===id);if(!d)return;const k=tdDestino(d);if(!k)return tdAbrir(id);
  TD.foco={aba:k[0],d};TR.aba=k[0];TR.so=null;trPinta();window.scrollTo({top:0,behavior:"smooth"})}
// para quem dá para passar: na verba e no estoque, a outra pessoa da função; nas demais, qualquer um da equipe
const tdPares=d=>{const f=trDaFuncao(d.funcao||"");return TD.equipe.filter(p=>p.email!==d.responsavel&&(!f.length||f.includes(p.email)))};
function tdPassarHtml(d){const l=tdPares(d);if(!l.length||!tdPodeMexer(d)||!tdAberta(d))return"";
  return l.length===1?`<button class="btn small ghost" data-passa="${esc(l[0].email)}">Passar para ${esc(l[0].nome.split(" ")[0])}</button>`
    :`<select class="in td-passa" data-passas aria-label="Passar para outra pessoa"><option value="">Passar para…</option>${l.map(p=>`<option value="${esc(p.email)}">${esc(p.nome)}</option>`).join("")}</select>`}
function tdPassarLiga(raiz,d,depois){
  const vai=async(el,para)=>{if(!para)return;el.disabled=true;
    try{await tdSalvar(d.id,{responsavel:para,...(d.funcao==="verba"&&d.responsavel?{envolvidos:[d.responsavel]}:{})});toast(`Passou para ${tdNomePessoa(para)}. A pessoa foi avisada.`);depois()}
    catch(e){el.disabled=false;if(el.tagName==="SELECT")el.value="";toast("Não foi possível passar: "+(e.message||e),6000)}};
  raiz.querySelectorAll("[data-passa]").forEach(b=>b.onclick=()=>vai(b,b.dataset.passa));
  raiz.querySelectorAll("[data-passas]").forEach(x=>x.onchange=()=>vai(x,x.value))}
// lojas da demanda aberta na aba Estoque (null = a aba mostra tudo)
const tdFocoLojas=()=>TD.foco&&TD.foco.aba==="estoque"&&TR.aba==="estoque"?new Set((TD.foco.d.passos||[]).map(p=>p.client_id)):null;
function tdFocoPinta(){const b=$("#tdFoco");if(!b)return;
  if(!TD.foco||TD.foco.aba!==TR.aba){TD.foco=null;b.innerHTML="";return}
  tdEstilo();const d=TD.foco.d,hoje=tdHoje(),est=TD.foco.aba==="estoque";
  let sub=`${esc(tdNomePessoa(d.responsavel))} · ${d.prazo<hoje?`atrasada, era ${trDiaMes(d.prazo)}`:d.prazo===hoje?"para hoje":"até "+trDiaMes(d.prazo)}`,fim=false;
  if(est&&typeof TE!=="undefined"&&TE.d){const ids=tdFocoLojas(),l=(TE.d.lojas||[]).filter(x=>ids.has(x.id)),f=l.filter(x=>x.baixa).length;fim=l.length>0&&f===l.length;sub=`${f} de ${l.length} loja${l.length===1?"":"s"} com baixa · `+sub}
  b.innerHTML=`<div class="td-foco ${fim?"ok":""}"><button class="btn small ghost" id="tdFVolta">← Demandas</button><div><b>${fim?"✓ Pronto: ":""}${esc(d.titulo)}</b><small>${sub}</small></div>
    ${fim?"":tdPassarHtml(d)}${est||!tdPodeMexer(d)?"":`<button class="btn small primary" id="tdFOk">Concluir</button>`}</div>`;
  const volta=()=>{TD.foco=null;TR.aba="demandas";trPinta()};
  $("#tdFVolta").onclick=volta;tdPassarLiga(b,d,volta);
  const ok=$("#tdFOk");if(ok)ok.onclick=async()=>{ok.disabled=true;try{await tdSalvar(d.id,{status:"feito"});toast("Demanda concluída.");volta()}catch(e){ok.disabled=false;toast("Não foi possível: "+(e.message||e),6000)}}}

async function tdCarregar(){
  const desde=new Date(Date.now()-7*864e5).toISOString();
  const[a,b]=await Promise.all([
    store.sb.from("trafego_demandas").select("*").or(`status.in.(a_fazer,fazendo,com_cliente),concluida_em.gte.${desde}`).order("prazo",{ascending:true,nullsFirst:false}).limit(2000),
    TD.equipe.length?Promise.resolve({data:TD.equipe}):store.sb.rpc("trafego_equipe")]);
  if(a.error)throw a.error;if(b.error)throw b.error;
  // demanda de cliente pausado ou encerrado sai da operação (menos as de offboarding, que são para desligar o cliente)
  TD.lista=(a.data||[]).filter(d=>d.processo==="offboarding"||!(typeof trInativoId==="function"&&trInativoId(d.client_id)));TD.equipe=b.data||[];TD.em=Date.now();
  if(TD.quem==null)TD.quem=tdLider()?"todos":"meus";
}
async function tdSalvar(id,patch){
  const{data,error}=await store.sb.from("trafego_demandas").update(patch).eq("id",id).select().maybeSingle();
  if(error)throw error;if(!data)throw new Error("Sem permissão para mudar esta demanda.");
  const i=(TD.lista||[]).findIndex(x=>x.id===id);if(i>=0)TD.lista[i]=data;return data;
}

function tdEstilo(){if($("#td-style"))return;const st=document.createElement("style");st.id="td-style";st.textContent=`
  .td-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
  .td-bar .in{width:auto;min-width:170px}.td-bar .sp{flex:1}
  .td-seg{display:inline-flex;border:1px solid var(--line);border-radius:var(--r-sm,10px);overflow:hidden}
  .td-seg button{border:0;background:var(--surface);color:var(--muted);padding:7px 12px;font:inherit;font-size:13px;cursor:pointer}
  .td-seg button[aria-pressed="true"]{background:var(--text);color:var(--bg)}
  .td-grupo{margin:16px 0 6px;display:flex;align-items:baseline;gap:8px}.td-grupo h3{margin:0;font-size:14px}.td-grupo span{color:var(--muted);font-size:12px}
  .td-grupo.atraso h3{color:#c0392b}
  .td-lista{border:1px solid var(--line);border-radius:var(--r-ctl,12px);background:var(--surface);overflow:hidden}
  .td-it{display:grid;grid-template-columns:32px 1fr auto;gap:10px;align-items:center;padding:10px 12px;border-top:1px solid var(--line);cursor:pointer}
  .td-it:first-child{border-top:0}.td-it:hover{background:var(--surface2)}
  .td-it input{width:18px;height:18px;accent-color:#2e9e5b;cursor:pointer}
  .td-it .tt{min-width:0}.td-it .tt b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .td-it.ok .tt b{text-decoration:line-through;color:var(--muted)}
  .td-it .mt{display:flex;flex-wrap:wrap;gap:6px;margin-top:3px;font-size:12px;color:var(--muted)}
  .td-it .dir{display:flex;gap:8px;align-items:center;font-size:12px;color:var(--muted);white-space:nowrap}
  .td-pz{border-radius:999px;padding:2px 8px;border:1px solid var(--line)}
  .td-pz.atraso{color:#fff;background:#c0392b;border-color:#c0392b}.td-pz.hoje{color:#fff;background:#d98a1e;border-color:#d98a1e}
  .td-pri{width:8px;height:8px;border-radius:50%;display:inline-block;background:var(--line)}
  .td-pri.urgente{background:#c0392b}.td-pri.alta{background:#d98a1e}
  .td-prog{display:inline-block;width:46px;height:5px;border-radius:4px;background:var(--surface2);overflow:hidden;vertical-align:middle;margin-right:4px}.td-prog i{display:block;height:100%;background:#2e9e5b}
  .td-quadro{display:grid;grid-template-columns:repeat(4,minmax(220px,1fr));gap:12px;overflow-x:auto;align-items:start}
  .td-col{background:var(--surface2);border-radius:var(--r-ctl,12px);padding:10px}.td-col h3{font-size:13px;margin:2px 4px 8px;display:flex;justify-content:space-between}
  .td-col .td-it{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-sm,10px);margin-bottom:8px;grid-template-columns:1fr}
  .td-col .td-it input{display:none}
  .td-sts{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 12px}
  .td-sts button{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer}
  .td-sts button[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}
  .td-ps{list-style:none;margin:6px 0 0;padding:0;max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:var(--r-sm,10px)}
  .td-ps li{display:flex;gap:10px;align-items:flex-start;padding:8px 10px;border-top:1px solid var(--line);font-size:14px}.td-ps li:first-child{border-top:0}
  .td-ps li input{width:18px;height:18px;margin-top:1px;accent-color:#2e9e5b;flex:none}
  .td-ps li.ok span{text-decoration:line-through;color:var(--muted)}
  .td-ps li small{display:block;color:var(--muted);font-size:11px}
  .td-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:560px){.td-grid2{grid-template-columns:1fr}}
  .td-hist{font-size:12px;color:var(--muted);margin-top:12px;line-height:1.6}
  .td-foco{display:flex;flex-wrap:wrap;gap:10px;align-items:center;border:1px solid var(--accent);background:var(--accent-soft,var(--surface2));border-radius:var(--r-md,14px);padding:10px 14px;margin:0 0 14px}
  .td-foco>div{flex:1;min-width:200px}.td-foco small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}.td-foco.ok{border-color:#2e9e5b}
  .td-passa.in{width:auto;min-height:34px;padding:5px 10px;font-size:13px}
  .td-ir{color:var(--accent);font-weight:600}.td-mais{border:0;background:none;color:var(--muted);font:inherit;font-size:17px;line-height:1;cursor:pointer;padding:6px}
  .td-op{position:relative}.td-op>summary{list-style:none;cursor:pointer}.td-op>div{position:absolute;right:0;top:calc(100% + 6px);z-index:20;display:grid;gap:10px;min-width:220px;padding:12px;border:1px solid var(--line);background:var(--surface);border-radius:var(--r-ctl,12px);box-shadow:0 10px 30px rgba(0,0,0,.25)}
  .td-dt{margin-top:14px}.td-dt>summary{cursor:pointer;color:var(--muted);font-size:13px}
  @media(max-width:560px){.td-it .dir{flex-direction:column;align-items:flex-end;gap:4px}}
  .td-acoes{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:14px}`;document.head.appendChild(st)}

async function trTelaDemandas(el){
  tdEstilo();
  if(!TD.lista||Date.now()-TD.em>60e3){if(!TD.lista)el.innerHTML=`<div class="loading">Carregando as demandas…</div>`;
    try{await tdCarregar()}catch(e){console.error(e);el.innerHTML=`<div class="empty"><strong>Não foi possível carregar as demandas</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="trafego"||TR.aba!=="demandas")return;
  tdPinta(el);
}
function tdFiltradas(){
  const hoje=tdHoje(),f=(TR.filtro||"").trim().toLowerCase(),eu=tdEu();
  return TD.lista.filter(d=>{
    if(!TD.programadas&&d.aparece_em&&d.aparece_em>hoje&&tdAberta(d))return false;
    if(TD.quem==="meus"&&!(d.responsavel===eu||(d.envolvidos||[]).includes(eu)))return false;
    if(TD.quem==="sem"&&d.responsavel)return false;
    if(TD.quem&&TD.quem.includes("@")&&d.responsavel!==TD.quem)return false;
    if(f&&!(d.titulo.toLowerCase().includes(f)||tdNomeCli(d.client_id).toLowerCase().includes(f)||(d.passos||[]).some(p=>String(p.texto).toLowerCase().includes(f))))return false;
    return true});
}
function tdPinta(el){
  if(typeof TRP!=="undefined"&&TRP.id&&$("#trp"))trpPinta();
  if(typeof TR!=="undefined"&&TR.aba==="hoje"){trHojePinta();return}
  el=el||$("#traCorpo");if(!el)return;
  const hoje=tdHoje(),ls=tdFiltradas(),ab=ls.filter(tdAberta);
  const atras=ab.filter(d=>d.status!=="com_cliente"&&d.prazo&&d.prazo<hoje),deHoje=ab.filter(d=>d.status!=="com_cliente"&&d.prazo===hoje);
  const semana=ab.filter(d=>d.status!=="com_cliente"&&d.prazo&&d.prazo>hoje&&d.prazo<=tdSomaDias(hoje,7));
  const depois=ab.filter(d=>d.status!=="com_cliente"&&(!d.prazo||d.prazo>tdSomaDias(hoje,7))),comCli=ab.filter(d=>d.status==="com_cliente");
  const feitas=ls.filter(d=>!tdAberta(d)).sort((a,b)=>String(b.concluida_em).localeCompare(String(a.concluida_em)));
  const pessoas=TD.equipe.map(p=>`<option value="${esc(p.email)}" ${TD.quem===p.email?"selected":""}>${esc(p.nome)}</option>`).join("");
  const fecha=(t,l)=>l.length?`<details style="margin-top:16px"><summary class="hint" style="cursor:pointer">${t} (${l.length})</summary>${tdGrupo("",l)}</details>`:"";
  el.innerHTML=`<div class="td-bar">
      <select class="in" id="tdQuem" aria-label="De quem"><option value="meus" ${TD.quem==="meus"?"selected":""}>Minhas demandas</option><option value="todos" ${TD.quem==="todos"?"selected":""}>Toda a equipe</option><option value="sem" ${TD.quem==="sem"?"selected":""}>Sem responsável</option>${pessoas}</select>
      <span class="sp"></span><button class="btn primary small" id="tdNova">+ Nova demanda</button>
      <details class="td-op"><summary class="btn small ghost" aria-label="Mais opções">⋯</summary><div>
        <span class="td-seg"><button data-tv="lista" aria-pressed="${TD.vista==="lista"}">Lista</button><button data-tv="quadro" aria-pressed="${TD.vista==="quadro"}">Quadro</button></span>
        <label class="hint" style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" id="tdProg" ${TD.programadas?"checked":""}> ver as programadas</label>
        <button class="btn small" id="tdLemb">⏰ Novo lembrete</button></div></details></div>
    ${TD.vista==="quadro"?tdQuadro(ls):
      (atras.length+deHoje.length+semana.length?"":`<div class="empty"><strong>Tudo em dia ✓</strong>${TD.quem==="meus"?"Nada seu para os próximos 7 dias.":"Nada para os próximos 7 dias."}</div>`)+
      tdGrupo("Atrasadas",atras,"atraso")+tdGrupo("Hoje",deHoje)+tdGrupo("Próximos 7 dias",semana)+
      fecha("Esperando o cliente",comCli)+fecha("Mais adiante e sem prazo",depois)+fecha("Feitas nos últimos 7 dias",feitas)}`;
  $("#tdQuem").onchange=e=>{TD.quem=e.target.value;tdPinta()};
  $("#tdProg").onchange=e=>{TD.programadas=e.target.checked;tdPinta()};
  el.querySelectorAll("[data-tv]").forEach(b=>b.onclick=()=>{TD.vista=b.dataset.tv;tdPinta()});
  $("#tdNova").onclick=()=>tdForm();$("#tdLemb").onclick=()=>tdForm(null,true);
  el.querySelectorAll("[data-td]").forEach(r=>r.onclick=e=>{if(e.target.matches("input"))return;if(e.target.closest("[data-tdm]"))tdAbrir(r.dataset.td);else tdIr(r.dataset.td)});
  el.querySelectorAll("[data-tdok]").forEach(c=>c.onchange=async()=>{
    const d=TD.lista.find(x=>x.id===c.dataset.tdok);if(!d)return;
    const p=tdPassos(d);
    if(c.checked&&p.t&&p.f<p.t&&!confirm(`Ainda faltam ${p.t-p.f} de ${p.t} itens. Concluir mesmo assim?`)){c.checked=false;return}
    try{await tdSalvar(d.id,{status:c.checked?"feito":"a_fazer"});toast(c.checked?"Demanda concluída.":"Demanda reaberta.");tdPinta()}
    catch(e){c.checked=!c.checked;toast("Não foi possível: "+(e.message||e),6000)}});
}
function tdLinha(d){
  const hoje=tdHoje(),p=tdPassos(d),ok=!tdAberta(d),cli=tdNomeCli(d.client_id);
  const pz=d.prazo?`<span class="td-pz ${!ok&&d.status!=="com_cliente"?d.prazo<hoje?"atraso":d.prazo===hoje?"hoje":"":""}">${d.prazo===hoje?"hoje":trDiaMes(d.prazo)}</span>`:"";
  const ir=tdDestino(d),veTodos=TR.aba==="hoje"?TR.hq!=="meus":TD.quem!=="meus";
  const info=[cli?esc(cli):"",p.t?`${p.f} de ${p.t} feitos`:"",d.status==="fazendo"?"fazendo":"",d.status==="com_cliente"?"esperando o cliente"+(d.motivo?": "+esc(d.motivo):""):"",
    d.lembrar_em&&!ok?"⏰ "+new Date(d.lembrar_em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}).replace(","," às"):"",veTodos||!d.responsavel?esc(tdNomePessoa(d.responsavel).split(" ").slice(0,d.responsavel?1:2).join(" ")):""].filter(Boolean);
  return`<div class="td-it ${ok?"ok":""}" data-td="${esc(d.id)}"><input type="checkbox" data-tdok="${esc(d.id)}" ${ok?"checked":""} ${tdPodeMexer(d)?"":"disabled"} aria-label="Concluir">
    <div class="tt"><b>${d.prioridade==="urgente"&&!ok?'<i class="td-pri urgente" title="Urgente"></i> ':""}${esc(d.titulo)}</b><div class="mt"><span>${info.join(" · ")}</span></div></div>
    <div class="dir">${pz}${ir?`<span class="td-ir">${ir[1]} ›</span><button class="td-mais" data-tdm title="Detalhes" aria-label="Detalhes">⋯</button>`:""}</div></div>`;
}
function tdGrupo(titulo,ls,cls,obs){
  if(!ls.length)return"";
  return`${titulo?`<div class="td-grupo ${cls||""}"><h3>${titulo}</h3><span>${ls.length}${obs?" · "+obs:""}</span></div>`:""}<div class="td-lista">${ls.map(tdLinha).join("")}</div>`;
}
function tdQuadro(ls){
  const cols=[["a_fazer"],["fazendo"],["com_cliente"],["feito","nao_se_aplica"]];
  return`<div class="td-quadro">${cols.map(st=>{const it=ls.filter(d=>st.includes(d.status));
    return`<div class="td-col"><h3><span>${TD_ST[st[0]]}</span><span class="hint">${it.length}</span></h3>${it.map(tdLinha).join("")||`<p class="hint" style="margin:4px">—</p>`}</div>`}).join("")}</div>`;
}

// ---------- abrir uma demanda ----------
async function tdAbrir(id){
  const d=TD.lista.find(x=>x.id===id);if(!d)return;
  const pode=tdPodeMexer(d),lider=tdLider(),p=d.passos||[];
  const pessoas=`<option value="">Sem responsável</option>`+TD.equipe.map(x=>`<option value="${esc(x.email)}" ${d.responsavel===x.email?"selected":""}>${esc(x.nome)}</option>`).join("");
  const w=modal(`<h2 style="margin-bottom:6px">${esc(d.titulo)}</h2>
    <p class="hint" style="margin:0 0 12px">${[d.client_id?`<a href="#" id="tdCli">${esc(tdNomeCli(d.client_id))}</a>`:"",d.processo?TD_PROC[d.processo]:esc(d.categoria),"criada "+(d.criado_por==="robô"?"pelo robô":"por "+esc(tdNomePessoa(d.criado_por)))].filter(Boolean).join(" · ")}</p>
    ${p.length?`<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:12px"><b style="font-size:14px">Itens (${tdPassos(d).f}/${p.length})</b>${pode?`<a href="#" id="tdTodos" class="hint">marcar todos</a>`:""}</div>
      <ul class="td-ps">${p.map((x,i)=>`<li class="${x.feito?"ok":""}"><input type="checkbox" data-ps="${i}" ${x.feito?"checked":""} ${pode?"":"disabled"}><span>${x.client_id&&typeof trPainel==="function"&&S.view==="trafego"?`<a href="#" data-pcli="${esc(x.client_id)}">${esc(x.texto)}</a>`:esc(x.texto)}${x.feito&&x.feito_por?`<small>${esc(tdNomePessoa(x.feito_por))} · ${trHora(x.feito_em)}</small>`:""}</span></li>`).join("")}</ul>`:""}
    ${pode?`<div style="display:flex;gap:8px;margin-top:8px"><input class="in" id="tdNovoPasso" placeholder="Adicionar item"><button class="btn small ghost" id="tdAddPasso">Adicionar</button></div>`:""}
    <div class="td-acoes"><button class="btn small ghost" id="tdFechar">Fechar</button>${tdPassarHtml(d)}${pode&&tdAberta(d)?`<button class="btn small primary" id="tdFeito">Concluir</button>`:""}</div>
    <details class="td-dt" ${p.length||!d.descricao?"":"open"}><summary>Mais detalhes (situação, prazo, descrição)</summary>
    <div class="td-sts">${Object.keys(TD_ST).map(s=>`<button data-st="${s}" aria-pressed="${d.status===s}" ${pode?"":"disabled"}>${TD_ST[s]}</button>`).join("")}</div>
    <label class="field" id="tdMotivoBox" ${d.status==="com_cliente"||d.status==="nao_se_aplica"?"":"hidden"}><span>Motivo (o que falta do cliente / por que não se aplica)</span><input class="in" id="tdMotivo" value="${esc(d.motivo||"")}" ${pode?"":"disabled"}></label>
    <div class="td-grid2" style="margin-top:10px">
      <label class="field"><span>Responsável</span><select class="in" id="tdResp" ${pode?"":"disabled"}>${pessoas}</select></label>
      <label class="field"><span>Prazo</span><input class="in" type="date" id="tdPrazo" value="${esc(d.prazo||"")}" ${pode?"":"disabled"}></label>
      <label class="field"><span>Prioridade</span><select class="in" id="tdPri" ${pode?"":"disabled"}>${Object.keys(TD_PRI).map(k=>`<option value="${k}" ${d.prioridade===k?"selected":""}>${TD_PRI[k]}</option>`).join("")}</select></label>
      <label class="field"><span>Categoria</span><select class="in" id="tdCat" ${pode?"":"disabled"}>${TD_CAT.map(k=>`<option ${d.categoria===k?"selected":""}>${esc(k)}</option>`).join("")}</select></label>
    </div>
    <label class="field" style="margin-top:10px"><span>Descrição</span><textarea class="in" id="tdDesc" ${pode?"":"disabled"}>${esc(d.descricao||"")}</textarea></label>
    <div class="td-hist" id="tdHist"></div>
    <div class="td-acoes">${lider?`<button class="btn small ghost" id="tdApagar" style="margin-right:auto">Apagar</button>`:""}${pode?`<button class="btn small" id="tdOk">Salvar detalhes</button>`:""}</div></details>`);
  const fecha=()=>{w.remove();tdPinta()};
  w.querySelector("#tdFechar").onclick=fecha;
  const cl=w.querySelector("#tdCli");if(cl)cl.onclick=e=>{e.preventDefault();w.remove();openFicha(d.client_id)};
  tdPassarLiga(w,d,fecha);
  const ft=w.querySelector("#tdFeito");if(ft)ft.onclick=async()=>{const t=tdPassos(d);
    if(t.t&&t.f<t.t&&!confirm(`Ainda faltam ${t.t-t.f} de ${t.t} itens. Concluir mesmo assim?`))return;
    ft.disabled=true;try{await tdSalvar(d.id,{status:"feito"});toast("Demanda concluída.");fecha()}catch(e){ft.disabled=false;toast("Não foi possível: "+(e.message||e),6000)}};
  w.querySelectorAll("[data-pcli]").forEach(x=>x.onclick=e=>{e.preventDefault();w.remove();trPainel(x.dataset.pcli)});
  let st=d.status;
  w.querySelectorAll("[data-st]").forEach(b=>b.onclick=()=>{st=b.dataset.st;w.querySelectorAll("[data-st]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));
    w.querySelector("#tdMotivoBox").hidden=!(st==="com_cliente"||st==="nao_se_aplica")});
  const salvaPassos=async ps=>{try{const n=await tdSalvar(d.id,{passos:ps});Object.assign(d,n)}catch(e){toast("Não foi possível: "+(e.message||e),6000)}};
  w.querySelectorAll("[data-ps]").forEach(c=>c.onchange=async()=>{
    const ps=(d.passos||[]).map(x=>({...x}));const x=ps[+c.dataset.ps];x.feito=c.checked;x.feito_por=c.checked?tdEu():null;x.feito_em=c.checked?new Date().toISOString():null;
    c.closest("li").classList.toggle("ok",c.checked);await salvaPassos(ps);
    const t=tdPassos(d);if(t.f===t.t&&tdAberta(d))toast("Todos os itens feitos. Clique em Concluir.",5000)});
  const todos=w.querySelector("#tdTodos");if(todos)todos.onclick=async e=>{e.preventDefault();const agora=new Date().toISOString();
    await salvaPassos((d.passos||[]).map(x=>x.feito?x:{...x,feito:true,feito_por:tdEu(),feito_em:agora}));w.remove();tdAbrir(d.id)};
  const add=w.querySelector("#tdAddPasso");if(add)add.onclick=async()=>{const t=w.querySelector("#tdNovoPasso").value.trim();if(!t)return;
    await salvaPassos([...(d.passos||[]),{texto:t,feito:false}]);w.remove();tdAbrir(d.id)};
  const ok=w.querySelector("#tdOk");if(ok)ok.onclick=async()=>{
    const motivo=w.querySelector("#tdMotivo").value.trim();
    if((st==="com_cliente"||st==="nao_se_aplica")&&!motivo){toast("Escreva o motivo.");return}
    const t=tdPassos(d);if(st==="feito"&&d.status!=="feito"&&t.t&&t.f<t.t&&!confirm(`Ainda faltam ${t.t-t.f} de ${t.t} itens. Concluir mesmo assim?`))return;
    ok.disabled=true;
    try{await tdSalvar(d.id,{status:st,motivo:motivo||null,responsavel:w.querySelector("#tdResp").value||null,prazo:w.querySelector("#tdPrazo").value||null,
        prioridade:w.querySelector("#tdPri").value,categoria:w.querySelector("#tdCat").value,descricao:w.querySelector("#tdDesc").value.trim()||null});
      toast("Salvo.");fecha()}catch(e){ok.disabled=false;toast("Não foi possível salvar: "+(e.message||e),6000)}};
  const ap=w.querySelector("#tdApagar");if(ap)ap.onclick=async()=>{if(!confirm("Apagar esta demanda? Não dá para desfazer. (Se só não for mais preciso, use \"Não se aplica\".)"))return;
    const{error}=await store.sb.from("trafego_demandas").delete().eq("id",d.id);if(error){toast("Não foi possível apagar: "+error.message,6000);return}
    TD.lista=TD.lista.filter(x=>x.id!==d.id);toast("Apagada.");fecha()};
  // histórico
  const{data:h}=await store.sb.from("trafego_demandas_hist").select("*").eq("demanda_id",d.id).order("em",{ascending:false}).limit(20);
  const hb=w.querySelector("#tdHist");if(hb&&h&&h.length){const v=(c,x)=>c==="status"?TD_ST[x]||x:c==="responsavel"?tdNomePessoa(x):c==="prazo"?(x?trDiaMes(x):"sem prazo"):c==="prioridade"?TD_PRI[x]||x:x;
    hb.innerHTML="<b>Histórico</b><br>"+h.map(r=>`${trHora(r.em)} · ${esc(tdNomePessoa(r.quem))}: ${esc({status:"situação",responsavel:"responsável",prazo:"prazo",prioridade:"prioridade"}[r.campo]||r.campo)} ${esc(v(r.campo,r.de)||"—")} → ${esc(v(r.campo,r.para)||"—")}`).join("<br>")}
}

// ---------- nova demanda ----------
function tdForm(cliente,lembrete){
  const eu=tdEu(),souDoTrafego=TD.equipe.some(x=>x.email===eu);
  const clis=S.clients.filter(c=>["ativo","onboarding","pausado"].includes(c.status)).sort((a,b)=>a.name.localeCompare(b.name));
  const amanha9=(()=>{const d=new Date(Date.now()+864e5);d.setHours(9,0,0,0);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)})();
  const w=modal(`<h2>${lembrete?"Novo lembrete":"Nova demanda"}</h2>
    ${lembrete?`<p class="sub" style="margin:-8px 0 12px">Anote o que o cliente pediu. No dia e hora marcados, a AURIA avisa na hora: aviso vermelho na tela e no sino.</p>`:""}
    <label class="field"><span>O que precisa ser feito</span><input class="in" id="tnTit" maxlength="160" ${lembrete?`placeholder="Ex.: pausar a campanha do cliente X"`:""}></label>
    <label class="field td-lemb-f" style="margin-top:10px"><span>⏰ Me lembrar em ${lembrete?"":"(opcional)"}</span><input class="in" type="datetime-local" id="tnLemb" value="${lembrete?amanha9:""}"></label>
    <div class="td-grid2" style="margin-top:10px">
      <label class="field"><span>Cliente</span><select class="in" id="tnCli"><option value="">Nenhum (interno)</option>${clis.map(c=>`<option value="${esc(c.id)}" ${cliente===c.id?"selected":""}>${esc(c.name)}</option>`).join("")}</select></label>
      <label class="field"><span>Responsável</span><select class="in" id="tnResp"><option value="">Sem responsável</option>${TD.equipe.map(x=>`<option value="${esc(x.email)}" ${souDoTrafego&&x.email===eu?"selected":""}>${esc(x.nome)}</option>`).join("")}</select></label>
      <label class="field"><span>Prazo</span><input class="in" type="date" id="tnPrazo" value="${tdHoje()}"></label>
      <label class="field"><span>Prioridade</span><select class="in" id="tnPri">${Object.keys(TD_PRI).map(k=>`<option value="${k}" ${k==="normal"?"selected":""}>${TD_PRI[k]}</option>`).join("")}</select></label>
      <label class="field"><span>Categoria</span><select class="in" id="tnCat">${TD_CAT.map(k=>`<option ${k==="Meta Ads"?"selected":""}>${esc(k)}</option>`).join("")}</select></label>
    </div>
    <label class="field" style="margin-top:10px"><span>Descrição (opcional)</span><textarea class="in" id="tnDesc"></textarea></label>
    <label class="field" style="margin-top:10px"><span>Itens de check (opcional, um por linha)</span><textarea class="in" id="tnPassos" placeholder="Ex.: Pausar o anúncio do Onix&#10;Subir o novo criativo"></textarea></label>
    <div class="td-acoes"><button class="btn small ghost" id="tnX">Cancelar</button><button class="btn small primary" id="tnOk">Criar</button></div>`);
  w.querySelector("#tnX").onclick=()=>w.remove();
  if(lembrete){["#tnPrazo","#tnPri"].forEach(q=>w.querySelector(q).closest("label").hidden=true)}
  setTimeout(()=>w.querySelector("#tnTit").focus(),50);
  w.querySelector("#tnOk").onclick=async()=>{
    const titulo=w.querySelector("#tnTit").value.trim();if(!titulo){toast("Escreva o que precisa ser feito.");return}
    const b=w.querySelector("#tnOk");b.disabled=true;
    const lv=w.querySelector("#tnLemb").value,lemb=lv?new Date(lv):null;
    if(lembrete&&!lemb){b.disabled=false;toast("Escolha o dia e a hora do lembrete.");return}
    const ldia=lemb?lemb.toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}):null;
    const passos=w.querySelector("#tnPassos").value.split("\n").map(s=>s.trim()).filter(Boolean).map(texto=>({texto,feito:false}));
    const{data,error}=await store.sb.from("trafego_demandas").insert({titulo,client_id:w.querySelector("#tnCli").value||null,responsavel:w.querySelector("#tnResp").value||null,
      prazo:ldia||w.querySelector("#tnPrazo").value||null,prioridade:lemb?"urgente":w.querySelector("#tnPri").value,
      lembrar_em:lemb?lemb.toISOString():null,aparece_em:ldia,categoria:w.querySelector("#tnCat").value,
      descricao:w.querySelector("#tnDesc").value.trim()||null,passos}).select().single();
    if(error){b.disabled=false;toast("Não foi possível criar: "+error.message,6000);return}
    TD.lista.push(data);w.remove();toast(lemb?`Lembrete marcado para ${lemb.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})} às ${lemb.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}.`:"Demanda criada.");
    if(lemb&&typeof tlPedePermissao==="function")tlPedePermissao();if(S.view==="trafego"&&(TR.aba==="demandas"||TR.aba==="hoje"))tdPinta();
  };
}

/* =================== TRÁFEGO → HOJE ===================
   A central do dia: uma lista só, do mais urgente para o mais tranquilo.
   1) contas críticas (problema na conta, saldo acabando, gasto sem resultado)  2) demandas atrasadas
   3) demandas de hoje  4) contas abaixo de ontem. Abre nos "meus" para quem não é líder. */
function trHojeEstilo(){if($("#trh-style"))return;const st=document.createElement("style");st.id="trh-style";st.textContent=`
  #traCorpo a.hx-kpi,#traCorpo a.hx-kpi *{text-decoration:none;color:inherit}#traCorpo a.hx-kpi{cursor:pointer}
  .trh-top{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:-2px 0 16px}.trh-top .in{width:auto;min-width:170px;border-radius:999px;padding:0 12px}
  .trh-top .sp{flex:1}.trh-top small{color:var(--muted)}
  .trh-sec{display:flex;align-items:center;gap:8px;margin:20px 0 8px}.trh-sec:first-child{margin-top:4px}
  .trh-sec h3{margin:0;font-size:15px}.trh-sec span{color:var(--muted);font-size:13px}
  .trh-sec i{width:8px;height:8px;border-radius:50%;background:var(--c)}
  .trh-conta{display:flex;align-items:center;gap:12px;width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer;
    border:1px solid var(--line);border-left:4px solid var(--c);background:var(--surface);border-radius:var(--r-md,14px);padding:11px 14px;margin-bottom:6px;transition:transform .15s var(--ease),border-color .15s}
  .trh-conta:hover{transform:translateX(3px);border-color:var(--c)}
  .trh-conta .tt{flex:1;min-width:0}.trh-conta b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .trh-conta small{color:var(--muted);font-size:12.5px}.trh-conta .num{text-align:right;font-size:12px;color:var(--muted);white-space:nowrap}
  .trh-conta .num b{font-size:18px;color:var(--text)}
  .trh-ok{text-align:center;padding:34px 16px;color:var(--muted)}.trh-ok b{display:block;font-size:18px;color:var(--text);margin-bottom:4px}
  .trh-side li{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px solid var(--line);font-size:13.5px;cursor:pointer}
  .trh-side li:last-child{border-bottom:0}.trh-side ul{list-style:none;margin:0;padding:0}.trh-side li span{color:var(--muted);white-space:nowrap}
  .trh-side li:hover b{color:var(--accent)}`;document.head.appendChild(st)}

async function trTelaHoje(el){
  if(typeof tdEstilo==="function")tdEstilo();trHojeEstilo();
  if(!TD.lista||Date.now()-TD.em>60e3){if(!TD.lista)el.innerHTML=`<div class="hx-skel"><i></i><i></i></div>`;
    try{await tdCarregar()}catch(e){console.error(e);el.innerHTML=`<div class="empty"><strong>Não foi possível carregar o dia</strong>${esc(e.message||"")}</div>`;return}}
  if(typeof taAlertasCarregar==="function")await taAlertasCarregar().catch(e=>console.error(e));
  if(S.view!=="trafego"||TR.aba!=="hoje")return;
  trHojePinta(el);
}
function trHojePinta(el){
  el=el||$("#traCorpo");if(!el)return;
  const hoje=tdHoje(),eu=tdEu(),hora=+TR.d.hora,f=(TR.filtro||"").trim().toLowerCase();
  if(TR.hq==null)TR.hq=tdLider()?"todos":"meus";
  const pessoa=TR.hq==="meus"?eu:TR.hq.includes("@")?TR.hq:null;
  // contas
  const contas=(TR.d.clientes||[]).filter(c=>+c.contas>0&&(!pessoa||String(c.gestor||"").toLowerCase()===pessoa)&&(!f||String(c.nome).toLowerCase().includes(f)))
    .map(c=>({c,...trSituacao(c,hora)}));
  const crit=contas.filter(x=>x.s==="atencao").sort((a,b)=>(b.c.problemas?1:0)-(a.c.problemas?1:0)||(a.dias??1e9)-(b.dias??1e9));
  const abaixo=contas.filter(x=>x.s==="abaixo").sort((a,b)=>(a.v??0)-(b.v??0));
  // saldo: quem cuida da verba vê o de todos os clientes, e não só os da carteira
  const saldo=(pessoa&&trDaFuncao("verba").includes(pessoa)?(TR.d.clientes||[]).filter(c=>+c.contas>0&&(!f||String(c.nome).toLowerCase().includes(f))).map(c=>({c,...trSituacao(c,hora)})):contas)
    .filter(x=>x.dias!=null&&x.dias<5).sort((a,b)=>a.dias-b.dias);
  // demandas
  const minha=d=>!pessoa||d.responsavel===pessoa||(d.envolvidos||[]).includes(pessoa)||(TR.hq==="meus"&&!d.responsavel&&tdLider());
  const ds=TD.lista.filter(d=>tdAberta(d)&&minha(d)&&(!d.aparece_em||d.aparece_em<=hoje)&&(!f||d.titulo.toLowerCase().includes(f)||tdNomeCli(d.client_id).toLowerCase().includes(f)));
  const atras=ds.filter(d=>d.prazo&&d.prazo<hoje&&d.status!=="com_cliente").sort((a,b)=>a.prazo.localeCompare(b.prazo));
  const deHoje=ds.filter(d=>d.prazo===hoje&&d.status!=="com_cliente");
  const semana=ds.filter(d=>d.prazo&&d.prazo>hoje&&d.prazo<=tdSomaDias(hoje,7)).length;
  const feitasHoje=TD.lista.filter(d=>d.status==="feito"&&d.concluida_em&&new Date(d.concluida_em).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"})===hoje&&(!pessoa||d.responsavel===pessoa)).length;
  const conta=x=>{const v=x.v==null?null:Math.round(x.v*100);
    return`<button class="trh-conta" style="--c:${TRSIT[x.s].cor}" data-cli="${esc(x.c.id)}"><div class="tt"><b>${esc(x.c.nome)}</b><small>${esc(x.m||TRSIT[x.s].r)}</small></div>
      <div class="num"><b>${trN(x.hoje)}</b> hoje<br>${v==null?`ontem até agora: ${trN(x.ont)}`:`${v>0?"▲":v<0?"▼":""} ${Math.abs(v)}% vs ontem`}</div></button>`};
  const sec=(t,n,cor,obs)=>`<div class="trh-sec" style="--c:${cor}"><i></i><h3>${t}</h3><span>${n}${obs?" · "+obs:""}</span></div>`;
  const opt=(v,t)=>`<option value="${esc(v)}" ${TR.hq===v?"selected":""}>${esc(t)}</option>`;
  const al=typeof taAlertasDaVez==="function"?taAlertasDaVez(pessoa,f):[],alUrg=al.filter(a=>a.nivel<=2&&!a.ciente_por).length;
  const nada=!al.length&&!crit.length&&!atras.length&&!deHoje.length&&!abaixo.length;
  const kpi=(t,n,cor,alvo)=>`<a class="hx-kpi" href="#${alvo}" data-ir="${alvo}"><span><i class="tra-dot" style="background:${cor}"></i>${t}</span><b data-n="${n}" style="${n&&cor!=="var(--ok)"?`color:${cor}`:""}">${n}</b></a>`;
  el.innerHTML=`<div class="hx-kpis tra-kpis">
      ${al.length?kpi("Alertas",al.length,alUrg?TRSIT.atencao.cor:"var(--warn)","trhAl"):""}${kpi("Contas críticas",crit.length,TRSIT.atencao.cor,"trhCrit")}${kpi("Demandas atrasadas",atras.length,TRSIT.atencao.cor,"trhAtras")}
      ${kpi("Para hoje",deHoje.length,"var(--warn)","trhHoje")}${kpi("Abaixo de ontem",abaixo.length,"var(--warn)","trhAbaixo")}${kpi("Feitas hoje",feitasHoje,"var(--ok)","")}</div>
    <div class="trh-top"><select class="in" id="trhQuem">${opt("meus","Só os meus")}${opt("todos","Toda a equipe")}${TD.equipe.filter(p=>p.email!==eu).map(p=>opt(p.email,p.nome)).join("")}</select>
      <span class="sp"></span><small>${semana} demanda${semana===1?"":"s"} nos próximos 7 dias</small><button class="btn" id="trhLemb">⏰ Lembrete</button><button class="btn" id="trhNova">+ Nova demanda</button></div>
    <div class="hx-grid"><div class="hx-main">
      ${nada?`<section class="hx-card"><div class="trh-ok"><b>Tudo em dia ✓</b>Nenhuma conta crítica e nenhuma demanda atrasada ou para hoje${pessoa?" na sua carteira":""}.</div></section>`:""}
      ${al.length?`<div id="trhAl">${sec("Alertas",al.length,alUrg?TRSIT.atencao.cor:"var(--warn)","fecham sozinhos quando o problema some")}${taAlertasHtml(al)}</div>`:""}
      ${crit.length?`<div id="trhCrit">${sec("Contas críticas",crit.length,TRSIT.atencao.cor,"resolver primeiro")}${crit.map(conta).join("")}</div>`:""}
      ${atras.length?`<div id="trhAtras">${sec("Demandas atrasadas",atras.length,TRSIT.atencao.cor)}<div class="td-lista">${atras.map(tdLinha).join("")}</div></div>`:""}
      ${deHoje.length?`<div id="trhHoje">${sec("Para hoje",deHoje.length,"var(--warn)")}<div class="td-lista">${deHoje.map(tdLinha).join("")}</div></div>`:""}
      ${abaixo.length?`<div id="trhAbaixo">${sec("Abaixo de ontem",abaixo.length,"var(--warn)","olhar antes do fim do dia")}${abaixo.map(conta).join("")}</div>`:""}
    </div><aside class="hx-side trh-side">
      <section class="hx-side-card"><header><h3>Saldo acabando</h3><span class="count">${saldo.length}</span></header>
        ${saldo.length?`<ul>${saldo.map(x=>`<li data-cli="${esc(x.c.id)}"><b>${esc(x.c.nome)}</b><span style="color:${x.dias<2?TRSIT.atencao.cor:"var(--warn)"}">${x.dias<1?"hoje":"~"+Math.floor(x.dias)+" dia"+(Math.floor(x.dias)===1?"":"s")} · ${trR(x.c.saldo)}</span></li>`).join("")}</ul>`:`<p class="hint">Nenhuma conta pré-paga com saldo para menos de 5 dias.</p>`}</section>
      <section class="hx-side-card"><header><h3>Carteira${pessoa?" (sua)":""}</h3><span class="count">${contas.length} clientes</span></header>
        <ul>${["atencao","abaixo","ok","sem_gasto"].map(s=>`<li data-vivo="${s}"><b><i class="tra-dot" style="background:${TRSIT[s].cor}"></i>${TRSIT[s].r}</b><span>${contas.filter(x=>x.s===s).length}</span></li>`).join("")}</ul></section>
    </aside></div>`;
  el.querySelectorAll("[data-cli]").forEach(b=>b.onclick=()=>trPainel(b.dataset.cli));
  if(typeof taAlertasLiga==="function")taAlertasLiga(el,()=>trHojePinta());
  el.querySelectorAll("[data-vivo]").forEach(b=>b.onclick=()=>{TR.so=b.dataset.vivo;TR.gestor=pessoa||"";TR.aba="clientes";TR.cv="hoje";trPinta()});
  el.querySelectorAll("[data-ir]").forEach(a=>a.onclick=e=>{e.preventDefault();const x=a.dataset.ir&&$("#"+a.dataset.ir);if(x)x.scrollIntoView({behavior:"smooth",block:"start"})});
  $("#trhQuem").onchange=e=>{TR.hq=e.target.value;trHojePinta()};
  $("#trhNova").onclick=()=>tdForm();$("#trhLemb").onclick=()=>tdForm(null,true);
  el.querySelectorAll("[data-td]").forEach(r=>r.onclick=e=>{if(e.target.matches("input"))return;if(e.target.closest("[data-tdm]"))tdAbrir(r.dataset.td);else tdIr(r.dataset.td)});
  el.querySelectorAll("[data-tdok]").forEach(c=>c.onchange=async()=>{
    const d=TD.lista.find(x=>x.id===c.dataset.tdok);if(!d)return;const p=tdPassos(d);
    if(c.checked&&p.t&&p.f<p.t&&!confirm(`Ainda faltam ${p.t-p.f} de ${p.t} itens. Concluir mesmo assim?`)){c.checked=false;return}
    try{await tdSalvar(d.id,{status:c.checked?"feito":"a_fazer"});toast(c.checked?"Demanda concluída.":"Demanda reaberta.");trHojePinta()}
    catch(e){c.checked=!c.checked;toast("Não foi possível: "+(e.message||e),6000)}});
  if(typeof iniAnima==="function")iniAnima(el);
}
