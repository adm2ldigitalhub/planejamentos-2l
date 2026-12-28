/* =================== SENHAS: acessos da 2L (cofre) ===================
   As senhas ficam no cofre criptografado do Supabase (Vault). A lista só traz nome, login e link;
   a senha só sai quando alguém clica em "Ver" ou "Copiar", e cada vez fica registrada (quem e quando).
   Privado = só administrador vê. Sem função marcada = administrador e coordenação (S3, 16/12/2026). Só o administrador altera. */
const CF={lista:null,q:"",abertos:new Set()};
const cfRpc=async(fn,args)=>{const{data,error}=await store.sb.rpc(fn,args||{});if(error)throw error;return data};

/* grupos da tela e quem vê (ver vazio = administrador e coordenação; privada = só administrador; a coordenação vê todas as não privadas) */
const CF_GRUPOS=["Contas da empresa","Redes sociais da 2L","Logins por função","Ferramentas","Cursos","Outros"];
const CF_FUN=[["trafego","Tráfego"],["social","Social media"],["coordenacao","Coordenação"]];
const cfQuem=a=>a.privado?"privada":(a.ver||[]).length?[...a.ver].sort().join(","):"equipe";
const cfQuemTxt=q=>q==="privada"?"Só administrador":q==="equipe"?"Administrador e coordenação":q.split(",").map(k=>(CF_FUN.find(f=>f[0]===k)||[,k])[1]).join(" + ");
/* etiqueta curta na lista (o texto completo aparece ao passar o mouse) */
const cfTagTxt=q=>q==="privada"?"ADM":q==="equipe"?"ADM + Coord":q.split(",").map(k=>({trafego:"Tráfego",social:"Social",coordenacao:"Coord"})[k]||k).join(" + ");
const cfDoQuem=q=>q==="privada"?{privado:true,ver:[]}:q==="equipe"?{privado:false,ver:[]}:{privado:false,ver:q.split(",")};
const CF_QUEM_OPC=["privada","equipe","trafego","social","coordenacao","coordenacao,social","coordenacao,trafego"];
const cfGrupo=a=>CF_GRUPOS.includes(a.grupo)?a.grupo:"Outros";

async function renderCofre(){
  flushTimers();S.view="cofre";renderTop();$("#layer").innerHTML="";
  const m=$("#main");
  if(!store.sb){m.innerHTML=`<div class="empty"><strong>Senhas</strong>Disponível só com o Supabase ligado.</div>`;return}
  if(!CF.lista){m.innerHTML=`<div class="loading">Carregando…</div>`;
    try{CF.lista=await cfRpc("cofre_listar")}catch(e){m.innerHTML=`<div class="empty"><strong>Não foi possível abrir as senhas</strong>${esc(e.message||e)}</div>`;return}}
  if(S.view!=="cofre")return;
  const adm=can("acessos");
  const q=norm(CF.q),vis=CF.lista.filter(a=>!q||norm(`${a.nome} ${a.login||""} ${a.obs||""} ${a.grupo||""}`).includes(q));
  const linha=a=>`<div class="row cf-row" data-id="${a.id}"><div style="min-width:0">
      <div class="name">${esc(a.nome)}${a.url?` <a href="${esc(cfUrl(a.url))}" target="_blank" rel="noopener noreferrer" class="cf-link" title="Abrir o site">↗</a>`:""}${adm?` <span class="cf-tag${a.privado?" adm":""}" title="Quem vê: ${esc(cfQuemTxt(cfQuem(a)))}">${esc(cfTagTxt(cfQuem(a)))}</span>`:""}</div>
      <div class="pkg">${a.login?`<button class="cf-copy" data-cl="${esc(a.login)}" title="Copiar o login">${esc(a.login)}</button>`:"sem login"}${a.obs?` · ${esc(a.obs)}`:""}</div>
      <div class="pkg cf-senha" id="cs-${a.id}"></div></div>
    <div class="rowr" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
      ${a.tem_senha?`<button class="btn ghost small" data-ver="${a.id}">Ver senha</button><button class="btn small" data-cp="${a.id}">Copiar senha</button>`:`<span class="pill">sem senha</span>`}
      ${adm?`<button class="btn ghost small" data-ed="${a.id}">Editar</button>`:""}</div></div>`;
  const grupos=CF_GRUPOS.map(g=>[g,vis.filter(a=>cfGrupo(a)===g)]).filter(([,l])=>l.length);
  m.innerHTML=`<div class="listhead"><div class="grow"><h1>Senhas</h1>
      <p class="sub">Logins das contas da 2L. ${adm?"Cada senha mostra quem vê: só administrador, administrador e coordenação, ou também uma função (Tráfego, Social media).":"Estas são as contas liberadas para a sua função."} Toda vez que alguém vê ou copia uma senha, fica registrado.</p></div>
      ${adm?`<button class="btn ghost" id="cfImp">Importar arquivo</button><button class="btn primary" id="cfNovo">Nova senha</button>`:""}</div>
    ${CF.lista.length?`<div class="tools"><input class="search" id="cfq" type="search" placeholder="Buscar conta ou e-mail" value="${esc(CF.q)}"></div>`:""}
    ${!CF.lista.length?`<div class="empty"><strong>Nenhuma senha guardada ainda</strong>${adm?"Clique em <b>Importar arquivo</b> e escolha o documento de acessos que você exportou, ou em <b>Nova senha</b>.":"O administrador ainda não liberou nenhuma."}</div>`:""}
    ${grupos.map(([g,l])=>`<details class="cf-grupo" data-gr="${esc(g)}" ${q||CF.abertos.has(g)?"open":""}><summary class="cf-h">${esc(g)} <span class="cf-n">${l.length}</span></summary><div class="clients">${l.map(linha).join("")}</div></details>`).join("")}
    ${CF.lista.length&&!vis.length?`<div class="empty">Nada com esse nome.</div>`:""}`;
  if(!q)m.querySelectorAll("details.cf-grupo").forEach(d=>d.ontoggle=()=>{d.open?CF.abertos.add(d.dataset.gr):CF.abertos.delete(d.dataset.gr)});
  const qi=$("#cfq");if(qi)qi.oninput=e=>{CF.q=e.target.value;const p=e.target.selectionStart;renderCofre();const n=$("#cfq");n.focus();n.setSelectionRange(p,p)};
  m.querySelectorAll("[data-cl]").forEach(b=>b.onclick=async()=>{if(await copyText(b.dataset.cl))toast("Login copiado.")});
  m.querySelectorAll("[data-ver]").forEach(b=>b.onclick=async()=>{
    const box=$("#cs-"+b.dataset.ver);if(box.textContent){box.textContent="";b.textContent="Ver senha";return}
    try{const s=await cfRpc("cofre_senha",{p_id:b.dataset.ver});box.textContent="Senha: "+(s||"(vazia)");b.textContent="Esconder";
      setTimeout(()=>{if(box.isConnected){box.textContent="";b.textContent="Ver senha"}},20000)}catch(e){toast(e.message||"Não foi possível ver a senha.",6000)}});
  m.querySelectorAll("[data-cp]").forEach(b=>b.onclick=async()=>{
    try{const s=await cfRpc("cofre_senha",{p_id:b.dataset.cp});if(await copyText(s||""))toast("Senha copiada.");else toast("Não deu para copiar. Use Ver senha.")}catch(e){toast(e.message||"Não foi possível copiar.",6000)}});
  m.querySelectorAll("[data-ed]").forEach(b=>b.onclick=()=>cfForm(CF.lista.find(a=>a.id===b.dataset.ed)));
  const nv=$("#cfNovo");if(nv)nv.onclick=()=>cfForm(null);
  const im=$("#cfImp");if(im)im.onclick=cfImportar;
}
const cfUrl=u=>/^https?:\/\//i.test(u)?u:"https://"+u;

function cfForm(a){
  const isNew=!a;a=a||{nome:"",login:"",url:"",obs:"",privado:false,tem_senha:false,grupo:"",ver:[]};
  const quem=a.privado?"privada":(a.ver||[]).length?"funcoes":"equipe";
  const w=modal(`<h2>${isNew?"Nova senha":esc(a.nome)}</h2><div class="form">
    <div class="two"><label class="field"><span>Conta</span><input class="in" id="fNome" value="${esc(a.nome)}" placeholder="Ex.: CANVA"></label>
    <label class="field"><span>Login (e-mail ou usuário)</span><input class="in" id="fLogin" value="${esc(a.login||"")}" autocomplete="off" spellcheck="false"></label></div>
    <label class="field"><span>${isNew||!a.tem_senha?"Senha":"Senha nova (deixe vazio para manter a atual)"}</span><input class="in" id="fSenha" type="text" autocomplete="new-password" spellcheck="false"></label>
    <div class="two"><label class="field"><span>Site (opcional)</span><input class="in" id="fUrl" value="${esc(a.url||"")}" placeholder="canva.com"></label>
    <label class="field"><span>Observação (opcional)</span><input class="in" id="fObs" value="${esc(a.obs||"")}" placeholder="Ex.: entrar com o Google"></label></div>
    <div class="two"><label class="field"><span>Grupo</span><select class="in" id="fGrupo">${CF_GRUPOS.map(g=>`<option ${cfGrupo(a)===g?"selected":""}>${g}</option>`).join("")}</select></label>
    <label class="field"><span>Quem vê</span><select class="in" id="fQuem"><option value="privada" ${quem==="privada"?"selected":""}>Só administrador (privada)</option><option value="equipe" ${quem==="equipe"?"selected":""}>Administrador e coordenação</option><option value="funcoes" ${quem==="funcoes"?"selected":""}>Só algumas funções</option></select></label></div>
    <div id="fFun" class="rowbtns" style="gap:14px;${quem==="funcoes"?"":"display:none"}">${CF_FUN.map(([k,t])=>`<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-fun="${k}" ${(a.ver||[]).includes(k)?"checked":""}> ${t}</label>`).join("")}</div>
    <p class="hint" style="margin:0">O administrador vê tudo; a coordenação vê todas as que não são privadas. Tráfego = logins com Tráfego; Social media = logins com Postagens ou Esteira; Coordenação = logins com Coordenação.</p>
    ${isNew?"":`<details><summary class="hint">Quem viu esta senha</summary><div id="fHist" class="hint">Carregando…</div></details>`}</div>
    <div class="foot">${isNew?"":`<button class="btn danger" id="fDel">Excluir</button>`}<span class="spacer"></span><button class="btn ghost" id="fBack">Cancelar</button><button class="btn primary" id="fSave">Salvar</button></div>`);
  $("#fBack",w).onclick=()=>w.remove();
  $("#fQuem",w).onchange=e=>{$("#fFun",w).style.display=e.target.value==="funcoes"?"":"none"};
  const det=$("details",w);if(det)det.ontoggle=async()=>{if(!det.open)return;try{const h=await cfRpc("cofre_historico",{p_id:a.id});
    $("#fHist",w).innerHTML=h.length?h.map(x=>`${esc(x.email||"?")} · ${{ver:"viu/copiou",criar:"criou",alterar:"alterou"}[x.acao]||esc(x.acao)} · ${new Date(x.em).toLocaleString("pt-BR")}`).join("<br>"):"Ninguém ainda."}catch(e){$("#fHist",w).textContent=e.message}};
  $("#fSave",w).onclick=async()=>{
    const nome=$("#fNome",w).value.trim();if(!nome){toast("Falta o nome da conta.");return}
    const qv=$("#fQuem",w).value,fun=[...w.querySelectorAll("[data-fun]:checked")].map(c=>c.dataset.fun);
    if(qv==="funcoes"&&!fun.length){toast("Marque pelo menos uma função.");return}
    const senha=$("#fSenha",w).value;const b=$("#fSave",w);b.disabled=true;b.textContent="Salvando…";
    try{await cfRpc("cofre_salvar",{p_id:isNew?null:a.id,p_nome:nome,p_login:$("#fLogin",w).value.trim()||null,p_url:$("#fUrl",w).value.trim()||null,p_obs:$("#fObs",w).value.trim()||null,p_privado:qv==="privada",p_senha:senha?senha:null,p_grupo:$("#fGrupo",w).value,p_ver:qv==="funcoes"?fun:[]});
      w.remove();CF.lista=null;toast("Salvo.");renderCofre()}
    catch(e){toast(e.message||"Não foi possível salvar.",6000);b.disabled=false;b.textContent="Salvar"}};
  const del=$("#fDel",w);if(del)del.onclick=async()=>{
    if(!confirm(`Excluir a senha de ${a.nome}? Ela some do cofre e não dá para recuperar.`))return;
    try{await cfRpc("cofre_excluir",{p_id:a.id});w.remove();CF.lista=null;toast("Excluída.");renderCofre()}catch(e){toast(e.message||"Não foi possível excluir.",6000)}};
}

/* ---- importar os documentos exportados do ClickUp (HTML) ---- */
// o que é privado por natureza: contas-mestre, contratos, pagamentos, hospedagem/domínio, anúncios com cartão e perfis pessoais
const CF_PRIV=/email master|^adm(in)?$|^clickup$|clicksign|d4sign|kiwify|seller|hostinger|wordpress|cloud ?fl?are|p[aá]gina facebook|tik ?tok ads|icloud|dados da empresa/i;
const CF_EQUIPE=/^instagram$/i;
const CF_CONSERTA=[[/TR�FEGO/g,"TRÁFEGO"],[/P�GINA/g,"PÁGINA"],[/ILUMINA��O/g,"ILUMINAÇÃO"],[/MAGN�TICA/g,"MAGNÉTICA"],[/RAZ�O/g,"RAZÃO"],[/ENDERE�O/g,"ENDEREÇO"],[/Formul�rios/g,"Formulários"],[/�/g,""]];
const cfLimpa=s=>CF_CONSERTA.reduce((t,[a,b])=>t.replace(a,b),String(s||"")).replace(/\s+/g," ").trim();
// grupo e quem vê, sugeridos pelo nome da conta (dá para mudar antes de salvar)
function cfSugere(nome,doArquivoPrivado){
  const n=norm(nome);let grupo="Outros",ver=[],priv=CF_PRIV.test(nome);
  if(/^(curso|aulas)/.test(n)){grupo="Cursos";if(/trafego|subido|sobral/.test(n))ver=["trafego"]}
  else if(/^(instagram|tik ?tok$|pagina facebook|link ?t)/.test(n)){grupo="Redes sociais da 2L";ver=["social","coordenacao"]}
  else if(/^(trafego|comercial|criativo|social media|filmmaker|design|editor)/.test(n)){grupo="Logins por função";
    ver=/^trafego/.test(n)?["trafego"]:/^social media/.test(n)?["social","coordenacao"]:["coordenacao"];if(/^comercial/.test(n))priv=true}
  else if(/email master|^adm(in)?$|icloud|seller|dados da empresa/.test(n))grupo="Contas da empresa";
  else{grupo="Ferramentas";if(/stape|tik ?tok ads/.test(n))ver=["trafego"]}
  if(CF_EQUIPE.test(nome))priv=false;else if(doArquivoPrivado)priv=true;
  return{grupo,privado:priv,ver:priv?[]:ver}}
function cfLerDoc(html,doArquivoPrivado){
  const d=new DOMParser().parseFromString(html,"text/html");d.querySelectorAll("style,script").forEach(x=>x.remove());
  const itens=[],empresa=[];
  for(const tr of d.querySelectorAll("tr")){
    const td=[...tr.children].map(c=>cfLimpa(c.innerText??c.textContent));if(!td.some(Boolean))continue;
    let[nome,login,senha]=[td[0]||"",td[1]||"",td[2]||""];
    if(/^(cnpj|nome fantasia.*|endere[çc]o|e-?mail|telefone)$/i.test(nome)){if(login)empresa.push(`${nome}: ${login}`);continue}
    if(!nome||(!login&&!senha))continue;
    let url=null,obs=null;
    if(/^https?:\/\//i.test(nome)){url=nome.split(/\s|\(/)[0];const resto=nome.slice(url.length).replace(/[()]/g,"").trim();const host=new URL(url).hostname.replace(/^www\./,"").split(".")[0].toUpperCase();nome=host+(resto?` (${resto})`:"")}
    if(/logar com o google|login com google/i.test(senha)){obs="Entrar com o Google";senha=""}
    itens.push({nome,login:login||null,senha:senha||null,url,obs,...cfSugere(nome,doArquivoPrivado)});
  }
  // links de curso que vêm soltos no fim ("ACESSO AO CURSO X: https://...")
  const txt=cfLimpa(d.body.innerText??d.body.textContent).replace(/ACESSO AO/gi,"\nACESSO AO");
  for(const m of txt.matchAll(/ACESSO AO (CURSO [^:]+):\s*(https?:\/\/\S+)/gi)){const it=itens.find(i=>norm(i.nome)===norm(m[1]));if(it&&!it.url)it.url=m[2]}
  if(empresa.length)itens.push({nome:"DADOS DA EMPRESA",login:null,senha:null,url:null,obs:empresa.join(" · "),grupo:"Contas da empresa",privado:true,ver:[]});
  return itens;
}
function cfImportar(){
  const w=modal(`<h2>Importar arquivo de acessos</h2><p class="hint" style="margin:-6px 0 12px">Escolha o documento de acessos que você exportou (HTML). A AURIA só lê o arquivo no seu computador: não se conecta ao ClickUp, e depois de salvar você pode apagar tudo de lá e o arquivo baixado. Já sugiro o grupo e quem vê cada conta: o que vem do documento <b>PRIVADOS</b>, contas-mestre, contratos, pagamentos, hospedagem e anúncios com cartão ficam só com o administrador; logins de cada função vão para a função certa. Confira antes de salvar: dá para mudar cada uma.</p>
    <input type="file" id="iArq" accept=".html,.htm" multiple><div id="iLista" style="margin-top:12px"></div>
    <div class="foot"><span class="hint" id="iSt"></span><span class="spacer"></span><button class="btn ghost" id="iBack">Cancelar</button><button class="btn primary" id="iSave" disabled>Salvar no cofre</button></div>`);
  $(".sheet",w).style.maxWidth="760px";
  let itens=[];
  $("#iBack",w).onclick=()=>w.remove();
  $("#iArq",w).onchange=async e=>{
    itens=[];
    for(const f of e.target.files){const priv=/privad/i.test(f.name);for(const it of cfLerDoc(await f.text(),priv)){
      // a mesma conta nos dois documentos entra uma vez só
      const igual=itens.find(x=>norm(x.nome)===norm(it.nome)&&norm(x.login||"")===norm(it.login||""));
      if(igual){if(!CF_EQUIPE.test(it.nome)&&it.privado){igual.privado=true;igual.ver=[]}}else itens.push(it)}}
    const ja=new Set((CF.lista||[]).map(a=>norm(a.nome)+"|"+norm(a.login||"")));
    const cont={};itens.forEach(i=>cont[norm(i.nome)]=(cont[norm(i.nome)]||0)+1);
    const sel=(i,it)=>{const q=cfQuem(it),op=CF_QUEM_OPC.includes(q)?CF_QUEM_OPC:[...CF_QUEM_OPC,q];
      return`<select class="in" data-g="${i}" style="width:auto">${CF_GRUPOS.map(g=>`<option ${it.grupo===g?"selected":""}>${g}</option>`).join("")}</select>
        <select class="in" data-q="${i}" style="width:auto">${op.map(o=>`<option value="${o}" ${o===q?"selected":""}>${esc(cfQuemTxt(o))}</option>`).join("")}</select>`};
    const resumo=()=>{const t={};itens.forEach(i=>{const k=cfQuemTxt(cfQuem(i));t[k]=(t[k]||0)+1});return Object.entries(t).map(([k,n])=>`${n} · ${k}`).join(" &nbsp; ")};
    $("#iLista",w).innerHTML=itens.length?`<div class="cf-imp">${itens.map((it,i)=>`<div class="cf-imp-l" style="flex-wrap:wrap;cursor:default">
        <span style="flex:1;min-width:180px"><b>${esc(it.nome)}</b> <span class="hint">${esc(it.login||"")}${it.senha?"":" · sem senha"}${ja.has(norm(it.nome)+"|"+norm(it.login||""))?" · já existe (atualiza)":""}${cont[norm(it.nome)]>1?" · <b>repetida, confira</b>":""}</span></span>
        ${sel(i,it)}</div>`).join("")}</div>
      <p class="hint" id="iRes">${resumo()}</p>`:`<p class="hint">Não achei contas nesses arquivos.</p>`;
    w.querySelectorAll("[data-g]").forEach(c=>c.onchange=()=>{itens[+c.dataset.g].grupo=c.value});
    w.querySelectorAll("[data-q]").forEach(c=>c.onchange=()=>{Object.assign(itens[+c.dataset.q],cfDoQuem(c.value));$("#iRes",w).innerHTML=resumo()});
    $("#iSave",w).disabled=!itens.length;
  };
  $("#iSave",w).onclick=async()=>{
    const b=$("#iSave",w);b.disabled=true;let n=0,falhas=0;
    const existentes=new Map((CF.lista||[]).map(a=>[norm(a.nome)+"|"+norm(a.login||""),a.id]));
    for(const it of itens){$("#iSt",w).textContent=`Salvando ${++n} de ${itens.length}…`;
      try{await cfRpc("cofre_salvar",{p_id:existentes.get(norm(it.nome)+"|"+norm(it.login||""))||null,p_nome:it.nome,p_login:it.login,p_url:it.url,p_obs:it.obs,p_privado:it.privado,p_senha:it.senha,p_grupo:it.grupo,p_ver:it.ver})}
      catch(e){falhas++;console.error(it.nome,e)}}
    w.remove();CF.lista=null;toast(falhas?`${itens.length-falhas} salvas, ${falhas} com erro.`:`${itens.length} senhas no cofre. Agora pode apagar os arquivos baixados.`,7000);renderCofre();
  };
}
