/* =================== LINK DO CLIENTE E GERAR PLANEJAMENTOS ===================
   Cada cliente tem um link fixo (auria.2ldigitalhub.com/p/nome-do-cliente#código, sem login, só leitura) com o planejamento de cada mês.
   Publicar guarda uma cópia pronta da página em plans.pub_html; depois de publicado, cada alteração salva atualiza o link sozinha.
   O link monta sozinho o mês atual e o próximo: gravações (foto da agenda todo dia às 6h; feriado/recesso aparece "a combinar"),
   pacote do cliente e as artes que a equipe sobe aqui no planejamento (status pelo ClickUp: postada, programada, pronta).
   Publicar (a partir de janeiro de 2027) acrescenta o documento completo do mês ("Ver o planejamento completo").
   Artes: vêm das tarefas de arte da lista do cliente no ClickUp (o nome da tarefa é o nome da arte);
   a imagem é o link do Drive que fica nos comentários da tarefa (pastas de artes abertas para quem tem o link). */
const PL_INICIO="2027-01";
const plDriveImg=id=>`https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w1600`;
const plLink=c=>{if(!c.link_token){c.link_token=crypto.randomUUID?crypto.randomUUID():rid("t");if(store.demo)saveClientSoon(c,0)}
  // no site da AURIA o endereço leva o nome do cliente (/p/miguel-veiculos#código), com capa própria na prévia do WhatsApp;
  // fora dele (teste local, sem PHP) fica o formato antigo /p/#código, que continua valendo
  const nm=/2ldigitalhub\.com$/.test(location.hostname)?plSlug(c.name):"";
  return`${location.origin}${location.pathname.replace(/[^/]*$/,"")}p/${nm}#${c.link_token}`};
// a mesma área aberta pela equipe dentro da AURIA (?equipe=1): sem a linha da marca e sem o botão do WhatsApp do cliente
const plLinkEquipe=c=>plLink(c).replace("#","?equipe=1#");
// mesma regra da função link_slug do Supabase: "MIGUEL VEÍCULOS" → "miguel-veiculos"
const plSlug=n=>String(n||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
// copiar o link: só o link, sem mensagem (B2); a janela só aparece se o navegador não deixar copiar
function plCopiarLink(c){
  const u=plLink(c);
  copyText(u).then(ok=>{if(ok)toast("Link do cliente copiado.");else plCopiarLinkJanela(c,u)})}
// sem permissão para copiar sozinho: mostra o link para copiar à mão
function plCopiarLinkJanela(c,u){
  const w=modal(`<h2>Link do cliente</h2><p class="hint" style="margin-top:-6px">${esc(c.name)} · não deu para copiar sozinho: selecione e use Ctrl+C.</p>
    <div class="form"><label class="field"><span>Link</span><input class="in" id="lkU" readonly value="${esc(u)}"></label></div>
    <div class="foot"><span class="spacer"></span><button class="btn primary" id="lkX">Fechar</button></div>`);
  $("#lkX",w).onclick=()=>w.remove();const i=$("#lkU",w);i.onclick=()=>i.select();setTimeout(()=>i.select(),50)}
const plPublicado=d=>!!(d&&d.pub_em);

// chamado ao salvar o planejamento: se já está publicado, a cópia do link acompanha
function plComPublicacao(p,d){
  if(!plPublicado(d)||p.month<PL_INICIO)return p;
  const c=S.clients.find(x=>x.id===p.client_id);if(!c)return p;
  return{...p,pub_em:d.pub_em,pub_html:docHTML(c,p,settings(),a=>a.url)};
}
async function plPublicar(ligar){
  const d=S.draft,c=client();if(!d||!c)return;
  if(S.uploads>0){toast("Espere as artes terminarem de enviar.");return}
  if(d.month<PL_INICIO){toast("O link do cliente começa no planejamento de janeiro de 2027.");return}
  flushTimers();
  try{
    const p=serializePlan(d);
    if(ligar){d.pub_em=new Date().toISOString();d.sent=true;await store.savePlan(plComPublicacao({...p,sent:true},d))}
    else{d.pub_em=null;await store.savePlan({...p,pub_html:null,pub_em:null})}
    S.plans[d.client_id]={...serializePlan(d),pub_em:d.pub_em};
    toast(ligar?"Publicado no link do cliente.":"Tirado do link. Para o cliente, o mês volta a aparecer “a definir”.",4500);
    return true;
  }catch(e){console.error(e);toast("Não foi possível publicar. Confira a internet.")}
}

// artes do mês pelo ClickUp
async function plListaCU(cid){
  try{const rows=typeof PDB!=="undefined"?await PDB.config():[];const r=(rows||[]).find(x=>x.client_id===cid);return r?.clickup_list||""}
  catch(e){console.warn(e);return""}
}
async function plPuxarArtes(btn){
  const d=S.draft,c=client();if(!d||!c)return;
  const label=btn?btn.textContent:"";if(btn){btn.disabled=true;btn.textContent="Buscando no ClickUp…"}
  try{
    const lista=await plListaCU(c.id);
    if(!lista){toast("Este cliente ainda não está ligado a uma lista do ClickUp (Clientes > ficha > ClickUp e equipe).",6000);return}
    const r=await PDB.clickup({acao:"artes",lista,mes:d.month});
    if(r.semToken){toast("O ClickUp ainda não foi conectado.");return}
    if(r.erro)throw new Error(r.erro);
    const artes=r.artes||[],ja=new Set(d.arts.map(a=>a.cu).filter(Boolean));
    let novas=0,semLink=[];
    for(const t of artes){
      if(ja.has(t.id))continue;
      if(!t.drive||!t.drive.length){semLink.push(t.nome);continue}
      const dia=t.prazo?new Date(t.prazo):null,noMes=dia&&`${dia.getFullYear()}-${pad(dia.getMonth()+1)}`===d.month;
      const week=noMes?Math.min(weeks(d.month).length,Math.ceil(dia.getDate()/7)):0;
      const[capa,...resto]=t.drive;
      d.arts.push({id:rid("a"),url:plDriveImg(capa),path:"",week,caption:"",w:0,h:0,cu:t.id,nome:t.nome,
        cards:resto.map(x=>({id:rid("k"),url:plDriveImg(x),path:"",w:0,h:0}))});
      novas++;
    }
    savePlanDraft(d,0);renderEditor();
    const partes=[novas?`${novas} ${novas===1?"arte nova":"artes novas"} do ClickUp`:"Nenhuma arte nova no ClickUp"];
    if(semLink.length)partes.push(`${semLink.length} sem link do Drive nos comentários: ${semLink.slice(0,4).join(", ")}${semLink.length>4?"…":""}`);
    toast(partes.join(". ")+".",semLink.length?9000:4000);
  }catch(e){console.error(e);toast("Não foi possível buscar as artes: "+(e.message||e),6000)}
  finally{if(btn&&btn.isConnected){btn.disabled=false;btn.textContent=label}}
}

/* ---------- Gerar planejamentos: um cliente atrás do outro ---------- */
const plElegiveis=()=>S.clients.filter(c=>live(c)&&(c.social||+c.arts>0||+c.videos>0||c.arts_unl||c.videos_unl)).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
function plGerarModal(){
  const cs=plElegiveis();
  const st=c=>{const p=S.plans[c.id];return p&&p.pub_em?"publicado":p&&((p.arts||[]).length||(p.recordings||[]).length)?"começado":"a fazer"};
  const w=modal(`<h2>Gerar planejamentos</h2>
    <label class="field" style="margin-top:-4px"><span>Mês do planejamento</span><select class="in" id="gMes">${[-1,0,1,2].map(n=>shiftMonth(nextMonthKey(),n)).map(k=>`<option value="${k}" ${k===S.month?"selected":""}>${cap(monthName(k))} de ${k.split("-")[0]}</option>`).join("")}</select></label>
    <p class="hint">Abre um cliente por vez: puxe as artes do ClickUp, confira as datas de gravação e publique no link.</p>
    <div class="form" style="max-height:52vh;overflow:auto">${cs.map(c=>`<label class="sent" style="display:flex;gap:10px;align-items:center;padding:6px 0"><input type="checkbox" value="${c.id}" ${st(c)!=="publicado"?"checked":""}><span style="flex:1">${esc(c.name)}</span><span class="hint">${st(c)}</span></label>`).join("")||`<p class="hint">Nenhum cliente ativo com entregáveis.</p>`}</div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="gX">Cancelar</button><button class="btn primary" id="gGo">Começar</button></div>`);
  $("#gX",w).onclick=()=>w.remove();
  $("#gMes",w).onchange=async e=>{flushTimers();S.month=e.target.value;try{S.plans=await store.listPlans(S.month)}catch(_){toast("Não foi possível carregar este mês.")}w.remove();plGerarModal()};
  $("#gGo",w).onclick=()=>{const ids=[...w.querySelectorAll("input:checked")].map(i=>i.value);if(!ids.length){toast("Marque pelo menos um cliente.");return}
    w.remove();S.gera={ids,i:0};plAbrirAtual()};
}
function plAbrirAtual(){const g=S.gera;if(!g)return;
  if(g.i>=g.ids.length){S.gera=null;toast("Pronto! Todos os planejamentos da lista passaram.",5000);renderClients();return}
  openClient(g.ids[g.i]);
}
function plSair(){S.gera=null;flushTimers();S.draft=null;S.clientId=null;renderClients()}
// barra no topo do editor durante a sequência
function plBarra(){const g=S.gera;if(!g||S.view!=="client")return"";
  return`<div class="banner" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>Gerar planejamentos</b><span>Cliente ${g.i+1} de ${g.ids.length}</span><span class="spacer" style="flex:1"></span>
    <button class="btn ghost small" id="gSair">Sair</button>${g.i>0?`<button class="btn ghost small" id="gAnt">‹ Anterior</button>`:""}<button class="btn ghost small" id="gPular">Pular</button><button class="btn primary small" id="gPub">Publicar e próximo ›</button></div>`}
function plBindBarra(){
  const g=S.gera;if(!g)return;
  const vai=n=>{flushTimers();g.i+=n;plAbrirAtual()};
  const x=$("#gSair");if(x)x.onclick=plSair;
  const a=$("#gAnt");if(a)a.onclick=()=>vai(-1);
  const p=$("#gPular");if(p)p.onclick=()=>vai(1);
  const b=$("#gPub");if(b)b.onclick=async()=>{b.disabled=true;if(await plPublicar(true))vai(1);else b.disabled=false};
  const back=$("#back");if(back){back.textContent="‹ Sair da sequência";back.onclick=plSair}
}
// botões do rodapé do editor
function plBotoes(d){
  if(d.month<PL_INICIO)return"";
  return plPublicado(d)?`<button class="btn ghost" id="plLink">Copiar link</button><button class="btn ghost" id="plDes" title="Tirar este mês do link do cliente">Publicado ✓</button>`
    :`<button class="btn ghost" id="plLink">Copiar link</button><button class="btn primary" id="plPub">Publicar no link</button>`;
}
function plBindBotoes(){
  const c=client();
  const l=$("#plLink");if(l)l.onclick=()=>plCopiarLink(c);
  const p=$("#plPub");if(p)p.onclick=async()=>{if(await plPublicar(true))renderEditor()};
  const u=$("#plDes");if(u)u.onclick=async()=>{if(confirm("Tirar este mês do link do cliente? Ele volta a ver “a definir”."))if(await plPublicar(false))renderEditor()};
  const a=$("#plArtes");if(a)a.onclick=()=>plPuxarArtes(a);
  plBindBarra();
}

// a aba Planejamentos saiu: a lista de planejamentos agora é a aba Clientes (botão Gerar planejamentos)
renderList=function(){S.view="clients";S.clientId=null;S.draft=null;renderClients()};

/* ---------- Planejamentos só para ver (16/12/2026) ----------
   Não se monta mais o planejamento: as artes entram sozinhas no link conforme a tarefa anda no ClickUp
   (pronto → "Pronta para postar"; programado → "Programada para dd/mm"; concluído → "Postada ✓"), lidas pelo robô
   a cada 20 min; as gravações vêm da Agenda. Abrir um cliente mostra a mesma tela que o cliente vê, com "Copiar link".
   Os meses já publicados antes (pub_html) continuam no link como histórico. */
function openClient(id){
  const c=S.clients.find(x=>x.id===id);if(!c){closeClient();return}
  // L3: a área do cliente tem o próprio seletor de meses; o da AURIA some nesta tela (mostrava Janeiro com Dezembro aberto)
  if(!renderTop.plCli){const base=renderTop;renderTop=function(...a){const r=base.apply(this,a);if(S.view==="client")$("#monthBox")?.classList.add("hidden");return r};renderTop.plCli=1}
  flushTimers();S.gera=null;S.view="client";S.clientId=id;S.draft=null;renderTop();window.scrollTo(0,0);
  const u=plLink(c);
  $("#main").innerHTML=`<button class="back" id="back">‹ Todos os clientes</button>
    <div class="ehead"><div class="grow"><h1>${esc(c.name)}</h1>
      <p class="sub">A mesma tela que o cliente vê no link.</p>
      <div class="pkgline">${typeof pkgChips==="function"?pkgChips(c):""}</div></div>
      <div><button class="btn primary" id="plLink">Copiar link</button>
        <div class="rowbtns" style="margin-top:8px;justify-content:flex-end"><button class="btn ghost small" id="plSem" style="display:none">📊 Enviar relatório semanal</button><button class="btn ghost small" id="plIdent" style="display:none">🎨 Enviar atualização de identidade</button></div></div></div>
    <iframe id="plVer" src="${esc(plLinkEquipe(c))}" title="Área do cliente ${esc(c.name)}" style="display:block;width:100%;height:70vh;margin-top:14px;border:1px solid var(--line,#333);border-radius:14px;background:#0b0b0b"></iframe>`;
  // a área do cliente ocupa a tela abaixo do topo; a barra de rolagem dela fica escondida (antes eram duas barras)
  const fv=$("#plVer"),alto=()=>{if(!document.body.contains(fv)){removeEventListener("resize",alto);return}const t=document.querySelector("body>header");fv.style.height=Math.max(320,innerHeight-(t?t.offsetHeight:0)-24)+"px"};
  requestAnimationFrame(alto);addEventListener("resize",alto);
  $("#back").onclick=closeClient;
  $("#plLink").onclick=()=>plCopiarLink(c);
  // relatório semanal: só para quem tem conta de anúncio ligada (cliente_semana vem vazio para quem não tem)
  plSemanaDados(c).then(s=>{const b=$("#plSem");if(!s||!b||S.clientId!==c.id)return;b.style.display="";b.onclick=()=>plEnviarSemana(c,s)}).catch(()=>{});
  // identidade: só quando a apresentação já está no ar para o cliente
  (store.demo?Promise.resolve({data:null}):store.sb.from("cliente_apresentacao").select("cliente_ve,html_hash,aprovado_em,aprovado_hash").eq("client_id",c.id).maybeSingle())
    .then(({data})=>{const b=$("#plIdent");if(!b||!data?.html_hash||!data.cliente_ve||(data.aprovado_em&&data.aprovado_hash===data.html_hash)||S.clientId!==c.id||typeof obApresMsg!=="function")return;b.style.display="";b.onclick=()=>obApresMsg(c)}).catch(()=>{});
}
/* ---------- mensagens prontas para o grupo do cliente ----------
   A pessoa escreve a observação ("fizemos X e Y"), confere e copia; quem envia é ela, no grupo. Nada sai sozinho.
   Número que não existe vira "dado não disponível" (nunca inventa). */
const plR=n=>"R$ "+Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const plN=n=>Number(n||0).toLocaleString("pt-BR",{maximumFractionDigits:0});
const plDm=iso=>String(iso).slice(8,10)+"/"+String(iso).slice(5,7);
async function plSemanaDados(c){
  if(store.demo){
    const dom=new Date();dom.setDate(dom.getDate()-(dom.getDay()||7));const ini=new Date(dom);ini.setDate(ini.getDate()-6);
    return{ini:ini.toLocaleDateString("en-CA"),fim:dom.toLocaleDateString("en-CA"),tem_dados:true,gasto:346,resultados:36,leitura_ok:true,anterior:{tem_dados:true,gasto:309,resultados:42}}}
  if(!c.link_token)return null;
  const{data,error}=await store.sb.rpc("cliente_semana",{t:c.link_token});if(error)throw error;return data}
// F4: o que a equipe do tráfego registrou na semana (G2, tabela trafego_alteracoes). "feito" vai para a mensagem;
// mudança de verba e motivo ficam só como contexto para quem revisa. Sem registro, a mensagem não afirma nada.
async function plSemanaFeito(c,s){
  if(store.demo)return{feito:["Criativos novos no ar"],verba:["Verba do Meta de R$ 1.500 para R$ 2.000 por mês: feirão de fim de ano"]};
  const ate=new Date(s.fim+"T12:00:00Z");ate.setUTCDate(ate.getUTCDate()+1);
  const{data,error}=await store.sb.from("trafego_alteracoes").select("*").eq("client_id",c.id).gte("quando",s.ini+"T03:00:00Z").lt("quando",ate.toISOString().slice(0,10)+"T03:00:00Z").order("quando");
  // quem não vê o Tráfego recebe a lista vazia (regra do banco), sem erro
  const ve=typeof can==="function"&&(can("trafego")||can("acessos")||(typeof coord==="function"&&coord()));
  if(error||!data)return{feito:[],verba:[],sem_acesso:true};if(!data.length&&!ve)return{feito:[],verba:[],sem_acesso:true};
  const ok=data.filter(r=>!r.cancelado_em&&String(r.o_que||"").trim());
  return{feito:ok.filter(r=>r.tipo!=="verba").map(r=>String(r.o_que).trim()),
    verba:ok.filter(r=>r.tipo==="verba").map(r=>String(r.o_que).trim()+(r.valor_de!=null&&r.valor_para!=null?` (de ${plR(r.valor_de)} para ${plR(r.valor_para)} por mês)`:"")+(r.por_que?`: ${String(r.por_que).trim()}`:""))}}
function plMsgSemana(c,s,obs,f){
  const nd="dado não disponível",a=s.anterior||{},tem=!!s.tem_dados;
  const dif=tem&&a.tem_dados?Math.round(s.resultados)-Math.round(a.resultados):null;
  const vs=dif==null?"":dif===0?" (igual à semana anterior)":` (${plN(Math.abs(dif))} a ${dif>0?"mais":"menos"} que na semana anterior)`;
  const l=[`Bom dia, ${c.name}! Resumo da semana de ${plDm(s.ini)} a ${plDm(s.fim)}:`];
  if(tem){l.push(`• ${plN(s.resultados)} lead${+s.resultados===1?"":"s"}${vs}`);
    l.push(`• ${plR(s.gasto)} investidos${+s.resultados>0?`, custo de ${plR(s.gasto/s.resultados)} por lead`:""}`)}
  else l.push(`• Números da semana: ${nd}`);
  const fe=(f&&f.feito)||[];if(fe.length)l.push(`O que fizemos: ${fe.map((x,i)=>i?x.charAt(0).toLowerCase()+x.slice(1):x).join("; ")}.`);
  if(obs.trim())l.push(obs.trim());
  l.push(`Os números completos estão no seu link: ${plLink(c)}/semana`);
  return l.join("\n")}
// janela comum: observação em cima, mensagem pronta embaixo (pode editar), copiar ou abrir no WhatsApp
function plMsgModal({titulo,sub,ph,monta,tel,ver,usou,aviso}){
  const w=modal(`<h2>${esc(titulo)}</h2><p class="hint" style="margin-top:-6px">${esc(sub)}</p>${aviso||""}
    <div class="form"><label class="field"><span>Observação (opcional)</span><textarea class="in" id="pmO" rows="3" placeholder="${esc(ph)}"></textarea></label>
    <label class="field"><span>Mensagem para o grupo do cliente</span><textarea class="in" id="pmM" rows="11"></textarea></label></div>
    <div class="foot">${ver?`<button class="btn ghost" id="pmV">Ver como o cliente vê</button>`:""}<span class="spacer"></span><button class="btn ghost" id="pmX">Fechar</button><button class="btn ghost" id="pmWa">Abrir no WhatsApp</button><button class="btn primary" id="pmC">Copiar mensagem</button></div>`);
  const m=$("#pmM",w),o=$("#pmO",w);let mexeu=false;
  const pinta=()=>{if(!mexeu)m.value=monta(o.value)};pinta();
  o.oninput=pinta;m.oninput=()=>{mexeu=true};
  $("#pmX",w).onclick=()=>w.remove();
  $("#pmC",w).onclick=async()=>{if(await copyText(m.value)){toast("Mensagem copiada. É só colar no grupo do cliente.");w.remove();usou&&usou()}else toast("Não deu para copiar sozinho: selecione e use Ctrl+C.")};
  $("#pmWa",w).onclick=()=>{let d=String(tel||"").replace(/\D/g,"");if(d&&d.length<=11)d="55"+d;window.open("https://wa.me/"+d+"?text="+encodeURIComponent(m.value),"_blank","noopener");usou&&usou()};
  const v=$("#pmV",w);if(v)v.onclick=()=>{w.remove();ver()};
  return w}
async function plEnviarSemana(c,s){
  const f=await plSemanaFeito(c,s).catch(()=>({feito:[],verba:[]}));
  const caixa=(cor,t)=>`<div style="border:1px solid ${cor};border-radius:12px;padding:10px 12px;margin:0 0 10px;font-size:13px">${t}</div>`;
  let aviso="";
  if(s.leitura_ok===false)aviso+=caixa("rgba(255,90,90,.6)",`⚠️ A leitura de domingo falhou${(s.leitura_falhou||[]).length?" ("+s.leitura_falhou.map(x=>x==="google"?"Google":"Meta").join(" e ")+")":""}. Os números podem estar incompletos: confira com o tráfego antes de enviar.`);
  if(f.verba.length)aviso+=caixa("var(--line,#333)",`<b>Só para a equipe, mudanças de verba na semana:</b><br>${f.verba.map(esc).join("<br>")}`);
  if(!f.feito.length)aviso+=caixa("var(--line,#333)",f.sem_acesso?"Você não vê os registros do tráfego: a mensagem sai sem a parte do que foi feito.":"Sem registro do que foi feito nesta semana: a mensagem não fala disso. Se houve, escreva na observação.");
  const q=(s.anterior||{}).tem_dados&&+s.resultados<+(s.anterior||{}).resultados;
  plMsgModal({titulo:"Relatório semanal",sub:`${c.name} · semana de segunda ${plDm(s.ini)} a domingo ${plDm(s.fim)}. Revise antes de enviar; o link abre direto no relatório.`,aviso,
    ph:q?"Os leads caíram: explique o contexto (ex.: semana de Natal, verba menor) e o próximo passo.":"Ex.: contexto da semana ou próximo passo.",monta:obs=>plMsgSemana(c,s,obs,f),
    ver:()=>{const fr=$("#plVer");if(!fr)return;fr.src=plLinkEquipe(c)+"/semana";setTimeout(()=>{try{fr.contentWindow.location.reload()}catch(_){}},60);fr.scrollIntoView({behavior:"smooth"})}})}
// a sequência "Gerar planejamentos" saiu do fluxo
function plGerarModal(){toast("Os planejamentos agora se montam sozinhos no link do cliente.")}
/* ---------- retrospectiva (cliente que encerrou ou cancelou um serviço) ----------
   A equipe tira o retrato (números de verdade, congelados), escreve a mensagem, confere e aprova. O cliente só vê aprovada e ligada,
   sem prazo para sair; "Desligar" tira do ar (se o cliente pedir ou a saída for delicada). Encerramento aparece só para quem está
   encerrado; o resumo de tráfego ou conteúdo, só para quem segue com a 2L e não tem mais aquele serviço. */
const RETRO_TIPO={encerramento:"Encerramento",trafego:"Tráfego cancelado",criativo:"Conteúdo cancelado"};
async function plRetro(c){
  const w=modal(`<h2>Retrospectiva</h2><p class="hint" style="margin-top:-6px">${esc(c.name)} · o cliente vê no link dele só depois de aprovada. Fica no ar sem prazo; dá para desligar a qualquer hora.</p><div id="rtCx"><p class="hint">Carregando…</p></div>
    <div class="foot"><select class="in" id="rtTipo" style="max-width:220px">${Object.entries(RETRO_TIPO).map(([k,v])=>`<option value="${k}"${(c.status==="encerrado")===(k==="encerramento")?" selected":""}>${v}</option>`).join("")}</select>
      <button class="btn ghost" id="rtGera">Tirar retrato agora</button><span class="spacer"></span><button class="btn ghost" id="rtX">Fechar</button></div>`);
  $("#rtX",w).onclick=()=>w.remove();
  const resumo=r0=>{const d=r0.dados||{},t=d.trafego,a=d.criativo,l=[];
    if(t)l.push(`Tráfego de ${plDm(t.ini)}/${String(t.ini).slice(0,4)} a ${plDm(t.fim)}/${String(t.fim).slice(0,4)}: ${plN(t.resultados)} leads · ${plR(t.gasto)} investidos`);
    if(a)l.push(`${plN(a.artes)} artes postadas (${plDm(a.ini)} a ${plDm(a.fim)})`);
    return l.length?l.map(x=>`<div>${esc(x)}</div>`).join(""):`<div>Sem números guardados para este período.${r0.tipo==="encerramento"?" Na página aparecem só a mensagem e o agradecimento.":" Sem números, esta aba não aparece para o cliente."}</div>`};
  const pode=(r)=>r.tipo==="encerramento"?c.status==="encerrado":c.status!=="encerrado"&&(r.tipo==="trafego"?!c.traffic:!(c.social||c.arts>0||c.videos>0||c.arts_unl||c.videos_unl));
  const ler=async()=>{const{data,error}=await store.sb.from("cliente_retrospectiva").select("*").eq("client_id",c.id).order("gerado_em");
    const cx=$("#rtCx",w);if(error){cx.innerHTML=`<p class="hint">Não deu para ler: ${esc(error.message)}</p>`;return}
    if(!data.length){cx.innerHTML=`<p class="hint">Nenhuma retrospectiva ainda. Escolha o tipo e toque em "Tirar retrato agora".</p>`;return}
    cx.innerHTML=data.map(r=>{const st=!r.aprovado_em?"A conferir":r.ligada?(pode(r)?"No ar":"Aprovada, mas não aparece (o cliente ainda tem este serviço ou não está encerrado)"):"Desligada";
      return`<div class="card" data-r="${r.id}" style="padding:14px;margin:10px 0;border:1px solid var(--line,#333);border-radius:12px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${RETRO_TIPO[r.tipo]}</b><span class="pill ${st==="No ar"?"sent":""}">${esc(st)}</span><span class="spacer"></span><span class="hint">retrato de ${new Date(r.gerado_em).toLocaleDateString("pt-BR")}</span></div>
        <div class="hint" style="margin:8px 0">${resumo(r)}</div>
        <div class="form">${r.tipo==="encerramento"?`<label class="field"><span>Mensagem da equipe (aparece no topo)</span><textarea class="in" data-k="texto" rows="3" placeholder="Ex.: Foi muito bom construir essa presença com vocês…">${esc(r.texto||"")}</textarea></label>
          <label class="field"><span>O que fica com o cliente (uma linha por item)</span><textarea class="in" data-k="fica" rows="3" placeholder="Ex.: As contas de anúncio continuam no nome da loja.">${esc((r.fica||[]).join("\n"))}</textarea></label>`:""}</div>
        <div class="rowbtns" style="margin-top:8px">${r.tipo==="encerramento"?`<button class="btn ghost small" data-a="salva">Salvar texto</button>`:""}${!r.aprovado_em?`<button class="btn primary small" data-a="aprova">Conferi, aprovar</button>`:`<button class="btn ghost small" data-a="liga">${r.ligada?"Desligar a página":"Religar a página"}</button>`}<button class="btn ghost small" data-a="previa">Ver prévia</button>${r.aprovado_em&&r.ligada&&pode(r)?`<a class="btn ghost small" href="${esc(plLink(c))}" target="_blank" rel="noopener">Abrir o link do cliente</a>`:""}</div></div>`}).join("");
    cx.querySelectorAll("[data-r]").forEach(el=>{const id=el.dataset.r,r=data.find(x=>x.id===id);
      const campos=()=>{const o={};const t=el.querySelector('[data-k="texto"]'),f=el.querySelector('[data-k="fica"]');if(t)o.texto=t.value.trim()||null;if(f)o.fica=f.value.split("\n").map(s=>s.trim()).filter(Boolean);return o};
      const grava=async(o,ok)=>{const{error}=await store.sb.from("cliente_retrospectiva").update(o).eq("id",id);if(error)return toast("Não deu para salvar: "+error.message);toast(ok);ler()};
      el.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>{const a=b.dataset.a;
        if(a==="salva")grava(campos(),"Texto salvo.");
        else if(a==="previa"){const f=campos(),d=r.dados||{};
          localStorage.setItem("auriaRetroPrevia",JSON.stringify({tipo:r.tipo,nome:c.name,ini:r.ini,fim:r.fim,trafego:d.trafego||null,criativo:d.criativo||null,
            texto:f.texto!==undefined?f.texto:r.texto,fica:f.fica||r.fica||[],aprovada:!!r.aprovado_em}));
          window.open(plLink(c).replace(/#.*$/,"")+"?previa=retro","_blank")}
        else if(a==="aprova"){if(!confirm(`Aprovar a retrospectiva de ${c.name}? ${pode(r)?"Ela passa a aparecer no link do cliente.":"Ela só aparece quando a ficha estiver como "+(r.tipo==="encerramento"?"encerrada":"sem o serviço")+"."}`))return;
          grava({...campos(),aprovado_em:new Date().toISOString(),aprovado_por:glEmail()||null},"Retrospectiva aprovada.")}
        else if(a==="liga")grava({ligada:!r.ligada},r.ligada?"Página desligada: o cliente não vê mais a retrospectiva.":"Página religada.")})})};
  $("#rtGera",w).onclick=async()=>{const tp=$("#rtTipo",w).value,b=$("#rtGera",w);
    if(!confirm(`Tirar o retrato de "${RETRO_TIPO[tp]}" agora? Se já existir um, os números são refeitos e ele volta para "a conferir".`))return;
    b.disabled=true;const{error}=await store.sb.rpc("retro_gerar",{p_client:c.id,p_tipo:tp});b.disabled=false;
    if(error)return toast("Não deu para gerar: "+error.message);toast("Retrato tirado. Confira e aprove.");ler()};
  if(store.demo){$("#rtCx",w).innerHTML=`<p class="hint">No modo demonstração a retrospectiva não é salva. Veja o exemplo em p/#00000000-0000-4000-8000-000000000001.</p>`;return}
  ler()}

/* ---------- passo a passo de saída (offboarding): cliente em aviso prévio ou já encerrado ----------
   Cada passo fica marcado com quem fez e quando (cliente_offboarding.passos). O que dá para conferir sozinho
   (aviso, retrospectiva, encerrado, demandas do tráfego) marca sozinho; "Mover para Inativos" chama o script do Drive. */
async function plSaida(c){
  const w=modal(`<h2>Passo a passo de saída</h2><p class="hint" style="margin-top:-6px">${esc(c.name)}${c.end_date?` · atende até ${brDate(c.end_date)}`:""}. Cada passo fica marcado com quem fez e quando.</p>
    <div id="sdCx"><p class="hint">Carregando…</p></div><div class="foot"><span class="spacer"></span><button class="btn ghost" id="sdX">Fechar</button></div>`);
  $("#sdX",w).onclick=()=>w.remove();
  if(store.demo){$("#sdCx",w).innerHTML=`<p class="hint">No modo demonstração o passo a passo não é salvo.</p>`;return}
  let P={},R={};
  const marca=async(k,extra)=>{if(extra===null)delete P[k];else P[k]={em:new Date().toISOString(),por:glEmail()||"",...(extra||{})};
    const{error}=await store.sb.from("cliente_offboarding").upsert({client_id:c.id,passos:P,atualizado_em:new Date().toISOString(),atualizado_por:glEmail()||null});
    if(error)toast("Não deu para salvar: "+error.message);pinta()};
  const move=async(para,b)=>{if(para==="ativos"&&!confirm(`Voltar a pasta de ${c.name} para 02 - CLIENTES ATIVOS?`))return;
    if(b){b.disabled=true;b.textContent="Movendo…"}
    try{const{data,error}=await store.sb.functions.invoke("esteira-drive",{body:{acao:"mover_cliente",client_id:c.id,para}});
      let m=data?.erro||data?.error;if(error&&!m){try{const j=await error.context.json();m=j.erro||j.error}catch(_){}m=m||error.message}
      if(m)throw new Error(m);
      toast(para==="inativos"?(data.ja?"A pasta já estava em Inativos.":"Pasta movida para 03 - CLIENTES INATIVOS."):"Pasta de volta em 02 - CLIENTES ATIVOS.");
      await marca("drive",para==="inativos"?{url:data.url||""}:null)
    }catch(e){toast("Não deu para mover: "+e.message);pinta()}};
  const passos=()=>{const enc=c.status==="encerrado",g=+R.gravacoes_depois||0,dt=+R.demandas_total||0,df=+R.demandas_feitas||0,l=[];
    l.push({k:"aviso",t:"Aviso prévio registrado",ok:c.status==="aviso"||enc,info:c.end_date?`Atende até ${brDate(c.end_date)}.`:"Sem data de saída na ficha."});
    l.push({k:"agenda",t:"Gravações depois da saída canceladas",ok:!!P.agenda,marcar:1,info:g?`A agenda ainda tem ${g} gravaç${g>1?"ões":"ão"} depois de ${brDate(c.end_date)}. Cancele na agenda e marque.`:"Nenhuma gravação na agenda depois da saída."});
    l.push({k:"clickup",t:"Tarefas e listas do ClickUp encerradas",ok:!!P.clickup,marcar:1,info:"Feche ou arquive o que é do cliente no ClickUp e marque."});
    l.push({k:"retro",t:"Retrospectiva conferida e aprovada",ok:!!R.retro_aprovada,info:R.retro_aprovada?"Aprovada: aparece no link quando o cliente estiver como Encerrado.":"Tire o retrato, escreva a mensagem e aprove.",btn:["Abrir retrospectiva",()=>plRetro(c)]});
    l.push({k:"msg",t:"Mensagem de despedida enviada",ok:!!P.msg,marcar:1,info:"Com o link da retrospectiva e um pedido de feedback. Quem envia é você, no grupo do cliente.",btn:["Escrever mensagem",()=>plSaidaMsg(c,()=>marca("msg"))]});
    l.push({k:"enc",t:"Cliente como Encerrado na AURIA",ok:enc,info:enc?"O link do cliente abre só a retrospectiva.":`No dia da saída${c.end_date?" ("+brDate(c.end_date)+")":""}. O link passa a abrir só a retrospectiva.`,
      btn:enc?null:["Encerrar agora",()=>{if(!confirm(`Encerrar ${c.name} agora? O link dele passa a abrir só a retrospectiva.`))return;mudarStatus(c,"encerrado",()=>{if(typeof renderClients==="function")renderClients();pinta()})}]});
    l.push({k:"drive",t:"Pasta no Drive movida para Inativos",ok:!!P.drive,marcar:!R.tem_pasta&&!P.drive,link:P.drive?.url,
      info:P.drive?"Está em 03 - CLIENTES INATIVOS.":R.tem_pasta?"Move de 02 - CLIENTES ATIVOS para 03 - CLIENTES INATIVOS. Nada é apagado; os links abertos continuam valendo.":"A pasta do cliente não está ligada na Esteira: mova à mão e marque.",
      btn:R.tem_pasta?(P.drive?["Voltar para Ativos",b=>move("ativos",b)]:["Mover para Inativos",b=>move("inativos",b)]):null});
    if(c.traffic)l.push({k:"trafego",t:"Demandas de offboarding do tráfego",ok:(dt>0&&df>=dt)||!!P.trafego,marcar:!dt,
      info:dt?`${df} de ${dt} feitas, em Tráfego › Demandas.`:"Nenhuma demanda criada: o robô cria sozinho para quem entra em aviso prévio daqui em diante. Para este cliente, combine com o gestor e marque."});
    return l};
  const pinta=()=>{const l=passos(),feitos=l.filter(x=>x.ok).length;
    $("#sdCx",w).innerHTML=`<p class="hint" style="margin:0 0 8px"><b>${feitos} de ${l.length}</b> passos feitos.</p>`+l.map((x,i)=>{const p=P[x.k];
      return`<div style="display:flex;gap:10px;padding:10px 0;border-top:1px solid var(--line,#333)"><span style="font-size:18px;line-height:1.2">${x.ok?"✅":"⬜"}</span><div style="flex:1;min-width:0">
        <b>${i+1}. ${esc(x.t)}</b><div class="hint">${esc(x.info)}${x.link?` <a href="${esc(x.link)}" target="_blank" rel="noopener">Abrir a pasta</a>`:""}</div>
        ${p?`<div class="hint">Marcado em ${new Date(p.em).toLocaleDateString("pt-BR")}${p.por?" por "+esc(p.por.split("@")[0]):""}</div>`:""}
        <div class="rowbtns" style="margin-top:6px">${x.btn?`<button class="btn ghost small" data-b="${x.k}">${esc(x.btn[0])}</button>`:""}${x.marcar||(p&&x.k!=="drive")?`<button class="btn ghost small" data-m="${x.k}">${p?"Desmarcar":"Marcar feito"}</button>`:""}</div></div></div>`}).join("");
    l.forEach(x=>{const b=$(`[data-b="${x.k}"]`,w);if(b)b.onclick=()=>x.btn[1](b);const m=$(`[data-m="${x.k}"]`,w);if(m)m.onclick=()=>marca(x.k,P[x.k]?null:undefined)})};
  const[a,b]=await Promise.all([store.sb.from("cliente_offboarding").select("passos").eq("client_id",c.id).maybeSingle(),store.sb.rpc("offboarding_resumo",{p_client:c.id})]);
  if(b.error){$("#sdCx",w).innerHTML=`<p class="hint">Não deu para ler: ${esc(b.error.message)}</p>`;return}
  P=a.data?.passos||{};R=b.data||{};pinta()}
async function plSaidaMsg(c,usou){
  const{data:cs}=await store.sb.from("cs_clientes").select("contato_nome,contato_tel").eq("client_id",c.id).maybeSingle();
  const r=String(cs?.contato_nome||"").trim().split(/\s+/)[0];
  plMsgModal({titulo:"Mensagem de despedida",sub:`${c.name} · o link mostra a retrospectiva depois que ela for aprovada e o cliente estiver como Encerrado.`,tel:cs?.contato_tel,usou,
    ph:"Ex.: Foi muito bom acompanhar a abertura da loja nova com vocês.",
    monta:obs=>`Olá${r?", "+r:""}! Chegamos ao fim da nossa parceria com a ${c.name}. Muito obrigado pela confiança! 🙏${obs.trim()?"\n\n"+obs.trim():""}

Preparamos uma retrospectiva com o que fizemos juntos e os resultados:
${plLink(c)}

Se puder, conta pra gente em poucas palavras como foi trabalhar com a 2L. Isso nos ajuda muito a melhorar.`})}
