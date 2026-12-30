/* =================== TRÁFEGO → METAS E VERBAS (em lote) ===================
   Cadastro rápido, para todos os clientes de uma vez, da verba do mês (Meta e Google) e da meta de custo por resultado.
   Sem meta, os agentes só comparam o cliente com ele mesmo; sem verba certa, o controle de ritmo erra.
   O gasto real (mês passado, este mês e 30 dias) aparece ao lado como referência. Grava em trafego_cliente. */
const TM={d:null,mud:{},filtro:"todos",busca:""};

function tmEstilo(){if($("#tm-style"))return;const st=document.createElement("style");st.id="tm-style";st.textContent=`
  .tm-sheet{width:min(1120px,96vw)!important;max-width:none!important}
  .tm-top{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 10px}
  .tm-top .in{flex:1;min-width:180px}
  .tm-chips{display:flex;gap:6px;flex-wrap:wrap}
  .tm-chips button{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer}
  .tm-chips button[aria-pressed=true]{background:var(--text);color:var(--bg);border-color:var(--text)}
  .tm-chips button i{font-style:normal;opacity:.6;margin-left:4px}
  .tm-lista{max-height:min(62vh,640px);overflow:auto;border:1px solid var(--line);border-radius:var(--r-md,14px)}
  .tm-cab,.tm-lin{display:grid;grid-template-columns:minmax(150px,1.5fr) 1.4fr 1fr 1fr 1fr 1fr;gap:10px;align-items:center;padding:9px 12px}
  .tm-cab{position:sticky;top:0;z-index:1;background:var(--surface2);font-size:12px;color:var(--muted);font-weight:600}
  .tm-lin{border-top:1px solid var(--line);font-size:13px}
  .tm-lin.mud{background:color-mix(in srgb,var(--accent) 9%,transparent)}
  .tm-lin b{font-weight:600}
  .tm-lin small{display:block;color:var(--muted);font-size:11.5px;line-height:1.45}
  .tm-lin .in{width:100%;padding:7px 9px;font-size:13px}
  .tm-al{color:var(--danger,#d64545)!important}
  .tm-usa{font-size:11.5px;color:var(--accent);cursor:pointer;background:none;border:0;padding:0;margin-top:3px;font:inherit;font-size:11.5px;text-decoration:underline}
  .tm-rot{display:none;font-size:11.5px;color:var(--muted)}
  @media(max-width:760px){.tm-cab{display:none}.tm-lin{grid-template-columns:1fr 1fr}.tm-lin>div:first-child,.tm-lin>div:nth-child(2){grid-column:1/-1}.tm-rot{display:block}}
  .tm-pe{display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap;margin-top:12px}
  .tm-pe .hint{margin:0;max-width:620px}`;document.head.appendChild(st)}

function tmPode(){return!!(S.admin||(typeof can==="function"&&(can("trafego")||can("trafego_lider"))))}
const tmR=v=>v==null||v===""?"—":trR(v);
const tmN=v=>v===""||v==null?null:Math.round(Number(String(v).replace(",","."))*100)/100;

async function trMetasAbrir(){
  tmEstilo();trpEstilo();
  const{data,error}=await store.sb.rpc("trafego_metas_lista");
  if(error){toast("Não foi possível abrir: "+error.message,7000);return}
  if(!data){toast("Só quem é da equipe de tráfego vê esta lista.");return}
  TM.d=data;TM.mud={};TM.filtro="semmeta";TM.busca="";
  const w=modal(`<h2>Metas e verbas dos clientes</h2>
    <p class="sub" style="margin:-8px 0 12px">Cadastre de uma vez a verba do mês e quanto cada resultado (conversa ou lead) pode custar. É com isso que os agentes dizem se um cliente está bem ou caro, e que o ritmo da verba é conferido.</p>
    <div class="tm-top"><input class="in" id="tmBusca" placeholder="Buscar cliente"><div class="tm-chips" id="tmChips"></div></div>
    <div class="tm-lista" id="tmLista"></div>
    <div class="trp-motivo" id="tmMot" hidden><b style="font-size:13px;display:block;margin-bottom:8px">Por que a verba mudou? <span class="hint">vale para as verbas alteradas agora</span></b>${trpChips(TRP_MOTIVO,"motivo")}<input class="in" id="tmMotivo" maxlength="240" placeholder="Escreva ou escolha acima" aria-label="Por que a verba mudou" style="width:100%"></div>
    <div class="tm-pe"><p class="hint">Valores da verba são brutos (com imposto). A meta de custo é por resultado no Meta. "Usar" preenche com o custo médio dos últimos 30 dias, como ponto de partida: confira antes de salvar.</p>
      <div style="display:flex;gap:8px"><button class="btn ghost" id="tmX">Fechar</button>${tmPode()?`<button class="btn primary" id="tmOk" disabled>Salvar</button>`:""}</div></div>`);
  $(".sheet",w).classList.add("tm-sheet");
  $("#tmBusca",w).oninput=e=>{TM.busca=e.target.value.toLowerCase();tmLista(w)};
  w.querySelectorAll("[data-motivo]").forEach(b=>b.onclick=()=>{$("#tmMotivo",w).value=b.dataset.motivo});
  $("#tmX",w).onclick=()=>{if(Object.keys(TM.mud).length&&!confirm("Sair sem salvar as alterações?"))return;w.remove()};
  const ok=$("#tmOk",w);if(ok)ok.onclick=()=>tmSalvar(w);
  tmLista(w);
}

function tmVal(c,k){return Object.prototype.hasOwnProperty.call(TM.mud[c.id]||{},k)?TM.mud[c.id][k]:c[k]}
// clientes que já tinham verba e tiveram o valor alterado: pedem o motivo
const tmVerbaMudou=()=>Object.keys(TM.mud).filter(id=>{const c=TM.d.clientes.find(x=>x.id===id)||{};return["verba_meta","verba_google"].some(k=>k in TM.mud[id]&&+c[k]>0)});
function tmAlerta(c){const v=+tmVal(c,"verba_meta")||0,p=+c.gasto_mes_passado||0;return v>0&&p>v*1.1?Math.round(p/v*100):null}
const TMF=[["semmeta","Sem meta de custo",c=>tmVal(c,"meta_custo_resultado")==null],["semverba","Sem verba",c=>!(+tmVal(c,"verba_meta")>0)],
  ["acima","Gastou acima da verba",c=>tmAlerta(c)!=null],["todos","Todos",()=>true]];

function tmLista(w){
  const cs=(TM.d.clientes||[]).filter(c=>!TM.busca||String(c.nome).toLowerCase().includes(TM.busca));
  $("#tmChips",w).innerHTML=TMF.map(([k,r,f])=>`<button data-tmf="${k}" aria-pressed="${TM.filtro===k}">${r}<i>${cs.filter(f).length}</i></button>`).join("");
  w.querySelectorAll("[data-tmf]").forEach(b=>b.onclick=()=>{TM.filtro=b.dataset.tmf;tmLista(w)});
  const f=(TMF.find(x=>x[0]===TM.filtro)||TMF[3])[2],lista=cs.filter(f),pode=tmPode();
  const inp=(c,k,ph)=>`<input class="in" type="number" min="0" step="${k==="meta_custo_resultado"?"0.5":"50"}" inputmode="decimal" data-tmc="${esc(c.id)}" data-tmk="${k}"
      value="${esc(tmVal(c,k)??"")}" placeholder="${esc(ph||"")}" ${pode?"":"disabled"} aria-label="${k}">`;
  $("#tmLista",w).innerHTML=`<div class="tm-cab"><div>Cliente</div><div>Gasto no Meta</div><div>Custo por resultado (30 dias)</div><div>Verba Meta / mês</div><div>Verba Google / mês</div><div>Meta de custo por resultado</div></div>
    ${lista.length?lista.map(c=>{const cpr=+c.res_30>0?Math.round(c.gasto_30/c.res_30*100)/100:null,al=tmAlerta(c);
      return`<div class="tm-lin ${TM.mud[c.id]?"mud":""}" data-lin="${esc(c.id)}">
        <div><b>${esc(c.nome)}</b><small>${esc([c.segmento,c.status==="onboarding"?"em iniciação":c.status==="aviso_previo"?"aviso prévio":""].filter(Boolean).join(" · "))}</small></div>
        <div><small>Mês passado: <b class="${al?"tm-al":""}">${tmR(c.gasto_mes_passado)}</b>${al?` <span class="tm-al">(${al}% da verba)</span>`:""}</small><small>Este mês: ${tmR(c.gasto_mes)}</small></div>
        <div><span class="tm-rot">Custo por resultado (30 dias)</span>${cpr!=null?`<b>${trR(cpr)}</b><small>${Number(c.res_30).toLocaleString("pt-BR")} resultados</small>`:`<small>${+c.gasto_30>0?"gastou sem resultado":"sem gasto"}</small>`}</div>
        <div><span class="tm-rot">Verba Meta / mês</span>${inp(c,"verba_meta")}</div>
        <div><span class="tm-rot">Verba Google / mês</span>${c.tem_google||tmVal(c,"verba_google")!=null?inp(c,"verba_google"):`<small>sem conta Google</small>`}</div>
        <div><span class="tm-rot">Meta de custo por resultado</span>${inp(c,"meta_custo_resultado",cpr!=null?String(cpr).replace(".",","):"")}
          ${pode&&cpr!=null&&tmVal(c,"meta_custo_resultado")==null?`<button class="tm-usa" data-usa="${esc(c.id)}" data-v="${cpr}">Usar ${trR(cpr)}</button>`:""}</div>
      </div>`}).join(""):`<div class="empty" style="margin:18px"><strong>Nada aqui</strong>Troque o filtro acima.</div>`}`;
  w.querySelectorAll("[data-tmc]").forEach(e=>e.oninput=()=>tmMarca(w,e.dataset.tmc,e.dataset.tmk,tmN(e.value),false));
  w.querySelectorAll("[data-usa]").forEach(b=>b.onclick=()=>tmMarca(w,b.dataset.usa,"meta_custo_resultado",+b.dataset.v,true));
}
function tmMarca(w,id,k,v,repinta){
  const c=(TM.d.clientes||[]).find(x=>x.id===id);if(!c)return;
  const m=TM.mud[id]||{};if((c[k]??null)===v)delete m[k];else m[k]=v;
  if(Object.keys(m).length)TM.mud[id]=m;else delete TM.mud[id];
  const n=Object.keys(TM.mud).length,ok=$("#tmOk",w);if(ok){ok.disabled=!n;ok.textContent=n?`Salvar (${n} cliente${n>1?"s":""})`:"Salvar"}
  $("#tmMot",w).hidden=!tmVerbaMudou().length;
  const l=w.querySelector(`[data-lin="${CSS.escape(id)}"]`);if(l)l.classList.toggle("mud",!!TM.mud[id]);
  if(repinta)tmLista(w);
}
async function tmSalvar(w){
  const ids=Object.keys(TM.mud);if(!ids.length)return;
  for(const id of ids){const m=TM.mud[id];for(const k in m)if(m[k]!=null&&!(m[k]>=0)){toast("Confira os valores: só números positivos.");return}}
  const vm=tmVerbaMudou(),mot=$("#tmMotivo",w).value.trim();if(vm.length&&!mot){$("#tmMotivo",w).focus();toast("Diga por que a verba mudou.");return}
  const ok=$("#tmOk",w);ok.disabled=true;ok.textContent="Salvando…";
  const eu=(typeof tdEu==="function"&&tdEu())||null,agora=new Date().toISOString();
  // Todas as linhas com as mesmas colunas: numa gravação em lote, coluna faltando viraria vazio.
  const linhas=ids.map(id=>{const c=TM.d.clientes.find(x=>x.id===id)||{};
    return{client_id:id,verba_meta:tmVal(c,"verba_meta")??null,verba_google:tmVal(c,"verba_google")??null,
      meta_custo_resultado:tmVal(c,"meta_custo_resultado")??null,atualizado_por:eu,atualizado_em:agora}});
  const{error}=await store.sb.from("trafego_cliente").upsert(linhas,{onConflict:"client_id"});
  if(error){ok.disabled=false;ok.textContent="Salvar";toast("Não foi possível salvar: "+error.message,7000);return}
  if(vm.length)await trpMotivoGrava(vm,mot).catch(e=>toast("Verba salva, mas o motivo não: "+(e.message||e),6000));
  $("#tmMotivo",w).value="";$("#tmMot",w).hidden=true;
  for(const id of ids){const c=TM.d.clientes.find(x=>x.id===id);if(c)Object.assign(c,TM.mud[id])}
  TM.mud={};toast(`Salvo para ${ids.length} cliente${ids.length>1?"s":""}.`);ok.textContent="Salvar";tmLista(w);
  if(typeof TF!=="undefined")TF.em=0;
}
