/* =================== ECOSSISTEMA (todos veem no computador) ===================
   Quem não é administrador vê o mesmo mapa como apresentação: sem situação, sem rodadas e sem números internos (nem são pedidos ao banco),
   e o botão "Abrir" só aparece nas áreas que o login pode usar. No celular a aba não existe (celular.js).
   Mapa vivo da AURIA: a AURIA no centro, as áreas no primeiro anel, os agentes no segundo e as conexões de fora.
   As linhas mostram quem conversa com quem. A cor de cada ponto vem de dados reais quando existem:
   agentes do tráfego (última rodada), robôs da Meta e do Google (última leitura), WhatsApp (conexões com problema).
   O que ainda não manda sinal para a AURIA aparece como "sem sinal". Clicar num ponto abre o resumo e o botão "Abrir".
   Desenho em 3D num <canvas> (sem biblioteca): anéis inclinados, esferas de pontos, arrastar gira, luz corre nas linhas
   que tiveram troca real nas últimas 3 h. Painel e legenda em "vidro líquido". No celular vira lista. */
const EC={d:null,sel:null,em:0};
const ECG={
  area:{n:"Áreas",c:"#e6ded4"},
  trafego:{n:"Agentes do tráfego",c:"#ff6b1a"},
  criativo:{n:"Criativo",c:"#f472a6"},
  areaia:{n:"Agentes das áreas",c:"#ffa77a"},
  interno:{n:"Agentes internos",c:"#b3aca4"},
  conexao:{n:"Conexões",c:"#d8c3ad"}};
const ECST={ok:["Funcionando","#34c77b"],atencao:["Atenção","#f2a600"],erro:["Com erro","#e5484d"],off:["Desligado","#8a8a93"],nd:["Sem sinal","#5d6272"]};
const ecAdm=()=>!!S.admin;
const ecHa=iso=>{if(!iso)return"nunca";const m=Math.round((Date.now()-new Date(iso))/6e4);return m<1?"agora":m<60?`há ${m} min`:m<48*60?`há ${Math.round(m/60)} h`:`há ${Math.round(m/1440)} dias`};

function ecEstilo(){if($("#ec-style"))return;const st=document.createElement("style");st.id="ec-style";st.textContent=`
  .ec-top{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:0 0 16px}
  .ec-top h1 span{color:var(--accent)}
  .ec-leg{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:12.5px;color:var(--muted)}
  .ec-leg span{display:inline-flex;align-items:center;gap:6px}.ec-leg i{width:9px;height:9px;border-radius:50%;display:inline-block}
  .ec-mapa{position:relative;border-radius:var(--r-lg,24px);overflow:hidden;border:1px solid rgba(255,255,255,.08);box-shadow:var(--card-shadow);
    background:radial-gradient(55% 65% at 40% 50%,#2a221d 0%,#18161a 52%,#0f0f11 100%);
    --text:#f4efe9;--muted:rgba(236,226,216,.64);--line:rgba(255,255,255,.14);--surface2:rgba(255,255,255,.07);color:var(--text)}
  .ec-mapa::before{content:"";position:absolute;inset:0;pointer-events:none;background:
    radial-gradient(32% 32% at 10% 12%,rgba(255,107,26,.13),transparent 70%),radial-gradient(30% 32% at 72% 88%,rgba(255,140,60,.08),transparent 70%)}
  .ec-tela{position:relative;height:clamp(480px,calc(100vh - 230px),780px)}
  .ec-tela canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:none}
  .ec-tela canvas.mao{cursor:pointer}.ec-tela canvas.arrasta{cursor:grabbing}
  .ec-tela .ec-leg{position:absolute;left:16px;top:16px;padding:9px 14px;border-radius:999px;color:var(--muted)}
  .ec-tela .ec-giro{position:absolute;left:16px;bottom:16px;padding:7px 13px;border-radius:999px;font-size:12px;color:var(--muted);pointer-events:none}
  /* vidro líquido: brilho por dentro da borda + fundo que distorce o que está atrás (Chrome/Edge) */
  .ec-vidro{position:relative;isolation:isolate;background:rgba(26,22,20,.86);border:1px solid rgba(255,255,255,.1);
    box-shadow:inset 3px 3px .5px -3.5px rgba(255,255,255,.09),inset -3px -3px .5px -3.5px rgba(255,255,255,.85),inset 1px 1px 1px -.5px rgba(255,255,255,.6),
      inset -1px -1px 1px -.5px rgba(255,255,255,.6),inset 0 0 6px 6px rgba(255,255,255,.05),inset 0 0 2px 2px rgba(255,255,255,.04),0 14px 40px rgba(0,0,0,.35)}
  .ec-lado{position:absolute;right:16px;top:16px;width:312px;max-height:calc(100% - 32px);overflow:auto;border-radius:var(--r-lg,24px);padding:18px;display:grid;gap:12px;align-content:start;scrollbar-width:thin}
  .ec-lado h3{margin:0;font-size:18px;display:flex;align-items:center;gap:10px}
  .ec-lado h3 i{width:12px;height:12px;border-radius:50%;flex:none;box-shadow:0 0 12px currentColor}
  .ec-grupo{font-size:11.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase}
  .ec-st{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;border-radius:999px;padding:3px 10px;background:color-mix(in srgb,var(--c) 18%,transparent);color:var(--c);width:max-content}
  .ec-st::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--c)}
  .ec-lado p{margin:0;font-size:13.5px;line-height:1.5;color:var(--muted)}
  .ec-lado ul{margin:0;padding:0;list-style:none;display:grid;gap:5px;font-size:13px}
  .ec-lado li b{color:var(--text)}
  .ec-liga{display:flex;flex-wrap:wrap;gap:6px}
  .ec-liga button{border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:999px;padding:4px 11px;font:inherit;font-size:12.5px;cursor:pointer}
  .ec-liga button:hover{border-color:rgba(255,255,255,.35)}
  .ec-resumo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .ec-resumo div{background:var(--surface2);border-radius:var(--r-sm,10px);padding:9px 11px}
  .ec-resumo b{display:block;font-size:20px;letter-spacing:-.02em}.ec-resumo span{font-size:12px;color:var(--muted)}
  .ec-solto{position:static;width:auto;max-height:none;padding:0;overflow:visible}
  .ec-mais{margin-top:14px}
  .ec-mais>summary{cursor:pointer;font-weight:600;font-size:14px;padding:10px 2px;list-style:none;display:flex;align-items:center;gap:8px}
  .ec-mais>summary::-webkit-details-marker{display:none}
  .ec-mais>summary::before{content:"›";display:inline-block;transition:transform .2s;font-size:18px;color:var(--muted)}
  .ec-mais[open]>summary::before{transform:rotate(90deg)}
  .ec-mais .ec-lista{grid-template-columns:repeat(auto-fit,minmax(240px,1fr));margin-top:8px}
  .ec-lista{display:grid;gap:14px}
  .ec-lista h4{margin:0 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
  .ec-it{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-md,14px);padding:11px 13px;margin-bottom:6px;font:inherit;color:inherit;cursor:pointer}
  .ec-it i{width:10px;height:10px;border-radius:50%;flex:none}.ec-it span{flex:1;min-width:0}.ec-it small{display:block;color:var(--muted);font-size:12px}
  @media (max-width:980px){.ec-lado{position:relative;right:auto;top:auto;width:auto;max-height:none;margin:0 12px 12px}.ec-tela{height:clamp(420px,62vh,620px)}}`;
  document.head.appendChild(st)}

/* ---------- dados ---------- */
async function ecCarregar(){
  if(!ecAdm()){EC.d={};EC.em=Date.now();return}
  const sb=store.sb,pega=async(p)=>{try{const r=await p;return r.error?null:r.data}catch(e){return null}};
  const[ag,op,wa,ri]=await Promise.all([pega(sb.rpc("trafego_agentes_painel")),pega(sb.rpc("trafego_operacao")),pega(sb.from("whatsapp_conexoes").select("*")),
    pega(sb.from("agente_rodadas").select("chave,inicio,fim,situacao,resumo,achados").order("fim",{ascending:false}).limit(60))]);
  const cron=await pega(sb.rpc("eco_robos"));
  EC.d={ag,op,wa,ri,cron};EC.em=Date.now();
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
  if(!ecAdm())[["vigia","Vigia","Confere as contas de anúncio o dia todo e avisa o que é urgente."],["analista","Analista","Estuda as campanhas com IA e sugere melhorias para a equipe decidir."],
    ["estoque","Estoque","Cuida do estoque de veículos das lojas e avisa quando um veículo anunciado foi vendido."],["criativos","Criativos","Percebe quando um anúncio cansou e precisa de foto ou vídeo novo."],
    ["qualificador","Qualificador de leads","Lê as conversas das lojas e mostra quem tem mais chance de comprar."]]
    .forEach(([k,nome,desc])=>add({id:"ag:"+k,nome,g:"trafego",desc,liga:["trafego","meta",...(k==="analista"?["google"]:[])],abrir:vaiTr("agentes")}));
  else ags.forEach(a=>{const u=a.ultima,ok=u&&u.situacao==="ok";
    const st=!a.pronto||a.modo!=="sombra"?"off":!u?"nd":ok?"ok":"atencao";
    const liga=["trafego","meta"];if(a.chave==="analista"||/google/i.test(a.descricao||""))liga.push("google");
    add({id:"ag:"+a.chave,nome:a.nome,g:"trafego",desc:a.papel||a.descricao||"",st,liga,quando:u&&(u.fim||u.inicio),
      info:[[ "Última rodada",u?ecHa(u.fim||u.inicio):"ainda não rodou"],["Esperando decisão",+a.abertas||0],["Aprovadas (30 dias)",+a.aprovadas_30d||0],["Modo",!a.pronto?"em construção":a.modo==="sombra"?"ligado, só sugere":"desligado"]],
      extra:u&&u.resumo?`Última rodada: ${u.resumo}`:"",abrir:vaiTr("agentes",()=>{if(typeof TA!=="undefined")TA.vis="gerenciar"})})});
  if(ecAdm()&&!ags.length)add({id:"ag:vazio",nome:"Agentes do tráfego",g:"trafego",desc:"Não foi possível ler os agentes agora.",st:"nd",liga:["trafego"],abrir:vaiTr("agentes")});
  // criativo: robôs agendados (sinal do agendador do banco) e IAs da Esteira (rodam quando alguém pede)
  const cron=d.cron||[],J=n=>cron.find(x=>x.nome===n);
  const hBR=+new Date().toLocaleString("en-US",{timeZone:"America/Sao_Paulo",hour:"numeric",hour12:false}),dia=hBR>=7&&hBR<=22;
  const robo=(j,esperaMin)=>{if(!j)return{st:"nd",txt:"Ainda não manda sinal para o mapa."};if(!j.ativo)return{st:"off",quando:j.ultimo,txt:`Pausado. Última vez ${ecHa(j.ultimo)}.`};
    const atras=!j.ultimo||Date.now()-new Date(j.ultimo)>esperaMin*6e4,st=j.situacao==="failed"?"erro":atras||j.falhas_24h?"atencao":"ok";
    return{st,quando:j.ultimo,txt:`Última vez ${ecHa(j.ultimo)}${j.falhas_24h?` · ${j.falhas_24h} falha(s) em 24 h`:""}${atras?" · atrasado":""}.`}};
  const pl=robo(J("clickup-artes"),dia?50:11*60),po=robo(J("esteira-postar"),20);
  add({id:"cr:planejamento",nome:"Planejamento automático",g:"criativo",desc:"Robô que lê o ClickUp e coloca as artes prontas no link de planejamento do cliente.",st:pl.st,quando:pl.quando,liga:["clickup","postagens"],
    info:[["Roda","a cada 20 min, das 7h às 22h"],["Última vez",pl.quando?ecHa(pl.quando):"—"]],extra:pl.txt,abrir:()=>renderPostagens()});
  add({id:"cr:postador",nome:"Postador da Esteira",g:"criativo",desc:"Robô que publica nas redes os posts agendados da Esteira.",st:po.st,quando:po.quando,liga:["esteira","metapost"],
    info:[["Roda","a cada 5 min"],["Última vez",po.quando?ecHa(po.quando):"—"]],extra:po.txt,abrir:()=>renderEsteira()});
  [["cr:legendas","Legendas e comunicados","IA que escreve a legenda dos anúncios de veículos e imóveis, de vendido e dos comunicados."],
   ["cr:leitor","Leitor de artes","IA que lê a arte enviada e confere o texto antes de postar."]]
    .forEach(([id,nome,desc])=>add({id,nome,g:"criativo",desc,st:"nd",liga:["esteira"],abrir:()=>renderEsteira(),
      extra:"Roda na hora em que alguém pede dentro da Esteira. Ainda não manda sinal de uso para o mapa."}));
  // agentes das áreas (IA chamada quando alguém pede)
  [["ia:cs","IA do CS","Resume as conversas com o cliente e sugere o próximo passo.","cs",()=>renderCS()],
   ["ia:contratos","IA de Contratos","Lê contratos feitos fora e preenche a ficha.","contratos",()=>renderContratos()]]
    .forEach(([id,nome,desc,area,abrir])=>add({id,nome,g:"areaia",desc,st:"nd",liga:[area],abrir,
      extra:"Roda na hora em que alguém pede dentro da área. Ainda não manda sinal de uso para o mapa."}));
  // agentes internos (tarefas agendadas do Claude no computador da agência): cada rodada grava uma linha em agente_rodadas
  const ri=d.ri||[];
  [["zelador","Zelador","Todo dia útil de manhã: testa a AURIA, corrige o pequeno e propõe o resto.","todo dia útil",4],
   ["seguranca","Segurança","Toda segunda: procura brechas e dados expostos e escreve como corrigir.","toda segunda",9],
   ["imposto","Imposto","Todo dia 1º: confere se mudou o imposto da Meta e atualiza a verba líquida.","todo dia 1º",33]]
    .forEach(([ch,nome,desc,quando,dias])=>{const u=ri.find(r=>r.chave===ch),fim=u&&(u.fim||u.inicio),atras=fim&&Date.now()-new Date(fim)>dias*864e5;
      const st=!u?"nd":u.situacao==="erro"?"erro":atras||u.situacao==="atencao"?"atencao":"ok";
      add({id:"in:"+ch,nome,g:"interno",desc,st,liga:["aur"],quando:fim,
        info:[["Roda",quando],["Última rodada",fim?ecHa(fim):"ainda não deu sinal"],["Achados",u?u.achados:"—"]],
        extra:!u?"Ainda não deu sinal: aparece aqui depois da próxima rodada.":(atras?`Atrasado: deveria ter rodado nos últimos ${dias} dias. `:"")+(u.resumo||"")})});
  // conexões
  const robos=(d.op&&d.op.robos)||[],R=(r,a)=>robos.find(x=>x.robo===r&&x.acao===a);
  const hora=+new Date().toLocaleString("en-US",{timeZone:"America/Sao_Paulo",hour:"numeric",hour12:false}),espera=hora>=7&&hora<=23?95:9*60;
  const mn=ecRobo(R("meta","sincronizar"),espera),mc=ecRobo(R("meta","contas"),26*60);
  const contas=(d.op&&d.op.contas)||[],prob=contas.filter(c=>c.ativa&&c.plataforma==="meta"&&c.situacao&&c.situacao!=="Ativa").length;
  const pior=(...s)=>["erro","atencao","ok","off","nd"].find(k=>s.includes(k))||"nd";
  add({id:"meta",nome:"Meta Ads (leitura)",g:"conexao",desc:"App da Meta que lê os números e o saldo das contas de anúncio.",st:pior(mn.st,mc.st,prob?"atencao":"ok"),liga:["trafego"],quando:mn.quando,
    info:[["Números",mn.quando?ecHa(mn.quando):"—"],["Contas e saldo",mc.quando?ecHa(mc.quando):"—"],["Contas com problema",prob],["Contas ativas",contas.filter(c=>c.ativa&&c.plataforma==="meta").length]],
    extra:mn.txt,abrir:vaiTr("operacao",()=>{if(typeof TO!=="undefined")TO.vis="conexoes"})});
  const gg=ecRobo(R("google","sincronizar"),26*60);
  add({id:"google",nome:"Google Ads",g:"conexao",desc:"Leitura das campanhas, grupos e anúncios do Google (só leitura).",st:gg.st,liga:["trafego"],quando:gg.quando,extra:gg.txt,
    abrir:vaiTr("operacao",()=>{if(typeof TO!=="undefined")TO.vis="conexoes"})});
  const wa=d.wa||[],waProb=typeof twStatus==="function"?wa.filter(c=>{try{return twStatus(c).k==="problema"}catch(e){return false}}).length:0;
  add({id:"whats",nome:"WhatsApp (Meta)",g:"conexao",desc:"App da Meta para ler as conversas do WhatsApp das lojas.",st:!d.wa?"nd":waProb?"atencao":wa.length?"ok":"nd",liga:["trafego"],
    info:[["Conexões",wa.length],["Com problema",waProb]],abrir:vaiTr("whatsapp")});
  const cat=robos.filter(r=>r.robo==="catalogo").sort((a,b)=>new Date(b.fim||b.inicio)-new Date(a.fim||a.inicio))[0],ct=ecRobo(cat,26*60);
  add({id:"metapost",nome:"Meta (postagem)",g:"conexao",desc:"App da Meta que publica no Instagram e no Facebook e manda veículos para o catálogo.",st:cat?ct.st:"nd",liga:["esteira","trafego"],quando:cat&&ct.quando,
    extra:cat?`Catálogo: ${ct.txt}`:"Ainda não manda sinal de funcionamento para o mapa.",abrir:()=>renderEsteira()});
  [
   ["clickup","ClickUp","Tarefas da produção: o planejamento e as postagens saem daqui.",["postagens","equipe","clientes"],()=>renderPostagens()],
   ["drive","Google Drive","Pastas dos clientes e as artes salvas pela Esteira.",["esteira","clientes"],()=>renderEsteira()],
   ["agenda","Google Agenda","Agenda de gravações dos filmmakers.",["clientes"],()=>renderInicio()]]
    .forEach(([id,nome,desc,liga,abrir])=>{
      // ClickUp e Agenda têm robô agendado: o sinal vem dele
      const r=id==="clickup"?pl:id==="agenda"?robo(J("agenda-foto"),26*60):null;
      add({id,nome,g:"conexao",desc,liga,abrir,st:r?r.st:"nd",quando:r&&r.quando,extra:r?r.txt:"Ainda não manda sinal de funcionamento para o mapa."})});
  if(!ecAdm()){
    const pode={clientes:canClients(),cs:can("cs"),postagens:can("postagens"),esteira:can("esteira"),trafego:trVe(),contratos:can("contratos"),equipe:can("contratos")};
    A.forEach(n=>{const area=n.g==="area"?n.id:n.liga.find(x=>x in pode);n.st=n.info=n.extra=n.quando=null;if(n.id!=="agenda"&&!pode[area])n.abrir=null})}
  return A;
}

/* ---------- posições: ângulo de cada ponto no seu anel; agentes e conexões perto de quem eles falam ---------- */
function ecLayout(A){
  const P={aur:{a:0}},anel=g=>g==="area"?"area":g==="conexao"?"conexao":"ag";
  // vagas iguais no anel; cada ponto fica na vaga mais perto de quem ele conversa (sem amontoar)
  const dif=(a,b)=>{const d=Math.abs(a-b)%(2*Math.PI);return Math.min(d,2*Math.PI-d)};
  const espalha=lista=>{const n=lista.length;if(!n)return;
    const norm=a=>(a%(2*Math.PI)+2*Math.PI)%(2*Math.PI);lista.forEach(o=>o.alvo=norm(o.alvo));lista.sort((a,b)=>a.alvo-b.alvo);
    const passo=2*Math.PI/n;let melhor=null;
    for(let r=0;r<n;r++)for(let f=0;f<12;f++){const base=f*passo/12;let custo=0;
      for(let i=0;i<n;i++)custo+=dif(lista[i].alvo,base+((i+r)%n)*passo)**2;
      if(!melhor||custo<melhor.c)melhor={c:custo,r,base}}
    lista.forEach((o,i)=>{const a=melhor.base+((i+melhor.r)%n)*passo;P[o.id]={a}})};
  const areas=A.filter(n=>n.g==="area");
  areas.forEach((n,i)=>{const a=-Math.PI/2+i*2*Math.PI/areas.length;P[n.id]={a}});
  const media=n=>{const v=n.liga.map(id=>P[id]).filter(Boolean);if(!v.length)return Math.PI/2;
    const sx=v.reduce((s,p)=>s+Math.cos(p.a),0),sy=v.reduce((s,p)=>s+Math.sin(p.a),0);return Math.atan2(sy,sx)};
  ["ag","conexao"].forEach(r=>{const l=A.filter(n=>n.g!=="area"&&anel(n.g)===r).map(n=>{const ang=n.g==="interno"?Math.PI/2+.0001*n.nome.length:media(n);return{id:n.id,alvo:ang,ang}});
    espalha(l)});
  return P;
}

/* ---------- 3D: anéis inclinados, esferas de pontos, luz nas linhas ---------- */
const EC3={raf:0,yaw:-.6,pitch:.66,hover:null,drag:null,pos:{},t:0,cx:0,cy:0,k:1,W:0,H:0,dpr:1};
const ECRAIO={area:250,ag:430,conexao:585};
const ECBOLA={aur:62,area:23,ag:18,conexao:18};
const ecEsf=n=>{const p=[],g=Math.PI*(3-Math.sqrt(5));for(let i=0;i<n;i++){const y=1-2*(i+.5)/n,r=Math.sqrt(1-y*y),t=g*i;p.push([Math.cos(t)*r,y,Math.sin(t)*r])}return p};
const ECESF={g:ecEsf(1100),p:ecEsf(170)};
const ECEST=Array.from({length:170},(_,i)=>{const h=Math.sin(i*12.9898)*43758.5453;return[h-Math.floor(h),(Math.sin(i*78.233)*12345.678%1+1)%1,.3+(i%7)/10]});
const ecRgba=(h,a)=>{const n=parseInt(h.slice(1),16);return`rgba(${n>>16},${n>>8&255},${n&255},${a})`};
const ecVivo=n=>!!(n&&n.quando&&n.st!=="off"&&Date.now()-new Date(n.quando)<3*36e5);
function ec3d(A){
  const cv=$("#ecCv");if(!cv)return;const ctx=cv.getContext("2d"),P=ecLayout(A);
  const anel=g=>g==="area"?"area":g==="conexao"?"conexao":"ag";
  const M={aur:{x:0,y:0,z:0,r:ECBOLA.aur,c:"#ff6b1a",nome:"AURIA",id:"aur"}};
  A.forEach((n,i)=>{const r=anel(n.g),a=P[n.id].a,R=ECRAIO[r];
    M[n.id]={x:R*Math.cos(a),z:R*Math.sin(a),y:r==="area"?0:(r==="ag"?-26:22)*Math.sin(a*3+i),r:ECBOLA[r],c:ECG[n.g].c,nome:n.nome,id:n.id,st:n.g==="area"||!ecAdm()?null:n.st||"nd",giro:i*1.7}});
  // linhas; a luz corre de quem manda para quem recebe quando houve troca real há pouco
  const vivo=new Set(A.filter(ecVivo).map(n=>n.id)),links=[];
  A.forEach(n=>n.liga.forEach(t=>{if(M[t])links.push({a:n.id,b:t,h:(n.id.length*7+t.length*3)%10/10})}));
  links.forEach(l=>{if(vivo.has(l.a))vivo.add(l.b)});
  if(!ecAdm())links.forEach(l=>{vivo.add(l.a);vivo.add(l.b)});   // apresentação: a luz corre em todas
  links.forEach(l=>l.vivo=vivo.has(l.a)&&(l.b==="aur"||vivo.has(l.b)));
  const reduz=matchMedia("(prefers-reduced-motion: reduce)").matches,liquido=false;   // vidro que distorce desligado: pesava demais com o mapa girando
  $("#ecMapa").classList.toggle("ec-liquido",liquido);
  const tam=()=>{const r=cv.getBoundingClientRect();EC3.dpr=Math.min(2,devicePixelRatio||1);cv.width=Math.round(r.width*EC3.dpr);cv.height=Math.round(r.height*EC3.dpr);EC3.W=r.width;EC3.H=r.height};
  tam();if(EC3.ro)EC3.ro.disconnect();EC3.ro=new ResizeObserver(tam);EC3.ro.observe(cv);
  const pr=(x,y,z)=>{const c=Math.cos(EC3.yaw),s=Math.sin(EC3.yaw),X=x*c-z*s,Z1=x*s+z*c,cp=Math.cos(EC3.pitch),sp=Math.sin(EC3.pitch),
    Y=y*cp-Z1*sp,Z=y*sp+Z1*cp,f=1600/(1600+Z);return{x:EC3.cx+X*f*EC3.k,y:EC3.cy+Y*f*EC3.k,f,z:Z}};
  const quad=(a,c,b,t)=>{const u=1-t;return{x:u*u*a.x+2*u*t*c.x+t*t*b.x,y:u*u*a.y+2*u*t*c.y+t*t*b.y}};
  const cla=v=>Math.max(0,Math.min(1,v));
  const frame=t=>{
    if(!cv.isConnected||S.view!=="eco"){EC3.raf=0;if(EC3.ro)EC3.ro.disconnect();return}
    EC3.raf=requestAnimationFrame(frame);
    const dt=Math.min(60,t-(EC3.t||t));EC3.t=t;
    if(!reduz&&!EC3.drag&&!EC.sel&&!EC3.hover)EC3.yaw+=dt*.00005;
    const lado=EC3.W>980-40&&innerWidth>980?344:0,w=EC3.W-lado;
    EC3.cx=w/2;EC3.cy=EC3.H*.44;
    EC3.k=Math.min((w*.43)/ECRAIO.conexao,(EC3.H*.56-34)/(ECRAIO.conexao*Math.sin(EC3.pitch)*1600/(1600-ECRAIO.conexao*Math.cos(EC3.pitch))));
    const d=EC3.dpr;ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,EC3.W,EC3.H);
    // estrelas (mexem um pouco quando gira)
    ctx.fillStyle="#efe6dc";
    for(const[x,y,a]of ECEST){ctx.globalAlpha=a*.35;ctx.fillRect(((x+EC3.yaw*.015)%1+1)%1*EC3.W,y*EC3.H,1.1,1.1)}
    // anéis pontilhados
    for(const R of Object.values(ECRAIO))for(let i=0;i<180;i++){const a=i/180*2*Math.PI,p=pr(R*Math.cos(a),0,R*Math.sin(a));
      ctx.globalAlpha=.1+.4*cla((p.f-.75)/.7);ctx.fillRect(p.x-.8,p.y-.8,1.6,1.6)}
    // projeção dos pontos
    const Q={};for(const id in M){const m=M[id],p=pr(m.x,m.y,m.z);Q[id]={...p,r:m.r*p.f*EC3.k}}
    const foco=EC.sel||EC3.hover,viz=new Set(foco?[foco]:[]);
    if(foco)links.forEach(l=>{if(l.a===foco||l.b===foco){viz.add(l.a);viz.add(l.b)}});
    // linhas
    ctx.lineCap="round";
    for(const l of links){const a=Q[l.a],b=Q[l.b],ma=M[l.a],mb=M[l.b];
      const c=pr((ma.x+mb.x)/2*.78,(ma.y+mb.y)/2-70,(ma.z+mb.z)/2*.78),on=foco&&(l.a===foco||l.b===foco);
      ctx.globalAlpha=1;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(c.x,c.y,b.x,b.y);
      ctx.strokeStyle=on?"rgba(255,150,80,.95)":`rgba(240,226,212,${foco?.05:l.vivo?.24:.13})`;ctx.lineWidth=on?1.7:1;ctx.stroke();
      if(l.vivo&&!reduz&&(!foco||on))for(let k=0;k<2;k++){const tt=((t/2800)+l.h+k*.5)%1,q=quad(a,c,b,tt);
        const g=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,9);g.addColorStop(0,"rgba(255,200,150,.95)");g.addColorStop(.3,"rgba(255,120,40,.5)");g.addColorStop(1,"rgba(255,120,40,0)");
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(q.x,q.y,9,0,7);ctx.fill();ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(q.x,q.y,1.8,0,7);ctx.fill()}}
    // pontos, do fundo para a frente
    const ord=Object.keys(Q).sort((x,y)=>Q[y].z-Q[x].z);EC3.pos={};
    for(const id of ord){const q=Q[id],m=M[id],apaga=foco&&!viz.has(id)?.28:1,prof=cla((q.f-.75)/.7);
      // brilho
      const g=ctx.createRadialGradient(q.x,q.y,q.r*.4,q.x,q.y,q.r*(id==="aur"?2.6:2.4));
      g.addColorStop(0,ecRgba(m.c,(id===foco?.6:.38)*apaga));g.addColorStop(1,ecRgba(m.c,0));
      ctx.globalAlpha=1;ctx.fillStyle=g;ctx.beginPath();ctx.arc(q.x,q.y,q.r*(id==="aur"?2.6:2.4),0,7);ctx.fill();
      // corpo
      ctx.fillStyle="#141214";ctx.globalAlpha=.92*apaga;ctx.beginPath();ctx.arc(q.x,q.y,q.r,0,7);ctx.fill();
      ctx.strokeStyle=ecRgba(m.c,.75*apaga);ctx.lineWidth=id===EC.sel?2:1.1;ctx.stroke();
      // esfera de pontos girando
      const pts=id==="aur"?ECESF.g:ECESF.p,sp=(t*(id==="aur"?.00018:.0003))+(m.giro||0),cs=Math.cos(sp),sn=Math.sin(sp),dz=Math.max(.9,q.r*(id==="aur"?.045:.075));
      ctx.fillStyle=id==="aur"?"#ffe3cc":"#f1ebe4";
      for(const[x,y,z]of pts){const Z=x*sn+z*cs;if(Z>.25)continue;const X=x*cs-z*sn,fr=cla((.25-Z)/1.25);
        ctx.globalAlpha=(.12+.88*fr)*apaga*(.55+.45*prof);ctx.fillRect(q.x+X*q.r*.9-dz/2,q.y+y*q.r*.9-dz/2,dz,dz)}
      // luz da situação
      if(m.st){const s=(ECST[m.st]||ECST.nd)[1],lr=Math.max(3.4,q.r*.24),pul=m.st==="ok"&&!reduz?.7+.3*Math.sin(t/420+(m.giro||0)):1;
        ctx.globalAlpha=apaga*pul;ctx.fillStyle=s;ctx.strokeStyle="#121113";ctx.lineWidth=2;ctx.beginPath();ctx.arc(q.x+q.r*.72,q.y-q.r*.72,lr,0,7);ctx.fill();ctx.stroke()}
      if(id===EC.sel){ctx.globalAlpha=.85;ctx.strokeStyle="#fff";ctx.lineWidth=1.4;ctx.setLineDash([3,4]);ctx.beginPath();ctx.arc(q.x,q.y,q.r+6,0,7);ctx.stroke();ctx.setLineDash([])}
      // nome
      const forte=id===foco||id==="aur";
      ctx.globalAlpha=(id==="aur"?1:(.4+.6*prof))*apaga;ctx.fillStyle=forte?"#fff":"#ebe5de";ctx.textAlign="center";
      if(id==="aur"){ctx.font="700 13px Poppins,system-ui,sans-serif";ctx.fillStyle="#ffc9a3";ctx.fillText("A U R I A",q.x,q.y+q.r+22)}
      else{ctx.font=`${forte?600:500} ${(11.5*Math.max(.88,Math.min(1.12,q.f))).toFixed(1)}px Poppins,system-ui,sans-serif`;ctx.fillText(m.nome,q.x,q.y+q.r+15)}
      EC3.pos[id]={x:q.x,y:q.y,r:q.r}}
    ctx.globalAlpha=1};
  // arrastar gira; clique escolhe
  const acha=e=>{const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let m=null,md=1e9;
    for(const id in EC3.pos){const p=EC3.pos[id],dd=Math.hypot(p.x-x,p.y-y);if(dd<Math.max(p.r+7,15)&&dd<md){md=dd;m=id}}return m};
  cv.onpointerdown=e=>{EC3.drag={x:e.clientX,y:e.clientY,mov:0};try{cv.setPointerCapture(e.pointerId)}catch(_){}};
  cv.onpointermove=e=>{const g=EC3.drag;
    if(g){const dx=e.clientX-g.x,dy=e.clientY-g.y;g.mov+=Math.abs(dx)+Math.abs(dy);g.x=e.clientX;g.y=e.clientY;
      if(g.mov>5){cv.classList.add("arrasta");EC3.yaw-=dx*.006;EC3.pitch=Math.max(.22,Math.min(1.25,EC3.pitch+dy*.004))}return}
    const id=acha(e);EC3.hover=id;cv.classList.toggle("mao",!!id);cv.title=id?M[id].nome:""};
  cv.onpointerup=e=>{const g=EC3.drag;EC3.drag=null;cv.classList.remove("arrasta");
    if(g&&g.mov<=5){const id=acha(e);EC.sel=!id||id==="aur"||EC.sel===id?null:id;ecMarca(A)}};
  cv.onpointerleave=()=>{EC3.hover=null;cv.classList.remove("mao")};
  cancelAnimationFrame(EC3.raf);EC3.raf=requestAnimationFrame(frame);   // sempre recomeça: ao atualizar, a tela é nova
}

/* ---------- painel do lado ---------- */
function ecLado(A){
  const n=A.find(x=>x.id===EC.sel);
  if(!n){const c=k=>A.filter(x=>x.st===k).length,g=k=>A.filter(x=>x.g===k).length;
    return`<h3><i style="background:var(--accent);color:var(--accent)"></i>AURIA</h3><div class="ec-grupo" style="color:var(--muted)">o centro de tudo</div>
      <p>Tudo passa por aqui: as áreas guardam os dados na AURIA, os agentes leem e sugerem, e as conexões trazem e levam informação das plataformas.</p>
      <div class="ec-resumo"><div><b>${g("area")}</b><span>áreas</span></div><div><b>${A.length-g("area")-g("conexao")}</b><span>agentes</span></div>
        <div><b>${g("conexao")}</b><span>conexões</span></div>${ecAdm()?`<div><b style="color:${c("erro")?ECST.erro[1]:c("atencao")?ECST.atencao[1]:ECST.ok[1]}">${c("erro")+c("atencao")}</b><span>pedem atenção</span></div>`:""}</div>
      ${!ecAdm()?`<p>Clique num ponto para ver o que ele faz e com quem conversa.</p>`:A.filter(x=>x.st==="erro"||x.st==="atencao").length?`<ul>${A.filter(x=>x.st==="erro"||x.st==="atencao").map(x=>`<li><span class="ec-st" style="--c:${ECST[x.st][1]}">${esc(x.nome)}</span></li>`).join("")}</ul>`:`<p>Nada pedindo atenção agora.</p>`}`}
  const s=ECST[n.st||"ok"]||ECST.nd,nome=id=>id==="aur"?"AURIA":(A.find(x=>x.id===id)||{}).nome;
  const viz=[...new Set([...n.liga,...A.filter(x=>x.liga.includes(n.id)).map(x=>x.id)])].filter(nome);
  return`<h3><i style="background:${ECG[n.g].c}"></i>${esc(n.nome)}</h3>
    <div class="ec-grupo" style="color:${ECG[n.g].c}">${ECG[n.g].n}</div>
    ${n.g==="area"||!ecAdm()?"":`<span class="ec-st" style="--c:${s[1]}">${s[0]}</span>`}
    ${n.desc?`<p>${esc(n.desc)}</p>`:""}
    ${n.info?`<ul>${n.info.map(([k,v])=>`<li>${esc(k)}: <b>${esc(String(v))}</b></li>`).join("")}</ul>`:""}
    ${n.extra?`<p style="font-size:12.5px">${esc(n.extra)}</p>`:""}
    ${viz.length?`<div><div class="ec-grupo" style="color:var(--muted);margin-bottom:6px">Conversa com</div><div class="ec-liga">${viz.map(id=>`<button data-vai="${esc(id)}">${esc(nome(id))}</button>`).join("")}</div></div>`:""}
    ${n.abrir?`<button class="btn primary" id="ecAbrir">Abrir ${esc(n.g==="area"?n.nome:"a tela")}</button>`:ecAdm()?`<p style="font-size:12.5px">Ainda não tem uma tela própria na AURIA.</p>`:""}`;
}

/* ---------- celular: lista por grupos ---------- */
function ecLista(A){
  return`<div class="ec-lista">${Object.entries(ECG).map(([k,g])=>{const l=A.filter(n=>n.g===k);if(!l.length)return"";
    return`<div><h4 style="color:${g.c}">${g.n}</h4>${l.map(n=>{const s=ECST[n.st||"ok"]||ECST.nd;
      return`<button class="ec-it" data-no="${esc(n.id)}"><i style="background:${k==="area"||!ecAdm()?g.c:s[1]}"></i><span><b>${esc(n.nome)}</b><small>${k==="area"||!ecAdm()?esc(n.desc):s[0]}</small></span><span style="flex:none;color:var(--muted)">›</span></button>`}).join("")}</div>`}).join("")}</div>`;
}

/* ---------- tela ---------- */
async function renderEco(){
  if(!(S.perms||[]).length){home();return}
  flushTimers();S.view="eco";S.fichaId=null;renderTop();$("#layer").innerHTML="";ecEstilo();
  const m=$("#main");
  if(!EC.d||Date.now()-EC.em>2*60e3){if(!EC.d)m.innerHTML=`<div class="hx-skel"><i></i><i></i></div>`;await ecCarregar()}
  if(S.view!=="eco")return;
  ecPinta();
}
const ECFILTRO=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="ecVidro" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.05 0.05" numOctaves="1" seed="1" result="ruido"/><feGaussianBlur in="ruido" stdDeviation="2" result="ruidoSuave"/>
  <feDisplacementMap in="SourceGraphic" in2="ruidoSuave" scale="70" xChannelSelector="R" yChannelSelector="B" result="torto"/>
  <feGaussianBlur in="torto" stdDeviation="4"/></filter></svg>`;
function ecPinta(){
  const m=$("#main"),A=ecNos(),cel=innerWidth<760;EC.A=A;
  const leg=!ecAdm()?Object.values(ECG).map(g=>`<span><i style="background:${g.c}"></i>${g.n}</span>`).join(""):Object.values(ECST).map(([t,c])=>`<span><i style="background:${c}"></i>${t}</span>`).join("");
  m.innerHTML=`<div class="ec-top"><div><h1>Eco<span>ssistema</span></h1><p class="sub">Quem conversa com quem na AURIA. ${cel?"Toque num item para ver e abrir.":"Arraste para girar e clique num ponto para abrir."}</p></div>
      ${cel?`<div class="ec-leg">${leg}</div>`:""}${ecAdm()?`<a href="#" id="ecAtualiza">Atualizar</a>`:""}</div>
    ${cel?ecLista(A):`<div class="ec-mapa" id="ecMapa"><div class="ec-tela"><canvas id="ecCv" role="img" aria-label="Mapa 3D do ecossistema da AURIA. A lista completa fica logo abaixo."></canvas>
        <div class="ec-leg ec-vidro">${leg}</div><div class="ec-giro ec-vidro">✋ arraste para girar</div></div>
      <aside class="ec-lado ec-vidro" id="ecLado"></aside></div>
      <details class="ec-mais"><summary>Ver tudo em lista</summary>${ecLista(A)}</details>`}${ECFILTRO}`;
  if($("#ecAtualiza"))$("#ecAtualiza").onclick=e=>{e.preventDefault();EC.em=0;renderEco()};
  if(cel){m.querySelectorAll("[data-no]").forEach(b=>b.onclick=()=>{EC.sel=b.dataset.no;ecModal(A)});return}
  m.querySelectorAll(".ec-mais [data-no]").forEach(b=>b.onclick=()=>{EC.sel=b.dataset.no;ecMarca(A);$("#ecMapa").scrollIntoView({behavior:"smooth",block:"center"})});
  ecMarca(A);ec3d(A);
}
function ecMarca(A){const lado=$("#ecLado");if(!lado)return;
  lado.innerHTML=ecLado(A);
  lado.querySelectorAll("[data-vai]").forEach(b=>b.onclick=()=>{EC.sel=b.dataset.vai==="aur"?null:b.dataset.vai;ecMarca(A)});
  const ab=$("#ecAbrir");if(ab){const n=A.find(x=>x.id===EC.sel);ab.onclick=()=>n&&n.abrir()}}
function ecModal(A){const n=A.find(x=>x.id===EC.sel);if(!n)return;
  const w=modal(`<div class="ec-lado ec-solto">${ecLado(A)}</div><div class="foot"><span class="spacer"></span><button class="btn ghost" id="ecX">Fechar</button></div>`);
  $("#ecX",w).onclick=()=>w.remove();
  const ab=$("#ecAbrir",w);if(ab)ab.onclick=()=>{w.remove();n.abrir()};
  w.querySelectorAll("[data-vai]").forEach(b=>b.onclick=()=>{w.remove();if(b.dataset.vai!=="aur"){EC.sel=b.dataset.vai;ecModal(A)}});
}

/* ---------- aba no topo (todos, no computador) ---------- */
(()=>{
  const tabs=$("#tabs");if(!tabs)return;
  const b=document.createElement("button");b.dataset.tab="eco";b.textContent="Ecossistema";b.className="hidden";tabs.appendChild(b);
  tabs.addEventListener("click",e=>{if(e.target.closest('[data-tab="eco"]')){e.preventDefault();e.stopImmediatePropagation();window.scrollTo(0,0);renderEco()}},true);
  const orig=renderTop;
  renderTop=function(){orig();const bt=tabs.querySelector('[data-tab="eco"]');if(!bt)return;
    bt.classList.toggle("hidden",!(S.loaded&&(S.perms||[]).length));
    if(S.view==="eco")tabs.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x===bt)))};
  let t=0;addEventListener("resize",()=>{clearTimeout(t);t=setTimeout(()=>{if(S.view==="eco"&&(innerWidth<760)!==!$("#ecMapa"))ecPinta()},200)});
})();
