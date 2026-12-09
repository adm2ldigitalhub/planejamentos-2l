/* =================== INÍCIO: resumo e pendências ===================
   Primeira tela de quem é administrador ou coordenação. Mostra primeiro o que precisa de ação
   (clientes em iniciação, respostas do formulário para ligar, contratos parados, CS atrasado, planejamentos)
   e depois um balanço rápido (carga da equipe, segmentos, saúde dos clientes). Cada linha abre o lugar certo.
   Aqui também ficam os "Próximos passos" da ficha do cliente (o checklist do onboarding). */
const INI={pc:null};
// ligação de cada cliente com o ClickUp e a equipe (tabela post_clientes)
async function iniPc(force){
  if(INI.pc&&!force)return INI.pc;
  try{const rows=typeof PDB!=="undefined"?await PDB.config():[];INI.pc=Object.fromEntries((rows||[]).map(r=>[r.client_id,r]))}catch(e){console.warn("post_clientes:",e);INI.pc=INI.pc||{}}
  return INI.pc;
}

/* ---------- o que falta em cada parte ---------- */
function faltaValores(c,p){const out=[];
  if(!String(p["valor mensal do plano"]||"").trim())out.push("valor mensal");
  if(!p["forma de pagamento"])out.push("forma de pagamento");
  if(!p["prazo de fidelidade"])out.push("fidelidade");
  if(!c.due_day)out.push("dia de vencimento");
  return out}
const EMP_CURTO={"razão social":"razão social","CNPJ contratante":"CNPJ","endereço":"endereço","cidade":"cidade","estado":"estado","CEP":"CEP",
  "nome do representante legal":"representante legal","CPF do representante legal":"CPF do representante","e-mail do representante":"e-mail do representante",
  "nome do financeiro":"financeiro","contato do financeiro":"telefone do financeiro"};
function faltaEmpresa(p){return F_CLIENT.filter(([k,,o])=>o.req&&!String(p[k]||"").trim()).map(([k])=>EMP_CURTO[k]||k)}
const respostasSoltas=()=>(typeof FR!=="undefined"?FR.lista||[]:[]).filter(r=>r.tipo!=="colaborador"&&!r.client_id&&!r.colaborador_id);
const linkGeralCliente=()=>(typeof FR!=="undefined"?FR.links||[]:[]).find(f=>f.geral&&f.tipo==="cliente");

/* ---------- checklist do onboarding de um cliente ---------- */
function onbPassos(c){
  const p=S.priv[c.id]||{},out=[];
  out.push({k:"pacote",t:"Pacote e entregáveis",ok:!!c.plan&&((+c.videos||0)+(+c.arts||0)>0||c.videos_unl||c.arts_unl||c.traffic||c.social),info:pkgText(c),acao:"Editar"});
  if(S.admin){const f=faltaValores(c,p);out.push({k:"valores",t:"Valores e condições",ok:!f.length,info:f.length?"Falta: "+f.join(", "):`R$ ${money(p["valor mensal do plano"])} por mês · ${p["prazo de fidelidade"]}`,acao:"Preencher"})}
  if(coord()){const f=faltaEmpresa(p),nada=f.length===faltaEmpresa({}).length,n=respostasSoltas().length;
    out.push({k:"empresa",t:"Dados da empresa",ok:!f.length,info:!f.length?(p["razão social"]||""):nada?(S.admin&&n?`Chegou resposta do formulário: ligue a este cliente`:"Aguardando o cliente preencher o formulário (link geral)"):"Falta: "+f.join(", "),
      acao:S.admin&&nada?(n?`Ligar resposta (${n})`:"Copiar link do formulário"):"Preencher"})}
  if(S.admin&&typeof docCliente==="function"){const d=docCliente(c.id),f=faltaContrato(c);
    out.push({k:"contrato",t:"Contrato",ok:d?.status==="concluido",info:d?stDoc(d):f.length?"Para gerar falta: "+f.join(", "):"Pronto para gerar",acao:d?"Abrir":f.length?"":"Gerar contrato"})}
  if(coord()){const r=(INI.pc||{})[c.id],eq=r?.equipe||{};const quem=Object.values(eq).filter(Boolean).length;
    out.push({k:"clickup",t:"ClickUp e equipe",ok:!!r?.clickup_list,info:r?.clickup_list?`Lista ${r.clickup_nome||"conectada"}`:quem?"Equipe definida, falta criar a lista":"Definir a equipe e criar a lista",      acao:"Definir equipe"})}
  // implementação: tarefa do cliente na lista IMPLEMENTAÇÃO do ClickUp (clientes.js)
  if(typeof implDe==="function"){const i=implDe(c);if(i)out.push({k:"impl",t:"Implementação",ok:i.feito,info:i.txt+(i.pago?" · pago":""),acao:i.t?"Abrir no ClickUp":"",url:i.t?.url})}
  return out;
}
async function fichaOnb(c){
  const box=$("#onbBox");if(!box)return;
  if(typeof implAuto==="function")implAuto();
  if(S.admin&&typeof CT!=="undefined"&&!CT.docs)try{await carregarDocs()}catch(e){}
  if(S.admin&&typeof FR!=="undefined"&&!FR.lista)await atualizarAvisos();
  if(!INI.pc)await iniPc();
  if(!$("#onbBox")||S.fichaId!==c.id)return;
  const ps=onbPassos(c),feitos=ps.filter(x=>x.ok).length,tudo=feitos===ps.length,onb=stOf(c)==="onboarding";
  if(tudo&&!onb){box.hidden=true;return}
  box.hidden=false;
  const prox=ps.find(x=>!x.ok);
  box.innerHTML=`<div class="sechead"><h2>${tudo?"Onboarding completo":"Próximos passos"}</h2><span class="count">${feitos} de ${ps.length} feitos</span>
      ${tudo&&onb?`<div class="right"><button class="btn primary small" id="onbAtivar">Mudar para Ativo</button></div>`:""}</div>
    <div class="onbbar"><i style="width:${Math.round(feitos*100/ps.length)}%"></i></div>
    <ol class="onbsteps">${ps.map(x=>`<li class="${x.ok?"ok":x===prox?"now":""}"><span class="ic">${x.ok?"✓":""}</span>
      <div class="tx"><b>${esc(x.t)}</b><small>${esc(x.info||"")}</small></div>
      ${!x.ok&&x.acao?`<button class="btn ${x===prox?"primary":"ghost"} small" data-onb="${x.k}">${esc(x.acao)}</button>`:""}</li>`).join("")}</ol>`;
  const at=$("#onbAtivar");if(at)at.onclick=()=>{c.status="ativo";saveClientSoon(c);toast(`${c.name} agora está ativo.`);renderFicha()};
  box.querySelectorAll("[data-onb]").forEach(b=>b.onclick=async()=>{
    const k=b.dataset.onb;
    if(k==="pacote")abrirParte("pkgSec");
    else if(k==="valores")abrirParte("dealSec");
    else if(k==="empresa"){
      if(!S.admin||!/Ligar|Copiar/.test(b.textContent))return abrirParte("privSec");
      if(respostasSoltas().length){FR.filtro="soltas";return renderFormularios("clients")}
      let g=linkGeralCliente();
      if(!g)try{g=await store.createLink({tipo:"cliente",geral:true,nome:"Link geral"});FR.links=[...(FR.links||[]),g]}catch(e){toast("Não foi possível criar o link: "+(e.message||e),7000);return}
      const txt=`Olá! Para darmos andamento ao contrato, preencha os dados da empresa neste link (leva uns 3 minutos):\n${urlForm(g.token)}`;
      if(await copyText(txt))toast("Mensagem com o link copiada. Quando o cliente responder, ligue a resposta aqui.",6000);else msgModal(txt);
    }
    else if(k==="contrato"){const d=docCliente(c.id);if(d)docModal(d);else gerarContrato(c)}
    else if(k==="clickup"){const s=$("#cuFicha");if(s)s.scrollIntoView({behavior:"smooth",block:"start"})}
    else if(k==="impl"){const x=onbPassos(c).find(y=>y.k==="impl");if(x?.url)window.open(x.url,"_blank","noopener")}
  });
}

/* ---------- a página ---------- */
async function renderInicio(){
  flushTimers();S.view="inicio";S.fichaId=null;renderTop();$("#layer").innerHTML="";
  const m=$("#main");m.innerHTML=`<div class="loading">Carregando…</div>`;
  const t=[];
  if(S.admin){if(!CT.docs)t.push(carregarDocs().catch(e=>console.warn(e)));t.push(atualizarAvisos())}
  if(coord())t.push(iniPc(true));
  if(can("cs")&&typeof CSX!=="undefined"&&!CSX.ok)t.push(csCarregar().catch(e=>console.warn(e)));
  await Promise.all(t);
  if(S.view!=="inicio")return;

  if(typeof implAuto==="function")implAuto();
  const vivos=S.clients.filter(live),cont={onboarding:0,ativo:0,aviso:0,pausado:0};
  S.clients.forEach(c=>{const s=stOf(c);if(s in cont)cont[s]++});
  const pend=[];   // {g:grupo, t, sub, go, tom}
  // 1) clientes em iniciação: o próximo passo de cada um
  if(coord())S.clients.filter(c=>stOf(c)==="onboarding").sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).forEach(c=>{
    const ps=onbPassos(c),f=ps.filter(x=>x.ok).length,px=ps.find(x=>!x.ok);
    pend.push({g:"Iniciação",t:c.name,sub:px?`${f} de ${ps.length} · próximo: ${px.t}${px.info?` (${px.info})`:""}`:"Tudo pronto: mude para Ativo",go:()=>openFicha(c.id),tom:px?"":"ok"})});
  // aviso prévio: quem está saindo e até quando
  S.clients.filter(c=>stOf(c)==="aviso").forEach(c=>{const f=c.end_date,acabou=f&&f<isoDe(new Date());
    pend.push({g:"Aviso prévio",t:c.name,sub:!f?"Sem data final: defina até quando atende":acabou?`Atendimento acabou em ${brDate(f)}: mude para Inativo`:`Atende até ${brDate(f)}`,go:()=>openFicha(c.id),tom:acabou||!f?"alerta":""})});
  // 2) contratos
  if(S.admin){
    respostasSoltas().forEach(r=>pend.push({g:"Contratos",t:`${nomeResposta(r)} preencheu o formulário`,sub:`${quando(r.criado_em)} · ligar ao cliente para liberar o contrato`,go:()=>respostaModal(r),tom:"alerta"}));
    S.clients.filter(c=>live(c)&&!c.parceiro&&!docCliente(c.id)&&!faltaContrato(c).length).forEach(c=>pend.push({g:"Contratos",t:`Contrato de ${c.name} pronto para gerar`,sub:"Todos os dados preenchidos",go:()=>gerarContrato(c)}));
    (CT.docs||[]).filter(parado).forEach(d=>pend.push({g:"Contratos",t:`${d.parte||"(sem nome)"}: ${stDoc(d).toLowerCase()}`,sub:`${DOC_TIPOS[d.tipo]?.nome||d.tipo} parado ${quando(d.atualizado_em)}`,go:()=>docModal(d),tom:"alerta"}));
    const sem=S.clients.filter(c=>!c.parceiro&&stOf(c)!=="encerrado"&&!contratoAssinado(c.id)).length;
    if(sem)pend.push({g:"Contratos",t:`${sem} ${sem>1?"clientes":"cliente"} sem contrato assinado no sistema`,sub:"Gere ou anexe o PDF na ficha de cada um",go:()=>{S.cfilter="semct";renderClients()}});
  }
  // 3) CS: retornos que já passaram da hora e clientes insatisfeitos
  if(can("cs")&&CSX.ok){const agora=Date.now();
    csClientes().forEach(c=>{const s=csSituacao(c.id);
      if(s.col==="retornar"&&s.ult?.retorno_em&&new Date(s.ult.retorno_em).getTime()<=agora)pend.push({g:"CS",t:`Ligar de novo para ${c.name}`,sub:`Retorno era ${csQuando(s.ult.retorno_em)}`,go:()=>renderCSCliente(c.id),tom:"alerta"});
      const sa=csSaudeAtual(c.id)?.saude;if(sa==="ruim"||sa==="critico")pend.push({g:"CS",t:`${c.name} está ${CS_SAUDE[sa].t.toLowerCase()} ${CS_SAUDE[sa].e}`,sub:`Na conversa de ${csDia(csSaudeAtual(c.id).criado_em)}`,go:()=>renderCSCliente(c.id),tom:"alerta"})});
  }
  // 4) planejamentos do mês
  let planTxt="";
  if(can("planejamentos")){const ok=vivos.filter(c=>S.plans[c.id]?.sent).length,falta=vivos.length-ok;planTxt=`${ok}/${vivos.length}`;
    if(falta)pend.push({g:"Planejamentos",t:`${falta} planejamento${falta>1?"s":""} de ${monthName(S.month)} para enviar`,sub:`${ok} de ${vivos.length} já enviados`,go:()=>{renderClients();if(can("planejamentos"))plGerarModal()}})}

  // balanço: carga da equipe (pela equipe salva em cada cliente)
  let carga="";
  if(coord()&&typeof cuoCfg==="function"){const k=cuoCfg(),pc=INI.pc||{};
    carga=CUO_PAPEIS.map(([papel,rot])=>{const ids=k.papeis[papel]||[];if(!ids.length)return"";
      const n=Object.fromEntries(ids.map(id=>[id,0]));let sem=0;
      vivos.forEach(c=>{const id=pc[c.id]?.equipe?.[papel];if(id&&id in n)n[id]++;else if(!id)sem++});
      const max=Math.max(1,...Object.values(n));
      return`<div class="ini-grp"><b>${rot}</b>${ids.map(id=>`<div class="ini-bar"><span>${esc(cuoNm(k,id))}</span><i><em style="width:${Math.round(n[id]*100/max)}%"></em></i><small>${n[id]}</small></div>`).join("")}
        ${sem?`<p class="hint">${sem} cliente${sem>1?"s":""} sem ${rot.toLowerCase()} definido</p>`:""}</div>`}).join("")}
  const segs=Object.entries(SEGMENTOS).map(([k,t])=>[t,vivos.filter(c=>(c.segmento||"outros")===k).length]).filter(([,n])=>n);
  const smax=Math.max(1,...segs.map(x=>x[1]));
  let saude="";
  if(can("cs")&&CSX.ok){const n={};vivos.forEach(c=>{const s=csSaudeAtual(c.id)?.saude||"sem";n[s]=(n[s]||0)+1});
    saude=[...CS_ORDEM_SAUDE.slice().reverse(),"sem"].filter(s=>n[s]).map(s=>`<span class="ini-chip">${s==="sem"?"Sem conversa":CS_SAUDE[s].e+" "+CS_SAUDE[s].t} <b>${n[s]}</b></span>`).join("")}

  const grupos=[...new Set(pend.map(x=>x.g))];
  const hoje=new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"});
  m.innerHTML=`
    ${store.demo?`<div class="banner">Modo demonstração: os dados ficam só neste navegador.</div>`:""}
    <div class="listhead"><div class="grow"><h1>Início</h1><p class="sub">${cap(hoje)}</p></div>
      ${canClients()?`<button class="btn primary" id="iniNovo">Novo cliente</button>`:""}</div>
    <div class="ini-kpis">
      <button class="ini-kpi" data-k="ativo"><b>${cont.ativo}</b><span>Ativos</span></button>
      <button class="ini-kpi ${cont.onboarding?"hot":""}" data-k="onboarding"><b>${cont.onboarding}</b><span>Em iniciação</span></button>
      ${cont.aviso?`<button class="ini-kpi" data-k="aviso"><b>${cont.aviso}</b><span>Em aviso prévio</span></button>`:""}
      <button class="ini-kpi" data-k="pausado"><b>${cont.pausado}</b><span>Em pausa</span></button>
      ${planTxt?`<button class="ini-kpi" data-k="plan"><b>${planTxt}</b><span>Planejamentos de ${monthName(S.month)}</span></button>`:""}
      ${can("cs")&&CSX.ok?(()=>{const tt=csClientes(),f=tt.filter(c=>csSituacao(c.id).col==="feito").length;return`<button class="ini-kpi" data-k="cs"><b>${tt.length?Math.round(f*100/tt.length):0}%</b><span>CS da rodada</span></button>`})():""}
    </div>
    <section class="sec"><div class="sechead"><h2>Pendências</h2><span class="count">${pend.length?`${pend.length} ${pend.length>1?"itens":"item"}`:"Nada pendente"}</span></div>
      ${pend.length?grupos.map(g=>`<h3 class="ini-g">${g}</h3><div class="ini-list">${pend.map((x,i)=>x.g!==g?"":`<button class="ini-item ${x.tom||""}" data-i="${i}"><div><div class="name">${esc(x.t)}</div><div class="pkg">${esc(x.sub)}</div></div><span class="seta">›</span></button>`).join("")}</div>`).join("")
        :`<div class="empty" style="padding:24px"><strong>Tudo em dia</strong>Nenhuma pendência agora.</div>`}
    </section>
    <div class="ini-cols">
      ${carga?`<section class="sec"><div class="sechead"><h2>Carga da equipe</h2><span class="count">clientes ativos e em iniciação</span></div>${carga}</section>`:""}
      <section class="sec"><div class="sechead"><h2>Clientes por segmento</h2></div>
        ${segs.map(([t,n])=>`<div class="ini-bar"><span>${esc(t)}</span><i><em style="width:${Math.round(n*100/smax)}%"></em></i><small>${n}</small></div>`).join("")||`<p class="hint">Nenhum cliente ativo.</p>`}
        ${saude?`<h3 class="ini-g" style="margin-top:18px">Saúde no CS</h3><div class="ini-chips">${saude}</div>`:""}</section>
    </div>`;
  m.querySelectorAll(".ini-item").forEach(b=>b.onclick=()=>{window.scrollTo(0,0);pend[+b.dataset.i].go()});
  m.querySelectorAll(".ini-kpi").forEach(b=>b.onclick=()=>{const k=b.dataset.k;
    if(k==="plan"){renderClients();if(can("planejamentos"))plGerarModal()}else if(k==="cs")renderCS();else{S.cfilter=k;renderClients()}});
  const nv=$("#iniNovo");if(nv)nv.onclick=()=>clientModal();
}
