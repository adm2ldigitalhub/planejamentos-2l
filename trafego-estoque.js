/* =================== TRÁFEGO → ESTOQUE E GOOGLE ===================
   Estoque (lojas de veículos com tráfego): cada loja tem um dia da semana para conferir o estoque com o cliente.
   O gestor copia a mensagem padrão para o grupo, confere e "dá baixa" — a loja é marcada sozinha na rotina da semana.
   Head/Sênior organiza os dias (ou distribui automático, equilibrando a semana).
   Meu Negócio: perfis do Google de cada cliente. Registrar a atualização (com os itens feitos) marca a rotina do Google;
   "Atualizado" fica em dia por 90 dias e depois volta para "Revisar". */
const TE={d:null,carregando:false,em:0,vis:"estoque",evis:"hoje",gf:"acao",abre:null};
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
  .te-semana{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}
  @media(max-width:900px){.te-semana{grid-template-columns:1fr}}
  .te-dias{display:flex;gap:4px}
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
    if(!TE.carregando){TE.carregando=true;teCarregar().then(()=>{TE.carregando=false;if(S.view==="trafego"&&TR.aba==="estoque")trCorpo()})
      .catch(e=>{TE.carregando=false;if(S.view==="trafego"&&TR.aba==="estoque")el.innerHTML=`<div class="empty"><strong>Não foi possível abrir</strong>${esc(String(e&&e.message||e))}</div>`})}
    if(!TE.d)return;
  }
  tePinta(el);
}
function teFiltra(l){const f=TR.filtro.trim().toLowerCase();return l.filter(c=>(!f||String(c.nome).toLowerCase().includes(f))&&(!TR.gestor||(TR.gestor==="sem"?!c.gestor:String(c.gestor||"").toLowerCase()===TR.gestor)))}
function tePinta(el){
  const d=TE.d,lojas=teFiltra(d.lojas||[]),hd=teDiaHoje();
  const pend=lojas.filter(l=>!l.baixa&&l.dia&&l.dia<=hd).length,gm=teFiltra(d.gmn||[]).map(teGEstado),acao=gm.filter(x=>x.e!=="em_dia").length;
  el.innerHTML=`<div class="tf-chips"><button data-tev="estoque" aria-pressed="${TE.vis==="estoque"}">Estoque${pend?`<i>${pend}</i>`:""}</button>
      <button data-tev="gmn" aria-pressed="${TE.vis==="gmn"}">Meu Negócio (Google)${acao?`<i>${acao}</i>`:""}</button>
      <select class="in" id="teGestor" style="margin-left:auto;max-width:220px"><option value="">Todos os gestores</option>${TR.equipe.map(p=>`<option value="${esc(p.email)}" ${TR.gestor===p.email?"selected":""}>${esc(p.nome)}</option>`).join("")}<option value="sem" ${TR.gestor==="sem"?"selected":""}>Sem gestor</option></select>
      <a href="#" id="teAtualiza" style="align-self:center">Atualizar</a></div><div id="teCorpo"></div>`;
  el.querySelectorAll("[data-tev]").forEach(b=>b.onclick=()=>{TE.vis=b.dataset.tev;TE.abre=null;tePinta(el)});
  $("#teGestor").onchange=e=>{TR.gestor=e.target.value;tePinta(el)};
  $("#teAtualiza").onclick=e=>{e.preventDefault();TE.em=0;trTelaEstoque(el)};
  const c=$("#teCorpo");c.innerHTML=TE.vis==="gmn"?teGmn(gm):teEstoque(lojas);
  c.querySelectorAll("[data-cli]").forEach(b=>b.onclick=e=>{e.preventDefault();trPainel(b.dataset.cli)});
  teLiga(c,el);
}

/* ---------- Estoque ---------- */
function teEstoque(lojas){
  const d=TE.d,hd=teDiaHoje(),pode=tePode(),lider=teLider();
  const feitas=lojas.filter(l=>l.baixa),comDia=lojas.filter(l=>l.dia),semDia=lojas.filter(l=>!l.dia);
  const hoje=comDia.filter(l=>l.dia===hd),atras=comDia.filter(l=>l.dia<hd&&!l.baixa);
  const evis=[["hoje",`Hoje${hd<=6?` (${TEDIA[hd]})`:""}`],["semana","Semana"],...(lider?[["organizar","Organizar dias"]]:[])];
  const linha=l=>{const st=l.baixa?`<span class="te-ok">✓ Feita</span> por ${esc(tePessoa(l.baixa.por))} ${teDM(l.baixa.em)}${l.baixa.obs?` · ${esc(l.baixa.obs)}`:""}`
      :!l.dia?"Sem dia definido":l.dia<hd?`<span style="color:var(--danger,#d64545);font-weight:600">Atrasada</span> · era ${TEDIA[l.dia].toLowerCase()}`:l.dia===hd?`<span style="color:var(--warn);font-weight:600">Hoje</span>`:TEDIA[l.dia];
    return`<div class="te-linha"><div><b class="n" data-cli="${esc(l.id)}">${esc(l.nome)}</b><small>${st}${l.gestor?` · ${esc(tePessoa(l.gestor))}`:""}</small></div>
      <div class="te-bt">${pode?`<button data-carros="${esc(l.id)}">Carros e mensagem</button>`:""}${pode&&!l.baixa?`<button class="pri" data-baixa="${esc(l.id)}">Dar baixa</button>`:""}
        ${pode&&l.baixa?`<button data-desfaz="${esc(l.id)}">Desfazer</button>`:""}</div></div>
      ${TE.abre===l.id?`<div class="te-form"><label style="display:block">Observação (opcional)<br><input type="text" id="teObs" placeholder="Ex.: vendeu o Onix, entrou um Corolla" style="width:100%"></label>
        <div class="te-bt" style="justify-content:flex-start"><button class="pri" data-confirma="${esc(l.id)}">Confirmar baixa</button><button data-cancela>Cancelar</button></div></div>`:""}`};
  let corpo="";
  if(TE.evis==="semana"){
    corpo=`<div class="te-semana">${[1,2,3,4,5].map(k=>{const ls=comDia.filter(l=>l.dia===k);return`<div class="te-bloco"><h4><span>${TEDIA[k]}${k===hd?" · hoje":""}</span><span>${ls.filter(l=>l.baixa).length}/${ls.length}</span></h4>
      ${ls.map(linha).join("")||`<div class="te-linha"><small>Nenhuma loja</small></div>`}</div>`}).join("")}</div>
      ${comDia.some(l=>l.dia===6)?`<div class="te-bloco"><h4><span>Sábado</span></h4>${comDia.filter(l=>l.dia===6).map(linha).join("")}</div>`:""}`;
  }else if(TE.evis==="organizar"&&lider){
    const cont=k=>lojas.filter(l=>l.dia===k).length;
    corpo=`<div class="tra-sec"><h3>Organizar os dias</h3><span>${[1,2,3,4,5].map(k=>`${TEDIA[k].slice(0,3)} ${cont(k)}`).join(" · ")}${semDia.length?` · <b>${semDia.length} sem dia</b>`:""}</span></div>
      ${semDia.length?`<div class="te-bt" style="justify-content:flex-start;margin-bottom:10px"><button class="pri" id="teDistribui">Distribuir as ${semDia.length} lojas sem dia (equilibra a semana)</button></div>`:""}
      <div class="te-bloco">${lojas.map(l=>`<div class="te-linha"><div><b class="n" data-cli="${esc(l.id)}">${esc(l.nome)}</b><small>${l.dia?TEDIA[l.dia]:"Sem dia"}</small></div>
        <div class="te-dias">${[1,2,3,4,5,6].map(k=>`<button data-dia="${k}" data-loja="${esc(l.id)}" aria-pressed="${l.dia===k}">${TEDIA[k].slice(0,3)}</button>`).join("")}</div></div>`).join("")}</div>`;
  }else{
    const lista=[...atras,...hoje].sort((a,b)=>(!!a.baixa-!!b.baixa)||a.dia-b.dia||String(a.nome).localeCompare(b.nome));
    corpo=`<div class="te-bloco"><h4><span>${hd>6?"Domingo: sem estoque hoje":"Para atualizar hoje"}${atras.length?` + ${atras.length} atrasada${atras.length>1?"s":""} da semana`:""}</span><span>${hoje.filter(l=>l.baixa).length}/${hoje.length} de hoje</span></h4>
      ${lista.map(linha).join("")||`<div class="te-linha"><small>Nada para hoje. ${hd<=5?"":"Bom descanso!"}</small></div>`}</div>
      ${semDia.length?`<div class="te-bloco"><h4><span>Sem dia definido</span><span>${semDia.length}</span></h4><div class="te-linha"><small>${lider?'Escolha o dia em "Organizar dias".':"O Head/Sênior escolhe o dia de cada loja."} ${semDia.map(l=>esc(l.nome)).join(", ")}</small></div></div>`:""}`;
  }
  return`<div class="tf-kp">
      <div><span>Hoje</span><b>${hoje.length}</b><small>${hoje.filter(l=>l.baixa).length} feita${hoje.filter(l=>l.baixa).length===1?"":"s"}</small></div>
      <div><span>Atrasadas</span><b style="${atras.length?"color:var(--danger,#d64545)":""}">${atras.length}</b><small>desta semana</small></div>
      <div><span>Feitas na semana</span><b>${feitas.length}</b><small>de ${comDia.length} lojas com dia</small></div>
      <div><span>Sem dia</span><b>${semDia.length}</b><small>esperando o Head/Sênior</small></div></div>
    <div class="tf-chips">${evis.map(([k,r])=>`<button data-tee="${k}" aria-pressed="${TE.evis===k}">${r}</button>`).join("")}</div>
    ${corpo}
    <p class="hint" style="margin-top:12px">Lojas de veículos com tráfego. "Carros e mensagem" mostra os carros que estão nos anúncios, monta a lista para o grupo da loja e marca o carro vendido (abre a demanda para pausar os anúncios dele). Ao dar baixa, a loja é marcada sozinha na rotina "Atualização de estoque" da semana.</p>`;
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

/* ---------- Carros nos anúncios (agente Estoque) ---------- */
function teListaMsg(cs){const h=new Date().getHours(),oi=h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
  return`${oi}, pessoal! Tudo bem?\n\nFizemos uma conferência nos anúncios e, abaixo, segue a relação dos veículos identificados nas campanhas:\n\n*VEÍCULOS*\n`
    +cs.map((c,i)=>`${i+1}. ${c.nome}`).join("\n")+`\n\nPor favor, fazer a conferência de todos esses veículos e verificar se está tudo em ordem.`}
async function teCarros(id,nome){
  const w=modal(`<h2>Carros nos anúncios · ${esc(nome)}</h2><div id="teCB"><p class="sub">Lendo os anúncios…</p></div>`);
  const sheet=$(".sheet",w);if(sheet)sheet.style.width="min(760px,96vw)";
  const carrega=async()=>{const{data,error}=await store.sb.rpc("trafego_estoque_carros",{p_client:id});if(error)throw error;return data||[]};
  let cs,busca="",site=null,lendo=false;
  const carregaSite=async()=>{try{const{data}=await store.sb.from("trafego_estoque_site").select("url,lido_em,erro,carros").eq("client_id",id).maybeSingle();site=data||null}catch(e){site=null}};
  await carregaSite();
  try{cs=await carrega()}catch(e){$("#teCB",w).innerHTML=`<p class="sub">Não foi possível ler: ${esc(e.message||e)}</p>`;return}
  const pinta=()=>{
    const ativos=cs.filter(c=>!c.vendido&&c.anuncios>0),vend=cs.filter(c=>c.vendido),f=busca.toLowerCase();
    const temSite=site&&(site.carros||[]).length,cz=temSite?teCruza(ativos.map(c=>({nome:c.nome,c})),site.carros):null;
    const fora=new Set(cz?cz.semSite.map(x=>x.c.chave):[]);
    const quando=site&&site.lido_em?new Date(site.lido_em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"";
    const blocoSite=!site?"":`<div class="te-bloco" style="margin-bottom:10px"><h4><span>Site da loja · ${temSite?`${site.carros.length} carros, lido em ${quando}`:"ainda não lido"}</span></h4>
      ${site.erro?`<div class="te-linha"><small style="color:var(--danger,#d64545)">Última leitura falhou: ${esc(site.erro)}</small></div>`:""}
      ${cz?`<div class="te-linha"><div><b>${fora.size?`${fora.size} carro${fora.size>1?"s":""} anunciado${fora.size>1?"s":""} que não ${fora.size>1?"estão":"está"} no site`:"Todos os carros anunciados estão no site ✓"}</b>
        <small>${fora.size?"Pode ter vendido: confira com a loja e, se vendeu, clique em Vendido. Aparecem primeiro na lista abaixo.":"A comparação é pelo modelo e ano; versões muito parecidas podem passar."}</small></div></div>
        ${cz.semAnuncio.length?`<details class="te-linha" style="display:block"><summary><b>${cz.semAnuncio.length} carro${cz.semAnuncio.length>1?"s":""} no site sem anúncio</b> <small>(entraram e ainda não têm anúncio, ou o nome está bem diferente)</small></summary>
          <ul style="margin:6px 0 0 18px;padding:0">${cz.semAnuncio.map(c=>`<li><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.nome)}</a>${c.preco?` · ${esc(c.preco)}`:""}</li>`).join("")}</ul></details>`:""}`:""}
      <div class="te-linha"><small><a href="${esc(site.url)}" target="_blank" rel="noopener noreferrer">Abrir o site</a> · lido todo dia às 6h30</small><div class="te-bt"><button id="teLeSite" ${lendo?"disabled":""}>${lendo?"Lendo…":"Ler o site agora"}</button></div></div></div>`;
    const lin=c=>`<div class="te-linha"><div><b>${esc(c.nome)}</b>
        <small>${fora.has(c.chave)?`<span style="color:var(--warn);font-weight:600">Não está no site</span> · `:""}${c.vendido?`<span style="color:var(--danger,#d64545);font-weight:600">Vendido</span> ${c.vendido_em?teDM(c.vendido_em):""}${c.vendido_por?" por "+esc(tePessoa(c.vendido_por)):""} · `:""}${c.anuncios?`${c.anuncios} anúncio${c.anuncios>1?"s":""} ativo${c.anuncios>1?"s":""}${c.vendido?" (falta pausar)":""}`:c.vendido?"anúncios já pausados ✓":"sem anúncio ativo"}${(c.campanhas||[]).length>1?` · em ${c.campanhas.length} campanhas`:""}</small></div>
      <div class="te-bt">${c.vendido?`<button data-volta="${esc(c.chave)}">Voltou à venda</button>`:`<button data-vend="${esc(c.chave)}">Vendido</button>`}</div></div>`;
    $("#teCB",w).innerHTML=`<p class="sub" style="margin:-6px 0 10px">${ativos.length} carro${ativos.length===1?"":"s"} nos anúncios ativos${vend.length?` · ${vend.length} marcado${vend.length>1?"s":""} como vendido nos últimos 30 dias`:""}. Lido dos nomes dos anúncios do Meta.</p>
      ${blocoSite}
      ${ativos.length?`<label class="field"><span>Mensagem da conferência para o grupo da loja</span><textarea class="in" id="teMsgT" rows="6" style="font-size:13px">${esc(teListaMsg(ativos))}</textarea></label>
      <div class="te-bt" style="justify-content:flex-start;margin:6px 0 12px"><button class="pri" id="teCopia">Copiar mensagem</button></div>`:`<p class="sub">Nenhum carro encontrado nos anúncios ativos (o nome do anúncio precisa ter o ano do carro).</p>`}
      <input class="in" id="teBusca" placeholder="Buscar carro (ex.: corolla 2019)" value="${esc(busca)}" style="margin-bottom:8px">
      <div class="te-bloco" style="max-height:44vh;overflow:auto">${[...vend,...ativos.filter(c=>fora.has(c.chave)),...ativos.filter(c=>!fora.has(c.chave))].filter(c=>!f||String(c.nome).toLowerCase().includes(f)).map(lin).join("")||`<div class="te-linha"><small>Nenhum carro.</small></div>`}</div>
      <p class="hint">Quando o lojista avisar no grupo que vendeu, clique em "Vendido": a AURIA abre a demanda para pausar os anúncios do carro (com a lista) e fecha sozinha quando nenhum estiver mais ativo.</p>
      <div class="foot"><button class="btn ghost" id="teFecha">Fechar</button></div>`;
    $("#teFecha",w).onclick=()=>w.remove();
    const ls=$("#teLeSite",w);if(ls)ls.onclick=async()=>{lendo=true;pinta();
      const{data,error}=await store.sb.functions.invoke("trafego-estoque-site",{body:{cliente_id:id}});
      const r=data&&data.resultado&&data.resultado[0];
      toast(error?"Não foi possível ler o site: "+error.message:r&&r.ok?`Site lido: ${r.carros} carros.`:"O site não respondeu: "+((r&&r.erro)||"tente de novo"),6000);
      await carregaSite();lendo=false;pinta()};
    const cp=$("#teCopia",w);if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText($("#teMsgT",w).value);toast("Mensagem copiada. Cole no grupo da loja.")}catch(e){$("#teMsgT",w).select();toast("Selecionei o texto: copie com Ctrl+C.")}};
    const bu=$("#teBusca",w);bu.oninput=e=>{busca=e.target.value;pinta();const n=$("#teBusca",w);n.focus();n.setSelectionRange(busca.length,busca.length)};
    w.querySelectorAll("[data-vend],[data-volta]").forEach(b=>b.onclick=async()=>{
      const vendido=!!b.dataset.vend,ch=b.dataset.vend||b.dataset.volta,c=cs.find(x=>x.chave===ch);
      if(!vendido&&!confirm(`"${c?c.nome:ch}" voltou a ficar à venda? A demanda de pausar, se aberta, é cancelada.`))return;
      b.disabled=true;
      const{data,error}=await store.sb.rpc("trafego_veiculo_marcar",{p_client:id,p_chave:ch,p_vendido:vendido});
      if(error){b.disabled=false;toast("Não foi possível marcar: "+error.message,6000);return}
      toast(vendido?(data&&data.demanda?`Marcado vendido. Demanda aberta para pausar ${data.anuncios} anúncio(s).`:"Marcado vendido."):"Voltou à venda.",6000);
      if(typeof TD!=="undefined")TD.lista=null;
      try{cs=await carrega()}catch(e){}pinta()});
  };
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
