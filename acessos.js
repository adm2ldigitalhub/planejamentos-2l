/* =================== SENHAS: acessos da 2L (cofre) ===================
   As senhas ficam no cofre criptografado do Supabase (Vault). A lista só traz nome, login e link;
   a senha só sai quando alguém clica em "Ver" ou "Copiar", e cada vez fica registrada (quem e quando).
   Privado = só administrador vê. Equipe = qualquer login da equipe vê. Só o administrador altera. */
const CF={lista:null,q:""};
const cfRpc=async(fn,args)=>{const{data,error}=await store.sb.rpc(fn,args||{});if(error)throw error;return data};

async function renderCofre(){
  flushTimers();S.view="cofre";renderTop();$("#layer").innerHTML="";
  const m=$("#main");
  if(!store.sb){m.innerHTML=`<div class="empty"><strong>Senhas</strong>Disponível só com o Supabase ligado.</div>`;return}
  if(!CF.lista){m.innerHTML=`<div class="loading">Carregando…</div>`;
    try{CF.lista=await cfRpc("cofre_listar")}catch(e){m.innerHTML=`<div class="empty"><strong>Não foi possível abrir as senhas</strong>${esc(e.message||e)}</div>`;return}}
  if(S.view!=="cofre")return;
  const q=norm(CF.q),vis=CF.lista.filter(a=>!q||norm(`${a.nome} ${a.login||""} ${a.obs||""}`).includes(q));
  const linha=a=>`<div class="row cf-row" data-id="${a.id}"><div style="min-width:0">
      <div class="name">${esc(a.nome)}${a.url?` <a href="${esc(cfUrl(a.url))}" target="_blank" rel="noopener noreferrer" class="cf-link" title="Abrir o site">↗</a>`:""}</div>
      <div class="pkg">${a.login?`<button class="cf-copy" data-cl="${esc(a.login)}" title="Copiar o login">${esc(a.login)}</button>`:"sem login"}${a.obs?` · ${esc(a.obs)}`:""}</div>
      <div class="pkg cf-senha" id="cs-${a.id}"></div></div>
    <div class="rowr" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
      ${a.tem_senha?`<button class="btn ghost small" data-ver="${a.id}">Ver senha</button><button class="btn small" data-cp="${a.id}">Copiar senha</button>`:`<span class="pill">sem senha</span>`}
      ${can("acessos")?`<button class="btn ghost small" data-ed="${a.id}">Editar</button>`:""}</div></div>`;
  const priv=vis.filter(a=>a.privado),eq=vis.filter(a=>!a.privado);
  m.innerHTML=`<div class="listhead"><div class="grow"><h1>Senhas</h1>
      <p class="sub">Logins das contas da 2L. ${can("acessos")?"As <b>privadas</b> só o administrador vê; as da <b>equipe</b>, todo login da equipe vê.":"Estas são as contas liberadas para a equipe."} Toda vez que alguém vê ou copia uma senha, fica registrado.</p></div>
      ${can("acessos")?`<button class="btn ghost" id="cfImp">Importar do ClickUp</button><button class="btn primary" id="cfNovo">Nova senha</button>`:""}</div>
    ${CF.lista.length?`<div class="tools"><input class="search" id="cfq" type="search" placeholder="Buscar conta ou e-mail" value="${esc(CF.q)}"></div>`:""}
    ${!CF.lista.length?`<div class="empty"><strong>Nenhuma senha guardada ainda</strong>${can("acessos")?"Clique em <b>Importar do ClickUp</b> e escolha os arquivos exportados, ou em <b>Nova senha</b>.":"O administrador ainda não liberou nenhuma."}</div>`:""}
    ${can("acessos")&&priv.length?`<h2 class="cf-h">Privadas <span class="pill">só administrador</span></h2><div class="clients">${priv.map(linha).join("")}</div>`:""}
    ${eq.length?`${can("acessos")?`<h2 class="cf-h">Equipe <span class="pill">todo login da equipe</span></h2>`:""}<div class="clients">${eq.map(linha).join("")}</div>`:""}
    ${CF.lista.length&&!vis.length?`<div class="empty">Nada com esse nome.</div>`:""}`;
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
  const isNew=!a;a=a||{nome:"",login:"",url:"",obs:"",privado:false,tem_senha:false};
  const w=modal(`<h2>${isNew?"Nova senha":esc(a.nome)}</h2><div class="form">
    <div class="two"><label class="field"><span>Conta</span><input class="in" id="fNome" value="${esc(a.nome)}" placeholder="Ex.: CANVA"></label>
    <label class="field"><span>Login (e-mail ou usuário)</span><input class="in" id="fLogin" value="${esc(a.login||"")}" autocomplete="off" spellcheck="false"></label></div>
    <label class="field"><span>${isNew||!a.tem_senha?"Senha":"Senha nova (deixe vazio para manter a atual)"}</span><input class="in" id="fSenha" type="text" autocomplete="new-password" spellcheck="false"></label>
    <div class="two"><label class="field"><span>Site (opcional)</span><input class="in" id="fUrl" value="${esc(a.url||"")}" placeholder="canva.com"></label>
    <label class="field"><span>Observação (opcional)</span><input class="in" id="fObs" value="${esc(a.obs||"")}" placeholder="Ex.: entrar com o Google"></label></div>
    <label class="toggle"><span><b style="font-weight:600">Privada</b><br><span class="hint">Só o administrador vê. Desmarcado: todo login da equipe vê.</span></span><input type="checkbox" id="fPriv" ${a.privado?"checked":""}></label>
    ${isNew?"":`<details><summary class="hint">Quem viu esta senha</summary><div id="fHist" class="hint">Carregando…</div></details>`}</div>
    <div class="foot">${isNew?"":`<button class="btn danger" id="fDel">Excluir</button>`}<span class="spacer"></span><button class="btn ghost" id="fBack">Cancelar</button><button class="btn primary" id="fSave">Salvar</button></div>`);
  $("#fBack",w).onclick=()=>w.remove();
  const det=$("details",w);if(det)det.ontoggle=async()=>{if(!det.open)return;try{const h=await cfRpc("cofre_historico",{p_id:a.id});
    $("#fHist",w).innerHTML=h.length?h.map(x=>`${esc(x.email||"?")} · ${{ver:"viu/copiou",criar:"criou",alterar:"alterou"}[x.acao]||esc(x.acao)} · ${new Date(x.em).toLocaleString("pt-BR")}`).join("<br>"):"Ninguém ainda."}catch(e){$("#fHist",w).textContent=e.message}};
  $("#fSave",w).onclick=async()=>{
    const nome=$("#fNome",w).value.trim();if(!nome){toast("Falta o nome da conta.");return}
    const senha=$("#fSenha",w).value;const b=$("#fSave",w);b.disabled=true;b.textContent="Salvando…";
    try{await cfRpc("cofre_salvar",{p_id:isNew?null:a.id,p_nome:nome,p_login:$("#fLogin",w).value.trim()||null,p_url:$("#fUrl",w).value.trim()||null,p_obs:$("#fObs",w).value.trim()||null,p_privado:$("#fPriv",w).checked,p_senha:senha?senha:null});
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
    itens.push({nome,login:login||null,senha:senha||null,url,obs,privado:CF_EQUIPE.test(nome)?false:doArquivoPrivado||CF_PRIV.test(nome)});
  }
  // links de curso que vêm soltos no fim ("ACESSO AO CURSO X: https://...")
  const txt=cfLimpa(d.body.innerText??d.body.textContent).replace(/ACESSO AO/gi,"\nACESSO AO");
  for(const m of txt.matchAll(/ACESSO AO (CURSO [^:]+):\s*(https?:\/\/\S+)/gi)){const it=itens.find(i=>norm(i.nome)===norm(m[1]));if(it&&!it.url)it.url=m[2]}
  if(empresa.length)itens.push({nome:"DADOS DA EMPRESA",login:null,senha:null,url:null,obs:empresa.join(" · "),privado:true});
  return itens;
}
function cfImportar(){
  const w=modal(`<h2>Importar do ClickUp</h2><p class="hint" style="margin:-6px 0 12px">Escolha os documentos exportados do ClickUp (HTML). Tudo que vier do documento <b>PRIVADOS</b> fica privado. Do resto, contas-mestre, contratos, pagamentos, hospedagem e anúncios com cartão também ficam privadas. Confira antes de salvar: dá para mudar cada uma.</p>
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
      if(igual){if(!CF_EQUIPE.test(it.nome))igual.privado=igual.privado||it.privado}else itens.push(it)}}
    const ja=new Set((CF.lista||[]).map(a=>norm(a.nome)+"|"+norm(a.login||"")));
    $("#iLista",w).innerHTML=itens.length?`<div class="cf-imp">${itens.map((it,i)=>`<label class="cf-imp-l"><input type="checkbox" data-i="${i}" ${it.privado?"checked":""}>
        <span><b>${esc(it.nome)}</b> <span class="hint">${esc(it.login||"")}${it.senha?"":" · sem senha"}${ja.has(norm(it.nome)+"|"+norm(it.login||""))?" · já existe (atualiza)":""}</span></span></label>`).join("")}</div>
      <p class="hint">Marcado = privada (só administrador). Desmarcado = equipe. ${itens.filter(i=>i.privado).length} privada(s), ${itens.filter(i=>!i.privado).length} da equipe.</p>`:`<p class="hint">Não achei contas nesses arquivos.</p>`;
    w.querySelectorAll("[data-i]").forEach(c=>c.onchange=()=>{itens[+c.dataset.i].privado=c.checked});
    $("#iSave",w).disabled=!itens.length;
  };
  $("#iSave",w).onclick=async()=>{
    const b=$("#iSave",w);b.disabled=true;let n=0,falhas=0;
    const existentes=new Map((CF.lista||[]).map(a=>[norm(a.nome)+"|"+norm(a.login||""),a.id]));
    for(const it of itens){$("#iSt",w).textContent=`Salvando ${++n} de ${itens.length}…`;
      try{await cfRpc("cofre_salvar",{p_id:existentes.get(norm(it.nome)+"|"+norm(it.login||""))||null,p_nome:it.nome,p_login:it.login,p_url:it.url,p_obs:it.obs,p_privado:it.privado,p_senha:it.senha})}
      catch(e){falhas++;console.error(it.nome,e)}}
    w.remove();CF.lista=null;toast(falhas?`${itens.length-falhas} salvas, ${falhas} com erro.`:`${itens.length} senhas no cofre. Agora pode apagar os arquivos baixados.`,7000);renderCofre();
  };
}
