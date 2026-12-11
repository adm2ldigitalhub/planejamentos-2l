/* =================== TRÁFEGO → OPERAÇÃO ===================
   Três visões para quem toca a operação:
   - Equipe: a carteira de cada gestor (clientes, verba, gasto, resultados) e a produção da semana nas demandas.
   - Conexões: o robô do Meta (e o do Google, quando entrar), contas com problema, clientes sem conta ligada
     e a lista de contas de anúncio — Head/Sênior liga a conta ao cliente, muda a finalidade e desativa.
   - Agentes: sugestões dos agentes (modo sombra). Aprovar vira demanda para o gestor do cliente; nada muda na campanha sozinho. */
const TO={d:null,carregando:false,em:0,vis:"equipe",plat:"",so:"",busca:""};
const TOFIN={principal:"Principal",reserva:"Reserva",outra:"Outra",contratacao:"Contratação",so_social:"Só redes sociais",ignorada:"Ignorar"};
const toUp=s=>String(s||"").toUpperCase();
function toLider(){return!!(S.admin||(typeof can==="function"&&can("trafego_lider")))}
function toHa(iso){if(!iso)return"nunca";const m=Math.round((Date.now()-new Date(iso))/6e4);return m<1?"agora":m<60?`há ${m} min`:m<48*60?`há ${Math.round(m/60)} h`:`há ${Math.round(m/1440)} dias`}

function toEstilo(){if($("#to-style"))return;const st=document.createElement("style");st.id="to-style";st.textContent=`
  .to-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
  .to-card{border:1px solid var(--line);background:var(--surface);border-radius:var(--r);padding:15px 17px;display:grid;gap:10px;animation:hxIn .45s var(--ease) both;position:relative;overflow:hidden}
  .to-card::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--c,transparent)}
  .to-card h4{margin:0;font-size:16px;display:flex;gap:8px;align-items:center;justify-content:space-between}
  .to-num{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
  .to-num span{display:block;font-size:12px;color:var(--muted)}.to-num b{font-size:18px;font-variant-numeric:tabular-nums}
  .to-lin{font-size:13px;color:var(--muted);line-height:1.55}.to-lin b{color:var(--text)}
  .to-lista{display:flex;flex-wrap:wrap;gap:6px}
  .to-lista button{border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:99px;padding:4px 10px;font:inherit;font-size:12.5px;cursor:pointer}
  .to-robo{display:flex;gap:10px;align-items:center}
  .to-luz{width:11px;height:11px;border-radius:50%;background:var(--c);box-shadow:0 0 0 4px color-mix(in srgb,var(--c) 22%,transparent);flex:none}
  .to-tab{width:100%;border-collapse:collapse;font-size:13px}
  .to-tab th{text-align:left;font-weight:500;color:var(--muted);font-size:12px;padding:6px 8px;border-bottom:1px solid var(--line)}
  .to-tab td{padding:8px;border-bottom:1px solid var(--line);vertical-align:middle}
  .to-tab tr.off td{opacity:.5}
  .to-tab select{font:inherit;font-size:12.5px;border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:8px;padding:4px 6px;max-width:220px}
  .to-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:var(--r);background:var(--surface)}
  .to-quieto .to-card{animation:none}
  .to-sug{display:grid;gap:8px}
  .to-sug .acoes{display:flex;gap:6px}
  .to-ev{margin:0;padding-left:18px;font-size:13px;color:var(--muted);line-height:1.6}.to-ev b{color:var(--text)}.to-ev small{opacity:.8}
  .to-sug .acoes button{border:1px solid var(--line);background:var(--surface2);color:var(--text);border-radius:10px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer}
  .to-sug .acoes button.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}`;document.head.appendChild(st)}

async function toCarregar(){const[r,w]=await Promise.all([store.sb.rpc("trafego_operacao"),store.sb.from("trafego_gestor").select("email,whatsapp")]);
  if(r.error)throw r.error;TO.d=r.data;TO.wa=Object.fromEntries(((w&&w.data)||[]).map(x=>[x.email,x.whatsapp]));TO.em=Date.now()}
const toWaFmt=v=>{const d=String(v||"").replace(/\D/g,"").replace(/^55(?=\d{10,11}$)/,"");return d.length>=10?`(${d.slice(0,2)}) ${d.slice(2,-4)}-${d.slice(-4)}`:v||""};
async function toEditarWa(email,nome,el){
  const atual=(TO.wa||{})[email]||"";const w=modal(`<h2>WhatsApp de ${esc(nome)}</h2>
    <p class="sub" style="margin:-8px 0 14px">É o número que o cliente chama pelo botão da aba "Resultados do tráfego" no link do cliente.</p>
    <label class="field"><span>Número com DDD</span><input class="in" id="toWaN" type="tel" value="${esc(toWaFmt(atual))}" placeholder="(43) 99999-9999"></label>
    <div class="foot"><button class="btn ghost" id="toWaX">Cancelar</button><button class="btn primary" id="toWaOk">Salvar</button></div>`);
  $("#toWaX",w).onclick=()=>w.remove();
  $("#toWaOk",w).onclick=async()=>{let d=$("#toWaN",w).value.replace(/\D/g,"");if(d&&d.length<10){toast("Coloque o número com DDD.");return}if(d&&!d.startsWith("55"))d="55"+d;
    const{error}=await store.sb.from("trafego_gestor").upsert({email,whatsapp:d||null,atualizado_em:new Date().toISOString()},{onConflict:"email"});
    if(error){toast("Não foi possível salvar: "+error.message,7000);return}
    TO.wa={...(TO.wa||{}),[email]:d||null};w.remove();toast("WhatsApp salvo. O link do cliente já usa este número.");toPinta(el)}}
function trTelaOperacao(el){
  toEstilo();if(typeof tfEstilo==="function")tfEstilo();
  const precisaTD=typeof TD!=="undefined"&&!TD.lista;
  if(!TO.d||Date.now()-TO.em>5*60e3||precisaTD){
    if(!TO.d)el.innerHTML=`<div class="empty"><strong>Carregando a operação…</strong></div>`;
    if(!TO.carregando){TO.carregando=true;
      Promise.all([TO.d&&Date.now()-TO.em<=5*60e3?null:toCarregar(),precisaTD?tdCarregar():null]).then(()=>{TO.carregando=false;if(S.view==="trafego"&&TR.aba==="operacao")trCorpo()})
        .catch(e=>{TO.carregando=false;if(S.view==="trafego"&&TR.aba==="operacao")el.innerHTML=`<div class="empty"><strong>Não foi possível abrir a operação</strong>${esc(String(e&&e.message||e))}</div>`})}
    if(!TO.d||precisaTD)return;
  }
  toPinta(el);
}
function toPinta(el){
  const d=TO.d,sug=(d.sugestoes||[]).filter(s=>!s.decisao),cont=d.contas||[];
  const prob=cont.filter(c=>c.ativa&&c.plataforma==="meta"&&c.situacao&&c.situacao!=="Ativa").length+(d.sem_conta||[]).length;
  const vis=[["equipe","Equipe",0],["conexoes","Conexões",prob],["agentes","Agentes",sug.length]];
  el.innerHTML=`<div class="tf-chips">${vis.map(([k,r,n])=>`<button data-tov="${k}" aria-pressed="${TO.vis===k}">${r}${n?`<i>${n}</i>`:""}</button>`).join("")}
      <a href="#" id="toAtualiza" style="margin-left:auto;align-self:center">Atualizar</a></div><div id="toCorpo"></div>`;
  el.querySelectorAll("[data-tov]").forEach(b=>b.onclick=()=>{TO.vis=b.dataset.tov;toPinta(el)});
  $("#toAtualiza").onclick=e=>{e.preventDefault();TO.em=0;if(typeof TD!=="undefined")TD.lista=null;trTelaOperacao(el)};
  const c=$("#toCorpo");
  c.innerHTML=TO.vis==="conexoes"?toConexoes():TO.vis==="agentes"?toAgentes():toEquipe();
  c.querySelectorAll("[data-cli]").forEach(b=>b.onclick=e=>{e.preventDefault();trPainel(b.dataset.cli)});
  c.querySelectorAll("[data-wa]").forEach(a=>a.onclick=e=>{e.preventDefault();toEditarWa(a.dataset.wa,a.dataset.nm,el)});
  if(TO.vis==="conexoes")toLigaConexoes(c,el);
  if(TO.vis==="agentes")c.querySelectorAll("[data-sug]").forEach(b=>b.onclick=()=>toDecidir(b.dataset.sug,b.dataset.dec,el));
}

/* ---------- Equipe ---------- */
function toEquipe(){
  const d=TO.d,cli=(d.clientes||[]).filter(c=>c.fase!=="pausado"),hoje=tdHoje(),lista=(typeof TD!=="undefined"&&TD.lista)||[];
  const desde=new Date(Date.now()-7*864e5).toISOString();
  const pessoas=TR.equipe.map(p=>{const e=p.email,meus=cli.filter(c=>String(c.gestor||"").toLowerCase()===e);
    const dem=lista.filter(x=>String(x.responsavel||"").toLowerCase()===e);
    const abertas=dem.filter(tdAberta),atras=abertas.filter(x=>x.prazo&&x.prazo<hoje);
    const feitas=dem.filter(x=>x.status==="feito"&&x.concluida_em&&x.concluida_em>=desde);
    const noPrazo=feitas.filter(x=>!x.prazo||new Date(x.concluida_em).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"})<=x.prazo).length;
    return{p,meus,abertas,atras,feitas,noPrazo,verba:meus.reduce((s,c)=>s+(+c.verba||0),0),gasto:meus.reduce((s,c)=>s+(+c.gasto_mes||0),0),res:meus.reduce((s,c)=>s+(+c.resultados_mes||0),0)}});
  const sem=cli.filter(c=>!c.gestor||!TR.equipe.some(p=>p.email===String(c.gestor).toLowerCase()));
  const tot=pessoas.reduce((s,x)=>s+x.meus.length,0);
  return`<div class="tra-sec"><h3>Carteira de cada gestor</h3><span>${tot} clientes com gestor · verba = Meta + Google cadastradas · gasto e resultados de ${esc(trMesNome(d.mes))} até agora · produção dos últimos 7 dias</span></div>
    <div class="to-grid">${pessoas.map((x,i)=>{const cor=x.atras.length?"var(--danger,#d64545)":x.abertas.length?"var(--warn)":"var(--ok)";
      return`<div class="to-card" style="--c:${cor};animation-delay:${i*40}ms">
        <h4><span>${esc(x.p.nome)}</span>${x.p.lider?`<em class="tra-pill" style="--c:var(--accent)">Head/Sênior</em>`:""}</h4>
        <div class="to-num"><div><span>Clientes</span><b>${x.meus.length}</b></div><div><span>Verba/mês</span><b>${trR(x.verba).replace(",00","")}</b></div><div><span>Resultados</span><b>${trN(x.res)}</b></div></div>
        <div class="to-lin">Investido no mês <b>${trR(x.gasto)}</b>${x.res>0?` · custo por resultado <b>${trR(x.gasto/x.res)}</b>`:""}</div>
        <div class="to-lin">Demandas: <b>${x.abertas.length}</b> aberta${x.abertas.length===1?"":"s"}${x.atras.length?` · <b style="color:var(--danger,#d64545)">${x.atras.length} atrasada${x.atras.length>1?"s":""}</b>`:""} · <b>${x.feitas.length}</b> feita${x.feitas.length===1?"":"s"} na semana${x.feitas.length?` (${Math.round(x.noPrazo/x.feitas.length*100)}% no prazo)`:""}</div>
        <div class="to-lin">WhatsApp no link do cliente: ${(TO.wa||{})[x.p.email]?`<b>${esc(toWaFmt(TO.wa[x.p.email]))}</b>`:`<b style="color:var(--warn)">não cadastrado</b>`}${S.admin||can("trafego_lider")?` · <a href="#" data-wa="${esc(x.p.email)}" data-nm="${esc(x.p.nome)}">${(TO.wa||{})[x.p.email]?"trocar":"cadastrar"}</a>`:""}</div>
        ${x.meus.length?`<details><summary class="to-lin" style="cursor:pointer">Ver clientes</summary><div class="to-lista" style="margin-top:8px">${x.meus.map(c=>`<button data-cli="${esc(c.id)}">${esc(c.nome)}</button>`).join("")}</div></details>`:""}
      </div>`}).join("")}
      <div class="to-card" style="--c:${sem.length?"var(--warn)":"var(--ok)"}">
        <h4><span>Sem gestor</span><em class="tra-pill" style="--c:${sem.length?"var(--warn)":"var(--ok)"}">${sem.length}</em></h4>
        ${sem.length?`<div class="to-lin">Clique no cliente e escolha o gestor em "Configuração do tráfego".</div><div class="to-lista">${sem.map(c=>`<button data-cli="${esc(c.id)}">${esc(c.nome)}</button>`).join("")}</div>`:`<div class="to-lin">Todos os clientes ativos têm gestor.</div>`}
      </div></div>
    <p class="hint" style="margin-top:14px">A produção conta as demandas concluídas nos últimos 7 dias. As rotinas automáticas começam na segunda, 14/12; a partir daí estes números ganham corpo.</p>`;
}

/* ---------- Conexões ---------- */
function toConexoes(){
  const d=TO.d,cont=d.contas||[],robos=d.robos||[],lider=toLider();
  const R=(robo,acao)=>robos.find(r=>r.robo===robo&&r.acao===acao);
  const cartao=(titulo,r,esperaMin,dica)=>{
    if(!r)return`<div class="to-card" style="--c:var(--muted)"><div class="to-robo"><span class="to-luz" style="--c:var(--muted)"></span><h4>${titulo}</h4></div><div class="to-lin">${dica}</div></div>`;
    const min=(Date.now()-new Date(r.fim||r.inicio))/6e4,atras=min>esperaMin,ruim=r.situacao!=="ok";
    const cor=atras||r.situacao==="erro"?"var(--danger,#d64545)":ruim||r.falhas_24h?"var(--warn)":"var(--ok)";
    const sa=r.ultimo_erro&&r.ultimo_erro.sem_acesso&&r.falhas_24h?r.ultimo_erro.sem_acesso:[];
    return`<div class="to-card" style="--c:${cor}"><div class="to-robo"><span class="to-luz" style="--c:${cor}"></span><h4 style="flex:1">${titulo}</h4></div>
      <div class="to-lin">Última leitura <b>${toHa(r.fim||r.inicio)}</b> · ${r.situacao==="ok"?"tudo certo":`<b style="color:${cor}">${esc(r.situacao)}</b>`}<br>
        ${r.rodadas_24h} leitura${r.rodadas_24h===1?"":"s"} nas últimas 24 h${r.falhas_24h?` · ${r.falhas_24h} incompleta${r.falhas_24h>1?"s":""}`:""}${atras?`<br><b style="color:${cor}">Atrasado: deveria ter lido há menos de ${esperaMin>=120?Math.round(esperaMin/60)+" h":esperaMin+" min"}</b>`:""}</div>
      ${sa.length?`<div class="to-lin">Sem acesso do robô: ${sa.map(s=>`<b>${esc(toUp(s))}</b>`).join(", ")}. Peça ao cliente para liberar a conta no Gerenciador de Negócios.</div>`:""}</div>`};
  const hora=+new Date().toLocaleString("en-US",{timeZone:"America/Sao_Paulo",hour:"numeric",hour12:false});
  const espera=hora>=7&&hora<=23?95:9*60;
  const prob=cont.filter(c=>c.ativa&&c.plataforma==="meta"&&c.situacao&&c.situacao!=="Ativa");
  const velhas=cont.filter(c=>c.ativa&&c.plataforma==="meta"&&c.finalidade!=="so_social"&&c.finalidade!=="ignorada"&&(!c.numeros_em||Date.now()-new Date(c.numeros_em)>6*36e5));
  const semCli=cont.filter(c=>!c.client_id&&c.finalidade!=="ignorada");
  const f=TO.busca.trim().toLowerCase();
  const lista=cont.filter(c=>(!TO.plat||c.plataforma===TO.plat)&&(!f||toUp(c.nome).toLowerCase().includes(f)||String(c.cliente||"").toLowerCase().includes(f)||String(c.conta_id||"").includes(f))
    &&(TO.so!=="ativas"||c.ativa)&&(TO.so!=="sem"||!c.client_id)&&(TO.so!=="prob"||(c.ativa&&c.situacao&&c.situacao!=="Ativa")));
  const clis=(d.clientes||[]).slice().sort((a,b)=>String(a.nome).localeCompare(String(b.nome)));
  const opt=(v,t,sel)=>`<option value="${esc(v)}" ${sel===v?"selected":""}>${esc(t)}</option>`;
  const nMeta=cont.filter(c=>c.plataforma==="meta"&&c.ativa).length,nGoogle=cont.filter(c=>c.plataforma==="google"&&c.ativa).length;
  return`<div class="tra-sec"><h3>Robôs</h3><span>leem as contas sozinhos; só leitura, nunca mexem em campanha</span></div>
    <div class="to-grid">
      ${cartao("Meta · números (de hora em hora)",R("meta","sincronizar"),espera,"")}
      ${cartao("Meta · contas e saldo (todo dia 6h15)",R("meta","contas"),26*60,"")}
      ${cartao("Google Ads",R("google","sincronizar"),26*60,"Ainda não conectado. Entra na próxima etapa (as contas já estão cadastradas para quando ligar).")}
    </div>
    ${prob.length||(d.sem_conta||[]).length||semCli.length||velhas.length?`<div class="tra-sec" style="margin-top:18px"><h3>Pede atenção</h3></div><div class="to-grid">
      ${(d.sem_conta||[]).length?`<div class="to-card" style="--c:var(--warn)"><h4>Clientes com tráfego sem conta ligada <em class="tra-pill" style="--c:var(--warn)">${d.sem_conta.length}</em></h4>
        <div class="to-lin">Têm tráfego no pacote, mas nenhuma conta de anúncio ativa ligada a eles.${lider?" Ligue a conta na lista abaixo (coluna Cliente).":""}</div>
        <div class="to-lista">${d.sem_conta.map(c=>`<button data-cli="${esc(c.id)}">${esc(c.nome)}</button>`).join("")}</div></div>`:""}
      ${prob.length?`<div class="to-card" style="--c:var(--danger,#d64545)"><h4>Contas do Meta com problema <em class="tra-pill">${prob.length}</em></h4>
        <div class="to-lin">${prob.map(c=>`<b>${esc(c.cliente||"SEM CLIENTE")}</b> · CONTA ${esc(toUp(c.nome))}: ${esc(c.situacao)}`).join("<br>")}</div></div>`:""}
      ${semCli.length?`<div class="to-card" style="--c:var(--warn)"><h4>Contas sem cliente <em class="tra-pill" style="--c:var(--warn)">${semCli.length}</em></h4>
        <div class="to-lin">Contas que o robô encontrou e ninguém ligou a um cliente. Ligue ou marque "Ignorar" na lista abaixo.</div></div>`:""}
      ${velhas.length?`<div class="to-card" style="--c:var(--warn)"><h4>Contas sem leitura recente <em class="tra-pill" style="--c:var(--warn)">${velhas.length}</em></h4>
        <div class="to-lin">Ativas, mas o robô não lê os números há mais de 6 h: ${velhas.slice(0,8).map(c=>`<b>${esc(c.cliente||"")}</b> (CONTA ${esc(toUp(c.nome))})`).join(", ")}${velhas.length>8?"…":""}. Normalmente é falta de acesso do robô à conta.</div></div>`:""}
    </div>`:""}
    <div class="tra-sec" style="margin-top:18px"><h3>Contas de anúncio</h3><span>${nMeta} do Meta e ${nGoogle} do Google ativas${lider?" · você pode ligar ao cliente, mudar a finalidade e desativar":""}</span></div>
    <div class="tra-filtros">
      <select class="in" id="toPlat">${opt("","Meta e Google",TO.plat)}${opt("meta","Só Meta",TO.plat)}${opt("google","Só Google",TO.plat)}</select>
      <select class="in" id="toSo">${opt("","Todas as contas",TO.so)}${opt("ativas","Só ativas",TO.so)}${opt("prob","Com problema",TO.so)}${opt("sem","Sem cliente",TO.so)}</select>
      <input class="in" id="toBusca" placeholder="Buscar conta ou cliente" value="${esc(TO.busca)}"></div>
    <div class="to-wrap"><table class="to-tab"><thead><tr><th>Conta</th><th>Cliente</th><th>Finalidade</th><th>Situação</th><th style="text-align:right">Gasto no mês</th>${lider?"<th>Ativa</th>":""}</tr></thead><tbody>
      ${lista.map(c=>`<tr class="${c.ativa?"":"off"}" data-conta="${esc(c.id)}">
        <td><b>CONTA ${esc(toUp(c.nome))}</b><br><small style="color:var(--muted)">${c.plataforma==="meta"?"Meta":"Google"}${c.conta_id?` · final ${esc(String(c.conta_id).replace(/\D/g,"").slice(-4))}`:""}${c.modo?` · ${c.modo==="pre_pago"?"pré-pago":c.modo==="cartao"?"cartão":esc(c.modo)}`:""}</small></td>
        <td>${lider?`<select data-campo="client_id"><option value="">— sem cliente —</option>${clis.map(k=>opt(k.id,k.nome,c.client_id||"")).join("")}${c.client_id&&!clis.some(k=>k.id===c.client_id)?opt(c.client_id,c.cliente||"(outro)",c.client_id):""}</select>`
          :c.client_id?`<a href="#" data-cli="${esc(c.client_id)}">${esc(c.cliente)}</a>`:`<span style="color:var(--muted)">sem cliente</span>`}</td>
        <td>${lider?`<select data-campo="finalidade">${Object.entries(TOFIN).map(([k,t])=>opt(k,t,c.finalidade||"principal")).join("")}</select>`:esc(TOFIN[c.finalidade]||c.finalidade||"")}</td>
        <td>${c.situacao?`<span style="color:${c.situacao==="Ativa"?"var(--ok)":"var(--danger,#d64545)"}">${esc(c.situacao)}</span>`:"—"}${c.numeros_em?`<br><small style="color:var(--muted)">lida ${toHa(c.numeros_em)}</small>`:""}</td>
        <td style="text-align:right;font-variant-numeric:tabular-nums">${+c.gasto_mes?trR(c.gasto_mes):"—"}</td>
        ${lider?`<td><input type="checkbox" data-campo="ativa" ${c.ativa?"checked":""} aria-label="Conta ativa"></td>`:""}</tr>`).join("")||`<tr><td colspan="6" style="color:var(--muted)">Nenhuma conta com esse filtro.</td></tr>`}
    </tbody></table></div>
    <p class="hint" style="margin-top:12px">"Só redes sociais" e "Ignorar" tiram a conta das contas de tráfego (não entra no gasto nem nos avisos). Desativar guarda a conta, mas o robô para de considerar.</p>`;
}
function toLigaConexoes(c,el){
  const re=()=>{const fo=document.activeElement&&document.activeElement.id;const c2=$("#toCorpo");c2.classList.add("to-quieto");c2.innerHTML=toConexoes();c2.querySelectorAll("[data-cli]").forEach(b=>b.onclick=e=>{e.preventDefault();trPainel(b.dataset.cli)});toLigaConexoes(c2,el);
    if(fo){const i=$("#"+fo);if(i){i.focus();if(i.setSelectionRange){const n=i.value.length;i.setSelectionRange(n,n)}}}};
  $("#toPlat").onchange=e=>{TO.plat=e.target.value;re()};
  $("#toSo").onchange=e=>{TO.so=e.target.value;re()};
  $("#toBusca").oninput=e=>{TO.busca=e.target.value;re()};
  c.querySelectorAll("[data-campo]").forEach(i=>i.onchange=async()=>{
    const tr=i.closest("[data-conta]"),id=tr.dataset.conta,campo=i.dataset.campo,v=campo==="ativa"?i.checked:i.value||null;
    const ct=TO.d.contas.find(x=>x.id===id);if(!ct)return;
    if(campo==="client_id"&&ct.client_id&&v!==ct.client_id&&!confirm(`Mudar a CONTA ${toUp(ct.nome)} de ${ct.cliente} para ${v?(TO.d.clientes.find(k=>k.id===v)||{}).nome:"nenhum cliente"}? O gasto dela passa a contar para o novo cliente.`)){i.value=ct.client_id||"";return}
    const{error}=await store.sb.from("trafego_contas").update({[campo]:v}).eq("id",id);
    if(error){toast("Não foi possível salvar: "+error.message);if(campo==="ativa")i.checked=!i.checked;return}
    ct[campo]=v;if(campo==="client_id")ct.cliente=v?(TO.d.clientes.find(k=>k.id===v)||{}).nome||"":null;
    toast("Conta atualizada.");TO.em=0;if(TR.d)TR.d=null;   // força o Ao vivo a reler
    if(typeof TF!=="undefined"&&TF.d)TF.em=0;
    re();
  });
}

/* ---------- Agentes ---------- */
// O Monitor (regras, sem IA) lê as campanhas de madrugada e sugere às 9h05. Nada muda na campanha sozinho.
const TOACAO={pausar:"Pausar o conjunto",reduzir_orcamento:"Reduzir o orçamento em 20%",trocar_criativo:"Trocar o criativo",
  corrigir_anuncio:"Corrigir ou trocar o anúncio",ajustar_orcamento:"Ajustar os orçamentos",revisar:"Revisar público e criativos"};
const toAcao=s=>TOACAO[s.acao]||s.acao||"Revisar";
function toEvid(e){const m=String(e.metrica||""),v=e.valor;
  const val=v==null?"—":typeof v==="number"&&/gasto|custo|orçamento|diária|cabe|verba/i.test(m)?trR(v):typeof v==="number"?Number(v).toLocaleString("pt-BR",{maximumFractionDigits:2}):String(v);
  return`<li>${esc(m)}: <b>${esc(val)}</b>${e.periodo?` <small>(${esc(e.periodo)})</small>`:""}</li>`}
function toFazer(s){const p=s.proposta||{};
  if(p.orcamento_sugerido!=null)return`${toAcao(s)}: de ${trR(p.orcamento_atual)} para ${trR(p.orcamento_sugerido)} por dia (no ${p.onde==="campanha"?"orçamento da campanha":"conjunto"})`;
  if(p.diaria_permitida!=null){
    if(+p.diaria_permitida<=0)return"A verba do mês acabou: baixar ou pausar os orçamentos, ou combinar verba extra com o cliente";
    return`${+p.diaria_permitida>+p.soma_atual?"Subir":"Baixar"} os orçamentos para perto de ${trR(p.diaria_permitida)} por dia no total`}
  return toAcao(s)+(p.sugestao?` (${p.sugestao})`:"")}
function toAgentes(){
  const d=TO.d,todas=d.sugestoes||[],pend=todas.filter(s=>!s.decisao),feitas=todas.filter(s=>s.decisao),lider=toLider(),mon=d.monitor;
  const card=(s,i)=>{const cor=s.risco==="alto"?"var(--danger,#d64545)":s.risco==="medio"?"var(--warn)":"var(--ok)";
    const ev=Array.isArray(s.evidencia)?s.evidencia.filter(e=>e.metrica!=="anúncio"):[],anun=Array.isArray(s.evidencia)?s.evidencia.filter(e=>e.metrica==="anúncio"):[];
    return`<div class="to-card to-sug" style="--c:${s.decisao?"var(--line)":cor};animation-delay:${i*30}ms">
      <h4><span>${s.client_id?`<a href="#" data-cli="${esc(s.client_id)}">${esc(s.cliente||"")}</a>`:"Geral"}</span>${s.risco?`<em class="tra-pill" style="--c:${cor}">risco ${esc(s.risco==="medio"?"médio":s.risco)}</em>`:""}</h4>
      <div><b>${esc(s.titulo||toAcao(s))}</b></div>
      ${s.conta_nome?`<div class="to-lin">${esc(toUp("conta "+String(s.conta_nome).replace(/^CA\s*-\s*/i,"")))}</div>`:""}
      <div class="to-lin">O que fazer: <b>${esc(toFazer(s))}</b></div>
      ${ev.length?`<ul class="to-ev">${ev.map(toEvid).join("")}</ul>`:""}
      ${anun.length?`<div class="to-lin">Anúncios: ${anun.map(e=>esc(e.valor)).join(" · ")}</div>`:""}
      ${s.motivo?`<div class="to-lin">Por quê: ${esc(s.motivo)}</div>`:""}
      <div class="to-lin">${esc(s.origem==="monitor"?"Monitor":s.origem||"agente")}${s.plataforma?` · ${s.plataforma==="google"?"Google":"Meta"}`:""} · desde ${new Date(s.criada_em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}${!s.decisao&&s.valida_ate?` · vale até ${new Date(s.valida_ate).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}`:""}</div>
      ${s.decisao?`<div class="to-lin">${s.decisao==="aprovada"?"✅ Aprovada":"✖ Recusada"} por ${esc(typeof tdNomePessoa==="function"?tdNomePessoa(s.decidido_por):s.decidido_por||"")} em ${new Date(s.decidido_em).toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}</div>`
        :lider?`<div class="acoes"><button class="pri" data-sug="${esc(s.id)}" data-dec="aprovada">Aprovar (vira demanda)</button><button data-sug="${esc(s.id)}" data-dec="recusada">Recusar</button></div>`
        :`<div class="to-lin">Aguardando o Head/Sênior decidir.</div>`}</div>`};
  const linhaMon=mon?`<div class="to-lin" style="margin:-4px 0 12px">Monitor: última rodada ${toHa(mon.fim||mon.inicio)}${mon.resumo?` · ${esc(mon.resumo)}`:""}. Roda todo dia às 9h05, depois da leitura das campanhas de madrugada.</div>`:"";
  return`<div class="tra-sec"><h3>Sugestões dos agentes</h3><span>os agentes só leem e sugerem; quem decide é o Head/Sênior, e a mudança na campanha é feita por gente</span></div>
    ${linhaMon}
    ${pend.length?`<div class="to-grid">${pend.map(card).join("")}</div>`
      :`<div class="empty"><strong>Nenhuma sugestão esperando</strong>O Monitor lê as campanhas do Meta de madrugada e sugere às 9h05 (anúncio reprovado, conjunto sem resultado, custo alto, público cansado, orçamento × verba). Quando houver algo, aparece aqui para aprovar ou recusar.</div>`}
    ${feitas.length?`<div class="tra-sec" style="margin-top:18px"><h3>Decididas nos últimos 30 dias</h3></div><div class="to-grid">${feitas.map(card).join("")}</div>`:""}`;
}
async function toDecidir(id,dec,el){
  const s=(TO.d.sugestoes||[]).find(x=>x.id===id);if(!s)return;
  const eu=(typeof glEmail==="function"&&glEmail())||null;
  if(dec==="aprovada"){
    const g=((TO.d.clientes||[]).find(k=>k.id===s.client_id)||{}).gestor||eu;
    const ev=(Array.isArray(s.evidencia)?s.evidencia:[]).map(e=>`• ${e.metrica}: ${e.valor==null?"—":e.valor}${e.periodo?` (${e.periodo})`:""}`).join("\n");
    const{data,error}=await store.sb.from("trafego_demandas").insert({titulo:(toAcao(s)+": "+(s.alvo_nome&&s.alvo_nome!=="Meta"?s.alvo_nome:s.titulo||"")).slice(0,200),client_id:s.client_id||null,responsavel:g,
      prioridade:s.risco==="alto"?"alta":"normal",categoria:s.plataforma==="google"?"Google Ads":"Meta Ads",prazo:tdHoje(),
      descricao:[s.titulo,"O que fazer: "+toFazer(s),ev,s.motivo&&"Por quê: "+s.motivo,`Sugestão do ${s.origem==="monitor"?"Monitor":"agente"} aprovada por ${eu||"Head/Sênior"}. Nada foi alterado na campanha: a mudança é feita pelo gestor.`].filter(Boolean).join("\n\n"),passos:[]}).select().single();
    if(error){toast("Não foi possível criar a demanda: "+error.message,6000);return}
    if(typeof TD!=="undefined"&&TD.lista)TD.lista.push(data);
  }
  const{error}=await store.sb.from("trafego_sugestoes").update({decisao:dec,decidido_por:eu,decidido_em:new Date().toISOString()}).eq("id",id);
  if(error){toast("Não foi possível registrar a decisão: "+error.message,6000);return}
  Object.assign(s,{decisao:dec,decidido_por:eu,decidido_em:new Date().toISOString()});
  toast(dec==="aprovada"?"Aprovada: virou demanda para o gestor do cliente.":"Sugestão recusada.");toPinta(el);
}
