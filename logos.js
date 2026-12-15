/* =================== LOGO DO CLIENTE ===================
   clients.logo = endereço da imagem (bucket público "logos" do Supabase, ou arquivo aberto do Drive pelo lh3.googleusercontent.com)
   clients.logo_fundo = cor do selo atrás da logo: #ffffff (logo escura), #151515 (logo branca) ou a cor do fundo da própria imagem.
   Aparece na lista de clientes, na ficha (com Enviar/Trocar/Tirar), no link do cliente e na capa da prévia do WhatsApp.
   Sem logo: selo com as iniciais do cliente. */
(function(){
  const st=document.createElement("style");
  st.textContent=`.lgsel{flex:0 0 auto;display:grid;place-items:center;overflow:hidden;border-radius:12px;border:1px solid var(--line,#2a2a2a);font-weight:700;letter-spacing:.02em}
.lgsel img{max-width:80%;max-height:80%;object-fit:contain;display:block}.lgsel.cheio img{max-width:100%;max-height:100%}
.lgsel.ini{background:rgba(255,107,26,.14);color:#ff6b1a}
.cl-id{display:flex;align-items:center;gap:12px;min-width:0}
.lgficha{display:flex;flex-direction:column;align-items:center;gap:6px}.lgficha .btn{font-size:12px;padding:4px 10px}
.lgficha .lgacoes{display:flex;gap:6px}`;
  document.head.appendChild(st);
})();
const LG_PADRAO=["#ffffff","#151515"];
const lgIniciais=n=>{const w=String(n||"").replace(/[^\p{L}\p{N} ]/gu," ").split(/\s+/).filter(x=>x&&!/^(de|da|do|das|dos|e)$/i.test(x));
  return((w[0]||"?")[0]+(w[1]?w[1][0]:"")).toUpperCase()};
// selo com a logo (ou as iniciais) do tamanho pedido
function clLogo(c,tam=40){
  const t=`width:${tam}px;height:${tam}px;border-radius:${Math.round(tam*.28)}px`;
  if(c&&c.logo&&/^https:\/\//.test(c.logo)){const cor=/^#[0-9a-f]{6}$/i.test(c.logo_fundo||"")?c.logo_fundo:"#ffffff";
    return`<span class="lgsel${LG_PADRAO.includes(cor.toLowerCase())?"":" cheio"}" style="${t};background:${cor}"><img src="${esc(c.logo)}" alt="" loading="lazy"></span>`}
  return`<span class="lgsel ini" style="${t};font-size:${Math.round(tam*.36)}px">${esc(lgIniciais(c&&c.name))}</span>`;
}
// cor do selo: imagem sem transparência → cor dos cantos; logo quase toda clara → selo escuro; senão → branco
async function lgFundo(blob){
  const img=await new Promise((ok,er)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=er;i.src=URL.createObjectURL(blob)});
  const k=Math.min(1,200/Math.max(img.width,img.height)),w=Math.max(1,Math.round(img.width*k)),h=Math.max(1,Math.round(img.height*k));
  const cv=document.createElement("canvas");cv.width=w;cv.height=h;const g=cv.getContext("2d");g.drawImage(img,0,0,w,h);
  const d=g.getImageData(0,0,w,h).data;let tr=0,op=0,cl=0;
  for(let i=0;i<d.length;i+=4){if(d[i+3]<30)tr++;if(d[i+3]>=120){op++;if(.299*d[i]+.587*d[i+1]+.114*d[i+2]>200)cl++}}
  URL.revokeObjectURL(img.src);
  if(tr/(w*h)<.05){const px=(x,y)=>{const j=(y*w+x)*4;return[d[j],d[j+1],d[j+2]]},cs=[px(1,1),px(w-2,1),px(1,h-2),px(w-2,h-2)];
    return"#"+[0,1,2].map(i=>Math.round(cs.reduce((s,p)=>s+p[i],0)/4).toString(16).padStart(2,"0")).join("")}
  return cl/Math.max(1,op)>.45?"#151515":"#ffffff";
}
const lgPode=()=>can("planejamentos")||can("clientes")||!!S.admin;
async function lgEnviar(c,arq){
  if(!/^image\/(png|jpeg|webp)$/.test(arq.type))return toast("Use uma imagem PNG, JPG ou WEBP (PNG sem fundo fica melhor).",6000);
  if(arq.size>3*1024*1024)return toast("A imagem passa de 3 MB. Exporte menor (uns 1000 px de largura bastam).",6000);
  try{
    const fundo=await lgFundo(arq);
    if(store.demo){c.logo=await blobToDataURL(arq)}
    else{const ext=arq.type==="image/png"?"png":arq.type==="image/webp"?"webp":"jpg",cam=`${c.id}/${Date.now()}.${ext}`;
      const{error}=await store.sb.storage.from("logos").upload(cam,arq,{contentType:arq.type,upsert:true});if(error)throw error;
      c.logo=store.sb.storage.from("logos").getPublicUrl(cam).data.publicUrl}
    c.logo_fundo=fundo;saveClientSoon(c);toast("Logo salva. Ela aparece no link do cliente e na capa da prévia.");renderFicha();
  }catch(e){toast("Não foi possível enviar a logo: "+(e.message||e),7000)}
}
/* ficha: selo grande ao lado do nome, com Enviar/Trocar e Tirar */
const lgFichaOrig=renderFicha;
renderFicha=function(){const r=lgFichaOrig.apply(this,arguments);const c=S.clients.find(x=>x.id===S.fichaId);const h=document.querySelector("#main .ehead");
  if(c&&h&&S.view==="ficha"&&!h.querySelector(".lgficha")){const pode=lgPode(),b=document.createElement("div");b.className="lgficha";
    b.innerHTML=clLogo(c,72)+(pode?`<div class="lgacoes"><button class="btn ghost small" id="lgUp">${c.logo?"Trocar":"Enviar logo"}</button>${c.logo?`<button class="btn ghost small" id="lgX" title="Tirar a logo">Tirar</button>`:""}</div><input type="file" id="lgArq" accept="image/png,image/jpeg,image/webp" hidden>`:"");
    h.prepend(b);
    if(pode){const i=$("#lgArq",b);$("#lgUp",b).onclick=()=>i.click();i.onchange=()=>{if(i.files[0])lgEnviar(c,i.files[0])};
      const x=$("#lgX",b);if(x)x.onclick=()=>{if(!confirm("Tirar a logo deste cliente? Volta a aparecer as iniciais."))return;c.logo=null;c.logo_fundo=null;saveClientSoon(c);renderFicha()}}}
  return r};
