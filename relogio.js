/* =================== RELÓGIO + POMODORO (topo da AURIA) ===================
   Relógio com hora, minuto e segundo no canto do topo. Clicou, abre o pomodoro:
   Foco 25 min, Pausa 5 min e Pausa longa 15 min (a cada 4 focos). Enquanto roda, o relógio vira a contagem
   regressiva com um anel de progresso e o título da aba mostra o tempo. Fica salvo no navegador
   (continua contando mesmo trocando de tela ou recarregando). Ao terminar: som suave e aviso.
   Cada perfil (login) tem os próprios tempos, volume e estado: chaves do navegador com o e-mail de quem entrou. */
const CELMQ=matchMedia("(max-width:700px),(max-width:950px) and (max-height:500px) and (pointer:coarse)");
const RL={pop:null,tituloBase:document.title};
// relógio, tique-taque e despertador só existem para quem entrou na AURIA (login e formulário público ficam sem nada)
const rlLogado=()=>typeof S!=="undefined"&&!!S.loaded&&!CELMQ.matches;
// tela de celular (em pé ou deitado): lá não existe relógio nem pomodoro, e um tempo que estivesse correndo fica mudo
const RLPAD={foco:25,pausa:5,longa:15,ciclo:4,som:true,vol:.7,tique:true,volTique:.35,notif:false};
const rlK=k=>k+":"+((typeof glEmail==="function"&&glEmail())||"anon");
function rlCfg(){let c=null;try{c=JSON.parse(localStorage.getItem(rlK("rlCfg"))||"null")}catch(e){}return{...RLPAD,...(c||{})}}
function rlGravaCfg(c){try{localStorage.setItem(rlK("rlCfg"),JSON.stringify(c))}catch(e){}rlModos()}
let RLMODOS;function rlModos(){const c=rlCfg();RLMODOS={foco:["Foco",c.foco],pausa:["Pausa",c.pausa],longa:["Longa",c.longa]};return RLMODOS}rlModos();
const RLFRASES=["Uma coisa de cada vez.","Feito é melhor que perfeito.","Celular longe, foco perto.","Só esses minutos. Depois respira.","Termina essa e o resto fica mais leve.","Constância ganha de intensidade.","O cliente sente quando a gente capricha.","Começar é metade do caminho."];
const rlHoje=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
function rlLe(){rlModos();let s=null;try{s=JSON.parse(localStorage.getItem(rlK("rlPomo"))||"null")}catch(e){}
  const d=rlCfg().foco*6e4;return s&&RLMODOS[s.modo]?s:{modo:"foco",dur:d,fim:null,resta:d,seguidos:0}}
function rlGrava(s){try{localStorage.setItem(rlK("rlPomo"),JSON.stringify(s))}catch(e){}}
function rlDia(){let d=null;try{d=JSON.parse(localStorage.getItem(rlK("rlPomoDia"))||"null")}catch(e){}return d&&d.data===rlHoje()?d:{data:rlHoje(),n:0,min:0}}
const rlResta=s=>s.fim?Math.max(0,s.fim-Date.now()):s.resta;
const rl2=n=>String(n).padStart(2,"0");
const rlMS=ms=>{const t=Math.ceil(ms/1e3);return`${rl2(Math.floor(t/60))}:${rl2(t%60)}`};

function rlEstilo(){if(document.getElementById("rl-style"))return;const st=document.createElement("style");st.id="rl-style";st.textContent=`
  .relogio{position:relative;display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 14px 0 12px;border-radius:999px;border:1px solid var(--line);
    background:var(--surface);color:var(--text);font:600 14px/1 Poppins,system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.02em;cursor:pointer;
    box-shadow:var(--hair),var(--vbrilho,none);transition:border-color .2s,transform .2s;white-space:nowrap}
  .relogio[hidden]{display:none}
  .relogio:hover{border-color:var(--accent-line,var(--accent));transform:translateY(-1px)}
  .relogio .rl-s{color:var(--muted);font-weight:500}
  .relogio .rl-p{position:relative;width:8px;height:8px;border-radius:50%;background:var(--accent)}
  .relogio .rl-p::after{content:"";position:absolute;inset:0;border-radius:50%;background:var(--accent);animation:rlPulso 2s ease-out infinite}
  .relogio svg{width:22px;height:22px;transform:rotate(-90deg);flex:none}
  .relogio svg circle{fill:none;stroke-width:3}
  .relogio .rl-tx{color:var(--muted);font-weight:500;font-size:12px}
  .relogio.roda{border-color:color-mix(in srgb,var(--accent) 45%,var(--line))}
  .relogio.roda.pausa{border-color:color-mix(in srgb,var(--ok,#34c77b) 45%,var(--line))}
  @keyframes rlPulso{0%{transform:scale(1);opacity:.55}70%,100%{transform:scale(2.6);opacity:0}}
  .rl-pop{position:fixed;z-index:60;width:320px;border-radius:var(--r-lg,24px);padding:18px;display:grid;gap:14px;
    background:var(--glass-strong,var(--surface));border:1px solid var(--line);
    box-shadow:var(--vbrilho,none),0 24px 60px -18px rgba(0,0,0,.5);animation:rlAbre .22s cubic-bezier(.2,.7,.2,1) both}
  @keyframes rlAbre{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}
  .rl-pop h4{margin:0;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);display:flex;justify-content:space-between}
  .rl-modos{display:flex;gap:6px;background:var(--surface2);border-radius:999px;padding:4px}
  .rl-modos button{flex:1;border:0;background:none;color:var(--muted);font:600 12.5px Poppins,system-ui,sans-serif;height:32px;border-radius:999px;cursor:pointer}
  .rl-modos button[aria-pressed="true"]{background:var(--surface);color:var(--text);box-shadow:0 1px 2px rgba(0,0,0,.1),var(--vbrilho,none)}
  .rl-grande{text-align:center;font:800 56px/1 Poppins,system-ui,sans-serif;letter-spacing:-.03em;font-variant-numeric:tabular-nums;margin:4px 0 0}
  .rl-barra{height:6px;border-radius:6px;background:var(--surface2);overflow:hidden}
  .rl-barra i{display:block;height:100%;width:0;border-radius:6px;background:linear-gradient(90deg,color-mix(in srgb,var(--accent) 70%,#fff 0%),var(--accent));transition:width 1s linear}
  .rl-frase{text-align:center;color:var(--muted);font-size:13px;margin:0;min-height:18px}
  .rl-acoes{display:flex;gap:8px}.rl-acoes .btn{flex:1;height:42px}
  .rl-hoje{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:var(--muted);border-top:1px solid var(--line);padding-top:12px}
  .rl-hoje b{color:var(--text)}
  .rl-aj{border:0;background:none;color:var(--muted);font:600 12.5px Poppins,system-ui,sans-serif;cursor:pointer;padding:4px 6px;border-radius:8px}
  .rl-aj:hover{color:var(--text);background:var(--surface2)}
  .rl-grade{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .rl-cp{display:grid;gap:4px;font-size:12px;color:var(--muted)}.rl-cp .in{height:40px}
  .rl-linha{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text);cursor:pointer}
  @media (max-width:560px){.relogio .rl-s,.relogio .rl-tx{display:none}.relogio{padding:0 12px;font-size:13px}
    .rl-pop{left:12px!important;right:12px;width:auto;top:auto!important;bottom:calc(12px + env(safe-area-inset-bottom,0px))}}
  @media (prefers-reduced-motion:reduce){.relogio .rl-p,.rl-pop{animation:none}}`;document.head.appendChild(st)}

/* ---------- desenho do botão do relógio ---------- */
function rlPinta(){
  const b=document.getElementById("relogio");if(!b)return;
  b.hidden=!rlLogado();if(b.hidden){if(RL.pop)rlFecha();if(document.title.startsWith("⏱"))document.title=RL.tituloBase;
    if(RL.src){try{RL.src.stop()}catch(e){}RL.src=null}return}
  const s=rlLe(),ativo=!!s.fim,pausado=!s.fim&&s.resta<s.dur;
  if(ativo||pausado){
    const r=rlResta(s),p=1-r/s.dur,C=2*Math.PI*9,cor=s.modo==="foco"?"var(--accent)":"var(--ok,#34c77b)";
    b.className="relogio roda"+(s.modo==="foco"?"":" pausa");
    b.innerHTML=`<svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9" stroke="var(--surface2)"/><circle cx="11" cy="11" r="9" stroke="${cor}" stroke-linecap="round" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C*(1-p)).toFixed(2)}"/></svg><span>${rlMS(r)}</span><span class="rl-tx">${pausado?"pausado":RLMODOS[s.modo][0].toLowerCase()}</span>`;
    b.title=`${RLMODOS[s.modo][0]}: faltam ${rlMS(r)}`;
  }else{
    const d=new Date(),h=d.toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).split(":");
    b.className="relogio";b.innerHTML=`<i class="rl-p" aria-hidden="true"></i><span>${h[0]}:${h[1]}</span><span class="rl-s">:${h[2]}</span>`;
    b.title="Abrir o pomodoro";
  }
  b.setAttribute("aria-label",b.title);
  // título da aba mostra o tempo enquanto o foco corre
  if(!document.title.startsWith("⏱"))RL.tituloBase=document.title;
  document.title=ativo?`⏱ ${rlMS(rlResta(s))} · ${RLMODOS[s.modo][0]} · AURIA`:RL.tituloBase;
}

/* ---------- janelinha do pomodoro ---------- */
function rlAbre(){
  if(RL.pop){rlFecha();return}
  const b=document.getElementById("relogio"),w=document.createElement("div");w.className="rl-pop";w.setAttribute("role","dialog");w.setAttribute("aria-label","Pomodoro");
  document.body.appendChild(w);RL.pop=w;RL.frase=RLFRASES[Math.floor(Math.random()*RLFRASES.length)];
  const r=b.getBoundingClientRect();w.style.top=(r.bottom+10)+"px";w.style.left=Math.max(12,Math.min(innerWidth-332,r.right-320))+"px";
  rlPop();
  setTimeout(()=>document.addEventListener("pointerdown",RL.fora=e=>{if(RL.pop&&!RL.pop.contains(e.target)&&!e.target.closest("#relogio"))rlFecha()}),0);
  document.addEventListener("keydown",RL.esc=e=>{if(e.key==="Escape")rlFecha()});
}
function rlFecha(){if(RL.pop)RL.pop.remove();RL.pop=null;document.removeEventListener("pointerdown",RL.fora);document.removeEventListener("keydown",RL.esc)}
function rlPop(){
  const w=RL.pop;if(!w)return;const s=rlLe(),d=rlDia(),r=rlResta(s),ativo=!!s.fim;RL.sig=s.modo+ativo+r+d.n;
  w.innerHTML=`<h4><span>Pomodoro</span><span>${RLMODOS[s.modo][0]}</span></h4>
    <div class="rl-modos">${Object.entries(RLMODOS).map(([k,[n,m]])=>`<button data-m="${k}" aria-pressed="${s.modo===k}">${n} ${m}</button>`).join("")}</div>
    <div class="rl-grande">${rlMS(r)}</div>
    <div class="rl-barra"><i style="width:${((1-r/s.dur)*100).toFixed(1)}%"></i></div>
    <p class="rl-frase">${s.modo==="foco"?RL.frase:"Levanta, bebe uma água, olha pra longe."}</p>
    <div class="rl-acoes"><button class="btn ghost" id="rlZera">Zerar</button><button class="btn primary" id="rlVai">${ativo?"Pausar":r<s.dur?"Continuar":"Começar"}</button></div>
    <div class="rl-hoje"><span>🍅 Hoje: <b>${d.n}</b> foco${d.n===1?"":"s"} · <b>${d.min>=60?Math.floor(d.min/60)+"h"+rl2(d.min%60):d.min+" min"}</b></span>
      <button type="button" class="rl-aj" id="rlAj">⚙ Ajustar</button></div>`;
  w.querySelectorAll("[data-m]").forEach(x=>x.onclick=()=>{const k=x.dataset.m,dur=RLMODOS[k][1]*6e4;rlGrava({...rlLe(),modo:k,dur,resta:dur,fim:null});rlPinta();rlPop()});
  w.querySelector("#rlVai").onclick=()=>{const s=rlLe();
    if(s.fim)rlGrava({...s,resta:rlResta(s),fim:null});
    else{rlAC();rlGrava({...s,fim:Date.now()+s.resta})}
    rlPinta();rlPop()};
  w.querySelector("#rlZera").onclick=()=>{const s=rlLe();rlGrava({...s,resta:s.dur,fim:null});rlPinta();rlPop()};
  w.querySelector("#rlAj").onclick=()=>rlAjustes();
}

// a cada segundo só troca o número e a barra (os botões não são refeitos, para o clique não falhar)
function rlPopTick(){const w=RL.pop,s=rlLe(),r=rlResta(s);if(!w)return;
  if(!s.fim){const sig=s.modo+false+r+rlDia().n;if(sig!==RL.sig)rlPop();return}
  const g=w.querySelector(".rl-grande"),i=w.querySelector(".rl-barra i");if(g)g.textContent=rlMS(r);if(i)i.style.width=((1-r/s.dur)*100).toFixed(1)+"%";
  if(w.querySelector("#rlVai").textContent!=="Pausar")rlPop()}

/* ---------- fim do tempo ---------- */
// som do fim: despertador (bip-bip-bip-bip, pausa, três vezes), pelo mesmo canal de áudio do tique-taque.
// Nada toca ao abrir a página nem ao tocar na tela: o canal só é ligado ao apertar "Começar" (ou "Ouvir").
function rlBips(ac){if(RL.bips)return RL.bips;const sr=ac.sampleRate,tot=Math.ceil(sr*3.6),buf=ac.createBuffer(1,tot,sr),pcm=buf.getChannelData(0),n=Math.floor(.085*sr);
  for(let g=0;g<3;g++)for(let k=0;k<4;k++){const a=Math.floor((g*1.2+k*.13)*sr);
    // tom de despertador: 2 kHz com um pouco do harmônico (soa "digital", sem ficar estridente)
    for(let i=0;i<n&&a+i<tot;i++){const t=i/sr,env=Math.min(1,t/.004,(n/sr-t)/.006);
      pcm[a+i]=(Math.sin(2*Math.PI*2000*t)*.8+Math.sin(2*Math.PI*4000*t)*.15+Math.sin(2*Math.PI*6000*t)*.05)*env*.34}}
  return RL.bips=buf}
function rlToca(){const ac=rlAC();if(!ac)return;const vol=Math.max(0,Math.min(1,rlCfg().vol));
  const vai=()=>{if(RL.src)try{RL.src.stop()}catch(e){}const src=RL.src=ac.createBufferSource(),g=ac.createGain();src.buffer=rlBips(ac);g.gain.value=vol;src.connect(g).connect(ac.destination);src.start()};
  if(ac.state==="running")return vai();
  // áudio ainda bloqueado: espera um instante; se não liberar, desiste (nunca toca atrasado)
  setTimeout(()=>{if(ac.state==="running")vai();else if(typeof toast==="function")toast("O navegador bloqueou o som do pomodoro.",6000)},400)}
// tique-taque de cronômetro enquanto o tempo corre (tique e taque com timbres levemente diferentes)
function rlAC(){try{RL.ac=RL.ac||new (window.AudioContext||window.webkitAudioContext)();if(RL.ac.state==="suspended")RL.ac.resume();return RL.ac}catch(e){return null}}
function rlTique(par,vol){const ac=rlAC();if(!ac||ac.state!=="running")return;const t=ac.currentTime,v=Math.max(0,Math.min(1,vol))*.6;if(!v)return;
  const n=Math.floor(ac.sampleRate*.03),b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(n/7));
  const src=ac.createBufferSource();src.buffer=b;const bp=ac.createBiquadFilter();bp.type="bandpass";bp.frequency.value=par?3200:2400;bp.Q.value=6;
  const g=ac.createGain();g.gain.value=v*2.2;src.connect(bp).connect(g).connect(ac.destination);src.start(t)}
// recarregou a página com o pomodoro correndo: o primeiro clique religa o canal (sem tocar nada)
document.addEventListener("click",()=>{if(rlLogado()&&rlLe().fim)rlAC()},{capture:true});
function rlAjustes(){const w=RL.pop;if(!w)return;const c=rlCfg();
  const n=(k,rot,min,max)=>`<label class="rl-cp"><span>${rot}</span><input class="in" type="number" min="${min}" max="${max}" data-k="${k}" value="${c[k]}"></label>`;
  w.innerHTML=`<h4><span>Seu pomodoro</span><span>só no seu perfil</span></h4>
    <div class="rl-grade">${n("foco","Foco (min)",1,120)}${n("pausa","Pausa (min)",1,60)}${n("longa","Pausa longa (min)",1,90)}${n("ciclo","Longa a cada (focos)",2,12)}</div>
    <label class="rl-linha"><input type="checkbox" id="rlTiqOn" ${c.tique?"checked":""}> Tique-taque de cronômetro enquanto conta</label>
    <label class="rl-linha"><span>Volume</span><input type="range" min="0" max="1" step="0.05" id="rlVolT" value="${c.volTique}" style="flex:1"><button type="button" class="rl-aj" id="rlTestaT">▶ Ouvir</button></label>
    <label class="rl-linha"><input type="checkbox" id="rlSomOn" ${c.som?"checked":""}> Despertador ao terminar</label>
    <label class="rl-linha"><span>Volume</span><input type="range" min="0" max="1" step="0.05" id="rlVol" value="${c.vol}" style="flex:1"><button type="button" class="rl-aj" id="rlTesta">▶ Ouvir</button></label>
    <label class="rl-linha"><input type="checkbox" id="rlNot" ${c.notif?"checked":""}> Avisar também no computador (quando estiver em outra janela)</label>
    <div class="rl-acoes"><button class="btn ghost" id="rlVolta">Voltar</button><button class="btn primary" id="rlSalva">Salvar</button></div>`;
  w.querySelector("#rlTesta").onclick=()=>{rlGravaCfg({...rlCfg(),vol:+w.querySelector("#rlVol").value});rlToca()};
  w.querySelector("#rlTestaT").onclick=()=>{const v=+w.querySelector("#rlVolT").value;rlAC();[0,1,2,3].forEach(i=>setTimeout(()=>rlTique(i%2===0,v),60+i*1000))};
  w.querySelector("#rlNot").onchange=e=>{if(e.target.checked&&"Notification"in window&&Notification.permission!=="granted")Notification.requestPermission().then(p=>{if(p!=="granted"){e.target.checked=false;if(typeof toast==="function")toast("O navegador não liberou os avisos do computador.")}})};
  w.querySelector("#rlVolta").onclick=()=>rlPop();
  w.querySelector("#rlSalva").onclick=()=>{const nv={...rlCfg()};
    for(const i of w.querySelectorAll("[data-k]")){const v=Math.round(+i.value);if(!(v>=+i.min&&v<=+i.max)){if(typeof toast==="function")toast("Confira os tempos: entre "+i.min+" e "+i.max+".");return}nv[i.dataset.k]=v}
    nv.som=w.querySelector("#rlSomOn").checked;nv.tique=w.querySelector("#rlTiqOn").checked;nv.volTique=+w.querySelector("#rlVolT").value;nv.vol=+w.querySelector("#rlVol").value;nv.notif=w.querySelector("#rlNot").checked;rlGravaCfg(nv);
    // se nada está correndo, o tempo novo já vale para o modo atual
    const s=rlLe();if(!s.fim&&s.resta===s.dur){const d=RLMODOS[s.modo][1]*6e4;rlGrava({...s,dur:d,resta:d})}
    if(typeof toast==="function")toast("Pomodoro ajustado no seu perfil.");rlPinta();rlPop()};
}
function rlTermina(s){
  let prox="pausa",msg;const fimEra=s.fim;
  if(s.modo==="foco"){const d=rlDia();d.n++;d.min+=Math.round(s.dur/6e4);try{localStorage.setItem(rlK("rlPomoDia"),JSON.stringify(d))}catch(e){}
    const seguidos=(s.seguidos||0)+1;prox=seguidos%rlCfg().ciclo===0?"longa":"pausa";s.seguidos=seguidos;
    msg=`🍅 Foco concluído! ${prox==="longa"?`${rlCfg().ciclo} seguidos: agora uma pausa longa de ${RLMODOS.longa[1]} min.`:`Hora de uma pausa de ${RLMODOS.pausa[1]} min.`}`}
  else{prox="foco";msg="Pausa acabou. Bora para o próximo foco?"}
  const dur=RLMODOS[prox][1]*6e4;rlGrava({...s,modo:prox,dur,resta:dur,fim:null});
  // se o tempo acabou com a AURIA fechada, só avisa: som apenas para quem estava com ela aberta na hora
  const c=rlCfg(),aoVivo=RL.viu===fimEra&&Date.now()-fimEra<12e4;if(c.som&&aoVivo)rlToca();if(typeof toast==="function")toast(msg,8000);
  if(c.notif&&aoVivo&&document.hidden&&"Notification"in window&&Notification.permission==="granted")try{new Notification("AURIA · Pomodoro",{body:msg.replace(/^🍅 /,""),tag:"aura-pomodoro"})}catch(e){}
}

/* ---------- montagem no topo ---------- */
// Pílula das abas: desliza direto da aba antiga para a nova, com freada suave (sem esticar nem balançar).
// As sub-abas são redesenhadas a cada clique: a última posição de cada grupo fica guardada (pela chave dos
// botões) para a pílula nova sair de onde a antiga estava.
const RLDESLIZA="transform .34s cubic-bezier(.32,.72,0,1),width .34s cubic-bezier(.32,.72,0,1)";
const RLPOS=new Map();
function rlPilula(box){if(box.dataset.pil)return;box.dataset.pil="1";
  const pil=document.createElement("span");pil.className="tab-pilula";pil.setAttribute("aria-hidden","true");box.prepend(pil);
  const b0=box.querySelector("button"),chave=b0?Object.keys(b0.dataset).join(",")||box.className:box.id;
  let at=box.id==="tabs"?null:RLPOS.get(chave)||null;const reduz=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const poe=(x,w)=>{pil.style.width=w+"px";pil.style.transform=`translateX(${x}px)`};
  const move=sem=>{if(!box.isConnected)return;const a=box.querySelector(':scope>button[aria-pressed="true"]:not(.hidden),:scope>button.on:not(.hidden)');
    if(!a||box.classList.contains("hidden")||!a.offsetWidth){pil.style.opacity=0;return}
    const novo={x:a.offsetLeft,w:a.offsetWidth};
    if(pil.style.opacity==="1"&&at&&at.x===novo.x&&at.w===novo.w)return;   // já está indo para lá: deixa terminar
    const igual=at&&at.x===novo.x&&at.w===novo.w;
    if(reduz||!at||igual||(sem&&pil.style.opacity==="1")){pil.style.transition="none";poe(novo.x,novo.w);pil.style.opacity=1;void pil.offsetWidth;pil.style.transition=reduz?"none":""}
    else{if(pil.style.opacity!=="1"){pil.style.transition="none";poe(at.x,at.w);pil.style.opacity=1;void pil.offsetWidth}
      pil.style.transition=RLDESLIZA;poe(novo.x,novo.w)}
    at=novo;if(box.id!=="tabs")RLPOS.set(chave,novo);
    // no celular as abas rolam: traz a escolhida para o meio
    if(box.scrollWidth>box.clientWidth+2&&!sem)box.scrollTo({left:a.offsetLeft-(box.clientWidth-a.offsetWidth)/2,behavior:"smooth"})};
  // se a barra for redesenhada por dentro (innerHTML), a pílula volta para o lugar
  new MutationObserver(()=>{if(pil.parentNode!==box)box.prepend(pil);requestAnimationFrame(()=>move())}).observe(box,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-pressed","class"]});
  new ResizeObserver(()=>move(true)).observe(box);requestAnimationFrame(()=>move())}

/* Ajustes em abas (Você · Planejamento · Acessos e dados · Agência), com a mesma pílula das outras barras */
const AJ_ABAS=[["voce","Você"],["plan","Planejamento"],["equipe","Acessos e dados"],["agencia","Agência"]];
function rlAjAbas(){const ws=document.querySelectorAll(".modal"),w=ws[ws.length-1],f=w&&w.querySelector(".form");if(!f||f.dataset.abas)return;
  const secDe=t=>/contatos|google agenda/i.test(t)?"plan":/acessos|^dados$/i.test(t)?"equipe":/senha/i.test(t)?"voce":null;
  let atual="voce";const usadas=new Set();
  [...f.children].forEach(el=>{
    if(el.classList.contains("ag-ajustes"))atual="agencia";
    else if(el.querySelector&&el.querySelector("#sTheme")){el.dataset.aj="voce";usadas.add("voce");return}
    else if(el.tagName==="H3"){const s=secDe(el.textContent.trim());if(s)atual=s}
    el.dataset.aj=atual;usadas.add(atual)});
  const abas=AJ_ABAS.filter(([k])=>usadas.has(k));if(abas.length<2)return;
  f.dataset.abas="1";f.classList.add("aj-form");
  let esc_=sessionStorage.getItem("rlAjAba");if(!abas.some(([k])=>k===esc_))esc_=abas[0][0];
  const bar=document.createElement("div");bar.className="gl-sub aj-abas";bar.setAttribute("role","tablist");
  bar.innerHTML=abas.map(([k,r])=>`<button type="button" role="tab" data-aj-aba="${k}" aria-pressed="${k===esc_}">${r}</button>`).join("");
  f.before(bar);
  const mostra=k=>{[...f.children].forEach(el=>{el.hidden=el.dataset.aj!==k});
    [...f.children].filter(el=>!el.hidden)[0]?.classList.add("aj-primeiro");
    bar.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.ajAba===k)));
    try{sessionStorage.setItem("rlAjAba",k)}catch(e){}};
  bar.onclick=e=>{const b=e.target.closest("[data-aj-aba]");if(b)mostra(b.dataset.ajAba)};
  mostra(esc_)}
if(typeof settingsModal==="function"){const rlSetBase=settingsModal;
  settingsModal=function(){rlSetBase();rlAjAbas()};
  const aj=document.getElementById("openSettings");if(aj)aj.onclick=settingsModal}

(()=>{
  const top=document.querySelector(".top-in"),th=document.getElementById("themeBtn");if(!top||!th)return;
  rlEstilo();
  // grupo do canto: relógio, "Salvo", sino (entra depois, antes do tema), tema e engrenagem
  const g=document.createElement("div");g.className="top-acoes";
  const b=document.createElement("button");b.id="relogio";b.className="relogio";b.type="button";b.hidden=true;b.onclick=rlAbre;
  const sv=document.getElementById("saveState"),aj=document.getElementById("openSettings");
  top.appendChild(g);g.append(b);if(sv)g.append(sv);const nt=document.getElementById("ntBtn");if(nt)g.append(nt);g.append(th);if(aj)g.append(aj);
  // abas do topo e sub-abas (Tráfego etc.): pílula que desliza até a aba escolhida
  const tabs=document.getElementById("tabs");if(tabs)rlPilula(tabs);
  // demais barras de abas e filtros do sistema (CS, Mapa, Postagens, Agenda, Tráfego: Verba, Google, Agentes, WhatsApp, Demandas...)
  const GEN="div.seg,.cs-chips,.pt-seg,.pt-fl,.ta-chips,.tf-chips,.tra-vista,.td-seg";
  let fila=0;const varre=()=>{fila=0;document.querySelectorAll("div.tr-sub:not([data-pil]),div.gl-sub:not([data-pil]),#traAbasB:not([data-pil]),.tools>div.seg:not(.seg-modo):not([data-pil])").forEach(el=>{if(el.querySelector("button"))rlPilula(el)});
    document.querySelectorAll("#main :is("+GEN+"):not([data-pil]),.av-jan :is("+GEN+"):not([data-pil])").forEach(el=>{if(el.querySelectorAll(":scope>button").length>1){el.classList.add("pil-trilho");rlPilula(el)}})};
  new MutationObserver(()=>{if(!fila)fila=requestAnimationFrame(varre)}).observe(document.body,{childList:true,subtree:true});varre();
  const passo=()=>{if(!rlLogado()){rlPinta();return}
    const s=rlLe();if(s.fim&&Date.now()>=s.fim)rlTermina(s);
    else if(s.fim){RL.viu=s.fim;const c=rlCfg();if(c.tique)rlTique(Math.floor(Date.now()/1e3)%2===0,c.volTique)}
    rlPinta();if(RL.pop)rlPopTick()};
  // entrou: o relógio aparece junto com o topo, sem esperar o próximo segundo
  if(typeof renderTop==="function"){const base=renderTop;renderTop=function(...a){const r=base.apply(this,a);rlPinta();return r}}
  const tick=()=>{passo();setTimeout(tick,1000-(Date.now()%1000)+15)};tick();
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)passo()});
})();
