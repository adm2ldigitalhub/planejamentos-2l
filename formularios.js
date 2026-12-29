/* =================== FORMULÁRIOS: respostas recebidas e links ===================
   Tudo que clientes e colaboradores respondem chega aqui. Respostas de link pessoal já entram
   na ficha; as do link geral chegam sem vínculo e você liga ao cliente ou colaborador certo. */
const FR={lista:null,links:null,filtro:"novas",voltar:"clients"};
const urlForm=t=>formURL(t);   // mesmo formato do link da ficha (integracao/#token)
const nomeResposta=r=>{const d=r.dados||{};return d["nome da loja"]||d["nome completo"]||d["nome fantasia"]||d["razão social"]||"(sem nome)"};
const novas=()=>(FR.lista||[]).filter(r=>!r.visto_em).length;

// contador nas abas Clientes e Equipe
async function atualizarAvisos(){
  if(!S.admin)return;
  try{[FR.lista,FR.links]=await Promise.all([store.respostas(),store.listLinks()])}catch(e){console.error(e);return}
  const n=novas();
  document.querySelectorAll('#tabs [data-tab="clients"],#tabs [data-tab="team"]').forEach(b=>{
    let s=b.querySelector(".nbadge");if(!n){s&&s.remove();return}
    if(!s){s=document.createElement("span");s.className="nbadge";b.appendChild(s)}s.textContent=n});
  const bt=$("#frBtn");if(bt)bt.innerHTML=`Respostas recebidas${n?` <span class="nbadge">${n}</span>`:""}`;
}
setInterval(()=>{if(S.loaded&&S.admin&&!document.hidden)atualizarAvisos()},120000);

// de onde veio (Clientes ou Contratos): o botão de voltar e a aba acesa seguem a origem
async function renderFormularios(origem){
  if(origem)FR.voltar=origem;
  flushTimers();S.view="forms";renderTop();$("#layer").innerHTML="";
  const m=$("#main");
  if(!FR.lista){m.innerHTML=`<div class="loading">Carregando…</div>`;await atualizarAvisos()}
  if(!CT.colabs)try{await carregarDocs()}catch(e){}
  if(S.view!=="forms")return;
  const all=FR.lista||[];
  const ligado=r=>r.client_id||r.colaborador_id;
  const grupos={novas:r=>!r.visto_em,soltas:r=>!ligado(r),todas:()=>true};
  const counts=Object.fromEntries(Object.entries(grupos).map(([k,f])=>[k,all.filter(f).length]));
  const list=all.filter(grupos[FR.filtro]);
  const seg=[["novas","Novas"],["soltas","Sem vínculo"],["todas","Todas"]].map(([k,t])=>`<button data-f="${k}" aria-pressed="${FR.filtro===k}">${t}<b>${counts[k]}</b></button>`).join("");
  const geral=tipo=>(FR.links||[]).find(f=>f.geral&&f.tipo===tipo&&f.nome==="Link geral");
  const linkBox=(tipo,label)=>{const g=geral(tipo);return`<div class="sec" style="padding:14px;margin:0">
    <strong>${label}</strong><p class="hint" style="margin:4px 0 10px">${tipo==="cliente"?"Link fixo: é sempre o mesmo, serve para todos os clientes e não expira. A resposta chega aqui e você liga ao cliente (ou cria o cliente com os dados).":"Para prestador novo. A resposta chega aqui e você liga à pessoa na Equipe (ou cria o cadastro)."}</p>
    ${g?`<div class="linkbox"><input class="in" readonly value="${esc(urlForm(g.token))}"><button class="btn ghost small" data-cp="${esc(urlForm(g.token))}">Copiar</button>${tipo==="cliente"?`<button class="btn primary small" data-bv="${esc(urlForm(g.token))}">Copiar com mensagem</button>`:`<button class="btn primary small" data-bvc="${esc(urlForm(g.token))}">Copiar com mensagem</button>`}</div>
    ${tipo==="colaborador"?`<button class="btn ghost small" style="margin-top:8px" data-ctc="1">Mensagem para enviar o contrato</button>`:""}`:`<button class="btn primary small" data-novo="${tipo}">Criar link geral</button>`}</div>`};
  const ref=r=>r.client_id?(S.clients.find(c=>c.id===r.client_id)?.name||"cliente"):r.colaborador_id?((CT.colabs||[]).find(c=>c.id===r.colaborador_id)?.nome||"colaborador"):"";
  m.innerHTML=`
    <button class="back" id="back">‹ ${FR.voltar==="contratos"?"Contratos":FR.voltar==="inicio"?"Início":"Clientes"}</button>
    <div class="listhead"><div class="grow"><h1>Formulários e respostas</h1>
      <p class="sub">${counts.novas?`${counts.novas} nova${counts.novas>1?"s":""}`:"Nenhuma nova"}${counts.soltas?` · ${counts.soltas} sem vínculo`:""}</p></div></div>
    <div class="grid2" style="margin-bottom:20px">${linkBox("cliente","Link geral de cliente")}${linkBox("colaborador","Link geral de prestador")}</div>
    ${all.length?`<div class="tools"><div class="seg">${seg}</div></div>`:""}
    <div class="clients">${!all.length?`<div class="empty"><strong>Nenhuma resposta ainda</strong>Mande os links acima para clientes e prestadores.</div>`
      :!list.length?`<div class="empty">Nada nesse filtro.</div>`
      :list.map(r=>`<button class="row" data-id="${r.id}"><div><div class="name">${esc(nomeResposta(r))}</div>
        <div class="pkg">${r.tipo==="colaborador"?"Prestador":"Cliente"} · ${new Date(r.criado_em).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})} · ${ligado(r)?"ligado a "+esc(ref(r)):"sem vínculo"}</div></div>
        <div class="rowr">${!r.visto_em?`<span class="pill sent">Nova</span>`:ligado(r)?`<span class="pill">Vista</span>`:`<span class="pill prog">Ligar</span>`}</div></button>`).join("")}</div>`;
  $("#back").onclick=()=>FR.voltar==="contratos"?renderContratos():FR.voltar==="inicio"?renderInicio():renderClients();
  m.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{FR.filtro=b.dataset.f;renderFormularios()});
  m.querySelectorAll("[data-cp]").forEach(b=>b.onclick=()=>navigator.clipboard.writeText(b.dataset.cp).then(()=>toast("Link copiado.")));
  m.querySelectorAll("[data-bv]").forEach(b=>b.onclick=()=>boasVindasModal(null,b.dataset.bv));
  m.querySelectorAll("[data-bvc]").forEach(b=>b.onclick=()=>msgColabModal("boas",b.dataset.bvc));
  m.querySelectorAll("[data-ctc]").forEach(b=>b.onclick=()=>msgColabModal("contrato"));
  m.querySelectorAll("[data-novo]").forEach(b=>b.onclick=async()=>{try{const f=await store.createLink({tipo:b.dataset.novo,geral:true,nome:"Link geral"});FR.links=[...(FR.links||[]),f];renderFormularios()}catch(e){toast("Não foi possível criar o link: "+(e.message||e),7000)}});
  m.querySelectorAll(".row[data-id]").forEach(b=>b.onclick=()=>respostaModal(all.find(r=>r.id===b.dataset.id)));
}

// dados do formulário de colaborador -> campos do cadastro na Equipe
function dadosColabDaResposta(d){
  const end=[d["endereço"],[d.cidade,d.estado].filter(Boolean).join("/"),d.CEP&&"CEP "+d.CEP].filter(Boolean).join(", ");
  return Object.fromEntries(Object.entries({cpf:d.CPF,nascimento:d["data de nascimento"],telefone:d.telefone,email:d["e-mail"],endereco:end,
    cnpj:d.CNPJ,tipo:d["tipo de empresa"]?(/mei/i.test(d["tipo de empresa"])||!/\bme\b|micro ?empresa|ltda/i.test(d["tipo de empresa"])?"MEI":"ME"):undefined,razao:d["razão social"],responsavel:d["representante"],emergencia:[d["contato de emergência"],d["parentesco de emergência"]&&`(${d["parentesco de emergência"]})`,d["telefone de emergência"]].filter(Boolean).join(" "),pix:d["chave pix"],camiseta:(d["tamanho de camiseta"]||"").trim().toUpperCase()}).filter(([,v])=>v));
}
// acha o cliente cadastrado pelo nome da loja / fantasia / razão social da resposta
function sugerirCliente(d){
  const lim=x=>norm(x||"").replace(/\b(ltda|me|eireli|epp|s\/?a|veiculos|multimarcas|automoveis)\b/g," ").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
  const nomes=[d["nome da loja"],d["nome fantasia"],d["razão social"]].map(lim).filter(x=>x.length>2);if(!nomes.length)return null;
  const cs=S.clients.map(c=>[c,lim(c.name)]).filter(([,n])=>n.length>2);
  for(const n of nomes){const c=cs.find(([,x])=>x===n);if(c)return c[0]}
  for(const n of nomes){const c=cs.filter(([,x])=>n.includes(x)||x.includes(n)).sort((a,b)=>b[1].length-a[1].length)[0];if(c)return c[0]}
  return null;
}
// depois de ligar a resposta ao cliente: já mostra se o contrato pode ser gerado ou o que falta
function proximoContrato(cid){
  const c=S.clients.find(x=>x.id===cid);if(!c||typeof faltaContrato!=="function")return"";
  const d=docCliente(cid);if(d)return`<p class="hint" style="margin-top:8px">Contrato: <b>${esc(stDoc(d))}</b>.</p>`;
  const f=faltaContrato(c);
  return f.length?`<div class="ctfalta" style="margin-top:12px"><p>Para gerar o contrato ainda falta: <b>${esc(f.join(", "))}</b>. Complete na ficha.</p></div>`
    :`<div class="ctfalta ok" style="margin-top:12px"><p>Tudo pronto para o contrato de ${esc(c.name)}.</p><button class="btn primary small" id="rqGerar">Gerar contrato</button></div>`;
}
function respostaModal(r){
  if(!r)return;
  const colab=r.tipo==="colaborador",d=r.dados||{},ligado=r.client_id||r.colaborador_id;
  const campos=colab?[...F_COLAB,...F_COLAB_EMERG,...F_COLAB_PJ]:[...F_LOJA,...F_CLIENT];
  const sug=colab?null:sugerirCliente(d);
  const opts=colab?(CT.colabs||[]).map(c=>`<option value="${c.id}">${esc(c.nome)}</option>`).join("")
    :[...S.clients].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map(c=>`<option value="${c.id}" ${sug?.id===c.id?"selected":""}>${esc(c.name)}</option>`).join("");
  const w=modal(`<h2>${esc(nomeResposta(r))}</h2>
    <p class="sub" style="margin:-10px 0 14px">${colab?"Formulário de prestador":"Formulário de cliente"} · ${new Date(r.criado_em).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}</p>
    <div class="d4">${campos.filter(([k])=>d[k]).map(([k,l])=>`<div class="d4row"><code>${esc(l)}</code><span class="v">${esc(d[k])}</span><span></span></div>`).join("")}</div>
    ${ligado?`<p class="hint" style="margin-top:14px">Os dados já estão na ficha. Se algo veio errado, corrija direto na ficha.</p>${!colab&&r.client_id?proximoContrato(r.client_id):""}`
    :`<h3 style="margin-top:18px">Ligar a ${colab?"um prestador":"um cliente"}</h3>
      ${sug?`<p class="hint" style="margin:4px 0 0">Pelo nome, parece ser <b>${esc(sug.name)}</b>. Confira e clique em ligar.</p>`:""}
      <div class="rowbtns" style="margin-top:8px"><select class="in" id="rqSel" style="flex:1;min-width:200px"><option value="">Escolher ${colab?"prestador":"cliente"} existente…</option>${opts}</select>
        <button class="btn primary small" id="rqLigar">Ligar e copiar os dados</button></div>
      <p class="hint" style="margin:10px 0 6px">Ou, se ainda não existe:</p>
      <button class="btn ghost small" id="rqCriar">${colab?"Criar prestador com esses dados":"Criar cliente com esses dados"}</button>`}
    <div class="foot">${ligado?`<button class="btn ghost" id="rqAbrir">Abrir ficha</button>`:""}<span class="spacer"></span><button class="btn ghost" id="rqOk">Fechar</button></div>`);
  if(!r.visto_em)store.salvarResposta({id:r.id,visto_em:new Date().toISOString()}).then(n=>{Object.assign(r,n);atualizarAvisos()}).catch(console.error);
  const fim=()=>{w.remove();if(S.view==="forms")renderFormularios()};
  $("#rqOk",w).onclick=fim;w.onclick=e=>{if(e.target===w)fim()};
  const abrir=async()=>{w.remove();if(r.client_id)openFicha(r.client_id);else{await abrirColab(r.colaborador_id)}};
  $("#rqAbrir",w)&&($("#rqAbrir",w).onclick=abrir);
  $("#rqGerar",w)&&($("#rqGerar",w).onclick=()=>{w.remove();gerarContrato(S.clients.find(c=>c.id===r.client_id))});
  const ligar=async alvo=>{
    if(colab){const c=(CT.colabs||[]).find(x=>x.id===alvo);c.dados={...c.dados,...dadosColabDaResposta(d)};Object.assign(c,await DOCS.salvarColab(c));Object.assign(r,await store.salvarResposta({id:r.id,colaborador_id:alvo}))}
    else{const{["nome da loja"]:_,...tudo}=d,p=Object.fromEntries(Object.entries(tudo).filter(([,v])=>v));   // campo em branco na resposta não apaga o que já está na ficha
      S.priv[alvo]=await store.mergePrivate(alvo,p);Object.assign(r,await store.salvarResposta({id:r.id,client_id:alvo}))}
    FR.lista=(FR.lista||[]).map(x=>x.id===r.id?r:x);atualizarAvisos();   // a lista pode ter sido recarregada enquanto o modal estava aberto
    toast("Pronto: os dados foram para a ficha.");w.remove();respostaModal(r);
  };
  $("#rqLigar",w)&&($("#rqLigar",w).onclick=async()=>{const v=$("#rqSel",w).value;if(!v){toast("Escolha na lista.");return}try{await ligar(v)}catch(e){console.error(e);toast("Não foi possível ligar: "+(e.message||e),7000)}});
  $("#rqCriar",w)&&($("#rqCriar",w).onclick=async()=>{
    try{
      if(colab){const c=await DOCS.salvarColab({nome:upName(d["nome completo"]||"NOVO COLABORADOR"),status:"ativo",tipo_contrato:"PJ",admissao:hojeISO(),cargo:"",setor:"",dados:{}});CT.colabs.push(c);await ligar(c.id)}
      else{const name=upName(d["nome da loja"]||d["nome fantasia"]||d["razão social"]||"NOVO CLIENTE");
        const t=new Date(),c=await store.saveClient({name,status:"onboarding",due_day:suggestDue(t),start_date:mkey(t)+"-"+pad(t.getDate()),plan:"Performance",...PLANS.Performance});
        S.clients.push(c);await ligar(c.id)}
    }catch(e){console.error(e);toast("Não foi possível criar: "+(e.message||e),7000)}});
}

/* link pessoal do colaborador, na ficha da Equipe */
function linkColabHTML(c){
  const f=(FR.links||[]).filter(x=>x.colaborador_id===c.id).pop();
  if(f&&!f.submitted_at)return`<p class="hint" style="margin:-4px 0 10px">Aguardando ${esc(c.nome.split(" ")[0])} responder. O link funciona uma vez só.</p>
    <div class="linkbox"><input class="in" readonly value="${esc(urlForm(f.token))}"><button class="btn primary small" id="cfCopy">Copiar link</button></div>`;
  return`${f?`<p class="hint" style="margin:-4px 0 10px">Respondeu em ${new Date(f.submitted_at).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}. Os dados já estão no cadastro acima.</p>`:`<p class="hint" style="margin:-4px 0 10px">Mande o link para a pessoa preencher CPF, CNPJ, endereço, contato de emergência e Pix. As respostas entram direto aqui.</p>`}
    <button class="btn ${f?"ghost":"primary"} small" id="cfNovo">${f?"Gerar link novo":"Gerar link do formulário"}</button>`;
}
async function bindLinkColab(c){
  if(!FR.links)try{FR.links=await store.listLinks()}catch(e){}
  const box=$("#colabForm");if(!box)return;box.innerHTML=linkColabHTML(c);
  const cp=$("#cfCopy");if(cp)cp.onclick=()=>{const f=FR.links.filter(x=>x.colaborador_id===c.id).pop();
    navigator.clipboard.writeText(msgColabTexto("boas",primeiroNome(c.nome),urlForm(f.token))).then(()=>toast("Mensagem com o link copiada."))};
  const nv=$("#cfNovo");if(nv)nv.onclick=async()=>{try{const f=await store.createLink({tipo:"colaborador",colaborador_id:c.id});FR.links=[...(FR.links||[]),f];bindLinkColab(c)}catch(e){toast("Não foi possível criar o link: "+(e.message||e),7000)}};
}

/* ---------- mensagens para colaborador (Formulários > Link geral de colaborador) ----------
   "boas": primeira mensagem, com o link do formulário de cadastro.
   "contrato": para mandar junto com o contrato (quando o contrato não está na AURIA; se estiver, a mensagem sai do próprio contrato). */
const primeiroNome=n=>{const p=String(n||"").trim().split(/\s+/)[0]||"";return p?p.charAt(0).toUpperCase()+p.slice(1).toLowerCase():""};
function msgColabTexto(tipo,nome,link){
  const ola=`Olá${nome?", "+nome:""}!`;
  if(tipo==="contrato")return mensagemDoc({tipo:"prestador"}).replace(/^Olá!/,ola);
  return`${ola} Seja bem-vindo(a) à 2L Digital Hub 🚀

Pra gente dar início ao seu cadastro, preciso que preencha esse formulário rapidinho com seus dados:

🔗 ${link||"[link do formulário]"}

Qualquer dúvida, é só chamar!`}
function msgColabModal(tipo,link){
  const w=modal(`<h2>Mensagem para prestador</h2>
    <p class="sub" style="margin:-8px 0 14px">Para mandar no WhatsApp da pessoa. Ajuste o que precisar e copie.</p>
    <div class="grid2">
      <label class="field"><span>Mensagem</span><select class="in" id="mcT"><option value="boas">Boas-vindas (cadastro)</option><option value="contrato">Envio do contrato</option></select></label>
      <label class="field"><span>Nome da pessoa</span><input class="in" id="mcN" placeholder="Ex.: Leandro"></label>
    </div>
    <label class="field" style="margin-top:10px"><span>Texto</span><textarea class="in" id="mcX" rows="10"></textarea></label>
    <p class="hint" id="mcH" style="margin-top:6px"></p>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="mcF">Fechar</button><button class="btn primary" id="mcOk">Copiar mensagem</button></div>`);
  const $w=s=>w.querySelector(s);let mexeu=false;
  $w("#mcT").value=tipo;
  const monta=()=>{const t=$w("#mcT").value;
    $w("#mcH").textContent=t==="contrato"?"Mande junto com o PDF do contrato. Se o contrato foi gerado na AURIA, a mensagem também sai dele (Contratos › abrir o contrato).":"As respostas do formulário chegam aqui em Formulários e você liga à pessoa na Equipe.";
    if(!mexeu)$w("#mcX").value=msgColabTexto(t,primeiroNome($w("#mcN").value),link)};
  $w("#mcT").onchange=()=>{mexeu=false;monta()};
  $w("#mcN").addEventListener("input",()=>{mexeu=false;monta()});
  $w("#mcX").addEventListener("input",()=>mexeu=true);
  monta();
  $w("#mcF").onclick=()=>w.remove();
  $w("#mcOk").onclick=async()=>{if(await copyText($w("#mcX").value)){toast("Mensagem copiada.");w.remove()}else{$w("#mcX").select();toast("Selecionei o texto, use Ctrl+C.")}};
}

/* ---------- mensagem de boas-vindas para o grupo do cliente ----------
   Abre depois de cadastrar um cliente, sempre com o link fixo do formulário (o mesmo para todos; a resposta chega em Formulários e você liga ao cliente)
   e em Formulários > Link geral de cliente ("Copiar com mensagem": o link geral, só trocar o nome).
   A marcação (@) fica sozinha: no WhatsApp, coloque o cursor depois do @ e escolha o contato. */
const BV_CHAVE="bv-apresentacao";
function bvTexto(o){
  return`Olá, pessoal! Tudo bem? ${o.apres} da 2L Digital Hub, e quero dar as boas-vindas à ${o.cliente||"[NOME DO CLIENTE]"}.🎉

Esse grupo vai facilitar nossa comunicação durante nossa jornada juntos. ${o.marca||"@"}, gostaria de adicionar mais alguém ao grupo?

Nesse primeiro momento, precisamos de algumas informações para a elaboração do contrato. Segue o link do formulário — peço que preencham assim que possível. Qualquer dúvida, é só chamar!

${o.link||"[link do formulário]"}`}
async function bvLink(){   // sempre o MESMO link (geral, aberto, nunca fecha); a função do banco atende quem não tem a permissão de contratos
  try{if(store.sb){const{data}=await store.sb.rpc("link_form_cliente");if(data)return urlForm(data)}}catch(e){console.warn(e)}
  try{if(!FR.links)FR.links=await store.listLinks();let g=linkGeralCliente();
    if(!g&&S.admin){g=await store.createLink({tipo:"cliente",geral:true,nome:"Link geral"});FR.links=[...(FR.links||[]),g]}
    return g?urlForm(g.token):""}catch(e){return""}}
async function boasVindasModal(c,linkPronto){
  let ap="";try{ap=localStorage.getItem(BV_CHAVE)||""}catch(e){}
  if(!ap){let n="";try{n=String((await iniPerfil())?.nome||"").trim().split(/\s+/)[0]}catch(e){}ap=`Meu nome é ${n||"[seu nome]"}, sou Social Media`}
  const w=modal(`<h2>Mensagem de boas-vindas</h2>
    <p class="sub" style="margin:-8px 0 14px">Para mandar no grupo do WhatsApp do cliente. Ajuste o que precisar e copie.</p>
    <div class="grid2">
      <label class="field"><span>Nome do cliente</span><input class="in" id="bvC" value="${esc(c?.name||"")}" placeholder="Ex.: TROPÉ VEÍCULOS"></label>
      <label class="field"><span>Marcação (quem criou o grupo)</span><input class="in" id="bvM" value="@" placeholder="@"></label>
      <label class="field wide"><span>Como você se apresenta (fica salvo para as próximas)</span><input class="in" id="bvA" value="${esc(ap)}" placeholder="Ex.: Sou a Camila, Social Media"></label>
    </div>
    <label class="field" style="margin-top:10px"><span>Mensagem</span><textarea class="in" id="bvT" rows="11"></textarea></label>
    <p class="hint" id="bvH" style="margin-top:6px">Deixe a marcação só com <b>@</b>: depois de colar no WhatsApp, clique logo depois do @ e escolha o contato. Marcação colada como texto não vira marcação.</p>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="bvX">Fechar</button><button class="btn primary" id="bvOk">Copiar mensagem</button></div>`);
  const $w=s=>w.querySelector(s);let link=linkPronto||"",mexeu=false;
  const monta=()=>{if(!mexeu)$w("#bvT").value=bvTexto({cliente:$w("#bvC").value.trim().toUpperCase(),marca:$w("#bvM").value.trim(),apres:$w("#bvA").value.trim(),link})};
  ["#bvC","#bvM","#bvA"].forEach(s=>$w(s).addEventListener("input",()=>{mexeu=false;monta()}));
  $w("#bvT").addEventListener("input",()=>mexeu=true);
  monta();
  if(!link){$w("#bvH").insertAdjacentHTML("afterbegin","<span id='bvL'>Gerando o link do formulário… </span>");
    link=await bvLink();if(!w.isConnected)return;$w("#bvL")?.remove();
    if(!link)$w("#bvH").insertAdjacentHTML("afterbegin","<b class='pt-red'>Não consegui o link do formulário: cole no lugar de [link do formulário]. </b>");
    if(!mexeu)monta();else $w("#bvT").value=$w("#bvT").value.replace("[link do formulário]",link||"[link do formulário]")}
  $w("#bvX").onclick=()=>w.remove();
  $w("#bvOk").onclick=async()=>{try{localStorage.setItem(BV_CHAVE,$w("#bvA").value.trim())}catch(e){}
    if(await copyText($w("#bvT").value)){toast("Mensagem copiada. No WhatsApp, clique depois do @ para marcar o contato.",6000);w.remove()}
    else{$w("#bvT").select();toast("Selecionei o texto, use Ctrl+C.")}};
}
