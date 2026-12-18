/* =================== CONTRATOS ===================
   Gera contratos e termos a partir dos modelos .docx (mesmos campos ${"..."} do D4Sign),
   guarda cada documento e acompanha a assinatura pelo gov.br (assinador.iti.br).
   Só quem tem o acesso "Valores e contratos" usa. Os arquivos ficam no bucket privado "contratos". */

const PLANOS_DOC=["PLANO PRESENÇA","PLANO META","PLANO PERFORMANCE","PLANO CRESCIMENTO","PLANO START","PLANO MEDIA","PLANO MASTER"];
const SERVICOS_DOC=["PRODUÇÃO DE CONTEÚDO","SOCIAL MEDIA","TRÁFEGO PAGO","PRODUÇÃO DE CONTEÚDO & SOCIAL MEDIA","PRODUÇÃO DE CONTEÚDO & TRÁFEGO PAGO","SOCIAL MEDIA & TRÁFEGO PAGO","PRODUÇÃO DE CONTEÚDO & SOCIAL MEDIA & TRÁFEGO PAGO"];
const ENQUADRAMENTOS=["Microempreendedor Individual (MEI)","Microempresa (ME)"];
const enquadramentoDe=t=>/^me$|micro ?empresa|ltda|\bme\b/i.test(String(t||"").trim())&&!/mei/i.test(String(t||""))?ENQUADRAMENTOS[1]:ENQUADRAMENTOS[0];
const FUNCOES_DOC=["SOCIAL MEDIA","GESTOR DE TRÁFEGO","EDITOR/DESIGNER","FILMMAKER"];

// tipos de documento: campos com o MESMO nome usado no modelo (${"nome do campo"})
const DOC_TIPOS={
  cliente:{nome:"Contrato de cliente",parte:"cliente",campos:[
    ["razão social","Razão social",{req:1,wide:1}],
    ["CNPJ contratante","CNPJ",{req:1,mask:"cnpj"}],
    ["nome fantasia","Nome fantasia",{vazio:"não possui"}],
    ["endereço completo contratante","Endereço completo",{req:1,wide:1}],
    ["nome do representante legal","Representante legal",{req:1,wide:1}],
    ["CPF do representante legal","CPF do representante",{req:1,mask:"cpf"}],
    ["nome do plano","Plano",{req:1,list:PLANOS_DOC}],
    ["serviços inclusos","Serviços inclusos",{req:1,list:SERVICOS_DOC,wide:1}],
    ["quantidade de vídeos","Vídeos por mês",{req:1}],
    ["quantidade de artes","Artes por mês",{req:1}],
    ["valor mensal do plano","Valor mensal (R$)",{req:1,money:1}],
    ["dia de vencimento","Dia de vencimento",{req:1,list:[5,10,15,20,25,30]}],
    ["forma de pagamento","Forma de pagamento",{req:1,list:D4.pagamento,wide:1}],
    ["valor da taxa de implementação","Taxa de implementação (R$)",{req:1,money:1}],
    ["condição da taxa de implementação","Condição da taxa",{req:1,list:D4.condicao,wide:1}],
    ["prazo de fidelidade","Prazo de fidelidade",{req:1,list:D4.fidelidade}],
    ["data da assinatura","Data da assinatura",{req:1,date:1}]]},
  prestador:{nome:"Contrato de prestador",parte:"colaborador",campos:[
    ["nome ou razão social do prestador","Nome ou razão social (MEI no próprio nome: nome da pessoa)",{req:1,wide:1}],
    ["enquadramento","Tipo de empresa",{req:1,list:ENQUADRAMENTOS}],
    ["CNPJ do prestador","CNPJ",{req:1,mask:"cnpj"}],
    ["nome do responsável","Representante (quem assina pela empresa)",{req:1,wide:1}],
    ["CPF do responsável","CPF do responsável",{req:1,mask:"cpf"}],
    ["endereço do prestador","Endereço completo",{req:1,wide:1}],
    ["função","Função",{req:1,list:FUNCOES_DOC}],
    ["valor mensal do prestador","Valor mensal (R$)",{req:1,money:1}],
    ["data da assinatura","Data da assinatura",{req:1,date:1}]]},
  encerramento:{nome:"Termo de encerramento de prestador",parte:"colaborador",campos:[
    ["nome do prestador","Nome ou razão social do prestador",{req:1,wide:1}],
    ["enquadramento","Tipo de empresa",{req:1,list:ENQUADRAMENTOS}],
    ["CNPJ do prestador","CNPJ",{req:1,mask:"cnpj"}],
    ["nome do responsável","Representante (quem assina pela empresa)",{req:1,wide:1}],
    ["CPF do responsável","CPF do representante",{req:1,mask:"cpf"}],
    ["data de celebração do contrato original","Data do contrato original",{req:1,date:1}],
    ["data efetiva do encerramento","Data do encerramento",{req:1,date:1}]]},
  // itens: o modelo tem UMA linha de tabela com ${"equipamento"} ${"modelo ou série"} ${"valor"}; a AURIA repete a linha para cada item
  comodato:{nome:"Termo de comodato de equipamentos",parte:"colaborador",
    lista:{campo:"itens",tokens:{"equipamento":"item","modelo ou série":"serie","valor":"valor"}},campos:[
    ["nome do prestador","Nome ou razão social do prestador",{req:1,wide:1}],
    ["enquadramento","Tipo de empresa",{req:1,list:ENQUADRAMENTOS}],
    ["CNPJ do prestador","CNPJ",{req:1,mask:"cnpj"}],
    ["nome do responsável","Representante (quem assina pela empresa)",{req:1,wide:1}],
    ["CPF do responsável","CPF do representante",{req:1,mask:"cpf"}],
    ["endereço do prestador","Endereço completo",{req:1,wide:1}],
    ["data da assinatura","Data da assinatura",{req:1,date:1}]]}
};
// ordem das assinaturas: testemunha -> envio -> cliente (ou prestador) -> 2L, que fecha o documento
// so_parte: contrato que voltou assinado só pelo cliente (ou prestador); faltam testemunha e 2L
const SO_PARTE_OK=["gerado","enviado","parte"];
const etapaOk=(st,k)=>st==="so_parte"?SO_PARTE_OK.includes(k):DOC_ORDEM.indexOf(k)<=DOC_ORDEM.indexOf(st==="l2"?"parte":st);
const etapaAgora=(st,k)=>st==="so_parte"?k==="testemunha":DOC_ORDEM.indexOf(k)===DOC_ORDEM.indexOf(st==="l2"?"parte":st)+1;
const DOC_ST={gerado:"Gerado",testemunha:"Assinado pela testemunha",enviado:"Enviado para assinar",parte:"Assinado pela outra parte",so_parte:"Assinado só pela outra parte",l2:"Assinado pela 2L",concluido:"Concluído",cancelado:"Cancelado"};
const DOC_ORDEM=["gerado","testemunha","enviado","parte","concluido"];
const ASSINADOS=new Set(["testemunha","parte","so_parte","l2","concluido"]);   // arquivos com assinatura: fica só o mais recente
const stDoc=d=>d.status==="parte"||d.status==="so_parte"?`Assinado ${d.status==="so_parte"?"só ":""}${DOC_TIPOS[d.tipo]?.parte==="cliente"?"pelo cliente":"pelo prestador"}`:d.status==="concluido"?"Concluído":DOC_ST[d.status]||d.status;
const ASSINADOR="https://assinador.iti.br",VALIDADOR="https://validar.iti.gov.br";

/* ---------- dados (Supabase; no modo demonstração fica no navegador) ---------- */
const DOCS=(()=>{
  if(!store.demo){
    const sb=store.sb,ok=({data,error})=>{if(error)throw error;return data},B=()=>sb.storage.from("contratos");
    return{
      async modelos(){return ok(await sb.from("doc_modelos").select("*").order("criado_em",{ascending:false}))},
      async addModelo(tipo,file,tokens){const path=`modelos/${tipo}/${Date.now()}.docx`;
        ok(await B().upload(path,file,{contentType:file.type||"application/octet-stream"}));
        return ok(await sb.from("doc_modelos").insert({tipo,nome:file.name,path,tokens}).select().single())},
      async baixar(path){return ok(await B().download(path))},
      async lista(){return ok(await sb.from("documentos").select("*").order("atualizado_em",{ascending:false}))},
      async salvar(d){const{id,...row}=d;row.atualizado_em=new Date().toISOString();
        return ok(await(id?sb.from("documentos").update(row).eq("id",id):sb.from("documentos").insert(row)).select().single())},
      async removerArquivos(paths){if(paths.length)ok(await B().remove(paths))},
      async excluir(d){const paths=(d.arquivos||[]).map(a=>a.path);if(paths.length)ok(await B().remove(paths));ok(await sb.from("documentos").delete().eq("id",d.id))},
      async subir(docId,nome,blob){const path=`docs/${docId}/${Date.now()}-${nome.replace(/[^\w.\-]+/g,"_")}`;
        ok(await B().upload(path,blob,{contentType:blob.type||"application/octet-stream"}));return path},
      async link(path,nome){return ok(await B().createSignedUrl(path,300,{download:nome||true})).signedUrl},
      async colabs(){return ok(await sb.from("colaboradores").select("*").order("nome"))},
      async salvarColab(c){const{id,...row}=c;row.atualizado_em=new Date().toISOString();
        return ok(await(id?sb.from("colaboradores").update(row).eq("id",id):sb.from("colaboradores").insert(row)).select().single())},
      async excluirColab(id){ok(await sb.from("colaboradores").delete().eq("id",id))},
      async inventario(){return ok(await sb.from("inventario").select("*").order("descricao"))},
      async salvarInv(it){const{id,...row}=it;row.atualizado_em=new Date().toISOString();
        return ok(await(id?sb.from("inventario").update(row).eq("id",id):sb.from("inventario").insert(row)).select().single())},
      async importarInv(novos,velhos){const out=[],agora=new Date().toISOString();
        if(velhos.length)out.push(...ok(await sb.from("inventario").upsert(velhos.map(x=>({...x,atualizado_em:agora}))).select()));
        if(novos.length)out.push(...ok(await sb.from("inventario").insert(novos).select()));return out},
      async excluirInv(id){ok(await sb.from("inventario").delete().eq("id",id))},
      async pdf(nome,base64){return(await this.script({acao:"pdf",nome,base64})).base64},
      async lerContrato(body){const{data,error}=await sb.functions.invoke("contrato-ia",{body});
        if(error){let m=error.message||"";try{const j=await error.context.json();m=j.erro||j.error||m}catch(_){}throw new Error(m)}
        if(data?.erro)throw new Error(data.erro);return data},
      // guarda o PDF assinado no Drive do adm (pasta 2L - CONTRATOS), pelo script de contratos
      async arquivar(tipo,pessoa,nome,base64){return this.script({acao:"arquivar",tipo,pessoa,nome,base64})},
      async script(body){const{data,error}=await sb.functions.invoke("esteira-drive",{body});
        if(error){let m=error.message||"";try{const j=await error.context.json();m=j.error||j.erro||m}catch(_){}throw new Error(m)}
        if(data?.error)throw new Error(data.error);return data}
    };
  }
  // modo demonstração: tudo no navegador (para testar sem Supabase)
  const K="contratos-demo",files={};
  const db=()=>{try{return JSON.parse(localStorage.getItem(K))||{m:[],d:[]}}catch(e){return{m:[],d:[]}}};
  const put=x=>localStorage.setItem(K,JSON.stringify(x));
  const keep=async(path,blob)=>{files[path]=blob;try{localStorage.setItem("cf:"+path,await blobToDataURL(blob))}catch(e){}};
  const get=async path=>files[path]||(localStorage.getItem("cf:"+path)?await(await fetch(localStorage.getItem("cf:"+path))).blob():null);
  return{
    demo:true,
    async modelos(){return db().m.slice().reverse()},
    async addModelo(tipo,file,tokens){const x=db(),m={id:rid("m"),tipo,nome:file.name,path:`modelos/${tipo}/${Date.now()}.docx`,tokens,criado_em:new Date().toISOString()};await keep(m.path,file);x.m.push(m);put(x);return m},
    async baixar(path){return get(path)},
    async lista(){return db().d.slice().sort((a,b)=>b.atualizado_em.localeCompare(a.atualizado_em))},
    async salvar(d){const x=db();d={...d,atualizado_em:new Date().toISOString()};if(!d.id){d.id=rid("d");d.criado_em=d.atualizado_em;x.d.push(d)}else x.d=x.d.map(o=>o.id===d.id?d:o);put(x);return d},
    async excluir(d){const x=db();x.d=x.d.filter(o=>o.id!==d.id);put(x)},
    async removerArquivos(paths){for(const p of paths){delete files[p];try{localStorage.removeItem("cf:"+p)}catch(e){}}},
    async subir(docId,nome,blob){const path=`docs/${docId}/${Date.now()}-${nome}`;await keep(path,blob);return path},
    async link(path){const b=await get(path);return b?URL.createObjectURL(b):""},
    async colabs(){return(db().c||[]).slice().sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"))},
    async salvarColab(c){const x=db();x.c=x.c||[];c={...c,atualizado_em:new Date().toISOString()};if(!c.id){c.id=rid("p");x.c.push(c)}else x.c=x.c.map(o=>o.id===c.id?c:o);put(x);return c},
    async excluirColab(id){const x=db();x.c=(x.c||[]).filter(o=>o.id!==id);put(x)},
    async inventario(){return(db().i||[]).slice().sort((a,b)=>a.descricao.localeCompare(b.descricao,"pt-BR"))},
    async salvarInv(it){const x=db();x.i=x.i||[];it={...it};if(!it.id){it.id=rid("i");x.i.push(it)}else x.i=x.i.map(o=>o.id===it.id?it:o);put(x);return it},
    async importarInv(novos,velhos){const out=[];for(const it of[...velhos,...novos])out.push(await this.salvarInv(it));return out},
    async excluirInv(id){const x=db();x.i=(x.i||[]).filter(o=>o.id!==id);put(x)},
    async pdf(){throw new Error("O PDF precisa do Supabase e do script do Google (não funciona no modo demonstração).")},
    async lerContrato(){throw new Error("A leitura do contrato precisa do Supabase (não funciona no modo demonstração).")},
    async arquivar(){throw new Error("Arquivar no Drive não funciona no modo demonstração.")}
  };
})();
// manda o PDF final para o Drive do adm (2L - CONTRATOS / CLIENTES ou COLABORADORES / NOME). Não trava nada se falhar.
async function arquivarNoDrive(d,arquivo,blob){
  const colab=!!d.colaborador_id||["prestador","encerramento","comodato"].includes(d.tipo);
  const pessoa=d.client_id?(S.clients.find(c=>c.id===d.client_id)?.name||d.parte):d.colaborador_id?((CT.colabs||[]).find(c=>c.id===d.colaborador_id)?.nome||d.parte):d.parte;
  const r=await DOCS.arquivar(colab?"colaborador":"cliente",pessoa,arquivo.nome,await blobToB64(blob));
  arquivo.drive=r.url;return r;
}
const blobToB64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(",")[1]);r.onerror=rej;r.readAsDataURL(blob)});
const b64ToBlob=(b64,type)=>{const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Blob([u],{type})};

/* ---------- modelo .docx: campos ${"..."} ---------- */
const Q=`(?:&quot;|"|“|”)`;
const TOKEN_RE=new RegExp(`\\$\\{${Q}([^&"“”}]+?)${Q}(\\s*:\\s*${Q}assinatura${Q})?\\}`,"g");
const XML_PARTES=/^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const xmlEsc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
async function lerModelo(file){
  const zip=await JSZip.loadAsync(file),tokens=new Set();let quebrados=0;
  for(const f of zip.file(XML_PARTES)){
    const x=await f.async("string");let n=0;
    for(const m of x.matchAll(TOKEN_RE)){n++;if(!m[2])tokens.add(m[1].trim())}
    const texto=x.replace(/<[^>]+>/g,"");quebrados+=Math.max(0,(texto.match(/\$\{/g)||[]).length-n);
  }
  return{tokens:[...tokens],quebrados};
}
// valor do campo do jeito que vai escrito no documento
function textoCampo(o,v){
  v=String(v??"").trim();
  if(!v)return o.vazio||"";
  if(o.date)return/^\d{4}-\d{2}-\d{2}$/.test(v)?brDate(v):v;
  if(o.money)return"R$ "+money(v);   // o modelo não tem "R$" antes do campo
  return v;
}
async function montarDocx(modelo,tipo,campos){
  const zip=await JSZip.loadAsync(await DOCS.baixar(modelo.path));
  const spec=Object.fromEntries(DOC_TIPOS[tipo].campos.map(([k,,o])=>[k,o])),lista=DOC_TIPOS[tipo].lista;
  for(const f of zip.file(XML_PARTES)){
    let x=await f.async("string");
    if(lista){const itens=campos[lista.campo]||[],eh=k=>k.trim() in lista.tokens;
      x=x.replace(/<w:tr[ >][\s\S]*?<\/w:tr>/g,tr=>![...tr.matchAll(TOKEN_RE)].some(m=>eh(m[1]))?tr:
        itens.map(it=>tr.replace(TOKEN_RE,(m,k)=>!eh(k)?m:xmlEsc((v=>k.trim()==="valor"&&v?money(v):String(v??"").trim())(it[lista.tokens[k.trim()]])))).join(""))}
    zip.file(f.name,x.replace(TOKEN_RE,(m,k,assin)=>assin?"":xmlEsc(textoCampo(spec[k.trim()]||{},campos[k.trim()]))));
  }
  return zip.generateAsync({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}
const nomeArquivo=(d,ext)=>`${DOC_TIPOS[d.tipo].nome} - ${d.parte}`.replace(/[\\/:*?"<>|]+/g," ").trim()+"."+ext;

/* ---------- mensagens prontas do WhatsApp ---------- */
function mensagemDoc(d){
  const passo=`1. Acesse ${ASSINADOR} e entre com sua conta gov.br (precisa ser nível prata ou ouro).
2. Envie o arquivo que mandamos aqui.
3. Posicione a assinatura na linha acima do seu nome.
4. Baixe o arquivo assinado e nos envie por aqui.`;
  if(d.tipo==="encerramento")return`Olá! Segue o termo de encerramento do nosso contrato para assinatura pelo gov.br:\n\n${passo}\n\nFoi um prazer ter você no time. Muito obrigado por tudo e sucesso! 💙`;
  if(d.tipo==="prestador"||d.tipo==="comodato")return`Olá! Segue o seu ${d.tipo==="comodato"?"termo de comodato dos equipamentos":"contrato com a 2L Digital Hub"} para assinatura pelo gov.br:\n\n${passo}\n\nQualquer dúvida, é só chamar!`;
  return`Olá! Segue o contrato da 2L Digital Hub para assinatura. A assinatura é feita pelo gov.br, de graça e sem precisar tirar foto de documento:\n\n${passo}\n\nQualquer dúvida, estamos à disposição!`;
}

/* ---------- estado e utilidades ---------- */
const CT={docs:null,modelos:null,colabs:null,filtro:"andamento",q:"",efiltro:"ativo",eq:"",colabId:null};
async function carregarDocs(){[CT.docs,CT.modelos,CT.colabs,CT.inv]=await Promise.all([DOCS.lista(),DOCS.modelos(),DOCS.colabs(),DOCS.inventario().catch(e=>{console.warn("inventário:",e);return[]})]);return CT.docs}
const modeloAtual=tipo=>(CT.modelos||[]).find(m=>m.tipo===tipo);
const diasDesde=iso=>Math.floor((Date.now()-new Date(iso))/864e5);
const quando=iso=>{const n=diasDesde(iso);return n<=0?"hoje":n===1?"ontem":`há ${n} dias`};
const parado=d=>!["concluido","cancelado"].includes(d.status)&&diasDesde(d.atualizado_em)>=5;
function pillDoc(d){const cls=d.status==="concluido"?"sent":d.status==="cancelado"?"encerrado":d.status==="gerado"?"":"prog";return`<span class="pill ${cls}">${esc(stDoc(d))}</span>`}
function historicoAdd(d,status,txt){d.historico=[...(d.historico||[]),{status,em:new Date().toISOString(),txt:txt||DOC_ST[status]}];d.status=status}

/* ---------- aba Contratos ---------- */
async function renderContratos(){
  flushTimers();S.view="contratos";S.fichaId=null;renderTop();$("#layer").innerHTML="";
  const m=$("#main");
  if(!CT.docs){m.innerHTML=`<div class="loading">Carregando…</div>`;try{await carregarDocs()}catch(e){console.error(e);m.innerHTML=`<div class="empty"><strong>Não foi possível carregar os contratos</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="contratos")return;
  const lado=d=>d.client_id||d.tipo==="cliente"?"clientes":"equipe";
  const nLado={clientes:0,equipe:0,todos:CT.docs.length};CT.docs.forEach(d=>nLado[lado(d)]++);
  const all=CT.docs.filter(d=>(CT.lado||"todos")==="todos"||lado(d)===CT.lado),q=norm(CT.q);
  const grupo=d=>d.status==="concluido"?"concluidos":d.status==="cancelado"?"cancelados":"andamento";
  const counts={andamento:0,concluidos:0,cancelados:0,todos:all.length};all.forEach(d=>counts[grupo(d)]++);
  const list=all.filter(d=>(CT.filtro==="todos"||grupo(d)===CT.filtro)&&(!q||norm(`${d.parte} ${vinculoDoc(d)} ${DOC_TIPOS[d.tipo]?.nome||""}`).includes(q)));
  const ord=CT_ORDENS[CT.ordem]||CT_ORDENS.recentes;list.sort(ord.f);
  const seg=[["andamento","Em andamento"],["concluidos","Concluídos"],["cancelados","Cancelados"],["todos","Todos"]]
    .map(([k,t])=>`<button data-f="${k}" aria-pressed="${CT.filtro===k}">${t}<b>${counts[k]}</b></button>`).join("");
  const segLado=`<div class="seg">${[["clientes","Clientes"],["equipe","Equipe"],["todos","Todos"]].map(([k,t])=>`<button data-lado="${k}" aria-pressed="${(CT.lado||"todos")===k}">${t}<b>${nLado[k]}</b></button>`).join("")}</div>`;
  const ordSel=`<select class="in ct-ord" id="ctOrd" aria-label="Ordenar">${Object.entries(CT_ORDENS).map(([k,o])=>`<option value="${k}" ${(CT.ordem||"recentes")===k?"selected":""}>${o.t}</option>`).join("")}</select>`;
  const parados=all.filter(parado).length;
  m.innerHTML=`
    ${DOCS.demo?`<div class="banner">Modo demonstração: os contratos ficam só neste navegador.</div>`:""}
    <div class="listhead"><div class="grow"><h1>Contratos</h1>
      <p class="sub">${counts.andamento} em andamento${parados?` · ${parados} parado${parados>1?"s":""} há 5 dias ou mais`:""}</p></div>
      <button class="btn ghost" id="ctModelos">Modelos</button><button class="btn ghost" id="ctAnexar">Anexar contrato</button><button class="btn ghost" id="ctNovo">Novo documento</button>
      <button class="btn primary" id="ctForm">Enviar formulário${typeof novas==="function"&&novas()?` <span class="nbadge">${novas()}</span>`:""}</button></div>
    <style>.ct-ord{width:auto;min-width:190px;height:40px}</style>
    ${CT.docs.length?`<div class="tools">${segLado}</div>`:""}
    ${all.length?`<div class="tools"><input class="search" id="ctq" type="search" placeholder="Buscar por nome, empresa ou tipo" value="${esc(CT.q)}">${ordSel}<div class="seg">${seg}</div></div>`:""}
    <div class="clients">${
      !CT.docs.length?`<div class="empty"><strong>Nenhum documento ainda</strong>${CT.modelos.length?"Clique em Novo documento.":"Comece em <b>Modelos</b>: suba os arquivos .docx dos contratos uma vez só."}</div>`
      :!list.length?`<div class="empty">Nenhum documento nesse filtro.</div>`
      :list.map(d=>{const v=vinculoDoc(d),mostra=v&&norm(v)!==norm(d.parte);
        return`<button class="row" data-id="${d.id}"><div><div class="name">${esc(d.parte||"(sem nome)")}</div>
          <div class="pkg">${mostra?`<b>${esc(v)}</b> · `:""}${esc(DOC_TIPOS[d.tipo]?.nome||d.tipo)} · ${(CT.ordem==="criados"?"criado ":"atualizado ")+quando(CT.ordem==="criados"?d.criado_em:d.atualizado_em)}${parado(d)?" · ⚠ parado":""}</div></div>
          <div class="rowr">${pillDoc(d)}</div></button>`}).join("")
    }</div>
    ${aFazerContratos()}`;
  bindAFazer(m);
  if(!FR.lista)atualizarAvisos().then(()=>{if(S.view==="contratos")renderContratos()});
  $("#ctNovo").onclick=()=>novoDocModal();
  $("#ctAnexar").onclick=()=>anexarModal({depois:x=>{renderContratos();docModal(x)}});
  $("#ctForm").onclick=()=>renderFormularios("contratos");
  $("#ctModelos").onclick=modelosModal;
  const qi=$("#ctq");if(qi)qi.oninput=e=>{CT.q=e.target.value;const pos=e.target.selectionStart;renderContratos();const n=$("#ctq");n.focus();n.setSelectionRange(pos,pos)};
  m.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{CT.filtro=b.dataset.f;renderContratos()});
  m.querySelectorAll("[data-lado]").forEach(b=>b.onclick=()=>{CT.lado=b.dataset.lado;renderContratos()});
  const os=$("#ctOrd");if(os)os.onchange=e=>{CT.ordem=e.target.value;try{localStorage.setItem("ct-ordem",CT.ordem)}catch(_){}renderContratos()};
  m.querySelectorAll(".row[data-id]").forEach(b=>b.onclick=()=>docModal(CT.docs.find(d=>d.id===b.dataset.id)));
}
// cliente ou pessoa da equipe a que o documento está ligado
function vinculoDoc(d){
  if(d.client_id)return S.clients.find(c=>c.id===d.client_id)?.name||"";
  if(d.colaborador_id)return(CT.colabs||[]).find(c=>c.id===d.colaborador_id)?.nome||"";
  return"";
}
const ST_ORDEM={gerado:0,testemunha:1,enviado:2,parte:3,so_parte:3,l2:4,concluido:8,cancelado:9};
const CT_ORDENS={
  recentes:{t:"Mais recentes",f:(a,b)=>String(b.atualizado_em).localeCompare(String(a.atualizado_em))},
  antigos:{t:"Mais antigos",f:(a,b)=>String(a.atualizado_em).localeCompare(String(b.atualizado_em))},
  criados:{t:"Criados por último",f:(a,b)=>String(b.criado_em).localeCompare(String(a.criado_em))},
  nome:{t:"Nome (A a Z)",f:(a,b)=>String(a.parte||"").localeCompare(String(b.parte||""),"pt-BR")},
  etapa:{t:"Etapa da assinatura",f:(a,b)=>((ST_ORDEM[a.status]??5)-(ST_ORDEM[b.status]??5))||String(b.atualizado_em).localeCompare(String(a.atualizado_em))}
};
try{CT.ordem=localStorage.getItem("ct-ordem")||"recentes"}catch(_){CT.ordem="recentes"}
// clientes em iniciação ou ativos sem contrato em andamento, e respostas do formulário que ainda não foram ligadas a ninguém
function aFazerContratos(){
  const soltas=(FR.lista||[]).filter(r=>r.tipo!=="colaborador"&&!r.client_id&&!r.colaborador_id);
  const sem=S.clients.filter(c=>!c.parceiro&&live(c)&&!docCliente(c.id)).sort((a,b)=>(stOf(a)==="onboarding"?0:1)-(stOf(b)==="onboarding"?0:1)||a.name.localeCompare(b.name,"pt-BR"));
  if(!soltas.length&&!sem.length)return"";
  const prontos=sem.filter(c=>!faltaContrato(c).length);
  return`<section class="sec afazer" style="margin-top:28px"><div class="sechead"><h2>A fazer</h2><span class="count">${[soltas.length&&`${soltas.length} resposta${soltas.length>1?"s":""} para ligar`,prontos.length&&`${prontos.length} pronto${prontos.length>1?"s":""} para gerar`].filter(Boolean).join(" · ")}</span></div>
    <div class="clients">${soltas.map(r=>`<button class="row" data-resp="${r.id}"><div><div class="name">${esc(nomeResposta(r))}</div><div class="pkg">Preencheu o formulário ${quando(r.criado_em)} · ligar ao cliente</div></div><div class="rowr"><span class="pill prog">Ligar</span></div></button>`).join("")}
    ${sem.slice(0,12).map(c=>{const f=faltaContrato(c);return`<div class="row"><div><div class="name">${esc(c.name)}</div><div class="pkg">${STATUS[stOf(c)]} · ${f.length?"falta: "+esc(f.join(", ")):"tudo preenchido"}</div></div>
      <div class="rowr">${f.length?`<button class="btn ghost small" data-ficha="${c.id}">Abrir ficha</button>`:`<button class="btn primary small" data-gerar="${c.id}">Gerar contrato</button>`}</div></div>`}).join("")}
    ${sem.length>12?`<p class="hint" style="margin-top:6px">E mais ${sem.length-12} sem contrato. Veja em Clientes &gt; Contrato pendente.</p>`:""}</div></section>`;
}
function bindAFazer(root){
  root.querySelectorAll("[data-resp]").forEach(b=>b.onclick=()=>respostaModal((FR.lista||[]).find(r=>r.id===b.dataset.resp)));
  root.querySelectorAll("[data-gerar]").forEach(b=>b.onclick=()=>gerarContrato(S.clients.find(c=>c.id===b.dataset.gerar)));
  root.querySelectorAll("[data-ficha]").forEach(b=>b.onclick=()=>openFicha(b.dataset.ficha));
}
const voltarDeDoc=()=>{if(S.view==="inicio")renderInicio();else if(S.view==="ficha"&&S.fichaId)renderFicha();else if(S.view==="colab"&&CT.colabId)renderColab();else if(S.view==="equipe")renderEquipe();else renderContratos()};

/* ---------- modelos ---------- */
function modelosModal(){
  const linha=([tipo,t])=>{const m=modeloAtual(tipo),esperados=[...t.campos.map(c=>c[0]),...Object.keys(t.lista?.tokens||{})];
    const faltam=m?esperados.filter(k=>!m.tokens.includes(k)&&(t.campos.find(c=>c[0]===k)?.[2]||{req:1}).req):[];
    const sobram=m?m.tokens.filter(k=>!esperados.includes(k)):[];
    return`<div class="sec" style="padding:14px;margin:0 0 10px">
      <div class="sechead" style="margin-bottom:6px"><strong>${t.nome}</strong><span class="spacer" style="flex:1"></span>
        <label class="btn ${m?"ghost":"primary"} small" style="cursor:pointer">${m?"Trocar modelo":"Subir modelo"}<input type="file" accept=".docx" data-up="${tipo}" hidden></label></div>
      <p class="hint">${m?`Em uso: <b>${esc(m.nome)}</b>, enviado em ${new Date(m.criado_em).toLocaleDateString("pt-BR")} · ${m.tokens.length} campos`:"Nenhum modelo ainda."}</p>
      ${faltam.length?`<p class="hint" style="color:var(--danger,#c33)">O modelo não usa: ${faltam.map(esc).join(", ")}</p>`:""}
      ${sobram.length?`<p class="hint" style="color:var(--danger,#c33)">Campos no modelo que o sistema não conhece (vão sair em branco): ${sobram.map(esc).join(", ")}</p>`:""}
      <details style="margin-top:6px"><summary class="hint" style="cursor:pointer">Campos que este modelo pode usar</summary>
        <p class="hint" style="margin-top:6px;line-height:1.7">${esperados.map(k=>`<code>\${"${esc(k)}"}</code>`).join(" ")}</p></details>
    </div>`};
  const w=modal(`<h2>Modelos dos documentos</h2>
    <p class="hint" style="margin:-8px 0 14px">Suba o .docx com os campos no formato <code>\${"nome do campo"}</code>, o mesmo do D4Sign. Para mudar o texto do contrato, edite o Word e suba de novo: os documentos antigos continuam com a versão em que foram gerados. As linhas de assinatura (<code>\${"Contratante":"assinatura"}</code>) ficam em branco para a assinatura do gov.br.</p>
    ${Object.entries(DOC_TIPOS).map(linha).join("")}
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="mdOk">Fechar</button></div>`);
  $("#mdOk",w).onclick=()=>w.remove();
  w.querySelectorAll("[data-up]").forEach(inp=>inp.onchange=async()=>{
    const file=inp.files[0];if(!file)return;const tipo=inp.dataset.up;
    try{
      const{tokens,quebrados}=await lerModelo(file);
      if(!tokens.length){toast("Não achei nenhum campo ${\"...\"} nesse arquivo.",6000);return}
      if(quebrados&&!confirm(`${quebrados} campo(s) parecem quebrados no Word (formatação no meio do nome) e vão sair errados. Redigite esses campos de uma vez só no Word. Subir mesmo assim?`))return;
      const m=await DOCS.addModelo(tipo,file,tokens);CT.modelos=[m,...(CT.modelos||[])];
      toast("Modelo salvo.");w.remove();modelosModal();
    }catch(e){console.error(e);toast("Não foi possível ler o modelo: "+(e.message||e),7000)}
  });
}

/* ---------- novo documento / editar dados ---------- */
function camposDoCliente(c){
  const p=S.priv[c.id]||{},out={};
  for(const{k,v}of d4Fields(c,p))out[k]=v;
  out["valor mensal do plano"]=p["valor mensal do plano"]?money(p["valor mensal do plano"]):"";
  out["valor da taxa de implementação"]=money(pv(p,"valor da taxa de implementação"));
  out["data da assinatura"]=p["data da assinatura"]||"";
  return out;
}
function campoHTML([k,label,o],v){
  v=v??"";
  const req=o.req?` <b class="req">*</b>`:"";
  if(o.list)return`<label class="field ${o.wide?"wide":""}"><span>${esc(label)}${req}</span><select class="in" data-c="${esc(k)}">${optsHTML(o.list,v)}</select></label>`;
  return`<label class="field ${o.wide?"wide":""}"><span>${esc(label)}${req}</span><input class="in" data-c="${esc(k)}" type="${o.date?"date":"text"}" ${o.mask?`data-mask="${o.mask}" inputmode="numeric"`:o.money?'inputmode="decimal"':""} value="${esc(v)}"></label>`;
}
function novoDocModal(pre={},doc=null){
  let tipo=doc?.tipo||pre.tipo||"cliente",campos=JSON.parse(JSON.stringify(doc?.campos||pre.campos||{})),clientId=doc?.client_id||pre.client_id||null,colabId=doc?.colaborador_id||pre.colaborador_id||null;
  const deColab=t=>["prestador","encerramento","comodato"].includes(t);
  const w=modal(`<h2>${doc?"Editar dados e gerar de novo":"Novo documento"}</h2><div id="ndBody"></div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="ndCancel">Cancelar</button><button class="btn primary" id="ndGo">Gerar documento</button></div>`);
  $(".sheet",w).style.maxWidth="760px";
  const ler=()=>{w.querySelectorAll("[data-c]").forEach(el=>{campos[el.dataset.c]=el.value.trim()});
    w.querySelectorAll("[data-it]").forEach(el=>{const it=(campos.itens||[])[+el.dataset.i];if(it)it[el.dataset.it]=el.value.trim()})};
  const pinta=()=>{
    const t=DOC_TIPOS[tipo],m=modeloAtual(tipo);
    const prestadores=(CT.docs||[]).filter(d=>d.tipo==="prestador"&&d.status!=="cancelado");
    $("#ndBody",w).innerHTML=`<div class="form">
      ${doc?"":`<label class="field"><span>Documento</span><select class="in" id="ndTipo">${Object.entries(DOC_TIPOS).map(([k,x])=>`<option value="${k}" ${k===tipo?"selected":""}>${x.nome}</option>`).join("")}</select></label>`}
      ${!m?`<div class="banner">Ainda não tem modelo para este documento. Suba o .docx em <b>Contratos &gt; Modelos</b>.</div>`:""}
      ${!doc&&tipo==="cliente"?`<label class="field"><span>Cliente</span><select class="in" id="ndCli"><option value="">Escolher…</option>${[...S.clients].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map(c=>`<option value="${c.id}" ${c.id===clientId?"selected":""}>${esc(c.name)}</option>`).join("")}</select>
        <p class="hint">Os dados vêm da ficha do cliente. Se faltar algo, complete aqui ou na ficha.</p></label>`:""}
      ${!doc&&deColab(tipo)&&(CT.colabs||[]).length?`<label class="field"><span>Prestador</span><select class="in" id="ndColab"><option value="">Escolher…</option>${CT.colabs.map(c=>`<option value="${c.id}" ${c.id===colabId?"selected":""}>${esc(c.nome)}</option>`).join("")}</select>
        <p class="hint">Os dados vêm do cadastro em Equipe. Se faltar algo, complete aqui ou no cadastro.</p></label>`:""}
      ${!doc&&tipo==="encerramento"&&!colabId&&prestadores.length?`<label class="field"><span>Ou puxar dados de um contrato de prestador</span><select class="in" id="ndPrest"><option value="">Escolher…</option>${prestadores.map(d=>`<option value="${d.id}">${esc(d.parte)}</option>`).join("")}</select></label>`:""}
      <div class="grid2">${t.campos.map(c=>campoHTML(c,campos[c[0]])).join("")}</div>
      ${t.lista?itensHTML(campos.itens||[]):""}
      ${tipo==="cliente"?`<p class="hint">Planos Media e Master: a quantidade de vídeos já sai com "(somente edição)". Mantenha a taxa em 750,00 mesmo quando for dispensada; a dispensa vai na condição.</p>`:""}
    </div>`;
    const ti=$("#ndTipo",w);if(ti)ti.onchange=()=>{ler();tipo=ti.value;const c=(CT.colabs||[]).find(x=>x.id===colabId);if(c&&deColab(tipo))campos={...camposDoColab(c,tipo),...Object.fromEntries(Object.entries(campos).filter(([,v])=>v))};pinta()};
    const ci=$("#ndCli",w);if(ci)ci.onchange=()=>{clientId=ci.value||null;const c=S.clients.find(x=>x.id===clientId);
      if(c)campos={...campos,...camposDoCliente(c)};pinta()};
    const co=$("#ndColab",w);if(co)co.onchange=()=>{colabId=co.value||null;const c=(CT.colabs||[]).find(x=>x.id===colabId);if(c)campos={...campos,...camposDoColab(c,tipo)};pinta()};
    const pr=$("#ndPrest",w);if(pr)pr.onchange=()=>{const d=prestadores.find(x=>x.id===pr.value);if(d){campos["nome do prestador"]=d.campos["nome ou razão social do prestador"];campos["CNPJ do prestador"]=d.campos["CNPJ do prestador"];campos["data de celebração do contrato original"]=d.campos["data da assinatura"]}pinta()};
    if(t.lista)ligarItens(w,()=>campos.itens=campos.itens||[],ler,pinta);
    w.querySelectorAll("input[data-mask]").forEach(el=>el.addEventListener("input",()=>{const v=mask(el.dataset.mask,el.value);if(v!==el.value)el.value=v}));
    w.querySelectorAll("input[inputmode=decimal]").forEach(el=>el.addEventListener("blur",()=>{if(el.value.trim())el.value=money(el.value)}));
  };
  pinta();
  $("#ndCancel",w).onclick=()=>w.remove();
  $("#ndGo",w).onclick=async()=>{
    ler();const t=DOC_TIPOS[tipo],m=modeloAtual(tipo);
    if(!m){toast("Suba o modelo deste documento em Contratos > Modelos.",5000);return}
    if(tipo==="cliente"&&!doc&&!clientId){toast("Escolha o cliente.");return}
    const falta=t.campos.filter(([k,,o])=>o.req&&!campos[k]).map(c=>c[1]);
    if(falta.length){toast("Falta preencher: "+falta.join(", "),7000);return}
    if(t.lista){campos.itens=(campos.itens||[]).filter(it=>it.item);if(!campos.itens.length){toast("Escolha pelo menos um equipamento.");return}}
    const ruim=t.campos.filter(([k,,o])=>campos[k]&&((o.mask==="cpf"&&!cpfOk(campos[k]))||(o.mask==="cnpj"&&!cnpjOk(campos[k])))).map(c=>c[1]);
    if(ruim.length&&!confirm(`Confira: ${ruim.join(", ")} parece inválido. Gerar mesmo assim?`))return;
    const b=$("#ndGo",w);b.disabled=true;b.textContent="Gerando…";
    try{
      const parte=campos["razão social"]||campos["nome ou razão social do prestador"]||campos["nome do prestador"]||campos["nome do colaborador"]||"";
      let d=doc?{...doc,campos,parte,modelo_id:m.id}:{tipo,client_id:deColab(tipo)?null:clientId,colaborador_id:deColab(tipo)?colabId:null,parte,campos,modelo_id:m.id,status:"gerado",arquivos:[],historico:[]};
      if(!d.id)d=await DOCS.salvar(d);
      const blob=await montarDocx(m,tipo,campos),nome=nomeArquivo(d,"docx");
      const path=await DOCS.subir(d.id,nome,blob);
      d.arquivos=[...(d.arquivos||[]),{etapa:"gerado",nome,path,em:new Date().toISOString()}];
      historicoAdd(d,"gerado",doc?"Dados editados e documento gerado de novo":"Documento gerado");
      d=await DOCS.salvar(d);
      CT.docs=[d,...(CT.docs||[]).filter(x=>x.id!==d.id)];
      w.remove();toast("Documento gerado. Baixe o Word ou gere o PDF quando precisar.");docModal(d);
    }catch(e){console.error(e);toast("Não foi possível gerar: "+(e.message||e),8000);b.disabled=false;b.textContent="Gerar documento"}
  };
}
/* ---------- comodato: itens do inventário ---------- */
function itensHTML(itens){
  return`<div style="margin-top:16px"><strong>Equipamentos</strong>
    ${itens.length?`<div style="margin-top:8px">${itens.map((it,i)=>`<div class="grid2" style="grid-template-columns:2fr 1.4fr 1fr auto;align-items:end;margin-bottom:6px">
      <label class="field"><span>Item</span><input class="in" data-it="item" data-i="${i}" value="${esc(it.item||"")}"></label>
      <label class="field"><span>Modelo / nº de série</span><input class="in" data-it="serie" data-i="${i}" value="${esc(it.serie||"")}"></label>
      <label class="field"><span>Valor (R$)</span><input class="in" data-it="valor" data-i="${i}" inputmode="decimal" value="${esc(it.valor?money(it.valor):"")}"></label>
      <button class="btn ghost small" data-tira="${i}" title="Tirar">✕</button></div>`).join("")}</div>`:`<p class="hint">Nenhum equipamento escolhido.</p>`}
    <input class="in" id="invBusca" type="search" placeholder="Buscar no inventário (nome, local, categoria)" style="margin-top:8px">
    <div id="invRes" style="max-height:220px;overflow:auto;margin-top:6px"></div>
    <button class="btn ghost small" id="invLivre" style="margin-top:6px">+ Item fora do inventário</button></div>`;
}
// lista(): itens do documento; ler(): guarda o que foi digitado; pinta(): desenha de novo
function ligarItens(w,lista,ler,pinta){
  const res=$("#invRes",w),busca=$("#invBusca",w);if(!res)return;
  const com=comQuemEsta();
  const mostra=()=>{const q=norm(busca.value),usados=new Set(lista().map(it=>it.inv).filter(Boolean));
    const inv=(CT.inv||[]).filter(it=>!usados.has(it.id)&&(!q||norm(`${it.descricao} ${it.local} ${it.categoria} ${it.serie}`).includes(q))).slice(0,40);
    res.innerHTML=!(CT.inv||[]).length?`<p class="hint">O inventário está vazio. Cadastre ou importe em Equipe → Inventário.</p>`
      :inv.map(it=>`<button class="row" data-add="${it.id}" style="padding:8px 10px"><div><div class="name">${esc(it.descricao)}${it.quantidade>1?` (${it.quantidade} un.)`:""}</div>
        <div class="pkg">${esc([it.local,it.categoria,it.valor!=null?"R$ "+money(it.valor):""].filter(Boolean).join(" · "))}${com[it.id]?` · ⚠ já está com ${esc(com[it.id])}`:""}</div></div><div class="rowr">+</div></button>`).join("")||`<p class="hint">Nada encontrado.</p>`;
    res.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>{const it=CT.inv.find(x=>x.id===b.dataset.add);
      ler();lista().push({inv:it.id,item:it.descricao+(it.quantidade>1?` (${it.quantidade} un.)`:""),serie:it.serie||"",valor:it.valor!=null?String(it.valor):""});pinta()})};
  busca.oninput=mostra;mostra();
  $("#invLivre",w).onclick=()=>{ler();lista().push({item:"",serie:"",valor:""});pinta();const ins=w.querySelectorAll('[data-it="item"]');ins[ins.length-1]?.focus()};
  w.querySelectorAll("[data-tira]").forEach(b=>b.onclick=()=>{ler();lista().splice(+b.dataset.tira,1);pinta()});
  w.querySelectorAll('[data-it="valor"]').forEach(el=>el.addEventListener("blur",()=>{if(el.value.trim())el.value=money(el.value)}));
}
// item do inventário -> nome de quem está com ele (comodato não cancelado de quem não foi desligado)
function comQuemEsta(){const out={};
  for(const d of[...(CT.docs||[])].reverse())if(d.tipo==="comodato"&&d.status!=="cancelado"){
    const c=(CT.colabs||[]).find(x=>x.id===d.colaborador_id);if(c?.status==="desligado")continue;
    for(const it of d.campos?.itens||[])if(it.inv)out[it.inv]=d.parte}
  return out}
function baixarBlob(blob,nome){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=nome;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}

/* ---------- documento: etapas, arquivos e assinatura ---------- */
function docModal(d){
  if(!d)return;
  const t=DOC_TIPOS[d.tipo]||{nome:d.tipo,parte:"outra parte",campos:[]};
  const cli=t.parte==="cliente",quem=cli?"pelo cliente":"pelo prestador",ele=cli?"o cliente":"o prestador";
  const etapas=[["gerado","Gerado"],["testemunha","Testemunha"],["enviado","Enviado"],["parte",cli?"Cliente":"Prestador"],["concluido","2L"]];
  const nomesEtapa={gerado:"Documento gerado",testemunha:"Assinado pela testemunha",enviado:`Enviado ${cli?"ao cliente":"ao prestador"}`,parte:`Assinado ${quem}`,so_parte:`Assinado só ${quem}`,concluido:"Assinado pela 2L (concluído)"};
  const cancel=d.status==="cancelado",idx=DOC_ORDEM.indexOf(d.status==="l2"?"parte":d.status);
  const dataDe=k=>{const h=[...(d.historico||[])].reverse().find(x=>x.status===k);return h?new Date(h.em).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}):""};
  const arq=(d.arquivos||[]).slice().reverse();
  const ultimo=e=>arq.find(a=>a.etapa===e);
  const docx=ultimo("gerado"),pdf=ultimo("pdf"),assinado=arq.find(a=>ASSINADOS.has(a.etapa));
  const proxima=d.status==="gerado"?"testemunha":d.status==="testemunha"||d.status==="enviado"?"parte":["parte","l2","so_parte"].includes(d.status)?"concluido":null;
  const agora={
    testemunha:["A testemunha assina primeiro","Mande o PDF para a testemunha assinar no gov.br e suba aqui o arquivo que ela devolver.","Subir PDF assinado pela testemunha"],
    parte:[d.status==="testemunha"?`Agora é a vez ${cli?"do cliente":"do prestador"}`:`Aguardando ${ele} assinar`,`Mande o PDF já assinado pela testemunha para ${ele}, com a mensagem pronta. Quando voltar assinado, suba aqui.`,`Subir PDF assinado ${quem}`],
    concluido:d.status==="so_parte"?["Faltam a testemunha e a 2L",`O contrato voltou assinado só ${quem}. A testemunha e a 2L assinam por cima desse mesmo arquivo no gov.br. Suba o PDF com todas as assinaturas e o contrato fica concluído.`,"Subir PDF com todas as assinaturas"]
      :["Falta só a 2L","A 2L assina por cima desse mesmo arquivo no gov.br. Suba o PDF final aqui e o contrato fica concluído.","Subir PDF assinado pela 2L"]}[proxima];
  const fin=d.status==="concluido"?arq.find(a=>a.etapa==="concluido"):null;
  const w=modal(`<div class="dochead"><div><h2>${esc(t.nome)}</h2><p class="sub">${esc(d.parte)}</p></div>${pillDoc(d)}</div>
    ${cancel?`<div class="banner">Documento cancelado.</div>`:`
    <ol class="docflow">${etapas.map(([k,l],i)=>`<li class="${etapaOk(d.status,k)?"ok":etapaAgora(d.status,k)?"now":""}"><span class="dot">${etapaOk(d.status,k)?"✓":i+1}</span><b>${l}</b><small>${etapaOk(d.status,k)?dataDe(k)||dataDe(d.status==="so_parte"&&k!=="gerado"?"so_parte":"")||"":""}</small></li>`).join("")}</ol>
    ${agora?`<div class="docnext"><div><b>${esc(agora[0])}</b><p>${esc(agora[1])}</p></div>
      <div class="rowbtns">${d.status==="testemunha"?`<button class="btn ghost small" id="dEnv">Já enviei ${cli?"ao cliente":"ao prestador"}</button>`:""}
        <label class="btn primary small" style="cursor:pointer">${esc(agora[2])}<input type="file" accept=".pdf,application/pdf" id="dUp" hidden></label></div></div>`
      :`<div class="docnext ok"><div><b>Contrato concluído</b><p>Todas as assinaturas feitas.${fin?.drive?` Guardado no <a href="${esc(fin.drive)}" target="_blank" rel="noopener">Drive do adm</a>.`:""}</p></div>
        ${fin&&!fin.drive?`<button class="btn ghost small" id="dArq">Guardar no Drive do adm</button>`:""}</div>`}`}
    <div class="docfiles">
      ${assinado?`<div class="docfile"><span class="ic">PDF</span><div><b>${d.status==="concluido"?"Contrato assinado":"Última versão assinada"}</b><small>${esc(nomesEtapa[assinado.etapa]||DOC_ST[assinado.etapa]||"")} · ${new Date(assinado.em).toLocaleDateString("pt-BR")}</small></div>
        <button class="btn ghost small" data-dl="${esc(assinado.path)}" data-nm="${esc(assinado.nome)}">Baixar</button></div>`:""}
      ${docx||pdf?`<div class="docfile"><span class="ic">${pdf?"PDF":"DOC"}</span><div><b>Documento para assinar</b><small>${d.campos?.anexado?"Anexado (feito fora do sistema)":"Gerado pela AURIA"}${docx?` · ${new Date(docx.em).toLocaleDateString("pt-BR")}`:""}</small></div>
        <div class="rowbtns">${pdf?`<button class="btn ghost small" data-dl="${esc(pdf.path)}" data-nm="${esc(pdf.nome)}">Baixar PDF</button>`:docx?`<button class="btn ghost small" id="dPdf">Gerar PDF</button>`:""}
        ${docx?`<button class="btn ghost small" data-dl="${esc(docx.path)}" data-nm="${esc(docx.nome)}">Word</button>`:""}</div></div>`:""}
      ${cancel?"":`<div class="rowbtns" style="margin-top:4px"><button class="btn ghost small" id="dMsg">Copiar mensagem do WhatsApp</button>
        <a class="btn ghost small" href="${ASSINADOR}" target="_blank" rel="noopener">Abrir assinador gov.br</a>
        ${assinado?`<a class="btn ghost small" href="${VALIDADOR}" target="_blank" rel="noopener">Validar assinaturas</a>`:""}</div>`}
    </div>
    <details class="docmore"><summary>Mais opções</summary>
      ${cancel?"":`<label class="field" style="max-width:360px"><span>Corrigir a etapa (se marcou errado)</span><select class="in" id="dEtapa">${[...DOC_ORDEM.slice(0,3),"so_parte",...DOC_ORDEM.slice(3)].map(k=>`<option value="${k}" ${k===(d.status==="l2"?"parte":d.status)?"selected":""}>${esc(nomesEtapa[k])}</option>`).join("")}</select></label>`}
      <p class="hint" style="margin:12px 0 4px">Dados usados no documento</p>
      <div class="d4">${t.campos.filter(([k])=>d.campos[k]).map(([k,,o])=>`<div class="d4row"><code>${esc(k)}</code><span class="v">${esc(textoCampo(o,d.campos[k]))}</span><span></span></div>`).join("")||`<p class="hint">Nenhum dado guardado.</p>`}</div>
      <label class="field" style="margin-top:12px"><span>Observações</span><textarea class="in" id="dObs" rows="2">${esc(d.obs||"")}</textarea></label>
      <div class="rowbtns" style="margin-top:12px">
        ${["gerado","testemunha","enviado"].includes(d.status)?`<button class="btn ghost small" id="dEdit">Editar dados e gerar de novo</button>`:""}
        ${!["gerado","cancelado","concluido"].includes(d.status)?`<button class="btn ghost small" id="dCan">Cancelar documento</button>`:""}
        <button class="btn danger small" id="dDel">Excluir</button></div>
    </details>
    <div class="foot">
      ${d.client_id&&S.view!=="ficha"?`<button class="btn ghost" id="dFicha">Abrir ficha do cliente</button>`:""}
      ${d.colaborador_id&&S.view!=="colab"?`<button class="btn ghost" id="dColab">Abrir cadastro do prestador</button>`:""}
      <span class="spacer"></span><button class="btn ghost" id="dOk">Fechar</button></div>`);
  $(".sheet",w).style.maxWidth="720px";
  const fechar=()=>{w.remove();voltarDeDoc()};
  const salvar=async(msg)=>{try{const n=await DOCS.salvar(d);Object.assign(d,n);CT.docs=[d,...CT.docs.filter(x=>x.id!==d.id)];if(msg)toast(msg)}catch(e){console.error(e);toast("Não foi possível salvar: "+(e.message||e),7000);throw e}};
  $("#dOk",w).onclick=async()=>{const o=$("#dObs",w).value;if(o!==(d.obs||"")){d.obs=o;await salvar().catch(()=>{})}fechar()};
  w.onclick=e=>{if(e.target===w)$("#dOk",w).click()};
  w.querySelectorAll("[data-dl]").forEach(b=>b.onclick=async()=>{try{const url=await DOCS.link(b.dataset.dl,b.dataset.nm);const a=document.createElement("a");a.href=url;a.download=b.dataset.nm;a.target="_blank";a.click()}catch(e){toast("Não foi possível baixar.")}});
  $("#dMsg",w)&&($("#dMsg",w).onclick=()=>{navigator.clipboard.writeText(mensagemDoc(d)).then(()=>toast("Mensagem copiada. Mande junto com o arquivo."))});
  $("#dEnv",w)&&($("#dEnv",w).onclick=async()=>{historicoAdd(d,"enviado");await salvar("Marcado como enviado.");w.remove();docModal(d)});
  $("#dPdf",w)&&($("#dPdf",w).onclick=async e=>{
    const b=e.target;b.disabled=true;b.textContent="Gerando PDF…";
    try{const blob=await DOCS.baixar(docx.path);const b64=await DOCS.pdf(docx.nome,await blobToB64(blob));
      const pdfBlob=b64ToBlob(b64,"application/pdf"),nome=nomeArquivo(d,"pdf"),path=await DOCS.subir(d.id,nome,pdfBlob);
      d.arquivos=[...d.arquivos,{etapa:"pdf",nome,path,em:new Date().toISOString()}];await salvar("PDF pronto. Baixe quando precisar.");w.remove();docModal(d)}
    catch(err){console.error(err);toast("Não foi possível gerar o PDF: "+(err.message||err),9000);b.disabled=false;b.textContent="Gerar PDF"}});
  $("#dUp",w)&&($("#dUp",w).onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    if(!/\.pdf$/i.test(file.name)&&file.type!=="application/pdf"){toast("Suba o arquivo em PDF que voltou do gov.br.");return}
    try{const nome=nomeArquivo(d,"pdf").replace(/\.pdf$/,` - ${proxima==="testemunha"?"assinado testemunha":proxima==="parte"?"assinado "+t.parte:"final"}.pdf`);
      const path=await DOCS.subir(d.id,nome,file),entrada={etapa:proxima,nome,path,em:new Date().toISOString()};
      // é o mesmo documento com mais uma assinatura: o PDF novo substitui o assinado anterior
      const velhos=(d.arquivos||[]).filter(a=>ASSINADOS.has(a.etapa));
      d.arquivos=[...(d.arquivos||[]).filter(a=>!ASSINADOS.has(a.etapa)),entrada];
      if(proxima==="parte"&&d.status==="testemunha")historicoAdd(d,"enviado");
      historicoAdd(d,proxima);
      let msg="PDF salvo.";
      if(d.status==="concluido")try{await arquivarNoDrive(d,entrada,file);msg="Contrato concluído e guardado no Drive do adm."}catch(e){console.warn(e);msg="Contrato concluído. Não deu para guardar no Drive agora ("+(e.message||e)+"); use o botão Guardar no Drive."}
      await salvar(msg);
      if(velhos.length)DOCS.removerArquivos(velhos.map(a=>a.path)).catch(err=>console.warn("PDF antigo ficou no armazenamento:",err));
      w.remove();docModal(d)}
    catch(err){console.error(err);toast("Não foi possível subir o PDF: "+(err.message||err),8000)}});
  $("#dEdit",w)&&($("#dEdit",w).onclick=()=>{w.remove();novoDocModal({},d)});
  $("#dArq",w)&&($("#dArq",w).onclick=async e=>{const b=e.target;b.disabled=true;b.textContent="Guardando…";
    try{const f2=d.arquivos.slice().reverse().find(a=>a.etapa==="concluido");await arquivarNoDrive(d,f2,await DOCS.baixar(f2.path));await salvar("Guardado no Drive do adm.");w.remove();docModal(d)}
    catch(err){console.error(err);toast("Não foi possível guardar no Drive: "+(err.message||err),9000);b.disabled=false;b.textContent="Guardar no Drive do adm"}});
  $("#dFicha",w)&&($("#dFicha",w).onclick=()=>{w.remove();openFicha(d.client_id)});
  $("#dColab",w)&&($("#dColab",w).onclick=()=>{w.remove();abrirColab(d.colaborador_id)});
  $("#dCan",w)&&($("#dCan",w).onclick=async()=>{if(!confirm("Cancelar este documento? Ele fica guardado como cancelado."))return;historicoAdd(d,"cancelado");await salvar("Documento cancelado.");w.remove();docModal(d)});
  $("#dEtapa",w)&&($("#dEtapa",w).onchange=async e=>{const v=e.target.value;if(v===d.status)return;
    historicoAdd(d,v,"Etapa corrigida à mão: "+DOC_ST[v]);try{await salvar("Etapa atualizada.");w.remove();docModal(d)}catch(_){}});
  $("#dDel",w)&&($("#dDel",w).onclick=async()=>{if(!confirm(d.status==="gerado"?"Excluir este documento e o arquivo gerado? Não dá para desfazer."
      :`Excluir este documento e TODOS os arquivos dele (inclusive PDFs assinados)? Não dá para desfazer.${d.status!=="cancelado"&&d.status!=="concluido"?" Se quiser só tirar do andamento, use Cancelar documento.":""}`))return;
    try{await DOCS.excluir(d);CT.docs=CT.docs.filter(x=>x.id!==d.id);w.remove();toast("Documento excluído.");voltarDeDoc()}catch(e){toast("Não foi possível excluir.")}});
}

/* ---------- na ficha do cliente ---------- */
// cliente com contrato assinado = tem contrato de cliente concluído (gerado e assinado aqui, ou PDF anexado)
function contratoAssinado(cid){return (CT.docs||[]).some(d=>d.client_id===cid&&d.tipo==="cliente"&&d.status==="concluido")}

// o que falta para gerar o contrato do cliente (data da assinatura pode ficar para a hora de gerar)
function faltaContrato(c){
  const v=camposDoCliente(c),emp=new Set(["razão social","CNPJ contratante","endereço completo contratante","nome do representante legal","CPF do representante legal"]);
  const f=DOC_TIPOS.cliente.campos.filter(([k,,o])=>o.req&&k!=="data da assinatura"&&!String(v[k]||"").trim());
  const out=[];if(f.some(([k])=>emp.has(k)))out.push("dados da empresa");
  for(const[k,l]of f)if(!emp.has(k))out.push(l.toLowerCase().replace(" (r$)",""));
  return out;
}
// contrato de cliente mais recente que não foi cancelado
const docCliente=cid=>(CT.docs||[]).filter(d=>d.client_id===cid&&d.tipo==="cliente"&&d.status!=="cancelado").sort((a,b)=>String(b.atualizado_em).localeCompare(String(a.atualizado_em)))[0]||null;
async function gerarContrato(c){if(!CT.modelos)await carregarDocs();novoDocModal({tipo:"cliente",client_id:c.id,campos:{...camposDoCliente(c),"data da assinatura":(S.priv[c.id]||{})["data da assinatura"]||hojeISO()}})}

async function fichaContratos(c){
  const box=$("#docsCli");if(!box)return;
  if(!CT.docs){box.innerHTML=`<p class="hint">Carregando contratos…</p>`;try{await carregarDocs()}catch(e){box.innerHTML=`<p class="hint">Não foi possível carregar os contratos.</p>`;return}}
  if(!$("#docsCli"))return;
  const meus=CT.docs.filter(d=>d.client_id===c.id),atual=docCliente(c.id),falta=faltaContrato(c);
  const passos=atual&&atual.status!=="concluido"?(()=>{
    return`<ol class="ctsteps">${["Gerado","Testemunha","Enviado","Cliente","2L"].map((t,k)=>`<li class="${etapaOk(atual.status,DOC_ORDEM[k])?"ok":etapaAgora(atual.status,DOC_ORDEM[k])?"now":""}">${t}</li>`).join("")}</ol>`})():"";
  const topo=atual?"":falta.length
    ?`<div class="ctfalta"><p>Para gerar o contrato falta: <b>${esc(falta.join(", "))}</b>.</p>
       <div class="rowbtns">${falta.includes("dados da empresa")?`<button class="btn ghost small" id="ctVinc">Ver respostas do formulário${typeof novas==="function"&&(FR.lista||[]).some(r=>r.tipo!=="colaborador"&&!r.client_id&&!r.colaborador_id)?` <span class="nbadge">${(FR.lista||[]).filter(r=>r.tipo!=="colaborador"&&!r.client_id&&!r.colaborador_id).length}</span>`:""}</button>`:""}
       ${falta.some(x=>x!=="dados da empresa")?`<button class="btn ghost small" id="ctVal">Preencher valores</button>`:""}</div></div>`
    :`<div class="ctfalta ok"><p>Tudo preenchido. O contrato está pronto para gerar.</p><button class="btn primary small" id="genContract">Gerar contrato</button></div>`;
  $("#docsCli").innerHTML=topo+passos+(meus.length?`<div class="clients" style="margin-top:12px">${meus.map(d=>`<button class="row" data-doc="${d.id}"><div><div class="name">${esc(DOC_TIPOS[d.tipo]?.nome||d.tipo)}${d.campos?.anexado?" (anexado)":""}</div><div class="pkg">atualizado ${quando(d.atualizado_em)}${parado(d)?" · ⚠ parado":""}</div></div><div class="rowr">${pillDoc(d)}</div></button>`).join("")}</div>`:"");
  $("#docsCli").querySelectorAll("[data-doc]").forEach(b=>b.onclick=()=>docModal(CT.docs.find(d=>d.id===b.dataset.doc)));
  const g=$("#genContract");if(g)g.onclick=()=>gerarContrato(c);
  const vv=$("#ctVal");if(vv)vv.onclick=()=>abrirParte("dealSec");
  const vi=$("#ctVinc");if(vi)vi.onclick=()=>{FR.filtro="soltas";renderFormularios("clients")};
  const st=$("#ctStatusCli");if(st)st.innerHTML=contratoAssinado(c.id)?`<span class="pill ativo">Contrato assinado</span>`:atual?pillDoc(atual):`<span class="pill semct">Sem contrato</span>`;
  // contrato assinado fora do sistema (D4Sign, papel): sobe o PDF; a IA lê e você confere os dados antes de atualizar a ficha
  const ax=$("#anexoCli");if(ax)ax.onclick=()=>anexarModal({tipo:"cliente",tipos:["cliente"],client_id:c.id,data:(S.priv[c.id]||{})["data da assinatura"]||"",depois:x=>{openFicha(c.id).then(()=>docModal(x))}});
}

/* ---------- conferir o que a IA leu do contrato antes de mudar a ficha ---------- */
const LIDOS_CLIENTE=[["razão social","Razão social"],["CNPJ contratante","CNPJ"],["nome fantasia","Nome fantasia"],["endereço","Endereço"],["cidade","Cidade"],["estado","Estado"],["CEP","CEP"],
  ["nome do representante legal","Representante legal"],["CPF do representante legal","CPF do representante"],["valor mensal do plano","Valor mensal"],["forma de pagamento","Forma de pagamento"],
  ["valor da taxa de implementação","Taxa de implementação"],["condição da taxa de implementação","Condição da taxa"],["prazo de fidelidade","Prazo de fidelidade"],["data da assinatura","Data da assinatura"],["dia de vencimento","Dia de vencimento"]];
function revisarDoContrato(c,lidos,data){
  const p=S.priv[c.id]||{},n=v=>norm(String(v??"")).replace(/[^a-z0-9]/g,"");
  const novoDe=k=>{let v=lidos[k];if(k==="data da assinatura")v=data||isoDeBR(v);if(k==="nome fantasia"&&/não possui/i.test(v||""))v="";
    if(k==="valor mensal do plano"||k==="valor da taxa de implementação")v=v?money(v):v;if(k==="dia de vencimento")v=String(parseInt(v,10)||"");return String(v||"").trim()};
  const atualDe=k=>k==="dia de vencimento"?String(c.due_day||""):String(p[k]??"").trim();
  const linhas=LIDOS_CLIENTE.map(([k,l])=>({k,l,de:atualDe(k),para:novoDe(k)})).filter(x=>x.para&&n(x.para)!==n(x.de));
  if(!linhas.length)return Promise.resolve(0);
  const mostra=(k,v)=>k==="data da assinatura"?brDate(v):v;
  return new Promise(res=>{
    const w=modal(`<h2>Conferir os dados do contrato</h2>
      <p class="sub" style="margin:-10px 0 14px">A IA leu o contrato de ${esc(c.name)}. Marque o que deve ir para a ficha.</p>
      <div class="revlist">${linhas.map((x,i)=>`<label class="revrow"><input type="checkbox" data-i="${i}" checked><span class="k">${esc(x.l)}</span>
        <span class="de">${x.de?esc(mostra(x.k,x.de)):"<i>vazio</i>"}</span><span class="seta">→</span><span class="para">${esc(mostra(x.k,x.para))}</span></label>`).join("")}</div>
      <div class="foot"><span class="spacer"></span><button class="btn ghost" id="rvNao">Não mudar nada</button><button class="btn primary" id="rvOk">Atualizar a ficha</button></div>`);
    const fim=k=>{w.remove();res(k)};
    w.onclick=e=>{if(e.target===w)fim(0)};
    $("#rvNao",w).onclick=()=>fim(0);
    $("#rvOk",w).onclick=()=>{let k=0;
      w.querySelectorAll("[data-i]").forEach(el=>{if(!el.checked)return;const x=linhas[+el.dataset.i];k++;
        if(x.k==="dia de vencimento"){c.due_day=+x.para||c.due_day;saveClientSoon(c)}else savePriv(c.id,x.k,x.para)});
      flushTimers();fim(k)};
  });
}

/* ---------- anexar contrato feito fora do sistema (D4Sign, papel, outro modelo) ----------
   Você escolhe em que etapa ele está (ex.: falta a assinatura da 2L) e ele segue daqui como os gerados.
   Com "ler o contrato", a função contrato-ia lê o PDF e preenche os dados que estão vazios na ficha. */
const ANEXO_TIPOS={cliente:"Contrato de cliente",prestador:"Contrato de prestador",encerramento:"Termo de encerramento de prestador",comodato:"Termo de comodato de equipamentos"};
const anexoEtapas=t=>{const q=t==="cliente"?"pelo cliente":"pelo prestador";
  return[["gerado","Ninguém assinou ainda"],["testemunha","Assinado pela testemunha"],["so_parte",`Assinado só ${q} (faltam testemunha e 2L)`],["parte",`Assinado pela testemunha e ${q} (falta a 2L)`],["concluido","Concluído (todas as assinaturas)"]]};
// além dos campos do documento, a IA separa o endereço do cliente como está na ficha
const EXTRA_IA={cliente:[["endereço","Endereço do cliente só com rua, número e bairro"],["cidade","Cidade do cliente"],["estado","UF do cliente (2 letras)"],["CEP","CEP do cliente"]]};
const isoDeBR=v=>{v=String(v||"").trim();const m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?`${m[3]}-${pad(+m[2])}-${pad(+m[1])}`:/^\d{4}-\d{2}-\d{2}$/.test(v)?v:""};

async function lerContratoIA(tipo,file){
  const campos=[...DOC_TIPOS[tipo].campos.map(([k,label,o])=>({k,label,opcoes:o.list?o.list.map(String):undefined,tipo:o.date?"data":o.money?"dinheiro":""})),
    ...(EXTRA_IA[tipo]||[]).map(([k,label])=>({k,label}))];
  return(await DOCS.lerContrato({tipo:ANEXO_TIPOS[tipo]||tipo,pdf:await blobToB64(file),campos})).campos||{};
}

// preenche só o que está vazio na ficha do cliente; devolve quantos campos preencheu
function preencherClienteDoContrato(c,lidos,data){
  const p=S.priv[c.id]||{};let n=0;
  const put=(k,v)=>{v=String(v||"").trim();if(!v||String(p[k]??"").trim())return;savePriv(c.id,k,v);n++};
  for(const k of["razão social","CNPJ contratante","endereço","cidade","estado","CEP","nome do representante legal","CPF do representante legal",
    "valor mensal do plano","forma de pagamento","valor da taxa de implementação","condição da taxa de implementação","prazo de fidelidade"])put(k,lidos[k]);
  if(lidos["nome fantasia"]&&!/não possui/i.test(lidos["nome fantasia"]))put("nome fantasia",lidos["nome fantasia"]);
  put("data da assinatura",data||isoDeBR(lidos["data da assinatura"]));
  return n;
}

function anexarModal(pre={}){
  const fixo=pre.client_id||pre.colaborador_id;
  const tipos=Object.keys(ANEXO_TIPOS).filter(t=>!pre.tipos||pre.tipos.includes(t));
  const w=modal(`<h2>Anexar contrato feito fora do sistema</h2>
    <p class="sub" style="margin:-10px 0 14px">Para contrato feito no D4Sign, no papel ou em outro modelo. Ele entra na etapa em que está e continua daqui, igual aos gerados na AURIA.</p>
    <div class="grid2">
      ${tipos.length>1?`<label class="field"><span>Documento</span><select class="in" id="axTipo">${tipos.map(t=>`<option value="${t}" ${t===pre.tipo?"selected":""}>${ANEXO_TIPOS[t]}</option>`).join("")}</select></label>`:""}
      ${fixo?"":`<label class="field"><span id="axQuemL">Cliente</span><select class="in" id="axQuem"></select></label>`}
      <label class="field wide"><span>Arquivo PDF</span><input class="in" type="file" accept=".pdf,application/pdf" id="axFile"></label>
      <label class="field wide"><span>Em que etapa ele está?</span><select class="in" id="axEtapa"></select></label>
      <label class="field" id="axDataL"><span>Data da assinatura</span><input class="in" type="date" id="axData" value="${esc(pre.data||"")}"></label>
    </div>
    ${DOCS.demo?"":`<label style="display:flex;gap:8px;align-items:center;margin-top:14px;font-size:14px"><input type="checkbox" id="axIA" checked> Ler o contrato e atualizar a ficha com os dados dele</label>
    <p class="hint" style="margin-top:4px">Antes de mudar qualquer coisa, aparece o que o contrato trouxe para você conferir.</p>`}
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="axNo">Cancelar</button><button class="btn primary" id="axOk">Anexar</button></div>`);
  const tipoAtual=()=>$("#axTipo",w)?.value||pre.tipo||tipos[0];
  const pinta=()=>{const t=tipoAtual(),et=$("#axEtapa",w),antes=et.value;
    // sem etapa marcada de saída: "Concluído" só quando a 2L também assinou (senão a área do cliente mostraria "Assinado" antes da hora)
    et.innerHTML=`<option value="">Escolha quem já assinou…</option>`+anexoEtapas(t).map(([k,l])=>`<option value="${k}" ${k===antes?"selected":""}>${esc(l)}</option>`).join("");
    $("#axDataL",w).classList.toggle("hidden",!DOC_TIPOS[t].campos.some(([k])=>k==="data da assinatura"));
    const q=$("#axQuem",w);if(!q)return;const colab=t!=="cliente",v=q.value;
    $("#axQuemL",w).textContent=colab?"Prestador":"Cliente";
    const lista=colab?(CT.colabs||[]).map(c=>[c.id,c.nome]):[...S.clients].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map(c=>[c.id,c.name]);
    q.innerHTML=`<option value="">Escolher…</option>`+lista.map(([id,n])=>`<option value="${id}" ${id===v?"selected":""}>${esc(n)}</option>`).join("")};
  pinta();$("#axTipo",w)&&($("#axTipo",w).onchange=pinta);
  $("#axNo",w).onclick=()=>w.remove();
  $("#axOk",w).onclick=async e=>{
    const file=$("#axFile",w).files[0];if(!file){toast("Escolha o arquivo PDF.");return}
    if(!$("#axEtapa",w).value){toast("Escolha em que etapa ele está (quem já assinou).");$("#axEtapa",w).focus();return}
    if(!/\.pdf$/i.test(file.name)&&file.type!=="application/pdf"){toast("O arquivo precisa ser PDF.");return}
    const t=tipoAtual(),colab=t!=="cliente",quem=fixo||$("#axQuem",w).value;
    if(!quem){toast(colab?"Escolha o prestador.":"Escolha o cliente.");return}
    const cli=colab?null:S.clients.find(c=>c.id===quem),col=colab?(CT.colabs||[]).find(c=>c.id===quem):null;
    if(!cli&&!col){toast("Não encontrei esse cadastro.");return}
    const etapa=$("#axEtapa",w).value,data=$("#axData",w).value,usarIA=!!$("#axIA",w)?.checked;
    const b=e.target;b.disabled=true;b.textContent=usarIA?"Lendo o contrato…":"Anexando…";
    try{
      let lidos={};
      if(usarIA)try{lidos=await lerContratoIA(t,file)}catch(err){console.warn(err);toast("A IA não conseguiu ler o contrato ("+(err.message||err)+"). Ele vai ser anexado mesmo assim.",8000)}
      // primeiro completa a ficha/cadastro com o que foi lido; depois monta os dados do documento a partir dela
      const n=cli?(Object.keys(lidos).length?await revisarDoContrato(cli,lidos,data):preencherClienteDoContrato(cli,lidos,data)):(typeof preencherColabDoContrato==="function"?preencherColabDoContrato(col,lidos):0);
      const campos={...(cli?camposDoCliente(cli):camposDoColab(col,t))};
      delete campos.itens;
      for(const[k,,o]of DOC_TIPOS[t].campos){const v=lidos[k];if(v&&!String(campos[k]||"").trim())campos[k]=o.date?isoDeBR(v):v}
      if(DOC_TIPOS[t].campos.some(([k])=>k==="data da assinatura"))campos["data da assinatura"]=data||campos["data da assinatura"]||isoDeBR(lidos["data da assinatura"]);
      campos.anexado="1";
      const parte=cli?(S.priv[cli.id]?.["razão social"]||lidos["razão social"]||cli.name)
        :(col.dados?.razao||lidos["nome ou razão social do prestador"]||lidos["nome do prestador"]||col.nome);
      b.textContent="Anexando…";
      let x=await DOCS.salvar({tipo:t,client_id:cli?.id||null,colaborador_id:col?.id||null,parte,status:"gerado",arquivos:[],historico:[],campos});
      historicoAdd(x,"gerado",etapa==="gerado"?"Anexado (feito fora do sistema)":"Gerado fora do sistema");
      if(etapa==="so_parte"){historicoAdd(x,"enviado");historicoAdd(x,"so_parte","Anexado (feito fora do sistema)")}
      else for(const k of DOC_ORDEM.slice(1,DOC_ORDEM.indexOf(etapa)+1))historicoAdd(x,k,k===etapa?"Anexado (feito fora do sistema)":DOC_ST[k]);
      const sufixo={gerado:"",testemunha:" - assinado testemunha",parte:" - assinado "+DOC_TIPOS[t].parte,so_parte:" - assinado so "+DOC_TIPOS[t].parte,concluido:" - final"}[etapa];
      const nome=nomeArquivo(x,"pdf").replace(/\.pdf$/,sufixo+".pdf"),path=await DOCS.subir(x.id,nome,file);
      const entrada={etapa:etapa==="gerado"?"pdf":etapa,nome,path,em:new Date().toISOString()};x.arquivos=[entrada];
      if(etapa==="concluido")try{await arquivarNoDrive(x,entrada,file)}catch(err){console.warn("Drive do adm:",err)}
      x=await DOCS.salvar(x);CT.docs=[x,...CT.docs.filter(d=>d.id!==x.id)];
      w.remove();
      toast(`Contrato anexado: ${stDoc(x).toLowerCase()}.${n?` ${n} dado${n>1?"s":""} da ficha ${n>1?"foram atualizados":"foi atualizado"} pelo contrato.`:usarIA&&Object.keys(lidos).length?" A ficha já estava igual ao contrato.":""}`,7000);
      if(pre.depois)pre.depois(x);else docModal(x);
    }catch(err){console.error(err);toast("Não foi possível anexar: "+(err.message||err),8000);b.disabled=false;b.textContent="Anexar"}
  };
}
