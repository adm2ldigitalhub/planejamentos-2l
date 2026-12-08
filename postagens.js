/* =================== POSTAGENS (controle semanal da social media) ===================
   Uma linha por cliente, caixinhas para ticar artes e vídeos postados na semana, estoque de "prontos",
   produção do mês e resumos por dia e por responsável. Trazido do "Controle de Postagens" da social media.
   Clientes: os ativos e em iniciação do Core. A meta de cada um vem do pacote (artes/vídeos por mês) até alguém configurar.
   Acesso: permissão "postagens". Tabelas: post_clientes, post_marcas, post_prontos.
   ClickUp: cada cliente pode ser ligado a uma lista; a função "clickup" traz as tarefas (guardadas 5 min para todos; "Atualizar" busca de novo). */

const PT_INICIO="2026-12-07";   // segunda-feira em que o controle começou (antes disso nada conta como atrasado)
const PT_DN=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"],PT_MES=["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const PT_MESN=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const PT_NOME={arte:["arte","artes"],video:["vídeo","vídeos"]};
const PT={ok:false,cfg:{},marcas:[],prontos:[],wk:null,fResp:"todos",fSt:"todos",busca:"",ocultos:false,eu:"",modo:"sem",mes:null,cu:{estado:"",listas:null,tarefas:[],erro:""}};

/* ---------- datas ---------- */
const ptIso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const ptParse=s=>{const[a,b,c]=String(s).split("-").map(Number);return new Date(a,(b||1)-1,c||1)};
const ptDow=d=>(d.getDay()+6)%7;
const ptAdd=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const ptMonday=d=>ptAdd(new Date(d.getFullYear(),d.getMonth(),d.getDate()),-ptDow(d));
const ptCurMon=()=>ptMonday(new Date());
const ptDias=(a,b)=>Math.round((ptParse(b)-ptParse(a))/864e5);
const ptPlural=(n,a,b)=>`${n} ${n===1?a:b}`;
const ptMesDe=day=>String(day).slice(0,7);
const ptMesAnterior=mS=>{const d=ptParse(mS);return ptIso(new Date(d.getFullYear(),d.getMonth()-1,1))};
const ptDM=d=>{const x=ptParse(d);return`${pad(x.getDate())}/${pad(x.getMonth()+1)}`};
/* ---------- pacote do cliente pelo vencimento ----------
   Vence 30: pacote = mês do dia 1 ao último dia; o ideal é postar tudo dentro do mês.
   Vence 20: pacote = do dia 21 do mês anterior ao dia 20; pode passar até uma semana
             (ex.: artes de Natal e Ano Novo contam para o pacote que fecha 20/12).
   Vence 10: paga o mês anterior; pacote = mês do dia 1 ao último dia, e dá para terminar até o dia 10 do mês seguinte.
   O pacote tem o nome do mês em que fecha (aaaa-mm). */
const ptMesSeg=(id,n)=>{const[a,b]=id.split("-").map(Number);const d=new Date(a,b-1+n,1);return`${d.getFullYear()}-${pad(d.getMonth()+1)}`};
const ptUltimo=(a,m)=>new Date(a,m,0).getDate();
function ptCicloRegra(venc){venc=+venc||30;if(venc>=28)return{tipo:"mes",folga:0};if(venc<=10)return{tipo:"mes",folga:venc};return{tipo:"dia",dia:venc,folga:7}}
function ptCicloPorId(venc,id){
  const r=ptCicloRegra(venc),[a,m]=id.split("-").map(Number);let S,E;
  if(r.tipo==="mes"){S=`${id}-01`;E=`${id}-${pad(ptUltimo(a,m))}`}
  else{E=`${id}-${pad(Math.min(r.dia,ptUltimo(a,m)))}`;const pv=ptMesSeg(id,-1),[pa,pm]=pv.split("-").map(Number);S=ptIso(ptAdd(ptParse(`${pv}-${pad(Math.min(r.dia,ptUltimo(pa,pm)))}`),1))}
  return{id,S,E,limite:ptIso(ptAdd(ptParse(E),r.folga)),folga:r.folga,venc:+venc||30};
}
function ptCicloDoDia(venc,day){const r=ptCicloRegra(venc),id=String(day).slice(0,7);if(r.tipo==="mes")return ptCicloPorId(venc,id);
  return ptCicloPorId(venc,+String(day).slice(8,10)<=r.dia?id:ptMesSeg(id,1))}
const ptCicloTxt=k=>`${ptDM(k.S)} a ${ptDM(k.E)}`;


/* ---------- dados ---------- */
const PDB=(()=>{
  if(!store.demo){
    const sb=store.sb,ok=({data,error})=>{if(error)throw error;return data};
    return{
      async eu(){const{data}=await sb.auth.getSession();return data.session?.user?.email||""},
      async config(){return ok(await sb.from("post_clientes").select("*"))},
      async salvarConfig(r){return ok(await sb.from("post_clientes").upsert({...r,atualizado_em:new Date().toISOString()}).select().single())},
      async marcas(){return ok(await sb.from("post_marcas").select("*").gte("dia",PT_INICIO).order("em").limit(20000))},
      async addMarca(m){return ok(await sb.from("post_marcas").insert(m).select().single())},
      async rmMarca(id){ok(await sb.from("post_marcas").delete().eq("id",id))},
      async prontos(){return ok(await sb.from("post_prontos").select("*").gte("mes",PT_INICIO.slice(0,7)).order("em").limit(20000))},
      async addPronto(p){return ok(await sb.from("post_prontos").insert(p).select().single())},
      async rmPronto(id){ok(await sb.from("post_prontos").delete().eq("id",id))},
      async ligar(rows){return ok(await sb.from("post_clientes").upsert(rows).select())},
      async clickup(body){const{data,error}=await sb.functions.invoke("clickup",{body});
        if(error){let m=error.message||"";try{const j=await error.context.json();m=j.erro||j.error||m}catch(_){}throw new Error(m)}
        if(data?.erro)throw new Error(data.erro);return data}
    };
  }
  const K="postagens-demo";
  const db=()=>{try{return JSON.parse(localStorage.getItem(K))||{c:{},m:[],p:[]}}catch(e){return{c:{},m:[],p:[]}}};
  const put=x=>{try{localStorage.setItem(K,JSON.stringify(x))}catch(e){}};
  return{
    async eu(){return"voce@demo"},
    async config(){return Object.values(db().c)},
    async salvarConfig(r){const x=db();x.c[r.client_id]={...(x.c[r.client_id]||{}),...r};put(x);return x.c[r.client_id]},
    async marcas(){return db().m},
    async addMarca(m){const x=db();m={...m,id:rid("m"),em:new Date().toISOString()};x.m.push(m);put(x);return m},
    async rmMarca(id){const x=db();x.m=x.m.filter(o=>o.id!==id);put(x)},
    async prontos(){return db().p},
    async addPronto(p){const x=db();p={...p,id:rid("p"),em:new Date().toISOString()};x.p.push(p);put(x);return p},
    async rmPronto(id){const x=db();x.p=x.p.filter(o=>o.id!==id);put(x)},
    async ligar(rows){const x=db();for(const r of rows)x.c[r.client_id]={...(x.c[r.client_id]||{configurado:false}),...r};put(x);return rows.map(r=>x.c[r.client_id])},
    async clickup(body){   // demonstração: listas e tarefas de mentira
      if(body.acao==="modelo")return{lista:{id:body.lista,nome:"JOCA MULTIMARCAS"},pasta:{id:"F1",nome:"POSTS"},espaco:{id:"E1",nome:"PRODUÇÃO"},
        status:["raiz","pendente","para revisão","postado"],views:[{nome:"Lista",tipo:"list"},{nome:"Quadro",tipo:"board"},{nome:"Calendário",tipo:"calendar"},{nome:"Gantt",tipo:"gantt"},{nome:"🎨 Artes",tipo:"board"},{nome:"🎬 Vídeos",tipo:"board"},{nome:"Tabela",tipo:"table"}],
        tags:["• arte","• vídeo","dezembro"],membros:[{id:10,nome:"Camila Souza"},{id:11,nome:"Bruna"},{id:12,nome:"Vitória"},{id:13,nome:"Gabriel"},{id:14,nome:"Lucas"}],modelos:[{id:"t-123",nome:"MODELO POSTS"}],sugestao:{arte:[10,11],video:[10,13]}};
      if(body.acao==="trocar"){window.__cuoTroca=body;return{alteradas:6,avisos:[]}}
      if(body.acao==="apagar"){window.__cuoApagar=body;return body.confirmar?{ok:true}:{nome:"LISTA DEMO",tarefas:16}}
      if(body.acao==="criar"){await new Promise(r=>setTimeout(r,500));if(/existe/i.test(body.nome)&&!body.mesmoAssim)return{existe:{id:"Lold",nome:body.nome,url:"#"}};
        window.__cuoUltimo=body;return{lista:{id:"Lnovo"+Date.now(),nome:body.nome,url:"#"},pasta:"POSTS",views:["Lista","Quadro","Calendário","Artes","Vídeos"],criadas:body.artes+body.videos,total:body.artes+body.videos,avisos:[]}}
      if(body.acao==="listas")return{listas:S.clients.map((c,i)=>({id:"L"+i,nome:c.name,pasta:"Clientes",espaco:"Social media",equipe:"2L"})).concat([{id:"Lx",nome:"Interno",pasta:"",espaco:"Geral",equipe:"2L"}])};
      const ag=Date.now(),d=864e5;return{tarefas:(body.listas||[]).flatMap(l=>[
        {id:l+"a",lista:l,nome:"Arte: promoção da semana",url:"#",status:"em produção",cor:"#f9d900",tipo:"custom",prazo:ag-d,feito:null,responsaveis:["Camila Souza","Lucas","Vitória"],tags:["• arte"]},
        {id:l+"v",lista:l,nome:"VIDEO 01",url:"#",status:"raiz",cor:"#ccc",tipo:"open",prazo:null,feito:null,responsaveis:["Camila Souza","Gabriel","Vitória"],tags:["• vídeo"]},
        {id:l+"b",lista:l,nome:"Reels: bastidores",url:"#",status:"a fazer",cor:"#d3d3d3",tipo:"open",prazo:ag+2*d,feito:null,responsaveis:[],tags:["vídeo"]},
        {id:l+"c",lista:l,nome:"Carrossel: dicas",url:"#",status:"postado",cor:"#6bc950",tipo:"closed",prazo:ag-2*d,feito:ag-d,responsaveis:["Bruna"],tags:[]}])}}
  };
})();
async function ptCarregar(){
  const[cfg,m,p,eu]=await Promise.all([PDB.config(),PDB.marcas(),PDB.prontos(),PDB.eu()]);
  PT.cfg=Object.fromEntries(cfg.map(r=>[r.client_id,r]));PT.marcas=m;PT.prontos=p;PT.eu=eu;PT.ok=true;
  ptClickupTarefas();
}

/* ---------- meta de cada cliente ----------
   Sem configuração: usa o pacote do Core (artes e vídeos por mês) dividido por semana. */
function ptMetaPadrao(qtd){qtd=+qtd||0;if(!qtd)return null;const sem=Math.max(1,Math.round(qtd/4.3));return{min:sem,per:"sem",mensal:qtd}}
function ptClientes(){
  return S.clients.filter(c=>["ativo","onboarding"].includes(stOf(c))).map(c=>{
    const k=PT.cfg[c.id];
    const base={id:c.id,nome:c.name,resp:k?.resp||"",obs:k?.obs||"",arte:ptMetaPadrao(c.arts),video:ptMetaPadrao(c.videos),inicio:PT_INICIO,padrao:true,oculto:!!k?.oculto,
      clickup:k?.clickup_list||"",clickupNome:k?.clickup_nome||"",venc:+c.due_day||null};
    // linha criada só para ligar o ClickUp (configurado=false) continua usando a meta do pacote
    return k&&k.configurado!==false?{...base,arte:k.arte,video:k.video,inicio:k.inicio||PT_INICIO,padrao:false}:base;
  });
}
const ptMarcasDe=(cid,tipo)=>PT.marcas.filter(m=>m.client_id===cid&&m.tipo===tipo).map(m=>({...m,d:m.dia})).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
// a que pacote cada postagem conta: o escolhido ao marcar; se ficou no automático, o pacote da data.
// Na folga logo depois do fechamento (até 7 dias no vence 20, até dia 10 no vence 10), conta para o pacote que fechou se ele ainda não estava completo.
function ptPacotesDe(c,tipo){
  const k=c.id+"|"+tipo;PT._pac=PT._pac||{};if(PT._pac[k])return PT._pac[k];
  const meta=c[tipo]&&c[tipo].mensal||0,cont={},map={};
  for(const m of ptMarcasDe(c.id,tipo)){let id=m.pacote;
    if(!id){const cur=ptCicloDoDia(c.venc,m.d),ant=ptCicloPorId(c.venc,ptMesSeg(cur.id,-1));id=m.d<=ant.limite&&meta&&(cont[ant.id]||0)<meta?ant.id:cur.id}
    map[m.id]=id;cont[id]=(cont[id]||0)+1}
  return PT._pac[k]=map;
}
const ptProntosDe=(mes,cid,tipo)=>PT.prontos.filter(p=>p.client_id===cid&&p.tipo===tipo&&p.mes===mes);

/* ---------- regra da semana (igual ao controle da social media) ---------- */
// W = segunda-feira da semana olhada. Postagem com data futura = programada (conta na semana da data).
const ptHoje=()=>ptIso(new Date());
const ptStartMon=()=>{const c=ptCurMon(),a=ptMonday(ptParse(PT_INICIO));return c<a?a:c};
function ptRef(W=PT.wk){const c=ptCurMon().getTime(),w=W.getTime();if(w===c){const t=new Date();return{day:ptIso(t),passEnd:ptIso(t),cur:true}}if(w<c)return{day:ptIso(ptAdd(W,6)),passEnd:ptIso(ptAdd(W,7))};return{day:ptIso(W),passEnd:ptIso(W),fut:true}}
function ptPeriodo(per,day){const d=ptParse(day);if(per==="mes"){const S=new Date(d.getFullYear(),d.getMonth(),1),E=new Date(d.getFullYear(),d.getMonth()+1,0);return[ptIso(S),ptIso(E)]}
  if(per==="quinz"){const k=Math.floor(ptDias(PT_INICIO,day)/14);const S=ptAdd(ptParse(PT_INICIO),k*14);return[ptIso(S),ptIso(ptAdd(S,13))]}const S=ptMonday(d);return[ptIso(S),ptIso(ptAdd(S,6))]}
function ptPeriodoAnterior(per,S){const s=ptParse(S);if(per==="mes"){const P=new Date(s.getFullYear(),s.getMonth()-1,1);return[ptIso(P),ptIso(ptAdd(s,-1))]}const n=per==="quinz"?14:7;return[ptIso(ptAdd(s,-n)),ptIso(ptAdd(s,-1))]}
function ptLinha(c,tipo,W=PT.wk){
  const cfg=c[tipo];if(!cfg)return null;
  const r=ptRef(W),wkS=ptIso(W),wkE=ptIso(ptAdd(W,6));
  const tsAll=ptMarcasDe(c.id,tipo),ts=tsAll.filter(t=>t.d<=wkE),inWeek=ts.filter(t=>t.d>=wkS);
  const ini=c.inicio&&c.inicio>PT_INICIO?c.inicio:PT_INICIO;
  const ciclo=ptCicloDoDia(c.venc,r.day),pac=ptPacotesDe(c,tipo),mId=ciclo.id,pmId=ptMesSeg(mId,-1);
  const mesN=(r.fut||r.cur?tsAll:ts).filter(t=>pac[t.id]===mId).length;
  const prN=ptProntosDe(mId,c.id,tipo).length,prP=ptProntosDe(pmId,c.id,tipo).length;
  const sobra=Math.max(0,prP-tsAll.filter(t=>pac[t.id]===pmId).length);
  const estoque=Math.max(0,sobra+prN-mesN);
  const aMais=cfg.mensal?mesN+estoque-cfg.mensal:null;
  const prod={pr:prN,estoque,aMais,mId,ciclo,depois:r.fut?0:tsAll.filter(t=>t.d>wkE).length};
  if(wkE<ini)return{tipo,pre:true,feitos:0,inWeek:[],inP:[],need:0,prevDef:0,atras:0,faltam:0,boxes:0,st:"ok",mesN,cfg,fut:true,...prod,ini};
  if(cfg.livre)return{tipo,livre:true,feitos:inWeek.length,inWeek,inP:inWeek,st:"ok",faltam:0,atras:0,boxes:0,need:0,prevDef:0,mesN,cfg,fut:r.fut,...prod};
  const min=Math.max(1,+cfg.min||1),max=Math.max(min,+cfg.max||min),per=cfg.per||"sem";
  // "por mês" segue o pacote do cliente (vencimento), não o mês do calendário
  const[S,E]=per==="mes"?[ciclo.S,ciclo.E]:ptPeriodo(per,r.day),inP=ts.filter(t=>t.d>=S&&t.d<=E);
  const total=ptDias(S,E)+1,passed=r.fut?0:Math.max(0,Math.min(total,ptDias(S,r.passEnd)));
  const expected=Math.floor(min*passed/total);
  const[PS,PE]=per==="mes"?(k=>[k.S,k.E])(ptCicloPorId(c.venc,pmId)):ptPeriodoAnterior(per,S);
  const prevDef=PS>=ini?Math.max(0,min-ts.filter(t=>t.d>=PS&&t.d<=PE).length):0;
  const feitos=inP.length,need=min+prevDef;
  const atras=Math.max(0,prevDef+expected-feitos),faltam=Math.max(0,need-feitos);
  return{tipo,per,min,max,feitos,inWeek,inP,need,prevDef,atras,faltam,boxes:max+prevDef,st:atras>0?"late":faltam>0?"pend":"ok",mesN,cfg,S,E,fut:r.fut,...prod};
}
function ptCliente(c,W=PT.wk){const a=ptLinha(c,"arte",W),v=ptLinha(c,"video",W),ls=[a,v].filter(Boolean);
  return{c,a,v,st:!ls.length?"zero":ls.every(l=>l.pre)?"pre":ls.some(l=>l.st==="late")?"late":ls.some(l=>l.st==="pend")?"pend":"ok"}}
const ptFreq=l=>{if(l.livre)return"ilimitado";const q=l.max>l.min?`${l.min} a ${l.max}`:l.min;return l.per==="quinz"?`${q} a cada 15 dias`:l.per==="mes"?`${q} por mês`:`${q} por semana`};
// números do mês inteiro (visão Mês, produção e resumo)
// id = pacote (aaaa-mm do mês em que fecha)
function ptMesStat(c,tipo,id){
  const cfg=c[tipo];if(!cfg)return null;
  const ciclo=ptCicloPorId(c.venc,id),pv=ptMesSeg(id,-1),pac=ptPacotesDe(c,tipo),ts=ptMarcasDe(c.id,tipo);
  const inM=ts.filter(t=>pac[t.id]===id),post=inM.length,prog=inM.filter(t=>t.d>ptHoje()).length,postP=ts.filter(t=>pac[t.id]===pv).length;
  const prN=ptProntosDe(id,c.id,tipo).length,prP=ptProntosDe(pv,c.id,tipo).length;
  const estoque=Math.max(0,Math.max(0,prP-postP)+prN-post),mensal=cfg.livre?null:(cfg.mensal||null);
  return{tipo,post,prog,estoque,mensal,pr:prN,aMais:mensal?post+estoque-mensal:null,falta:mensal?Math.max(0,mensal-post):0,livre:!!cfg.livre,ciclo};
}
const ptSemanasDoMes=m=>{const last=new Date(m.getFullYear(),m.getMonth()+1,0),out=[];for(let w=ptMonday(m);w<=last;w=ptAdd(w,7))out.push(w);return out};
function ptSemanaRefDoMes(){const cm=ptCurMon(),ws=ptSemanasDoMes(PT.mes);if(ws.some(w=>w.getTime()===cm.getTime()))return cm;return ws[0]>cm?ws[0]:ws[ws.length-1]}
const ptCap=s=>s.charAt(0).toUpperCase()+s.slice(1);

/* ---------- tela ---------- */
function ptEstilo(){if($("#pt-style"))return;const st=document.createElement("style");st.id="pt-style";st.textContent=`
  .pt-wk{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.pt-wk b{font-size:16px;padding:0 6px;white-space:nowrap}
  .pt-seg{display:inline-flex;border:1px solid var(--line);border-radius:10px;overflow:hidden;margin-right:4px}
  .pt-seg button{padding:7px 14px;border:0;background:var(--surface);color:var(--text);font-weight:700;cursor:pointer}.pt-seg button[aria-pressed="true"]{background:var(--text);color:var(--bg)}
  .pt-sum{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(4,minmax(0,1fr));gap:10px;margin:14px 0}
  @media(max-width:900px){.pt-sum{grid-template-columns:repeat(2,minmax(0,1fr))}.pt-sum .big{grid-column:1/-1}}
  .pt-box{border:1px solid var(--line);background:var(--surface);border-radius:14px;padding:12px 14px}
  .pt-box .n{font-size:clamp(26px,3.4vw,40px);font-weight:800;line-height:1;font-variant-numeric:tabular-nums}.pt-box .l{font-size:13px;color:var(--muted);margin-top:4px}
  .pt-box.big{display:flex;flex-wrap:wrap;gap:6px 26px;align-items:end;background:var(--text);color:var(--bg);border-color:var(--text)}.pt-box.big .l{color:inherit;opacity:.7}
  .pt-box.r .n{color:#d93025}.pt-box.g .n{color:#2e9e5b}
  .pt-alert{padding:10px 14px;border-radius:12px;font-weight:500;margin-bottom:12px;background:var(--surface2)}
  .pt-alert.bad{background:color-mix(in srgb,#d93025 14%,transparent)}.pt-alert.bad b{color:#d93025}.pt-alert.good{background:color-mix(in srgb,#2e9e5b 14%,transparent)}
  .pt-alert.info{background:color-mix(in srgb,#0a5cff 12%,transparent)}
  .pt-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}
  .pt-chip{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer;font-weight:600}
  .pt-chip[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}.pt-chip .k{opacity:.7;margin-left:4px}
  .pt-sheet{border:1px solid var(--line);border-radius:14px;background:var(--surface)}
  .pt-row{display:grid;grid-template-columns:minmax(170px,1.2fr) minmax(200px,1.2fr) minmax(200px,1.2fr) minmax(160px,1fr);gap:12px;align-items:center;padding:10px 14px;border-top:1px solid var(--line)}
  .pt-row.hd{border-top:0;background:var(--surface2);font-size:13px;color:var(--muted);font-weight:700;border-radius:14px 14px 0 0}
  .pt-row.late{background:linear-gradient(90deg,color-mix(in srgb,#d93025 12%,transparent),transparent 55%)}
  .pt-nm{display:flex;flex-direction:column;align-items:flex-start;gap:3px}.pt-nm .cn{font-weight:700;background:none;border:0;padding:0;text-align:left;font-size:15px;color:var(--text);cursor:pointer}.pt-nm .cn:hover{text-decoration:underline}
  .pt-nm small{color:var(--muted);font-size:12px}.pt-resp{font-size:12px;font-weight:700;padding:1px 8px;border-radius:999px;background:var(--surface2);color:var(--muted)}
  .pt-cfg{font-size:11px;font-weight:700;color:#c99a00}
  .pt-ln{display:flex;flex-direction:column;gap:4px}.pt-bx{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
  .pt-t{width:32px;height:32px;border-radius:8px;border:2px solid color-mix(in srgb,var(--text) 30%,transparent);background:var(--bg);display:grid;place-items:center;font-weight:800;font-size:15px;padding:0;color:transparent;cursor:pointer}
  .pt-t.opt{border-style:dashed;border-color:color-mix(in srgb,var(--text) 22%,transparent)}
  .pt-t.lt{border-color:#d93025;background:color-mix(in srgb,#d93025 14%,transparent)}
  .pt-t.on{background:#0a5cff;border-color:#0a5cff;color:#fff}.video .pt-t.on{background:var(--text);border-color:var(--text);color:var(--bg)}
  .pt-t.prog{border:2px dashed #0a5cff;background:color-mix(in srgb,#0a5cff 12%,transparent);color:#0a5cff;font-size:13px}
  .video .pt-t.prog{border-color:var(--text);background:var(--surface2);color:var(--text)}
  .pt-t:disabled{cursor:default;opacity:.6}.pt-t.plus{border-style:dashed;color:var(--muted);font-size:17px}
  .pt-more{font-weight:800;font-size:13px;color:var(--muted)}.pt-meta{font-size:12px;color:var(--muted)}.pt-meta b{color:#d93025}
  .pt-none{font-size:13px;color:var(--muted)}
  .pt-pr{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:12px}
  .pt-stk{font-weight:700;padding:2px 8px;border-radius:999px;background:var(--surface2);color:var(--muted);white-space:nowrap}
  .pt-stk.has{background:color-mix(in srgb,#2e9e5b 16%,transparent);color:#2e9e5b}.pt-stk.nada{background:color-mix(in srgb,#ffb400 20%,transparent);color:#a77800}
  .pt-mb{padding:3px 10px;border-radius:999px;border:1px dashed color-mix(in srgb,var(--text) 35%,transparent);background:var(--bg);font-size:12px;font-weight:700;color:var(--muted);cursor:pointer}
  .pt-mb:hover{border-color:#2e9e5b;color:#2e9e5b}
  .pt-mais{color:#2e9e5b;font-weight:700}.pt-falta{color:#d93025;font-weight:700}.pt-ok2{color:var(--muted)}
  .pt-np{display:block;margin-top:4px;font-size:12px;color:#a77800;font-weight:600}
  .pt-pill{display:inline-block;padding:4px 10px;border-radius:10px;font-size:13px;font-weight:700}
  .pt-pill.late{background:#d93025;color:#fff}.pt-pill.pend{background:color-mix(in srgb,#ffb400 22%,transparent);color:#a77800}
  .pt-pill.ok{background:color-mix(in srgb,#2e9e5b 16%,transparent);color:#2e9e5b}.pt-pill.zero{background:var(--surface2);color:var(--muted)}
  .pt-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--muted);margin-top:10px}.pt-legend span{display:inline-flex;gap:6px;align-items:center}
  .pt-legend i{width:16px;height:16px;border-radius:5px;display:inline-block;border:2px solid color-mix(in srgb,var(--text) 30%,transparent)}
  .pt-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start}@media(max-width:900px){.pt-two{grid-template-columns:1fr}}
  .pt-tw{border:1px solid var(--line);border-radius:14px;overflow:auto;background:var(--surface)}
  .pt-tw table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:14px}
  .pt-tw th,.pt-tw td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
  .pt-tw th:first-child,.pt-tw td:first-child{text-align:left}.pt-tw th{font-size:12px;color:var(--muted);background:var(--surface2)}.pt-tw td.l{text-align:left;white-space:normal}
  .pt-red{color:#d93025;font-weight:700}.pt-bar{display:inline-block;height:8px;border-radius:4px;background:#0a5cff;vertical-align:middle;margin-right:6px}.pt-bar.v{background:var(--text)}
  .pt-g4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}@media(max-width:520px){.pt-g4{grid-template-columns:repeat(2,minmax(0,1fr))}}
  .pt-grp{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:10px 0}.pt-grp legend{font-weight:700;padding:0 6px}
  .pt-mt{max-height:70vh}.pt-mt table{min-width:760px}.pt-mt th{position:sticky;top:0;z-index:1;text-align:left;line-height:1.2}.pt-mt th small{display:block;font-weight:500}
  .pt-mt td{text-align:left!important;vertical-align:top;white-space:normal}.pt-mt td:first-child,.pt-mt th:first-child{position:sticky;left:0;background:var(--surface);z-index:1;min-width:150px}
  .pt-mt th:first-child{background:var(--surface2);z-index:2}.pt-mt tr.late td:first-child{box-shadow:inset 4px 0 0 #d93025}.pt-mt th.cw{color:var(--text)}
  .pt-wc{display:flex;flex-direction:column;gap:3px;width:100%;background:none;border:0;padding:0;text-align:left;cursor:pointer;color:inherit}
  .pt-mc{display:inline-block;font-size:12px;font-weight:700;padding:2px 8px;border-radius:7px;white-space:nowrap}
  .pt-mc.ok{background:color-mix(in srgb,#2e9e5b 16%,transparent);color:#2e9e5b}.pt-mc.pend{background:color-mix(in srgb,#ffb400 22%,transparent);color:#a77800}
  .pt-mc.late{background:#d93025;color:#fff}.pt-mc.fut{background:var(--surface2);color:var(--muted)}
  .pt-tot{font-size:12px;line-height:1.5;white-space:nowrap!important}
  .pt-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.pt-cal .h{font-size:12px;font-weight:700;color:var(--muted);text-align:center}
  .pt-cal .d{border:1px solid var(--line);border-radius:10px;padding:6px 8px;min-height:60px;font-size:12px;display:flex;flex-direction:column;gap:2px;background:var(--surface)}
  .pt-cal .d.out{opacity:.4}.pt-cal .d.td{border:2px solid var(--text)}.pt-cal .d b{font-size:14px}.pt-cal .ca{color:#0a5cff;font-weight:700}.pt-cal .cv{font-weight:700}
  .pt-rs{margin-top:18px;border:1px solid var(--line);border-radius:14px;padding:14px;background:var(--surface)}
  .pt-rs pre{white-space:pre-wrap;font:14px/1.55 inherit;background:var(--surface2);border-radius:10px;padding:12px;margin:0;max-height:460px;overflow:auto}
  .pt-tl{list-style:none;margin:8px 0 0;padding:0;border-top:1px solid var(--line)}
  .pt-tl li{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--line);font-size:14px}
  .pt-tl .pg{color:#0a5cff;font-weight:700}.pt-tl .po{color:#2e9e5b;font-weight:700}
  .pt-x{width:36px;height:36px;border:0;background:none;color:var(--muted);font-size:18px;border-radius:8px;cursor:pointer}.pt-x:hover{color:#d93025;background:var(--surface2)}
  .pt-dr{display:flex;gap:8px;margin-bottom:8px;align-items:center}
  @media(max-width:760px){.pt-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"nm av" "ar vi";padding:12px}.pt-row.hd{display:none}
    .pt-nm{grid-area:nm}.pt-av{grid-area:av;justify-self:end;text-align:right}.arte{grid-area:ar}.video{grid-area:vi}
    .pt-ln:before{content:attr(data-l);font-size:12px;font-weight:700;color:var(--muted)}}
  @media(max-width:420px){.pt-row{grid-template-areas:"nm av" "ar ar" "vi vi"}}`;document.head.appendChild(st)}

function ptCelula(cid,l,tipo){
  const rot=tipo==="arte"?"Artes":"Vídeos";
  if(!l)return`<div class="pt-ln ${tipo}" data-l="${rot}"><span class="pt-none">Não tem</span></div>`;
  if(l.pre)return`<div class="pt-ln ${tipo}" data-l="${rot}"><span class="pt-none">Controle começa em ${ptDM(l.ini)}</span></div>`;
  let b="";const TD=ptHoje();
  if(l.livre)b=`<span class="pt-more">${l.feitos} na semana</span><button class="pt-t plus" data-c="${cid}" data-t="${tipo}" data-a="1" title="Marcar ou programar ${PT_NOME[tipo][0]}">+</button>`;
  else{const sorted=l.inP.slice().sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
    for(let i=0;i<l.boxes;i++){const on=i<l.feitos,tk=on?sorted[i]:null,pg=tk&&tk.d>TD;
      const cls=on?(pg?"prog":"on"):i>=l.need?"opt":i<l.feitos+l.atras?"lt":"";
      const tt=tk?`${pg?"Programado para":"Postado em"} ${ptDM(tk.d)}`:"Marcar como postado ou programar";
      b+=`<button class="pt-t ${cls}" data-c="${cid}" data-t="${tipo}" data-a="1" title="${tt}" aria-label="${PT_NOME[tipo][0]}: ${tt}">${pg?ptParse(tk.d).getDate():"✓"}</button>`}
    if(l.feitos>l.boxes)b+=`<span class="pt-more">+${l.feitos-l.boxes}</span>`;
    if(l.feitos>=l.boxes)b+=`<button class="pt-t plus" data-c="${cid}" data-t="${tipo}" data-a="1" title="Marcar ${PT_NOME[tipo][0]} extra">+</button>`}
  let m=ptFreq(l);if(l.cfg.mensal)m+=` · pacote ${l.mesN}/${l.cfg.mensal} até ${ptDM(l.ciclo.E)}`;
  if(l.depois)m+=` · ${l.depois} programado${l.depois>1?"s":""} p/ depois`;
  if(l.prevDef)m+=` · <b>+${l.prevDef} ${l.per==="mes"?"do mês passado":l.per==="quinz"?"da quinzena passada":"da semana passada"}</b>`;
  let pr=`<span class="pt-stk ${l.estoque?"has":l.faltam?"nada":""}">${l.estoque} ${l.estoque===1?"pronto":"prontos"}</span>`;
  pr+=`<button class="pt-mb" data-p="add" data-c="${cid}" data-t="${tipo}" data-m="${l.mId}" title="Marcar ${PT_NOME[tipo][0]} pronto">+ pronto</button>`+(l.pr?`<button class="pt-mb" data-p="rm" data-c="${cid}" data-t="${tipo}" data-m="${l.mId}" title="Desfazer o último pronto">−</button>`:"");
  if(l.aMais!=null)pr+=l.aMais>0?`<span class="pt-mais">+${l.aMais} a mais no pacote</span>`:l.aMais<0?`<span class="pt-falta">falta produzir ${-l.aMais}</span>`:`<span class="pt-ok2">pacote produzido</span>`;
  return`<div class="pt-ln ${tipo}" data-l="${rot}"><div class="pt-bx">${b}</div><span class="pt-meta">${m}</span><div class="pt-pr">${pr}</div></div>`;
}
function ptAviso(x){if(x.st==="zero")return`<span class="pt-pill zero">Sem postagem</span>`;if(x.st==="pre")return`<span class="pt-pill zero">Ainda não começou</span>`;
  const ls=[x.a,x.v].filter(Boolean),np=ls.filter(l=>l.faltam>l.estoque),npT=np.length?`<span class="pt-np">Sem material pronto: ${np.map(l=>ptPlural(l.faltam-l.estoque,...PT_NOME[l.tipo])).join(" e ")}</span>`:"";
  if(x.st==="late")return`<span class="pt-pill late">Atrasado: ${ls.filter(l=>l.atras).map(l=>ptPlural(l.atras,...PT_NOME[l.tipo])).join(" e ")}</span>`+npT;
  if(x.st==="pend")return`<span class="pt-pill pend">Falta: ${ls.filter(l=>l.faltam).map(l=>ptPlural(l.faltam,...PT_NOME[l.tipo])).join(" e ")}</span>`+npT;
  return`<span class="pt-pill ok">Em dia ✓</span>`}
function ptPrazoTxt(k,TD){const d=ptDias(TD,k.E);
  return`${ptCicloTxt(k)}${d>=0?` <span class="${d<=5?"pt-red":"hint"}">(${d===0?"fecha hoje":d===1?"fecha amanhã":`faltam ${d} dias`})</span>`:k.folga&&TD<=k.limite?` <span class="pt-red">(fechou; folga até ${ptDM(k.limite)})</span>`:` <span class="hint">(fechado)</span>`}`}
// pacotes que fecham nos próximos 7 dias (ou estão na folga) e ainda têm postagem faltando
function ptFechandoHTML(xs,TD){
  const ls=xs.filter(x=>{const f=(x.ma?x.ma.falta:0)+(x.mv?x.mv.falta:0);return f>0&&TD>=x.ciclo.S&&ptDias(TD,x.ciclo.E)<=7&&TD<=x.ciclo.limite})
    .sort((a,b)=>a.ciclo.E.localeCompare(b.ciclo.E));
  if(!ls.length)return"";
  return`<div class="pt-alert" style="background:color-mix(in srgb,#ffb400 18%,transparent)"><b>Pacotes fechando com postagem faltando:</b> ${ls.map(x=>`${esc(x.c.nome)} (fecha ${ptDM(x.ciclo.E)}: ${[x.ma&&x.ma.falta?ptPlural(x.ma.falta,"arte","artes"):"",x.mv&&x.mv.falta?ptPlural(x.mv.falta,"vídeo","vídeos"):""].filter(Boolean).join(" e ")})`).join(" · ")}</div>`}
const ptContaDia=(d,ids)=>{let a=0,v=0;for(const m of PT.marcas)if(m.dia===d&&(!ids||ids.has(m.client_id)))m.tipo==="arte"?a++:v++;return{a,v}};

async function renderPostagens(){
  flushTimers();S.view="postagens";S.fichaId=null;renderTop();$("#layer").innerHTML="";ptEstilo();PT._pac=null;
  const m=$("#main");if(!PT.wk)PT.wk=ptStartMon();if(!PT.mes){const t=ptAdd(PT.wk,3);PT.mes=new Date(t.getFullYear(),t.getMonth(),1)}
  if(!PT.ok){m.innerHTML=`<div class="loading">Carregando…</div>`;try{await ptCarregar()}catch(e){console.error(e);m.innerHTML=`<div class="empty"><strong>Não foi possível carregar as postagens</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="postagens")return;
  const isM=PT.modo==="mes",W0=isM?ptSemanaRefDoMes():PT.wk,wk=PT.wk,cw=wk.getTime()===ptCurMon().getTime(),end=ptAdd(wk,6);
  const todos=ptClientes(),clientes=todos.filter(c=>PT.ocultos||!c.oculto);
  const mS=isM?ptIso(PT.mes):ptRef().day.slice(0,8)+"01",mD=ptParse(mS);
  // visão Mês: o pacote que fecha no mês escolhido; visão Semana: o pacote em andamento na semana
  const xs=clientes.map(c=>{const x=ptCliente(c,W0),id=isM?mS.slice(0,7):ptCicloDoDia(c.venc,ptRef().day).id;x.ma=ptMesStat(c,"arte",id);x.mv=ptMesStat(c,"video",id);x.ciclo=ptCicloPorId(c.venc,id);return x});
  let fa=0,fv=0,at=0,cl=0,ok=0,pk=0,pg=0;const TD=ptHoje();
  for(const x of xs){
    if(isM){if(x.ma)fa+=x.ma.falta;if(x.mv)fv+=x.mv.falta;for(const s of[x.ma,x.mv])if(s){ok+=s.post-s.prog;pg+=s.prog}}
    else{if(x.a)fa+=x.a.faltam;if(x.v)fv+=x.v.faltam;for(const l of[x.a,x.v])if(l)for(const t of l.inWeek)t.d>TD?pg++:ok++}
    at+=(x.a?x.a.atras:0)+(x.v?x.v.atras:0);if(x.st==="late")cl++;pk+=(x.ma?x.ma.estoque:0)+(x.mv?x.mv.estoque:0)}
  const late=xs.filter(x=>x.st==="late").sort((a,b)=>a.c.nome.localeCompare(b.c.nome,"pt-BR"));
  const resps=[...new Set(clientes.map(c=>c.resp||"Sem responsável"))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
  if(PT.fResp!=="todos"&&!resps.includes(PT.fResp))PT.fResp="todos";
  const byR=xs.filter(x=>PT.fResp==="todos"||(x.c.resp||"Sem responsável")===PT.fResp);
  const q=norm(PT.busca);
  const vis=byR.filter(x=>(PT.fSt==="todos"||x.st===PT.fSt)&&(!q||norm(x.c.nome).includes(q))).sort((a,b)=>a.c.nome.localeCompare(b.c.nome,"pt-BR"));
  const semCfg=todos.filter(c=>c.padrao).length,ocultos=todos.filter(c=>c.oculto).length;
  const fst=ptIso(wk)===ptIso(ptMonday(ptParse(PT_INICIO)));
  const titulo=isM?`${ptCap(PT_MESN[PT.mes.getMonth()])} ${PT.mes.getFullYear()}`:`${cw?"Esta semana · ":fst?"1ª semana · ":""}${wk.getDate()} ${PT_MES[wk.getMonth()]} a ${end.getDate()} ${PT_MES[end.getMonth()]}`;
  const naHoje=isM?(()=>{const t=ptAdd(ptStartMon(),3);return PT.mes.getTime()===new Date(t.getFullYear(),t.getMonth(),1).getTime()})():wk.getTime()===ptStartMon().getTime();
  let alerta;
  if(!clientes.length)alerta=`<div class="pt-alert">Nenhum cliente ativo.</div>`;
  else if(TD<PT_INICIO)alerta=`<div class="pt-alert info">O controle começa na segunda, ${ptDM(PT_INICIO)}. Antes disso nada conta como atrasado, mas já dá para programar posts e marcar prontos.</div>`;
  else if(late.length)alerta=`<div class="pt-alert bad"><b>${ptPlural(late.length,"cliente atrasado","clientes atrasados")}:</b> ${late.map(x=>esc(x.c.nome)).join(", ")}</div>`;
  else alerta=`<div class="pt-alert good">${fa+fv?(isM?"Nada atrasado até agora. Ainda há postagens para sair no mês.":"Nada atrasado até agora. Ainda há postagens para sair nesta semana."):(isM?"Mês concluído: tudo o que estava previsto foi postado.":"Semana concluída: tudo o que estava previsto foi postado.")}</div>`;
  // produção do mês
  const pc=s=>!s?"<td>—</td>":s.aMais==null?`<td>${s.estoque} pronto${s.estoque===1?"":"s"}</td>`:s.aMais<0?`<td class="pt-red">falta ${-s.aMais}</td>`:s.aMais>0?`<td style="color:#2e9e5b;font-weight:700">+${s.aMais} a mais</td>`:"<td>completo</td>";
  const neg=s=>s&&s.aMais!=null?Math.min(0,s.aMais):0;
  const pv=byR.slice().sort((a,b)=>((neg(a.ma)+neg(a.mv)<0?0:1)-(neg(b.ma)+neg(b.mv)<0?0:1))||a.ciclo.E.localeCompare(b.ciclo.E)||(neg(a.ma)+neg(a.mv))-(neg(b.ma)+neg(b.mv))||a.c.nome.localeCompare(b.c.nome,"pt-BR"));
  let sa=0,sv=0;for(const x of byR){sa-=neg(x.ma);sv-=neg(x.mv)}
  const rr=resps.map(r=>{const g=xs.filter(x=>(x.c.resp||"Sem responsável")===r);return{r,n:g.length,
    fa:g.reduce((t,x)=>t+(isM?(x.ma?x.ma.falta:0):(x.a?x.a.faltam:0)),0),fv:g.reduce((t,x)=>t+(isM?(x.mv?x.mv.falta:0):(x.v?x.v.faltam:0)),0),
    at:g.reduce((t,x)=>t+(x.a?x.a.atras:0)+(x.v?x.v.atras:0),0),cl:g.filter(x=>x.st==="late").length}});
  let mx=1;const dias=PT_DN.map((n,i)=>{const d=ptIso(ptAdd(wk,i)),o=ptContaDia(d);mx=Math.max(mx,o.a,o.v);return{n,d,...o}});
  m.innerHTML=`
    <div class="listhead"><div class="grow"><h1>Postagens</h1><p class="sub">Controle do que foi postado, do que está programado, pronto e do que falta produzir.</p></div>
      <div class="pt-wk"><div class="pt-seg" role="group" aria-label="Visão"><button data-modo="sem" aria-pressed="${!isM}">Semana</button><button data-modo="mes" aria-pressed="${isM}">Mês</button></div>
        <button class="btn ghost small" id="ptPrev" aria-label="${isM?"Mês anterior":"Semana anterior"}">‹</button><b>${titulo}</b>
        <button class="btn ghost small" id="ptNext" aria-label="${isM?"Próximo mês":"Próxima semana"}">›</button>${naHoje?"":`<button class="btn ghost small" id="ptHoje">Voltar para hoje</button>`}
        <button class="btn ghost small" id="ptCU" title="Escolher a lista do ClickUp de cada cliente">ClickUp</button></div></div>
    <div class="pt-sum">
      <div class="pt-box big"><div><div class="n">${fa}</div><div class="l">artes faltando ${isM?"no mês":"na semana"}</div></div><div><div class="n">${fv}</div><div class="l">vídeos faltando ${isM?"no mês":"na semana"}</div></div></div>
      <div class="pt-box r"><div class="n">${at}</div><div class="l">postagens atrasadas</div></div>
      <div class="pt-box r"><div class="n">${cl}</div><div class="l">clientes atrasados</div></div>
      <div class="pt-box g"><div class="n">${pk}</div><div class="l">prontas para postar</div></div>
      <div class="pt-box"><div class="n">${ok}</div><div class="l">${isM?"postadas no mês":"postadas na semana"}${pg?` · ${pg} programada${pg>1?"s":""}`:""}</div></div></div>
    ${alerta}
    ${ptFechandoHTML(xs,TD)}
    ${ptCuAviso(todos)}
    ${semCfg?`<p class="hint" style="margin:-4px 0 12px">${ptPlural(semCfg,"cliente está","clientes estão")} com a meta tirada do pacote do Core (marcados com <span class="pt-cfg">configurar</span>). Clique no nome para ajustar quantidade por semana, responsável e observação.</p>`:""}
    <div class="pt-chips">${["todos",...resps].map(r=>`<button class="pt-chip" data-r="${esc(r)}" aria-pressed="${PT.fResp===r}">${r==="todos"?"Todos os responsáveis":esc(r)}</button>`).join("")}</div>
    <div class="pt-chips">
      ${[["todos","Todos"],["late","Atrasados"],["pend","Faltando"],["ok","Em dia"]].map(([k,t])=>`<button class="pt-chip" data-f="${k}" aria-pressed="${PT.fSt===k}">${t}${k==="todos"?"":`<span class="k">${byR.filter(x=>x.st===k).length}</span>`}</button>`).join("")}
      ${ocultos?`<button class="pt-chip" id="ptOcultos" aria-pressed="${PT.ocultos}">Mostrar fora do controle <span class="k">${ocultos}</span></button>`:""}
      <input class="search" id="ptBusca" type="search" placeholder="Buscar cliente" value="${esc(PT.busca)}" style="max-width:240px;height:38px;margin-left:auto"></div>
    ${isM?ptMesHTML(vis,byR):`<div class="pt-sheet"><div class="pt-row hd"><div>Cliente</div><div>Artes</div><div>Vídeos</div><div>Aviso</div></div>
      ${!vis.length?`<div class="empty" style="border:0">Nenhum cliente neste filtro.</div>`:vis.map(x=>`<div class="pt-row ${x.st==="late"?"late":""}">
        <div class="pt-nm"><button class="cn" data-e="${x.c.id}" title="Configurar metas, responsável e observação">${esc(x.c.nome)}</button>
          <span>${x.c.padrao?`<span class="pt-cfg">configurar</span> `:""}<span class="pt-resp">${esc(x.c.resp||"Sem responsável")}</span>${x.c.oculto?` <span class="pt-resp">fora do controle</span>`:""}</span>
          ${x.c.obs?`<small>${esc(x.c.obs)}</small>`:""}${ptCuChip(x.c)}</div>
        ${ptCelula(x.c.id,x.a,"arte")}${ptCelula(x.c.id,x.v,"video")}<div class="pt-av">${ptAviso(x)}</div></div>`).join("")}</div>
    <div class="pt-legend"><span><i style="background:#0a5cff;border-color:#0a5cff"></i>arte postada</span><span><i style="background:var(--text);border-color:var(--text)"></i>vídeo postado</span>
      <span><i></i>falta postar</span><span><i style="border-style:dashed"></i>extra (quando a meta é de 1 a 2)</span>
      <span><i style="border:2px dashed #0a5cff;background:color-mix(in srgb,#0a5cff 12%,transparent)"></i>programado (o número é o dia em que vai ao ar)</span>
      <span><i style="border-color:#d93025;background:color-mix(in srgb,#d93025 14%,transparent)"></i>atrasada</span></div>
    <p class="hint" style="margin-top:8px">Clique numa caixinha para marcar como postado hoje ou programar a data em que vai ao ar. Não há dia fixo: basta postar a quantidade da semana. Fica <b>atrasado</b> quando o ritmo da semana ficou para trás ou quando sobrou postagem da semana (quinzena ou mês) anterior; a sobra entra como caixinha a mais até ser compensada. <b>+ pronto</b> marca uma arte ou vídeo que ficou pronto; ao ticar como postado, ele sai do estoque de prontos.</p>`}
    <section class="sec" style="margin-top:18px"><div class="sechead"><h2>Produção ${isM?`dos pacotes que fecham em ${PT_MESN[mD.getMonth()]}`:"do pacote atual"}</h2></div>
      <p class="hint" style="margin:-6px 0 10px">Para designers e editores: quanto ainda falta produzir no pacote de cada cliente (meta menos o que já foi postado e o que já está pronto) e onde já tem material a mais. O pacote segue o vencimento: vence 30 fecha no fim do mês; vence 20 vai do dia 21 ao dia 20 (pode passar até uma semana); vence 10 é o mês, com folga até o dia 10 seguinte.</p>
      <div class="pt-tw" style="max-height:520px"><table><thead><tr><th>Cliente</th><th>Responsável</th><th>Pacote</th><th>Artes</th><th>Vídeos</th><th>Postadas + prontas</th></tr></thead><tbody>
        <tr><td><b>Total a produzir</b></td><td></td><td></td><td class="${sa?"pt-red":""}"><b>${sa}</b></td><td class="${sv?"pt-red":""}"><b>${sv}</b></td><td></td></tr>
        ${pv.filter(x=>x.ma||x.mv).map(x=>{const f=(s,k)=>s&&s.mensal?`${k} ${s.post+s.estoque}/${s.mensal}`:"";return`<tr><td class="l">${esc(x.c.nome)}</td><td>${esc(x.c.resp||"")}</td><td>${ptPrazoTxt(x.ciclo,TD)}</td>${pc(x.ma)}${pc(x.mv)}<td>${[f(x.ma,"artes"),f(x.mv,"vídeos")].filter(Boolean).join(" · ")}</td></tr>`}).join("")}
      </tbody></table></div></section>
    <div class="pt-two">
      ${isM?"<div></div>":`<section class="sec"><div class="sechead"><h2>Resumo por dia</h2></div><div class="pt-tw"><table><thead><tr><th>Dia</th><th>Artes</th><th>Vídeos</th><th>Total</th></tr></thead><tbody>
        ${dias.map(o=>{const dd=ptParse(o.d);return`<tr><td>${o.d===TD?"<b>":""}${o.n} ${pad(dd.getDate())}/${pad(dd.getMonth()+1)}${o.d===TD?" · hoje</b>":""}</td><td><span class="pt-bar" style="width:${Math.round(o.a/mx*60)}px"></span>${o.a}</td><td><span class="pt-bar v" style="width:${Math.round(o.v/mx*60)}px"></span>${o.v}</td><td><b>${o.a+o.v}</b></td></tr>`}).join("")}
        <tr><td><b>Semana</b></td><td><b>${dias.reduce((s,o)=>s+o.a,0)}</b></td><td><b>${dias.reduce((s,o)=>s+o.v,0)}</b></td><td><b>${dias.reduce((s,o)=>s+o.a+o.v,0)}</b></td></tr></tbody></table></div></section>`}
      <section class="sec"><div class="sechead"><h2>Resumo por responsável</h2></div><div class="pt-tw"><table><thead><tr><th>Responsável</th><th>Clientes</th><th>Artes faltam</th><th>Vídeos faltam</th><th>Atrasadas hoje</th></tr></thead><tbody>
        ${rr.map(o=>`<tr><td><b>${esc(o.r)}</b></td><td>${o.n}</td><td>${o.fa}</td><td>${o.fv}</td><td class="${o.at?"pt-red":""}">${o.at}${o.cl?` (${ptPlural(o.cl,"cliente","clientes")})`:""}</td></tr>`).join("")}</tbody></table></div>
        <p class="hint" style="margin-top:8px">Artes e vídeos que ainda faltam sair ${isM?"no mês":"nesta semana"}, para designers e editores organizarem a entrega.</p></section></div>`;
  const ir=w=>{PT.wk=w;renderPostagens()},irMes=n=>{PT.mes=new Date(PT.mes.getFullYear(),PT.mes.getMonth()+n,1);renderPostagens()};
  $("#ptPrev").onclick=()=>isM?irMes(-1):ir(ptAdd(wk,-7));$("#ptNext").onclick=()=>isM?irMes(1):ir(ptAdd(wk,7));
  $("#ptHoje")&&($("#ptHoje").onclick=()=>{PT.wk=ptStartMon();const t=ptAdd(PT.wk,3);PT.mes=new Date(t.getFullYear(),t.getMonth(),1);renderPostagens()});
  m.querySelectorAll("[data-modo]").forEach(b=>b.onclick=()=>{const md=b.dataset.modo;if(md===PT.modo)return;
    if(md==="mes"){const t=ptAdd(PT.wk,3);PT.mes=new Date(t.getFullYear(),t.getMonth(),1)}else{const ws=ptSemanasDoMes(PT.mes),cm=ptStartMon();PT.wk=ws.some(w=>w.getTime()===cm.getTime())?cm:ws[0]}
    PT.modo=md;renderPostagens()});
  m.querySelectorAll("[data-wk]").forEach(b=>b.onclick=()=>{PT.wk=ptParse(b.dataset.wk);PT.modo="sem";renderPostagens().then(()=>window.scrollTo(0,0))});
  $("#ptCopiar")&&($("#ptCopiar").onclick=async()=>{const t=$("#ptRsTx").textContent;try{await navigator.clipboard.writeText(t);toast("Resumo copiado. É só colar no WhatsApp.")}catch(e){toast("Não consegui copiar: selecione o texto e use Ctrl+C.")}});
  $("#ptOcultos")&&($("#ptOcultos").onclick=()=>{PT.ocultos=!PT.ocultos;renderPostagens()});
  const bi=$("#ptBusca");bi.oninput=e=>{PT.busca=e.target.value;const pos=e.target.selectionStart;renderPostagens().then(()=>{const n=$("#ptBusca");if(n){n.focus();n.setSelectionRange(pos,pos)}})};
  m.querySelectorAll("[data-r]").forEach(b=>b.onclick=()=>{PT.fResp=b.dataset.r;renderPostagens()});
  m.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{PT.fSt=b.dataset.f;renderPostagens()});
  m.querySelectorAll("[data-e]").forEach(b=>b.onclick=()=>ptConfigModal(todos.find(c=>c.id===b.dataset.e),resps));
  m.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>ptMarcarModal(todos.find(c=>c.id===b.dataset.c),b.dataset.t));
  m.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>ptPronto(b.dataset.c,b.dataset.t,b.dataset.m,b.dataset.p));
  $("#ptCU").onclick=()=>ptLigarModal(todos);
  m.querySelectorAll("[data-cu]").forEach(b=>b.onclick=()=>ptTarefasModal(todos.find(c=>c.id===b.dataset.cu)));
  $("#ptCuRec")&&($("#ptCuRec").onclick=()=>ptClickupTarefas(true));
}

/* ---------- visão do mês: semanas, calendário e resumo para o WhatsApp ---------- */
function ptMesHTML(vis,byR){
  const ws=ptSemanasDoMes(PT.mes),cm=ptCurMon().getTime(),TD=ptHoje();
  const lab=w=>{const e=ptAdd(w,6);return`${pad(w.getDate())}/${pad(w.getMonth()+1)} a ${pad(e.getDate())}/${pad(e.getMonth()+1)}`};
  const chip=(c,tipo,w)=>{const L=tipo==="arte"?"Artes":"Vídeos";if(!c[tipo])return"";
    if(w.getTime()>cm&&ptIso(ptAdd(w,6))>=PT_INICIO){const n=ptMarcasDe(c.id,tipo).filter(t=>t.d>=ptIso(w)&&t.d<=ptIso(ptAdd(w,6))).length;return`<span class="pt-mc fut">${L} ${n?n+" programad"+(n>1?"os":"o"):"–"}</span>`}
    const l=ptLinha(c,tipo,w);
    if(l.pre)return`<span class="pt-mc fut">${L} –</span>`;
    if(l.livre)return`<span class="pt-mc ok">${L} ${l.inWeek.length}</span>`;
    const n=l.inWeek.length,txt=l.per==="sem"?`${L} ${n}/${l.need}`:`${L} ${n} · ${l.per==="quinz"?"quinz.":"mês"} ${l.feitos}/${l.need}`;
    return`<span class="pt-mc ${l.st}" title="${esc(L+": "+n+" nesta semana"+(l.atras?", "+l.atras+" atrasada(s)":""))}">${txt}</span>`};
  const tot=(s,L)=>{if(!s)return"";if(s.livre)return`<div>${L}: <b>${s.post}</b> no mês</div>`;if(!s.mensal)return"";
    const st=s.aMais<0?`<span class="pt-falta">falta produzir ${-s.aMais}</span>`:s.aMais>0?`<span class="pt-mais">+${s.aMais} a mais</span>`:`<span class="pt-ok2">produzido</span>`;
    return`<div>${L}: <b>${s.post}/${s.mensal}</b>${s.prog?` (${s.prog} programad${s.prog>1?"os":"o"})`:""} · ${st}</div>`};
  const ids=new Set(byR.map(x=>x.c.id));let cal=PT_DN.map(n=>`<div class="h">${n}</div>`).join("");
  for(const w of ws)for(let i=0;i<7;i++){const d=ptAdd(w,i),ds=ptIso(d),o=ptContaDia(ds,ids),out=d.getMonth()!==PT.mes.getMonth();
    cal+=`<div class="d ${out?"out":""} ${ds===TD?"td":""}"><b>${d.getDate()}</b>${o.a?`<span class="ca">A ${o.a}</span>`:""}${o.v?`<span class="cv">V ${o.v}</span>`:""}</div>`}
  return`<div class="pt-tw pt-mt"><table><thead><tr><th>Cliente</th>${ws.map((w,i)=>`<th class="${w.getTime()===cm?"cw":""}">Semana ${i+1}<small>${lab(w)}${w.getTime()===cm?" · atual":""}</small></th>`).join("")}<th>Pacote que fecha no mês</th></tr></thead><tbody>
    ${!vis.length?`<tr><td colspan="${ws.length+2}" class="empty">Nenhum cliente neste filtro.</td></tr>`:vis.map(x=>{const c=x.c;
      return`<tr class="${x.st==="late"?"late":""}"><td><b>${esc(c.nome)}</b><br><span class="pt-resp">${esc(c.resp||"Sem responsável")}</span></td>
        ${ws.map(w=>`<td><button class="pt-wc" data-wk="${ptIso(w)}" title="Abrir a semana ${lab(w)}">${chip(c,"arte",w)}${chip(c,"video",w)}${!c.arte&&!c.video?`<span class="pt-mc fut">sem postagem</span>`:""}</button></td>`).join("")}
        <td class="pt-tot"><div class="hint">pacote ${ptCicloTxt(x.ciclo)}</div>${tot(x.ma,"Artes")}${tot(x.mv,"Vídeos")}</td></tr>`}).join("")}</tbody></table></div>
    <div class="pt-legend"><span><i style="background:color-mix(in srgb,#2e9e5b 16%,transparent);border:0"></i>em dia</span><span><i style="background:color-mix(in srgb,#ffb400 22%,transparent);border:0"></i>falta (semana em andamento)</span>
      <span><i style="background:#d93025;border:0"></i>atrasado / não cumprido</span><span><i style="background:var(--surface2);border:0"></i>semana que ainda não chegou</span><span>Clique numa semana para abrir e ticar.</span></div>
    <section class="sec" style="margin-top:18px"><div class="sechead"><h2>Postagens por dia</h2></div><div class="pt-cal">${cal}</div></section>
    <div class="pt-rs"><div class="sechead" style="display:flex;align-items:center;gap:10px"><h2 class="grow" style="margin:0">Resumo de ${PT_MESN[PT.mes.getMonth()]}</h2><button class="btn primary small" id="ptCopiar">Copiar resumo</button></div>
      <p class="hint" style="margin:4px 0 10px">Texto pronto para colar no WhatsApp. Segue o filtro de responsável escolhido acima.</p><pre id="ptRsTx">${esc(ptResumoTexto(byR))}</pre></div>`;
}
function ptResumoTexto(byR){
  const nm=ptCap(PT_MESN[PT.mes.getMonth()])+" "+PT.mes.getFullYear();
  const tot=k=>{let post=0,prog=0,meta=0,falta=0;for(const x of byR){const s=x[k];if(!s||s.livre)continue;post+=s.post-s.prog;prog+=s.prog;meta+=s.mensal||0;falta+=s.falta}return{post,prog,meta,falta}};
  const A=tot("ma"),V=tot("mv"),L=[];
  L.push(`*RESUMO DE ${nm.toUpperCase()}*`+(PT.fResp!=="todos"?` – ${PT.fResp}`:""));
  L.push("","*Geral*");
  L.push(`Artes: ${ptPlural(A.post,"postada","postadas")}${A.prog?` + ${ptPlural(A.prog,"programada","programadas")}`:""} de ${A.meta} (faltam ${A.falta})`);
  L.push(`Vídeos: ${ptPlural(V.post,"postado","postados")}${V.prog?` + ${ptPlural(V.prog,"programado","programados")}`:""} de ${V.meta} (faltam ${V.falta})`);
  const comMeta=byR.filter(x=>x.ma||x.mv),done=comMeta.filter(x=>[x.ma,x.mv].every(s=>!s||s.livre||!s.mensal||s.post>=s.mensal)).length;
  L.push(`Clientes com o pacote completo: ${done} de ${comMeta.length}`);
  const late=byR.filter(x=>x.st==="late");
  L.push("",`*Atrasados agora (${late.length})*`);
  if(late.length)for(const x of late)L.push(`- ${x.c.nome}: ${[x.a,x.v].filter(l=>l&&l.atras).map(l=>ptPlural(l.atras,...PT_NOME[l.tipo])).join(" e ")}`);else L.push("Nenhum cliente atrasado.");
  const fp=byR.map(x=>({x,a:x.ma&&x.ma.aMais<0?-x.ma.aMais:0,v:x.mv&&x.mv.aMais<0?-x.mv.aMais:0})).filter(o=>o.a||o.v).sort((p,q)=>(q.a+q.v)-(p.a+p.v));
  L.push("",`*Falta produzir no pacote (${fp.length} clientes)*`);
  fp.sort((p,q)=>p.x.ciclo.E.localeCompare(q.x.ciclo.E));
  if(fp.length)for(const o of fp)L.push(`- ${o.x.c.nome} (fecha ${ptDM(o.x.ciclo.E)}): ${[o.a?ptPlural(o.a,"arte","artes"):"",o.v?ptPlural(o.v,"vídeo","vídeos"):""].filter(Boolean).join(" e ")}`);else L.push("Toda a produção dos pacotes está feita.");
  const mm=byR.map(x=>({x,a:x.ma&&x.ma.aMais>0?x.ma.aMais:0,v:x.mv&&x.mv.aMais>0?x.mv.aMais:0})).filter(o=>o.a||o.v);
  if(mm.length){L.push("","*Material a mais*");for(const o of mm)L.push(`- ${o.x.c.nome}: +${[o.a?ptPlural(o.a,"arte","artes"):"",o.v?ptPlural(o.v,"vídeo","vídeos"):""].filter(Boolean).join(" e ")}`)}
  const rs=[...new Set(byR.map(x=>x.c.resp||"Sem responsável"))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
  if(rs.length>1||PT.fResp==="todos"){L.push("","*Por responsável*");for(const r of rs){const g=byR.filter(x=>(x.c.resp||"Sem responsável")===r),f=k=>g.reduce((t,x)=>t+(x[k]?x[k].falta:0),0);
    L.push(`- ${r}: faltam ${ptPlural(f("ma"),"arte","artes")} e ${ptPlural(f("mv"),"vídeo","vídeos")} · ${ptPlural(g.filter(x=>x.st==="late").length,"cliente atrasado","clientes atrasados")}`)}}
  const n=new Date();L.push("",`_Atualizado em ${pad(n.getDate())}/${pad(n.getMonth()+1)} às ${pad(n.getHours())}:${pad(n.getMinutes())}_`);
  return L.join("\n");
}

/* ---------- marcar postado / programar / pronto ---------- */
const ptRepinta=()=>{if(S.view==="postagens"){const y=window.scrollY;renderPostagens().then(()=>window.scrollTo(0,y))}};
const ptNomeCli=cid=>S.clients.find(c=>c.id===cid)?.name||"";
async function ptAddMarca(cid,tipo,dia,pacote){const m=await PDB.addMarca({client_id:cid,tipo,dia,autor:PT.eu,...(pacote?{pacote}:{})});PT.marcas.push(m);PT._pac=null;return m}
function ptMarcarModal(c,tipo){
  if(!c||!c[tipo])return;
  const wk=PT.wk,cw=wk.getTime()===ptCurMon().getTime(),fut=wk>ptCurMon();
  const sugestao=cw?ptIso(ptAdd(new Date(),1)):ptIso(fut?wk:ptAdd(wk,6));
  const w=modal(`<h2>${esc(c.nome)} · ${tipo==="arte"?"Artes":"Vídeos"}</h2><p class="sub" id="ptMSub" style="margin:-10px 0 12px"></p>
    <label class="field" style="margin-bottom:10px"><span>Conta para o pacote</span><select class="in" id="ptMPac">${(()=>{const k=ptCicloDoDia(c.venc,sugestao);
      return`<option value="">Automático (pela data${c.venc?`; vence dia ${c.venc}`:""})</option>`+[-1,0,1].map(n=>ptCicloPorId(c.venc,ptMesSeg(k.id,n))).map(p=>`<option value="${p.id}">Pacote que fecha ${ptDM(p.E)} (${ptCicloTxt(p)})</option>`).join("")})()}</select>
      <span class="hint" style="font-weight:400">Use quando um post de depois do fechamento é do pacote anterior (ex.: arte de Natal e Ano Novo de quem fecha dia 20).</span></label>
    <button class="btn primary" id="ptMHoje" style="width:100%">Postado hoje</button>
    <fieldset class="pt-grp"><legend>Programar</legend>
      <p class="hint" style="margin:0 0 10px">Coloque a data em que cada post vai ao ar. Programou vários de uma vez? Adicione uma data para cada um. Ele conta na semana da data e fica como programado até o dia chegar.</p>
      <div id="ptMDatas"></div>
      <div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap"><button class="btn ghost small" id="ptMMais">+ outra data</button><button class="btn primary small" id="ptMProg">Salvar programação</button></div></fieldset>
    <b style="font-size:14px">Postados e programados</b><ul class="pt-tl" id="ptMLista"></ul>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="ptMFechar">Fechar</button></div>`);
  const linha=v=>{const r=document.createElement("div");r.className="pt-dr";r.innerHTML=`<input class="in" type="date" value="${v}" aria-label="Data em que vai ao ar" style="flex:1"><button class="pt-x" title="Tirar esta data">×</button>`;
    r.querySelector("button").onclick=()=>r.remove();$("#ptMDatas",w).appendChild(r)};
  const lista=()=>{const l=ptLinha(c,tipo),de=ptIso(ptAdd(wk,-7)),TD=ptHoje();
    $("#ptMSub",w).textContent=l.livre?"Sem meta: só conta quantos saíram.":l.pre?`O controle deste cliente começa em ${ptDM(l.ini)}.`:`${ptFreq(l)} · ${l.feitos} de ${l.need} marcados neste período`;
    PT._pac=null;const ts=ptMarcasDe(c.id,tipo).filter(t=>t.d>=de),pac=ptPacotesDe(c,tipo);
    $("#ptMLista",w).innerHTML=ts.length?ts.map(t=>`<li><span>${PT_DN[ptDow(ptParse(t.d))]} ${ptDM(t.d)} · ${t.d>TD?`<span class="pg">programado</span>`:`<span class="po">postado</span>`} · <span class="hint">pacote até ${ptDM(ptCicloPorId(c.venc,pac[t.id]).E)}${t.pacote?" (escolhido)":""}</span></span><button class="pt-x" data-rm="${t.id}" title="Apagar">×</button></li>`).join("")
      :`<li><span class="hint">Nada marcado ainda.</span></li>`;
    $("#ptMLista",w).querySelectorAll("[data-rm]").forEach(b=>b.onclick=async()=>{b.disabled=true;
      try{await PDB.rmMarca(b.dataset.rm);PT.marcas=PT.marcas.filter(x=>x.id!==b.dataset.rm);PT._pac=null;lista();ptRepinta();toast("Marcação removida.")}
      catch(e){console.error(e);toast("Não foi possível remover: "+(e.message||e),7000);b.disabled=false}})};
  linha(sugestao);lista();
  $("#ptMMais",w).onclick=()=>{const ins=[...$("#ptMDatas",w).querySelectorAll('input[type="date"]')],ult=ins.length?ins[ins.length-1].value:"";linha(ult?ptIso(ptAdd(ptParse(ult),1)):ptHoje())};
  $("#ptMFechar",w).onclick=()=>w.remove();
  $("#ptMHoje",w).onclick=async e=>{e.target.disabled=true;
    try{await ptAddMarca(c.id,tipo,ptHoje(),$("#ptMPac",w).value);w.remove();ptRepinta();toast(`${c.nome}: ${PT_NOME[tipo][0]} marcado como postado hoje.`)}
    catch(err){console.error(err);toast("Não foi possível salvar: "+(err.message||err),7000);e.target.disabled=false}};
  $("#ptMProg",w).onclick=async e=>{
    const ds=[...$("#ptMDatas",w).querySelectorAll('input[type="date"]')].map(i=>i.value).filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v));
    if(!ds.length){toast("Escolha pelo menos uma data.");return}
    e.target.disabled=true;
    try{for(const d of ds)await ptAddMarca(c.id,tipo,d,$("#ptMPac",w).value);
      const TD=ptHoje(),pg=ds.filter(d=>d>TD).length,po=ds.length-pg;w.remove();ptRepinta();
      toast(`${c.nome}: ${[pg?ptPlural(pg,PT_NOME[tipo][0]+" programado",PT_NOME[tipo][1]+" programados"):"",po?ptPlural(po,PT_NOME[tipo][0]+" postado",PT_NOME[tipo][1]+" postados"):""].filter(Boolean).join(" e ")}.`)}
    catch(err){console.error(err);toast("Não foi possível salvar: "+(err.message||err),7000);e.target.disabled=false;ptRepinta()}};
}
async function ptPronto(cid,tipo,mes,acao){
  try{
    if(acao==="add"){const p=await PDB.addPronto({client_id:cid,tipo,mes,autor:PT.eu});PT.prontos.push(p);toast(`${ptNomeCli(cid)}: ${PT_NOME[tipo][0]} marcado como pronto.`)}
    else{const l=ptProntosDe(mes,cid,tipo).sort((a,b)=>String(a.em).localeCompare(String(b.em)));const ult=l.pop();if(!ult)return;
      await PDB.rmPronto(ult.id);PT.prontos=PT.prontos.filter(p=>p.id!==ult.id);toast("Pronto removido.")}
    ptRepinta();
  }catch(e){console.error(e);toast("Não foi possível salvar: "+(e.message||e),7000)}
}

/* ---------- configurar cliente ---------- */
function ptConfigModal(c,resps){
  if(!c)return;
  const grupo=(p,cfg,video)=>`<fieldset class="pt-grp"><legend>${video?"Vídeos":"Artes"}</legend>
    <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="${p}On" ${cfg?"checked":""}> Tem ${video?"vídeos":"artes"}</label>
    ${video?`<label style="display:flex;gap:8px;align-items:center;font-size:14px;margin-top:4px"><input type="checkbox" id="vLivre" ${cfg&&cfg.livre?"checked":""}> Ilimitado (sem meta, só contar)</label>`:""}
    <div class="pt-g4" id="${p}Box" style="margin-top:8px">
      <label class="field"><span>Quantidade</span><input class="in" type="number" min="1" max="20" id="${p}Min" value="${cfg&&cfg.min||1}"></label>
      <label class="field"><span>Até (opcional)</span><input class="in" type="number" min="1" max="20" id="${p}Max" value="${cfg&&cfg.max||""}"></label>
      <label class="field"><span>Frequência</span><select class="in" id="${p}Per">${[["sem","por semana"],["quinz","a cada 15 dias"],["mes","por mês"]].map(([k,t])=>`<option value="${k}" ${(cfg&&cfg.per||"sem")===k?"selected":""}>${t}</option>`).join("")}</select></label>
      <label class="field"><span>Total no mês</span><input class="in" type="number" min="1" max="99" id="${p}Mes" value="${cfg&&cfg.mensal||""}"></label></div></fieldset>`;
  const w=modal(`<h2>${esc(c.nome)}</h2>
    <p class="sub" style="margin:-10px 0 12px">${c.padrao?"Meta tirada do pacote do Core. Ajuste e salve.":"Metas de postagem deste cliente."} ${c.venc?`Vence dia ${c.venc}: pacote atual ${ptCicloTxt(ptCicloDoDia(c.venc,ptHoje()))}.`:"Sem dia de vencimento na ficha: o pacote segue o mês."}</p>
    <div class="grid2"><label class="field"><span>Responsável</span><input class="in" id="ptResp" list="ptRespList" value="${esc(c.resp)}" placeholder="Vitória, Bruna…"><datalist id="ptRespList">${resps.filter(r=>r!=="Sem responsável").map(r=>`<option value="${esc(r)}">`).join("")}</datalist></label>
      <label class="field"><span>Observação (opcional)</span><input class="in" id="ptObs" value="${esc(c.obs)}" placeholder="Ex.: não postamos, só entregamos"></label></div>
    ${grupo("a",c.arte,false)}${grupo("v",c.video,true)}
    <div class="foot"><button class="btn ghost" id="ptOculta">${c.oculto?"Voltar para o controle":"Tirar do controle"}</button><span class="spacer"></span><button class="btn ghost" id="ptNo">Cancelar</button><button class="btn primary" id="ptOk">Salvar</button></div>`);
  const sync=()=>{$("#aBox",w).style.opacity=$("#aOn",w).checked?1:.4;const vl=$("#vLivre",w).checked;$("#vBox",w).style.opacity=$("#vOn",w).checked&&!vl?1:.4;$("#vLivre",w).disabled=!$("#vOn",w).checked};
  ["#aOn","#vOn","#vLivre"].forEach(s=>$(s,w).onchange=sync);sync();
  const num=id=>{const v=parseInt($(id,w).value,10);return isNaN(v)?null:v};
  const cfgDe=p=>{const min=num(`#${p}Min`)||1,max=num(`#${p}Max`),mes=num(`#${p}Mes`);const o={min,per:$(`#${p}Per`,w).value};if(max&&max>min)o.max=max;if(mes)o.mensal=mes;return o};
  const salvar=async extra=>{
    const row={client_id:c.id,resp:$("#ptResp",w).value.trim(),obs:$("#ptObs",w).value.trim(),
      arte:$("#aOn",w).checked?cfgDe("a"):null,video:$("#vOn",w).checked?($("#vLivre",w).checked?{livre:true}:cfgDe("v")):null,
      inicio:PT.cfg[c.id]?.inicio||ptIso(ptCurMon()),oculto:c.oculto,configurado:true,...extra};
    try{PT.cfg[c.id]=await PDB.salvarConfig(row);w.remove();ptRepinta();toast("Cliente atualizado.")}catch(e){console.error(e);toast("Não foi possível salvar: "+(e.message||e),7000)}
  };
  $("#ptNo",w).onclick=()=>w.remove();
  $("#ptOk",w).onclick=()=>salvar({});
  $("#ptOculta",w).onclick=()=>{if(!c.oculto&&!confirm(`Tirar ${c.nome} do controle de postagens? As marcações ficam guardadas e dá para voltar depois.`))return;salvar({oculto:!c.oculto})};
}

/* ---------- ClickUp (só leitura) ----------
   Cada cliente pode ser ligado a uma lista do ClickUp. As tarefas abertas e as fechadas dos últimos 45 dias aparecem na linha do cliente. */
const ptCuAberta=t=>t.tipo!=="closed"&&t.tipo!=="done";
const ptCuDe=cid=>{const l=PT.cfg[cid]?.clickup_list;return l?PT.cu.tarefas.filter(t=>t.lista===l&&!t.pai):[]};
async function ptClickupTarefas(forcar){
  const listas=[...new Set(Object.values(PT.cfg).map(r=>r.clickup_list).filter(Boolean))];
  if(!listas.length){PT.cu.estado=PT.cu.estado==="sem"?"sem":"";PT.cu.tarefas=[];if(forcar)ptRepinta();return}
  PT.cu.estado="carregando";if(forcar)ptRepinta();
  try{const r=await PDB.clickup({acao:"tarefas",listas,novo:!!forcar});   // sem "novo" a função devolve o que buscou nos últimos 5 min
    if(r.semToken){PT.cu.estado="sem";PT.cu.tarefas=[]}else{PT.cu.estado="ok";PT.cu.tarefas=r.tarefas||[];PT.cu.em=r.em?new Date(r.em):new Date()}}
  catch(e){console.error(e);PT.cu.estado="erro";PT.cu.erro=e.message||String(e)}
  ptRepinta();
}
function ptCuAviso(todos){
  const ligados=todos.filter(c=>c.clickup).length,s=PT.cu.estado;
  if(s==="sem")return`<div class="pt-alert"><b>ClickUp ainda não conectado.</b> Falta cadastrar o token do ClickUp no Supabase (veja o README, seção Postagens).</div>`;
  if(s==="erro")return`<div class="pt-alert bad"><b>ClickUp:</b> ${esc(PT.cu.erro)} <button class="btn ghost small" id="ptCuRec">Tentar de novo</button></div>`;
  if(!ligados)return"";
  const em=PT.cu.em?` às ${pad(PT.cu.em.getHours())}:${pad(PT.cu.em.getMinutes())}`:"";
  return`<p class="hint" style="margin:-4px 0 12px">ClickUp: ${ptPlural(ligados,"cliente ligado","clientes ligados")}${s==="carregando"?" · carregando tarefas…":` · tarefas atualizadas${em}`} <button class="btn ghost small" id="ptCuRec">Atualizar</button></p>`;
}
function ptCuChip(c){
  if(!c.clickup||PT.cu.estado!=="ok")return"";
  const ts=ptCuDe(c.id),ag=Date.now(),wS=PT.wk.getTime(),wE=ptAdd(PT.wk,7).getTime();
  const ab=ts.filter(ptCuAberta),at=ab.filter(t=>t.prazo&&t.prazo<ag).length,fe=ts.filter(t=>!ptCuAberta(t)&&t.feito>=wS&&t.feito<wE).length;
  return`<button class="pt-mb" data-cu="${c.id}" title="Ver as tarefas do ClickUp">ClickUp: ${ab.length} aberta${ab.length===1?"":"s"}${at?` · <span style="color:#d93025">${at} atrasada${at===1?"":"s"}</span>`:""} · ${fe} concluída${fe===1?"":"s"} na semana</button>`;
}
function ptTarefasModal(c){
  if(!c)return;
  const ts=ptCuDe(c.id),ag=Date.now(),dt=ms=>{const d=new Date(ms);return`${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()}`};
  const grupos={};for(const t of ts)(grupos[t.status||"sem status"]=grupos[t.status||"sem status"]||[]).push(t);
  const ordem=Object.keys(grupos).sort((a,b)=>{const f=k=>grupos[k].every(t=>!ptCuAberta(t))?1:0;return f(a)-f(b)||a.localeCompare(b,"pt-BR")});
  const w=modal(`<h2>${esc(c.nome)} · ClickUp</h2>
    <p class="sub" style="margin:-10px 0 12px">Lista: ${esc(c.clickupNome||c.clickup)}. Tarefas abertas e as fechadas nos últimos 45 dias. Para mudar algo, abra no ClickUp.</p>
    ${!ts.length?`<div class="empty">Nenhuma tarefa nessa lista.</div>`:ordem.map(s=>`<h3 style="margin:14px 0 6px;font-size:14px;text-transform:uppercase;color:${esc(grupos[s][0].cor||"inherit")}">${esc(s)} <span class="hint">(${grupos[s].length})</span></h3>
      <div class="pt-tw"><table><tbody>${grupos[s].sort((a,b)=>(a.prazo||9e15)-(b.prazo||9e15)).map(t=>`<tr>
        <td class="l"><a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.nome)}</a>${t.tags.length?` <span class="hint">${t.tags.map(esc).join(", ")}</span>`:""}</td>
        <td>${esc(t.responsaveis.join(", "))}</td>
        <td class="${ptCuAberta(t)&&t.prazo&&t.prazo<ag?"pt-red":""}">${!ptCuAberta(t)?(t.feito?"feita "+dt(t.feito):""):t.prazo?"prazo "+dt(t.prazo):""}</td></tr>`).join("")}</tbody></table></div>`).join("")}
    <div class="foot"><span class="spacer"></span><button class="btn primary" id="ptTOk">Fechar</button></div>`);
  $("#ptTOk",w).onclick=()=>w.remove();
}
// sugere a lista pelo nome do cliente (lista ou pasta com o mesmo nome)
function ptCuSugerir(c,listas){
  const n=norm(c.nome).replace(/[^a-z0-9 ]/g,"").trim();if(!n)return null;
  const nl=l=>norm(l.nome).replace(/[^a-z0-9 ]/g,"").trim(),np=l=>norm(l.pasta||"").replace(/[^a-z0-9 ]/g,"").trim();
  return listas.find(l=>nl(l)===n)||listas.find(l=>np(l)===n)||listas.find(l=>nl(l).length>3&&(nl(l).includes(n)||n.includes(nl(l))))
    ||listas.find(l=>np(l).length>3&&(np(l).includes(n)||n.includes(np(l))))||null;
}
async function ptLigarModal(todos){
  const w=modal(`<h2>Ligar clientes ao ClickUp</h2><div id="ptLBody"><div class="loading">Buscando as listas do ClickUp…</div></div>`);
  let r;try{r=await PDB.clickup({acao:"listas"})}catch(e){$("#ptLBody",w).innerHTML=`<div class="banner">Não foi possível falar com o ClickUp: ${esc(e.message||e)}</div><div class="foot"><span class="spacer"></span><button class="btn primary" id="ptLNo">Fechar</button></div>`;$("#ptLNo",w).onclick=()=>w.remove();return}
  if(r.semToken){$("#ptLBody",w).innerHTML=`<p>O ClickUp ainda não está conectado. Falta cadastrar o token no Supabase:</p>
    <ol style="line-height:1.6"><li>No ClickUp: clique na sua foto &gt; <b>Settings</b> &gt; <b>Apps</b> &gt; <b>API Token</b> &gt; <b>Generate</b> e copie (começa com <code>pk_</code>).</li>
    <li>No Supabase: <b>Edge Functions</b> &gt; <b>Secrets</b> &gt; <b>Add new secret</b>, nome <code>CLICKUP_TOKEN</code>, cole o token e salve.</li>
    <li>Volte aqui e clique em <b>ClickUp</b> de novo.</li></ol>
    <div class="foot"><span class="spacer"></span><button class="btn primary" id="ptLNo">Fechar</button></div>`;$("#ptLNo",w).onclick=()=>w.remove();PT.cu.estado="sem";return}
  const listas=(r.listas||[]).sort((a,b)=>(a.espaco+a.pasta+a.nome).localeCompare(b.espaco+b.pasta+b.nome,"pt-BR"));
  PT.cu.listas=listas;
  const rot=l=>[l.espaco,l.pasta,l.nome].filter(Boolean).join(" › ");
  const opts=sel=>`<option value="">Sem lista</option>`+listas.map(l=>`<option value="${esc(l.id)}" ${l.id===sel?"selected":""}>${esc(rot(l))}</option>`).join("");
  const cs=todos.filter(c=>!c.oculto).sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"));
  const sug={};for(const c of cs)if(!c.clickup){const s=ptCuSugerir(c,listas);if(s)sug[c.id]=s.id}
  const nSug=Object.keys(sug).length;
  $("#ptLBody",w).innerHTML=`<p class="sub" style="margin:-10px 0 12px">Escolha a lista de cada cliente. ${nSug?`${ptPlural(nSug,"lista foi sugerida","listas foram sugeridas")} pelo nome (marcadas com <span class="pt-cfg">sugerida</span>); confira antes de salvar.`:""} Isso só lê o ClickUp, nada muda lá.</p>
    <div class="pt-tw" style="max-height:55vh"><table><tbody>${cs.map(c=>`<tr><td class="l"><b>${esc(c.nome)}</b>${sug[c.id]?` <span class="pt-cfg">sugerida</span>`:""}</td>
      <td style="text-align:left"><select class="in" data-lc="${c.id}" style="max-width:420px">${opts(c.clickup||sug[c.id]||"")}</select></td></tr>`).join("")}</tbody></table></div>
    <div class="foot"><button class="btn ghost" id="ptLNo">Cancelar</button><span class="spacer"></span><button class="btn primary" id="ptLOk">Salvar</button></div>`;
  $("#ptLNo",w).onclick=()=>w.remove();
  $("#ptLOk",w).onclick=async e=>{
    const rows=[];w.querySelectorAll("[data-lc]").forEach(s=>{const cid=s.dataset.lc,v=s.value,antes=PT.cfg[cid]?.clickup_list||"";if(v===antes)return;
      const l=listas.find(x=>x.id===v);rows.push({client_id:cid,clickup_list:v||null,clickup_nome:l?rot(l):null,...(PT.cfg[cid]?{}:{configurado:false})})});
    if(!rows.length){w.remove();return}
    e.target.disabled=true;e.target.textContent="Salvando…";
    try{
      // quem ainda não tem linha entra com configurado=false (continua com a meta do pacote)
      const novos=rows.filter(r=>r.configurado===false),velhos=rows.filter(r=>r.configurado!==false);
      const salvos=[...(novos.length?await PDB.ligar(novos):[]),...(velhos.length?await PDB.ligar(velhos):[])];
      for(const s of salvos)PT.cfg[s.client_id]={...(PT.cfg[s.client_id]||{}),...s};
      w.remove();toast(`${ptPlural(rows.length,"cliente atualizado","clientes atualizados")}.`);ptClickupTarefas(true);
    }catch(err){console.error(err);toast("Não foi possível salvar: "+(err.message||err),7000);e.target.disabled=false;e.target.textContent="Salvar"}
  };
}

/* ---------- Onboarding no ClickUp (só administrador) ----------
   Quem usa: administrador e quem tem a permissão Coordenação (apagar lista e os padrões: só administrador).
   Ajustes (uma vez): lista modelo, quais visualizações copiar, status (RAIZ), nomes, tags (• arte / • vídeo)
   e quem pode fazer cada papel: fixos em todas as tarefas (Camila), social media, designer, filmmaker, editor.
   Ficha do cliente: equipe do cliente (sugere quem está com menos clientes), "Criar no ClickUp" e,
   ao trocar alguém da equipe, troca também nas tarefas em RAIZ da lista dele.
   Os ajustes ficam em settings.clickupOnb; a equipe de cada cliente em post_clientes.equipe. */
const CUO_PAPEIS=[["social","Social media","posta"],["designer","Designer","faz as artes"],["filmmaker","Filmmaker","grava"],["editor","Editor","edita os vídeos"]];
const CUO_TIPO={social:"todos",designer:"arte",filmmaker:"video",editor:"video"};
function cuoCfg(){
  const k={status:"raiz",nomeArte:"ARTE",nomeVideo:"VIDEO",tagArte:"• arte",tagVideo:"• vídeo",nomes:{},...(S.settings.clickupOnb||{})};
  if(!k.v){if(k.tagArte==="arte")k.tagArte="• arte";if(k.tagVideo==="vídeo")k.tagVideo="• vídeo"}
  k.papeis={fixos:[],social:[],designer:[],filmmaker:[],editor:[],...(k.papeis||{})};
  return k;
}
const cuoNm=(k,id)=>k.nomes?.[id]||"?";
const cuoPrim=s=>norm(String(s||"").trim().split(/\s+/)[0]||"");
const cuoMesmo=(nome,resp)=>!!resp&&cuoPrim(nome)===cuoPrim(resp);
const cuoUniq=a=>[...new Set(a.filter(Boolean).map(Number))];
async function cuoRows(){
  if(PT.ok)return Object.values(PT.cfg);
  try{return await PDB.config()}catch(e){return[]}
}
function cuoGuardar(salvos){for(const s of salvos||[])if(PT.ok)PT.cfg[s.client_id]={...(PT.cfg[s.client_id]||{}),...s}}
// quem é a pessoa de cada papel hoje (a social media também sai do "responsável" da aba Postagens)
function cuoEquipe(cid,rows,k){
  const r=rows.find(x=>x.client_id===cid),eq={...(r?.equipe||{})};
  if(!eq.social&&r?.resp){const m=k.papeis.social.find(id=>cuoMesmo(cuoNm(k,id),r.resp));if(m)eq.social=m}
  return eq;
}
// quantos clientes (ativos ou em iniciação) cada pessoa tem naquele papel
function cuoCarga(papel,id,rows,k,exceto){
  const vivos=new Set(S.clients.filter(live).map(c=>c.id));
  return rows.filter(r=>vivos.has(r.client_id)&&!r.oculto&&r.client_id!==exceto&&+cuoEquipe(r.client_id,rows,k)[papel]===+id).length;
}
function cuoSugestao(papel,rows,k,exceto){
  let m=null,mn=1e9;for(const id of k.papeis[papel]){const n=cuoCarga(papel,id,rows,k,exceto);if(n<mn){mn=n;m=id}}return m;
}
function cuoRespTexto(id,rows,k){   // nome que aparece como responsável na aba Postagens
  const nome=cuoNm(k,id),ja=[...new Set(rows.map(r=>r.resp).filter(Boolean))].find(r=>cuoMesmo(nome,r));
  if(ja)return ja;const p=String(nome).trim().split(/\s+/)[0]||nome;return p.charAt(0).toUpperCase()+p.slice(1);
}
function cuoRespTarefas(k,eq){
  return{arte:cuoUniq([...k.papeis.fixos,eq.designer,eq.social]),video:cuoUniq([...k.papeis.fixos,eq.filmmaker,eq.editor,eq.social])};
}

async function ptFichaClickup(c){
  const box=$("#cuFicha");if(!box)return;
  const adm=S.admin||can("acessos");
  const cab=`<div class="sechead"><h2>ClickUp e equipe</h2><span class="lock">Administrador e coordenação</span></div>`;   // enquanto carrega
  box.innerHTML=cab+`<p class="hint">Carregando…</p>`;
  const rows=await cuoRows(),k=cuoCfg();
  if(!$("#cuFicha")||S.fichaId!==c.id)return;
  const row=rows.find(r=>r.client_id===c.id),lig=row?.clickup_list;
  const temPapeis=CUO_PAPEIS.some(([p])=>k.papeis[p].length);
  if(!k.modelo||!temPapeis){
    box.innerHTML=cab+`<p class="hint" style="margin:-4px 0 12px">${adm?"Antes da primeira vez, defina a lista modelo e quem faz cada papel em Configurar padrões do ClickUp. Isso é feito uma vez só.":"O administrador ainda precisa configurar os padrões do ClickUp."}</p>
      ${adm?`<button class="btn primary small" id="cuAj">Configurar padrões do ClickUp</button>`:""}`;
    const aj=$("#cuAj");if(aj)aj.onclick=()=>cuoAjustesModal(()=>ptFichaClickup(c));return;
  }
  const eq=cuoEquipe(c.id,rows,k);
  // cada papel vira um cartão com as pessoas lado a lado (nome + quantos clientes já tem); a sugestão é quem tem menos
  const curto=id=>{const n=String(cuoNm(k,id)).trim().split(/\s+/)[0]||"?";return n.charAt(0).toUpperCase()+n.slice(1)};
  const cards=CUO_PAPEIS.map(([p,rot,faz])=>{
    const pool=k.papeis[p];if(!pool.length)return"";
    const sug=cuoSugestao(p,rows,k,c.id),val=eq[p]||(lig?"":sug),cargas=pool.map(id=>cuoCarga(p,id,rows,k,c.id)),menos=Math.min(...cargas)<Math.max(...cargas);
    return`<div class="cuRole"><div class="cuRh"><b>${rot}</b><small>${faz}</small></div><div class="cuPs">
      ${pool.map(id=>{const n=cuoCarga(p,id,rows,k,c.id);
        return`<label class="cuP" title="${esc(cuoNm(k,id))}"><input type="radio" name="pp-${p}" data-pp="${p}" value="${id}" ${+val===+id?"checked":""}><span><b>${esc(curto(id))}</b><small>${ptPlural(n,"cliente","clientes")}${+id===+sug&&menos?" · sugerido":""}</small></span></label>`}).join("")}
      <label class="cuP nada"><input type="radio" name="pp-${p}" data-pp="${p}" value="" ${val?"":"checked"}><span><b>Ninguém</b></span></label></div></div>`}).join("");
  const fixos=k.papeis.fixos.map(id=>curto(id)).join(", ");
  const head=`<div class="sechead"><h2>ClickUp e equipe</h2>${lig?`<span class="pill ativo">Lista conectada</span>`:`<span class="pill semct">Sem lista no ClickUp</span>`}<span class="lock">Administrador e coordenação</span></div>`;
  box.innerHTML=head+`
    <div class="cuGrid">${cards}</div>
    <p class="hint" style="margin:10px 0 16px">${fixos?`<b>${esc(fixos)}</b> entra em todas as tarefas. `:""}Artes vão para o designer e quem posta; vídeos para quem grava, quem edita e quem posta.${lig?" Ao salvar, a troca vale só para as tarefas em "+esc(String(k.status).toUpperCase())+".":" Para cliente novo já vem marcado quem tem menos clientes."}</p>
    ${lig?`<div class="cuLista"><span class="ic">✓</span><div><small>Lista conectada</small><b>${esc(row.clickup_nome||lig)}</b></div>
        <button class="btn ghost small" id="cuDesl" title="Tira a ligação com a lista. Não apaga nada no ClickUp.">Desvincular</button>
        ${adm?`<button class="btn ghost small cuDanger" id="cuApagar">Apagar no ClickUp</button>`:""}</div><div id="cuSumiu"></div>`
      :`<p class="hint" style="margin:0 0 12px">"Criar no ClickUp" cria a lista <b>${esc(c.name)}</b> na pasta ${esc(k.pastaNome||"do modelo")} com as tarefas do pacote em ${esc(String(k.status).toUpperCase())}. Confira o pacote acima antes.</p>`}
    <div class="rowbtns" style="margin-top:14px">
      ${lig?`<button class="btn primary small" id="cuSalvar">Salvar equipe</button>`
      :`<button class="btn primary small" id="cuCriar">Salvar equipe e criar no ClickUp</button><button class="btn ghost small" id="cuSalvar">Só salvar equipe</button>`}
      ${adm?`<button class="linkbtn" id="cuAj" style="margin-left:auto;background:none;border:0;padding:0;color:var(--muted);text-decoration:underline;cursor:pointer;font-size:13px">Configurar padrões do ClickUp</button>`:""}
    </div>`;
  const lerEq=()=>{const o={};box.querySelectorAll("[data-pp]:checked").forEach(s=>{if(s.value)o[s.dataset.pp]=+s.value});return o};
  const salvarEq=async novo=>{
    const r={client_id:c.id,equipe:novo,...(novo.social?{resp:cuoRespTexto(novo.social,rows,k)}:{}),...(row?{}:{configurado:false})};
    const salvos=await PDB.ligar([r]);cuoGuardar(salvos);return salvos[0];
  };
  const aj=$("#cuAj");if(aj)aj.onclick=()=>cuoAjustesModal(()=>ptFichaClickup(c));
  $("#cuSalvar").onclick=async e=>{
    const novo=lerEq(),antes=cuoEquipe(c.id,rows,k);
    const mud=CUO_PAPEIS.filter(([p])=>(+antes[p]||0)!==(+novo[p]||0));
    if(!mud.length&&row?.equipe){toast("Nada mudou na equipe.");return}
    e.target.disabled=true;e.target.textContent="Salvando…";
    try{
      await salvarEq(novo);
      if(lig&&mud.length){   // já ligado: troca também nas tarefas em RAIZ
        const trocas=mud.map(([p])=>({tipo:CUO_TIPO[p],rem:antes[p]?[+antes[p]]:[],add:novo[p]?[+novo[p]]:[]}));
        const r=await PDB.clickup({acao:"trocar",lista:lig,status:k.status,trocas});
        toast(`Equipe salva. ${ptPlural(r.alteradas||0,"tarefa atualizada","tarefas atualizadas")} em ${String(k.status).toUpperCase()} no ClickUp.${r.avisos?.length?" Algumas não deram certo: "+r.avisos.slice(0,2).join("; "):""}`,7000);
      }else toast("Equipe salva.");
    }catch(err){console.error(err);toast("Não foi possível salvar: "+(err.message||err),7000)}
    ptFichaClickup(c);
  };
  const cr=$("#cuCriar");if(cr)cr.onclick=async()=>{
    const novo=lerEq();
    try{await salvarEq(novo)}catch(err){toast("Não foi possível salvar a equipe: "+(err.message||err),7000);return}
    cuoCriarModal(c,k,novo);
  };
  const desligar=async()=>{const salvos=await PDB.ligar([{client_id:c.id,clickup_list:null,clickup_nome:null}]);cuoGuardar(salvos)};
  const ds=$("#cuDesl");if(ds){
    ds.onclick=async()=>{
      if(!confirm(`Desvincular ${c.name} da lista "${row.clickup_nome||lig}"?\n\nNada é apagado no ClickUp. Depois aparece de novo o botão para criar a lista.`))return;
      try{await desligar();toast("Lista desvinculada.");ptFichaClickup(c)}catch(e){toast("Não foi possível desvincular: "+(e.message||e),7000)}
    };
    // confere se a lista ainda existe no ClickUp (ex.: foi apagada lá)
    PDB.clickup({acao:"listas"}).then(r=>{const b2=$("#cuSumiu");if(!b2||S.fichaId!==c.id||!r.listas)return;
      if(!r.listas.some(l=>String(l.id)===String(lig)))b2.innerHTML=`<div class="banner" style="margin:0 0 14px">Essa lista não existe mais no ClickUp (foi apagada ou arquivada). Clique em <b>Desvincular lista</b> para poder criar de novo.</div>`;
    }).catch(()=>{});
  }
  const ap=$("#cuApagar");if(ap)ap.onclick=()=>cuoApagarModal(c,row,desligar);
}
async function cuoApagarModal(c,row,desligar){
  const w=modal(`<h2>Apagar a lista de ${esc(c.name)} no ClickUp</h2><div id="cuAB"><div class="loading">Conferindo a lista…</div></div>`);
  let info;try{info=await PDB.clickup({acao:"apagar",lista:row.clickup_list})}
  catch(e){$("#cuAB",w).innerHTML=`<div class="banner">Não foi possível conferir: ${esc(e.message||e)}</div><div class="foot"><span class="spacer"></span><button class="btn primary" id="cuANo">Fechar</button></div>`;$("#cuANo",w).onclick=()=>w.remove();return}
  if(info.naoExiste){
    $("#cuAB",w).innerHTML=`<p class="hint">Essa lista já não existe no ClickUp. Vou só desvincular aqui no Core.</p><div class="foot"><button class="btn ghost" id="cuANo">Cancelar</button><span class="spacer"></span><button class="btn primary" id="cuAOk">Desvincular</button></div>`;
    $("#cuANo",w).onclick=()=>w.remove();
    $("#cuAOk",w).onclick=async()=>{try{await desligar();w.remove();toast("Lista desvinculada.");ptFichaClickup(c)}catch(e){toast("Não foi possível: "+(e.message||e),7000)}};return;
  }
  $("#cuAB",w).innerHTML=`<div class="banner">Isso apaga no ClickUp a lista <b>${esc(info.nome)}</b> com <b>${ptPlural(info.tarefas,"tarefa","tarefas")}</b>${info.mais?" (ou mais)":""}, incluindo comentários e anexos delas. Use só se a lista foi criada errada.</div>
    <label class="field" style="margin-top:14px"><span>Para confirmar, digite APAGAR</span><input class="in" id="cuATx" autocomplete="off"></label>
    <div class="foot"><button class="btn ghost" id="cuANo">Cancelar</button><span class="spacer"></span><button class="btn danger" id="cuAOk" disabled>Apagar lista</button></div>`;
  $("#cuANo",w).onclick=()=>w.remove();
  $("#cuATx",w).oninput=e=>{$("#cuAOk",w).disabled=e.target.value.trim().toUpperCase()!=="APAGAR"};
  $("#cuAOk",w).onclick=async e=>{
    e.target.disabled=true;e.target.textContent="Apagando…";
    try{await PDB.clickup({acao:"apagar",lista:row.clickup_list,confirmar:true});await desligar();w.remove();toast("Lista apagada no ClickUp e desvinculada.");ptFichaClickup(c)}
    catch(err){console.error(err);toast("Não foi possível apagar: "+(err.message||err),7000);e.target.disabled=false;e.target.textContent="Apagar lista"}
  };
}

async function cuoAjustesModal(depois){
  const k=cuoCfg();
  const w=modal(`<h2>Ajustes do onboarding no ClickUp</h2><div id="cuoB"><div class="loading">Buscando as listas do ClickUp…</div></div>`);
  let listas;try{const r=await PDB.clickup({acao:"listas"});if(r.semToken)throw new Error("o token do ClickUp ainda não foi cadastrado");listas=r.listas||[]}
  catch(e){$("#cuoB",w).innerHTML=`<div class="banner">Não foi possível falar com o ClickUp: ${esc(e.message||e)}</div><div class="foot"><span class="spacer"></span><button class="btn primary" id="cuoNo">Fechar</button></div>`;$("#cuoNo",w).onclick=()=>w.remove();return}
  listas.sort((a,b)=>(a.pasta+a.nome).localeCompare(b.pasta+b.nome,"pt-BR"));
  const rot=l=>[l.espaco,l.pasta,l.nome].filter(Boolean).join(" / ");
  const padrao=k.modelo||(listas.find(l=>/^modelo\b/i.test(norm(l.nome)))||listas.find(l=>/2l digital/i.test(norm(l.nome)))||{}).id||"";
  $("#cuoB",w).innerHTML=`<p class="sub" style="margin:-10px 0 14px">Feito uma vez só. A lista nova entra na mesma pasta da lista modelo e copia as visualizações marcadas, com os mesmos filtros.</p>
    <label class="field"><span>Lista modelo</span><select class="in" id="cuoMod"><option value="">Escolher…</option>${listas.map(l=>`<option value="${esc(l.id)}" ${l.id===padrao?"selected":""}>${esc(rot(l))}</option>`).join("")}</select></label>
    <div id="cuoInfo" style="margin-top:14px"></div>
    <div class="foot"><button class="btn ghost" id="cuoNo">Cancelar</button><span class="spacer"></span><button class="btn primary" id="cuoOk" disabled>Salvar ajustes</button></div>`;
  $("#cuoNo",w).onclick=()=>w.remove();
  let info=null;
  const pinta=trocouModelo=>{
    const box=$("#cuoInfo",w);if(!info){box.innerHTML="";$("#cuoOk",w).disabled=true;return}
    const vSel=v=>k.v&&k.views&&!trocouModelo?k.views.includes(v.nome):/^(lista|list|quadro|board|calend|arte|v[ií]deo)/i.test(norm(v.nome).replace(/[^a-z0-9 ]/g,"").trim());
    const pessoas=p=>{let sel=k.papeis[p].map(String);if(p==="fixos"&&!k.v)sel=info.membros.filter(m=>/camila/i.test(m.nome)).map(m=>String(m.id));
      return info.membros.map(m=>`<label style="display:inline-flex;gap:6px;align-items:center;margin:0 14px 6px 0"><input type="checkbox" data-pp="${p}" value="${m.id}" ${sel.includes(String(m.id))?"checked":""}>${esc(m.nome)}</label>`).join("")};
    const st=info.status.map(s=>`<option ${s.toLowerCase()===String(k.status).toLowerCase()?"selected":""}>${esc(s)}</option>`).join("");
    const mods=info.modelos||[],tplAtual=k.template&&mods.some(m=>m.id===k.template)?k.template:(mods.find(m=>/modelo|padr[aã]o|post/i.test(m.nome))||{}).id||"";
    box.innerHTML=`<p class="hint">Pasta: <b>${esc(info.pasta?.nome||"(a lista não está em pasta: escolha outra)")}</b></p>
      <label class="field" style="margin-top:10px"><span>Modelo de lista salvo no ClickUp (recomendado)</span><select class="in" id="cuoTpl">
        <option value="">Não usar: copiar as visualizações da lista modelo</option>${mods.map(m=>`<option value="${esc(m.id)}" ${m.id===tplAtual?"selected":""}>${esc(m.nome)}</option>`).join("")}</select></label>
      <p class="hint" style="margin-top:4px">${mods.length?"Com um modelo salvo, a lista nova já nasce com Lista, Quadro, Calendário, Artes e Vídeos na ordem e com os ícones certos, sem visualizações repetidas.":"Nenhum modelo de lista salvo no ClickUp ainda."} Para criar: monte uma lista sem tarefas com as visualizações do jeito certo e, no menu da lista, use Modelos › Salvar como modelo.</p>
      <div id="cuoVw"><h3 style="margin:14px 0 8px;font-size:15px">Visualizações para copiar (só sem modelo salvo)</h3>
      <div>${info.views.map(v=>`<label style="display:inline-flex;gap:6px;align-items:center;margin:0 14px 6px 0"><input type="checkbox" data-vw value="${esc(v.nome)}" ${vSel(v)?"checked":""}>${esc(v.nome)}</label>`).join("")}</div>
      <p class="hint" style="margin-top:4px">Sem modelo salvo, o ClickUp não deixa mexer nas visualizações que ele cria sozinho, nem nos ícones: elas podem ficar repetidas.</p></div>
      <div class="grid2" style="margin-top:12px">
        <label class="field"><span>Status das tarefas novas</span><select class="in" id="cuoSt">${st}</select></label><span></span>
        <label class="field"><span>Nome das tarefas de arte</span><input class="in" id="cuoNA" value="${esc(k.nomeArte)}"></label>
        <label class="field"><span>Tag das artes</span><input class="in" id="cuoTA" value="${esc(k.tagArte)}" list="cuoTags"></label>
        <label class="field"><span>Nome das tarefas de vídeo</span><input class="in" id="cuoNV" value="${esc(k.nomeVideo)}"></label>
        <label class="field"><span>Tag dos vídeos</span><input class="in" id="cuoTV" value="${esc(k.tagVideo)}" list="cuoTags"></label>
      </div><datalist id="cuoTags">${info.tags.map(t=>`<option value="${esc(t)}">`).join("")}</datalist>
      <p class="hint" style="margin-top:8px">A tag tem que ser escrita igual à do ClickUp (com o ponto: • arte, • vídeo), senão o ClickUp cria uma tag nova.</p>
      <h3 style="margin:16px 0 6px;font-size:15px">Em todas as tarefas</h3><div>${pessoas("fixos")}</div>
      ${CUO_PAPEIS.map(([p,r,f])=>`<h3 style="margin:14px 0 6px;font-size:15px">${r} <small style="color:var(--muted);font-weight:400">(${f})</small></h3><div>${pessoas(p)}</div>`).join("")}
      <p class="hint" style="margin-top:8px">Marque quem pode fazer cada papel. Na ficha de cada cliente você escolhe a pessoa, e o Core sugere quem está com menos clientes.</p>`;
    $("#cuoOk",w).disabled=!info.pasta;
    const tv=()=>{$("#cuoVw",w).style.display=$("#cuoTpl",w).value?"none":""};$("#cuoTpl",w).onchange=tv;tv();
  };
  const carrega=async(id,trocou)=>{
    info=null;pinta();if(!id)return;$("#cuoInfo",w).innerHTML=`<div class="loading">Lendo a lista modelo…</div>`;
    try{info=await PDB.clickup({acao:"modelo",lista:id,status:k.status});pinta(trocou)}
    catch(e){$("#cuoInfo",w).innerHTML=`<div class="banner">Não foi possível ler a lista: ${esc(e.message||e)}</div>`}
  };
  $("#cuoMod",w).onchange=e=>carrega(e.target.value,true);
  if(padrao)carrega(padrao,padrao!==k.modelo);
  $("#cuoOk",w).onclick=async e=>{
    const pega=p=>[...w.querySelectorAll(`[data-pp="${p}"]:checked`)].map(x=>+x.value);
    const papeis=Object.fromEntries(["fixos",...CUO_PAPEIS.map(x=>x[0])].map(p=>[p,pega(p)]));
    const tpl=$("#cuoTpl",w).value,tplNome=(info.modelos||[]).find(m=>m.id===tpl)?.nome||"";
    const novo={v:2,template:tpl,templateNome:tplNome,modelo:info.lista.id,modeloNome:info.lista.nome,pastaNome:info.pasta?.nome||"",status:$("#cuoSt",w).value||"raiz",
      nomeArte:$("#cuoNA",w).value.trim()||"ARTE",nomeVideo:$("#cuoNV",w).value.trim()||"VIDEO",tagArte:$("#cuoTA",w).value.trim(),tagVideo:$("#cuoTV",w).value.trim(),
      views:[...w.querySelectorAll("[data-vw]:checked")].map(x=>x.value),papeis,nomes:Object.fromEntries(info.membros.map(m=>[m.id,m.nome]))};
    e.target.disabled=true;
    try{const data={...S.settings,clickupOnb:novo};await store.saveSettings(data);S.settings=data;w.remove();toast("Ajustes do onboarding salvos.");
      const faltam=(await cuoRows()).filter(r=>r.clickup_list&&!r.equipe).length;
      if(faltam&&confirm(`${ptPlural(faltam,"cliente já ligado ao ClickUp ainda não tem","clientes já ligados ao ClickUp ainda não têm")} a equipe definida no Core. Quer puxar a equipe de cada um pelas tarefas do ClickUp agora? (Você confere antes de salvar.)`))cuoPuxarModal(depois);
      else depois&&depois()}
    catch(err){console.error(err);toast("Não foi possível salvar: "+(err.message||err),7000);e.target.disabled=false}
  };
}

// lê quem está nas tarefas (em RAIZ, ou nas recentes) de cada cliente e preenche a equipe que ainda está vazia no Core
async function cuoPuxarModal(depois){
  const k=cuoCfg(),w=modal(`<h2>Puxar equipe pelo ClickUp</h2><div id="cuPB"><div class="loading">Lendo as tarefas do ClickUp…</div></div>`);
  const rows=await cuoRows(),vivos=new Set(S.clients.filter(live).map(c=>c.id));
  const lig=rows.filter(r=>r.clickup_list&&vivos.has(r.client_id));
  let ts;try{const r=await PDB.clickup({acao:"tarefas",listas:[...new Set(lig.map(r=>r.clickup_list))]});ts=r.tarefas||[]}
  catch(e){$("#cuPB",w).innerHTML=`<div class="banner">Não foi possível ler as tarefas: ${esc(e.message||e)}</div><div class="foot"><span class="spacer"></span><button class="btn primary" id="cuPNo">Fechar</button></div>`;$("#cuPNo",w).onclick=()=>w.remove();return}
  const idDe=Object.fromEntries(Object.entries(k.nomes||{}).map(([id,n])=>[n,+id]));
  const tipoT=t=>t.tags.some(x=>/v[ií]deo/i.test(x))?"video":t.tags.some(x=>/arte/i.test(x))?"arte":"";
  const props=[];
  for(const r of lig){
    const daLista=ts.filter(t=>t.lista===r.clickup_list&&!t.pai),ehRaiz=t=>t.status.toLowerCase()===String(k.status).toLowerCase();
    const doTipo=tipo=>{const xs=daLista.filter(t=>tipo==="todos"||tipoT(t)===tipo),rz=xs.filter(ehRaiz);return rz.length?rz:xs};   // prefere as tarefas em RAIZ
    const eq=cuoEquipe(r.client_id,rows,k),novo={...eq};
    const top=(tipo,pool,fora)=>{const n={};for(const t of doTipo(tipo))for(const nm of t.responsaveis){const id=idDe[nm];if(id&&pool.includes(id)&&!fora.includes(id)&&!k.papeis.fixos.includes(id))n[id]=(n[id]||0)+1}
      return+Object.entries(n).sort((a,b)=>b[1]-a[1])[0]?.[0]||null};
    if(!novo.social)novo.social=top("todos",k.papeis.social,[]);
    if(!novo.designer)novo.designer=top("arte",k.papeis.designer,[novo.social]);
    if(!novo.filmmaker)novo.filmmaker=top("video",k.papeis.filmmaker,[novo.social]);
    if(!novo.editor)novo.editor=top("video",k.papeis.editor,[novo.social,novo.filmmaker])||top("video",k.papeis.editor,[novo.social]);
    for(const p in novo)if(!novo[p])delete novo[p];
    if(CUO_PAPEIS.some(([p])=>(+eq[p]||0)!==(+novo[p]||0))||!r.equipe)props.push({r,novo,nome:S.clients.find(c=>c.id===r.client_id)?.name||r.client_id});
  }
  props.sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"));
  const nm=id=>id?esc(cuoNm(k,id)):`<span style="color:var(--muted)">—</span>`;
  $("#cuPB",w).innerHTML=!props.length?`<p class="hint">Nada para preencher: todos os clientes ligados já têm equipe.</p><div class="foot"><span class="spacer"></span><button class="btn primary" id="cuPNo">Fechar</button></div>`
    :`<p class="sub" style="margin:-10px 0 12px">Só preenche o que está vazio no Core. Confira e desmarque o que estiver errado; dá para corrigir depois na ficha de cada cliente.</p>
    <div class="pt-tw"><table><thead><tr><th></th><th style="text-align:left">Cliente</th>${CUO_PAPEIS.map(([,r])=>`<th>${r}</th>`).join("")}</tr></thead><tbody>
    ${props.map((x,i)=>`<tr><td><input type="checkbox" data-i="${i}" checked></td><td style="text-align:left">${esc(x.nome)}</td>${CUO_PAPEIS.map(([p])=>`<td>${nm(x.novo[p])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <div class="foot"><button class="btn ghost" id="cuPNo">Cancelar</button><span class="spacer"></span><button class="btn primary" id="cuPOk">Salvar equipe dos marcados</button></div>`;
  $("#cuPNo",w).onclick=()=>{w.remove();depois&&depois()};
  const ok=$("#cuPOk",w);if(ok)ok.onclick=async e=>{
    const sel=[...w.querySelectorAll("[data-i]:checked")].map(x=>props[+x.dataset.i]);if(!sel.length){toast("Nenhum marcado.");return}
    e.target.disabled=true;
    try{const salvos=await PDB.ligar(sel.map(x=>({client_id:x.r.client_id,equipe:x.novo})));cuoGuardar(salvos);w.remove();toast(`Equipe salva em ${ptPlural(sel.length,"cliente","clientes")}.`);depois&&depois()}
    catch(err){console.error(err);toast("Não foi possível salvar: "+(err.message||err),7000);e.target.disabled=false}
  };
}

function cuoCriarModal(c,k,eq){
  const a=+c.arts||0,v=+c.videos||0,n2=i=>String(i).padStart(2,"0"),rs=cuoRespTarefas(k,eq);
  const faixa=(nm,q)=>q?`${nm} 01${q>1?` a ${nm} ${n2(q)}`:""}`:"nenhuma";
  const nomes=ids=>ids.map(id=>cuoNm(k,id)).join(", ")||"ninguém";
  const w=modal(`<h2>Criar ${esc(c.name)} no ClickUp</h2>
    <p class="sub" style="margin:-10px 0 14px">Confira o que vai ser criado. Nada que já existe no ClickUp é alterado.</p>
    <div class="d4">
      <div class="d4row"><code>Lista</code><span class="v">${esc(c.name)} · pasta ${esc(k.pastaNome||"do modelo")}</span><span></span></div>
      <div class="d4row"><code>Visualizações</code><span class="v">${esc(k.template?"as do modelo salvo "+(k.templateNome||""):(k.views||[]).join(", ")||"as da lista "+(k.modeloNome||"modelo"))}</span><span></span></div>
      <div class="d4row"><code>Artes (${a})</code><span class="v">${esc(faixa(k.nomeArte,a))}${a?` · ${esc(k.tagArte||"sem tag")} · ${esc(nomes(rs.arte))}`:""}</span><span></span></div>
      <div class="d4row"><code>Vídeos (${v})</code><span class="v">${esc(faixa(k.nomeVideo,v))}${v?` · ${esc(k.tagVideo||"sem tag")} · ${esc(nomes(rs.video))}`:""}</span><span></span></div>
      <div class="d4row"><code>Status</code><span class="v">${esc(String(k.status).toUpperCase())}</span><span></span></div>
    </div>
    ${!a&&!v?`<p class="hint" style="margin-top:12px">O pacote está sem artes e sem vídeos: só a lista e as visualizações serão criadas.</p>`:""}
    <div id="cuoRes"></div>
    <div class="foot"><button class="btn ghost" id="cuoNo">Cancelar</button><span class="spacer"></span><button class="btn primary" id="cuoGo">Criar no ClickUp</button></div>`);
  $("#cuoNo",w).onclick=()=>{w.remove();ptFichaClickup(c)};
  const ligar=async l=>{const salvos=await PDB.ligar([{client_id:c.id,clickup_list:l.id,clickup_nome:l.nome}]);cuoGuardar(salvos)};
  const fim=html=>{$("#cuoRes",w).innerHTML=html;w.querySelector(".foot").innerHTML=`<span class="spacer"></span><button class="btn primary" id="cuoFim">Fechar</button>`;
    $("#cuoFim",w).onclick=()=>{w.remove();ptFichaClickup(c)}};
  const vai=async mesmoAssim=>{
    const bt=$("#cuoGo",w);if(bt){bt.disabled=true;bt.textContent="Criando… (leva alguns segundos)"}
    try{
      const r=await PDB.clickup({acao:"criar",modelo:k.modelo,nome:c.name,artes:a,videos:v,mesmoAssim:!!mesmoAssim,
        cfg:{status:k.status,nomeArte:k.nomeArte,nomeVideo:k.nomeVideo,tagArte:k.tagArte,tagVideo:k.tagVideo,respArte:rs.arte,respVideo:rs.video,views:k.views||[],template:k.template||""}});
      if(r.semToken)throw new Error("o token do ClickUp ainda não foi cadastrado");
      if(r.existe){
        $("#cuoRes",w).innerHTML=`<div class="banner" style="margin-top:14px">Já existe a lista <b>${esc(r.existe.nome)}</b> nessa pasta. Quer só ligar o cliente a ela, ou criar outra mesmo assim?</div>`;
        w.querySelector(".foot").innerHTML=`<button class="btn ghost" id="cuoNo">Cancelar</button><span class="spacer"></span><button class="btn ghost" id="cuoDup">Criar outra</button><button class="btn primary" id="cuoLig">Ligar à que existe</button>`;
        $("#cuoNo",w).onclick=()=>{w.remove();ptFichaClickup(c)};
        $("#cuoDup",w).onclick=()=>{w.querySelector(".foot").innerHTML=`<span class="spacer"></span><button class="btn primary" id="cuoGo" disabled>Criando…</button>`;vai(true)};
        $("#cuoLig",w).onclick=async()=>{try{await ligar(r.existe);toast("Cliente ligado à lista do ClickUp.");w.remove();ptFichaClickup(c)}catch(e){toast("Não foi possível ligar: "+(e.message||e),7000)}};
        return;
      }
      await ligar(r.lista);
      fim(`<div class="pt-alert" style="margin-top:14px"><b>Pronto.</b> Lista ${esc(r.lista.nome)} criada na pasta ${esc(r.pasta||"")} com ${r.criadas} de ${r.total} tarefas${r.views?.length?` e as visualizações ${esc(r.views.join(", "))}`:""}. O cliente já está ligado na aba Postagens.
        ${r.lista.url?` <a href="${esc(r.lista.url)}" target="_blank" rel="noopener">Abrir no ClickUp</a>`:""}</div>
        ${r.avisos?.length?`<div class="banner" style="margin-top:10px"><b>Atenção:</b><br>${r.avisos.map(esc).join("<br>")}</div>`:""}`);
    }catch(e){console.error(e);fim(`<div class="banner" style="margin-top:14px">Não foi possível criar: ${esc(e.message||e)}</div>`)}
  };
  $("#cuoGo",w).onclick=()=>vai(false);
}
