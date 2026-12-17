/* =================== ECOSSISTEMA (só administrador) ===================
   Mapa vivo da AURIA: a AURIA no centro, as áreas no primeiro anel, os agentes no segundo e as conexões de fora.
   As linhas mostram quem conversa com quem. A cor de cada ponto vem de dados reais quando existem:
   agentes do tráfego (última rodada), robôs da Meta e do Google (última leitura), WhatsApp (conexões com problema).
   O que ainda não manda sinal para a AURIA aparece como "sem sinal". Clicar num ponto abre o resumo e o botão "Abrir". */
const EC={d:null,sel:null,em:0};
const ECG={
  area:{n:"Áreas",c:"#4f97ff"},
  trafego:{n:"Agentes do tráfego",c:"#ff7a2e"},
  areaia:{n:"Agentes das áreas",c:"#2cc4cf"},
  interno:{n:"Agentes internos",c:"#a07cff"},
  conexao:{n:"Conexões",c:"#34c77b"}};
const ECST={ok:["Funcionando","#34c77b"],atencao:["Atenção","#f2a600"],erro:["Com erro","#e5484d"],off:["Desligado","#8a8a93"],nd:["Sem sinal","#5d6272"]};
const ecHa=iso=>{if(!iso)return"nunca";const m=Math.round((Date.now()-new Date(iso))/6e4);return m<1?"agora":m<60?`há ${m} min`:m<48*60?`há ${Math.round(m/60)} h`:`há ${Math.round(m/1440)} dias`};

function ecEstilo(){if($("#ec-style"))return;const st=document.createElement("style");st.id="ec-style";st.textContent=`
  .ec-top{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:0 0 16px}
  .ec-top h1 span{color:var(--accent)}
  .ec-leg{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:12.5px;color:var(--muted)}
  .ec-leg span{display:inline-flex;align-items:center;gap:6px}.ec-leg i{width:9px;height:9px;border-radius:50%;display:inline-block}
  .ec-wrap{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;align-items:start}
  .ec-mapa{position:relative;border-radius:var(--r-lg,24px);overflow:hidden;border:1px solid rgba(255,255,255,.08);box-shadow:var(--card-shadow);
    background:radial-gradient(60% 70% at 50% 48%,#1d2c63 0%,#121a3d 45%,#0a0f24 100%);aspect-ratio:10/7}
  .ec-mapa::before{content:"";position:absolute;inset:0;pointer-events:none;background:
    radial-gradient(30% 30% at 15% 20%,rgba(160,124,255,.18),transparent 70%),radial-gradient(28% 30% at 85% 80%,rgba(44,196,207,.14),transparent 70%)}
  .ec-mapa svg{position:absolute;inset:0;width:100%;height:100%;display:block}
  .ec-orb{fill:none;stroke:rgba(255,255,255,.16);stroke-width:1;stroke-dasharray:2 7}
  .ec-l{fill:none;stroke:rgba(255,255,255,.13);stroke-width:1.2;transition:stroke .2s,stroke-width .2s,opacity .2s}
  .ec-mapa.foco .ec-l{opacity:.25}.ec-mapa.foco .ec-l.on{opacity:1;stroke:rgba(140,200,255,.85);stroke-width:1.8}
  .ec-n{cursor:pointer}
  .ec-n .gl{opacity:.55;transition:opacity .2s,transform .25s var(--ease);transform-box:fill-box;transform-origin:center}
  .ec-n:hover .gl,.ec-n.sel .gl{opacity:1;transform:scale(1.25)}
  .ec-n .bola{stroke-width:1.6}
  .ec-n text{font:500 11.5px Poppins,system-ui,sans-serif;fill:rgba(235,240,255,.86);text-anchor:middle;pointer-events:none}
  .ec-n.sel text,.ec-n:hover text{fill:#fff;font-weight:600}
  .ec-mapa.foco .ec-n:not(.viz){opacity:.35}
  .ec-n .luz{stroke:#0a0f24;stroke-width:2}
  .ec-n .luz.ok{animation:ecPulso 2.6s ease-in-out infinite}
  .ec-c text{font:700 13px Poppins,system-ui,sans-serif;fill:#cfe0ff;letter-spacing:.32em;text-anchor:middle}
  .ec-dica{position:absolute;left:0;right:0;bottom:10px;text-align:center;font-size:12px;color:rgba(220,228,255,.6);pointer-events:none}
  @keyframes ecPulso{0%,100%{opacity:1}50%{opacity:.45}}
  .ec-lado{background:var(--surface);border:1px solid var(--line);border-radius:var(--r,18px);box-shadow:var(--card-shadow);padding:18px;display:grid;gap:12px;position:sticky;top:84px}
  .ec-lado h3{margin:0;font-size:18px;display:flex;align-items:center;gap:10px}
  .ec-lado h3 i{width:12px;height:12px;border-radius:50%;flex:none}
  .ec-grupo{font-size:11.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase}
  .ec-st{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;border-radius:999px;padding:3px 10px;background:color-mix(in srgb,var(--c) 16%,transparent);color:var(--c);width:max-content}
  .ec-st::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--c)}
  .ec-lado p{margin:0;font-size:13.5px;line-height:1.5;color:var(--muted)}
  .ec-lado ul{margin:0;padding:0;list-style:none;display:grid;gap:5px;font-size:13px}
  .ec-lado li b{color:var(--text)}
  .ec-liga{display:flex;flex-wrap:wrap;gap:6px}
  .ec-liga button{border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:999px;padding:4px 11px;font:inherit;font-size:12.5px;cursor:pointer}
  .ec-liga button:hover{border-color:var(--accent-line)}
  .ec-resumo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .ec-resumo div{background:var(--surface2);border-radius:var(--r-sm,10px);padding:9px 11px}
  .ec-resumo b{display:block;font-size:20px;letter-spacing:-.02em}.ec-resumo span{font-size:12px;color:var(--muted)}
  .ec-lista{display:grid;gap:14px}
  .ec-lista h4{margin:0 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
  .ec-it{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-md,14px);padding:11px 13px;margin-bottom:6px;font:inherit;color:inherit;cursor:pointer}
  .ec-it i{width:10px;height:10px;border-radius:50%;flex:none}.ec-it span{flex:1;min-width:0}.ec-it small{display:block;color:var(--muted);font-size:12px}
  @media (max-width:980px){.ec-wrap{grid-template-columns:1fr}.ec-lado{position:static}}
  @media (prefers-reduced-motion:reduce){.ec-n .luz.ok{animation:none}}`;document.head.appendChild(st)}

/* ---------- dados ---------- */
async function ecCarregar(){
  const sb=store.sb,pega=async(p)=>{try{const r=await p;return r.error?null:r.data}catch(e){return null}};
  const[ag,op,wa]=await Promise.all([pega(sb.rpc("trafego_agentes_painel")),pega(sb.rpc("trafego_operacao")),pega(sb.from("whatsapp_conexoes").select("*"))]);
  EC.d={ag,op,wa};EC.em=Date.now();
}
// situação de um robô de leitura (mesma regra da aba Operação do Tráfego)
function ecRobo(r,esperaMin){
  if(!r)return{st:"nd",txt:"Ainda não lê nada sozinho."};
  const min=(Date.now()-new Date(r.fim||r.inicio))/6e4;
  const st=min>esperaMin||r.situacao==="erro"?"erro":r.situacao!=="ok"||r.falhas_24h?"atencao":"ok";
  return{st,quando:r.fim||r.inicio,txt:`Última leitura ${ecHa(r.fim||r.inicio)}${r.situacao==="ok"?"":` (${r.situacao})`} · ${r.rodadas_24h||0} nas últimas 24 h${r.falhas_24h?` · ${r.falhas_24h} incompleta(s)`:""}`};
}

function ecNos(){
  const d=EC.d||{},A=[],add=o=>A.push({liga:[],...o});
  const vaiTr=(aba,f)=>()=>{if(f)f();renderTrafego(aba)};
  // áreas
  [["clientes","Clientes","Fichas, onboarding, contratos e pacote de cada cliente.",()=>renderClients()],
   ["cs","CS","Rodadas de conversa e feedback dos clientes.",()=>renderCS()],
   ["postagens","Postagens","O que cada cliente tem para postar na semana, puxado do ClickUp.",()=>renderPostagens()],
   ["esteira","Esteira","Templates, artes dos veículos e postagem nas redes.",()=>renderEsteira()],
   ["trafego","Tráfego","Painel ao vivo, demandas, verba, estoque, agentes e conexões dos anúncios.",()=>renderTrafego()],
   ["contratos","Contratos","Documentos gerados, assinaturas e anexos.",()=>renderContratos()],
   ["equipe","Equipe","Prestadores, contratos e quem cuida de cada cliente.",()=>renderEquipe()]]
    .forEach(([id,nome,desc,abrir])=>add({id,nome,g:"area",desc,abrir,liga:["aur"]}));
  // agentes do tráfego (do banco: aparece sozinho quando um agente novo é cadastrado)
  const ags=(d.ag&&d.ag.agentes)||[];
  ags.forEach(a=>{const u=a.ultima,ok=u&&u.situacao==="ok";
    const st=!a.pronto||a.modo!=="sombra"?"off":!u?"nd":ok?"ok":"atencao";
    const liga=["trafego","meta"];if(a.chave==="analista"||/google/i.test(a.descricao||""))liga.push("google");
    add({id:"ag:"+a.chave,nome:a.nome,g:"trafego",desc:a.papel||a.descricao||"",st,liga,
      info:[[ "Última rodada",u?ecHa(u.fim||u.inicio):"ainda não rodou"],["Esperando decisão",+a.abertas||0],["Aprovadas (30 dias)",+a.aprovadas_30d||0],["Modo",!a.pronto?"em construção":a.modo==="sombra"?"ligado, só sugere":"desligado"]],
      extra:u&&u.resumo?`Última rodada: ${u.resumo}`:"",abrir:vaiTr("agentes",()=>{if(typeof TA!=="undefined")TA.vis="gerenciar"})})});
  if(!ags.length)add({id:"ag:vazio",nome:"Agentes do tráfego",g:"trafego",desc:"Não foi possível ler os agentes agora.",st:"nd",liga:["trafego"],abrir:vaiTr("agentes")});
  // agentes das áreas (IA chamada quando alguém pede)
  [["ia:esteira","IA da Esteira","Escreve as legendas e os textos das artes dos veículos.","esteira",()=>renderEsteira()],
   ["ia:cs","IA do CS","Resume as conversas com o cliente e sugere o próximo passo.","cs",()=>renderCS()],
   ["ia:contratos","IA de Contratos","Lê contratos feitos fora e preenche a ficha.","contratos",()=>renderContratos()]]
    .forEach(([id,nome,desc,area,abrir])=>add({id,nome,g:"areaia",desc,st:"nd",liga:[area],abrir,
      extra:"Roda na hora em que alguém pede dentro da área. Ainda não manda sinal de uso para o mapa."}));
  // agentes internos (tarefas agendadas do Claude no computador da agência)
  [["in:zelador","Zelador","Confere o sistema por dentro e organiza o que ficou para trás."],
   ["in:seguranca","Segurança","Procura brechas e dados expostos e escreve como corrigir."],
   ["in:imposto","Imposto","Acompanha impostos e obrigações da agência."]]
    .forEach(([id,nome,desc])=>add({id,nome,g:"interno",desc,st:"nd",liga:["aur"],
      extra:"Roda como tarefa agendada fora da AURIA. Quando passar a registrar cada rodada, a situação aparece aqui."}));
  // conexões
  const robos=(d.op&&d.op.robos)||[],R=(r,a)=>robos.find(x=>x.robo===r&&x.acao===a);
  const hora=+new Date().toLocaleString("en-US",{timeZone:"America/Sao_Paulo",hour:"numeric",hour12:false}),espera=hora>=7&&hora<=23?95:9*60;
  const mn=ecRobo(R("meta","sincronizar"),espera),mc=ecRobo(R("meta","contas"),26*60);
  const contas=(d.op&&d.op.contas)||[],prob=contas.filter(c=>c.ativa&&c.plataforma==="meta"&&c.situacao&&c.situacao!=="Ativa").length;
  const pior=(...s)=>["erro","atencao","ok","off","nd"].find(k=>s.includes(k))||"nd";
  add({id:"meta",nome:"Meta Ads (leitura)",g:"conexao",desc:"App da Meta que lê os números e o saldo das contas de anúncio.",st:pior(mn.st,mc.st,prob?"atencao":"ok"),liga:["trafego"],
    info:[["Números",mn.quando?ecHa(mn.quando):"—"],["Contas e saldo",mc.quando?ecHa(mc.quando):"—"],["Contas com problema",prob],["Contas ativas",contas.filter(c=>c.ativa&&c.plataforma==="meta").length]],
    extra:mn.txt,abrir:vaiTr("operacao",()=>{if(typeof TO!=="undefined")TO.vis="conexoes"})});
  const gg=ecRobo(R("google","sincronizar"),26*60);
  add({id:"google",nome:"Google Ads",g:"conexao",desc:"Leitura das campanhas, grupos e anúncios do Google (só leitura).",st:gg.st,liga:["trafego"],extra:gg.txt,
    abrir:vaiTr("operacao",()=>{if(typeof TO!=="undefined")TO.vis="conexoes"})});
  const wa=d.wa||[],waProb=typeof twStatus==="function"?wa.filter(c=>{try{return twStatus(c).k==="problema"}catch(e){return false}}).length:0;
  add({id:"whats",nome:"WhatsApp (Meta)",g:"conexao",desc:"App da Meta para ler as conversas do WhatsApp das lojas.",st:!d.wa?"nd":waProb?"atencao":wa.length?"ok":"nd",liga:["trafego"],
    info:[["Conexões",wa.length],["Com problema",waProb]],abrir:vaiTr("whatsapp")});
  const cat=robos.filter(r=>r.robo==="catalogo").sort((a,b)=>new Date(b.fim||b.inicio)-new Date(a.fim||a.inicio))[0],ct=ecRobo(cat,26*60);
  add({id:"metapost",nome:"Meta (postagem)",g:"conexao",desc:"App da Meta que publica no Instagram e no Facebook e manda veículos para o catálogo.",st:cat?ct.st:"nd",liga:["esteira","trafego"],
    extra:cat?`Catálogo: ${ct.txt}`:"Ainda não manda sinal de funcionamento para o mapa.",abrir:()=>renderEsteira()});
  [
   ["clickup","ClickUp","Tarefas da produção: o planejamento e as postagens saem daqui.",["postagens","equipe","clientes"],()=>renderPostagens()],
   ["drive","Google Drive","Pastas dos clientes e as artes salvas pela Esteira.",["esteira","clientes"],()=>renderEsteira()],
   ["agenda","Google Agenda","Agenda de gravações dos filmmakers.",["clientes"],()=>renderInicio()]]
    .forEach(([id,nome,desc,liga,abrir])=>add({id,nome,g:"conexao",desc,st:"nd",liga,abrir,extra:"Ainda não manda sinal de funcionamento para o mapa."}));
  return A;
}

/* ---------- posições: cada anel em elipse; agentes e conexões perto de quem eles falam ---------- */
const ECW=1000,ECH=700,ECX=500,ECY=350;
const ECANEL={area:[205,128],ag:[345,212],conexao:[430,272]};
function ecLayout(A){
  const P={aur:{x:ECX,y:ECY,a:0}},anel=g=>g==="area"?"area":g==="conexao"?"conexao":"ag";
  // vagas iguais no anel; cada ponto fica na vaga mais perto de quem ele conversa (sem amontoar)
  const dif=(a,b)=>{const d=Math.abs(a-b)%(2*Math.PI);return Math.min(d,2*Math.PI-d)};
  const espalha=(lista,[rx,ry])=>{const n=lista.length;if(!n)return;
    const norm=a=>(a%(2*Math.PI)+2*Math.PI)%(2*Math.PI);lista.forEach(o=>o.alvo=norm(o.alvo));lista.sort((a,b)=>a.alvo-b.alvo);
    const passo=2*Math.PI/n;let melhor=null;
    for(let r=0;r<n;r++)for(let f=0;f<12;f++){const base=f*passo/12;let custo=0;
      for(let i=0;i<n;i++)custo+=dif(lista[i].alvo,base+((i+r)%n)*passo)**2;
      if(!melhor||custo<melhor.c)melhor={c:custo,r,base}}
    lista.forEach((o,i)=>{const a=melhor.base+((i+melhor.r)%n)*passo;P[o.id]={x:ECX+rx*Math.cos(a),y:ECY+ry*Math.sin(a),a}})};
  const areas=A.filter(n=>n.g==="area");
  areas.forEach((n,i)=>{const a=-Math.PI/2+i*2*Math.PI/areas.length;P[n.id]={x:ECX+ECANEL.area[0]*Math.cos(a),y:ECY+ECANEL.area[1]*Math.sin(a),a}});
  const media=n=>{const v=n.liga.map(id=>P[id]).filter(Boolean);if(!v.length)return Math.PI/2;
    const sx=v.reduce((s,p)=>s+Math.cos(p.a),0),sy=v.reduce((s,p)=>s+Math.sin(p.a),0);return Math.atan2(sy,sx)};
  ["ag","conexao"].forEach(r=>{const l=A.filter(n=>n.g!=="area"&&anel(n.g)===r).map(n=>{const ang=n.g==="interno"?Math.PI/2+.0001*n.nome.length:media(n);return{id:n.id,alvo:ang,ang}});
    espalha(l,ECANEL[r])});
  return P;
}

function ecSvg(A,P){
  const cor=n=>ECG[n.g].c,st=n=>ECST[n.st||"ok"]||ECST.nd;
  const curva=(a,b)=>{const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,dx=b.x-a.x,dy=b.y-a.y,k=.12;return`M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${(mx-dy*k).toFixed(1)},${(my+dx*k).toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`};
  const linhas=[];A.forEach(n=>n.liga.forEach(t=>{if(P[t]&&P[n.id])linhas.push(`<path class="ec-l" data-a="${n.id}" data-b="${t}" d="${curva(P[n.id],P[t])}"/>`)}));
  const grads=Object.entries(ECG).map(([k,g])=>`<radialGradient id="ecg-${k}"><stop offset="0" stop-color="${g.c}" stop-opacity=".75"/><stop offset=".45" stop-color="${g.c}" stop-opacity=".22"/><stop offset="1" stop-color="${g.c}" stop-opacity="0"/></radialGradient>`).join("");
  const no=n=>{const p=P[n.id],r=n.g==="area"?17:14,s=st(n);
    return`<g class="ec-n" data-no="${esc(n.id)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc(n.nome)}">
      <circle class="gl" r="${r*2.6}" fill="url(#ecg-${n.g})"/>
      <circle class="bola" r="${r}" fill="url(#ecPontos)" stroke="${cor(n)}"/>
      <circle class="luz ${n.st||""}" cx="${(r*.72).toFixed(1)}" cy="${(-r*.72).toFixed(1)}" r="4.6" fill="${s[1]}"/>
      <text y="${r+17}">${esc(n.nome)}</text></g>`};
  return`<svg viewBox="0 0 ${ECW} ${ECH}" role="img" aria-label="Mapa do ecossistema da AURIA">
    <defs>${grads}
      <radialGradient id="ecg-aur"><stop offset="0" stop-color="#5b8cff" stop-opacity=".85"/><stop offset=".5" stop-color="#3a5cff" stop-opacity=".25"/><stop offset="1" stop-color="#3a5cff" stop-opacity="0"/></radialGradient>
      <pattern id="ecPontos" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#0c1230"/><circle cx="2" cy="2" r=".75" fill="rgba(225,235,255,.55)"/></pattern>
      <pattern id="ecPontosG" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#0c1230"/><circle cx="2.5" cy="2.5" r="1" fill="rgba(225,235,255,.7)"/></pattern>
    </defs>
    ${Object.values(ECANEL).map(([rx,ry])=>`<ellipse class="ec-orb" cx="${ECX}" cy="${ECY}" rx="${rx}" ry="${ry}"/>`).join("")}
    ${linhas.join("")}
    <g class="ec-n ec-c" data-no="aur" transform="translate(${ECX},${ECY})" tabindex="0" role="button" aria-label="AURIA">
      <circle class="gl" r="120" fill="url(#ecg-aur)"/>
      <circle r="44" fill="url(#ecPontosG)" stroke="rgba(170,200,255,.75)" stroke-width="1.6"/>
      <text y="68">AURIA</text></g>
    ${A.map(no).join("")}
  </svg>`;
}

/* ---------- painel do lado ---------- */
function ecLado(A){
  const n=A.find(x=>x.id===EC.sel);
  if(!n){const c=k=>A.filter(x=>x.st===k).length,g=k=>A.filter(x=>x.g===k).length;
    return`<h3><i style="background:#5b8cff"></i>AURIA</h3><div class="ec-grupo" style="color:var(--muted)">o centro de tudo</div>
      <p>Tudo passa por aqui: as áreas guardam os dados na AURIA, os agentes leem e sugerem, e as conexões trazem e levam informação das plataformas.</p>
      <div class="ec-resumo"><div><b>${g("area")}</b><span>áreas</span></div><div><b>${A.length-g("area")-g("conexao")}</b><span>agentes</span></div>
        <div><b>${g("conexao")}</b><span>conexões</span></div><div><b style="color:${c("erro")?ECST.erro[1]:c("atencao")?ECST.atencao[1]:ECST.ok[1]}">${c("erro")+c("atencao")}</b><span>pedem atenção</span></div></div>
      ${A.filter(x=>x.st==="erro"||x.st==="atencao").length?`<ul>${A.filter(x=>x.st==="erro"||x.st==="atencao").map(x=>`<li><span class="ec-st" style="--c:${ECST[x.st][1]}">${esc(x.nome)}</span></li>`).join("")}</ul>`:`<p>Nada pedindo atenção agora.</p>`}`}
  const s=ECST[n.st||"ok"]||ECST.nd,nome=id=>id==="aur"?"AURIA":(A.find(x=>x.id===id)||{}).nome;
  const viz=[...new Set([...n.liga,...A.filter(x=>x.liga.includes(n.id)).map(x=>x.id)])].filter(nome);
  return`<h3><i style="background:${ECG[n.g].c}"></i>${esc(n.nome)}</h3>
    <div class="ec-grupo" style="color:${ECG[n.g].c}">${ECG[n.g].n}</div>
    ${n.g==="area"?"":`<span class="ec-st" style="--c:${s[1]}">${s[0]}</span>`}
    ${n.desc?`<p>${esc(n.desc)}</p>`:""}
    ${n.info?`<ul>${n.info.map(([k,v])=>`<li>${esc(k)}: <b>${esc(String(v))}</b></li>`).join("")}</ul>`:""}
    ${n.extra?`<p style="font-size:12.5px">${esc(n.extra)}</p>`:""}
    ${viz.length?`<div><div class="ec-grupo" style="color:var(--muted);margin-bottom:6px">Conversa com</div><div class="ec-liga">${viz.map(id=>`<button data-vai="${esc(id)}">${esc(nome(id))}</button>`).join("")}</div></div>`:""}
    ${n.abrir?`<button class="btn primary" id="ecAbrir">Abrir ${esc(n.g==="area"?n.nome:"a tela")}</button>`:`<p style="font-size:12.5px">Ainda não tem uma tela própria na AURIA.</p>`}`;
}

/* ---------- celular: lista por grupos ---------- */
function ecLista(A){
  return`<div class="ec-lista">${Object.entries(ECG).map(([k,g])=>{const l=A.filter(n=>n.g===k);if(!l.length)return"";
    return`<div><h4 style="color:${g.c}">${g.n}</h4>${l.map(n=>{const s=ECST[n.st||"ok"]||ECST.nd;
      return`<button class="ec-it" data-no="${esc(n.id)}"><i style="background:${k==="area"?g.c:s[1]}"></i><span><b>${esc(n.nome)}</b><small>${k==="area"?esc(n.desc):s[0]}</small></span><span style="flex:none;color:var(--muted)">›</span></button>`}).join("")}</div>`}).join("")}</div>`;
}

/* ---------- tela ---------- */
async function renderEco(){
  if(!S.admin){renderInicio();return}
  flushTimers();S.view="eco";S.fichaId=null;renderTop();$("#layer").innerHTML="";ecEstilo();
  const m=$("#main");
  if(!EC.d||Date.now()-EC.em>2*60e3){if(!EC.d)m.innerHTML=`<div class="hx-skel"><i></i><i></i></div>`;await ecCarregar()}
  if(S.view!=="eco")return;
  ecPinta();
}
function ecPinta(){
  const m=$("#main"),A=ecNos(),P=ecLayout(A),cel=innerWidth<760;
  m.innerHTML=`<div class="ec-top"><div><h1>Eco<span>ssistema</span></h1><p class="sub">Quem conversa com quem na AURIA. Clique num ponto para abrir.</p></div>
      <div class="ec-leg">${Object.values(ECST).map(([t,c])=>`<span><i style="background:${c}"></i>${t}</span>`).join("")}<a href="#" id="ecAtualiza">Atualizar</a></div></div>
    ${cel?ecLista(A):`<div class="ec-wrap"><div class="ec-mapa${EC.sel?" foco":""}" id="ecMapa">${ecSvg(A,P)}</div><aside class="ec-lado" id="ecLado"></aside></div>`}`;
  $("#ecAtualiza").onclick=e=>{e.preventDefault();EC.em=0;renderEco()};
  if(cel){m.querySelectorAll("[data-no]").forEach(b=>b.onclick=()=>{EC.sel=b.dataset.no;ecModal(A)});return}
  const mapa=$("#ecMapa"),lado=$("#ecLado");
  const marca=()=>{
    const viz=new Set([EC.sel]);
    mapa.classList.toggle("foco",!!EC.sel);
    mapa.querySelectorAll(".ec-l").forEach(l=>{const on=!!EC.sel&&(l.dataset.a===EC.sel||l.dataset.b===EC.sel);l.classList.toggle("on",on);if(on){viz.add(l.dataset.a);viz.add(l.dataset.b)}});
    mapa.querySelectorAll(".ec-n").forEach(g=>{g.classList.toggle("sel",g.dataset.no===EC.sel);g.classList.toggle("viz",viz.has(g.dataset.no))});
    lado.innerHTML=ecLado(A);
    lado.querySelectorAll("[data-vai]").forEach(b=>b.onclick=()=>{EC.sel=b.dataset.vai==="aur"?null:b.dataset.vai;marca()});
    const ab=$("#ecAbrir");if(ab){const n=A.find(x=>x.id===EC.sel);ab.onclick=()=>n&&n.abrir()}};
  mapa.querySelectorAll(".ec-n").forEach(g=>{
    const vai=()=>{const id=g.dataset.no;EC.sel=id==="aur"||EC.sel===id?null:id;marca()};
    g.addEventListener("click",vai);g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();vai()}})});
  mapa.addEventListener("click",e=>{if(!e.target.closest(".ec-n")){EC.sel=null;marca()}});
  marca();
}
function ecModal(A){const n=A.find(x=>x.id===EC.sel);if(!n)return;
  const w=modal(`<div class="ec-lado" style="border:0;box-shadow:none;padding:0;background:none;position:static">${ecLado(A)}</div><div class="foot"><span class="spacer"></span><button class="btn ghost" id="ecX">Fechar</button></div>`);
  $("#ecX",w).onclick=()=>w.remove();
  const ab=$("#ecAbrir",w);if(ab)ab.onclick=()=>{w.remove();n.abrir()};
  w.querySelectorAll("[data-vai]").forEach(b=>b.onclick=()=>{w.remove();if(b.dataset.vai!=="aur"){EC.sel=b.dataset.vai;ecModal(A)}});
}

/* ---------- aba no topo (só administrador) ---------- */
(()=>{
  const tabs=$("#tabs");if(!tabs)return;
  const b=document.createElement("button");b.dataset.tab="eco";b.textContent="Ecossistema";b.className="hidden";tabs.appendChild(b);
  tabs.addEventListener("click",e=>{if(e.target.closest('[data-tab="eco"]')){e.preventDefault();e.stopImmediatePropagation();window.scrollTo(0,0);renderEco()}},true);
  const orig=renderTop;
  renderTop=function(){orig();const bt=tabs.querySelector('[data-tab="eco"]');if(!bt)return;
    bt.classList.toggle("hidden",!(S.loaded&&S.admin));
    if(S.view==="eco")tabs.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x===bt)))};
  let t=0;addEventListener("resize",()=>{clearTimeout(t);t=setTimeout(()=>{if(S.view==="eco"&&(innerWidth<760)!==!$("#ecMapa"))ecPinta()},200)});
})();
