/* Área de Tráfego na AURIA.
   - Bloco "Tráfego" na ficha do cliente (administrador, coordenação e quem tem Tráfego).
   Os números vêm do robô do Meta (de hora em hora) pela função do banco trafego_ficha. */

const trVe=()=>S.admin||can("trafego")||can("trafego_lider")||can("coordenacao");
const trR=n=>"R$ "+Number(n||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const trN=n=>Number(n||0).toLocaleString("pt-BR",{maximumFractionDigits:0});
const trPLAT={meta:"Meta",google:"Google"};
const trMES=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const trMesNome=iso=>trMES[+String(iso).slice(5,7)-1]||"";
const trDiaMes=iso=>iso?String(iso).slice(8,10)+"/"+String(iso).slice(5,7):"";
const trHora=iso=>iso?new Date(iso).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"";
const trCpr=(g,r)=>Number(r)>0?Number(g)/Number(r):null;

// variação contra o mesmo período do mês passado (menorMelhor: custo por resultado)
function trDelta(atual,antes,menorMelhor,mesAnt){
  if(atual==null||!(Number(antes)>0))return"";
  const p=(Number(atual)-Number(antes))/Number(antes)*100;if(!isFinite(p))return"";
  const bom=menorMelhor?p<0:p>0,txt=(p>0?"+":"")+p.toFixed(0)+"%";
  return`<small class="tr-dl ${menorMelhor==null||Math.abs(p)<3?"":bom?"bom":"ruim"}">${txt} vs mesmo período de ${esc(mesAnt)}</small>`;
}

// barras de resultados por dia (uma série só, com o valor ao passar o mouse)
function trBarras(dias,ate){
  const ini=String(ate).slice(0,8)+"01",n=+String(ate).slice(8,10);if(!n)return"";
  const mapa=Object.fromEntries((dias||[]).map(d=>[d.dia,d]));
  const lista=[];for(let i=1;i<=n;i++){const k=ini.slice(0,8)+String(i).padStart(2,"0");lista.push(mapa[k]||{dia:k,gasto:0,resultados:0})}
  const max=Math.max(1,...lista.map(d=>+d.resultados||0)),W=lista.length*12,H=64;
  return`<svg class="tr-bars" viewBox="0 0 ${W} ${H+14}" preserveAspectRatio="none" role="img" aria-label="Resultados por dia no mês">
    <line x1="0" y1="${H}" x2="${W}" y2="${H}" class="tr-base"/>
    ${lista.map((d,i)=>{const h=Math.max(+d.resultados>0?2:0,Math.round((+d.resultados||0)/max*(H-4)));
      return`<g><rect x="${i*12}" y="0" width="12" height="${H}" fill="transparent"/><rect class="tr-bar" x="${i*12+2}" y="${H-h}" width="8" height="${h}" rx="2"/>
      <title>${trDiaMes(d.dia)}: ${trN(d.resultados)} resultado${+d.resultados===1?"":"s"} · ${trR(d.gasto)} investidos</title></g>`}).join("")}
  </svg><div class="tr-eixo"><span>01</span><span>${trDiaMes(ate)}</span></div>`;
}

function trEstilo(){if($("#tr-style"))return;const st=document.createElement("style");st.id="tr-style";st.textContent=`
  .tr-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:4px 0 14px}
  @media(max-width:900px){.tr-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
  .tr-kpi{border:1px solid var(--line);border-radius:var(--r-ctl,12px);padding:12px 14px;background:var(--surface)}
  .tr-kpi span{display:block;font-size:12px;color:var(--muted)}
  .tr-kpi b{display:block;font-size:20px;letter-spacing:-.01em;margin:2px 0}
  .tr-dl{display:block;font-size:12px;color:var(--muted)}.tr-dl.bom{color:#2e9e5b}.tr-dl.ruim{color:#c0392b}
  .tr-bars{display:block;width:100%;height:78px}.tr-bar{fill:var(--accent)}.tr-base{stroke:var(--line);stroke-width:1}
  .tr-bars g:hover .tr-bar{opacity:.75}
  .tr-eixo{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:-10px}
  .tr-tab{width:100%;border-collapse:collapse;font-size:13px;margin-top:12px}
  .tr-tab th{text-align:left;font-weight:600;color:var(--muted);font-size:12px;padding:6px 8px;border-bottom:1px solid var(--line)}
  .tr-tab td{padding:8px;border-bottom:1px solid var(--line);vertical-align:top}
  .tr-tab tr.off td{opacity:.55}
  .tr-st{white-space:nowrap}.tr-st i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:middle}
  .tr-st.ok i{background:#2e9e5b}.tr-st.at i{background:#d98a1e}.tr-st.cr i{background:#c0392b}.tr-st.ne i{background:var(--line)}
  .tr-wrap{overflow-x:auto}
  .tr-sub{font-size:13px;color:var(--muted);margin:2px 0 10px}
  .trf-hero{display:grid;grid-template-columns:auto 1fr;gap:18px 26px;align-items:end;padding:18px 20px;margin:4px 0 14px;border-radius:var(--r,18px);border:1px solid var(--line);
    background:radial-gradient(120% 160% at 0% 0%,color-mix(in srgb,var(--accent) 24%,transparent),transparent 60%),var(--surface)}
  .trf-hero>div:first-child span{font-size:13px;color:var(--muted)}
  .trf-hero>div:first-child b{display:block;font-size:56px;font-weight:700;letter-spacing:-.04em;line-height:1.05;font-variant-numeric:tabular-nums}
  .trf-hero>div:first-child small{font-size:13px;font-weight:600}
  .trf-lado{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
  .trf-lado>div{background:color-mix(in srgb,var(--bg) 55%,transparent);border:1px solid var(--line);border-radius:var(--r-md,14px);padding:10px 12px}
  .trf-lado span{display:block;font-size:12px;color:var(--muted)}.trf-lado b{display:block;font-size:18px;font-variant-numeric:tabular-nums}
  @media(max-width:800px){.trf-hero{grid-template-columns:1fr}.trf-lado{grid-template-columns:1fr 1fr}}
  .trf-dias{border:1px solid var(--line);border-radius:var(--r,18px);padding:14px 16px;background:var(--surface)}
  .trf-contas{display:grid;gap:8px;margin-top:12px}
  .trf-contas>div{display:flex;justify-content:space-between;gap:12px;align-items:center;border:1px solid var(--line);border-radius:var(--r-ctl,12px);padding:10px 14px;background:var(--surface);font-size:13.5px}
  .trf-contas>div.off{opacity:.55}.trf-contas small{display:block;color:var(--muted);font-size:12px}`;document.head.appendChild(st)}

// situação do saldo de uma conta: dias que o saldo dura no ritmo dos últimos 7 dias
function trSaldo(ct,ate){
  if(!ct.ativa)return{cls:"ne",txt:esc(ct.situacao||"Fora de uso")};
  if(ct.plataforma==="google")return{cls:"ne",txt:"Google: saldo ainda não é lido pela AURIA"};
  if(ct.situacao&&ct.situacao!=="Ativa")return{cls:"cr",txt:esc(ct.situacao)};
  if(ct.modo==="pre_pago"){
    if(ct.saldo==null)return{cls:"ne",txt:"Saldo não lido"};
    const m=+ct.media7||0;
    if(!(m>0))return{cls:Number(ct.saldo)>0?"ok":"ne",txt:`${trR(ct.saldo)} · sem gasto nos últimos 7 dias`};
    const dias=Number(ct.saldo)/m,ate2=new Date(String(ate)+"T12:00:00");ate2.setDate(ate2.getDate()+Math.floor(dias));
    const cls=dias<2?"cr":dias<5?"at":"ok",rot=dias<2?"Saldo crítico":dias<5?"Programar depósito":"Saldo ok";
    return{cls,txt:`${rot}: ${trR(ct.saldo)} · dura ${dias<1?"menos de 1 dia":"até "+ate2.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}`};
  }
  const f=Number(ct.fatura)||0;
  return{cls:"ok",txt:`${ct.modo==="hibrida"?"Pix + cartão":"Cartão"}${f>0?` · fatura em aberto ${trR(f)}`:""}`};
}

async function fichaTrafego(c){
  const box=$("#trBox");if(!box)return;
  if(!store.sb){box.remove();return}
  let d=null;
  try{const{data,error}=await store.sb.rpc("trafego_ficha",{p_client:c.id});if(error)throw error;d=data}
  catch(e){console.warn(e);if($("#trBox"))$("#trBox").innerHTML=`<div class="sechead"><h2>Tráfego</h2></div><p class="hint">Não foi possível ler o tráfego agora.</p>`;return}
  if(!$("#trBox")||S.fichaId!==c.id)return;
  trEstilo();
  if(!d||!d.tem_contas){
    if(!c.traffic){box.remove();return}
    box.innerHTML=`<div class="sechead"><h2>Tráfego</h2></div><p class="hint">Nenhuma conta de anúncio ligada a este cliente ainda. O gestor de tráfego liga a conta pela AURIA.</p>`;return}
  const a=d.anterior||{},mesA=trMesNome(a.mes),contas=d.contas||[];
  const cpr=trCpr(d.gasto,d.resultados),cprA=trCpr(a.gasto_periodo,a.resultados_periodo);
  const ativas=contas.filter(x=>x.ativa&&x.modo==="pre_pago"&&x.saldo!=null);
  const saldo=ativas.reduce((s,x)=>s+(+x.saldo||0),0),ritmo=ativas.reduce((s,x)=>s+(+x.media7||0),0);
  const lido=contas.map(x=>x.lido_em).filter(Boolean).sort().pop();
  const plats=d.plataformas||[],diasS=ativas.length&&ritmo>0?saldo/ritmo:null,mesN=trMesNome(d.mes).replace(/^./,x=>x.toUpperCase());
  const vr=+a.resultados_periodo>0?Math.round((d.resultados-a.resultados_periodo)/a.resultados_periodo*100):null;
  trEstiloAba();
  box.innerHTML=`<div class="sechead"><h2>Tráfego</h2><span class="count">${lido?"atualizado "+trHora(lido):""}</span>${trVe()&&typeof trPainel==="function"?`<button class="btn small ghost" id="trAbrePainel" style="margin-left:auto">Abrir painel do tráfego</button>`:""}</div>
    <section class="trf-hero"><div><span>Resultados em ${esc(trMesNome(d.mes))}</span><b data-n="${Math.round(+d.resultados||0)}">${trN(d.resultados)}</b>
      <small class="${vr==null?"":vr>=0?"tra-up":"tra-down"}">${vr==null?"":`${vr>0?"▲":vr<0?"▼":""} ${Math.abs(vr)}% `}<span style="color:var(--muted);font-weight:500">vs mesmo período de ${esc(mesA)}</span></small></div>
      <div class="trf-lado"><div><span>Investido</span><b>${trR(d.gasto)}</b>${trDelta(d.gasto,a.gasto_periodo,null,mesA)}</div>
        <div><span>Custo por resultado</span><b>${cpr==null?"—":trR(cpr)}</b>${cpr==null?"":trDelta(cpr,cprA,true,mesA)}</div>
        <div><span>Saldo pré-pago</span><b style="${diasS!=null&&diasS<2?"color:var(--danger,#d64545)":diasS!=null&&diasS<5?"color:var(--warn)":""}">${ativas.length?trR(saldo):"Cartão"}</b><small class="tr-dl">${diasS!=null?`dura ~${Math.floor(diasS)} dia${Math.floor(diasS)===1?"":"s"} (${trR(ritmo)}/dia)`:ativas.length?"sem gasto nos últimos 7 dias":"sem saldo para acompanhar"}</small></div></div></section>
    ${plats.length>1?`<p class="tr-sub">${plats.map(p=>`<b>${trPLAT[p.plataforma]||esc(p.plataforma)}</b>: ${trR(p.gasto)} · ${trN(p.resultados)} resultados`).join(" &nbsp;·&nbsp; ")}</p>`:""}
    <div class="trf-dias"><span class="tr-sub" style="display:block;margin:0 0 8px">Resultados por dia em ${esc(trMesNome(d.mes))} · passe o mouse</span>${trColsMes({mes:d.mes,hoje:d.ate,dias:d.dias})}</div>
    <p class="tr-sub" style="margin-top:10px">${esc(mesA.replace(/^./,x=>x.toUpperCase()))} inteiro: ${trR(a.gasto)} investidos · ${trN(a.resultados)} resultados${trCpr(a.gasto,a.resultados)!=null?" · "+trR(trCpr(a.gasto,a.resultados))+" por resultado":""}. Resultado = conversas iniciadas + cadastros.</p>
    <div class="trf-contas">${contas.map(ct=>{const s=trSaldo(ct,d.ate);return`<div class="${ct.ativa?"":"off"}"><div><b><small style="color:var(--muted);font-weight:500">CONTA</small> ${esc(String(ct.nome||"").toUpperCase())}</b><small>${trPLAT[ct.plataforma]||esc(ct.plataforma)}${ct.ativa&&ct.plataforma!=="google"?" · hoje "+trR(ct.hoje):""}</small></div>
      <span class="tr-st ${s.cls}"><i></i>${s.txt}</span></div>`}).join("")}</div>`;
  const bp=box.querySelector("#trAbrePainel");if(bp)bp.onclick=()=>trPainel(c.id);
  if(typeof iniAnima==="function")iniAnima(box);
}

/* =================== ABA TRÁFEGO ===================
   Ao vivo: resultados de hoje de cada cliente, hora a hora, contra ontem até a mesma hora (regra do sistema do gestor).
   Atualiza sozinha logo depois de cada leitura do robô (de hora em hora, :27) com cronômetro na tela.
   Filtros: situação, fase (ativo, onboarding, aviso, pausado), segmento e gestor; várias ordenações.
   Quem vê: administrador, coordenação, Tráfego e Head/Sênior. */
// Quem cuida de cada função (verba, estoque, onboarding): fica nos Ajustes do banco, em trafego.funcoes
const trDaFuncao=f=>{const x=S.settings&&S.settings.trafego&&S.settings.trafego.funcoes;return(x&&x[f]&&x[f].pessoas)||[]};
const TR={aba:"hoje",cv:"hoje",pre:0,hq:null,d:null,filtro:"",so:null,fase:"",seg:"",gestor:null,ordem:"prioridade",ord:"gasto",equipe:[],relogio:null,proxima:0,tent:0,buscando:false};
async function trCarregar(){
  const[a,b]=await Promise.all([store.sb.rpc("trafego_painel"),TR.equipe.length?Promise.resolve({data:TR.equipe}):store.sb.rpc("trafego_equipe"),trPausasLer().catch(e=>console.warn("pausas:",e))]);
  if(a.error)throw a.error;TR.d=a.data;TR.em=new Date();TR.equipe=(b&&b.data)||[];
  const tod=(TR.d&&TR.d.clientes)||[];if(TR.d){TR.d.inativos=tod.filter(trCliInativo);TR.d.clientes=tod.filter(c=>!trCliInativo(c))}
  if(TR.fase==="pausado")TR.fase="inativo";
  if(typeof TD!=="undefined"&&!TD.equipe.length)TD.equipe=TR.equipe;
  if(TR.gestor==null){const eu=(typeof glEmail==="function"&&glEmail())||"";TR.gestor=!(S.admin||can("trafego_lider"))&&TR.equipe.some(x=>x.email===eu)&&((TR.d&&TR.d.clientes)||[]).some(c=>String(c.gestor||"").toLowerCase()===eu)?eu:""} // quem não tem carteira (verba, estoque) começa vendo todos
}

/* pausa combinada com data de volta (registrada na Verba ou no painel do cliente): até a véspera o cliente sai da verba,
   das contas críticas, do ao vivo e dos alertas; na data ele volta sozinho. Quem quiser ver filtra "Em pausa combinada". */
const trPausa=id=>{const p=TR.pausas&&TR.pausas[id];return p&&p.volta_em&&p.volta_em>tdHoje()?p:null};
const trPausaTxt=p=>`Pausado até ${trDiaMes(p.volta_em)}${p.texto?` · ${p.texto}`:""}`;
async function trPausasLer(){
  const{data,error}=await store.sb.from("trafego_verba_atend").select("client_id,situacao,texto,por,em,volta_em").in("situacao",["pausa_acordada","resolvida"]).order("em",{ascending:false}).limit(1000);
  if(error)throw error;const m={};(data||[]).forEach(p=>{if(!m[p.client_id])m[p.client_id]=p});TR.pausas=m}

function trSituacao(c,hora){
  const hoje=(c.horas_hoje||[]).reduce((a,b)=>a+(+b||0),0),ont=+c.ontem_ate_agora||0;
  const dias=c.saldo!=null&&+c.media7_prepago>0?(+c.saldo)/(+c.media7_prepago):null;
  const r=(s,m)=>({s,m,hoje,ont,dias,v:ont>0?(hoje-ont)/ont:null});
  const pz=trPausa(c.id);if(pz)return r("pausa",trPausaTxt(pz));
  if(c.problemas&&c.problemas.length)return r("atencao",c.problemas[0]);
  if(dias!=null&&dias<2)return r("atencao",`Saldo acaba ${dias<1?"hoje":"em até 2 dias"} (${trR(c.saldo)})`);
  if(!hoje&&!(+c.gasto_hoje))return r("sem_gasto",null);
  if(!hoje&&hora>=11&&(ont>=2||(+c.res7||0)>=2))return r("atencao",`Gastou ${trR(c.gasto_hoje)} hoje sem nenhum resultado`);
  if(ont>=4&&hoje<ont*.5)return r("abaixo",`Menos da metade de ontem até esta hora (${trN(ont)})`);
  return r("ok",null);
}
const TRSIT={atencao:{r:"Precisa de atenção",o:0,cor:"var(--danger,#d64545)"},abaixo:{r:"Abaixo de ontem",o:1,cor:"var(--warn)"},ok:{r:"Normal",o:2,cor:"var(--ok)"},sem_gasto:{r:"Sem gasto hoje",o:3,cor:"var(--muted)"},pausa:{r:"Em pausa",o:4,cor:"var(--muted)"}};
const TRFASE={ativo:"Ativo",onboarding:"Em onboarding",aviso:"Em aviso",pausado:"Pausado",encerrado:"Encerrado"};
/* cliente pausado ou encerrado não gera pendência no tráfego (saldo, verba, alertas, demandas, situação):
   ele sai das listas e fica só no filtro "Inativos". Ao voltar para ativo, volta tudo sozinho.
   As demandas de offboarding (desligar acessos) continuam aparecendo. */
const TR_INATIVO=["pausado","encerrado"];
const trInativoId=id=>{if(!id)return false;const c=(S.clients||[]).find(x=>x.id===id);return!!c&&TR_INATIVO.includes(c.status)};
const trCliInativo=c=>TR_INATIVO.includes(c.status)||trInativoId(c.id);
const trTodosCli=()=>TR.d?[...(TR.d.clientes||[]),...(TR.d.inativos||[])]:[];
// mudou a situação de um cliente: refaz a separação na hora e as outras listas do tráfego leem de novo
function trSituacaoMudou(){
  if(TR.d){const tod=trTodosCli();TR.d.inativos=tod.filter(trCliInativo);TR.d.clientes=tod.filter(c=>!trCliInativo(c))}
  if(typeof TD!=="undefined")TD.lista=null;if(typeof TO!=="undefined")TO.em=0;
  if(typeof TF!=="undefined"){TF.em=0;if(TF.d)TF.d.clientes=(TF.d.clientes||[]).filter(c=>!trInativoId(c.id))}
  if(typeof TA!=="undefined"){TA.alEm=0;if(TA.al)TA.al=TA.al.filter(a=>!trInativoId(a.client_id))}
}
const TRORD={
  prioridade:["Prioridade (mais crítico primeiro)",(a,b)=>TRSIT[a.s].o-TRSIT[b.s].o||b.hoje-a.hoje],
  resultados:["Mais resultados hoje",(a,b)=>b.hoje-a.hoje],
  queda:["Maior queda contra ontem",(a,b)=>(a.v??9)-(b.v??9)],
  alta:["Maior alta contra ontem",(a,b)=>(b.v??-9)-(a.v??-9)],
  gasto:["Mais investido hoje",(a,b)=>(+b.c.gasto_hoje||0)-(+a.c.gasto_hoje||0)],
  saldo:["Saldo acabando primeiro",(a,b)=>(a.dias??1e9)-(b.dias??1e9)],
  nome:["Nome (A a Z)",(a,b)=>String(a.c.nome).localeCompare(String(b.c.nome))]};

// próxima leitura do robô: :27 de cada hora, das 7h às 23h (Brasília); conta 2 minutos para ele terminar
function trProxima(){
  const SP=-3*3600e3,l=new Date(Date.now()+SP);
  const a=new Date(Date.UTC(l.getUTCFullYear(),l.getUTCMonth(),l.getUTCDate(),l.getUTCHours(),29,0));
  if(a<=l)a.setUTCHours(a.getUTCHours()+1);
  if(a.getUTCHours()<7)a.setUTCHours(7,29,0,0);
  return a.getTime()-SP;
}
const trMMSS=ms=>{const s=Math.max(0,Math.round(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return(h?h+"h ":"")+String(m).padStart(2,"0")+":"+String(x).padStart(2,"0")};
function trRelogio(){
  clearInterval(TR.relogio);if(!TR.proxima||TR.proxima<Date.now()-5e3)TR.proxima=trProxima();
  TR.relogio=setInterval(async()=>{
    if(S.view!=="trafego"){clearInterval(TR.relogio);TR.relogio=null;return}
    const el=$("#traConta"),falta=TR.proxima-Date.now();
    if(falta>0){if(el)el.textContent=trMMSS(falta);return}
    if(TR.buscando||document.hidden)return;TR.buscando=true;if(el)el.textContent="atualizando…";
    const antes=TR.d&&TR.d.robo&&TR.d.robo.fim;
    try{await trCarregar()}catch(e){console.warn(e)}
    TR.buscando=false;
    const mudou=TR.d&&TR.d.robo&&TR.d.robo.fim!==antes;
    if(mudou||++TR.tent>=6){TR.tent=0;TR.proxima=trProxima();if(S.view==="trafego"&&!$(".modal")){const y=window.scrollY;trPinta();window.scrollTo(0,y)}}
    else TR.proxima=Date.now()+60e3;   // o robô ainda está lendo: tenta de novo em 1 minuto
  },1000);
}

function trEstiloAba(){if($("#tra-style"))return;const st=document.createElement("style");st.id="tra-style";st.textContent=`
  .tra-hero{align-items:center}
  .tra-live{display:inline-flex;align-items:center;gap:7px;padding:4px 11px 4px 9px;border-radius:999px;background:color-mix(in srgb,#e5484d 15%,transparent);color:#e5484d;font-size:11px;font-weight:700;letter-spacing:.09em}
  .tra-live i{position:relative;width:8px;height:8px;border-radius:50%;background:#e5484d}
  .tra-live i::after{content:"";position:absolute;inset:0;border-radius:50%;background:#e5484d;animation:traPulse 1.4s ease-out infinite}
  @keyframes traPulse{0%{transform:scale(1);opacity:.6}70%,100%{transform:scale(2.7);opacity:0}}
  .tra-hero h1{margin-top:8px}
  #traConta{font-variant-numeric:tabular-nums;color:var(--text);font-weight:600}
  .tra-hero-num{text-align:right}.tra-hero-num span{display:block;color:var(--muted);font-size:13px}
  .tra-hero-num b{display:block;font-size:clamp(42px,7vw,66px);font-weight:700;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
  .tra-hero-num small{font-size:13px;font-weight:600;color:var(--muted)}
  .tra-up{color:var(--ok)!important}.tra-down{color:var(--danger,#d64545)!important}
  .tra-abas{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 16px}.tra-abas .sp{flex:1}
  .tra-abas button{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:8px 16px;font:inherit;font-size:14px;cursor:pointer}
  .tra-abas button[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}
  .tra-abas-b{display:contents}
  .tra-selo{font-style:normal;margin-left:7px;display:inline-block;min-width:19px;padding:0 6px;border-radius:999px;background:var(--danger,#d64545);color:#fff;font-size:11.5px;font-weight:700;line-height:19px;text-align:center}
  .tra-vista{display:inline-flex;gap:2px;padding:3px;border:1px solid var(--line);border-radius:999px;background:var(--surface);margin:0 0 14px}
  .tra-vista button{border:0;background:transparent;color:var(--muted);border-radius:999px;padding:6px 14px;font:inherit;font-size:13px;font-weight:500;cursor:pointer}
  .tra-vista button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink,#fff)}
  .tra-busca{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;font-size:14px;min-width:220px}
  .tra-kpis .hx-kpi b{font-size:26px}
  .tra-kpis .hx-kpi.on{border-color:var(--text);box-shadow:0 0 0 1px var(--text) inset}
  .tra-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:1px}
  .tra-filtros{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:-2px 0 16px}
  .tra-filtros .in{width:auto;min-width:150px;border-radius:999px;padding:0 12px}
  .tra-filtros a{font-size:13px}
  .tra-area{display:block;width:100%;height:auto;overflow:visible}
  .tra-area .gr{stroke:var(--line);stroke-width:1}
  .tra-area .ax{fill:var(--muted);font-size:11px}
  .tra-area .lh{fill:none;stroke:var(--accent);stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:0}
  .hx-on .tra-area .lh{animation:traDraw 1.3s var(--ease) both}
  @keyframes traDraw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
  .tra-area .lo{fill:none;stroke:var(--muted);stroke-width:1.5;stroke-dasharray:4 5;opacity:.75}
  .tra-area .ar{fill:url(#trGrad);opacity:0;transition:opacity .9s var(--ease) .35s}.hx-on .tra-area .ar{opacity:1}
  .tra-area .pt{fill:var(--accent);stroke:var(--surface);stroke-width:3}
  .tra-area .ping{fill:var(--accent);transform-box:fill-box;transform-origin:center;animation:traPing 1.8s ease-out infinite}
  @keyframes traPing{from{transform:scale(1);opacity:.45}to{transform:scale(3.4);opacity:0}}
  .tra-area .hit{fill:transparent}.tra-area .hit:hover{fill:color-mix(in srgb,var(--accent) 9%,transparent)}
  .tra-leg2{display:flex;gap:16px;font-size:12px;color:var(--muted)}.tra-leg2 i{display:inline-block;width:16px;height:0;border-top:2.5px solid var(--accent);vertical-align:middle;margin-right:6px}
  .tra-leg2 i.o{border-top:1.5px dashed var(--muted)}
  .tra-mcols{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;align-items:end;height:150px}
  .tra-mcols>div{height:100%;display:flex;align-items:flex-end;justify-content:center}
  .tra-mcols i{display:block;width:min(14px,80%);height:0;border-radius:4px 4px 1px 1px;background:color-mix(in srgb,var(--accent) 50%,transparent);transition:height 1s var(--ease),background .15s}
  .hx-on .tra-mcols i{height:max(3px,var(--h))}
  .tra-mcols>div:hover i,.tra-mcols>.hj i{background:var(--accent)}
  .tra-mcols>.fut i{background:var(--surface2);height:3px!important}
  .tra-meixo{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;margin-top:6px;font-size:10.5px;color:var(--muted);text-align:center}
  .tra-mes{display:grid;gap:14px}.tra-mes div{display:flex;flex-direction:column;gap:1px}
  .tra-mes span{font-size:12px;color:var(--muted)}.tra-mes b{font-size:22px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
  .tra-mes small{font-size:12px;color:var(--muted)}
  .tra-sec{display:flex;align-items:baseline;gap:8px;margin:24px 0 10px}.tra-sec h3{margin:0;font-size:17px}.tra-sec span{color:var(--muted);font-size:13px}
  .tra-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(255px,1fr));gap:12px}
  .tra-card{position:relative;display:flex;flex-direction:column;gap:8px;padding:14px 16px 14px 18px;border-radius:var(--r);border:1px solid var(--line);background:var(--surface);box-shadow:var(--card-shadow);color:inherit;font:inherit;text-align:left;cursor:pointer;overflow:hidden;transition:transform .18s var(--ease),border-color .18s;animation:hxIn .45s var(--ease) both}
  .tra-card:hover{transform:translateY(-3px);border-color:var(--accent-line,var(--accent))}
  .tra-card::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--c)}
  .tra-card .t{display:flex;justify-content:space-between;gap:8px;align-items:center}
  .tra-card .t b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tra-pill{font-style:normal;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;white-space:nowrap;background:color-mix(in srgb,var(--c) 15%,transparent);color:var(--c)}
  .tra-tags{display:flex;gap:5px;flex-wrap:wrap;font-size:11px;color:var(--muted)}.tra-tags span{background:var(--surface2);border-radius:999px;padding:2px 8px}
  .tra-tags span.on{color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
  .tra-spark{display:block;width:100%;height:46px}
  .tra-spark .lh{fill:none;stroke:var(--accent);stroke-width:2;stroke-linejoin:round}.tra-spark .ar{fill:url(#trGrad)}.tra-spark .hit{fill:transparent}
  .tra-card .v{display:flex;justify-content:space-between;align-items:flex-end;gap:8px}
  .tra-card .v>b{font-size:28px;font-weight:700;letter-spacing:-.03em;line-height:1;font-variant-numeric:tabular-nums}
  .tra-card .v small{font-size:12px;text-align:right;color:var(--muted);line-height:1.35}
  .trc .tra-card{gap:9px}
  .trc-num{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px 14px}
  .trc-num span{display:block;font-size:11px;color:var(--muted)}.trc-num b{display:block;font-size:15px;font-variant-numeric:tabular-nums;white-space:nowrap}
  .trc-num small{font-size:11px;font-weight:600}
  .tra-perl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}.tra-perl .tra-vista{margin:0}
  .trp-per{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;font-size:13.5px;cursor:pointer}.trp-per b{font-weight:600}
  .cal-pre{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}
  .cal-pre button{border:1px solid var(--line);background:none;color:var(--text);border-radius:999px;padding:6px 11px;font:inherit;font-size:13px;cursor:pointer}.cal-pre button[aria-pressed=true]{background:var(--text);color:var(--bg);border-color:var(--text)}
  .cal-ms{display:grid;grid-template-columns:1fr 1fr;gap:20px}
  .cal-m header{display:flex;align-items:center;justify-content:center;height:32px;position:relative;font-size:14px;font-weight:600}
  .cal-m header button{position:absolute;top:0;border:1px solid var(--line);background:none;color:var(--text);border-radius:50%;width:32px;height:32px;cursor:pointer;font-size:16px;line-height:1}
  .cal-m header button:first-child{left:0}.cal-m header button:last-child{right:0}.cal-m .so-cel{display:none}
  .cal-g{display:grid;grid-template-columns:repeat(7,1fr);row-gap:2px;margin-top:6px;text-align:center;font-size:13px}.cal-g span{font-size:11px;color:var(--muted);padding:4px 0}
  .cal-g button{border:0;background:none;color:var(--text);font:inherit;height:34px;cursor:pointer;border-radius:8px;font-variant-numeric:tabular-nums}
  .cal-g button:hover{background:var(--surface2)}.cal-g button:disabled{opacity:.3;cursor:default;background:none}
  .cal-g button.in{background:color-mix(in srgb,var(--accent) 16%,transparent);border-radius:0}.cal-g button.pt{background:var(--accent);color:#fff}
  @media(max-width:620px){.cal-ms{grid-template-columns:1fr}.cal-m:first-child{display:none}.cal-m .so-cel{display:block}}
  .trc-saldo{height:5px;border-radius:var(--r-sm,10px);background:var(--surface2);overflow:hidden}.trc-saldo i{display:block;height:100%;border-radius:var(--r-sm,10px)}
  .trc-pe{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tra-ind{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
  @media(max-width:800px){.tra-ind{grid-template-columns:repeat(2,minmax(0,1fr))}.tra-hero-num{text-align:left}}
  .tra-ind div{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:var(--r-md,14px);padding:10px 14px;box-shadow:var(--card-shadow)}
  .tra-ind span{display:block;font-size:12px;color:var(--muted)}.tra-ind b{display:block;font-size:22px}
  .tra-ind .perigo b{color:var(--danger,#d64545)}.tra-ind .aviso b{color:var(--warn)}
  .tra-box{border:1px solid var(--line);background:var(--surface);border-radius:var(--r);padding:14px 16px;margin-bottom:14px;box-shadow:var(--card-shadow)}
  .tra-tab{width:100%;border-collapse:collapse;font-size:14px}
  .tra-tab th{text-align:left;font-size:12px;color:var(--muted);font-weight:600;padding:8px;border-bottom:1px solid var(--line);white-space:nowrap;cursor:pointer;user-select:none}
  .tra-tab th[aria-sort]{color:var(--text)}
  .tra-tab td{padding:9px 8px;border-bottom:1px solid var(--line);white-space:nowrap}
  .tra-tab td.n,.tra-tab th.n{text-align:right;font-variant-numeric:tabular-nums}
  .tra-tab tbody tr{cursor:pointer}.tra-tab tbody tr:hover{background:var(--surface2)}
  .tra-tab small{color:var(--muted)}.tra-tab .bom{color:var(--ok)}.tra-tab .ruim{color:var(--danger,#d64545)}.tra-tab .aviso{color:var(--warn)}
  @media (prefers-reduced-motion:reduce){.tra-live i::after,.tra-area .ping{animation:none}.hx-on .tra-area .lh{animation:none}}`;document.head.appendChild(st)}

// Abas na ordem do dia do gestor. O número vermelho mostra onde tem coisa para resolver:
// (as demandas de todas as equipes ficam em demandas.js, no menu principal) · Verba = saldo crítico, acabou ou cartão falhou
// Estoque = lojas do dia (ou atrasadas) sem baixa · Agentes = sugestões esperando o Head/Sênior decidir.
const TRABAS=[["hoje","Hoje"],["clientes","Clientes"],["financeiro","Verba"],["estoque","Estoque"],["google","Google"],["agentes","Agentes"],["whatsapp","WhatsApp"],["operacao","Operação"]];
function trSelos(){const s={};
  try{if(typeof TF!=="undefined"&&TF.d&&typeof tfCalc==="function")s.financeiro=(TF.d.clientes||[]).map(c=>tfCalc(c,TF.d)).filter(x=>tfPassa(x,"urgentes")).length}catch(e){}
  try{if(typeof TE!=="undefined"&&TE.d){const hd=teDiaHoje();s.estoque=(TE.d.lojas||[]).filter(l=>!l.baixa&&l.dia&&l.dia<=hd).length;
      s.google=(TE.d.gmn||[]).map(teGEstado).filter(x=>x.e!=="em_dia").length}}catch(e){}
  try{if(typeof TA!=="undefined"&&TA.d&&tdLider())s.agentes=(TA.d.sugestoes||[]).filter(x=>!x.decisao).length}catch(e){}
  try{if(typeof TW!=="undefined"&&TW.d)s.whatsapp=twSelo()}catch(e){}
  return s}
function trAbasPinta(){const b=$("#traAbasB");if(!b)return;const s=trSelos();
  b.innerHTML=TRABAS.map(([k,r])=>`<button data-tra="${k}" aria-pressed="${TR.aba===k}">${r}${s[k]?`<i class="tra-selo" title="pede ação">${s[k]}</i>`:""}</button>`).join("");
  b.querySelectorAll("[data-tra]").forEach(x=>x.onclick=()=>{TR.aba=x.dataset.tra;TR.so=null;if(typeof TD!=="undefined")TD.foco=null;trPinta()})}
// carrega em segundo plano o que falta para os números das abas (no máximo a cada 5 minutos)
function trPreCarrega(){if(Date.now()-TR.pre<5*60e3)return;TR.pre=Date.now();
  const j=[];
  if(typeof TD!=="undefined"&&!TD.lista&&typeof tdCarregar==="function")j.push(tdCarregar());
  if(typeof TF!=="undefined"&&!TF.d&&typeof tfCarregar==="function")j.push(tfCarregar());
  if(typeof TE!=="undefined"&&!TE.d&&typeof teCarregar==="function")j.push(teCarregar());
  if(typeof TA!=="undefined"&&!TA.d&&typeof taCarregar==="function"&&tdLider())j.push(taCarregar());
  if(j.length)Promise.allSettled(j).then(()=>{if(S.view==="trafego")trAbasPinta()})}

async function renderTrafego(aba){
  if(aba==="demandas")return renderDemandas();   // avisos e lembretes antigos ainda chamam por aqui
  flushTimers();S.view="trafego";S.fichaId=null;if(aba)TR.aba=aba;if(TR.aba==="vivo"){TR.aba="clientes";TR.cv="hoje"}renderTop();$("#layer").innerHTML="";trEstilo();trEstiloAba();
  const m=$("#main");
  if(!TR.d||Date.now()-TR.em>5*60e3){if(!TR.d)m.innerHTML=`<div class="hx-skel"><i></i><i></i><i></i></div>`;
    try{await trCarregar()}catch(e){console.error(e);m.innerHTML=`<div class="empty"><strong>Não foi possível carregar o tráfego</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="trafego")return;
  if(!TR.d){m.innerHTML=`<div class="empty"><strong>Seu login não tem acesso ao tráfego</strong></div>`;return}
  trPinta();trRelogio();
}
function trPinta(){
  const m=$("#main"),d=TR.d,rb=d.robo,hora=+d.hora;
  if(!TR.proxima)TR.proxima=trProxima();
  const todos=(d.clientes||[]).filter(c=>+c.contas>0).map(c=>trSituacao(c,hora));
  const hoje=todos.reduce((a,x)=>a+x.hoje,0),ont=todos.reduce((a,x)=>a+x.ont,0),v=ont>0?Math.round((hoje-ont)/ont*100):null;
  if(TR.aba==="vivo"){TR.aba="clientes";TR.cv="hoje"}
  m.innerHTML=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="trGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style="stop-color:var(--accent);stop-opacity:.38"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient></defs></svg>
    <section class="hx-hero tra-hero"><div>
      <span class="tra-live"><i></i>AO VIVO</span>
      <h1>Tráfego <span>pago</span></h1>
      <p class="hx-sub">${rb?`Atualizado às ${new Date(rb.fim||rb.inicio).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}`:"Aguardando a primeira leitura"} · próxima atualização em <b id="traConta">${trMMSS(TR.proxima-Date.now())}</b></p>
      <p class="hx-hoje" style="margin-top:4px">Meta e Google, de hora em hora</p></div>
      <div class="tra-hero-num"><span>Resultados hoje</span><b data-n="${Math.round(hoje)}">${trN(hoje)}</b>
        <small class="${v==null?"":v>=0?"tra-up":"tra-down"}">${v==null?"":`${v>0?"▲":v<0?"▼":""} ${Math.abs(v)}% `}<span style="color:var(--muted);font-weight:500">contra ontem até agora (${trN(ont)})</span></small></div></section>
    <div class="tra-abas"><span class="tra-abas-b" id="traAbasB"></span><span class="sp"></span>
      <input class="tra-busca" id="traBusca" placeholder="Buscar cliente" value="${esc(TR.filtro)}"></div>
    <div id="tdFoco"></div><div id="traCorpo"></div>`;
  trAbasPinta();trPreCarrega();
  const bu=$("#traBusca");bu.oninput=()=>{TR.filtro=bu.value;trCorpo()};
  if(typeof iniAnima==="function")iniAnima(m.querySelector(".tra-hero"));
  trCorpo();
}
function trLista(){const f=TR.filtro.trim().toLowerCase();return(TR.d.clientes||[]).filter(c=>!f||String(c.nome).toLowerCase().includes(f))}
function trCorpo(){
  const el=$("#traCorpo");if(!el)return;
  if(typeof tdFocoPinta==="function")tdFocoPinta();
  if(TR.aba==="hoje"){if(typeof trTelaHoje==="function")trTelaHoje(el);return}
  if(TR.aba==="estoque"||TR.aba==="google"){el.classList.remove("hx-on");if(typeof trTelaEstoque==="function")trTelaEstoque(el);return}
  if(TR.aba==="agentes"){el.classList.remove("hx-on");if(typeof trTelaAgentes==="function")trTelaAgentes(el);return}
  if(TR.aba==="operacao"){el.classList.remove("hx-on");if(typeof trTelaOperacao==="function")trTelaOperacao(el);return}
  if(TR.aba==="whatsapp"){el.classList.remove("hx-on");if(typeof trTelaWhatsapp==="function")trTelaWhatsapp(el);return}
  if(TR.aba==="financeiro"){el.classList.remove("hx-on");if(typeof trTelaFinanceiro==="function")trTelaFinanceiro(el);return}
  el.classList.remove("hx-on");
  if(TR.aba!=="clientes"){TR.aba="clientes";TR.cv="hoje"}
  const mes=TR.cv==="mes";
  el.innerHTML=`<div class="tra-perl"><div class="tra-vista" role="group" aria-label="Período"><button data-cv="hoje" aria-pressed="${!mes}">Hoje, ao vivo</button><button data-cv="mes" aria-pressed="${mes}">Por período</button></div>${mes?`<button class="trp-per" id="trPer">📅 <b>${esc(trPer().r)}</b> · ${trPerDatas(trPer().de,trPer().ate)} ▾</button>`:""}</div>`+(mes?trTelaClientes():trTelaVivo());
  const pb=el.querySelector("#trPer");if(pb)pb.onclick=trPerAbrir;
  el.querySelectorAll("[data-cv]").forEach(b=>b.onclick=()=>{TR.cv=b.dataset.cv;TR.so=null;trCorpo()});
  el.querySelectorAll("[data-cli]").forEach(b=>b.onclick=()=>trPainel(b.dataset.cli));
  el.querySelectorAll("[data-so]").forEach(b=>b.onclick=()=>{TR.so=TR.so===b.dataset.so||!b.dataset.so?null:b.dataset.so;trCorpo()});
  el.querySelectorAll("[data-ord]").forEach(b=>b.onclick=()=>{TR.ord=b.dataset.ord;trCorpo()});
  [["#trFase","fase"],["#trSeg","seg"],["#trGestor","gestor"],["#trOrdem","ordem"],["#trOrdemC","ordc"]].forEach(([s,k])=>{const x=el.querySelector(s);if(x)x.onchange=()=>{TR[k]=x.value;trCorpo()}});
  const lp=el.querySelector("#trLimpa");if(lp)lp.onclick=e=>{e.preventDefault();Object.assign(TR,{so:null,fase:"",seg:"",gestor:"",filtro:""});const b=$("#traBusca");if(b)b.value="";trCorpo()};
  if(typeof iniAnima==="function")iniAnima(el);
}

// ---------- gráficos ----------
function trArea(hoje,ontem,agora){
  const W=720,H=210,B=24,T=14,max=Math.max(4,...hoje,...ontem),x=i=>i*W/23,y=v=>H-B-(v/max)*(H-B-T);
  const pts=a=>a.map((v,i)=>`${x(i).toFixed(1)},${y(+v||0).toFixed(1)}`);
  const ph=pts(hoje.slice(0,agora+1)),po=pts(ontem);
  const grid=[.5,1].map(f=>`<line class="gr" x1="0" x2="${W}" y1="${y(max*f)}" y2="${y(max*f)}" stroke-dasharray="2 6"/><text class="ax" x="0" y="${y(max*f)-5}">${trN(max*f)}</text>`).join("");
  const ax=[0,3,6,9,12,15,18,21].map(i=>`<text class="ax" x="${x(i)}" y="${H-6}" text-anchor="${i?"middle":"start"}">${String(i).padStart(2,"0")}h</text>`).join("");
  const hit=hoje.map((v,i)=>`<rect class="hit" x="${(x(i)-W/46).toFixed(1)}" y="0" width="${(W/23).toFixed(1)}" height="${H-B}" data-tip="${String(i).padStart(2,"0")}h · hoje ${i>agora?"—":trN(v)} · ontem ${trN(ontem[i])}"/>`).join("");
  const ult=ph.length?ph[ph.length-1].split(","):null;
  return`<svg class="tra-area" viewBox="0 0 ${W} ${H}" role="img" aria-label="Resultados por hora: hoje e ontem">
    ${grid}<line class="gr" x1="0" x2="${W}" y1="${H-B}" y2="${H-B}"/>${ax}
    <polyline class="lo" points="${po.join(" ")}"/>
    ${ph.length>1?`<path class="ar" d="M${ph[0]} L${ph.join(" L")} L${x(agora).toFixed(1)},${H-B} L0,${H-B} Z"/><polyline class="lh" pathLength="1" points="${ph.join(" ")}"/>`:""}
    ${ult?`<circle class="ping" cx="${ult[0]}" cy="${ult[1]}" r="5"/><circle class="pt" cx="${ult[0]}" cy="${ult[1]}" r="5"/>`:""}
    ${hit}</svg>`;
}
function trSpark(horas,agora){
  const W=200,H=46,max=Math.max(2,...horas),x=i=>i*W/23,y=v=>H-2-(v/max)*(H-6);
  const ph=horas.slice(0,agora+1).map((v,i)=>`${x(i).toFixed(1)},${y(+v||0).toFixed(1)}`);
  const hit=horas.map((v,i)=>i>agora?"":`<rect class="hit" x="${(x(i)-W/46).toFixed(1)}" y="0" width="${(W/23).toFixed(1)}" height="${H}" data-tip="${String(i).padStart(2,"0")}h · ${trN(v)} resultado${+v===1?"":"s"}"/>`).join("");
  return`<svg class="tra-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <line x1="0" x2="${W}" y1="${H-1}" y2="${H-1}" stroke="var(--line)"/>
    ${ph.length>1?`<path class="ar" d="M${ph[0]} L${ph.join(" L")} L${x(agora).toFixed(1)},${H} L0,${H} Z"/><polyline class="lh" vector-effect="non-scaling-stroke" points="${ph.join(" ")}"/>`:""}${hit}</svg>`;
}
function trColsMes(d){
  const ini=String(d.mes),hoje=String(d.hoje),ult=new Date(+ini.slice(0,4),+ini.slice(5,7),0).getDate();
  const mapa=Object.fromEntries((d.dias||[]).filter(x=>x.dia>=ini).map(x=>[x.dia,x]));
  const lista=[];for(let i=1;i<=ult;i++){const k=ini.slice(0,8)+String(i).padStart(2,"0");lista.push({k,i,x:mapa[k]})}
  const max=Math.max(1,...lista.map(o=>+(o.x&&o.x.resultados)||0));
  return`<div class="tra-mcols">${lista.map(o=>{const r=+(o.x&&o.x.resultados)||0,fut=o.k>hoje;
    return`<div class="${fut?"fut":o.k===hoje?"hj":""}" ${fut?"":`data-tip="${trDiaMes(o.k)}${o.k===hoje?" (até agora)":""}: ${trN(r)} resultados · ${trR(o.x&&o.x.gasto)} investidos"`}><i style="--h:${(r*100/max).toFixed(1)}%"></i></div>`}).join("")}</div>
    <div class="tra-meixo">${lista.map(o=>`<span>${o.i===1||o.i%5===0?o.i:""}</span>`).join("")}</div>`;
}
function trRosca(cont,total){
  const R=56,C=2*Math.PI*R;let off=0;
  const arcs=["atencao","abaixo","ok","sem_gasto"].filter(s=>cont[s]).map(s=>{const len=cont[s]/total*C;
    const a=`<circle class="hx-arc" r="${R}" cx="70" cy="70" stroke="${TRSIT[s].cor}" data-len="${len.toFixed(1)}" data-c="${C.toFixed(1)}" stroke-dasharray="0 ${C.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" data-tip="${TRSIT[s].r}: ${cont[s]}" data-so="${s}"/>`;off+=len;return a}).join("");
  return`<div class="hx-dwrap"><div class="hx-donut"><svg viewBox="0 0 140 140" role="img" aria-label="Clientes por situação"><circle r="${R}" cx="70" cy="70" class="hx-track"/>${arcs}</svg>
    <div class="hx-dc"><b data-n="${total}">${total}</b><span>clientes</span></div></div>
    <ul class="hx-leg">${["atencao","abaixo","ok","sem_gasto"].map(s=>`<li class="lk" data-so="${s}"><i style="background:${TRSIT[s].cor}"></i>${TRSIT[s].r}<b>${cont[s]||0}</b></li>`).join("")}</ul></div>`;
}

function trFiltrados(){
  const d=TR.d,hora=+d.hora,f=TR.filtro.trim().toLowerCase();
  return((TR.fase==="inativo"?d.inativos:d.clientes)||[]).filter(c=>+c.contas>0)
    .filter(c=>(!f||String(c.nome).toLowerCase().includes(f))&&(!TR.fase||TR.fase==="inativo"||(TR.fase==="pausa"?!!trPausa(c.id):c.fase===TR.fase))&&(!TR.seg||(c.segmento||"outros")===TR.seg)
      &&(!TR.gestor||(TR.gestor==="sem"?!c.gestor:String(c.gestor||"").toLowerCase()===TR.gestor)))
    .map(c=>({c,...trSituacao(c,hora)})).filter(x=>TR.fase==="pausa"||x.s!=="pausa");
}
function trTelaVivo(){
  const d=TR.d,hora=+d.hora,mesA=trMesNome(d.mes_anterior);
  const base=trFiltrados(),cont={};base.forEach(x=>cont[x.s]=(cont[x.s]||0)+1);
  const vis=(TR.so?base.filter(x=>x.s===TR.so):base).sort((TRORD[TR.ordem]||TRORD.prioridade)[1]);
  const hh=Array(24).fill(0),ho=Array(24).fill(0);base.forEach(x=>(x.c.horas_hoje||[]).forEach((v,i)=>{hh[i]+=+v||0;ho[i]+=+(x.c.horas_ontem||[])[i]||0}));
  const g=base.reduce((a,x)=>a+(+x.c.gasto||0),0),r=base.reduce((a,x)=>a+(+x.c.resultados||0),0);
  const ga=base.reduce((a,x)=>a+(+x.c.gasto_ant_periodo||0),0),ra=base.reduce((a,x)=>a+(+x.c.res_ant_periodo||0),0);
  const todosCli=(d.clientes||[]).filter(c=>+c.contas>0),segs=[...new Set(todosCli.map(c=>c.segmento||"outros"))];
  const filtrou=TR.so||TR.fase||TR.seg||TR.gestor||TR.filtro;
  const opt=(v,t,sel)=>`<option value="${esc(v)}" ${sel===v?"selected":""}>${esc(t)}</option>`;
  const nf=k=>k==="inativo"?(d.inativos||[]).filter(c=>+c.contas>0).length:todosCli.filter(c=>k==="pausa"?trPausa(c.id):c.fase===k).length;
  return`<div class="hx-kpis tra-kpis">
      <button class="hx-kpi ${!TR.so?"on":""}" data-so=""><span>Clientes no filtro</span><b data-n="${base.length}">${base.length}</b></button>
      ${["atencao","abaixo","ok","sem_gasto"].map(s=>`<button class="hx-kpi ${TR.so===s?"on":""}" data-so="${s}"><span><i class="tra-dot" style="background:${TRSIT[s].cor}"></i>${TRSIT[s].r}</span><b data-n="${cont[s]||0}" style="${s==="atencao"&&cont[s]?"color:var(--danger,#d64545)":s==="abaixo"&&cont[s]?"color:var(--warn)":""}">${cont[s]||0}</b></button>`).join("")}
    </div>
    <div class="tra-filtros">
      <select class="in" id="trFase">${opt("","Todas as fases",TR.fase)}${["ativo","onboarding","aviso"].map(k=>opt(k,`${TRFASE[k]} (${nf(k)})`,TR.fase)).join("")}${opt("pausa",`Em pausa combinada (${nf("pausa")})`,TR.fase)}${opt("inativo",`Inativos: pausados e encerrados (${nf("inativo")})`,TR.fase)}</select>
      <select class="in" id="trSeg">${opt("","Todos os segmentos",TR.seg)}${segs.map(k=>opt(k,(typeof SEGMENTOS!=="undefined"&&SEGMENTOS[k])||k,TR.seg)).join("")}</select>
      <select class="in" id="trGestor">${opt("","Todos os gestores",TR.gestor)}${TR.equipe.map(p=>opt(p.email,p.nome,TR.gestor)).join("")}${opt("sem","Sem gestor",TR.gestor)}</select>
      <select class="in" id="trOrdem">${Object.entries(TRORD).map(([k,[t]])=>opt(k,"Ordenar: "+t,TR.ordem)).join("")}</select>
      ${filtrou?`<a href="#" id="trLimpa">Limpar filtros</a>`:""}
    </div>
    <div class="hx-grid"><div class="hx-main">
      <section class="hx-card"><header><h3>Hoje, hora a hora</h3><span class="tra-leg2"><span><i></i>hoje</span><span><i class="o"></i>ontem</span></span></header>${trArea(hh,ho,hora)}</section>
      <section class="hx-card"><header><h3>Resultados por dia em ${esc(trMesNome(d.mes))}</h3><span class="count">toda a carteira · passe o mouse</span></header>${trColsMes(d)}</section>
    </div><aside class="hx-side">
      <section class="hx-side-card"><header><h3>Carteira agora</h3></header>${base.length?trRosca(cont,base.length):`<p class="hint">Nenhum cliente no filtro.</p>`}</section>
      <section class="hx-side-card"><header><h3>${esc(trMesNome(d.mes).replace(/^./,x=>x.toUpperCase()))} até agora</h3><span class="count">${filtrou?"no filtro":"toda a carteira"}</span></header>
        <div class="tra-mes">
          <div><span>Investido</span><b>${trR(g)}</b>${trDelta(g,ga,null,mesA)}</div>
          <div><span>Resultados</span><b>${trN(r)}</b>${trDelta(r,ra,false,mesA)}</div>
          <div><span>Custo por resultado</span><b>${r?trR(g/r):"—"}</b>${r&&ra?trDelta(g/r,ga/ra,true,mesA):""}</div>
        </div></section>
    </aside></div>
    <div class="tra-sec"><h3>Clientes</h3><span>${vis.length}${TR.so?" · "+TRSIT[TR.so].r.toLowerCase():""} · ${TRORD[TR.ordem][0].toLowerCase()}</span></div>
    ${vis.length?`<div class="tra-cards">${vis.map((x,i)=>{const c=x.c,ult=(c.horas_hoje||[]).map((v,j)=>+v>0?j:-1).filter(j=>j>=0).pop(),v=x.v==null?null:Math.round(x.v*100);
      return`<button class="tra-card" style="--c:${TRSIT[x.s].cor};animation-delay:${Math.min(i,20)*25}ms" data-cli="${esc(c.id)}">
        <div class="t"><b>${esc(c.nome)}</b><em class="tra-pill">${TRSIT[x.s].r}</em></div>
        <div class="tra-tags">${c.fase&&c.fase!=="ativo"?`<span class="on">${esc(TRFASE[c.fase]||c.fase)}</span>`:""}<span>${esc((typeof SEGMENTOS!=="undefined"&&SEGMENTOS[c.segmento||"outros"])||c.segmento||"")}</span>${ult!=null?`<span>último ${String(ult).padStart(2,"0")}h</span>`:""}${x.dias!=null&&x.dias<5?`<span>saldo ~${Math.floor(x.dias)}d</span>`:""}</div>
        ${trSpark(c.horas_hoje||Array(24).fill(0),hora)}
        <div class="v"><b>${trN(x.hoje)}</b><small>${x.m?`<span class="${x.s==="atencao"?"tra-down":""}" style="${x.s==="abaixo"?"color:var(--warn)":""}">${esc(x.m)}</span>`:x.s==="sem_gasto"?"sem gasto hoje":v==null?"ontem até agora: 0":`<span class="${v>0?"tra-up":v<0?"tra-down":""}">${v>0?"▲":v<0?"▼":""} ${Math.abs(v)}%</span><br>contra ontem (${trN(x.ont)})`}</small></div></button>`}).join("")}</div>`:`<div class="empty"><strong>Nenhum cliente aqui</strong>Troque os filtros acima.</div>`}
    <p class="hint" style="margin-top:14px">Resultado = conversas iniciadas + cadastros (leads). A comparação é com ontem até a mesma hora. Vermelho: conta com problema, saldo acabando ou gasto sem resultado depois das 11h. Amarelo: menos da metade de ontem até agora. Clique num cliente para abrir a ficha.</p>`;
}

/* Período da aba Clientes, como no Gerenciador do Meta: atalhos ou duas datas no calendário. A escolha fica guardada para a pessoa neste navegador.
   A comparação é com o período anterior do mesmo tamanho (este mês: os mesmos dias do mês passado). "Últimos N dias" não conta hoje, como no Meta. */
const trMesSoma=(iso,n)=>{const d=new Date(Date.UTC(+iso.slice(0,4),+iso.slice(5,7)-1+n,1));return d.toISOString().slice(0,10)};
const trMesFim=iso=>tdSomaDias(trMesSoma(iso,1),-1);
const trDiasEntre=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
const trPerDatas=(a,b)=>{const f=x=>trDiaMes(x)+(String(x).slice(0,4)!==tdHoje().slice(0,4)?"/"+String(x).slice(2,4):"");return a===b?f(a):`${f(a)} a ${f(b)}`};
const TRPER=[["hoje","Hoje",h=>[h,h]],["ontem","Ontem",h=>[tdSomaDias(h,-1),tdSomaDias(h,-1)]],
  ...[7,14,28,30].map(n=>["u"+n,`Últimos ${n} dias`,h=>[tdSomaDias(h,-n),tdSomaDias(h,-1)]]),
  ["semana","Esta semana",h=>[trSegunda(h),h]],["semana_p","Semana passada",h=>[tdSomaDias(trSegunda(h),-7),tdSomaDias(trSegunda(h),-1)]],
  ["mes","Este mês",h=>[trMesSoma(h,0),h]],["mes_p","Mês passado",h=>[trMesSoma(h,-1),trMesFim(trMesSoma(h,-1))]]];
const trSegunda=h=>tdSomaDias(h,-((new Date(h+"T12:00:00Z").getUTCDay()+6)%7));
const trPerChave=()=>"auriaTrPeriodo:"+((typeof glEmail==="function"&&glEmail())||"");
function trPer(){
  if(!TR.per){try{TR.per=JSON.parse(localStorage.getItem(trPerChave()))}catch(e){}if(!TR.per||!TR.per.k)TR.per={k:"mes"}}
  const h=tdHoje(),p=TRPER.find(x=>x[0]===TR.per.k);
  if(!p&&!(TR.per.de&&TR.per.ate))TR.per={k:"mes"};
  const q=p||(TR.per.k==="mes"?TRPER.find(x=>x[0]==="mes"):null),[de,ate]=q?q[2](h):[TR.per.de,TR.per.ate],k=q?q[0]:"livre";
  let de2=null,ate2=null;
  if(k==="mes"){de2=trMesSoma(h,-1);const f=trMesFim(de2);ate2=de2.slice(0,8)+h.slice(8,10);if(ate2>f)ate2=f}
  else if(k==="mes_p"){de2=trMesSoma(de,-1);ate2=trMesFim(de2)}
  else if(k==="semana"){de2=tdSomaDias(de,-7);ate2=tdSomaDias(ate,-7)}
  else if(k!=="hoje"){const n=trDiasEntre(de,ate)+1;ate2=tdSomaDias(de,-1);de2=tdSomaDias(de,-n)}   // hoje ainda está no meio: a comparação justa é a do ao vivo
  return{k,r:q?q[1]:"Personalizado",de,ate,de2,ate2};
}
async function trPerLer(p,ch){
  TR.perBusca=ch;
  try{const{data,error}=await store.sb.rpc("trafego_periodo",{p_de:p.de,p_ate:p.ate,p_de2:p.de2,p_ate2:p.ate2});if(error)throw error;
    if(TR.perBusca!==ch)return;TR.perD={ch,...(data||{clientes:{}})}}
  catch(e){if(TR.perBusca!==ch)return;console.error(e);TR.perD={ch,erro:String(e&&e.message||e),clientes:{}}}
  TR.perBusca=null;if(S.view==="trafego"&&TR.aba==="clientes"&&TR.cv==="mes")trCorpo();
}
function trPerAbrir(){
  const h=tdHoje(),at=trPer(),min=Object.values((TR.perD&&TR.perD.desde)||{}).sort()[0]||null;
  let k=at.k,de=at.de,ate=at.ate,mes=trMesSoma(ate,0);
  const w=modal(`<h2>Período</h2><div class="cal-pre" id="calPre"></div><div class="cal-ms" id="calMs"></div>
    <div class="foot"><span id="calTx" style="flex:1;font-size:13.5px"></span><button class="btn ghost" id="calX">Cancelar</button><button class="btn primary" id="calOk">Atualizar</button></div>`);
  const mesHtml=(m,i)=>{const n=+trMesFim(m).slice(8,10),v=(new Date(m+"T12:00:00Z").getUTCDay()+6)%7,t=trMesNome(m);
    return`<div class="cal-m"><header><button data-an aria-label="Mês anterior" class="${i?"so-cel":""}">‹</button>${t.replace(/^./,x=>x.toUpperCase())} ${m.slice(0,4)}${i?`<button data-pr aria-label="Próximo mês" ${trMesSoma(m,1)>h?"disabled":""}>›</button>`:"<button hidden></button>"}</header>
      <div class="cal-g">${["S","T","Q","Q","S","S","D"].map(x=>`<span>${x}</span>`).join("")}${"<i></i>".repeat(v)}${Array.from({length:n},(_,j)=>{const d=m.slice(0,8)+String(j+1).padStart(2,"0");
        return`<button data-d="${d}" class="${d===de||d===ate?"pt":ate&&d>de&&d<ate?"in":""}" ${d>h||(min&&d<min)?"disabled":""}>${j+1}</button>`}).join("")}</div></div>`};
  const pinta=()=>{
    $("#calPre",w).innerHTML=TRPER.map(([c,r])=>`<button data-k="${c}" aria-pressed="${k===c}">${r}</button>`).join("");
    $("#calMs",w).innerHTML=mesHtml(trMesSoma(mes,-1),0)+mesHtml(mes,1);
    $("#calTx",w).textContent=ate?trPerDatas(de,ate):`${trDiaMes(de)} até… escolha o último dia`;$("#calOk",w).disabled=!ate;
    w.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>{k=b.dataset.k;[de,ate]=TRPER.find(x=>x[0]===k)[2](h);mes=trMesSoma(ate,0);pinta()});
    w.querySelectorAll("[data-an]").forEach(b=>b.onclick=()=>{mes=trMesSoma(mes,-1);pinta()});
    w.querySelectorAll("[data-pr]").forEach(b=>b.onclick=()=>{mes=trMesSoma(mes,1);pinta()});
    w.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{const d=b.dataset.d;k="livre";
      if(ate||d<de){de=d;ate=null}else ate=d;pinta()})};
  pinta();$("#calX",w).onclick=()=>w.remove();
  $("#calOk",w).onclick=()=>{TR.per=k==="livre"?{k,de,ate}:{k};try{localStorage.setItem(trPerChave(),JSON.stringify(TR.per))}catch(e){}w.remove();trCorpo()};
}

// Clientes: um cartão por cliente com o resumo do período; clicar abre o painel do cliente
const TRORDC={
  atencao:["Precisa de atenção primeiro",(a,b)=>(a.x?TRSIT[a.x.s].o:5)-(b.x?TRSIT[b.x.s].o:5)||(+b.c.gasto||0)-(+a.c.gasto||0)],
  gasto:["Mais investido no período",(a,b)=>(+b.c.gasto||0)-(+a.c.gasto||0)],
  res:["Mais resultados no período",(a,b)=>(+b.c.resultados||0)-(+a.c.resultados||0)],
  cpr:["Custo por resultado mais alto",(a,b)=>(b.cpr??-1)-(a.cpr??-1)],
  queda:["Maior queda contra o período anterior",(a,b)=>(a.vr??9)-(b.vr??9)],
  saldo:["Saldo acabando primeiro",(a,b)=>(a.dias??1e9)-(b.dias??1e9)],
  dem:["Mais demandas abertas",(a,b)=>b.dem-a.dem],
  nome:["Nome (A a Z)",(a,b)=>String(a.c.nome).localeCompare(String(b.c.nome))]};
function trTelaClientes(){
  const d=TR.d,hora=+d.hora,f=TR.filtro.trim().toLowerCase(),hoje=tdHoje();
  const P=trPer(),ch=[P.de,P.ate,P.de2,P.ate2,+TR.em].join("|"),pd=TR.perD;
  if(!pd||pd.ch!==ch){if(TR.perBusca!==ch)trPerLer(P,ch);if(!pd||pd.erro||pd.ch.split("|").slice(0,4).join()!==ch.split("|").slice(0,4).join())return`<div class="hx-skel"><i></i><i></i></div>`}
  else if(pd.erro)return`<div class="empty"><strong>Não foi possível ler este período</strong>${esc(pd.erro)}</div>`;
  // o Google começou a ser lido depois do Meta: sem os números dos dois lados, a comparação enganaria
  const ini=Object.entries(pd.desde||{}),falta=ini.filter(([,x])=>x>P.de),compara=!!P.de2&&!ini.some(([,x])=>x>P.de2);
  const num=c=>{const n=(pd.clientes||{})[c.id]||{};return{...c,gasto:+n.g||0,resultados:+n.r||0,gasto_ant_periodo:compara?+n.g2||0:0,res_ant_periodo:compara?+n.r2||0:0}};
  if(typeof TD!=="undefined"&&!TD.lista&&!TR.carregandoTD){TR.carregandoTD=true;tdCarregar().then(()=>{TR.carregandoTD=false;if(S.view==="trafego"&&TR.aba==="clientes")trCorpo()}).catch(()=>{TR.carregandoTD=false})}
  const abertas=id=>(TD.lista||[]).filter(x=>tdAberta(x)&&(!x.aparece_em||x.aparece_em<=hoje)&&(x.client_id===id||(!x.client_id&&(x.passos||[]).some(s=>s.client_id===id&&!s.feito)))).length;
  const todos=(d.clientes||[]);
  const base=((TR.fase==="inativo"?d.inativos:todos)||[]).filter(c=>(!f||String(c.nome).toLowerCase().includes(f))&&(!TR.fase||TR.fase==="inativo"||(TR.fase==="pausa"?!!trPausa(c.id):c.fase===TR.fase))&&(!TR.seg||(c.segmento||"outros")===TR.seg)
      &&(!TR.gestor||(TR.gestor==="sem"?!c.gestor:String(c.gestor||"").toLowerCase()===TR.gestor)))
    .map(num).map(c=>{const cpr=trCpr(c.gasto,c.resultados),dias=c.saldo!=null&&+c.media7_prepago>0?(+c.saldo)/(+c.media7_prepago):null;
      return{c,cpr,cpa:trCpr(c.gasto_ant_periodo,c.res_ant_periodo),dias,x:+c.contas>0?trSituacao(c,hora):null,dem:abertas(c.id),
        vr:+c.res_ant_periodo>0?(+c.resultados-+c.res_ant_periodo)/+c.res_ant_periodo:null}});
  base.sort((TRORDC[TR.ordc]||TRORDC.atencao)[1]);
  const segs=[...new Set(todos.map(c=>c.segmento||"outros"))],nf=k=>k==="inativo"?(d.inativos||[]).length:todos.filter(c=>k==="pausa"?trPausa(c.id):c.fase===k).length;
  const opt=(v,t,sel)=>`<option value="${esc(v)}" ${sel===v?"selected":""}>${esc(t)}</option>`;
  const filtrou=TR.fase||TR.seg||TR.gestor||TR.filtro;
  const pct=(a,b,menor)=>{if(a==null||!(+b>0))return"";const p=Math.round((a-b)/b*100);const cls=Math.abs(p)<3||menor==null?"":(menor?p<0:p>0)?"tra-up":"tra-down";return`<small class="${cls}">${p>0?"▲":p<0?"▼":""}${Math.abs(p)}%</small>`};
  const tot=base.reduce((s,y)=>s+(+y.c.gasto||0),0),totR=base.reduce((s,y)=>s+(+y.c.resultados||0),0);
  return`<div class="tra-filtros">
      <select class="in" id="trFase">${opt("","Todas as fases",TR.fase)}${["ativo","onboarding","aviso"].map(k=>opt(k,`${TRFASE[k]} (${nf(k)})`,TR.fase)).join("")}${opt("pausa",`Em pausa combinada (${nf("pausa")})`,TR.fase)}${opt("inativo",`Inativos: pausados e encerrados (${nf("inativo")})`,TR.fase)}</select>
      <select class="in" id="trSeg">${opt("","Todos os segmentos",TR.seg)}${segs.map(k=>opt(k,(typeof SEGMENTOS!=="undefined"&&SEGMENTOS[k])||k,TR.seg)).join("")}</select>
      <select class="in" id="trGestor">${opt("","Todos os gestores",TR.gestor)}${TR.equipe.map(p=>opt(p.email,p.nome,TR.gestor)).join("")}${opt("sem","Sem gestor",TR.gestor)}</select>
      <select class="in" id="trOrdemC">${Object.entries(TRORDC).map(([k,[t]])=>opt(k,"Ordenar: "+t,TR.ordc||"atencao")).join("")}</select>
      ${filtrou?`<a href="#" id="trLimpa">Limpar filtros</a>`:""}</div>
    <div class="tra-sec" style="margin-top:4px"><h3>${base.length} cliente${base.length===1?"":"s"}</h3><span>${trPerDatas(P.de,P.ate)}${P.ate===hoje?" (até agora)":""}: ${trR(tot)} investidos · ${trN(totR)} resultados${totR?` · ${trR(tot/totR)} por resultado`:""}${compara?` · comparação com ${trPerDatas(P.de2,P.ate2)}`:P.de2?" · sem comparação: faltam números do período anterior":""}</span></div>
    ${falta.length?`<p class="hint" style="margin:-4px 0 12px">${falta.map(([k,x])=>`${trPLAT[k]||k}: a AURIA tem números desde ${trPerDatas(x,x)}`).join(" · ")}.</p>`:""}
    ${base.length?`<div class="tra-cards trc">${base.map(({c,cpr,cpa,dias,x,dem},i)=>{const cor=x?TRSIT[x.s].cor:"var(--line)",fase=c.fase&&c.fase!=="ativo";
      const barra=dias==null||(x&&x.s==="pausa")?"":`<div class="trc-saldo" data-tip="Saldo ${trR(c.saldo)} · ~${Math.floor(dias)} dia(s) no ritmo dos últimos 7 dias"><i style="width:${Math.min(100,dias/15*100).toFixed(0)}%;background:${dias<2?TRSIT.atencao.cor:dias<5?"var(--warn)":"var(--ok)"}"></i></div>`;
      return`<button class="tra-card" style="--c:${cor};animation-delay:${Math.min(i,20)*25}ms" data-cli="${esc(c.id)}">
        <div class="t"><b>${esc(c.nome)}</b>${x?`<em class="tra-pill">${TRSIT[x.s].r}</em>`:`<em class="tra-pill" style="--c:var(--muted)">sem conta ligada</em>`}</div>
        <div class="tra-tags">${fase?`<span class="on">${esc(TRFASE[c.fase]||c.fase)}</span>`:""}<span>${esc((typeof SEGMENTOS!=="undefined"&&SEGMENTOS[c.segmento||"outros"])||"")}</span>${dem?`<span class="on">${dem} demanda${dem>1?"s":""}</span>`:""}</div>
        <div class="trc-num"><div><span>Investido</span><b>${trR(c.gasto)}</b>${pct(+c.gasto,c.gasto_ant_periodo,null)}</div>
          <div><span>Resultados</span><b>${trN(c.resultados)}</b>${pct(+c.resultados,c.res_ant_periodo,false)}</div>
          <div><span>Custo/result.</span><b>${cpr==null?"—":trR(cpr)}</b>${pct(cpr,cpa,true)}</div></div>
        ${barra}
        <small class="trc-pe">${x&&x.m?`<span style="color:${cor}">${esc(x.m)}</span>`:dias!=null?`Saldo ${trR(c.saldo)} · ~${Math.floor(dias)} dia${Math.floor(dias)===1?"":"s"}`:+c.contas?`Cartão${+c.fatura>0?" · fatura "+trR(c.fatura):""}`:"Ligue a conta de anúncio no painel"}</small></button>`}).join("")}</div>`
      :`<div class="empty"><strong>Nenhum cliente aqui</strong>Troque os filtros acima.</div>`}
    <p class="hint" style="margin-top:14px">Clique num cliente para abrir o painel de tráfego dele: hoje, o mês, contas, demandas, rotinas e configuração.</p>`;
}
