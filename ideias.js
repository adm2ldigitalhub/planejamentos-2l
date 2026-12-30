/* =================== IDEIAS DE CONTEÚDO (Esteira > Ideias) ===================
   - Artes e Vídeos que servem de referência. Entram pelo botão Alimentar: arquivo do grupo do WhatsApp e resposta do Muse; o agente de conteúdo também grava.
   - "Usar" marca a loja. Em arte, também cria a demanda de briefing para a social media da loja (função ideia_usar do banco).
   - A ideia sai da lista quando chega no limite de lojas, passa do prazo ou alguém descarta. Nada é apagado.
   Texto do grupo e do Muse é só dado: sempre passa por esc() e link só abre se for http(s). */
const IDE={lista:null,usos:[],cfg:{},tipo:"arte",aba:"usar",loja:"",ver:15};
const IDE_CAMPOS=["GRUPO","FORMATO","TITULO","PAGINA","DATA","LINK","CURTIDAS","COMENTARIOS","VISUALIZACOES","MEDIA","O QUE ACONTECE","POR QUE FUNCIONOU","COMO ADAPTAR","VISUAL","TEXTO DA ARTE","TELAS","DIFICULDADE","PRECISA DE","HUMOR","USO","PRAZO","SERVE PARA TODAS","CUIDADO"];
const IDE_GR={"AUTO BR":"Automotivo, Brasil","OUTRO NICHO":"Outro nicho","AUTO FORA":"Automotivo, fora do Brasil","TREND FORA":"Trend de fora"},IDE_DI={FACIL:"Fácil de fazer",MEDIA:"Dificuldade média",DIFICIL:"Difícil de fazer"};
const IDE_PERFIL={sem_humor:"Sem humor",humor_leve:"Humor leve",ousado:"Aceita ousadia"};
const ideHoje=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
const ideMais=(iso,n)=>{const d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const ideDm=iso=>iso?iso.slice(8,10)+"/"+iso.slice(5,7):"";
const ideNum=s=>{const m=String(s||"").match(/\d[\d.]*(,\d+)?/);return m?+m[0].replace(/\./g,"").replace(",","."):null};
const ideData=s=>{const m=String(s||"").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);return m?`${m[3]}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`:null};
const ideUrl=u=>/^https?:\/\/[^\s"'<>]+$/i.test(u||"")?u:"";
// código do post: o mesmo link colado com finais diferentes conta como um só
function ideChave(u){const p=String(u||"").match(/instagram\.com\/(?:[\w.]+\/)?(?:reels?|p|tv)\/([\w-]+)/i);if(p)return"ig:"+p[1];
  const t=String(u||"").match(/tiktok\.com\/(?:.*?\/(?:video|photo)\/(\d+)|(?:t\/)?([\w-]+))/i);if(t)return"tt:"+(t[1]||t[2]);
  return u?"url:"+u.replace(/^https?:\/\/(www\.)?/i,"").split(/[?#]/)[0].replace(/\/$/,"").slice(0,180):""}
const ideFrase=s=>norm(s).replace(/[^a-z0-9]+/g," ").trim();

/* ---------- resposta do Muse ---------- */
function ideLerMuse(t){
  const lim=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[*_#]/g,"").trim();
  return String(t||"").split(/^[\s*#]*={2,}\s*IDEIA\s*\d+\s*={2,}[\s*]*$/im).slice(1).map(b=>{const o={};let k="";
    for(const l of b.split(/^[\s*#]*={2,}\s*FIM/im)[0].split(/\r?\n/)){const i=l.indexOf(":"),c=i>0?lim(l.slice(0,i)):"";
      if(IDE_CAMPOS.includes(c)){k=c;o[k]=l.slice(i+1).replace(/^[\s*]+|[\s*]+$/g,"")}else if(k&&l.trim())o[k]+=" "+l.trim()}
    if(!o.TITULO)return null;
    const link=ideUrl((String(o.LINK||"").match(/https?:\/\/[^\s)\]]+/)||[])[0]),md=ideNum(o.MEDIA),vz=/visualiza/i.test(o.MEDIA||"")?o.VISUALIZACOES:o.CURTIDAS;
    if(md&&ideNum(vz))o.vezes=Math.round(ideNum(vz)/md*10)/10;
    const pz=o.PRAZO||"",h=ideHoje(),vale=/^trend/i.test(pz)?ideMais(h,7):/^data/i.test(pz)&&ideData(pz)||ideMais(h,60);
    delete o.LINK;
    return{tipo:/video/i.test(lim(o.FORMATO||""))?"video":"arte",origem:"muse",titulo:o.TITULO.slice(0,200),link:link||null,chave:ideChave(link)||"sem:"+ideFrase(o.PAGINA+" "+o.TITULO).slice(0,180),dados:o,sugeridos:[],vale_ate:vale}}).filter(Boolean)}

/* ---------- arquivo exportado do grupo ---------- */
// acha a loja no texto: nome inteiro, nome sem "veículos/multimarcas" ou só a parte que identifica. Nome que serve para duas lojas fica sem loja.
const IDE_GEN=new Set("veiculos automoveis multimarcas motors automotive auto mecanica oficina barbearia londrina digital hub cervejaria comercio imoveis turismo express moda feminina semijoias lubrificantes protecao veicular rastreamento engenharia consorcios premium car".split(" "));
const IDE_COMUM=new Set("venda bem|venda|black|bless|web|one|via|start|reserva|casa|amo pet|loja".split("|"));
function ideNomes(){const mapa=new Map(),poe=(f,id)=>{if(!f||f.length<2||IDE_COMUM.has(f))return;if(!mapa.has(f))mapa.set(f,new Set());mapa.get(f).add(id)};
  for(const c of S.clients.filter(c=>c.interno||["ativo","onboarding"].includes(c.status||"ativo"))){const f=ideFrase(c.name),w=f.split(" ");poe(f,c.id);
    let s=[...w];while(s.length>1&&IDE_GEN.has(s[s.length-1]))s.pop();if(s.join(" ")!==f)poe(s.join(" "),c.id);
    const n=w.filter(x=>!IDE_GEN.has(x));if(n.length)poe(n.join(" "),c.id);if(w.length>2&&w[0].length>4)poe(w[0],c.id)}
  return[...mapa].sort((a,b)=>b[0].length-a[0].length)}
function ideLojas(txt,nomes){let t=" "+ideFrase(txt).replace(/\bpizzaria\b/g,"pizza")+" ";const o=new Set();
  for(const[f,ids]of nomes)if(t.includes(" "+f+" ")){t=t.split(" "+f+" ").join("  ");if(ids.size===1)o.add([...ids][0])}return[...o]}
function ideLerGrupo(txt,desde){
  const t=String(txt).replace(/[\u200e\u200f\u202a-\u202e]/g,"").replace(/[\u202f\u00a0]/g," ").replace(/\r/g,"");
  const p=t.split(/^\[?(\d{1,2}\/\d{1,2}\/\d{2,4}),? (\d{1,2}:\d{2})(?::\d{2})?\]?(?: -)? ([^:\n]{1,60}): /m),M=[];
  for(let i=1;i+3<p.length;i+=4){const[d,m,a]=p[i].split("/");M.push({dia:`${a.length===2?"20"+a:a}-${m.padStart(2,"0")}-${d.padStart(2,"0")}`,min:+p[i+1].split(":")[0]*60+ +p[i+1].split(":")[1],quem:p[i+2].trim(),txt:p[i+3].trim()})}
  if(!M.length)return null;
  const fim=M[M.length-1].dia,ini=desde||ideMais(fim,-30),nomes=ideNomes(),out=new Map(),RE=/https?:\/\/[^\s<>"']+/g;
  const limpa=s=>s.replace(/@\u2068[^\u2069]*\u2069/g," ").replace(/<[^>]*(edited|editada)[^>]*>/gi," ").replace(/\+?\d[\d\s().-]{8,}\d/g," ").replace(/[*_~]/g,"").replace(/\bk{3,}\b|\b(ka){3,}k*\b/gi," ").replace(/^[\s:,.-]+|[\s:,-]+$/g,"").replace(/\s+/g," ").trim();
  M.forEach((m,i)=>{const ls=(m.txt.match(RE)||[]).filter(u=>/instagram\.com|tiktok\.com|youtu\.?be|facebook\.com|threads\.com/i.test(u));if(!ls.length)return;
    let nota=m.txt.replace(RE," ");
    // o que a mesma pessoa escreveu logo depois, antes de mandar outro link
    for(let j=i+1;j<M.length&&M[j].dia===m.dia&&M[j].min-m.min<=3;j++){if(M[j].quem!==m.quem)continue;if(/https?:\/\//.test(M[j].txt))break;if(!/omitted|omitid|ocult|deleted|apag(ou|ada)/i.test(M[j].txt))nota+=" "+M[j].txt}
    nota=limpa(nota).slice(0,300);const lojas=ideLojas(nota,nomes);
    for(const u of ls){const link=ideUrl(u),k=ideChave(link);if(!k)continue;const a=out.get(k);
      if(a){a.dados.pessoas=[...new Set([...a.dados.pessoas,m.quem])];a.sugeridos=[...new Set([...a.sugeridos,...lojas])];if(!a.dados.nota)a.dados.nota=nota;a.dia=m.dia;continue}
      out.set(k,{tipo:/\barte\b/i.test(nota)||/\/p\/|\/photo\//.test(link)&&!/v[ií]deo/i.test(nota)?"arte":"video",origem:"grupo",titulo:"",link,chave:k,dia:m.dia,sugeridos:lojas,dados:{pessoas:[m.quem],nota}})}});
  const l=[...out.values()].filter(x=>x.dia>=ini).map(({dia,...x})=>({...x,titulo:(x.dados.nota||(x.tipo==="arte"?"Arte":"Vídeo")+" sem comentário").slice(0,120),dados:{...x.dados,pessoas:x.dados.pessoas.map(q=>/\d{6}/.test(q)?"Alguém do grupo":q.split(" ")[0]),dia},vale_ate:ideMais(dia,90)}));
  return{lista:l,ini,fim}}

/* ---------- dados ---------- */
async function ideCarregar(){
  if(store.demo){if(!IDE.lista)ideDemo();return}
  const tudo=async t=>{let o=[];for(let i=0;;i+=1000){const{data,error}=await store.sb.from(t).select("*").order("id").range(i,i+999);if(error)throw error;o=o.concat(data);if(data.length<1000)return o}};
  const[l,u,c]=await Promise.all([tudo("ideias"),tudo("ideias_uso"),store.sb.from("ideias_config").select("*").eq("id",1).maybeSingle()]);
  IDE.lista=l;IDE.usos=u.filter(x=>!x.desfeito_em);IDE.cfg=c.data||{}}
function ideDemo(){const c=S.clients;IDE.cfg={pedido_artes:"Pedido de exemplo\n\nCOMO RESPONDER\n…",pedido_videos:"Pedido de exemplo\n\nCOMO RESPONDER\n…"};
  const x=(id,tipo,titulo,dados,o={})=>({id,tipo,origem:"muse",titulo,link:"https://www.instagram.com/p/exemplo"+id+"/",chave:"ig:exemplo"+id,dados,sugeridos:[],limite:2,vale_ate:ideMais(ideHoje(),30),descartada_em:null,criado_em:new Date().toISOString(),...o});
  IDE.lista=[x("1","arte","Quatro opções com preço na foto",{GRUPO:"OUTRO NICHO",PAGINA:"@lojaexemplo",DATA:"06/11/2026",vezes:4.7,"O QUE ACONTECE":"Quatro produtos lado a lado, cada um com o preço.","COMO ADAPTAR":"Quatro veículos com ano e preço.",VISUAL:"Fotos no centro e título grande no topo.","TEXTO DA ARTE":"Quatro veículos, quatro preços",TELAS:"uma","PRECISA DE":"Fotos limpas e preços",DIFICULDADE:"FACIL",USO:"OS DOIS",HUMOR:"SEM",CUIDADO:"nenhum"}),
    x("2","video","Vídeo sem comentário",{pessoas:["Bruna","Lucas"],nota:"",dia:ideMais(ideHoje(),-3)},{origem:"grupo",sugeridos:c[1]?[c[1].id]:[]}),x("3","arte","Tabela com desconto",{GRUPO:"AUTO BR",PAGINA:"@exemplo","O QUE ACONTECE":"Tabela de datas."},{vale_ate:ideMais(ideHoje(),-1)})];IDE.usos=[]}
const ideUsosDe=o=>IDE.usos.filter(u=>u.ideia_id===o.id);
const ideFora=o=>o.descartada_em?"Descartada":ideUsosDe(o).length>=o.limite?"Já usada em "+ideUsosDe(o).length+(ideUsosDe(o).length>1?" lojas":" loja"):o.vale_ate&&o.vale_ate<ideHoje()?"Passou do prazo":"";
// rodízio: primeiro as lojas pedidas no grupo, depois quem está há mais tempo sem receber ideia deste tipo
function ideRodizio(o){const us=new Set(ideUsosDe(o).map(u=>u.client_id)),k=o.tipo==="arte"?"arts":"videos",mesmo=new Set(IDE.lista.filter(x=>x.tipo===o.tipo).map(x=>x.id)),ult={},hu=norm(o.dados.HUMOR||"");
  for(const u of IDE.usos)if(mesmo.has(u.ideia_id)&&(ult[u.client_id]||"")<u.usado_em)ult[u.client_id]=u.usado_em;
  const ok=S.clients.filter(c=>["ativo","onboarding"].includes(c.status||"ativo")&&!us.has(c.id)),sug=ok.filter(c=>o.sugeridos.includes(c.id));
  const resto=ok.filter(c=>!sug.includes(c)&&!c.interno&&(+c[k]>0||c[k+"_unl"])&&!(c.perfil_conteudo==="sem_humor"&&/leve|ousado/.test(hu))&&!(c.perfil_conteudo==="humor_leve"&&/ousado/.test(hu)))
    .sort((a,b)=>(a.segmento==="veiculos"?0:1)-(b.segmento==="veiculos"?0:1)||(ult[a.id]||"").localeCompare(ult[b.id]||"")||a.name.localeCompare(b.name,"pt-BR"));
  return{sug,resto,int:ok.filter(c=>c.interno&&!sug.includes(c))}}

/* ---------- tela ---------- */
function ideEstilo(){if(document.getElementById("ideCss"))return;const s=document.createElement("style");s.id="ideCss";s.textContent=`
.ide-top{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:14px}.ide-top h1{margin:0;flex:1}
.ide-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px}.ide-bar select.in{width:auto;max-width:240px;margin-left:auto}
.ide{display:grid;grid-template-columns:120px minmax(0,1fr);gap:4px 24px;padding:26px 0;border-top:1px solid var(--line)}
.ide-n b{display:block;font-size:26px;line-height:1.1;letter-spacing:-.02em}.ide-n span{display:block;color:var(--muted);font-size:12.5px;margin-top:4px}
.ide-o,.ide-m{color:var(--muted);font-size:13px;margin:0 0 4px}.ide h2{font-size:19px;line-height:1.3;margin:0 0 8px;text-wrap:balance;overflow-wrap:anywhere}
.ide p{max-width:62ch}.ide p.t{margin:0 0 8px;overflow-wrap:anywhere}.ide a{color:var(--accent);font-weight:600}
.ide details{margin:0 0 8px}.ide summary{cursor:pointer;font-weight:600;padding:6px 0}.ide .cui{background:var(--surface2);border-radius:var(--r-sm,10px);padding:8px 12px}
.ide-u{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}.ide-u select.in{width:auto;flex:0 1 280px;min-width:0}.ide-l{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 0}
.ide-l button{border:0;background:none;color:var(--muted);padding:4px 6px;font-size:12.5px;text-decoration:underline}.ide-l>span{display:inline-flex;align-items:center;background:var(--surface2);border-radius:999px;padding:3px 6px 3px 12px;font-size:12.5px}
.ide-u .lk{border:0;background:none;color:var(--muted);padding:10px 6px;font-size:13px}
.ide-f h3{margin:18px 0 6px}.ide-f .ln{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.ide-r{font-size:13px;margin:6px 0 0;color:var(--muted)}.ide-r.ok{color:var(--text);font-weight:600}
@media(max-width:640px){.ide{grid-template-columns:minmax(0,1fr)}.ide-n:empty{display:none}.ide-n:not(:empty){display:flex;gap:8px;align-items:baseline}.ide-bar select.in{margin-left:0;max-width:none;width:100%}.ide-u select.in{flex:1 1 100%}.ide-u .btn{flex:1}}`;document.head.appendChild(s)}
function ideCard(o){
  const d=o.dados,us=ideUsosDe(o),fora=ideFora(o),g=o.origem==="grupo",url=ideUrl(o.link),pg=(String(d.PAGINA||"").match(/@([\w.]+)/)||[])[1],nome=id=>S.clients.find(c=>c.id===id)?.name||"Loja";
  const lk=url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${/tiktok/.test(url)?"Ver no TikTok":/instagram/.test(url)?"Ver no Instagram":"Ver o post"}</a>`:pg?`<a href="https://www.instagram.com/${esc(pg)}/" target="_blank" rel="noopener noreferrer">Post não localizado: ver a página</a>`:"";
  const n=d.pessoas?.length||0,num=g?`<b>${n}</b><span>${n>1?"pessoas mandaram":"pessoa mandou"}</span>`:d.vezes?`<b>${(+d.vezes).toLocaleString("pt-BR",{maximumFractionDigits:d.vezes<100?1:0})}×</b><span>a média da página</span>`:"";
  const L=(t,v)=>v?`<p class="t"><b>${t}:</b> ${esc(v)}</p>`:"",brief=o.tipo==="arte"&&(d.VISUAL||d["TEXTO DA ARTE"]);
  const orig=g?`Grupo do WhatsApp · ${esc((d.pessoas||[]).join(", "))}, ${ideDm(d.dia)}${d.PAGINA?" · "+esc(d.PAGINA):""}`:`${o.origem==="agente"?"Agente de conteúdo":IDE_GR[d.GRUPO]||"Pesquisa"}${d.PAGINA?" · "+esc(d.PAGINA):""}${ideData(d.DATA)?", "+ideDm(ideData(d.DATA)):""}`;
  const mt=[g&&d.CURTIDAS&&esc(d.CURTIDAS)+" curtidas",IDE_DI[ideFrase(d.DIFICULDADE).toUpperCase()],o.vale_ate&&!fora&&"usar até "+ideDm(o.vale_ate),norm(d["SERVE PARA TODAS"])==="sim"&&"serve para todas as lojas"].filter(Boolean).join(" · ");
  let us_="";
  if(!fora){const r=ideRodizio(o),op=c=>`<option value="${c.id}"${IDE.loja===c.id?" selected":""}>${esc(c.name)}</option>`,gr=(t,l)=>l.length?`<optgroup label="${t}">${l.map(op).join("")}</optgroup>`:"";
    us_=`<div class="ide-u"><select class="in" data-loja aria-label="Loja que vai usar">${gr("Pedida no grupo ou sugerida",r.sug)}${gr("Próximas do rodízio",r.resto)}${gr("Agência",r.int)}</select><button class="btn primary" data-a="usar">Usar nesta loja</button>
      <select class="in" data-lim aria-label="Limite de lojas" style="flex:0 0 auto">${[...new Set([1,2,5,10,99,o.limite])].sort((a,b)=>a-b).map(x=>`<option value="${x}"${x===o.limite?" selected":""}>${x===99?"Sem limite":`Até ${x} loja${x>1?"s":""}`}</option>`).join("")}</select>
      ${g?`<button class="lk" data-a="tipo">${o.tipo==="arte"?"É vídeo":"É arte"}</button>`:""}<button class="lk" data-a="fora">Descartar</button></div>`}
  else us_=`<p class="ide-m"><b>${fora}</b>${o.descartada_em?` <button class="lk" data-a="volta" style="border:0;background:none;text-decoration:underline">Voltar para a lista</button>`:""}</p>`;
  return`<article class="ide" data-id="${o.id}"><div class="ide-n">${num}</div><div><p class="ide-o">${orig}</p><h2>${esc(o.titulo)}</h2>
    <p class="t">${esc(d["O QUE ACONTECE"]||(g&&d.nota!==o.titulo?d.nota:"")||"")} ${lk}</p>${L("Por que funcionou",d["POR QUE FUNCIONOU"])}${L("Como adaptar",d["COMO ADAPTAR"])}
    ${brief?`<details><summary>Briefing para o designer</summary>${L("Título",d["TEXTO DA ARTE"])}${L("Visual",d.VISUAL)}${/^uma/i.test(d.TELAS||"uma")?"":L("Telas",d.TELAS)}${L("Precisa de",d["PRECISA DE"])}</details>`:L("Precisa de",d["PRECISA DE"])}
    ${d.CUIDADO&&!/^nenhum/i.test(d.CUIDADO)?`<p class="t cui"><b>Cuidado:</b> ${esc(d.CUIDADO)}</p>`:""}${mt?`<p class="ide-m">${mt}</p>`:""}
    ${us.length?`<div class="ide-l">${us.map(u=>`<span>Usada em ${esc(nome(u.client_id))} · ${ideDm(new Date(u.usado_em).toLocaleDateString("en-CA"))}<button data-des="${u.id}">desfazer</button></span>`).join("")}</div>`:""}${us_}</div></article>`}
function idePinta(){
  if(S.view!=="ideias")return;const b=$("#ideL");if(!b)return;
  const T=IDE.lista.filter(o=>o.tipo===IDE.tipo),usou=o=>IDE.usos.some(u=>u.ideia_id===o.id&&u.client_id===IDE.loja);
  // com uma loja escolhida: só o que ela ainda não usou e que não foi pedido para outra
  const vis=T.filter(o=>IDE.aba==="usar"?!ideFora(o)&&(!IDE.loja||!usou(o)&&(!o.sugeridos.length||o.sugeridos.includes(IDE.loja))):!!ideFora(o)&&(!IDE.loja||usou(o)))
    .sort((a,b)=>(IDE.loja?(b.sugeridos.includes(IDE.loja)?1:0)-(a.sugeridos.includes(IDE.loja)?1:0):0)||b.criado_em.slice(0,10).localeCompare(a.criado_em.slice(0,10))||(a.origem==="grupo"?1:0)-(b.origem==="grupo"?1:0)||(b.dados.dia||"").localeCompare(a.dados.dia||"")||(b.dados.vezes||0)-(a.dados.vezes||0));
  $("#ideT").innerHTML=[["arte","Artes"],["video","Vídeos"]].map(([k,t])=>`<button data-t="${k}" aria-pressed="${IDE.tipo===k}">${t}</button>`).join("");
  $("#ideA").innerHTML=[["usar","Para usar"],["arq","Arquivo"]].map(([k,t])=>`<button data-ab="${k}" aria-pressed="${IDE.aba===k}">${t}</button>`).join("");
  b.innerHTML=vis.slice(0,IDE.ver).map(ideCard).join("")+(vis.length>IDE.ver?`<button class="btn" id="ideMais">Ver mais ${Math.min(15,vis.length-IDE.ver)}</button>`:"")||`<div class="empty">${IDE.aba==="usar"?"Nenhuma ideia para usar aqui.":"Nada no arquivo."}</div>`;
  const m=$("#ideMais");if(m)m.onclick=()=>{IDE.ver+=15;idePinta()}}
async function renderIdeias(){
  flushTimers();S.view="ideias";S.fichaId=null;renderTop();$("#layer").innerHTML="";ideEstilo();const m=$("#main");m.innerHTML=`<div class="loading">Carregando…</div>`;
  try{await ideCarregar()}catch(e){console.error(e);if(S.view==="ideias")m.innerHTML=`<div class="empty"><strong>Não foi possível carregar as ideias</strong>${esc(e.message||"")}</div>`;return}
  if(S.view!=="ideias")return;
  const cs=S.clients.filter(c=>["ativo","onboarding"].includes(c.status||"ativo")).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
  m.innerHTML=`<div class="ide-top"><h1>Ideias ${ajuda("Referências para arte e vídeo. Usar numa loja marca a ideia e, se for arte, cria a demanda do briefing. A ideia vai para o Arquivo quando chega no limite de lojas ou passa do prazo.")}</h1><button class="btn primary" id="ideAl">Alimentar</button></div>
    <div class="ide-bar"><div class="seg" id="ideT"></div><div class="seg" id="ideA"></div><select class="in" id="ideC" aria-label="Loja"><option value="">Todas as lojas</option>${cs.map(c=>`<option value="${c.id}"${IDE.loja===c.id?" selected":""}>${esc(c.name)}</option>`).join("")}</select></div><div id="ideP"></div><div id="ideL"></div>`;
  $("#ideAl").onclick=ideAlimentar;$("#ideT").onclick=e=>{const b=e.target.closest("[data-t]");if(b){IDE.tipo=b.dataset.t;IDE.ver=15;idePinta()}};
  $("#ideA").onclick=e=>{const b=e.target.closest("[data-ab]");if(b){IDE.aba=b.dataset.ab;IDE.ver=15;idePinta()}};$("#ideC").onchange=e=>{IDE.loja=e.target.value;IDE.ver=15;idePinta();panResumo(IDE.loja,$("#ideP"))};
  $("#ideL").onclick=ideClique;$("#ideL").onchange=async e=>{const s=e.target.closest("[data-lim]");if(s)await ideMuda(s.closest(".ide").dataset.id,{limite:+s.value})};
  idePinta();panResumo(IDE.loja,$("#ideP"))}
async function ideMuda(id,p,msg){const o=IDE.lista.find(x=>x.id===id);
  try{if(!store.demo){const{data,error}=await store.sb.from("ideias").update(p).eq("id",id).select("id").maybeSingle();if(error)throw error;if(!data)throw new Error("sem permissão")}Object.assign(o,p);if(msg)toast(msg)}
  catch(e){console.error(e);toast("Não salvou. Tente de novo.")}idePinta()}
async function ideClique(e){
  const des=e.target.closest("[data-des]"),b=des||e.target.closest("[data-a]");if(!b||b.disabled)return;const art=b.closest(".ide"),o=IDE.lista.find(x=>x.id===art.dataset.id);
  if(!des&&b.dataset.a==="tipo")return ideMuda(o.id,{tipo:o.tipo==="arte"?"video":"arte"},o.tipo==="arte"?"Foi para Vídeos.":"Foi para Artes.");
  if(!des&&b.dataset.a==="fora")return ideMuda(o.id,{descartada_em:new Date().toISOString(),descartada_por:glEmail()},"Descartada. Fica no Arquivo.");
  if(!des&&b.dataset.a==="volta")return ideMuda(o.id,{descartada_em:null,descartada_por:null});
  b.disabled=true;
  try{
    if(des){if(!store.demo){const{error}=await store.sb.rpc("ideia_desfazer",{p_uso:des.dataset.des});if(error)throw error}IDE.usos=IDE.usos.filter(u=>u.id!==des.dataset.des);toast("Uso desfeito.")}
    else{const s=art.querySelector("[data-loja]"),cid=s.value;if(!cid){toast("Escolha a loja.");b.disabled=false;return}
      let r={uso:rid("u"),resp:"a social media"};if(!store.demo){const{data,error}=await store.sb.rpc("ideia_usar",{p_ideia:o.id,p_client:cid});if(error)throw error;r=data}
      IDE.usos.push({id:r.uso,ideia_id:o.id,client_id:cid,usado_em:new Date().toISOString()});toast(o.tipo==="arte"?`Usada. O briefing foi para ${(r.resp||"o Criativo").split(" ").slice(0,r.resp==="a social media"?3:1).join(" ")}, em Demandas.`:"Marcada como usada nesta loja.")}
  }catch(x){console.error(x);toast(x.message||"Não salvou. Tente de novo.")}
  idePinta()}

/* ---------- alimentar ---------- */
// o pedido do Muse se atualiza sozinho: o texto fixo, o foco da semana e o que já temos, para ele não repetir
function idePedido(tipo){const base=IDE.cfg[tipo==="arte"?"pedido_artes":"pedido_videos"]||"",M=IDE.lista.filter(o=>o.tipo===tipo&&o.origem!=="grupo").sort((a,b)=>b.criado_em.localeCompare(a.criado_em));
  const li=l=>l.map(o=>`- ${o.titulo}${o.dados.PAGINA?" ("+String(o.dados.PAGINA).split(" ")[0]+")":""}`).join("\n"),us=M.filter(o=>ideUsosDe(o).length).slice(0,8),ds=M.filter(o=>o.descartada_em).slice(0,8);
  const ex=[IDE.cfg.foco&&"FOCO DESTA SEMANA\n"+IDE.cfg.foco,M.length&&"JÁ TEMOS, NÃO REPITA\n"+li(M.slice(0,40)),us.length&&"GOSTAMOS E USAMOS (traga coisas nesse caminho, sem repetir)\n"+li(us),ds.length&&"NÃO SERVIU (evite parecido)\n"+li(ds)].filter(Boolean).join("\n\n");
  const i=base.indexOf("COMO RESPONDER");return!ex?base:i<0?base+"\n\n"+ex:base.slice(0,i)+ex+"\n\n"+base.slice(i)}
async function ideAlimentar(){
  const ult=IDE.lista.filter(o=>o.origem==="grupo").map(o=>o.dados.dia||"").sort().pop(),achou={g:[],a:[],v:[]},tem=new Set(IDE.lista.map(o=>o.chave));
  const w=modal(`<div class="ide-f"><h2>Alimentar as ideias</h2>
    <h3>1. Grupo do WhatsApp</h3><p class="hint">No grupo: Exportar conversa, sem mídia. Suba o arquivo aqui.</p><input type="file" id="ifG" accept=".zip,.txt" aria-label="Arquivo do grupo"><p class="ide-r" id="irG">${ult?"Último link que temos: "+ideDm(ult):""}</p>
    ${[["a","arte","2. Artes no Muse"],["v","video","3. Vídeos no Muse"]].map(([k,t,h])=>`<h3>${h}</h3><div class="ln"><button class="btn" data-cp="${t}">Copiar o pedido</button></div><textarea class="in" id="if${k}" rows="3" style="margin-top:8px" placeholder="Cole aqui a resposta" aria-label="${h}: resposta"></textarea><p class="ide-r" id="ir${k}"></p>`).join("")}
    <div class="foot"><button class="btn ghost" id="ifX">Fechar</button><button class="btn primary" id="ifOk" disabled>Guardar</button></div></div>`);
  const q=i=>w.querySelector("#"+i),novas=()=>{const v=new Set(tem);return[...achou.a,...achou.v,...achou.g].filter(o=>!v.has(o.chave)&&v.add(o.chave))};
  const conta=()=>{const n=novas().length;q("ifOk").disabled=!n;q("ifOk").textContent=n?`Guardar ${n} nova${n>1?"s":""}`:"Guardar"};
  const diz=(k,l,x="")=>{const n=l.filter(o=>!tem.has(o.chave)).length,p=q("ir"+k);p.className="ide-r ok";p.textContent=`${l.length} lida${l.length===1?"":"s"}, ${n} nova${n===1?"":"s"}.${x}`};
  const sai=()=>{if(novas().length&&!confirm("Sair sem guardar o que foi lido?"))return;w.remove()};q("ifX").onclick=sai;w.onclick=e=>{if(e.target===w)sai()};
  w.querySelectorAll("[data-cp]").forEach(b=>b.onclick=async()=>toast(await copyText(idePedido(b.dataset.cp))?"Pedido copiado. Cole no Muse.":"Não consegui copiar."));
  q("ifG").onchange=async e=>{const f=e.target.files[0],p=q("irG");achou.g=[];if(!f){conta();return}p.className="ide-r";p.textContent="Lendo…";
    try{if(f.size>8e7)throw new Error("Arquivo muito grande. Exporte sem mídia.");let t;
      if(/\.zip$/i.test(f.name)){const z=await JSZip.loadAsync(f),x=Object.values(z.files).filter(y=>!y.dir&&/\.txt$/i.test(y.name))[0];if(!x)throw new Error("Não achei a conversa neste arquivo.");t=await x.async("string")}else t=await f.text();
      const r=ideLerGrupo(t,ult?ideMais(ult,-1):"");if(!r)throw new Error("Não consegui ler as mensagens. É a conversa exportada do WhatsApp?");
      achou.g=r.lista;const l=r.lista.filter(o=>o.sugeridos.length).length;diz("G",r.lista,` De ${ideDm(r.ini)} a ${ideDm(r.fim)}, ${l} com loja.`)}catch(x){console.error(x);p.textContent=x.message||"Não consegui ler o arquivo."}conta()};
  for(const[k,t]of[["a","arte"],["v","video"]])q("if"+k).oninput=()=>{const l=ideLerMuse(q("if"+k).value);achou[k]=l;
    if(l.length){const s=l.filter(o=>!o.link).length;diz(k,l,s?` ${s} sem link: peça de novo ao Muse.`:"")}else{q("ir"+k).className="ide-r";q("ir"+k).textContent=q("if"+k).value.trim()?"Não achei nenhuma ideia. Cole a resposta inteira do Muse.":""}conta()};
  q("ifOk").onclick=async()=>{const l=novas(),b=q("ifOk");b.disabled=true;b.textContent="Guardando…";
    try{if(store.demo)l.forEach(o=>IDE.lista.push({id:rid("i"),limite:2,descartada_em:null,criado_em:new Date().toISOString(),...o}));
      else{const eu=glEmail(),{error}=await store.sb.from("ideias").upsert(l.map(o=>({...o,criado_por:eu})),{onConflict:"chave",ignoreDuplicates:true});if(error)throw error;await ideCarregar()}
      w.remove();toast(`${l.length} ideia${l.length>1?"s":""} guardada${l.length>1?"s":""}.`);IDE.aba="usar";idePinta()}catch(x){console.error(x);toast("Não guardou. Tente de novo.");conta()}}}

/* ---------- entra na Esteira, logo depois de Postagens ---------- */
GL_GRUPOS.postagens.views.push("ideias");
{const it=GL_GRUPOS.postagens.itens;GL_GRUPOS.postagens.itens=()=>{const l=it(),i=l.findIndex(x=>x[0]==="postagens")+1;return l.length?[...l.slice(0,i),["ideias","Ideias",()=>renderIdeias()],...l.slice(i)]:l}}
