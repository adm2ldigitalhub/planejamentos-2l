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
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="agFechar">Fechar</button><button class="btn ghost" id="agCopiar">Copiar tudo</button>${ed?`<button class="btn primary" id="agSalvar">Salvar</button>`:""}</div>`);
  $("#agFechar",w).onclick=()=>w.remove();
  $("#agCopiar",w).onclick=async()=>{const t=agTexto();if(!t)return toast("Ainda não tem dados preenchidos.");if(await copyText(t))toast("Dados da 2L copiados.");else msgModal(t)};
  const sv=$("#agSalvar",w);if(sv)sv.onclick=async()=>{
    const novo={...agDados()};w.querySelectorAll("[data-ag]").forEach(i=>novo[i.dataset.ag]=i.value.trim());
    const q=[novo.endereco,novo.cidade&&novo.uf?`${novo.cidade} - ${novo.uf}`:novo.cidade,novo.cep].filter(Boolean).join(", ");
    if(q&&(q!==novo.geo?.q||novo.geo?.v!==2)){sv.disabled=true;sv.textContent="Localizando…";const g=await mpGeocode(q,novo.cep,novo.cidade,novo.uf,novo.endereco);novo.geo=g?{...g,q}:null}
    sv.disabled=true;sv.textContent="Salvando…";
    try{S.settings=await store.saveSettings({agencia:novo});w.remove();toast("Dados da 2L salvos.");if(S.view==="clients")renderClients();if(S.view==="mapa")renderMapa()}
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
// endereço -> ponto. Busca no Photon (OpenStreetMap) perto da cidade do cliente e só aceita resultado da mesma cidade
// (antes, sem achar a rua, buscava só o CEP e o número do CEP caía em outro estado). Sem achar: CEP pelos Correios (ViaCEP) -> rua; senão, centro da cidade.
const semAc=x=>String(x||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
const UF_NOME={AC:"Acre",AL:"Alagoas",AP:"Amapá",AM:"Amazonas",BA:"Bahia",CE:"Ceará",DF:"Distrito Federal",ES:"Espírito Santo",GO:"Goiás",MA:"Maranhão",MT:"Mato Grosso",MS:"Mato Grosso do Sul",MG:"Minas Gerais",PA:"Pará",PB:"Paraíba",PR:"Paraná",PE:"Pernambuco",PI:"Piauí",RJ:"Rio de Janeiro",RN:"Rio Grande do Norte",RS:"Rio Grande do Sul",RO:"Rondônia",RR:"Roraima",SC:"Santa Catarina",SP:"São Paulo",SE:"Sergipe",TO:"Tocantins"};
const ufDeNome=n=>Object.keys(UF_NOME).find(k=>semAc(UF_NOME[k])===semAc(n))||"";
const END_PERTO={lat:-23.3045,lng:-51.1696};   // Londrina: as buscas dão preferência ao que está por perto
let mpUltima=0;
// OpenStreetMap (Nominatim): no máximo uma busca por segundo (regra do serviço)
async function nomBusca(params){
  const falta=1100-(Date.now()-mpUltima);if(falta>0)await new Promise(r=>setTimeout(r,falta));mpUltima=Date.now();
  const u=new URLSearchParams({format:"json",limit:"5",addressdetails:"1",countrycodes:"br",...params});
  let r;for(let t=0;t<3;t++){try{r=await fetch("https://nominatim.openstreetmap.org/search?"+u,{headers:{"Accept-Language":"pt-BR"}});if(r.ok)break}catch(e){r=null}
    await new Promise(ok=>setTimeout(ok,2000*(t+1)));mpUltima=Date.now()}   // falhou: espera e tenta de novo
  if(!r||!r.ok)throw new Error("Busca de endereço respondeu "+(r?r.status:"sem conexão"));
  return(await r.json()).map(x=>({lat:+x.lat,lng:+x.lon,city:x.address?.city||x.address?.town||x.address?.municipality||x.address?.village||"",road:x.address?.road||"",num:x.address?.house_number||""}))}
async function viaCep(cep){const d=String(cep||"").replace(/\D/g,"");if(d.length!==8)return null;
  try{const r=await fetch(`https://viacep.com.br/ws/${d}/json/`);const j=await r.json();return j.erro?null:j}catch(e){return null}}
async function viaCepRua(uf,cidade,termo){if(!uf||!cidade||String(termo||"").trim().length<3)return[];
  try{const r=await fetch(`https://viacep.com.br/ws/${encodeURIComponent(uf)}/${encodeURIComponent(cidade)}/${encodeURIComponent(termo.trim())}/json/`);const j=await r.json();return Array.isArray(j)?j:[]}catch(e){return[]}}
const mpCidadeCache={};
async function mpCidade(cidade,uf){const k=semAc(cidade)+"|"+uf;if(k in mpCidadeCache)return mpCidadeCache[k];
  const rs=await nomBusca({city:cidade,state:UF_NOME[uf]||uf||"",country:"Brasil",limit:"1"});return mpCidadeCache[k]=rs[0]||null}
async function mpGeocode(q,cep,cidade,uf,end){
  try{
    uf=String(uf||"").toUpperCase();
    if(!cidade){const v=await viaCep(cep);if(v){cidade=v.localidade;uf=v.uf}}
    if(!cidade)return null;
    const centro=await mpCidade(cidade,uf);
    const daCidade=x=>semAc(x.city)===semAc(cidade)||(centro&&mpKm(centro,x)<25);
    const partes=String(end||"").split(",").map(s=>s.trim()).filter(Boolean);
    const rua=partes[0]||"",num=(partes.find((p,i)=>i&&/^\d+[a-z]?$/i.test(p))||(rua.match(/\s(\d+)\s*$/)||[])[1]||"");
    const base={city:cidade,state:UF_NOME[uf]||uf,country:"Brasil"};
    if(rua){const rs=await nomBusca({...base,street:`${num} ${rua.replace(/\s\d+\s*$/,"")}`.trim()});const ok=rs.find(daCidade);
      if(ok)return{lat:ok.lat,lng:ok.lng,v:2,...(ok.num?{}:{aprox:"rua"})}}
    const v=await viaCep(cep);
    if(v?.logradouro){const rs=await nomBusca({...base,street:v.logradouro});const ok=rs.find(daCidade);if(ok)return{lat:ok.lat,lng:ok.lng,v:2,aprox:"rua"}}
    if(centro)return{lat:centro.lat,lng:centro.lng,v:2,aprox:"cidade"};
  }catch(e){console.warn("geocode:",e)}
  return null}
function mpEndereco(c){const p=S.priv[c.id]||{};const end=p["endereço"]||p["endereço completo contratante"]||"";
  return{q:[end,p.cidade&&p.estado?`${p.cidade} - ${p.estado}`:p.cidade,p.CEP].filter(x=>String(x||"").trim()).join(", "),end,cep:p.CEP,cidade:p.cidade,uf:p.estado}}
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
  for(const c of lista){const e=mpEndereco(c);if(!e.q){semEnd.push(c);continue}if(c.geo&&c.geo.q===e.q&&c.geo.v===2){poe(c);continue}buscar.push([c,e])}
  const lado=()=>{const com=lista.filter(c=>c.geo&&c.geo.lat&&c.geo.v===2&&c.geo.q===mpEndereco(c).q).map(c=>({c,km:sede?mpKm(sede,c.geo):null})).sort((a,b)=>(a.km??0)-(b.km??0)||a.c.name.localeCompare(b.c.name,"pt-BR"));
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
      const g=await mpGeocode(e.q,e.cep,e.cidade,e.uf,e.end);c.geo=g?{...g,q:e.q}:{q:e.q,lat:null};saveClientSoon(c);if(g)poe(c)}
    pr.classList.remove("on");sub();lado();enquadra()}
}

/* ---------- agenda de gravações ---------- */
async function agAgenda(force){
  if(AG.ag&&!force&&Date.now()-AG.agEm<5*60000)return AG.ag;
  if(store.demo){const h=new Date();h.setHours(0,0,0,0);const ev=(d,hh,t,l="")=>{const a=new Date(h.getTime()+d*864e5+hh*36e5);return{ini:a.toISOString(),fim:new Date(a.getTime()+2*36e5).toISOString(),dia:false,titulo:t,local:l}};
    AG.ag={pessoas:[{nome:"Jhow",cor:"#257de0",ligada:true,eventos:[ev(0,9,"Gravação FORZA","Londrina"),ev(2,14,"Gravação JOCA MULTIMARCAS")]},
      {nome:"Alemão",cor:"#00b894",ligada:true,eventos:[ev(1,10,"Gravação RAPIDO MOTORS"),ev(3,8.5,"Gravação ALPHA IMÓVEIS")]},{nome:"Lucas",cor:"#f47230",ligada:false,eventos:[]}]}}
  else{const{data,error}=await store.sb.functions.invoke("agenda",{body:{dias:7}});if(error)throw error;if(data?.erro)throw new Error(data.erro);AG.ag=data}
  AG.agEm=Date.now();return AG.ag}
function agAgendaHTML(a){   // Início: próximos 3 dias, quantas gravações cada um tem e o mesmo horário lado a lado
  const ps=a.pessoas||[],dia=e=>e.dia?e.ini:isoDe(new Date(e.ini));
  const hoje=isoDe(new Date()),dias=[...Array(3)].map((_,i)=>isoDe(new Date(Date.now()+i*864e5)));
  const evs=ps.flatMap(p=>(p.eventos||[]).map(e=>({...e,p}))).filter(e=>dias.includes(dia(e)));
  const hora=e=>e.dia?"Dia todo":new Date(e.ini).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  const nomeDia=d=>{const w=cap(new Date(d+"T12:00").toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"}).replace(".",""));return d===hoje?"Hoje · "+w:d===dias[1]?"Amanhã · "+w:w};
  const nome=e=>{const c=typeof gvClienteDo==="function"?gvClienteDo(e):null;return c?c.name:e.titulo};
  const leg=`<ul class="hx-leg lin" style="margin:0 0 12px">${ps.map(p=>{const n=evs.filter(e=>e.p===p||e.p.nome===p.nome).length;
    return`<li><i style="background:${esc(p.cor)}"></i>${esc(p.nome)}<b>${n}</b>${!p.ligada?`<small class="hint" style="margin-left:4px">(não ligada)</small>`:p.erro?`<small class="pt-red" style="margin-left:4px" title="${esc(p.erro)}">(erro)</small>`:""}</li>`}).join("")}<li class="ag-tot">${evs.length} ${evs.length===1?"gravação":"gravações"} em 3 dias</li></ul>`;
  const corpo=dias.map(d=>{const l=evs.filter(e=>dia(e)===d).sort((x,y)=>x.ini.localeCompare(y.ini));
    const hs=[...new Set(l.map(hora))];
    return`<div class="ag-dia ${d===hoje?"hj":""} ${l.length?"":"vazio"}"><h5>${nomeDia(d)} <span>${l.length||""}</span></h5>${l.length?hs.map(h=>`<div class="ag-hr"><b>${h}</b><div>${l.filter(e=>hora(e)===h).map(e=>
      `<span class="ag-ch" style="--c:${esc(e.p.cor)}" data-tip="${esc(e.p.nome+" · "+h+" · "+e.titulo+(e.local?" · "+e.local:""))}">${esc(nome(e))}</span>`).join("")}</div></div>`).join(""):`<p>livre</p>`}</div>`}).join("");
  const nenhuma=!ps.some(p=>p.ligada);
  return leg+(nenhuma?`<p class="hint">${S.admin?"Cole o endereço secreto iCal de cada agenda em Ajustes > Agendas de gravação.":"As agendas ainda não foram ligadas pelo administrador."}</p>`:`<div class="ag-sem">${corpo}</div>`)}
// entra no Início de administrador e coordenação, depois dos primeiros gráficos
const agIniOrig=renderInicio;
renderInicio=async function(){
  await agIniOrig();
  if(S.view!=="inicio"||!coord())return;
  const main=$("#main .hx-main");if(!main)return;
  const box=document.createElement("section");box.className="hx-card ag-card";
  box.innerHTML=`<header><h3>Agenda de gravações</h3><span class="count">próximos 3 dias</span>${typeof renderAgenda==="function"?`<button class="btn ghost small" data-abre-agenda>Abrir agenda</button>`:""}</header><div class="hx-skel"><i style="height:90px"></i></div>`;
  const ref=main.querySelector(":scope>.hx-duo");ref?ref.after(box):main.prepend(box);
  box.querySelector("[data-abre-agenda]")?.addEventListener("click",()=>{window.scrollTo(0,0);renderAgenda()});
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
    <div style="display:flex;gap:8px;justify-content:space-between;margin-top:8px"><button type="button" class="btn ghost small" id="agMais">+ pessoa</button><button type="button" class="btn ghost small" id="agSalvaF">Salvar agendas</button></div>
    <h3 style="margin-top:22px">Dados da 2L</h3><p class="hint" style="margin:-4px 0 10px">CNPJ, endereço (ponto da 2L no mapa) e contatos da agência.</p><button type="button" class="btn ghost small" id="agDadosBtn">Abrir dados da agência</button>`;
  const dados=f.querySelector("h3")?.parentElement===f?null:null;void dados;
  f.appendChild(box);
  $("#agDadosBtn",box).onclick=()=>agDadosModal();
  let fontes=[];
  const linha=x=>`<div class="ag-fonte" data-id="${esc(x.id||"")}"><input type="color" class="ag-cor" value="${esc(x.cor||"#257de0")}" aria-label="Cor"><input class="in" data-k="nome" value="${esc(x.nome||"")}" placeholder="Nome" style="max-width:130px">
    <input class="in" data-k="url" type="password" value="${esc(x.ical_url||"")}" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" autocomplete="off"><button type="button" class="pt-x" data-ver title="Mostrar/esconder">👁</button></div>`;
  const pinta=()=>{$("#agFontes",box).innerHTML=fontes.map(linha).join("");box.querySelectorAll("[data-ver]").forEach(b=>b.onclick=()=>{const i=b.previousElementSibling;i.type=i.type==="password"?"text":"password"})};
  (async()=>{try{if(store.demo)fontes=[{nome:"Jhow",cor:"#257de0"},{nome:"Alemão",cor:"#00b894"},{nome:"Lucas",cor:"#f47230"}];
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

/* ---------- intro na entrada: o símbolo da AURIA se monta, o ecossistema acende em volta, "Bom dia, fulano" e o símbolo voa para o topo ----------
   Aparece quando abre a AURIA numa aba nova (não ao atualizar a página), quando a pessoa volta depois de 2 horas sem usar ou quando muda o período do dia (bom dia, boa tarde, boa noite). Clique ou Esc pula. Quem pede menos movimento vê o desenho parado, por pouco tempo.
   O desenho é decorativo (não lê dados): as 7 áreas com nome num anel; agentes e conexões como pontos no outro. */
const AGAREAS=["Clientes","CS","Postagens","Esteira","Tráfego","Contratos","Equipe"];
function agOrbitas(ov,parado){
  const cv=ov.querySelector("canvas"),ctx=cv.getContext("2d"),simb=ov.querySelector(".ag-in-simb"),cs=getComputedStyle(document.documentElement);
  const txt=cs.getPropertyValue("--text").trim()||"#fff",lar=cs.getPropertyValue("--accent").trim()||"#ff6b1a";
  let W,H,cx,cy,py,cel,d;   // py: o ponto laranja, de onde saem as linhas
  const mede=()=>{d=Math.min(2,devicePixelRatio||1);W=ov.clientWidth;H=ov.clientHeight;cv.width=W*d;cv.height=H*d;cel=W<620;
    const r=simb.getBoundingClientRect();cx=W/2;cy=ov._cy||(ov._cy=r.top+r.height/2);py=cy+r.height*.317};
  mede();
  const pontos=[];   // anel 0: áreas; anel 1: agentes e conexões
  AGAREAS.forEach((n,i)=>pontos.push({anel:0,a:i/7*2*Math.PI-.35,nome:n,t0:820+i*85}));
  for(let i=0;i<16;i++)pontos.push({anel:1,a:i/16*2*Math.PI+.2,t0:1250+i*45,area:Math.round(((i/16*2*Math.PI+.55)/(2*Math.PI))*7)%7});
  const cla=v=>Math.max(0,Math.min(1,v)),sai=v=>1-Math.pow(1-cla(v),3),mola=v=>{v=cla(v);return 1+2.2*Math.pow(v-1,3)+1.2*Math.pow(v-1,2)};
  const ini=performance.now();
  const quadro=agora=>{
    if(!cv.isConnected)return;if(!parado)requestAnimationFrame(quadro);
    const t=parado?9e3:agora-ini,giro=parado?0:t*.00011;
    const inc=cel?.92:.37,R=cel?[Math.min(W*.36,150),Math.min(W*.47,196)]:[Math.min(W*.27,360),Math.min(W*.43,590)];
    ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,W,H);
    // anéis pontilhados que abrem a partir do símbolo
    ctx.fillStyle=txt;
    R.forEach((r,k)=>{const p=sai((t-620-k*260)/900);if(p<=0)return;const n=k?150:110;
      for(let i=0;i<n;i++){const a=i/n*2*Math.PI+giro*(k?-.6:1),fr=(Math.sin(a)+1)/2;ctx.globalAlpha=p*(.1+.26*fr);ctx.fillRect(cx+Math.cos(a)*r*p-.7,cy+Math.sin(a)*r*p*inc-.7,1.5,1.5)}});
    const pos=pontos.map(o=>{const a=o.a+giro*(o.anel?-.6:1),r=R[o.anel],e=sai((t-o.t0)/650);return{o,e,x:cx+Math.cos(a)*r*e,y:cy+Math.sin(a)*r*inc*e,fr:(Math.sin(a)+1)/2}});
    // linhas (o centro fala com as áreas; as áreas, com os agentes) e a luz correndo
    pos.forEach((p,i)=>{if(p.e<=0)return;const b=p.o.anel?pos[p.o.area]:{x:cx,y:py},mx=(p.x+b.x)/2,my=(p.y+b.y)/2-(p.o.anel?14:26);
      ctx.globalAlpha=p.e*(p.o.anel?.1:.2);ctx.strokeStyle=txt;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.quadraticCurveTo(mx,my,p.x,p.y);ctx.stroke();
      if(parado||p.o.anel&&i%2)return;const k=((t-p.o.t0)/1300+i*.13)%1;if(t<p.o.t0+500)return;
      const u=1-k,lx=u*u*b.x+2*u*k*mx+k*k*p.x,ly=u*u*b.y+2*u*k*my+k*k*p.y;ctx.fillStyle=lar;
      ctx.globalAlpha=.22*Math.sin(k*Math.PI);ctx.beginPath();ctx.arc(lx,ly,6,0,7);ctx.fill();ctx.globalAlpha=Math.sin(k*Math.PI);ctx.beginPath();ctx.arc(lx,ly,2,0,7);ctx.fill()});
    // pontos, do fundo para a frente
    pos.slice().sort((x,y)=>x.fr-y.fr).forEach(p=>{if(p.e<=0)return;const n=p.o.nome,q=mola((t-p.o.t0)/650),r=(n?(cel?6:8):3.2)*(.75+.45*p.fr)*q;if(r<=0)return;
      ctx.globalAlpha=p.e*(.5+.5*p.fr);ctx.fillStyle=lar;
      if(n){ctx.globalAlpha*=.2;ctx.beginPath();ctx.arc(p.x,p.y,r*2.1,0,7);ctx.fill();ctx.globalAlpha=p.e*(.6+.4*p.fr)}else ctx.fillStyle=txt;
      ctx.beginPath();ctx.arc(p.x,p.y,r,0,7);ctx.fill();
      if(n){ctx.globalAlpha=cla((t-p.o.t0-250)/400)*(.6+.4*p.fr);ctx.fillStyle=txt;ctx.textAlign="center";ctx.font=`600 ${cel?11.5:13.5}px Poppins,system-ui,sans-serif`;ctx.fillText(n,p.x,p.y+r+(cel?16:20))}});
    ctx.globalAlpha=1};
  addEventListener("resize",()=>{if(cv.isConnected){ov._cy=0;mede();if(parado)quadro(0)}});
  quadro(ini);
}
const agHomeOrig=home;
const agPeriodo=()=>{const h=new Date().getHours();return h<12?"manha":h<18?"tarde":"noite"};
const agChaveIntro=()=>"intro:"+((typeof glEmail==="function"&&glEmail())||"demo");
// marca que a pessoa está usando (a cada minuto com a aba aberta)
setInterval(()=>{if(!document.hidden&&S.loaded)try{const k=agChaveIntro(),o=JSON.parse(localStorage.getItem(k)||"{}");o.visto=Date.now();localStorage.setItem(k,JSON.stringify(o))}catch(e){}},60000);
home=function(){
  const chave=agChaveIntro();let o={};try{o=JSON.parse(localStorage.getItem(chave)||"{}")}catch(e){}
  const longe=!o.visto||Date.now()-o.visto>2*36e5,mudou=o.periodo!==agPeriodo()||o.dia!==new Date().toDateString();
  // aba nova (fechou e abriu de novo): sessionStorage começa vazio; atualizar a página (F5) mantém, então não repete a intro
  let abaNova=false;try{abaNova=!sessionStorage.getItem("intro-aba");if((S.perms||[]).length)sessionStorage.setItem("intro-aba","1")}catch(e){}
  if(!(longe||mudou||abaNova)||!(S.perms||[]).length||document.querySelector(".ag-intro")){try{localStorage.setItem(chave,JSON.stringify({...o,visto:Date.now()}))}catch(e){}agHomeOrig();return}
  try{localStorage.setItem(chave,JSON.stringify({visto:Date.now(),periodo:agPeriodo(),dia:new Date().toDateString()}))}catch(e){}
  const red=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ov=document.createElement("div");ov.className="ag-intro"+(red?" red":"");
  // no tema escuro o símbolo montado vira a versão 3D (só existe para fundo escuro) e volta a ser liso para voar até o topo
  const escuro=getComputedStyle(document.documentElement).colorScheme==="dark",img3d="/img/auria-simbolo-3d.webp?v=1";
  ov.innerHTML=`<div class="ag-in-fundo"><div class="ag-in-glow"></div></div><canvas aria-hidden="true"></canvas>
    <svg class="ag-in-simb" viewBox="-345.73 -325 691.46 655" role="img" aria-label="AURIA"><g class="ag-in-liso"><g class="ag-in-a"><path d="M0 -325 300.52 -24.48C360.8 35.8 360.8 134.445 300.52 194.725L0 -105.795L-300.52 194.725C-360.8 134.445 -360.8 35.8 -300.52 -24.48L0 -325Z"/></g><circle cx="0" cy="210" r="120"/></g>${escuro?`<image class="ag-in-3d" href="${img3d}" x="-400.73" y="-380" width="801.46" height="765"/>`:""}</svg>
    <div class="ag-in-c"><h1 class="ag-in-oi" aria-live="polite"></h1><p class="ag-in-sub"></p></div>`;
  document.body.appendChild(ov);agOrbitas(ov,red);
  let fim=false;
  if(escuro){const im=new Image(),pronto=new Promise(r=>{im.onload=r});im.src=img3d;Promise.all([pronto,new Promise(r=>setTimeout(r,red?0:1000))]).then(()=>{if(!fim)ov.classList.add("v3")})}
  const sai=()=>{if(fim)return;fim=true;ov.classList.remove("v3");document.removeEventListener("keydown",esc_);agHomeOrig();
    // o símbolo voa até o lugar dele na marca do topo
    const s=ov.querySelector(".ag-in-simb"),w=document.querySelector(".top .wordmark"),a=s.getBoundingClientRect(),b=w&&w.getBoundingClientRect();
    if(!red&&b&&b.width&&b.bottom>0){const k=b.width*691.46/2572/a.width;s.style.animation="none";s.style.transformOrigin="0 0";s.style.transform=`translate(${b.left+b.width*1.27/2572-a.left}px,${b.top+b.height*2/659-a.top}px) scale(${k})`;ov.classList.add("voa")}
    ov.classList.add("sai");setTimeout(()=>ov.remove(),red?250:760)};
  const esc_=e=>{if(e.key==="Escape"||e.key==="Enter"||e.key===" ")sai()};
  ov.onclick=sai;document.addEventListener("keydown",esc_);
  const h=new Date().getHours(),sauda=h<12?"Bom dia":h<18?"Boa tarde":"Boa noite";
  const escreve=nome=>{if(fim)return;const t=`${sauda}${nome?", ":""}`;
    ov.querySelector(".ag-in-oi").innerHTML=[...t].map((ch,i)=>`<span style="--i:${i}">${ch===" "?"&nbsp;":esc(ch)}</span>`).join("")+(nome?`<b style="--i:${t.length}">${esc(nome)}</b>`:"");
    ov.querySelector(".ag-in-sub").textContent=cap(new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long"}));
    ov.classList.add("oi")};
  const nomeP=(typeof iniPerfil==="function"?iniPerfil():Promise.resolve({})).then(p=>String(p?.nome||"").trim().split(/\s+/)[0]||"").catch(()=>"");
  setTimeout(()=>nomeP.then(escreve),red?0:1500);
  setTimeout(sai,red?1600:4300);
};

/* ---------- conferir a equipe com o ClickUp (tarefas em RAIZ) ----------
   1) Lê quem está em cada tarefa em RAIZ da lista de cada cliente.
   2) Descobre a equipe pelo ClickUp: social media (em qualquer tarefa), designer (artes), filmmaker e editor (vídeos).
   3) Mostra o que está diferente no sistema e atualiza com um clique.
   4) Só administrador: prévia do que arrumar no ClickUp e aplica depois do clique. Primeiro só o filmmaker (o da equipe salva, que segue a agenda),
      a social media (a "Responsável" da aba Postagens) e a saída de quem não fica como responsável (clickupOnb.fora); a arrumação da equipe toda (fica só a fixa + a equipe do cliente) é à parte. */
async function eqClickup(dados){
  if(store.demo)throw new Error("No modo demonstração não dá para ler o ClickUp.");
  const{data,error}=await store.sb.functions.invoke("clickup-equipe",{body:dados});
  if(error){let m=error.message||"";try{const j=await error.context.json();if(j?.erro)m=j.erro}catch(_){}throw new Error(m)}
  if(data?.semToken)throw new Error("O token do ClickUp não está cadastrado.");if(data?.erro)throw new Error(data.erro);return data}
async function eqConferir(){
  const k=cuoCfg(),PAP=["social","designer","filmmaker","editor"],fora=(k.fora||[]).map(Number),films=(k.papeis.filmmaker||[]).map(Number),socs=(k.papeis.social||[]).map(Number);
  const w=modal(`<h2>Conferir equipe com o ClickUp</h2><p class="sub" style="margin:-10px 0 12px">Lê quem está nas tarefas em <b>${esc(String(k.status||"raiz").toUpperCase())}</b> da lista de cada cliente e compara com a equipe salva aqui.</p>
    <div id="eqCorpo"><div class="gl-prog on" style="height:4px;border-radius:var(--r-sm,10px);overflow:hidden;background:var(--surface2)"><i style="display:block;height:100%;width:35%;background:var(--accent);animation:hxShim 1.2s linear infinite"></i></div><p class="hint">Lendo as tarefas do ClickUp (pode levar uns segundos)…</p></div>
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
      const sis=cuoEquipe(c.id,rows,k),fm=+r.equipe?.filmmaker||0,so=+sis.social||0;
      if(fm){sis.filmmaker=fm;cu.filmmaker=null}   // o filmmaker certo é o da equipe salva (segue a agenda), não o que está no ClickUp
      if(so)cu.social=null;   // a social media certa é a da aba Postagens
      const dif=PAP.filter(p=>cu[p]&&+cu[p]!==+(sis[p]||0));
      const novo={...sis};for(const p of PAP)if(cu[p])novo[p]=cu[p];
      // o que arrumar no ClickUp: fica a fixa + a equipe do cliente; sai quem não é da equipe
      const mudar=[];
      for(const t of ts){const esp=new Set(cuoUniq([...fixos,novo.social,...(t.tipo==="arte"?[novo.designer]:t.tipo==="video"?[novo.filmmaker,novo.editor]:[novo.designer,novo.filmmaker,novo.editor])]));
        const tem=new Set(t.resp),add=[...esp].filter(x=>!tem.has(x)),rem=[...tem].filter(x=>!esp.has(x));
        if(add.length||rem.length)mudar.push({id:t.id,nome:t.nome,add,rem})}
      // só a social media, o filmmaker nos vídeos e quem não fica como responsável; o resto da tarefa não muda
      const film=ts.map(t=>{const v=t.tipo==="video"&&fm;return{id:t.id,nome:t.nome,add:cuoUniq([v?fm:0,so]).filter(x=>!t.resp.includes(x)),rem:t.resp.filter(x=>x!==so&&(fora.includes(x)||so&&socs.includes(x)||v&&x!==fm&&films.includes(x)))}}).filter(m=>m.add.length||m.rem.length);
      return{c,r,ts,cu,sis,dif,novo,mudar,film}});
    const difs=resultado.filter(x=>x.dif.length),semTarefa=resultado.filter(x=>!x.ts.length);
    const ROT={social:"Social media",designer:"Designer",filmmaker:"Filmmaker",editor:"Editor"};
    // resumo do que muda no ClickUp, por pessoa, com a lista tarefa por tarefa
    const linhas=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([id,n])=>`<li><b>${esc(nm(id))}</b> · ${ptPlural(n,"tarefa","tarefas")}</li>`).join("");
    const itensDe=q=>resultado.flatMap(x=>x[q].map(m=>({...m,cli:x.c.name})));
    const bloco=(q,cls)=>{const its=itensDe(q),tot={add:{},rem:{}};for(const m of its){for(const id of m.add)tot.add[id]=(tot.add[id]||0)+1;for(const id of m.rem)tot.rem[id]=(tot.rem[id]||0)+1}
      if(!its.length)return`<p class="hint">Tudo certo: não há o que mudar.</p>`;
      return`<div class="eq-res"><div><h4>Sai de</h4><ul>${linhas(tot.rem)||"<li>ninguém</li>"}</ul></div><div><h4>Entra em</h4><ul>${linhas(tot.add)||"<li>ninguém</li>"}</ul></div></div>
          <details style="margin-top:8px"><summary class="hint" style="cursor:pointer">Ver tarefa por tarefa (${its.length})</summary><div class="pt-tw" style="max-height:260px"><table><thead><tr><th>Cliente</th><th>Tarefa</th><th>Sai</th><th>Entra</th></tr></thead><tbody>
            ${its.map(m=>`<tr><td class="l">${esc(m.cli)}</td><td>${esc(m.nome)}</td><td>${m.rem.map(id=>esc(nm(id))).join(", ")}</td><td>${m.add.map(id=>esc(nm(id))).join(", ")}</td></tr>`).join("")}</tbody></table></div></details>
          <div data-prog="${q}"></div><button class="btn ${cls}" data-cu="${q}" style="margin-top:10px">Aplicar no ClickUp (${ptPlural(its.length,"tarefa","tarefas")})</button>`};
    corpo.innerHTML=`
      <p class="hint">${tarefas.length} tarefas em ${esc(String(k.status||"raiz").toUpperCase())} em ${lig.length} listas${semTarefa.length?` · ${semTarefa.length} ${semTarefa.length>1?"clientes":"cliente"} sem tarefa nesse status (ficam como estão)`:""}.</p>
      <h3 style="margin:14px 0 6px">1. Equipe no sistema</h3>
      ${difs.length?`<div class="pt-tw" style="max-height:300px"><table><thead><tr><th>Cliente</th><th>Papel</th><th>Aqui no sistema</th><th>No ClickUp</th></tr></thead><tbody>
        ${difs.flatMap(x=>x.dif.map(p=>`<tr><td class="l">${esc(x.c.name)}</td><td>${ROT[p]}</td><td>${x.sis[p]?esc(nm(x.sis[p])):"—"}</td><td><b>${esc(nm(x.cu[p]))}</b></td></tr>`)).join("")}</tbody></table></div>
        <button class="btn primary" id="eqSis" style="margin-top:10px">Atualizar o sistema pelo ClickUp (${difs.reduce((t,x)=>t+x.dif.length,0)})</button>`
      :`<p class="hint">A equipe do sistema já bate com o ClickUp.</p>`}
      ${S.admin?`<h3 style="margin:22px 0 6px">2. Social media e filmmaker nas tarefas do ClickUp</h3>
        <p class="hint" style="margin:0 0 8px">Nos vídeos em ${esc(String(k.status||"raiz").toUpperCase())} entra o filmmaker do cliente, conforme a agenda. Em todas, a social media responsável na aba Postagens.${fora.length?` ${fora.map(id=>`<b>${esc(nm(id))}</b>`).join(", ")} sai de todas as tarefas.`:""} O resto não muda.</p>
        ${bloco("film","primary")}
        <details style="margin-top:22px"><summary style="cursor:pointer"><b>3. Arrumar a equipe toda no ClickUp</b></summary>
        <p class="hint" style="margin:8px 0">Em cada tarefa em ${esc(String(k.status||"raiz").toUpperCase())} fica: ${fixos.map(id=>`<b>${esc(nm(id))}</b>`).join(", ")||"(ninguém fixo)"} + o social media do cliente + designer nas artes + filmmaker e editor nos vídeos. Quem não é da equipe do cliente sai.</p>
        ${bloco("mudar","ghost")}</details>`:""}`;
    const bs=$("#eqSis",w);if(bs)bs.onclick=async()=>{bs.disabled=true;bs.textContent="Salvando…";
      try{const salvos=await PDB.ligar(difs.map(x=>({client_id:x.c.id,equipe:x.novo,...(x.novo.social?{resp:cuoRespTexto(x.novo.social,rows,k)}:{})})));cuoGuardar(salvos);
        INI.pc=null;bs.textContent="Sistema atualizado ✓";toast(`Equipe atualizada em ${ptPlural(difs.length,"cliente","clientes")}.`);if(S.view==="inicio")renderInicio()}
      catch(e){bs.disabled=false;bs.textContent="Tentar de novo";toast("Não foi possível salvar: "+(e.message||e),7000)}};
    w.querySelectorAll("[data-cu]").forEach(bc=>bc.onclick=async()=>{
      const itens=itensDe(bc.dataset.cu).map(m=>({id:m.id,add:m.add,rem:m.rem}));
      if(!confirm(`Mudar os responsáveis de ${ptPlural(itens.length,"tarefa","tarefas")} no ClickUp agora?`))return;
      w.querySelectorAll("[data-cu]").forEach(b=>b.disabled=true);let feitas=0;const avisos=[];   // a outra lista ficou velha: só reabrindo a janela
      const pr=w.querySelector(`[data-prog="${bc.dataset.cu}"]`);
      for(let i=0;i<itens.length;i+=20){bc.textContent=`Aplicando… ${Math.round(i*100/itens.length)}%`;
        pr.innerHTML=`<div style="height:6px;border-radius:var(--r-sm,10px);background:var(--surface2);overflow:hidden;margin-top:10px"><i style="display:block;height:100%;width:${Math.round(i*100/itens.length)}%;background:var(--accent);transition:width .4s"></i></div><p class="hint">${i} de ${itens.length} tarefas</p>`;
        try{const r=await eqClickup({acao:"ajustar",itens:itens.slice(i,i+20)});feitas+=r.alteradas||0;avisos.push(...(r.avisos||[]))}catch(e){avisos.push(e.message||String(e))}}
      pr.innerHTML=`<p class="hint">${feitas} de ${itens.length} tarefas atualizadas no ClickUp.${avisos.length?` ${avisos.length} com problema: ${esc(avisos.slice(0,3).join("; "))}`:""}</p>`;
      bc.textContent=avisos.length?"Terminou com avisos":"Pronto ✓"});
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

/* ---------- endereço com sugestão automática (formulário do cliente, do colaborador e ficha) ----------
   Digita "rua quênia 304" e aparecem as opções (perto de Londrina primeiro). Escolheu: preenche rua, número e bairro,
   cidade, estado e CEP (CEP pelos Correios, via ViaCEP). Digitou o CEP antes: preenche cidade, estado, rua e bairro. */
function endPreencher(root,k,v){const i=root.querySelector(`input[data-k="${k}"]`);if(!i||!v)return;
  i.value=v;i.dispatchEvent(new Event("input",{bubbles:true}));i.classList.remove("bad")}
async function endCepDaRua(rua,cidade,uf,bairro,num,pc){
  try{if(rua&&cidade&&uf&&rua.length>=3){const r=await fetch(`https://viacep.com.br/ws/${uf}/${encodeURIComponent(cidade)}/${encodeURIComponent(rua)}/json/`);const l=await r.json();
    if(Array.isArray(l)&&l.length){const n=+num||0;
      // ruas grandes têm um CEP por faixa de número ("de 1 a 299 - lado ímpar")
      const naFaixa=x=>{const c=semAc(x.complemento);if(!c||!n)return false;const m=c.match(/(\d+)\s*a\s*(\d+)/),de=c.match(/de\s*(\d+)/),ate=c.match(/ate\s*(\d+)/),lado=/impar/.test(c)?1:/\bpar\b/.test(c)?0:-1;
        if(lado>=0&&n%2!==lado)return false;if(m)return n>=+m[1]&&n<=+m[2];if(de&&/ao fim/.test(c))return n>=+de[1];if(ate)return n<=+ate[1];return false};
      const doBairro=l.filter(x=>!bairro||semAc(x.bairro)===semAc(bairro));const base=doBairro.length?doBairro:l;
      return(base.find(naFaixa)||base.find(x=>x.cep===pc)||base.find(x=>!x.complemento)||base[0]).cep}}}catch(e){}
  return pc||""}
function endSugestoes(el,root){
  if(el.dataset.auto)return;el.dataset.auto="1";el.setAttribute("autocomplete","off");el.placeholder=el.placeholder||"Comece a digitar: rua e número";
  const wrap=el.parentNode;wrap.classList.add("end-wrap");
  const box=document.createElement("div");box.className="end-sug";box.hidden=true;box.setAttribute("role","listbox");wrap.appendChild(box);
  let t=0,seq=0,itens=[],sel=-1,escolhido="";
  const fecha=()=>{box.hidden=true;sel=-1};
  const marca=()=>box.querySelectorAll("button").forEach((b,i)=>b.classList.toggle("on",i===sel));
  el.addEventListener("input",()=>{clearTimeout(t);const q=el.value.trim();if(q.length<4||q===escolhido){fecha();return}t=setTimeout(()=>busca(q),320)});
  el.addEventListener("keydown",e=>{if(box.hidden||!itens.length)return;
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();sel=(sel+(e.key==="ArrowDown"?1:-1)+itens.length)%itens.length;marca()}
    else if(e.key==="Enter"&&sel>=0){e.preventDefault();escolhe(itens[sel])}else if(e.key==="Escape")fecha()});
  el.addEventListener("blur",()=>setTimeout(fecha,180));
  // "rua quênia 304" ou "rua quênia 304, cambé": acha a rua nos Correios (ViaCEP); a cidade padrão é a que já está no formulário, senão Londrina - PR
  async function busca(q){const n=++seq;
    const cidIn=root.querySelector('input[data-k="cidade"]'),ufIn=root.querySelector('input[data-k="estado"]');
    let[txt,cid]=q.split(",").map(x=>x.trim());let uf=(ufIn?.value.trim()||"PR").toUpperCase();
    if(/^\d{1,6}$/.test(cid||"")){txt+=" "+cid;cid=""}
    const mu=(cid||"").match(/^(.*?)\s*[-/]\s*([a-z]{2})$/i);if(mu){cid=mu[1];uf=mu[2].toUpperCase()}
    cid=cid||cidIn?.value.trim()||"Londrina";
    const num=(txt.match(/\s(\d{1,6})\s*$/)||[])[1]||"";
    const termo=semAc(txt.replace(/\s\d{1,6}\s*$/,"")).replace(/^(r|rua|av|avenida|al|alameda|rod|rodovia|tv|travessa|pc|praca|estrada|est)\.?\s+/,"");
    const rs=await viaCepRua(uf,cid,termo);
    if(n!==seq)return;
    const vistos=new Set();itens=[];
    for(const x of rs){const k=semAc(x.logradouro+"|"+x.bairro);if(vistos.has(k))continue;vistos.add(k);
      itens.push({rua:x.logradouro,num,bairro:x.bairro,cidade:x.localidade,uf:x.uf,pc:x.cep});if(itens.length>=7)break}
    if(!itens.length){fecha();return}
    sel=-1;box.innerHTML=itens.map((x,i)=>`<button type="button" role="option" data-i="${i}"><b>${esc(x.rua)}${x.num?", "+esc(x.num):""}</b><small>${esc([x.bairro,x.cidade+" - "+x.uf].filter(Boolean).join(", "))}</small></button>`).join("")+`<p class="end-osm">Endereços dos Correios em ${esc(cid)} - ${esc(uf)}. Outra cidade? Digite depois de uma vírgula: "rua tal 100, Cambé".</p>`;
    box.hidden=false;box.querySelectorAll("button").forEach(b=>b.onmousedown=e=>{e.preventDefault();escolhe(itens[+b.dataset.i])})}
  async function escolhe(x){fecha();
    const linha=[x.rua,x.num,x.bairro].filter(Boolean).join(", ");escolhido=linha;
    endPreencher(root,"endereço",linha);endPreencher(root,"cidade",x.cidade);endPreencher(root,"estado",x.uf);
    if(!x.num){el.focus();const p=x.rua.length+2;el.value=`${x.rua}, , ${x.bairro}`.replace(/, , $/,", ");el.setSelectionRange(p,p);toast("Coloque o número da casa/prédio.")}
    const cep=await endCepDaRua(x.rua,x.cidade,x.uf,x.bairro,x.num,x.pc);if(cep)endPreencher(root,"CEP",cep)}
}
// CEP digitado primeiro: completa cidade, estado e (se estiver vazio) rua e bairro
function endPeloCep(el,root){if(el.dataset.auto)return;el.dataset.auto="1";
  el.addEventListener("input",async()=>{const d=el.value.replace(/\D/g,"");if(d.length!==8||el.dataset.ultimo===d)return;el.dataset.ultimo=d;
    const v=await viaCep(d);if(!v)return;
    const c=root.querySelector('input[data-k="cidade"]'),u=root.querySelector('input[data-k="estado"]'),e=root.querySelector('input[data-k="endereço"]');
    if(c&&!c.value.trim())endPreencher(root,"cidade",v.localidade);if(u&&!u.value.trim())endPreencher(root,"estado",v.uf);
    if(e&&!e.value.trim()&&v.logradouro){e.value=`${v.logradouro}, , ${v.bairro}`;e.dispatchEvent(new Event("input",{bubbles:true}));e.focus();const p=v.logradouro.length+2;e.setSelectionRange(p,p);toast("Coloque o número.")}})}
const endBindOrig=bindMasks;
bindMasks=function(root,fields,onVal){endBindOrig(root,fields,onVal);
  root.querySelectorAll('input[data-k="endereço"]').forEach(el=>endSugestoes(el,root));
  root.querySelectorAll('input[data-k="CEP"]').forEach(el=>endPeloCep(el,root))};

/* ---------- inadimplente: escolhe na situação e o cliente vai para "Em pausa" com a marca de inadimplente ----------
   Não é uma situação nova (conta como pausa em tudo); a palavra "Inadimplente" só aparece para administrador e coordenação. */
const inad=c=>!!c.inadimplente&&stOf(c)==="pausado";
const inadMudarOrig=mudarStatus;
mudarStatus=function(c,novo,depois){
  if(novo==="inadimplente"){const era=stOf(c);if(era==="aviso"){c.aviso_em=null;c.end_date=null}
    c.status="pausado";c.inadimplente=true;saveClientSoon(c);toast(`${c.name}: inadimplente, foi para Em pausa.`);depois&&depois();return}
  if(c.inadimplente){c.inadimplente=false;saveClientSoon(c);if(novo==="pausado"){toast(`${c.name}: Em pausa (sem inadimplência).`);depois&&depois();return}}
  return inadMudarOrig(c,novo,depois)};
// coloca a opção "Inadimplente" logo depois de "Em pausa" nos seletores de situação (lista e ficha)
function inadOpcoes(root){if(!coord())return;
  root.querySelectorAll('select#kStatus:not([data-inad]),select[data-q="st"]:not([data-inad])').forEach(sel=>{sel.dataset.inad="1";
    const id=sel.id==="kStatus"?S.fichaId:S.cOpen,c=S.clients.find(x=>x.id===id);if(!c)return;
    const o=document.createElement("option");o.value="inadimplente";o.textContent="Inadimplente (vai para Em pausa)";
    const p=sel.querySelector('option[value="pausado"]');p?p.after(o):sel.appendChild(o);if(inad(c))sel.value="inadimplente"})}
new MutationObserver(()=>{const m=$("#main");if(m)inadOpcoes(m)}).observe(document.getElementById("main"),{childList:true,subtree:true});
const inadLinhaOrig=clLinha;
clLinha=function(c,pend){const h=inadLinhaOrig(c,pend);return inad(c)&&coord()?h.replace(`<span class="pill pausado">${STATUS.pausado}</span>`,`<span class="pill pausado inad" title="Em pausa por inadimplência">Inadimplente</span>`):h};

/* ---------- resumo da pessoa: clica no nome na Carga da equipe ---------- */
function eqPessoaModal(pid){
  const k=cuoCfg(),pc=INI.pc||{},id=+pid,nome=cuoNm(k,id);
  const vivos=S.clients.filter(c=>!c.interno&&live(c));
  const papeis=CUO_PAPEIS.filter(([p])=>(k.papeis[p]||[]).map(Number).includes(id));
  const blocos=papeis.map(([p,rot])=>{const cs=vivos.filter(c=>+pc[c.id]?.equipe?.[p]===id).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
    return{rot,cs}}).filter(b=>b.cs.length);
  const tot=new Set(blocos.flatMap(b=>b.cs.map(c=>c.id))).size;
  // quem é na Equipe: conta ligada na ficha > nome completo > primeiro nome só se for único dos dois lados (há dois Eduardos); em dúvida, ninguém
  const cols=typeof CT!=="undefined"&&CT.colabs||[],pri=x=>semAc(x).split(/\s+/)[0],um=l=>l.length===1?l[0]:null;
  const col=um(cols.filter(c=>(c.dados?.clickup_ids||[]).map(Number).includes(id)))||um(cols.filter(c=>semAc(c.nome)===semAc(nome)))
    ||(Object.keys(k.nomes||{}).filter(x=>pri(cuoNm(k,x))===pri(nome)).length===1?um(cols.filter(c=>pri(c.nome)===pri(nome)&&!Array.isArray(c.dados?.clickup_ids))):null);
  const w=modal(`<h2>${esc(nome)}</h2>
    <p class="sub" style="margin:-8px 0 14px">${papeis.map(([,r])=>r).join(" · ")||"Sem papel no ClickUp"}${col?` · ${esc(COL_ST[col.status]||col.status)}${col.admissao?` desde ${brDate(col.admissao)}`:""}`:""}</p>
    <div class="hx-kpis" style="margin-bottom:14px"><div class="hx-kpi"><b>${tot}</b><span>${tot===1?"cliente":"clientes"} ativos e em iniciação</span></div>
      ${blocos.map(b=>`<div class="hx-kpi"><b>${b.cs.length}</b><span>como ${esc(b.rot.toLowerCase())}</span></div>`).join("")}</div>
    ${blocos.map(b=>`<h3 style="margin:12px 0 6px">${esc(b.rot)}</h3><div class="eq-pcs">${b.cs.map(c=>`<button class="eq-pc" data-c="${c.id}"><i style="background:${MP_COR[stOf(c)]}"></i>${esc(c.name)}<small>${esc(STATUS[stOf(c)])}</small></button>`).join("")}</div>`).join("")||`<p class="hint">Nenhum cliente ativo com essa pessoa.</p>`}
    <div class="foot">${col&&can("contratos")?`<button class="btn ghost" id="eqpFicha">Abrir na Equipe</button>`:""}<span class="spacer"></span><button class="btn ghost" id="eqpOk">Fechar</button></div>`);
  $("#eqpOk",w).onclick=()=>w.remove();
  const f=$("#eqpFicha",w);if(f)f.onclick=()=>{w.remove();S.view="colab";renderTop();abrirColab(col.id)};
  w.querySelectorAll(".eq-pc").forEach(b=>b.onclick=()=>{w.remove();window.scrollTo(0,0);if(canClients())openFicha(b.dataset.c);else if(can("planejamentos"))openClient(b.dataset.c)});
}
document.addEventListener("click",e=>{const b=e.target.closest?.(".hx-carga [data-pid]");if(b)eqPessoaModal(b.dataset.pid)});
document.addEventListener("keydown",e=>{if(e.key!=="Enter")return;const b=e.target.closest?.(".hx-carga [data-pid]");if(b)eqPessoaModal(b.dataset.pid)});
