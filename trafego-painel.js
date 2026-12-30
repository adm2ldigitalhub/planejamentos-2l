/* =================== TRÁFEGO → PAINEL DO CLIENTE ===================
   Abre por cima da tela (vem da direita) quando se clica num cliente no Ao vivo, Hoje ou Clientes.
   Mostra só o que é de tráfego: hoje hora a hora, o mês, contas e saldo, demandas do cliente,
   onboarding (o que falta configurar) e as rotinas da semana/mês em que ele aparece.
   "Ficha completa" leva para a ficha do cliente na AURIA. */
function trpEstilo(){if($("#trp-style"))return;const st=document.createElement("style");st.id="trp-style";st.textContent=`
  .trp-fundo{position:fixed;inset:0;z-index:18;background:rgba(0,0,0,.5);opacity:0;transition:opacity .25s}
  .trp-fundo.on{opacity:1}
  .trp{position:fixed;top:0;right:0;bottom:0;z-index:19;width:min(820px,100%);background:var(--bg);border-left:1px solid var(--line);
    box-shadow:-20px 0 60px rgba(0,0,0,.35);overflow-y:auto;transform:translateX(100%);transition:transform .32s var(--ease);padding:0 0 40px}
  .trp.on{transform:none}
  .trp-top{position:sticky;top:0;z-index:2;display:flex;gap:10px;align-items:center;padding:14px 22px;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
  .trp-top h2{margin:0;font-size:19px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .trp-x{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:50%;width:34px;height:34px;font-size:18px;cursor:pointer}
  .trp-in{padding:18px 22px;display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
  .trp-hero{border-radius:var(--r);padding:18px 20px;background:radial-gradient(120% 140% at 100% 0%,color-mix(in srgb,var(--accent) 28%,transparent),transparent 60%),var(--surface);border:1px solid var(--line);display:grid;grid-template-columns:1fr auto;gap:12px;align-items:end}
  .trp-hero .big b{display:block;font-size:52px;font-weight:700;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
  .trp-hero .big span{font-size:13px;color:var(--muted)}
  .trp-hero .lado{text-align:right;font-size:13px;color:var(--muted);line-height:1.6}.trp-hero .lado b{color:var(--text)}
  .trp-kp{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
  @media(max-width:700px){.trp-kp{grid-template-columns:repeat(2,minmax(0,1fr))}.trp-hero{grid-template-columns:1fr}.trp-hero .lado{text-align:left}}
  .trp-kp div{border:1px solid var(--line);background:var(--surface);border-radius:var(--r-md,14px);padding:10px 13px}
  .trp-kp span{display:block;font-size:12px;color:var(--muted)}.trp-kp b{display:block;font-size:19px;letter-spacing:-.01em;margin:2px 0;font-variant-numeric:tabular-nums}
  .trp-card{border:1px solid var(--line);background:var(--surface);border-radius:var(--r);padding:14px 16px}
  .trp-card>header{display:flex;align-items:baseline;gap:8px;margin-bottom:10px}.trp-card>header h3{margin:0;font-size:15px;flex:1}
  .trp-card>header span{font-size:12px;color:var(--muted)}
  .trp-conta{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);font-size:13.5px}.trp-conta:last-child{border:0}
  .trp-conta small{color:var(--muted)}
  .trp-cfg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 16px;font-size:13.5px}
  .trp-cfg li{list-style:none;display:flex;gap:8px;align-items:center}.trp-cfg ul{margin:0;padding:0;display:contents}
  .trp-cfg i{width:18px;height:18px;border-radius:50%;display:inline-grid;place-items:center;font-size:11px;font-style:normal;flex:none}
  .trp-cfg .ok i{background:color-mix(in srgb,var(--ok) 20%,transparent);color:var(--ok)}.trp-cfg .nao i{background:color-mix(in srgb,var(--danger,#d64545) 16%,transparent);color:var(--danger,#d64545)}
  .trp-cfg .nao{color:var(--text)}.trp-cfg .ok{color:var(--muted)}
  .trp-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px}@media(max-width:700px){.trp-form{grid-template-columns:1fr 1fr}}
  .trp-form label{font-size:12px;color:var(--muted);display:flex;flex-direction:column;gap:4px}
  .trp-rot{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line);font-size:13.5px}.trp-rot:last-child{border:0}
  .trp-rot input{width:18px;height:18px;flex:none}.trp-rot .tt{flex:1;min-width:0}.trp-rot small{color:var(--muted)}
  .trp-rot.ok .tt b{text-decoration:line-through;color:var(--muted)}
  .trp-prog{height:6px;border-radius:var(--r-sm,10px);background:var(--surface2);overflow:hidden;margin:4px 0 10px}.trp-prog i{display:block;height:100%;background:var(--accent);border-radius:var(--r-sm,10px)}
  .trp-vazio{color:var(--muted);font-size:13px;margin:0}
  .trp-wa{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13px}.trp-wa+.trp-wa{margin-top:8px}.trp-wa .m{flex:1;min-width:140px;color:var(--muted)}
  @media(max-width:560px){.trp-in{padding:14px 14px}.trp-card header{flex-wrap:wrap}.trp-top{flex-wrap:wrap;padding:12px 16px}.trp-top h2{flex:1 1 calc(100% - 50px)}.trp-x{order:1}.trp-top .btn{order:2}}`;document.head.appendChild(st)}

const TRP={id:null};
async function trPainel(id){
  if(!id)return;trpEstilo();trEstiloAba();if(typeof tdEstilo==="function")tdEstilo();
  $("#trpFundo")?.remove();$("#trp")?.remove();
  const fundo=document.createElement("div");fundo.className="trp-fundo";fundo.id="trpFundo";
  const p=document.createElement("aside");p.className="trp";p.id="trp";p.setAttribute("role","dialog");p.setAttribute("aria-modal","true");
  const cl=(S.clients||[]).find(x=>x.id===id),c0=trTodosCli().find(x=>x.id===id);
  p.innerHTML=`<div class="trp-top"><h2>${esc((c0&&c0.nome)||(cl&&cl.name)||"Cliente")}</h2>${cl&&cl.link_token&&typeof plLink==="function"?`<button class="btn small ghost" id="trpArea">Ver área do cliente</button>`:""}<button class="btn small ghost" id="trpFicha">Ficha completa</button><button class="trp-x" id="trpX" aria-label="Fechar">×</button></div><div class="trp-in"><div class="hx-skel"><i></i><i></i></div></div>`;
  document.body.append(fundo,p);requestAnimationFrame(()=>{fundo.classList.add("on");p.classList.add("on")});
  TRP.id=id;
  const fechar=()=>{TRP.id=null;fundo.classList.remove("on");p.classList.remove("on");document.removeEventListener("keydown",esc_);setTimeout(()=>{fundo.remove();p.remove()},320);
    if(S.view==="trafego"&&typeof trCorpo==="function")trCorpo()};
  const esc_=e=>{if(e.key==="Escape"&&!$(".modal"))fechar()};
  document.addEventListener("keydown",esc_);fundo.onclick=fechar;p.querySelector("#trpX").onclick=fechar;
  p.querySelector("#trpFicha").onclick=()=>{fechar();openFicha(id)};
  const ar=p.querySelector("#trpArea");if(ar)ar.onclick=()=>window.open(plLink(cl),"_blank","noopener");
  TRP.fechar=fechar;
  try{
    const[f,cfg]=await Promise.all([
      store.sb.rpc("trafego_ficha",{p_client:id}).then(r=>{if(r.error)throw r.error;return r.data||{}}),
      store.sb.from("trafego_cliente").select("*").eq("client_id",id).maybeSingle().then(r=>r.data||null),
      (!TD.lista||Date.now()-TD.em>60e3)?tdCarregar().catch(e=>console.warn(e)):null,
      typeof twCarregar==="function"&&(!TW.d||Date.now()-TW.em>2*60e3)?twCarregar().catch(e=>console.warn(e)):null,
      (!TR.equipe.length?store.sb.rpc("trafego_equipe").then(r=>{TR.equipe=r.data||[]}):null)]);
    TRP.f=f;TRP.cfg=cfg;
  }catch(e){console.error(e);p.querySelector(".trp-in").innerHTML=`<div class="empty"><strong>Não foi possível abrir o painel</strong>${esc(e.message||"")}</div>`;return}
  if(TRP.id!==id)return;
  trpPinta();
}
// situação da conexão do WhatsApp da loja (a mesma da aba WhatsApp)
function trpWhats(id){
  if(typeof TW==="undefined"||!TW.d)return"";
  const l=TW.d.lojas.filter(k=>k.client_id===id);twEstilo();
  return`<section class="trp-card"><header><h3>WhatsApp da loja</h3><span></span><button class="btn small ghost" id="trpWa">${l.length?"Ver conexão":"Abrir WhatsApp"}</button></header>
    ${l.map(k=>{const s=twStatus(k);return`<div class="trp-wa"><span class="tw-pill" style="--c:${s.c}"><i></i>${esc(s.t)}</span><span class="m">${[k.rotulo?esc(k.rotulo):"",k.numero_final?"final "+esc(k.numero_final):"",
      k.ultima_msg_em?"última conversa "+toHa(k.ultima_msg_em):["conectada","sinc"].includes(s.k)?"nenhuma conversa recebida ainda":`${twFeitos(k)} de ${TWPASSOS.length} passos`].filter(Boolean).join(" · ")}</span></div>`}).join("")
      ||`<p class="trp-vazio">Ainda não conectado: a loja não entrou na lista de conexão.</p>`}</section>`}
function trpPinta(){
  const p=$("#trp");if(!p)return;const id=TRP.id,f=TRP.f||{},cfg=TRP.cfg||{};
  const c=trTodosCli().find(x=>x.id===id),cl=(S.clients||[]).find(x=>x.id===id)||{};
  const hora=TR.d?+TR.d.hora:new Date().getHours(),x=c&&+c.contas>0?trSituacao(c,hora):null;
  const a=f.anterior||{},mesA=trMesNome(a.mes),contas=f.contas||[],cpr=trCpr(f.gasto,f.resultados),cprA=trCpr(a.gasto_periodo,a.resultados_periodo);
  const pre=contas.filter(k=>k.ativa&&k.modo==="pre_pago"&&k.saldo!=null),saldo=pre.reduce((s,k)=>s+(+k.saldo||0),0),ritmo=pre.reduce((s,k)=>s+(+k.media7||0),0);
  const diasSaldo=pre.length&&ritmo>0?saldo/ritmo:null;
  const hoje=tdHoje(),eu=tdEu(),pode=tdLider()||can("trafego");
  // demandas do cliente e rotinas em que ele aparece
  const minhas=(TD.lista||[]).filter(d=>d.client_id===id&&tdAberta(d)&&(!d.aparece_em||d.aparece_em<=hoje));
  const onb=(TD.lista||[]).filter(d=>d.client_id===id&&d.processo==="onboarding");
  const rot=(TD.lista||[]).filter(d=>!d.client_id&&(d.passos||[]).some(s=>s.client_id===id)&&(tdAberta(d)||String(d.concluida_em||"")>=tdSomaDias(hoje,-7)))
    .map(d=>({d,i:(d.passos||[]).findIndex(s=>s.client_id===id)})).sort((u,v)=>String(u.d.prazo).localeCompare(String(v.d.prazo)));
  // configuração (o que falta para o tráfego rodar redondo)
  const nome=e=>{const q=TR.equipe.find(y=>y.email===e);return q?q.nome:e?e.split("@")[0]:""};
  const itens=[["Conta de anúncio ligada",!!f.tem_contas],["Gestor responsável",!!cfg.gestor],["Verba do Meta definida",+cfg.verba_meta>0],
    ["Forma de pagamento",!!(cfg.pagamento_meta||contas.length)],["Pixel do Meta",!!cfg.pixel],["Google Tag / Analytics",!!(cfg.gtm||cfg.ga)],["Meta de custo por resultado",+cfg.meta_custo_resultado>0]];
  const falta=itens.filter(i=>!i[1]).length;
  const fase=c?c.fase:cl.status,dv=x&&x.v!=null?Math.round(x.v*100):null;
  const opt=(v,t,s)=>`<option value="${esc(v)}" ${String(s??"")===String(v)?"selected":""}>${esc(t)}</option>`;
  p.querySelector(".trp-in").innerHTML=`
    <div class="tra-tags" style="font-size:12px">${x?`<span class="tra-pill" style="--c:${TRSIT[x.s].cor}">${TRSIT[x.s].r}</span>`:""}${fase?`<span class="${fase!=="ativo"?"on":""}">${esc(TRFASE[fase]||fase)}</span>`:""}
      <span>${esc((typeof SEGMENTOS!=="undefined"&&SEGMENTOS[(c&&c.segmento)||cl.segmento||"outros"])||"")}</span><span>Gestor: ${esc(nome(cfg.gestor)||"sem gestor")}</span></div>
    ${x&&x.m?`<div class="trp-card" style="border-color:${TRSIT[x.s].cor}"><b style="color:${TRSIT[x.s].cor}">${esc(x.m)}</b></div>`:""}
    ${trpWhats(id)}
    <section class="trp-hero"><div class="big"><span>Resultados hoje</span><b data-n="${x?Math.round(x.hoje):0}">${x?trN(x.hoje):"—"}</b>
      <span class="${dv==null?"":dv>=0?"tra-up":"tra-down"}">${dv==null?"":`${dv>0?"▲":dv<0?"▼":""} ${Math.abs(dv)}% `}</span><span>${x?`contra ontem até agora (${trN(x.ont)})`:"sem leitura de hoje"}</span></div>
      <div class="lado">Investido hoje <b>${c?trR(c.gasto_hoje):"—"}</b><br>${pre.length?`Saldo <b>${trR(saldo)}</b>${diasSaldo!=null?` · dura ~${Math.floor(diasSaldo)} dia${Math.floor(diasSaldo)===1?"":"s"}`:""}`:"Conta no cartão"}</div></section>
    ${c?`<section class="trp-card"><header><h3>Hoje, hora a hora</h3><span class="tra-leg2"><span><i></i>hoje</span><span><i class="o"></i>ontem</span></span></header>${trArea(c.horas_hoje||Array(24).fill(0),c.horas_ontem||Array(24).fill(0),hora)}</section>`:""}
    ${f.tem_contas?`<div class="trp-kp">
      <div><span>Investido no mês</span><b>${trR(f.gasto)}</b>${trDelta(f.gasto,a.gasto_periodo,null,mesA)}</div>
      <div><span>Resultados no mês</span><b>${trN(f.resultados)}</b>${trDelta(f.resultados,a.resultados_periodo,false,mesA)}</div>
      <div><span>Custo por resultado</span><b>${cpr==null?"—":trR(cpr)}</b>${cpr==null?"":trDelta(cpr,cprA,true,mesA)}</div>
      <div><span>${esc(mesA.replace(/^./,y=>y.toUpperCase()))} inteiro</span><b>${trN(a.resultados)}</b><small class="tr-dl">${trR(a.gasto)} investidos</small></div></div>
    <section class="trp-card"><header><h3>Resultados por dia em ${esc(trMesNome(f.mes))}</h3><span>passe o mouse</span></header>${trColsMes({mes:f.mes,hoje:f.ate,dias:f.dias})}</section>`:""}
    <section class="trp-card"><header><h3>Demandas do cliente</h3><span>${minhas.length} aberta${minhas.length===1?"":"s"}</span><button class="btn small ghost" id="trpLemb">⏰ Lembrete</button><button class="btn small ghost" id="trpNova">+ Demanda</button></header>
      ${minhas.length?`<div class="td-lista">${minhas.map(tdLinha).join("")}</div>`:`<p class="trp-vazio">Nenhuma demanda aberta para este cliente.</p>`}</section>
    <section class="trp-card"><header><h3>Rotinas</h3><span>verba, estoque, Google, relatórios, criativos… em que este cliente aparece</span></header>
      ${rot.length?rot.map(({d,i})=>{const s=d.passos[i],ok=!!s.feito;return`<label class="trp-rot ${ok?"ok":""}"><input type="checkbox" data-rot="${esc(d.id)}" data-i="${i}" ${ok?"checked":""} ${tdPodeMexer(d)?"":"disabled"}>
        <span class="tt"><b>${esc(d.titulo)}</b><br><small>${esc(tdNomePessoa(d.responsavel))} · prazo ${d.prazo===hoje?"hoje":trDiaMes(d.prazo)}${d.prazo<hoje&&!ok?" · <span class='tra-down'>atrasada</span>":""}</small></span></label>`}).join("")
        :`<p class="trp-vazio">Nenhuma rotina desta semana ou do mês com este cliente.</p>`}</section>
    ${fase==="onboarding"||onb.length?`<section class="trp-card"><header><h3>Onboarding</h3><span>${onb.filter(d=>!tdAberta(d)).length} de ${onb.length} etapas</span></header>
      ${onb.length?`<div class="trp-prog"><i style="width:${Math.round(onb.filter(d=>!tdAberta(d)).length/onb.length*100)}%"></i></div><div class="td-lista">${onb.sort((u,v)=>String(u.prazo).localeCompare(String(v.prazo))).map(tdLinha).join("")}</div>`
        :`<p class="trp-vazio">As etapas do onboarding aparecem aqui conforme as datas.</p>`}</section>`:""}
    <section class="trp-card"><header><h3>Configuração do tráfego</h3><span>${falta?`${falta} item${falta>1?"s":""} faltando`:"tudo configurado ✓"}</span></header>
      <ul class="trp-cfg">${itens.map(([t,ok])=>`<li class="${ok?"ok":"nao"}"><i>${ok?"✓":"!"}</i>${t}</li>`).join("")}</ul>
      ${pode?`<div class="trp-form">
        <label>Gestor<select class="in" data-cfg="gestor">${opt("","— sem gestor —",cfg.gestor)}${TR.equipe.map(q=>opt(q.email,q.nome,cfg.gestor)).join("")}</select></label>
        <label>Verba Meta (mês)<input class="in" type="number" step="50" data-cfg="verba_meta" value="${esc(cfg.verba_meta??"")}"></label>
        <label>Verba Google (mês)<input class="in" type="number" step="50" data-cfg="verba_google" value="${esc(cfg.verba_google??"")}"></label>
        <label>Meta de custo por resultado<input class="in" type="number" step="1" data-cfg="meta_custo_resultado" value="${esc(cfg.meta_custo_resultado??"")}"></label>
        <label>Pixel do Meta (ID)<input class="in" data-cfg="pixel" value="${esc(cfg.pixel||"")}"></label>
        <label>Google Tag / Analytics<input class="in" data-cfg="gtm" value="${esc(cfg.gtm||"")}"></label>
        <label>Criativos<select class="in" data-cfg="criativos">${[["mensal","Mensal"],["quinzenal","Quinzenal"],["semanal","Semanal"]].map(([k,t])=>opt(k,t,cfg.criativos||"mensal")).join("")}</select></label>
        <label>Reunião mensal<select class="in" data-cfg="reuniao_mensal">${opt("true","Sim",String(cfg.reuniao_mensal??false))}${opt("false","Não",String(cfg.reuniao_mensal??false))}</select></label>
        <label>Relatório semanal<select class="in" data-cfg="relatorio_semanal">${opt("true","Sim",String(cfg.relatorio_semanal??true))}${opt("false","Não",String(cfg.relatorio_semanal??true))}</select></label>
      </div><div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="btn primary" id="trpSalvar">Salvar configuração</button></div>`:""}</section>
    ${contas.length?`<section class="trp-card"><header><h3>Contas de anúncio</h3><span>${contas.filter(k=>k.ativa).length} em uso</span></header>
      ${contas.map(k=>{const s=trSaldo(k,f.ate);return`<div class="trp-conta" style="${k.ativa?"":"opacity:.55"}"><div><small style="color:var(--muted)">CONTA</small> ${esc(String(k.nome||"").toUpperCase())}<br><small>${trPLAT[k.plataforma]||esc(k.plataforma)}${k.ativa&&k.plataforma!=="google"?" · hoje "+trR(k.hoje):""}</small></div>
        <span class="tr-st ${s.cls}"><i></i>${s.txt}</span></div>`}).join("")}</section>`:""}`;
  const r=p.querySelector(".trp-in");
  r.querySelectorAll("[data-td]").forEach(e=>e.onclick=ev=>{if(ev.target.matches("input"))return;tdAbrir(e.dataset.td)});
  r.querySelectorAll("[data-tdok]").forEach(cb=>cb.onchange=async()=>{
    const d=TD.lista.find(y=>y.id===cb.dataset.tdok);if(!d)return;const q=tdPassos(d);
    if(cb.checked&&q.t&&q.f<q.t&&!confirm(`Ainda faltam ${q.t-q.f} de ${q.t} itens. Concluir mesmo assim?`)){cb.checked=false;return}
    try{await tdSalvar(d.id,{status:cb.checked?"feito":"a_fazer"});toast(cb.checked?"Demanda concluída.":"Demanda reaberta.");trpPinta()}catch(e){cb.checked=!cb.checked;toast("Não foi possível: "+(e.message||e),6000)}});
  r.querySelectorAll("[data-rot]").forEach(cb=>cb.onchange=async()=>{
    const d=TD.lista.find(y=>y.id===cb.dataset.rot);if(!d)return;
    const passos=(d.passos||[]).map((s,i)=>i===+cb.dataset.i?{...s,feito:cb.checked}:s);
    try{await tdSalvar(d.id,{passos});toast(cb.checked?"Feito para este cliente.":"Desmarcado.");trpPinta()}catch(e){cb.checked=!cb.checked;toast("Não foi possível: "+(e.message||e),6000)}});
  const wa=r.querySelector("#trpWa");if(wa)wa.onclick=()=>{const tem=TW.d.lojas.some(k=>k.client_id===id);TW.so="";TW.busca=tem?((c&&c.nome)||cl.name||""):"";TRP.fechar();renderTrafego("whatsapp")};
  const nv=r.querySelector("#trpNova");if(nv)nv.onclick=()=>tdForm(id);const lb=r.querySelector("#trpLemb");if(lb)lb.onclick=()=>tdForm(id,true);
  const sv=r.querySelector("#trpSalvar");if(sv)sv.onclick=async()=>{
    const row={client_id:id,atualizado_por:tdEu(),atualizado_em:new Date().toISOString()};
    r.querySelectorAll("[data-cfg]").forEach(e=>{const k=e.dataset.cfg,v=e.value.trim();
      row[k]=["verba_meta","verba_google","meta_custo_resultado"].includes(k)?(v===""?null:+v):["reuniao_mensal","relatorio_semanal"].includes(k)?v==="true":k==="gestor"?(v||null):(v||null)});
    sv.disabled=true;
    try{const{data,error}=await store.sb.from("trafego_cliente").upsert(row,{onConflict:"client_id"}).select().maybeSingle();if(error)throw error;
      TRP.cfg=data||{...TRP.cfg,...row};const cc=trTodosCli().find(y=>y.id===id);if(cc)cc.gestor=row.gestor;
      toast("Configuração salva.");trpPinta()}
    catch(e){sv.disabled=false;toast("Não foi possível salvar: "+(e.message||e),6000)}};
  if(typeof iniAnima==="function")iniAnima(r);
}
