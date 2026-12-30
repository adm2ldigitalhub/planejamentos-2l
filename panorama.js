/* Panorama do cliente: o que ele quer, para quem vende, do que gosta, o que não quer e quem aparece.
   Fica na ficha. Cada anotação vira uma linha nova no banco (cliente_panorama) e vale a mais recente; rascunho aparece como "a confirmar". */
const PAN={dados:null};
const PAN_C=[["objetivo","Objetivo","O que ele quer agora: vender mais, ficar conhecido, abrir outra loja…"],["publico","Público e produto","Para quem vende, faixa de preço e o que mais quer girar"],["gosta","Gosta de","Estilo de arte e de vídeo, o que ele já elogiou"],["nao_quer","Não quer","O que ele já reprovou ou não aceita"],["quem","Quem aparece e quem aprova","Quem topa gravar e quem dá o OK"]];
const panDe=(cid,k)=>{const x=PAN.dados&&PAN.dados[cid]&&PAN.dados[cid][k];return x&&x.texto?x:null};
async function panCarregar(cid){
  if(!PAN.dados)PAN.dados={};
  if(store.demo){if(!PAN.dados[cid])PAN.dados[cid]={gosta:{texto:"Vídeo de humor com a equipe e arte com preço grande.",confirmado:false,fonte:"Drive",por:"agente de conteúdo",em:new Date().toISOString()}};return}
  const{data,error}=await store.sb.from("cliente_panorama_atual").select("*").eq("client_id",cid);if(error)throw error;
  PAN.dados[cid]=Object.fromEntries(data.map(x=>[x.campo,x]))}
const panQuem=x=>/@/.test(x.por)?x.por.split("@")[0].split(/[._]/)[0].replace(/^./,l=>l.toUpperCase()):"Agente de conteúdo";
const panDia=x=>new Date(x.em).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"});
function panEstilo(){if(document.getElementById("panCss"))return;const s=document.createElement("style");s.id="panCss";s.textContent=`
.pan-i{padding:14px 0;border-top:1px solid var(--line);display:grid;grid-template-columns:170px minmax(0,1fr) auto;gap:4px 18px;align-items:start}.pan-i:first-child{border-top:0;padding-top:0}
.pan-i b{font-size:14px}.pan-i p{margin:0;max-width:62ch;white-space:pre-line;overflow-wrap:anywhere}.pan-i small{display:block;color:var(--muted);font-size:12.5px;margin-top:4px}.pan-i .vz{color:var(--muted)}.pan-i .ac{color:var(--accent);font-weight:600}
.pan-b{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.pan-i textarea{width:100%}.pan-h{max-width:260px;margin:0 0 16px}
.pan-r{background:var(--surface2);border-radius:var(--r-sm,10px);padding:12px 16px;margin:12px 0}.pan-r p{margin:0 0 6px;max-width:72ch;overflow-wrap:anywhere}.pan-r p:last-child{margin:0}
@media(max-width:640px){.pan-i{grid-template-columns:minmax(0,1fr)}.pan-b{justify-content:flex-start;margin-top:6px}.pan-h{max-width:none}}`;document.head.appendChild(s)}
function panPinta(cid,edita){
  const b=$("#panBox");if(!b||S.fichaId!==cid)return;
  b.innerHTML=PAN_C.map(([k,t,d])=>{const x=panDe(cid,k),ed=edita===k;
    return`<div class="pan-i" data-c="${k}"><b>${t}</b><div>${ed?`<textarea class="in" rows="3" maxlength="1500" aria-label="${t}" placeholder="${esc(d)}">${esc(x?x.texto:"")}</textarea>`:x?`<p>${esc(x.texto)}</p><small>${x.confirmado?"":'<span class="ac">A confirmar</span> · '}${esc(panQuem(x))}, ${panDia(x)}${x.fonte?" · "+esc(x.fonte):""}</small>`:`<p class="vz">Falta anotar</p>`}</div>
      <div class="pan-b">${!can("clientes")?"":ed?`<button class="btn ghost small" type="button" data-pa="sai">Cancelar</button><button class="btn primary small" type="button" data-pa="ok">Salvar</button>`:`${x&&!x.confirmado?`<button class="btn primary small" type="button" data-pa="sim">É isso</button>`:""}<button class="btn ghost small" type="button" data-pa="ed">${x?"Corrigir":"Anotar"}</button>`}</div></div>`}).join("");
  const f=$('[data-fs="pan"]'),xs=PAN_C.map(([k])=>panDe(cid,k)),falta=xs.filter(x=>!x).length,conf=xs.filter(x=>x&&!x.confirmado).length;
  if(f){f.textContent=[conf&&conf+" a confirmar",falta&&falta+" por anotar"].filter(Boolean).join(" · ")||"✓ Completo";f.classList.toggle("ok",!conf&&!falta)}
  if(edita){const a=b.querySelector("textarea");if(a)a.focus()}}
async function panGrava(cid,k,texto,fonte){
  const x={client_id:cid,campo:k,texto,confirmado:true,fonte:fonte||null};
  if(!store.demo){const{error}=await store.sb.from("cliente_panorama").insert(x);if(error)throw error}
  PAN.dados[cid][k]={...x,por:glEmail(),em:new Date().toISOString()}}
async function fichaPanorama(c){
  const b=$("#panBox");if(!b)return;panEstilo();const cid=c.id;
  // quem está escrevendo não perde o texto se a ficha se redesenhar
  const esc0=b.querySelector("textarea");if(esc0)return;
  if(PAN.dados&&PAN.dados[cid])panPinta(cid);
  b.onclick=async e=>{const a=e.target.closest("[data-pa]");if(!a||a.disabled)return;const k=a.closest(".pan-i").dataset.c,q=a.dataset.pa,x=panDe(cid,k);
    if(q==="ed")return panPinta(cid,k);if(q==="sai")return panPinta(cid);
    const t=q==="sim"?x.texto:b.querySelector("textarea").value.trim();
    if(q==="ok"&&t===(x?x.texto:"")&&(!x||x.confirmado))return panPinta(cid);
    a.disabled=true;
    try{await panGrava(cid,k,t,q==="sim"?x.fonte:null);panPinta(cid)}catch(err){console.error(err);a.disabled=false;toast("Não salvou. Tente de novo.")}};
  try{await panCarregar(cid);if(!b.querySelector("textarea"))panPinta(cid)}
  catch(e){console.error(e);if(b.isConnected&&!(PAN.dados&&PAN.dados[cid]))b.innerHTML=`<p class="hint">Não foi possível ler o panorama.</p>`}}
// resumo na aba Ideias, quando uma loja está escolhida
async function panResumo(cid,el){
  if(!el)return;if(!cid){el.innerHTML="";return}panEstilo();el.dataset.cid=cid;
  try{await panCarregar(cid)}catch(e){console.error(e);el.innerHTML="";return}
  if(el.dataset.cid!==cid||!el.isConnected)return;
  const l=["gosta","nao_quer","quem"].map(k=>[PAN_C.find(c=>c[0]===k)[1],panDe(cid,k)]).filter(([,x])=>x);
  el.innerHTML=l.length?`<div class="pan-r">${l.map(([t,x])=>`<p><b>${t}:</b> ${esc(x.texto)}${x.confirmado?"":" <small>(a confirmar)</small>"}</p>`).join("")}</div>`:""}
