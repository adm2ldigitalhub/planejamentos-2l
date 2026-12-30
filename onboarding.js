/* =================== ONBOARDING: reunião, linha do tempo do tráfego e apresentação ===================
   Na ficha do cliente em iniciação, o quadro "Próximos passos" é um passo a passo só:
   - "Reunião de onboarding": abre a apresentação; "Já foi feita" pede a data, quem participou e as observações
     (o que foi combinado e atrasos do cliente ou de terceiros), que o CS mostra no histórico;
   - "Acessos": Meta, Google Meu Negócio, Google Ads, Analytics, landing page… cada um com check, observação e data
     (a mesma lista aparece na apresentação). O dia em que o último fica pronto vai em acessos_em: os prazos do tráfego
     contam daí para clientes novos;
   - "Tráfego pago": abre as tarefas do gestor, com prazo e situação (a demanda que o robô cria);
   - o passo "Briefing de atualização": preenchido na apresentação (com login, ela abre com &id=); ao gerar, vira PDF no Drive
     e tarefa na IMPLEMENTAÇÃO do ClickUp com o designer da roleta (atualizacao.html mostra para os designers).
   - o passo "Apresentação da atualização": o designer salva o HTML e o PDF no Drive do cliente e cola os links na tarefa;
     a função apresentacao copia o HTML (na hora, pelo aviso do ClickUp). A equipe vê em "pronto para aprovação",
     o cliente a partir de "aprovação cliente". "Puxar do ClickUp" na ficha confere na hora.
   Dados: tabela cliente_onboarding (reunião e acessos), cliente_atualizacao (briefing) e função onboarding_trafego(cliente). */

const OB={d:{},equipe:null};
const obPode=()=>typeof coord==="function"&&(coord()||can("trafego")||can("trafego_lider"));
async function obCarregar(c,forca){
  if(!forca&&OB.d[c.id])return OB.d[c.id];
  const[r,e]=await Promise.all([store.sb.rpc("onboarding_trafego",{p_client:c.id}),
    OB.equipe?Promise.resolve({data:OB.equipe}):store.sb.rpc("trafego_equipe")]);
  if(r.error)throw r.error;OB.equipe=(e&&e.data)||[];
  return OB.d[c.id]=r.data||{passos:[]};
}
const obNome=e=>{if(!e)return"";const p=(OB.equipe||[]).find(x=>x.email===e);return p?p.nome.split(" ")[0]:e.split("@")[0]};
const obQuando=t=>{if(!t)return"";const d=new Date(t);return d.toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"})+" às "+d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})};

/* link da apresentação de onboarding, montada pelo pacote do cliente */
function obLinkApresentacao(c,so){
  const q=new URLSearchParams({c:c.name||"",p:c.plan||"",v:c.videos_unl?"∞":String(+c.videos||0),a:c.arts_unl?"∞":String(+c.arts||0),
    t:c.traffic?"1":"0",s:c.social?"1":"0",seg:c.segmento||"",id:c.id});
  const d=OB.d[c.id],r=d?.reuniao;if(r?.gestor)q.set("g",obNome(r.gestor));if(r?.social)q.set("sm",obNome(r.social));
  if(so)q.set("so",so);   // "briefing": abre só as etapas do briefing
  return"onboarding.html?"+q.toString();
}

/* reuniões de todos os clientes (leve), para o passo aparecer certo também na lista de clientes e no Início */
OB.r=null;
OB.a=null;   // briefing de atualização de cada cliente (só a situação)
OB.p=null;   // apresentação da atualização (sem o HTML, que só vem ao abrir)
async function obReunioes(){if(OB.r||!obPode())return;
  const[{data,error},a,p]=await Promise.all([store.sb.from("cliente_onboarding").select("*"),
    store.sb.from("cliente_atualizacao").select("client_id,status,designer,gerado_em,clickup_url,drive_url,gDias:briefing->gDias,gTurno:briefing->gTurno,gFreq:briefing->gFreq"),
    obApresLer()]);
  if(!error)OB.r=Object.fromEntries((data||[]).map(x=>[x.client_id,x]));
  if(!a.error)OB.a=Object.fromEntries((a.data||[]).map(x=>[x.client_id,x]))}
async function obApresLer(){const{data,error}=await store.sb.from("cliente_apresentacao").select("client_id,task_status,cliente_ve,atualizado_em,pdf_drive,aviso,html_hash");
  if(!error)OB.p=Object.fromEntries((data||[]).map(x=>[x.client_id,x]))}
const obIniPcOrig=iniPc;
iniPc=async function(){const[r]=await Promise.all([obIniPcOrig.apply(this,arguments),obReunioes().catch(()=>{})]);return r};
const obReuniao=c=>OB.d[c.id]?.reuniao||OB.r?.[c.id]||null;

/* ---------- acessos: a mesma lista de onboarding.html (mudou aqui, mude lá) ---------- */
const OB_PART=["Camila","Eduardo","Leandro","Guilherme","Gabriel"];
const obAcLista=c=>{const cont=temConteudo(c),t=!!c.traffic;return[["meta","Meta","Página do Facebook, Instagram e portfólio empresarial"],["gmn","Google Meu Negócio",""],
  ...(t?[["gads","Google Ads",""],["ga4","Google Analytics",""],["lp","Landing page ou site",""],["pagamento","Forma de pagamento dos anúncios",""]]:[]),...(cont?[["tiktok","TikTok",""]]:[])]};
// reunião e acessos são marcados na ficha: essas tarefas do gestor não aparecem de novo embaixo
const OB_REPETE=/^(Reunião de onboarding|Acessos do Meta|Acessos para as postagens)$/;
const obTarefas=c=>(OB.d[c.id]?.passos||[]).filter(p=>!OB_REPETE.test(p.titulo));
const obFeita=p=>p.status==="feito"||p.status==="nao_se_aplica";
// cliente antigo que já tinha a demanda de acessos concluída conta o Meta como pronto
const obAc=(c,k)=>{const a=(obReuniao(c)?.acessos||{})[k];if(a)return a;
  return k==="meta"&&(OB.d[c.id]?.passos||[]).some(p=>/^Acessos (do Meta|para as postagens)$/.test(p.titulo)&&obFeita(p))?{ok:true}:{}};
const obAcOk=a=>!!(a.ok||a.nao);
// lê o que está salvo agora e troca só este acesso, para não desfazer o que outra pessoa marcou
// (um de cada vez: dois cliques seguidos não se atropelam)
let obFila=Promise.resolve();
const obAcSalvar=(c,k,patch)=>{const p=obFila.then(()=>obAcGrava(c,k,patch));obFila=p.catch(()=>{});return p};
async function obAcGrava(c,k,patch){
  const quem=typeof glEmail==="function"?glEmail():null,hoje=isoDe(new Date());
  const{data,error}=await store.sb.from("cliente_onboarding").select("acessos").eq("client_id",c.id).maybeSingle();if(error)throw error;
  const ac={...(data?.acessos||{})},a={...(ac[k]||obAc(c,k)),...patch,por:quem};
  if(obAcOk(a)){if(!a.em)a.em=hoje}else a.em=null;ac[k]=a;
  const l=obAcLista(c).map(([x])=>ac[x]||obAc(c,x)),fim=l.every(obAcOk)?l.map(x=>x.em||hoje).sort().pop():null;
  const row={client_id:c.id,acessos:ac,acessos_em:fim,atualizado_por:quem,atualizado_em:new Date().toISOString()};
  const r=await store.sb.from("cliente_onboarding").upsert(row,{onConflict:"client_id"});if(r.error)throw r.error;
  if(OB.r)OB.r[c.id]={...(OB.r[c.id]||{}),...row};await obCarregar(c,true)}

/* ---------- passo "Reunião de onboarding" ---------- */
const obPassosOrig=onbPassos;
onbPassos=function(c){const out=obPassosOrig(c);if(!obPode()||c.interno)return out;
  const r=obReuniao(c),quem=r?.participantes?.length?r.participantes.join(", "):r?[obNome(r.social),obNome(r.gestor)].filter(Boolean).join(" e "):"";
  out.splice(Math.min(out.length,1),0,{k:"reuniao",t:"Reunião de onboarding",ok:!!r?.reuniao_feita,
    info:r?.reuniao_feita?`Feita${r.reuniao_em?" em "+new Date(r.reuniao_em).toLocaleDateString("pt-BR"):""}${quem?" · "+quem:""}`:"",
    obs:r?.reuniao_feita&&r.participantes?r.obs||"":"",dica:"Antes da reunião, peça ao cliente: computador, AnyDesk instalado e os logins do Facebook e do Google à mão. No fim, os acessos são colhidos só com o gestor de tráfego.",
    acao:"Abrir apresentação",acao2:"Já foi feita",extra:[["lembrete","Copiar lembrete"]],depois:[["reuniao","Editar"],["desfazer","Desfazer"]]});
  // valores não aparecem no onboarding: só se estão preenchidos
  const vl=out.find(x=>x.k==="valores");if(vl?.ok)vl.info="ok";
  // quem cria o grupo do cliente pega aqui a mensagem de boas-vindas, que leva o link do formulário
  const em=out.find(x=>x.k==="empresa");if(em&&/^Aguardando/.test(em.info||"")){em.info="Aguardando o formulário do cliente";if(em.acao==="Preencher")em.acao="";em.acao2="Boas-vindas"}
  if(temConteudo(c)){const a=OB.a?.[c.id],ok=a?.status==="gerado";
    const fim=ok&&a.gerado_em?new Date(new Date(a.gerado_em).getTime()+10*864e5).toLocaleDateString("pt-BR"):"";
    out.splice(Math.min(out.length,2),0,{k:"atualiz",t:"Briefing de atualização",ok,
      info:ok?`Gerado${a.designer?" · designer "+a.designer:""}${fim?" · entrega até "+fim:""}`:a?"Começado, falta gerar":"",
      dica:"Preenchido com o cliente na reunião. Ao gerar, vira PDF no Drive e tarefa para o designer no ClickUp.",acao:"Gerar briefing",depois:a?.drive_url?[["briefing","Ver PDF"],["respostas","Respostas"]]:[["respostas","Ver briefing"]]});
    const p=OB.p?.[c.id],tem=!!p?.html_hash,dt=p?.atualizado_em?new Date(p.atualizado_em).toLocaleDateString("pt-BR"):"";
    out.splice(Math.min(out.length,3),0,{k:"apres",t:"Apresentação da atualização",ok:tem&&p.cliente_ve,
      info:tem?(p.cliente_ve?`No ar para o cliente · versão de ${dt}`:`Só a equipe vê (${p.task_status||"em revisão"}) · versão de ${dt}`)
        :p?.aviso||"",dica:"Entra sozinha quando a tarefa chega em \"pronto para aprovação\" com o link do HTML no ClickUp. A mensagem para o cliente fica em Ver área do cliente.",
      acao:tem?"Ver apresentação":"Puxar do ClickUp",depois:[["apres","Ver apresentação"]]})}
  // acessos e tarefas do tráfego: só em quem está em iniciação (cliente ativo não volta a ter pendência por isso)
  if(stOf(c)==="onboarding"){const l=obAcLista(c),n=l.filter(([k])=>obAcOk(obAc(c,k))).length,i=out.findIndex(x=>x.k==="apres"),novos=[];
    if(c.traffic||temConteudo(c))novos.push({k:"acessos",t:"Acessos",ok:n===l.length,info:`${n} de ${l.length}`,abre:1,acao:""});
    const ts=obTarefas(c);if(ts.length)novos.push({k:"trafego",t:c.traffic?"Tráfego pago":"Tarefas do gestor",ok:ts.every(obFeita),info:`${ts.filter(obFeita).length} de ${ts.length}`,abre:1,acao:""});
    out.splice(i<0?Math.min(out.length,2):i,0,...novos)}
  return out};
document.addEventListener("click",e=>{const b=e.target.closest?.('[data-onb="apres"]');if(!b)return;
  const c=S.clients.find(x=>x.id===S.fichaId);if(!c)return;
  if(!OB.p?.[c.id]?.html_hash)obApresPuxar(c,b);else obApresVer(c)});
// botões de um passo já feito: desfazer a reunião, ver o briefing, ver a apresentação
document.addEventListener("click",e=>{const b=e.target.closest?.("[data-obd]");if(!b)return;
  const c=S.clients.find(x=>x.id===S.fichaId);if(!c)return;const k=b.dataset.obd;
  if(k==="desfazer")obDesfazer(c,b);else if(k==="reuniao")obModal(c);else if(k==="lembrete")obLembrete(c);
  else if(k==="briefing")window.open(OB.a[c.id].drive_url,"_blank","noopener");else if(k==="respostas")window.open("atualizacao.html?c="+encodeURIComponent(c.id),"_blank","noopener");else if(k==="apres")obApresVer(c)});
document.addEventListener("click",e=>{if(!e.target.closest?.('[data-onb2="empresa"]'))return;
  const c=S.clients.find(x=>x.id===S.fichaId);if(c&&typeof boasVindasModal==="function")boasVindasModal(c)});
// mensagem para o cliente antes da reunião (quem manda é a pessoa, no grupo)
async function obLembrete(c){const t=`Olá! Para a nossa reunião de onboarding correr bem, deixem à mão, por favor:\n\n• um computador\n• o AnyDesk instalado (é grátis: https://anydesk.com/pt)\n• o login e a senha do Facebook e do Google da empresa\n\nNo final, o nosso gestor de tráfego usa isso com vocês para liberar os acessos. Não precisa mandar senha por aqui.`;
  if(await copyText(t))toast("Lembrete copiado. É só colar no grupo do cliente.");else msgModal(t)}
// marcou como feita sem querer: volta a pendente e guarda o resto (data, gestor, observações)
async function obDesfazer(c,b){if(b)b.disabled=true;
  const quem=typeof glEmail==="function"?glEmail():null;
  const{error}=await store.sb.from("cliente_onboarding").update({reuniao_feita:false,atualizado_por:quem,atualizado_em:new Date().toISOString()}).eq("client_id",c.id);
  if(error){if(b)b.disabled=false;toast("Não foi possível desfazer: "+error.message,7000);return}
  if(OB.r?.[c.id])OB.r[c.id]={...OB.r[c.id],reuniao_feita:false};await obCarregar(c,true);toast("Reunião voltou para pendente.");if(S.fichaId===c.id)fichaOnb(c)}
// mensagem para o grupo do cliente quando a apresentação entra no ar (aprovação cliente)
async function obApresMsg(c){
  const{data:cs}=await store.sb.from("cs_clientes").select("contato_nome,contato_tel").eq("client_id",c.id).maybeSingle();
  // link direto: a área do cliente já abre com o aviso "Sua nova identidade ficou pronta" e o botão para ver
  const r=String(cs?.contato_nome||"").trim().split(/\s+/)[0],u=plLink(c)+"/identidade";
  // mesma janela do relatório semanal (planejar.js): observação + mensagem pronta
  if(typeof plMsgModal==="function"){plMsgModal({titulo:"Enviar identidade",sub:`${c.name} · o link abre direto na apresentação da nova identidade.`,
    ph:"Ex.: Seguimos as cores da fachada e criamos uma versão do logo para as redes.",tel:cs?.contato_tel,
    monta:obs=>`Olá${r?", "+r:""}! A nova identidade da ${c.name} ficou pronta. 🎨${obs.trim()?"\n\n"+obs.trim():""}\n\nÉ só abrir este link para ver a apresentação:\n${u}\n\nNo fim, vocês podem tocar em "Aprovar" ou "Pedir ajuste".`});return}
  const msg=`Olá${r?", "+r:""}! A nova identidade da ${c.name} ficou pronta. 🎨\n\nÉ só abrir este link para ver a apresentação:\n${u}\n\nNo fim, vocês podem tocar em "Aprovar" ou "Pedir ajuste".`;
  const w=modal(`<h2>Mensagem da apresentação</h2><p class="hint" style="margin-top:-6px">${esc(c.name)} · a apresentação já aparece na área do cliente.</p>
    <div class="form"><label class="field"><span>Mensagem para o grupo do cliente</span><textarea class="in" id="amM" rows="8">${esc(msg)}</textarea></label></div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="amX">Fechar</button>${cs?.contato_tel?`<button class="btn ghost" id="amWa">Abrir no WhatsApp</button>`:""}<button class="btn primary" id="amC">Copiar mensagem</button></div>`);
  $("#amX",w).onclick=()=>w.remove();
  $("#amC",w).onclick=async()=>{if(await copyText($("#amM",w).value)){toast("Mensagem copiada. É só colar no grupo do cliente.");w.remove()}else toast("Não deu para copiar sozinho: selecione e use Ctrl+C.")};
  const wa=$("#amWa",w);if(wa)wa.onclick=()=>{let d=String(cs.contato_tel).replace(/\D/g,"");if(d.length<=11)d="55"+d;window.open("https://wa.me/"+d+"?text="+encodeURIComponent($("#amM",w).value),"_blank","noopener")}}
// confere a tarefa no ClickUp agora (sem esperar o aviso ou o robô)
async function obApresPuxar(c,b){if(b)b.disabled=true;
  try{const{data,error}=await store.sb.functions.invoke("apresentacao",{body:{acao:"atualizar",client_id:c.id}});
    let m=data?.erro;if(error&&!m){try{m=(await error.context.json()).erro}catch(_){}m=m||error.message}
    if(m)throw new Error(m);
    toast(data.aviso?data.aviso:data.apresentacao==="nova versão"?`${c.name}: apresentação nova puxada do ClickUp.`:`${c.name}: apresentação conferida, sem mudança.`);
    await obApresLer();if(S.fichaId===c.id)fichaOnb(c);
  }catch(e){toast("Não deu para puxar: "+e.message)}finally{if(b)b.disabled=false}}
// abre a apresentação numa janela, isolada do sistema (sandbox sem acesso ao login)
async function obApresVer(c){
  const{data,error}=await store.sb.from("cliente_apresentacao").select("html,pdf_drive,task_status,cliente_ve").eq("client_id",c.id).maybeSingle();
  if(error||!data?.html){toast("A apresentação ainda não chegou.");return}
  apresAbrir(data.html,{titulo:c.name,pdf:data.pdf_drive?`https://drive.google.com/file/d/${data.pdf_drive}/view`:"",
    sub:data.cliente_ve?"No ar para o cliente":"Só a equipe vê ("+(data.task_status||"em revisão")+")"})}
function apresAbrir(html,o){document.querySelector(".ap-jan")?.remove();
  const j=document.createElement("div");j.className="ap-jan";
  j.innerHTML=`<header><b>${esc(o.titulo||"Apresentação")}</b><small>${esc(o.sub||"")}</small><span style="flex:1"></span>
    ${o.pdf?`<a class="btn ghost small" href="${esc(o.pdf)}" target="_blank" rel="noopener">PDF no Drive</a>`:""}<button class="btn small" data-apx>Fechar</button></header>
    <iframe sandbox="allow-scripts allow-popups" allow="clipboard-write; fullscreen" referrerpolicy="no-referrer" title="Apresentação"></iframe>`;
  if(!document.getElementById("ap-style")){const st=document.createElement("style");st.id="ap-style";st.textContent=`
    .ap-jan{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.88);display:flex;flex-direction:column;animation:apIn .18s ease}
    .ap-jan header{display:flex;align-items:center;gap:10px;padding:10px 14px;color:#fff}.ap-jan header small{opacity:.65}
    .ap-jan iframe{flex:1;border:0;width:100%;background:#000}
    @keyframes apIn{from{opacity:0}to{opacity:1}}`;document.head.appendChild(st)}
  document.body.appendChild(j);j.querySelector("iframe").srcdoc=html;
  const fecha=()=>{j.remove();document.removeEventListener("keydown",k)},k=e=>{if(e.key==="Escape")fecha()};
  j.querySelector("[data-apx]").onclick=fecha;document.addEventListener("keydown",k)}
document.addEventListener("click",e=>{const b=e.target.closest?.('[data-onb="atualiz"]');if(!b)return;
  const c=S.clients.find(x=>x.id===S.fichaId);if(!c)return;
  window.open(obLinkApresentacao(c,"briefing"),"_blank","noopener")});
document.addEventListener("click",e=>{const b=e.target.closest?.('[data-onb="reuniao"]');if(!b)return;
  const c=S.clients.find(x=>x.id===S.fichaId);if(c)window.open(obLinkApresentacao(c),"_blank","noopener")});
document.addEventListener("click",e=>{if(!e.target.closest?.('[data-onb2="reuniao"]'))return;
  const c=S.clients.find(x=>x.id===S.fichaId);if(c)obModal(c)});

/* "Já foi feita": data, quem participou e observações (aparecem no histórico do CS) */
function obModal(c){
  const r=obReuniao(c)||{},hoje=isoDe(new Date()),dia=r.reuniao_em?isoDe(new Date(r.reuniao_em)):hoje,part=r.participantes||[];
  const w=modal(`<h2>Reunião de onboarding</h2><p class="sub" style="margin:-8px 0 14px">${esc(c.name)}</p>
    <label class="field" style="max-width:220px"><span>Data</span><input class="in" type="date" id="obD" max="${hoje}" value="${esc(dia>hoje?hoje:dia)}"></label>
    <div class="field" style="margin-top:12px"><span>Quem participou</span><div class="chks">${OB_PART.map(n=>`<label class="chk"><input type="checkbox" data-part="${n}" ${part.includes(n)?"checked":""}><span>${n}</span></label>`).join("")}</div></div>
    <label class="field" style="margin-top:12px"><span>Observações</span><textarea class="in" rows="4" id="obO" placeholder="O que foi combinado; atraso do cliente ou de terceiros, com o motivo">${esc(r.participantes?r.obs||"":"")}</textarea></label>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="obX">Cancelar</button><button class="btn primary" id="obOk">Salvar</button></div>`);
  $("#obX",w).onclick=()=>w.remove();
  $("#obOk",w).onclick=async()=>{
    const d=$("#obD",w).value,ps=[...w.querySelectorAll("[data-part]:checked")].map(x=>x.dataset.part);
    if(!d){toast("Coloque a data da reunião.");return}if(!ps.length){toast("Marque quem participou.");return}
    const quem=typeof glEmail==="function"?glEmail():null,b=$("#obOk",w);b.disabled=true;
    const row={client_id:c.id,reuniao_feita:true,reuniao_em:new Date(d+"T12:00").toISOString(),participantes:ps,obs:$("#obO",w).value.trim()||null,
      atualizado_por:quem,atualizado_em:new Date().toISOString()};
    const{error}=await store.sb.from("cliente_onboarding").upsert(row,{onConflict:"client_id"});
    if(error){b.disabled=false;toast("Não foi possível salvar: "+error.message,7000);return}
    w.remove();toast("Reunião salva.");if(OB.r)OB.r[c.id]={...(OB.r[c.id]||{}),...row};await obCarregar(c,true);if(S.fichaId===c.id)fichaOnb(c)};
}

/* ---------- dentro do passo: tarefas do tráfego e acessos ---------- */
const OBST={feito:["ok","Feito"],nao_se_aplica:["ok","Não se aplica"],fazendo:["and","Fazendo"],com_cliente:["cli","Com o cliente"],a_fazer:["fila","A fazer"]};
function obLinha(c,d){
  const ps=obTarefas(c),hoje=isoDe(new Date()),quem=d.gestor?obNome(d.gestor):"";
  const sem=d.espera_acessos?"Os prazos começam no dia em que os acessos ficarem prontos.":!d.inicio?"Defina a data de início do cliente para os prazos aparecerem.":"";
  return`${sem||quem?`<p class="hint" style="margin:0 0 4px">${esc([quem?"Gestor: "+quem:"",sem].filter(Boolean).join(" · "))}</p>`:""}
    <ol class="ob-passos">${ps.map(p=>{
      const st=OBST[p.status]||null,feito=st&&st[0]==="ok",atras=!feito&&p.prazo&&p.prazo<hoje;
      const info=!p.status&&d.espera_acessos?"Esperando os acessos":[p.prazo?`até ${brDate(p.prazo)}`:"",st?st[1]+(p.total&&!feito?` · ${p.feitos||0} de ${p.total}`:""):p.aparece&&p.aparece>hoje?`aparece em ${brDate(p.aparece)}`:""].filter(Boolean).join(" · ");
      return`<li class="${feito?"ok":atras?"atras":st?"and":""}"><i>${feito?"✓":""}</i><div><b>${esc(p.titulo)}</b><small>${esc(info)}${atras?" · atrasado":""}</small></div></li>`}).join("")}</ol>`;
}
function obAcHtml(c){return`<div class="ob-ac">${obAcLista(c).map(([k,t,s])=>{const a=obAc(c,k);
  return`<div class="ob-ac-l${obAcOk(a)?" ok":""}" data-ac="${k}"><label class="chk"><input type="checkbox" data-acf="ok" ${a.ok?"checked":""}><span>${esc(t)}${s?ajuda(s):""}</span></label>
    <input class="in" data-acf="obs" value="${esc(a.obs||"")}" placeholder="Observação" aria-label="Observação de ${esc(t)}">
    <span class="ob-dt">${obAcOk(a)?`<input class="in" type="date" data-acf="em" value="${esc(a.em||"")}" aria-label="Data de ${esc(t)}">`:""}</span>
    <label class="chk ob-nao"><input type="checkbox" data-acf="nao" ${a.nao?"checked":""}><span>Não tem</span></label></div>`}).join("")}</div>`}
function obAcLiga(c,cx){cx.querySelectorAll("[data-acf]").forEach(i=>i.onchange=async()=>{const f=i.dataset.acf,k=i.closest("[data-ac]").dataset.ac;
  if(f==="em"&&!i.value)return;
  const patch=f==="obs"?{obs:i.value.trim()}:f==="em"?{em:i.value}:f==="ok"?{ok:i.checked,...(i.checked?{nao:false}:{})}:{nao:i.checked,...(i.checked?{ok:false}:{})};
  try{await obAcSalvar(c,k,patch);if(f!=="obs"&&S.fichaId===c.id)fichaOnb(c);else toast("Observação salva.")}catch(e){toast("Não foi possível salvar: "+(e.message||e),7000);if(i.type==="checkbox")i.checked=!i.checked}})}
const obFichaOnbOrig=fichaOnb;
fichaOnb=async function(c){
  if(obPode()&&!c.interno)try{await obCarregar(c)}catch(e){console.warn("onboarding:",e)}
  await obFichaOnbOrig.apply(this,arguments);
  const bx=$("#onbBox");
  // explicação no "?" e botões dos passos já feitos (os botões soltos de baixo saíram: cada coisa fica no seu passo)
  if(bx&&!bx.hidden&&S.fichaId===c.id&&!c.interno){const lis=bx.querySelectorAll(".onbsteps>li");
    onbPassos(c).forEach((x,i)=>{const li=lis[i];if(!li||li.dataset.ob)return;li.dataset.ob="1";
      const sm=li.querySelector(".tx small");if(sm&&!sm.textContent.trim())sm.remove();else sm?.classList.remove("valor");
      if(x.dica)li.querySelector(".tx b")?.insertAdjacentHTML("beforeend",ajuda(x.dica));
      if(x.obs)li.querySelector(".tx").insertAdjacentHTML("beforeend",`<p class="ob-obs">${esc(x.obs)}</p>`);
      const bt=(l,cl="")=>l.map(([k,t])=>`<button class="btn ghost small" data-obd="${k}">${t}</button>`).join("");
      if(x.ok&&x.depois)li.insertAdjacentHTML("beforeend",`<span class="onbbts">${bt(x.depois)}</span>`);
      if(!x.ok&&x.extra)li.querySelector(".onbbts")?.insertAdjacentHTML("afterbegin",bt(x.extra));
      if(x.abre)obAbre(c,x,li)})}
};
// passo que abre com a seta: os acessos ou as tarefas do tráfego aparecem embaixo dele
function obAbre(c,x,li){obEstilo();
  const ab=(OB.aberto=OB.aberto||{})[c.id]=OB.aberto[c.id]||new Set(),cx=document.createElement("li");
  cx.className="ob-dentro";cx.innerHTML=x.k==="acessos"?obAcHtml(c):obLinha(c,OB.d[c.id]||{});li.after(cx);if(x.k==="acessos")obAcLiga(c,cx);
  li.classList.add("ob-abre");li.insertAdjacentHTML("beforeend",`<button type="button" class="ob-seta" aria-label="Abrir ${esc(x.t)}">›</button>`);
  const seta=li.querySelector(".ob-seta"),pinta=()=>{const on=ab.has(x.k);cx.hidden=!on;li.classList.toggle("on",on);seta.setAttribute("aria-expanded",on)};
  li.onclick=()=>{ab.has(x.k)?ab.delete(x.k):ab.add(x.k);pinta()};pinta()}
function obEstilo(){if($("#ob-style"))return;const st=document.createElement("style");st.id="ob-style";st.textContent=`
  .ob-abre{cursor:pointer}.ob-seta{border:0;background:none;color:var(--muted);font-size:22px;line-height:1;width:34px;height:34px;cursor:pointer;transition:transform .2s}.ob-abre.on .ob-seta{transform:rotate(90deg)}
  .onbsteps li.ob-dentro{display:block;padding:4px 6px 14px 40px}.onbsteps li.ob-dentro[hidden]{display:none}
  .ob-obs{margin:4px 0 0;font-size:13px;color:var(--muted);white-space:pre-line}
  .ob-ac{display:grid;gap:8px}.ob-ac-l{display:grid;grid-template-columns:minmax(150px,1.1fr) 1.6fr 150px auto;gap:10px;align-items:center}
  .ob-ac-l .in{min-height:38px;padding:7px 11px;font-size:14px}
  .onbsteps{grid-template-columns:minmax(0,1fr)}
  @media(max-width:760px){.onbsteps li.ob-dentro{padding-left:6px}.onbsteps>li:not(.ob-dentro){flex-wrap:wrap}.onbsteps>li>.tx{flex:1 1 0;min-width:0}.onbsteps>li>.onbbts{flex:1 0 100%;justify-content:flex-start;padding-left:34px;box-sizing:border-box}.ob-ac-l{grid-template-columns:1fr auto;padding-bottom:10px;border-bottom:1px solid var(--line)}.ob-ac-l [data-acf="obs"]{grid-column:1/-1;order:3}.ob-dt{grid-column:1/-1;order:4}.ob-dt:empty{display:none}.ob-ac-l .chk{min-width:0}.ob-ac-l .chk input{flex:none}}
  .onbbts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
  .ob-passos{list-style:none;margin:0;padding:0 0 0 4px;position:relative}
  .onbsteps .ob-passos li{display:flex;gap:12px;align-items:flex-start;padding:6px 0;position:relative;font-size:13.5px;background:none}
  .ob-passos li:not(:last-child)::before{content:"";position:absolute;left:9px;top:26px;bottom:-6px;width:2px;background:var(--line)}
  .ob-passos li i{flex:none;width:20px;height:20px;border-radius:50%;border:2px solid var(--line);background:var(--surface);display:grid;place-items:center;font-style:normal;font-size:11px;z-index:1}
  .ob-passos li small{display:block;color:var(--muted);font-size:12px}
  .ob-passos li.ok i{background:#2e9e5b;border-color:#2e9e5b;color:#fff}.ob-passos li.ok b{opacity:.6;font-weight:500}
  .ob-passos li.ok:not(:last-child)::before{background:#2e9e5b}
  .ob-passos li.and i{border-color:var(--accent)}
  .ob-passos li.atras i{border-color:#d93025}.ob-passos li.atras small{color:#d93025}`;document.head.appendChild(st)}

/* volta para a AURIA depois de gerar o briefing na apresentação: relê a situação */
addEventListener("focus",()=>{if(!OB.r||!obPode())return;OB.r=null;
  obReunioes().then(()=>{const c=S.clients.find(x=>x.id===S.fichaId);if(c&&S.view==="ficha"&&typeof fichaOnb==="function")fichaOnb(c)}).catch(()=>{})});

/* ---------- cliente mudou de endereço ----------
   Trocou o endereço na ficha: ao concluir (ou ao sair dela), pergunta se foi mudança ou só correção. Se mudou, cria as tarefas
   (foto da fachada, Google, artes e área do cliente) em trafego_demandas e, até a foto nova ficar pronta, a ficha avisa para não usar a antiga. */
const OB_END=["endereço","cidade","estado","CEP"],obEndDe=p=>Object.fromEntries(OB_END.map(k=>[k,String(p?.[k]||"").trim()]));
const obEndChave=e=>[e["endereço"],e.cidade,e.estado].map(x=>semAc(x).toLowerCase().replace(/[^a-z0-9]+/g," ").trim()).join("|");
const obEndTxt=e=>[e["endereço"],[e.cidade,e.estado].filter(Boolean).join("/"),e.CEP].filter(Boolean).join(" · ");
OB.end={};
const obSavePrivOrig=savePriv;
savePriv=function(cid,k,v){if(OB_END.includes(k)&&!OB.end[cid])OB.end[cid]=obEndDe(S.priv[cid]);return obSavePrivOrig(cid,k,v)};
document.addEventListener("click",e=>{
  const sai=e.target.closest?.("#back"),fim=e.target.closest?.("#privSec .lockbtn");if(!sai&&!(fim&&fim.textContent==="Concluir"))return;
  const id=S.fichaId,de=OB.end[id],c=S.clients.find(x=>x.id===id);if(!de||!c)return;
  delete OB.end[id];const para=obEndDe(S.priv[id]);
  if(!de["endereço"]||!para["endereço"]||obEndChave(de)===obEndChave(para)||!live(c)||!coord())return;
  setTimeout(()=>obEndModal(c,de,para),0)},true);
function obEndModal(c,de,para){
  const w=modal(`<h2>${esc(c.name)} mudou de endereço?</h2>
    <p class="sub" style="margin:-8px 0 14px">De: ${esc(obEndTxt(de))}<br>Para: <b>${esc(obEndTxt(para))}</b></p>
    <p>Se mudou, a AURIA cria as tarefas para a equipe: foto da fachada nova, Google e anúncios, artes e área do cliente.</p>
    <p class="hint" style="margin-top:8px">A foto da fachada antiga não pode mais ser usada.</p>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="oeX">Só corrigi</button><button class="btn primary" id="oeOk">Mudou, criar tarefas</button></div>`);
  $("#oeX",w).onclick=()=>w.remove();
  $("#oeOk",w).onclick=async()=>{const b=$("#oeOk",w);b.disabled=true;
    try{const falhou=await obEndCriar(c,de,para);w.remove();toast(falhou.length?`Não consegui criar: ${falhou.join(", ")}. Crie em Demandas ou peça ao administrador.`:"Tarefas criadas em Demandas.",falhou.length?9000:4000);obEndAviso(c)}
    catch(e){b.disabled=false;toast("Não foi possível criar as tarefas: "+(e.message||e),7000)}};
}
async function obEndCriar(c,de,para){
  const hoje=new Date(),dia=n=>isoDe(new Date(hoje.getFullYear(),hoje.getMonth(),hoje.getDate()+n)),quem=typeof glEmail==="function"?glEmail():null;
  const{data:t}=await store.sb.from("trafego_cliente").select("gestor").eq("client_id",c.id).maybeSingle();
  const desc=`Endereço novo: ${obEndTxt(para)}\nEndereço antigo: ${obEndTxt(de)}\n\nNão use a foto da fachada antiga.`;
  const l=[["audiovisual","Foto da fachada nova","Outros",7,["Combinar o dia com o cliente","Fotografar a fachada nova","Guardar no Drive do cliente e separar a foto antiga"],null],
    ["trafego","Endereço novo no Google e nos anúncios","Google Meu Negócio",3,["Endereço e mapa no Google Meu Negócio","Trocar a foto da fachada no Google","Endereço e região nos anúncios e na landing page"],t?.gestor||null],
    ["social","Endereço novo nas artes e nos perfis","Outros",3,["Artes e templates com o endereço novo","Bio do Instagram e página do Facebook","Área do cliente","Avisar os seguidores da mudança"],null]];
  const r=await Promise.all(l.map(async([equipe,titulo,categoria,prazo,passos,responsavel])=>{
    // cada coordenador só cria tarefa na própria equipe (e no tráfego): sem permissão, vira um pedido na equipe que ele pode
    const NOME={audiovisual:"ao audiovisual",trafego:"ao tráfego",social:"à social media"};let error;
    for(const eq of[equipe,"social","trafego"].filter((x,i,a)=>a.indexOf(x)===i)){
      ({error}=await store.sb.from("trafego_demandas").insert({titulo:`${eq===equipe?"":`Pedir ${NOME[equipe]}: `}${titulo} · ${c.name}`,descricao:desc,client_id:c.id,equipe:eq,categoria,prioridade:"alta",status:"a_fazer",prazo:dia(prazo),aparece_em:dia(0),
      chave:`endereco:${c.id}:${dia(0)}:${equipe}`,passos:passos.map(texto=>({texto,feito:false})),responsavel,criado_por:quem}));
      if(error?.code!=="42501")break}
    if(error)console.warn("endereço:",equipe,error);return error&&error.code!=="23505"?titulo.toLowerCase():""}));
  return r.filter(Boolean)}
// enquanto a foto nova não fica pronta, a ficha avisa
async function obEndAviso(c){try{
  const{data}=await store.sb.from("trafego_demandas").select("id,status,chave").eq("client_id",c.id).like("chave","endereco:%:audiovisual").in("status",["a_fazer","fazendo","com_cliente"]).limit(1);
  const h=$("#main .ehead");if(!h||S.view!=="ficha"||S.fichaId!==c.id)return;$("#obEnd")?.remove();
  if(data?.length)h.insertAdjacentHTML("afterend",`<div class="banner" id="obEnd">Mudou de endereço: não use a foto da fachada antiga.</div>`)}catch(e){console.warn("endereço:",e)}}
const obRenderFichaOrig=renderFicha;
renderFicha=function(){const r=obRenderFichaOrig.apply(this,arguments);const c=S.clients.find(x=>x.id===S.fichaId);if(c&&store.sb&&!c.interno&&S.view==="ficha")obEndAviso(c);return r};

/* ---------- modelos de arte prontos para a virada do mês ----------
   Do dia 25 em diante desenha as artes do mês seguinte (a galeria troca sozinha à meia-noite); antes disso, só confere se as do mês existem.
   Roda uma vez por mês em cada navegador, escondido, 40 s depois de abrir a AURIA e só no computador de quem tem a Esteira. */
setTimeout(()=>{try{
  if(!store.sb||!obPode()||!can("esteira")||innerWidth<900)return;
  const h=new Date(),d=new Date(h.getFullYear(),h.getMonth()+(h.getDate()>=25?1:0),1),mes=d.getFullYear()+"-"+pad(d.getMonth()+1),k="modelos:"+mes;
  if(localStorage.getItem(k))return;
  const f=document.createElement("iframe");f.style.cssText="position:fixed;left:-3000px;top:0;width:900px;height:700px;border:0";f.setAttribute("aria-hidden","true");f.tabIndex=-1;
  const fim=()=>{removeEventListener("message",ouve);clearTimeout(t);f.remove()},ouve=e=>{if(e.origin===location.origin&&e.source===f.contentWindow&&e.data?.modelosPreparados){localStorage.setItem(k,"1");fim()}},t=setTimeout(fim,240000);
  addEventListener("message",ouve);f.src="esteira/modelos.html?preparar="+mes;document.body.appendChild(f)}catch(e){console.warn("modelos:",e)}},40000);

/* ---------- cliente novo: mensagem para o grupo interno de onboarding ----------
   Quem cadastra copia e manda no grupo da equipe; a social media cria o grupo do cliente e,
   pela ficha (passo "Dados da empresa", botão "Boas-vindas"), copia a mensagem de boas-vindas. */
function obGrupoTexto(c,resp){
  const pac=typeof pkgText==="function"?pkgText(c):"";const tel=String(resp?.tel||"").replace(/\D/g,"");
  return[`🚀 *CLIENTE NOVO: ${String(c.name||"").toUpperCase()}*`,
    `Plano: ${c.plan||"Personalizado"}${pac?` (${pac}${c.traffic&&temConteudo(c)?" + tráfego":""})`:""}`,
    resp?.nome||tel?`Responsável: ${resp?.nome||""}${tel?` · ${resp.tel} · https://wa.me/${tel.length<=11?"55"+tel:tel}`:""}`:"",
    "",`👉 @ criar o grupo do cliente no WhatsApp e mandar a mensagem de boas-vindas (está na ficha do cliente na AURIA, em Dados da empresa, botão "Boas-vindas").`,
    location.origin+location.pathname].filter(x=>x!=="").join("\n").replace("\n👉","\n\n👉")}
function obGrupoModal(c,resp){
  const w=modal(`<h2>Mensagem para o grupo de onboarding</h2>
    <p class="sub" style="margin:-8px 0 14px">Cole no grupo interno da equipe. A social media cria o grupo do cliente e pega as boas-vindas na ficha.</p>
    <label class="field"><span>Mensagem</span><textarea class="in" id="ogT" rows="9"></textarea></label>
    <p class="hint" style="margin-top:6px">Depois de colar, clique logo depois do <b>@</b> e escolha a social media.</p>
    <div class="foot"><button class="btn ghost" id="ogBv">Ver boas-vindas do cliente</button><span class="spacer"></span><button class="btn ghost" id="ogX">Fechar</button><button class="btn primary" id="ogOk">Copiar mensagem</button></div>`);
  $("#ogT",w).value=obGrupoTexto(c,resp);
  $("#ogX",w).onclick=()=>w.remove();
  $("#ogBv",w).onclick=()=>{w.remove();if(typeof boasVindasModal==="function")boasVindasModal(c)};
  $("#ogOk",w).onclick=async()=>{if(await copyText($("#ogT",w).value)){toast("Mensagem copiada.");w.remove()}else{$("#ogT",w).select();toast("Selecionei o texto, use Ctrl+C.")}};
}
