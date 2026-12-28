/* =================== CLIENTES: lista que abre, ordem, aviso prévio e implementação ===================
   Clicar num cliente da lista abre um painel logo abaixo, para resolver o básico sem entrar na ficha:
   situação (com o aviso prévio), vencimento, início, primeiro vencimento, os passos do onboarding e a implementação.
   Implementação: tarefa do cliente na lista IMPLEMENTAÇÃO (pasta PROJETOS) do ClickUp. A leitura fica guardada
   neste navegador e é refeita a cada 1 hora (ou no botão). Cliente sem tarefa lá conta como implementação concluída,
   menos quem está em iniciação. O administrador marca "Pago" aqui e a etiqueta "pago" vai para a tarefa no ClickUp. */

/* ---------- ordem da lista ---------- */
const clNome=(a,b)=>(a.name||"").localeCompare(b.name||"","pt-BR");
const clDesde=c=>String(c.start_date||c.created_at||"").slice(0,10)||"9999";
const CL_ORDENS={
  nome:{t:"Nome (A a Z)",f:clNome},
  antigos:{t:"Há mais tempo",f:(a,b)=>clDesde(a).localeCompare(clDesde(b))||clNome(a,b)},
  recentes:{t:"Entraram por último",f:(a,b)=>clDesde(b).localeCompare(clDesde(a))||clNome(a,b)},
  venc:{t:"Dia de vencimento",f:(a,b)=>((+a.due_day||99)-(+b.due_day||99))||clNome(a,b)}
};
try{S.cord=localStorage.getItem("cl-ordem")||"nome"}catch(_){S.cord="nome"}
const clOrdemSel=()=>`<select class="in cl-ord" id="cOrd" aria-label="Ordenar">${Object.entries(CL_ORDENS).map(([k,o])=>`<option value="${k}" ${S.cord===k?"selected":""}>${o.t}</option>`).join("")}</select>`;
const clDias=c=>{const d=c.start_date||String(c.created_at||"").slice(0,10);if(!d)return null;return Math.max(0,Math.round((new Date(isoDe(new Date())+"T00:00")-new Date(d+"T00:00"))/864e5))};
const clCap=s=>{s=String(s||"");return s.charAt(0).toUpperCase()+s.slice(1)};

/* ---------- implementação (ClickUp) ---------- */
const IMPL={d:null,em:null,busy:false,err:"",t:null},IMPL_K="impl-cache-v1";
try{const x=JSON.parse(localStorage.getItem(IMPL_K)||"null");if(x){IMPL.d=x.d;IMPL.em=x.em}}catch(_){}
const implPode=()=>typeof PDB!=="undefined"&&(coord()||can("postagens"));
const implGuarda=()=>{try{localStorage.setItem(IMPL_K,JSON.stringify({d:IMPL.d,em:IMPL.em}))}catch(_){}};
const implVelho=()=>!IMPL.em||Date.now()-new Date(IMPL.em).getTime()>60*60000;
async function implLer(forcar){
  if(!implPode()||IMPL.busy)return;IMPL.busy=true;IMPL.err="";clRepinta();
  try{const r=await PDB.clickup({acao:"implantacao",novo:!!forcar});
    if(r.semToken)throw new Error("o token do ClickUp ainda não foi cadastrado");if(r.erro)throw new Error(r.erro);
    IMPL.d={lista:r.lista,status:r.status||[],tarefas:r.tarefas||[]};IMPL.em=r.em||new Date().toISOString();implGuarda();
    if(forcar)toast("Implementações atualizadas do ClickUp.")}
  catch(e){IMPL.err=e.message||String(e);if(forcar)toast("Não foi possível ler o ClickUp: "+IMPL.err,7000)}
  finally{IMPL.busy=false;clRepinta()}
}
function implAuto(){
  if(!implPode())return;
  if(implVelho())implLer();
  if(!IMPL.t)IMPL.t=setInterval(()=>{if(document.visibilityState==="visible"&&["clients","ficha","inicio"].includes(S.view)&&implVelho())implLer()},60000);
}
const implNm=s=>norm(s).replace(/\b(implementacao|implantacao|projeto|cliente|ltda|eireli)\b/g," ").replace(/[^a-z0-9]+/g," ").trim();
// tarefa do cliente: a escolhida na mão ou a que tem o mesmo nome (ou a palavra principal do nome, se só um cliente tem ela)
function implTarefa(c){
  const ts=IMPL.d?.tarefas||[];if(!ts.length)return null;
  if(c.impl_task)return ts.find(t=>t.id===c.impl_task)||null;
  const cn=implNm(c.name);if(!cn)return null;
  let ms=ts.filter(t=>{const tn=implNm(t.nome);return tn&&(tn===cn||(tn.length>=4&&cn.includes(tn))||(cn.length>=4&&tn.includes(cn)))});
  if(!ms.length){const p=cn.split(" ").find(w=>w.length>=4);
    if(p&&S.clients.filter(x=>implNm(x.name).split(" ").includes(p)).length===1)ms=ts.filter(t=>implNm(t.nome).split(" ").includes(p))}
  return ms.sort((a,b)=>(b.criado||0)-(a.criado||0))[0]||null;
}
const implFeito=t=>!!t&&(t.tipo==="closed"||t.tipo==="done"||/conclu|finaliz/i.test(t.status||""));
const implPago=t=>!!t&&(t.tags||[]).some(x=>/^pago$/i.test(String(x).trim()));
function implDe(c){
  if(!IMPL.d)return null;
  const t=implTarefa(c);
  if(t)return{t,feito:implFeito(t),txt:implFeito(t)?"Concluída":clCap(t.status),pago:implPago(t)};
  return stOf(c)==="onboarding"?{t:null,feito:false,sem:true,txt:"Sem tarefa no ClickUp"}:{t:null,feito:true,txt:"Concluída"};
}
async function implMarcarPago(c,ligar){
  const i=implDe(c);if(!i?.t)return;
  try{await PDB.clickup({acao:"etiqueta",tarefa:i.t.id,tag:"pago",ligar});
    i.t.tags=ligar?[...(i.t.tags||[]).filter(x=>!/^pago$/i.test(x)),"pago"]:(i.t.tags||[]).filter(x=>!/^pago$/i.test(x));implGuarda();
    toast(ligar?`${c.name}: marcado como pago no ClickUp.`:`${c.name}: etiqueta pago tirada no ClickUp.`)}
  catch(e){toast("Não foi possível mudar no ClickUp: "+(e.message||e),7000)}
  clRepinta(true);
}

/* ---------- situação: aviso prévio ---------- */
function mudarStatus(c,novo,depois){
  if(novo===stOf(c)){depois&&depois();return}
  if(novo==="aviso")return avisoModal(c,depois);
  if(stOf(c)==="aviso"&&novo!=="encerrado"){c.aviso_em=null;c.end_date=null}   // desistiu de sair: limpa o aviso
  c.status=novo;saveClientSoon(c);toast(`${c.name}: ${STATUS[novo]}.`);
  if(typeof trSituacaoMudou==="function")trSituacaoMudou();   // pausado/encerrado sai das pendências do tráfego
  if(typeof NT!=="undefined"&&NT.ok&&typeof cliInativo==="function"&&cliInativo(c.id)){NT.lista=NT.lista.filter(n=>n.tipo==="status"||n.client_id!==c.id);ntSino()}
  depois&&depois();
}
function avisoModal(c,depois){
  const hoje=isoDe(new Date());
  const w=modal(`<h2>Aviso prévio</h2>
    <p class="hint" style="margin:-4px 0 14px">${esc(c.name)} avisou que vai sair. O aviso é de 30 dias: o atendimento continua até o vencimento seguinte${c.due_day?` (dia ${+c.due_day})`:""}.</p>
    <div class="grid2"><label class="field"><span>Avisou em</span><input class="in" type="date" id="avEm" value="${hoje}"></label>
      <label class="field"><span>Atende até</span><input class="in" type="date" id="avFim" value="${fimDoAviso(c,hoje)||""}"></label></div>
    ${c.due_day?"":`<p class="hint" style="margin-top:8px">Sem dia de vencimento na ficha: contei 30 dias corridos.</p>`}
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="avNo">Cancelar</button><button class="btn primary" id="avOk">Colocar em aviso prévio</button></div>`);
  $("#avEm",w).onchange=e=>{if(e.target.value)$("#avFim",w).value=fimDoAviso(c,e.target.value)||""};
  const sai=()=>{w.remove();depois&&depois()};   // cancelar ou clicar fora: a tela volta a mostrar a situação salva
  $("#avNo",w).onclick=sai;w.onclick=e=>{if(e.target===w)sai()};
  $("#avOk",w).onclick=()=>{c.status="aviso";c.aviso_em=$("#avEm",w).value||hoje;c.end_date=$("#avFim",w).value||fimDoAviso(c,c.aviso_em);
    saveClientSoon(c);w.remove();toast(`${c.name} em aviso prévio: atende até ${brDate(c.end_date)}.`);depois&&depois()};
}

/* ---------- linha da lista e painel ---------- */
function clResumo(c){
  const st=stOf(c),out=[];
  if(st==="onboarding"){
    if(coord()&&typeof onbPassos==="function"&&typeof INI!=="undefined"&&INI.pc){const ps=onbPassos(c),i=ps.findIndex(x=>!x.ok);
      out.push(i<0?"Onboarding completo: pode passar para Ativo":`Passo ${i+1} de ${ps.length}: ${ps[i].t}${ps[i].info?` (${ps[i].info})`:""}`)}
    const d=clDias(c);if(d!=null)out.push(`em iniciação há ${d} dia${d===1?"":"s"}`);
  }
  if(st==="aviso"){const f=c.end_date;out.push(!f?"Aviso prévio sem data final":f<isoDe(new Date())?`Aviso prévio acabou em ${brDate(f)}: mudar para Inativo`:`Aviso prévio: atende até ${brDate(f)}`)}
  const pv=primeiroVenc(c);if(pv&&pv>=isoDe(new Date()))out.push(`1º vencimento ${brDate(pv)}`);
  const i=implDe(c);if(i&&(st==="onboarding"||(i.t&&!i.feito)))out.push(`Implementação: ${i.txt.charAt(0).toLowerCase()+i.txt.slice(1)}${i.pago?" · pago":""}`);
  return out.map(esc).join(" · ");
}
function clLinha(c,pend){
  const st=stOf(c),ab=S.cOpen===c.id,r=clResumo(c);
  return`<div class="cl-item ${ab?"open":""}"><button class="row" data-id="${c.id}" aria-expanded="${ab}"><div class="cl-id">${typeof clLogo==="function"?clLogo(c,40):""}<div><div class="name">${esc(c.name)}</div>
      <div class="pkg">${esc(pkgText(c))}${c.due_day?` · vence dia ${+c.due_day}`:""}</div>${r?`<div class="pkg cl-res">${r}</div>`:""}</div></div>
    <div class="rowr">${pend?`<span class="pill semct" title="Nenhum contrato assinado no sistema. Gere ou anexe o PDF na ficha.">Contrato pendente</span>`:""}${S.admin&&c.parceiro?`<span class="pill parc" title="Atendido sem cobrança">Não pagante</span>`:""}<span class="pill ${st}">${STATUS[st]}</span><span class="cl-seta" aria-hidden="true">▾</span></div></button>
    ${ab?clPainel(c):""}</div>`;
}
function clPainel(c){
  const st=stOf(c),co=coord(),i=implDe(c),pf=primeiroVenc(c);
  const ps=co&&st==="onboarding"&&typeof onbPassos==="function"&&INI.pc?onbPassos(c):[];
  const ts=(IMPL.d?.tarefas||[]).slice().sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"));
  const quando=IMPL.em?new Date(IMPL.em).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}):"";
  return`<div class="cl-painel" data-cid="${c.id}">
    <div class="cl-grid">
      <label class="field"><span>Situação</span><select class="in" data-q="st">${Object.entries(STATUS).map(([k,t])=>`<option value="${k}" ${st===k?"selected":""}>${t}</option>`).join("")}</select></label>
      <label class="field"><span>Dia de vencimento</span><select class="in" data-q="due">${optsHTML(D4.dias,c.due_day,"Sem dia definido")}</select></label>
      <label class="field"><span>Início</span><input class="in" type="date" data-q="start" value="${esc(c.start_date||"")}"></label>
      <label class="field"><span>1º vencimento${c.first_due?"":` <em class="auto">automático</em>`}</span><input class="in" type="date" data-q="first" value="${esc(pf||"")}"></label>
      ${st==="aviso"?`<label class="field"><span>Atende até</span><input class="in" type="date" data-q="fim" value="${esc(c.end_date||"")}"></label>`:""}
    </div>
    ${ps.length?`<div class="cl-sub"><b>Onboarding</b><span class="hint">${ps.filter(x=>x.ok).length} de ${ps.length} feitos</span></div>
      <ol class="cl-passos">${ps.map(x=>`<li class="${x.ok?"ok":""}"><i>${x.ok?"✓":""}</i><div><b>${esc(x.t)}</b><small>${esc(x.info||"")}</small></div></li>`).join("")}</ol>`:""}
    ${implPode()&&!(st==="ativo"&&i&&i.feito)?`<div class="cl-sub"><b>Implementação</b>
      ${IMPL.d&&i?`<span class="cl-impl ${i.feito?"ok":i.sem?"sem":"and"}">${esc(i.txt)}</span>`:IMPL.busy?`<span class="hint">lendo o ClickUp…</span>`:IMPL.err?`<span class="hint" style="color:#d93025">${esc(IMPL.err)}</span>`:`<span class="hint">ainda não lida</span>`}
      ${i?.t?`<a href="${esc(i.t.url)}" target="_blank" rel="noopener" class="btn ghost small">Abrir no ClickUp</a>`:""}
      ${i?.t&&S.admin?`<label class="chk cl-pago"><input type="checkbox" data-q="pago" ${i.pago?"checked":""}><span>Pago</span></label>`:i?.t&&i.pago?`<span class="pill sent">Pago</span>`:""}
      ${co&&IMPL.d?`<select class="in cl-ligar" data-q="task"><option value="">${i?.t?"Trocar a tarefa…":"Ligar a uma tarefa…"}</option>${c.impl_task?`<option value="-">Voltar ao automático (pelo nome)</option>`:""}${ts.map(t=>`<option value="${t.id}">${esc(t.nome)} · ${esc(t.status)}</option>`).join("")}</select>`:""}
      <span class="spacer"></span><button class="btn ghost small" data-q="atu" ${IMPL.busy?"disabled":""}>${IMPL.busy?"Atualizando…":"Atualizar"}</button>${quando?`<span class="hint">lido às ${quando}</span>`:""}
    </div>`:""}
    <div class="rowbtns" style="margin-top:14px"><button class="btn primary small" data-q="ficha">Abrir ficha</button>${["aviso","encerrado"].includes(stOf(c))&&(can("clientes")||coord())?`<button class="btn ghost small" data-q="saida">Passo a passo de saída</button>`:""}${can("clientes")||coord()?`<button class="btn ghost small" data-q="retro" title="Resumo do que foi feito, para quem encerrou ou cancelou um serviço">Retrospectiva</button>`:""}${live(c)&&can("planejamentos")?`<button class="btn ghost small" data-q="plan" title="A mesma tela que o cliente vê, com os botões de enviar relatório semanal e identidade">Ver área do cliente</button>`:""}${live(c)&&(can("planejamentos")||coord())?`<button class="btn ghost small" data-q="link" title="Link fixo do cliente, sem login, com o planejamento de cada mês">Copiar link do cliente</button>`:""}</div>
  </div>`;
}
function clEstilo(){if($("#cl-style"))return;const st=document.createElement("style");st.id="cl-style";st.textContent=`
  .cl-ord{width:auto;min-width:170px;height:40px}
  .cl-item.open>.row{border-color:var(--accent);border-bottom-left-radius:0;border-bottom-right-radius:0}
  .cl-seta{color:var(--muted);transition:transform .15s;font-size:12px}.cl-item.open .cl-seta{transform:rotate(180deg)}
  .row .cl-res{margin-top:3px;color:var(--text);opacity:.78}
  .cl-painel{border:1px solid var(--accent);border-top:0;border-radius:0 0 12px 12px;background:var(--surface);padding:14px 16px 16px}
  .cl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
  .cl-sub{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
  .cl-sub>b{font-size:14px}.cl-sub .spacer{flex:1}
  .cl-passos{list-style:none;margin:8px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px}
  .cl-passos li{display:flex;gap:8px;align-items:flex-start;font-size:13px}.cl-passos li small{display:block;color:var(--muted)}
  .cl-passos li i{flex:none;width:18px;height:18px;border-radius:50%;border:1.5px solid var(--line);display:grid;place-items:center;font-style:normal;font-size:11px;margin-top:1px}
  .cl-passos li.ok i{background:#2e9e5b;border-color:#2e9e5b;color:#fff}.cl-passos li.ok b{opacity:.65}
  .cl-impl{padding:3px 10px;border-radius:999px;font-size:13px;font-weight:600;background:var(--surface2)}
  .cl-impl.ok{color:#2e9e5b}.cl-impl.and{color:#d98a1e}.cl-impl.sem{color:var(--muted)}
  .cl-ligar{width:auto;max-width:280px;height:32px}.cl-pago{display:inline-flex}
`;document.head.appendChild(st)}

function clBind(m){
  clEstilo();
  const os=$("#cOrd");if(os)os.onchange=e=>{S.cord=e.target.value;try{localStorage.setItem("cl-ordem",S.cord)}catch(_){}renderClients()};
  m.querySelectorAll(".row[data-id]").forEach(b=>b.onclick=()=>{flushTimers();S.cOpen=S.cOpen===b.dataset.id?null:b.dataset.id;renderClients()});
  const box=m.querySelector(".cl-painel");if(box)clBindPainel(box,S.clients.find(c=>c.id===box.dataset.cid));
  implAuto();
  if(coord()&&typeof iniPc==="function"&&!INI.pc&&!S.clPc){S.clPc=true;iniPc().then(()=>{if(S.view==="clients")clRepinta()})}
}
function clBindPainel(box,c){
  if(!c)return;
  const q=k=>box.querySelector(`[data-q="${k}"]`),salva=()=>{saveClientSoon(c);renderClients()};
  // datas: salva sem redesenhar a lista (o navegador avisa a cada número digitado)
  const data=(el,fn)=>()=>{if(el.value&&el.value<"1990")return;fn(el.value||null);saveClientSoon(c);const f=q("first");if(f!==el)f.value=primeiroVenc(c)||"";
    const res=box.closest(".cl-item")?.querySelector(".cl-res"),h=clResumo(c);if(res&&h)res.innerHTML=h};
  q("st").onchange=e=>mudarStatus(c,e.target.value,()=>renderClients());
  q("due").onchange=e=>{c.due_day=+e.target.value||null;salva()};
  q("start").onchange=data(q("start"),v=>{c.start_date=v});
  q("first").onchange=data(q("first"),v=>{c.first_due=v&&v!==primeiroVencAuto(c)?v:null});
  const f=q("fim");if(f)f.onchange=data(f,v=>{c.end_date=v});
  const pg=q("pago");if(pg)pg.onchange=e=>{pg.disabled=true;implMarcarPago(c,e.target.checked)};
  const tk=q("task");if(tk)tk.onchange=e=>{const v=e.target.value;if(!v)return;c.impl_task=v==="-"?null:v;salva()};
  const at=q("atu");if(at)at.onclick=()=>implLer(true);
  q("ficha").onclick=()=>openFicha(c.id);
  const pl=q("plan");if(pl)pl.onclick=()=>{flushTimers();openClient(c.id)};
  const lk=q("link");if(lk)lk.onclick=()=>plCopiarLink(c);
  const rt=q("retro");if(rt)rt.onclick=()=>plRetro(c);
  const sd=q("saida");if(sd)sd.onclick=()=>plSaida(c);
}
// redesenha sem atrapalhar quem está digitando
function clRepinta(force){
  if(S.view==="clients"){const a=document.activeElement;if(!force&&a&&a.closest&&a.closest("#main")&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))return;
    const y=window.scrollY;renderClients();window.scrollTo(0,y)}
  else if(S.view==="ficha"&&S.fichaId&&typeof fichaOnb==="function"){const c=S.clients.find(x=>x.id===S.fichaId);if(c)fichaOnb(c)}
}
