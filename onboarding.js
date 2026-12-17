/* =================== ONBOARDING: reunião, linha do tempo do tráfego e apresentação ===================
   Na ficha do cliente em iniciação, o quadro "Próximos passos" ganha:
   - o passo "Reunião de onboarding": a social media coordenadora marca; ela e o gestor de tráfego entram
     (o gestor entra mesmo sem tráfego, quando tem social media, para pegar os acessos);
   - uma segunda linha do tempo, "Tráfego": os passos de onboarding do gestor (acessos, campanhas, rastreamento…),
     com o prazo de cada um contado da data de início e a situação da demanda que o robô cria;
   - o botão "Apresentação", que abre a apresentação de onboarding montada para o plano do cliente.
   Dados: tabela cliente_onboarding (reunião) e função onboarding_trafego(cliente). */

const OB={d:{},equipe:null};
const obPode=()=>typeof coord==="function"&&(coord()||can("trafego")||can("trafego_lider"));
async function obCarregar(c,forca){
  if(!forca&&OB.d[c.id])return OB.d[c.id];
  const[r,e]=await Promise.all([store.sb.rpc("onboarding_trafego",{p_client:c.id}),
    OB.equipe?Promise.resolve({data:OB.equipe}):store.sb.rpc("trafego_equipe")]);
  if(r.error)throw r.error;OB.equipe=(e&&e.data)||[];
  return OB.d[c.id]=r.data||{passos:[]};
}
const obNome=e=>{if(!e)return"";const p=(OB.equipe||[]).find(x=>x.email===e);return p?p.nome.split(" ")[0]:e.split("@")[0]};
const obQuando=t=>{if(!t)return"";const d=new Date(t);return d.toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"})+" às "+d.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})};

/* link da apresentação de onboarding, montada pelo pacote do cliente */
function obLinkApresentacao(c){
  const q=new URLSearchParams({c:c.name||"",p:c.plan||"",v:c.videos_unl?"∞":String(+c.videos||0),a:c.arts_unl?"∞":String(+c.arts||0),
    t:c.traffic?"1":"0",s:c.social?"1":"0",seg:c.segmento||""});
  const d=OB.d[c.id],r=d?.reuniao;if(r?.gestor)q.set("g",obNome(r.gestor));if(r?.social)q.set("sm",obNome(r.social));
  return"onboarding.html?"+q.toString();
}

/* reuniões de todos os clientes (leve), para o passo aparecer certo também na lista de clientes e no Início */
OB.r=null;
async function obReunioes(){if(OB.r||!obPode())return;
  const{data,error}=await store.sb.from("cliente_onboarding").select("*");if(!error)OB.r=Object.fromEntries((data||[]).map(x=>[x.client_id,x]))}
const obIniPcOrig=iniPc;
iniPc=async function(){const[r]=await Promise.all([obIniPcOrig.apply(this,arguments),obReunioes().catch(()=>{})]);return r};
const obReuniao=c=>OB.d[c.id]?.reuniao||OB.r?.[c.id]||null;

/* ---------- passo "Reunião de onboarding" ---------- */
const obPassosOrig=onbPassos;
onbPassos=function(c){const out=obPassosOrig(c);if(!obPode()||c.interno)return out;
  const r=obReuniao(c),quem=r?[obNome(r.social),obNome(r.gestor)].filter(Boolean).join(" e "):"";
  out.splice(Math.min(out.length,1),0,{k:"reuniao",t:"Reunião de onboarding",ok:!!r?.reuniao_feita,
    info:r?.reuniao_feita?`Feita${r.reuniao_em?" em "+new Date(r.reuniao_em).toLocaleDateString("pt-BR"):""}${quem?" · "+quem:""}`
      :r?.reuniao_em?`Marcada: ${obQuando(r.reuniao_em)}${quem?" · "+quem:""}`
      :"A social media coordenadora marca; ela e o gestor de tráfego entram (o gestor pega os acessos)",
    acao:r?.reuniao_em?"Ver reunião":"Marcar reunião",acao2:"Já foi feita"});
  return out};
document.addEventListener("click",e=>{const b=e.target.closest?.('[data-onb="reuniao"]');if(!b)return;
  const c=S.clients.find(x=>x.id===S.fichaId);if(c)obModal(c)});
/* "Já foi feita": marca a reunião como feita sem precisar abrir nem pôr data (usa a data marcada, se tiver) */
document.addEventListener("click",async e=>{const b=e.target.closest?.('[data-onb2="reuniao"]');if(!b)return;
  const c=S.clients.find(x=>x.id===S.fichaId);if(!c)return;b.disabled=true;
  const r=obReuniao(c)||{},quem=typeof glEmail==="function"?glEmail():null;
  const row={client_id:c.id,reuniao_feita:true,reuniao_em:r.reuniao_em||null,gestor:r.gestor||null,obs:r.obs||null,social:r.social||quem,
    atualizado_por:quem,atualizado_em:new Date().toISOString()};
  const{error}=await store.sb.from("cliente_onboarding").upsert(row,{onConflict:"client_id"});
  if(error){b.disabled=false;toast("Não foi possível salvar: "+error.message,7000);return}
  toast("Reunião marcada como feita.");if(OB.r)OB.r[c.id]=row;await obCarregar(c,true);if(S.fichaId===c.id)fichaOnb(c)});

function obModal(c){
  const d=OB.d[c.id]||{},r=obReuniao(c)||{},eq=(OB.equipe||[]);
  const loc=t=>{if(!t)return"";const x=new Date(t);x.setMinutes(x.getMinutes()-x.getTimezoneOffset());return x.toISOString().slice(0,16)};
  const gestor=r.gestor||d.gestor||"";
  const w=modal(`<h2>Reunião de onboarding · ${esc(c.name)}</h2>
    <p class="sub" style="margin:-8px 0 14px">A social media coordenadora marca e apresenta o plano. O gestor de tráfego entra junto para pedir os acessos${c.traffic?"":" (mesmo sem tráfego, para a equipe conseguir postar)"}.</p>
    <div class="grid2" style="grid-template-columns:1.25fr 1fr">
      <label class="field"><span>Dia e horário</span><input class="in" type="datetime-local" data-r="reuniao_em" value="${esc(loc(r.reuniao_em))}"></label>
      <label class="field"><span>Gestor de tráfego</span><select class="in" data-r="gestor"><option value="">—</option>${eq.map(p=>`<option value="${esc(p.email)}" ${p.email===gestor?"selected":""}>${esc(p.nome)}</option>`).join("")}</select></label>
      <label class="field wide"><span>Combinados e dúvidas do cliente</span><textarea class="in" rows="3" data-r="obs" placeholder="Ex.: dono prefere falar pelo WhatsApp; enviar fotos às segundas">${esc(r.obs||"")}</textarea></label>
    </div>
    <label class="chk" style="margin-top:6px"><input type="checkbox" data-r="reuniao_feita" ${r.reuniao_feita?"checked":""}><span>A reunião já aconteceu</span></label>
    <div class="foot"><a class="btn ghost" href="${esc(obLinkApresentacao(c))}" target="_blank" rel="noopener">Abrir a apresentação</a><span style="flex:1"></span>
      <button class="btn ghost" id="obX">Cancelar</button><button class="btn primary" id="obOk">Salvar</button></div>`);
  $("#obX",w).onclick=()=>w.remove();
  $("#obOk",w).onclick=async()=>{
    const v=k=>$(`[data-r="${k}"]`,w);const em=v("reuniao_em").value;
    const row={client_id:c.id,reuniao_em:em?new Date(em).toISOString():null,gestor:v("gestor").value||null,obs:v("obs").value.trim()||null,
      reuniao_feita:v("reuniao_feita").checked,social:r.social||(typeof glEmail==="function"?glEmail():null),
      atualizado_por:typeof glEmail==="function"?glEmail():null,atualizado_em:new Date().toISOString()};
    const b=$("#obOk",w);b.disabled=true;
    const{error}=await store.sb.from("cliente_onboarding").upsert(row,{onConflict:"client_id"});
    if(error){b.disabled=false;toast("Não foi possível salvar: "+error.message,7000);return}
    w.remove();toast(row.reuniao_feita?"Reunião marcada como feita.":"Reunião salva.");
    if(OB.r)OB.r[c.id]=row;await obCarregar(c,true);if(typeof fichaOnb==="function"&&S.fichaId===c.id)fichaOnb(c)};
}

/* ---------- linha do tempo do tráfego ---------- */
const OBST={feito:["ok","Feito"],nao_se_aplica:["ok","Não se aplica"],fazendo:["and","Fazendo"],com_cliente:["cli","Com o cliente"],a_fazer:["fila","A fazer"]};
function obLinha(c,d){
  const ps=d?.passos||[];if(!ps.length)return"";
  const hoje=isoDe(new Date()),fe=ps.filter(p=>p.status==="feito"||p.status==="nao_se_aplica").length;
  const quem=d.gestor?obNome(d.gestor):"";
  const sem=!d.inicio?"Defina a data de início do cliente para os prazos aparecerem."
    :!d.gerado?"Cliente começou antes do tráfego entrar na AURIA: os passos abaixo são a referência (o robô não cria as demandas)."
    :"";
  const aberto=OB.aberto?.[c.id]??false;
  return`<details class="ob-tl"${aberto?" open":""}>
    <summary class="ob-tl-h"><b>${c.traffic?"Tráfego pago":"Acessos (sem tráfego pago)"}</b><span class="hint">${fe} de ${ps.length} feitos${quem?` · gestor ${esc(quem)}`:" · sem gestor definido"}</span>
      <span class="spacer"></span><span class="ob-seta" aria-hidden="true">›</span></summary>
    ${sem?`<p class="hint" style="margin:4px 0 8px">${esc(sem)}</p>`:""}
    <ol class="ob-passos">${ps.map(p=>{
      const st=OBST[p.status]||null,feito=st&&st[0]==="ok",atras=!feito&&p.prazo&&p.prazo<hoje;
      const info=[p.prazo?`até ${brDate(p.prazo)}`:"",st?st[1]+(p.total&&!feito?` · ${p.feitos||0} de ${p.total}`:""):p.aparece&&p.aparece>hoje?`aparece em ${brDate(p.aparece)}`:d.gerado?"aguardando o robô":""].filter(Boolean).join(" · ");
      return`<li class="${feito?"ok":atras?"atras":st?"and":""}"><i>${feito?"✓":""}</i><div><b>${esc(p.titulo)}</b><small>${esc(info)}${atras?" · atrasado":""}</small></div></li>`}).join("")}</ol>
  </details>`;
}
const obFichaOnbOrig=fichaOnb;
fichaOnb=async function(c){
  if(obPode()&&!c.interno)try{await obCarregar(c)}catch(e){console.warn("onboarding:",e)}
  await obFichaOnbOrig.apply(this,arguments);
  const bx=$("#onbBox");
  if(bx&&!bx.hidden&&S.fichaId===c.id&&!c.interno&&(can("clientes")||can("esteira")||S.admin)){
    obEstilo();$(".ob-docs",bx)?.remove();
    bx.insertAdjacentHTML("beforeend",`<div class="ob-docs"><a class="btn ghost small" href="${esc(obLinkApresentacao(c))}" target="_blank" rel="noopener">🎬 Apresentação de onboarding</a>${temConteudo(c)?`<a class="btn ghost small" href="briefing.html?c=${encodeURIComponent(c.id)}" target="_blank" rel="noopener">📝 Briefing de identidade</a><a class="btn ghost small" href="esteira/modelos.html" target="_blank" rel="noopener">🎨 Modelos de arte</a>`:""}</div>`);
  }
  const box=$("#onbBox");if(!box||box.hidden||S.fichaId!==c.id||!obPode())return;
  obEstilo();$(".ob-tl",box)?.remove();
  const h=obLinha(c,OB.d[c.id]);if(h){box.insertAdjacentHTML("beforeend",h);
    const dt=$(".ob-tl",box);dt.addEventListener("toggle",()=>{(OB.aberto=OB.aberto||{})[c.id]=dt.open})}
};
function obEstilo(){if($("#ob-style"))return;const st=document.createElement("style");st.id="ob-style";st.textContent=`
  .ob-docs{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
  .ob-tl{margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
  .ob-tl-h{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;cursor:pointer;list-style:none}.ob-tl-h::-webkit-details-marker{display:none}.ob-tl-h>b{font-size:15px}.ob-tl-h .spacer{flex:1}
  .ob-seta{font-size:20px;line-height:1;color:var(--muted);transition:transform .2s}.ob-tl[open] .ob-seta{transform:rotate(90deg)}
  .onbbts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
  .ob-passos{list-style:none;margin:10px 0 0;padding:0 0 0 4px;position:relative}
  .ob-passos li{display:flex;gap:12px;align-items:flex-start;padding:6px 0;position:relative;font-size:13.5px}
  .ob-passos li:not(:last-child)::before{content:"";position:absolute;left:9px;top:26px;bottom:-6px;width:2px;background:var(--line)}
  .ob-passos li i{flex:none;width:20px;height:20px;border-radius:50%;border:2px solid var(--line);background:var(--surface);display:grid;place-items:center;font-style:normal;font-size:11px;z-index:1}
  .ob-passos li small{display:block;color:var(--muted);font-size:12px}
  .ob-passos li.ok i{background:#2e9e5b;border-color:#2e9e5b;color:#fff}.ob-passos li.ok b{opacity:.6;font-weight:500}
  .ob-passos li.ok:not(:last-child)::before{background:#2e9e5b}
  .ob-passos li.and i{border-color:var(--accent)}
  .ob-passos li.atras i{border-color:#d93025}.ob-passos li.atras small{color:#d93025}`;document.head.appendChild(st)}
