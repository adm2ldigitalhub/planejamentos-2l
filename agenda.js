/* =================== AGENDA DE GRAVAÇÕES ===================
   - Aba Postagens > Agenda: semana ou mês, filtro por filmmaker, "Para agendar" (clientes em iniciação ainda sem data).
   - Ficha do cliente: seção "Gravações" com o combinado (data fixa ou frequência, dia preferido, observação, quem agenda)
     e o que a agenda mostra (próximas gravações e a frequência descoberta desde 1º de dezembro).
   - Iniciação: passo "Agenda de gravação" (feito quando o cliente já está na agenda).
   Os eventos vêm da função "agenda" do Supabase, que lê o Google Agenda de cada filmmaker (Ajustes > Agendas de gravação).
   O cliente é achado no título do evento pelo nome dele ou pelo "nome na agenda" da seção Gravações. */
// a agenda vale de 1º/12/2026 em diante (antes disso tem clientes antigos)
const GV_DESDE="2026-12-01";
const GV={dados:null,em:0,off:new Set(),modo:"semana",ref:null,carregando:null};
const GV_FREQ={semanal:"Toda semana",quinzenal:"A cada 15 dias",mensal:"Uma vez por mês",esporadico:"Esporádico (sem data fixa)"};
const GV_DIAS=["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
const gvTemVideo=c=>(+c.videos||0)>0||!!c.videos_unl;
// quem coloca na agenda: o Jhow, a não ser que esteja marcado Guilherme (quando ele resolve na reunião de onboarding)
const gvDe=c=>({resp:"jhow",...(c.gravacao||{})});
// já tem gravação marcada daqui para frente na agenda (conta como agendado mesmo sem marcar na ficha)
const gvNaAgenda=c=>{if(!GV.dados)return false;const h=isoDe(new Date());return gvDoCliente(c,GV.dados).some(e=>e.dataIso>=h)};
const gvAgendado=c=>!!gvDe(c).agendado||gvNaAgenda(c);

async function gvCarregar(force){
  if(GV.dados&&!force&&Date.now()-GV.em<3*60000)return GV.dados;
  if(GV.carregando&&!force)return GV.carregando;
  GV.carregando=(async()=>{
    if(store.demo){GV.dados=gvDemo()}
    else{const{data,error}=await store.sb.functions.invoke("agenda",{body:{dias:62,antes:120,force:!!force}});
      if(error){let m=error.message||"";try{const j=await error.context.json();if(j?.erro)m=j.erro}catch(_){}throw new Error(m)}
      if(data?.erro)throw new Error(data.erro);
      GV.dados={...data,pessoas:(data.pessoas||[]).map(p=>({...p,eventos:(p.eventos||[]).filter(e=>(e.dia?e.ini:isoDe(new Date(e.ini)))>=GV_DESDE)}))}}
    GV.em=Date.now();return GV.dados})();
  try{return await GV.carregando}finally{GV.carregando=null}}
function gvDemo(){
  const h=new Date();h.setHours(0,0,0,0);const cs=S.clients.filter(c=>!c.interno);const nm=i=>cs[i%Math.max(1,cs.length)]?.name||"Cliente";
  const ev=(d,hh,t)=>{const a=new Date(h.getTime()+d*864e5+hh*36e5);return{ini:a.toISOString(),fim:new Date(a.getTime()+2*36e5).toISOString(),dia:false,titulo:t,local:"Londrina"}};
  const serie=(dow,cada,hh,t,ini=-112)=>{const o=[];let d=ini;while((new Date(h.getTime()+d*864e5)).getDay()!==dow)d++;for(;d<60;d+=cada)o.push(ev(d,hh,t));return o};
  return{pessoas:[
    {nome:"Jhow",cor:"#257de0",ligada:true,eventos:[...serie(2,7,9,"Gravação "+nm(0)),...serie(4,14,14,"Gravação "+nm(2)),ev(1,15,"Reunião onboarding "+nm(3))]},
    {nome:"João",cor:"#00b894",ligada:true,eventos:[...serie(3,7,10,"Gravação "+nm(1)),...serie(5,28,8.5,"Gravação "+nm(4))]},
    {nome:"Lucas",cor:"#f47230",ligada:true,eventos:[ev(-30,9,"Gravação "+nm(5)),ev(-3,16,"Gravação "+nm(5)),ev(6,11,"Gravação "+nm(5))]}]}}
const gvTodos=a=>(a?.pessoas||[]).flatMap(p=>(p.eventos||[]).map(e=>({...e,p,dataIso:e.dia?e.ini:isoDe(new Date(e.ini))})));
const gvHora=e=>e.dia?"dia todo":new Date(e.ini).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});

/* ---------- qual cliente é cada evento ---------- */
const GV_COMUNS=new Set("de da do das dos e a o ltda me eireli epp sa s/a grupo loja lojas comercio veiculos veiculo imoveis imobiliaria auto autos motors multimarcas semijoias clinica studio estudio protecao veicular".split(" "));
function gvChaves(c){const g=gvDe(c),out=[];if(g.apelido)out.push(...String(g.apelido).split(",").map(semAc).filter(Boolean));
  const n=semAc(c.name).replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();if(n)out.push(n);
  const fortes=n.split(" ").filter(w=>w.length>=4&&!GV_COMUNS.has(w));if(fortes[0])out.push(fortes[0]);
  // outras palavras do nome que só esse cliente tem (ex.: "MILLER AUTOMECÂNICA" acha "AUTO MECÂNICA MILLER")
  const u=gvUnicas();for(const w of fortes.slice(1))if(w.length>=5&&u[w]===1)out.push(w);return[...new Set(out)]}
let gvUn=null,gvUnN=-1;
function gvUnicas(){if(gvUn&&gvUnN===S.clients.length)return gvUn;gvUn={};gvUnN=S.clients.length;
  for(const c of S.clients)for(const w of new Set(semAc(c.name).replace(/[^a-z0-9 ]/g," ").split(/\s+/)))if(w)gvUn[w]=(gvUn[w]||0)+1;return gvUn}
function gvClienteDo(e){const t=" "+semAc(e.titulo).replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ")+" ";
  let melhor=null,tam=0;for(const c of S.clients){for(const k of gvChaves(c))if(t.includes(" "+k+" ")&&k.length>tam){melhor=c;tam=k.length}}return melhor}
const gvDoCliente=(c,a)=>gvTodos(a).filter(e=>gvClienteDo(e)?.id===c.id).sort((x,y)=>x.ini.localeCompare(y.ini));

/* ---------- frequência descoberta na agenda ---------- */
function gvPadrao(evs){
  const hoje=isoDe(new Date()),pass=evs.filter(e=>e.dataIso<=hoje);if(evs.length<2)return null;
  const datas=[...new Set(evs.map(e=>e.dataIso))].sort();const ints=[];for(let i=1;i<datas.length;i++)ints.push((new Date(datas[i])-new Date(datas[i-1]))/864e5);
  const med=ints.slice().sort((a,b)=>a-b)[Math.floor(ints.length/2)]||0;
  const moda=arr=>{const n={};arr.forEach(x=>n[x]=(n[x]||0)+1);const o=Object.entries(n).sort((a,b)=>b[1]-a[1])[0];return o?{v:o[0],p:o[1]/arr.length}:null};
  const dow=moda(datas.map(d=>new Date(d+"T12:00").getDay())),hr=moda(evs.filter(e=>!e.dia).map(gvHora));
  const freq=med<=9?"semanal":med<=20?"quinzenal":med<=40?"mensal":"esporadico";
  const fixa=datas.length>=3&&dow.p>=.7&&freq!=="esporadico";
  return{freq,fixa,dia:fixa?+dow.v:null,hora:hr&&hr.p>=.6?hr.v:null,n:pass.length,ultimo:pass.length?pass[pass.length-1]:null}}
function gvPadraoTxt(p){if(!p)return"";
  if(p.fixa)return`${GV_FREQ[p.freq]}, ${GV_DIAS[p.dia].toLowerCase()}${p.hora?" às "+p.hora:""}`;
  return p.freq==="esporadico"?"Esporádico (sem dia fixo)":`${GV_FREQ[p.freq]}, sem dia fixo`}
function gvCombinadoTxt(g){if(!g.tipo&&!g.freq&&!g.prefere)return"";
  if(g.tipo==="fixa")return`${GV_FREQ[g.freq]||"Data fixa"}${g.dia!=null&&g.dia!==""?", "+GV_DIAS[+g.dia].toLowerCase():""}${g.hora?" às "+g.hora:""}`;
  return`${GV_FREQ[g.freq]||"Esporádico"}${g.prefere?" · prefere "+g.prefere:""}`}

/* ---------- modal: o combinado da gravação ---------- */
function gvModal(c,depois){
  const g={...gvDe(c)},fontes=(GV.dados?.pessoas||[]).map(p=>p.nome);const fm=[...new Set([...fontes,"Jhow","João","Lucas"])];
  const opt=(arr,v)=>arr.map(([k,t])=>`<option value="${esc(k)}" ${String(v??"")===String(k)?"selected":""}>${esc(t)}</option>`).join("");
  const w=modal(`<h2>Gravação · ${esc(c.name)}</h2>
    <p class="sub" style="margin:-8px 0 14px">O combinado com o cliente. O que já está no Google Agenda aparece sozinho na ficha.</p>
    <div class="grid2">
      <label class="field"><span>Quem coloca na agenda</span><select class="in" data-g="resp">${opt([["jhow","Jhow"],["guilherme","Guilherme (na reunião de onboarding)"]],g.resp)}</select></label>
      <label class="field"><span>Filmmaker</span><select class="in" data-g="filmmaker">${opt([["","—"],...fm.map(x=>[x,x])],g.filmmaker)}</select></label>
      <label class="field"><span>Tipo</span><select class="in" data-g="tipo">${opt([["","—"],["fixa","Data fixa"],["esporadica","Sem data fixa (esporádico)"]],g.tipo)}</select></label>
      <label class="field"><span>Frequência</span><select class="in" data-g="freq">${opt([["","—"],...Object.entries(GV_FREQ)],g.freq)}</select></label>
      <label class="field gv-fixa"><span>Dia da semana</span><select class="in" data-g="dia">${opt([["","—"],...GV_DIAS.map((d,i)=>[i,d])],g.dia)}</select></label>
      <label class="field gv-fixa"><span>Horário</span><input class="in" data-g="hora" type="time" value="${esc(g.hora||"")}"></label>
      <label class="field wide"><span>Dia e horário que o cliente prefere</span><input class="in" data-g="prefere" value="${esc(g.prefere||"")}" placeholder="Ex.: terças de manhã, nunca às sextas"></label>
      <label class="field wide"><span>Observação</span><textarea class="in" data-g="obs" rows="2" placeholder="Ex.: gravar com o dono, loja abre às 9h">${esc(g.obs||"")}</textarea></label>
      <label class="field wide"><span>Nome na agenda (se o título do evento não usar o nome do cliente)</span><input class="in" data-g="apelido" value="${esc(g.apelido||"")}" placeholder="Ex.: Forza, Miguel (separe por vírgula)"></label>
    </div>
    <label class="chk" style="margin-top:6px"><input type="checkbox" data-g="agendado" ${g.agendado?"checked":""}><span>Já está na agenda do filmmaker</span></label>
    <div class="foot"><button class="btn ghost" id="gvX">Cancelar</button><button class="btn primary" id="gvOk">Salvar</button></div>`);
  const tipo=$('[data-g="tipo"]',w),fixa=()=>w.querySelectorAll(".gv-fixa").forEach(x=>x.hidden=tipo.value!=="fixa");tipo.onchange=fixa;fixa();
  $("#gvX",w).onclick=()=>w.remove();
  $("#gvOk",w).onclick=()=>{const n={};w.querySelectorAll("[data-g]").forEach(i=>n[i.dataset.g]=i.type==="checkbox"?i.checked:i.value.trim());
    if(n.tipo!=="fixa"){n.dia="";n.hora=""}if(n.agendado&&!g.agendado)n.agendadoEm=isoDe(new Date());else if(n.agendado)n.agendadoEm=g.agendadoEm;
    c.gravacao=n;saveClientSoon(c);w.remove();toast("Gravação salva.");depois&&depois()}}

/* ---------- ficha: seção Gravações ---------- */
async function gvFicha(c){
  if(c.interno&&!gvTemVideo(c))return;if(!gvTemVideo(c)&&!c.gravacao)return;
  const onb=$("#onbBox"),pk=$("#pkgSec");if(!pk||$("#gvSec"))return;
  const sec=document.createElement("section");sec.className="sec";sec.id="gvSec";if(onb)onb.after(sec);else pk.before(sec);
  const g=gvDe(c),comb=gvCombinadoTxt(g),pode=coord();
  const pinta=(a,erro)=>{if(S.fichaId!==c.id||!sec.isConnected)return;
    const evs=a?gvDoCliente(c,a):[],hoje=isoDe(new Date()),prox=evs.filter(e=>e.dataIso>=hoje).slice(0,4),p=gvPadrao(evs);
    const ligadas=(a?.pessoas||[]).filter(x=>x.ligada).length;
    sec.innerHTML=`<div class="sechead"><h2>Gravações</h2><span class="count">${gvAgendado(c)?"na agenda":gvTemVideo(c)?"ainda não agendado":""}</span>${pode?`<div class="right"><button class="btn ghost small" id="gvEd">Editar combinado</button></div>`:""}</div>
      <div class="gv-ficha">
        <div class="gv-bloco"><h4>Combinado</h4>${comb?`<p class="gv-big">${esc(comb)}</p>`:`<p class="hint">Ainda não definido.</p>`}
          ${g.filmmaker?`<p class="hint">Filmmaker: <b>${esc(g.filmmaker)}</b></p>`:""}${g.resp?`<p class="hint">Quem agenda: ${g.resp==="jhow"?"Jhow":"Guilherme, na reunião de onboarding"}</p>`:""}
          ${g.obs?`<p class="hint">Obs.: ${esc(g.obs)}</p>`:""}</div>
        <div class="gv-bloco"><h4>Pela agenda</h4>${erro?`<p class="hint">Não foi possível ler a agenda: ${esc(erro)}</p>`:!a?`<p class="hint">Lendo a agenda…</p>`:!ligadas?`<p class="hint">As agendas dos filmmakers ainda não foram ligadas (Ajustes > Agendas de gravação).</p>`
          :`${p?`<p class="gv-big">${esc(gvPadraoTxt(p))}</p><p class="hint">${p.n} ${p.n===1?"gravação":"gravações"} desde 1º de dezembro${p.ultimo?` · última em ${brDate(p.ultimo.dataIso)}`:""}</p>`:`<p class="hint">${evs.length?"Só uma gravação na agenda, ainda não dá para saber a frequência.":"Nenhum evento com o nome do cliente desde 1º de dezembro."}</p>`}
            ${prox.length?`<ul class="gv-prox">${prox.map(e=>`<li><i style="background:${e.p.cor}"></i><b>${esc(cap(new Date(e.dataIso+"T12:00").toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"}).replace(".","")))}</b> ${esc(gvHora(e))} · ${esc(e.p.nome)}</li>`).join("")}</ul>`:evs.length?`<p class="hint">Nenhuma gravação marcada daqui para frente.</p>`:""}`}
        </div></div>`;
    const b=$("#gvEd",sec);if(b)b.onclick=()=>gvModal(c,()=>{sec.remove();gvFicha(c);if(typeof fichaOnb==="function")fichaOnb(c)})};
  pinta(null);
  const tinha=!!GV.dados;try{pinta(await gvCarregar());if(!tinha&&typeof fichaOnb==="function"&&S.fichaId===c.id)fichaOnb(c)}catch(e){pinta(null,e.message||String(e))}}
const gvFichaOrig=renderFicha;
renderFicha=function(){const r=gvFichaOrig.apply(this,arguments);const c=S.clients.find(x=>x.id===S.fichaId);if(c&&S.view==="ficha")gvFicha(c);return r};

/* ---------- iniciação: passo "Agenda de gravação" ---------- */
const gvPassosOrig=onbPassos;
onbPassos=function(c){const out=gvPassosOrig(c);if(!coord()||!gvTemVideo(c)||c.interno)return out;
  const g=gvDe(c),comb=gvCombinadoTxt(g);
  out.push({k:"gravacao",t:"Agenda de gravação",ok:gvAgendado(c),
    info:gvAgendado(c)?(comb||"Na agenda")+(g.filmmaker?" · "+g.filmmaker:""):[g.resp==="jhow"?"Jhow agenda":g.resp==="guilherme"?"Guilherme agenda na reunião":"",comb||"definir dia e frequência"].filter(Boolean).join(" · "),
    acao:"Definir gravação"});return out};
document.addEventListener("click",e=>{const b=e.target.closest?.('[data-onb="gravacao"]');if(!b)return;const c=S.clients.find(x=>x.id===S.fichaId);
  if(c)gvModal(c,()=>{$("#gvSec")?.remove();renderFicha()})});

/* ---------- aba Agenda ---------- */
GL_GRUPOS.postagens.views.push("agenda");
{const it=GL_GRUPOS.postagens.itens;GL_GRUPOS.postagens.itens=()=>{const l=it();return l.length?[...l,["agenda","Agenda",()=>renderAgenda()]]:l}}
const gvSegunda=d=>{const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x};
async function renderAgenda(force){
  flushTimers();S.view="agenda";S.fichaId=null;renderTop();$("#layer").innerHTML="";
  const m=$("#main");if(!GV.ref)GV.ref=gvSegunda(new Date());
  m.innerHTML=`${store.demo?`<div class="banner">Modo demonstração: a agenda é de exemplo.</div>`:""}
    <div class="listhead"><div class="grow"><h1>Agenda de gravações</h1><p class="sub" id="gvSub">Lendo as agendas…</p></div>
      <div class="seg"><button data-gm="semana" aria-pressed="${GV.modo==="semana"}">Semana</button><button data-gm="mes" aria-pressed="${GV.modo==="mes"}">Mês</button></div>
      <button class="btn ghost" id="gvAtual">Atualizar</button></div>
    <div id="gvCorpo"><div class="loading">Carregando…</div></div>`;
  m.querySelectorAll("[data-gm]").forEach(b=>b.onclick=()=>{GV.modo=b.dataset.gm;if(GV.modo==="mes"){const r=new Date(GV.ref);GV.ref=new Date(r.getFullYear(),r.getMonth(),1)}else GV.ref=gvSegunda(GV.ref.getMonth()===new Date().getMonth()?new Date():GV.ref);renderAgenda()});
  $("#gvAtual").onclick=()=>renderAgenda(true);
  let a;try{a=await gvCarregar(force)}catch(e){if(S.view==="agenda")$("#gvCorpo").innerHTML=`<div class="empty"><strong>Não foi possível ler a agenda</strong>${esc(e.message||e)}</div>`;return}
  if(S.view!=="agenda")return;
  const ps=a.pessoas||[],lig=ps.filter(p=>p.ligada);
  $("#gvSub").textContent=lig.length?`${lig.map(p=>p.nome).join(", ")} · atualizado ${new Date(GV.em).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}${ps.some(p=>p.erro)?" · "+ps.filter(p=>p.erro).map(p=>p.nome+": "+p.erro).join("; "):""}`:"Nenhuma agenda ligada ainda";
  if(!lig.length){$("#gvCorpo").innerHTML=`<div class="empty"><strong>As agendas ainda não foram ligadas</strong>${S.admin?`Em Ajustes > Agendas de gravação, cole o "Endereço secreto no formato iCal" de cada filmmaker.`:"Peça para o administrador ligar as agendas dos filmmakers."}</div>`;return}
  const evs=gvTodos(a).filter(e=>!GV.off.has(e.p.nome));
  const chips=`<div class="gv-chips">${lig.map(p=>`<button class="gv-chip ${GV.off.has(p.nome)?"off":""}" data-p="${esc(p.nome)}"><i style="background:${p.cor}"></i>${esc(p.nome)}</button>`).join("")}</div>`;
  const hoje=isoDe(new Date());
  const evBtn=(e,curto)=>{const c=gvClienteDo(e);return`<button class="gv-ev" data-ev="${esc(e.ini+"|"+e.p.nome+"|"+e.titulo)}" style="--c:${e.p.cor}"><small>${esc(gvHora(e))}${curto?"":" · "+esc(e.p.nome)}</small><b>${esc(c?c.name:e.titulo)}</b>${c&&!curto?`<span>${esc(e.titulo)}</span>`:""}</button>`};
  let corpo="",titulo="";
  if(GV.modo==="semana"){
    const dias=[...Array(7)].map((_,i)=>isoDe(new Date(GV.ref.getTime()+i*864e5+36e5)));
    titulo=`${new Date(dias[0]+"T12:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short"})} a ${new Date(dias[6]+"T12:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short"})}`;
    corpo=`<div class="gv-sem">${dias.map(d=>{const l=evs.filter(e=>e.dataIso===d).sort((x,y)=>x.ini.localeCompare(y.ini));
      return`<div class="gv-dia ${d===hoje?"hoje":""} ${d<hoje?"passado":""}"><h4>${esc(cap(new Date(d+"T12:00").toLocaleDateString("pt-BR",{weekday:"short"}).replace(".","")))} <span>${d.slice(8)}/${d.slice(5,7)}</span></h4>
        ${l.map(e=>evBtn(e)).join("")||`<p class="gv-livre">livre</p>`}</div>`}).join("")}</div>`;
  }else{
    const r=GV.ref,ini=gvSegunda(new Date(r.getFullYear(),r.getMonth(),1));titulo=cap(r.toLocaleDateString("pt-BR",{month:"long",year:"numeric"}));
    const cels=[...Array(42)].map((_,i)=>isoDe(new Date(ini.getTime()+i*864e5+36e5)));
    corpo=`<div class="gv-mes"><div class="gv-mcab">${["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map(x=>`<span>${x}</span>`).join("")}</div><div class="gv-mgrid">${cels.map(d=>{
      const l=evs.filter(e=>e.dataIso===d).sort((x,y)=>x.ini.localeCompare(y.ini)),fora=+d.slice(5,7)!==r.getMonth()+1;
      return`<div class="gv-mcel ${fora?"fora":""} ${d===hoje?"hoje":""}"><b>${+d.slice(8)}</b>${l.slice(0,3).map(e=>evBtn(e,true)).join("")}${l.length>3?`<button class="gv-mais" data-dia="${d}">+${l.length-3}</button>`:""}</div>`}).join("")}</div></div>`}
  // para agendar: clientes com vídeo em iniciação (ou sem agenda) que ainda não estão na agenda
  const fila=coord()?S.clients.filter(c=>!c.interno&&gvTemVideo(c)&&live(c)&&!gvAgendado(c)&&(stOf(c)==="onboarding"||c.gravacao?.resp)):[];
  $("#gvCorpo").innerHTML=`<div class="gv-nav"><button class="btn ghost small" data-nav="-1" aria-label="Anterior">‹</button><button class="btn ghost small" data-nav="0">Hoje</button><button class="btn ghost small" data-nav="1" aria-label="Próximo">›</button><h3>${esc(titulo)}</h3>${chips}</div>
    ${corpo}
    ${fila.length?`<section class="hx-card" style="margin-top:16px"><header><h3>Para agendar</h3><span class="count">${fila.length}</span></header><div class="gv-fila">${fila.map(c=>{const g=gvDe(c);
      return`<button class="gv-fi" data-c="${c.id}"><b>${esc(c.name)}</b><small>${esc([g.resp==="jhow"?"Jhow agenda":g.resp==="guilherme"?"Guilherme agenda na reunião":"quem agenda: a definir",gvCombinadoTxt(g)||g.prefere||""].filter(Boolean).join(" · "))}</small></button>`}).join("")}</div></section>`:""}`;
  const C=$("#gvCorpo");
  C.querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>{const n=+b.dataset.nav;
    if(!n)GV.ref=GV.modo==="mes"?new Date(new Date().getFullYear(),new Date().getMonth(),1):gvSegunda(new Date());
    else if(GV.modo==="mes")GV.ref=new Date(GV.ref.getFullYear(),GV.ref.getMonth()+n,1);else GV.ref=new Date(GV.ref.getTime()+n*7*864e5);renderAgenda()});
  C.querySelectorAll(".gv-chip").forEach(b=>b.onclick=()=>{const n=b.dataset.p;GV.off.has(n)?GV.off.delete(n):GV.off.add(n);if(GV.off.size>=lig.length)GV.off.clear();renderAgenda()});
  C.querySelectorAll(".gv-ev").forEach(b=>b.onclick=()=>{const e=evs.find(x=>x.ini+"|"+x.p.nome+"|"+x.titulo===b.dataset.ev);if(e)gvEvModal(e)});
  C.querySelectorAll(".gv-mais").forEach(b=>b.onclick=()=>{GV.modo="semana";GV.ref=gvSegunda(new Date(b.dataset.dia+"T12:00"));renderAgenda()});
  C.querySelectorAll(".gv-fi").forEach(b=>b.onclick=()=>{const c=S.clients.find(x=>x.id===b.dataset.c);if(c)gvModal(c,()=>renderAgenda())});
}
function gvEvModal(e){const c=gvClienteDo(e),g=c?gvDe(c):{};
  const w=modal(`<h2>${esc(e.titulo)}</h2>
    <p class="sub" style="margin:-8px 0 12px"><i class="gv-dot" style="background:${e.p.cor}"></i>${esc(e.p.nome)} · ${esc(cap(new Date(e.dataIso+"T12:00").toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"})))} · ${esc(gvHora(e))}${e.dia?"":" às "+new Date(e.fim).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</p>
    ${e.local?`<p class="hint">Local: ${esc(e.local)}</p>`:""}
    ${c?`<p class="hint">Cliente: <b>${esc(c.name)}</b>${gvCombinadoTxt(g)?` · combinado: ${esc(gvCombinadoTxt(g))}`:""}${g.obs?`<br>Obs.: ${esc(g.obs)}`:""}</p>`:`<p class="hint">Nenhum cliente reconhecido no título. Na ficha do cliente, em Gravações, dá para colocar o "nome na agenda".</p>`}
    <div class="foot">${c&&(canClients()||can("planejamentos"))?`<button class="btn ghost" id="gvAbrir">Abrir cliente</button>`:""}<button class="btn primary" id="gvF">Fechar</button></div>`);
  $("#gvF",w).onclick=()=>w.remove();
  const ab=$("#gvAbrir",w);if(ab)ab.onclick=()=>{w.remove();window.scrollTo(0,0);if(canClients())openFicha(c.id);else openClient(c.id)}}
// a agenda do Início usa os mesmos dados (um carregamento só)
if(typeof agAgenda==="function"){agAgenda=async function(force){const a=await gvCarregar(force);const hoje=isoDe(new Date());
  return{...a,pessoas:(a.pessoas||[]).map(p=>({...p,eventos:(p.eventos||[]).filter(e=>(e.dia?e.ini:isoDe(new Date(e.ini)))>=hoje)}))}}}
