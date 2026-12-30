/* =================== TRÁFEGO → AGENTES ===================
   Área dos agentes de tráfego:
   - Sugestões: o que cada agente sugeriu (cada cartão diz qual agente). Head/Sênior aprova (vira demanda para o
     gestor do cliente, com o nome do agente no título) ou recusa. Nada muda na campanha sozinho.
   - Gerenciar agentes: o que cada agente faz, as regras, quando roda, a última rodada, quanto do que ele sugere é
     aprovado, e (Head/Sênior) ligar/desligar e rodar agora. Modos: Desligado ou Só sugere. Nenhum agente altera campanha. */
const TA={d:null,carregando:false,em:0,vis:"sugestoes",ag:""};
const TAACAO={pausar:"Pausar o conjunto",reduzir_orcamento:"Reduzir o orçamento em 20%",trocar_criativo:"Trocar o criativo",
  corrigir_anuncio:"Corrigir ou trocar o anúncio",ajustar_orcamento:"Ajustar os orçamentos",revisar:"Revisar público e criativos",
  negativar_termo:"Negativar o termo de pesquisa"};
// Google: o mesmo tipo de ação tem outro sentido (grupo de anúncios, palavras-chave, termos de pesquisa)
const TATIPO={grupo_sem_conversao:"Pausar o grupo de anúncios",custo_por_resultado_alto:"Revisar palavras e lances do grupo",
  limitada_por_orcamento:"Revisar o orçamento da campanha",termo_concorrente:"Revisar o termo (concorrente)",termo_generico:"Revisar o termo (busca do público certo)",termo_sem_conversao:"Negativar o termo de pesquisa"};
const TANIVEL={campanha:"a campanha",conjunto:"o conjunto",plataforma:"a conta"};
const taAcao=s=>{if(s.origem==="analista"){const n=s.plataforma==="google"&&s.alvo_nivel==="conjunto"?"o grupo de anúncios":(TANIVEL[s.alvo_nivel]||"o conjunto");
    return({pausar:`Pausar ${n}`,reduzir_orcamento:"Reduzir o orçamento",aumentar_orcamento:"Aumentar o orçamento",ajustar_orcamento:"Ajustar o orçamento",trocar_criativo:"Trocar o criativo",revisar:`Revisar ${n}`,negativar_termo:"Negativar o termo de pesquisa"})[s.acao]||s.acao}
  return(s.plataforma==="google"&&TATIPO[s.tipo])||TAACAO[s.acao]||s.acao||"Revisar"};
const taR=n=>"R$ "+Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
function taLider(){return!!(S.admin||(typeof can==="function"&&can("trafego_lider")))}
function taHa(iso){if(!iso)return"nunca";const m=Math.round((Date.now()-new Date(iso))/6e4);return m<1?"agora":m<60?`há ${m} min`:m<48*60?`há ${Math.round(m/60)} h`:`há ${Math.round(m/1440)} dias`}
const taDH=iso=>new Date(iso).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});

function taEstilo(){if($("#ta-style"))return;const st=document.createElement("style");st.id="ta-style";st.textContent=`
  .ta-chips{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 14px}
  .ta-chips button{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:6px 13px;font:inherit;font-size:13px;cursor:pointer}
  .ta-chips button[aria-pressed="true"]{background:var(--text);border-color:var(--text);color:var(--bg);font-weight:600}
  .ta-chips button i{font-style:normal;margin-left:6px;font-size:12px;opacity:.85}
  .ta-aviso{border:1px solid var(--line);background:var(--surface);border-radius:var(--r);padding:10px 14px;font-size:13px;color:var(--muted);margin:0 0 14px}
  .ta-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
  .ta-card{border:1px solid var(--line);background:var(--surface);border-radius:var(--r);padding:15px 17px;display:grid;gap:9px;align-content:start;animation:hxIn .45s var(--ease) both;position:relative;overflow:hidden}
  .ta-card::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--c,transparent)}
  .ta-card h4{margin:0;font-size:16px;display:flex;gap:8px;align-items:center;justify-content:space-between}
  .ta-lin{font-size:13px;color:var(--muted);line-height:1.55}.ta-lin b{color:var(--text)}
  .ta-ag{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--accent);text-transform:uppercase;letter-spacing:.04em}
  .ta-ev{margin:0;padding-left:18px;font-size:13px;color:var(--muted);line-height:1.6}.ta-ev b{color:var(--text)}.ta-ev small{opacity:.8}
  .ta-acoes{display:flex;gap:6px;flex-wrap:wrap}
  .ta-acoes button{border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:var(--r-sm,10px);padding:6px 12px;font:inherit;font-size:13px;cursor:pointer}
  .ta-acoes button.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
  .ta-acoes button:disabled{opacity:.5;cursor:default}
  .ta-num{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
  .ta-num span{display:block;font-size:11.5px;color:var(--muted)}.ta-num b{font-size:18px;font-variant-numeric:tabular-nums}
  .ta-modo{font-size:12px;border-radius:999px;padding:3px 10px;border:1px solid var(--c);color:var(--c);white-space:nowrap}
  .ta-rod{margin:0;padding:0;list-style:none;font-size:12.5px;color:var(--muted);display:grid;gap:3px}
  .ta-mais{border-top:1px solid var(--line);padding-top:8px}
  .ta-mais>summary{list-style:none;cursor:pointer;font-size:13px;font-weight:600;color:var(--accent);display:flex;align-items:center;gap:6px}
  .ta-mais>summary::-webkit-details-marker{display:none}
  .ta-mais>summary::after{content:"›";transition:transform .2s var(--ease)}
  .ta-mais[open]>summary::after{transform:rotate(90deg)}
  .ta-mais[open]>summary{margin-bottom:8px}
  .ta-mais>div{display:grid;gap:8px}
  .ta-papel{font-size:13px;color:var(--muted);line-height:1.45;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
  @media(max-width:560px){.ta-num{grid-template-columns:repeat(2,minmax(0,1fr))}}`;document.head.appendChild(st)}

async function taCarregar(){const r=await store.sb.rpc("trafego_agentes_painel");if(r.error)throw r.error;TA.d=r.data||{};TA.em=Date.now();
  TA.alEm=0;await taAlertasCarregar().catch(e=>console.error(e))}
function trTelaAgentes(el){
  taEstilo();
  if(!TA.d||Date.now()-TA.em>5*60e3){
    if(!TA.d)el.innerHTML=`<div class="empty"><strong>Carregando os agentes…</strong></div>`;
    if(!TA.carregando){TA.carregando=true;
      taCarregar().then(()=>{TA.carregando=false;if(S.view==="trafego"&&TR.aba==="agentes")trCorpo()})
        .catch(e=>{TA.carregando=false;if(S.view==="trafego"&&TR.aba==="agentes")el.innerHTML=`<div class="empty"><strong>Não foi possível abrir os agentes</strong>${esc(String(e&&e.message||e))}</div>`})}
    if(!TA.d)return;
  }
  taPinta(el);
}
function taPinta(el){
  const d=TA.d,ags=d.agentes||[],todas=d.sugestoes||[],pend=todas.filter(s=>!s.decisao);
  el.innerHTML=`<div class="tr-subbar"><div class="tr-sub" role="tablist">
      <button data-tav="sugestoes" aria-pressed="${TA.vis==="sugestoes"}">Sugestões${pend.length?`<i>${pend.length}</i>`:""}</button>
      <button data-tav="gerenciar" aria-pressed="${TA.vis==="gerenciar"}">Gerenciar agentes<i>${ags.length}</i></button></div>
      <a href="#" id="taAtualiza" style="margin-left:auto">Atualizar</a></div>
    <div class="ta-aviso">🔒 Os agentes só <b>leem e sugerem</b>: o Head/Sênior decide e o gestor faz a mudança.</div>
    <div id="taCorpo"></div>`;
  el.querySelectorAll("[data-tav]").forEach(b=>b.onclick=()=>{TA.vis=b.dataset.tav;taPinta(el)});
  $("#taAtualiza").onclick=e=>{e.preventDefault();TA.em=0;trTelaAgentes(el)};
  const c=$("#taCorpo");
  c.innerHTML=TA.vis==="gerenciar"?taGerenciar():taSugestoes();
  c.querySelectorAll("[data-cli]").forEach(b=>b.onclick=e=>{e.preventDefault();if(typeof trPainel==="function")trPainel(b.dataset.cli)});
  c.querySelectorAll("[data-sug]").forEach(b=>b.onclick=()=>taDecidir(b.dataset.sug,b.dataset.dec,el));
  c.querySelectorAll("[data-taag]").forEach(b=>b.onclick=()=>{TA.ag=b.dataset.taag;taPinta(el)});
  c.querySelectorAll("[data-modo]").forEach(b=>b.onclick=()=>taModo(b.dataset.ag,b.dataset.modo,el));
  c.querySelectorAll("[data-rodar]").forEach(b=>b.onclick=()=>taRodar(b.dataset.rodar,b,el));
  c.querySelectorAll("[data-pilotos]").forEach(b=>b.onclick=()=>taPilotos(el));
  c.querySelectorAll("[data-ajustar]").forEach(b=>b.onclick=()=>taAjustar(b.dataset.ajustar,el));
  c.querySelectorAll("[data-instr]").forEach(b=>b.onclick=()=>taInstrucoes(b.dataset.instr,el));
  c.querySelectorAll("[data-veral]").forEach(b=>b.onclick=()=>{TR.aba="hoje";trPinta();setTimeout(()=>{const x=$("#trhAl");if(x)x.scrollIntoView({behavior:"smooth"})},400)});
  c.querySelectorAll("[data-versug]").forEach(b=>b.onclick=()=>{TA.vis="sugestoes";TA.ag=b.dataset.versug;taPinta(el)});
}

/* ---------- Sugestões ---------- */
function taEvid(e){const m=String(e.metrica||""),v=e.valor;
  const val=v==null?"—":typeof v==="number"&&/gasto|custo|orçamento|diária|cabe|verba/i.test(m)?taR(v):typeof v==="number"?Number(v).toLocaleString("pt-BR",{maximumFractionDigits:2}):String(v);
  return`<li>${esc(m)}: <b>${esc(val)}</b>${e.periodo?` <small>(${esc(e.periodo)})</small>`:""}</li>`}
function taFazer(s){const p=s.proposta||{};
  if(p.termo)return`${taAcao(s)}: “${p.termo}”`+(s.acao==="negativar_termo"?` (negativa de ${p.correspondencia_negativa==="FRASE"?"frase":"correspondência exata"} na campanha${p.campanha?` “${p.campanha}”`:""})`:p.campanha?` na campanha “${p.campanha}”`:"");
  if(p.orcamento_sugerido!=null)return`${taAcao(s)}: de ${taR(p.orcamento_atual)} para ${taR(p.orcamento_sugerido)} por dia (no ${p.onde==="campanha"?"orçamento da campanha":"conjunto"})`;
  if(p.diaria_permitida!=null){
    if(+p.diaria_permitida<=0)return"A verba do mês acabou: baixar ou pausar os orçamentos, ou combinar verba extra com o cliente";
    return`${+p.diaria_permitida>+p.soma_atual?"Subir":"Baixar"} os orçamentos para perto de ${taR(p.diaria_permitida)} por dia no total`}
  return taAcao(s)+(p.sugestao?` (${p.sugestao})`:"")}
function taCard(s,i,lider){
  const cor=s.risco==="alto"?"var(--danger,#d64545)":s.risco==="medio"?"var(--warn)":"var(--ok)";
  const ev=Array.isArray(s.evidencia)?s.evidencia.filter(e=>e.metrica!=="anúncio"):[],anun=Array.isArray(s.evidencia)?s.evidencia.filter(e=>e.metrica==="anúncio"):[];
  return`<div class="ta-card" style="--c:${s.decisao?"var(--line)":cor};animation-delay:${Math.min(i,20)*30}ms">
    <div class="ta-ag">🤖 ${esc(s.agente||s.origem||"Agente")}${s.plataforma?` · ${s.plataforma==="google"?"Google":"Meta"}`:""}</div>
    <h4><span>${s.client_id?`<a href="#" data-cli="${esc(s.client_id)}">${esc(s.cliente||"")}</a>`:"Geral"}</span>${s.risco?`<em class="tra-pill" style="--c:${cor}">risco ${esc(s.risco==="medio"?"médio":s.risco)}</em>`:""}</h4>
    <div><b>${esc(s.titulo||taAcao(s))}</b></div>
    ${s.conta_nome?`<div class="ta-lin">${esc(("CONTA "+String(s.conta_nome).replace(/^CA\s*-\s*/i,"")).toUpperCase())}</div>`:""}
    <div class="ta-lin">O que fazer: <b>${esc(taFazer(s))}</b></div>
    ${ev.length||anun.length||s.motivo||(s.proposta&&(s.proposta.criterio_sucesso||s.proposta.criterio_reversao))?`<details class="ta-mais"><summary>Ver números e motivo</summary><div>
    ${ev.length?`<ul class="ta-ev">${ev.map(taEvid).join("")}</ul>`:""}
    ${anun.length?`<div class="ta-lin">Anúncios: ${anun.map(e=>esc(e.valor)).join(" · ")}</div>`:""}
    ${s.motivo?`<div class="ta-lin">Por quê: ${esc(s.motivo)}</div>`:""}
    ${s.proposta&&s.proposta.criterio_sucesso?`<div class="ta-lin">Deu certo se: <b>${esc(s.proposta.criterio_sucesso)}</b>${s.proposta.observar_dias?` <small>(olhar em ${esc(s.proposta.observar_dias)} dias)</small>`:""}</div>`:""}
    ${s.proposta&&s.proposta.criterio_reversao?`<div class="ta-lin">Desfazer se: ${esc(s.proposta.criterio_reversao)}</div>`:""}
    </div></details>`:""}
    <div class="ta-lin">desde ${taDH(s.criada_em)}${!s.decisao&&s.valida_ate?` · vale até ${new Date(s.valida_ate).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}`:""}</div>
    ${s.decisao?`<div class="ta-lin">${s.decisao==="aprovada"?"✅ Aprovada (virou demanda)":"✖ Recusada"} por ${esc(typeof tdNomePessoa==="function"?tdNomePessoa(s.decidido_por):s.decidido_por||"")} em ${new Date(s.decidido_em).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}${s.motivo_decisao?` · “${esc(s.motivo_decisao)}”`:""}</div>`
      :lider?`<div class="ta-acoes"><button class="pri" data-sug="${esc(s.id)}" data-dec="aprovada">Aprovar (vira demanda)</button><button data-sug="${esc(s.id)}" data-dec="recusada">Recusar</button></div>`
      :`<div class="ta-lin">Aguardando o Head/Sênior decidir.</div>`}</div>`}
function taSugestoes(){
  const d=TA.d,lider=taLider(),ags=d.agentes||[],todas=(d.sugestoes||[]).filter(s=>!TA.ag||s.origem===TA.ag);
  const pend=todas.filter(s=>!s.decisao),feitas=todas.filter(s=>s.decisao);
  const n=k=>(d.sugestoes||[]).filter(s=>!s.decisao&&(!k||s.origem===k)).length;
  const filtro=`<div class="ta-chips"><button data-taag="" aria-pressed="${!TA.ag}">Todos os agentes<i>${n("")}</i></button>${ags.map(a=>`<button data-taag="${esc(a.chave)}" aria-pressed="${TA.ag===a.chave}">${esc(a.nome)}<i>${n(a.chave)}</i></button>`).join("")}</div>`;
  return`${filtro}
    ${pend.length?`<div class="ta-grid">${pend.map((s,i)=>taCard(s,i,lider)).join("")}</div>`
      :`<div class="empty"><strong>Nenhuma sugestão esperando</strong>Quando um agente achar algo (anúncio reprovado, conjunto sem resultado, custo alto, anúncio cansado, orçamento × verba), a sugestão aparece aqui com o nome do agente.</div>`}
    ${feitas.length?`<div class="tra-sec" style="margin-top:18px"><h3>Decididas nos últimos 30 dias</h3></div><div class="ta-grid">${feitas.map((s,i)=>taCard(s,i,lider)).join("")}</div>`:""}`;
}
async function taDecidir(id,dec,el){
  const s=(TA.d.sugestoes||[]).find(x=>x.id===id);if(!s)return;
  let motivo=null;
  if(dec==="recusada"){motivo=prompt("Por que recusar? (opcional, ajuda a calibrar os agentes)\nEx.: cliente pediu para manter, campanha nova em aprendizado, já foi resolvido…","");
    if(motivo===null)return;motivo=motivo.trim()||null}
  const eu=(typeof glEmail==="function"&&glEmail())||null,ag=s.agente||s.origem||"Agente";
  if(dec==="aprovada"){
    const ev=(Array.isArray(s.evidencia)?s.evidencia:[]).map(e=>`• ${e.metrica}: ${e.valor==null?"—":e.valor}${e.periodo?` (${e.periodo})`:""}`).join("\n");
    const alvo=s.alvo_nome&&s.alvo_nome!=="Meta"&&s.alvo_nome!=="Google"?s.alvo_nome:s.titulo||"";
    const{data,error}=await store.sb.from("trafego_demandas").insert({
      titulo:(`🤖 ${ag} · ${taAcao(s)}: ${alvo}`).slice(0,200),client_id:s.client_id||null,responsavel:s.gestor||eu,
      prioridade:s.risco==="alto"?"alta":"normal",categoria:s.plataforma==="google"?"Google Ads":"Meta Ads",prazo:tdHoje(),chave:`agente:${s.origem}:sugestao:${s.id}`,
      descricao:[`Sugestão do agente ${ag}.`,s.titulo,"O que fazer: "+taFazer(s),ev,s.motivo&&"Por quê: "+s.motivo,
        `Aprovada por ${eu||"Head/Sênior"}. Nada foi alterado na campanha: a mudança é feita pelo gestor.`].filter(Boolean).join("\n\n"),passos:[]}).select().single();
    if(error){toast("Não foi possível criar a demanda: "+error.message,6000);return}
    if(typeof TD!=="undefined"&&TD.lista)TD.lista.push(data);
  }
  const{error}=await store.sb.from("trafego_sugestoes").update({decisao:dec,decidido_por:eu,decidido_em:new Date().toISOString(),motivo_decisao:motivo}).eq("id",id);
  if(error){toast("Não foi possível registrar a decisão: "+error.message,6000);return}
  Object.assign(s,{decisao:dec,decidido_por:eu,decidido_em:new Date().toISOString(),motivo_decisao:motivo});
  toast(dec==="aprovada"?`Aprovada: virou demanda (🤖 ${ag}) para o gestor do cliente.`:"Sugestão recusada.");taPinta(el);
}

/* ---------- Gerenciar agentes ---------- */
function taGerenciar(){
  const d=TA.d,lider=taLider(),ags=d.agentes||[];
  if(!ags.length)return`<div class="empty"><strong>Nenhum agente cadastrado</strong></div>`;
  return`<div class="ta-aviso">Os agentes <b>não aprendem sozinhos</b>: os limites mudam em "Ajustar limites", e as recusas com motivo e as "Instruções" calibram as próximas sugestões.</div>
    <div class="ta-grid">${ags.map((a,i)=>{
    const modo=!a.pronto?["Em construção","var(--muted)"]:a.modo==="sombra"?[a.chave==="vigia"?"Ligado · avisa e sugere":"Ligado · só sugere","var(--ok)"]:["Desligado","var(--muted)"];
    const dec=(+a.aprovadas_30d||0)+(+a.recusadas_30d||0),taxa=dec?Math.round(a.aprovadas_30d/dec*100)+"%":"—";
    const u=a.ultima,uok=u&&u.situacao==="ok";
    return`<div class="ta-card" style="--c:${modo[1]};animation-delay:${i*40}ms">
      <h4><span>🤖 ${esc(a.nome)}</span><em class="ta-modo" style="--c:${modo[1]}">${modo[0]}</em></h4>
      <div class="ta-papel"><b style="color:var(--text)">${esc(a.papel||"")}</b>${a.horario?` · roda ${esc(a.horario)}`:""}</div>
      ${a.chave==="vigia"?`<div class="ta-num">${[1,2,3].map(n=>`<div><span>${TANIV[n][0]}</span><b>${(TA.al||[]).filter(x=>x.nivel===n).length}</b></div>`).join("")}<div><span>Ciente</span><b>${(TA.al||[]).filter(x=>x.ciente_por).length}</b></div></div>`:""}<div class="ta-num">
        <div><span>Esperando decisão</span><b>${+a.abertas||0}</b></div>
        <div><span>Aprovadas (30 dias)</span><b>${+a.aprovadas_30d||0}</b></div>
        <div><span>Recusadas (30 dias)</span><b>${+a.recusadas_30d||0}</b></div>
        <div><span>Aprovação</span><b>${taxa}</b></div></div>
      <div class="ta-lin">Última rodada: ${u?`<b style="color:${uok?"var(--ok)":"var(--warn)"}">${taHa(u.fim||u.inicio)}</b>`:"<b>ainda não rodou</b>"}</div>
      <details class="ta-mais"><summary>Ver como ele funciona</summary><div>
      ${a.descricao?`<div class="ta-lin">${esc(a.descricao)}</div>`:""}
      ${a.modelo||a.teto_mes_usd?`<div class="ta-lin">${a.modelo?`Modelo: <b>${esc(a.modelo)}</b>`:""}${a.teto_mes_usd?`${a.modelo?" · ":""}teto de US$ ${esc(a.teto_mes_usd)}/mês`:""}</div>`:""}
      ${taRegras(a).length?`<div class="ta-lin">O que ele olha:</div><ul class="ta-ev">${taRegras(a).map(r=>`<li>${esc(r)}</li>`).join("")}</ul>`:""}
      <div class="ta-lin">Instruções da casa: ${a.instrucoes?`<b>${esc(a.instrucoes)}</b>`:"nenhuma ainda"}</div>
      ${a.chave==="analista"?taAnalistaInfo(a):""}${a.chave==="criativos"?taFormatosInfo(a):""}
      ${u&&u.resumo?`<div class="ta-lin">Última rodada: ${esc(u.resumo)}</div>`:""}
      ${(a.rodadas||[]).length>1?`<ul class="ta-rod">${a.rodadas.slice(1).map(r=>`<li>${taDH(r.inicio)} · ${esc(r.resumo||r.situacao||"")}</li>`).join("")}</ul>`:""}
      ${a.atualizado_por?`<div class="ta-lin">Modo mudado por ${esc(typeof tdNomePessoa==="function"?tdNomePessoa(a.atualizado_por):a.atualizado_por)} ${taHa(a.atualizado_em)}</div>`:""}
      </div></details>
      <div class="ta-acoes">
        ${a.chave==="vigia"?`<button data-veral="1">Ver alertas abertos (${(TA.al||[]).length})</button>`:""}<button data-versug="${esc(a.chave)}">Ver sugestões</button>
        ${lider&&a.pronto?(a.modo==="sombra"?`<button data-ag="${esc(a.chave)}" data-modo="desligado">Desligar</button>`:`<button class="pri" data-ag="${esc(a.chave)}" data-modo="sombra">Ligar (${a.chave==="vigia"?"avisa e sugere":"só sugere"})</button>`):""}
        ${lider&&a.pronto&&TARODAR[a.chave]?`<button data-rodar="${esc(a.chave)}" ${a.modo!=="sombra"?"disabled":""}>Rodar agora</button>`:""}
        ${lider&&TACFG[a.chave]?`<button data-ajustar="${esc(a.chave)}">Ajustar limites</button>`:""}
        ${lider&&a.chave==="analista"?`<button data-pilotos="1">Pilotos e teto</button>`:""}
        ${lider?`<button data-instr="${esc(a.chave)}">Instruções</button>`:""}
      </div></div>`}).join("")}</div>
    ${taRobos()}`;
}
function taRegras(a){const c=a.config||{};
  const na=(k,p)=>c[k]??p,al=a.chave!=="vigia"?[]:[
    "🔴 Verba acabou: saldo pré-pago do Meta zerado",
    "🔴 Pagamento falhou: falha de cobrança nos últimos 10 dias, sem regularizar",
    "🟠 Saldo crítico: até 10% da verba líquida ou menos de 2 dias no ritmo dos últimos 7 dias",
    `🟠 Conta parada: tem anúncio ativo, não gastou hoje nem ontem e gastava antes (a partir das ${na("parada_hora",10)}h)`,
    `🟡 Gastando sem resultado: campanha que trazia resultado gastou ${taR(na("sem_resultado_2dias_gasto",50))} ou mais desde ontem sem nenhum`,
    `🟡 Sem resultado hoje: a partir das ${na("sem_resultado_hoje_hora",11)}h, gastou ${taR(na("sem_resultado_hoje_gasto",20))} ou mais sem resultado e a conta costuma trazer`,
    "Todo alerta fecha sozinho quando o problema some, e avisa no sino do gestor do cliente quando abre"];
  if(a.chave==="criativos"){const n=v=>String(v).replace(".",",");
    return[`Compara cada anúncio ativo do Meta nos últimos 7 dias com os 7 dias anteriores (só anúncios com ${taR(na("gasto_minimo",30))} ou mais de gasto na semana)`,
      `⬆ Frequência subindo: ${n(na("frequencia_min",2.5))} ou mais e ${n(na("frequencia_subida_pct",20))}% acima da semana anterior`,
      `⬇ Taxa de clique caindo: ${n(na("ctr_queda_pct",25))}% ou mais abaixo da semana anterior`,
      `⬆ Custo por resultado subindo: ${n(na("custo_subida_pct",30))}% ou mais acima da semana anterior`,
      `Com ${na("sinais_minimos",2)} ou mais desses sinais, o anúncio está cansado → "este veículo precisa de foto ou vídeo novo" (o mesmo veículo em várias campanhas vira uma sugestão só)`,
      `Formato: pelo nome do anúncio ([IMG] foto, [CAR] carrossel, [VID] vídeo). O melhor formato da loja é o de menor custo por resultado em 14 dias (com ${taR(na("formato_gasto_minimo",100))} ou mais de gasto) e ${n(na("formato_vantagem_pct",20))}% mais barato que o segundo`,
      "Loja que só usa um formato: sugere testar outro"]}
  if(a.chave!=="vigia")return a.regras||[];
  const g=+c.gasto_minimo||50,m=+c.multiplo_custo||2,r=+c.reducao_pct||20,fo=c.folga_verba_pct!=null?+c.folga_verba_pct:5,n=v=>String(v).replace(".",","),mf=c.meta_folga_pct!=null?+c.meta_folga_pct:30;
  return[...al.map((x,i)=>i<al.length-1?"Aviso urgente · "+x:x),
    `Custo por resultado da conta ${n(mf)}% ou mais acima da meta cadastrada do cliente (7 dias) → revisar`,`Anúncio reprovado ainda ligado → corrigir ou trocar`,
    `Conjunto que gastou ${taR(2*g)} ou mais em 7 dias sem lead nem conversa → pausar`,
    `Custo por resultado ${n(m)}× ou mais a média da conta (com gasto de ${taR(2*g)} ou mais) → reduzir ${n(r)}% do orçamento`,
    `Orçamentos acima ou bem abaixo do que ainda cabe na verba do mês (verba − imposto − ${n(fo)}% de folga − gasto do mês, ÷ dias que faltam) → ajustar`]}
const TACFG={
  vigia:[["gasto_minimo","Gasto mínimo (R$)","Base das regras: conjunto sem resultado = 2× este valor em 7 dias.",50],
    ["multiplo_custo","Custo alto a partir de (× a média da conta)","Ex.: 2 = custo por resultado do conjunto 2 vezes ou mais o da conta.",2],
    ["reducao_pct","Redução sugerida do orçamento (%)","Quanto ele sugere cortar no conjunto caro.",20],
    ["folga_verba_pct","Folga da verba do mês (%)","Quanto da verba líquida fica de reserva na conta do que ainda cabe por dia.",5],
    ["meta_folga_pct","Custo acima da meta a partir de (%)","Ex.: 30 = sugere revisar quando o custo por resultado da semana passa 30% da meta do cliente.",30],["sem_resultado_hoje_gasto","Sem resultado hoje: gasto mínimo (R$)","Abre o alerta quando a conta gastou pelo menos isso no dia sem nenhum lead ou conversa.",20],
    ["sem_resultado_hoje_hora","Sem resultado hoje: a partir de que hora","Antes disso é cedo demais para cobrar resultado.",11],
    ["sem_resultado_2dias_gasto","Campanha sem resultado: gasto mínimo em 2 dias (R$)","Campanha que costumava trazer resultado e gastou isso desde ontem sem nenhum.",50],
    ["parada_hora","Conta parada: a partir de que hora","Conta com anúncio ativo que não gastou hoje nem ontem.",10]],
  criativos:[["gasto_minimo","Gasto mínimo do anúncio na semana (R$)","Anúncio que gastou menos que isso nos últimos 7 dias fica de fora (pouco número para comparar).",30],
    ["frequencia_min","Frequência a partir de","A frequência só conta como sinal a partir deste número.",2.5],
    ["frequencia_subida_pct","Frequência subindo (%)","Quanto a frequência precisa subir em relação à semana anterior.",20],
    ["ctr_queda_pct","Taxa de clique caindo (%)","Quanto a taxa de clique precisa cair em relação à semana anterior.",25],
    ["custo_subida_pct","Custo por resultado subindo (%)","Quanto o custo por resultado precisa subir em relação à semana anterior.",30],
    ["sinais_minimos","Sinais para avisar (1 a 3)","Quantos dos 3 sinais precisam aparecer juntos para dizer que o anúncio cansou.",2],
    ["formato_gasto_minimo","Formato: gasto mínimo na loja (R$, 14 dias)","Formato com menos gasto que isso não entra na comparação da loja.",100],
    ["formato_vantagem_pct","Formato: vantagem para ser o melhor (%)","Quanto mais barato o formato precisa ser que o segundo para virar a recomendação.",20]]};
const TARODAR={vigia:["vigia",d=>`Vigia rodou: ${d.al.novos||0} aviso(s) novo(s), ${d.al.abertos||0} aberto(s); ${d.su.novas||0} sugestão(ões) nova(s), ${d.su.mantidas||0} mantida(s).`],
  criativos:["trafego_criativos_rodar",d=>`Criativos rodou: ${d.anuncios_cansados||0} anúncio(s) cansado(s); ${d.novas||0} sugestão(ões) nova(s), ${d.mantidas||0} mantida(s), ${d.superadas||0} resolvida(s).`],
  analista:["fn:trafego-analista",d=>(d.resultado||[]).map(r=>r.ok?`${r.cliente}: ${r.recomendacoes||0} sugestão(ões)${r.custo_usd!=null?` (US$ ${Number(r.custo_usd).toFixed(2)})`:""}`:`${r.cliente}: ${r.erro||"erro"}`).join(" · ")||"Analista rodou."],
};
const TAROBO={"trafego-alertas":"🔔 Vigia · avisos urgentes","trafego-meta-hora":"Robô do Meta · números e saldo","trafego-meta-contas":"Robô do Meta · conferir contas",
  "trafego-meta-estrutura":"Robô do Meta · ler campanhas (para os agentes)","trafego-monitor":"🤖 Vigia · sugestões do dia","trafego-analista":"🧠 Analista · análise com IA","trafego-estoque":"🚗 Estoque · fechar demandas de carro vendido","trafego-criativos":"🎨 Criativos · anúncios cansados e formato por loja",
  "trafego-demandas":"Demandas automáticas e resumo no sino","trafego-lembretes":"Lembretes das demandas"};
function taCron(cr){ // agenda do banco (UTC) → horário de Brasília
  const[mi,ho,dm,me,ds]=String(cr||"").split(/\s+/);if(!ho)return cr||"";
  if(/^\*\/\d+$/.test(mi)&&ho==="*")return`a cada ${mi.slice(2)} minutos`;
  const hs=[];for(const p of ho.split(",")){const[a,b]=p.split("-").map(Number);if(isNaN(a))return cr;for(let h=a;h<=(isNaN(b)?a:b);h++)hs.push((h+21)%24)}
  hs.sort((a,b)=>a-b);const mm=String(mi).padStart(2,"0"),dias={"0":"domingo","1":"segunda","2":"terça","3":"quarta","4":"quinta","5":"sexta","6":"sábado"};
  const quando=!ds||ds==="*"?"todo dia":ds==="1-5"?"de segunda a sexta":ds==="1-6"?"de segunda a sábado":`toda ${ds.split(",").map(x=>x.includes("-")?x.split("-").map(y=>dias[y]||y).join(" a "):dias[x]||x).join(", ")}`;
  if(hs.length>4)return`${quando}, de hora em hora aos :${mm}, das ${hs[0]}h às ${hs[hs.length-1]}h`;
  return`${quando} às ${hs.map(h=>`${h}h${mm==="00"?"":mm}`).join(", ")}`}
function taRobos(){const r=TA.d.robos||[];if(!r.length)return"";
  return`<div class="tra-sec" style="margin-top:20px"><h3>Robôs e horários do tráfego</h3><span>tudo o que roda sozinho na área de Tráfego, no horário de Brasília</span></div>
    <div class="ta-card"><ul class="ta-rod" style="font-size:13.5px;gap:6px">${r.map(x=>`<li><b style="color:var(--text)">${esc(TAROBO[x.nome]||x.nome)}</b> · ${esc(taCron(x.agenda))}${x.ativo?"":" · <b>pausado</b>"}</li>`).join("")}</ul></div>`}
async function taSalvarAgente(chave,campos,el,msg){
  const a=(TA.d.agentes||[]).find(x=>x.chave===chave);if(!a)return false;
  const eu=(typeof glEmail==="function"&&glEmail())||null;
  const{error}=await store.sb.from("trafego_agentes").update({...campos,atualizado_em:new Date().toISOString(),atualizado_por:eu}).eq("chave",chave);
  if(error){toast("Não foi possível salvar: "+error.message,6000);return false}
  Object.assign(a,campos,{atualizado_em:new Date().toISOString(),atualizado_por:eu});toast(msg);taPinta(el);return true}
function taAjustar(chave,el){
  const a=(TA.d.agentes||[]).find(x=>x.chave===chave);if(!a)return;const c=a.config||{};
  const campo=(k,rot,dica,v)=>`<label class="field"><span>${rot}</span><input class="in" type="number" step="any" min="0" data-k="${k}" value="${esc(v)}"><small class="hint">${dica}</small></label>`;
  const w=modal(`<h2>Limites do ${esc(a.nome)}</h2>
    <p class="sub" style="margin:-8px 0 14px">Vale a partir da próxima rodada. Use "Rodar agora" para ver o efeito na hora.</p>
    ${TACFG[chave].map(([k,rot,dica,pad])=>campo(k,rot,dica,c[k]??pad)).join("")}
    <div class="foot"><button class="btn ghost" id="taX">Cancelar</button><button class="btn primary" id="taOk">Salvar</button></div>`);
  $("#taX",w).onclick=()=>w.remove();
  $("#taOk",w).onclick=async()=>{const novo={...c};
    for(const i of w.querySelectorAll("[data-k]")){const v=Number(String(i.value).replace(",","."));if(!(v>0)&&i.dataset.k!=="folga_verba_pct"||v<0||isNaN(v)){toast("Confira os números: todos precisam ser maiores que zero.");return}novo[i.dataset.k]=v}
    if(await taSalvarAgente(chave,{config:novo},el,"Limites salvos. Valem a partir da próxima rodada."))w.remove()}}
function taInstrucoes(chave,el){
  const a=(TA.d.agentes||[]).find(x=>x.chave===chave);if(!a)return;
  const w=modal(`<h2>Instruções para o ${esc(a.nome)}</h2>
    <p class="sub" style="margin:-8px 0 14px">${a.motor==="ia"?"O agente lê este texto antes de analisar cada cliente.":"O Vigia segue regras fixas (mude os limites em \"Ajustar limites\"). O texto fica registrado e é lido pelos agentes com IA."}</p>
    <label class="field"><span>Instruções da casa</span><textarea class="in" id="taTx" rows="7" placeholder="Ex.: Não sugerir pausar campanha de estoque na primeira semana. Em lojas de moto, custo por conversa até R$ 15 é normal.">${esc(a.instrucoes||"")}</textarea></label>
    <div class="foot"><button class="btn ghost" id="taX">Cancelar</button><button class="btn primary" id="taOk">Salvar</button></div>`);
  $("#taX",w).onclick=()=>w.remove();
  $("#taOk",w).onclick=async()=>{if(await taSalvarAgente(chave,{instrucoes:$("#taTx",w).value.trim()||null},el,"Instruções salvas."))w.remove()}}
async function taModo(chave,modo,el){
  const a=(TA.d.agentes||[]).find(x=>x.chave===chave);if(!a)return;
  if(modo==="desligado"&&!confirm(`Desligar o ${a.nome}? Ele para de rodar e não cria sugestões novas até ser ligado de novo.`))return;
  const eu=(typeof glEmail==="function"&&glEmail())||null;
  const{error}=await store.sb.from("trafego_agentes").update({modo,atualizado_em:new Date().toISOString(),atualizado_por:eu}).eq("chave",chave);
  if(error){toast("Não foi possível mudar: "+error.message,6000);return}
  Object.assign(a,{modo,atualizado_em:new Date().toISOString(),atualizado_por:eu});
  toast(modo==="sombra"?`${a.nome} ligado: só sugere, não mexe em campanha.`:`${a.nome} desligado.`);taPinta(el);
}
async function taRodar(chave,b,el){
  const rr=TARODAR[chave];if(!rr)return;b.disabled=true;b.textContent="Rodando…";
  if(chave==="analista"&&!confirm("Rodar o Analista agora nos clientes piloto? Usa a IA e custa cerca de US$ 0,10 por cliente (entra no teto do mês). Leva cerca de 1 minuto."))
    {b.disabled=false;b.textContent="Rodar agora";return}
  let data,error;
  if(rr[0]==="vigia"){const a1=await store.sb.rpc("trafego_alertas_rodar"),m1=a1.error?{}:await store.sb.rpc("trafego_monitor");
    error=a1.error||m1.error;data=error?null:(a1.data&&a1.data.ok===false)?a1.data:{al:a1.data||{},su:m1.data||{}}}
  else({data,error}=rr[0].startsWith("fn:")?await store.sb.functions.invoke(rr[0].slice(3),{body:{}}):await store.sb.rpc(rr[0]));
  if(!error&&data&&data.erro){toast(data.erro,7000);b.disabled=false;b.textContent="Rodar agora";return}
  if(error){toast("Não foi possível rodar: "+error.message,7000);b.disabled=false;b.textContent="Rodar agora";return}
  if(data&&data.ok===false){toast(data.motivo||"Não rodou.",6000)}
  else{toast(rr[1](data||{}),6000);if(chave==="vigia")TA.alEm=0}
  TA.em=0;await taCarregar().catch(()=>{});taPinta(el);
}

/* ---------- Alertas (aparecem em Tráfego › Hoje) ---------- */
TA.al=null;TA.alEm=0;
const TANIV={1:["Urgente","var(--danger,#d64545)"],2:["Importante","var(--warn)"],3:["Atenção","var(--warn)"]};
async function taAlertasCarregar(){if(TA.al&&Date.now()-TA.alEm<120e3)return;
  const{data,error}=await store.sb.rpc("trafego_alertas_abertos");if(error)throw error;
  TA.al=(data||[]).filter(a=>!(typeof trInativoId==="function"&&trInativoId(a.client_id)));TA.alEm=Date.now()}
function taAlertasDaVez(pessoa,f){return(TA.al||[]).filter(a=>!(typeof trPausa==="function"&&trPausa(a.client_id))&&(!pessoa||String(a.resp||a.gestor||"").toLowerCase()===pessoa)&&(!f||String(a.cliente||"").toLowerCase().includes(f)))}
function taAlertasHtml(l){return l.map((a,i)=>{const n=TANIV[a.nivel]||TANIV[3];
  return`<div class="trh-conta ta-al" style="--c:${n[1]};animation-delay:${Math.min(i,20)*30}ms;cursor:default">
    <div class="tt"><b><a href="#" data-alcli="${esc(a.client_id)}">${esc(a.cliente)}</a> · ${esc(a.titulo)}</b>
      <small>${esc(a.detalhe||"")}</small>
      <small style="opacity:.8">${a.conta_nome?esc(String(a.conta_nome).replace(/^CA\s*-\s*/i,""))+" · ":""}aberto ${taHa(a.aberto_em)}${a.ciente_por?` · ciente: ${esc(typeof tdNomePessoa==="function"?tdNomePessoa(a.ciente_por):a.ciente_por)}`:""}</small></div>
    <div class="num">${a.ciente_por?"":`<button class="btn" data-alci="${esc(a.id)}">Ciente</button>`}</div></div>`}).join("")}
function taAlertasLiga(el,repinta){
  el.querySelectorAll("[data-alcli]").forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();if(typeof trPainel==="function")trPainel(b.dataset.alcli)});
  el.querySelectorAll("[data-alci]").forEach(b=>b.onclick=async e=>{e.stopPropagation();b.disabled=true;
    const{error}=await store.sb.rpc("trafego_alerta_ciente",{p_id:b.dataset.alci});
    if(error){toast("Não foi possível: "+error.message,6000);b.disabled=false;return}
    const a=(TA.al||[]).find(x=>x.id===b.dataset.alci);if(a){a.ciente_por=(typeof glEmail==="function"&&glEmail())||"você";a.ciente_em=new Date().toISOString()}
    toast("Marcado como ciente. O alerta some sozinho quando o problema for resolvido.");repinta()})}

/* ---------- Criativos: qual formato funciona em cada loja (14 dias) ---------- */
const TAFMT={IMG:"🖼 foto",CAR:"🎞 carrossel",VID:"🎬 vídeo"};
function taFormatosInfo(a){const l=a.formatos||[];if(!l.length)return"";
  const com=l.filter(x=>x.melhor),sem=l.filter(x=>!x.melhor);
  const linha=x=>`<li><b>${esc(x.cliente)}</b>${x.melhor?` → <b style="color:var(--ok)">${TAFMT[x.melhor]||x.melhor}</b>`:""}<br><small>${(x.formatos||[]).map(f=>`${TAFMT[f.formato]||f.formato} ${f.cpr!=null?taR(f.cpr):"sem resultado"} <span style="opacity:.75">(${taR(f.gasto)}, ${f.anuncios} anúnc.${f.valido?"":", pouco dado"})</span>`).join(" · ")}</small></li>`;
  return`<details><summary class="ta-lin" style="cursor:pointer">Formato que funciona em cada loja (custo por resultado, 14 dias): <b>${com.length}</b> loja(s) com um formato claramente melhor</summary>
    <ul class="ta-ev" style="margin-top:6px">${com.map(linha).join("")}${sem.length?`<li style="list-style:none;margin:6px 0 2px -18px;opacity:.85">Sem diferença clara (ou só um formato):</li>${sem.map(linha).join("")}`:""}</ul></details>`}

/* ---------- Analista (IA): pilotos, teto e diagnósticos ---------- */
function taAnalistaInfo(a){
  const nomes=(a.clientes_piloto||[]).map(id=>((TA.d.clientes_meta||[]).find(k=>k.id===id)||{}).nome||"?");
  const teto=+a.teto_mes_usd||0,gasto=+a.custo_mes||0,pct=teto?Math.min(100,Math.round(gasto/teto*100)):0;
  const dg=a.diagnosticos||[];
  return`<div class="ta-lin">Clientes piloto: <b>${nomes.length?esc(nomes.join(", ")):"nenhum"}</b></div>
    <div class="ta-lin">Custo do mês: <b>US$ ${gasto.toFixed(2).replace(".",",")}</b> de US$ ${teto.toFixed(2).replace(".",",")} (${pct}%) · modelo ${esc(a.modelo||"")}</div>
    ${dg.length?`<div class="ta-lin">Último diagnóstico de cada piloto:</div><ul class="ta-ev">${dg.map(x=>`<li><b>${esc(x.cliente||"")}</b> <small>(${taDH(x.em)})</small>: ${esc(x.diagnostico||"")}</li>`).join("")}</ul>`:""}`}
function taPilotos(el){
  const a=(TA.d.agentes||[]).find(x=>x.chave==="analista");if(!a)return;
  const sel=new Set(a.clientes_piloto||[]),ops=TA.d.clientes_meta||[];
  const w=modal(`<h2>Pilotos e teto do Analista</h2>
    <p class="sub" style="margin:-8px 0 14px">Ele analisa só os clientes marcados (até 5), toda segunda às 7h. Cada análise custa cerca de US$ 0,10.</p>
    <label class="field"><span>Teto de custo por mês (US$)</span><input class="in" id="taTeto" type="number" min="0" step="1" value="${esc(a.teto_mes_usd??5)}"><small class="hint">Quando chega no teto, ele para até o mês virar.</small></label>
    <div class="field"><span>Clientes piloto</span><input class="in" id="taBus" placeholder="Buscar cliente">
      <div id="taLista" style="max-height:280px;overflow:auto;display:grid;gap:4px;margin-top:8px">${ops.map(k=>`<label style="display:flex;gap:8px;align-items:center;font-size:14px" data-nm="${esc(String(k.nome).toLowerCase())}"><input type="checkbox" value="${esc(k.id)}" ${sel.has(k.id)?"checked":""}> ${esc(k.nome)}</label>`).join("")}</div></div>
    <div class="foot"><button class="btn ghost" id="taX">Cancelar</button><button class="btn primary" id="taOk">Salvar</button></div>`);
  $("#taBus",w).oninput=e=>{const f=e.target.value.toLowerCase();w.querySelectorAll("[data-nm]").forEach(l=>l.style.display=l.dataset.nm.includes(f)?"":"none")};
  $("#taX",w).onclick=()=>w.remove();
  $("#taOk",w).onclick=async()=>{const ids=[...w.querySelectorAll("#taLista input:checked")].map(i=>i.value),teto=Number($("#taTeto",w).value);
    if(ids.length>5){toast("Escolha no máximo 5 clientes piloto.");return}
    if(!(teto>=0)){toast("Confira o teto.");return}
    if(await taSalvarAgente("analista",{clientes_piloto:ids,teto_mes_usd:teto},el,"Pilotos e teto salvos."))w.remove()}}
