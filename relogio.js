/* =================== RELÓGIO + POMODORO (topo da AURIA) ===================
   Relógio com hora, minuto e segundo no canto do topo. Clicou, abre o pomodoro:
   Foco 25 min, Pausa 5 min e Pausa longa 15 min (a cada 4 focos). Enquanto roda, o relógio vira a contagem
   regressiva com um anel de progresso e o título da aba mostra o tempo. Fica salvo no navegador
   (continua contando mesmo trocando de tela ou recarregando). Ao terminar: som suave e aviso. */
const RL={pop:null,tituloBase:document.title};
const RLMODOS={foco:["Foco",25],pausa:["Pausa",5],longa:["Longa",15]};
const RLFRASES=["Uma coisa de cada vez.","Feito é melhor que perfeito.","Celular longe, foco perto.","Só esses minutos. Depois respira.","Termina essa e o resto fica mais leve.","Constância ganha de intensidade.","O cliente sente quando a gente capricha.","Começar é metade do caminho."];
const rlHoje=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"});
function rlLe(){let s=null;try{s=JSON.parse(localStorage.getItem("rlPomo")||"null")}catch(e){}
  return s&&RLMODOS[s.modo]?s:{modo:"foco",dur:25*6e4,fim:null,resta:25*6e4,som:true,seguidos:0}}
function rlGrava(s){try{localStorage.setItem("rlPomo",JSON.stringify(s))}catch(e){}}
function rlDia(){let d=null;try{d=JSON.parse(localStorage.getItem("rlPomoDia")||"null")}catch(e){}return d&&d.data===rlHoje()?d:{data:rlHoje(),n:0,min:0}}
const rlResta=s=>s.fim?Math.max(0,s.fim-Date.now()):s.resta;
const rl2=n=>String(n).padStart(2,"0");
const rlMS=ms=>{const t=Math.ceil(ms/1e3);return`${rl2(Math.floor(t/60))}:${rl2(t%60)}`};

function rlEstilo(){if(document.getElementById("rl-style"))return;const st=document.createElement("style");st.id="rl-style";st.textContent=`
  .relogio{position:relative;display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 14px 0 12px;border-radius:999px;border:1px solid var(--line);
    background:var(--surface);color:var(--text);font:600 14px/1 Poppins,system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.02em;cursor:pointer;
    box-shadow:var(--hair),var(--vbrilho,none);transition:border-color .2s,transform .2s;white-space:nowrap}
  .relogio:hover{border-color:var(--accent-line,var(--accent));transform:translateY(-1px)}
  .relogio .rl-s{color:var(--muted);font-weight:500}
  .relogio .rl-p{width:8px;height:8px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 0 color-mix(in srgb,var(--accent) 60%,transparent);animation:rlPulso 2s ease-out infinite}
  .relogio svg{width:22px;height:22px;transform:rotate(-90deg);flex:none}
  .relogio svg circle{fill:none;stroke-width:3}
  .relogio .rl-tx{color:var(--muted);font-weight:500;font-size:12px}
  .relogio.roda{border-color:color-mix(in srgb,var(--accent) 45%,var(--line))}
  .relogio.roda.pausa{border-color:color-mix(in srgb,var(--ok,#34c77b) 45%,var(--line))}
  @keyframes rlPulso{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--accent) 55%,transparent)}70%,100%{box-shadow:0 0 0 7px transparent}}
  .rl-pop{position:fixed;z-index:60;width:320px;border-radius:var(--r-lg,24px);padding:18px;display:grid;gap:14px;
    background:color-mix(in srgb,var(--surface) 82%,transparent);border:1px solid var(--line);backdrop-filter:blur(22px) saturate(1.6);-webkit-backdrop-filter:blur(22px) saturate(1.6);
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
  .rl-hoje label{display:flex;align-items:center;gap:6px;cursor:pointer}
  @media (max-width:560px){.relogio .rl-s,.relogio .rl-tx{display:none}.relogio{padding:0 12px;font-size:13px}
    .rl-pop{left:12px!important;right:12px;width:auto;top:auto!important;bottom:calc(12px + env(safe-area-inset-bottom,0px))}}
  @media (prefers-reduced-motion:reduce){.relogio .rl-p,.rl-pop{animation:none}}`;document.head.appendChild(st)}

/* ---------- desenho do botão do relógio ---------- */
function rlPinta(){
  const b=document.getElementById("relogio");if(!b)return;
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
      <label><input type="checkbox" id="rlSom" ${s.som?"checked":""}> Som</label></div>`;
  w.querySelectorAll("[data-m]").forEach(x=>x.onclick=()=>{const k=x.dataset.m,dur=RLMODOS[k][1]*6e4;rlGrava({...rlLe(),modo:k,dur,resta:dur,fim:null});rlPinta();rlPop()});
  w.querySelector("#rlVai").onclick=()=>{const s=rlLe();
    if(s.fim)rlGrava({...s,resta:rlResta(s),fim:null});
    else{rlSomPrepara();rlGrava({...s,fim:Date.now()+s.resta})}
    rlPinta();rlPop()};
  w.querySelector("#rlZera").onclick=()=>{const s=rlLe();rlGrava({...s,resta:s.dur,fim:null});rlPinta();rlPop()};
  w.querySelector("#rlSom").onchange=e=>rlGrava({...rlLe(),som:e.target.checked});
}

// a cada segundo só troca o número e a barra (os botões não são refeitos, para o clique não falhar)
function rlPopTick(){const w=RL.pop,s=rlLe(),r=rlResta(s);if(!w)return;
  if(!s.fim){const sig=s.modo+false+r+rlDia().n;if(sig!==RL.sig)rlPop();return}
  const g=w.querySelector(".rl-grande"),i=w.querySelector(".rl-barra i");if(g)g.textContent=rlMS(r);if(i)i.style.width=((1-r/s.dur)*100).toFixed(1)+"%";
  if(w.querySelector("#rlVai").textContent!=="Pausar")rlPop()}

/* ---------- fim do tempo ---------- */
function rlSomPrepara(){try{RL.ac=RL.ac||new (window.AudioContext||window.webkitAudioContext)();if(RL.ac.state==="suspended")RL.ac.resume()}catch(e){}}
function rlToca(){try{rlSomPrepara();const ac=RL.ac,t=ac.currentTime;
  [[659.25,0],[783.99,.18],[1046.5,.36]].forEach(([f,d])=>{const o=ac.createOscillator(),g=ac.createGain();o.type="sine";o.frequency.value=f;
    g.gain.setValueAtTime(0,t+d);g.gain.linearRampToValueAtTime(.16,t+d+.02);g.gain.exponentialRampToValueAtTime(.001,t+d+.5);o.connect(g).connect(ac.destination);o.start(t+d);o.stop(t+d+.55)})}catch(e){}}
function rlTermina(s){
  let prox="pausa",msg;
  if(s.modo==="foco"){const d=rlDia();d.n++;d.min+=Math.round(s.dur/6e4);try{localStorage.setItem("rlPomoDia",JSON.stringify(d))}catch(e){}
    const seguidos=(s.seguidos||0)+1;prox=seguidos%4===0?"longa":"pausa";s.seguidos=seguidos;
    msg=`🍅 Foco concluído! ${prox==="longa"?"4 seguidos: agora uma pausa longa de 15 min.":"Hora de uma pausa de 5 min."}`}
  else{prox="foco";msg="Pausa acabou. Bora para o próximo foco?"}
  const dur=RLMODOS[prox][1]*6e4;rlGrava({...s,modo:prox,dur,resta:dur,fim:null});
  if(s.som)rlToca();if(typeof toast==="function")toast(msg,8000);
}

/* ---------- montagem no topo ---------- */
(()=>{
  const top=document.querySelector(".top-in"),th=document.getElementById("themeBtn");if(!top||!th)return;
  rlEstilo();
  // grupo do canto: relógio, "Salvo", sino (entra depois, antes do tema), tema e engrenagem
  const g=document.createElement("div");g.className="top-acoes";
  const b=document.createElement("button");b.id="relogio";b.className="relogio";b.type="button";b.onclick=rlAbre;
  const sv=document.getElementById("saveState"),aj=document.getElementById("openSettings");
  top.appendChild(g);g.append(b);if(sv)g.append(sv);const nt=document.getElementById("ntBtn");if(nt)g.append(nt);g.append(th);if(aj)g.append(aj);
  const passo=()=>{const s=rlLe();if(s.fim&&Date.now()>=s.fim)rlTermina(s);rlPinta();if(RL.pop)rlPopTick()};
  const tick=()=>{passo();setTimeout(tick,1000-(Date.now()%1000)+15)};tick();
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)passo()});
})();
