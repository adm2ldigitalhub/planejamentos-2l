/* =================== TRÁFEGO → WHATSAPP ===================
   Acompanha a conexão do WhatsApp Business de cada loja à AURIA (API oficial da Meta, com coexistência:
   a loja continua usando o app no celular; a AURIA só LÊ as conversas, nunca envia).
   - "Lado da 2L": o que a 2L precisa ter pronto antes da primeira loja (verificação, Tech Provider…).
   - Uma ficha por loja com o passo a passo de toda conexão; cada passo marcado guarda quem e quando.
   - A situação da loja sai dos passos marcados (ou de "Com problema / Pausada / Desligada", escolhidos à mão).
   Tabela whatsapp_conexoes: só o final do número (4 dígitos), nunca o telefone inteiro nem token.
   Quem vê: quem vê o Tráfego. Quem marca passos: quem vê o Tráfego. Quem adiciona ou tira loja: Head/Sênior. */
// app "Auria WPP 2L" na Meta. Nenhum dos dois é segredo; a chave do app fica só no cofre do Supabase.
// config = "ID da configuração" do Login do Facebook para Empresas (modelo Cadastro incorporado do WhatsApp).
const TWMETA={app:"1889520795406432",config:"997320883458161",graph:"v27.0",cadastro:"v5"};
const TW={d:null,em:0,carregando:false,busca:"",so:""};

const TW2L=[
  ["verificada","Empresa 2L verificada na Meta","No Gerenciador de Negócios da 2L: Configurações do negócio › Central de segurança › Verificação da empresa = Verificada."],
  ["app","Produto WhatsApp no app da Meta","developers.facebook.com › Meus apps › app da 2L › Adicionar produto › WhatsApp."],
  ["tech","2L como provedora de tecnologia (Tech Provider)","No painel do app: WhatsApp › Primeiros passos › seguir o caminho de Tech Provider."],
  ["permissoes","Permissões aprovadas pela Meta","Acesso avançado a whatsapp_business_management e whatsapp_business_messaging (análise do app pela Meta, com vídeo)."],
  ["webhook","Endereço da AURIA que recebe as conversas","Função no Supabase da AURIA que confere a assinatura da Meta e grava as conversas. Feita pela equipe técnica."],
  ["pagina","Botão \"Conectar WhatsApp\" pronto","Fica na ficha de cada loja, só para o Head/Sênior. Precisa da configuração de login criada na Meta."],
  ["aditivo","Termo de WhatsApp pronto","Contratos novos já saem com a cláusula (Cláusula 12, parágrafos 7º a 10º). Clientes atuais: mensagem no grupo da loja, que responde \"De acordo\"."]
];

const TWFASES=[["antes","Antes do dia"],["dia","No dia, com o celular da loja"],["sinc","Primeiras 24 horas"],["fim","Para fechar"]];
const TWPASSOS=[
  ["antes","aditivo","Loja aceitou o termo de WhatsApp","Contrato novo assinado (já tem a cláusula) ou o responsável respondeu \"De acordo\" no grupo da loja. Anote em Observações a data e quem respondeu. Sem isso, não conecte."],
  ["antes","avisada","Loja avisada de como funciona","O app continua no celular, igual. A AURIA só lê. Mudam algumas coisas no app: mensagens temporárias, visualização única e localização em tempo real ficam desligadas; listas de transmissão ficam só para leitura; grupos não entram na AURIA."],
  ["antes","versao","WhatsApp Business atualizado no celular da loja","Versão 2.24.17 ou mais nova (Play Store / App Store › atualizar)."],
  ["antes","acesso","Quem administra a loja no Facebook vai estar junto","Precisa entrar com o Facebook de quem administra o Gerenciador de Negócios DA LOJA (ou a 2L já ser administradora dele)."],
  ["antes","aparelhos","Anotados os aparelhos ligados ao WhatsApp da loja","Na conexão, WhatsApp Web e outros aparelhos ligados são desconectados e precisam ser ligados de novo. WhatsApp para Windows não funciona junto; use o WhatsApp Web no navegador."],
  ["antes","agenda","Dia e hora marcados com a loja","Celular da loja em mãos, carregado e com internet. Reserve uns 20 minutos."],
  ["dia","abrir","Abrir esta ficha na AURIA e clicar em \"Conectar WhatsApp\"","Os 5 passos desta parte são marcados sozinhos quando a conexão dá certo."],
  ["dia","login","Entrar com o Facebook e escolher o portfólio DA LOJA","Cuidado para não escolher o portfólio da 2L. Escolha (ou crie) a conta do WhatsApp da loja."],
  ["dia","numero","Digitar o número que a loja já usa no app e copiar o código","Use o mesmo número do WhatsApp Business do celular. A tela mostra um código: copie."],
  ["dia","celular","No celular: aceitar a conexão e colar o código","No WhatsApp Business chega uma mensagem da conta oficial do Facebook Business: tocar em Conectar › Conectar à Plataforma Business › confirmar o compartilhamento do histórico › colar o código."],
  ["dia","concluido","Tela de \"concluído\" apareceu","Anote o final do número (4 dígitos) na ficha desta loja."],
  ["sinc","aberto","App aberto no celular até a sincronização terminar","O histórico precisa ser puxado em até 24 horas (a AURIA guarda só os últimos 90 dias); se passar disso, a conexão tem que ser refeita do zero."],
  ["sinc","religar","Aparelhos da loja ligados de novo","WhatsApp Web e os outros aparelhos anotados antes (até 4)."],
  ["sinc","historico","Histórico chegou à AURIA","Confira nesta ficha: \"Última conversa recebida\" precisa aparecer."],
  ["sinc","teste","Mensagem de teste apareceu na AURIA","Alguém da equipe manda \"teste\" do próprio celular para a loja e confere se chegou. A AURIA nunca envia nada."],
  ["fim","orientada","Loja orientada sobre o dia a dia","Se o celular ficar uns 14 dias sem abrir o WhatsApp Business, a conexão cai. Para desligar: no app, Configurações › Conta › Plataforma Business."],
  ["fim","ok","Conexão conferida e encerrada","Marque quando tudo acima estiver certo. A loja passa a aparecer como Conectada."]
];
const TWSIT={problema:["Com problema","var(--danger,#d64545)"],pausada:["Pausada","var(--muted)"],desligada:["Desligada","var(--muted)"]};

function twEstilo(){if($("#tw-style"))return;if(typeof toEstilo==="function")toEstilo();const st=document.createElement("style");st.id="tw-style";st.textContent=`
  .tw-barra{height:6px;border-radius:99px;background:var(--line);overflow:hidden}.tw-barra i{display:block;height:100%;background:var(--c,var(--accent));border-radius:99px}
  .tw-lojas{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}
  .tw-loja{cursor:pointer;text-align:left;font:inherit;color:var(--text)}
  .tw-loja:hover{border-color:color-mix(in srgb,var(--c) 60%,var(--line))}
  .tw-pill{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--c);white-space:nowrap}
  .tw-pill i{width:8px;height:8px;border-radius:50%;background:var(--c)}
  .tw-tag{font-size:11px;font-weight:600;border:1px solid var(--line);border-radius:99px;padding:1px 8px;color:var(--muted)}
  .tw-fase{margin:16px 0 6px;font-size:13px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
  .tw-passo{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;padding:9px 0;border-bottom:1px solid var(--line);align-items:start}
  .tw-passo input{margin-top:3px;width:17px;height:17px;accent-color:var(--accent)}
  .tw-passo b{font-weight:600;font-size:14px}.tw-passo small{grid-column:2;color:var(--muted);font-size:12.5px;line-height:1.5}
  .tw-passo.feito b{text-decoration:line-through;opacity:.6}
  .tw-campos{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:6px 0 4px}
  .tw-campos label{display:grid;gap:4px;font-size:12px;color:var(--muted)}
  .tw-guia ol{margin:6px 0 0;padding-left:20px;line-height:1.6;font-size:14px}.tw-guia li small{display:block;color:var(--muted);font-size:12.5px}
  .tw-guia summary{cursor:pointer;font-weight:600}`;document.head.appendChild(st)}

const twPode=()=>typeof trVe==="function"&&trVe();
const twLider=()=>!!(S.admin||can("trafego_lider"));
const twNome=c=>(c.clients&&c.clients.name)||((TR.d&&TR.d.clientes||[]).find(k=>k.id===c.client_id)||{}).nome||"Loja";
const twFeito=(c,id)=>!!(c.passos&&c.passos[id]);
function twStatus(c){
  if(TWSIT[c.situacao])return{t:TWSIT[c.situacao][0],c:TWSIT[c.situacao][1],k:c.situacao};
  const f=fa=>TWPASSOS.filter(p=>p[0]===fa),todos=fa=>f(fa).every(p=>twFeito(c,p[1])),algum=fa=>f(fa).some(p=>twFeito(c,p[1]));
  if(todos("antes")&&todos("dia")&&todos("sinc")&&todos("fim"))return{t:"Conectada",c:"var(--ok)",k:"conectada"};
  if(todos("dia")){const em=c.passos.concluido&&c.passos.concluido.em,h=em?(Date.now()-new Date(em))/36e5:0;
    return h>24&&!todos("sinc")?{t:"Passou de 24 h sem sincronizar",c:"var(--danger,#d64545)",k:"problema"}:{t:todos("sinc")?"Falta fechar":"Sincronizando (24 h)",c:"var(--warn)",k:"sinc"}}
  if(algum("dia"))return{t:"Conectando",c:"var(--warn)",k:"conectando"};
  if(todos("antes"))return{t:"Pronta para conectar",c:"var(--accent)",k:"pronta"};
  return{t:algum("antes")?"Preparando":"A começar",c:"var(--muted)",k:"preparando"};
}
const twFeitos=c=>TWPASSOS.filter(p=>twFeito(c,p[1])).length;
// selo vermelho na aba: lojas com problema ou estouradas nas 24 h
function twSelo(){return TW.d?TW.d.lojas.filter(c=>twStatus(c).k==="problema").length:0}

async function twCarregar(){
  const{data,error}=await store.sb.from("whatsapp_conexoes").select("*,clients(name)").order("criado_em");
  if(error)throw error;
  TW.d={lojas:(data||[]).filter(x=>x.tipo==="loja"),l2:(data||[]).find(x=>x.tipo==="2l")||null};TW.em=Date.now();
}

function trTelaWhatsapp(el){
  twEstilo();
  if(!TW.d||Date.now()-TW.em>2*60e3){
    if(!TW.d)el.innerHTML=`<div class="hx-skel"><i></i><i></i><i></i></div>`;
    if(!TW.carregando){TW.carregando=true;twCarregar().then(()=>{TW.carregando=false;if(S.view==="trafego"&&TR.aba==="whatsapp"){trCorpo();if(typeof trAbasPinta==="function")trAbasPinta()}})
      .catch(e=>{TW.carregando=false;if(S.view==="trafego"&&TR.aba==="whatsapp")el.innerHTML=`<div class="empty"><strong>Não foi possível abrir as conexões do WhatsApp</strong>${esc(String(e&&e.message||e))}</div>`})}
    if(!TW.d)return}
  twPinta(el);
}

function twPinta(el){
  const d=TW.d,l2=d.l2||{passos:{}},f2=TW2L.filter(x=>l2.passos&&l2.passos[x[0]]).length,lider=twLider();
  const bf=TW.busca.trim().toLowerCase(),lojas=d.lojas.filter(c=>(!bf||twNome(c).toLowerCase().includes(bf)||String(c.rotulo||"").toLowerCase().includes(bf))&&(!TW.so||twStatus(c).k===TW.so));
  const cont={};d.lojas.forEach(c=>{const k=twStatus(c).k;cont[k]=(cont[k]||0)+1});
  const chip=(k,t)=>`<button data-so="${k}" aria-pressed="${TW.so===k}">${t}${cont[k]?` · ${cont[k]}`:""}</button>`;
  el.innerHTML=`<div class="tra-sec" style="margin-top:4px"><h3>WhatsApp das lojas</h3><span>conexão oficial pela Meta · a AURIA só lê as conversas, nunca envia</span></div>
    <div class="to-grid">
      <div class="to-card" style="--c:${f2===TW2L.length?"var(--ok)":"var(--warn)"}">
        <h4><span>Lado da 2L</span><em class="tra-pill" style="--c:${f2===TW2L.length?"var(--ok)":"var(--warn)"}">${f2} de ${TW2L.length}</em></h4>
        <div class="tw-barra" style="--c:${f2===TW2L.length?"var(--ok)":"var(--warn)"}"><i style="width:${Math.round(f2/TW2L.length*100)}%"></i></div>
        <div class="to-lin">${f2===TW2L.length?"Tudo pronto do nosso lado. Já dá para conectar lojas.":`Falta: ${TW2L.filter(x=>!(l2.passos&&l2.passos[x[0]])).slice(0,2).map(x=>`<b>${esc(x[1])}</b>`).join(", ")}${TW2L.length-f2>2?"…":""}`}</div>
        <div><button class="btn small ghost" id="tw2l">Ver e marcar</button></div></div>
      <div class="to-card" style="--c:var(--accent)">
        <h4><span>Lojas</span><em class="tra-pill" style="--c:var(--accent)">${d.lojas.length}</em></h4>
        <div class="to-lin"><b>${cont.conectada||0}</b> conectada${(cont.conectada||0)===1?"":"s"} · <b>${(cont.sinc||0)+(cont.conectando||0)}</b> conectando · <b>${cont.pronta||0}</b> pronta${(cont.pronta||0)===1?"":"s"} para conectar · <b>${cont.preparando||0}</b> preparando${cont.problema?` · <b style="color:var(--danger,#d64545)">${cont.problema} com problema</b>`:""}</div>
        ${lider?`<div><button class="btn small primary" id="twNova">Adicionar loja</button></div>`:`<div class="to-lin">Quem adiciona loja é o Head/Sênior do tráfego.</div>`}</div>
    </div>
    ${d.lojas.length?`<div class="tra-filtros" style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <div class="tra-vista" role="group" aria-label="Situação">${chip("","Todas")}${chip("preparando","Preparando")}${chip("pronta","Prontas")}${chip("conectando","Conectando")}${chip("sinc","Sincronizando")}${chip("conectada","Conectadas")}${chip("problema","Com problema")}</div>
      <input class="in" id="twBusca" placeholder="Buscar loja" value="${esc(TW.busca)}" style="max-width:220px"></div>`:""}
    <div class="tw-lojas" style="margin-top:12px">${lojas.map(c=>{const s=twStatus(c),n=twFeitos(c);
      return`<button class="to-card tw-loja" data-loja="${esc(c.id)}" style="--c:${s.c}">
        <h4><span>${esc(twNome(c))}${c.rotulo?` <small style="color:var(--muted);font-weight:500">· ${esc(c.rotulo)}</small>`:""}</span>${c.piloto?`<span class="tw-tag">piloto</span>`:""}</h4>
        <span class="tw-pill" style="--c:${s.c}"><i></i>${esc(s.t)}</span>
        <div class="tw-barra" style="--c:${s.c}"><i style="width:${Math.round(n/TWPASSOS.length*100)}%"></i></div>
        <div class="to-lin">${n} de ${TWPASSOS.length} passos${c.numero_final?` · número final ${esc(c.numero_final)}`:""}${c.ultima_msg_em?`<br>Última conversa recebida <b>${toHa(c.ultima_msg_em)}</b>`:s.k==="conectada"||s.k==="sinc"?`<br>Nenhuma conversa recebida ainda`:""}</div></button>`}).join("")||
      `<div class="empty" style="grid-column:1/-1"><strong>${d.lojas.length?"Nenhuma loja com esse filtro":"Nenhuma loja na lista ainda"}</strong>${d.lojas.length?"":"Comece pelas 1 ou 2 lojas piloto."}</div>`}</div>
    ${twGuia()}`;
  const re=()=>twPinta(el);
  el.querySelectorAll("[data-so]").forEach(b=>b.onclick=()=>{TW.so=b.dataset.so;re()});
  const bu=$("#twBusca");if(bu)bu.oninput=()=>{TW.busca=bu.value;const p=bu.selectionStart;re();const n=$("#twBusca");n.focus();n.setSelectionRange(p,p)};
  el.querySelectorAll("[data-loja]").forEach(b=>b.onclick=()=>twFicha(b.dataset.loja,el));
  $("#tw2l").onclick=()=>twFicha2L(el);
  const nv=$("#twNova");if(nv)nv.onclick=()=>twNova(el);
}

// passo a passo completo, para ler antes de ir à loja
function twGuia(){return`<details class="to-card tw-guia" style="--c:var(--accent);margin-top:18px"><summary>Passo a passo de toda conexão (para ler antes de ir à loja)</summary>
  ${TWFASES.map(([f,t])=>`<div class="tw-fase">${esc(t)}</div><ol>${TWPASSOS.filter(p=>p[0]===f).map(p=>`<li>${esc(p[2])}${p[3]?`<small>${esc(p[3])}</small>`:""}</li>`).join("")}</ol>`).join("")}
  <p class="hint" style="margin-top:12px">Se der problema: a conexão cai sozinha quando o celular fica uns 14 dias sem abrir o WhatsApp Business ou quando a loja desliga em Configurações › Conta › Plataforma Business. Marque a loja como "Com problema" e anote o que houve.</p></details>`}

function twPassosHtml(lista,passos,fases){
  const um=p=>{const x=passos&&passos[p.id];return`<label class="tw-passo ${x?"feito":""}"><input type="checkbox" data-p="${esc(p.id)}" ${x?"checked":""}><b>${esc(p.t)}</b>
    ${p.d||x?`<small>${esc(p.d)}${x?`${p.d?"<br>":""}✓ ${esc(String(x.por||"").split("@")[0])} em ${esc(new Date(x.em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}))}`:""}</small>`:""}</label>`};
  return fases?fases.map(([f,t])=>`<div class="tw-fase">${esc(t)}</div>${lista.filter(p=>p.f===f).map(um).join("")}`).join(""):lista.map(um).join("");
}
async function twMarca(row,id,on){
  const passos={...(row.passos||{})};
  if(on)passos[id]={em:new Date().toISOString(),por:(typeof glEmail==="function"&&glEmail())||(S.email||"")};else delete passos[id];
  const{error}=await store.sb.from("whatsapp_conexoes").update({passos}).eq("id",row.id);
  if(error){toast("Não foi possível salvar: "+error.message);return false}
  row.passos=passos;return true;
}

function twFicha(id,el){
  const c=TW.d.lojas.find(x=>x.id===id);if(!c)return;
  const lista=TWPASSOS.map(p=>({f:p[0],id:p[1],t:p[2],d:p[3]})),lider=twLider();
  const w=modal(`<h2 style="margin:0 0 2px">${esc(twNome(c))}</h2><p class="hint" id="twSt" style="margin:0 0 10px"></p>
    <div class="tw-campos">
      <label>Qual WhatsApp (se a loja tiver mais de um)<input class="in" id="twRot" maxlength="40" value="${esc(c.rotulo||"")}" placeholder="ex.: Loja centro"></label>
      <label>Final do número (4 dígitos)<input class="in" id="twFim" inputmode="numeric" maxlength="4" value="${esc(c.numero_final||"")}" placeholder="0000"></label>
      <label>Situação<select class="in" id="twSit"><option value="">Pelos passos</option>${Object.entries(TWSIT).map(([k,v])=>`<option value="${k}" ${c.situacao===k?"selected":""}>${v[0]}</option>`).join("")}</select></label>
      <label style="align-content:end"><span><input type="checkbox" id="twPil" ${c.piloto?"checked":""}> Loja piloto</span></label>
    </div>
    <label class="tw-campos" style="grid-template-columns:1fr"><span style="font-size:12px;color:var(--muted)">Observações (sem telefone, senha ou dado pessoal)</span><textarea class="in" id="twObs" rows="2" maxlength="600">${esc(c.obs||"")}</textarea></label>
    ${c.ultima_msg_em?`<p class="hint">Última conversa recebida ${toHa(c.ultima_msg_em)}.</p>`:""}
    <div id="twMeta"></div>
    <div id="twPassos">${twPassosHtml(lista,c.passos,TWFASES)}</div>
    <div class="foot">${lider?`<button class="btn ghost" id="twTira" style="color:var(--danger,#d64545)">Tirar da lista</button>`:""}<span class="spacer"></span><button class="btn primary" id="twFecha">Salvar e fechar</button></div>`);
  const st=()=>{const s=twStatus(c);w.querySelector("#twSt").innerHTML=`<span class="tw-pill" style="--c:${s.c}"><i></i>${esc(s.t)}</span> · ${twFeitos(c)} de ${TWPASSOS.length} passos`};st();
  const liga=()=>w.querySelectorAll("[data-p]").forEach(i=>i.onchange=async()=>{i.disabled=true;
    const ok=await twMarca(c,i.dataset.p,i.checked);if(!ok)i.checked=!i.checked;
    w.querySelector("#twPassos").innerHTML=twPassosHtml(lista,c.passos,TWFASES);liga();st();twMeta(w,c,el)});liga();twMeta(w,c,el);
  w.querySelector("#twFecha").onclick=async()=>{
    const fim=w.querySelector("#twFim").value.replace(/\D/g,"");
    if(fim&&fim.length!==4){toast("O final do número tem 4 dígitos.");return}
    const muda={rotulo:w.querySelector("#twRot").value.trim()||null,numero_final:fim||null,situacao:w.querySelector("#twSit").value||null,piloto:w.querySelector("#twPil").checked,obs:w.querySelector("#twObs").value.trim()||null};
    const{error}=await store.sb.from("whatsapp_conexoes").update(muda).eq("id",c.id);
    if(error){toast("Não foi possível salvar: "+error.message);return}
    Object.assign(c,muda);w.remove();twPinta(el);if(typeof trAbasPinta==="function")trAbasPinta();toast("Salvo.")};
  const ti=w.querySelector("#twTira");if(ti)ti.onclick=async()=>{
    if(!confirm(`Tirar ${twNome(c)} da lista de conexões? Os passos marcados e as conversas guardadas desta loja se perdem. (Isso não desliga nada na Meta.)`))return;
    const{error}=await store.sb.from("whatsapp_conexoes").delete().eq("id",c.id);
    if(error){toast("Não foi possível tirar: "+error.message);return}
    TW.d.lojas=TW.d.lojas.filter(x=>x.id!==c.id);w.remove();twPinta(el);toast("Loja tirada da lista.")};
}

/* ---------- conectar pela janela oficial da Meta ----------
   A tela só abre a janela e repassa o código de uso único; quem conclui é a função whatsapp-conectar. */
let twSdkP=null;
function twSdk(){return twSdkP||(twSdkP=new Promise((ok,erro)=>{
  const pronto=()=>{FB.init({appId:TWMETA.app,version:TWMETA.graph,xfbml:false,autoLogAppEvents:false,cookie:false});ok()};
  if(window.FB)return pronto();
  window.fbAsyncInit=pronto;
  const j=document.createElement("script");j.src="https://connect.facebook.net/pt_BR/sdk.js";j.async=true;j.crossOrigin="anonymous";
  j.onerror=()=>{twSdkP=null;j.remove();erro(new Error("bloqueado"))};document.head.appendChild(j)}))}
async function twChama(body){
  const{data,error}=await store.sb.functions.invoke("whatsapp-conectar",{body});
  if(error){let m="";try{m=(await error.context.json()).erro}catch(e){}throw new Error(m||"A AURIA não respondeu. Tente de novo.")}
  if(data&&data.erro)throw new Error(data.erro);return data;
}
function twMeta(w,c,el){
  const m=w.querySelector("#twMeta");if(!m)return;
  const ligada=!!c.phone_number_id&&c.situacao!=="desligada",h=c.conectado_em?(Date.now()-new Date(c.conectado_em))/36e5:0;
  if(!twLider()){m.innerHTML=ligada?`<p class="hint">Ligada à Meta. Quem conecta ou refaz é o Head/Sênior do tráfego.</p>`:"";return}
  const falta=!TWMETA.config?"Falta criar a configuração de login na Meta (feita pelo dono).":!twFeito(c,"aditivo")?"Marque antes o passo \"Loja aceitou o termo de WhatsApp\".":"";
  m.innerHTML=`<div class="to-card" style="--c:${ligada?"var(--ok)":"var(--accent)"};margin:12px 0 4px">
    <h4><span>${ligada?"Ligada à Meta":"Conectar pela Meta"}</span></h4>
    <div class="to-lin" id="twMsg" role="status">${ligada?`Conectada em ${esc(new Date(c.conectado_em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}))}${c.conectado_por?` por ${esc(String(c.conectado_por).split("@")[0])}`:""}.${c.historico_em?" Histórico pedido.":h<24?" O histórico ainda não foi pedido.":" O histórico não foi pedido nas primeiras 24 h."}`
      :falta?esc(falta):"Tenha ao lado quem administra o Facebook da loja e o celular dela. Use o número que a loja já usa no WhatsApp Business."}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn small ${ligada?"ghost":"primary"}" id="twLiga" ${falta?"disabled":""}>${ligada?"Conectar de novo":"Conectar WhatsApp"}</button>
      ${ligada&&!c.historico_em&&h<24?`<button class="btn small primary" id="twHist">Pedir o histórico</button>`:""}</div></div>`;
  const b=m.querySelector("#twLiga"),msg=t=>{const x=m.querySelector("#twMsg");if(x)x.textContent=t};
  const fim=async(t)=>{toast(t,7000);await twCarregar().catch(()=>{});if(w.isConnected){w.remove();twPinta(el);twFicha(c.id,el)}else twPinta(el)};
  const erro=e=>{msg(String(e&&e.message||e));b.disabled=false};
  const hi=m.querySelector("#twHist");if(hi)hi.onclick=async()=>{hi.disabled=true;msg("Pedindo o histórico…");
    try{await twChama({acao:"historico",conexao:c.id});await fim("Histórico pedido. Deixe o WhatsApp Business aberto no celular da loja.")}catch(e){erro(e);hi.disabled=false}};
  if(falta)return;
  // a janela só abre se o SDK já estiver carregado na hora do clique (senão o navegador bloqueia)
  b.disabled=true;twSdk().then(()=>{b.disabled=false}).catch(()=>msg("O navegador bloqueou a janela da Meta. Desligue o bloqueador de anúncios nesta página e abra a ficha de novo."));
  b.onclick=()=>{
    if(ligada&&!confirm("Esta loja já está ligada. Refazer a conexão mesmo assim?"))return;
    b.disabled=true;msg("Siga os passos na janela da Meta…");
    let waba=null,parou="";
    const ouve=ev=>{
      let host="";try{host=new URL(ev.origin).hostname}catch(e){return}
      if(host!=="facebook.com"&&!host.endsWith(".facebook.com"))return;
      let d;try{d=typeof ev.data==="string"?JSON.parse(ev.data):ev.data}catch(e){return}
      if(!d||d.type!=="WA_EMBEDDED_SIGNUP")return;
      if(String(d.event).startsWith("FINISH"))waba=d.data&&d.data.waba_id||null;
      else if(d.event==="ERROR")parou=`A Meta deu erro na janela: ${String(d.data&&d.data.error_message||"sem detalhe").slice(0,200)}`;
      else if(d.event==="CANCEL")parou="A janela foi fechada antes de terminar. Nada foi conectado."};
    window.addEventListener("message",ouve);
    const volta=async r=>{
      const code=r&&r.authResponse&&r.authResponse.code;
      if(code&&!waba)await new Promise(ok=>setTimeout(ok,1500)); // o aviso da janela pode chegar depois do código
      window.removeEventListener("message",ouve);
      if(!code){erro(parou||"A janela foi fechada antes de terminar. Nada foi conectado.");return}
      msg("Concluindo a conexão… não feche esta tela.");
      try{
        let d=await twChama({acao:"concluir",conexao:c.id,code,waba});
        if(d.escolher){const id=await twEscolhe(d.escolher);
          if(!id){erro("Nenhum número escolhido. Clique em Conectar WhatsApp e refaça.");return}
          d=await twChama({acao:"escolher",conexao:c.id,numero:id})}
        await fim(d.aviso_historico?"Conectada, mas o histórico não foi pedido. Tente de novo pelo botão da ficha.":"Conectada! Deixe o WhatsApp Business aberto no celular da loja.");
      }catch(e){erro(e)}};
    try{FB.login(r=>{volta(r)},{config_id:TWMETA.config,response_type:"code",override_default_response_type:true,extras:{setup:{},version:TWMETA.cadastro}})}
    catch(e){window.removeEventListener("message",ouve);erro("A janela da Meta não abriu. Recarregue a página e tente de novo.")}};
}
function twEscolhe(ns){return new Promise(ok=>{
  const w=modal(`<h2 style="margin:0 0 8px">Qual é o número da loja?</h2><p class="hint">A conta tem mais de um. Confira o final no celular da loja.</p>
    <div style="display:grid;gap:8px;margin:12px 0">${ns.map(n=>`<button class="btn ghost" data-n="${esc(n.id)}">final ${esc(n.final)}</button>`).join("")}</div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="twNao">Cancelar</button></div>`);
  const sai=v=>{w.remove();ok(v)};w.onclick=e=>{if(e.target===w)sai(null)};
  w.querySelector("#twNao").onclick=()=>sai(null);w.querySelectorAll("[data-n]").forEach(b=>b.onclick=()=>sai(b.dataset.n))})}

async function twFicha2L(el){
  let r=TW.d.l2;
  if(!r){if(!twLider()){toast("Quem começa esta lista é o Head/Sênior do tráfego.");return}
    const{data,error}=await store.sb.from("whatsapp_conexoes").insert({tipo:"2l"}).select("*").single();
    if(error){toast("Não foi possível abrir: "+error.message);return}TW.d.l2=r=data}
  const lista=TW2L.map(x=>({id:x[0],t:x[1],d:x[2]}));
  const w=modal(`<h2 style="margin:0 0 2px">Lado da 2L</h2><p class="hint" style="margin:0 0 6px">O que precisa estar pronto antes de conectar a primeira loja. Contas, verificação e termos da Meta são feitos pelo dono.</p>
    <div id="twPassos">${twPassosHtml(lista,r.passos)}</div><div class="foot"><span class="spacer"></span><button class="btn ghost" id="twFecha">Fechar</button></div>`);
  const liga=()=>w.querySelectorAll("[data-p]").forEach(i=>i.onchange=async()=>{i.disabled=true;
    const ok=await twMarca(r,i.dataset.p,i.checked);if(!ok)i.checked=!i.checked;w.querySelector("#twPassos").innerHTML=twPassosHtml(lista,r.passos);liga()});liga();
  w.querySelector("#twFecha").onclick=()=>{w.remove();twPinta(el)};
}

function twNova(el){
  const clis=((TR.d&&TR.d.clientes)||[]).slice().sort((a,b)=>String(a.nome).localeCompare(String(b.nome)));
  const w=modal(`<h2 style="margin:0 0 8px">Adicionar loja</h2>
    <div class="tw-campos" style="grid-template-columns:1fr">
      <label>Cliente<select class="in" id="twCli"><option value="">Escolha…</option>${clis.map(k=>`<option value="${esc(k.id)}">${esc(k.nome)}</option>`).join("")}</select></label>
      <label>Qual WhatsApp (opcional, se a loja tiver mais de um)<input class="in" id="twRot" maxlength="40" placeholder="ex.: Loja centro"></label>
      <label><span><input type="checkbox" id="twPil"> Loja piloto</span></label></div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="twCan">Cancelar</button><button class="btn primary" id="twOk">Adicionar</button></div>`);
  w.querySelector("#twCan").onclick=()=>w.remove();
  w.querySelector("#twOk").onclick=async()=>{
    const cid=w.querySelector("#twCli").value;if(!cid){toast("Escolha o cliente.");return}
    const{data,error}=await store.sb.from("whatsapp_conexoes").insert({tipo:"loja",client_id:cid,rotulo:w.querySelector("#twRot").value.trim()||null,piloto:w.querySelector("#twPil").checked}).select("*,clients(name)").single();
    if(error){toast("Não foi possível adicionar: "+error.message);return}
    TW.d.lojas.push(data);w.remove();twPinta(el);twFicha(data.id,el)};
}
