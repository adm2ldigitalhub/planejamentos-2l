/* =================== EQUIPE (colaboradores) ===================
   Cadastro da equipe com os contratos de cada pessoa. Dados pessoais: só quem tem "Valores e contratos".
   Usa o motor de documentos de contratos.js. */
const CARGOS=["SOCIAL MEDIA","COORDENADORA CRIATIVA","DESIGNER JÚNIOR","DESIGNER PLENO","DESIGNER SÊNIOR","EDITOR DE VÍDEO JÚNIOR","EDITOR DE VÍDEO PLENO","EDITOR DE VÍDEO SÊNIOR",
  "GESTOR DE TRÁFEGO JÚNIOR","GESTOR DE TRÁFEGO PLENO","COORDENADOR DE TRÁFEGO PAGO","DIRETOR DE TRÁFEGO PAGO","FILMMAKER PLENO","COORDENADOR AUDIOVISUAL","DIRETOR DE OPERAÇÕES"];
const TAMANHOS=["PP","P","M","G","GG","XG"];
const TIPOS_CONTRATO=["PJ","Estágio","CLT","Freelancer"];
const COL_ST={ativo:"Ativo",desligado:"Desligado"};
// campos guardados em "dados"
const COL_CAMPOS=[
  ["cpf","CPF",{mask:"cpf"}],
  ["cnpj","CNPJ",{mask:"cnpj"}],
  ["razao","Razão social (se não for MEI no próprio nome)",{wide:1}],
  ["responsavel","Responsável pela empresa (se não for a própria pessoa)",{wide:1}],
  ["telefone","Telefone/WhatsApp",{mask:"phone"}],
  ["email","E-mail",{}],
  ["nascimento","Data de nascimento",{date:1}],
  ["endereco","Endereço completo",{wide:1}],
  ["emergencia","Contato de emergência",{wide:1}],
  ["camiseta","Tamanho de camiseta",{list:TAMANHOS}],
  ["pix","Chave Pix",{}],
  ["valor","Valor mensal (R$)",{money:1}]];
const funcaoDoCargo=c=>{c=norm(c);return/social/.test(c)?"SOCIAL MEDIA":/trafego/.test(c)?"GESTOR DE TRÁFEGO":/film|audiovisual/.test(c)?"FILMMAKER":/design|editor|edic/.test(c)?"EDITOR/DESIGNER":""};
const hojeISO=()=>{const d=new Date();return`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
function camposDoColab(c,tipo){
  const d=c.dados||{},nome=d.razao||c.nome;
  if(tipo==="encerramento"){
    const orig=(CT.docs||[]).filter(x=>x.colaborador_id===c.id&&x.tipo==="prestador"&&x.status!=="cancelado").pop();
    return{"nome do prestador":nome,"CNPJ do prestador":d.cnpj||"","data de celebração do contrato original":orig?.campos?.["data da assinatura"]||c.admissao||"","data efetiva do encerramento":hojeISO()}}
  if(tipo==="comodato")return{"nome do prestador":c.nome,"CPF do prestador":d.cpf||"","CNPJ do prestador":d.cnpj||"","endereço do prestador":d.endereco||"","data da assinatura":hojeISO(),itens:itensDaPessoa(c)};
  return{"nome ou razão social do prestador":nome,"CNPJ do prestador":d.cnpj||"","nome do responsável":d.responsavel||c.nome,"CPF do responsável":d.cpf||"",
    "endereço do prestador":d.endereco||"","função":funcaoDoCargo(c.cargo),"valor mensal do prestador":d.valor?money(d.valor):"","data da assinatura":hojeISO()};
}
// itens do inventário cujo "local / responsável" é a pessoa (ex.: "Camila") já vêm marcados no comodato
function itensDaPessoa(c){const nome=norm(c.nome),primeiro=nome.split(" ")[0];
  return(CT.inv||[]).filter(it=>{const l=norm(it.local);return l&&(l===nome||l===primeiro||l.split(" ")[0]===primeiro&&nome.startsWith(l))})
    .map(it=>({inv:it.id,item:it.descricao+(it.quantidade>1?` (${it.quantidade} un.)`:""),serie:it.serie||"",valor:it.valor!=null?String(it.valor):""}))}
const docsDoColab=id=>(CT.docs||[]).filter(d=>d.colaborador_id===id);
function contratoDoColab(c){
  const ds=docsDoColab(c.id).filter(d=>d.tipo==="prestador"&&d.status!=="cancelado");
  if(ds.length)return ds.some(d=>d.status==="concluido")?"contrato assinado":"contrato "+DOC_ST[ds[0].status].toLowerCase();
  return c.dados?.contrato_fora?"contrato assinado fora do sistema (anexar o PDF)":"⚠ contrato pendente";
}

async function renderEquipe(){
  flushTimers();S.view="equipe";S.fichaId=null;CT.colabId=null;renderTop();$("#layer").innerHTML="";
  const m=$("#main");
  if(!CT.docs){m.innerHTML=`<div class="loading">Carregando…</div>`;try{await carregarDocs()}catch(e){console.error(e);m.innerHTML=`<div class="empty"><strong>Não foi possível carregar a equipe</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="equipe")return;
  const all=CT.colabs,q=norm(CT.eq),grupo=c=>c.status==="desligado"?"desligado":"ativo";
  const counts={ativo:0,desligado:0,todos:all.length};all.forEach(c=>counts[grupo(c)]++);
  const list=all.filter(c=>(CT.efiltro==="todos"||grupo(c)===CT.efiltro)&&(!q||norm(c.nome).includes(q)||norm(c.cargo).includes(q)));
  const seg=[["ativo","Ativos"],["desligado","Desligados"],["todos","Todos"]].map(([k,t])=>`<button data-f="${k}" aria-pressed="${CT.efiltro===k}">${t}<b>${counts[k]}</b></button>`).join("");
  const semContrato=all.filter(c=>grupo(c)==="ativo"&&!docsDoColab(c.id).some(d=>d.tipo==="prestador"&&d.status!=="cancelado")).length;
  m.innerHTML=`
    ${DOCS.demo?`<div class="banner">Modo demonstração: a equipe fica só neste navegador.</div>`:""}
    <div class="listhead"><div class="grow"><h1>Equipe</h1>
      <p class="sub">${counts.ativo} ${counts.ativo===1?"ativo":"ativos"}${semContrato?` · ${semContrato} com contrato pendente ou fora do sistema`:""}</p></div>
      <button class="btn ghost" id="eqInv">Inventário</button><button class="btn primary" id="eqNovo">Novo prestador</button></div>
    ${all.length?`<div class="tools"><input class="search" id="eqq" type="search" placeholder="Buscar por nome ou cargo" value="${esc(CT.eq)}"><div class="seg">${seg}</div></div>`:""}
    <div class="clients">${!all.length?`<div class="empty"><strong>Nenhum prestador cadastrado</strong>Clique em Novo prestador.</div>`:!list.length?`<div class="empty">Ninguém nesse filtro.</div>`
      :list.map(c=>`<button class="row" data-id="${c.id}"><div><div class="name">${esc(c.nome)}</div>
        <div class="pkg">${esc(c.cargo||"sem cargo")} · ${esc(c.tipo_contrato)}${c.admissao?` · desde ${brDate(c.admissao)}`:""} · ${esc(contratoDoColab(c))}</div></div>
        <div class="rowr"><span class="pill ${c.status==="desligado"?"encerrado":"ativo"}">${COL_ST[c.status]||c.status}</span></div></button>`).join("")}</div>`;
  $("#eqInv").onclick=renderInventario;
  $("#eqNovo").onclick=async()=>{const nome=upName(prompt("Nome completo do prestador:")||"");if(!nome)return;
    try{const c=await DOCS.salvarColab({nome,status:"ativo",tipo_contrato:"PJ",admissao:hojeISO(),dados:{}});CT.colabs.push(c);abrirColab(c.id)}catch(e){toast("Não foi possível cadastrar: "+(e.message||e),7000)}};
  const qi=$("#eqq");if(qi)qi.oninput=e=>{CT.eq=e.target.value;const pos=e.target.selectionStart;renderEquipe();const n=$("#eqq");n.focus();n.setSelectionRange(pos,pos)};
  m.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{CT.efiltro=b.dataset.f;renderEquipe()});
  m.querySelectorAll(".row[data-id]").forEach(b=>b.onclick=()=>abrirColab(b.dataset.id));
}
async function abrirColab(id){if(!CT.docs)await carregarDocs();if(CT.colabId!==id)S.unlocked.clear();CT.colabId=id;window.scrollTo(0,0);renderColab()}
function renderColab(){
  flushTimers();S.view="colab";renderTop();$("#layer").innerHTML="";
  const c=CT.colabs.find(x=>x.id===CT.colabId);if(!c){renderEquipe();return}
  c.dados=c.dados||{};const d=c.dados,docs=docsDoColab(c.id);
  const campo=([k,label,o])=>o.list?`<label class="field"><span>${esc(label)}</span><select class="in" data-d="${k}">${optsHTML(o.list,d[k]||"","—")}</select></label>`:`<label class="field ${o.wide?"wide":""}"><span>${esc(label)}</span><input class="in" data-d="${k}" type="${o.date?"date":"text"}" ${o.mask?`data-mask="${o.mask}" inputmode="numeric"`:o.money?'inputmode="decimal"':""} value="${esc(d[k]||"")}"></label>`;
  $("#main").innerHTML=`
    <button class="back" id="back">‹ Toda a equipe</button>
    <div class="ehead"><div class="grow"><h1>${esc(c.nome)}</h1>
      <p class="sub">${esc(c.cargo||"sem cargo")} · ${COL_ST[c.status]||c.status}${c.admissao?` · desde ${brDate(c.admissao)}`:""}</p></div></div>
    <section class="sec" data-lock="cad">
      <div class="sechead"><h2>Cadastro e contrato</h2><span class="lock">Só administrador</span></div>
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
      <p class="hint" style="margin-top:12px">MEI no próprio nome: deixe razão social e responsável em branco, que o contrato usa o nome e o CPF da pessoa.</p>
    </section>
    <section class="sec">
      <div class="sechead"><h2>Formulário do prestador</h2></div>
      <div id="colabForm"></div>
    </section>
    <section class="sec">
      <div class="sechead"><h2>Contratos e termos</h2></div>
      <div class="rowbtns" style="margin-bottom:12px"><button class="btn primary small" data-gen="prestador">Gerar contrato</button><button class="btn ghost small" data-gen="comodato">Termo de comodato</button><button class="btn ghost small" data-gen="encerramento">Termo de encerramento</button>
        <label class="btn ghost small" style="cursor:pointer">Anexar contrato já assinado<input type="file" accept=".pdf,application/pdf" id="cAnexo" hidden></label></div>
      ${docs.length?`<div class="clients">${docs.map(x=>`<button class="row" data-doc="${x.id}"><div><div class="name">${esc(DOC_TIPOS[x.tipo]?.nome||x.tipo)}</div><div class="pkg">atualizado ${quando(x.atualizado_em)}${parado(x)?" · ⚠ parado":""}${x.campos?.anexado?" · anexado":""}</div></div><div class="rowr">${pillDoc(x)}</div></button>`).join("")}</div>`
        :`<p class="hint">${d.contrato_fora?"Tem contrato assinado fora do sistema: use <b>Anexar contrato já assinado</b> para guardar o PDF aqui.":"Nenhum documento ainda."}</p>`}
    </section>
    <div class="foot" style="display:flex;gap:10px"><button class="btn danger small" id="cDel">Excluir cadastro</button></div>`;
  const m=$("#main");
  const salvar=()=>saveSoon("colab:"+c.id,async()=>{const n=await DOCS.salvarColab({...c});c.atualizado_em=n.atualizado_em});
  $("#back").onclick=renderEquipe;
  if(typeof bindLinkColab==="function")bindLinkColab(c);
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
  $("#cAnexo").onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const data=prompt("Data em que o contrato foi assinado (DD/MM/AAAA):",c.admissao?brDate(c.admissao):"");if(data===null)return;
    const iso=/^\d{2}\/\d{2}\/\d{4}$/.test(data.trim())?data.trim().split("/").reverse().join("-"):"";
    try{
      let x=await DOCS.salvar({tipo:"prestador",colaborador_id:c.id,client_id:null,parte:d.razao||c.nome,status:"concluido",arquivos:[],historico:[],
        campos:{"nome ou razão social do prestador":d.razao||c.nome,"CNPJ do prestador":d.cnpj||"","data da assinatura":iso,anexado:"1"}});
      const nome=`Contrato de prestador - ${c.nome} - assinado.pdf`,path=await DOCS.subir(x.id,nome,file);
      x.arquivos=[{etapa:"concluido",nome,path,em:new Date().toISOString()}];historicoAdd(x,"concluido","Contrato assinado anexado");
      try{await arquivarNoDrive(x,x.arquivos[0],file)}catch(e){console.warn("Drive do adm:",e)}
      x=await DOCS.salvar(x);CT.docs=[x,...CT.docs];
      if(d.contrato_fora){c.dados={...c.dados,contrato_fora:false};salvar()}
      toast("Contrato anexado.");renderColab();
    }catch(err){console.error(err);toast("Não foi possível anexar: "+(err.message||err),8000)}
  };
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
  const qi=$("#invq");if(qi)qi.oninput=e=>{CT.iq=e.target.value;const pos=e.target.selectionStart;renderInventario();const n=$("#invq");n.focus();n.setSelectionRange(pos,pos)};
  m.querySelectorAll(".row[data-id]").forEach(b=>b.onclick=()=>invModal(all.find(x=>x.id===b.dataset.id)));
  $("#invImp").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(f)importarInventario(f)};
}
function invModal(it){
  const w=modal(`<h2>${it.id?"Item do inventário":"Novo item"}</h2>
    <div class="grid2">${INV_CAMPOS.map(([k,l,o])=>`<label class="field ${o.wide?"wide":""}"><span>${l}</span><input class="in" data-k="${k}" ${o.num||o.money?'inputmode="decimal"':""} value="${esc(it[k]==null?"":o.money?money(it[k]):it[k])}"></label>`).join("")}</div>
    <div class="foot">${it.id?`<button class="btn danger small" id="ivDel">Excluir</button>`:""}<span class="spacer"></span><button class="btn ghost" id="ivCancel">Cancelar</button><button class="btn primary" id="ivOk">Salvar</button></div>`);
  $("#ivCancel",w).onclick=()=>w.remove();
  $("#ivOk",w).onclick=async()=>{
    const x={...it};w.querySelectorAll("[data-k]").forEach(el=>{const o=INV_CAMPOS.find(c=>c[0]===el.dataset.k)[2],v=el.value.trim();
      x[el.dataset.k]=o.money?(v?numBR(v):null):o.num?(parseInt(v)||1):v});
    if(!x.descricao){toast("Escreva a descrição.");return}
    try{const n=await DOCS.salvarInv(x);CT.inv=[...(CT.inv||[]).filter(o=>o.id!==n.id),n].sort((a,b)=>a.descricao.localeCompare(b.descricao,"pt-BR"));w.remove();renderInventario()}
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
