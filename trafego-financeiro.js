/* =================== TRÁFEGO → FINANCEIRO / VERBA ===================
   Saldo pré-pago de cada cliente, ritmo de gasto contra a verba do mês e o atendimento do pedido de depósito.
   Regras vindas do sistema do gestor:
   - verba líquida = verba do mês − imposto da Meta (settings.trafego.imposto_meta, hoje 12,15%); diária ideal = líquida ÷ dias do mês (centavos cortados)
   - saldo zerado = acabou; até 10% da verba líquida (ou menos de 2 dias) = urgente; até 20% (ou menos de 5 dias) = programar
   - cartão: em dia enquanto roda; urgente quando o pagamento falha
   - atendimento (Avisei, Pix enviado, Aguardando...) se encerra sozinho quando cai um depósito depois dele */
const TF={d:null,carregando:false,filtro:"urgentes",ordem:"situacao",erro:null};
const TFSIT={
  acabou:{r:"Verba acabou",o:0,cor:"var(--danger,#d64545)"},
  falhou:{r:"Pagamento falhou",o:1,cor:"var(--danger,#d64545)"},
  urgente:{r:"Saldo crítico",o:2,cor:"var(--danger,#d64545)"},
  programar:{r:"Programar depósito",o:3,cor:"var(--warn)"},
  ok:{r:"Em dia",o:4,cor:"var(--ok)"},
  cartao:{r:"No cartão",o:5,cor:"var(--ok)"},
  sem_conta:{r:"Sem conta ligada",o:6,cor:"var(--muted)"},
  pausado:{r:"Cliente pausado",o:7,cor:"var(--muted)"},
  pausa:{r:"Em pausa combinada",o:8,cor:"var(--muted)"}};
const TFATEND={avisado:"Avisei o cliente",pix_enviado:"Pix enviado",aguardando:"Aguardando o cliente",prometido:"Prometeu depositar",
  sem_resposta:"Sem resposta",recusou:"Não quer depositar",pausa_acordada:"Pausa combinada",resolvida:"Resolvido"};
const TFFILTROS=[["urgentes","Urgentes"],["programar","Programar depósito"],["atend","Em atendimento"],["ok","Em dia"],["cartao","No cartão"],["semverba","Sem verba cadastrada"],["pausa","Em pausa"],["todas","Todos"]];
const TFORD={situacao:["Mais urgente primeiro",(a,b)=>TFSIT[a.s].o-TFSIT[b.s].o||(a.dias??1e9)-(b.dias??1e9)],
  dias:["Saldo acabando primeiro",(a,b)=>(a.dias??1e9)-(b.dias??1e9)],
  ritmo:["Gastando acima da verba",(a,b)=>(b.ritmo??-9)-(a.ritmo??-9)],
  verba:["Maior verba",(a,b)=>(+b.c.verba_meta||0)-(+a.c.verba_meta||0)],
  nome:["Nome (A a Z)",(a,b)=>String(a.c.nome).localeCompare(String(b.c.nome))]};
const tfCorta=v=>Math.floor(Number((v*100).toFixed(6)))/100;

function tfCalc(c,d){
  const imp=+d.imposto_meta||12.15,verba=+c.verba_meta||0,liq=verba>0?tfCorta(verba*(1-imp/100)):0,ideal=liq>0?tfCorta(liq/(+d.dias_mes||31)):0;
  const saldo=c.saldo==null?null:+c.saldo,m7=+c.media7_prepago||0,dias=saldo!=null&&m7>0?saldo/m7:null,pct=saldo!=null&&liq>0?saldo/liq*100:null;
  const ritmo=ideal>0&&+c.media7>0?(+c.media7-ideal)/ideal:null;
  const pz=trPausa(c.id);
  let s;
  if(pz)s="pausa";   // pausa combinada: fica fora da verba até a data de volta
  else if(c.fase==="pausado"&&!(+c.media7>0))s="pausado";   // pausado e sem gasto: não pede depósito
  else if(!+c.contas)s="sem_conta";
  else if(c.falha_em)s="falhou";
  else if(saldo==null)s="cartao";
  else if(saldo<=0)s="acabou";
  else if((pct!=null&&pct<=10)||(dias!=null&&dias<2))s="urgente";
  else if((pct!=null&&pct<=20)||(dias!=null&&dias<5))s="programar";
  else s="ok";
  const at=c.atend&&c.atend.situacao!=="resolvida"&&!pz&&!(c.atend.situacao==="pausa_acordada"&&TR.pausas&&(TR.pausas[c.id]||{}).volta_em)?c.atend:null;
  return{c,s,pz,liq,ideal,saldo,dias,pct,ritmo,at};
}
function tfPassa(x,f){
  if(x.s==="pausa"||f==="pausa")return x.s===f;
  switch(f){
    case"urgentes":return["acabou","falhou","urgente"].includes(x.s);
    case"programar":return x.s==="programar";
    case"atend":return!!x.at;
    case"ok":return x.s==="ok";
    case"cartao":return x.s==="cartao";
    case"semverba":return!(+x.c.verba_meta>0)&&+x.c.contas>0&&x.s!=="pausado";
    default:return true;
  }
}
function tfPode(){return!!(S.admin||(typeof can==="function"&&(can("trafego")||can("trafego_lider"))))}

function tfEstilo(){if($("#tf-style"))return;const st=document.createElement("style");st.id="tf-style";st.textContent=`
  .tf-kp{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:4px 0 14px}
  @media(max-width:860px){.tf-kp{grid-template-columns:repeat(2,minmax(0,1fr))}}
  .tf-kp>div{border:1px solid var(--line);background:var(--surface);border-radius:var(--r-md,14px);padding:13px 15px;animation:hxIn .45s var(--ease) both}
  .tf-kp>div:first-child{background:radial-gradient(120% 140% at 100% 0%,color-mix(in srgb,var(--accent) 26%,transparent),transparent 62%),var(--surface)}
  .tf-kp span{display:block;font-size:12.5px;color:var(--muted)}
  .tf-kp b{display:block;font-size:24px;font-weight:700;letter-spacing:-.02em;margin:3px 0 2px;font-variant-numeric:tabular-nums}
  .tf-kp small{font-size:12px;color:var(--muted)}
  .tf-barra{height:6px;border-radius:var(--r-sm,10px);background:var(--surface2);overflow:hidden;margin-top:7px;position:relative}
  .tf-barra i{display:block;height:100%;border-radius:var(--r-sm,10px);background:var(--accent)}
  .tf-barra em{position:absolute;top:-2px;bottom:-2px;width:2px;background:var(--text);opacity:.55}
  .tf-faixa{display:flex;gap:10px;align-items:center;border:1px solid color-mix(in srgb,var(--danger,#d64545) 45%,var(--line));background:color-mix(in srgb,var(--danger,#d64545) 10%,var(--surface));
    border-radius:var(--r-md,14px);padding:11px 15px;margin-bottom:12px;font-size:14px}
  .tf-faixa b{color:var(--danger,#d64545)}
  .tf-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
  .tf-chips button{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer}
  .tf-chips button[aria-pressed=true]{background:var(--text);color:var(--bg);border-color:var(--text)}
  .tf-chips button i{font-style:normal;opacity:.6;margin-left:4px}
  .tf-card{cursor:default;text-align:left}
  .tf-card .t b{cursor:pointer}
  .tf-card .t b:hover{text-decoration:underline}
  .tf-saldo{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
  .tf-saldo b{font-size:22px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
  .tf-saldo small{font-size:12.5px;color:var(--muted)}
  .tf-linha{font-size:12.5px;color:var(--muted);line-height:1.55}
  .tf-linha b{color:var(--text);font-weight:600}
  .tf-at{font-size:12.5px;border-radius:var(--r-sm,10px);padding:6px 9px;background:color-mix(in srgb,var(--accent) 12%,var(--surface2))}
  .tf-acoes{display:flex;gap:6px;flex-wrap:wrap;margin-top:2px}
  .tf-acoes button,.tf-acoes select{border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:var(--r-sm,10px);padding:6px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .tf-acoes button.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
  .tf-up{color:var(--danger,#d64545)}.tf-down{color:var(--warn)}`;document.head.appendChild(st)}

async function tfCarregar(){
  const{data,error}=await store.sb.rpc("trafego_financeiro");
  if(error)throw error;TF.d=data;TF.em=Date.now();
  // cliente pausado ou encerrado não entra na verba (nem nas urgentes)
  if(TF.d&&typeof trInativoId==="function")TF.d.clientes=(TF.d.clientes||[]).filter(c=>!(["pausado","encerrado"].includes(c.status)||trInativoId(c.id)));
}
function trTelaFinanceiro(el){
  tfEstilo();if(typeof trEstiloAba==="function")trEstiloAba();
  if(!TF.d||Date.now()-(TF.em||0)>5*60e3){
    if(!TF.d)el.innerHTML=`<div class="empty"><strong>Carregando o financeiro…</strong></div>`;
    if(!TF.carregando){TF.carregando=true;tfCarregar().then(()=>{TF.carregando=false;TF.erro=null;if(S.view==="trafego"&&TR.aba==="financeiro")trCorpo()})
      .catch(e=>{TF.carregando=false;TF.erro=String(e&&e.message||e);if(S.view==="trafego"&&TR.aba==="financeiro")el.innerHTML=`<div class="empty"><strong>Não foi possível abrir o financeiro</strong>${esc(TF.erro)}</div>`})}
    if(!TF.d)return;
  }
  tfPinta(el);
}
function tfPinta(el){
  const d=TF.d,f=TR.filtro.trim().toLowerCase(),dia=+String(d.hoje).slice(8,10),dm=+d.dias_mes||31;
  const tds=(d.clientes||[]).filter(c=>(!f||String(c.nome).toLowerCase().includes(f))
      &&(!TR.gestor||(TR.gestor==="sem"?!c.gestor:String(c.gestor||"").toLowerCase()===TR.gestor))).map(c=>tfCalc(c,d));
  const todos=tds.filter(x=>x.s!=="pausa"),lista=tds.filter(x=>tfPassa(x,TF.filtro)).sort((TFORD[TF.ordem]||TFORD.situacao)[1]);
  const conta=f=>tds.filter(x=>tfPassa(x,f)).length;
  const comVerba=todos.filter(x=>x.liq>0),verba=comVerba.reduce((s,x)=>s+(+x.c.verba_meta),0),liq=comVerba.reduce((s,x)=>s+x.liq,0);
  const gasto=todos.reduce((s,x)=>s+(+x.c.gasto_meta||0),0),gastoCV=comVerba.reduce((s,x)=>s+(+x.c.gasto_meta||0),0);
  const ideal=comVerba.reduce((s,x)=>s+x.ideal,0),real=comVerba.reduce((s,x)=>s+(+x.c.media7||0),0);
  const dep=todos.reduce((s,x)=>s+(+x.c.depositos_mes||0),0),ndep=todos.filter(x=>+x.c.depositos_mes>0).length;
  const acab=todos.filter(x=>x.s==="acabou"||x.s==="falhou");
  const usado=liq>0?gastoCV/liq*100:null,mesPct=dia/dm*100;
  const opt=(v,t,sel)=>`<option value="${esc(v)}" ${sel===v?"selected":""}>${esc(t)}</option>`;
  const dd=n=>{const k=Math.floor(n);return k<1?"menos de 1 dia":`~${k} dia${k===1?"":"s"}`};
  const pode=tfPode();
  el.innerHTML=`
    ${acab.length?`<div class="tf-faixa">⚠ <span><b>${acab.length} cliente${acab.length>1?"s":""}</b> com verba acabada ou pagamento falhando: ${acab.slice(0,6).map(x=>esc(x.c.nome)).join(", ")}${acab.length>6?"…":""}</span></div>`:""}
    <div class="tf-kp">
      <div><span>Verba Meta do mês</span><b>${liq>0?trR(verba):"—"}</b><small>${liq>0?`${trR(liq)} líquida · ${comVerba.length} clientes`:"Verbas ainda não cadastradas na AURIA"}</small></div>
      <div><span>Gasto Meta no mês</span><b>${trR(gasto)}</b><small>${usado!=null?`${Math.round(usado)}% da verba · ${Math.round(mesPct)}% do mês passou`:`dia ${dia} de ${dm}`}</small>
        ${usado!=null?`<div class="tf-barra" data-tip="Barra: quanto da verba líquida já foi gasto. Traço: quanto do mês já passou."><i style="width:${Math.min(100,usado).toFixed(0)}%"></i><em style="left:${mesPct.toFixed(0)}%"></em></div>`:""}</div>
      <div><span>Ritmo por dia</span><b>${trR(real)}</b><small>${ideal>0?`ideal ${trR(ideal)} por dia${real>ideal*1.1?` · <span class="tf-up">acima</span>`:real<ideal*.9?` · <span class="tf-down">abaixo</span>`:" · no ritmo"}`:"média dos últimos 7 dias"}</small></div>
      <div><span>Depósitos no mês</span><b>${trR(dep)}</b><small>${ndep===1?"1 cliente depositou":`${ndep} clientes depositaram`}</small></div>
    </div>
    <div class="tf-chips">${TFFILTROS.map(([k,r])=>`<button data-tff="${k}" aria-pressed="${TF.filtro===k}">${r}<i>${conta(k)}</i></button>`).join("")}</div>
    <div class="tra-filtros">
      <select class="in" id="tfGestor">${opt("","Todos os gestores",TR.gestor)}${TR.equipe.map(p=>opt(p.email,p.nome,TR.gestor)).join("")}${opt("sem","Sem gestor",TR.gestor)}</select>
      <select class="in" id="tfOrdem">${Object.entries(TFORD).map(([k,[t]])=>opt(k,"Ordenar: "+t,TF.ordem)).join("")}</select>
      <a href="#" id="tfMetas">Metas e verbas</a> <a href="#" id="tfAtualiza">Atualizar</a></div>
    ${lista.length?`<div class="tra-cards trc">${lista.map((x,i)=>tfCartao(x,i,pode,dd)).join("")}</div>`
      :`<div class="empty"><strong>${TF.filtro==="urgentes"?"Nenhuma verba urgente agora":"Nenhum cliente aqui"}</strong>${TF.filtro==="urgentes"?"Todos os saldos pré-pagos estão acima do limite.":"Troque o filtro acima."}</div>`}
    <p class="hint" style="margin-top:14px">Saldo lido do Meta de hora em hora. "Copiar pedido de Pix" copia a mensagem pronta para colar no grupo do cliente; depois registre o passo para todos saberem em que pé está. Quando o depósito cai, o atendimento se encerra sozinho.</p>`;
  el.querySelectorAll("[data-tff]").forEach(b=>b.onclick=()=>{TF.filtro=b.dataset.tff;tfPinta(el)});
  $("#tfGestor").onchange=e=>{TR.gestor=e.target.value;tfPinta(el)};
  $("#tfOrdem").onchange=e=>{TF.ordem=e.target.value;tfPinta(el)};
  $("#tfMetas").onclick=e=>{e.preventDefault();if(typeof trMetasAbrir==="function")trMetasAbrir()};
  $("#tfAtualiza").onclick=e=>{e.preventDefault();TF.em=0;trTelaFinanceiro(el)};
  el.querySelectorAll("[data-cli]").forEach(b=>b.onclick=()=>trPainel(b.dataset.cli));
  el.querySelectorAll("[data-pix]").forEach(b=>b.onclick=()=>tfCopiarPix(b.dataset.pix));
  el.querySelectorAll("[data-pausa]").forEach(b=>b.onclick=()=>trPausaAbrir(b.dataset.pausa));
  el.querySelectorAll("[data-passo]").forEach(s=>s.onchange=()=>{const v=s.value;s.value="";if(v)tfRegistrar(s.dataset.passo,v,el)});
}
function tfCartao(x,i,pode,dd){
  const c=x.c,st=TFSIT[x.s],cor=st.cor;
  const barra=x.saldo!=null&&(x.pct!=null||x.dias!=null)?`<div class="trc-saldo" data-tip="${x.pct!=null?`Saldo = ${Math.round(x.pct)}% da verba líquida do mês`:`~${Math.floor(x.dias)} dias no ritmo dos últimos 7 dias`}"><i style="width:${Math.max(3,Math.min(100,x.pct!=null?x.pct/40*100:x.dias/15*100)).toFixed(0)}%;background:${cor}"></i></div>`:"";
  const saldo=x.saldo!=null?`<div class="tf-saldo"><b style="color:${["acabou","urgente"].includes(x.s)?cor:"inherit"}">${trR(x.saldo)}</b><small>${x.saldo<=0?"os anúncios param até cair um depósito":x.dias!=null?`dura ${dd(x.dias)} (${trR(c.media7_prepago)}/dia)`:"sem gasto nos últimos 7 dias"}</small></div>`
    :x.s==="cartao"||x.s==="falhou"?`<div class="tf-saldo"><b>Cartão</b><small>${+c.fatura>0?`fatura aberta ${trR(c.fatura)}`:"sem fatura aberta"}${x.s==="falhou"?` · <span style="color:${cor}">falhou em ${new Date(c.falha_em).toLocaleDateString("pt-BR")}</span>`:""}</small></div>`
    :`<div class="tf-saldo"><small>Nenhuma conta de anúncio ligada</small></div>`;
  const verba=+c.verba_meta>0?`Verba <b>${trR(c.verba_meta)}</b>/mês · gasto <b>${trR(c.gasto_meta)}</b> (${Math.round((+c.gasto_meta||0)/x.liq*100)}%)<br>Ritmo <b>${trR(c.media7)}</b>/dia · ideal ${trR(x.ideal)}${x.ritmo!=null&&Math.abs(x.ritmo)>=.15?` <span class="${x.ritmo>0?"tf-up":"tf-down"}">${x.ritmo>0?"▲":"▼"}${Math.abs(Math.round(x.ritmo*100))}%</span>`:""}`
    :`Gasto no mês <b>${trR(c.gasto_meta)}</b> · ${trR(c.media7)}/dia · <span style="color:var(--warn)">verba não cadastrada</span>`;
  const ud=c.ultimo_deposito;
  const dep=ud?`Último depósito <b>${trR(ud.valor)}</b> em ${new Date(ud.em).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}${+c.depositos_mes>0?` · ${trR(c.depositos_mes)} no mês`:""}`:"";
  const at=x.at?`<div class="tf-at">📌 <b>${esc(TFATEND[x.at.situacao]||x.at.situacao)}</b> · ${new Date(x.at.em).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}${x.at.por?` · ${esc(typeof tdNomePessoa==="function"?tdNomePessoa(x.at.por):x.at.por)}`:""}${x.at.texto?` · ${esc(x.at.texto)}`:""}</div>`:"";
  const pede=["acabou","urgente","programar","falhou"].includes(x.s)||x.at;
  const acoes=x.pz?`<div class="tf-at">⏸ <b>Pausado até ${trDiaMes(x.pz.volta_em)}</b>${x.pz.texto?` · ${esc(x.pz.texto)}`:""}</div>${pode?`<div class="tf-acoes"><button data-pausa="${esc(c.id)}">Mudar pausa</button></div>`:""}`
    :pode&&+c.contas>0&&pede?`<div class="tf-acoes">${x.s!=="cartao"?`<button class="pri" data-pix="${esc(c.id)}">${x.s==="falhou"?"Copiar aviso do cartão":"Copiar pedido de Pix"}</button>`:""}
      <select data-passo="${esc(c.id)}" aria-label="Registrar passo do atendimento"><option value="">Registrar passo…</option>${Object.entries(TFATEND).map(([k,r])=>`<option value="${k}">${r}</option>`).join("")}</select></div>`:"";
  return`<div class="tra-card tf-card" style="--c:${cor};animation-delay:${Math.min(i,20)*25}ms">
    <div class="t"><b data-cli="${esc(c.id)}" title="Abrir o painel do cliente">${esc(c.nome)}</b><em class="tra-pill">${st.r}</em></div>
    ${saldo}${barra}
    <div class="tf-linha">${verba}${dep?`<br>${dep}`:""}</div>${at}${acoes}</div>`;
}
async function tfCopiarPix(id){
  const x=(TF.d.clientes||[]).find(c=>c.id===id);if(!x)return;
  const k=tfCalc(x,TF.d),valor=+x.verba_meta||0,nome=x.nome;
  const txt=k.s==="falhou"
    ?`Olá, tudo bem?\n\nA fatura da conta de anúncios do Meta (Facebook/Instagram) fechou, mas o pagamento no cartão não foi aprovado, e os anúncios ficam pausados até regularizar. Para voltar a rodar, dá para liberar o limite do cartão, cadastrar outra forma de pagamento ou fazer o pagamento via Pix. Se precisar, a gente ajuda por aqui!`
    :`Olá, tudo bem?\n\nPrecisamos renovar a verba dos anúncios de ${nome}! *Segue a chave Pix${valor>0?` no valor de ${trR(valor)}`:""} para depósito na Meta:*`;
  try{await navigator.clipboard.writeText(txt);toast(k.s==="falhou"?"Aviso copiado. Cole no grupo do cliente.":"Mensagem copiada. Cole no grupo e mande em seguida a chave Pix e o QR Code.")}
  catch(e){toast("Não foi possível copiar.")}
}
async function tfRegistrar(id,situacao,el){
  if(situacao==="pausa_acordada"){trPausaAbrir(id);return}
  let texto=null;
  if(["prometido","recusou"].includes(situacao)){texto=prompt(situacao==="prometido"?"Para quando o cliente prometeu? (opcional)":"Observação (opcional)")||null}
  const{error}=await store.sb.from("trafego_verba_atend").insert({client_id:id,plataforma:"meta",situacao,texto});
  if(error){toast("Não foi possível registrar: "+error.message);return}
  const c=(TF.d.clientes||[]).find(c=>c.id===id);
  if(c)c.atend={situacao,texto,por:(typeof glEmail==="function"&&glEmail())||null,em:new Date().toISOString()};
  toast(`Registrado: ${TFATEND[situacao]}`);tfPinta(el);
}

// Pausa combinada com o cliente: motivo e data de volta. Só registra na AURIA; não desliga nem liga campanha.
const TRPAUSA=["Sem verba agora","Férias ou recesso","Feirão","Pediu para pausar tudo","Ainda não começou","Outro"];
function trPausaAbrir(id){
  if(!tfPode())return;
  const c=trTodosCli().find(x=>x.id===id)||{},p=trPausa(id),tx=(p&&p.texto)||"",mot=TRPAUSA.find(m=>tx===m||tx.startsWith(m+": ")),obs=mot?tx.slice(mot.length+2):tx;
  const w=modal(`<h2>${p?"Mudar a pausa":"Combinar pausa"}</h2>
    <p class="sub" style="margin:-8px 0 14px">${esc(c.nome||"Cliente")} sai da verba, dos alertas e das tarefas da semana e volta sozinho na data. As campanhas não são mexidas.</p>
    <label class="field"><span>Volta em</span><input class="in" id="pzV" type="date" min="${tdSomaDias(tdHoje(),1)}" value="${esc(p?p.volta_em:"")}"></label>
    <label class="field"><span>Motivo</span><select class="in" id="pzM"><option value="">Escolha…</option>${TRPAUSA.map(m=>`<option ${m===mot||(!mot&&tx&&m==="Outro")?"selected":""}>${m}</option>`).join("")}</select></label>
    <label class="field"><span>Observação (opcional)</span><input class="in" id="pzO" maxlength="200" value="${esc(obs)}"></label>
    <div class="foot">${p?`<button class="btn danger" id="pzF">Encerrar pausa</button><span class="spacer"></span>`:""}<button class="btn ghost" id="pzX">Cancelar</button><button class="btn primary" id="pzOk">Salvar</button></div>`);
  const grava=async(linha,msg,b)=>{b.disabled=true;
    const{error}=await store.sb.from("trafego_verba_atend").insert({client_id:id,plataforma:"meta",...linha});
    if(error){b.disabled=false;toast("Não foi possível salvar: "+error.message,6000);return}
    TR.pausas=TR.pausas||{};TR.pausas[id]={client_id:id,texto:null,volta_em:null,...linha,por:(typeof glEmail==="function"&&glEmail())||null,em:new Date().toISOString()};
    const v=TF.d&&(TF.d.clientes||[]).find(x=>x.id===id);if(v)v.atend=TR.pausas[id];
    w.remove();toast(msg);if(typeof TRP!=="undefined"&&TRP.id===id)trpPinta();if(S.view==="trafego"){trCorpo();trAbasPinta()}};
  $("#pzX",w).onclick=()=>w.remove();
  const fim=$("#pzF",w);if(fim)fim.onclick=()=>grava({situacao:"resolvida",texto:"Pausa encerrada"},"Pausa encerrada. O cliente já voltou para a lista.",fim);
  $("#pzOk",w).onclick=e=>{const v=$("#pzV",w).value,m=$("#pzM",w).value,o=$("#pzO",w).value.trim();
    if(!v||v<=tdHoje()){toast("Escolha a data de volta, a partir de amanhã.");return}
    if(!m){toast("Escolha o motivo.");return}
    grava({situacao:"pausa_acordada",texto:m+(o?": "+o:""),volta_em:v},`Pausa registrada. Volta em ${trDiaMes(v)}.`,e.currentTarget)};
}
