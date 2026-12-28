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
    {nome:"Alemão",cor:"#00b894",ligada:true,eventos:[...serie(3,7,10,"Gravação "+nm(1)),...serie(5,28,8.5,"Gravação "+nm(4))]},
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
// memória curta (só durante o desenho de uma tela): as palavras de cada cliente e o cliente de cada título são calculados uma vez só,
// em vez de milhares de vezes (a lista de Clientes e a Agenda ficavam travadas 1 a 3 s por isso); some sozinha no fim do desenho
let gvMemo=null;
function gvMemoria(){if(!gvMemo){gvMemo={lista:S.clients.map(c=>({c,k:gvChaves(c)})),tit:new Map()};setTimeout(()=>{gvMemo=null},0)}return gvMemo}
function gvClienteDo(e){const M=gvMemoria();if(M.tit.has(e.titulo))return M.tit.get(e.titulo);
  const t=" "+semAc(e.titulo).replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ")+" ";
  let melhor=null,tam=0;for(const{c,k:ks}of M.lista){for(const k of ks)if(t.includes(" "+k+" ")&&k.length>tam){melhor=c;tam=k.length}}
  M.tit.set(e.titulo,melhor);return melhor}
const gvDoCliente=(c,a)=>gvTodos(a).filter(e=>gvClienteDo(e)?.id===c.id).sort((x,y)=>x.ini.localeCompare(y.ini));
// filmmaker de cada cliente pela agenda: quem tem mais eventos com o nome do cliente (id do ClickUp)
let gvFilmMapa=null,gvFilmEm=-1;
function gvFilmDoCliente(cid,k){
  if(!GV.dados)return null;
  if(gvFilmEm!==GV.em){gvFilmEm=GV.em;const n={};
    for(const e of gvTodos(GV.dados)){const c=gvClienteDo(e);if(!c)continue;const m=(n[c.id]=n[c.id]||{});m[e.p.nome]=(m[e.p.nome]||0)+1}
    gvFilmMapa=Object.fromEntries(Object.entries(n).map(([id,m])=>[id,Object.entries(m).sort((a,b)=>b[1]-a[1])[0][0]]))}
  const nome=gvFilmMapa[cid];if(!nome)return null;
  return(k.papeis.filmmaker||[]).find(id=>cuoMesmo(cuoNm(k,id),nome))||null}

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
  const g={...gvDe(c)},fontes=(GV.dados?.pessoas||[]).map(p=>p.nome);const fm=[...new Set([...fontes,"Jhow","Alemão","Lucas"])];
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
// horários de gravação (para mostrar o que está livre): Ajustes da agenda, botão "Horários" na aba
// janelas de gravação: o padrão de hoje é 9h às 12h, 14h às 16h e 16h às 18h (segunda a sexta)
const GV_CFG_PADRAO={janelas:"09:00-12:00, 14:00-16:00, 16:00-18:00",sabado:""};
const gvCfg=()=>{const k=S.settings?.agendaCfg||{};return{janelas:k.janelas??GV_CFG_PADRAO.janelas,sabado:k.janelas!=null?(k.sabado||""):GV_CFG_PADRAO.sabado}};
const gvMin=h=>{const[a,b]=h.split(":").map(Number);return a*60+b};
const gvJan=t=>String(t||"").split(/[,;]+/).map(x=>x.trim().match(/^(\d{1,2}):?(\d{2})?\s*(?:-|a|às|até)\s*(\d{1,2}):?(\d{2})?$/)).filter(Boolean)
  .map(m=>{const h=`${m[1].padStart(2,"0")}:${m[2]||"00"}`,f=`${m[3].padStart(2,"0")}:${m[4]||"00"}`;return{h,dur:gvMin(f)-gvMin(h)}}).filter(j=>j.dur>0).sort((x,y)=>x.h.localeCompare(y.h));
const gvJanTxt=l=>l.map(j=>{const f=gvMin(j.h)+j.dur;return`${j.h}-${String(Math.floor(f/60)).padStart(2,"0")}:${String(f%60).padStart(2,"0")}`}).join(", ");
const gvJanelasDo=d=>{const w=new Date(d+"T12:00").getDay(),k=gvCfg();return w===0?[]:gvJan(w===6?k.sabado:k.janelas)};
const gvLista=t=>String(t||"").split(/[,\s]+/).map(x=>x.trim()).filter(x=>/^\d{1,2}:\d{2}$/.test(x)).map(x=>x.padStart(5,"0")).sort();

const gvMs=(d,h)=>new Date(`${d}T${h}:00`).getTime();
// quem está livre num horário (sem evento que cruze o intervalo). Eventos de dia inteiro não bloqueiam.
function gvLivres(a,d,h,dur,pessoas){const ini=gvMs(d,h),fim=ini+dur*60000;
  return pessoas.filter(p=>!(p.eventos||[]).some(e=>!e.dia&&new Date(e.ini).getTime()<fim&&new Date(e.fim).getTime()>ini))}
function gvDurDo(c){if(!c||!GV.dados)return 0;const l=gvDoCliente(c,GV.dados).filter(e=>!e.dia).map(e=>Math.round((new Date(e.fim)-new Date(e.ini))/60000)).filter(x=>x>0&&x<=600).sort((a,b)=>a-b);return l.length?l[Math.floor(l.length/2)]:0}
function gvConflito(p,ini,fim){return(p?.eventos||[]).find(e=>!e.dia&&new Date(e.ini).getTime()<fim&&new Date(e.fim).getTime()>ini)}

async function renderAgenda(force){
  flushTimers();S.view="agenda";S.fichaId=null;renderTop();$("#layer").innerHTML="";
  const m=$("#main");if(!GV.ref)GV.ref=gvSegunda(new Date());
  const pode=coord();
  m.innerHTML=`${store.demo?`<div class="banner">Modo demonstração: a agenda é de exemplo.</div>`:""}
    <div class="listhead"><div class="grow"><h1>Agenda de gravações</h1><p class="sub" id="gvSub">Lendo as agendas…</p></div>
      <div class="seg seg-modo"><button data-gm="semana" aria-pressed="${GV.modo==="semana"}">Semana</button><button data-gm="mes" aria-pressed="${GV.modo==="mes"}">Mês</button></div>
      <button class="btn ghost" id="gvAtual">Atualizar</button>${S.admin?`<button class="btn ghost" id="gvHor">Horários</button>`:""}${pode?`<button class="btn primary" id="gvNovo">+ Marcar gravação</button>`:""}</div>
    <div id="gvCorpo">${GV.dados&&!force?"":`<div class="gv-carga"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>`}</div>`;
  m.querySelectorAll("[data-gm]").forEach(b=>b.onclick=()=>{GV.modo=b.dataset.gm;if(GV.modo==="mes"){const r=new Date(GV.ref);GV.ref=new Date(r.getFullYear(),r.getMonth(),1)}else GV.ref=gvSegunda(GV.ref.getMonth()===new Date().getMonth()?new Date():GV.ref);renderAgenda()});
  $("#gvAtual").onclick=()=>renderAgenda(true);
  const nb=$("#gvNovo");if(nb)nb.onclick=()=>gvMarcar({});
  const hb=$("#gvHor");if(hb)hb.onclick=gvHorariosModal;
  if(GV.dados&&!force)gvPintar(GV.dados);   // mostra na hora o que já tem; se estiver velho, atualiza por trás
  let a;try{a=await gvCarregar(force)}catch(e){if(S.view==="agenda")$("#gvCorpo").innerHTML=`<div class="empty"><strong>Não foi possível ler a agenda</strong>${esc(e.message||e)}</div>`;return}
  if(S.view==="agenda")gvPintar(a);
}
function gvPintar(a){
  const C=$("#gvCorpo");if(!C)return;
  const ps=a.pessoas||[],lig=ps.filter(p=>p.ligada),pode=coord();
  const sub=$("#gvSub");if(sub)sub.textContent=lig.length?`${lig.map(p=>p.nome).join(", ")} · atualizado às ${new Date(GV.em).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}${ps.some(p=>p.erro)?" · "+ps.filter(p=>p.erro).map(p=>p.nome+": "+p.erro).join("; "):""}`:"Nenhuma agenda ligada ainda";
  if(!lig.length){C.innerHTML=`<div class="empty"><strong>As agendas ainda não foram ligadas</strong>${S.admin?`Em Ajustes > Agendas de gravação, cole o "Endereço secreto no formato iCal" de cada filmmaker.`:"Peça para o administrador ligar as agendas dos filmmakers."}</div>`;return}
  const vis=lig.filter(p=>!GV.off.has(p.nome));
  const todos=gvTodos(a),hoje=isoDe(new Date()),agora=Date.now(),dur=+gvCfg().duracao||60;
  // período visível
  let dias,titulo;
  if(GV.modo==="semana"){dias=[...Array(7)].map((_,i)=>isoDe(new Date(GV.ref.getTime()+i*864e5+36e5)));
    titulo=`${new Date(dias[0]+"T12:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short"})} a ${new Date(dias[6]+"T12:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short"})}`}
  else{const r=GV.ref;titulo=cap(r.toLocaleDateString("pt-BR",{month:"long",year:"numeric"}));const ini=gvSegunda(new Date(r.getFullYear(),r.getMonth(),1));dias=[...Array(42)].map((_,i)=>isoDe(new Date(ini.getTime()+i*864e5+36e5)))}
  const noMes=d=>GV.modo==="semana"||+d.slice(5,7)===GV.ref.getMonth()+1;
  const doPeriodo=todos.filter(e=>dias.includes(e.dataIso)&&noMes(e.dataIso));
  const evs=doPeriodo.filter(e=>!GV.off.has(e.p.nome));
  const chips=`<div class="gv-chips">${lig.map(p=>{const n=doPeriodo.filter(e=>e.p.nome===p.nome).length;return`<button class="gv-chip ${GV.off.has(p.nome)?"off":""}" data-p="${esc(p.nome)}" aria-pressed="${!GV.off.has(p.nome)}"><i style="background:${p.cor}"></i>${esc(p.nome)}<b>${n}</b></button>`}).join("")}<span class="gv-tot">${evs.length} ${evs.length===1?"gravação":"gravações"} ${GV.modo==="semana"?"na semana":"no mês"}</span></div>`;
  const nomeEv=e=>{const c=gvClienteDo(e);return c?c.name:e.titulo};
  // nome curto para caber lado a lado: primeira palavra; se outro cliente começa igual, primeira + última
  const curto=e=>{const c=gvClienteDo(e),n=(c?c.name:e.titulo).trim(),w=n.split(/\s+/);if(w.length<2)return n;
    const igual=S.clients.filter(x=>x!==c&&semAc(x.name).split(/\s+/)[0]===semAc(w[0])).length;return igual?w[0]+" "+w[w.length-1]:w[0]};
  const chip=(e,comHora,abrev)=>`<button class="gv-ev" data-ev="${esc(e.ini+"|"+e.p.nome+"|"+e.titulo)}" style="--c:${e.p.cor}" data-tip="${esc(nomeEv(e)+" · "+e.p.nome+" · "+gvHora(e))}">${comHora?`<small>${esc(gvHora(e))}</small>`:""}<b>${esc(abrev?curto(e):nomeEv(e))}</b></button>`;
  let corpo="";
  if(GV.modo==="semana"){
    // como o Google Agenda: eixo de horas, cada evento na altura do horário e com a altura da duração; o que se cruza fica lado a lado
    const dSem=dias.filter(d=>new Date(d+"T12:00").getDay()!==0||evs.some(e=>e.dataIso===d));   // domingo só se tiver algo
    const tim=evs.filter(e=>!e.dia),diaTodo=evs.filter(e=>e.dia);
    const minDe=iso=>{const x=new Date(iso);return x.getHours()*60+x.getMinutes()};
    let h0=8,h1=19;tim.forEach(e=>{if(dSem.includes(e.dataIso)){h0=Math.min(h0,Math.floor(minDe(e.ini)/60));const f=isoDe(new Date(e.fim))!==e.dataIso?24*60:minDe(e.fim);h1=Math.max(h1,Math.ceil(f/60))}});
    const H=52,px=m=>(m-h0*60)*H/60;
    const cab=dSem.map(d=>{const n=evs.filter(e=>e.dataIso===d).length;return`<div class="gv-th ${d===hoje?"hoje":""}"><span>${esc(cap(new Date(d+"T12:00").toLocaleDateString("pt-BR",{weekday:"short"}).replace(".","")))}</span><b>${+d.slice(8)}</b>${n?`<em>${n}</em>`:""}</div>`}).join("");
    const colunas=dSem.map(d=>{
      const its=tim.filter(e=>e.dataIso===d).map(e=>{const a0=minDe(e.ini),f=isoDe(new Date(e.fim))!==d?24*60:Math.max(a0+15,minDe(e.fim));return{e,a:a0,f}});
      if(pode&&d>=hoje)for(const j of gvJanelasDo(d)){const ini=gvMs(d,j.h);if(ini<agora)continue;const lv=gvLivres(a,d,j.h,j.dur,vis);if(lv.length)its.push({livre:lv,j,a:gvMin(j.h),f:gvMin(j.h)+j.dur})}
      // agrupa o que se cruza e divide a largura em colunas
      its.sort((x,y)=>x.a-y.a||(x.livre?1:0)-(y.livre?1:0)||y.f-x.f);
      let grupo=[],fimG=-1;const grupos=[];
      for(const it of its){if(it.a>=fimG&&grupo.length){grupos.push(grupo);grupo=[]}grupo.push(it);fimG=Math.max(fimG,it.f)}if(grupo.length)grupos.push(grupo);
      for(const g of grupos){const cols=[];for(const it of g){let c=cols.findIndex(f=>f<=it.a);if(c<0){c=cols.length;cols.push(0)}cols[c]=it.f;it.c=c}g.forEach(it=>it.n=cols.length)}
      const hm=m=>`${Math.floor(m/60)}${m%60?":"+String(m%60).padStart(2,"0"):"h"}`;
      const blocos=its.map(it=>{const st=`top:${px(it.a)}px;height:${Math.max(18,px(it.f)-px(it.a)-2)}px;left:calc(${it.c}*100%/${it.n});width:calc(100%/${it.n} - 3px)`;
        if(it.livre)return`<button class="gv-livre" style="${st}" data-livre="${d}|${it.j.h}|${esc(it.livre[0].nome)}|${it.j.dur}" data-tip="${esc("Livre: "+it.livre.map(p=>p.nome).join(", ")+" · clique para marcar")}"><b>+ Livre</b><span>${it.livre.map(p=>`<i style="background:${p.cor}"></i>`).join("")}</span></button>`;
        const e=it.e;
        return`<button class="gv-bl" style="${st};--c:${e.p.cor}" data-ev="${esc(e.ini+"|"+e.p.nome+"|"+e.titulo)}" data-tip="${esc(nomeEv(e)+" · "+e.p.nome+" · "+hm(it.a)+"–"+hm(it.f)+(e.local?" · "+e.local:""))}"><b>${esc(it.n>=3?curto(e):nomeEv(e))}</b><small>${hm(it.a)}–${hm(it.f)}</small></button>`}).join("");
      const agoraL=d===hoje?(()=>{const m=new Date().getHours()*60+new Date().getMinutes();return m>=h0*60&&m<=h1*60?`<i class="gv-agora" style="top:${px(m)}px"></i>`:""})():"";
      return`<div class="gv-col ${d===hoje?"hoje":""} ${d<hoje?"passado":""}">${blocos}${agoraL}</div>`}).join("");
    const horas=[...Array(h1-h0)].map((_,i)=>`<span style="top:${i*H}px">${h0+i}h</span>`).join("");
    corpo=`<div class="gv-g" style="--n:${dSem.length};--H:${H}px">
      <div class="gv-gtop"><div></div>${cab}</div>
      ${diaTodo.some(e=>dSem.includes(e.dataIso))?`<div class="gv-gtop gv-gdia"><div>Dia todo</div>${dSem.map(d=>`<div>${diaTodo.filter(e=>e.dataIso===d).map(e=>chip(e,false)).join("")}</div>`).join("")}</div>`:""}
      <div class="gv-gcorpo" style="height:${(h1-h0)*H}px"><div class="gv-horas">${horas}</div>${colunas}</div></div>
    <p class="hint gv-leg">${pode?`<b>+ Livre</b> = janela de gravação sem nada marcado (as bolinhas mostram quem está livre). Clique para marcar ali.`:"Cada cor é um filmmaker."}</p>`;
  }else{
    corpo=`<div class="gv-mes"><div class="gv-mcab">${["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map(x=>`<span>${x}</span>`).join("")}</div><div class="gv-mgrid">${dias.map(d=>{
      const l=evs.filter(e=>e.dataIso===d).sort((x,y)=>x.ini.localeCompare(y.ini)),fora=!noMes(d);
      return`<div class="gv-mcel ${fora?"fora":""} ${d===hoje?"hoje":""}"><b>${+d.slice(8)}${l.length&&!fora?`<em>${l.length}</em>`:""}</b>${fora?"":l.slice(0,3).map(e=>chip(e,true)).join("")}${!fora&&l.length>3?`<button class="gv-mais" data-dia="${d}">+${l.length-3} (ver semana)</button>`:""}</div>`}).join("")}</div></div>`}
  const fila=pode?S.clients.filter(c=>!c.interno&&gvTemVideo(c)&&live(c)&&!gvAgendado(c)&&(stOf(c)==="onboarding"||c.gravacao?.resp)):[];
  C.innerHTML=`<div class="gv-nav"><button class="btn ghost small" data-nav="-1" aria-label="Anterior">‹</button><button class="btn ghost small" data-nav="0">Hoje</button><button class="btn ghost small" data-nav="1" aria-label="Próximo">›</button><h3>${esc(titulo)}</h3>${chips}</div>
    ${corpo}
    ${fila.length?`<section class="hx-card" style="margin-top:16px"><header><h3>Para agendar</h3><span class="count">${fila.length}</span></header><div class="gv-fila">${fila.map(c=>{const g=gvDe(c);
      return`<div class="gv-fi"><b>${esc(c.name)}</b><small>${esc([g.resp==="guilherme"?"Guilherme agenda na reunião":"Jhow agenda",gvCombinadoTxt(g)||g.prefere||""].filter(Boolean).join(" · "))}</small>
        <div class="gv-fi-b"><button class="btn primary small" data-marcar="${c.id}">Marcar</button><button class="btn ghost small" data-comb="${c.id}">Combinado</button></div></div>`}).join("")}</div></section>`:""}`;
  C.querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>{const n=+b.dataset.nav;
    if(!n)GV.ref=GV.modo==="mes"?new Date(new Date().getFullYear(),new Date().getMonth(),1):gvSegunda(new Date());
    else if(GV.modo==="mes")GV.ref=new Date(GV.ref.getFullYear(),GV.ref.getMonth()+n,1);else GV.ref=new Date(GV.ref.getTime()+n*7*864e5);gvPintar(a);window.scrollTo({top:0})});
  C.querySelectorAll(".gv-chip").forEach(b=>b.onclick=()=>{const n=b.dataset.p;
    // primeiro clique: só esse filmmaker; clicar de novo nele: todos
    if(!GV.off.size)lig.forEach(p=>{if(p.nome!==n)GV.off.add(p.nome)});else if(GV.off.has(n))GV.off.delete(n);else GV.off.add(n);
    if(GV.off.size>=lig.length)GV.off.clear();gvPintar(a)});
  C.querySelectorAll(".gv-ev,.gv-bl").forEach(b=>b.onclick=()=>{const e=evs.find(x=>x.ini+"|"+x.p.nome+"|"+x.titulo===b.dataset.ev);if(e)gvEvModal(e)});
  C.querySelectorAll(".gv-mais").forEach(b=>b.onclick=()=>{GV.modo="semana";GV.ref=gvSegunda(new Date(b.dataset.dia+"T12:00"));renderAgenda()});
  C.querySelectorAll("[data-livre]").forEach(b=>b.onclick=()=>{const[d,h,f,du]=b.dataset.livre.split("|");gvMarcar({data:d,hora:h,filmmaker:f,dur:+du})});
  C.querySelectorAll("[data-marcar]").forEach(b=>b.onclick=()=>gvMarcar({cliente:b.dataset.marcar}));
  C.querySelectorAll("[data-comb]").forEach(b=>b.onclick=()=>{const c=S.clients.find(x=>x.id===b.dataset.comb);if(c)gvModal(c,()=>gvPintar(GV.dados))});
}

/* ---------- marcar gravação (vai direto para o Google Agenda do filmmaker) ---------- */
function gvOcorrencias(d,rep,vezes){const out=[d];if(!rep)return out;
  // todo mês: igual ao Google Agenda, pula os meses que não têm o dia (ex.: 31 não cai em fevereiro)
  for(let i=1;out.length<vezes;i++){const x=new Date(d+"T12:00"),dia=x.getDate();if(rep==="mes"){x.setMonth(x.getMonth()+i);if(x.getDate()!==dia)continue}else x.setDate(dia+i*(+rep));out.push(isoDe(x))}return out}
function gvLinkGoogle(o){   // plano B: abre o Google Agenda já preenchido, com o filmmaker convidado
  const f=x=>new Date(x).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
  const rr=o.rep?`RRULE:FREQ=${o.rep==="mes"?"MONTHLY":"WEEKLY"}${o.rep==="mes"?"":`;INTERVAL=${Math.round(o.rep/7)}`};COUNT=${o.vezes}`:"";
  const u=new URLSearchParams({action:"TEMPLATE",text:o.titulo,dates:`${f(o.ini)}/${f(o.fim)}`,details:(o.obs||"")+"\n\nMarcado pela AURIA",location:o.local||"",ctz:"America/Sao_Paulo"});
  if(o.email)u.set("add",o.email);if(rr)u.set("recur",rr);return"https://calendar.google.com/calendar/render?"+u}
function gvMarcar(pre){
  const a=GV.dados||{pessoas:[]},lig=(a.pessoas||[]).filter(p=>p.ligada);
  const cs=S.clients.filter(c=>!c.interno&&(live(c)||c.id===pre.cliente)).sort((x,y)=>(gvTemVideo(y)-gvTemVideo(x))||x.name.localeCompare(y.name,"pt-BR"));
  const c0=S.clients.find(x=>x.id===pre.cliente),g0=c0?gvDe(c0):{};
  const k=gvCfg(),hoje=isoDe(new Date());
  const d0=pre.data||hoje,h0=pre.hora||g0.hora||gvJan(k.janelas)[0]?.h||"09:00",f0=pre.filmmaker||g0.filmmaker||lig[0]?.nome||"";
  const rep0=g0.freq==="semanal"?"7":g0.freq==="quinzenal"?"14":g0.freq==="mensal"?"mes":"";
  const opt=(arr,v)=>arr.map(([kk,t])=>`<option value="${esc(kk)}" ${String(v)===String(kk)?"selected":""}>${esc(t)}</option>`).join("");
  const w=modal(`<h2>Marcar gravação</h2>
    <p class="sub" style="margin:-8px 0 14px">Vai direto para o Google Agenda do filmmaker. O título do evento é o nome do cliente.</p>
    <div class="grid2">
      <label class="field wide"><span>Cliente</span><select class="in" id="mkC"><option value="">Escolha o cliente</option>${cs.map(c=>`<option value="${c.id}" ${c.id===pre.cliente?"selected":""}>${esc(c.name)}${gvTemVideo(c)?"":" (sem vídeo no pacote)"}</option>`).join("")}<option value="_outro">Outro (escrever o título)</option></select></label>
      <label class="field wide" id="mkTw" hidden><span>Título do evento</span><input class="in" id="mkT" placeholder="Ex.: Reunião, Gravação institucional"></label>
      <label class="field"><span>Filmmaker</span><select class="in" id="mkF">${opt(lig.map(p=>[p.nome,p.nome]),f0)}</select></label>
      <label class="field"><span>Duração</span><select class="in" id="mkD">${opt([[30,"30 min"],[60,"1 hora"],[90,"1h30"],[120,"2 horas"],[150,"2h30"],[180,"3 horas"],[240,"4 horas"]],[30,60,90,120,150,180,240].includes(pre.dur||gvDurDo(c0))?(pre.dur||gvDurDo(c0)):120)}</select></label>
      <label class="field"><span>Dia</span><input class="in" id="mkDia" type="date" value="${d0}" min="${hoje}"></label>
      <label class="field"><span>Horário</span><input class="in" id="mkH" type="time" value="${h0}"></label>
      <label class="field"><span>Repetir</span><select class="in" id="mkR">${opt([["","Não repete"],["7","Toda semana"],["14","A cada 15 dias"],["mes","Todo mês"]],rep0)}</select></label>
      <label class="field" id="mkVw"><span>Quantas vezes</span><input class="in" id="mkV" type="number" min="2" max="52" value="6"></label>
      <label class="field wide"><span>Local</span><input class="in" id="mkL" placeholder="Endereço da gravação"></label>
      <label class="field wide"><span>Observação (vai na descrição do evento)</span><textarea class="in" id="mkO" rows="2"></textarea></label>
    </div>
    <div id="mkConf" class="gv-conf"></div>
    <div class="foot"><button class="btn ghost" id="mkX">Cancelar</button><button class="btn primary" id="mkOk">Marcar na agenda</button></div>`);
  const $w=s=>w.querySelector(s);
  const local=c=>{const p=S.priv[c?.id]||{};return[p["endereço"],p.cidade&&p.estado?`${p.cidade} - ${p.estado}`:p.cidade].filter(Boolean).join(", ")};
  const cli=()=>S.clients.find(x=>x.id===$w("#mkC").value);
  const prefill=()=>{const c=cli();$w("#mkTw").hidden=$w("#mkC").value!=="_outro";if(!c)return;const g=gvDe(c);
    if(!$w("#mkL").value)$w("#mkL").value=local(c);if(!$w("#mkO").value&&g.obs)$w("#mkO").value=g.obs;
    if(!pre.filmmaker&&g.filmmaker&&lig.some(p=>p.nome===g.filmmaker))$w("#mkF").value=g.filmmaker;
    if(!pre.hora&&g.hora)$w("#mkH").value=g.hora;
    const du=gvDurDo(c);if(du&&!pre.dur&&[...$w("#mkD").options].some(o=>+o.value===du))$w("#mkD").value=du;
    const r=g.freq==="semanal"?"7":g.freq==="quinzenal"?"14":g.freq==="mensal"?"mes":"";if(r&&!$w("#mkR").dataset.mexeu)$w("#mkR").value=r};
  // confere cada data: o filmmaker está livre? (e quem mais está livre, se não estiver)
  const conferir=()=>{$w("#mkVw").hidden=!$w("#mkR").value;
    const f=lig.find(p=>p.nome===$w("#mkF").value),d=$w("#mkDia").value,h=$w("#mkH").value,dur=+$w("#mkD").value||60;
    if(!f||!d||!h){$w("#mkConf").innerHTML="";return}
    const ocs=gvOcorrencias(d,$w("#mkR").value,Math.max(2,Math.min(52,+$w("#mkV").value||6)));
    const linhas=ocs.map(o=>{const ini=gvMs(o,h),fim=ini+dur*60000,x=gvConflito(f,ini,fim),dom=new Date(o+"T12:00").getDay()===0;
      const outros=x?lig.filter(p=>p!==f&&!gvConflito(p,ini,fim)).map(p=>p.nome):[];
      const alem=o>isoDe(new Date(Date.now()+62*864e5));
      return`<li class="${x?"ocupado":"livre"}"><b>${esc(cap(new Date(o+"T12:00").toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"}).replace(".","")))}</b> ${h}
        ${x?`<span>ocupado: ${esc(gvClienteDo(x)?.name||x.titulo)} (${gvHora(x)})${outros.length?` · livre: ${esc(outros.join(", "))}`:""}</span>`:`<span>${alem?"livre até onde a agenda mostra":"livre"}${dom?" · é domingo":""}</span>`}</li>`});
    const nOc=ocs.filter(o=>{const ini=gvMs(o,h);return gvConflito(f,ini,ini+dur*60000)}).length;
    $w("#mkConf").innerHTML=`<h4>${esc(f.nome)} ${nOc?`· <span class="pt-red">${nOc} ${nOc===1?"data ocupada":"datas ocupadas"}</span>`:"· tudo livre"}</h4><ul>${linhas.join("")}</ul>`};
  ["#mkC","#mkF","#mkDia","#mkH","#mkD","#mkR","#mkV"].forEach(s=>$w(s).addEventListener("input",()=>{if(s==="#mkC")prefill();if(s==="#mkR")$w("#mkR").dataset.mexeu="1";conferir()}));
  prefill();conferir();
  $w("#mkX").onclick=()=>w.remove();
  $w("#mkOk").onclick=async()=>{
    const c=cli(),outro=$w("#mkC").value==="_outro",titulo=outro?$w("#mkT").value.trim():c?.name;
    if(!titulo)return toast(outro?"Escreva o título do evento.":"Escolha o cliente.");
    const f=lig.find(p=>p.nome===$w("#mkF").value),d=$w("#mkDia").value,h=$w("#mkH").value,dur=+$w("#mkD").value||60;
    if(!f||!d||!h)return toast("Escolha filmmaker, dia e horário.");
    const rep=$w("#mkR").value,vezes=rep?Math.max(2,Math.min(52,+$w("#mkV").value||6)):1;
    const ini=new Date(`${d}T${h}:00`),fim=new Date(ini.getTime()+dur*60000);
    const ocup=gvOcorrencias(d,rep,vezes).filter(o=>{const i=gvMs(o,h);return gvConflito(f,i,i+dur*60000)}).length;
    if(ocup&&!confirm(`${f.nome} já tem compromisso em ${ocup} ${ocup===1?"dessas datas":"dessas datas"}. Marcar assim mesmo?`))return;
    const o={filmmaker:f.nome,titulo,ini:ini.toISOString(),fim:fim.toISOString(),repetir:rep?{cada:rep==="mes"?"mes":+rep,vezes}:null,obs:$w("#mkO").value.trim(),local:$w("#mkL").value.trim()};
    const bt=$w("#mkOk");bt.disabled=true;bt.textContent="Marcando…";
    try{
      if(store.demo){for(const x of gvOcorrencias(d,rep,vezes)){const i=new Date(`${x}T${h}:00`);f.eventos.push({ini:i.toISOString(),fim:new Date(i.getTime()+dur*60000).toISOString(),dia:false,titulo,local:o.local})}}
      else{   // cria pelo Google do criativo (o mesmo login dos lembretes do CS); a agenda do filmmaker está compartilhada com ele
        if(!f.email)throw new Error("Não achei o e-mail da agenda de "+f.nome+".");
        let t;try{t=await csGToken()}catch(e){throw new Error("O Google não liberou o acesso (entre com "+CS_AGENDA+").")}
        const ev={summary:titulo,location:o.local||undefined,description:[o.obs,"Marcado pela AURIA"].filter(Boolean).join("\n\n"),
          start:{dateTime:o.ini,timeZone:"America/Sao_Paulo"},end:{dateTime:o.fim,timeZone:"America/Sao_Paulo"}};
        if(rep)ev.recurrence=[`RRULE:FREQ=${rep==="mes"?"MONTHLY":"WEEKLY"}${rep==="mes"?"":";INTERVAL="+Math.round(+rep/7)};COUNT=${vezes}`];
        try{await csGcal(t,"POST",`calendars/${encodeURIComponent(f.email)}/events`,ev)}
        catch(e){const er=new Error(e.status===403||e.status===404?`A conta que entrou no Google não pode criar eventos na agenda de ${f.nome}.`:e.message);er.semAcesso=e.status===403||e.status===404;er.email=f.email;throw er}}
      if(c&&!outro){const g={...(c.gravacao||{}),filmmaker:f.nome,agendado:true,agendadoEm:isoDe(new Date())};
        if(rep){g.tipo="fixa";g.freq=rep==="7"?"semanal":rep==="14"?"quinzenal":"mensal";g.dia=String(ini.getDay());g.hora=h}c.gravacao=g;saveClientSoon(c)}
      w.remove();toast(`Gravação marcada na agenda de ${f.nome}${vezes>1?` (${vezes} vezes)`:""}.`);
      if(!store.demo){try{await gvCarregar(true)}catch(_){}}
      if(S.view==="agenda")gvPintar(GV.dados);else if(S.view==="ficha"&&c&&S.fichaId===c.id)renderFicha();
    }catch(e){bt.disabled=false;bt.textContent="Marcar na agenda";
      const link=gvLinkGoogle({...o,ini:o.ini,fim:o.fim,rep,vezes,email:e.email||f.email});
      $w("#mkConf").insertAdjacentHTML("afterbegin",`<div class="gv-erro"><b>Não foi direto para a agenda:</b> ${esc(e.message)}
        ${e.semAcesso?`<br>Confira se entrou com ${esc(CS_AGENDA)} e se a agenda de ${esc(f.nome)} está compartilhada com ele como "Fazer alterações nos eventos". Enquanto isso:`:"<br>Dá para marcar pelo Google:"}
        <a class="btn ghost small" href="${esc(link)}" target="_blank" rel="noopener" style="margin-top:6px">Abrir no Google Agenda já preenchido</a></div>`)}
  };
}
function gvHorariosModal(){const k=gvCfg();
  const w=modal(`<h2>Janelas de gravação</h2><p class="sub" style="margin:-8px 0 14px">Aparecem como <b>+ Livre</b> na agenda quando o filmmaker não tem nada marcado. Escreva início-fim separados por vírgula.</p>
    <label class="field"><span>Segunda a sexta</span><input class="in" id="hrS" value="${esc(k.janelas)}" placeholder="09:00-12:00, 14:00-16:00, 16:00-18:00"></label>
    <label class="field"><span>Sábado (vazio = não grava)</span><input class="in" id="hrB" value="${esc(k.sabado)}" placeholder="09:00-12:00"></label>
    <div class="foot"><button class="btn ghost" id="hrX">Cancelar</button><button class="btn primary" id="hrOk">Salvar</button></div>`);
  $("#hrX",w).onclick=()=>w.remove();
  $("#hrOk",w).onclick=async()=>{const n={janelas:gvJanTxt(gvJan($("#hrS",w).value)),sabado:gvJanTxt(gvJan($("#hrB",w).value))};
    try{const s={...S.settings,agendaCfg:n};await store.saveSettings(s);S.settings=s;w.remove();toast("Janelas salvas.");if(S.view==="agenda"&&GV.dados)gvPintar(GV.dados)}catch(e){toast("Não foi possível salvar: "+(e.message||e),7000)}}}
function gvEvModal(e){const c=gvClienteDo(e),g=c?gvDe(c):{};
  const w=modal(`<h2>${esc(e.titulo)}</h2>
    <p class="sub" style="margin:-8px 0 12px"><i class="gv-dot" style="background:${e.p.cor}"></i>${esc(e.p.nome)} · ${esc(cap(new Date(e.dataIso+"T12:00").toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"})))} · ${esc(gvHora(e))}${e.dia?"":" às "+new Date(e.fim).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</p>
    ${e.local?`<p class="hint">Local: ${esc(e.local)}</p>`:""}
    ${c?`<p class="hint">Cliente: <b>${esc(c.name)}</b>${gvCombinadoTxt(g)?` · combinado: ${esc(gvCombinadoTxt(g))}`:""}${g.obs?`<br>Obs.: ${esc(g.obs)}`:""}</p>`:`<p class="hint">Nenhum cliente reconhecido no título. Na ficha do cliente, em Gravações, dá para colocar o "nome na agenda".</p>`}
    <div class="foot">${c&&(canClients()||can("planejamentos"))?`<button class="btn ghost" id="gvAbrir">Abrir cliente</button>`:""}<span class="spacer"></span><button class="btn ghost" id="gvF">Fechar</button></div>`);
  $("#gvF",w).onclick=()=>w.remove();
  const ab=$("#gvAbrir",w);if(ab)ab.onclick=()=>{w.remove();window.scrollTo(0,0);if(canClients())openFicha(c.id);else openClient(c.id)}}
// a agenda do Início usa os mesmos dados (um carregamento só)
if(typeof agAgenda==="function"){agAgenda=async function(force){const a=await gvCarregar(force);const hoje=isoDe(new Date());
  return{...a,pessoas:(a.pessoas||[]).map(p=>({...p,eventos:(p.eventos||[]).filter(e=>(e.dia?e.ini:isoDe(new Date(e.ini)))>=hoje)}))}}}

/* ---------- resposta na hora ao trocar de tela ----------
   Clicou numa aba: aparece na hora uma barrinha no topo e a tela atual esmaece com "carregando" até a nova chegar. */
(function(){
  const bar=document.createElement("div");bar.id="glBarra";document.body.appendChild(bar);
  const av=document.createElement("div");av.id="glAviso";av.textContent="Carregando…";document.body.appendChild(av);let n=0;
  const liga=on=>{n=Math.max(0,n+(on?1:-1));bar.classList.toggle("on",n>0)};
  ["renderInicio","renderPostagens","renderEquipe","renderContratos","renderCS","renderAgenda","renderMapa","renderEsteira","renderFormularios","renderCofre"].forEach(nome=>{
    const f=window[nome];if(typeof f!=="function")return;
    window[nome]=function(...args){const m=$("#main"),antes=m&&m.innerHTML.length;liga(true);
      const t=setTimeout(()=>{if(m&&m.innerHTML.length===antes){m.classList.add("gl-espera");av.classList.add("on")}},60);
      const fim=()=>{clearTimeout(t);m&&m.classList.remove("gl-espera");av.classList.remove("on");liga(false)};
      let r;try{r=f.apply(this,args)}catch(e){fim();throw e}
      if(r&&typeof r.then==="function")r.then(fim,fim);else fim();return r}});
})();
// a agenda já vem carregada quando a pessoa abrir (lê por trás logo depois de entrar)
{const la=loadAll;loadAll=async function(...x){const r=await la.apply(this,x);setTimeout(()=>{if(S.loaded&&(S.perms||[]).length)gvCarregar().catch(()=>{})},1200);return r}}
// versão nova publicada: o navegador pode abrir a página guardada (o GitHub guarda até 10 min). Confere na hora e recarrega uma vez.
(async()=>{try{
  const cur=([...document.scripts].map(s=>s.src).find(x=>/agencia\.js\?v=/.test(x))||"").split("v=")[1];
  const t=await(await fetch(location.pathname+"?nv="+Date.now(),{cache:"no-store"})).text();
  const m=t.match(/agencia\.js\?v=(\w+)/);
  if(m&&cur&&m[1]!==cur&&sessionStorage.getItem("nv")!==m[1]){sessionStorage.setItem("nv",m[1]);sessionStorage.removeItem("intro-aba");location.reload()}
}catch(e){}})();
