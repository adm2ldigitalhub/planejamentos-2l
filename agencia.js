/* =================== 2L Digital Hub (conteúdo próprio e dados da agência), mapa dos clientes e agenda de gravações ===================
   - A 2L é um "cliente" marcado como interno (clients.interno): tem ficha, pacote (metas de conteúdo próprio), planejamento e postagens,
     mas fica fora das contagens, dos contratos e do CS. Na aba Clientes aparece num cartão fixo em cima.
   - Dados da agência (CNPJ, endereço, contatos) ficam em Ajustes da casa (settings.agencia): todos veem, só o administrador edita.
   - Mapa: Clientes > Mapa (administrador e coordenação). O endereço de cada cliente vira um ponto (OpenStreetMap), guardado em clients.geo.
   - Agenda de gravações: lida pela função "agenda" no Supabase, a partir do endereço secreto iCal de cada filmmaker (Ajustes, só administrador). */

const AG={ag:null,agEm:0,leaflet:null};
// símbolo da 2L (o quadrado), em vetor: borda + duas peças. Cor = cor do texto (branco no escuro, preto no claro)
function agIcone(cls=""){return`<svg class="ag-ico ${cls}" viewBox="0 0 100 100" aria-label="2L" role="img">
  <rect class="ag-ico-b" x="1.1" y="1.1" width="97.8" height="97.8" pathLength="100"/>
  <polygon class="ag-ico-a" points="24.4,50.6 56.5,9.4 97.7,41.3 97.7,62.3 59.4,32.4 37.2,60.5"/>
  <polygon class="ag-ico-c" points="2.2,39.3 38.8,67.8 59.9,40.9 72.2,50.4 41.6,89.8 2.2,59"/></svg>`}
const agInterno=()=>S.clients.find(c=>c.interno);
const agDados=()=>S.settings.agencia||{};

/* ---------- dados da agência ---------- */
const AG_CAMPOS=[["razao","Razão social",1],["fantasia","Nome fantasia"],["cnpj","CNPJ"],["ie","Inscrição estadual"],["endereco","Endereço (rua, número e bairro)",1],
  ["cidade","Cidade"],["uf","Estado (UF)"],["cep","CEP"],["telefone","Telefone / WhatsApp"],["email","E-mail"],["instagram","Instagram"],["site","Site"],["responsavel","Responsável legal",1]];
function agTexto(){const d=agDados();return AG_CAMPOS.filter(([k])=>d[k]).map(([k,t])=>`${t}: ${d[k]}`).join("\n")}
function agDadosModal(){
  const d=agDados(),ed=S.admin;
  const w=modal(`<h2>2L Digital Hub · dados da agência</h2><p class="sub" style="margin:-10px 0 14px">${ed?"Todos da equipe veem estes dados. Só o administrador edita.":"Para copiar quando precisar (cadastros, notas, contratos)."}</p>
    <div class="form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
      ${AG_CAMPOS.map(([k,t,wide])=>`<label class="field" ${wide?'style="grid-column:1/-1"':""}><span>${t}</span>${ed?`<input class="in" data-ag="${k}" value="${esc(d[k]||"")}">`:`<div class="in" style="min-height:40px;display:flex;align-items:center">${esc(d[k]||"—")}</div>`}</label>`).join("")}
    </div>
    <div class="foot"><button class="btn ghost" id="agFechar">Fechar</button><span class="spacer"></span><button class="btn ghost" id="agCopiar">Copiar tudo</button>${ed?`<button class="btn primary" id="agSalvar">Salvar</button>`:""}</div>`);
  $("#agFechar",w).onclick=()=>w.remove();
  $("#agCopiar",w).onclick=async()=>{const t=agTexto();if(!t)return toast("Ainda não tem dados preenchidos.");if(await copyText(t))toast("Dados da 2L copiados.");else msgModal(t)};
  const sv=$("#agSalvar",w);if(sv)sv.onclick=async()=>{
    const novo={...agDados()};w.querySelectorAll("[data-ag]").forEach(i=>novo[i.dataset.ag]=i.value.trim());
    const q=[novo.endereco,novo.cidade&&novo.uf?`${novo.cidade} - ${novo.uf}`:novo.cidade,novo.cep].filter(Boolean).join(", ");
    if(q&&q!==novo.geo?.q){sv.disabled=true;sv.textContent="Localizando…";const g=await mpGeocode(q,novo.cep,novo.cidade,novo.uf);novo.geo=g?{...g,q}:null}
    sv.disabled=true;sv.textContent="Salvando…";
    try{const s={...S.settings,agencia:novo};await store.saveSettings(s);S.settings=s;w.remove();toast("Dados da 2L salvos.");if(S.view==="clients")renderClients();if(S.view==="mapa")renderMapa()}
    catch(e){sv.disabled=false;sv.textContent="Salvar";toast("Não foi possível salvar: "+(e.message||e),7000)}};
}
// cartão fixo da 2L em cima da lista de clientes
function agCardInterno(){
  const c=agInterno(),d=agDados();
  return`<section class="ag-2l"><div class="ag-2l-in">
    <div class="ag-logo">${agIcone()}</div>
    <div class="grow"><b>2L Digital Hub</b><span>${c?esc(pkgText(c)||"Conteúdo próprio · defina as metas no pacote"):"Conteúdo próprio"}</span>
      <small>${[d.cnpj?`CNPJ ${esc(d.cnpj)}`:"",d.cidade?esc(d.cidade+(d.uf?" - "+d.uf:"")):""].filter(Boolean).join(" · ")||(S.admin?"Preencha os dados da agência":"")}</small></div>
    <div class="ag-acts">${c&&canClients()?`<button class="btn ghost small" data-ag2="ficha">Metas e ficha</button>`:""}${c&&can("planejamentos")?`<button class="btn ghost small" data-ag2="plan">Planejamento</button>`:""}<button class="btn primary small" data-ag2="dados">Dados da agência</button></div>
  </div></section>`}
function agBindCard(root){root.querySelectorAll("[data-ag2]").forEach(b=>b.onclick=()=>{const k=b.dataset.ag2,c=agInterno();
  if(k==="dados")agDadosModal();else if(k==="ficha"&&c)openFicha(c.id);else if(k==="plan"&&c)openClient(c.id)})}

/* ---------- mapa dos clientes ---------- */
function agLeaflet(){
  if(window.L)return Promise.resolve();if(AG.leaflet)return AG.leaflet;
  AG.leaflet=new Promise((ok,erro)=>{const l=document.createElement("link");l.rel="stylesheet";l.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";document.head.appendChild(l);
    const s=document.createElement("script");s.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";s.onload=ok;s.onerror=()=>{AG.leaflet=null;erro(new Error("Não foi possível carregar o mapa."))};document.head.appendChild(s)});
  return AG.leaflet}
// endereço -> ponto (OpenStreetMap). Uma busca por segundo (regra do serviço). Sem achar a rua, tenta o CEP e depois a cidade.
let mpUltima=0;
async function mpBusca(q){const falta=1100-(Date.now()-mpUltima);if(falta>0)await new Promise(r=>setTimeout(r,falta));mpUltima=Date.now();
  const r=await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q="+encodeURIComponent(q),{headers:{"Accept-Language":"pt-BR"}});
  if(!r.ok)throw new Error("Busca de endereço respondeu "+r.status);const j=await r.json();return j[0]?{lat:+j[0].lat,lng:+j[0].lon}:null}
async function mpGeocode(q,cep,cidade,uf){
  try{let g=await mpBusca(q+", Brasil");if(g)return g;
    if(cep){g=await mpBusca(String(cep).replace(/\D/g,"").replace(/^(\d{5})(\d{3})$/,"$1-$2")+", Brasil");if(g)return{...g,aprox:"CEP"}}
    if(cidade){g=await mpBusca(`${cidade}${uf?" - "+uf:""}, Brasil`);if(g)return{...g,aprox:"cidade"}}
  }catch(e){console.warn("geocode:",e)}
  return null}
function mpEndereco(c){const p=S.priv[c.id]||{};const end=p["endereço"]||p["endereço completo contratante"]||"";
  return{q:[end,p.cidade&&p.estado?`${p.cidade} - ${p.estado}`:p.cidade,p.CEP].filter(x=>String(x||"").trim()).join(", "),cep:p.CEP,cidade:p.cidade,uf:p.estado}}
const mpKm=(a,b)=>{const R=6371,r=x=>x*Math.PI/180,dl=r(b.lat-a.lat),dg=r(b.lng-a.lng),h=Math.sin(dl/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dg/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
const MP_COR={ativo:"var(--s1)",onboarding:"var(--s2)",aviso:"var(--s3)",pausado:"var(--s4)",encerrado:"var(--none)"};
const MP_HEX=()=>{const cs=getComputedStyle(document.documentElement);return Object.fromEntries(Object.entries(MP_COR).map(([k,v])=>[k,cs.getPropertyValue(v.slice(4,-1)).trim()||"#888"]))};
async function renderMapa(){
  flushTimers();S.view="mapa";S.fichaId=null;renderTop();$("#layer").innerHTML="";
  const m=$("#main");if(!S.mpFiltro)S.mpFiltro="live";
  const lista=S.clients.filter(c=>!c.interno&&(S.mpFiltro==="all"?stOf(c)!=="encerrado":live(c)));
  m.innerHTML=`${store.demo?`<div class="banner">Modo demonstração: os dados ficam só neste navegador.</div>`:""}
    <div class="listhead"><div class="grow"><h1>Mapa dos clientes</h1><p class="sub" id="mpSub">Carregando o mapa…</p></div>
      <div class="seg mp-seg"><button data-mf="live" aria-pressed="${S.mpFiltro==="live"}">Ativos e em iniciação</button><button data-mf="all" aria-pressed="${S.mpFiltro==="all"}">Todos (menos inativos)</button></div></div>
    <div class="mp-wrap"><div id="mpMapa" class="mp-mapa"><div class="gl-prog" id="mpProg"><i style="width:0"></i></div></div><aside class="mp-lado" id="mpLado"></aside></div>`;
  m.querySelectorAll("[data-mf]").forEach(b=>b.onclick=()=>{S.mpFiltro=b.dataset.mf;renderMapa()});
  try{await agLeaflet()}catch(e){$("#mpSub").textContent=e.message;return}
  if(S.view!=="mapa")return;
  const escuro=getComputedStyle(document.documentElement).colorScheme==="dark"||document.documentElement.dataset.theme==="dark"||(!document.documentElement.dataset.theme&&matchMedia("(prefers-color-scheme: dark)").matches);
  const map=L.map("mpMapa",{zoomControl:true,attributionControl:true}).setView([-23.31,-51.16],11);
  $("#mpMapa").classList.toggle("escuro",escuro);   // no escuro o mapa fica invertido em tons neutros
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
  const HEX=MP_HEX(),pts=[],d=agDados();
  let sede=d.geo&&d.geo.lat?d.geo:null;
  if(sede){L.marker([sede.lat,sede.lng],{icon:L.divIcon({className:"",html:`<div class="mp-2l">${agIcone()}</div>`,iconSize:[40,40],iconAnchor:[20,20]}),zIndexOffset:1000})
    .addTo(map).bindPopup(`<b>2L Digital Hub</b><br>${esc([d.endereco,d.cidade].filter(Boolean).join(", "))}`);pts.push([sede.lat,sede.lng])}
  const marcas={};
  const poe=c=>{const g=c.geo;if(!g||!g.lat)return;const st=stOf(c);
    const mk=L.circleMarker([g.lat,g.lng],{radius:9,weight:2,color:"#fff",fillColor:HEX[st],fillOpacity:.95}).addTo(map);
    mk.bindPopup(`<b>${esc(c.name)}</b><br>${esc(STATUS[st])}${sede?` · ${mpKm(sede,g).toFixed(1).replace(".",",")} km da 2L`:""}${g.aprox?`<br><small>posição aproximada (${g.aprox})</small>`:""}<br><a href="#" data-mpf="${c.id}">Abrir ficha</a>`);
    marcas[c.id]=mk;pts.push([g.lat,g.lng])};
  const semEnd=[],buscar=[];
  for(const c of lista){const e=mpEndereco(c);if(!e.q){semEnd.push(c);continue}if(c.geo&&c.geo.q===e.q){poe(c);continue}buscar.push([c,e])}
  const lado=()=>{const com=lista.filter(c=>c.geo&&c.geo.lat&&c.geo.q===mpEndereco(c).q).map(c=>({c,km:sede?mpKm(sede,c.geo):null})).sort((a,b)=>(a.km??0)-(b.km??0)||a.c.name.localeCompare(b.c.name,"pt-BR"));
    $("#mpLado").innerHTML=`<ul class="hx-leg lin mp-leg">${Object.entries({ativo:"Ativo",onboarding:"Em iniciação",aviso:"Aviso prévio",pausado:"Em pausa"}).map(([k,t])=>`<li><i style="background:${MP_COR[k]}"></i>${t}</li>`).join("")}<li><i class="mp-leg2l"></i>2L</li></ul>
      ${!sede?`<p class="hint">${S.admin?`A 2L ainda não está no mapa. <a href="#" id="mpSede">Preencha o endereço da agência</a>.`:"A 2L ainda não está no mapa (falta o endereço da agência)."}</p>`:""}
      <div class="mp-lista">${com.map(({c,km})=>`<button class="mp-it" data-mpc="${c.id}"><i style="background:${MP_COR[stOf(c)]}"></i><span><b>${esc(c.name)}</b><small>${esc(S.priv[c.id]?.cidade||"")}${km!=null?` · ${km.toFixed(1).replace(".",",")} km`:""}${c.geo.aprox?" · aproximado":""}</small></span></button>`).join("")}</div>
      ${semEnd.length?`<details class="hx-pg mp-sem"><summary>Sem endereço na ficha<span>${semEnd.length}</span></summary>${semEnd.map(c=>`<button class="hx-pi" data-mpf="${c.id}"><b>${esc(c.name)}</b><small>Preencher em Dados da empresa</small></button>`).join("")}</details>`:""}`;
    $("#mpLado").querySelectorAll("[data-mpc]").forEach(b=>b.onclick=()=>{const mk=marcas[b.dataset.mpc];if(mk){map.flyTo(mk.getLatLng(),15,{duration:.8});mk.openPopup()}});
    $("#mpLado").querySelectorAll("[data-mpf]").forEach(b=>b.onclick=()=>openFicha(b.dataset.mpf));
    const s=$("#mpSede");if(s)s.onclick=e=>{e.preventDefault();agDadosModal()}};
  const sub=()=>{const n=Object.keys(marcas).length;$("#mpSub").textContent=`${n} ${n===1?"cliente":"clientes"} no mapa${semEnd.length?` · ${semEnd.length} sem endereço`:""}`};
  map.on("popupopen",e=>{const a=e.popup.getElement().querySelector("[data-mpf]");if(a)a.onclick=ev=>{ev.preventDefault();openFicha(a.dataset.mpf)}});
  const enquadra=()=>{if(pts.length>1)map.fitBounds(pts,{padding:[40,40],maxZoom:14});else if(pts.length)map.setView(pts[0],13)};
  sub();lado();enquadra();setTimeout(()=>map.invalidateSize(),200);
  // endereços novos: procura um por segundo, mostra o progresso e guarda o ponto no cliente
  if(buscar.length){const pr=$("#mpProg");pr.classList.add("on");let i=0;
    for(const[c,e]of buscar){if(S.view!=="mapa")return;i++;$("#mpSub").textContent=`Localizando endereços: ${i} de ${buscar.length}…`;pr.firstElementChild.style.width=Math.round(i*100/buscar.length)+"%";
      const g=await mpGeocode(e.q,e.cep,e.cidade,e.uf);c.geo=g?{...g,q:e.q}:{q:e.q,lat:null};saveClientSoon(c);if(g)poe(c)}
    pr.classList.remove("on");sub();lado();enquadra()}
}

/* ---------- agenda de gravações ---------- */
async function agAgenda(force){
  if(AG.ag&&!force&&Date.now()-AG.agEm<5*60000)return AG.ag;
  if(store.demo){const h=new Date();h.setHours(0,0,0,0);const ev=(d,hh,t,l="")=>{const a=new Date(h.getTime()+d*864e5+hh*36e5);return{ini:a.toISOString(),fim:new Date(a.getTime()+2*36e5).toISOString(),dia:false,titulo:t,local:l}};
    AG.ag={pessoas:[{nome:"Jhow",cor:"#257de0",ligada:true,eventos:[ev(0,9,"Gravação FORZA","Londrina"),ev(2,14,"Gravação JOCA MULTIMARCAS")]},
      {nome:"João",cor:"#00b894",ligada:true,eventos:[ev(1,10,"Gravação RAPIDO MOTORS"),ev(3,8.5,"Gravação ALPHA IMÓVEIS")]},{nome:"Lucas",cor:"#f47230",ligada:false,eventos:[]}]}}
  else{const{data,error}=await store.sb.functions.invoke("agenda",{body:{dias:7}});if(error)throw error;if(data?.erro)throw new Error(data.erro);AG.ag=data}
  AG.agEm=Date.now();return AG.ag}
function agAgendaHTML(a){
  const ps=a.pessoas||[],evs=ps.flatMap(p=>(p.eventos||[]).map(e=>({...e,p})));
  const dia=e=>e.dia?e.ini:isoDe(new Date(e.ini));
  const hoje=isoDe(new Date()),dias=[...Array(7)].map((_,i)=>isoDe(new Date(Date.now()+i*864e5)));
  const hora=e=>e.dia?"dia todo":new Date(e.ini).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  const nomeDia=d=>{if(d===hoje)return"Hoje";if(d===dias[1])return"Amanhã";return cap(new Date(d+"T12:00").toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"}).replace(".",""))};
  const leg=`<ul class="hx-leg lin" style="margin:0 0 12px">${ps.map(p=>`<li><i style="background:${esc(p.cor)}"></i>${esc(p.nome)}<b>${(p.eventos||[]).length}</b>${!p.ligada?`<small class="hint" style="margin-left:4px">(não ligada)</small>`:p.erro?`<small class="pt-red" style="margin-left:4px" title="${esc(p.erro)}">(erro)</small>`:""}</li>`).join("")}</ul>`;
  const corpo=dias.map(d=>{const l=evs.filter(e=>dia(e)===d).sort((x,y)=>x.ini.localeCompare(y.ini));
    return`<div class="ag-dia ${d===hoje?"hj":""} ${l.length?"":"vazio"}"><h5>${nomeDia(d)}</h5>${l.length?l.map(e=>`<div class="ag-ev" style="--c:${esc(e.p.cor)}" data-tip="${esc(e.p.nome+" · "+hora(e)+(e.local?" · "+e.local:""))}"><b>${hora(e)}</b><span>${esc(e.titulo)}</span><small>${esc(e.p.nome)}</small></div>`).join(""):`<p>livre</p>`}</div>`}).join("");
  const nenhuma=!ps.some(p=>p.ligada);
  return leg+(nenhuma?`<p class="hint">${S.admin?"Cole o endereço secreto iCal de cada agenda em Ajustes > Agendas de gravação.":"As agendas ainda não foram ligadas pelo administrador."}</p>`:`<div class="ag-sem">${corpo}</div>`)}
// entra no Início de administrador e coordenação, depois dos primeiros gráficos
const agIniOrig=renderInicio;
renderInicio=async function(){
  await agIniOrig();
  if(S.view!=="inicio"||!coord())return;
  const main=$("#main .hx-main");if(!main)return;
  const box=document.createElement("section");box.className="hx-card ag-card";
  box.innerHTML=`<header><h3>Agenda de gravações</h3><span class="count">próximos 7 dias</span></header><div class="hx-skel"><i style="height:90px"></i></div>`;
  const ref=main.querySelector(":scope>.hx-duo");ref?ref.after(box):main.prepend(box);
  try{const a=await agAgenda();if(!box.isConnected)return;box.querySelector(".hx-skel").outerHTML=agAgendaHTML(a)}
  catch(e){if(box.isConnected)box.querySelector(".hx-skel").outerHTML=`<p class="hint">Não foi possível ler as agendas: ${esc(e.message||e)}</p>`}
};

/* ---------- Ajustes (administrador): endereços iCal das agendas ---------- */
const agSetOrig=settingsModal;
settingsModal=function(){
  agSetOrig();
  if(!S.admin||store.demo&&false)return;
  const ws=document.querySelectorAll(".modal"),w=ws[ws.length-1];if(!w)return;
  const f=w.querySelector(".form")||w.querySelector(".sheet");
  const box=document.createElement("div");box.className="ag-ajustes";
  box.innerHTML=`<h3>Agendas de gravação</h3><p class="hint" style="margin:-4px 0 10px">No Google Agenda: Configurações da agenda &gt; Integrar agenda &gt; <b>Endereço secreto no formato iCal</b>. Ele funciona como senha: fica guardado no servidor e só o administrador vê aqui.</p>
    <div id="agFontes"><div class="loading">Carregando…</div></div>
    <div style="display:flex;gap:8px;justify-content:space-between;margin-top:8px"><button type="button" class="btn ghost small" id="agMais">+ pessoa</button><button type="button" class="btn primary small" id="agSalvaF">Salvar agendas</button></div>
    <h3 style="margin-top:22px">Dados da 2L</h3><p class="hint" style="margin:-4px 0 10px">CNPJ, endereço (ponto da 2L no mapa) e contatos da agência.</p><button type="button" class="btn ghost small" id="agDadosBtn">Abrir dados da agência</button>`;
  const dados=f.querySelector("h3")?.parentElement===f?null:null;void dados;
  f.appendChild(box);
  $("#agDadosBtn",box).onclick=()=>agDadosModal();
  let fontes=[];
  const linha=x=>`<div class="ag-fonte" data-id="${esc(x.id||"")}"><input type="color" class="ag-cor" value="${esc(x.cor||"#257de0")}" aria-label="Cor"><input class="in" data-k="nome" value="${esc(x.nome||"")}" placeholder="Nome" style="max-width:130px">
    <input class="in" data-k="url" type="password" value="${esc(x.ical_url||"")}" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" autocomplete="off"><button type="button" class="pt-x" data-ver title="Mostrar/esconder">👁</button></div>`;
  const pinta=()=>{$("#agFontes",box).innerHTML=fontes.map(linha).join("");box.querySelectorAll("[data-ver]").forEach(b=>b.onclick=()=>{const i=b.previousElementSibling;i.type=i.type==="password"?"text":"password"})};
  (async()=>{try{if(store.demo)fontes=[{nome:"Jhow",cor:"#257de0"},{nome:"João",cor:"#00b894"},{nome:"Lucas",cor:"#f47230"}];
      else{const{data,error}=await store.sb.from("agenda_fontes").select("*").order("ordem");if(error)throw error;fontes=data||[]}pinta()}
    catch(e){$("#agFontes",box).innerHTML=`<p class="hint">Não foi possível ler: ${esc(e.message||e)}</p>`}})();
  $("#agMais",box).onclick=()=>{fontes=lerF();fontes.push({nome:"",cor:"#6a4ce2"});pinta()};
  const lerF=()=>[...box.querySelectorAll(".ag-fonte")].map((r,i)=>({...(r.dataset.id?{id:r.dataset.id}:{}),nome:r.querySelector('[data-k="nome"]').value.trim(),cor:r.querySelector(".ag-cor").value,ical_url:r.querySelector('[data-k="url"]').value.trim(),ordem:i+1}));
  $("#agSalvaF",box).onclick=async e=>{const b=e.currentTarget,l=lerF().filter(x=>x.nome);
    if(l.some(x=>x.ical_url&&!/^(https|webcal):\/\/calendar\.google\.com\/calendar\/ical\//.test(x.ical_url)))return toast("Use o endereço iCal do Google Agenda (começa com https://calendar.google.com/calendar/ical/).",7000);
    if(store.demo)return toast("No modo demonstração as agendas não são salvas.");
    b.disabled=true;b.textContent="Salvando…";
    try{const novos=l.filter(x=>!x.id),velhos=l.filter(x=>x.id);
      if(velhos.length){const{error}=await store.sb.from("agenda_fontes").upsert(velhos);if(error)throw error}
      if(novos.length){const{error}=await store.sb.from("agenda_fontes").insert(novos);if(error)throw error}
      AG.ag=null;toast("Agendas salvas. Aparecem no Início em instantes.")}
    catch(err){toast("Não foi possível salvar: "+(err.message||err),7000)}finally{b.disabled=false;b.textContent="Salvar agendas"}};
};
$("#openSettings").onclick=settingsModal;

/* ---------- Clientes | CS | Mapa ---------- */
GL_GRUPOS.clientes.views.push("mapa");
{const it=GL_GRUPOS.clientes.itens;GL_GRUPOS.clientes.itens=()=>[...it(),...(coord()?[["mapa","Mapa",()=>renderMapa()]]:[])]}

/* ---------- intro na entrada: logo da 2L, "Bom dia, fulano" e o sistema aparece ----------
   Aparece quando a pessoa volta depois de 2 horas sem usar ou quando muda o período do dia (bom dia, boa tarde, boa noite). Clique ou Esc pula. Quem pede menos movimento vê só um esmaecer rápido. */
const agHomeOrig=home;
const agPeriodo=()=>{const h=new Date().getHours();return h<12?"manha":h<18?"tarde":"noite"};
const agChaveIntro=()=>"intro:"+((typeof glEmail==="function"&&glEmail())||"demo");
// marca que a pessoa está usando (a cada minuto com a aba aberta)
setInterval(()=>{if(!document.hidden&&S.loaded)try{const k=agChaveIntro(),o=JSON.parse(localStorage.getItem(k)||"{}");o.visto=Date.now();localStorage.setItem(k,JSON.stringify(o))}catch(e){}},60000);
home=function(){
  const chave=agChaveIntro();let o={};try{o=JSON.parse(localStorage.getItem(chave)||"{}")}catch(e){}
  const longe=!o.visto||Date.now()-o.visto>2*36e5,mudou=o.periodo!==agPeriodo()||o.dia!==new Date().toDateString();
  if(!(longe||mudou)||!(S.perms||[]).length||document.querySelector(".ag-intro")){try{localStorage.setItem(chave,JSON.stringify({...o,visto:Date.now()}))}catch(e){}agHomeOrig();return}
  try{localStorage.setItem(chave,JSON.stringify({visto:Date.now(),periodo:agPeriodo(),dia:new Date().toDateString()}))}catch(e){}
  const red=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ov=document.createElement("div");ov.className="ag-intro"+(red?" red":"");
  ov.innerHTML=`<div class="ag-in-glow"></div><div class="ag-in-c"><div class="ag-in-logo">${agIcone("grande")}</div>
    <h1 class="ag-in-oi" aria-live="polite"></h1><p class="ag-in-sub"></p></div>`;
  document.body.appendChild(ov);
  let fim=false;
  const sai=()=>{if(fim)return;fim=true;document.removeEventListener("keydown",esc_);ov.classList.add("sai");agHomeOrig();setTimeout(()=>ov.remove(),red?200:750)};
  const esc_=e=>{if(e.key==="Escape"||e.key==="Enter"||e.key===" ")sai()};
  ov.onclick=sai;document.addEventListener("keydown",esc_);
  const h=new Date().getHours(),sauda=h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
  const escreve=nome=>{if(fim)return;const t=`${sauda}${nome?", ":""}`;
    ov.querySelector(".ag-in-oi").innerHTML=[...t].map((ch,i)=>`<span style="--i:${i}">${ch===" "?"&nbsp;":esc(ch)}</span>`).join("")+(nome?`<b style="--i:${t.length}">${esc(nome)}</b>`:"");
    ov.querySelector(".ag-in-sub").textContent=cap(new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}));
    ov.classList.add("oi")};
  const nomeP=(typeof iniPerfil==="function"?iniPerfil():Promise.resolve({})).then(p=>String(p?.nome||"").trim().split(/\s+/)[0]||"").catch(()=>"");
  setTimeout(()=>nomeP.then(escreve),red?0:1050);
  setTimeout(sai,red?1400:3100);
};

/* ---------- conferir a equipe com o ClickUp (tarefas em RAIZ) ----------
   1) Lê quem está em cada tarefa em RAIZ da lista de cada cliente.
   2) Descobre a equipe pelo ClickUp: social media (em qualquer tarefa), designer (artes), filmmaker e editor (vídeos).
   3) Mostra o que está diferente no sistema e atualiza com um clique.
   4) Só administrador: prévia do que arrumar no ClickUp (fica só a fixa + a equipe do cliente; sai quem não é da equipe) e aplica depois do clique. */
async function eqClickup(dados){
  if(store.demo)throw new Error("No modo demonstração não dá para ler o ClickUp.");
  const{data,error}=await store.sb.functions.invoke("clickup-equipe",{body:dados});
  if(error){let m=error.message||"";try{const j=await error.context.json();if(j?.erro)m=j.erro}catch(_){}throw new Error(m)}
  if(data?.semToken)throw new Error("O token do ClickUp não está cadastrado.");if(data?.erro)throw new Error(data.erro);return data}
async function eqConferir(){
  const k=cuoCfg(),PAP=["social","designer","filmmaker","editor"];
  const w=modal(`<h2>Conferir equipe com o ClickUp</h2><p class="sub" style="margin:-10px 0 12px">Lê quem está nas tarefas em <b>${esc(String(k.status||"raiz").toUpperCase())}</b> da lista de cada cliente e compara com a equipe salva aqui.</p>
    <div id="eqCorpo"><div class="gl-prog on" style="height:4px;border-radius:9px;overflow:hidden;background:var(--surface2)"><i style="display:block;height:100%;width:35%;background:var(--accent);animation:hxShim 1.2s linear infinite"></i></div><p class="hint">Lendo as tarefas do ClickUp (pode levar uns segundos)…</p></div>
    <div class="foot"><button class="btn ghost" id="eqFechar">Fechar</button></div>`);
  $("#eqFechar",w).onclick=()=>w.remove();
  const corpo=$("#eqCorpo",w);
  try{
    const rows=await cuoRows();
    const vivos=S.clients.filter(c=>live(c));
    const lig=vivos.map(c=>({c,r:rows.find(x=>x.client_id===c.id)})).filter(x=>x.r?.clickup_list);
    const{tarefas,nomes}=await eqClickup({acao:"raiz",listas:lig.map(x=>x.r.clickup_list),status:k.status||"raiz"});
    const nm=id=>String(k.nomes?.[id]||nomes[id]||id).replace(/\s+2L(\s+Digital\s+Hub)?\s*$/i,"");
    const fixos=cuoUniq(k.papeis.fixos||[]);
    const resultado=lig.map(({c,r})=>{
      const ts=tarefas.filter(t=>t.lista===String(r.clickup_list));
      const top=(papel,filtro)=>{const n={};for(const t of ts.filter(filtro))for(const id of t.resp)if((k.papeis[papel]||[]).map(Number).includes(id))n[id]=(n[id]||0)+1;
        const o=Object.entries(n).sort((a,b)=>b[1]-a[1]);return o.length?+o[0][0]:null};
      const temArte=ts.some(t=>t.tipo==="arte"),temVideo=ts.some(t=>t.tipo==="video");
      const cu={social:top("social",()=>true),designer:top("designer",t=>!temArte||t.tipo==="arte"),filmmaker:top("filmmaker",t=>!temVideo||t.tipo==="video"),editor:top("editor",t=>!temVideo||t.tipo==="video")};
      const sis=cuoEquipe(c.id,rows,k);
      const dif=PAP.filter(p=>cu[p]&&+cu[p]!==+(sis[p]||0));
      const novo={...sis};for(const p of PAP)if(cu[p])novo[p]=cu[p];
      // o que arrumar no ClickUp: fica a fixa + a equipe do cliente; sai quem não é da equipe
      const mudar=[];
      for(const t of ts){const esp=new Set(cuoUniq([...fixos,novo.social,...(t.tipo==="arte"?[novo.designer]:t.tipo==="video"?[novo.filmmaker,novo.editor]:[novo.designer,novo.filmmaker,novo.editor])]));
        const tem=new Set(t.resp),add=[...esp].filter(x=>!tem.has(x)),rem=[...tem].filter(x=>!esp.has(x));
        if(add.length||rem.length)mudar.push({id:t.id,nome:t.nome,add,rem})}
      return{c,r,ts,cu,sis,dif,novo,mudar}});
    const difs=resultado.filter(x=>x.dif.length),semTarefa=resultado.filter(x=>!x.ts.length);
    const ROT={social:"Social media",designer:"Designer",filmmaker:"Filmmaker",editor:"Editor"};
    // resumo do que muda no ClickUp, por pessoa
    const tot={add:{},rem:{}};let nT=0;for(const x of resultado)for(const m of x.mudar){nT++;for(const id of m.add)tot.add[id]=(tot.add[id]||0)+1;for(const id of m.rem)tot.rem[id]=(tot.rem[id]||0)+1}
    const linhas=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([id,n])=>`<li><b>${esc(nm(id))}</b> · ${ptPlural(n,"tarefa","tarefas")}</li>`).join("");
    corpo.innerHTML=`
      <p class="hint">${tarefas.length} tarefas em ${esc(String(k.status||"raiz").toUpperCase())} em ${lig.length} listas${semTarefa.length?` · ${semTarefa.length} ${semTarefa.length>1?"clientes":"cliente"} sem tarefa nesse status (ficam como estão)`:""}.</p>
      <h3 style="margin:14px 0 6px">1. Equipe no sistema</h3>
      ${difs.length?`<div class="pt-tw" style="max-height:300px"><table><thead><tr><th>Cliente</th><th>Papel</th><th>Aqui no sistema</th><th>No ClickUp</th></tr></thead><tbody>
        ${difs.flatMap(x=>x.dif.map(p=>`<tr><td class="l">${esc(x.c.name)}</td><td>${ROT[p]}</td><td>${x.sis[p]?esc(nm(x.sis[p])):"—"}</td><td><b>${esc(nm(x.cu[p]))}</b></td></tr>`)).join("")}</tbody></table></div>
        <button class="btn primary" id="eqSis" style="margin-top:10px">Atualizar o sistema pelo ClickUp (${difs.reduce((t,x)=>t+x.dif.length,0)})</button>`
      :`<p class="hint">A equipe do sistema já bate com o ClickUp.</p>`}
      ${S.admin?`<h3 style="margin:22px 0 6px">2. Arrumar os responsáveis no ClickUp</h3>
        <p class="hint" style="margin:0 0 8px">Em cada tarefa em ${esc(String(k.status||"raiz").toUpperCase())} fica: ${fixos.map(id=>`<b>${esc(nm(id))}</b>`).join(", ")||"(ninguém fixo)"} + o social media do cliente + designer nas artes + filmmaker e editor nos vídeos. Quem não é da equipe do cliente sai.</p>
        ${nT?`<div class="eq-res"><div><h4>Sai de</h4><ul>${linhas(tot.rem)||"<li>ninguém</li>"}</ul></div><div><h4>Entra em</h4><ul>${linhas(tot.add)||"<li>ninguém</li>"}</ul></div></div>
          <details style="margin-top:8px"><summary class="hint" style="cursor:pointer">Ver tarefa por tarefa (${nT})</summary><div class="pt-tw" style="max-height:260px"><table><thead><tr><th>Cliente</th><th>Tarefa</th><th>Sai</th><th>Entra</th></tr></thead><tbody>
            ${resultado.flatMap(x=>x.mudar.map(m=>`<tr><td class="l">${esc(x.c.name)}</td><td>${esc(m.nome)}</td><td>${m.rem.map(id=>esc(nm(id))).join(", ")}</td><td>${m.add.map(id=>esc(nm(id))).join(", ")}</td></tr>`)).join("")}</tbody></table></div></details>
          <div id="eqProg"></div><button class="btn primary" id="eqCU" style="margin-top:10px">Aplicar no ClickUp (${ptPlural(nT,"tarefa","tarefas")})</button>`
        :`<p class="hint">Tudo certo: as tarefas já estão só com quem deve.</p>`}`:""}`;
    const bs=$("#eqSis",w);if(bs)bs.onclick=async()=>{bs.disabled=true;bs.textContent="Salvando…";
      try{const salvos=await PDB.ligar(difs.map(x=>({client_id:x.c.id,equipe:x.novo,...(x.novo.social?{resp:cuoRespTexto(x.novo.social,rows,k)}:{})})));cuoGuardar(salvos);
        INI.pc=null;bs.textContent="Sistema atualizado ✓";toast(`Equipe atualizada em ${ptPlural(difs.length,"cliente","clientes")}.`);if(S.view==="inicio")renderInicio()}
      catch(e){bs.disabled=false;bs.textContent="Tentar de novo";toast("Não foi possível salvar: "+(e.message||e),7000)}};
    const bc=$("#eqCU",w);if(bc)bc.onclick=async()=>{
      if(!confirm(`Mudar os responsáveis de ${nT} tarefas no ClickUp agora?`))return;
      bc.disabled=true;const itens=resultado.flatMap(x=>x.mudar.map(m=>({id:m.id,add:m.add,rem:m.rem})));let feitas=0;const avisos=[];
      const pr=$("#eqProg",w);
      for(let i=0;i<itens.length;i+=40){bc.textContent=`Aplicando… ${Math.round(i*100/itens.length)}%`;
        pr.innerHTML=`<div style="height:6px;border-radius:9px;background:var(--surface2);overflow:hidden;margin-top:10px"><i style="display:block;height:100%;width:${Math.round(i*100/itens.length)}%;background:var(--accent);transition:width .4s"></i></div><p class="hint">${i} de ${itens.length} tarefas</p>`;
        try{const r=await eqClickup({acao:"ajustar",itens:itens.slice(i,i+40)});feitas+=r.alteradas||0;avisos.push(...(r.avisos||[]))}catch(e){avisos.push(e.message||String(e))}}
      pr.innerHTML=`<p class="hint">${feitas} de ${itens.length} tarefas atualizadas no ClickUp.${avisos.length?` ${avisos.length} com problema: ${esc(avisos.slice(0,3).join("; "))}`:""}</p>`;
      bc.textContent=avisos.length?"Terminou com avisos":"Pronto ✓"};
  }catch(e){corpo.innerHTML=`<p class="hint">Não foi possível ler o ClickUp: ${esc(e.message||e)}</p>`}
}
// botão no cartão "Carga da equipe" do Início
const eqIniOrig=renderInicio;
renderInicio=async function(){
  await eqIniOrig();
  if(S.view!=="inicio"||!coord())return;
  const h=[...document.querySelectorAll("#main .hx-card>header")].find(x=>/Carga da equipe/.test(x.textContent));
  if(h&&!h.querySelector("#eqConf")){const b=document.createElement("button");b.className="btn ghost small";b.id="eqConf";b.textContent="Conferir com o ClickUp";b.onclick=eqConferir;h.appendChild(b)}
};
