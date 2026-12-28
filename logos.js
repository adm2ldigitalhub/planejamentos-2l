/* =================== LOGO DO CLIENTE ===================
   clients.logo = endereço da imagem (bucket público "logos" do Supabase, ou arquivo aberto do Drive pelo lh3.googleusercontent.com)
   clients.logo_fundo = cor do selo atrás da logo: #ffffff (logo escura), #151515 (logo branca) ou a cor do fundo da própria imagem.
   Aparece na lista de clientes, na ficha (passar o mouse mostra o lápis para enviar, trocar ou tirar), no link do cliente e na capa da prévia do WhatsApp.
   Sem logo: selo com as iniciais do cliente. */
(function(){
  const st=document.createElement("style");
  st.textContent=`.lgsel{flex:0 0 auto;display:grid;place-items:center;overflow:hidden;border-radius:12px;border:1px solid var(--line,#2a2a2a);font-weight:700;letter-spacing:.02em}
.lgsel img{max-width:80%;max-height:80%;object-fit:contain;display:block}.lgsel.cheio img{max-width:100%;max-height:100%}
.lgsel.ini{background:rgba(255,107,26,.14);color:#ff6b1a}
.cl-id{display:flex;align-items:center;gap:12px;min-width:0}
.lgficha{position:relative;flex:none}
.lged{position:relative;display:block;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;border-radius:20px}
.lglap{position:absolute;inset:0;display:grid;place-items:center;border-radius:20px;background:rgba(0,0,0,.55);color:#fff;opacity:0;transition:opacity .16s}
.lglap svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.lged:hover .lglap,.lged:focus-visible .lglap,.lged[aria-expanded="true"] .lglap{opacity:1}
.lged:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
@media(hover:none){.lglap,.lged:hover .lglap{inset:auto -5px -5px auto;width:26px;height:26px;border-radius:50%;background:var(--accent);color:var(--accent-ink,#fff);opacity:1;box-shadow:0 0 0 2px var(--bg)}.lglap svg{width:14px;height:14px;stroke-width:2.2}}
.lgmenu{position:absolute;top:calc(100% + 8px);left:0;z-index:30;display:grid;gap:2px;min-width:150px;padding:6px;border:1px solid var(--line);border-radius:12px;background:linear-gradient(var(--surface),var(--surface)) var(--bg);box-shadow:0 12px 28px -10px rgba(0,0,0,.5)}
.lgmenu[hidden]{display:none}
.lgmenu button{padding:9px 12px;border:0;border-radius:8px;background:none;color:var(--text);font:inherit;font-size:13.5px;text-align:left;cursor:pointer}
.lgmenu button:hover,.lgmenu button:focus-visible{background:var(--surface2)}.lgmenu #lgX{color:#d93025}`;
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
/* ficha: selo grande ao lado do nome, só a imagem. Passar o mouse mostra o lápis (no celular ele fica pequeno no canto);
   sem logo, o clique já escolhe a imagem; com logo, abre Trocar e Tirar */
const lgFichaOrig=renderFicha;
renderFicha=function(){const r=lgFichaOrig.apply(this,arguments);const c=S.clients.find(x=>x.id===S.fichaId);const h=document.querySelector("#main .ehead");
  if(c&&h&&S.view==="ficha"&&!h.querySelector(".lgficha")){const pode=lgPode(),b=document.createElement("div");b.className="lgficha";
    const tem=!!c.logo;
    b.innerHTML=!pode?clLogo(c,72):`<button type="button" class="lged" id="lgEd" title="${tem?"Alterar a logo":"Enviar a logo"}" aria-label="${tem?"Alterar a logo":"Enviar a logo"}"${tem?' aria-haspopup="true" aria-expanded="false"':""}>${clLogo(c,72)}<span class="lglap" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z"/><path d="M14.5 6.5l3 3"/></svg></span></button>
      ${tem?`<div class="lgmenu" id="lgMenu" hidden><button type="button" id="lgUp">Trocar a logo</button><button type="button" id="lgX">Tirar a logo</button></div>`:""}<input type="file" id="lgArq" accept="image/png,image/jpeg,image/webp" hidden>`;
    h.prepend(b);
    if(pode){const i=$("#lgArq",b),ed=$("#lgEd",b),mn=$("#lgMenu",b);i.onchange=()=>{if(i.files[0])lgEnviar(c,i.files[0])};
      if(!mn)ed.onclick=()=>i.click();
      else{const fora=e=>{if(!b.isConnected||!b.contains(e.target))abre(false)},tecla=e=>{if(e.key==="Escape"){abre(false);ed.focus()}};
        const abre=v=>{mn.hidden=!v;ed.setAttribute("aria-expanded",String(v));const f=v?"addEventListener":"removeEventListener";document[f]("pointerdown",fora,true);document[f]("keydown",tecla)};
        ed.onclick=()=>abre(mn.hidden);
        $("#lgUp",b).onclick=()=>{abre(false);i.click()};
        $("#lgX",b).onclick=()=>{abre(false);if(!confirm("Tirar a logo deste cliente? Volta a aparecer as iniciais."))return;c.logo=null;c.logo_fundo=null;saveClientSoon(c);renderFicha()}}}}
  return r};
