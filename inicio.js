/* =================== INÍCIO: resumo e pendências ===================
   Primeira tela de quem é administrador ou coordenação. Mostra primeiro o que precisa de ação
   (clientes em iniciação, respostas do formulário para ligar, contratos parados, CS atrasado, planejamentos)
   e depois um balanço rápido (carga da equipe, segmentos, saúde dos clientes). Cada linha abre o lugar certo.
   Aqui também ficam os "Próximos passos" da ficha do cliente (o checklist do onboarding). */
const INI={pc:null,sis:null};
/* ---------- pendências do sistema (só administrador) ----------
   O que só o administrador resolve: artes bloqueadas e posts com erro na Esteira, clientes sem loja
   e configurações que ficam fora da AURIA (e-mail, cadastro aberto). As de configuração somem com "Já fiz". */
const SIS_MANUAL=[
  {k:"smtp",t:"Configurar o envio de e-mails (SMTP)",sub:"Sem isso o convite e o \"esqueci minha senha\" só chegam para quem é da organização no Supabase",
   txt:"No Supabase: Authentication > Emails > SMTP Settings. Ligue o SMTP próprio (ex.: o e-mail da Hostinger ou Google Workspace) com remetente da 2L."},
  {k:"urls",t:"Conferir os endereços de volta do login",sub:"Para o link de primeiro acesso e de nova senha abrirem a AURIA",
   txt:"No Supabase: Authentication > URL Configuration. Site URL: https://auria.2ldigitalhub.com e, em Redirect URLs, https://auria.2ldigitalhub.com/**"},
  {k:"cadastro",t:"Fechar o cadastro aberto",sub:"Hoje qualquer pessoa consegue criar conta pela API",
   txt:"No Supabase: Authentication > Sign In / Providers > desligue \"Allow new users to sign up\". Os acessos continuam sendo criados por você em Equipe."},
];
const sisFeitos=()=>{try{return JSON.parse(localStorage.getItem("sisFeito")||"[]")}catch(e){return[]}};
async function iniSistema(){
  if(!S.admin||!store.sb||!can("esteira"))return;
  const sb=store.sb,q=async p=>{const{data,error}=await p;if(error){console.warn(error);return null}return data};
  const[tpls,posts,lojas,cfg]=await Promise.all([
    q(sb.from("esteira_templates").select("loja,tipo,variacao,bloqueio,liberado").neq("tipo","fundo")),
    q(sb.from("esteira_posts").select("id,loja,tipo,erro").not("erro","is",null).neq("status","concluido").limit(500)),
    q(sb.from("esteira_lojas").select("nome,client_id,ativo")),
    q(sb.from("esteira_config").select("data").eq("id",1).maybeSingle())]);
  INI.sis={tpls:tpls||[],posts:posts||[],lojas:lojas||[],sem:(cfg?.data?.sem_esteira)||[],ok:!!(tpls&&posts&&lojas)};
}
// cliente pausado ou encerrado não gera pendência (no Início, no CS e no Tráfego); volta sozinho quando fica ativo de novo
const cliInativo=id=>{if(!id)return false;const c=CLI().find(x=>x.id===id);return!!c&&["pausado","encerrado"].includes(stOf(c))};
function sisPendencias(){
  const out=[],s0=INI.sis,feitos=sisFeitos();
  // posts com erro e artes bloqueadas de loja de cliente inativo (ou loja desligada) não entram
  const lojaFora=n=>{const l=s0?.lojas?.find(x=>x.nome===n);return!!l&&(l.ativo===false||cliInativo(l.client_id))};
  const s=s0?.ok?{...s0,posts:s0.posts.filter(p=>!lojaFora(p.loja)),tpls:s0.tpls.filter(t=>!lojaFora(t.loja))}:s0;
  if(s?.ok){
    const nomeLoja=n=>{const l=s.lojas.find(x=>x.nome===n),c=l&&CLI().find(c=>c.id===l.client_id);return c?c.name:n};
    const lista=a=>{const u=[...new Set(a)];return u.slice(0,4).join(", ")+(u.length>4?` e mais ${u.length-4}`:"")};
    if(s.posts.length)out.push({g:"Sistema",t:`${s.posts.length} post(s) com erro na Esteira`,sub:lista(s.posts.map(p=>nomeLoja(p.loja))),go:()=>renderEsteira("fila"),tom:"alerta"});
    const bloq=s.tpls.filter(t=>!t.liberado);
    if(bloq.length)out.push({g:"Sistema",t:`${bloq.length} arte(s) bloqueada(s) na Esteira`,sub:lista(bloq.map(t=>nomeLoja(t.loja))),go:()=>renderEsteira("lojas"),tom:"alerta"});
    // a mesma regra da Esteira: comunicado sempre; com social media no pacote da ficha também a arte do post
    const tem=(loja,tipo)=>s.tpls.some(t=>t.liberado&&t.loja===loja&&t.tipo===tipo),pc=INI.pc||{};
    const faltam=s.lojas.filter(l=>{const c=l.client_id&&CLI().find(c=>c.id===l.client_id);if(!c||l.ativo===false||!["ativo","onboarding"].includes(stOf(c)))return false;
      const social=!!c.social;return !tem(l.nome,"comunicado")||(social&&!tem(l.nome,"anuncio")&&!tem(l.nome,"imovel"))});
    if(faltam.length)out.push({g:"Sistema",t:`${faltam.length} loja(s) da Esteira sem as artes`,sub:"Com social media: post e comunicado. Sem social media: só comunicado",go:()=>renderEsteira("lojas")});
  }
  SIS_MANUAL.filter(x=>!feitos.includes(x.k)).forEach(x=>out.push({g:"Sistema",t:x.t,sub:x.sub,go:()=>{
    if(!confirm(x.txt+"\n\nJá fez? Clique em OK para tirar da lista."))return;
    try{localStorage.setItem("sisFeito",JSON.stringify([...sisFeitos(),x.k]))}catch(e){}renderInicio()}}));
  return out;
}
// ligação de cada cliente com o ClickUp e a equipe (tabela post_clientes)
async function iniPc(force){
  if(INI.pc&&!force)return INI.pc;
  try{const rows=typeof PDB!=="undefined"?await PDB.config():[];INI.pc=Object.fromEntries((rows||[]).map(r=>[r.client_id,r]))}catch(e){console.warn("post_clientes:",e);INI.pc=INI.pc||{}}
  return INI.pc;
}

/* ---------- o que falta em cada parte ---------- */
function faltaValores(c,p){const out=[];
  if(!String(p["valor mensal do plano"]||"").trim())out.push("valor mensal");
  if(!p["forma de pagamento"])out.push("forma de pagamento");
  if(!p["prazo de fidelidade"])out.push("fidelidade");
  if(!c.due_day)out.push("dia de vencimento");
  return out}
const EMP_CURTO={"razão social":"razão social","CNPJ contratante":"CNPJ","endereço":"endereço","cidade":"cidade","estado":"estado","CEP":"CEP",
  "nome do representante legal":"representante legal","CPF do representante legal":"CPF do representante","e-mail do representante":"e-mail do representante",
  "nome do financeiro":"financeiro","contato do financeiro":"telefone do financeiro"};
function faltaEmpresa(p){return F_CLIENT.filter(([k,,o])=>o.req&&!String(p[k]||"").trim()).map(([k])=>EMP_CURTO[k]||k)}
const respostasSoltas=()=>(typeof FR!=="undefined"?FR.lista||[]:[]).filter(r=>r.tipo!=="colaborador"&&!r.client_id&&!r.colaborador_id);
const linkGeralCliente=()=>(typeof FR!=="undefined"?FR.links||[]:[]).find(f=>f.geral&&f.tipo==="cliente"&&f.nome==="Link geral");

/* ---------- checklist do onboarding de um cliente ---------- */
const temConteudo=c=>!!(c.social||(+c.videos||0)>0||(+c.arts||0)>0||c.videos_unl||c.arts_unl);
function onbPassos(c){
  const p=S.priv[c.id]||{},out=[];
  out.push({k:"pacote",t:"Pacote e entregáveis",ok:!!c.plan&&((+c.videos||0)+(+c.arts||0)>0||c.videos_unl||c.arts_unl||c.traffic||c.social),info:temConteudo(c)?pkgText(c)+(c.traffic?" + tráfego":""):c.traffic?"Só tráfego pago":pkgText(c),acao:"Editar"});
  if(S.admin){const f=faltaValores(c,p);out.push({k:"valores",t:"Valores e condições",ok:!f.length,info:f.length?"Falta: "+f.join(", "):`R$ ${money(p["valor mensal do plano"])} por mês · ${p["prazo de fidelidade"]}`,acao:"Preencher"})}
  if(coord()){const f=faltaEmpresa(p),nada=f.length===faltaEmpresa({}).length,n=respostasSoltas().length;
    out.push({k:"empresa",t:"Dados da empresa",ok:!f.length,info:!f.length?(p["razão social"]||""):nada?(S.admin&&n?`Chegou resposta do formulário: ligue a este cliente`:"Aguardando o cliente preencher o formulário (link geral)"):"Falta: "+f.join(", "),
      acao:S.admin&&nada?(n?`Ligar resposta (${n})`:"Copiar link do formulário"):"Preencher"})}
  if(S.admin&&typeof docCliente==="function"){const d=docCliente(c.id),f=faltaContrato(c);
    out.push({k:"contrato",t:"Contrato",ok:d?.status==="concluido",info:d?stDoc(d):f.length?"Para gerar falta: "+f.join(", "):"Pronto para gerar",acao:d?"Abrir":f.length?"":"Gerar contrato"})}
  // ClickUp e equipe: só para quem tem conteúdo (social, artes ou vídeos); cliente só de tráfego não tem lista
  if(coord()&&temConteudo(c)){const r=(INI.pc||{})[c.id],eq=r?.equipe||{};const quem=Object.values(eq).filter(Boolean).length;
    out.push({k:"clickup",t:"ClickUp e equipe",ok:!!r?.clickup_list,info:r?.clickup_list?`Lista ${r.clickup_nome||"conectada"}`:quem?"Equipe definida, falta criar a lista":"Definir a equipe e criar a lista",      acao:"Definir equipe"})}
  // implementação: tarefa do cliente na lista IMPLEMENTAÇÃO do ClickUp (clientes.js)
  if(typeof implDe==="function"&&temConteudo(c)){const i=implDe(c);if(i)out.push({k:"impl",t:"Implementação",ok:i.feito,info:i.txt+(i.pago?" · pago":""),acao:i.t?"Abrir no ClickUp":"",url:i.t?.url})}
  return out;
}
async function fichaOnb(c){
  const box=$("#onbBox");if(!box)return;
  if(typeof implAuto==="function")implAuto();
  if(S.admin&&typeof CT!=="undefined"&&!CT.docs)try{await carregarDocs()}catch(e){}
  if(S.admin&&typeof FR!=="undefined"&&!FR.lista)await atualizarAvisos();
  if(!INI.pc)await iniPc();
  if(!$("#onbBox")||S.fichaId!==c.id)return;
  const ps=onbPassos(c),feitos=ps.filter(x=>x.ok).length,tudo=feitos===ps.length,onb=stOf(c)==="onboarding";
  if((tudo&&!onb)||c.interno){box.hidden=true;return}
  box.hidden=false;
  const prox=ps.find(x=>!x.ok);
  box.innerHTML=`<div class="sechead"><h2>${tudo?"Onboarding completo":"Próximos passos"}</h2><span class="count">${feitos} de ${ps.length} feitos</span>
      ${tudo&&onb?`<div class="right"><button class="btn primary small" id="onbAtivar">Mudar para Ativo</button></div>`:""}</div>
    <div class="onbbar"><i style="width:${Math.round(feitos*100/ps.length)}%"></i></div>
    <ol class="onbsteps">${ps.map(x=>`<li class="${x.ok?"ok":x===prox?"now":""}"><span class="ic">${x.ok?"✓":""}</span>
      <div class="tx"><b>${esc(x.t)}</b><small${x.k==="valores"&&x.ok?' class="valor"':""}>${esc(x.info||"")}</small></div>
      ${!x.ok&&(x.acao||x.acao2)?`<span class="onbbts">${x.acao2?`<button class="btn ghost small" data-onb2="${x.k}">${esc(x.acao2)}</button>`:""}${x.acao?`<button class="btn ${x===prox?"primary":"ghost"} small" data-onb="${x.k}">${esc(x.acao)}</button>`:""}</span>`:""}</li>`).join("")}</ol>`;
  const at=$("#onbAtivar");if(at)at.onclick=()=>{c.status="ativo";saveClientSoon(c);toast(`${c.name} agora está ativo.`);renderFicha()};
  box.querySelectorAll("[data-onb]").forEach(b=>b.onclick=async()=>{
    const k=b.dataset.onb;
    if(k==="pacote")abrirParte("pkgSec");
    else if(k==="valores")abrirParte("dealSec");
    else if(k==="empresa"){
      if(!S.admin||!/Ligar|Copiar/.test(b.textContent))return abrirParte("privSec");
      if(respostasSoltas().length){FR.filtro="soltas";return renderFormularios("clients")}
      let g=linkGeralCliente();
      if(!g)try{g=await store.createLink({tipo:"cliente",geral:true,nome:"Link geral"});FR.links=[...(FR.links||[]),g]}catch(e){toast("Não foi possível criar o link: "+(e.message||e),7000);return}
      const txt=`Olá! Para darmos andamento ao contrato, preencha os dados da empresa neste link (leva uns 3 minutos):\n${urlForm(g.token)}`;
      if(await copyText(txt))toast("Mensagem com o link copiada. Quando o cliente responder, ligue a resposta aqui.",6000);else msgModal(txt);
    }
    else if(k==="contrato"){const d=docCliente(c.id);if(d)docModal(d);else gerarContrato(c)}
    else if(k==="clickup"){abrirParte("cuFicha")}
    else if(k==="impl"){const x=onbPassos(c).find(y=>y.k==="impl");if(x?.url)window.open(x.url,"_blank","noopener")}
  });
}

/* ---------- a página ----------
   Cada pessoa vê o Início do seu jeito:
   - administrador: carteira, contratos (com acesso), planejamentos, CS, equipe;
   - coordenação: o mesmo, mas contrato só como situação (assinado / em andamento / sem), sem abrir nem ver valores;
   - equipe (social media e outros): resumo geral e os clientes dela (pela equipe do ClickUp).
   As pendências ficam recolhidas na lateral, junto das novidades (notificações). */
const CLI=()=>S.clients.filter(c=>!c.interno);   // a 2L (conteúdo próprio) não entra nas contagens
const INI_COR=["var(--s1)","var(--s2)","var(--s3)","var(--s4)"];
async function iniRpc(fn){if(!store.sb)return null;const{data,error}=await store.sb.rpc(fn);if(error){console.warn(fn,error);return null}return data}
async function iniPerfil(){
  if(INI.perfil)return INI.perfil;
  INI.perfil=store.demo?{nome:"Demonstração",email:"demo"}:(await iniRpc("meu_perfil"))||{nome:"",email:""};
  return INI.perfil}
// os clientes da pessoa logada: pela equipe salva em cada cliente (ClickUp)
function iniMeus(){
  const p=INI.perfil||{},nome=norm(String(p.nome||"").trim());if(!nome)return[];
  const k=typeof cuoCfg==="function"?cuoCfg():{nomes:{},papeis:{}},prim=nome.split(/\s+/)[0];
  // nome inteiro igual; senão o primeiro nome, só se houver uma única pessoa com ele nas funções (há dois Eduardos) e o login não for de tráfego, diretor ou CEO
  const todos=Object.keys(k.nomes||{});let ids=todos.filter(id=>norm(cuoNm(k,id))===nome);
  if(!ids.length&&!/trafego|diretor|\bceo\b/.test(nome)){const fun=new Set(Object.values(k.papeis||{}).flat().map(String));
    ids=todos.filter(id=>fun.has(id)&&norm(cuoNm(k,id)).split(/\s+/)[0]===prim);if(ids.length!==1)ids=[]}
  if(!ids.length)return[];
  const rows=Object.values(INI.pc||{});
  return S.clients.filter(c=>{const eq=cuoEquipe(c.id,rows,k);return Object.values(eq).some(v=>ids.includes(String(v)))});
}
function iniPendencias(meus){
  const vivos=CLI().filter(live),pend=[];
  if(coord())CLI().filter(c=>stOf(c)==="onboarding").sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).forEach(c=>{
    const ps=onbPassos(c),f=ps.filter(x=>x.ok).length,px=ps.find(x=>!x.ok);
    pend.push({g:"Iniciação",t:c.name,sub:px?`${f} de ${ps.length} · próximo: ${px.t}`:"Tudo pronto: mude para Ativo",go:()=>openFicha(c.id),tom:px?"":"ok"})});
  if(coord())CLI().filter(c=>stOf(c)==="aviso").forEach(c=>{const f=c.end_date,acabou=f&&f<isoDe(new Date());
    pend.push({g:"Aviso prévio",t:c.name,sub:!f?"Sem data final":acabou?`Acabou em ${brDate(f)}: mude para Inativo`:`Atende até ${brDate(f)}`,go:()=>openFicha(c.id),tom:acabou||!f?"alerta":""})});
  if(S.admin){
    respostasSoltas().forEach(r=>pend.push({g:"Contratos",t:`${nomeResposta(r)} preencheu o formulário`,sub:`${quando(r.criado_em)} · ligar ao cliente`,go:()=>respostaModal(r),tom:"alerta"}));
    CLI().filter(c=>live(c)&&!c.parceiro&&!docCliente(c.id)&&!faltaContrato(c).length).forEach(c=>pend.push({g:"Contratos",t:`Contrato de ${c.name} pronto para gerar`,sub:"Todos os dados preenchidos",go:()=>gerarContrato(c)}));
    (CT.docs||[]).filter(d=>parado(d)&&!cliInativo(d.client_id)).forEach(d=>pend.push({g:"Contratos",t:`${d.parte||"(sem nome)"}: ${stDoc(d).toLowerCase()}`,sub:`Parado ${quando(d.atualizado_em)}`,go:()=>docModal(d),tom:"alerta"}));
    pend.push(...sisPendencias());
  }
  if(can("cs")&&typeof CSX!=="undefined"&&CSX.ok){const agora=Date.now();
    csClientes().forEach(c=>{const s=csSituacao(c.id);
      if(s.col==="retornar"&&s.ult?.retorno_em&&new Date(s.ult.retorno_em).getTime()<=agora)pend.push({g:"CS",t:`Ligar de novo para ${c.name}`,sub:`Retorno era ${csQuando(s.ult.retorno_em)}`,go:()=>renderCSCliente(c.id),tom:"alerta"});
      const sa=csSaudeAtual(c.id)?.saude;if(sa==="ruim"||sa==="critico")pend.push({g:"CS",t:`${c.name}: ${CS_SAUDE[sa].t.toLowerCase()} ${CS_SAUDE[sa].e}`,sub:`Conversa de ${csDia(csSaudeAtual(c.id).criado_em)}`,go:()=>renderCSCliente(c.id),tom:"alerta"})});
  }
  // Planejamentos não gera pendência: o link do cliente se monta sozinho (artes pelo ClickUp, gravações pela Agenda)
  return pend;
}

/* ---------- gráficos (SVG e barras simples, sem biblioteca) ---------- */
function iniDonut(parts,total,rot){   // parts: [{t,n,cor,k}]
  const R=52,C=2*Math.PI*R,gap=parts.filter(p=>p.n).length>1?3:0;let off=0;
  const arcs=parts.filter(p=>p.n).map(p=>{const len=Math.max(0,p.n/total*C-gap),a=`<circle class="hx-arc" r="${R}" cx="70" cy="70" stroke="${p.cor}" data-len="${len.toFixed(1)}" data-c="${C.toFixed(1)}"
      stroke-dasharray="0 ${C.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" data-tip="${esc(p.t)}: ${p.n} (${Math.round(p.n*100/total)}%)" ${p.k?`data-k="${p.k}"`:""}/>`;off+=p.n/total*C;return a}).join("");
  return`<div class="hx-dwrap"><div class="hx-donut"><svg viewBox="0 0 140 140" role="img" aria-label="${esc(rot)}"><circle r="${R}" cx="70" cy="70" class="hx-track"/>${arcs}</svg>
    <div class="hx-dc"><b data-n="${total}">0</b><span>${esc(rot)}</span></div></div>
    <ul class="hx-leg">${parts.map(p=>`<li ${p.k?`data-k="${p.k}" class="lk"`:""}><i style="background:${p.cor}"></i>${esc(p.t)}<b>${p.n}</b></li>`).join("")}</ul></div>`}
function iniRing(feito,total,rot){
  const R=44,C=2*Math.PI*R,pc=total?feito/total:0;
  return`<div class="hx-dwrap"><div class="hx-donut sm"><svg viewBox="0 0 110 110" aria-hidden="true"><circle r="${R}" cx="55" cy="55" class="hx-track"/>
    ${feito?"":"<!--"}<circle class="hx-arc" r="${R}" cx="55" cy="55" stroke="var(--accent)" data-len="${(pc*C).toFixed(1)}" data-c="${C.toFixed(1)}" stroke-dasharray="0 ${C.toFixed(1)}" data-tip="${feito} de ${total} enviados"/>${feito?"":"-->"}</svg>
    <div class="hx-dc"><b><span data-n="${Math.round(pc*100)}">0</span>%</b><span>${feito} de ${total}</span></div></div><p class="hx-cap">${esc(rot)}</p></div>`}
function iniBarras(linhas,max){   // [{t,n,tip,cor}]
  max=Math.max(1,max??Math.max(...linhas.map(l=>l.n)));
  return linhas.map(l=>`<div class="hx-hb" data-tip="${esc(l.tip||l.t+": "+l.n)}"${l.id?` data-pid="${esc(l.id)}" role="button" tabindex="0"`:""}><span>${esc(l.t)}</span><i><em style="--w:${(l.n*100/max).toFixed(1)}%;${l.cor?`background:${l.cor}`:""}"></em></i><b>${l.n}</b></div>`).join("")}
function iniColunas(cols){   // [{t,n,tip}]; n null = sem informação
  const max=Math.max(1,...cols.map(c=>c.n||0)),ult=cols.length-1;
  return`<div class="hx-cols">${cols.map((c,i)=>`<div class="hx-col" data-tip="${esc(c.tip)}"><div class="hx-cv">${c.n==null?"–":i===ult||c.n===max&&c.n?c.n:""}</div><i style="--h:${((c.n||0)*100/max).toFixed(1)}%${c.n==null?";visibility:hidden":""}"></i><small>${esc(c.t)}</small></div>`).join("")}</div>`}
function iniPilha(parts){   // barra 100% com legenda
  const tot=parts.reduce((t,p)=>t+p.n,0)||1;
  return`<div class="hx-stack">${parts.filter(p=>p.n).map(p=>`<i style="--w:${(p.n*100/tot).toFixed(2)}%;background:${p.cor}" data-tip="${esc(p.t)}: ${p.n}"></i>`).join("")}</div>
    <ul class="hx-leg lin">${parts.map(p=>`<li><i style="background:${p.cor}"></i>${esc(p.t)}<b>${p.n}</b></li>`).join("")}</ul>`}
// liga as animações: números contando, arcos e barras crescendo
function iniAnima(root){
  const red=matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.querySelectorAll("[data-n]").forEach(el=>{const fim=+el.dataset.n||0;if(red||!fim){el.textContent=fim;return}
    const t0=performance.now(),d=900+Math.min(600,fim*8);const f=t=>{const p=Math.min(1,(t-t0)/d),e=1-Math.pow(1-p,3);el.textContent=Math.round(fim*e);if(p<1&&el.isConnected)requestAnimationFrame(f)};requestAnimationFrame(f)});
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    root.querySelectorAll(".hx-arc").forEach(a=>a.setAttribute("stroke-dasharray",`${a.dataset.len} ${a.dataset.c}`));
    root.classList.add("hx-on")}));
}
// dica ao passar o mouse em qualquer [data-tip]
(function(){let tip=null;
  document.addEventListener("pointerover",e=>{const t=e.target.closest?.("[data-tip]");if(!t){if(tip)tip.hidden=true;return}
    if(!tip){tip=document.createElement("div");tip.className="hx-tip";document.body.appendChild(tip)}
    tip.textContent=t.dataset.tip;tip.hidden=false});
  document.addEventListener("pointermove",e=>{if(tip&&!tip.hidden){tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,e.clientX+14))+"px";tip.style.top=(e.clientY+16)+"px"}});
  document.addEventListener("pointerout",e=>{if(tip&&!e.relatedTarget?.closest?.("[data-tip]"))tip.hidden=true});
})();

async function renderInicio(){
  flushTimers();S.view="inicio";S.fichaId=null;renderTop();$("#layer").innerHTML="";
  const m=$("#main");
  m.innerHTML=`<div class="hx-skel"><i></i><i></i><i></i><i></i></div>`;
  const t=[iniPerfil(),iniPc(true).catch(()=>{}),typeof ntCarregar==="function"?ntCarregar():null];
  if(S.admin){if(!CT.docs)t.push(carregarDocs().catch(e=>console.warn(e)));t.push(atualizarAvisos());t.push(iniSistema().catch(e=>console.warn(e)))}
  if(coord()&&typeof cuoGestores==="function")t.push(cuoGestores());
  if(coord()&&!S.admin)t.push(iniRpc("contratos_resumo").then(r=>{INI.ct=r||[]}));
  if(can("cs")&&typeof CSX!=="undefined"&&!CSX.ok)t.push(csCarregar().catch(e=>console.warn(e)));
  // a agenda diz quem é o filmmaker de cada cliente (espera no máximo 5 s; se demorar, usa o que está salvo)
  if(typeof gvCarregar==="function"&&!GV.dados)t.push(Promise.race([gvCarregar().catch(()=>{}),new Promise(r=>setTimeout(r,5000))]));
  await Promise.all(t);
  if(S.view!=="inicio")return;
  if(typeof implAuto==="function")implAuto();

  const adm=S.admin,co=coord(),eq=!co,meus=eq?iniMeus():[],meusV=meus.filter(live);
  const vivos=CLI().filter(live),cont={onboarding:0,ativo:0,aviso:0,pausado:0,encerrado:0};
  CLI().forEach(c=>{const s=stOf(c);if(s in cont)cont[s]++});
  const pend=iniPendencias(meus),grupos=[...new Set(pend.map(x=>x.g))];
  const perfil=INI.perfil||{},nome=String(perfil.nome||"").trim().split(/\s+/)[0]||"";
  const h=new Date().getHours(),sauda=h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
  const hoje=cap(new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}));

  // carteira
  const totC=cont.ativo+cont.onboarding+cont.aviso+cont.pausado;
  const carteira=iniDonut([{t:"Ativos",n:cont.ativo,cor:INI_COR[0],k:"ativo"},{t:"Em iniciação",n:cont.onboarding,cor:INI_COR[1],k:"onboarding"},
    {t:"Aviso prévio",n:cont.aviso,cor:INI_COR[2],k:"aviso"},{t:"Em pausa",n:cont.pausado,cor:INI_COR[3],k:"pausado"}],totC||1,"clientes");
  // entradas por mês: só pela data de início da ficha. A data de cadastro não serve: a carteira foi importada de uma vez em novembro.
  // Mês anterior à primeira data registrada fica com "–" (não dá para saber), nunca zero.
  const meses=[...Array(6)].map((_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-5+i);return d});
  const inicios=CLI().map(c=>String(c.start_date||"").slice(0,7)).filter(Boolean).sort(),semIni=CLI().filter(c=>!c.start_date&&stOf(c)!=="encerrado").length;
  const entradas=iniColunas(meses.map(d=>{const k=`${d.getFullYear()}-${pad(d.getMonth()+1)}`,n=inicios.length&&k>=inicios[0]?inicios.filter(x=>x===k).length:null,
    nm=d.toLocaleDateString("pt-BR",{month:"short"}).replace(".","");return{t:cap(nm),n,tip:`${cap(monthName(k))}: ${n==null?"sem data de início registrada":`${n} ${n===1?"cliente novo":"clientes novos"}`}`}}));
  const entExtra=semIni?`<span class="count" data-tip="O gráfico conta só quem tem a data de início na ficha.">${semIni} sem data de início</span>`:`<span class="count">últimos 6 meses</span>`;
  // planejamentos do mês
  const basePl=co?vivos:meusV,plOk=basePl.filter(c=>S.plans[c.id]?.sent).length;
  const plan="";   // não existe mais "enviar planejamento": o link do cliente se atualiza sozinho
  // contratos: administrador vê pelos documentos; coordenação só a situação
  let ctSit=null;
  if(adm&&typeof docCliente==="function"){ctSit={assinado:0,andamento:0,sem:0};CLI().filter(c=>!c.parceiro&&stOf(c)!=="encerrado").forEach(c=>{ctSit[contratoAssinado(c.id)?"assinado":docCliente(c.id)?"andamento":"sem"]++})}
  else if(co&&INI.ct){ctSit={assinado:0,andamento:0,sem:0};const vv=new Set(CLI().filter(c=>!c.parceiro&&stOf(c)!=="encerrado").map(c=>c.id));INI.ct.forEach(r=>{if(vv.has(r.client_id)&&r.situacao in ctSit)ctSit[r.situacao]++})}
  const contratos=ctSit?iniPilha([{t:"Assinados",n:ctSit.assinado,cor:"var(--ok)"},{t:"Em andamento",n:ctSit.andamento,cor:"var(--warn)"},{t:"Sem contrato",n:ctSit.sem,cor:"var(--none)"}]):"";
  // segmentos
  const segs=Object.entries(SEGMENTOS).map(([k,t])=>({t,n:vivos.filter(c=>(c.segmento||"outros")===k).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n);
  // CS
  let saude="";
  if(can("cs")&&typeof CSX!=="undefined"&&CSX.ok){const n={};vivos.forEach(c=>{const s=csSaudeAtual(c.id)?.saude||"sem";n[s]=(n[s]||0)+1});
    saude=iniPilha([...CS_ORDEM_SAUDE.slice().reverse().map(s=>({t:CS_SAUDE[s].e+" "+CS_SAUDE[s].t,n:n[s]||0,cor:CS_SAUDE[s].c})),{t:"Sem conversa",n:n.sem||0,cor:"var(--none)"}].filter(p=>p.n))}
  // carga da equipe
  let carga="";
  if(co&&typeof cuoCfg==="function"){const k=cuoCfg(),rows=Object.values(INI.pc||{});
    carga=CUO_PAPEIS.map(([papel,rot])=>{const ids=k.papeis[papel]||[];if(!ids.length)return"";
      const n=Object.fromEntries(ids.map(id=>[id,0]));let sem=0;
      vivos.forEach(c=>{const id=cuoEquipe(c.id,rows,k)[papel];if(id&&id in n)n[id]++;else if(!id)sem++});
      return`<div class="hx-grp"><h4>${rot}</h4>${iniBarras(ids.map(id=>({id,t:cuoNm(k,id),n:n[id],tip:`${cuoNm(k,id)}: ${n[id]} ${n[id]===1?"cliente":"clientes"}`})))}
        ${sem?`<p class="hint">${sem} sem ${rot.toLowerCase()}</p>`:""}</div>`}).join("");
    // gestor de tráfego vem do Tráfego, pelo e-mail (postagens.js): sem id do ClickUp, a barra não abre o resumo da pessoa
    if(typeof CUG!=="undefined"&&CUG.ok){const fora=[...new Set(vivos.map(c=>CUG.por[c.id]).filter(e=>e&&!CUG.lista.some(p=>p.email===e)))].map(e=>({email:e,nome:e.split("@")[0]}));
      const gs=[...CUG.lista,...fora],semG=vivos.filter(c=>c.traffic&&!CUG.por[c.id]).length;
      if(gs.length)carga+=`<div class="hx-grp"><h4>Gestor de tráfego</h4>${iniBarras(gs.map(p=>{const n=cugCarga(p.email);return{t:cugNome(p),n,tip:`${cugNome(p)}: ${n} ${n===1?"cliente":"clientes"}`}}))}
        ${semG?`<p class="hint">${semG} sem gestor</p>`:""}</div>`}}

  // números: os blocos do topo saíram (repetiam a carteira). Ficam escondidos só para a linha pequena do celular, que lê daqui (celular.js)
  const kpi=(k,n,rot,extra="",cls="")=>`<button class="hx-kpi ${cls}" data-k="${k}"><b><span data-n="${n}">0</span>${extra}</b><span>${rot}</span></button>`;
  let kpis="";
  if(co)kpis=kpi("ativo",cont.ativo,"Ativos")+kpi("onboarding",cont.onboarding,"Em iniciação","",cont.onboarding?"hot":"")+kpi("aviso",cont.aviso,"Em aviso prévio")+kpi("pausado",cont.pausado,"Em pausa");
  else kpis=kpi("meus",meusV.length,"Seus clientes")
    +kpi("ativo",cont.ativo,"Ativos na 2L")+kpi("onboarding",cont.onboarding,"Chegando (iniciação)","",cont.onboarding?"hot":"");

  const card=(tit,corpo,extra="",cls="")=>corpo?`<section class="hx-card ${cls}"><header><h3>${tit}</h3>${extra}</header>${corpo}</section>`:"";
  const stNome={onboarding:"Em iniciação",ativo:"Ativo",aviso:"Em aviso prévio",pausado:"Em pausa",encerrado:"Inativo"};
  const meusHTML=!eq?"":meus.length?`<div class="hx-meus">${meus.filter(c=>stOf(c)!=="encerrado").sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map(c=>{const p=S.plans[c.id],st=stOf(c);
      return`<button class="hx-cli" data-c="${c.id}"><b>${esc(c.name)}</b><span>${stNome[st]||st}${c.due_day?` · vence dia ${c.due_day}`:""}</span>
</button>`}).join("")}</div>`
    :`<p class="hint">Seus clientes aparecem aqui quando a sua pessoa do ClickUp estiver na equipe do cliente (ficha do cliente, ClickUp e equipe).</p>`;

  const pendHTML=`<details class="hx-side-card" id="hxPend" ${INI.pendAberto?"open":""}><summary><h3>Pendências</h3><span class="hx-badge ${pend.length?"":"zero"}">${pend.length||"✓"}</span><span class="hx-chev">›</span></summary>
      <div class="hx-pend">${pend.length?grupos.map(g=>{const its=pend.map((x,i)=>[x,i]).filter(([x])=>x.g===g);return`<details class="hx-pg"><summary>${g}<span>${its.length}</span></summary>
        ${its.map(([x,i])=>`<button class="hx-pi ${x.tom||""}" data-i="${i}"><b>${esc(x.t)}</b><small>${esc(x.sub)}</small></button>`).join("")}</details>`}).join("")
        :`<p class="hint">Tudo em dia.</p>`}</div></details>`;
  const novHTML=typeof ntListaHTML==="function"?`<section class="hx-side-card"><header><h3>Novidades</h3>${NT.lista.length?`<button class="btn ghost small" id="hxNtTudo">Ver todas</button>`:""}</header>${ntResumoHTML()}</section>`:"";

  m.innerHTML=`
    ${store.demo?`<div class="banner">Modo demonstração: os dados ficam só neste navegador.</div>`:""}
    <section class="hx-hero"><div><p class="hx-hoje">${hoje}</p><h1>${sauda}${nome?`, <span>${esc(nome)}</span>`:""}</h1>
      <p class="hx-sub">${co?`${totC} clientes na carteira · ${pend.length?`${pend.length} ${pend.length>1?"pendências":"pendência"}`:"tudo em dia"}`:meusV.length?`Você cuida de ${meusV.length} ${meusV.length>1?"clientes":"cliente"}`:"Bem-vindo à AURIA"}</p></div>
      <div class="hx-acts">${canClients()&&co?`<button class="btn primary" id="iniNovo">Novo cliente</button>`:""}</div></section>
    <div class="hx-kpis" style="display:none">${kpis}</div>
    <div class="hx-grid"><div class="hx-main">
      ${eq?card("Seus clientes",meusHTML,`<span class="count">${meusV.length}</span>`):""}
      <div class="hx-duo">${card("Carteira de clientes",carteira)}${plan?card("Planejamentos",plan):card("Entradas por mês",entradas,entExtra)}</div>
      ${plan?card("Entradas por mês",entradas,entExtra):""}
      ${co&&(contratos||saude)?`<div class="hx-duo">${card("Contratos",contratos,adm?`<button class="btn ghost small" id="hxCt">Abrir</button>`:`<span class="count">só a situação</span>`)}${card("Saúde no CS",saude,`<button class="btn ghost small" id="hxCs">Abrir CS</button>`)}</div>`:""}
      ${carga?card("Carga da equipe",`<div class="hx-carga">${carga}</div>`,`<span class="count">ativos e em iniciação</span>`):""}
      ${card("Clientes por segmento",segs.length?iniBarras(segs):"")}
    </div>
    <aside class="hx-side">${pendHTML}${novHTML}</aside></div>`;

  const go=k=>{window.scrollTo(0,0);
    if(k==="plan")renderList();else if(k==="cs")renderCS();else if(k==="ct")renderContratos();else if(k!=="meus"&&canClients()){S.cfilter=k;renderClients()}};
  m.querySelectorAll(".hx-kpi").forEach(b=>b.onclick=()=>go(b.dataset.k));
  m.querySelectorAll(".hx-leg [data-k],.hx-arc[data-k]").forEach(b=>b.onclick=()=>{if(canClients())go(b.dataset.k)});
  m.querySelectorAll(".hx-pi").forEach(b=>b.onclick=()=>{window.scrollTo(0,0);pend[+b.dataset.i].go()});
  m.querySelectorAll(".hx-cli").forEach(b=>b.onclick=()=>{const id=b.dataset.c;if(canClients())openFicha(id);else if(can("planejamentos"))openClient(id)});
  $("#hxPend").ontoggle=e=>{INI.pendAberto=e.target.open};
  $("#iniNovo")&&($("#iniNovo").onclick=()=>clientModal());
  $("#hxCt")&&($("#hxCt").onclick=()=>renderContratos());$("#hxCs")&&($("#hxCs").onclick=()=>renderCS());
  $("#hxNtTudo")&&($("#hxNtTudo").onclick=()=>ntAbrir());
  if(typeof ntBind==="function")ntBind(m);
  // "tchan" na primeira entrada da sessão; depois, só a animação leve
  m.classList.toggle("hx-first",!INI.jaEntrou);INI.jaEntrou=true;
  iniAnima(m);
}

/* ---------- notificações (sino no topo e "Novidades" no Início) ----------
   O banco grava sozinho (gatilhos na tabela notificacoes): cliente novo, troca de situação,
   formulário respondido (só administrador) e contrato assinado (administrador e coordenação).
   "Lido até" fica no navegador, por login. */
const NT={lista:[],ok:false,lidoAte:"",timer:null};
const ntChave=()=>"nt:"+((typeof glEmail==="function"&&glEmail())||INI.perfil?.email||"demo");
const NT_TIPO={novo:["+","Novo cliente"],status:["⇄","Situação"],form:["✎","Formulário"],contrato:["✓","Contrato"],demanda:["☑","Demanda"],lembrete:["⏰","Lembrete"],cobranca:["$","Cobrança"],apresentacao:["🎨","Apresentação"],clickup:["☰","ClickUp"]};
async function ntCarregar(){
  try{
    if(store.demo){if(!NT.ok){const agora=Date.now(),cs=S.clients.slice(0,5);
        NT.lista=cs.map((c,i)=>i%2?{id:"d"+i,tipo:"status",titulo:c.name,texto:"Em iniciação → Ativo",client_id:c.id,por:"Matheus",criado_em:new Date(agora-i*5.3e6).toISOString()}
          :{id:"d"+i,tipo:"novo",titulo:"Novo cliente",texto:c.name+" · Em iniciação",client_id:c.id,por:"",criado_em:new Date(agora-i*5.3e6).toISOString()})}}
    else{const{data,error}=await store.sb.from("notificacoes").select("*").order("criado_em",{ascending:false}).limit(40);if(error)throw error;NT.lista=data||[]}
    // cliente pausado ou encerrado não aparece no sino, menos o aviso da própria mudança de situação
    NT.lista=NT.lista.filter(n=>n.tipo==="status"||!cliInativo(n.client_id));
    NT.ok=true;NT.lidoAte=localStorage.getItem(ntChave())||"";ntSino();
  }catch(e){console.warn("notificações:",e)}
}
const ntNovas=()=>NT.lista.filter(n=>n.criado_em>NT.lidoAte).length;
function ntQuando(iso){const d=new Date(iso),min=Math.round((Date.now()-d)/6e4);
  if(min<1)return"agora";if(min<60)return`há ${min} min`;const h=Math.round(min/60);if(h<24)return`há ${h} h`;const dd=Math.round(h/24);if(dd<7)return`há ${dd} ${dd>1?"dias":"dia"}`;
  return d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}
function ntListaHTML(max){
  const ls=NT.lista.slice(0,max||40);
  if(!ls.length)return`<p class="hint nt-vazio">Nada novo por aqui. Quando um cliente chegar ou mudar de situação, aparece aqui.</p>`;
  return`<ul class="nt-lista">${ls.map(n=>{const[ic]=NT_TIPO[n.tipo]||["•"];return`<li><button class="nt-it ${n.criado_em>NT.lidoAte?"nova":""}" data-nt="${esc(n.client_id||"")}" data-ntt="${esc(n.tipo||"")}">
    <i class="nt-ic ${esc(n.tipo)}">${ic}</i><span><b>${esc(n.titulo)}</b><small>${esc(n.texto)}</small><em>${ntQuando(n.criado_em)}${n.por?` · ${esc(n.por)}`:""}</em></span></button></li>`}).join("")}</ul>`}
// "Novidades" do Início: no máximo 3, dos últimos 7 dias, só o que mexe na carteira (uma por cliente e assunto). O resto fica no sino.
const NT_CHAMA={novo:()=>"Novo cliente",status:n=>n.texto,form:()=>"Formulário respondido",contrato:n=>n.titulo,cobranca:()=>"Passar para o financeiro"};
function ntResumoHTML(){
  const desde=new Date(Date.now()-7*864e5).toISOString(),visto=new Set(),fora=new Set(typeof avNotifs==="function"?avNotifs().filter(x=>x.apagada).map(x=>x.id):[]);
  const ls=NT.lista.filter(n=>{const k=n.tipo+":"+(n.client_id||n.titulo+n.texto);if(!NT_CHAMA[n.tipo]||fora.has(n.id)||new Date(n.criado_em).toISOString()<desde||visto.has(k))return false;visto.add(k);return true}).slice(0,3);
  if(!ls.length)return`<p class="hint nt-vazio">Nada importante nos últimos dias.</p>`;
  return`<ul class="nt-lista">${ls.map(n=>{const nome=S.clients.find(c=>c.id===n.client_id)?.name||(n.tipo==="status"||n.tipo==="cobranca"?n.titulo:n.texto);
    return`<li><button class="nt-it" data-nt="${esc(n.client_id||"")}" data-ntt="${esc(n.tipo)}"><i class="nt-ic ${esc(n.tipo)}">${NT_TIPO[n.tipo][0]}</i><span><b>${esc(nome)}</b><em>${esc(NT_CHAMA[n.tipo](n))} · ${ntQuando(n.criado_em)}</em></span></button></li>`}).join("")}</ul>`}
function ntBind(root){root.querySelectorAll("[data-nt]").forEach(b=>b.onclick=()=>{const id=b.dataset.nt;ntFechaPop();if((b.dataset.ntt==="demanda"||b.dataset.ntt==="lembrete")&&typeof renderTrafego==="function"){renderTrafego("demandas");return}if(id&&S.clients.some(c=>c.id===id)){if(canClients())openFicha(id);else if(can("planejamentos"))openClient(id)}})}
function ntMarcaLidas(){if(!NT.lista.length)return;NT.lidoAte=NT.lista[0].criado_em;try{localStorage.setItem(ntChave(),NT.lidoAte)}catch(e){}ntSino()}
function ntSino(){
  let b=document.getElementById("ntBtn");
  if(!b){const th=document.getElementById("themeBtn");if(!th)return;b=document.createElement("button");b.id="ntBtn";b.className="iconbtn round nt-btn";b.setAttribute("aria-label","Notificações");
    b.innerHTML=`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg><span class="nt-n" hidden></span>`;
    th.parentNode.insertBefore(b,th);b.onclick=e=>{e.stopPropagation();document.querySelector(".nt-pop")?ntFechaPop():ntAbrir()}}
  b.classList.toggle("hidden",!S.loaded);
  const n=ntNovas(),c=b.querySelector(".nt-n");c.hidden=!n;c.textContent=n>9?"9+":n;b.classList.toggle("tem",!!n);
}
function ntFechaPop(){const p=document.querySelector(".nt-pop");if(p){p.classList.add("out");setTimeout(()=>p.remove(),150)}}
function ntAbrir(){
  ntFechaPop();const b=document.getElementById("ntBtn");if(!b)return;
  const p=document.createElement("div");p.className="nt-pop";
  p.innerHTML=`<header><h3>Notificações</h3>${ntNovas()?`<span class="hx-badge">${ntNovas()} nova${ntNovas()>1?"s":""}</span>`:""}</header>${ntListaHTML(40)}`;
  document.body.appendChild(p);const r=b.getBoundingClientRect();
  p.style.top=(r.bottom+8)+"px";p.style.left=Math.max(8,Math.min(r.right-p.offsetWidth,innerWidth-p.offsetWidth-8))+"px";
  ntBind(p);
  const fora=e=>{if(!p.contains(e.target)&&e.target!==b&&!b.contains(e.target)){ntFechaPop();document.removeEventListener("pointerdown",fora,true)}};
  setTimeout(()=>document.addEventListener("pointerdown",fora,true),0);
  document.addEventListener("keydown",function k(e){if(e.key==="Escape"){ntFechaPop();document.removeEventListener("keydown",k)}});
  setTimeout(ntMarcaLidas,1200);   // marcou como visto ao abrir
}
// busca de novo a cada 2 minutos com a aba aberta
function ntIniciar(){if(NT.timer)return;ntCarregar();NT.timer=setInterval(()=>{if(S.loaded&&!document.hidden)ntCarregar()},120000)}
