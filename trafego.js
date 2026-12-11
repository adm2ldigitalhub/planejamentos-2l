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
