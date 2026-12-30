/* =================== EQUIPE (colaboradores) ===================
   Cadastro da equipe com os contratos de cada pessoa. Dados pessoais: só quem tem "Valores e contratos".
   Usa o motor de documentos de contratos.js. */
const CARGOS=["SOCIAL MEDIA","COORDENADORA CRIATIVA","DESIGNER JÚNIOR","DESIGNER PLENO","DESIGNER SÊNIOR","EDITOR DE VÍDEO JÚNIOR","EDITOR DE VÍDEO PLENO","EDITOR DE VÍDEO SÊNIOR",
  "GESTOR DE TRÁFEGO JÚNIOR","GESTOR DE TRÁFEGO PLENO","COORDENADOR DE TRÁFEGO PAGO","DIRETOR DE TRÁFEGO PAGO","FILMMAKER PLENO","COORDENADOR AUDIOVISUAL","DIRETOR DE OPERAÇÕES"];
const TAMANHOS=["PP","P","M","G","GG","XG"];
const TIPOS_CONTRATO=["PJ","Estágio","CLT","Freelancer","Externo"];   // Externo: não é contratado, então não cobra contrato
const COL_ST={experiencia:"Em experiência",ativo:"Ativo",aviso:"Em aviso prévio",desligado:"Desligado"};
const COL_PILL={experiencia:"onboarding",ativo:"ativo",aviso:"aviso",desligado:"encerrado"};
// campos guardados em "dados"
const COL_CAMPOS=[
  ["apelido","Apelido",{}],
  ["email_empresa","E-mail empresarial (login)",{}],
  ["cpf","CPF",{mask:"cpf"}],
  ["cnpj","CNPJ",{mask:"cnpj"}],
  ["tipo","Tipo de empresa",{list:["MEI","ME"]}],
  ["razao","Razão social (nome da empresa no CNPJ, se não for MEI no próprio nome)",{wide:1}],
  ["responsavel","Representante (quem assina pela empresa, se não for a própria pessoa)",{wide:1}],
  ["telefone","Telefone/WhatsApp pessoal",{mask:"phone"}],
  ["whats_empresa","WhatsApp da empresa",{mask:"phone"}],
  ["email","E-mail pessoal",{}],
  ["nascimento","Data de nascimento",{date:1}],
  ["endereco","Endereço completo",{wide:1}],
  ["emergencia","Contato de emergência",{wide:1}],
  ["camiseta","Tamanho de camiseta",{list:TAMANHOS}],
  ["pix","Chave Pix",{}],
  ["valor","Valor mensal (R$)",{money:1}]];
const funcaoDoCargo=c=>{c=norm(c);return/social/.test(c)?"SOCIAL MEDIA":/trafego/.test(c)?"GESTOR DE TRÁFEGO":/film|audiovisual/.test(c)?"FILMMAKER":/design|editor|edic/.test(c)?"EDITOR/DESIGNER":""};
const hojeISO=()=>{const d=new Date();return`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
function camposDoColab(c,tipo){
  const d=c.dados||{},nome=d.razao||c.nome,enq=enquadramentoDe(d.tipo),rep={"enquadramento":enq,"nome do responsável":d.responsavel||c.nome,"CPF do responsável":d.cpf||""};
  if(tipo==="encerramento"){
    const orig=(CT.docs||[]).filter(x=>x.colaborador_id===c.id&&x.tipo==="prestador"&&x.status!=="cancelado").pop();
    return{"nome do prestador":nome,...rep,"CNPJ do prestador":d.cnpj||"","data de celebração do contrato original":orig?.campos?.["data da assinatura"]||c.admissao||"","data efetiva do encerramento":hojeISO()}}
  if(tipo==="comodato")return{"nome do prestador":nome,...rep,"CNPJ do prestador":d.cnpj||"","endereço do prestador":d.endereco||"","data da assinatura":hojeISO(),itens:itensDaPessoa(c)};
  return{"nome ou razão social do prestador":nome,...rep,"CNPJ do prestador":d.cnpj||"",
    "endereço do prestador":d.endereco||"","função":funcaoDoCargo(c.cargo),"valor mensal do prestador":d.valor?money(d.valor):"","data da assinatura":hojeISO()};
}
// contrato anexado: o que a IA leu do PDF preenche só o que está vazio no cadastro do prestador
function preencherColabDoContrato(c,lidos){
  const d={...(c.dados||{})},nome=norm(c.nome);let n=0;
  const put=(k,v)=>{v=String(v||"").trim();if(!v||String(d[k]||"").trim())return;d[k]=v;n++};
  const razao=lidos["nome ou razão social do prestador"]||lidos["nome do prestador"];
  if(razao&&norm(razao)!==nome)put("razao",razao);
  put("cnpj",lidos["CNPJ do prestador"]);
  put("cpf",lidos["CPF do responsável"]);
  const resp=lidos["nome do responsável"];if(resp&&norm(resp)!==nome)put("responsavel",resp);
  put("endereco",lidos["endereço do prestador"]);
  if(lidos["enquadramento"])put("tipo",/ME\)|microempresa/i.test(lidos["enquadramento"])&&!/MEI|individual/i.test(lidos["enquadramento"])?"ME":"MEI");
  if(lidos["valor mensal do prestador"])put("valor",money(lidos["valor mensal do prestador"]));
  if(n){c.dados=d;DOCS.salvarColab({...c}).catch(e=>{console.error(e);toast("Não foi possível salvar os dados do prestador.")})}
  return n;
}
// itens do inventário cujo "local / responsável" é a pessoa (ex.: "Camila") já vêm marcados no comodato
function itensDaPessoa(c){const nome=norm(c.nome),primeiro=nome.split(" ")[0];
  return(CT.inv||[]).filter(it=>{const l=norm(it.local);return l&&(l===nome||l===primeiro||l.split(" ")[0]===primeiro&&nome.startsWith(l))})
    .map(it=>({inv:it.id,item:it.descricao+(it.quantidade>1?` (${it.quantidade} un.)`:""),serie:it.serie||"",valor:it.valor!=null?String(it.valor):""}))}
const docsDoColab=id=>(CT.docs||[]).filter(d=>d.colaborador_id===id);
function contratoDoColab(c){
  const ds=docsDoColab(c.id).filter(d=>d.tipo==="prestador"&&d.status!=="cancelado");
  if(ds.length)return ds.some(d=>d.status==="concluido")?"contrato assinado":"contrato "+DOC_ST[ds[0].status].toLowerCase();
  if(c.tipo_contrato==="Externo")return"não precisa de contrato";
  return c.dados?.contrato_fora?"contrato assinado fora do sistema (anexar o PDF)":"⚠ contrato pendente";
}

/* ---------- ligação com o ClickUp: de quais clientes cada pessoa cuida ----------
   A equipe de cada cliente fica em post_clientes.equipe (papel -> id do ClickUp).
   Cada prestador guarda as contas dele em dados.clickup_ids; sem isso, tenta achar pelo primeiro nome e pelo cargo. */
const EQ_PAPEL_CARGO={social:/social/,designer:/design/,editor:/editor|edic/,filmmaker:/film|audiovisual/,fixos:/./};
async function eqCarregarCU(forcar){
  if(typeof cuoCfg!=="function")return;
  if(!CT.pc||forcar)try{CT.pc=await cuoRows()}catch(e){console.warn("equipe/clickup:",e);CT.pc=[]}
}
// contas do ClickUp da pessoa: as escolhidas ou, se nunca escolheu, as achadas pelo nome
function eqContas(c){
  if(typeof cuoCfg!=="function")return{ids:[],auto:false};
  const salvas=c.dados?.clickup_ids;if(Array.isArray(salvas))return{ids:salvas.map(Number),auto:false};
  const k=cuoCfg(),cargo=norm(c.cargo||""),prim=cuoPrim(c.nome),ids=[];
  for(const[p,lista]of Object.entries(k.papeis))for(const id of lista)
    if(cuoPrim(cuoNm(k,id))===prim&&EQ_PAPEL_CARGO[p]?.test(cargo)&&!ids.includes(+id))ids.push(+id);
  return{ids,auto:true};
}
// clientes (ativos ou em iniciação) em que a pessoa está, com o papel
function eqClientes(c){
  const{ids}=eqContas(c);if(!ids.length||!CT.pc||typeof cuoCfg!=="function")return[];
  const k=cuoCfg(),vivos=S.clients.filter(live),out=[];
  for(const cl of vivos){const r=CT.pc.find(x=>x.client_id===cl.id);if(r?.oculto)continue;
    const eq=cuoEquipe(cl.id,CT.pc,k),papeis=CUO_PAPEIS.filter(([p])=>ids.includes(+eq[p])).map(([,rot])=>rot);
    if(papeis.length)out.push({c:cl,papeis})}
  return out.sort((a,b)=>a.c.name.localeCompare(b.c.name,"pt-BR"));
}
function eqResumo(c){
  const l=eqClientes(c);if(!l.length)return"";
  const por={};l.forEach(x=>x.papeis.forEach(p=>por[p]=(por[p]||0)+1));
  return Object.entries(por).map(([p,n])=>`${p.toLowerCase()} de ${n} cliente${n>1?"s":""}`).join(" · ");
}
function eqClientesHTML(c){
  if(typeof cuoCfg!=="function")return"";
  const k=cuoCfg(),{ids,auto}=eqContas(c),l=eqClientes(c),fixa=ids.some(id=>k.papeis.fixos.map(Number).includes(id));
  const todos=Object.keys(k.nomes||{}).map(Number).sort((a,b)=>cuoNm(k,a).localeCompare(cuoNm(k,b),"pt-BR"));
  const chips=ids.map(id=>`<span class="eq-chip">${esc(cuoNm(k,id))}<button data-cudel="${id}" title="Desligar esta conta" aria-label="Desligar">×</button></span>`).join("");
  return`<details class="sec eq-clis" id="eqClis" ${CT.eqCliAberto?"open":""}>
    <style>.eq-clis>summary{list-style:none;cursor:pointer}.eq-clis>summary::-webkit-details-marker{display:none}
      .eq-clis>summary .sechead{margin:0}.eq-clis[open]>summary .sechead{margin-bottom:12px}
      .eq-clis>summary h2::after{content:" ▸";color:var(--muted);font-size:.8em}.eq-clis[open]>summary h2::after{content:" ▾"}
      .eq-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 6px 4px 10px;border:1px solid var(--line);border-radius:999px;background:var(--surface2);margin:0 6px 6px 0;font-size:13px}
      .eq-chip button{border:0;background:none;color:var(--muted);cursor:pointer;font-size:15px;line-height:1;padding:0 4px}
      .eq-cl{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin-top:10px}
      .eq-cl button{text-align:left;padding:10px 12px;border:1px solid var(--line);border-radius:var(--r-sm,10px);background:var(--surface);color:var(--text);cursor:pointer}
      .eq-cl button:hover{border-color:var(--accent,#f26b1d)}.eq-cl small{display:block;color:var(--muted);margin-top:2px}</style>
    <summary><div class="sechead"><h2>Clientes</h2><span class="count">${l.length?`${l.length} cliente${l.length>1?"s":""}`:""}</span></div></summary>
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px">
      <span class="hint" style="margin:0 6px 6px 0">Conta no ClickUp${auto&&ids.length?" (achada pelo nome)":""}:</span>${chips||`<span class="hint" style="margin:0 8px 6px 0">nenhuma ligada</span>`}
      <select class="in" id="eqCuAdd" style="width:auto;height:34px;margin-bottom:6px"><option value="">${ids.length?"Ligar outra conta…":"Ligar conta do ClickUp…"}</option>${todos.filter(id=>!ids.includes(id)).map(id=>`<option value="${id}">${esc(cuoNm(k,id))}</option>`).join("")}</select></div>
    ${fixa?`<p class="hint">Está fixa em todas as listas de clientes do ClickUp.</p>`:""}
    ${l.length?`<div class="eq-cl">${l.map(x=>`<button data-cli="${x.c.id}"><b>${esc(x.c.name)}</b><small>${esc(x.papeis.join(" · "))}${stOf(x.c)==="onboarding"?" · em iniciação":""}</small></button>`).join("")}</div>`
      :ids.length&&!fixa?`<p class="hint">Nenhum cliente com essa pessoa na equipe. A equipe de cada cliente é definida na ficha, em ClickUp e equipe.</p>`
      :!ids.length?`<p class="hint">Ligue a conta do ClickUp desta pessoa para ver os clientes dela.</p>`:""}
  </details>`;
}
function eqBindClientes(c,salvar){
  const m=$("#main"),{ids}=eqContas(c);
  const dt=$("#eqClis",m);if(dt)dt.ontoggle=()=>{CT.eqCliAberto=dt.open};
  const grava=novo=>{c.dados={...c.dados,clickup_ids:novo};salvar();renderColab()};
  const add=$("#eqCuAdd",m);if(add)add.onchange=e=>{const v=+e.target.value;if(v)grava([...ids,v])};
  m.querySelectorAll("[data-cudel]").forEach(b=>b.onclick=()=>grava(ids.filter(id=>id!==+b.dataset.cudel)));
  m.querySelectorAll("[data-cli]").forEach(b=>b.onclick=()=>openFicha(b.dataset.cli));
}

async function renderEquipe(){
  flushTimers();S.view="equipe";S.fichaId=null;CT.colabId=null;renderTop();$("#layer").innerHTML="";
  const m=$("#main");
  if(!CT.docs){m.innerHTML=`<div class="loading">Carregando…</div>`;try{await carregarDocs()}catch(e){console.error(e);m.innerHTML=`<div class="empty"><strong>Não foi possível carregar a equipe</strong>${esc(e.message||"")}</div>`;return}}
  await eqCarregarCU();
  if(S.view!=="equipe")return;
  const all=CT.colabs,q=norm(CT.eq),grupo=c=>c.status==="desligado"?"desligado":"ativo";
  const counts={ativo:0,desligado:0,experiencia:0,aviso:0,todos:all.length};all.forEach(c=>{counts[grupo(c)]++;if(c.status==="experiencia"||c.status==="aviso")counts[c.status]++});
  const list=all.filter(c=>(CT.efiltro==="todos"||(CT.efiltro==="experiencia"||CT.efiltro==="aviso"?c.status===CT.efiltro:grupo(c)===CT.efiltro))&&(!q||norm(`${c.nome} ${c.dados?.apelido||""} ${c.dados?.email_empresa||""} ${c.cargo} ${eqClientes(c).map(x=>x.c.name).join(" ")}`).includes(q)));
  const seg=[["ativo","Ativos"],["experiencia","Em experiência"],["aviso","Em aviso prévio"],["desligado","Desligados"],["todos","Todos"]].map(([k,t])=>`<button data-f="${k}" aria-pressed="${CT.efiltro===k}">${t}<b>${counts[k]}</b></button>`).join("");
  const semContrato=all.filter(c=>grupo(c)==="ativo"&&c.tipo_contrato!=="Externo"&&!docsDoColab(c.id).some(d=>d.tipo==="prestador"&&d.status!=="cancelado")).length;
  m.innerHTML=`
    ${DOCS.demo?`<div class="banner">Modo demonstração: a equipe fica só neste navegador.</div>`:""}
    <div class="listhead"><div class="grow"><h1>Equipe</h1>
      <p class="sub">${counts.ativo} ${counts.ativo===1?"ativo":"ativos"}${counts.experiencia?` · ${counts.experiencia} em experiência`:""}${counts.aviso?` · ${counts.aviso} em aviso prévio`:""}${semContrato?` · ${semContrato} com contrato pendente ou fora do sistema`:""}</p></div>
      ${S.admin&&typeof cuoFuncoesModal==="function"?`<button class="btn ghost" id="eqFunc">Funções</button>`:""}<button class="btn ghost" id="eqInv">Inventário</button><button class="btn primary" id="eqNovo">Novo prestador</button></div>
    ${all.length?`<div class="tools"><input class="search" id="eqq" type="search" placeholder="Buscar por nome, cargo ou cliente" value="${esc(CT.eq)}"><div class="seg">${seg}</div></div>`:""}
    <div class="clients">${!all.length?`<div class="empty"><strong>Nenhum prestador cadastrado</strong>Clique em Novo prestador.</div>`:!list.length?`<div class="empty">Ninguém nesse filtro.</div>`
      :list.map(c=>`<button class="row" data-id="${c.id}"><div class="cl-id">${typeof eqFoto==="function"?eqFoto(c,40):""}<div><div class="name">${esc(c.nome)}${c.dados?.apelido?` <span class="hint">(${esc(c.dados.apelido)})</span>`:""}</div>
        <div class="pkg">${esc(c.cargo||"sem cargo")} · ${esc(c.tipo_contrato)}${c.admissao?` · desde ${brDate(c.admissao)}`:""} · ${esc(contratoDoColab(c))}</div>${(r=>r?`<div class="pkg" style="margin-top:2px">${esc(r[0].toUpperCase()+r.slice(1))}</div>`:"")(eqResumo(c))}</div></div>
        <div class="rowr"><span class="pill ${COL_PILL[c.status]||"ativo"}">${COL_ST[c.status]||c.status}</span></div></button>`).join("")}</div>`;
  $("#eqInv").onclick=renderInventario;
  const fu=$("#eqFunc");if(fu)fu.onclick=()=>cuoFuncoesModal(()=>{if(S.view==="equipe")renderEquipe()});
  $("#eqNovo").onclick=async()=>{const nome=upName(prompt("Nome completo do prestador:")||"");if(!nome)return;
    try{const c=await DOCS.salvarColab({nome,status:"ativo",tipo_contrato:"PJ",admissao:hojeISO(),dados:{}});CT.colabs.push(c);abrirColab(c.id)}catch(e){toast("Não foi possível cadastrar: "+(e.message||e),7000)}};
  const qi=$("#eqq");if(qi)qi.oninput=e=>{CT.eq=e.target.value;const pos=e.target.selectionStart;renderEquipe();const n=$("#eqq");n.focus();n.setSelectionRange(pos,pos)};
  m.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{CT.efiltro=b.dataset.f;renderEquipe()});
  m.querySelectorAll(".row[data-id]").forEach(b=>b.onclick=()=>abrirColab(b.dataset.id));
}
async function abrirColab(id){if(!CT.docs)await carregarDocs();await eqCarregarCU();S.unlocked.clear();S._secAb=new Set();CT.eqCliAberto=false;S._colabRen=null;   // abriu a ficha: todas as partes começam fechadas
  CT.colabId=id;window.scrollTo(0,0);renderColab()}
function renderColab(){
  // redesenhar a mesma ficha mantém a rolagem, o campo em uso e as partes abertas
  const mesma=S._colabRen===CT.colabId&&S.view==="colab"&&!!$("#colabForm"),y0=window.scrollY,ativo=document.activeElement,velho=mesma?$("#colabForm"):null,
    foco=!mesma||!ativo?"":ativo.id?"#"+ativo.id:ativo.dataset?.d?`[data-d="${ativo.dataset.d}"]`:"";
  flushTimers();S.view="colab";renderTop();$("#layer").innerHTML="";
  const c=CT.colabs.find(x=>x.id===CT.colabId);if(!c){renderEquipe();return}
  c.dados=c.dados||{};const d=c.dados,docs=docsDoColab(c.id);
  const campo=([k,label,o])=>o.list?`<label class="field"><span>${esc(label)}</span><select class="in" data-d="${k}">${optsHTML(o.list,d[k]||"","—")}</select></label>`:`<label class="field ${o.wide?"wide":""}"><span>${esc(label)}</span><input class="in" data-d="${k}" type="${o.date?"date":"text"}" ${o.mask?`data-mask="${o.mask}" inputmode="numeric"`:o.money?'inputmode="decimal"':""} value="${esc(d[k]||"")}"></label>`;
  $("#main").innerHTML=`
    <button class="back" id="back">‹ Toda a equipe</button>
    <div class="ehead"><div class="grow"><h1>${esc(c.nome)}${d.apelido?` <span class="hint" style="font-size:.55em;font-weight:500">(${esc(d.apelido)})</span>`:""}</h1>
      <p class="sub">${esc(c.cargo||"sem cargo")} · ${COL_ST[c.status]||c.status}${c.admissao?` · desde ${brDate(c.admissao)}`:""}</p></div></div>
    <section class="sec" id="cCadSec" data-lock="cad">
      <div class="sechead"><h2>Cadastro e contrato</h2></div>
      <div class="grid2">
        <label class="field"><span>Nome completo</span><input class="in" id="cNome" value="${esc(c.nome)}" style="text-transform:uppercase"></label>
        <label class="field"><span>Cargo</span><input class="in" id="cCargo" list="cargosList" value="${esc(c.cargo)}"><datalist id="cargosList">${CARGOS.map(x=>`<option value="${x}">`).join("")}</datalist></label>
        <label class="field"><span>Setor</span><input class="in" id="cSetor" value="${esc(c.setor)}"></label>
        <label class="field"><span>Tipo de contrato</span><select class="in" id="cTipo">${optsHTML(TIPOS_CONTRATO,c.tipo_contrato)}</select></label>
        <label class="field"><span>Situação</span><select class="in" id="cSt">${Object.entries(COL_ST).map(([k,t])=>`<option value="${k}" ${c.status===k?"selected":""}>${t}</option>`).join("")}</select></label>
        <label class="field"><span>Data de admissão</span><input class="in" id="cAdm" type="date" value="${esc(c.admissao||"")}"></label>
        ${COL_CAMPOS.map(campo).join("")}
        <label class="field wide"><span>Observações</span><textarea class="in" data-d="obs" rows="2">${esc(d.obs||"")}</textarea></label>
      </div>
      <p class="hint" style="margin-top:12px">MEI no próprio nome: deixe razão social e representante em branco, que o contrato usa o nome e o CPF da pessoa. ME (ou MEI com outro nome): escolha o tipo, preencha a razão social e o representante; o CPF acima é o do representante.</p>
    </section>
    <section class="sec" id="cFormSec">
      <div class="sechead"><h2>Formulário do prestador</h2></div>
      <div id="colabForm"></div>
    </section>
    <section class="sec" id="cDocsSec">
      <div class="sechead"><h2>Contratos e termos</h2></div>
      <div class="rowbtns" style="margin-bottom:12px"><button class="btn primary small" data-gen="prestador">Gerar contrato</button><button class="btn ghost small" data-gen="comodato">Termo de comodato</button><button class="btn ghost small" data-gen="encerramento">Termo de encerramento</button>
        <button class="btn ghost small" id="cAnexo">Anexar contrato feito fora</button></div>
      ${docs.length?`<div class="clients">${docs.map(x=>`<button class="row" data-doc="${x.id}"><div><div class="name">${esc(DOC_TIPOS[x.tipo]?.nome||x.tipo)}</div><div class="pkg">atualizado ${quando(x.atualizado_em)}${parado(x)?" · ⚠ parado":""}${x.campos?.anexado?" · anexado":""}</div></div><div class="rowr">${pillDoc(x)}</div></button>`).join("")}</div>`
        :`<p class="hint">${d.contrato_fora?"Tem contrato assinado fora do sistema: use <b>Anexar contrato já assinado</b> para guardar o PDF aqui.":"Nenhum documento ainda."}</p>`}
    </section>
    ${eqClientesHTML(c)}
    <div class="foot" style="display:flex;gap:10px"><button class="btn danger small" id="cDel">Excluir cadastro</button></div>`;
  if(velho)$("#colabForm").replaceWith(velho);S._colabRen=c.id;
  queueMicrotask(()=>{if(S.view!=="colab")return;if(typeof glCartoes==="function")glCartoes();
    if(mesma){if(foco)$("#main "+foco)?.focus({preventScroll:true});window.scrollTo(0,y0)}});
  const m=$("#main");
  const salvar=()=>saveSoon("colab:"+c.id,async()=>{const n=await DOCS.salvarColab({...c});c.atualizado_em=n.atualizado_em});
  $("#back").onclick=renderEquipe;
  if(typeof bindLinkColab==="function")bindLinkColab(c);
  eqBindClientes(c,salvar);
  lockSecs(m,"col:"+c.id);
  $("#cNome").oninput=e=>{const v=upName(e.target.value);if(!v)return;c.nome=v;$("h1",m).textContent=v;salvar()};
  $("#cCargo").oninput=e=>{c.cargo=e.target.value.trim().toLocaleUpperCase("pt-BR");salvar()};
  $("#cSetor").oninput=e=>{c.setor=e.target.value.trim().toLocaleUpperCase("pt-BR");salvar()};
  $("#cTipo").onchange=e=>{c.tipo_contrato=e.target.value;salvar()};
  $("#cSt").onchange=e=>{c.status=e.target.value;salvar();renderColab()};
  $("#cAdm").onchange=e=>{c.admissao=e.target.value||null;salvar()};
  m.querySelectorAll("[data-d]").forEach(el=>{
    const o=(COL_CAMPOS.find(x=>x[0]===el.dataset.d)||[])[2]||{};
    el.addEventListener("input",()=>{if(o.mask){const v=mask(o.mask,el.value);if(v!==el.value)el.value=v}c.dados={...c.dados,[el.dataset.d]:el.value.trim()};salvar()});
    if(o.money)el.addEventListener("blur",()=>{if(el.value.trim()){el.value=money(el.value);c.dados={...c.dados,valor:el.value};salvar()}});
  });
  m.querySelectorAll("[data-gen]").forEach(b=>b.onclick=()=>{flushTimers();novoDocModal({tipo:b.dataset.gen,colaborador_id:c.id,campos:camposDoColab(c,b.dataset.gen)})});
  m.querySelectorAll("[data-doc]").forEach(b=>b.onclick=()=>docModal(CT.docs.find(x=>x.id===b.dataset.doc)));
  $("#cAnexo").onclick=()=>anexarModal({tipo:"prestador",tipos:["prestador","encerramento","comodato"],colaborador_id:c.id,data:c.admissao||"",
    depois:x=>{if(x.tipo==="prestador"&&c.dados?.contrato_fora){c.dados={...c.dados,contrato_fora:false};salvar()}renderColab();docModal(x)}});
  $("#cDel").onclick=async()=>{
    if(docs.length){toast("Esse prestador tem documentos. Marque como Desligado em vez de excluir.",6000);return}
    if(!confirm(`Excluir o cadastro de ${c.nome}? Não dá para desfazer.`))return;
    try{await DOCS.excluirColab(c.id);CT.colabs=CT.colabs.filter(x=>x.id!==c.id);renderEquipe()}catch(e){toast("Não foi possível excluir.")}
  };
}

/* =================== INVENTÁRIO ===================
   Itens da empresa. Os do comodato saem daqui. Importa a planilha (.xlsx ou .csv) com as colunas
   ID, Descrição, Categoria, Localização / Responsável, Quantidade, Status, Valor, Data de Aquisição, Observações. */
const INV_CAMPOS=[["descricao","Descrição",{wide:1}],["serie","Modelo / nº de série",{}],["categoria","Categoria",{}],["local","Localização / responsável",{}],
  ["quantidade","Quantidade",{num:1}],["valor","Valor (R$)",{money:1}],["status","Status",{}],["aquisicao","Data de aquisição",{}],["codigo","ID da planilha",{}],["obs","Observações",{wide:1}]];
async function renderInventario(){
  flushTimers();S.view="inventario";S.fichaId=null;CT.colabId=null;renderTop();$("#layer").innerHTML="";
  const m=$("#main");
  if(!CT.docs){m.innerHTML=`<div class="loading">Carregando…</div>`;try{await carregarDocs()}catch(e){m.innerHTML=`<div class="empty"><strong>Não foi possível carregar</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="inventario")return;
  const all=CT.inv||[],q=norm(CT.iq||""),com=comQuemEsta();
  const list=all.filter(it=>!q||norm(`${it.descricao} ${it.local} ${it.categoria} ${it.serie} ${it.codigo} ${com[it.id]||""}`).includes(q));
  const emprestados=all.filter(it=>com[it.id]).length;
  m.innerHTML=`
    <button class="back" id="back">‹ Equipe</button>
    <div class="listhead"><div class="grow"><h1>Inventário</h1>
      <p class="sub">${all.length} ${all.length===1?"item":"itens"}${emprestados?` · ${emprestados} em comodato`:""}</p></div>
      <button class="btn ghost" id="invConf">Conferência</button>
      <label class="btn ghost" style="cursor:pointer">Importar planilha<input type="file" accept=".xlsx,.csv" id="invImp" hidden></label>
      <button class="btn primary" id="invNovo">Novo item</button></div>
    ${all.length?`<div class="tools"><input class="search" id="invq" type="search" placeholder="Buscar por item, local, categoria ou pessoa" value="${esc(CT.iq||"")}"></div>`:""}
    <div class="clients">${!all.length?`<div class="empty"><strong>Inventário vazio</strong>Importe a planilha (.xlsx) ou cadastre os itens em Novo item.</div>`
      :!list.length?`<div class="empty">Nada encontrado.</div>`
      :list.map(it=>`<button class="row" data-id="${it.id}"><div><div class="name">${esc(it.descricao)}${it.quantidade>1?` <span style="opacity:.6">(${it.quantidade} un.)</span>`:""}</div>
        <div class="pkg">${esc([it.categoria,it.local,it.serie,it.valor!=null?"R$ "+money(it.valor):""].filter(Boolean).join(" · "))}</div></div>
        <div class="rowr">${com[it.id]?`<span class="pill prog">com ${esc(com[it.id])}</span>`:""}</div></button>`).join("")}</div>`;
  $("#back").onclick=renderEquipe;
  $("#invNovo").onclick=()=>invModal({descricao:"",quantidade:1});
  $("#invConf").onclick=()=>{window.scrollTo(0,0);renderConferencia()};
  const qi=$("#invq");if(qi)qi.oninput=e=>{CT.iq=e.target.value;const pos=e.target.selectionStart;renderInventario();const n=$("#invq");n.focus();n.setSelectionRange(pos,pos)};
  m.querySelectorAll(".row[data-id]").forEach(b=>b.onclick=()=>invModal(all.find(x=>x.id===b.dataset.id)));
  $("#invImp").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(f)importarInventario(f)};
}
function invModal(it){
  const w=modal(`<h2>${it.id?"Item do inventário":"Novo item"}</h2>
    <div class="grid2">${INV_CAMPOS.map(([k,l,o])=>`<label class="field ${o.wide?"wide":""}"><span>${l}</span><input class="in" data-k="${k}" ${o.num||o.money?'inputmode="decimal"':""} value="${esc(it[k]==null?"":o.money?money(it[k]):it[k])}"></label>`).join("")}</div>
    <div class="foot">${it.id?`<button class="btn danger" id="ivDel">Excluir</button>`:""}<span class="spacer"></span><button class="btn ghost" id="ivCancel">Cancelar</button><button class="btn primary" id="ivOk">Salvar</button></div>`);
  $("#ivCancel",w).onclick=()=>w.remove();
  $("#ivOk",w).onclick=async()=>{
    const x={...it};w.querySelectorAll("[data-k]").forEach(el=>{const o=INV_CAMPOS.find(c=>c[0]===el.dataset.k)[2],v=el.value.trim();
      x[el.dataset.k]=o.money?(v?numBR(v):null):o.num?(parseInt(v)||1):v});
    if(!x.descricao){toast("Escreva a descrição.");return}
    try{const n=await DOCS.salvarInv(x);CT.inv=[...(CT.inv||[]).filter(o=>o.id!==n.id),n].sort((a,b)=>a.descricao.localeCompare(b.descricao,"pt-BR"));w.remove();(S.view==="conferencia"?renderConferencia:renderInventario)()}
    catch(e){toast("Não foi possível salvar: "+(e.message||e),7000)}};
  const del=$("#ivDel",w);if(del)del.onclick=async()=>{
    if(!confirm(`Excluir "${it.descricao}" do inventário? Os termos já gerados não mudam.`))return;
    try{await DOCS.excluirInv(it.id);CT.inv=CT.inv.filter(o=>o.id!==it.id);w.remove();renderInventario()}catch(e){toast("Não foi possível excluir.")}};
}
const numBR=v=>{v=String(v).replace(/[^\d,.\-]/g,"");if(v.includes(","))v=v.replace(/\./g,"").replace(",",".");const n=parseFloat(v);return isNaN(n)?null:n};
// lê a primeira aba da planilha que tenha a coluna de descrição/item
async function lerPlanilha(file){
  if(/\.csv$/i.test(file.name)){const t=await file.text(),sep=(t.split("\n")[0].match(/;/g)||[]).length?";":",";
    return t.split(/\r?\n/).filter(l=>l.trim()).map(l=>l.split(sep).map(c=>c.replace(/^"|"$/g,"").trim()))}
  const zip=await JSZip.loadAsync(file),txt=async n=>zip.file(n)?zip.file(n).async("string"):"";
  const dec=s=>s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");
  const ss=[...(await txt("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m=>dec([...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(x=>x[1]).join("")));
  const col=r=>r.replace(/\d+/g,"").split("").reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
  const abas=Object.keys(zip.files).filter(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a,b)=>parseInt(a.match(/\d+/))-parseInt(b.match(/\d+/)));
  for(const a of abas){
    const rows=[...(await txt(a)).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(r=>{const out=[];
      for(const c of r[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
        const v=(c[3]||"").match(/<v>([^<]*)<\/v>/)?.[1]??[...(c[3]||"").matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map(x=>x[1]).join("");
        out[col(c[1])]=/t="s"/.test(c[2])&&v!==""?ss[+v]:dec(v)}
      return Array.from(out,x=>x??"")});
    if(rows.some(r=>r.some(c=>/^(descri|item$|equipamento)/i.test(norm(String(c))))))return rows;
  }
  return[];
}
async function importarInventario(file){
  let rows;try{rows=await lerPlanilha(file)}catch(e){toast("Não consegui ler a planilha: "+(e.message||e),7000);return}
  const hi=rows.findIndex(r=>r.some(c=>/^(descri|item$|equipamento)/i.test(norm(String(c)))));
  if(hi<0){toast("Não achei a coluna Descrição (ou Item) na planilha.",7000);return}
  const h=rows[hi].map(c=>norm(String(c))),acha=re=>h.findIndex(c=>re.test(c));
  const ix={codigo:acha(/^(id|codigo|cod)$/),descricao:acha(/^(descri|item$|equipamento)/),categoria:acha(/^categ/),local:acha(/^(local|respons)/),quantidade:acha(/^(quant|qtd)/),
    status:acha(/^status/),valor:acha(/^valor/),aquisicao:acha(/aquisi|compra/),obs:acha(/^obs/),serie:acha(/serie|modelo/)};
  const cel=(r,k)=>ix[k]<0?"":String(r[ix[k]]??"").trim();
  const dataXL=v=>/^\d{5}(\.0)?$/.test(v)?brDate(new Date(Date.UTC(1899,11,30)+parseFloat(v)*864e5).toISOString().slice(0,10)):v;
  const itens=rows.slice(hi+1).map(r=>({codigo:cel(r,"codigo").replace(/\.0$/,""),descricao:cel(r,"descricao"),categoria:cel(r,"categoria"),local:cel(r,"local"),
    quantidade:parseInt(cel(r,"quantidade"))||1,status:cel(r,"status"),valor:cel(r,"valor")?numBR(cel(r,"valor").replace(/\.0$/,"")):null,
    aquisicao:dataXL(cel(r,"aquisicao")),obs:cel(r,"obs"),serie:cel(r,"serie")})).filter(x=>x.descricao);
  if(!itens.length){toast("A planilha não tem itens.");return}
  const porCodigo=Object.fromEntries((CT.inv||[]).filter(x=>x.codigo).map(x=>[x.codigo,x]));
  const velhos=itens.filter(x=>x.codigo&&porCodigo[x.codigo]).map(x=>({...porCodigo[x.codigo],...x,id:porCodigo[x.codigo].id,serie:x.serie||porCodigo[x.codigo].serie}));
  const novos=itens.filter(x=>!(x.codigo&&porCodigo[x.codigo]));
  if(!confirm(`${itens.length} itens na planilha: ${novos.length} novos e ${velhos.length} que já existem (pelo ID) e vão ser atualizados. Nada é apagado. Importar?`))return;
  try{const out=await DOCS.importarInv(novos,velhos),ids=new Set(out.map(x=>x.id));
    CT.inv=[...(CT.inv||[]).filter(x=>!ids.has(x.id)),...out].sort((a,b)=>a.descricao.localeCompare(b.descricao,"pt-BR"));
    toast(`Inventário importado: ${out.length} itens.`);renderInventario()}
  catch(e){console.error(e);toast("Não foi possível importar: "+(e.message||e),8000)}
}

/* =================== CONFERÊNCIA DO INVENTÁRIO ===================
   Para passar sala por sala: itens agrupados por local, edição direto na lista,
   ✓ conferido em cada item e mover vários de uma vez. */
CT.cSel=new Set();CT.cFechados=new Set();
function renderConferencia(){
  flushTimers();S.view="conferencia";renderTop();$("#layer").innerHTML="";
  const m=$("#main"),all=CT.inv||[],q=norm(CT.cq||""),y=window.scrollY;
  const ok=all.filter(it=>it.conferido_em).length,pct=all.length?Math.round(ok*100/all.length):0;
  const vis=all.filter(it=>(!CT.cFalta||!it.conferido_em)&&(!q||norm(`${it.descricao} ${it.local} ${it.categoria} ${it.serie}`).includes(q)));
  const grupos={};vis.forEach(it=>(grupos[it.local||"Sem local"]=grupos[it.local||"Sem local"]||[]).push(it));
  const locais=[...new Set([...all.map(it=>it.local).filter(Boolean),...(CT.colabs||[]).filter(c=>c.status!=="desligado").map(c=>c.nome.split(" ")[0][0]+c.nome.split(" ")[0].slice(1).toLowerCase())])].sort((a,b)=>a.localeCompare(b,"pt-BR"));
  const linha=it=>`<div class="cf-row ${it.conferido_em?"ok":""}" data-id="${it.id}">
      <input type="checkbox" class="cf-sel" ${CT.cSel.has(it.id)?"checked":""} aria-label="Selecionar">
      <div class="cf-nome"><div class="name">${esc(it.descricao)}</div><div class="pkg">${esc([it.categoria,it.codigo&&"ID "+it.codigo,it.serie].filter(Boolean).join(" · "))}</div></div>
      <div class="cf-campos"><label class="cf-f"><span>Qtd</span><input class="in" data-f="quantidade" inputmode="numeric" value="${it.quantidade??1}"></label>
      <label class="cf-f cf-local"><span>Local / responsável</span><input class="in" data-f="local" list="cfLocais" value="${esc(it.local||"")}"></label>
      <label class="cf-f"><span>Valor (R$)</span><input class="in" data-f="valor" inputmode="decimal" value="${it.valor!=null?money(it.valor):""}"></label></div>
      <button class="cf-ok" title="${it.conferido_em?"Conferido em "+new Date(it.conferido_em).toLocaleDateString("pt-BR")+" (clique para desmarcar)":"Marcar como conferido"}">${it.conferido_em?"✓":"Conferir"}</button>
    </div>`;
  m.innerHTML=`
    <style>
      .cf-bar{position:sticky;top:0;z-index:5;background:var(--bg);padding:10px 0;border-bottom:1px solid var(--line);margin-bottom:12px}
      .cf-prog{height:8px;border-radius:6px;background:var(--surface2);overflow:hidden;margin:8px 0}.cf-prog i{display:block;height:100%;background:#2e9e5b}
      .cf-grp{margin-bottom:14px;border:1px solid var(--line);border-radius:var(--r-ctl,12px);background:var(--surface);overflow:hidden}
      .cf-grp>summary{padding:12px 14px;cursor:pointer;font-weight:700;display:flex;gap:8px;align-items:center}
      .cf-grp>summary small{font-weight:400;color:var(--muted)}
      .cf-row{display:grid;grid-template-columns:auto 1fr minmax(300px,380px) auto;gap:10px;align-items:end;padding:10px 14px;border-top:1px solid var(--line)}
      .cf-campos{display:grid;grid-template-columns:56px 1fr 100px;gap:8px}
      .cf-row.ok{background:color-mix(in srgb,#2e9e5b 10%,transparent)}
      .cf-row .cf-sel{width:18px;height:18px;align-self:center}
      .cf-f{display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--muted)}.cf-f .in{height:34px;padding:0 8px}
      .cf-ok{height:34px;min-width:84px;border-radius:var(--r-xs,8px);border:1px solid var(--line);background:var(--surface2);color:var(--text);font-weight:600;cursor:pointer}
      .cf-row.ok .cf-ok{background:#2e9e5b;border-color:#2e9e5b;color:#fff}
      @media(max-width:720px){.cf-row{grid-template-columns:auto 1fr auto;align-items:center}.cf-campos{grid-column:1/4;grid-template-columns:52px 1fr 92px}.cf-ok{grid-row:1;grid-column:3}}
    </style>
    <button class="back" id="back">‹ Inventário</button>
    <div class="listhead"><div class="grow"><h1>Conferência do inventário</h1>
      <p class="sub">${ok} de ${all.length} conferidos (${pct}%)</p></div>
      <button class="btn ghost" id="cfZerar">Nova conferência</button></div>
    <div class="cf-bar">
      <div class="cf-prog"><i style="width:${pct}%"></i></div>
      <div class="tools" style="margin:0"><input class="search" id="cfq" type="search" placeholder="Buscar item ou local" value="${esc(CT.cq||"")}">
        <div class="seg"><button data-falta="0" aria-pressed="${!CT.cFalta}">Todos</button><button data-falta="1" aria-pressed="${!!CT.cFalta}">Só os que faltam</button></div></div>
      ${CT.cSel.size?`<div class="rowbtns" style="margin-top:10px;align-items:center"><b>${CT.cSel.size} selecionado${CT.cSel.size>1?"s":""}</b>
        <input class="in" id="cfPara" list="cfLocais" placeholder="Mover para (local ou pessoa)" style="max-width:240px;height:34px">
        <button class="btn primary small" id="cfMover">Mover</button><button class="btn ghost small" id="cfMarcar">Marcar conferidos</button><button class="btn ghost small" id="cfLimpar">Limpar seleção</button></div>`:""}
    </div>
    <datalist id="cfLocais">${locais.map(l=>`<option value="${esc(l)}">`).join("")}</datalist>
    ${!all.length?`<div class="empty"><strong>Inventário vazio</strong>Importe a planilha ou cadastre itens primeiro.</div>`
      :!vis.length?`<div class="empty">${CT.cFalta?"Tudo conferido aqui. 🎉":"Nada encontrado."}</div>`
      :Object.keys(grupos).sort((a,b)=>a.localeCompare(b,"pt-BR")).map(g=>{const its=grupos[g],okg=its.filter(i=>i.conferido_em).length;
        return`<details class="cf-grp" data-g="${esc(g)}" ${CT.cFechados.has(g)?"":"open"}><summary>${esc(g)} <small>${okg} de ${its.length} conferidos</small>
          <span style="flex:1"></span><button class="btn ghost small" data-tudo="${esc(g)}">Selecionar todos</button></summary>${its.map(linha).join("")}</details>`}).join("")}`;
  window.scrollTo(0,y);
  const acha=id=>CT.inv.find(x=>x.id===id);
  const grava=async(it,muda)=>{Object.assign(it,muda);try{Object.assign(it,await DOCS.salvarInv({...it}))}catch(e){toast("Não foi possível salvar: "+(e.message||e),7000)}};
  $("#back").onclick=()=>{window.scrollTo(0,0);renderInventario()};
  $("#cfZerar").onclick=async()=>{if(!confirm("Começar uma nova conferência? Todos os itens voltam para \"não conferido\" (nada é apagado)."))return;
    const marc=CT.inv.filter(i=>i.conferido_em).map(i=>({...i,conferido_em:null}));
    try{const out=await DOCS.importarInv([],marc);out.forEach(n=>Object.assign(acha(n.id),n));renderConferencia()}catch(e){toast("Não foi possível: "+(e.message||e),7000)}};
  const qi=$("#cfq");qi.oninput=e=>{CT.cq=e.target.value;const pos=e.target.selectionStart;renderConferencia();const n=$("#cfq");n.focus();n.setSelectionRange(pos,pos)};
  m.querySelectorAll("[data-falta]").forEach(b=>b.onclick=()=>{CT.cFalta=b.dataset.falta==="1";renderConferencia()});
  m.querySelectorAll("details.cf-grp").forEach(d=>d.addEventListener("toggle",()=>{d.open?CT.cFechados.delete(d.dataset.g):CT.cFechados.add(d.dataset.g)}));
  m.querySelectorAll("[data-tudo]").forEach(b=>b.onclick=e=>{e.preventDefault();(grupos[b.dataset.tudo]||[]).forEach(i=>CT.cSel.add(i.id));renderConferencia()});
  m.querySelectorAll(".cf-row").forEach(r=>{const it=acha(r.dataset.id);
    r.querySelector(".cf-sel").onchange=e=>{e.target.checked?CT.cSel.add(it.id):CT.cSel.delete(it.id);renderConferencia()};
    r.querySelector(".cf-ok").onclick=async()=>{await grava(it,{conferido_em:it.conferido_em?null:new Date().toISOString()});renderConferencia()};
    r.querySelector(".cf-nome").onclick=()=>invModal(it);r.querySelector(".cf-nome").style.cursor="pointer";
    r.querySelectorAll("[data-f]").forEach(el=>el.addEventListener("change",async()=>{const f=el.dataset.f,v=el.value.trim();
      const val=f==="valor"?(v?numBR(v):null):f==="quantidade"?(parseInt(v)||1):v;
      if(String(val??"")===String(it[f]??""))return;
      await grava(it,{[f]:val});if(f==="valor"&&val!=null)el.value=money(val);if(f==="local")renderConferencia()}));
  });
  const mover=$("#cfMover");if(mover)mover.onclick=async()=>{const para=$("#cfPara").value.trim();if(!para){toast("Escreva para onde mover.");return}
    const its=[...CT.cSel].map(acha).filter(Boolean).map(i=>({...i,local:para}));
    try{const out=await DOCS.importarInv([],its);out.forEach(n=>Object.assign(acha(n.id),n));CT.cSel.clear();toast(`${out.length} ${out.length>1?"itens movidos":"item movido"} para ${para}.`);renderConferencia()}
    catch(e){toast("Não foi possível mover: "+(e.message||e),7000)}};
  const marcar=$("#cfMarcar");if(marcar)marcar.onclick=async()=>{const agora=new Date().toISOString(),its=[...CT.cSel].map(acha).filter(Boolean).map(i=>({...i,conferido_em:agora}));
    try{const out=await DOCS.importarInv([],its);out.forEach(n=>Object.assign(acha(n.id),n));CT.cSel.clear();renderConferencia()}catch(e){toast("Não foi possível: "+(e.message||e),7000)}};
  const limpar=$("#cfLimpar");if(limpar)limpar.onclick=()=>{CT.cSel.clear();renderConferencia()};
}
