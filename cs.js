/* =================== CS (Customer Success) e REUNIÕES INTERNAS ===================
   Um caminho só, para cliente e para reunião: guardar o texto → a IA resume e sugere demandas → alguém confere → criar.
   - Por cliente: um espaço para escrever, gravar ou subir a ligação. O histórico fica no cliente (inclusive o das rodadas antigas).
   - Reuniões internas: só a direção vê. Quem garante é o banco (cs_reunioes e cs_sugestoes), não esta tela.
   As demandas nascem em trafego_demandas pela função cs_criar_demandas; repetir o clique não duplica.
   Acesso ao CS: permissão "cs". Leitura do texto: função cs-ia. */

// roteiro das rodadas antigas: só para mostrar o histórico
const CS_PERGUNTAS=[["criativo","Criativo"],["gravacoes","Gravações"],["social","Social media"],["trafego","Tráfego"],["resultado","Resultado"],["atendimento","Atendimento"],["melhorar","Melhorias"],["novidades","Novidades"]];
const CS_NOTAS={otimo:"😀 Ótimo",bom:"🙂 Bom",regular:"😐 Regular",ruim:"🙁 Ruim"};
const CS_SAUDE={otimo:{t:"Ótimo",e:"😀",c:"#2e9e5b"},bom:{t:"Bom",e:"🙂",c:"#6aa84f"},regular:{t:"Regular",e:"😐",c:"#c99a00"},ruim:{t:"Ruim",e:"🙁",c:"#e06c1f"},critico:{t:"Crítico (urgente)",e:"🚨",c:"#d93025"}};
const CS_ORDEM_SAUDE=["critico","ruim","regular","bom","otimo"];
const CS_TIPO={conversa:"Conversa",feedback:"Feedback de tráfego",onboarding:"Reunião de onboarding",atendeu:"Ligação",nao_atendeu:"Não atendeu",remarcar:"Pediu para retornar"};
const CS_EQ={trafego:"Tráfego pago",social:"Criativo · social e design",audiovisual:"Criativo · audiovisual"};   // equipes que têm lugar em Demandas
const CSX={ok:false,ligar:false,contatos:[],clientes:{},sug:[],pessoas:[],reunioes:[],direcao:false,dono:false,q:"",filtro:"",conv:"",reuF:"",aba:"cliente",cid:null,rid:null,forms:{},nova:null,abertos:new Set(),fora:new Set(),lendo:new Set(),eu:""};

/* ---------- dados ---------- */
const CS_COLS_REU="id,titulo,data,tipo,com_quem,ler_ate,resumo,decisoes,avisos,leitura,criado_por,criado_em";
const CSDB=(()=>{
  if(!store.demo){
    const sb=store.sb,ok=({data,error})=>{if(error)throw error;return data},B=()=>sb.storage.from("cs");
    return{
      async eu(){const{data}=await sb.auth.getSession();return(data.session?.user?.email||"").toLowerCase()},
      async contatos(){return ok(await sb.from("cs_contatos").select("*").is("arquivado_em",null).order("criado_em",{ascending:false}).limit(5000))},
      async salvarContato(c){const{id,...row}=c;return ok(await(id?sb.from("cs_contatos").update(row).eq("id",id):sb.from("cs_contatos").insert(row)).select().single())},
      async contato(id){return ok(await sb.from("cs_contatos").select("*").eq("id",id).single())},
      async onboarding(cid){return ok(await sb.rpc("cs_onboarding",{p_client:cid}))?.[0]||null},   // só leitura: quem grava é a ficha do cliente
      async clientes(){return Object.fromEntries(ok(await sb.from("cs_clientes").select("*")).map(r=>[r.client_id,r]))},
      async salvarCliente(r){return ok(await sb.from("cs_clientes").upsert({...r,atualizado_em:new Date().toISOString()}).select().single())},
      async subirAudio(path,blob){ok(await B().upload(path,blob,{contentType:blob.type||"audio/webm"}));return path},
      async linkAudio(path){return ok(await B().createSignedUrl(path,3600)).signedUrl},
      async direcao(){return ok(await sb.rpc("reuniao_direcao"))===true},
      async dono(){return ok(await sb.rpc("is_admin"))===true},   // só ele sobe e vê reunião individual (a trava está no banco)
      async pessoas(){return ok(await sb.rpc("cs_pessoas"))},
      async sugestoes(){return ok(await sb.from("cs_sugestoes").select("*").in("status",["sugerida","criada"]).order("criado_em",{ascending:false}).order("ordem").limit(5000))},
      async novaSugestao(s){return ok(await sb.from("cs_sugestoes").insert(s).select().single())},
      async mudarSugestao(id,p){return ok(await sb.from("cs_sugestoes").update(p).eq("id",id).select().single())},
      async criar(ids){return ok(await sb.rpc("cs_criar_demandas",{p_ids:ids}))},
      async reunioes(){return ok(await sb.from("cs_reunioes").select(CS_COLS_REU).order("data",{ascending:false}).order("criado_em",{ascending:false}).limit(1000))},
      async salvarReuniao(r){return ok(await sb.rpc("cs_salvar_reuniao",{p_titulo:r.titulo,p_data:r.data,p_texto:r.texto,p_ate:r.ate,p_tipo:r.tipo,p_com_quem:r.quem}))},
      async mudarReuniao(id,p){return ok(await sb.from("cs_reunioes").update({...p,atualizado_em:new Date().toISOString()}).eq("id",id).select(CS_COLS_REU).single())},
      async textoReuniao(id){return ok(await sb.from("cs_reunioes").select("transcricao").eq("id",id).single()).transcricao},
      async ia(body){const{data,error}=await sb.functions.invoke("cs-ia",{body});
        if(error){let m="A leitura demorou demais ou a internet caiu. Tente de novo.";try{const j=await error.context.json();m=j.erro||m}catch(_){}throw new Error(m)}
        if(data?.erro)throw new Error(data.erro);return data}
    };
  }
  // demonstração: tudo neste navegador, com uma leitura de mentira
  const K="cs-demo2",files={},agora=()=>new Date().toISOString();
  const db=()=>{let x=null;try{x=JSON.parse(localStorage.getItem(K))}catch(e){}return x||{c:[],k:{},s:[],r:[]}};
  const put=x=>{try{localStorage.setItem(K,JSON.stringify(x))}catch(e){}};
  const muda=(l,id,p)=>{const x=db(),o=x[l].find(i=>i.id===id);Object.assign(o,p);put(x);return{...o}};
  const add=(l,o)=>{const x=db(),n={id:rid(l),criado_em:agora(),...o};x[l].push(n);put(x);return{...n}};
  const sug=o=>({titulo:"",contexto:"",responsavel:null,equipe:null,pessoa_dita:"",client_id:null,cliente_dito:"",prazo:null,prazo_dito:"",trecho:"",trecho_ok:true,status:"sugerida",ordem:0,...o});
  return{
    demo:true,
    async eu(){return"voce@demo"},
    async contatos(){return db().c.filter(c=>!c.arquivado_em).sort((a,b)=>b.criado_em.localeCompare(a.criado_em))},
    async salvarContato(c){return c.id?muda("c",c.id,c):add("c",{resumo:"",saude:"",respostas:{},leitura:{},...c})},
    async contato(id){return db().c.find(c=>c.id===id)},
    async onboarding(cid){return db().o?.[cid]||null},
    async clientes(){return db().k},
    async salvarCliente(r){const x=db();x.k[r.client_id]={...x.k[r.client_id],...r};put(x);return x.k[r.client_id]},
    async subirAudio(path,blob){files[path]=blob;return path},
    async linkAudio(path){return files[path]?URL.createObjectURL(files[path]):""},
    async direcao(){return!/cs-equipe/.test(location.search)},   // ?cs-equipe mostra a tela de quem não é da direção
    async dono(){return!/cs-(equipe|gabriel)/.test(location.search)},   // ?cs-gabriel: direção que não vê as individuais
    async pessoas(){return[["ana","Ana Social","social"],["bia","Bia Designer","social"],["caio","Caio Filmmaker","audiovisual"],["duda","Duda Tráfego","trafego"],["voce","Você (direção)","direcao"]].map(p=>({email:p[0]+"@demo",nome:p[1],equipe:p[2]}))},
    async sugestoes(){return db().s.filter(s=>["sugerida","criada"].includes(s.status))},
    async novaSugestao(s){return add("s",sug(s))},
    async mudarSugestao(id,p){return muda("s",id,p)},
    async criar(ids){const x=db(),fora=[];let n=0;x.s.filter(s=>ids.includes(s.id)&&s.status==="sugerida").forEach(s=>{s.status="criada";n++});put(x);return{criadas:n,fora}},
    async reunioes(){const dono=await this.dono();return db().r.filter(r=>dono||r.tipo!=="individual").map(({transcricao,...r})=>r).sort((a,b)=>b.data.localeCompare(a.data))},
    async salvarReuniao(r){const h=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,""),j=db().r.find(o=>h(o.transcricao)===h(r.texto));if(j)return{id:j.id,repetida:true,tipo:j.tipo};
      return{id:add("r",{titulo:r.titulo,data:r.data,transcricao:r.texto,ler_ate:r.ate,tipo:r.tipo,com_quem:r.quem,resumo:"",decisoes:[],avisos:[],leitura:{}}).id,repetida:false}},
    async mudarReuniao(id,p){return muda("r",id,p)},
    async textoReuniao(id){return db().r.find(r=>r.id===id).transcricao},
    async ia(b){await new Promise(r=>setTimeout(r,1200));
      if(b.contato){const c=db().c.find(o=>o.id===b.contato);muda("c",c.id,{resumo:"Resumo de exemplo: gostou das artes, mas pediu vídeos mais curtos.",leitura:{status:"pronta",lidos:(c.obs+c.transcricao).length,fora:0,avisos:[],saude:"bom",quem_liga:"social"}});
        add("s",sug({contato_id:c.id,client_id:c.client_id,titulo:"Encurtar os próximos vídeos",contexto:"O cliente prefere vídeos de até 30 segundos.",responsavel:"caio@demo",trecho:(c.obs||c.transcricao).slice(0,120)}));return{pronto:true}}
      const r=db().r.find(o=>o.id===b.reuniao),t=r.transcricao.slice(0,140);
      muda("r",r.id,{resumo:"Resumo de exemplo da reunião. O foco do próximo ano é qualidade.",decisoes:["Na dúvida, perguntar antes de fazer.","Todos revisam o próprio trabalho."],avisos:["Foi citado um \"Eduardo\" sem dizer qual."],
        leitura:{status:"pronta",lidos:r.transcricao.length,fora:r.ler_ate?1200:0,ate:r.ler_ate||"",avisos:[]}});
      [["Mandar o site de referências","ana@demo",null,"2027-01-04","segunda"],["Atualizar a lista de conferência das fotos","bia@demo"],["Escrever no ClickUp o que foi combinado na gravação","caio@demo"],["Testar os criativos novos",null,"Eduardo"],["Mandar o resumo no grupo","voce@demo"]]
        .forEach((d,i)=>add("s",sug({reuniao_id:r.id,ordem:i,titulo:d[0],responsavel:d[1],pessoa_dita:d[2]||"",prazo:d[3]||null,prazo_dito:d[4]||"",trecho:t,trecho_ok:i!==2})));
      return{pronto:true}}
  };
})();

async function csCarregar(){
  const[c,k,s,p,d,eu,dono]=await Promise.all([CSDB.contatos(),CSDB.clientes(),CSDB.sugestoes(),CSDB.pessoas(),CSDB.direcao(),CSDB.eu(),CSDB.dono()]);
  Object.assign(CSX,{contatos:c,clientes:k,sug:s,pessoas:p||[],direcao:d,dono,eu,reunioes:d?await CSDB.reunioes():[],ok:true});
}
const csAtendido=c=>!["pausado","encerrado"].includes(stOf(c)),csAZ=(a,b)=>a.name.localeCompare(b.name,"pt-BR");
const csClientes=()=>S.clients.filter(c=>!c.interno&&csAtendido(c)).sort(csAZ);
const csInativos=()=>S.clients.filter(c=>!c.interno&&!csAtendido(c)).sort(csAZ);
const csDoCliente=cid=>CSX.contatos.filter(x=>x.client_id===cid);
const csSaudeAtual=cid=>csDoCliente(cid).find(x=>x.saude);
// o Início ainda pergunta a situação: não existe mais "retornar" (nem alerta de ligação)
const csSituacao=cid=>{const ult=csDoCliente(cid)[0]||null;return{col:ult?"feito":"ligar",ult,tent:0}};
/* aviso de contato (regra do dono, 30/12/2026): 14 dias sem conversa = alerta, 30 = crítico; cliente ruim ou crítico = toda semana.
   Uma conversa nova zera a conta sozinha; "não atendeu" e "remarcar" não zeram. O aviso aparece só no CS e não vira demanda sozinho.
   A conta começa em CS_AVISO_DESDE para não nascer tudo vermelho; só quem já está ruim ou crítico conta desde a última conversa. */
const CS_AVISO_DESDE="2026-12-30T12:00:00-03:00";
const CS_QUEM={trafego:"Tráfego",social:"Social media",ambos:"Tráfego e social",dono:"Guilherme (diretor)"};
const csUltConversa=cid=>csDoCliente(cid).find(x=>!["nao_atendeu","remarcar"].includes(x.resultado))||null;
const csDias=iso=>{const z=d=>new Date(d).setHours(0,0,0,0);return Math.max(0,Math.round((z(Date.now())-z(iso))/864e5))};
function csAviso(c){
  if(!["ativo","aviso"].includes(stOf(c)))return null;   // em iniciação tem acompanhamento próprio; pausado e encerrado ficam fora
  const u=csUltConversa(c.id),sa=csSaudeAtual(c.id)?.saude,grave=sa==="critico"||sa==="ruim",real=u?csDias(u.criado_em):null;
  const conta=csDias(u&&new Date(u.criado_em)>new Date(CS_AVISO_DESDE)?u.criado_em:CS_AVISO_DESDE);
  if(!(conta>=14||grave&&real>=7))return null;
  return{dias:real??conta,peso:sa==="critico"?4:sa==="ruim"?3:conta>=30?2:1,vermelho:conta>=30||sa==="critico"};
}
// quem liga: vale o que uma pessoa confirmou, até uma conversa mais nova sugerir outro. Sem confirmação, é só sugestão
function csQuem(c){
  const k=CSX.clientes[c.id]||{},u=csUltConversa(c.id),ia=CS_QUEM[u?.leitura?.quem_liga]?u.leitura.quem_liga:"";
  if(k.quem_liga&&!(ia&&ia!==k.quem_liga&&new Date(u.criado_em)>new Date(k.quem_liga_em)))return{q:k.quem_liga,ok:true};
  const so=c.traffic&&c.social?"":c.traffic?"trafego":c.social?"social":"";
  const q=ia||(csSaudeAtual(c.id)?.saude==="critico"?"dono":c.traffic&&c.social?"ambos":so);
  return{q,ok:!!q&&q===so};   // um serviço só: não há o que confirmar
}
const csAvisoTx=a=>`<span class="cs-av${a.vermelho?" v":""}">${a.dias} ${a.dias===1?"dia":"dias"} sem contato</span>`;
const csQuemTx=q=>q.q?`${CS_QUEM[q.q]}${q.ok?"":` <span class="hint">(sugestão)</span>`}`:"Definir quem liga";
const csTel=t=>{const d=String(t||"").replace(/\D/g,"");return d?(d.length<=11?"55"+d:d):""};
function csQuando(iso){return iso?`${new Date(iso).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})} ${new Date(iso).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}`:""}
const csDia=iso=>iso?new Date(iso).toLocaleDateString("pt-BR"):"";
const csBadge=s=>s&&CS_SAUDE[s]?`<span class="cs-badge" style="background:${CS_SAUDE[s].c}">${CS_SAUDE[s].e} ${CS_SAUDE[s].t}</span>`:"";
const csPessoa=e=>CSX.pessoas.find(p=>p.email===e);
const csNome=e=>csPessoa(e)?.nome||String(e||"").split("@")[0];
const csAjuda=t=>`<button type="button" class="cs-aj" data-tip="${esc(t)}" aria-label="${esc(t)}">?</button>`;
const csFmtSeg=s=>`${Math.floor(s/60)}:${pad(Math.floor(s%60))}`;
const csNum=n=>Number(n||0).toLocaleString("pt-BR");
const csErro=(oque,e)=>{console.error(e);toast(`${oque}: ${e.message||e}`,8000)};

function csEstilo(){if($("#cs-style"))return;const st=document.createElement("style");st.id="cs-style";st.textContent=`
  .cs-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
  .cs-chip{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer}
  .cs-chip[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}
  .cs-lista{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
  .cs-card{display:block;width:100%;text-align:left;border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:var(--r-sm,10px);padding:12px 14px;cursor:pointer}
  .cs-card:hover{border-color:var(--muted)}.cs-card .n{font-weight:700;font-size:14px}.cs-card .m{font-size:12px;color:var(--muted);margin-top:4px}.cs-card .m b{color:var(--text)}
  .cs-tools select,.cs-barra select{width:auto;max-width:100%}#csLimpa[hidden]{display:none}.cs-esp{flex:1}.cs-barra{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 10px}
  .cs-tab{width:100%;border-collapse:collapse;font-size:14px}.cs-tab th{text-align:left;font-size:12px;color:var(--muted);font-weight:600;padding:8px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
  .cs-tab th button{all:unset;cursor:pointer}.cs-tab th button:hover,.cs-tab th[aria-sort]{color:var(--text)}.cs-tab th button:focus-visible,.cs-nome:focus-visible{outline:2px solid var(--accent,#ff6b1a);outline-offset:3px;border-radius:4px}
  .cs-tab td{padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:middle}.cs-tab td.vz{color:var(--muted)}.cs-tab tbody tr{cursor:pointer}.cs-tab tbody tr:hover{background:var(--surface)}
  .cs-nome{all:unset;cursor:pointer;font-weight:700}.cs-corta{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden;color:var(--muted);font-size:13px;max-width:420px}
  @media(max-width:720px){.tools.cs-tools{display:grid;grid-template-columns:1fr 1fr;gap:8px}.cs-tools .search{grid-column:1/-1}.cs-tools select{width:100%;min-width:0;font-size:14px}.cs-tools .search+select:last-child{grid-column:1/-1}.cs-barra .cs-esp{display:none}.cs-barra select{order:3;flex:1 1 0;min-width:0;width:0;font-size:14px}.cs-barra .cs-chips{order:4;flex:none}.cs-barra .hint{flex:1 0 auto}#csLimpa:not([hidden])~.cs-esp{display:none}.cs-barra::after{content:"";order:2;flex-basis:100%;height:0}.cs-tab thead{display:none}.cs-tab tbody tr{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;padding:12px 2px;border-bottom:1px solid var(--line)}
    .cs-tab td{border:0;padding:0;font-size:13px;color:var(--muted)}.cs-tab td:first-child{flex:1 1 100%;color:var(--text);font-size:14px}.cs-tab td.vz{display:none}.cs-tab td[data-l="Resumo"]{flex:1 1 100%}.cs-tab td[data-l="Para conferir"]::before{content:"Para conferir: "}}
  .cs-av{display:inline-block;border:1px solid #c99a00;color:var(--text);border-radius:999px;padding:1px 8px;font-size:11.5px;font-weight:600;white-space:nowrap}.cs-av.v{border-color:#d93025;background:color-mix(in srgb,#d93025 16%,transparent)}
  .cs-ligar{border-color:#d93025;font-weight:600}.cs-ligue{display:flex;flex-wrap:wrap;gap:10px;align-items:center;border:1px solid var(--line);border-left:4px solid #c99a00;border-radius:var(--r-sm,10px);padding:10px 14px;margin:0 0 14px;font-size:14px}.cs-ligue.v{border-left-color:#d93025}
  .cs-ligue label{display:flex;gap:8px;align-items:center}.cs-ligue select{width:auto}
  .cs-badge{display:inline-block;color:#fff;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:600;white-space:nowrap}
  .cs-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
  .cs-res div{background:var(--bg);border:1px solid var(--line);border-radius:var(--r-sm,10px);padding:10px}.cs-res b{display:block;font-size:11px;color:var(--muted);font-weight:500;margin-bottom:3px}
  .cs-bts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}.cs-bts .spacer{flex:1}
  .cs-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:#d93025;margin-right:6px;animation:csPulse 1s infinite}@keyframes csPulse{50%{opacity:.25}}
  .cs-hist{border:1px solid var(--line);border-radius:var(--r-sm,10px);padding:12px 14px;margin-bottom:10px;background:var(--bg)}.cs-hist summary{cursor:pointer;margin-top:8px}
  .cs-hh{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap}.cs-resumo{margin:8px 0 0;font-size:14px;line-height:1.5;white-space:pre-line}
  .cs-aj{width:18px;height:18px;border-radius:50%;border:1px solid var(--line);background:transparent;color:var(--muted);font-size:11px;line-height:1;padding:0;cursor:help;vertical-align:middle}
  .cs-aviso{border-left:3px solid #c99a00;padding:6px 10px;margin:10px 0;font-size:13px;background:color-mix(in srgb,#c99a00 8%,transparent)}.cs-aviso p{margin:2px 0}
  .cs-g{font-size:13px;margin:16px 0 6px;color:var(--muted);font-weight:600}
  .cs-sg{display:grid;grid-template-columns:auto 1fr;gap:10px;border:1px solid var(--line);border-radius:var(--r-sm,10px);padding:10px 12px;margin-bottom:6px;background:var(--surface);align-items:start}
  .cs-sg>input{width:18px;height:18px;margin:2px 0 0}.cs-sg .tt{background:none;border:0;padding:0;color:var(--text);font:inherit;font-weight:600;font-size:14px;text-align:left;cursor:pointer;width:100%}
  .cs-sg .m{font-size:12px;color:var(--muted);margin-top:2px}.cs-sg .al{color:#b86a00;font-weight:600}.cs-sg.ok{opacity:.7}
  .cs-ed{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:10px}.cs-ed .w{grid-column:1/-1}
  .cs-tre{grid-column:1/-1;border-left:3px solid var(--line);padding:4px 10px;margin:0;font-size:13px;color:var(--muted)}
  .cs-trans{white-space:pre-wrap;max-height:420px;overflow:auto;font-size:13px;line-height:1.5}`;document.head.appendChild(st)}

/* ---------- tela principal: por cliente | reuniões internas ---------- */
async function renderCS(){
  flushTimers();S.view="cs";S.fichaId=null;CSX.cid=CSX.rid=null;renderTop();$("#layer").innerHTML="";csEstilo();
  const m=$("#main");
  if(!CSX.ok){m.innerHTML=`<div class="loading">Carregando…</div>`;try{await csCarregar()}catch(e){console.error(e);if(S.view==="cs")m.innerHTML=`<div class="empty"><strong>Não foi possível carregar o CS</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="cs"||CSX.cid||CSX.rid)return;
  if(!CSX.direcao)CSX.aba="cliente";
  const reu=CSX.aba==="reunioes";
  m.innerHTML=`<div class="listhead"><div class="grow"><h1>CS</h1></div>${reu?`<button class="btn primary" id="csNovaR">Nova reunião</button>`:""}</div>
    ${CSX.direcao?`<div class="cs-chips" role="group" aria-label="Parte do CS"><button class="cs-chip" data-aba="cliente" aria-pressed="${!reu}">Por cliente</button><button class="cs-chip" data-aba="reunioes" aria-pressed="${reu}">Reuniões internas</button></div>`:""}
    <div id="csCorpo"></div>`;
  m.querySelectorAll("[data-aba]").forEach(b=>b.onclick=()=>{CSX.aba=b.dataset.aba;CSX.q="";renderCS()});
  if(reu){$("#csNovaR").onclick=()=>csReuniaoNova();csListaReunioes()}else csListaClientes();
}
/* ---------- lista do CS (clientes e reuniões): cartões ou lista, filtros e ordem ---------- */
const csLembra=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k)||"";localStorage.setItem(k,v)}catch(e){}return""};
const CS_ORD={nome:"Nome, A a Z","nome-":"Nome, Z a A",conversa:"Conversa mais recente","conversa-":"Conversa mais antiga",saude:"Pior situação primeiro","saude-":"Melhor situação primeiro",conferir:"Mais demandas para conferir",aviso:"Contato mais urgente"};
const CS_ORDR={data:"Mais recente","data-":"Mais antiga",nome:"Título, A a Z","nome-":"Título, Z a A",conferir:"Mais demandas para conferir"};
const CS_CONV={"":"Qualquer conversa",conferir:"Com demanda para conferir",sem:"Sem conversa",mes:"Última há mais de 30 dias","q:trafego":"Quem liga: tráfego","q:social":"Quem liga: social media","q:dono":"Quem liga: Guilherme"};
const CS_REUF={"":"Todas",conferir:"Com demanda para conferir",ler:"Falta ler",equipe:"Equipe",individual:"Individual"};
const csOpts=(o,v)=>Object.entries(o).map(([k,t])=>`<option value="${k}" ${k===(v||"")?"selected":""}>${t}</option>`).join("");
// t: {chave, ordens, busca, filtros:[{id,rotulo,opcoes,valor,muda}], linhas(), colunas:[{t,ord,v}], cartao(x), abre(x), limpa(), nome:[um,varios]}
function csTabela(t){
  let ord=t.chip?.valor()?t.chip.ordem:csLembra(t.chave+"-ordem");if(!t.ordens[ord])ord=Object.keys(t.ordens)[0];
  let vis=csLembra("cs-visual")==="lista"?"lista":"cartoes";
  $("#csCorpo").innerHTML=`<div class="tools cs-tools"><input class="search" id="csq" type="search" placeholder="${t.busca}" aria-label="${t.busca}" value="${esc(CSX.q)}">
      ${t.filtros.map(f=>`<select class="in" id="${f.id}" aria-label="${f.rotulo}">${f.opcoes}</select>`).join("")}</div>
    <div class="cs-barra"><span class="hint" id="csTot" aria-live="polite"></span>${t.chip?`<button class="cs-chip cs-ligar" id="csLigar">${t.chip.rotulo()}</button>`:""}<button class="btn ghost small" id="csLimpa" hidden>Limpar filtros</button><span class="cs-esp"></span>
      <select class="in" id="csOrd" aria-label="Ordenar">${csOpts(t.ordens,ord).replace(/>(?=[^<])/g,">Ordenar: ")}</select>
      <div class="cs-chips" role="group" aria-label="Visualização" style="margin:0"><button class="cs-chip" data-vis="cartoes">Cartões</button><button class="cs-chip" data-vis="lista">Lista</button></div></div><div id="csLista"></div>`;
  const pinta=()=>{
    const ls=t.linhas(ord),box=$("#csLista"),cols=typeof t.colunas==="function"?t.colunas():t.colunas;if(t.chip)$("#csLigar").setAttribute("aria-pressed",t.chip.valor());
    $("#csOrd").value=ord;$("#csTot").textContent=`${ls.length} ${t.nome[ls.length===1?0:1]}`;$("#csLimpa").hidden=!CSX.q&&!t.chip?.valor()&&!t.filtros.some(f=>f.valor());
    document.querySelectorAll("[data-vis]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.vis===vis));
    if(!ls.length){box.innerHTML=`<p class="hint">Nada aqui.</p>`;return}
    box.innerHTML=vis==="cartoes"?`<div class="cs-lista">${ls.map((x,i)=>`<button class="cs-card" data-i="${i}">${t.cartao(x)}</button>`).join("")}</div>`
      :`<table class="cs-tab"><thead><tr>${cols.map(c=>{const a=c.ord&&ord.replace("-","")===c.ord;return`<th ${a?`aria-sort="${ord.endsWith("-")?"descending":"ascending"}"`:""}>${c.ord?`<button data-th="${c.ord}">${c.t}${a?ord.endsWith("-")?" ↑":" ↓":""}</button>`:c.t}</th>`}).join("")}</tr></thead>
        <tbody>${ls.map((x,i)=>`<tr data-i="${i}">${cols.map((c,n)=>{const v=c.v(x);return`<td data-l="${c.t}"${v?"":' class="vz"'}>${n?v||"–":`<button class="cs-nome">${v}</button>`}</td>`}).join("")}</tr>`).join("")}</tbody></table>`;
    box.querySelectorAll("[data-i]").forEach(b=>b.onclick=()=>{window.scrollTo(0,0);t.abre(ls[b.dataset.i])});
    box.querySelectorAll("[data-th]").forEach(b=>b.onclick=()=>{const k=b.dataset.th;poe(ord===k&&t.ordens[k+"-"]?k+"-":k);$(`#csLista [data-th="${k}"]`)?.focus()});
  };
  const poe=o=>{ord=o;csLembra(t.chave+"-ordem",o);pinta()};
  $("#csq").oninput=e=>{CSX.q=e.target.value;pinta()};
  t.filtros.forEach(f=>$("#"+f.id).onchange=e=>{f.muda(e.target.value);pinta()});
  $("#csOrd").onchange=e=>poe(e.target.value);
  if(t.chip)$("#csLigar").onclick=()=>{const on=!t.chip.valor();t.chip.muda(on);ord=on?t.chip.ordem:t.ordens[csLembra(t.chave+"-ordem")]?csLembra(t.chave+"-ordem"):Object.keys(t.ordens)[0];pinta()};
  $("#csLimpa").onclick=()=>{CSX.q="";t.chip?.muda(false);t.filtros.forEach(f=>f.muda(""));csTabela(t)};
  document.querySelectorAll("[data-vis]").forEach(b=>b.onclick=()=>{vis=b.dataset.vis;csLembra("cs-visual",vis);pinta()});
  pinta();
}
// ordena sem perder quem não tem valor: quem não tem vai para o fim ("semAntes" põe no começo)
const csPor=(v,inv,semAntes)=>(a,b)=>{const x=v(a),y=v(b);if(x==null||y==null)return x==null&&y==null?0:(x==null)===!!semAntes?-1:1;return(x<y?-1:x>y?1:0)*(inv?-1:1)};
function csListaClientes(){
  const n={};let sem=0;csClientes().forEach(c=>{const s=csSaudeAtual(c.id)?.saude;if(s)n[s]=(n[s]||0)+1;else sem++});const ina=csInativos().length;
  const linha=c=>({c,av:csAviso(c),q:csQuem(c),u:csUltConversa(c.id),sa:csSaudeAtual(c.id)?.saude||"",pd:CSX.sug.filter(s=>s.contato_id&&s.client_id===c.id&&s.status==="sugerida").length});
  const ordem={conversa:csPor(x=>x.u?.criado_em,true),"conversa-":csPor(x=>x.u?.criado_em,false,true),saude:csPor(x=>x.sa?CS_ORDEM_SAUDE.indexOf(x.sa):null),"saude-":csPor(x=>x.sa?CS_ORDEM_SAUDE.indexOf(x.sa):null,true),conferir:csPor(x=>x.pd,true),aviso:csPor(x=>x.av?x.av.peso*1e5+x.av.dias:null,true)};
  const nAv=csClientes().filter(csAviso).length;if(!nAv)CSX.ligar=false;
  const mes=()=>new Date(Date.now()-30*864e5).toISOString();
  csTabela({chave:"cs",ordens:CS_ORD,busca:"Buscar cliente",nome:["cliente","clientes"],
    chip:nAv?{rotulo:()=>`${nAv} ${nAv>1?"precisam":"precisa"} de contato`,ordem:"aviso",valor:()=>CSX.ligar,muda:v=>CSX.ligar=v}:null,
    filtros:[{id:"csFiltro",rotulo:"Como o cliente está",valor:()=>CSX.filtro,muda:v=>CSX.filtro=v,
        opcoes:csOpts({"":"Todos os clientes",...Object.fromEntries(CS_ORDEM_SAUDE.filter(s=>n[s]||CSX.filtro===s).map(s=>[s,`${CS_SAUDE[s].e} ${CS_SAUDE[s].t} (${n[s]||0})`])),avaliar:`Sem avaliação (${sem})`,...(ina?{inativos:`Pausados e encerrados (${ina})`}:{})},CSX.filtro)},
      {id:"csConv",rotulo:"Conversa",valor:()=>CSX.conv,muda:v=>CSX.conv=v,opcoes:csOpts(CS_CONV,CSX.conv)}],
    linhas(o){const q=norm(CSX.q),f=CSX.filtro,v=CSX.conv,m=mes();
      const ls=(f==="inativos"?csInativos():csClientes()).filter(c=>!q||norm(c.name).includes(q)).map(linha)
        .filter(x=>(!CSX.ligar||x.av)&&(!f||f==="inativos"||(f==="avaliar"?!x.sa:x.sa===f))&&(!v||(v.startsWith("q:")?x.av&&(x.q.q===v.slice(2)||x.q.q==="ambos"&&v!=="q:dono"):v==="conferir"?x.pd:v==="sem"?!x.u:x.u&&x.u.criado_em<m)));   // já vem de A a Z
      return o==="nome-"?ls.reverse():ordem[o]?ls.sort(ordem[o]):ls},
    colunas:()=>[{t:"Cliente",ord:"nome",v:x=>esc(x.c.name)},{t:"Como está",ord:"saude",v:x=>csBadge(x.sa)},{t:"Última conversa",ord:"conversa",v:x=>[x.u?csDia(x.u.criado_em):"",x.av?csAvisoTx(x.av):""].filter(Boolean).join(" ")},
      CSX.ligar||CSX.conv.startsWith("q:")?{t:"Quem liga",v:x=>csQuemTx(x.q)}:{t:"Resumo",v:x=>x.u&&(x.u.resumo||x.u.obs)?`<span class="cs-corta">${esc(x.u.resumo||x.u.obs)}</span>`:""},{t:"Para conferir",ord:"conferir",v:x=>x.pd?`<b>${x.pd}</b>`:""}],
    cartao:x=>`<div class="n">${esc(x.c.name)}</div><div class="m">${x.u?`${x.sa?csBadge(x.sa)+" ":""}Última conversa ${csDia(x.u.criado_em)}`:"Ainda sem conversa"}</div>${x.av?`<div class="m">${csAvisoTx(x.av)} · Liga: ${csQuemTx(x.q)}</div>`:""}${x.pd?`<div class="m"><b>${x.pd} ${x.pd>1?"demandas":"demanda"} para conferir</b></div>`:""}`,
    abre:x=>renderCSCliente(x.c.id)});
}

/* ---------- arquivo de texto (.txt, .vtt, .srt, .docx) ---------- */
async function csLerArquivo(f){
  const nome=f.name.toLowerCase();
  if(nome.endsWith(".docx")){
    const zip=await JSZip.loadAsync(f),x=zip.file("word/document.xml");if(!x)throw new Error("Este Word não abriu. Salve como .txt e tente de novo.");
    const d=new DOMParser().parseFromString(await x.async("string"),"application/xml");
    return[...d.getElementsByTagName("w:p")].map(p=>[...p.getElementsByTagName("*")].map(n=>n.nodeName==="w:t"?n.textContent:n.nodeName==="w:br"?"\n":n.nodeName==="w:tab"?" ":"").join("")).join("\n").trim()}
  if(!/\.(txt|vtt|srt|md)$/.test(nome))throw new Error("Use o texto da conversa em .txt, .docx, .vtt ou .srt. Áudio e vídeo não são lidos aqui.");
  const b=await f.arrayBuffer();let t;try{t=new TextDecoder("utf-8",{fatal:true}).decode(b)}catch(e){t=new TextDecoder("windows-1252").decode(b)}
  return t.replace(/^\uFEFF/,"").trim();
}
function csEscolheArquivo(ok){const i=document.createElement("input");i.type="file";i.accept=".txt,.docx,.vtt,.srt,.md";
  i.onchange=async()=>{const f=i.files[0];if(!f)return;try{const t=await csLerArquivo(f);if(!t)throw new Error("O arquivo está vazio.");ok(t,f.name)}catch(e){csErro("Não foi possível abrir o arquivo",e)}};i.click()}

/* ---------- o motor: lê o texto (em um ou dois passos) e traz as sugestões ---------- */
async function csLer(alvo,continuar){   // alvo: {contato:id} ou {reuniao:id}
  const id=alvo.contato||alvo.reuniao;if(CSX.lendo.has(id))return;CSX.lendo.add(id);
  try{let r=continuar?{pronto:false}:await CSDB.ia({acao:"ler",...alvo});if(!r.pronto)r=await CSDB.ia({acao:"juntar",...alvo})}
  finally{CSX.lendo.delete(id);
    try{CSX.sug=await CSDB.sugestoes();
      if(alvo.contato){const n=await CSDB.contato(id);CSX.contatos=CSX.contatos.map(x=>x.id===id?n:x)}else CSX.reunioes=await CSDB.reunioes()}catch(e){console.error(e)}}
}
const csSugDe=(campo,id)=>CSX.sug.filter(s=>s[campo]===id).sort((a,b)=>a.ordem-b.ordem||a.criado_em.localeCompare(b.criado_em));

/* ---------- conferir e criar: a mesma lista para cliente e reunião ---------- */
const csFalta=s=>{const p=csPessoa(s.responsavel);if(!s.titulo.trim())return"Falta escrever o que fazer";
  if(s.responsavel)return!p?.equipe?"Esta pessoa ainda não está em uma equipe":CS_EQ[p.equipe]||p.equipe==="direcao"&&CSX.direcao?"":"Só a direção cria demanda para a direção";
  return s.equipe?"":"Responsável a definir"};
function csSugHTML(campo,id){
  const ls=csSugDe(campo,id),reu=campo==="reuniao_id",ab=ls.filter(s=>s.status==="sugerida"),n=ab.filter(s=>!csFalta(s)&&!CSX.fora.has(s.id)).length;
  const quem=s=>s.responsavel?csNome(s.responsavel):s.equipe?`${CS_EQ[s.equipe]} (sem pessoa)`:"A definir";
  const item=s=>{const criada=s.status==="criada",falta=csFalta(s),cli=S.clients.find(c=>c.id===s.client_id)?.name||(s.cliente_dito?`${s.cliente_dito} (não achei na carteira)`:""),aberto=CSX.abertos.has(s.id)&&!criada;
    const meta=[reu?"":quem(s),reu?cli:"",s.prazo?`até ${brDate(s.prazo)}`:""].filter(Boolean).map(esc).join(" · ");
    return`<div class="cs-sg ${criada?"ok":""}" data-sg="${s.id}"><input type="checkbox" aria-label="Criar: ${esc(s.titulo||"demanda nova")}" ${criada?"checked disabled":falta?"disabled":CSX.fora.has(s.id)?"":"checked"}>
      <div><button class="tt" aria-expanded="${aberto}" ${criada?"disabled":""}>${esc(s.titulo||"Demanda nova")}</button>
        <div class="m">${meta}${criada?`${meta?" · ":""}✓ Criada`:""}${!criada&&falta?`${meta?" · ":""}<span class="al">${falta}${!s.responsavel&&s.pessoa_dita?` (foi dito “${esc(s.pessoa_dita)}”)`:""}</span>`:""}</div>
        ${aberto?`<div class="cs-ed">
          <label class="field w"><span>O que fazer</span><input class="in" data-c="titulo" maxlength="200" value="${esc(s.titulo)}"></label>
          <label class="field w"><span>Detalhes (a pessoa vai ler)</span><textarea class="in" data-c="contexto" rows="2">${esc(s.contexto)}</textarea></label>
          <label class="field"><span>Responsável</span><select class="in" data-c="quem"><option value="">A definir</option>${Object.entries({...CS_EQ,direcao:"Direção"}).map(([k,t])=>`<optgroup label="${t}">${CSX.pessoas.filter(p=>p.equipe===k).map(p=>`<option value="${esc(p.email)}" ${p.email===s.responsavel?"selected":""}>${esc(p.nome)}</option>`).join("")}${CS_EQ[k]?`<option value="eq:${k}" ${!s.responsavel&&s.equipe===k?"selected":""}>${t}, sem pessoa</option>`:""}</optgroup>`).join("")}</select></label>
          ${reu?`<label class="field"><span>Cliente</span><select class="in" data-c="client_id"><option value="">Nenhum</option>${S.clients.slice().sort(csAZ).map(c=>`<option value="${c.id}" ${c.id===s.client_id?"selected":""}>${esc(c.name)}</option>`).join("")}</select></label>`:""}
          <label class="field"><span>Prazo${s.prazo_dito?` (foi dito “${esc(s.prazo_dito)}”)`:""}</span><input class="in" type="date" data-c="prazo" value="${esc(s.prazo||"")}"></label>
          ${s.trecho?`<blockquote class="cs-tre">“${esc(s.trecho)}”${s.trecho_ok?"":`<br><span class="al" style="color:#b86a00">Não achei este trecho igual no texto. Confira na transcrição.</span>`}</blockquote>`:""}
          <div class="w"><button class="btn ghost small" data-tirar>Tirar da lista</button></div></div>`:""}</div></div>`};
  let corpo;
  if(reu){const g={};ls.forEach(s=>{const k=quem(s);(g[k]=g[k]||[]).push(s)});
    corpo=Object.keys(g).sort((a,b)=>(a!=="A definir")-(b!=="A definir")||a.localeCompare(b,"pt-BR")).map(k=>`<h3 class="cs-g">${esc(k)}</h3>${g[k].map(item).join("")}`).join("")}
  else corpo=ls.map(item).join("");
  return`${corpo||`<p class="hint">Nenhuma demanda.</p>`}<div class="cs-bts"><button class="btn ghost small" data-mais>+ Demanda</button>${reu?"":`<button class="btn ghost small" data-ligar>+ Ligar para o cliente</button>`}<span class="spacer"></span>
    ${n?`<button class="btn primary" data-criar>Criar ${n} ${n===1?"demanda":"demandas"}</button>`:""}</div>`;
}
function csSugLiga(box,campo,id,clienteId){
  if(!box)return;
  const pinta=()=>{if(!box.isConnected)return;box.innerHTML=csSugHTML(campo,id);liga()};
  const troca=n=>{CSX.sug=CSX.sug.map(s=>s.id===n.id?n:s)};
  const nova=async(titulo,resp)=>{try{const n=await CSDB.novaSugestao({[campo]:id,titulo,responsavel:resp||null,client_id:clienteId||null,ordem:csSugDe(campo,id).length});CSX.sug.push(n);CSX.abertos.add(n.id);pinta();box.querySelector(`[data-sg="${n.id}"] [data-c]`)?.focus()}catch(e){csErro("Não foi possível acrescentar",e)}};
  function liga(){
    box.querySelectorAll("[data-sg]").forEach(el=>{const sid=el.dataset.sg,s=CSX.sug.find(x=>x.id===sid);
      el.querySelector("input[type=checkbox]").onchange=e=>{e.target.checked?CSX.fora.delete(sid):CSX.fora.add(sid);pinta()};
      el.querySelector(".tt").onclick=()=>{CSX.abertos.has(sid)?CSX.abertos.delete(sid):CSX.abertos.add(sid);pinta()};
      el.querySelectorAll("[data-c]").forEach(i=>i.onchange=async()=>{const c=i.dataset.c,v=i.value.trim();
        const p=c==="quem"?v.startsWith("eq:")?{responsavel:null,equipe:v.slice(3)}:{responsavel:v||null,equipe:null}:{[c]:c==="titulo"||c==="contexto"?v:v||null};
        const antes={...s};Object.assign(s,p);   // vale já na tela; se não salvar, volta
        box._salva=(box._salva||Promise.resolve()).then(()=>CSDB.mudarSugestao(sid,p)).then(n=>{troca(n)}).catch(e=>{troca(antes);csErro("Não foi possível salvar",e);pinta()});
        if(c!=="titulo"&&c!=="contexto")pinta();else{el.querySelector(".tt").textContent=s.titulo||"Demanda nova"}});
      const t=el.querySelector("[data-tirar]");if(t)t.onclick=async()=>{try{await CSDB.mudarSugestao(sid,{status:"descartada"});CSX.sug=CSX.sug.filter(x=>x.id!==sid);pinta()}catch(e){csErro("Não foi possível tirar",e)}}});
    box.querySelector("[data-mais]").onclick=()=>nova("");
    const lg=box.querySelector("[data-ligar]");if(lg)lg.onclick=()=>nova(`Ligar para ${S.clients.find(c=>c.id===clienteId)?.name||"o cliente"}`,csPessoa(CSX.eu)?.equipe?CSX.eu:null);
    const cr=box.querySelector("[data-criar]");if(cr)cr.onclick=async()=>{cr.disabled=true;cr.textContent="Criando…";
      try{await box._salva;const ids=csSugDe(campo,id).filter(s=>s.status==="sugerida"&&!csFalta(s)&&!CSX.fora.has(s.id)).map(s=>s.id);
        const r=await CSDB.criar(ids);CSX.sug=await CSDB.sugestoes();if(typeof DM!=="undefined")DM.em=0;
        toast(`${r.criadas} ${r.criadas===1?"demanda criada":"demandas criadas"}.${r.fora?.length?` ${r.fora.length} não: ${r.fora[0].motivo}.`:""}`,6000);$("#crDe")?.parentElement.remove();pinta()}
      catch(e){csErro("Não foi possível criar",e);pinta()}}}
  pinta();
}

/* ---------- um cliente: um espaço para registrar e o histórico ---------- */
function csForm(cid){if(!CSX.forms[cid]){let f={obs:"",transcricao:""};try{const r=JSON.parse(localStorage.getItem("cs-rascunho:"+cid)||"null");if(r&&!r.editId)f={obs:r.obs||"",transcricao:r.transcricao||""}}catch(e){}CSX.forms[cid]={...f,audio:null,audioSeg:0}}return CSX.forms[cid]}
function csGuardaRascunho(cid){const f=CSX.forms[cid];if(!f)return;try{localStorage.setItem("cs-rascunho:"+cid,JSON.stringify({obs:f.obs,transcricao:f.transcricao}))}catch(e){}}
function csLimpaRascunho(cid){delete CSX.forms[cid];try{localStorage.removeItem("cs-rascunho:"+cid)}catch(e){}}

async function renderCSCliente(cid){
  flushTimers();S.view="cs";CSX.cid=cid;CSX.rid=null;renderTop();$("#layer").innerHTML="";csEstilo();
  const m=$("#main");
  if(!CSX.ok){m.innerHTML=`<div class="loading">Carregando…</div>`;try{await csCarregar()}catch(e){console.error(e);m.innerHTML=`<div class="empty"><strong>Não foi possível carregar o CS</strong>${esc(e.message||"")}</div>`;return}if(CSX.cid!==cid||S.view!=="cs")return}
  const c=S.clients.find(x=>x.id===cid);if(!c){renderCS();return}
  const f=csForm(cid),k=CSX.clientes[cid]||{},sa=csSaudeAtual(cid),hist=csDoCliente(cid),tel=csTel(k.contato_tel),gravando=REC.ativo&&REC.cid===cid,av=csAviso(c),qm=csQuem(c),fb=f.tipo==="feedback";
  m.innerHTML=`<button class="back" id="back">‹ CS</button>
    <div class="ehead"><div class="grow"><h1>${esc(c.name)}</h1><p class="sub">${sa?`${csBadge(sa.saude)} em ${csDia(sa.criado_em)}`:"Ainda sem avaliação"}</p></div></div>
    ${av?`<div class="cs-ligue${av.vermelho?" v":""}"><b>${av.dias} ${av.dias===1?"dia":"dias"} sem contato</b>
      <label><span>Quem liga</span><select class="in" id="csQm">${qm.q?"":`<option value="">Escolha…</option>`}${csOpts(CS_QUEM,qm.q)}</select></label>
      ${qm.q&&!qm.ok?`<button class="btn small" id="csQmOk">Confirmar</button>`:""}<button class="btn ghost small" id="csDem" hidden>Criar demanda</button></div>`:""}
    <section class="sec" id="csLig"><div class="sechead"><h2>Registrar conversa</h2>${csAjuda("Escreva o que aconteceu, grave a ligação no viva-voz ou suba o texto dela. Avise o cliente quando for gravar. A IA resume e sugere as demandas; nada é criado sem você conferir.")}</div>
      ${c.traffic?`<div class="cs-chips" role="group" aria-label="Tipo de conversa" style="margin-top:0"><button class="cs-chip" data-tc="conversa" aria-pressed="${!fb}">Conversa</button><button class="cs-chip" data-tc="feedback" aria-pressed="${fb}">Feedback de tráfego</button></div>`:""}
      <textarea class="in" id="csObs" rows="4" placeholder="${fb?"Como ele vê as campanhas? Os contatos que chegam são bons? Vendeu? O que ficou combinado?":"O que o cliente falou?"}">${esc(f.obs)}</textarea>
      ${f.transcricao||gravando?`<label class="field wide" style="margin-top:8px"><span>Ligação${gravando?" (escrevendo enquanto vocês falam…)":""}</span><textarea class="in" id="csTrans" rows="5">${esc(f.transcricao)}</textarea></label>`:""}
      ${f.audio?`<div style="margin-top:8px"><audio controls src="${URL.createObjectURL(f.audio)}" style="height:34px"></audio> <span class="hint">${csFmtSeg(f.audioSeg)} gravados</span></div>`:""}
      <div class="cs-bts">${gravando?`<button class="btn danger small" id="csParar">■ Parar</button><span><span class="cs-dot"></span><b id="csTempo">${csFmtSeg(REC.seg())}</b></span>`
        :`<button class="btn ghost small" id="csGravar">● Gravar ligação</button><button class="btn ghost small" id="csArq">Subir texto</button>${f.transcricao||f.audio?"":`<button class="btn ghost small" id="csNao">Não atendeu</button>`}`}<span class="spacer"></span><button class="btn primary" id="csSalvar">Salvar e resumir</button></div>
      ${gravando?"":`<label style="display:inline-flex;gap:6px;align-items:center;font-size:13px;margin-top:10px"><input type="checkbox" id="csSistema" ${CSX.sistema?"checked":""}> Ao gravar, incluir o som do computador</label>`}</section>
    <section class="sec" id="csHist"><div class="sechead"><h2>Histórico</h2></div>${hist.map(csHistHTML).join("")||`<p class="hint" data-vazio>Nenhuma conversa registrada ainda.</p>`}</section>
    <details class="sec"><summary><b>Contato do cliente</b>${k.contato_nome?` · ${esc(k.contato_nome)}`:""}</summary><div class="grid2" style="margin-top:12px">
        <label class="field"><span>Com quem falar</span><input class="in" id="csNome" value="${esc(k.contato_nome||"")}"></label>
        <label class="field"><span>WhatsApp</span><input class="in" id="csTelIn" inputmode="numeric" value="${esc(k.contato_tel||"")}" placeholder="(43) 99999-9999"></label></div>
      ${tel?`<a class="btn ghost small" style="margin-top:8px;display:inline-flex" href="https://wa.me/${tel}" target="_blank" rel="noopener">Abrir conversa no WhatsApp</a>`:""}</details>`;
  const ler=()=>{const o=$("#csObs",m),t=$("#csTrans",m);if(o)f.obs=o.value;if(t)f.transcricao=t.value;csGuardaRascunho(cid)};
  const pinta=()=>{if(S.view!=="cs"||CSX.cid!==cid)return;const y=window.scrollY;renderCSCliente(cid);window.scrollTo(0,y)};
  $("#back").onclick=()=>{ler();window.scrollTo(0,0);renderCS()};
  $("#csLig",m).addEventListener("input",e=>{if(e.target.matches("textarea"))ler()});
  const salvaContato=()=>saveSoon("cs:"+cid,async()=>{const n=$("#csNome"),t=$("#csTelIn");if(!n)return;CSX.clientes[cid]=await CSDB.salvarCliente({client_id:cid,contato_nome:n.value.trim(),contato_tel:t.value.trim()})});
  $("#csNome").oninput=salvaContato;$("#csTelIn").oninput=e=>{const v=mask("phone",e.target.value);if(v!==e.target.value)e.target.value=v;salvaContato()};
  const gv=$("#csGravar",m);if(gv)gv.onclick=async()=>{ler();CSX.sistema=$("#csSistema",m).checked;
    try{await REC.iniciar(cid,CSX.sistema,fin=>{const fx=csForm(cid);fx.transcricao=(fx.transcricao?fx.transcricao.trimEnd()+" ":"")+fin.trim();csGuardaRascunho(cid);
      const ta=$("#csTrans");if(ta&&CSX.cid===cid&&S.view==="cs"){ta.value=fx.transcricao;ta.scrollTop=ta.scrollHeight}},seg=>{const t=$("#csTempo");if(t)t.textContent=csFmtSeg(seg)});pinta()}
    catch(e){csErro("Não foi possível gravar",e)}};
  const pr=$("#csParar",m);if(pr)pr.onclick=async()=>{ler();const{blob,seg}=await REC.parar();if(blob&&blob.size){f.audio=blob;f.audioSeg=seg}pinta()};
  const ar=$("#csArq",m);if(ar)ar.onclick=()=>csEscolheArquivo(t=>{ler();f.transcricao=(f.transcricao?f.transcricao.trimEnd()+"\n\n":"")+t;csGuardaRascunho(cid);pinta()});
  $("#csSalvar",m).onclick=async e=>{const b=e.currentTarget;ler();
    if(gravando){const{blob,seg}=await REC.parar();if(blob&&blob.size){f.audio=blob;f.audioSeg=seg}ler()}
    if(!f.obs.trim()&&!f.transcricao.trim()&&!f.audio){toast("Escreva, grave ou suba a conversa primeiro.");return}
    b.disabled=true;b.textContent="Salvando…";let n;
    try{const audio_path=f.audio?await CSDB.subirAudio(`${cid}/${Date.now()}.webm`,f.audio):"";
      n=await CSDB.salvarContato({client_id:cid,autor:CSX.eu,resultado:f.tipo==="feedback"&&c.traffic?"feedback":"conversa",obs:f.obs.trim(),transcricao:f.transcricao.trim(),audio_path})}
    catch(x){csErro("Não foi possível salvar",x);b.disabled=false;b.textContent="Salvar e resumir";return}
    CSX.contatos.unshift(n);csLimpaRascunho(cid);
    if(!n.obs&&!n.transcricao){toast("Gravação salva. Sem texto, a IA não tem o que resumir: escreva um resumo em Editar.",7000);pinta();return}
    csResumir(n.id,cid)};
  m.querySelectorAll("[data-tc]").forEach(b=>b.onclick=()=>{ler();f.tipo=b.dataset.tc;pinta()});
  const na=$("#csNao",m);if(na)na.onclick=async()=>{ler();if(f.transcricao.trim())return;na.disabled=true;
    try{CSX.contatos.unshift(await CSDB.salvarContato({client_id:cid,autor:CSX.eu,resultado:"nao_atendeu",obs:f.obs.trim()}));csLimpaRascunho(cid);toast("Anotado: não atendeu.");pinta()}catch(x){csErro("Não foi possível salvar",x);na.disabled=false}};
  if(av){const qs=$("#csQm",m),poe=async v=>{if(!v)return;try{CSX.clientes[cid]=await CSDB.salvarCliente({client_id:cid,quem_liga:v,quem_liga_em:new Date().toISOString(),quem_liga_por:CSX.eu});ler();pinta()}catch(x){csErro("Não foi possível salvar",x)}};
    qs.onchange=()=>poe(qs.value);const qo=$("#csQmOk",m);if(qo)qo.onclick=()=>poe(qs.value);csDemandaLiga(m.querySelector("#csDem"),c,qs)}
  hist.forEach(x=>csHistLiga(m,x,cid,pinta));
  csOnboarding(m.querySelector("#csHist"),cid,hist);
}
// "Criar demanda" abre a janela de Demandas já preenchida; quem grava é ela. Só aparece para quem tem equipe em Demandas
async function csDemandaLiga(b,c,qs){
  if(typeof dmJanela!=="function"||!store.sb)return;
  try{await dmPessoas()}catch(e){console.error(e);return}
  const eq=dmDono()?"tudo":DM.eu&&dmGrupo(DM.eu.equipe);if(!eq||!dmGente(eq).length||!b.isConnected)return;
  b.hidden=false;b.onclick=async()=>{await dmJanela(null,{equipe:eq,cliente:c.id,depois(){}});const t=$("#djT"),s=$("#djC");if(!t)return;
    if(s&&s.value!==c.id){s.add(new Option(c.name,c.id));s.value=c.id}   // aviso prévio não vem na lista de lá
    t.value=`Ligar para ${c.name}`;t.focus()};
}
// a reunião de onboarding mora na ficha do cliente: aqui só aparece, na ordem da data, e não conta como contato
async function csOnboarding(box,cid,hist){
  let o;try{o=await CSDB.onboarding(cid)}catch(e){console.error(e);o={erro:true}}
  if(!o||!box.isConnected)return;
  const h=o.erro?`<p class="hint">Não foi possível carregar a reunião de onboarding.</p>`
    :`<div class="cs-hist" data-onb><div class="cs-hh"><div>${o.reuniao_em?`<b>${csDia(o.reuniao_em)}</b> · `:""}Reunião de onboarding<div class="hint">${esc(o.participantes?.length?`Com ${o.participantes.join(", ")}`:"")}</div></div></div>${o.obs?`<p class="cs-resumo">${esc(o.obs)}</p>`:""}</div>`;
  box.querySelector("[data-vazio]")?.remove();
  const antes=o.reuniao_em&&hist.find(x=>new Date(x.criado_em)<new Date(o.reuniao_em)),ref=antes&&box.querySelector(`[data-h="${antes.id}"]`);
  if(ref)ref.insertAdjacentHTML("beforebegin",h);else box.insertAdjacentHTML("beforeend",h);
}
async function csResumir(id,cid){
  const p=csLer({contato:id});const pinta=()=>{if(S.view==="cs"&&CSX.cid===cid){const y=window.scrollY;renderCSCliente(cid);window.scrollTo(0,y)}};pinta();
  try{await p}catch(e){csErro("A conversa está salva, mas a IA não resumiu",e)}pinta();
}
function csHistHTML(x){
  const antiga=!["conversa","feedback","onboarding"].includes(x.resultado),resp=CS_PERGUNTAS.filter(q=>x.respostas?.[q[0]]?.nota||x.respostas?.[q[0]]?.texto),l=x.leitura||{},lendo=CSX.lendo.has(x.id),part=x.respostas?.participantes;
  const br=s=>esc(s).replace(/\n/g,"<br>"),tem=x.obs||x.transcricao;
  return`<div class="cs-hist" data-h="${x.id}"><div class="cs-hh"><div><b>${csDia(x.criado_em)}</b> · ${esc(CS_TIPO[x.resultado]||x.resultado)} ${csBadge(x.saude)}
      <div class="hint">${esc([part?.length?`Com ${part.join(", ")}`:"",x.autor?csNome(x.autor.toLowerCase()):""].filter(Boolean).join(" · "))}</div></div>
      <div class="rowbtns">${x.resumo?`<button class="btn ghost small" data-copiar>Copiar</button>`:""}<button class="btn ghost small" data-editar>Editar</button></div></div>
    ${lendo?`<p class="hint">Lendo a conversa…</p>`:x.resumo?`<p class="cs-resumo">${esc(x.resumo)}</p>`:x.obs?`<p class="cs-resumo">${esc(x.obs)}</p>`:""}
    ${!antiga&&!lendo&&l.status==="lida"?`<div class="cs-bts"><button class="btn primary small" data-continuar>Terminar a leitura</button></div>`:!antiga&&!lendo&&!x.resumo&&tem?`<div class="cs-bts"><button class="btn ghost small" data-resumir>Resumir e sugerir demandas</button></div>`:""}
    ${l.avisos?.length?`<div class="cs-aviso">${l.avisos.map(a=>`<p>${esc(a)}</p>`).join("")}</div>`:""}
    ${l.saude&&!x.saude?`<h3 class="cs-g">Como o cliente está?</h3><div class="cs-chips">${CS_ORDEM_SAUDE.slice().reverse().map(s=>`<button class="cs-chip" data-saude="${s}">${CS_SAUDE[s].e} ${CS_SAUDE[s].t}${s===l.saude?" (sugestão)":""}</button>`).join("")}</div>`:""}
    ${antiga||lendo?"":l.status==="pronta"||csSugDe("contato_id",x.id).length?`<h3 class="cs-g">Demandas</h3><div data-sugs></div>`:""}
    ${resp.length||x.nps!=null||x.pendencias||x.obs&&x.resumo||x.transcricao||x.audio_path||x.retorno_em?`<details><summary class="hint">Ver tudo</summary><div style="margin-top:8px;font-size:14px;line-height:1.5">
      ${x.nps!=null?`<p><b>NPS:</b> ${x.nps}</p>`:""}${resp.map(q=>{const r=x.respostas[q[0]];return`<p><b>${q[1]}:</b> ${CS_NOTAS[r.nota]||""} ${esc(r.texto||"")}</p>`}).join("")}
      ${x.pendencias?`<p><b>Pendências:</b><br>${br(x.pendencias)}</p>`:""}${x.retorno_em?`<p><b>Retorno combinado:</b> ${csQuando(x.retorno_em)}</p>`:""}
      ${x.obs&&x.resumo?`<p><b>Anotação:</b><br>${br(x.obs)}</p>`:""}
      ${x.transcricao?`<p><b>Transcrição</b></p><div class="cs-trans">${esc(x.transcricao)}</div>`:""}
      ${x.audio_path?`<div class="rowbtns" style="margin-top:8px"><button class="btn ghost small" data-ouvir>▶ Ouvir gravação</button></div><div data-player></div>`:""}</div></details>`:""}</div>`;
}
function csHistLiga(m,x,cid,pinta){
  const el=m.querySelector(`[data-h="${x.id}"]`),on=(s,f)=>{const b=el.querySelector(s);if(b)b.onclick=f};
  const grava=async p=>{const n=await CSDB.salvarContato({id:x.id,...p});CSX.contatos=n.arquivado_em?CSX.contatos.filter(h=>h.id!==x.id):CSX.contatos.map(h=>h.id===x.id?n:h);pinta()};
  csSugLiga(el.querySelector("[data-sugs]"),"contato_id",x.id,cid);
  on("[data-resumir]",()=>csResumir(x.id,cid));
  on("[data-continuar]",async()=>{const p=csLer({contato:x.id},true);pinta();try{await p}catch(e){csErro("A leitura não terminou",e)}pinta()});
  on("[data-copiar]",()=>csCopiar(`*${S.clients.find(c=>c.id===cid)?.name||""} · ${csDia(x.criado_em)}*\n\n${x.resumo}`));
  el.querySelectorAll("[data-saude]").forEach(b=>b.onclick=()=>grava({saude:b.dataset.saude}).catch(e=>csErro("Não foi possível salvar",e)));
  on("[data-ouvir]",async()=>{try{el.querySelector("[data-player]").innerHTML=`<audio controls autoplay src="${esc(await CSDB.linkAudio(x.audio_path))}" style="width:100%;margin-top:8px"></audio>`}catch(e){csErro("Não foi possível abrir a gravação",e)}});
  on("[data-editar]",()=>{const w=modal(`<h2>Editar conversa</h2>
      <label class="field wide"><span>Resumo</span><textarea class="in" id="ceR" rows="4">${esc(x.resumo||"")}</textarea></label>
      <label class="field wide" style="margin-top:8px"><span>Anotação</span><textarea class="in" id="ceO" rows="4">${esc(x.obs||"")}</textarea></label>
      <label class="field wide" style="margin-top:8px"><span>Como o cliente está</span><select class="in" id="ceS"><option value="">Sem avaliação</option>${CS_ORDEM_SAUDE.slice().reverse().map(s=>`<option value="${s}" ${x.saude===s?"selected":""}>${CS_SAUDE[s].e} ${CS_SAUDE[s].t}</option>`).join("")}</select></label>
      <div class="foot"><button class="btn ghost" id="ceA">Arquivar</button><button class="btn ghost" id="ceC">Cancelar</button><button class="btn primary" id="ceOk">Salvar</button></div>`),q=s=>w.querySelector(s);
    const faz=async p=>{try{await grava(p);w.remove()}catch(e){csErro("Não foi possível salvar",e)}};
    q("#ceC").onclick=()=>w.remove();q("#ceOk").onclick=()=>faz({resumo:q("#ceR").value.trim(),obs:q("#ceO").value.trim(),saude:q("#ceS").value});
    q("#ceA").onclick=()=>{if(confirm("Arquivar esta conversa? Ela sai do histórico, mas continua guardada no banco."))faz({arquivado_em:new Date().toISOString()})}});
}
async function csCopiar(t){try{await navigator.clipboard.writeText(t);toast("Copiado. É só colar no WhatsApp.")}catch(e){const w=modal(`<h2>Copie o texto</h2><textarea class="in" rows="12">${esc(t)}</textarea>`);w.querySelector("textarea").select()}}

/* ---------- reuniões internas (só a direção) ---------- */
function csListaReunioes(){
  const linha=r=>{const s=csSugDe("reuniao_id",r.id),pd=s.filter(x=>x.status==="sugerida").length;return{r,pd,f:s.length-pd,falta:!CSX.lendo.has(r.id)&&r.leitura?.status!=="pronta"}};
  const sit=x=>CSX.lendo.has(x.r.id)?"Lendo…":x.falta?"<b>Falta ler</b>":[x.pd?`<b>${x.pd} para conferir</b>`:"",x.f?`${x.f} ${x.f>1?"criadas":"criada"}`:""].filter(Boolean).join(" · ")||"Sem demandas";
  const ordem={data:csPor(x=>x.r.data+x.r.criado_em,true),"data-":csPor(x=>x.r.data+x.r.criado_em),nome:(a,b)=>a.r.titulo.localeCompare(b.r.titulo,"pt-BR"),"nome-":(a,b)=>b.r.titulo.localeCompare(a.r.titulo,"pt-BR"),conferir:csPor(x=>x.pd,true)};
  const tipos=CS_REUF;if(!CSX.dono&&["equipe","individual"].includes(CSX.reuF))CSX.reuF="";
  csTabela({chave:"cs-reu",ordens:CS_ORDR,busca:"Buscar reunião",nome:["reunião","reuniões"],
    filtros:[{id:"csReuF",rotulo:"Mostrar",valor:()=>CSX.reuF,muda:v=>CSX.reuF=v,opcoes:csOpts(CSX.dono?tipos:{"":tipos[""],conferir:tipos.conferir,ler:tipos.ler},CSX.reuF)}],
    linhas(o){const q=norm(CSX.q),f=CSX.reuF;return CSX.reunioes.filter(r=>!q||norm(`${r.titulo} ${r.com_quem||""}`).includes(q)).map(linha).filter(x=>!f||(f==="conferir"?x.pd:f==="ler"?x.falta:(x.r.tipo||"equipe")===f)).sort(ordem[o])},
    colunas:[{t:"Reunião",ord:"nome",v:x=>esc(x.r.titulo)},{t:"Data",ord:"data",v:x=>brDate(x.r.data)},...(CSX.dono?[{t:"Tipo",v:x=>x.r.tipo==="individual"?`🔒 Individual${x.r.com_quem?` · ${esc(x.r.com_quem)}`:""}`:"Equipe"}]:[]),{t:"Demandas",ord:"conferir",v:sit}],
    cartao:x=>`<div class="n">${esc(x.r.titulo)}</div><div class="m">${brDate(x.r.data)}${x.r.tipo==="individual"?" · 🔒 Individual":""}</div><div class="m">${sit(x)}</div>`,
    abre:x=>renderCSReuniao(x.r.id)});
}
const csAteOk=v=>/^$|^\d{1,2}:[0-5]\d(:[0-5]\d)?$/.test(v);
function csCampoAte(v){return`<label class="field"><span>Ler só até (opcional) ${csAjuda("Horário da gravação em que começa a conversa reservada, como 02:37:15. A IA não lê nada depois dele, nem o resumo automático do Google.")}</span><input class="in" id="crA" value="${esc(v||"")}" placeholder="02:37:15" inputmode="numeric"></label>`}
function csReuniaoNova(){
  const n=new Date(),r=CSX.nova=CSX.nova||{titulo:"",data:`${n.getFullYear()}-${pad(n.getMonth()+1)}-${pad(n.getDate())}`,texto:"",ate:"",tipo:"equipe",quem:""};
  S.view="cs";CSX.rid="nova";CSX.cid="-";window.scrollTo(0,0);const m=$("#main");
  m.innerHTML=`<button class="back" id="back">‹ Reuniões internas</button><div class="ehead"><div class="grow"><h1>Nova reunião</h1></div></div>
    <section class="sec">${CSX.dono?`<div class="cs-chips" role="group" aria-label="Tipo de reunião">${[["equipe","Equipe"],["individual","🔒 Individual"]].map(([k,t])=>`<button class="cs-chip" data-tipo="${k}" aria-pressed="${r.tipo===k}">${t}</button>`).join("")}${csAjuda("Equipe: você e o Gabriel veem. Individual: só você vê a transcrição, o resumo e as sugestões.")}</div>`:""}
      ${r.tipo==="individual"?`<label class="field wide" style="margin:10px 0"><span>Com quem foi</span><input class="in" id="crQ" list="crQs" value="${esc(r.quem)}"><datalist id="crQs">${CSX.pessoas.map(p=>`<option value="${esc(p.nome)}">`).join("")}</datalist></label>`:""}
      <div class="grid2"><label class="field"><span>Título</span><input class="in" id="crT" value="${esc(r.titulo)}" placeholder="${r.tipo==="individual"?"Conversa individual":"Reunião geral"}"></label><label class="field"><span>Data</span><input class="in" type="date" id="crD" value="${esc(r.data)}"></label></div>
      <label class="field wide" style="margin-top:10px"><span>Transcrição</span><textarea class="in" id="crX" rows="10" placeholder="Cole o texto aqui"></textarea></label>
      <div class="cs-bts"><button class="btn ghost small" id="crF">Subir arquivo</button><span class="hint" id="crN"></span></div>
      <div class="grid2" style="margin-top:10px">${csCampoAte(r.ate)}</div>
      <div class="cs-bts"><span class="spacer"></span><button class="btn primary" id="crOk">Salvar e ler</button></div></section>`;
  const x=$("#crX"),conta=()=>{$("#crN").textContent=x.value?`${csNum(x.value.length)} caracteres`:""};x.value=r.texto;conta();
  const ler=()=>{r.titulo=$("#crT").value.trim();r.data=$("#crD").value;r.texto=x.value;r.ate=$("#crA").value.trim();if($("#crQ"))r.quem=$("#crQ").value.trim()};
  m.querySelectorAll("[data-tipo]").forEach(b=>b.onclick=()=>{ler();r.tipo=b.dataset.tipo;csReuniaoNova()});
  x.oninput=conta;$("#back").onclick=()=>{ler();renderCS()};
  $("#crF").onclick=()=>csEscolheArquivo(t=>{if(!x.isConnected)return;x.value=t;conta()});
  $("#crOk").onclick=async e=>{const b=e.currentTarget;ler();
    if(!r.titulo||!r.data||!r.texto.trim()){toast("Preencha título, data e transcrição.");return}
    if(r.tipo==="individual"&&!r.quem){toast("Escreva com quem foi a reunião.");return}
    if(r.tipo!=="individual")r.quem="";
    if(!csAteOk(r.ate)){toast("Escreva o horário assim: 02:37:15.");return}
    const j=CSX.reunioes.find(o=>o.data===r.data&&o.tipo===r.tipo);if(j&&!confirm(`Já existe "${j.titulo}" neste dia. Esta é outra reunião?`))return;
    b.disabled=true;b.textContent="Salvando…";
    try{const s=await CSDB.salvarReuniao(r);CSX.reunioes=await CSDB.reunioes();CSX.nova=null;
      if(s.repetida&&!s.id){toast("Este texto não pôde ser guardado. Confira se é a transcrição certa.",7000);renderCS();return}
      if(s.repetida){toast(`Esta reunião já estava aqui${s.tipo!==r.tipo?`, como ${s.tipo==="individual"?"Individual":"Equipe"}`:""}. Abri a que existe; nada foi repetido.`,7000);renderCSReuniao(s.id)}else csLerReuniao(s.id)}
    catch(x2){csErro("Não foi possível salvar",x2);b.disabled=false;b.textContent="Salvar e ler"}};
}
async function csLerReuniao(id,continuar){
  const p=csLer({reuniao:id},continuar);renderCSReuniao(id);
  try{await p}catch(e){csErro("A reunião está salva, mas a leitura não terminou",e)}
  if(S.view==="cs"&&CSX.rid===id)renderCSReuniao(id);
}
function csTextoWhats(r){return[`*${r.titulo} · ${brDate(r.data)}*`,r.resumo,r.decisoes?.length?`*Combinados:*\n${r.decisoes.map(d=>"• "+d).join("\n")}`:""].filter(Boolean).join("\n\n")}
function renderCSReuniao(id){
  flushTimers();S.view="cs";CSX.rid=id;CSX.cid="-";csEstilo();   // cid preenchido: as abas de cima somem, como dentro de um cliente
 
  const r=CSX.reunioes.find(x=>x.id===id),m=$("#main");if(!r){renderCS();return}
  const l=r.leitura||{},lendo=CSX.lendo.has(id),pronta=l.status==="pronta",ind=r.tipo==="individual",criou=csSugDe("reuniao_id",id).some(s=>s.status==="criada");
  m.innerHTML=`<button class="back" id="back">‹ Reuniões internas</button>
    <div class="ehead"><div class="grow"><h1>${esc(r.titulo)}</h1><p class="sub">${brDate(r.data)}${ind?` · 🔒 Individual${r.com_quem?` com ${esc(r.com_quem)}`:""} · só você vê`:""}${pronta?` · lida${l.ate?` até ${esc(l.ate)}`:" inteira"}, ${csNum(l.lidos)} caracteres`:""}</p></div></div>
    ${lendo?`<section class="sec"><p><span class="cs-dot"></span><b>Lendo a reunião…</b></p><p class="hint">Uma reunião longa leva alguns minutos. Deixe esta página aberta.</p></section>`
      :pronta?`${l.fora?`<div class="cs-aviso"><p>Ficaram de fora ${csNum(l.fora)} caracteres, por causa do limite em ${esc(r.ler_ate)}.</p></div>`:""}
      ${r.avisos?.length?`<div class="cs-aviso"><p><b>Confira:</b></p>${r.avisos.map(a=>`<p>${esc(a)}</p>`).join("")}</div>`:""}
      <section class="sec"><div class="sechead"><h2>Demandas por pessoa</h2>${csAjuda("Clique numa demanda para corrigir e ver o trecho de onde saiu. Só as marcadas são criadas."+(ind?" O trecho e esta reunião não vão junto.":""))}</div>${ind?`<div class="cs-aviso"><p>Confira o título e os detalhes antes de criar: quem recebe a tarefa e quem coordena a equipe vão ler.</p></div>`:""}<div id="crS"></div></section>
      <section class="sec"><div class="sechead"><h2>Resumo</h2><div class="right"><button class="btn ghost small" id="crW">${ind?"Copiar":"Copiar para o WhatsApp"}</button></div></div>
        <textarea class="in" id="crR" rows="5" aria-label="Resumo">${esc(r.resumo)}</textarea>
        <label class="field wide" style="margin-top:10px"><span>Combinados (um por linha)</span><textarea class="in" id="crC" rows="${Math.min(14,Math.max(3,(r.decisoes||[]).length+1))}">${esc((r.decisoes||[]).join("\n"))}</textarea></label></section>`
      :`<section class="sec"><p>${l.status==="lida"?"A leitura parou no meio.":"Esta reunião ainda não foi lida."}</p><div class="cs-bts"><button class="btn primary" id="crL">${l.status==="lida"?"Terminar a leitura":"Ler agora"}</button></div></section>`}
    <details class="sec" id="crDt"><summary><b>Transcrição</b></summary><div id="crTx" class="cs-trans" style="margin-top:10px"></div>
      ${criou||lendo?"":`<div class="grid2" style="margin-top:12px">${csCampoAte(r.ler_ate)}</div><div class="cs-bts"><button class="btn ghost small" id="crDe">Ler de novo</button></div>`}
      ${CSX.dono&&!ind&&!lendo&&(r.criado_por||CSX.eu)===CSX.eu?`<div class="cs-bts"><button class="btn ghost small" id="crInd">🔒 Tornar individual</button></div>`:""}</details>`;
  $("#back").onclick=()=>{window.scrollTo(0,0);renderCS()};
  csSugLiga($("#crS"),"reuniao_id",id);
  const lg=$("#crL");if(lg)lg.onclick=()=>csLerReuniao(id,l.status==="lida");
  const muda=async p=>{try{const n=await CSDB.mudarReuniao(id,p);CSX.reunioes=CSX.reunioes.map(x=>x.id===id?n:x)}catch(e){csErro("Não foi possível salvar",e)}};
  const tela=()=>({resumo:$("#crR").value.trim(),decisoes:$("#crC").value.split("\n").map(t=>t.replace(/^\s*[-•*]\s*/,"").trim()).filter(Boolean)});
  if(pronta&&!lendo){$("#crR").onchange=$("#crC").onchange=()=>muda(tela());$("#crW").onclick=()=>csCopiar(csTextoWhats({...r,...tela()}))}
  $("#crDt").ontoggle=async e=>{const t=$("#crTx");if(!e.target.open||t.dataset.ok)return;t.textContent="Abrindo…";try{const x=await CSDB.textoReuniao(id);t.textContent=x;t.dataset.ok=1}catch(x){t.textContent="Não foi possível abrir."}};
  const vi=$("#crInd");if(vi)vi.onclick=async()=>{if(!confirm("Tornar individual? Só você vai ver esta reunião. Não dá para voltar atrás. As demandas já criadas continuam como estão."))return;await muda({tipo:"individual"});renderCSReuniao(id)};
  const de=$("#crDe");if(de)de.onclick=async()=>{const a=$("#crA").value.trim();if(!csAteOk(a)){toast("Escreva o horário assim: 02:37:15.");return}
    if(pronta&&!confirm("Ler de novo troca o resumo e as sugestões desta reunião. Continuar?"))return;await muda({ler_ate:a});csLerReuniao(id)};
}

/* ---------- gravação: microfone (+ som do computador) e transcrição ao vivo ---------- */
const REC={ativo:false,cid:null,mr:null,chunks:[],streams:[],ac:null,sr:null,t0:0,timer:null,
  seg(){return this.ativo?(Date.now()-this.t0)/1000:0},
  async iniciar(cid,comSistema,onTexto,onTick){
    if(this.ativo)throw new Error("Já tem uma gravação em andamento.");
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error("Este navegador não grava áudio. Use o Chrome.");
    const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
    let stream=mic;this.streams=[mic];
    if(comSistema){
      try{const tela=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});this.streams.push(tela);tela.getVideoTracks().forEach(t=>t.stop());
        if(tela.getAudioTracks().length){const ac=new AudioContext(),dest=ac.createMediaStreamDestination();
          ac.createMediaStreamSource(mic).connect(dest);ac.createMediaStreamSource(new MediaStream(tela.getAudioTracks())).connect(dest);this.ac=ac;stream=dest.stream}
        else toast("O som do computador não veio (marque \"Compartilhar áudio do sistema\"). Gravando só o microfone.",8000)}
      catch(e){toast("Sem o som do computador; gravando só o microfone.",6000)}
    }
    const tipo=["audio/webm;codecs=opus","audio/webm","audio/mp4"].find(t=>MediaRecorder.isTypeSupported(t))||"";
    this.mr=new MediaRecorder(stream,tipo?{mimeType:tipo,audioBitsPerSecond:32000}:{});this.chunks=[];
    this.mr.ondataavailable=e=>{if(e.data.size)this.chunks.push(e.data)};this.mr.start(1000);
    this.ativo=true;this.cid=cid;this.t0=Date.now();this.timer=setInterval(()=>onTick(this.seg()),1000);
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(SR){const sr=new SR();sr.lang="pt-BR";sr.continuous=true;sr.interimResults=false;
      sr.onresult=e=>{let t="";for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)t+=e.results[i][0].transcript+" ";if(t.trim())onTexto(t)};
      sr.onend=()=>{if(this.ativo&&this.sr===sr)try{sr.start()}catch(e){}};
      sr.onerror=e=>{if(e.error==="not-allowed")toast("A transcrição não foi liberada; o áudio continua sendo gravado.",6000)};
      try{sr.start();this.sr=sr}catch(e){}}
    else toast("Este navegador não transcreve (use o Chrome). O áudio está sendo gravado.",6000);
    window.addEventListener("beforeunload",REC.avisa);
  },
  avisa(e){if(REC.ativo){e.preventDefault();e.returnValue=""}},
  parar(){return new Promise(res=>{
    if(!this.ativo)return res({blob:null,seg:0});
    const seg=this.seg();this.ativo=false;clearInterval(this.timer);window.removeEventListener("beforeunload",REC.avisa);
    const sr=this.sr;this.sr=null;try{sr&&sr.stop()}catch(e){}
    this.mr.onstop=()=>{const blob=new Blob(this.chunks,{type:this.mr.mimeType||"audio/webm"});
      this.streams.forEach(s=>s.getTracks().forEach(t=>t.stop()));this.streams=[];try{this.ac&&this.ac.close()}catch(e){}this.ac=null;this.cid=null;res({blob,seg})};
    try{this.mr.stop()}catch(e){res({blob:null,seg})}
  })}
};

/* ---------- resumo do CS na ficha do cliente (aba Clientes) ---------- */
async function fichaCS(c){
  const box=$("#csBox");if(!box)return;
  if(!CSX.ok)try{await csCarregar()}catch(e){console.warn(e);if($("#csBox"))$("#csBox").innerHTML=`<div class="sechead"><h2>CS</h2></div><p class="hint">Não foi possível ler o CS agora.</p>`;return}
  if(!$("#csBox")||S.fichaId!==c.id)return;
  csEstilo();
  const sa=csSaudeAtual(c.id),u=csDoCliente(c.id)[0],txt=u&&(u.resumo||u.obs);
  $("#csBox").innerHTML=`<div class="sechead"><h2>CS</h2><div class="right"><button class="btn ghost small" id="csAbrir">Abrir CS do cliente</button></div></div>
    ${u?`<div class="cs-res"><div><b>Como está</b>${sa?csBadge(sa.saude):"Sem avaliação"}</div><div><b>Última conversa</b>${csDia(u.criado_em)} · ${esc(CS_TIPO[u.resultado]||"")}</div>
      ${txt?`<div style="grid-column:1/-1"><b>Resumo</b>${esc(txt)}</div>`:""}</div>`:`<p class="hint">Ainda sem conversa.</p>`}`;
  $("#csAbrir").onclick=()=>{window.scrollTo(0,0);renderCSCliente(c.id)};
}
