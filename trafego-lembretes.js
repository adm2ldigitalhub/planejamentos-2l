/* =================== TRÁFEGO: LEMBRETES ===================
   O gestor anota o que o cliente pediu ("lembrar dia 15 de pausar a campanha do cliente X") com dia e hora.
   Na hora marcada:
   - o banco (tarefa a cada 5 min, trafego_lembretes) manda a notificação para o sino de quem vai fazer;
   - com a AURIA aberta, aparece um aviso vermelho fixo na tela (e a notificação do navegador, se liberada),
     com "Feito", "Adiar 1 hora" e "Abrir". O aviso só some quando a pessoa resolve ou adia.
   Quem recebe: o responsável da demanda; sem responsável, quem criou. */

const TL={vistos:{},timer:null};
const tlPode=()=>!!(S.admin||can("trafego")||can("trafego_lider"));
function tlPedePermissao(){try{if("Notification"in window&&Notification.permission==="default")Notification.requestPermission()}catch(e){}}
async function tlChecar(){
  if(!tlPode()||!store.sb||store.demo)return;
  const eu=(typeof glEmail==="function"&&glEmail()||"").toLowerCase();if(!eu)return;
  const{data,error}=await store.sb.from("trafego_demandas").select("id,titulo,client_id,lembrar_em,responsavel,criado_por,status")
    .lte("lembrar_em",new Date().toISOString()).in("status",["a_fazer","fazendo","com_cliente"]).order("lembrar_em").limit(20);
  if(error){console.warn("lembretes:",error);return}
  const meus=(data||[]).filter(d=>String(d.responsavel||d.criado_por||"").toLowerCase()===eu
    &&!(typeof trInativoId==="function"&&trInativoId(d.client_id)));   // lembrete de cliente pausado ou encerrado não toca
  tlPinta(meus);
}
function tlPinta(ls){
  tlEstilo();let box=$("#tlBox");
  if(!ls.length){if(box)box.remove();return}
  if(!box){box=document.createElement("div");box.id="tlBox";box.setAttribute("role","alert");document.body.appendChild(box)}
  const nome=id=>{const c=(S.clients||[]).find(x=>x.id===id);return c?c.name:""};
  box.innerHTML=ls.map(d=>`<div class="tl-it" data-id="${esc(d.id)}"><span class="tl-ic">⏰</span>
    <div class="tl-tx"><small>Lembrete${nome(d.client_id)?" · "+esc(nome(d.client_id)):""} · ${new Date(d.lembrar_em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}).replace(","," às")}</small><b>${esc(d.titulo)}</b></div>
    <div class="tl-bt"><button data-tl="feito">Feito</button><button data-tl="adiar">Adiar 1 hora</button><button data-tl="abrir">Abrir</button></div></div>`).join("");
  // notificação do navegador, uma vez por lembrete
  ls.forEach(d=>{if(TL.vistos[d.id])return;TL.vistos[d.id]=1;
    try{if("Notification"in window&&Notification.permission==="granted")new Notification("Lembrete: "+d.titulo,{body:nome(d.client_id)||"AURIA",tag:"tl-"+d.id,requireInteraction:true})}catch(e){}});
  box.querySelectorAll("[data-tl]").forEach(b=>b.onclick=async()=>{
    const id=b.closest(".tl-it").dataset.id,acao=b.dataset.tl;
    if(acao==="abrir"){if(typeof renderTrafego==="function"){await renderTrafego("demandas");if(typeof tdAbrir==="function")tdAbrir(id)}return}
    b.disabled=true;
    const patch=acao==="feito"?{status:"feito",concluida_em:new Date().toISOString(),concluida_por:glEmail()}:{lembrar_em:new Date(Date.now()+36e5).toISOString()};
    const{error}=await store.sb.from("trafego_demandas").update(patch).eq("id",id);
    if(error){b.disabled=false;toast("Não foi possível salvar: "+error.message,6000);return}
    if(acao==="adiar")delete TL.vistos[id];
    if(typeof TD!=="undefined"&&TD.lista){const x=TD.lista.find(y=>y.id===id);if(x)Object.assign(x,patch)}
    toast(acao==="feito"?"Lembrete concluído.":"Lembrete adiado em 1 hora.");tlChecar();
  });
}
function tlEstilo(){if($("#tl-style"))return;const st=document.createElement("style");st.id="tl-style";st.textContent=`
  #tlBox{position:fixed;left:50%;top:calc(12px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:60;display:grid;gap:8px;width:min(720px,calc(100vw - 24px))}
  .tl-it{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:var(--r-md,14px);background:#d93025;color:#fff;box-shadow:0 18px 40px -12px rgba(217,48,37,.6);animation:tlIn .3s var(--ease,ease)}
  .tl-ic{font-size:22px;animation:tlBate 1.2s ease-in-out infinite}
  .tl-tx{flex:1;min-width:0}.tl-tx small{display:block;opacity:.85;font-size:12px}.tl-tx b{display:block;font-size:15px;line-height:1.3}
  .tl-bt{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
  .tl-bt button{border:1px solid rgba(255,255,255,.45);background:rgba(255,255,255,.14);color:#fff;border-radius:var(--r-sm,10px);padding:6px 10px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}
  .tl-bt button:first-child{background:#fff;color:#b3261e;border-color:#fff}
  .td-lemb{color:#d93025;font-weight:600}
  @keyframes tlIn{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:none}}
  @keyframes tlBate{0%,100%{transform:rotate(0)}20%{transform:rotate(-14deg)}40%{transform:rotate(12deg)}60%{transform:rotate(-6deg)}}
  @media (prefers-reduced-motion:reduce){.tl-it,.tl-ic{animation:none}}
  @media (max-width:760px){.tl-it{flex-wrap:wrap}.tl-bt{width:100%;justify-content:stretch}.tl-bt button{flex:1}}`;document.head.appendChild(st)}

// começa junto com as notificações (depois do login) e confere a cada minuto
{const orig=ntCarregar;ntCarregar=async function(){const r=await orig.apply(this,arguments);
  if(!TL.timer&&tlPode()){tlChecar();TL.timer=setInterval(tlChecar,60e3);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)tlChecar()})}
  return r}}
