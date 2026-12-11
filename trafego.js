/* Área de Tráfego no Core.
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
  .tr-kpi{border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:var(--surface)}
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
  .tr-sub{font-size:13px;color:var(--muted);margin:2px 0 10px}`;document.head.appendChild(st)}

// situação do saldo de uma conta: dias que o saldo dura no ritmo dos últimos 7 dias
function trSaldo(ct,ate){
  if(!ct.ativa)return{cls:"ne",txt:esc(ct.situacao||"Fora de uso")};
  if(ct.plataforma==="google")return{cls:"ne",txt:"Google: saldo ainda não é lido pelo Core"};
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
    box.innerHTML=`<div class="sechead"><h2>Tráfego</h2></div><p class="hint">Nenhuma conta de anúncio ligada a este cliente ainda. O gestor de tráfego liga a conta pelo Core.</p>`;return}
  const a=d.anterior||{},mesA=trMesNome(a.mes),contas=d.contas||[];
  const cpr=trCpr(d.gasto,d.resultados),cprA=trCpr(a.gasto_periodo,a.resultados_periodo);
  const ativas=contas.filter(x=>x.ativa&&x.modo==="pre_pago"&&x.saldo!=null);
  const saldo=ativas.reduce((s,x)=>s+(+x.saldo||0),0),ritmo=ativas.reduce((s,x)=>s+(+x.media7||0),0);
  const lido=contas.map(x=>x.lido_em).filter(Boolean).sort().pop();
  const plats=d.plataformas||[];
  box.innerHTML=`<div class="sechead"><h2>Tráfego</h2><span class="count">${lido?"atualizado "+trHora(lido):""}</span></div>
    <p class="tr-sub">${esc(trMesNome(d.mes).replace(/^./,x=>x.toUpperCase()))} até hoje · resultado = conversas iniciadas + cadastros (leads)</p>
    <div class="tr-kpis">
      <div class="tr-kpi"><span>Investido no mês</span><b>${trR(d.gasto)}</b>${trDelta(d.gasto,a.gasto_periodo,null,mesA)}</div>
      <div class="tr-kpi"><span>Resultados</span><b>${trN(d.resultados)}</b>${trDelta(d.resultados,a.resultados_periodo,false,mesA)}</div>
      <div class="tr-kpi"><span>Custo por resultado</span><b>${cpr==null?"—":trR(cpr)}</b>${cpr==null?"":trDelta(cpr,cprA,true,mesA)}</div>
      <div class="tr-kpi"><span>Saldo pré-pago</span><b>${ativas.length?trR(saldo):"—"}</b><small class="tr-dl">${ativas.length&&ritmo>0?`~${trR(ritmo)} por dia nos últimos 7 dias`:ativas.length?"sem gasto nos últimos 7 dias":"conta no cartão"}</small></div>
    </div>
    ${plats.length>1?`<p class="tr-sub">${plats.map(p=>`<b>${trPLAT[p.plataforma]||esc(p.plataforma)}</b>: ${trR(p.gasto)} · ${trN(p.resultados)} resultados`).join(" &nbsp;·&nbsp; ")}</p>`:""}
    <div><span class="tr-sub" style="display:block;margin:0 0 2px">Resultados por dia</span>${trBarras(d.dias,d.ate)}</div>
    <p class="tr-sub" style="margin-top:12px">${esc(mesA.replace(/^./,x=>x.toUpperCase()))} inteiro: ${trR(a.gasto)} investidos · ${trN(a.resultados)} resultados${trCpr(a.gasto,a.resultados)!=null?" · "+trR(trCpr(a.gasto,a.resultados))+" por resultado":""}</p>
    <div class="tr-wrap"><table class="tr-tab"><thead><tr><th>Conta</th><th>Gasto hoje</th><th>Pagamento e saldo</th></tr></thead><tbody>
      ${contas.map(ct=>{const s=trSaldo(ct,d.ate);return`<tr class="${ct.ativa?"":"off"}"><td>${esc(ct.nome||"")}<br><small style="color:var(--muted)">${trPLAT[ct.plataforma]||esc(ct.plataforma)}${ct.finalidade&&ct.finalidade!=="principal"?" · "+esc(ct.finalidade):""}</small></td>
        <td>${ct.ativa&&ct.plataforma!=="google"?trR(ct.hoje):"—"}</td><td><span class="tr-st ${s.cls}"><i></i>${s.txt}</span></td></tr>`}).join("")}
    </tbody></table></div>`;
}

/* =================== ABA TRÁFEGO ===================
   Ao vivo: resultados de hoje de cada cliente, hora a hora, contra ontem até a mesma hora (mesma regra do sistema do gestor).
   Clientes: o mês de cada cliente, com custo por resultado e saldo.
   Quem vê: administrador, coordenação, Tráfego e Head/Sênior. */
const TR={aba:"vivo",d:null,filtro:"",so:null,ord:"gasto",timer:null};
async function trCarregar(){const{data,error}=await store.sb.rpc("trafego_painel");if(error)throw error;TR.d=data;TR.em=new Date()}

function trSituacao(c,hora){
  const hoje=(c.horas_hoje||[]).reduce((a,b)=>a+(+b||0),0),ont=+c.ontem_ate_agora||0;
  const dias=c.saldo!=null&&+c.media7_prepago>0?(+c.saldo)/(+c.media7_prepago):null;
  if(c.problemas&&c.problemas.length)return{s:"atencao",m:c.problemas[0],hoje};
  if(dias!=null&&dias<2)return{s:"atencao",m:`Saldo acaba ${dias<1?"hoje":"em até 2 dias"} (${trR(c.saldo)})`,hoje};
  if(!hoje&&!(+c.gasto_hoje))return{s:"sem_gasto",m:null,hoje};
  if(!hoje&&hora>=11&&(ont>=2||(+c.res7||0)>=2))return{s:"atencao",m:`Gastou ${trR(c.gasto_hoje)} hoje sem nenhum resultado`,hoje};
  if(ont>=4&&hoje<ont*.5)return{s:"abaixo",m:`Menos da metade de ontem até esta hora (${trN(ont)})`,hoje};
  return{s:"ok",m:null,hoje};
}
const TRSIT={atencao:{r:"Precisa de atenção",o:0},abaixo:{r:"Abaixo de ontem",o:1},ok:{r:"Normal",o:2},sem_gasto:{r:"Sem gasto hoje",o:3}};

// barras por hora: hoje em laranja, ontem como contorno atrás
function trHoras(hoje,ontem,agora,alto){
  alto=alto||46;const max=Math.max(1,...hoje,...(ontem||[])),L=100/24;
  return`<svg class="tr-h" viewBox="0 0 100 ${alto}" preserveAspectRatio="none" style="height:${alto}px" role="img" aria-label="Resultados por hora">${hoje.map((v,i)=>{
    const ho=ontem?(+ontem[i]||0)/max*(alto-2):0,h=(+v||0)/max*(alto-2);
    return`<g><title>${String(i).padStart(2,"0")}h · hoje ${trN(v)}${ontem?" · ontem "+trN(ontem[i]):""}</title><rect x="${i*L}" y="0" width="${L}" height="${alto}" fill="transparent"/>
    ${ontem&&ho>0?`<rect x="${i*L+L*.15}" y="${alto-ho}" width="${L*.7}" height="${ho}" class="tr-ho" rx=".6"/>`:""}
    ${h>0?`<rect x="${i*L+L*.25}" y="${alto-h}" width="${L*.5}" height="${h}" class="tr-bar" rx=".6"/>`:""}
    ${i>agora?`<rect x="${i*L}" y="${alto-.6}" width="${L}" height=".6" class="tr-fut"/>`:""}</g>`}).join("")}</svg>`;
}

function trEstiloAba(){if($("#tra-style"))return;const st=document.createElement("style");st.id="tra-style";st.textContent=`
  .tra-head{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:14px}
  .tra-head h1{margin:0}.tra-sub{color:var(--muted);font-size:13px;margin:2px 0 0}
  .tra-abas{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 16px}
  .tra-abas button{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:7px 14px;font-size:14px;cursor:pointer}
  .tra-abas button[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}
  .tra-ind{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
  @media(max-width:800px){.tra-ind{grid-template-columns:repeat(2,minmax(0,1fr))}}
  .tra-ind button,.tra-ind div{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:12px;padding:10px 14px;text-align:left;font:inherit}
  .tra-ind button{cursor:pointer}.tra-ind button[aria-pressed="true"]{outline:2px solid var(--text)}
  .tra-ind span{display:block;font-size:12px;color:var(--muted)}.tra-ind b{display:block;font-size:22px}
  .tra-ind .perigo b{color:#c0392b}.tra-ind .aviso b{color:#d98a1e}
  .tra-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
  .tra-card{border:1px solid var(--line);border-left:4px solid var(--line);background:var(--surface);color:var(--text);border-radius:14px;padding:12px 14px;text-align:left;cursor:pointer;font:inherit;display:flex;flex-direction:column;gap:6px}
  .tra-card:hover{transform:translateY(-1px)}
  .tra-card.atencao{border-left-color:#c0392b}.tra-card.abaixo{border-left-color:#d98a1e}.tra-card.ok{border-left-color:#2e9e5b}
  .tra-card .t{display:flex;justify-content:space-between;gap:8px;align-items:baseline}.tra-card .t b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .tra-card .t small,.tra-card .v small{color:var(--muted);font-size:12px}
  .tra-card .v{display:flex;justify-content:space-between;align-items:flex-end;gap:8px}.tra-card .v>b{font-size:24px;line-height:1}
  .tra-card .v small{text-align:right}.tra-card .v small.ruim{color:#c0392b}.tra-card .v small.aviso{color:#d98a1e}.tra-card .v small.bom{color:#2e9e5b}
  .tr-h{display:block;width:100%}.tr-ho{fill:none;stroke:var(--muted);stroke-width:.4}.tr-fut{fill:var(--line)}
  .tra-box{border:1px solid var(--line);background:var(--surface);border-radius:14px;padding:14px 16px;margin-bottom:14px}
  .tra-box h2{font-size:15px;margin:0 0 8px}
  .tra-busca{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:10px;padding:8px 12px;font:inherit;min-width:220px}
  .tra-tab{width:100%;border-collapse:collapse;font-size:14px}
  .tra-tab th{text-align:left;font-size:12px;color:var(--muted);font-weight:600;padding:8px;border-bottom:1px solid var(--line);white-space:nowrap;cursor:pointer;user-select:none}
  .tra-tab th[aria-sort]{color:var(--text)}
  .tra-tab td{padding:9px 8px;border-bottom:1px solid var(--line);white-space:nowrap}
  .tra-tab td.n,.tra-tab th.n{text-align:right;font-variant-numeric:tabular-nums}
  .tra-tab tbody tr{cursor:pointer}.tra-tab tbody tr:hover{background:var(--surface2)}
  .tra-tab small{color:var(--muted)}.tra-tab .bom{color:#2e9e5b}.tra-tab .ruim{color:#c0392b}.tra-tab .aviso{color:#d98a1e}`;document.head.appendChild(st)}

async function renderTrafego(aba){
  flushTimers();S.view="trafego";S.fichaId=null;if(aba)TR.aba=aba;renderTop();$("#layer").innerHTML="";trEstilo();trEstiloAba();
  const m=$("#main");
  if(!TR.d||Date.now()-TR.em>5*60e3){if(!TR.d)m.innerHTML=`<div class="loading">Carregando o tráfego…</div>`;
    try{await trCarregar()}catch(e){console.error(e);m.innerHTML=`<div class="empty"><strong>Não foi possível carregar o tráfego</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="trafego")return;
  if(!TR.d){m.innerHTML=`<div class="empty"><strong>Seu login não tem acesso ao tráfego</strong></div>`;return}
  if(!TR.timer)TR.timer=setInterval(()=>{if(S.view==="trafego"&&!document.hidden&&!$(".modal"))trCarregar().then(()=>{if(S.view==="trafego"){const y=window.scrollY;trPinta();window.scrollTo(0,y)}}).catch(()=>{})},5*60e3);
  trPinta();
}
function trPinta(){
  const m=$("#main"),d=TR.d,rb=d.robo;
  const abas=[["vivo","Ao vivo"],["clientes","Clientes"],["demandas","Demandas"]];
  m.innerHTML=`<div class="tra-head"><div><h1>Tráfego</h1><p class="tra-sub">${rb?`Números do Meta lidos às ${new Date(rb.fim||rb.inicio).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})} · atualiza de hora em hora`:"O robô ainda não leu os números"} · Google entra na próxima etapa</p></div>
    <input class="tra-busca" id="traBusca" placeholder="Buscar cliente" value="${esc(TR.filtro)}"></div>
    <div class="tra-abas">${abas.map(([k,r])=>`<button data-tra="${k}" aria-pressed="${TR.aba===k}">${r}</button>`).join("")}</div><div id="traCorpo"></div>`;
  m.querySelectorAll("[data-tra]").forEach(b=>b.onclick=()=>{TR.aba=b.dataset.tra;TR.so=null;trPinta()});
  const bu=$("#traBusca");bu.oninput=()=>{TR.filtro=bu.value;trCorpo()};
  trCorpo();
}
function trLista(){const f=TR.filtro.trim().toLowerCase();return(TR.d.clientes||[]).filter(c=>!f||String(c.nome).toLowerCase().includes(f))}
function trCorpo(){
  const el=$("#traCorpo");if(!el)return;
  if(TR.aba==="clientes")el.innerHTML=trTelaClientes();
  else if(TR.aba==="demandas"){el.innerHTML=typeof trTelaDemandas==="function"?"":`<div class="empty"><strong>Demandas do tráfego</strong>Em construção.</div>`;if(typeof trTelaDemandas==="function")trTelaDemandas(el);return}
  else el.innerHTML=trTelaVivo();
  el.querySelectorAll("[data-cli]").forEach(b=>b.onclick=()=>openFicha(b.dataset.cli));
  el.querySelectorAll("[data-so]").forEach(b=>b.onclick=()=>{TR.so=TR.so===b.dataset.so?null:b.dataset.so;trCorpo()});
  el.querySelectorAll("[data-ord]").forEach(b=>b.onclick=()=>{TR.ord=b.dataset.ord;trCorpo()});
}

function trTelaVivo(){
  const d=TR.d,hora=+d.hora;
  const todos=trLista().filter(c=>+c.contas>0).map(c=>({c,...trSituacao(c,hora)}));
  const conta=s=>todos.filter(x=>x.s===s).length,total=todos.reduce((a,x)=>a+x.hoje,0);
  const vis=(TR.so?todos.filter(x=>x.s===TR.so):todos).sort((a,b)=>TRSIT[a.s].o-TRSIT[b.s].o||b.hoje-a.hoje||String(a.c.nome).localeCompare(b.c.nome));
  // carteira inteira no mês
  const g=todos.reduce((a,x)=>a+(+x.c.gasto||0),0),r=todos.reduce((a,x)=>a+(+x.c.resultados||0),0);
  const ga=todos.reduce((a,x)=>a+(+x.c.gasto_ant_periodo||0),0),ra=todos.reduce((a,x)=>a+(+x.c.res_ant_periodo||0),0);
  const mesA=trMesNome(d.mes_anterior),diasMes=(d.dias||[]).filter(x=>x.dia>=d.mes);
  const hh=Array(24).fill(0),ho=Array(24).fill(0);todos.forEach(x=>(x.c.horas_hoje||[]).forEach((v,i)=>{hh[i]+=+v||0;ho[i]+=+(x.c.horas_ontem||[])[i]||0}));
  return`<div class="tra-ind">
      <button data-so="" aria-pressed="${!TR.so}"><span>Resultados hoje</span><b>${trN(total)}</b></button>
      ${["atencao","abaixo","ok"].map(s=>`<button data-so="${s}" aria-pressed="${TR.so===s}" class="${s==="atencao"&&conta(s)?"perigo":s==="abaixo"&&conta(s)?"aviso":""}"><span>${TRSIT[s].r}</span><b>${conta(s)}</b></button>`).join("")}
    </div>
    <div class="tra-box"><h2>Hoje, hora a hora (laranja) contra ontem (contorno)</h2>${trHoras(hh,ho,hora,90)}<div class="tr-eixo" style="margin-top:4px"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>23h</span></div></div>
    <div class="tr-kpis">
      <div class="tr-kpi"><span>Investido no mês (todos)</span><b>${trR(g)}</b>${trDelta(g,ga,null,mesA)}</div>
      <div class="tr-kpi"><span>Resultados no mês</span><b>${trN(r)}</b>${trDelta(r,ra,false,mesA)}</div>
      <div class="tr-kpi"><span>Custo por resultado</span><b>${r?trR(g/r):"—"}</b>${r&&ra?trDelta(g/r,ga/ra,true,mesA):""}</div>
      <div class="tr-kpi"><span>Clientes com anúncio rodando hoje</span><b>${todos.filter(x=>x.s!=="sem_gasto").length}</b><small class="tr-dl">de ${todos.length} com conta ligada</small></div>
    </div>
    <div class="tra-box"><h2>Resultados por dia no mês (todos os clientes)</h2>${trBarras(diasMes,d.hoje)}</div>
    ${vis.length?`<div class="tra-cards">${vis.map(x=>{const c=x.c,ont=+c.ontem_ate_agora||0,v=ont>0?Math.round((x.hoje-ont)/ont*100):null;
      const ult=(c.horas_hoje||[]).map((v,i)=>+v>0?i:-1).filter(i=>i>=0).pop();
      return`<button class="tra-card ${x.s}" data-cli="${esc(c.id)}"><div class="t"><b>${esc(c.nome)}</b><small>${ult!=null?"último "+String(ult).padStart(2,"0")+"h":""}</small></div>
        ${trHoras(c.horas_hoje||Array(24).fill(0),null,hora)}
        <div class="v"><b>${trN(x.hoje)}</b>${x.m?`<small class="${x.s==="atencao"?"ruim":"aviso"}">${esc(x.m)}</small>`:x.s==="sem_gasto"?`<small>sem gasto hoje</small>`:v==null?`<small>ontem até agora: 0</small>`:`<small class="${v>0?"bom":v<0?"ruim":""}">${v>0?"▲":v<0?"▼":""} ${Math.abs(v)}% <span style="color:var(--muted)">× ontem até agora (${trN(ont)})</span></small>`}</div></button>`}).join("")}</div>`:`<div class="empty">Nenhum cliente aqui.</div>`}
    <p class="hint" style="margin-top:14px">Resultado = conversas iniciadas + cadastros (leads). A comparação é com ontem até a mesma hora. Vermelho = conta com problema, saldo acabando ou gastando sem resultado depois das 11h. Amarelo = menos da metade de ontem até agora. Clique num cliente para abrir a ficha.</p>`;
}

function trTelaClientes(){
  const d=TR.d,mesA=trMesNome(d.mes_anterior);
  const linhas=trLista().map(c=>{const cpr=trCpr(c.gasto,c.resultados),cpa=trCpr(c.gasto_ant_periodo,c.res_ant_periodo);
    const dias=c.saldo!=null&&+c.media7_prepago>0?(+c.saldo)/(+c.media7_prepago):null;return{c,cpr,cpa,dias}});
  const ords={nome:(a,b)=>String(a.c.nome).localeCompare(String(b.c.nome)),gasto:(a,b)=>b.c.gasto-a.c.gasto,res:(a,b)=>b.c.resultados-a.c.resultados,
    cpr:(a,b)=>(b.cpr??-1)-(a.cpr??-1),saldo:(a,b)=>(a.dias??1e9)-(b.dias??1e9)};
  linhas.sort(ords[TR.ord]||ords.gasto);
  const th=(k,r,n)=>`<th data-ord="${k}" class="${n?"n":""}" ${TR.ord===k?'aria-sort="descending"':""}>${r}</th>`;
  const var_=(a,b,menor)=>{if(a==null||!(+b>0))return"";const p=Math.round((a-b)/b*100);const bom=menor?p<0:p>0;return` <small class="${Math.abs(p)<3||menor==null?"":bom?"bom":"ruim"}">${p>0?"+":""}${p}%</small>`};
  return`<div class="tra-box" style="overflow-x:auto"><table class="tra-tab"><thead><tr>${th("nome","Cliente")}${th("gasto","Investido no mês",1)}${th("res","Resultados",1)}${th("cpr","Custo por resultado",1)}<th class="n">Mês passado inteiro</th>${th("saldo","Saldo pré-pago",1)}<th>Situação</th></tr></thead><tbody>
    ${linhas.map(({c,cpr,cpa,dias})=>`<tr data-cli="${esc(c.id)}"><td>${esc(c.nome)}${c.status!=="ativo"?` <small>(${esc(c.status||"")})</small>`:""}${!+c.contas?` <small>sem conta ligada</small>`:""}</td>
      <td class="n">${trR(c.gasto)}${var_(+c.gasto,c.gasto_ant_periodo,null)}</td><td class="n">${trN(c.resultados)}${var_(+c.resultados,c.res_ant_periodo,false)}</td>
      <td class="n">${cpr==null?"—":trR(cpr)}${var_(cpr,cpa,true)}</td>
      <td class="n"><small>${+c.gasto_ant?`${trR(c.gasto_ant)} · ${trN(c.res_ant)} res.`:"—"}</small></td>
      <td class="n">${c.saldo==null?`<small>${+c.fatura>0?"cartão · fatura "+trR(c.fatura):+c.contas?"cartão":"—"}</small>`:`${trR(c.saldo)} <small class="${dias!=null&&dias<2?"ruim":dias!=null&&dias<5?"aviso":""}">${dias==null?"":dias<1?"acaba hoje":"~"+Math.floor(dias)+(Math.floor(dias)===1?" dia":" dias")}</small>`}</td>
      <td>${c.problemas&&c.problemas.length?`<small class="ruim">${esc(c.problemas[0])}</small>`:dias!=null&&dias<2?`<small class="ruim">Saldo crítico</small>`:dias!=null&&dias<5?`<small class="aviso">Programar depósito</small>`:+c.contas?`<small class="bom">ok</small>`:`<small>—</small>`}</td></tr>`).join("")}
    </tbody></table></div><p class="hint">Comparações (%) contra o mesmo período de ${esc(mesA)}. Saldo "~dias" = quanto dura no ritmo dos últimos 7 dias. Clique numa coluna para ordenar e num cliente para abrir a ficha.</p>`;
}
