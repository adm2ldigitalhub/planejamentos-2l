/* =================== TRÁFEGO → ESTOQUE e TRÁFEGO → GOOGLE (duas abas, mesmo arquivo) ===================
   Estoque (lojas de veículos com tráfego): cada loja tem um dia da semana para conferir o estoque com o cliente.
   O gestor copia a mensagem padrão para o grupo, confere e "dá baixa" — a loja é marcada sozinha na rotina da semana.
   Head/Sênior organiza os dias (ou distribui automático, equilibrando a semana).
   Meu Negócio: perfis do Google de cada cliente. Registrar a atualização (com os itens feitos) marca a rotina do Google;
   "Atualizado" fica em dia por 90 dias e depois volta para "Revisar". */
const TE={d:null,carregando:false,em:0,vis:"estoque",evis:"hoje",gf:"acao",abre:null,ord:"az",resp:null};
const TEDIA={1:"Segunda",2:"Terça",3:"Quarta",4:"Quinta",5:"Sexta",6:"Sábado"};
const TEGSIT={pegar_acesso:"Pegar acesso",precisa_inserir_fotos:"Precisa inserir fotos",a_atualizar:"A atualizar",atualizado:"Atualizado"};
const TEGEST={sem_perfil:{r:"Ligar o perfil",o:0,cor:"var(--danger,#d64545)"},pegar_acesso:{r:"Pegar acesso",o:1,cor:"var(--danger,#d64545)"},
  precisa_inserir_fotos:{r:"Precisa inserir fotos",o:2,cor:"var(--warn)"},a_atualizar:{r:"A atualizar",o:3,cor:"var(--warn)"},
  revisar:{r:"Revisar",o:4,cor:"var(--accent)"},em_dia:{r:"Em dia",o:5,cor:"var(--ok)"}};
const TEITENS=[["saude","Saúde do perfil (verificação, suspensão, alertas)"],["fotos","Fotos da loja / produtos"],["horario","Horário de funcionamento"],
  ["descricao","Descrição da empresa"],["categorias","Categorias"],["produtos","Produtos / serviços"],["postagem","Postagem no perfil"],
  ["avaliacoes","Respostas às avaliações"],["dados","Endereço, telefone e site"]];
function tePode(){return!!(S.admin||(typeof can==="function"&&(can("trafego")||can("trafego_lider"))))}
function teLider(){return!!(S.admin||(typeof can==="function"&&can("trafego_lider")))}
const teDiaHoje=()=>{const d=new Date(tdHoje()+"T12:00:00").getDay();return d===0?7:d};
const teDM=iso=>new Date(iso).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"});
const tePessoa=e=>typeof tdNomePessoa==="function"?tdNomePessoa(e):(e||"").split("@")[0];

function teEstilo(){if($("#te-style"))return;const st=document.createElement("style");st.id="te-style";st.textContent=`
  .te-linha{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;padding:11px 14px;border-bottom:1px solid var(--line)}
  .te-linha:last-child{border-bottom:0}
  .te-linha b.n{cursor:pointer}.te-linha b.n:hover{text-decoration:underline}
  .te-linha small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}
  .te-bloco{border:1px solid var(--line);background:var(--surface);border-radius:var(--r);overflow:hidden;margin-bottom:12px}
  .te-bloco>h4{margin:0;padding:11px 14px;border-bottom:1px solid var(--line);font-size:14px;display:flex;justify-content:space-between;gap:8px;background:var(--surface2)}
  .te-bt{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
  .te-bt button{border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:var(--r-sm,10px);padding:6px 11px;font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap}
  .te-bt button.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
  .te-ok{color:var(--ok);font-weight:600}
  .te-semana{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;align-items:start}
  .te-semana .te-linha{grid-template-columns:1fr;gap:7px;padding:10px 12px}
  .te-semana .te-bt{justify-content:flex-start}
  .te-semana .te-bloco>h4.hj{background:var(--accent-soft,var(--surface2));color:var(--accent)}
  .te-barra{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 12px}
  .te-barra .tr-sub{margin:0}
  .te-barra label{display:flex;gap:6px;align-items:center;font-size:13px;color:var(--muted);margin-left:auto}
  .te-barra select{width:auto;min-height:36px}
  .te-alerta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid color-mix(in srgb,var(--warn) 55%,transparent);background:color-mix(in srgb,var(--warn) 10%,var(--surface));border-radius:var(--r-md,14px);padding:10px 14px;margin:0 0 12px;font-size:13px}
  .te-alerta>div{flex:1;min-width:220px}.te-alerta b{color:var(--text)}.te-alerta small{display:block;color:var(--muted);margin-top:2px}
  .te-semdia{font-style:normal;font-size:12px;font-weight:600;color:color-mix(in srgb,var(--warn) 75%,var(--text));background:color-mix(in srgb,var(--warn) 16%,transparent);border-radius:999px;padding:2px 9px;display:inline-block;margin-top:3px}
  .te-dias{display:flex;gap:4px;flex-wrap:wrap}.te-dias select{border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:var(--r-xs,8px);padding:5px 8px;font:inherit;font-size:12px}
  .te-dias button{border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:var(--r-xs,8px);padding:5px 8px;font:inherit;font-size:12px;cursor:pointer;min-width:38px}
  .te-dias button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
  .te-form{display:grid;gap:8px;padding:12px 14px;background:var(--surface2);border-top:1px solid var(--line)}
  .te-form label{display:flex;gap:8px;align-items:center;font-size:13px}
  .te-form textarea,.te-form input[type=text],.te-form select{font:inherit;font-size:13px;border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:var(--r-sm,10px);padding:8px}
  .te-itens{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:4px 12px}`;document.head.appendChild(st)}

async function teCarregar(){const{data,error}=await store.sb.rpc("trafego_estoque_gmn");if(error)throw error;TE.d=data;TE.em=Date.now()}
function trTelaEstoque(el){
  teEstilo();if(typeof tfEstilo==="function")tfEstilo();if(typeof toEstilo==="function")toEstilo();
  if(!TE.d||Date.now()-TE.em>5*60e3){
    if(!TE.d)el.innerHTML=`<div class="empty"><strong>Carregando…</strong></div>`;
    if(!TE.carregando){TE.carregando=true;teCarregar().then(()=>{TE.carregando=false;if(S.view==="trafego"&&teAba())trCorpo()})
      .catch(e=>{TE.carregando=false;if(S.view==="trafego"&&teAba())el.innerHTML=`<div class="empty"><strong>Não foi possível abrir</strong>${esc(String(e&&e.message||e))}</div>`})}
    if(!TE.d)return;
  }
  tePinta(el);
}
// estoque filtra por quem cuida do estoque da loja; o Google, pelo gestor do cliente
function teFiltra(l,est){const f=TR.filtro.trim().toLowerCase(),q=est?TE.resp:TR.gestor;return l.filter(c=>{const p=String((est?c.resp:c.gestor)||"").toLowerCase();return(!f||String(c.nome).toLowerCase().includes(f))&&(!q||(q==="sem"?!p:p===q))})}
// a aba "Estoque" mostra o estoque e a aba "Google" mostra os perfis do Meu Negócio
const teAba=()=>TR.aba==="estoque"||TR.aba==="google";
function tePinta(el){
  const d=TE.d,est=TR.aba!=="google",eu=(typeof glEmail==="function"&&glEmail())||"";
  if(TE.resp==null)TE.resp=!teLider()&&trDaFuncao("estoque").includes(eu)?eu:"";
  const lojas=teFiltra(d.lojas||[],true);
  TE.vis=est?"estoque":"gmn";
  const gm=teFiltra(d.gmn||[]).map(teGEstado);
  el.innerHTML=`<div class="tr-subbar">
      <select class="in" id="teGestor" style="margin-left:auto;max-width:220px"><option value="">${est?"Todos os responsáveis":"Todos os gestores"}</option>${(est?TR.equipe.filter(p=>trDaFuncao("estoque").includes(p.email)):TR.equipe).map(p=>`<option value="${esc(p.email)}" ${(est?TE.resp:TR.gestor)===p.email?"selected":""}>${esc(p.nome)}</option>`).join("")}<option value="sem" ${(est?TE.resp:TR.gestor)==="sem"?"selected":""}>${est?"Sem responsável":"Sem gestor"}</option></select>
      <a href="#" id="teAtualiza" style="align-self:center">Atualizar</a></div><div id="teCorpo"></div>`;
  $("#teGestor").onchange=e=>{if(est)TE.resp=e.target.value;else TR.gestor=e.target.value;tePinta(el)};
  $("#teAtualiza").onclick=e=>{e.preventDefault();TE.em=0;trTelaEstoque(el)};
  const foco=typeof tdFocoLojas==="function"?tdFocoLojas():null; // veio de uma demanda: só as lojas dela
  if(foco)el.querySelector(".tr-subbar").style.display="none";
  const c=$("#teCorpo");c.innerHTML=TE.vis==="gmn"?teGmn(gm):foco?teEstoque((d.lojas||[]).filter(l=>foco.has(l.id)),true):teEstoque(lojas);
  if(typeof tdFocoPinta==="function")tdFocoPinta();
  c.querySelectorAll("[data-cli]").forEach(b=>b.onclick=e=>{e.preventDefault();trPainel(b.dataset.cli)});
  teLiga(c,el);
}

/* ---------- Estoque ---------- */
function teEstoque(lojas,foco){
  const d=TE.d,hd=teDiaHoje(),pode=tePode(),lider=teLider();
  const feitas=lojas.filter(l=>l.baixa),comDia=lojas.filter(l=>l.dia),semDia=lojas.filter(l=>!l.dia);
  const hoje=comDia.filter(l=>l.dia===hd),atras=comDia.filter(l=>l.dia<hd&&!l.baixa);
  const evis=[["hoje",`Hoje${hd<=6?` (${TEDIA[hd]})`:""}`],["semana","Semana"],...(lider?[["organizar","Organizar dias"]]:[])];
  const linha=l=>{const st=l.baixa?`<span class="te-ok">✓ Feita</span> por ${esc(tePessoa(l.baixa.por))} ${teDM(l.baixa.em)}${l.baixa.obs?` · ${esc(l.baixa.obs)}`:""}`
      :!l.dia?"Sem dia definido":l.dia<hd?`<span style="color:var(--danger,#d64545);font-weight:600">Atrasada</span> · era ${TEDIA[l.dia].toLowerCase()}`:l.dia===hd?`<span style="color:var(--warn);font-weight:600">Hoje</span>`:TEDIA[l.dia];
    return`<div class="te-linha"><div><b class="n" data-cli="${esc(l.id)}">${esc(l.nome)}</b><small>${st}${l.resp?` · ${esc(tePessoa(l.resp))}`:""}</small></div>
      <div class="te-bt">${pode?`<button data-carros="${esc(l.id)}">Veículos</button>`:""}${pode&&!l.baixa?`<button class="pri" data-baixa="${esc(l.id)}">Dar baixa</button>`:""}
        ${pode&&l.baixa?`<button data-desfaz="${esc(l.id)}">Desfazer</button>`:""}</div></div>
      ${TE.abre===l.id?`<div class="te-form"><label style="display:block">Observação (opcional)<br><input type="text" id="teObs" placeholder="Ex.: vendeu o Onix, entrou uma CB 500" style="width:100%"></label>
        <div class="te-bt" style="justify-content:flex-start"><button class="pri" data-confirma="${esc(l.id)}">Confirmar baixa</button><button data-cancela>Cancelar</button></div></div>`:""}`};
  if(foco)return`<div class="te-bloco">${[...lojas].sort((a,b)=>(!!a.baixa-!!b.baixa)||String(a.nome).localeCompare(b.nome,"pt-BR")).map(linha).join("")||`<div class="te-linha"><small>Nenhuma loja</small></div>`}</div>`;
  // ordem escolhida pela pessoa (A a Z, por dia, pendentes primeiro, por gestor, sem dia primeiro)
  const az=(a,b)=>String(a.nome).localeCompare(String(b.nome),"pt-BR");
  const ordena=ls=>[...ls].sort((a,b)=>TE.ord==="dia"?((a.dia||9)-(b.dia||9))||az(a,b)
    :TE.ord==="semdia"?((!!a.dia)-(!!b.dia))||((a.dia||9)-(b.dia||9))||az(a,b)
    :TE.ord==="pend"?((!!a.baixa)-(!!b.baixa))||az(a,b)
    :TE.ord==="gestor"?String(a.resp?tePessoa(a.resp):"~").localeCompare(String(b.resp?tePessoa(b.resp):"~"),"pt-BR")||az(a,b)
    :az(a,b));
  const ords=TE.evis==="organizar"?[["az","A a Z"],["dia","Por dia"],["semdia","Sem dia primeiro"],["gestor","Por responsável"]]
    :[["az","A a Z"],["pend","Pendentes primeiro"],["gestor","Por responsável"]];
  if(!ords.some(o=>o[0]===TE.ord))TE.ord="az";
  const alerta=semDia.length?`<div class="te-alerta"><span aria-hidden="true">⚠️</span><div><b>${semDia.length} loja${semDia.length>1?"s":""} sem dia para conferir o estoque</b>
      <small>${semDia.map(l=>esc(l.nome)).join(", ")}</small></div>${lider&&TE.evis!=="organizar"?`<div class="te-bt"><button data-tee="organizar">Definir os dias</button></div>`:lider?"":`<small>O Head/Sênior escolhe o dia.</small>`}</div>`:"";
  let corpo="";
  if(TE.evis==="semana"){
    corpo=`${alerta}<div class="te-semana">${[1,2,3,4,5].map(k=>{const ls=ordena(comDia.filter(l=>l.dia===k));return`<div class="te-bloco"><h4${k===hd?' class="hj"':""}><span>${TEDIA[k]}${k===hd?" · hoje":""}</span><span>${ls.filter(l=>l.baixa).length}/${ls.length}</span></h4>
      ${ls.map(linha).join("")||`<div class="te-linha"><small>Nenhuma loja</small></div>`}</div>`}).join("")}</div>
      ${comDia.some(l=>l.dia===6)?`<div class="te-bloco"><h4><span>Sábado</span></h4>${ordena(comDia.filter(l=>l.dia===6)).map(linha).join("")}</div>`:""}`;
  }else if(TE.evis==="organizar"&&lider){
    const cont=k=>lojas.filter(l=>l.dia===k).length;
    corpo=`${alerta}<div class="tra-sec"><h3>Organizar os dias</h3><span>${[1,2,3,4,5].map(k=>`${TEDIA[k].slice(0,3)} ${cont(k)}`).join(" · ")}${semDia.length?` · <b>${semDia.length} sem dia</b>`:""} · ${trDaFuncao("estoque").map(e=>`${esc(tePessoa(e).split(" ")[0])} ${(d.lojas||[]).filter(l=>l.resp===e).length}`).join(" · ")}</span></div>
      ${semDia.length?`<div class="te-bt" style="justify-content:flex-start;margin-bottom:10px"><button class="pri" id="teDistribui">Distribuir as ${semDia.length} lojas sem dia (equilibra a semana)</button></div>`:""}
      <div class="te-bloco">${ordena(lojas).map(l=>`<div class="te-linha"><div><b class="n" data-cli="${esc(l.id)}">${esc(l.nome)}</b>${l.dia?`<small>${TEDIA[l.dia]}</small>`:`<em class="te-semdia">⚠ Sem dia para conferir</em>`}</div>
        <div class="te-dias"><select data-resp="${esc(l.id)}" aria-label="Responsável pelo estoque"><option value="">Dividir sozinho</option>${trDaFuncao("estoque").map(e=>`<option value="${esc(e)}" ${l.resp===e?"selected":""}>${esc(tePessoa(e).split(" ")[0])}</option>`).join("")}</select>${[1,2,3,4,5,6].map(k=>`<button data-dia="${k}" data-loja="${esc(l.id)}" aria-pressed="${l.dia===k}">${TEDIA[k].slice(0,3)}</button>`).join("")}</div></div>`).join("")}</div>`;
  }else{
    const lista=[...atras,...hoje].sort((a,b)=>(!!a.baixa-!!b.baixa)||a.dia-b.dia||String(a.nome).localeCompare(b.nome));
    corpo=`<div class="te-bloco"><h4><span>${hd>6?"Domingo: sem estoque hoje":"Para atualizar hoje"}${atras.length?` + ${atras.length} atrasada${atras.length>1?"s":""} da semana`:""}</span><span>${hoje.filter(l=>l.baixa).length}/${hoje.length} de hoje</span></h4>
      ${lista.map(linha).join("")||`<div class="te-linha"><small>Nada para hoje. ${hd<=5?"":"Bom descanso!"}</small></div>`}</div>
      ${alerta}`;
  }
  return`<div class="tf-kp">
      <div><span>Hoje</span><b>${hoje.length}</b><small>${hoje.filter(l=>l.baixa).length} feita${hoje.filter(l=>l.baixa).length===1?"":"s"}</small></div>
      <div><span>Atrasadas</span><b style="${atras.length?"color:var(--danger,#d64545)":""}">${atras.length}</b><small>desta semana</small></div>
      <div><span>Feitas na semana</span><b>${feitas.length}</b><small>de ${comDia.length} lojas com dia</small></div>
      <div><span>Sem dia</span><b>${semDia.length}</b><small>esperando o Head/Sênior</small></div></div>
    <div class="te-barra"><div class="tr-sub">${evis.map(([k,r])=>`<button data-tee="${k}" aria-pressed="${TE.evis===k}">${r}</button>`).join("")}</div>
      ${TE.evis!=="hoje"?`<label>Ordenar <select class="in" id="teOrd">${ords.map(([k,r])=>`<option value="${k}" ${TE.ord===k?"selected":""}>${r}</option>`).join("")}</select></label>`:""}</div>
    ${corpo}
    <p class="hint" style="margin-top:12px">Lojas de veículos com tráfego. "Veículos" mostra o estoque cadastrado da loja (que vai para o catálogo do Meta), os veículos que estão nos anúncios, a comparação com o site e a lista para o grupo da loja. "Vendido" tira o veículo do estoque e, se ainda tiver anúncio ativo, abre a demanda para pausar. Ao dar baixa, a loja é marcada sozinha na rotina "Atualização de estoque" da semana.</p>`;
}
function teMensagem(){return"Olá! Tudo bem? 🚗\n\nHoje é dia da atualização semanal do estoque aqui da 2L. Para manter os anúncios sempre certinhos, pode me confirmar:\n• algum veículo foi vendido ou saiu do estoque?\n• entrou algum veículo novo que devemos anunciar?\n• teve mudança de preço ou de oferta?\n\nAssim que você responder, já atualizamos as campanhas. Obrigado!"}

/* ---------- Meu Negócio ---------- */
function teGEstado(c){
  const u=c.ultima,rev=+TE.d.revisao_dias||90;let e,prox=null;
  if(!(c.perfis||[]).length)e="sem_perfil";
  else if(!u)e="a_atualizar";
  else if(u.situacao!=="atualizado")e=u.situacao;
  else{prox=new Date(new Date(u.em).getTime()+rev*864e5);e=prox<=new Date()?"revisar":"em_dia"}
  return{c,e,prox};
}
function teGmn(gm){
  const pode=tePode(),cont=k=>gm.filter(x=>x.e===k).length;
  const lista=gm.filter(x=>TE.gf==="todos"||(TE.gf==="acao"?x.e!=="em_dia":TE.gf===x.e)).sort((a,b)=>TEGEST[a.e].o-TEGEST[b.e].o||String(a.c.nome).localeCompare(b.c.nome));
  const it=Object.fromEntries(TEITENS);
  return`<div class="tf-kp">${["sem_perfil","pegar_acesso","a_atualizar","em_dia"].map(k=>`<div><span>${TEGEST[k].r}</span><b style="color:${cont(k)&&k!=="em_dia"?TEGEST[k].cor:"inherit"}">${k==="a_atualizar"?cont(k)+cont("precisa_inserir_fotos")+cont("revisar"):cont(k)}</b><small>${k==="a_atualizar"?"inclui fotos e revisões":k==="em_dia"?"atualizados há menos de 90 dias":k==="sem_perfil"?"sem perfil ligado":"a 2L ainda não administra"}</small></div>`).join("")}</div>
    <div class="tf-chips">${[["acao","Precisa de ação"],...Object.keys(TEGEST).map(k=>[k,TEGEST[k].r]),["todos","Todos"]].map(([k,r])=>`<button data-teg="${k}" aria-pressed="${TE.gf===k}">${r}<i>${k==="acao"?gm.filter(x=>x.e!=="em_dia").length:k==="todos"?gm.length:cont(k)}</i></button>`).join("")}</div>
    <div class="te-bloco">${lista.map(({c,e,prox})=>{const u=c.ultima;
      return`<div class="te-linha" style="border-left:4px solid ${TEGEST[e].cor}"><div><b class="n" data-cli="${esc(c.id)}">${esc(c.nome)}</b> <em class="tra-pill" style="--c:${TEGEST[e].cor}">${TEGEST[e].r}</em>
        <small>${(c.perfis||[]).length?c.perfis.map(p=>esc(p.titulo)+(p.endereco?` (${esc(p.endereco)})`:"")).join(" · "):"Nenhum perfil ligado"}</small>
        <small>${u?`Último registro: <b>${esc(TEGSIT[u.situacao])}</b> por ${esc(tePessoa(u.por))} em ${teDM(u.em)}${(u.itens||[]).length?` · ${u.itens.map(i=>esc((it[i]||i).split(" (")[0])).join(", ")}`:""}${u.obs?` · ${esc(u.obs)}`:""}`:"Nenhuma atualização registrada"}${prox?` · revisar em ${prox.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}`:""}</small></div>
        <div class="te-bt">${pode?`${(c.perfis||[]).length?"":`<button data-perfil="${esc(c.id)}">Ligar perfil</button>`}<button class="${(c.perfis||[]).length?"pri":""}" data-gmn="${esc(c.id)}">Registrar</button>`:""}</div></div>
        ${TE.abre==="g"+c.id?teFormGmn(c):TE.abre==="p"+c.id?teFormPerfil(c):""}`}).join("")||`<div class="te-linha"><small>Nenhum cliente neste filtro.</small></div>`}</div>
    <p class="hint" style="margin-top:12px">Clientes ativos com tráfego ou com perfil ligado. "Atualizado" fica em dia por 90 dias e depois volta para "Revisar". Registrar marca o cliente na rotina "Verificação do Google" da semana.</p>`;
}
function teFormGmn(c){return`<div class="te-form">
  <label>Situação <select id="teGSit">${Object.entries(TEGSIT).map(([k,r])=>`<option value="${k}" ${k==="atualizado"?"selected":""}>${r}</option>`).join("")}</select></label>
  <div class="te-itens">${TEITENS.map(([k,r])=>`<label><input type="checkbox" data-item="${k}"> ${esc(r)}</label>`).join("")}</div>
  <textarea id="teGObs" rows="2" placeholder="Observação (opcional)"></textarea>
  <div class="te-bt" style="justify-content:flex-start"><button class="pri" data-gsalva="${esc(c.id)}">Salvar registro</button><button data-cancela>Cancelar</button></div></div>`}
function teFormPerfil(c){return`<div class="te-form">
  <input type="text" id="tePTit" placeholder="Nome do perfil no Google (como aparece no Maps)">
  <input type="text" id="tePEnd" placeholder="Endereço (opcional)">
  <div class="te-bt" style="justify-content:flex-start"><button class="pri" data-psalva="${esc(c.id)}">Ligar perfil</button><button data-cancela>Cancelar</button></div></div>`}

/* ---------- ações ---------- */
function teLiga(c,el){
  const re=()=>tePinta(el),acha=id=>(TE.d.lojas||[]).find(l=>l.id===id);
  c.querySelectorAll("[data-tee]").forEach(b=>b.onclick=()=>{TE.evis=b.dataset.tee;TE.abre=null;re()});
  const ord=c.querySelector("#teOrd");if(ord)ord.onchange=e=>{TE.ord=e.target.value;re()};
  c.querySelectorAll("[data-teg]").forEach(b=>b.onclick=()=>{TE.gf=b.dataset.teg;TE.abre=null;re()});
  c.querySelectorAll("[data-cancela]").forEach(b=>b.onclick=()=>{TE.abre=null;re()});
  c.querySelectorAll("[data-carros]").forEach(b=>b.onclick=()=>{const l=acha(b.dataset.carros);teCarros(b.dataset.carros,l?l.nome:"")});
  c.querySelectorAll("[data-msg]").forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(teMensagem());toast("Mensagem copiada. Cole no grupo da loja.")}catch(e){toast("Não foi possível copiar.")}});
  c.querySelectorAll("[data-baixa]").forEach(b=>b.onclick=()=>{TE.abre=b.dataset.baixa;re();setTimeout(()=>{const i=$("#teObs");if(i)i.focus()},30)});
  c.querySelectorAll("[data-confirma]").forEach(b=>b.onclick=async()=>{
    const id=b.dataset.confirma,obs=($("#teObs")||{}).value||"";b.disabled=true;
    const{data,error}=await store.sb.from("trafego_estoque_baixa").insert({client_id:id,semana:TE.d.semana,obs:obs.trim()||null}).select().single();
    if(error){b.disabled=false;toast("Não foi possível dar baixa: "+error.message,6000);return}
    const l=acha(id);if(l)l.baixa={id:data.id,obs:data.obs,por:data.feito_por,em:data.feito_em};
    TE.abre=null;if(typeof TD!=="undefined")TD.lista=null;toast("Baixa registrada.");re();
  });
  c.querySelectorAll("[data-desfaz]").forEach(b=>b.onclick=async()=>{
    const l=acha(b.dataset.desfaz);if(!l||!l.baixa)return;
    const{error}=await store.sb.from("trafego_estoque_baixa").delete().eq("id",l.baixa.id);
    if(error){toast("Não foi possível desfazer: "+error.message,6000);return}
    l.baixa=null;if(typeof TD!=="undefined")TD.lista=null;toast("Baixa desfeita.");re();
  });
  c.querySelectorAll("[data-dia]").forEach(b=>b.onclick=async()=>{
    const id=b.dataset.loja,dia=+b.dataset.dia,l=acha(id);if(!l)return;const novo=l.dia===dia?null:dia;
    const{error}=await store.sb.from("trafego_cliente").upsert({client_id:id,dia_estoque:novo,atualizado_em:new Date().toISOString(),atualizado_por:(typeof glEmail==="function"&&glEmail())||null},{onConflict:"client_id"});
    if(error){toast("Não foi possível salvar: "+error.message,6000);return}
    l.dia=novo;re();
  });
  c.querySelectorAll("[data-resp]").forEach(b=>b.onchange=async()=>{
    const l=acha(b.dataset.resp),novo=b.value||null;if(!l)return;
    const{error}=await store.sb.from("trafego_cliente").upsert({client_id:l.id,resp_estoque:novo,atualizado_em:new Date().toISOString(),atualizado_por:(typeof glEmail==="function"&&glEmail())||null},{onConflict:"client_id"});
    if(error){toast("Não foi possível salvar: "+error.message,6000);b.value=l.resp||"";return}
    l.resp=novo;toast(novo?"Responsável trocado. Vale para as próximas tarefas.":"O robô escolhe na próxima vez que criar as tarefas.");re();
  });
  const dist=$("#teDistribui");if(dist)dist.onclick=async()=>{
    const lojas=TE.d.lojas||[],sem=lojas.filter(l=>!l.dia),n={1:0,2:0,3:0,4:0,5:0};lojas.forEach(l=>{if(n[l.dia]!=null)n[l.dia]++});
    if(!confirm(`Distribuir ${sem.length} loja(s) sem dia entre segunda e sexta, sempre no dia com menos lojas?`))return;
    dist.disabled=true;let erro=null;
    for(const l of sem){const k=[1,2,3,4,5].sort((a,b)=>n[a]-n[b]||a-b)[0];
      const{error}=await store.sb.from("trafego_cliente").upsert({client_id:l.id,dia_estoque:k,atualizado_em:new Date().toISOString(),atualizado_por:(typeof glEmail==="function"&&glEmail())||null},{onConflict:"client_id"});
      if(error){erro=error;break}l.dia=k;n[k]++}
    toast(erro?"Parou com erro: "+erro.message:"Dias distribuídos.");re();
  };
  c.querySelectorAll("[data-gmn]").forEach(b=>b.onclick=()=>{TE.abre=TE.abre==="g"+b.dataset.gmn?null:"g"+b.dataset.gmn;re()});
  c.querySelectorAll("[data-perfil]").forEach(b=>b.onclick=()=>{TE.abre="p"+b.dataset.perfil;re();setTimeout(()=>{const i=$("#tePTit");if(i)i.focus()},30)});
  c.querySelectorAll("[data-gsalva]").forEach(b=>b.onclick=async()=>{
    const id=b.dataset.gsalva,f=b.closest(".te-form"),situacao=f.querySelector("#teGSit").value,itens=[...f.querySelectorAll("[data-item]:checked")].map(i=>i.dataset.item),obs=f.querySelector("#teGObs").value.trim()||null;
    if(situacao==="atualizado"&&!itens.length){toast("Marque o que foi atualizado.");return}
    b.disabled=true;
    const{data,error}=await store.sb.from("trafego_gmn_atual").insert({client_id:id,situacao,itens,obs}).select().single();
    if(error){b.disabled=false;toast("Não foi possível salvar: "+error.message,6000);return}
    const g=(TE.d.gmn||[]).find(x=>x.id===id);if(g)g.ultima={situacao,itens,obs,por:data.feito_por,em:data.feito_em};
    TE.abre=null;if(typeof TD!=="undefined")TD.lista=null;toast("Registro salvo.");re();
  });
  c.querySelectorAll("[data-psalva]").forEach(b=>b.onclick=async()=>{
    const id=b.dataset.psalva,f=b.closest(".te-form"),titulo=f.querySelector("#tePTit").value.trim(),endereco=f.querySelector("#tePEnd").value.trim()||null;
    if(!titulo){toast("Escreva o nome do perfil.");return}
    b.disabled=true;
    const{data,error}=await store.sb.from("trafego_gmn_perfil").insert({client_id:id,titulo,endereco}).select().single();
    if(error){b.disabled=false;toast("Não foi possível ligar: "+error.message,6000);return}
    const g=(TE.d.gmn||[]).find(x=>x.id===id);if(g)g.perfis=[...(g.perfis||[]),{id:data.id,titulo,endereco}];
    TE.abre=null;toast("Perfil ligado.");re();
  });
}

/* ---------- Veículos da loja (agente Estoque) ----------
   Estoque = veículos cadastrados na AURIA (pela equipe; depois também pela postagem da social media). É o que vai para o catálogo do Meta.
   Nos anúncios = veículos lidos dos nomes dos anúncios ativos do Meta.
   Site = só a balança: mostra o que está a mais ou a menos, não muda nada. */
function teListaMsg(cs){const h=new Date().getHours(),oi=h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
  return`${oi}, pessoal! Tudo bem?\n\nFizemos uma conferência nos anúncios e, abaixo, segue a relação dos veículos identificados nas campanhas:\n\n*VEÍCULOS*\n`
    +cs.map((c,i)=>`${i+1}. ${c.nome}`).join("\n")+`\n\nPor favor, fazer a conferência de todos esses veículos e verificar se está tudo em ordem.`}
const teReais=v=>v==null||v===""?"":Number(v).toLocaleString("pt-BR",{style:"currency",currency:"BRL",maximumFractionDigits:0});
const teNum=s=>{s=String(s||"").replace(/[^\d,]/g,"").replace(",",".");return s?Math.round(Number(s)):""};
const teKm=v=>v==null||v===""?"":Number(v).toLocaleString("pt-BR")+" km";
function teFormVeiculo(v){v=v||{};const op=(id,ls,val)=>`<select class="in" id="${id}">${ls.map(([k,r])=>`<option value="${esc(k)}" ${String(val||"")===k?"selected":""}>${esc(r)}</option>`).join("")}</select>`;
  const fotos=(v.fotos||[]);
  return`<div class="te-bloco" id="teVF" style="padding:12px 14px;display:grid;gap:8px">
    <b>${v.id?"Editar veículo":"Cadastrar veículo"}</b>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px">
      <label class="field"><span>Tipo</span>${op("tvTipo",[["carro","Carro"],["moto","Moto"],["outro","Outro"]],v.tipo||"carro")}</label>
      <label class="field"><span>Marca</span><input class="in" id="tvMarca" value="${esc(v.marca||"")}" placeholder="Fiat"></label>
      <label class="field"><span>Modelo *</span><input class="in" id="tvModelo" value="${esc(v.modelo||"")}" placeholder="Argo"></label>
      <label class="field"><span>Versão</span><input class="in" id="tvVersao" value="${esc(v.versao||"")}" placeholder="Drive 1.0"></label>
      <label class="field"><span>Ano *</span><input class="in" id="tvAno" inputmode="numeric" value="${esc(v.ano||"")}" placeholder="2022"></label>
      <label class="field"><span>Preço</span><input class="in" id="tvPreco" inputmode="numeric" value="${v.preco!=null?esc(teReais(v.preco)):""}" placeholder="R$ 62.900"></label>
      <label class="field"><span>Km</span><input class="in" id="tvKm" inputmode="numeric" value="${v.km!=null?esc(Number(v.km).toLocaleString("pt-BR")):""}" placeholder="45.000"></label>
      <label class="field"><span>Cor</span><input class="in" id="tvCor" value="${esc(v.cor||"")}" placeholder="Branco"></label>
      <label class="field"><span>Câmbio</span>${op("tvCambio",[["","—"],["Manual","Manual"],["Automático","Automático"]],v.cambio)}</label>
      <label class="field"><span>Combustível</span>${op("tvComb",[["","—"],["Flex","Flex"],["Gasolina","Gasolina"],["Diesel","Diesel"],["Elétrico","Elétrico"],["Híbrido","Híbrido"]],v.combustivel)}</label>
    </div>
    <label class="field"><span>Descrição (opcional)</span><textarea class="in" id="tvDesc" rows="2">${esc(v.descricao||"")}</textarea></label>
    <label class="field"><span>Link do post no Instagram (opcional)</span><input class="in" id="tvPost" value="${esc(v.post_url||"")}" placeholder="https://www.instagram.com/p/..."></label>
    <div class="field"><span>Fotos (a primeira é a capa no catálogo)</span>
      <div id="tvFotos" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0">${fotos.map((u,i)=>`<span style="position:relative"><img src="${esc(u)}" alt="" style="width:72px;height:54px;object-fit:cover;border-radius:6px;border:1px solid var(--line)"><button data-tvtira="${i}" title="Tirar" style="position:absolute;top:-6px;right:-6px;border:0;border-radius:50%;width:20px;height:20px;cursor:pointer;background:var(--danger,#d64545);color:#fff;font-size:12px;line-height:20px;padding:0">×</button></span>`).join("")||`<small class="sub">Nenhuma foto ainda.</small>`}</div>
      <input type="file" id="tvArq" accept="image/*" multiple></div>
    <div class="te-bt" style="justify-content:flex-start"><button class="pri" id="tvSalva">${v.id?"Salvar":"Cadastrar"}</button><button id="tvCancela">Cancelar</button>
      ${v.id&&!v.catalogo_item?`<button id="tvApaga" style="margin-left:auto">Apagar (cadastrei errado)</button>`:""}</div></div>`}

async function teCarros(id,nome){
  const w=modal(`<h2>Veículos · ${esc(nome)}</h2><div id="teCB"><p class="sub">Carregando…</p></div>`);
  const sheet=$(".sheet",w);if(sheet)sheet.style.width="min(820px,96vw)";
  let est=[],ads=[],cat=null,site=null,busca="",aba="estoque",lendo=false,form=null,fotos=[];
  const carrega=async()=>{const{data,error}=await store.sb.rpc("trafego_estoque_veiculos",{p_client:id});if(error)throw error;est=(data&&data.cadastro)||[];ads=(data&&data.anuncios)||[];cat=(data&&data.catalogo)||null};
  const carregaSite=async()=>{try{const{data}=await store.sb.from("trafego_estoque_site").select("url,lido_em,erro,carros").eq("client_id",id).maybeSingle();site=data||null}catch(e){site=null}};
  try{await Promise.all([carrega(),carregaSite()])}catch(e){$("#teCB",w).innerHTML=`<p class="sub">Não foi possível abrir: ${esc(e.message||e)}</p>`;return}
  if(!est.length)aba="anuncios";
  const pinta=()=>{
    const aVenda=est.filter(v=>v.situacao==="a_venda"),vendEst=est.filter(v=>v.situacao==="vendido");
    const adsAtivos=ads.filter(c=>!c.vendido&&c.anuncios>0),adsVend=ads.filter(c=>c.vendido);
    /* estoque x anúncios: qual veículo do estoque tem anúncio e qual anúncio não está no estoque */
    const ce=teCruza(aVenda.map(v=>({nome:v.nome,v})),adsAtivos.map(a=>({nome:a.nome,ano:teAno(a.nome),a})));
    const semAnuncio=new Set(ce.semSite.map(x=>x.v.id));
    const foraEst=new Set(est.length?ce.semAnuncio.map(x=>x.a.chave):[]);
    /* referência da balança do site: o estoque (se já tem cadastro) ou os anúncios */
    const ref=est.length?aVenda.map(v=>({nome:v.nome})):adsAtivos.map(c=>({nome:c.nome}));
    const temSite=site&&(site.carros||[]).length,cz=temSite?teCruza(ref.map(r=>({...r})),site.carros):null;
    const f=busca.toLowerCase(),filtra=l=>l.filter(c=>!f||String(c.nome).toLowerCase().includes(f));
    const quando=site&&site.lido_em?new Date(site.lido_em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"";
    const abas=[["estoque",`Estoque${aVenda.length?` <i>${aVenda.length}</i>`:""}`],["anuncios",`Nos anúncios${adsAtivos.length?` <i>${adsAtivos.length}</i>`:""}`],["site",`Site (balança)${cz&&(cz.semSite.length+cz.semAnuncio.length)?` <i>${cz.semSite.length+cz.semAnuncio.length}</i>`:""}`],["msg","Mensagem do grupo"]];
    let corpo="";
    if(aba==="estoque"){
      const lin=v=>`<div class="te-linha"><div style="display:flex;gap:10px;align-items:center">${(v.fotos||[])[0]?`<img src="${esc(v.fotos[0])}" alt="" style="width:64px;height:48px;object-fit:cover;border-radius:6px;flex:none">`:""}<div><b>${esc(v.nome)}</b>${v.tipo==="moto"?` <em class="tra-pill">Moto</em>`:""}
          <small>${[teReais(v.preco),teKm(v.km),v.cor,v.cambio].filter(Boolean).map(esc).join(" · ")||"Sem preço e km"}</small>
          <small>${v.situacao==="vendido"?`<span style="color:var(--danger,#d64545);font-weight:600">Vendido</span> ${v.vendido_em?teDM(v.vendido_em):""}${v.vendido_por?" por "+esc(tePessoa(v.vendido_por)):""}`
            :`${semAnuncio.has(v.id)?`<span style="color:var(--warn);font-weight:600">Sem anúncio ativo</span>`:`<span class="te-ok">Nos anúncios ✓</span>`}${(v.fotos||[]).length?"":` · <span style="color:var(--warn)">sem foto</span>`}${v.preco==null?` · <span style="color:var(--warn)">sem preço</span>`:""}`}${v.situacao!=="vendido"&&cat?(v.catalogo_item&&!v.catalogo_erro?` · <span class="te-ok">No catálogo ✓</span>`:v.catalogo_erro?` · <span style="color:var(--warn)" title="${esc(v.catalogo_erro)}">Catálogo: ${esc(v.catalogo_erro)}</span>`:` · <span style="color:var(--muted,#888)">indo para o catálogo…</span>`):""}${v.origem==="post"?" · veio do post":""}${v.post_url?` · <a href="${esc(v.post_url)}" target="_blank" rel="noopener noreferrer">post</a>`:""}</small></div></div>
        <div class="te-bt">${v.situacao==="vendido"?`<button data-evolta="${esc(v.id)}">Voltou à venda</button>`:`<button data-eedita="${esc(v.id)}">Editar</button><button data-evend="${esc(v.id)}">Vendido</button>`}</div></div>`;
      corpo=`${form?teFormVeiculo(form):`<div class="te-bt" style="justify-content:flex-start;margin-bottom:8px"><button class="pri" id="teNovo">+ Cadastrar veículo</button></div>`}
        ${est.length?`<input class="in" id="teBusca" placeholder="Buscar veículo (ex.: corolla 2019)" value="${esc(busca)}" style="margin-bottom:8px">
        <div class="te-bloco" style="max-height:46vh;overflow:auto">${filtra([...aVenda,...vendEst]).map(lin).join("")||`<div class="te-linha"><small>Nenhum veículo.</small></div>`}</div>`
        :`<p class="sub">Nenhum veículo cadastrado ainda. O estoque cadastrado aqui é o que vai para o catálogo do Meta. Dá para cadastrar um a um ou, na aba "Nos anúncios", usar "Cadastrar" nos veículos que já estão rodando.</p>`}
        <p class="hint">"Vendido" tira o veículo do estoque na hora. Se ainda tiver anúncio ativo dele, abre a demanda para pausar (e fecha sozinha quando nenhum estiver ativo).</p>`;
    }else if(aba==="anuncios"){
      const lin=c=>`<div class="te-linha"><div><b>${esc(c.nome)}</b>
          <small>${foraEst.has(c.chave)?`<span style="color:var(--warn);font-weight:600">Não está no estoque</span> · `:""}${c.vendido?`<span style="color:var(--danger,#d64545);font-weight:600">Vendido</span> ${c.vendido_em?teDM(c.vendido_em):""}${c.vendido_por?" por "+esc(tePessoa(c.vendido_por)):""} · `:""}${c.anuncios?`${c.anuncios} anúncio${c.anuncios>1?"s":""} ativo${c.anuncios>1?"s":""}${c.vendido?" (falta pausar)":""}`:c.vendido?"anúncios já pausados ✓":"sem anúncio ativo"}${(c.campanhas||[]).length>1?` · em ${c.campanhas.length} campanhas`:""}</small></div>
        <div class="te-bt">${!c.vendido&&(foraEst.has(c.chave)||!est.length)?`<button data-ecad="${esc(c.chave)}">Cadastrar</button>`:""}${c.vendido?`<button data-volta="${esc(c.chave)}">Voltou à venda</button>`:`<button data-vend="${esc(c.chave)}">Vendido</button>`}</div></div>`;
      corpo=`<p class="sub" style="margin:0 0 8px">${adsAtivos.length} veículo${adsAtivos.length===1?"":"s"} nos anúncios ativos do Meta (lidos pelo nome do anúncio, que precisa ter o ano).${est.length&&foraEst.size?` <b>${foraEst.size} não ${foraEst.size>1?"estão":"está"} no estoque cadastrado.</b>`:""}</p>
        <input class="in" id="teBusca" placeholder="Buscar veículo" value="${esc(busca)}" style="margin-bottom:8px">
        <div class="te-bloco" style="max-height:50vh;overflow:auto">${filtra([...adsVend,...adsAtivos.filter(c=>foraEst.has(c.chave)),...adsAtivos.filter(c=>!foraEst.has(c.chave))]).map(lin).join("")||`<div class="te-linha"><small>Nenhum veículo nos anúncios.</small></div>`}</div>`;
    }else if(aba==="site"){
      const base=est.length?"estoque":"anúncios";
      corpo=!site?`<p class="sub">O site desta loja ainda não está ligado à AURIA. Para ligar, peça na conversa do agente Estoque (é uma linha nova com o endereço do site).</p>`
        :`<div class="te-bloco"><div class="te-linha"><div><b>Site da loja · ${temSite?`${site.carros.length} veículos, lido em ${quando}`:"ainda não lido"}</b>
            <small>Só a balança: compara o site com ${est.length?"o estoque cadastrado":"os veículos dos anúncios (ainda não há estoque cadastrado)"}. Não muda nada sozinho.</small>
            ${site.erro?`<small style="color:var(--danger,#d64545)">Última leitura falhou: ${esc(site.erro)}</small>`:""}</div>
            <div class="te-bt"><a href="${esc(site.url)}" target="_blank" rel="noopener noreferrer" style="align-self:center">Abrir o site</a><button id="teLeSite" ${lendo?"disabled":""}>${lendo?"Lendo…":"Ler agora"}</button></div></div>
          ${cz?`<div class="te-linha" style="display:block"><b>${cz.semAnuncio.length?`${cz.semAnuncio.length} no site e não no ${base}`:`Tudo do site está no ${base} ✓`}</b>
              ${cz.semAnuncio.length?`<ul style="margin:6px 0 0 18px;padding:0">${cz.semAnuncio.map(c=>`<li><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.nome)}</a>${c.preco?` · ${esc(c.preco)}`:""}</li>`).join("")}</ul>`:""}</div>
            <div class="te-linha" style="display:block"><b>${cz.semSite.length?`${cz.semSite.length} no ${base} e não no site`:`Tudo do ${base} está no site ✓`}</b>
              ${cz.semSite.length?`<small>Pode ter vendido: confira com a loja.</small><ul style="margin:6px 0 0 18px;padding:0">${cz.semSite.map(c=>`<li>${esc(c.nome)}</li>`).join("")}</ul>`:""}</div>`:""}
          <div class="te-linha"><small>Lido todo dia às 6h30. A comparação é pelo modelo e ano; versões muito parecidas podem passar.</small></div></div>`;
    }else{
      const lista=est.length?aVenda:adsAtivos;
      corpo=lista.length?`<label class="field"><span>Mensagem da conferência para o grupo da loja (${est.length?"estoque cadastrado":"veículos dos anúncios"})</span><textarea class="in" id="teMsgT" rows="10" style="font-size:13px">${esc(teListaMsg(lista))}</textarea></label>
        <div class="te-bt" style="justify-content:flex-start;margin-top:6px"><button class="pri" id="teCopia">Copiar mensagem</button></div>`:`<p class="sub">Nenhum veículo para listar.</p>`;
    }
    $("#teCB",w).innerHTML=`<div class="tr-sub" style="margin-bottom:12px">${abas.map(([k,r])=>`<button data-eaba="${k}" aria-pressed="${aba===k}">${r}</button>`).join("")}</div>${corpo}
      <div class="foot"><button class="btn ghost" id="teFecha">Fechar</button></div>`;
    liga();
  };
  const recarrega=async()=>{try{await carrega()}catch(e){}if(typeof TD!=="undefined")TD.lista=null;pinta()};
  const liga=()=>{
    $("#teFecha",w).onclick=()=>w.remove();
    w.querySelectorAll("[data-eaba]").forEach(b=>b.onclick=()=>{aba=b.dataset.eaba;busca="";pinta()});
    const bu=$("#teBusca",w);if(bu)bu.oninput=e=>{busca=e.target.value;pinta();const n=$("#teBusca",w);n.focus();n.setSelectionRange(busca.length,busca.length)};
    const cp=$("#teCopia",w);if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText($("#teMsgT",w).value);toast("Mensagem copiada. Cole no grupo da loja.")}catch(e){$("#teMsgT",w).select();toast("Selecionei o texto: copie com Ctrl+C.")}};
    const ls=$("#teLeSite",w);if(ls)ls.onclick=async()=>{lendo=true;pinta();
      const{data,error}=await store.sb.functions.invoke("trafego-estoque-site",{body:{cliente_id:id}});
      const r=data&&data.resultado&&data.resultado[0];
      toast(error?"Não foi possível ler o site: "+error.message:r&&r.ok?`Site lido: ${r.carros} veículos.`:"O site não respondeu: "+((r&&r.erro)||"tente de novo"),6000);
      await carregaSite();lendo=false;pinta()};
    /* formulário */
    const nv=$("#teNovo",w);if(nv)nv.onclick=()=>{form={};fotos=[];pinta()};
    w.querySelectorAll("[data-eedita]").forEach(b=>b.onclick=()=>{form=est.find(v=>v.id===b.dataset.eedita)||null;fotos=[...((form&&form.fotos)||[])];pinta()});
    w.querySelectorAll("[data-ecad]").forEach(b=>b.onclick=()=>{const c=ads.find(x=>x.chave===b.dataset.ecad);if(!c)return;
      const ano=teAno(c.nome),sem=String(c.nome).replace(/\s*[-–]\s*[^-–]*$/,m=>/\d{4}/.test(m)?m:"").replace(new RegExp("\\b"+ano+"\\b(\\s*/\\s*\\d{2,4})?"),"").replace(/\s+/g," ").trim();
      const pal=sem.split(" "),marca=TEMARCA.has(String(pal[0]||"").toLowerCase())?pal.shift():"";
      form={marca,modelo:pal.shift()||"",versao:pal.join(" "),ano,anuncio_chave:c.chave};fotos=[];aba="estoque";pinta()});
    const fv=$("#teVF",w);if(!fv)return;
    const pintaFotos=()=>{const keep={};["tvTipo","tvMarca","tvModelo","tvVersao","tvAno","tvPreco","tvKm","tvCor","tvCambio","tvComb","tvDesc","tvPost"].forEach(k=>{const e=$("#"+k,w);if(e)keep[k]=e.value});
      form={...form,fotos};pinta();Object.entries(keep).forEach(([k,v])=>{const e=$("#"+k,w);if(e)e.value=v})};
    w.querySelectorAll("[data-tvtira]").forEach(b=>b.onclick=()=>{fotos.splice(+b.dataset.tvtira,1);pintaFotos()});
    $("#tvArq",w).onchange=async e=>{const arqs=[...e.target.files];if(!arqs.length)return;toast(`Enviando ${arqs.length} foto(s)…`);
      for(const a of arqs){const ext=(a.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
        const path=`veiculos/${id}/${crypto.randomUUID()}.${ext}`;
        const{error}=await store.sb.storage.from("artes").upload(path,a,{contentType:a.type||"image/jpeg",cacheControl:"31536000"});
        if(error){toast("Não foi possível enviar a foto: "+error.message,6000);break}
        fotos.push(store.sb.storage.from("artes").getPublicUrl(path).data.publicUrl)}
      pintaFotos()};
    $("#tvCancela",w).onclick=()=>{form=null;pinta()};
    const ap=$("#tvApaga",w);if(ap)ap.onclick=async()=>{if(!confirm(`Apagar "${form.nome}" do estoque? Use só se cadastrou errado; se vendeu, use "Vendido".`))return;
      const{error}=await store.sb.rpc("trafego_veiculo_apagar",{p_id:form.id});if(error){toast("Não foi possível apagar: "+error.message,6000);return}
      form=null;toast("Veículo apagado.");recarrega()};
    $("#tvSalva",w).onclick=async ev=>{const g=k=>($("#"+k,w)||{}).value||"";
      const p={tipo:g("tvTipo"),marca:g("tvMarca"),modelo:g("tvModelo"),versao:g("tvVersao"),ano:teNum(g("tvAno"))||null,preco:teNum(g("tvPreco")),km:teNum(g("tvKm")),
        cor:g("tvCor"),cambio:g("tvCambio"),combustivel:g("tvComb"),descricao:g("tvDesc"),post_url:g("tvPost"),fotos,anuncio_chave:form.anuncio_chave||""};
      if(!p.modelo.trim()||!p.ano){toast("Preencha pelo menos o modelo e o ano.");return}
      if(p.ano<1950||p.ano>new Date().getFullYear()+1){toast("Confira o ano.");return}
      ev.target.disabled=true;
      const{error}=await store.sb.rpc("trafego_veiculo_salvar",{p_client:id,p_id:form.id||null,p});
      if(error){ev.target.disabled=false;toast("Não foi possível salvar: "+error.message,6000);return}
      toast(form.id?"Veículo atualizado.":"Veículo cadastrado.");form=null;fotos=[];recarrega()};
  };
  /* vendido / voltou à venda (estoque e anúncios) */
  w.addEventListener("click",async e=>{const b=e.target.closest("[data-evend],[data-evolta],[data-vend],[data-volta]");if(!b||b.disabled)return;
    const vendido=!!(b.dataset.evend||b.dataset.vend);let ch,nm,anuncio=null;
    if(b.dataset.evend||b.dataset.evolta){const v=est.find(x=>x.id===(b.dataset.evend||b.dataset.evolta));if(!v)return;ch=v.chave;nm=v.nome;
      if(vendido){const casou=ads.filter(c=>!c.vendido&&c.anuncios>0).find(a=>teCruza([{nome:v.nome}],[{nome:a.nome,ano:teAno(a.nome)}]).semSite.length===0);
        anuncio=v.anuncio_chave||(casou?casou.chave:null)}}
    else{ch=b.dataset.vend||b.dataset.volta;const c=ads.find(x=>x.chave===ch);nm=c?c.nome:ch}
    if(vendido&&!confirm(`Marcar "${nm}" como vendido? Sai do estoque na hora${anuncio||b.dataset.vend?" e, se tiver anúncio ativo, abre a demanda para pausar":""}.`))return;
    if(!vendido&&!confirm(`"${nm}" voltou a ficar à venda? A demanda de pausar, se aberta, é cancelada.`))return;
    b.disabled=true;
    const{data,error}=await store.sb.rpc("trafego_veiculo_marcar",{p_client:id,p_chave:ch,p_vendido:vendido,p_anuncio:anuncio});
    if(error){b.disabled=false;toast("Não foi possível marcar: "+error.message,6000);return}
    toast(vendido?(data&&data.demanda?`Marcado vendido. Demanda aberta para pausar ${data.anuncios} anúncio(s).`:"Marcado vendido."):"Voltou à venda.",6000);
    recarrega()});
  pinta();
}

/* ---------- Site x anúncios: compara pelo modelo e ano (os nomes são escritos de jeitos diferentes) ---------- */
const TEMARCA=new Set("chevrolet gm fiat volkswagen vw ford honda hyundai toyota bmw audi mercedes benz renault nissan jeep peugeot citroen mitsubishi kia chery caoa land rover ram dodge mini volvo suzuki yamaha kawasaki triumph harley davidson porsche jaguar gwm byd jac lifan chrysler subaru lexus sea doo".split(" "));
const TEGEN=new Set("flex manual automatico automatica aut automatizado tiptronic cvt tb turbo bi biturbo mpi mi msi mpfi tsi tdi tfsi tgdi cgi thp evo fire 8v 12v 16v 24v 4p 2p 3p 5p cd cs ce gasolina diesel die total totalflex 4x4 4x2 4motion 4matic quattro awd hatch sedan na de da do com km cv prata branco preto cinza vermelho azul garantia fabrica".split(" "));
function teTokens(s){
  const t=String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/×/g,"x")
    .replace(/\b([a-z]{3,})[\s-]+(\d{1,2})\b(?![.,]\d)/g,"$1$2")   /* "tiggo 8" vira "tiggo8"; "1.6" não */
    .replace(/[^a-z0-9]+/g," ").trim().split(" ").filter(Boolean);
  const out=new Set();
  t.forEach((w,i)=>{if(/^(19[5-9]\d|20[0-3]\d)$/.test(w))return;if(/^\d{1,2}$/.test(w))return;
    const n=t[i+1];if(n&&/^[a-z]{1,2}$/.test(w)&&!TEMARCA.has(w)&&/^[a-z]+$/.test(n)&&!TEGEN.has(n))out.add(w+n);  /* "t cross", "cr v" */
    if(!TEGEN.has(w))out.add(w)});
  return out;
}
function teAno(s){const m=String(s||"").match(/(?:^|\D)(19[5-9]\d|20[0-3]\d)(?!\d)/g);return m?+m[m.length-1].replace(/\D/g,""):null}
function teParecido(a,b){if(a===b)return true;const n=Math.min(a.length,b.length);return n>=5&&/[a-z]/.test(a)&&(a.startsWith(b)||b.startsWith(a))}
function teModelo(t){for(const x of t)if(/[a-z]/.test(x)&&!TEMARCA.has(x)&&x.length>1)return x;return null}
const teTem=(t,x)=>{for(const y of t)if(teParecido(x,y))return true;return false};
function teNota(ta,aa,tb,ab){
  if(aa&&ab&&Math.abs(aa-ab)>1)return 0;
  const ma=teModelo(ta),mb=teModelo(tb);
  if(!(ma&&teTem(tb,ma))&&!(mb&&teTem(ta,mb)))return 0;
  let modelo=0,num=0,marca=0;
  for(const x of ta){let ok=false;for(const y of tb)if(teParecido(x,y)){ok=true;break}
    if(!ok)continue;if(TEMARCA.has(x))marca++;else if(/[a-z]/.test(x))modelo++;else num++}
  if(!modelo&&!(num&&marca))return 0;
  return modelo*2+num+marca*0.5+(aa&&ab&&aa===ab?1:0);
}
/* liga cada carro dos anúncios ao carro mais parecido do site; o que sobra dos dois lados é o que importa */
function teCruza(anuncios,site){
  const S=site.map(c=>({c,t:teTokens(c.nome),a:c.ano||teAno(c.nome),usado:false}));
  const semSite=[];
  for(const ad of anuncios){const t=teTokens(ad.nome),a=teAno(ad.nome);let best=null,bn=0;
    for(const s of S){const n=teNota(t,a,s.t,s.a);if(n>bn||n===bn&&n>0&&best&&best.usado&&!s.usado){bn=n;best=s}}
    if(best){best.usado=true;ad.site=best.c}else semSite.push(ad)}
  return{semSite,semAnuncio:S.filter(s=>!s.usado).map(s=>s.c)};
}
