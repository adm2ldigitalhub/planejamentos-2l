/* =================== CS (Customer Success) ===================
   Rodadas de ligação para os clientes: quadro "A ligar / Retornar / Feito", resumo do cliente,
   roteiro de feedback igual para todos, saúde do cliente, gravação da ligação com transcrição
   e preenchimento das respostas pela IA (função cs-ia). Acesso: permissão "cs". */

const CS_PERGUNTAS=[
  {id:"criativo",grupo:"Criativo",texto:"Como você avalia as artes e os vídeos? Estão com a cara da loja?"},
  {id:"gravacoes",grupo:"Criativo",texto:"Como estão as gravações (agendamento, filmmaker, captação)?"},
  {id:"social",grupo:"Social media",texto:"As postagens estão saindo com frequência e no tempo certo?"},
  {id:"trafego",grupo:"Tráfego",texto:"Como estão os anúncios? Estão chegando contatos/leads bons?"},
  {id:"resultado",grupo:"Resultado",texto:"Você sente que o marketing está trazendo resultado para a loja (movimento, vendas)?"},
  {id:"atendimento",grupo:"Atendimento",texto:"Como está o atendimento e a comunicação com a equipe da 2L?"},
  {id:"melhorar",grupo:"Melhorias",texto:"O que a gente poderia fazer melhor ou diferente?",livre:1},
  {id:"novidades",grupo:"Novidades",texto:"Tem alguma novidade, promoção ou evento vindo que a gente precisa saber?",livre:1}];
const CS_NOTAS=[["otimo","😀 Ótimo"],["bom","🙂 Bom"],["regular","😐 Regular"],["ruim","🙁 Ruim"]];
const CS_SAUDE={otimo:{t:"Ótimo",e:"😀",c:"#2e9e5b"},bom:{t:"Bom",e:"🙂",c:"#6aa84f"},regular:{t:"Regular",e:"😐",c:"#c99a00"},ruim:{t:"Ruim",e:"🙁",c:"#e06c1f"},critico:{t:"Crítico (urgente)",e:"🚨",c:"#d93025"}};
const CS_ORDEM_SAUDE=["critico","ruim","regular","bom","otimo"];
const CS_RES={atendeu:"Atendeu",nao_atendeu:"Não atendeu",remarcar:"Pediu para retornar"};
const CSX={ok:false,rodadas:[],contatos:[],clientes:{},q:"",filtro:"",cid:null,forms:{},eu:""};

/* ---------- dados ---------- */
const CSDB=(()=>{
  if(!store.demo){
    const sb=store.sb,ok=({data,error})=>{if(error)throw error;return data},B=()=>sb.storage.from("cs");
    return{
      async eu(){const{data}=await sb.auth.getSession();return data.session?.user?.email||""},
      async rodadas(){return ok(await sb.from("cs_rodadas").select("*").order("inicio",{ascending:false}))},
      async novaRodada(nome){return ok(await sb.from("cs_rodadas").insert({nome}).select().single())},
      async contatos(){return ok(await sb.from("cs_contatos").select("*").order("criado_em",{ascending:false}).limit(5000))},
      async salvarContato(c){const{id,...row}=c;return ok(await(id?sb.from("cs_contatos").update(row).eq("id",id):sb.from("cs_contatos").insert(row)).select().single())},
      async excluirContato(c){if(c.audio_path)await B().remove([c.audio_path]);ok(await sb.from("cs_contatos").delete().eq("id",c.id))},
      async clientes(){return Object.fromEntries(ok(await sb.from("cs_clientes").select("*")).map(r=>[r.client_id,r]))},
      async salvarCliente(r){return ok(await sb.from("cs_clientes").upsert({...r,atualizado_em:new Date().toISOString()}).select().single())},
      async subirAudio(path,blob){ok(await B().upload(path,blob,{contentType:blob.type||"audio/webm"}));return path},
      async linkAudio(path){return ok(await B().createSignedUrl(path,3600)).signedUrl},
      async ia(body){const{data,error}=await sb.functions.invoke("cs-ia",{body});
        if(error){let m=error.message||"";try{const j=await error.context.json();m=j.erro||j.error||m}catch(_){}throw new Error(m)}
        if(data?.erro)throw new Error(data.erro);return data}
    };
  }
  const K="cs-demo",files={};
  const db=()=>{try{return JSON.parse(localStorage.getItem(K))||{r:[],c:[],k:{}}}catch(e){return{r:[],c:[],k:{}}}};
  const put=x=>{try{localStorage.setItem(K,JSON.stringify(x))}catch(e){}};
  return{
    demo:true,
    async eu(){return"voce@demo"},
    async rodadas(){return db().r.slice().sort((a,b)=>b.inicio.localeCompare(a.inicio))},
    async novaRodada(nome){const x=db(),r={id:rid("r"),nome,inicio:new Date().toISOString()};x.r.push(r);put(x);return r},
    async contatos(){return db().c.slice().sort((a,b)=>b.criado_em.localeCompare(a.criado_em))},
    async salvarContato(c){const x=db();c={...c};if(!c.id){c.id=rid("c");c.criado_em=new Date().toISOString();x.c.push(c)}else{x.c=x.c.map(o=>o.id===c.id?{...o,...c}:o);c=x.c.find(o=>o.id===c.id)}put(x);return c},
    async excluirContato(c){const x=db();x.c=x.c.filter(o=>o.id!==c.id);put(x)},
    async clientes(){return db().k},
    async salvarCliente(r){const x=db();x.k[r.client_id]=r;put(x);return r},
    async subirAudio(path,blob){files[path]=blob;return path},
    async linkAudio(path){return files[path]?URL.createObjectURL(files[path]):""},
    async ia(){throw new Error("A IA precisa do Supabase (não funciona no modo demonstração).")}
  };
})();

async function csCarregar(){
  const[r,c,k,eu]=await Promise.all([CSDB.rodadas(),CSDB.contatos(),CSDB.clientes(),CSDB.eu()]);
  CSX.rodadas=r;CSX.contatos=c;CSX.clientes=k;CSX.eu=eu;CSX.ok=true;
  if(!CSX.rodadas.length){const n=new Date(),nome=`Rodada de ${n.toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}`;CSX.rodadas=[await CSDB.novaRodada(nome)]}
}
const csRodada=()=>CSX.rodadas[0];
// a rodada (e as pendências de CS no Início) é só de quem a gente atende: pausado e encerrado ficam no filtro "Inativos"
const csClientes=()=>S.clients.filter(c=>!c.interno&&!["pausado","encerrado"].includes(stOf(c))).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
const csInativos=()=>S.clients.filter(c=>!c.interno&&["pausado","encerrado"].includes(stOf(c))).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
const csDoCliente=cid=>CSX.contatos.filter(x=>x.client_id===cid);
const csSaudeAtual=cid=>csDoCliente(cid).find(x=>x.resultado==="atendeu"&&x.saude);
function csSituacao(cid){
  const r=csRodada(),daRodada=csDoCliente(cid).filter(x=>x.rodada_id===r?.id);
  const ult=daRodada[0];
  if(!ult)return{col:"ligar",ult:null,tent:0};
  if(ult.resultado==="atendeu")return{col:"feito",ult,tent:daRodada.length};
  return{col:"retornar",ult,tent:daRodada.filter(x=>x.resultado!=="atendeu").length};
}
const csTel=t=>{const d=String(t||"").replace(/\D/g,"");return d?(d.length<=11?"55"+d:d):""};
function csQuando(iso){if(!iso)return"";const d=new Date(iso),h=new Date(),am=new Date();am.setDate(h.getDate()+1);
  const hm=d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  return d.toDateString()===h.toDateString()?`hoje ${hm}`:d.toDateString()===am.toDateString()?`amanhã ${hm}`:`${d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})} ${hm}`}
const csDia=iso=>iso?new Date(iso).toLocaleDateString("pt-BR"):"";
const csBadge=s=>s&&CS_SAUDE[s]?`<span class="cs-badge" style="background:${CS_SAUDE[s].c}">${CS_SAUDE[s].e} ${CS_SAUDE[s].t}</span>`:"";

function csEstilo(){if($("#cs-style"))return;const st=document.createElement("style");st.id="cs-style";st.textContent=`
  .cs-prog{height:8px;border-radius:6px;background:var(--surface2);overflow:hidden;margin:10px 0 4px}.cs-prog i{display:block;height:100%;background:#2e9e5b}
  .cs-chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
  .cs-chip{border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer}
  .cs-chip[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}
  .cs-board{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;align-items:start}
  @media(max-width:900px){.cs-board{grid-template-columns:1fr}}
  .cs-col{background:var(--surface);border:1px solid var(--line);border-radius:var(--r,18px);padding:10px}
  .cs-col h2{font-size:15px;margin:4px 6px 10px;display:flex;gap:6px;align-items:center}.cs-col h2 small{color:var(--muted);font-weight:400}
  .cs-card{display:block;width:100%;text-align:left;border:1px solid var(--line);background:var(--bg);color:var(--text);border-radius:var(--r-sm,10px);padding:10px 12px;margin-bottom:8px;cursor:pointer}
  .cs-card:hover{border-color:var(--muted)}.cs-card .n{font-weight:700;font-size:14px}.cs-card .m{font-size:12px;color:var(--muted);margin-top:3px}
  .cs-card .late{color:#d93025;font-weight:600}
  .cs-badge{display:inline-block;color:#fff;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:600;white-space:nowrap}
  .cs-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
  .cs-res div{background:var(--bg);border:1px solid var(--line);border-radius:var(--r-sm,10px);padding:10px}.cs-res b{display:block;font-size:11px;color:var(--muted);font-weight:500;margin-bottom:3px}
  .cs-q{border-top:1px solid var(--line);padding:12px 0}.cs-q .g{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
  .cs-rec{border:1px dashed var(--line);border-radius:var(--r-ctl,12px);padding:12px;margin:10px 0}
  .cs-rec.on{border-color:#d93025;background:color-mix(in srgb,#d93025 7%,transparent)}
  .cs-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:#d93025;margin-right:6px;animation:csPulse 1s infinite}
  @keyframes csPulse{50%{opacity:.25}}
  .cs-hist{border:1px solid var(--line);border-radius:var(--r-sm,10px);padding:10px 12px;margin-bottom:8px;background:var(--bg)}
  .cs-hist summary{cursor:pointer;margin-top:6px}.cs-hh{display:flex;gap:10px;align-items:flex-start;justify-content:space-between}.cs-resumo{margin:8px 0 0;font-size:14px;line-height:1.5}.cs-foot{display:flex;gap:10px;flex-wrap:wrap}.cs-foot .spacer{flex:1}`;document.head.appendChild(st)}

/* ---------- quadro ---------- */
async function renderCS(){
  flushTimers();S.view="cs";S.fichaId=null;renderTop();$("#layer").innerHTML="";csEstilo();
  const m=$("#main");
  if(!CSX.ok){m.innerHTML=`<div class="loading">Carregando…</div>`;try{await csCarregar()}catch(e){console.error(e);m.innerHTML=`<div class="empty"><strong>Não foi possível carregar o CS</strong>${esc(e.message||"")}</div>`;return}}
  if(S.view!=="cs")return;
  const r=csRodada(),todos=csClientes(),q=norm(CSX.q);
  const sit=Object.fromEntries(todos.map(c=>[c.id,csSituacao(c.id)]));
  const feitos=todos.filter(c=>sit[c.id].col==="feito"),pct=todos.length?Math.round(feitos.length*100/todos.length):0;
  const contSaude={};feitos.forEach(c=>{const s=sit[c.id].ult.saude;if(s)contSaude[s]=(contSaude[s]||0)+1});
  const ina=csInativos();if(CSX.filtro==="inativos")ina.forEach(c=>{sit[c.id]=csSituacao(c.id)});
  const vis=CSX.filtro==="inativos"?ina.filter(c=>!q||norm(c.name).includes(q))
    :todos.filter(c=>(!q||norm(c.name).includes(q))&&(!CSX.filtro||(sit[c.id].col==="feito"&&sit[c.id].ult.saude===CSX.filtro)));
  const agora=Date.now();
  const cols={ligar:[],retornar:[],feito:[]};vis.forEach(c=>cols[sit[c.id].col].push(c));
  const peso=s=>{const i=CS_ORDEM_SAUDE.indexOf(s);return i<0?9:i};
  cols.ligar.sort((a,b)=>peso(csSaudeAtual(a.id)?.saude)-peso(csSaudeAtual(b.id)?.saude)||a.name.localeCompare(b.name,"pt-BR"));
  cols.retornar.sort((a,b)=>(new Date(sit[a.id].ult.retorno_em||0))-(new Date(sit[b.id].ult.retorno_em||0)));
  cols.feito.sort((a,b)=>peso(sit[a.id].ult.saude)-peso(sit[b.id].ult.saude));
  const card=c=>{const s=sit[c.id],ant=csSaudeAtual(c.id),pl=c.plan||"";
    let meta="";
    if(s.col==="ligar")meta=ant?`última conversa: ${CS_SAUDE[ant.saude]?.e||""} ${CS_SAUDE[ant.saude]?.t||""} em ${csDia(ant.criado_em)}`:"ainda sem conversa de CS";
    if(s.col==="retornar"){const late=s.ult.retorno_em&&new Date(s.ult.retorno_em).getTime()<=agora;
      meta=`${CS_RES[s.ult.resultado]}${s.tent>1?` (${s.tent}x)`:""}${s.ult.retorno_em?` · <span class="${late?"late":""}">${late?"⚠ ":""}retornar ${csQuando(s.ult.retorno_em)}</span>`:""}`}
    if(s.col==="feito"){const pend=(s.ult.pendencias||"").split("\n").filter(x=>x.trim()).length;meta=`${csBadge(s.ult.saude)} ${csDia(s.ult.criado_em)}${pend?` · ${pend} pendência${pend>1?"s":""}`:""}`}
    return`<button class="cs-card" data-cid="${c.id}"><div class="n">${esc(c.name)}</div><div class="m">${esc(pl)}${stOf(c)!=="ativo"?` · ${esc(STATUS[stOf(c)])}`:""}</div><div class="m">${meta}</div></button>`};
  const col=(k,t,lista)=>`<section class="cs-col"><h2>${t} <small>${lista.length}</small></h2>${lista.map(card).join("")||`<p class="hint" style="margin:6px">Ninguém aqui.</p>`}</section>`;
  m.innerHTML=`
    <div class="listhead"><div class="grow"><h1>CS</h1>
      <p class="sub">${esc(r.nome)} · ${feitos.length} de ${todos.length} clientes com feedback (${pct}%)</p></div>
      <button class="btn ghost" id="csNova">Nova rodada</button></div>
    <div class="cs-prog"><i style="width:${pct}%"></i></div>
    <div class="cs-chips"><button class="cs-chip" data-sf="" aria-pressed="${!CSX.filtro}">Todos</button>${CS_ORDEM_SAUDE.map(s=>`<button class="cs-chip" data-sf="${s}" aria-pressed="${CSX.filtro===s}">${CS_SAUDE[s].e} ${CS_SAUDE[s].t} <b>${contSaude[s]||0}</b></button>`).join("")}${ina.length?`<button class="cs-chip" data-sf="inativos" aria-pressed="${CSX.filtro==="inativos"}">Inativos: pausados e encerrados <b>${ina.length}</b></button>`:""}</div>
    <div class="tools"><input class="search" id="csq" type="search" placeholder="Buscar cliente" value="${esc(CSX.q)}"></div>
    <div class="cs-board">${col("ligar","📞 A ligar",cols.ligar)}${col("retornar","🔁 Retornar",cols.retornar)}${col("feito","✅ Feito",cols.feito)}</div>`;
  $("#csNova").onclick=async()=>{const n=new Date(),nome=prompt("Nome da nova rodada (todos os clientes voltam para \"A ligar\"; o histórico fica guardado):",`Rodada de ${n.toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}`);
    if(!nome)return;try{CSX.rodadas.unshift(await CSDB.novaRodada(nome.trim()));renderCS()}catch(e){toast("Não foi possível criar: "+(e.message||e),7000)}};
  m.querySelectorAll("[data-sf]").forEach(b=>b.onclick=()=>{CSX.filtro=b.dataset.sf;renderCS()});
  const qi=$("#csq");qi.oninput=e=>{CSX.q=e.target.value;const pos=e.target.selectionStart;renderCS();const n=$("#csq");n.focus();n.setSelectionRange(pos,pos)};
  m.querySelectorAll("[data-cid]").forEach(b=>b.onclick=()=>{window.scrollTo(0,0);renderCSCliente(b.dataset.cid)});
}

/* ---------- ficha do cliente no CS ---------- */
const csFormNovo=()=>({resultado:"",respostas:{},nps:null,saude:"",obs:"",resumo:"",pendencias:"",retorno_em:"",transcricao:"",audio:null,audioSeg:0});
function csForm(cid){if(!CSX.forms[cid]){let f=csFormNovo();try{const r=JSON.parse(localStorage.getItem("cs-rascunho:"+cid)||"null");if(r)f={...f,...r,audio:null}}catch(e){}CSX.forms[cid]=f}return CSX.forms[cid]}
function csGuardaRascunho(cid){const f=CSX.forms[cid];if(!f)return;try{const{audio,...r}=f;localStorage.setItem("cs-rascunho:"+cid,JSON.stringify(r))}catch(e){}}
function csLimpaRascunho(cid){delete CSX.forms[cid];try{localStorage.removeItem("cs-rascunho:"+cid)}catch(e){}}
function csTempoCliente(c){if(!c.start_date)return"";const d=new Date(c.start_date+"T12:00:00"),n=new Date();let m=(n.getFullYear()-d.getFullYear())*12+n.getMonth()-d.getMonth();
  return m<1?"menos de 1 mês":m<12?`${m} ${m>1?"meses":"mês"}`:`${Math.floor(m/12)} ano${m>=24?"s":""}${m%12?` e ${m%12} ${m%12>1?"meses":"mês"}`:""}`}
function csRetornos(){const n=new Date(),at=(d,h,mi=0)=>{const x=new Date(n);x.setDate(n.getDate()+d);x.setHours(h,mi,0,0);return x};
  const seg=at(((8-n.getDay())%7)||7,9);
  const umaHora=new Date(Math.ceil((n.getTime()+3600e3)/900e3)*900e3);
  return[["Daqui a 1 hora",umaHora],n.getHours()<13&&["Hoje à tarde",at(0,14)],["Amanhã de manhã",at(1,9)],["Amanhã à tarde",at(1,14)],["Segunda de manhã",seg]].filter(Boolean)}
/* dia (dd/mm/aaaa) e hora (de 15 em 15 min, 24h) do retorno; o valor fica como "AAAA-MM-DDTHH:MM" */
const CS_SEMANA=["dom","seg","ter","qua","qui","sex","sáb"];
function csRetSelects(v){
  const[dv,hv]=(v||"").split("T"),hoje=new Date();hoje.setHours(12,0,0,0);
  const dias=[];for(let i=0;i<90;i++){const d=new Date(hoje);d.setDate(hoje.getDate()+i);dias.push(d)}
  const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const br=d=>`${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()}`;
  let od=dias.map((d,i)=>[iso(d),`${i===0?"hoje":i===1?"amanhã":CS_SEMANA[d.getDay()]}, ${br(d)}`]);
  if(dv&&!od.some(o=>o[0]===dv)){const d=new Date(dv+"T12:00:00");od.unshift([dv,`${CS_SEMANA[d.getDay()]}, ${br(d)}`])}
  let oh=[];for(let h=0;h<24;h++)for(let mi=0;mi<60;mi+=15)oh.push(`${pad(h)}:${pad(mi)}`);
  if(hv&&!oh.includes(hv))oh=[...oh,hv].sort();
  const op=(l,sel)=>l.map(([val,t])=>`<option value="${val}" ${val===sel?"selected":""}>${t}</option>`).join("");
  return`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
    <label class="field" style="min-width:190px"><span>Dia</span><select class="in" id="csRetDia"><option value="">Escolha o dia</option>${op(od,dv)}</select></label>
    <label class="field" style="min-width:110px"><span>Hora</span><select class="in" id="csRetHora">${op(oh.map(h=>[h,h]),hv||"09:00")}</select></label></div>`;
}
const csLocalISO=d=>{const x=new Date(d);return`${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`};

function renderCSCliente(cid){
  flushTimers();S.view="cs";CSX.cid=cid;renderTop();$("#layer").innerHTML="";csEstilo();
  const c=S.clients.find(x=>x.id===cid);if(!c){renderCS();return}
  const f=csForm(cid),k=CSX.clientes[cid]||{},p=S.priv?.[cid]||{},ant=csSaudeAtual(cid),hist=csDoCliente(cid),rod=csRodada();
  const plano=PLANS[c.plan];
  const serv=[+c.videos&&`${c.videos} vídeos/mês`,+c.arts&&`${c.arts} artes/mês`,c.social&&"Social media",c.traffic&&"Tráfego pago"].filter(Boolean).join(" · ")||"—";
  const sugNome=p["nome do representante legal"]||p["nome do financeiro"]||"",sugTel=p["contato do financeiro"]||"";
  const tel=csTel(k.contato_tel);
  const gravando=REC.ativo&&REC.cid===cid;
  const res=f.resultado;
  const pergunta=q=>{const r=f.respostas[q.id]||{};return`<div class="cs-q"><div class="g">${esc(q.grupo)}</div><div style="font-weight:600;margin:2px 0 8px">${esc(q.texto)}</div>
    ${q.livre?"":`<div class="cs-chips" style="margin:0 0 8px">${CS_NOTAS.map(([v,t])=>`<button class="cs-chip" data-nota="${q.id}" data-v="${v}" aria-pressed="${r.nota===v}">${t}</button>`).join("")}</div>`}
    <textarea class="in" data-resp="${q.id}" rows="2" placeholder="O que o cliente falou">${esc(r.texto||"")}</textarea></div>`};
  $("#main").innerHTML=`
    <button class="back" id="back">‹ Quadro do CS</button>
    <div class="ehead"><div class="grow"><h1>${esc(c.name)}</h1>
      <p class="sub">${esc(STATUS[stOf(c)])}${ant?` · saúde atual ${csBadge(ant.saude)} (${csDia(ant.criado_em)})`:" · ainda sem conversa de CS"}</p></div></div>
    <section class="sec"><div class="sechead"><h2>Resumo do cliente</h2></div>
      <div class="cs-res">
        <div><b>Plano</b>${esc(c.plan||"—")}</div>
        <div><b>O que recebe</b>${esc(serv)}</div>
        <div><b>Cliente desde</b>${c.start_date?`${brDate(c.start_date)} (${csTempoCliente(c)})`:"—"}</div>
        <div><b>Segmento</b>${esc(SEGMENTOS[c.segmento||"outros"]||"—")}</div>
        <div><b>Vencimento</b>${c.due_day?`dia ${c.due_day}`:"—"}</div>
        <div><b>Conversas de CS</b>${hist.filter(x=>x.resultado==="atendeu").length} com feedback · ${hist.filter(x=>x.resultado!=="atendeu").length} sem sucesso</div>
        ${c.pkg_notes?`<div style="grid-column:1/-1"><b>Observações do pacote</b>${esc(c.pkg_notes)}</div>`:""}
        ${ant?.pendencias?`<div style="grid-column:1/-1"><b>Pendências da última conversa (${csDia(ant.criado_em)})</b>${esc(ant.pendencias).replace(/\n/g,"<br>")}</div>`:""}
      </div>
      <div class="grid2" style="margin-top:12px">
        <label class="field"><span>Com quem falar</span><input class="in" id="csNome" value="${esc(k.contato_nome||"")}" placeholder="${esc(sugNome||"Nome do dono ou responsável")}"></label>
        <label class="field"><span>WhatsApp</span><input class="in" id="csTelIn" data-mask="phone" inputmode="numeric" value="${esc(k.contato_tel||"")}" placeholder="${esc(sugTel||"(43) 99999-9999")}"></label>
      </div>
      ${tel?`<a class="btn ghost small" style="margin-top:8px;display:inline-flex" href="https://wa.me/${tel}" target="_blank" rel="noopener">Abrir conversa no WhatsApp</a>`:""}
    </section>
    <section class="sec" id="csLig"><div class="sechead"><h2>${f.editId?`Editando a ligação de ${esc(f.editDia||"")}`:"Ligação de hoje"}</h2><span class="hint">${f.editId?"as mudanças substituem o registro do histórico":esc(rod?.nome||"")}</span></div>
      <div class="cs-chips">${Object.entries(CS_RES).map(([v,t])=>`<button class="cs-chip" data-res="${v}" aria-pressed="${res===v}">${{atendeu:"✅",nao_atendeu:"📵",remarcar:"🕑"}[v]} ${t}</button>`).join("")}</div>
      ${!res?`<p class="hint">Escolha como foi a ligação.</p>`:res!=="atendeu"?`
        <p style="font-weight:600;margin:6px 0">Quando ligar de novo?</p>
        <div class="cs-chips">${csRetornos().map(([t,d])=>`<button class="cs-chip" data-ret="${csLocalISO(d)}" aria-pressed="${f.retorno_em===csLocalISO(d)}">${t}</button>`).join("")}</div>
        <p class="hint" style="margin:6px 0 0">Ou escolha o dia e a hora:</p>${csRetSelects(f.retorno_em)}
        ${gEnabled()?`<label style="display:flex;gap:6px;align-items:center;font-size:13px;margin-top:10px"><input type="checkbox" id="csAgenda" ${csAgendaOn()?"checked":""}> Colocar na Google Agenda (${esc(CS_AGENDA)})</label>`:""}
        <label class="field wide" style="margin-top:10px"><span>Observação</span><textarea class="in" id="csObs" rows="2" placeholder="Ex.: pediu para ligar depois das 17h; falar com o sócio">${esc(f.obs)}</textarea></label>`:`
        <div class="cs-rec ${gravando?"on":""}" id="csRecBox">
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            ${gravando?`<button class="btn danger small" id="csParar">■ Parar gravação</button><span><span class="cs-dot"></span><b id="csTempo">${csFmtSeg(REC.seg())}</b></span>`
              :`<button class="btn primary small" id="csGravar">● Gravar ligação</button>
                <label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" id="csSistema" ${CSX.sistema?"checked":""}> incluir o som do computador (WhatsApp no computador)</label>`}
            ${f.audio?`<audio controls src="${URL.createObjectURL(f.audio)}" style="height:34px"></audio><span class="hint">${csFmtSeg(f.audioSeg)} gravados</span>`:""}
          </div>
          <p class="hint" style="margin-top:8px">Avise o cliente que a ligação está sendo gravada. Ligue no viva-voz perto do computador (ou pelo WhatsApp do computador sem fone) para a transcrição pegar as duas vozes.</p>
          <label class="field wide" style="margin-top:8px"><span>Transcrição ${gravando?"(escrevendo enquanto vocês falam…)":""}</span><textarea class="in" id="csTrans" rows="4" placeholder="A transcrição aparece aqui durante a gravação. Se não gravou a ligação, grave você mesmo contando como foi, ou escreva/cole um resumo.">${esc(f.transcricao)}</textarea></label>
          <button class="btn ghost small" id="csIA" style="margin-top:8px">✨ Preencher respostas com IA</button>
        </div>
        ${CS_PERGUNTAS.filter(q=>q.id!=="trafego"||c.traffic).map(pergunta).join("")}
        <div class="cs-q"><div class="g">Saúde do cliente</div><div style="font-weight:600;margin:2px 0 8px">Como você classifica este cliente hoje? <b class="req">*</b></div>
          <div class="cs-chips" style="margin:0">${CS_ORDEM_SAUDE.slice().reverse().map(s=>`<button class="cs-chip" data-saude="${s}" aria-pressed="${f.saude===s}">${CS_SAUDE[s].e} ${CS_SAUDE[s].t}</button>`).join("")}</div></div>
        ${csNpsOk(f.saude)?`<div class="cs-q"><div class="g">Indicação (NPS) · só para quem está bem</div><div style="font-weight:600;margin:2px 0 8px">De 0 a 10, o quanto você indicaria a 2L para outro lojista?</div>
          <div class="cs-chips" style="margin:0">${[0,1,2,3,4,5,6,7,8,9,10].map(n=>`<button class="cs-chip" data-nps="${n}" aria-pressed="${f.nps===n}">${n}</button>`).join("")}</div></div>`:""}
        <div class="grid2" style="margin-top:10px">
          <label class="field wide"><span>Resumo da conversa</span><textarea class="in" id="csResumo" rows="3">${esc(f.resumo)}</textarea></label>
          <label class="field wide"><span>Pendências (o que a 2L precisa fazer)</span><textarea class="in" id="csPend" rows="3" placeholder="- Ajustar a cor das artes&#10;- Agendar gravação nova">${esc(f.pendencias)}</textarea></label>
          <label class="field wide"><span>Observações</span><textarea class="in" id="csObs" rows="2">${esc(f.obs)}</textarea></label>
        </div>`}
      ${res?`<div class="cs-foot" style="margin-top:12px"><button class="btn ghost" id="csDescartar">${f.editId?"Cancelar edição":"Descartar"}</button><span class="spacer"></span><button class="btn primary" id="csSalvar">${f.editId?"Salvar alterações":`Salvar ${res==="atendeu"?"feedback":"e mover para Retornar"}`}</button></div>`:""}
    </section>
    <section class="sec" id="csHist"><div class="sechead"><h2>Histórico</h2></div>
      ${hist.length?hist.map(x=>{const at=x.resultado==="atendeu",resp=CS_PERGUNTAS.filter(q=>x.respostas?.[q.id]?.nota||x.respostas?.[q.id]?.texto);
        const mais=at&&(resp.length||x.nps!=null||x.pendencias||x.obs||x.transcricao||x.audio_path);
        return`<div class="cs-hist">
        <div class="cs-hh"><div><b>${csDia(x.criado_em)} às ${new Date(x.criado_em).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</b> · ${esc(CS_RES[x.resultado]||x.resultado)} ${at?csBadge(x.saude):x.retorno_em?`· retornar ${csQuando(x.retorno_em)}`:""}
          <div class="hint">${esc((CSX.rodadas.find(r=>r.id===x.rodada_id)||{}).nome||"")}${x.autor?` · ${esc(x.autor)}`:""}</div></div>
          <div class="rowbtns"><button class="btn ghost small" data-exportar="${x.id}" title="Baixar um resumo em HTML para mandar para a equipe">📄 Exportar</button><button class="btn ghost small" data-editar="${x.id}" title="Editar esta ligação">✏️ Editar</button><button class="btn ghost small" data-apagar="${x.id}" title="Excluir esta ligação">🗑 Excluir</button></div></div>
        ${at?`<p class="cs-resumo">${x.resumo?esc(x.resumo):`<span class="hint">Sem resumo.</span>`}</p>`:x.obs?`<p class="cs-resumo">${esc(x.obs)}</p>`:""}
        ${mais?`<details><summary class="hint">Ver respostas completas${x.audio_path?" e gravação":""}</summary>
        <div style="margin-top:8px;font-size:14px;line-height:1.5">
          ${x.nps!=null?`<p><b>NPS:</b> ${x.nps}</p>`:""}
          ${resp.map(q=>{const r=x.respostas[q.id];return`<p><b>${esc(q.grupo)}:</b> ${r.nota?esc((CS_NOTAS.find(n=>n[0]===r.nota)||[])[1]||""):""} ${esc(r.texto||"")}</p>`}).join("")}
          ${x.pendencias?`<p><b>Pendências:</b><br>${esc(x.pendencias).replace(/\n/g,"<br>")}</p>`:""}
          ${x.obs?`<p><b>Observações:</b> ${esc(x.obs)}</p>`:""}
          ${x.transcricao?`<details><summary class="hint">Transcrição</summary><p style="white-space:pre-wrap">${esc(x.transcricao)}</p></details>`:""}
          ${x.audio_path?`<div class="rowbtns" style="margin-top:8px"><button class="btn ghost small" data-ouvir="${x.id}">▶ Ouvir gravação</button></div>`:""}
          <div data-player="${x.id}"></div>
        </div></details>`:""}</div>`}).join(""):`<p class="hint">Nenhuma ligação registrada ainda.</p>`}
    </section>`;
  const m=$("#main");
  const ler=()=>{const g=id=>$(id,m)?.value;
    if($("#csObs",m))f.obs=g("#csObs").trim();if($("#csRetDia",m)){const d=g("#csRetDia");f.retorno_em=d?`${d}T${g("#csRetHora")}`:""}
    if($("#csTrans",m))f.transcricao=g("#csTrans");if($("#csResumo",m))f.resumo=g("#csResumo").trim();if($("#csPend",m))f.pendencias=g("#csPend").trim();
    m.querySelectorAll("[data-resp]").forEach(el=>{f.respostas[el.dataset.resp]={...(f.respostas[el.dataset.resp]||{}),texto:el.value.trim()}});
    csGuardaRascunho(cid)};
  const pinta=()=>{const y=window.scrollY;renderCSCliente(cid);window.scrollTo(0,y)};
  const repinta=()=>{ler();pinta()};
  $("#back").onclick=()=>{ler();renderCS()};
  // na seção (refeita a cada desenho), não no #main: lá as escutas do cliente anterior ficavam vivas e gravavam o texto deste no rascunho dele
  const lig=$("#csLig",m);
  lig.addEventListener("input",e=>{if(e.target.matches("textarea"))ler()});
  lig.addEventListener("change",e=>{if(e.target.matches("#csRetDia,#csRetHora")){ler();csGuardaRascunho(cid);pinta()}});
  // contato
  const salvaContato=()=>saveSoon("cs:"+cid,async()=>{CSX.clientes[cid]=await CSDB.salvarCliente({client_id:cid,contato_nome:$("#csNome").value.trim(),contato_tel:$("#csTelIn").value.trim()})});
  $("#csNome").oninput=salvaContato;
  $("#csTelIn").oninput=e=>{const v=mask("phone",e.target.value);if(v!==e.target.value)e.target.value=v;salvaContato()};
  $("#csTelIn").onblur=()=>{flushTimers();setTimeout(()=>{if(lig.isConnected)repinta()},300)};   // já saiu desta tela: não volta para ela
  // resultado, notas, nps, saúde, retorno
  m.querySelectorAll("[data-res]").forEach(b=>b.onclick=()=>{ler();f.resultado=b.dataset.res;if(f.resultado!=="atendeu"&&!f.retorno_em)f.retorno_em=csLocalISO(csRetornos().find(r=>r[0]==="Amanhã de manhã")[1]);repinta()});
  m.querySelectorAll("[data-nota]").forEach(b=>b.onclick=()=>{ler();const r=f.respostas[b.dataset.nota]||{};r.nota=r.nota===b.dataset.v?"":b.dataset.v;f.respostas[b.dataset.nota]=r;repinta()});
  m.querySelectorAll("[data-nps]").forEach(b=>b.onclick=()=>{ler();const n=+b.dataset.nps;f.nps=f.nps===n?null:n;repinta()});
  m.querySelectorAll("[data-saude]").forEach(b=>b.onclick=()=>{ler();f.saude=b.dataset.saude;repinta()});
  const ag=$("#csAgenda",m);if(ag)ag.onchange=()=>{try{localStorage.setItem("cs-agenda",ag.checked?"1":"0")}catch(e){}};
  m.querySelectorAll("[data-ret]").forEach(b=>b.onclick=()=>{ler();f.retorno_em=b.dataset.ret;csGuardaRascunho(cid);pinta()});
  // gravação
  const gv=$("#csGravar",m);if(gv)gv.onclick=async()=>{ler();CSX.sistema=$("#csSistema",m).checked;
    try{await REC.iniciar(cid,CSX.sistema,(fin)=>{const fx=csForm(cid);fx.transcricao=(fx.transcricao?fx.transcricao.trimEnd()+" ":"")+fin.trim();csGuardaRascunho(cid);
      const ta=$("#csTrans");if(ta&&CSX.cid===cid&&S.view==="cs"){ta.value=fx.transcricao;ta.scrollTop=ta.scrollHeight}},
      seg=>{const t=$("#csTempo");if(t)t.textContent=csFmtSeg(seg)});repinta()}
    catch(e){console.error(e);toast("Não foi possível gravar: "+(e.message||e),8000)}};
  const pr=$("#csParar",m);if(pr)pr.onclick=async()=>{ler();const{blob,seg}=await REC.parar();if(blob&&blob.size){f.audio=blob;f.audioSeg=seg}repinta()};
  // IA
  const ia=$("#csIA",m);if(ia)ia.onclick=async()=>{ler();if(!f.transcricao.trim()&&!f.obs.trim()){toast("Grave a ligação ou escreva algo na transcrição/observações primeiro.",6000);return}
    ia.disabled=true;ia.textContent="Lendo a conversa…";
    try{const out=await CSDB.ia({cliente:c.name,perguntas:CS_PERGUNTAS.map(q=>({id:q.id,texto:q.texto})),notas:CS_NOTAS.map(n=>n[0]),saudes:CS_ORDEM_SAUDE,transcricao:f.transcricao,obs:f.obs});
      for(const q of CS_PERGUNTAS){const r=out.respostas?.[q.id];if(r&&(r.nota||r.texto))f.respostas[q.id]={nota:r.nota||f.respostas[q.id]?.nota||"",texto:r.texto||f.respostas[q.id]?.texto||""}}
      if(out.nps!=null)f.nps=out.nps;if(out.saude&&!f.saude)f.saude=out.saude;if(out.resumo)f.resumo=out.resumo;if(out.pendencias)f.pendencias=out.pendencias;if(!csNpsOk(f.saude))f.nps=null;
      csGuardaRascunho(cid);toast("Respostas preenchidas. Confira antes de salvar.");pinta()}
    catch(e){console.error(e);toast("A IA não conseguiu: "+(e.message||e),8000);ia.disabled=false;ia.textContent="✨ Preencher respostas com IA"}};
  // salvar / descartar
  const ds=$("#csDescartar",m);if(ds)ds.onclick=()=>{if(!f.editId&&!confirm("Descartar o que foi preenchido desta ligação?"))return;if(REC.ativo&&REC.cid===cid)REC.parar();csLimpaRascunho(cid);repinta()};
  const sv=$("#csSalvar",m);if(sv)sv.onclick=async()=>{ler();
    if(f.resultado==="atendeu"&&!f.saude){toast("Escolha a saúde do cliente.");return}
    if(f.resultado!=="atendeu"&&!f.retorno_em&&!confirm("Salvar sem dia para retornar?"))return;
    const naAgenda=gEnabled()&&(f.resultado!=="atendeu"&&f.retorno_em&&csAgendaOn()||!!f.gcal_id);
    const tok=naAgenda?csGToken().catch(e=>{console.error(e);return null}):null;
    if(REC.ativo&&REC.cid===cid){const{blob,seg}=await REC.parar();if(blob&&blob.size){f.audio=blob;f.audioSeg=seg}}
    sv.disabled=true;sv.textContent="Salvando…";
    try{
      let audio_path=f.audio_path||"";
      if(f.audio&&f.resultado==="atendeu")audio_path=await CSDB.subirAudio(`${cid}/${Date.now()}.webm`,f.audio);
      const at=f.resultado==="atendeu",querAgenda=!at&&f.retorno_em&&csAgendaOn();
      let gcal_id=f.gcal_id||"",avisoAgenda="",agendaOk="";
      if(tok){const t=await tok;
        if(!t)avisoAgenda=" A Google Agenda não foi atualizada (acesso não liberado).";
        else try{
          if(gcal_id&&!querAgenda){await csApagarEvento(t,gcal_id);gcal_id="";agendaOk=" Lembrete tirado da Google Agenda."}
          else if(gcal_id){gcal_id=await csAtualizarEvento(t,gcal_id,c,f,k);agendaOk=" Lembrete atualizado na Google Agenda."}
          else if(querAgenda){gcal_id=await csCriarEvento(t,c,f,k);agendaOk=" Lembrete criado na Google Agenda."}
        }catch(e){console.error(e);avisoAgenda=" A Google Agenda não foi atualizada: "+(e.message||e)}}
      const base=f.editId?{id:f.editId}:{client_id:cid,rodada_id:rod?.id||null,autor:CSX.eu};
      const reg=await CSDB.salvarContato({...base,gcal_id,resultado:f.resultado,
        saude:at?f.saude:"",nps:at&&csNpsOk(f.saude)?f.nps:null,respostas:at?f.respostas:{},obs:f.obs||"",resumo:at?f.resumo:"",pendencias:at?f.pendencias:"",
        retorno_em:!at&&f.retorno_em?new Date(f.retorno_em).toISOString():null,audio_path,transcricao:at?f.transcricao:""});
      if(f.editId)CSX.contatos=CSX.contatos.map(h=>h.id===reg.id?reg:h);else CSX.contatos.unshift(reg);
      const editou=!!f.editId;csLimpaRascunho(cid);
      toast((editou?"Alterações salvas.":at?"Feedback salvo.":"Salvo. O cliente foi para Retornar.")+agendaOk+avisoAgenda,avisoAgenda?9000:4000);
      if(editou){renderCSCliente(cid);$("#csHist")?.scrollIntoView()}else renderCS();
    }catch(e){console.error(e);toast("Não foi possível salvar: "+(e.message||e),8000);sv.disabled=false;sv.textContent="Salvar"}};
  // histórico
  m.querySelectorAll("[data-ouvir]").forEach(b=>b.onclick=async()=>{const x=hist.find(h=>h.id===b.dataset.ouvir);
    try{const url=await CSDB.linkAudio(x.audio_path);m.querySelector(`[data-player="${x.id}"]`).innerHTML=`<audio controls autoplay src="${esc(url)}" style="width:100%;margin-top:8px"></audio>`}catch(e){toast("Não foi possível abrir a gravação.")}});
  m.querySelectorAll("[data-exportar]").forEach(b=>b.onclick=()=>csExportar(c,hist.find(h=>h.id===b.dataset.exportar),k));
  m.querySelectorAll("[data-editar]").forEach(b=>b.onclick=()=>{const x=hist.find(h=>h.id===b.dataset.editar);ler();
    const sujo=!f.editId&&(f.resultado||f.obs||f.transcricao||f.resumo);
    if(sujo&&!confirm("Você tem uma ligação nova preenchida e não salva. Trocar pela edição desta? (o que não foi salvo se perde)"))return;
    if(REC.ativo&&REC.cid===cid)REC.parar();
    CSX.forms[cid]={...csFormNovo(),editId:x.id,editDia:csDia(x.criado_em),resultado:x.resultado,respostas:JSON.parse(JSON.stringify(x.respostas||{})),
      nps:x.nps??null,saude:x.saude||"",obs:x.obs||"",resumo:x.resumo||"",pendencias:x.pendencias||"",transcricao:x.transcricao||"",
      retorno_em:x.retorno_em?csLocalISO(x.retorno_em):"",audio_path:x.audio_path||"",gcal_id:x.gcal_id||""};
    csGuardaRascunho(cid);renderCSCliente(cid);$("#csLig")?.scrollIntoView({behavior:"smooth"})});
  m.querySelectorAll("[data-apagar]").forEach(b=>b.onclick=async()=>{const x=hist.find(h=>h.id===b.dataset.apagar);
    if(!confirm(`Excluir a ligação de ${csDia(x.criado_em)}${x.audio_path?" e a gravação":""}? Não dá para desfazer.${x.rodada_id===rod?.id?" O cliente volta para a coluna em que estava antes.":""}`))return;
    if(x.gcal_id&&gEnabled())csGToken().then(t=>csApagarEvento(t,x.gcal_id)).catch(e=>console.error(e));
    try{await CSDB.excluirContato(x);CSX.contatos=CSX.contatos.filter(h=>h.id!==x.id);repinta()}catch(e){toast("Não foi possível excluir.")}});
}
/* ---------- exportar a ligação em HTML (para mandar nos grupos da equipe) ---------- */
function csExportar(c,x,k){
  const quando=new Date(x.criado_em),dia=quando.toLocaleDateString("pt-BR"),hora=quando.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  const sd=CS_SAUDE[x.saude],at=x.resultado==="atendeu",br=s=>esc(s).replace(/\n/g,"<br>");
  const pend=(x.pendencias||"").split("\n").map(s=>s.replace(/^\s*[-•*]\s*/,"").trim()).filter(Boolean);
  const resp=CS_PERGUNTAS.filter(q=>x.respostas?.[q.id]?.nota||x.respostas?.[q.id]?.texto);
  const nota=n=>(CS_NOTAS.find(o=>o[0]===n)||[])[1]||"";
  const html=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CS · ${esc(c.name)} · ${dia}</title><style>
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f5f5f3;color:#151515;margin:0;padding:24px 16px;line-height:1.5}
.box{max-width:720px;margin:0 auto;background:#fff;border:1px solid #deded9;border-radius:var(--r-md,14px);padding:24px}
.top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start;border-bottom:1px solid #deded9;padding-bottom:14px;margin-bottom:18px}
h1{font-size:22px;margin:0}.sub{color:#6a6a64;font-size:14px;margin-top:4px}
.badge{display:inline-block;color:#fff;border-radius:999px;padding:4px 12px;font-weight:700;font-size:14px;white-space:nowrap}
h2{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#6a6a64;margin:22px 0 8px}
.res{background:#f5f5f3;border-radius:var(--r-sm,10px);padding:12px 14px;font-size:15px}
.q{border-top:1px solid #ececea;padding:10px 0}.q:first-of-type{border-top:0}.q b{display:block;font-size:14px}.q .n{font-size:13px;color:#6a6a64}
ul.p{list-style:none;padding:0;margin:0}ul.p li{padding:8px 0 8px 30px;position:relative;border-top:1px solid #ececea}ul.p li:first-child{border-top:0}
ul.p li:before{content:"";position:absolute;left:4px;top:11px;width:14px;height:14px;border:2px solid #151515;border-radius:4px}
.foot{color:#9a9a94;font-size:12px;margin-top:22px;text-align:center}
</style></head><body><div class="box">
<div class="top"><div><h1>${esc(c.name)}</h1><div class="sub">Ligação de CS · ${dia} às ${hora}${x.autor?` · ${esc(x.autor)}`:""}${k.contato_nome?` · falou com ${esc(k.contato_nome)}`:""}</div></div>
${at&&sd?`<span class="badge" style="background:${sd.c}">${sd.e} ${sd.t}</span>`:`<span class="badge" style="background:#6a6a64">${esc(CS_RES[x.resultado]||"")}</span>`}</div>
${x.resumo?`<h2>Resumo</h2><div class="res">${br(x.resumo)}</div>`:""}
${pend.length?`<h2>Pendências para a equipe</h2><ul class="p">${pend.map(p=>`<li>${esc(p)}</li>`).join("")}</ul>`:""}
${resp.length?`<h2>O que o cliente falou</h2>${resp.map(q=>{const r=x.respostas[q.id];return`<div class="q"><b>${esc(q.grupo)}${r.nota?` · ${esc(nota(r.nota))}`:""}</b><div class="n">${esc(q.texto)}</div>${r.texto?`<div>${br(r.texto)}</div>`:""}</div>`}).join("")}`:""}
${x.nps!=null?`<h2>Indicação</h2><div>Nota ${x.nps} de 10</div>`:""}
${x.obs?`<h2>Observações</h2><div>${br(x.obs)}</div>`:""}
${!at&&x.retorno_em?`<h2>Retorno</h2><div>${new Date(x.retorno_em).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}</div>`:""}
<div class="foot">2L Digital Hub · gerado pela AURIA em ${new Date().toLocaleDateString("pt-BR")}</div>
</div></body></html>`;
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([html],{type:"text/html"}));
  a.download=`CS - ${c.name.replace(/[\/:*?"<>|]/g,"")} - ${dia.replace(/\//g,"-")}.html`;
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}
const csNpsOk=s=>s==="otimo"||s==="bom";

/* ---------- Google Agenda: lembrete de "ligar de novo" ---------- */
const CS_AGENDA="criativo.2ldigitalhub@gmail.com";
const csAgendaOn=()=>{try{return localStorage.getItem("cs-agenda")!=="0"}catch(e){return true}};
const GW={token:null,exp:0,client:null,ok:null,err:null};
function csGToken(){
  return new Promise((res,rej)=>{
    if(GW.token&&Date.now()<GW.exp-60000)return res(GW.token);
    if(!(window.google&&google.accounts&&google.accounts.oauth2))return rej(new Error("Google não carregou"));
    GW.ok=r=>{GW.token=r.access_token;GW.exp=Date.now()+(+r.expires_in||3600)*1000;res(GW.token)};GW.err=rej;
    if(!GW.client)GW.client=google.accounts.oauth2.initTokenClient({client_id:CFG.GOOGLE_CLIENT_ID,scope:"https://www.googleapis.com/auth/calendar.events",login_hint:CS_AGENDA,
      callback:r=>{if(r.error)GW.err&&GW.err(r);else GW.ok&&GW.ok(r)},error_callback:e=>GW.err&&GW.err(e)});
    GW.client.requestAccessToken({prompt:""});
  });
}
async function csGcal(t,method,path,body){
  const r=await fetch("https://www.googleapis.com/calendar/v3/"+path,{method,headers:{Authorization:"Bearer "+t,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
  if(r.status===401)GW.token=null;
  if(!r.ok){let m="";try{m=(await r.json()).error.message}catch(e){}const er=new Error(m||"erro "+r.status);er.status=r.status;throw er}
  return r.status===204?null:r.json();
}
function csEvento(c,f,k){
  const ini=new Date(f.retorno_em),fim=new Date(ini.getTime()+15*60000),tel=csTel(k.contato_tel);
  const ev={summary:`📞 Ligar para ${c.name} (CS)`,
    description:[`${CS_RES[f.resultado]||""} na ligação de ${new Date().toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}.`,
      f.obs&&`Obs.: ${f.obs}`,k.contato_nome&&`Falar com: ${k.contato_nome}`,tel&&`WhatsApp: https://wa.me/${tel}`,`AURIA: ${location.origin}${location.pathname}`].filter(Boolean).join("\n"),
    start:{dateTime:ini.toISOString(),timeZone:"America/Sao_Paulo"},end:{dateTime:fim.toISOString(),timeZone:"America/Sao_Paulo"},
    reminders:{useDefault:false,overrides:[{method:"popup",minutes:10}]}};
  return ev}
async function csCriarEvento(t,c,f,k){const ev=csEvento(c,f,k);
  try{return(await csGcal(t,"POST",`calendars/${encodeURIComponent(CS_AGENDA)}/events`,ev)).id}
  catch(e){if(e.status!==404&&e.status!==403)throw e;   // conta escolhida não enxerga a agenda do criativo: põe na agenda dela
    return"primary:"+(await csGcal(t,"POST","calendars/primary/events",ev)).id}
}
async function csAtualizarEvento(t,id,c,f,k){
  const[cal,ev]=id.startsWith("primary:")?["primary",id.slice(8)]:[CS_AGENDA,id];
  try{await csGcal(t,"PATCH",`calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(ev)}`,csEvento(c,f,k));return id}
  catch(e){if(e.status!==404&&e.status!==410)throw e;return csCriarEvento(t,c,f,k)}   // apagaram o evento na agenda: cria de novo
}
async function csApagarEvento(t,id){
  const[cal,ev]=id.startsWith("primary:")?["primary",id.slice(8)]:[CS_AGENDA,id];
  try{await csGcal(t,"DELETE",`calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(ev)}`)}catch(e){if(e.status!==404&&e.status!==410)throw e}
}
const csFmtSeg=s=>`${Math.floor(s/60)}:${pad(Math.floor(s%60))}`;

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
  const ant=csSaudeAtual(c.id),s=csSituacao(c.id),hist=csDoCliente(c.id),fb=hist.filter(x=>x.resultado==="atendeu").length;
  const sit=s.col==="feito"?`Conversou em ${csDia(s.ult.criado_em)}`:s.col==="retornar"?`Ligar de novo${s.ult?.retorno_em?" "+csQuando(s.ult.retorno_em):""} (${s.tent} tentativa${s.tent>1?"s":""})`:"Falta ligar";
  const pend=String(ant?.pendencias||"").split("\n").filter(x=>x.trim());
  $("#csBox").innerHTML=`<div class="sechead"><h2>CS</h2><span class="count">${fb} conversa${fb===1?"":"s"} com feedback</span><div class="right"><button class="btn ghost small" id="csAbrir">Abrir CS do cliente</button></div></div>
    <div class="cs-res">
      <div><b>Saúde</b>${ant?`${csBadge(ant.saude)} <span style="color:var(--muted);font-size:12px">em ${csDia(ant.criado_em)}</span>`:"Ainda sem conversa"}</div>
      <div><b>${esc(csRodada()?.nome||"Rodada atual")}</b>${esc(sit)}</div>
      ${ant?.resumo?`<div style="grid-column:1/-1"><b>Resumo da última conversa</b>${esc(ant.resumo)}</div>`:""}
      ${pend.length?`<div style="grid-column:1/-1"><b>Pendências (o que a 2L precisa fazer)</b>${pend.map(esc).join("<br>")}</div>`:""}
    </div>`;
  $("#csAbrir").onclick=()=>{window.scrollTo(0,0);renderCSCliente(c.id)};
}
