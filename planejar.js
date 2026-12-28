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
// mesma regra da função link_slug do Supabase: "MIGUEL VEÍCULOS" → "miguel-veiculos"
const plSlug=n=>String(n||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
// copiar o link: só o link ou já com a mensagem pronta para o WhatsApp
function plCopiarLink(c,mes){
  const u=plLink(c),m=mes||S.month,nm=`${monthName(m)} de ${m.split("-")[0]}`;
  const msg=`Olá! O planejamento de ${nm} já está pronto. Segue o link (é sempre o mesmo, todo mês):
${u}

Se quiser alguma correção, é só tocar em "Pedir correções" lá dentro.`;
  const w=modal(`<h2>Link do cliente</h2><p class="hint" style="margin-top:-6px">${esc(c.name)} · abre sem login: mês atual e o próximo, com as gravações da agenda, o pacote e as artes que já subiram.</p>
    <div class="form"><label class="field"><span>Link</span><input class="in" id="lkU" readonly value="${esc(u)}"></label>
    <label class="field"><span>Mensagem para o WhatsApp</span><textarea class="in" id="lkM" rows="6">${esc(msg)}</textarea></label></div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="lkX">Fechar</button><button class="btn ghost" id="lkSo">Copiar só o link</button>
      <button class="btn ghost" id="lkWa">Abrir no WhatsApp</button><button class="btn primary" id="lkMsg">Copiar com a mensagem</button></div>`);
  const cp=async(t,ok)=>{if(await copyText(t)){toast(ok);w.remove()}else toast("Não deu para copiar sozinho: selecione e use Ctrl+C.")};
  $("#lkX",w).onclick=()=>w.remove();
  $("#lkSo",w).onclick=()=>cp(u,"Link copiado.");
  $("#lkMsg",w).onclick=()=>cp($("#lkM",w).value,"Mensagem com o link copiada. É só colar no grupo do cliente.");
  $("#lkWa",w).onclick=()=>window.open("https://wa.me/?text="+encodeURIComponent($("#lkM",w).value),"_blank","noopener");
  $("#lkU",w).onclick=e=>e.target.select();
}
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
  flushTimers();S.gera=null;S.view="client";S.clientId=id;S.draft=null;renderTop();window.scrollTo(0,0);
  const u=plLink(c);
  $("#main").innerHTML=`<button class="back" id="back">‹ Todos os clientes</button>
    <div class="ehead"><div class="grow"><h1>${esc(c.name)}</h1>
      <p class="sub">É a mesma tela que o cliente vê no link. As artes entram sozinhas conforme a tarefa anda no ClickUp (pronto, programado, postado), com a imagem do Drive dos comentários; as gravações vêm da Agenda.</p>
      <div class="pkgline">${typeof pkgChips==="function"?pkgChips(c):""}</div></div>
      <div><button class="btn ghost" id="plAba">Abrir em nova aba</button> <button class="btn primary" id="plLink">Copiar link</button>
        <div class="rowbtns" style="margin-top:8px;justify-content:flex-end"><button class="btn ghost small" id="plSem" style="display:none">📊 Enviar relatório semanal</button><button class="btn ghost small" id="plIdent" style="display:none">🎨 Enviar identidade</button></div></div></div>
    <iframe id="plVer" src="${esc(u)}" title="Planejamento de ${esc(c.name)}" style="display:block;width:100%;height:78vh;margin-top:14px;border:1px solid var(--line,#333);border-radius:14px;background:#0b0b0b"></iframe>`;
  $("#back").onclick=closeClient;
  $("#plLink").onclick=()=>plCopiarLink(c);
  $("#plAba").onclick=()=>window.open(u,"_blank","noopener");
  // relatório semanal: só para quem tem conta de anúncio ligada (cliente_semana vem vazio para quem não tem)
  plSemanaDados(c).then(s=>{const b=$("#plSem");if(!s||!b||S.clientId!==c.id)return;b.style.display="";b.onclick=()=>plEnviarSemana(c,s)}).catch(()=>{});
  // identidade: só quando a apresentação já está no ar para o cliente
  (store.demo?Promise.resolve({data:null}):store.sb.from("cliente_apresentacao").select("cliente_ve,html_hash").eq("client_id",c.id).maybeSingle())
    .then(({data})=>{const b=$("#plIdent");if(!b||!data?.html_hash||!data.cliente_ve||S.clientId!==c.id||typeof obApresMsg!=="function")return;b.style.display="";b.onclick=()=>obApresMsg(c)}).catch(()=>{});
}
/* ---------- mensagens prontas para o grupo do cliente ----------
   A pessoa escreve a observação ("fizemos X e Y"), confere e copia; quem envia é ela, no grupo. Nada sai sozinho.
   Número que não existe vira "dado não disponível" (nunca inventa). */
const plR=n=>"R$ "+Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const plN=n=>Number(n||0).toLocaleString("pt-BR",{maximumFractionDigits:0});
const plDm=iso=>String(iso).slice(8,10)+"/"+String(iso).slice(5,7);
async function plSemanaDados(c){
  if(store.demo){const d=new Date();d.setDate(d.getDate()-1);const f=d.toLocaleDateString("en-CA"),i=new Date(d);i.setDate(i.getDate()-6);
    return{ini:i.toLocaleDateString("en-CA"),fim:f,tem_dados:true,gasto:346,resultados:42,anterior:{tem_dados:true,gasto:309,resultados:42}}}
  if(!c.link_token)return null;
  const{data,error}=await store.sb.rpc("cliente_semana",{t:c.link_token});if(error)throw error;return data}
function plMsgSemana(c,s,obs){
  const nd="dado não disponível",a=s.anterior||{},tem=!!s.tem_dados;
  const cpl=tem&&+s.resultados>0?plR(s.gasto/s.resultados):nd;
  const vs=tem&&a.tem_dados&&+a.resultados>0?(p=>Math.round(p)===0?" (igual aos 7 dias antes)":` (${p>0?"+":""}${p.toFixed(0)}% vs os 7 dias antes)`)((s.resultados-a.resultados)/a.resultados*100):"";
  return`Olá! Segue o resumo da semana da ${c.name}, de ${plDm(s.ini)} a ${plDm(s.fim)}: 📊

• Leads: ${tem?plN(s.resultados)+vs:nd}
• Investido em anúncios: ${tem?plR(s.gasto):nd}
• Custo por lead: ${cpl}${obs.trim()?"\n\n"+obs.trim():""}

Os números dia a dia ficam sempre atualizados aqui:
${plLink(c)}/semana`}
// janela comum: observação em cima, mensagem pronta embaixo (pode editar), copiar ou abrir no WhatsApp
function plMsgModal({titulo,sub,ph,monta,tel,ver}){
  const w=modal(`<h2>${esc(titulo)}</h2><p class="hint" style="margin-top:-6px">${esc(sub)}</p>
    <div class="form"><label class="field"><span>Observação (opcional)</span><textarea class="in" id="pmO" rows="3" placeholder="${esc(ph)}"></textarea></label>
    <label class="field"><span>Mensagem para o grupo do cliente</span><textarea class="in" id="pmM" rows="11"></textarea></label></div>
    <div class="foot">${ver?`<button class="btn ghost" id="pmV">Ver como o cliente vê</button>`:""}<span class="spacer"></span><button class="btn ghost" id="pmX">Fechar</button><button class="btn ghost" id="pmWa">Abrir no WhatsApp</button><button class="btn primary" id="pmC">Copiar mensagem</button></div>`);
  const m=$("#pmM",w),o=$("#pmO",w);let mexeu=false;
  const pinta=()=>{if(!mexeu)m.value=monta(o.value)};pinta();
  o.oninput=pinta;m.oninput=()=>{mexeu=true};
  $("#pmX",w).onclick=()=>w.remove();
  $("#pmC",w).onclick=async()=>{if(await copyText(m.value)){toast("Mensagem copiada. É só colar no grupo do cliente.");w.remove()}else toast("Não deu para copiar sozinho: selecione e use Ctrl+C.")};
  $("#pmWa",w).onclick=()=>{let d=String(tel||"").replace(/\D/g,"");if(d&&d.length<=11)d="55"+d;window.open("https://wa.me/"+d+"?text="+encodeURIComponent(m.value),"_blank","noopener")};
  const v=$("#pmV",w);if(v)v.onclick=()=>{w.remove();ver()};
  return w}
function plEnviarSemana(c,s){
  plMsgModal({titulo:"Relatório semanal",sub:`${c.name} · ${plDm(s.ini)} a ${plDm(s.fim)} (últimos 7 dias até ontem). O link abre direto no relatório.`,
    ph:"Ex.: Nesta semana ajustamos o público e subimos 2 anúncios novos.",monta:obs=>plMsgSemana(c,s,obs),
    ver:()=>{const f=$("#plVer");if(!f)return;f.src=plLink(c)+"/semana";setTimeout(()=>{try{f.contentWindow.location.reload()}catch(_){}},60);f.scrollIntoView({behavior:"smooth"})}})}
// a sequência "Gerar planejamentos" saiu do fluxo
function plGerarModal(){toast("Os planejamentos agora se montam sozinhos no link do cliente.")}
