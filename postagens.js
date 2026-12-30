/* =================== POSTAGENS (controle semanal da social media) ===================
   Uma linha por cliente, caixinhas para ticar artes e vídeos postados na semana, estoque de "prontos",
   produção do mês e resumos por dia e por responsável. Trazido do "Controle de Postagens" da social media.
   Clientes: os ativos e em iniciação da AURIA. A meta de cada um vem do pacote (artes/vídeos por mês) até alguém configurar.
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
      if(body.acao==="implantacao"){await new Promise(r=>setTimeout(r,400));const st=["em andamento","aguardando cliente","concluído"];
        window.__impl=window.__impl||S.clients.slice(0,6).map((c,i)=>({id:"imp"+i,nome:c.name,url:"#",status:st[i%3],tipo:i%3===2?"closed":"custom",tags:i===1?["pago"]:[],criado:Date.now()-i*864e5}));
        return{em:new Date().toISOString(),lista:{id:"Limp",nome:"IMPLEMENTAÇÃO"},status:st.map(n=>({nome:n})),tarefas:window.__impl}}
      if(body.acao==="artes"){await new Promise(r=>setTimeout(r,300));const[y,m]=body.mes.split("-").map(Number);
        return{artes:[3,9,16,24,30].map((dd,i)=>({id:"art"+i,nome:`ARTE 0${i+1} - ${["OFERTA","NOVIDADE","CARROSSEL","DICA","FIM DE MÊS"][i]}`,url:"#",status:"pronto",prazo:+new Date(y,m-1,dd,12),
          drive:i===4?[]:i===2?["1AbCdEfGhIjKlMnOpQrStUvWxYz0"+i,"1AbCdEfGhIjKlMnOpQrStUvWxYz9"+i]:["1AbCdEfGhIjKlMnOpQrStUvWxYz0"+i]}))}}
      if(body.acao==="etiqueta"){const t=(window.__impl||[]).find(x=>x.id===body.tarefa);if(t)t.tags=body.ligar?["pago"]:[];return{ok:true}}
      if(body.acao==="apagar"){window.__cuoApagar=body;return body.confirmar?{ok:true}:{nome:"LISTA DEMO",tarefas:16}}
      if(body.acao==="criar"){await new Promise(r=>setTimeout(r,500));if(/existe/i.test(body.nome)&&!body.mesmoAssim)return{existe:{id:"Lold",nome:body.nome,url:"#"}};
        window.__cuoUltimo=body;return{lista:{id:"Lnovo"+Date.now(),nome:body.nome,url:"#"},pasta:"POSTS",views:["Lista","Quadro","Calendário","Artes","Vídeos"],criadas:body.artes+body.videos,total:body.artes+body.videos,avisos:[]}}
      if(body.acao==="listas")return{listas:S.clients.map((c,i)=>({id:"L"+i,nome:c.name,pasta:"Clientes",espaco:"Social media",equipe:"2L"})).concat([{id:"Lx",nome:"Interno",pasta:"",espaco:"Geral",equipe:"2L"}])};
      const ag=Date.now(),d=864e5,mes=PT_MESN[new Date().getMonth()],h=[...String(body.listas)].reduce((a,c)=>a+c.charCodeAt(0),0);
      await new Promise(r=>setTimeout(r,800));
      return{em:new Date().toISOString(),tarefas:(body.listas||[]).flatMap((l,i)=>{const n=(h+i)%4,out=[
        {id:l+"a",lista:l,nome:"ARTE 05",url:"#",status:"em produção",cor:"#f9d900",tipo:"custom",prazo:ag-d,feito:null,responsaveis:["Camila Souza","Lucas","Vitória"],tags:["• arte",mes]},
        {id:l+"v",lista:l,nome:"VIDEO 03",url:"#",status:"raiz",cor:"#ccc",tipo:"open",prazo:null,feito:null,responsaveis:["Camila Souza","Gabriel","Vitória"],tags:["• vídeo"]},
        {id:l+"p",lista:l,nome:"ARTE 04 - NATAL",url:"#",status:"pronto para postar",cor:"#1090e0",tipo:"done",prazo:ag+5*d,feito:ag-d,responsaveis:["Bruna"],tags:["• arte",mes]},
        {id:l+"g",lista:l,nome:"VIDEO 02",url:"#",status:"programado",cor:"#7b68ee",tipo:"done",prazo:ag+2*d,feito:ag-d,responsaveis:["Bruna"],tags:["• vídeo",mes]}];
        for(let k=0;k<=n;k++)out.push({id:l+"c"+k,lista:l,nome:`ARTE 0${k+1} - POST`,url:"#",status:"concluído",cor:"#6bc950",tipo:"closed",prazo:ag-(2+k*3)*d,feito:ag-(3+k*3)*d,responsaveis:["Bruna"],tags:["• arte",mes]});
        out.push({id:l+"cv",lista:l,nome:"VIDEO 01",url:"#",status:"concluído",cor:"#6bc950",tipo:"closed",prazo:ag-6*d,feito:ag-7*d,responsaveis:["Bruna"],tags:["• vídeo",mes]});
        return out})}}
  };
})();
async function ptCarregar(){
  const[cfg,m,p,eu]=await Promise.all([PDB.config(),PDB.marcas(),PDB.prontos(),PDB.eu()]);
  PT.cfg=Object.fromEntries(cfg.map(r=>[r.client_id,r]));PT.marcas=m;PT.prontos=p;PT.eu=eu;PT.ok=true;
  ptCuLerCache();ptCuMontar();   // mostra na hora o que foi lido do ClickUp da última vez; a atualização vem em segundo plano
}

/* ---------- ClickUp como fonte das postagens ----------
   Cliente ligado a uma lista do ClickUp não precisa ticar nada: a AURIA conta pelas tarefas.
   concluído ou programado = postado (na data de entrega da tarefa; data futura = programado)
   pronto para postar = pronto. Tag "• arte" / "• vídeo" diz o tipo; tag do mês (dezembro…) diz o pacote.
   A última leitura fica guardada no navegador e é atualizada a cada 10 minutos ou no botão Atualizar. */
const PT_CU_K="pt-cu-cache-v1",PT_CU_MIN=10;
const PT_MES_TAG=Object.fromEntries(PT_MESN.map((n,i)=>[norm(n),i]));
const ptCuTipo=t=>{const tg=(t.tags||[]).map(x=>norm(x));if(tg.some(x=>/video/.test(x)))return"video";if(tg.some(x=>/arte/.test(x)))return"arte";
  const n=norm(t.nome||"");return/^(video|reels?)\b/.test(n)?"video":/^arte\b/.test(n)?"arte":""};
// regra única (status-clickup.js): postada e programada contam como postagem (na data da tarefa); pronta = pronta para postar
const ptCuFase=t=>{const f=cuFase(t);return f==="postada"||f==="programada"?"post":f==="pronta"?"pronto":""};
const ptCuPac=(t,dia)=>{for(const x of t.tags||[]){const i=PT_MES_TAG[norm(x).trim()];if(i==null)continue;
  const r=ptParse(dia);let y=r.getFullYear();const d=i-r.getMonth();if(d>6)y--;else if(d<-6)y++;return`${y}-${pad(i+1)}`}return""};
const ptCuOn=cid=>!!(PT.cu.tem&&PT.cfg[cid]?.clickup_list);
function ptCuMontar(){
  const porLista={};for(const[cid,r]of Object.entries(PT.cfg))if(r.clickup_list)(porLista[r.clickup_list]=porLista[r.clickup_list]||[]).push(cid);
  const M=[],P=[],TD=ptHoje();
  for(const t of PT.cu.tarefas||[]){
    if(t.pai)continue;const cids=porLista[t.lista];if(!cids)continue;
    const tipo=ptCuTipo(t),f=ptCuFase(t);if(!tipo||!f)continue;
    const dia=ptIso(new Date(t.prazo||t.feito||Date.now())),pac=ptCuPac(t,dia);
    for(const cid of cids){
      if(f==="post")M.push({id:"cu"+t.id,client_id:cid,tipo,dia,pacote:pac||null,cu:t});
      else{const venc=+S.clients.find(c=>c.id===cid)?.due_day||null;P.push({id:"cu"+t.id,client_id:cid,tipo,mes:pac||ptCicloDoDia(venc,dia>TD?dia:TD).id,cu:t})}
    }
  }
  PT.cuM=M;PT.cuP=P;PT._pac=null;
}
function ptCuLerCache(){
  try{const o=JSON.parse(localStorage.getItem(PT_CU_K)||"null");
    if(o&&Array.isArray(o.tarefas)){PT.cu.tarefas=o.tarefas;PT.cu.em=new Date(o.em);PT.cu.estado="ok";PT.cu.tem=true;PT.cu.listasLidas=o.listas||[]}}catch(e){}
}
function ptCuGravarCache(listas){
  try{localStorage.setItem(PT_CU_K,JSON.stringify({em:PT.cu.em.toISOString(),listas,tarefas:PT.cu.tarefas.map(t=>({id:t.id,lista:t.lista,nome:t.nome,url:t.url,status:t.status,cor:t.cor,tipo:t.tipo,prazo:t.prazo,feito:t.feito,responsaveis:t.responsaveis,tags:t.tags,pai:t.pai}))}))}
  catch(e){console.warn("Não deu para guardar o ClickUp no navegador",e)}
}
const ptCuListas=()=>[...new Set(Object.values(PT.cfg).map(r=>r.clickup_list).filter(Boolean))];
const ptCuVelho=()=>{if(!PT.cu.em)return true;if(Date.now()-PT.cu.em.getTime()>PT_CU_MIN*6e4)return true;const ja=new Set(PT.cu.listasLidas||[]);return ptCuListas().some(l=>!ja.has(l))};
// confere a cada minuto, enquanto a aba Postagens está aberta, se a leitura passou de 10 minutos
function ptCuAuto(){
  if(PT.cu.estado!=="sem"&&!PT.cu.busy&&ptCuVelho())ptClickupTarefas(false);
  if(!PT._iv)PT._iv=setInterval(()=>{if(S.view==="postagens"&&!document.hidden&&!PT.cu.busy&&PT.cu.estado!=="sem"&&ptCuVelho())ptClickupTarefas(false)},6e4);
}

/* ---------- meta de cada cliente ----------
   Sem configuração: usa o pacote da AURIA (artes e vídeos por mês) dividido por semana. */
function ptMetaPadrao(qtd){qtd=+qtd||0;if(!qtd)return null;const sem=Math.max(1,Math.round(qtd/4.3));return{min:sem,per:"sem",mensal:qtd}}
// primeiro pacote do cliente: o que fecha no primeiro vencimento (pelo menos 30 dias depois da entrada).
// Antes dele não tem meta (só conta) e tudo o que sair antes entra nesse primeiro pacote.
function ptPrimeiroPac(c){const fd=typeof primeiroVenc==="function"?primeiroVenc(c):null;if(!fd)return null;
  const k=ptCicloDoDia(+c.due_day||null,fd);return{id:k.id,S:k.S}}
function ptClientes(){
  return S.clients.filter(live).map(c=>{
    const k=PT.cfg[c.id],p1=ptPrimeiroPac(c),ini1=p1&&p1.S>PT_INICIO?p1.S:PT_INICIO;
    const base={id:c.id,nome:c.name,resp:k?.resp||"",obs:k?.obs||"",arte:c.arts_unl?{livre:true}:ptMetaPadrao(c.arts),video:c.videos_unl?{livre:true}:ptMetaPadrao(c.videos),inicio:ini1,pac1:p1?.id||null,padrao:true,oculto:!!k?.oculto,
      clickup:k?.clickup_list||"",clickupNome:k?.clickup_nome||"",venc:+c.due_day||null,fim:stOf(c)==="aviso"?c.end_date||null:null};
    // linha criada só para ligar o ClickUp (configurado=false) continua usando a meta do pacote
    return k&&k.configurado!==false?{...base,arte:k.arte,video:k.video,inicio:[k.inicio||PT_INICIO,ini1].sort()[1],padrao:false}:base;
  });
}
// cliente ligado ao ClickUp: as postagens vêm das tarefas; os outros: das marcações feitas aqui
const ptFonteM=cid=>ptCuOn(cid)?PT.cuM||[]:PT.marcas;
const ptMarcasDe=(cid,tipo)=>{PT._pac=PT._pac||{};const k="m|"+cid+"|"+tipo;if(PT._pac[k])return PT._pac[k];
  return PT._pac[k]=ptFonteM(cid).filter(m=>m.client_id===cid&&m.tipo===tipo).map(m=>({...m,d:m.dia})).sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0)};
// a que pacote cada postagem conta: o escolhido ao marcar; se ficou no automático, o pacote da data.
// Na folga logo depois do fechamento (até 7 dias no vence 20, até dia 10 no vence 10), conta para o pacote que fechou se ele ainda não estava completo.
function ptPacotesDe(c,tipo){
  const k=c.id+"|"+tipo;PT._pac=PT._pac||{};if(PT._pac[k])return PT._pac[k];
  const meta=c[tipo]&&c[tipo].mensal||0,cont={},map={};
  for(const m of ptMarcasDe(c.id,tipo)){let id=m.pacote;
    if(!id){const cur=ptCicloDoDia(c.venc,m.d),ant=ptCicloPorId(c.venc,ptMesSeg(cur.id,-1));id=m.d<=ant.limite&&meta&&(cont[ant.id]||0)<meta?ant.id:cur.id}
    if(c.pac1&&id<c.pac1)id=c.pac1;   // antes do primeiro vencimento: conta para o primeiro pacote
    map[m.id]=id;cont[id]=(cont[id]||0)+1}
  return PT._pac[k]=map;
}
const ptProntosDe=(mes,cid,tipo)=>(ptCuOn(cid)?PT.cuP||[]:PT.prontos).filter(p=>p.client_id===cid&&p.tipo===tipo&&p.mes===mes);
// estoque de prontos: no ClickUp a tarefa sai de "pronto" quando vai para concluído; nas marcações daqui, postar consome um pronto
const ptEstoque=(cid,prN,prP,mesN,postP)=>ptCuOn(cid)?prN+prP:Math.max(0,Math.max(0,prP-postP)+prN-mesN);

/* ---------- regra da semana (igual ao controle da social media) ---------- */
// W = segunda-feira da semana olhada. Postagem com data futura = programada (conta na semana da data).
const ptHoje=()=>ptIso(new Date());
const ptStartMon=()=>{const c=ptCurMon(),a=ptMonday(ptParse(PT_INICIO));return c<a?a:c};
function ptRef(W=PT.wk){const c=ptCurMon().getTime(),w=W.getTime();if(w===c){const t=new Date();return{day:ptIso(t),passEnd:ptIso(t),cur:true}}if(w<c)return{day:ptIso(ptAdd(W,6)),passEnd:ptIso(ptAdd(W,7))};return{day:ptIso(W),passEnd:ptIso(W),fut:true}}
function ptPeriodo(per,day){const d=ptParse(day);if(per==="mes"){const S=new Date(d.getFullYear(),d.getMonth(),1),E=new Date(d.getFullYear(),d.getMonth()+1,0);return[ptIso(S),ptIso(E)]}
  if(per==="quinz"){const k=Math.floor(ptDias(PT_INICIO,day)/14);const S=ptAdd(ptParse(PT_INICIO),k*14);return[ptIso(S),ptIso(ptAdd(S,13))]}const S=ptMonday(d);return[ptIso(S),ptIso(ptAdd(S,6))]}
function ptPeriodoAnterior(per,S){const s=ptParse(S);if(per==="mes"){const P=new Date(s.getFullYear(),s.getMonth()-1,1);return[ptIso(P),ptIso(ptAdd(s,-1))]}const n=per==="quinz"?14:7;return[ptIso(ptAdd(s,-n)),ptIso(ptAdd(s,-1))]}
/* Cliente com pacote antigo em andamento (ficou parado, voltou e ainda estamos entregando o mês passado):
   é o que as tags do ClickUp mostram, ou seja, a última postagem ainda é de um pacote que já fechou.
   Aqui o que vale é a frequência combinada: soma as últimas semanas (semana com postagem a mais compensa a que teve a menos)
   e o que faltou na semana passada só é cobrado quando falta pelo menos uma semana inteira de postagem. Some sozinho quando ele volta para o pacote do mês. */
function ptPacoteAntigo(c,tipo,ate){
  if(!ptCuOn(c.id))return"";
  const m=ptMarcasDe(c.id,tipo).filter(t=>t.pacote&&t.d<=ate).pop();if(!m)return"";
  return m.pacote<ptCicloDoDia(c.venc,m.d).id&&m.d>ptCicloPorId(c.venc,m.pacote).limite?m.pacote:"";
}
function ptFrequencia(c,per,min,ts,S,ini){   // períodos já fechados antes de S: 4 semanas, 2 quinzenas ou 1 pacote
  let ps=S,n=0,feitos=0;
  for(let i=per==="sem"?4:per==="quinz"?2:1;i>0;i--){
    const[a,b]=per==="mes"?(k=>[k.S,k.E])(ptCicloPorId(c.venc,ptMesSeg(ptCicloDoDia(c.venc,ps).id,-1))):ptPeriodoAnterior(per,ps);
    if(a<ini)break;n++;feitos+=ts.filter(t=>t.d>=a&&t.d<=b).length;ps=a}
  const comb=min*n,deve=Math.max(0,comb-feitos);
  return{n,feitos,comb,deve:deve>=min?deve:0};
}
function ptLinha(c,tipo,W=PT.wk){
  const cfg=c[tipo];if(!cfg)return null;
  const r=ptRef(W),wkS=ptIso(W),wkE=ptIso(ptAdd(W,6));
  const tsAll=ptMarcasDe(c.id,tipo),ts=tsAll.filter(t=>t.d<=wkE),inWeek=ts.filter(t=>t.d>=wkS);
  const ini=c.inicio&&c.inicio>PT_INICIO?c.inicio:PT_INICIO;
  const ciclo=ptCicloDoDia(c.venc,r.day),pac=ptPacotesDe(c,tipo),mId=ciclo.id,pmId=ptMesSeg(mId,-1);
  const mesN=(r.fut||r.cur?tsAll:ts).filter(t=>pac[t.id]===mId).length;
  const prN=ptProntosDe(mId,c.id,tipo).length,prP=ptProntosDe(pmId,c.id,tipo).length;
  const estoque=ptEstoque(c.id,prN,prP,mesN,tsAll.filter(t=>pac[t.id]===pmId).length);
  const aMais=cfg.mensal?mesN+estoque-cfg.mensal:null;
  const prod={pr:prN,estoque,aMais,mId,ciclo,depois:r.fut?0:tsAll.filter(t=>t.d>wkE).length};
  // antes do início do controle: só mostra o que saiu, sem meta nem atraso
  if(wkE<ini)return{tipo,pre:true,feitos:inWeek.length,inWeek,inP:inWeek,need:0,prevDef:0,atras:0,faltam:0,boxes:0,st:"ok",mesN,cfg,fut:true,...prod,ini};
  if(cfg.livre)return{tipo,livre:true,feitos:inWeek.length,inWeek,inP:inWeek,st:"ok",faltam:0,atras:0,boxes:0,need:0,prevDef:0,mesN,cfg,fut:r.fut,...prod};
  const min=Math.max(1,+cfg.min||1),max=Math.max(min,+cfg.max||min),per=cfg.per||"sem";
  // "por mês" segue o pacote do cliente (vencimento), não o mês do calendário
  const[S,E]=per==="mes"?[ciclo.S,ciclo.E]:ptPeriodo(per,r.day),inP=ts.filter(t=>t.d>=S&&t.d<=E);
  const total=ptDias(S,E)+1,passed=r.fut?0:Math.max(0,Math.min(total,ptDias(S,r.passEnd)));
  const expected=Math.floor(min*passed/total);
  const[PS,PE]=per==="mes"?(k=>[k.S,k.E])(ptCicloPorId(c.venc,pmId)):ptPeriodoAnterior(per,S);
  const antigo=ptPacoteAntigo(c,tipo,wkE<ptHoje()?wkE:ptHoje()),frq=antigo?ptFrequencia(c,per,min,ts,S,ini):null;
  // semana passada começou num pacote que fechou completo: não sobra nada dela para esta semana
  const antN=tsAll.filter(t=>pac[t.id]===pmId).length,antCheio=!!cfg.mensal&&antN>=cfg.mensal;
  const def0=PS>=ini&&!(antCheio&&ptCicloDoDia(c.venc,PS).id===pmId)?Math.max(0,min-ts.filter(t=>t.d>=PS&&t.d<=PE).length):0,prevDef=frq?Math.min(def0,frq.deve):def0;   // só alivia, nunca cobra a mais
  const feitos=inP.length,need0=min+prevDef;
  // o que falta e já está programado para depois desta semana, dentro do mesmo pacote, não conta como falta nem atraso
  // (a equipe produziu adiantado e distribuiu as postagens pelas semanas)
  const prog=r.fut?0:tsAll.filter(t=>t.d>wkE&&pac[t.id]===mId).length;
  const atras0=Math.max(0,prevDef+expected-feitos),faltam0=Math.max(0,need0-feitos);
  let atras=Math.max(0,atras0-prog),faltam=Math.max(0,faltam0-prog);
  // quem manda é a entrega do pacote do mês (mesN já conta o programado): pacote completo não deve nada nesta semana, e nunca se cobra mais do que falta nele
  const resto=cfg.mensal&&!(c.pac1&&mId<c.pac1)?Math.max(0,cfg.mensal-mesN):null,completo=resto===0;
  if(resto!=null){
    atras=Math.min(atras,resto);faltam=Math.min(faltam,resto);
    // pacote no ritmo (entregue até hoje >= parte do mês que já passou): semana mais fraca não é atraso. Só vale se o pacote anterior fechou completo
    if(!antigo&&!r.fut){const S0=ini>PT_INICIO&&ini>ciclo.S?ini:ciclo.S,dias=ptDias(S0,ciclo.E)+1,foi=Math.max(0,Math.min(dias,ptDias(S0,r.passEnd)));
      const antOk=antCheio||(c.pac1&&pmId<c.pac1);
      if(antOk)atras=Math.min(atras,Math.max(0,Math.floor(cfg.mensal*foi/dias)-mesN))}
  }
  // pacote anterior: na folga, só avisa; passou da folga sem completar, é atraso de verdade.
  // Só vale para pacote que fechou depois do começo do controle e que a leitura do ClickUp (45 dias) ainda alcança inteiro
  let atrasPac=0,deveAnt=0;
  if(r.cur&&!antigo&&cfg.mensal){
    const kA=ptCicloPorId(c.venc,pmId),devA=(c.pac1&&pmId<c.pac1)||kA.E<PT_INICIO||(c.inicio&&c.inicio>kA.E)||ptDias(kA.S,r.day)>45?0:Math.max(0,cfg.mensal-antN);
    if(devA&&r.day>kA.limite){deveAnt=devA;atras=Math.max(atras,devA);faltam=Math.max(faltam,devA)}
    else if(!atras){
      // pacote atual: quanto já devia ter saído pela parte do mês que passou, menos o postado, o programado e o pronto
      const S0=ini>PT_INICIO&&ini>ciclo.S?ini:ciclo.S,dias=ptDias(S0,ciclo.E)+1,foi=Math.max(0,Math.min(dias,ptDias(S0,r.passEnd)));
      const ritmo=resto==null?0:Math.floor(cfg.mensal*foi/dias)-(ptCuOn(c.id)?mesN+prN:Math.max(mesN,prN));
      atrasPac=Math.max(0,ritmo)+(devA?Math.max(0,ptCuOn(c.id)?devA-prP:cfg.mensal-Math.max(antN,prP)):0)}
  }
  const need=deveAnt?feitos+faltam:completo?Math.min(need0,feitos):need0,sobra=deveAnt?0:Math.max(0,Math.min(prevDef,need-min)),cob=completo?0:Math.min(prog,faltam0);
  return{tipo,per,min,max,feitos,inWeek,inP,need,prevDef:sobra,atras,faltam,cob,completo,boxes:deveAnt?Math.max(need,max):completo?feitos:max+prevDef,atrasPac,deveAnt,pmId,st:atras>0?"late":faltam>0?"pend":"ok",mesN,cfg,S,E,fut:r.fut,antigo,frq,...prod};
}
function ptCliente(c,W=PT.wk){const a=ptLinha(c,"arte",W),v=ptLinha(c,"video",W),ls=[a,v].filter(Boolean);
  return{c,a,v,st:!ls.length?"zero":ls.every(l=>l.pre)?"pre":ls.some(l=>l.st==="late")?"late":ls.some(l=>l.st==="pend")?"pend":"ok"}}
const ptMesNome=id=>PT_MESN[+String(id).slice(5,7)-1]||"";
const ptFreq=l=>{if(l.livre)return"ilimitado";const q=l.max>l.min?`${l.min} a ${l.max}`:l.min;return l.per==="quinz"?`${q} a cada 15 dias`:l.per==="mes"?`${q} por mês`:`${q} por semana`};
// números do mês inteiro (visão Mês, produção e resumo)
// id = pacote (aaaa-mm do mês em que fecha)
function ptMesStat(c,tipo,id){
  const cfg=c[tipo];if(!cfg)return null;
  const ciclo=ptCicloPorId(c.venc,id),pv=ptMesSeg(id,-1),pac=ptPacotesDe(c,tipo),ts=ptMarcasDe(c.id,tipo);
  const inM=ts.filter(t=>pac[t.id]===id),post=inM.length,prog=inM.filter(t=>t.d>ptHoje()).length,postP=ts.filter(t=>pac[t.id]===pv).length;
  const prN=ptProntosDe(id,c.id,tipo).length,prP=ptProntosDe(pv,c.id,tipo).length;
  const estoque=ptEstoque(c.id,prN,prP,post,postP),mensal=cfg.livre||(c.pac1&&id<c.pac1)?null:(cfg.mensal||null);
  return{tipo,post,prog,estoque,mensal,pr:prN,aMais:mensal?post+estoque-mensal:null,falta:mensal?Math.max(0,mensal-post):0,livre:!!cfg.livre,ciclo};
}
const ptSemanasDoMes=m=>{const last=new Date(m.getFullYear(),m.getMonth()+1,0),out=[];for(let w=ptMonday(m);w<=last;w=ptAdd(w,7))out.push(w);return out};
function ptSemanaRefDoMes(){const cm=ptCurMon(),ws=ptSemanasDoMes(PT.mes);if(ws.some(w=>w.getTime()===cm.getTime()))return cm;return ws[0]>cm?ws[0]:ws[ws.length-1]}
const ptCap=s=>s.charAt(0).toUpperCase()+s.slice(1);

/* ---------- tela ---------- */
function ptEstilo(){if($("#pt-style"))return;const st=document.createElement("style");st.id="pt-style";st.textContent=`
  .pt-wk{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.pt-wk b{font-size:16px;padding:0 6px;white-space:nowrap}
  .pt-seg{display:inline-flex;border:1px solid var(--line);border-radius:var(--r-ctl,12px);overflow:hidden;margin-right:4px}
  .pt-seg button{padding:7px 14px;border:0;background:var(--surface);color:var(--text);font-weight:700;cursor:pointer}.pt-seg button[aria-pressed="true"]{background:var(--text);color:var(--bg)}
  .pt-sum{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(4,minmax(0,1fr));gap:10px;margin:14px 0}
  @media(max-width:900px){.pt-sum{grid-template-columns:repeat(2,minmax(0,1fr))}.pt-sum .big{grid-column:1/-1}}
  .pt-box{border:1px solid var(--line);background:var(--surface);border-radius:var(--r-md,14px);padding:12px 14px}
  .pt-box .n{font-size:clamp(26px,3.4vw,40px);font-weight:800;line-height:1;font-variant-numeric:tabular-nums}.pt-box .l{font-size:13px;color:var(--muted);margin-top:4px}
  .pt-box.big{display:flex;flex-wrap:wrap;gap:6px 26px;align-items:end;background:var(--text);color:var(--bg);border-color:var(--text)}.pt-box.big .l{color:inherit;opacity:.7}
  .pt-box.r .n{color:#d93025}.pt-box.g .n{color:#2e9e5b}
  .pt-alert{padding:10px 14px;border-radius:var(--r-ctl,12px);font-weight:500;margin-bottom:12px;background:var(--surface2)}
  .pt-alert.bad{background:color-mix(in srgb,#d93025 14%,transparent)}.pt-alert.bad b{color:#d93025}.pt-alert.good{background:color-mix(in srgb,#2e9e5b 14%,transparent)}
  .pt-alert.info{background:color-mix(in srgb,#0a5cff 12%,transparent)}
  .pt-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}
  .pt-chip{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer;font-weight:600}
  .pt-chip[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}.pt-chip .k{opacity:.7;margin-left:4px}
  .pt-sheet{border:1px solid var(--line);border-radius:var(--r-md,14px);background:var(--surface)}
  .pt-row{display:grid;grid-template-columns:minmax(170px,1.2fr) minmax(200px,1.2fr) minmax(200px,1.2fr) minmax(160px,1fr);gap:12px;align-items:center;padding:10px 14px;border-top:1px solid var(--line)}
  .pt-row.hd{border-top:0;background:var(--surface2);font-size:13px;color:var(--muted);font-weight:700;border-radius:14px 14px 0 0}
  .pt-row.late{background:linear-gradient(90deg,color-mix(in srgb,#d93025 12%,transparent),transparent 55%)}
  .pt-nm{display:flex;flex-direction:column;align-items:flex-start;gap:3px}.pt-nm .cn{font-weight:700;background:none;border:0;padding:0;text-align:left;font-size:15px;color:var(--text);cursor:pointer}.pt-nm .cn:hover{text-decoration:underline}
  .pt-nm small{color:var(--muted);font-size:12px}.pt-resp{font-size:12px;font-weight:700;padding:1px 8px;border-radius:999px;background:var(--surface2);color:var(--muted)}
  .pt-cfg{font-size:11px;font-weight:700;color:#c99a00}
  .pt-ln{display:flex;flex-direction:column;gap:4px}.pt-bx{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
  .pt-t{width:32px;height:32px;border-radius:var(--r-xs,8px);border:2px solid color-mix(in srgb,var(--text) 30%,transparent);background:var(--bg);display:grid;place-items:center;font-weight:800;font-size:15px;padding:0;color:transparent;cursor:pointer}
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
  .pt-pill{display:inline-block;padding:4px 10px;border-radius:var(--r-sm,10px);font-size:13px;font-weight:700}
  .pt-pill.late{background:#d93025;color:#fff}.pt-pill.pend{background:color-mix(in srgb,#ffb400 22%,transparent);color:#a77800}
  .pt-pill.ok{background:color-mix(in srgb,#2e9e5b 16%,transparent);color:#2e9e5b}.pt-pill.zero{background:var(--surface2);color:var(--muted)}
  .pt-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--muted);margin-top:10px}.pt-legend span{display:inline-flex;gap:6px;align-items:center}
  .pt-legend i{width:16px;height:16px;border-radius:5px;display:inline-block;border:2px solid color-mix(in srgb,var(--text) 30%,transparent)}
  .pt-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start}@media(max-width:900px){.pt-two{grid-template-columns:1fr}}
  .pt-tw{border:1px solid var(--line);border-radius:var(--r-md,14px);overflow:auto;background:var(--surface)}
  .pt-tw table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:14px}
  .pt-tw th,.pt-tw td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
  .pt-tw th:first-child,.pt-tw td:first-child{text-align:left}.pt-tw th{font-size:12px;color:var(--muted);background:var(--surface2)}.pt-tw td.l{text-align:left;white-space:normal}
  .pt-red{color:#d93025;font-weight:700}.pt-bar{display:inline-block;height:8px;border-radius:4px;background:#0a5cff;vertical-align:middle;margin-right:6px}.pt-bar.v{background:var(--text)}
  .pt-g4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}@media(max-width:520px){.pt-g4{grid-template-columns:repeat(2,minmax(0,1fr))}}
  .pt-grp{border:1px solid var(--line);border-radius:var(--r-ctl,12px);padding:10px 12px;margin:10px 0}.pt-grp legend{font-weight:700;padding:0 6px}
  .pt-mt{max-height:70vh}.pt-mt table{min-width:760px}.pt-mt th{position:sticky;top:0;z-index:1;text-align:left;line-height:1.2}.pt-mt th small{display:block;font-weight:500}
  .pt-mt td{text-align:left!important;vertical-align:top;white-space:normal}.pt-mt td:first-child,.pt-mt th:first-child{position:sticky;left:0;background:var(--surface);z-index:1;min-width:150px}
  .pt-mt th:first-child{background:var(--surface2);z-index:2}.pt-mt tr.late td:first-child{box-shadow:inset 4px 0 0 #d93025}.pt-mt th.cw{color:var(--text)}
  .pt-wc{display:flex;flex-direction:column;gap:3px;width:100%;background:none;border:0;padding:0;text-align:left;cursor:pointer;color:inherit}
  .pt-mc{display:inline-block;font-size:12px;font-weight:700;padding:2px 8px;border-radius:var(--r-xs,8px);white-space:nowrap}
  .pt-mc.ok{background:color-mix(in srgb,#2e9e5b 16%,transparent);color:#2e9e5b}.pt-mc.pend{background:color-mix(in srgb,#ffb400 22%,transparent);color:#a77800}
  .pt-mc.late{background:#d93025;color:#fff}.pt-mc.fut{background:var(--surface2);color:var(--muted)}
  .pt-tot{font-size:12px;line-height:1.5;white-space:nowrap!important}
  .pt-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.pt-cal .h{font-size:12px;font-weight:700;color:var(--muted);text-align:center}
  .pt-cal .d{border:1px solid var(--line);border-radius:var(--r-sm,10px);padding:6px 8px;min-height:60px;font-size:12px;display:flex;flex-direction:column;gap:2px;background:var(--surface)}
  .pt-cal .d.out{opacity:.4}.pt-cal .d.td{border:2px solid var(--text)}.pt-cal .d b{font-size:14px}.pt-cal .ca{color:#0a5cff;font-weight:700}.pt-cal .cv{font-weight:700}
  .pt-rs{margin-top:18px;border:1px solid var(--line);border-radius:var(--r-md,14px);padding:14px;background:var(--surface)}
  .pt-rs pre{white-space:pre-wrap;font:14px/1.55 inherit;background:var(--surface2);border-radius:var(--r-sm,10px);padding:12px;margin:0;max-height:460px;overflow:auto}
  .pt-tl{list-style:none;margin:8px 0 0;padding:0;border-top:1px solid var(--line)}
  .pt-tl li{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--line);font-size:14px}
  .pt-tl .pg{color:#0a5cff;font-weight:700}.pt-tl .po{color:#2e9e5b;font-weight:700}
  .pt-x{width:36px;height:36px;border:0;background:none;color:var(--muted);font-size:18px;border-radius:var(--r-xs,8px);cursor:pointer}.pt-x:hover{color:#d93025;background:var(--surface2)}
  .pt-dr{display:flex;gap:8px;margin-bottom:8px;align-items:center}
  @media(max-width:760px){.pt-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"nm av" "ar vi";padding:12px}.pt-row.hd{display:none}
    .pt-nm{grid-area:nm}.pt-av{grid-area:av;justify-self:end;text-align:right}.arte{grid-area:ar}.video{grid-area:vi}
    .pt-ln:before{content:attr(data-l);font-size:12px;font-weight:700;color:var(--muted)}}
  @media(max-width:420px){.pt-row{grid-template-areas:"nm av" "ar ar" "vi vi"}}`;document.head.appendChild(st)}

function ptEstilo2(){if($("#pt-style2"))return;const st=document.createElement("style");st.id="pt-style2";st.textContent=`
  .pt-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 14px}
  .pt-top .grow{flex:1}
  .pt-nav{display:inline-flex;align-items:center;gap:4px}.pt-nav b{font-size:16px;padding:0 6px;white-space:nowrap;min-width:150px;text-align:center}
  .pt-upd{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px;color:var(--muted)}.pt-upd b{color:var(--text)}.pt-upd .r{color:#d93025;font-weight:600}
  .pt-spin{display:inline-block;width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:ptgira .8s linear infinite;margin-right:6px;vertical-align:-2px}
  @keyframes ptgira{to{transform:rotate(360deg)}}
  .pt-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}@media(max-width:760px){.pt-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
  .pt-k{border:1px solid var(--line);background:var(--surface);border-radius:var(--r,18px);padding:10px 14px;text-align:left;color:var(--text);font:inherit}
  .pt-k .n{font-size:26px;font-weight:800;line-height:1.1;font-variant-numeric:tabular-nums}.pt-k .n small{font-size:14px;font-weight:600;color:var(--muted)}
  .pt-k .l{font-size:13px;color:var(--muted)}.pt-k.r .n{color:#d93025}.pt-k.g .n{color:#2e9e5b}
  button.pt-k{cursor:pointer}button.pt-k:hover{border-color:var(--text)}button.pt-k[aria-pressed="true"]{border:2px solid #d93025;padding:9px 13px}
  .pt-fl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:12px}
  .pt-fl select.in{height:38px;width:auto;max-width:240px}.pt-fl .search{max-width:220px;height:38px;margin-left:auto}
  .pt-gh{display:flex;align-items:center;gap:8px;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);margin:18px 0 8px}
  .pt-gh span{background:var(--surface2);border-radius:999px;padding:1px 8px;color:var(--text)}.pt-gh.late{color:#d93025}
  .pt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:10px}
  .pt-card{border:1px solid var(--line);background:var(--surface);border-radius:var(--r,18px);padding:12px 14px;display:flex;flex-direction:column;gap:8px;min-width:0}
  .pt-card.late{border-left:4px solid #d93025}.pt-card.pend{border-left:4px solid #ffb400}.pt-card.ok{border-left:4px solid #2e9e5b}
  .pt-ch{display:flex;align-items:flex-start;gap:8px}.pt-ch .cn{flex:1;min-width:0;font-weight:700;font-size:15px;background:none;border:0;padding:0;text-align:left;color:var(--text);cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pt-ch .cn:hover{text-decoration:underline}
  .pt-cm{font-size:12px;color:var(--muted);margin-top:-6px;display:flex;flex-wrap:wrap;gap:2px 8px}.pt-cm .r{color:#d93025;font-weight:700}
  .pt-ln2{display:flex;flex-direction:column;gap:2px}
  .pt-lb{display:grid;grid-template-columns:52px 1fr auto;align-items:center;gap:10px;width:100%;background:none;border:0;padding:4px 6px;margin:0 -6px;border-radius:var(--r-xs,8px);cursor:pointer;color:var(--text);font:inherit;text-align:left}
  .pt-lb:hover{background:var(--surface2)}.pt-lb .t{font-size:13px;font-weight:700;color:var(--muted)}
  .pt-lb .q{font-weight:800;font-size:16px;font-variant-numeric:tabular-nums;white-space:nowrap}.pt-lb .q small{font-size:12px;color:var(--muted);font-weight:600}
  .pt-bar2{display:flex;gap:3px;min-width:0}.pt-bar2 i{flex:1;max-width:28px;height:10px;border-radius:3px;background:color-mix(in srgb,var(--text) 12%,transparent)}
  .pt-bar2 i.on{background:#2e9e5b}.pt-bar2 i.pg{background:repeating-linear-gradient(45deg,#0a5cff 0 3px,color-mix(in srgb,#0a5cff 35%,transparent) 3px 6px)}
  .pt-bar2 i.lt{background:#d93025}.pt-bar2 i.opt{background:transparent;outline:1px dashed color-mix(in srgb,var(--text) 30%,transparent);outline-offset:-1px}
  .pt-sub{font-size:12px;color:var(--muted);padding-left:62px;display:flex;flex-wrap:wrap;gap:2px 8px;align-items:center}.pt-sub .r{color:#d93025;font-weight:700}.pt-sub .ap{all:unset;cursor:pointer;color:#8a5cf6;font-weight:600}.pt-sub .ap:focus-visible{outline:2px solid currentColor;outline-offset:2px;border-radius:4px}.pt-sub .b{color:#0a5cff;font-weight:600}.pt-sub .g{color:#2e9e5b;font-weight:600}.pt-sub .ob{color:var(--text);font-weight:600}
  .pt-cf{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding-top:8px;font-size:12px;color:var(--muted);flex-wrap:wrap}.pt-cf .r{color:#d93025;font-weight:700}
  .pt-cf .sp{flex:1}
  .pt-lk{background:none;border:1px solid var(--line);border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700;color:var(--text);cursor:pointer}.pt-lk:hover{border-color:var(--text)}
  .pt-ic{background:none;border:0;color:var(--muted);cursor:pointer;font-size:15px;padding:0 2px;line-height:1}.pt-ic:hover{color:var(--text)}
  .pt-det{border:1px solid var(--line);border-radius:var(--r,18px);background:var(--surface);margin-top:14px}
  .pt-det>summary{cursor:pointer;padding:12px 14px;display:flex;align-items:center;gap:10px;list-style:none;flex-wrap:wrap}.pt-det>summary::-webkit-details-marker{display:none}
  .pt-det>summary:before{content:"▸";color:var(--muted)}.pt-det[open]>summary:before{content:"▾"}
  .pt-det>summary b{font-size:15px}.pt-det>summary span{font-size:13px;color:var(--muted)}.pt-det>summary .r{color:#d93025;font-weight:700}
  .pt-det>.in2{padding:0 14px 14px}
  .pt-note{font-size:12px;color:var(--muted);margin-top:12px}
  .pt-tm h3{margin:16px 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
  .pt-tm ul{list-style:none;margin:0;padding:0}.pt-tm li{display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line);font-size:14px}
  .pt-tm li a{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pt-tm li .d{font-size:12px;color:var(--muted);white-space:nowrap}.pt-tm li .d.r{color:#d93025;font-weight:700}
  .pt-tm .dot{width:9px;height:9px;border-radius:50%;flex:none}`;document.head.appendChild(st)}

/* ---------- cartões ---------- */
function ptBarra(l){   // um tracinho por postagem: verde postada, listrado programada, vermelho atrasada, cinza falta, tracejado extra
  const TD=ptHoje(),s=l.inP.slice().sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0),n=Math.min(14,Math.max(l.boxes,l.feitos));let h="";
  for(let i=0;i<n;i++){const on=i<l.feitos,tk=on?s[i]:null;h+=`<i class="${on?(tk&&tk.d>TD?"pg":"on"):i>=l.need?"opt":i<l.feitos+l.atras?"lt":""}"></i>`}
  return h;
}
function ptLinhaCard(c,l,cu){
  if(!l)return"";
  const TD=ptHoje(),a=l.tipo==="arte",rot=a?"Artes":"Vídeos",o=a?"a":"o";
  const at=cu?`data-cu="${c.id}" data-t="${l.tipo}" title="Ver as tarefas de ${PT_NOME[l.tipo][1]} no ClickUp"`:`data-a="1" data-c="${c.id}" data-t="${l.tipo}" title="Marcar postado ou programar"`;
  let q,bar="";const sub=[];
  const past=ptIso(ptAdd(PT.wk,6))<TD;
  if(l.pre){q=String(l.feitos)}
  else if(l.livre){q=String(l.feitos);sub.push("sem meta, só conta")}
  else{
    q=l.completo?String(l.feitos):`${l.feitos}<small>/${l.need}</small>`;bar=ptBarra(l);
    if(l.completo)sub.push(`<span class="g" title="Tudo o que o pacote pede já foi postado ou programado. Não falta nada nesta semana.">✓ pacote completo: ${l.mesN} de ${l.cfg.mensal}</span>`);
    if(l.per!=="sem"&&!l.completo)sub.push(l.per==="mes"?"meta do pacote":"meta da quinzena");
    if(l.atras)sub.push(`<span class="r">${l.atras} atrasad${o}${l.atras>1?"s":""}</span>`);
    if(l.deveAnt)sub.push(`${l.deveAnt} do pacote de ${ptMesNome(l.pmId)}, que fechou incompleto`);
    if(l.atrasPac)sub.push(`<button class="ap" type="button" data-ap="1" title="Pelo tempo que já passou do pacote, ${l.atrasPac>1?`${l.atrasPac} ${a?"artes":"vídeos"} já deviam`:`1 ${a?"arte":"vídeo"} já devia`} estar entregue${l.atrasPac>1?"s":""}. Ainda dá tempo de completar, então não conta como atraso. Se o pacote fechar sem completar, vira atraso.">${l.atrasPac} atrás no pacote ?</button>`);
    if(l.antigo){const f=l.frq,un=l.per==="mes"?"no pacote passado":l.per==="quinz"?(f.n>1?`nas últimas ${f.n} quinzenas`:"na última quinzena"):f.n>1?`nas últimas ${f.n} semanas`:"na última semana";
      sub.push(`<span class="ob" title="A última postagem ainda é do pacote de ${ptMesNome(l.antigo)}. Enquanto isso, o que vale é manter a frequência combinada.">Entregando o pacote de ${ptMesNome(l.antigo)}</span>`);
      if(f.n)sub.push(`${f.feitos} de ${f.comb} ${un}`);
      if(l.prevDef)sub.push(`inclui ${l.prevDef} que falt${l.prevDef>1?"aram":"ou"} antes`)}
    else if(l.prevDef)sub.push(`inclui ${l.prevDef} que sobr${l.prevDef>1?"aram":"ou"} ${l.per==="mes"?"do pacote passado":l.per==="quinz"?"da quinzena passada":"da semana passada"}`);
  }
  const pg=l.inWeek.filter(t=>t.d>TD).length;if(pg)sub.push(`<span class="b">${pg} programad${o}${pg>1?"s":""}</span>`);
  if(l.cob&&!l.pre&&!l.livre)sub.push(`<span class="g" title="O que falta nesta semana já está programado no ClickUp para sair dentro do pacote">✓ ${l.cob} já programad${o}${l.cob>1?"s":""} no pacote</span>`);
  else if(l.depois&&!past)sub.push(`${l.depois} p/ depois`);
  if(l.estoque&&!past)sub.push(`<span class="g">${l.estoque} pront${o}${l.estoque>1?"s":""}</span>`);
  if(!cu&&!l.pre)sub.push(`<button class="pt-mb" data-p="add" data-c="${c.id}" data-t="${l.tipo}" data-m="${l.mId}" title="Marcar ${PT_NOME[l.tipo][0]} pronto">+ pronto</button>`+(l.pr?`<button class="pt-mb" data-p="rm" data-c="${c.id}" data-t="${l.tipo}" data-m="${l.mId}" title="Desfazer o último pronto">−</button>`:""));
  return`<div class="pt-ln2"><button class="pt-lb" ${at}><span class="t">${rot}</span><span class="pt-bar2">${bar}</span><span class="q">${q}</span></button>${sub.length?`<div class="pt-sub">${sub.join(" · ").replace(/ · (<button)/,"$1")}</div>`:""}</div>`;
}
function ptPill(x){
  if(x.st==="late"){const n=[x.a,x.v].reduce((t,l)=>t+(l?l.atras:0),0);return`<span class="pt-pill late">${n} atrasad${n>1?"as":"a"}</span>`}
  if(x.st==="pend"){const n=[x.a,x.v].reduce((t,l)=>t+(l?l.faltam:0),0);return`<span class="pt-pill pend">Falta${n>1?"m":""} ${n}</span>`}
  if(x.st==="ok")return`<span class="pt-pill ok">Em dia ✓</span>`;
  return"";
}
function ptCard(x){
  const c=x.c,cu=ptCuOn(c.id),TD=ptHoje(),k=x.ciclo;
  const fp=(x.a?.antigo?0:x.ma&&x.ma.falta||0)+(x.v?.antigo?0:x.mv&&x.mv.falta||0),dias=ptDias(TD,k.E),perto=fp>0&&dias>=0&&dias<=7;
  const meta=[`<span>${esc(c.resp||"Sem responsável")}</span>`,c.oculto?"<span>fora do controle</span>":"",c.obs?`<span title="${esc(c.obs)}">${esc(c.obs.length>40?c.obs.slice(0,38)+"…":c.obs)}</span>`:""].filter(Boolean).join("·");
  // pacote antigo em andamento: não cobra em vermelho o pacote do mês (a produção continua na tabela Produção)
  const ant=t=>!!(t==="arte"?x.a:x.v)?.antigo;
  const pac=(s,t)=>!s||s.livre||!s.mensal?"":ant(t)&&s.aMais<0?`${PT_NOME[t][1]} ${s.post}/${s.mensal}`:`${PT_NOME[t][1]} ${s.post}/${s.mensal}${s.aMais<0?` <span class="r">falta produzir ${-s.aMais}</span>`:s.aMais>0?` <span style="color:#2e9e5b;font-weight:700">+${s.aMais}</span>`:""}`;
  const pk=[pac(x.ma,"arte"),pac(x.mv,"video")].filter(Boolean).join(" · ");
  return`<article class="pt-card ${x.st}">
    <div class="pt-ch"><button class="cn" data-e="${c.id}" title="${esc(c.nome)}: metas, responsável e observação">${esc(c.nome)}</button>${ptPill(x)}</div>
    <div class="pt-cm">${meta}</div>
    ${ptLinhaCard(c,x.a,cu)}${ptLinhaCard(c,x.v,cu)}
    ${!x.a&&!x.v?`<div class="pt-sub" style="padding:0">Sem artes nem vídeos no pacote.</div>`:""}
    <div class="pt-cf">${x.st==="pre"&&c.pac1?`<span>Primeiro pacote: ${ptCicloTxt(ptCicloPorId(c.venc,c.pac1))}</span>`:pk?`<span>Pacote até ${ptDM(k.E)}${perto?` <span class="r">(${dias===0?"fecha hoje":dias===1?"fecha amanhã":`fecha em ${dias} dias`})</span>`:""}: ${pk}</span>`:`<span>Pacote até ${ptDM(k.E)}</span>`}
      <span class="sp"></span>${cu?`<button class="pt-lk" data-cu="${c.id}" title="Tarefas no ClickUp">ClickUp</button>`:""}<button class="pt-ic" data-e="${c.id}" title="Configurar metas" aria-label="Configurar ${esc(c.nome)}">⚙</button></div>
  </article>`;
}

function ptPrazoTxt(k,TD){const d=ptDias(TD,k.E);
  return`${ptCicloTxt(k)}${d>=0?` <span class="${d<=5?"pt-red":"hint"}">(${d===0?"fecha hoje":d===1?"fecha amanhã":`faltam ${d} dias`})</span>`:k.folga&&TD<=k.limite?` <span class="pt-red">(fechou; folga até ${ptDM(k.limite)})</span>`:` <span class="hint">(fechado)</span>`}`}

/* ---------- ClickUp: status da leitura ---------- */
function ptUpdHTML(){
  const lig=ptCuListas().length,s=PT.cu.estado,em=PT.cu.em;
  if(!lig)return`<button class="btn ghost small" id="ptCU" title="Escolher a lista do ClickUp de cada cliente">Ligar ao ClickUp</button>`;
  if(s==="sem")return`<span>ClickUp não conectado (falta o token)</span><button class="btn ghost small" id="ptCU">ClickUp</button>`;
  const hh=em?`${ptIso(em)!==ptHoje()?ptDM(ptIso(em))+" ":""}${pad(em.getHours())}:${pad(em.getMinutes())}`:"";
  const t=PT.cu.busy?`<span><span class="pt-spin"></span>Atualizando o ClickUp…${hh?` (mostrando ${hh})`:""}</span>`
    :PT.cu.erro?`<span><span class="r" title="${esc(PT.cu.erro)}">ClickUp não respondeu.</span>${hh?` Mostrando a leitura de ${hh}`:""}</span>`
    :hh?`<span title="A AURIA lê o ClickUp sozinho a cada ${PT_CU_MIN} minutos enquanto esta aba está aberta">Última atualização <b>${hh}</b></span>`:`<span>Ainda não leu o ClickUp</span>`;
  return`${t}<button class="btn ghost small" id="ptAtualizar" ${PT.cu.busy?"disabled":""}>Atualizar</button><button class="btn ghost small" id="ptCU" title="Escolher a lista do ClickUp de cada cliente">Listas</button>`;
}
function ptBindUpd(){
  const a=$("#ptAtualizar");if(a)a.onclick=()=>ptClickupTarefas(true);
  const l=$("#ptCU");if(l)l.onclick=()=>ptLigarModal(ptClientes());
}
function ptPintaUpd(){const u=$("#ptUpd");if(u&&S.view==="postagens"){u.innerHTML=ptUpdHTML();ptBindUpd()}}
// atualização em segundo plano: não fecha janela aberta nem tira o foco da busca
function ptRepintaSuave(){
  if(S.view!=="postagens")return;
  if(($("#layer")&&$("#layer").children.length)||document.activeElement?.id==="ptBusca"){ptPintaUpd();return}
  ptRepinta();
}

async function renderPostagens(){
  flushTimers();S.view="postagens";S.fichaId=null;renderTop();$("#layer").innerHTML="";ptEstilo();ptEstilo2();PT._pac=null;
  const m=$("#main");if(!PT.wk)PT.wk=ptStartMon();if(!PT.mes){const t=ptAdd(PT.wk,3);PT.mes=new Date(t.getFullYear(),t.getMonth(),1)}
  if(!PT.ok){m.innerHTML=`<div class="loading">Carregando…</div>`;try{await ptCarregar()}catch(e){console.error(e);m.innerHTML=`<div class="empty"><strong>Não foi possível carregar as postagens</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="postagens")return;
  ptCuAuto();
  const isM=PT.modo==="mes",W0=isM?ptSemanaRefDoMes():PT.wk,wk=PT.wk,cw=wk.getTime()===ptCurMon().getTime(),end=ptAdd(wk,6);
  const todos=ptClientes(),clientes=todos.filter(c=>PT.ocultos||!c.oculto);
  const mS=isM?ptIso(PT.mes):ptRef().day.slice(0,8)+"01",mD=ptParse(mS);
  // visão Mês: o pacote que fecha no mês escolhido; visão Semana: o pacote em andamento na semana
  const xs=clientes.map(c=>{const x=ptCliente(c,W0),id=isM?mS.slice(0,7):ptCicloDoDia(c.venc,ptRef().day).id;x.ma=ptMesStat(c,"arte",id);x.mv=ptMesStat(c,"video",id);x.ciclo=ptCicloPorId(c.venc,id);return x});
  const resps=[...new Set(clientes.map(c=>c.resp||"Sem responsável"))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
  if(PT.fResp!=="todos"&&!resps.includes(PT.fResp))PT.fResp="todos";
  const byR=xs.filter(x=>PT.fResp==="todos"||(x.c.resp||"Sem responsável")===PT.fResp);
  let fa=0,fv=0,at=0,cl=0,ok=0,pk=0,pg=0;const TD=ptHoje();
  for(const x of byR){   // os números de cima seguem o responsável escolhido
    if(isM){if(x.ma)fa+=x.ma.falta;if(x.mv)fv+=x.mv.falta;for(const s of[x.ma,x.mv])if(s){ok+=s.post-s.prog;pg+=s.prog}}
    else{if(x.a)fa+=x.a.faltam;if(x.v)fv+=x.v.faltam;for(const l of[x.a,x.v])if(l)for(const t of l.inWeek)t.d>TD?pg++:ok++}
    at+=(x.a?x.a.atras:0)+(x.v?x.v.atras:0);if(x.st==="late")cl++;pk+=(x.ma?x.ma.estoque:0)+(x.mv?x.mv.estoque:0)}
  const q=norm(PT.busca),ORD={late:0,pend:1,ok:2,pre:3,zero:4};
  const vis=byR.filter(x=>(PT.fSt==="todos"||x.st===PT.fSt)&&(!q||norm(x.c.nome).includes(q))).sort((a,b)=>ORD[a.st]-ORD[b.st]||a.c.nome.localeCompare(b.c.nome,"pt-BR"));
  const ocultos=todos.filter(c=>c.oculto).length;
  const fst=ptIso(wk)===ptIso(ptMonday(ptParse(PT_INICIO)));
  const titulo=isM?`${ptCap(PT_MESN[PT.mes.getMonth()])} ${PT.mes.getFullYear()}`:`${cw?"Esta semana · ":fst?"1ª semana · ":""}${wk.getDate()} ${PT_MES[wk.getMonth()]} a ${end.getDate()} ${PT_MES[end.getMonth()]}`;
  const naHoje=isM?(()=>{const t=ptAdd(ptStartMon(),3);return PT.mes.getTime()===new Date(t.getFullYear(),t.getMonth(),1).getTime()})():wk.getTime()===ptStartMon().getTime();
  const quando=isM?"no mês":"na semana";
  // produção (designers e editores): meta do pacote menos o que já saiu e o que já está pronto
  const pc=s=>!s?"<td>—</td>":s.aMais==null?`<td>${s.estoque} pront${s.estoque===1?"o":"os"}</td>`:s.aMais<0?`<td class="pt-red">falta ${-s.aMais}</td>`:s.aMais>0?`<td style="color:#2e9e5b;font-weight:700">+${s.aMais} a mais</td>`:"<td>completo</td>";
  const neg=s=>s&&s.aMais!=null?Math.min(0,s.aMais):0;
  const pv=byR.filter(x=>x.ma||x.mv).sort((a,b)=>((neg(a.ma)+neg(a.mv)<0?0:1)-(neg(b.ma)+neg(b.mv)<0?0:1))||a.ciclo.E.localeCompare(b.ciclo.E)||(neg(a.ma)+neg(a.mv))-(neg(b.ma)+neg(b.mv))||a.c.nome.localeCompare(b.c.nome,"pt-BR"));
  let sa=0,sv=0;for(const x of byR){sa-=neg(x.ma);sv-=neg(x.mv)}
  const rr=resps.map(r=>{const g=xs.filter(x=>(x.c.resp||"Sem responsável")===r);return{r,n:g.length,
    fa:g.reduce((t,x)=>t+(isM?(x.ma?x.ma.falta:0):(x.a?x.a.faltam:0)),0),fv:g.reduce((t,x)=>t+(isM?(x.mv?x.mv.falta:0):(x.v?x.v.faltam:0)),0),
    at:g.reduce((t,x)=>t+(x.a?x.a.atras:0)+(x.v?x.v.atras:0),0),cl:g.filter(x=>x.st==="late").length}});
  const cnt=k=>byR.filter(x=>x.st===k).length;
  const vG=ptVencidas(byR.map(x=>x.c)),venc=vG.apr.length+vG.prog.length;
  const GR=[["late","Atrasados"],["pend","Falta postar"],["ok","Em dia"],["pre","Antes do início do controle (só a contagem)"],["zero","Sem postagem no pacote"]];
  const cards=!vis.length?`<div class="empty">Nenhum cliente neste filtro.</div>`
    :PT.fSt!=="todos"||q?`<div class="pt-grid">${vis.map(ptCard).join("")}</div>`
    :GR.map(([k,t])=>{const g=vis.filter(x=>x.st===k);return g.length?`<h3 class="pt-gh ${k}">${t} <span>${g.length}</span></h3><div class="pt-grid">${g.map(ptCard).join("")}</div>`:""}).join("");
  m.innerHTML=`
    <div class="listhead"><div class="grow"><h1>Postagens</h1></div><div class="pt-upd" id="ptUpd">${ptUpdHTML()}</div></div>
    <div class="pt-top">
      <div class="pt-seg" role="group" aria-label="Visão"><button data-modo="sem" aria-pressed="${!isM}">Semana</button><button data-modo="mes" aria-pressed="${isM}">Mês</button></div>
      <div class="pt-nav"><button class="btn ghost small" id="ptPrev" aria-label="${isM?"Mês anterior":"Semana anterior"}">‹</button><b>${titulo}</b><button class="btn ghost small" id="ptNext" aria-label="${isM?"Próximo mês":"Próxima semana"}">›</button>
        ${naHoje?"":`<button class="btn ghost small" id="ptHoje">Hoje</button>`}</div>
      <span class="grow"></span>
      ${isM?`<button class="btn ghost small" id="ptCopiar" title="Resumo do mês em texto, para colar no WhatsApp">Copiar resumo de ${PT_MESN[PT.mes.getMonth()]}</button>`:`<button class="btn ghost small" id="ptCopiarSem" title="Resumo da semana do que está filtrado, para cobrar o time criativo no WhatsApp">Copiar resumo da semana</button>`}
    </div>
    <div class="pt-kpis">
      <div class="pt-k"><div class="n">${fa+fv}</div><div class="l">faltam postar ${quando} · ${ptPlural(fa,"arte","artes")} e ${ptPlural(fv,"vídeo","vídeos")}</div></div>
      <button class="pt-k ${cl?"r":""}" data-f="${PT.fSt==="late"?"todos":"late"}" aria-pressed="${PT.fSt==="late"}" title="Mostrar só os atrasados"><div class="n">${cl} <small>${cl===1?"cliente":"clientes"}</small></div><div class="l">atrasados · ${ptPlural(at,"postagem","postagens")}</div></button>
      <div class="pt-k g"><div class="n">${ok}${pg?` <small>+ ${pg} prog.</small>`:""}</div><div class="l">postadas ${quando}${pg?` e ${pg} programada${pg>1?"s":""}`:""}</div></div>
      <div class="pt-k"><div class="n">${pk}</div><div class="l">prontas para postar</div></div>
    </div>
    <div class="pt-fl">
      ${[["todos","Todos",byR.length],["late","Atrasados",cnt("late")],["pend","Falta postar",cnt("pend")],["ok","Em dia",cnt("ok")]].map(([k,t,n])=>`<button class="pt-chip" data-f="${k}" aria-pressed="${PT.fSt===k}">${t}<span class="k">${n}</span></button>`).join("")}
      <select class="in" id="ptResp" aria-label="Responsável"><option value="todos">Todos os responsáveis</option>${resps.map(r=>`<option value="${esc(r)}" ${PT.fResp===r?"selected":""}>${esc(r)} (${xs.filter(x=>(x.c.resp||"Sem responsável")===r).length})</option>`).join("")}</select>
      ${venc?`<button class="pt-chip" id="ptVenc" title="Tarefas em aprovação do cliente ou programado com a data já vencida">Datas vencidas<span class="k">${venc}</span></button>`:""}
      ${ocultos?`<button class="pt-chip" id="ptOcultos" aria-pressed="${PT.ocultos}">Fora do controle<span class="k">${ocultos}</span></button>`:""}
      <input class="search" id="ptBusca" type="search" placeholder="Buscar cliente" value="${esc(PT.busca)}"></div>
    ${!clientes.length?`<div class="empty">Nenhum cliente ativo.</div>`:isM?ptMesHTML(vis,byR):cards}
    <details class="pt-det" id="ptDProd" ${PT.abProd?"open":""}><summary><b>Produção ${isM?`dos pacotes que fecham em ${PT_MESN[mD.getMonth()]}`:"do pacote atual"}</b>
      <span>${sa||sv?`<span class="r">falta produzir ${[sa?ptPlural(sa,"arte","artes"):"",sv?ptPlural(sv,"vídeo","vídeos"):""].filter(Boolean).join(" e ")}</span>`:"tudo produzido"} · para designers e editores</span></summary>
      <div class="in2"><div class="pt-tw" style="max-height:520px"><table><thead><tr><th>Cliente</th><th>Responsável</th><th>Pacote</th><th>Artes</th><th>Vídeos</th><th>Postadas + prontas</th></tr></thead><tbody>
        ${pv.map(x=>{const f=(s,k)=>s&&s.mensal?`${k} ${s.post+s.estoque}/${s.mensal}`:"";return`<tr><td class="l">${esc(x.c.nome)}</td><td>${esc(x.c.resp||"")}</td><td>${ptPrazoTxt(x.ciclo,TD)}</td>${pc(x.ma)}${pc(x.mv)}<td>${[f(x.ma,"artes"),f(x.mv,"vídeos")].filter(Boolean).join(" · ")}</td></tr>`}).join("")}
      </tbody></table></div>
      <p class="pt-note">Falta produzir = meta do pacote menos o que já foi postado ou programado e o que já está pronto. Vence 30: pacote do dia 1 ao fim do mês. Vence 20: do dia 21 ao dia 20 (pode passar até uma semana). Vence 10: o mês, com folga até o dia 10 seguinte.</p></div></details>
    <details class="pt-det" id="ptDResp" ${PT.abResp?"open":""}><summary><b>Por responsável</b><span>${rr.filter(o=>o.cl).length?`<span class="r">${rr.filter(o=>o.cl).map(o=>`${esc(o.r)}: ${ptPlural(o.cl,"atrasado","atrasados")}`).join(" · ")}</span>`:"ninguém com atraso"}</span></summary>
      <div class="in2"><div class="pt-tw"><table><thead><tr><th>Responsável</th><th>Clientes</th><th>Artes faltam</th><th>Vídeos faltam</th><th>Atrasadas hoje</th></tr></thead><tbody>
        ${rr.map(o=>`<tr><td><b>${esc(o.r)}</b></td><td>${o.n}</td><td>${o.fa}</td><td>${o.fv}</td><td class="${o.at?"pt-red":""}">${o.at}${o.cl?` (${ptPlural(o.cl,"cliente","clientes")})`:""}</td></tr>`).join("")}</tbody></table></div></div></details>
    <p class="pt-note">${PT.cu.tem?"Clientes ligados ao ClickUp contam sozinhos: <b>concluído</b> ou <b>programado</b> = postado na data de entrega da tarefa (data futura = programado); <b>pronto para postar</b> = pronto; a tag do mês diz o pacote. ":""}Clientes sem lista no ClickUp: clique em Artes ou Vídeos para marcar postado ou programar.</p>`;
  const ir=w=>{PT.wk=w;renderPostagens()},irMes=n=>{PT.mes=new Date(PT.mes.getFullYear(),PT.mes.getMonth()+n,1);renderPostagens()};
  $("#ptPrev").onclick=()=>isM?irMes(-1):ir(ptAdd(wk,-7));$("#ptNext").onclick=()=>isM?irMes(1):ir(ptAdd(wk,7));
  $("#ptHoje")&&($("#ptHoje").onclick=()=>{PT.wk=ptStartMon();const t=ptAdd(PT.wk,3);PT.mes=new Date(t.getFullYear(),t.getMonth(),1);renderPostagens()});
  m.querySelectorAll("[data-modo]").forEach(b=>b.onclick=()=>{const md=b.dataset.modo;if(md===PT.modo)return;
    if(md==="mes"){const t=ptAdd(PT.wk,3);PT.mes=new Date(t.getFullYear(),t.getMonth(),1)}else{const ws=ptSemanasDoMes(PT.mes),cm=ptStartMon();PT.wk=ws.some(w=>w.getTime()===cm.getTime())?cm:ws[0]}
    PT.modo=md;renderPostagens()});
  m.querySelectorAll("[data-wk]").forEach(b=>b.onclick=()=>{PT.wk=ptParse(b.dataset.wk);PT.modo="sem";renderPostagens().then(()=>window.scrollTo(0,0))});
  $("#ptCopiar")&&($("#ptCopiar").onclick=async()=>{const t=ptResumoTexto(byR);try{await navigator.clipboard.writeText(t);toast("Resumo copiado. É só colar no WhatsApp.")}catch(e){toast("Não consegui copiar. Tente de novo.")}});
  $("#ptCopiarSem")&&($("#ptCopiarSem").onclick=async()=>{const t=ptResumoSemana(vis,wk);try{await navigator.clipboard.writeText(t);toast("Resumo da semana copiado. É só colar no WhatsApp.")}catch(e){msgModal(t)}});
  $("#ptVenc")&&($("#ptVenc").onclick=()=>ptVencidasModal(byR.map(x=>x.c)));
  $("#ptOcultos")&&($("#ptOcultos").onclick=()=>{PT.ocultos=!PT.ocultos;renderPostagens()});
  const bi=$("#ptBusca");bi.oninput=e=>{PT.busca=e.target.value;const pos=e.target.selectionStart;renderPostagens().then(()=>{const n=$("#ptBusca");if(n){n.focus();n.setSelectionRange(pos,pos)}})};
  $("#ptResp").onchange=e=>{PT.fResp=e.target.value;renderPostagens()};
  m.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{PT.fSt=b.dataset.f;renderPostagens()});
  m.querySelectorAll("[data-e]").forEach(b=>b.onclick=()=>ptConfigModal(todos.find(c=>c.id===b.dataset.e),resps));
  m.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>ptMarcarModal(todos.find(c=>c.id===b.dataset.c),b.dataset.t));
  m.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>ptPronto(b.dataset.c,b.dataset.t,b.dataset.m,b.dataset.p));
  m.querySelectorAll("[data-ap]").forEach(b=>b.onclick=()=>{const w=modal(`<h2>Atrás no pacote</h2><p class="sub" style="margin:0 0 14px">${esc(b.title)}</p><div class="foot"><span class="spacer"></span><button class="btn ghost" data-x>Fechar</button></div>`);$("[data-x]",w).onclick=()=>w.remove()});
  m.querySelectorAll("[data-cu]").forEach(b=>b.onclick=()=>ptTarefasModal(todos.find(c=>c.id===b.dataset.cu),b.dataset.t||""));
  $("#ptDProd").ontoggle=e=>{PT.abProd=e.target.open};$("#ptDResp").ontoggle=e=>{PT.abResp=e.target.open};
  ptBindUpd();
}

/* ---------- visão do mês: semanas, calendário e resumo para o WhatsApp ---------- */
function ptMesHTML(vis,byR){
  const ws=ptSemanasDoMes(PT.mes),cm=ptCurMon().getTime(),TD=ptHoje();
  const lab=w=>{const e=ptAdd(w,6);return`${pad(w.getDate())}/${pad(w.getMonth()+1)} a ${pad(e.getDate())}/${pad(e.getMonth()+1)}`};
  const chip=(c,tipo,w)=>{const L=tipo==="arte"?"Artes":"Vídeos";if(!c[tipo])return"";
    if(w.getTime()>cm&&ptIso(ptAdd(w,6))>=PT_INICIO){const n=ptMarcasDe(c.id,tipo).filter(t=>t.d>=ptIso(w)&&t.d<=ptIso(ptAdd(w,6))).length;return`<span class="pt-mc fut">${L} ${n?n+" programad"+(n>1?"os":"o"):"–"}</span>`}
    const l=ptLinha(c,tipo,w);
    if(l.pre)return`<span class="pt-mc ${l.inWeek.length?"ok":"fut"}" title="Antes do início do controle: só a contagem">${L} ${l.inWeek.length||"–"}</span>`;
    if(l.livre)return`<span class="pt-mc ok">${L} ${l.inWeek.length}</span>`;
    const n=l.inWeek.length,txt=l.completo?`${L} ${n} ✓`:l.per==="sem"?`${L} ${n}/${l.need}`:`${L} ${n} · ${l.per==="quinz"?"quinz.":"mês"} ${l.feitos}/${l.need}`;
    return`<span class="pt-mc ${l.st}" title="${esc(L+": "+n+" nesta semana"+(l.atras?", "+l.atras+" atrasada(s)":""))}">${txt}</span>`};
  const tot=(s,L)=>{if(!s)return"";if(s.livre)return`<div>${L}: <b>${s.post}</b> no mês</div>`;if(!s.mensal)return"";
    const st=s.aMais<0?`<span class="pt-falta">falta produzir ${-s.aMais}</span>`:s.aMais>0?`<span class="pt-mais">+${s.aMais} a mais</span>`:`<span class="pt-ok2">produzido</span>`;
    return`<div>${L}: <b>${s.post}/${s.mensal}</b>${s.prog?` (${s.prog} programad${s.prog>1?"os":"o"})`:""} · ${st}</div>`};
  return`<div class="pt-tw pt-mt"><table><thead><tr><th>Cliente</th>${ws.map((w,i)=>`<th class="${w.getTime()===cm?"cw":""}">Semana ${i+1}<small>${lab(w)}${w.getTime()===cm?" · atual":""}</small></th>`).join("")}<th>Pacote que fecha no mês</th></tr></thead><tbody>
    ${!vis.length?`<tr><td colspan="${ws.length+2}" class="empty">Nenhum cliente neste filtro.</td></tr>`:vis.map(x=>{const c=x.c;
      return`<tr class="${x.st==="late"?"late":""}"><td><b>${esc(c.nome)}</b><br><span class="pt-resp">${esc(c.resp||"Sem responsável")}</span></td>
        ${ws.map(w=>`<td><button class="pt-wc" data-wk="${ptIso(w)}" title="Abrir a semana ${lab(w)}">${chip(c,"arte",w)}${chip(c,"video",w)}${!c.arte&&!c.video?`<span class="pt-mc fut">sem postagem</span>`:""}</button></td>`).join("")}
        <td class="pt-tot"><div class="hint">pacote ${ptCicloTxt(x.ciclo)}</div>${tot(x.ma,"Artes")}${tot(x.mv,"Vídeos")}</td></tr>`}).join("")}</tbody></table></div>
    <div class="pt-legend"><span><i style="background:color-mix(in srgb,#2e9e5b 16%,transparent);border:0"></i>em dia</span><span><i style="background:color-mix(in srgb,#ffb400 22%,transparent);border:0"></i>falta (semana em andamento)</span>
      <span><i style="background:#d93025;border:0"></i>atrasado / não cumprido</span><span><i style="background:var(--surface2);border:0"></i>semana que ainda não chegou</span><span>Clique numa semana para abrir e ticar.</span></div>`;
}
// resumo da semana do que está na tela (segue os filtros), para cobrar o time criativo
function ptResumoSemana(vis,wk){
  const e=ptAdd(wk,6),L=[];
  const FS={late:"atrasados",pend:"falta postar",ok:"em dia"};
  const filtros=[PT.fResp!=="todos"?PT.fResp:"",PT.fSt!=="todos"?FS[PT.fSt]||"":"",PT.busca?`busca "${PT.busca}"`:""].filter(Boolean);
  L.push(`*RESUMO DA SEMANA ${pad(wk.getDate())}/${pad(wk.getMonth()+1)} a ${pad(e.getDate())}/${pad(e.getMonth()+1)}*`+(filtros.length?` – ${filtros.join(" · ")}`:""));
  const qt=(a,v)=>[a?ptPlural(a,"arte","artes"):"",v?ptPlural(v,"vídeo","vídeos"):""].filter(Boolean).join(" e ");
  const late=vis.filter(x=>(x.a?.atras||0)+(x.v?.atras||0)>0);
  L.push("",`*Atrasados (${late.length})*`);
  if(late.length)for(const x of late)L.push(`- ${x.c.nome}: ${qt(x.a?.atras||0,x.v?.atras||0)} atrasad${(x.a?.atras||0)+(x.v?.atras||0)>1?"os":"o"}`);else L.push("Nenhum atraso.");
  const falta=vis.filter(x=>(x.a?.faltam||0)+(x.v?.faltam||0)>0);
  L.push("",`*Falta postar nesta semana (${falta.length})*`);
  if(falta.length)for(const x of falta)L.push(`- ${x.c.nome}: ${qt(x.a?.faltam||0,x.v?.faltam||0)}`);else L.push("Tudo postado ou programado.");
  const prod=vis.map(x=>({x,a:x.ma&&x.ma.aMais<0?-x.ma.aMais:0,v:x.mv&&x.mv.aMais<0?-x.mv.aMais:0})).filter(o=>o.a||o.v).sort((p,q)=>p.x.ciclo.E.localeCompare(q.x.ciclo.E));
  L.push("",`*Falta produzir para o pacote (${prod.length})*`);
  if(prod.length)for(const o of prod)L.push(`- ${o.x.c.nome} (fecha ${ptDM(o.x.ciclo.E)}): ${qt(o.a,o.v)}`);else L.push("Toda a produção dos pacotes está feita.");
  const pr=vis.map(x=>({x,a:x.ma?x.ma.estoque:0,v:x.mv?x.mv.estoque:0})).filter(o=>o.a||o.v);
  if(pr.length){L.push("","*Prontos para postar*");for(const o of pr)L.push(`- ${o.x.c.nome}: ${qt(o.a,o.v)}`)}
  const n=new Date();L.push("",`_Atualizado em ${pad(n.getDate())}/${pad(n.getMonth()+1)} às ${pad(n.getHours())}:${pad(n.getMinutes())}_`);
  return L.join("\n");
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
    $("#ptMSub",w).textContent=l.livre?"Sem meta: só conta quantos saíram.":l.pre?`O controle deste cliente começa em ${ptDM(l.ini)}.`:l.completo?`Pacote completo: ${l.mesN} de ${l.cfg.mensal}`:`${ptFreq(l)} · ${l.feitos} de ${l.need} marcados neste período`;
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
    <p class="sub" style="margin:-10px 0 12px">${c.padrao?"Meta tirada do pacote da AURIA. Ajuste e salve.":"Metas de postagem deste cliente."} ${c.venc?`Vence dia ${c.venc}: pacote atual ${ptCicloTxt(ptCicloDoDia(c.venc,ptHoje()))}.`:"Sem dia de vencimento na ficha: o pacote segue o mês."}</p>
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
      // o início do controle fica o que já valia: recomeçar nesta semana apagava da conta os atrasos antigos
      inicio:c.padrao?c.inicio:PT.cfg[c.id]?.inicio||c.inicio,oculto:c.oculto,configurado:true,...extra};
    try{PT.cfg[c.id]=await PDB.salvarConfig(row);w.remove();ptRepinta();toast("Cliente atualizado.")}catch(e){console.error(e);toast("Não foi possível salvar: "+(e.message||e),7000)}
  };
  $("#ptNo",w).onclick=()=>w.remove();
  $("#ptOk",w).onclick=()=>salvar({});
  $("#ptOculta",w).onclick=()=>{if(!c.oculto&&!confirm(`Tirar ${c.nome} do controle de postagens? As marcações ficam guardadas e dá para voltar depois.`))return;salvar({oculto:!c.oculto})};
}

/* ---------- ClickUp (leitura) ----------
   Cada cliente pode ser ligado a uma lista do ClickUp. A função traz as tarefas abertas e as fechadas dos últimos 45 dias. */
const ptCuAberta=t=>t.tipo!=="closed"&&t.tipo!=="done";
const ptCuDe=cid=>{const l=PT.cfg[cid]?.clickup_list;return l?(PT.cu.tarefas||[]).filter(t=>t.lista===l&&!t.pai):[]};
// forcar = botão Atualizar (busca no ClickUp agora); sem forcar = automático (a função devolve o que alguém leu nos últimos 5 min)
async function ptClickupTarefas(forcar){
  const listas=ptCuListas();
  // nenhuma lista ligada: marca como lido agora (senão a tela pede para ler de novo sem parar)
  if(!listas.length){const ja=PT.cu.em&&!PT.cu.tem;PT.cu.tarefas=[];PT.cu.tem=false;PT.cu.em=new Date();PT.cu.listasLidas=[];ptCuMontar();if(!ja)ptRepintaSuave();return}
  if(PT.cu.busy)return;
  PT.cu.busy=true;PT.cu.tentou=Date.now();PT.cu.erro="";ptPintaUpd();
  try{const r=await PDB.clickup({acao:"tarefas",listas,novo:!!forcar});
    if(r.semToken){PT.cu.estado="sem";PT.cu.tarefas=[];PT.cu.tem=false}
    else{PT.cu.estado="ok";PT.cu.tarefas=r.tarefas||[];PT.cu.em=r.em?new Date(r.em):new Date();PT.cu.tem=true;PT.cu.listasLidas=listas;ptCuGravarCache(listas);if(forcar)toast("ClickUp atualizado.")}}
  catch(e){console.error(e);PT.cu.erro=e.message||String(e);if(!PT.cu.tem)PT.cu.estado="erro";if(forcar)toast("Não foi possível atualizar o ClickUp: "+PT.cu.erro,7000)}
  PT.cu.busy=false;ptCuMontar();ptRepintaSuave();
}
// tarefas paradas com a data já vencida: é a data que alimenta a área do cliente. Só mostra; quem muda é a pessoa, no ClickUp
function ptVencidas(cs){
  const TD=ptHoje(),G={apr:[],prog:[]};
  for(const c of cs)for(const t of ptCuDe(c.id)){
    if(!t.prazo||ptIso(new Date(t.prazo))>=TD)continue;const s=norm(t.status);
    if(/aprova/.test(s))G.apr.push({c,t});else if(/programad|agendad/.test(s))G.prog.push({c,t})}
  for(const k in G)G[k].sort((a,b)=>a.c.nome.localeCompare(b.c.nome,"pt-BR")||a.t.prazo-b.t.prazo);
  return G;
}
function ptVencidasModal(cs){
  const G=ptVencidas(cs),d=t=>ptDM(ptIso(new Date(t.prazo)));
  const sec=(tit,aj,arr)=>arr.length?`<h3 title="${aj}" style="cursor:help">${tit} (${arr.length}) ?</h3><ul>${arr.map(({c,t})=>`<li><span class="dot" style="background:${esc(t.cor||"#999")}"></span><a href="${esc(t.url)}" target="_blank" rel="noopener" title="${esc(c.nome+" · "+t.nome)}"><b>${esc(c.nome)}</b> · ${esc(t.nome)}</a><span class="d r">${d(t)}</span></li>`).join("")}</ul>`:"";
  const w=modal(`<h2>Datas vencidas no ClickUp</h2>
    <p class="sub" style="margin:-10px 0 10px">Clique para abrir a tarefa e acertar a data ou o status.</p>
    <div class="pt-tm" style="max-height:60vh;overflow:auto">${sec("Aprovação do cliente","A data de entrega passou e o cliente ainda não aprovou.",G.apr)}${sec("Programado","A data passou e ninguém mudou para concluído. A AURIA e a área do cliente contam como postado: confira se saiu mesmo.",G.prog)}${G.apr.length+G.prog.length?"":`<div class="empty">Nenhuma data vencida.</div>`}</div>
    <div class="foot"><button class="btn ghost small" id="ptVC">Copiar lista</button><span class="spacer"></span><button class="btn ghost" id="ptVOk">Fechar</button></div>`);
  $("#ptVOk",w).onclick=()=>w.remove();
  $("#ptVC",w).onclick=async()=>{const L=(tit,arr)=>arr.length?`${tit}:\n${arr.map(({c,t})=>`- ${c.nome}: ${t.nome} (${d(t)})`).join("\n")}`:"";
    const tx=[L("Aprovação do cliente com data vencida",G.apr),L("Programado com data vencida",G.prog)].filter(Boolean).join("\n\n");
    try{await navigator.clipboard.writeText(tx);toast("Lista copiada.")}catch(e){msgModal(tx)}};
}
function ptTarefasModal(c,tipo){
  if(!c)return;
  const TD=ptHoje(),wS=ptIso(PT.wk),wE=ptIso(ptAdd(PT.wk,6)),ag=Date.now();
  const dia=t=>ptIso(new Date(t.prazo||t.feito||ag));
  const w=modal(`<h2>${esc(c.nome)} · ClickUp</h2>
    <p class="sub" style="margin:-10px 0 10px">Lista ${esc(c.clickupNome||c.clickup)}. Para mudar algo, abra a tarefa no ClickUp.</p>
    <div class="pt-seg" role="group" aria-label="Tipo" id="ptTTp">${[["","Tudo"],["arte","Artes"],["video","Vídeos"]].map(([k,t])=>`<button data-tt="${k}" aria-pressed="${k===tipo}">${t}</button>`).join("")}</div>
    <div class="pt-tm" id="ptTB"></div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="ptTOk">Fechar</button></div>`);
  const pinta=()=>{
    const ts=ptCuDe(c.id).filter(t=>!tipo||ptCuTipo(t)===tipo),G={prog:[],sem:[],pronto:[],prod:[],antes:[]};
    for(const t of ts){const f=ptCuFase(t),d=dia(t);
      if(f==="post"){if(d>TD)G.prog.push(t);else if(d>=wS&&d<=wE)G.sem.push(t);else G.antes.push(t)}
      else if(f==="pronto")G.pronto.push(t);else G.prod.push(t)}
    const by=(a,b)=>(a.prazo||9e15)-(b.prazo||9e15);
    const li=(t,txt,red)=>`<li><span class="dot" style="background:${esc(t.cor||"#999")}" title="${esc(t.status)}"></span><a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.nome)}</a><span class="d ${red?"r":""}">${txt}</span></li>`;
    const sec=(tit,arr,fn)=>arr.length?`<h3>${tit} (${arr.length})</h3><ul>${arr.map(fn).join("")}</ul>`:"";
    $("#ptTB",w).innerHTML=!ts.length?`<div class="empty" style="margin-top:12px">Nenhuma tarefa ${tipo?"desse tipo ":""}nessa lista.</div>`
      :sec("Programadas",G.prog.sort(by),t=>li(t,"vai ao ar "+ptDM(dia(t))))
      +sec(PT.wk.getTime()===ptCurMon().getTime()?"Postadas nesta semana":"Postadas na semana olhada",G.sem.sort(by),t=>li(t,ptDM(dia(t))))
      +sec("Prontas para postar",G.pronto.sort(by),t=>li(t,t.prazo?"entrega "+ptDM(dia(t)):""))
      +sec("Em produção",G.prod.sort(by),t=>li(t,`${esc(t.status)}${t.prazo?" · "+ptDM(dia(t)):""}`,t.prazo&&t.prazo<ag))
      +(G.antes.length?`<details style="margin-top:12px"><summary style="cursor:pointer;color:var(--muted);font-size:13px">Postadas em outras semanas (${G.antes.length})</summary><ul>${G.antes.sort((a,b)=>by(b,a)).map(t=>li(t,ptDM(dia(t)))).join("")}</ul></details>`:"");
    w.querySelectorAll("[data-tt]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.tt===tipo)));
  };
  w.querySelectorAll("[data-tt]").forEach(b=>b.onclick=()=>{tipo=b.dataset.tt;pinta()});
  $("#ptTOk",w).onclick=()=>w.remove();
  pinta();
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
  let r;try{r=await PDB.clickup({acao:"listas"})}catch(e){$("#ptLBody",w).innerHTML=`<div class="banner">Não foi possível falar com o ClickUp: ${esc(e.message||e)}</div><div class="foot"><span class="spacer"></span><button class="btn ghost" id="ptLNo">Fechar</button></div>`;$("#ptLNo",w).onclick=()=>w.remove();return}
  if(r.semToken){$("#ptLBody",w).innerHTML=`<p>O ClickUp ainda não está conectado. Falta cadastrar o token no Supabase:</p>
    <ol style="line-height:1.6"><li>No ClickUp: clique na sua foto &gt; <b>Settings</b> &gt; <b>Apps</b> &gt; <b>API Token</b> &gt; <b>Generate</b> e copie (começa com <code>pk_</code>).</li>
    <li>No Supabase: <b>Edge Functions</b> &gt; <b>Secrets</b> &gt; <b>Add new secret</b>, nome <code>CLICKUP_TOKEN</code>, cole o token e salve.</li>
    <li>Volte aqui e clique em <b>ClickUp</b> de novo.</li></ol>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="ptLNo">Fechar</button></div>`;$("#ptLNo",w).onclick=()=>w.remove();PT.cu.estado="sem";return}
  const listas=(r.listas||[]).sort((a,b)=>(a.espaco+a.pasta+a.nome).localeCompare(b.espaco+b.pasta+b.nome,"pt-BR"));
  PT.cu.listas=listas;
  const rot=l=>[l.espaco,l.pasta,l.nome].filter(Boolean).join(" › ");
  // lista que o ClickUp não devolveu (arquivada, sem acesso) continua escolhida: sem isso, salvar desligava o cliente
  const opts=(sel,nome)=>`<option value="">Sem lista</option>`+(sel&&!listas.some(l=>l.id===sel)?`<option value="${esc(sel)}" selected>${esc(nome||sel)} (não encontrada no ClickUp)</option>`:"")+listas.map(l=>`<option value="${esc(l.id)}" ${l.id===sel?"selected":""}>${esc(rot(l))}</option>`).join("");
  const cs=todos.filter(c=>!c.oculto).sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"));
  const sug={};for(const c of cs)if(!c.clickup){const s=ptCuSugerir(c,listas);if(s)sug[c.id]=s.id}
  const nSug=Object.keys(sug).length;
  $("#ptLBody",w).innerHTML=`<p class="sub" style="margin:-10px 0 12px">Escolha a lista de cada cliente. ${nSug?`${ptPlural(nSug,"lista foi sugerida","listas foram sugeridas")} pelo nome (marcadas com <span class="pt-cfg">sugerida</span>); confira antes de salvar.`:""} Isso só lê o ClickUp, nada muda lá.</p>
    <div class="pt-tw" style="max-height:55vh"><table><tbody>${cs.map(c=>`<tr><td class="l"><b>${esc(c.nome)}</b>${sug[c.id]?` <span class="pt-cfg">sugerida</span>`:""}</td>
      <td style="text-align:left"><select class="in" data-lc="${c.id}" style="max-width:420px">${opts(c.clickup||sug[c.id]||"",c.clickupNome)}</select></td></tr>`).join("")}</tbody></table></div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="ptLNo">Cancelar</button><button class="btn primary" id="ptLOk">Salvar</button></div>`;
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
  // quem saiu da empresa (clickupOnb.saiu) não aparece em função nenhuma; o que está gravado nos clientes continua lá
  k.saiu=(k.saiu||[]).map(Number);
  k.papeis={fixos:[],social:[],designer:[],filmmaker:[],editor:[],...(k.papeis||{})};
  if(k.saiu.length)for(const p in k.papeis)k.papeis[p]=(k.papeis[p]||[]).filter(id=>!k.saiu.includes(+id));
  return k;
}
/* Gestor de tráfego de cada cliente: vem do Tráfego (trafego_cliente.gestor, pelo e-mail), não do ClickUp.
   Quem é gestor: função trafego_equipe. Muda quem é do tráfego ou administrador (mesma regra do banco). */
const CUG={em:0,lista:[],por:{},ok:false};
const cugPode=()=>S.admin||can("trafego")||can("trafego_lider");
const cugNome=p=>String(p.nome||p.email).replace(/\s+gestora?\s+de\s+tr[aá]fego\s*$/i,"").trim()||p.email;
async function cuoGestores(forcar){
  if(!forcar&&CUG.ok&&Date.now()-CUG.em<3e5)return CUG;
  if(store.demo){let por={};try{por=JSON.parse(localStorage.getItem("gestor-demo"))||{}}catch(e){}
    Object.assign(CUG,{lista:[{email:"leandro@demo",nome:"Leandro Gestor de Tráfego"},{email:"eduardo@demo",nome:"Eduardo Gestor de Tráfego"},{email:"laura@demo",nome:"Laura Gestora de Tráfego"}],por,ok:true,em:Date.now()});return CUG}
  try{const[a,b]=await Promise.all([store.sb.rpc("trafego_equipe"),store.sb.from("trafego_cliente").select("client_id,gestor")]);
    if(a.error)throw a.error;if(b.error)throw b.error;
    CUG.por=Object.fromEntries((b.data||[]).filter(x=>x.gestor).map(x=>[x.client_id,String(x.gestor).toLowerCase()]));
    const usa=new Set(Object.values(CUG.por));CUG.lista=(a.data||[]).filter(p=>usa.has(p.email)||!/\bceo\b|diretor/i.test(p.nome||""));CUG.ok=true;CUG.em=Date.now()}
  catch(e){console.warn("gestores:",e);CUG.ok=false}
  return CUG;
}
const cugCarga=(email,exceto)=>S.clients.filter(c=>live(c)&&!c.interno&&c.id!==exceto&&CUG.por[c.id]===email).length;
async function cugSalvar(cid,email){
  if(store.demo){CUG.por={...CUG.por};if(email)CUG.por[cid]=email;else delete CUG.por[cid];try{localStorage.setItem("gestor-demo",JSON.stringify(CUG.por))}catch(e){}return}
  const{error}=await store.sb.from("trafego_cliente").upsert({client_id:cid,gestor:email||null,atualizado_em:new Date().toISOString(),atualizado_por:await PDB.eu()},{onConflict:"client_id"});
  if(error)throw error;if(email)CUG.por[cid]=email;else delete CUG.por[cid];
}
const cuoNm=(k,id)=>String(k.nomes?.[id]||"?").replace(/\s+2L(\s+Digital\s+Hub)?\s*$/i,"").trim()||"?";   // "Matheus Editor 2L" vira "Matheus Editor"
const cuoPrim=s=>norm(String(s||"").trim().split(/\s+/)[0]||"");
const cuoMesmo=(nome,resp)=>!!resp&&cuoPrim(nome)===cuoPrim(resp);
const cuoUniq=a=>[...new Set(a.filter(Boolean).map(Number))];
async function cuoRows(){
  if(PT.ok)return Object.values(PT.cfg);
  try{return await PDB.config()}catch(e){return[]}
}
function cuoGuardar(salvos){for(const s of salvos||[])if(PT.ok)PT.cfg[s.client_id]={...(PT.cfg[s.client_id]||{}),...s}}
// quem é a pessoa de cada papel hoje (a social media também sai do "responsável" da aba Postagens)
// equipe de verdade do cliente: a social media é a "Responsável" da aba Postagens e o filmmaker é quem
// tem o cliente na própria agenda; designer e editor vêm do que está salvo (puxado das tarefas do ClickUp)
function cuoEquipe(cid,rows,k){
  const r=rows.find(x=>x.client_id===cid),eq={...(r?.equipe||{})};
  if(r?.resp){const m=k.papeis.social.find(id=>cuoMesmo(cuoNm(k,id),r.resp));if(m)eq.social=m}
  const f=typeof gvFilmDoCliente==="function"?gvFilmDoCliente(cid,k):null;if(f)eq.filmmaker=f;
  for(const p in eq)if(k.saiu.includes(+eq[p]))delete eq[p];
  return eq;
}
// quantos clientes (ativos ou em iniciação) cada pessoa tem naquele papel
function cuoCarga(papel,id,rows,k,exceto){
  const vivos=new Set(S.clients.filter(live).map(c=>c.id));
  return rows.filter(r=>vivos.has(r.client_id)&&!r.oculto&&r.client_id!==exceto&&+cuoEquipe(r.client_id,rows,k)[papel]===+id).length;
}
function cuoSugestao(papel,rows,k,exceto){
  let m=null,mn=1e9;for(const id of k.papeis[papel]){if((k.externos||[]).map(Number).includes(+id))continue;   // externo só entra se alguém escolher
    const n=cuoCarga(papel,id,rows,k,exceto);if(n<mn){mn=n;m=id}}return m;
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
  const cab=`<div class="sechead"><h2>ClickUp e equipe</h2></div>`;   // enquanto carrega
  if(!box.children.length)box.innerHTML=cab+`<p class="hint">Carregando…</p>`;   // já na tela: atualiza no lugar
  const[rows]=await Promise.all([cuoRows(),cuoGestores()]),k=cuoCfg();
  if(!$("#cuFicha")||S.fichaId!==c.id)return;
  const row=rows.find(r=>r.client_id===c.id),lig=row?.clickup_list;
  const temPapeis=CUO_PAPEIS.some(([p])=>k.papeis[p].length);
  if(!k.modelo||!temPapeis){
    box.innerHTML=cab+`<p class="hint" style="margin:-4px 0 12px">${adm?"Falta dizer quem faz cada função e qual é a lista modelo (uma vez só).":"O administrador ainda precisa dizer quem faz cada função."}</p>
      ${adm?`<button class="btn primary small" id="cuAj">Configurar</button>`:""}`;
    const aj=$("#cuAj");if(aj)aj.onclick=()=>(k.modelo?cuoFuncoesModal:cuoAjustesModal)(()=>ptFichaClickup(c));return;
  }
  const eq=cuoEquipe(c.id,rows,k);
  // quem estava no papel e saiu da empresa: a ficha avisa e a troca tira essa pessoa também das tarefas
  const saiuDe=Object.fromEntries(CUO_PAPEIS.map(([p])=>[p,!eq[p]&&k.saiu.includes(+row?.equipe?.[p])?+row.equipe[p]:0]));
  // cada papel vira um cartão com as pessoas lado a lado (nome + quantos clientes já tem); a sugestão é quem tem menos
  const curto=id=>{const n=String(cuoNm(k,id)).trim().split(/\s+/)[0]||"?";return n.charAt(0).toUpperCase()+n.slice(1)};
  const cards=CUO_PAPEIS.map(([p,rot,faz])=>{
    const pool=k.papeis[p];if(!pool.length)return"";
    const sug=cuoSugestao(p,rows,k,c.id),val=eq[p]||(lig||saiuDe[p]?"":sug),cargas=pool.map(id=>cuoCarga(p,id,rows,k,c.id)),menos=Math.min(...cargas)<Math.max(...cargas),ext=id=>(k.externos||[]).map(Number).includes(+id);
    return`<div class="cuRole"><div class="cuRh"><b>${rot}</b><small>${faz}</small></div>${saiuDe[p]?`<p class="hint" style="margin:0 0 8px"><b>${esc(curto(saiuDe[p]))} saiu.</b> Escolha quem entra.</p>`:""}<div class="cuPs">
      ${pool.map(id=>{const n=cuoCarga(p,id,rows,k,c.id);
        return`<label class="cuP" title="${esc(cuoNm(k,id))}"><input type="radio" name="pp-${p}" data-pp="${p}" value="${id}" ${+val===+id?"checked":""}><span><b>${esc(curto(id))}</b><small>${ext(id)?"externo · ":""}${ptPlural(n,"cliente","clientes")}</small></span></label>`}).join("")}
      <label class="cuP nada"><input type="radio" name="pp-${p}" data-pp="${p}" value="" ${val?"":"checked"}><span><b>Ninguém</b></span></label></div></div>`}).join("");
  const gAt=CUG.por[c.id]||"",gPode=cugPode(),gLista=gAt&&!CUG.lista.some(p=>p.email===gAt)?[...CUG.lista,{email:gAt,nome:gAt.split("@")[0]}]:CUG.lista;
  const gCard=CUG.ok?`<div class="cuRole"><div class="cuRh"><b>Gestor de tráfego</b><small>cuida dos anúncios</small></div><div class="cuPs">
      ${gLista.map(p=>`<label class="cuP" title="${esc(p.nome)}"><input type="radio" name="pp-gestor" data-gt value="${esc(p.email)}" ${p.email===gAt?"checked":""} ${gPode?"":"disabled"}><span><b>${esc(cugNome(p))}</b><small>${ptPlural(cugCarga(p.email,c.id),"cliente","clientes")}</small></span></label>`).join("")}
      <label class="cuP nada"><input type="radio" name="pp-gestor" data-gt value="" ${gAt?"":"checked"} ${gPode?"":"disabled"}><span><b>Ninguém</b></span></label></div>
      ${gPode?"":`<p class="hint" style="margin:8px 0 0">Quem troca é o tráfego.</p>`}</div>`:"";
  const fixos=k.papeis.fixos.map(id=>curto(id)).join(", ");
  const head=`<div class="sechead"><h2>ClickUp e equipe</h2>${lig?`<span class="pill ativo">Lista conectada</span>`:`<span class="pill semct">Sem lista no ClickUp</span>`}</div>`;
  box.innerHTML=head+`
    <div class="cuGrid">${cards}${gCard}</div>
    <p class="hint" style="margin:10px 0 16px">${fixos?`<b>${esc(fixos)}</b> entra em todas as tarefas. `:""}${lig?"A troca vale só para as tarefas em "+esc(String(k.status).toUpperCase())+".":"Já vem marcado quem tem menos clientes."}</p>
    ${lig?`<div class="cuLista"><span class="ic">✓</span><div><small>Lista conectada</small><b>${esc(row.clickup_nome||lig)}</b></div>
        <button class="btn ghost small" id="cuDesl" title="Tira a ligação com a lista. Não apaga nada no ClickUp.">Desvincular</button>
        ${adm?`<button class="btn ghost small cuDanger" id="cuApagar">Apagar no ClickUp</button>`:""}</div><div id="cuSumiu"></div>`
      :`<p class="hint" style="margin:0 0 12px">Cria a lista <b>${esc(c.name)}</b> com as tarefas do pacote. Confira o pacote antes.</p>`}
    <div class="rowbtns" style="margin-top:14px">
      ${lig?`<button class="btn primary small" id="cuSalvar">Salvar equipe</button>`
      :`<button class="btn primary small" id="cuCriar">Criar no ClickUp</button><button class="btn ghost small" id="cuSalvar">Só salvar equipe</button>`}
    </div>`;
  const lerEq=()=>{const o={};box.querySelectorAll("[data-pp]:checked").forEach(s=>{if(s.value)o[s.dataset.pp]=+s.value});
    for(const p in saiuDe)if(saiuDe[p]&&!o[p])o[p]=saiuDe[p];   // ninguém escolhido no lugar de quem saiu: não mexe no que está gravado
    return o};
  const salvarEq=async novo=>{
    const r={client_id:c.id,equipe:novo,...(novo.social?{resp:cuoRespTexto(novo.social,rows,k)}:{}),...(row?{}:{configurado:false})};
    const salvos=await PDB.ligar([r]);cuoGuardar(salvos);return salvos[0];
  };
  // devolve true se trocou o gestor
  const salvarGestor=async()=>{const s=box.querySelector("[data-gt]:checked");if(!gPode||!s||s.value===gAt)return false;await cugSalvar(c.id,s.value);return true};
  $("#cuSalvar").onclick=async e=>{
    const novo=lerEq(),antes=cuoEquipe(c.id,rows,k);
    for(const p in saiuDe)if(saiuDe[p])antes[p]=saiuDe[p];
    const mud=CUO_PAPEIS.filter(([p])=>(+antes[p]||0)!==(+novo[p]||0));
    const gs=box.querySelector("[data-gt]:checked"),gMud=gPode&&gs&&gs.value!==gAt;
    if(!mud.length&&row?.equipe&&!gMud){toast("Nada mudou na equipe.");return}
    e.target.disabled=true;e.target.textContent="Salvando…";
    try{
      await salvarGestor();
      if(mud.length||!row?.equipe)await salvarEq(novo);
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
    try{await salvarGestor();await salvarEq(novo)}catch(err){toast("Não foi possível salvar a equipe: "+(err.message||err),7000);return}
    for(const p in novo)if(k.saiu.includes(+novo[p]))delete novo[p];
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
  catch(e){$("#cuAB",w).innerHTML=`<div class="banner">Não foi possível conferir: ${esc(e.message||e)}</div><div class="foot"><span class="spacer"></span><button class="btn ghost" id="cuANo">Fechar</button></div>`;$("#cuANo",w).onclick=()=>w.remove();return}
  if(info.naoExiste){
    $("#cuAB",w).innerHTML=`<p class="hint">Essa lista já não existe no ClickUp. Vou só desvincular aqui na AURIA.</p><div class="foot"><span class="spacer"></span><button class="btn ghost" id="cuANo">Cancelar</button><button class="btn primary" id="cuAOk">Desvincular</button></div>`;
    $("#cuANo",w).onclick=()=>w.remove();
    $("#cuAOk",w).onclick=async()=>{try{await desligar();w.remove();toast("Lista desvinculada.");ptFichaClickup(c)}catch(e){toast("Não foi possível: "+(e.message||e),7000)}};return;
  }
  $("#cuAB",w).innerHTML=`<div class="banner">Isso apaga no ClickUp a lista <b>${esc(info.nome)}</b> com <b>${ptPlural(info.tarefas,"tarefa","tarefas")}</b>${info.mais?" (ou mais)":""}, incluindo comentários e anexos delas. Use só se a lista foi criada errada.</div>
    <label class="field" style="margin-top:14px"><span>Para confirmar, digite APAGAR</span><input class="in" id="cuATx" autocomplete="off"></label>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="cuANo">Cancelar</button><button class="btn danger" id="cuAOk" disabled>Apagar lista</button></div>`;
  $("#cuANo",w).onclick=()=>w.remove();
  $("#cuATx",w).oninput=e=>{$("#cuAOk",w).disabled=e.target.value.trim().toUpperCase()!=="APAGAR"};
  $("#cuAOk",w).onclick=async e=>{
    e.target.disabled=true;e.target.textContent="Apagando…";
    try{await PDB.clickup({acao:"apagar",lista:row.clickup_list,confirmar:true});await desligar();w.remove();toast("Lista apagada no ClickUp e desvinculada.");ptFichaClickup(c)}
    catch(err){console.error(err);toast("Não foi possível apagar: "+(err.message||err),7000);e.target.disabled=false;e.target.textContent="Apagar lista"}
  };
}

/* Quem faz cada função (Equipe > Funções, só administrador): várias pessoas por função e quem saiu da empresa.
   Grava só papeis, saiu e nomes em settings.clickupOnb; não muda a equipe de nenhum cliente nem nada no ClickUp. */
async function cuoFuncoesModal(depois){
  const w=modal(`<h2>Quem faz cada função</h2><div id="cfB"><div class="loading">Buscando as pessoas do ClickUp…</div></div>`);
  const k=cuoCfg();let nomes={...(k.nomes||{})},falhou=false;
  if(k.modelo)try{const r=await PDB.clickup({acao:"modelo",lista:k.modelo,status:k.status});if(r.membros?.length)nomes={...nomes,...Object.fromEntries(r.membros.map(m=>[m.id,m.nome]))};else falhou=true}catch(e){console.warn(e);falhou=true}
  if(!w.isConnected)return;
  const kk={...k,nomes},ids=Object.keys(nomes).map(Number).sort((a,b)=>cuoNm(kk,a).localeCompare(cuoNm(kk,b),"pt-BR"));
  const grupo=(p,rot,sel)=>{const m=ids.filter(id=>sel.includes(id)),r=ids.filter(id=>!sel.includes(id));
    const li=id=>`<label class="chk"><input type="checkbox" data-fp="${p}" value="${id}" ${sel.includes(id)?"checked":""}><span>${esc(cuoNm(kk,id))}</span></label>`;
    return`<div class="cuRole"><div class="cuRh"><b>${rot}</b></div><div class="cuPs">${m.map(li).join("")}</div>
      <details${m.length?"":" open"} style="margin-top:8px"><summary class="hint" style="cursor:pointer">Adicionar pessoa</summary><div class="cuPs" style="margin-top:8px">${r.map(li).join("")}</div></details></div>`};
  $("#cfB",w).innerHTML=`<p class="sub" style="margin:-10px 0 14px">Todos os marcados aparecem na ficha do cliente e na carga da equipe.</p>
    ${falhou?`<div class="banner" style="margin-bottom:12px">O ClickUp não respondeu: a lista abaixo é a última guardada.</div>`:""}
    <div class="cuGrid">${CUO_PAPEIS.map(([p,rot])=>grupo(p,rot,k.papeis[p].map(Number))).join("")}${grupo("fixos","Em todas as tarefas",k.papeis.fixos.map(Number))}${grupo("saiu","Saiu da empresa",k.saiu)}</div>
    <div class="foot" style="flex-wrap:wrap"><span class="spacer"></span><button class="btn ghost" id="cfNo">Cancelar</button><button class="btn primary" id="cfOk">Salvar</button></div>`;
  $("#cfNo",w).onclick=()=>w.remove();
  $("#cfOk",w).onclick=async e=>{
    const pega=p=>[...w.querySelectorAll(`[data-fp="${p}"]:checked`)].map(x=>+x.value),saiu=pega("saiu");
    const papeis=Object.fromEntries(["fixos",...CUO_PAPEIS.map(x=>x[0])].map(p=>[p,pega(p).filter(id=>!saiu.includes(id))]));
    e.target.disabled=true;
    try{const at=await store.getSettings();S.settings=await store.saveSettings({clickupOnb:{...(at?.clickupOnb||S.settings.clickupOnb||{}),papeis,saiu,nomes}});w.remove();toast("Funções salvas.");depois&&depois()}
    catch(err){console.error(err);toast("Não foi possível salvar: "+(err.message||err),7000);e.target.disabled=false}
  };
}

async function cuoAjustesModal(depois){
  const k=cuoCfg();
  const w=modal(`<h2>Ajustes do onboarding no ClickUp</h2><div id="cuoB"><div class="loading">Buscando as listas do ClickUp…</div></div>`);
  let listas;try{const r=await PDB.clickup({acao:"listas"});if(r.semToken)throw new Error("o token do ClickUp ainda não foi cadastrado");listas=r.listas||[]}
  catch(e){$("#cuoB",w).innerHTML=`<div class="banner">Não foi possível falar com o ClickUp: ${esc(e.message||e)}</div><div class="foot"><span class="spacer"></span><button class="btn ghost" id="cuoNo">Fechar</button></div>`;$("#cuoNo",w).onclick=()=>w.remove();return}
  listas.sort((a,b)=>(a.pasta+a.nome).localeCompare(b.pasta+b.nome,"pt-BR"));
  const rot=l=>[l.espaco,l.pasta,l.nome].filter(Boolean).join(" / ");
  const padrao=k.modelo||(listas.find(l=>/^modelo\b/i.test(norm(l.nome)))||listas.find(l=>/2l digital/i.test(norm(l.nome)))||{}).id||"";
  $("#cuoB",w).innerHTML=`<p class="sub" style="margin:-10px 0 14px">Feito uma vez só. A lista nova entra na mesma pasta da lista modelo e copia as visualizações marcadas, com os mesmos filtros.</p>
    <label class="field"><span>Lista modelo</span><select class="in" id="cuoMod"><option value="">Escolher…</option>${listas.map(l=>`<option value="${esc(l.id)}" ${l.id===padrao?"selected":""}>${esc(rot(l))}</option>`).join("")}</select></label>
    <div id="cuoInfo" style="margin-top:14px"></div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="cuoNo">Cancelar</button><button class="btn primary" id="cuoOk" disabled>Salvar ajustes</button></div>`;
  $("#cuoNo",w).onclick=()=>w.remove();
  let info=null;
  const pinta=trocouModelo=>{
    const box=$("#cuoInfo",w);if(!info){box.innerHTML="";$("#cuoOk",w).disabled=true;return}
    const vSel=v=>k.v&&k.views&&!trocouModelo?k.views.includes(v.nome):/^(lista|list|quadro|board|calend|arte|v[ií]deo)/i.test(norm(v.nome).replace(/[^a-z0-9 ]/g,"").trim());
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
      <p class="hint" style="margin-top:12px">As pessoas de cada função ficam em Equipe › Funções.</p>`;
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
    const tpl=$("#cuoTpl",w).value,tplNome=(info.modelos||[]).find(m=>m.id===tpl)?.nome||"";
    const mud={v:2,template:tpl,templateNome:tplNome,modelo:info.lista.id,modeloNome:info.lista.nome,pastaNome:info.pasta?.nome||"",status:$("#cuoSt",w).value||"raiz",
      nomeArte:$("#cuoNA",w).value.trim()||"ARTE",nomeVideo:$("#cuoNV",w).value.trim()||"VIDEO",tagArte:$("#cuoTA",w).value.trim(),tagVideo:$("#cuoTV",w).value.trim(),
      views:[...w.querySelectorAll("[data-vw]:checked")].map(x=>x.value)};
    e.target.disabled=true;
    // grava só o que esta tela mostra: pessoas por função e quem saiu são de Equipe › Funções
    try{const at=(await store.getSettings())?.clickupOnb||S.settings.clickupOnb||{};
      S.settings=await store.saveSettings({clickupOnb:{...at,...mud,nomes:{...(at.nomes||{}),...Object.fromEntries(info.membros.map(m=>[m.id,m.nome]))}}});w.remove();toast("Ajustes do onboarding salvos.");
      if(!CUO_PAPEIS.some(([p])=>cuoCfg().papeis[p].length)){cuoFuncoesModal(depois);return}
      const faltam=(await cuoRows()).filter(r=>r.clickup_list&&!r.equipe).length;
      if(faltam&&confirm(`${ptPlural(faltam,"cliente já ligado ao ClickUp ainda não tem","clientes já ligados ao ClickUp ainda não têm")} a equipe definida na AURIA. Quer puxar a equipe de cada um pelas tarefas do ClickUp agora? (Você confere antes de salvar.)`))cuoPuxarModal(depois);
      else depois&&depois()}
    catch(err){console.error(err);toast("Não foi possível salvar: "+(err.message||err),7000);e.target.disabled=false}
  };
}

// lê quem está nas tarefas recentes (abertas ou com prazo nos últimos 40 dias) de cada cliente e acerta a equipe na AURIA
async function cuoPuxarModal(depois){
  const k=cuoCfg(),w=modal(`<h2>Atualizar equipe pelo ClickUp</h2><div id="cuPB"><div class="loading">Lendo as tarefas do ClickUp…</div></div>`);
  const rows=await cuoRows(),vivos=new Set(S.clients.filter(live).map(c=>c.id));
  const lig=rows.filter(r=>r.clickup_list&&vivos.has(r.client_id));
  let ts;try{const r=await PDB.clickup({acao:"tarefas",listas:[...new Set(lig.map(r=>r.clickup_list))]});ts=r.tarefas||[]}
  catch(e){$("#cuPB",w).innerHTML=`<div class="banner">Não foi possível ler as tarefas: ${esc(e.message||e)}</div><div class="foot"><span class="spacer"></span><button class="btn ghost" id="cuPNo">Fechar</button></div>`;$("#cuPNo",w).onclick=()=>w.remove();return}
  const idDe=Object.fromEntries(Object.entries(k.nomes||{}).map(([id,n])=>[n,+id]));
  const tipoT=t=>t.tags.some(x=>/v[ií]deo/i.test(x))?"video":t.tags.some(x=>/arte/i.test(x))?"arte":"";
  const props=[];
  for(const r of lig){
    const desde=Date.now()-40*864e5,recente=t=>t.tipo!=="closed"||(t.prazo&&+t.prazo>desde);
    const daLista=ts.filter(t=>t.lista===r.clickup_list&&!t.pai&&recente(t)),ehRaiz=t=>t.status.toLowerCase()===String(k.status).toLowerCase();
    const doTipo=tipo=>{const xs=daLista.filter(t=>tipo==="todos"||tipoT(t)===tipo),rz=xs.filter(ehRaiz);return rz.length?rz:xs};   // prefere as tarefas em RAIZ
    const eq=cuoEquipe(r.client_id,rows,k),novo={...eq};
    const top=(tipo,pool,fora)=>{const n={};for(const t of doTipo(tipo))for(const nm of t.responsaveis){const id=idDe[nm];if(id&&pool.includes(id)&&!fora.includes(id)&&!k.papeis.fixos.includes(id))n[id]=(n[id]||0)+1}
      return+Object.entries(n).sort((a,b)=>b[1]-a[1])[0]?.[0]||null};
    // social e filmmaker já vêm da aba Postagens e da agenda (cuoEquipe); o ClickUp só completa se faltar
    if(!novo.social)novo.social=top("todos",k.papeis.social,[]);
    novo.designer=top("arte",k.papeis.designer,[novo.social])||top("todos",k.papeis.designer,[novo.social])||novo.designer;
    if(!novo.filmmaker)novo.filmmaker=top("video",k.papeis.filmmaker,[novo.social]);
    novo.editor=top("video",k.papeis.editor,[novo.social,novo.filmmaker])||top("todos",k.papeis.editor,[novo.social])||novo.editor;
    for(const p in novo)if(!novo[p])delete novo[p];
    if(CUO_PAPEIS.some(([p])=>(+eq[p]||0)!==(+novo[p]||0))||!r.equipe)props.push({r,novo,nome:S.clients.find(c=>c.id===r.client_id)?.name||r.client_id});
  }
  props.sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"));
  const nm=id=>id?esc(cuoNm(k,id)):`<span style="color:var(--muted)">—</span>`;
  $("#cuPB",w).innerHTML=!props.length?`<p class="hint">Nada para preencher: todos os clientes ligados já têm equipe.</p><div class="foot"><span class="spacer"></span><button class="btn ghost" id="cuPNo">Fechar</button></div>`
    :`<p class="sub" style="margin:-10px 0 12px">Designer e editor saem de quem está nas tarefas abertas ou dos últimos 40 dias. Social media vem da aba Postagens e filmmaker da agenda. Confira e desmarque o que estiver errado.</p>
    <div class="pt-tw"><table><thead><tr><th></th><th style="text-align:left">Cliente</th>${CUO_PAPEIS.map(([,r])=>`<th>${r}</th>`).join("")}</tr></thead><tbody>
    ${props.map((x,i)=>`<tr><td><input type="checkbox" data-i="${i}" checked></td><td style="text-align:left">${esc(x.nome)}</td>${CUO_PAPEIS.map(([p])=>`<td>${nm(x.novo[p])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="cuPNo">Cancelar</button><button class="btn primary" id="cuPOk">Salvar equipe dos marcados</button></div>`;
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
    <div class="foot"><span class="spacer"></span><button class="btn ghost" id="cuoNo">Cancelar</button><button class="btn primary" id="cuoGo">Criar no ClickUp</button></div>`);
  $("#cuoNo",w).onclick=()=>{w.remove();ptFichaClickup(c)};
  const ligar=async l=>{const salvos=await PDB.ligar([{client_id:c.id,clickup_list:l.id,clickup_nome:l.nome}]);cuoGuardar(salvos)};
  const fim=html=>{$("#cuoRes",w).innerHTML=html;w.querySelector(".foot").innerHTML=`<span class="spacer"></span><button class="btn ghost" id="cuoFim">Fechar</button>`;
    $("#cuoFim",w).onclick=()=>{w.remove();ptFichaClickup(c)}};
  const vai=async mesmoAssim=>{
    const bt=$("#cuoGo",w);if(bt){bt.disabled=true;bt.textContent="Criando… (leva alguns segundos)"}
    try{
      const r=await PDB.clickup({acao:"criar",modelo:k.modelo,nome:c.name,artes:a,videos:v,mesmoAssim:!!mesmoAssim,
        cfg:{status:k.status,nomeArte:k.nomeArte,nomeVideo:k.nomeVideo,tagArte:k.tagArte,tagVideo:k.tagVideo,respArte:rs.arte,respVideo:rs.video,views:k.views||[],template:k.template||""}});
      if(r.semToken)throw new Error("o token do ClickUp ainda não foi cadastrado");
      if(r.existe){
        $("#cuoRes",w).innerHTML=`<div class="banner" style="margin-top:14px">Já existe a lista <b>${esc(r.existe.nome)}</b> nessa pasta. Quer só ligar o cliente a ela, ou criar outra mesmo assim?</div>`;
        w.querySelector(".foot").innerHTML=`<span class="spacer"></span><button class="btn ghost" id="cuoNo">Cancelar</button><button class="btn ghost" id="cuoDup">Criar outra</button><button class="btn primary" id="cuoLig">Ligar à que existe</button>`;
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
