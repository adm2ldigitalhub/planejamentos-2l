/* =================== COMERCIAL (Apresentação e Propostas) ===================
   - Apresentação: a página em /comercial/, aberta aqui dentro. É a mesma do link que vai para o cliente.
   - Propostas: preenche, confere ao lado e baixa um arquivo único (HTML) para mandar ao cliente. Nada é gravado no banco.
   Quem vê: quem tem a permissão "contratos". Preço e itens dos planos ficam em CO_PLANOS: mudou aqui, mudar também em /comercial/index.html e em PLANS (index.html). */
const CO_PLANOS={
  "Presença":{v:4,a:4,s:1,t:0,preco:1500},
  "Meta":{v:4,a:4,s:1,t:1,preco:2500},
  "Performance":{v:8,a:4,s:1,t:1,preco:3200},
  "Crescimento":{v:12,a:8,s:1,t:1,preco:4500,tiktok:1},
  "Start":{v:0,a:0,s:1,t:1,preco:1700},
  "Media":{v:4,a:8,s:1,t:1,preco:2200,edicao:1},
  "Master":{v:8,a:8,s:1,t:1,preco:2600,edicao:1},
  "Personalizado":{v:4,a:4,s:1,t:0,preco:0}
};
const coOpcao=n=>({plano:n,...CO_PLANOS[n],preco:CO_PLANOS[n].preco||""});
const coNova=()=>({cliente:"",ops:[coOpcao("Performance")],impl:"750",meses:"",venc:"",obs:""});
let CO=coNova();
const coNum=v=>{const s=String(v??"").trim().replace(/[^\d.,]/g,"");if(!s)return 0;return +(s.includes(",")?s.replace(/\./g,"").replace(",","."):/^\d{1,3}(\.\d{3})+$/.test(s)?s.replace(/\./g,""):s)||0};
const coR=v=>{const n=coNum(v);return n.toLocaleString("pt-BR",{minimumFractionDigits:n%1?2:0,maximumFractionDigits:2})};
const coLista=l=>l.length<2?l.join(""):l.slice(0,-1).join(", ")+" e "+l[l.length-1];
const coQtd=(n,um,mais)=>`${n} ${n===1?um:mais}`;
const CO_LOGO="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9Ii05MTggLTkxOCAxMDk2MiAxODM2IiB3aWR0aD0iMTA5NjIiIGhlaWdodD0iMTgzNiI+PHBhdGggaWQ9InNpbWJvbG8iIGZpbGw9IiNmZmZmZmYiIGZpbGwtcnVsZT0iZXZlbm9kZCIgZD0iTS05MTcuMzcsLTkxNy4zN0g5MTcuMzdWOTE3LjM3SC05MTcuMzdaTS04NzUuMzcsLTg3NS4zN0g4NzUuMzdWODc1LjM3SC04NzUuMzdaTTE0Ny44NTEsLTczNi42MjhMODc1LjM3LC0xNjkuOTc4TDg3NS4zNywxOTUuMDczTDE5OC4wOTIsLTMzMi40NDVMLTIxNC44MzksMTk3LjcxN0wtNDQyLjA1MiwyMC43NDZaTS0xNDcuODUxLDczNi42MjhMLTg3NS4zNywxNjkuOTc4TC04NzUuMzcsLTE5NS4wNzNMLTE5OC4wOTIsMzMyLjQ0NUwyMTQuODM5LC0xOTcuNzE3TDQ0Mi4wNTIsLTIwLjc0NloiLz48cGF0aCBpZD0ibm9tZSIgZmlsbD0iI2ZmZmZmZiIgZD0iTTIxNzMuOTU1IDM1OC44MDNIMTQ3NC4yODhWMTM3LjE4TDE3ODcuNzIxIC0zNy45OTRDMTgxMy43NDMgLTUyLjA1NCAxODI5LjkzNyAtNjUuOTQ4IDE4MzYuMjQ5IC03OS42NzZDMTg0Mi41OTggLTkzLjM4NiAxODQ1Ljc2MyAtMTA5Ljc0NiAxODQ1Ljc2MyAtMTI4LjczN1YtMTQ4Ljc5NkMxODQ1Ljc2MyAtMTY2LjM3MSAxODM4LjM4NCAtMTc1LjE4NSAxODIzLjYwNiAtMTc1LjE4NUgxODE5LjM3NEMxODA0LjYxNSAtMTc1LjE4NSAxNzk3LjIxNyAtMTY2LjM3MSAxNzk3LjIxNyAtMTQ4Ljc5NlYtODcuNTg5SDE0NjIuNjk0Vi0xNTYuMTc2QzE0NjIuNjk0IC0yMjUuMTEyIDE0ODIuMzY3IC0yNzcuNzA2IDE1MjEuNzg1IC0zMTMuOTZDMTU2MS4xNjcgLTM1MC4xNzYgMTYxNS42OTQgLTM2OC4zMDIgMTY4NS4zNDggLTM2OC4zMDJIMTk1Ni41NjVDMjAyNi4yMTkgLTM2OC4zMDIgMjA4MC43MjggLTM1MC4xNzYgMjEyMC4xMjggLTMxMy45NkMyMTU5LjUyOCAtMjc3LjcwNiAyMTc5LjIzNyAtMjI1LjExMiAyMTc5LjIzNyAtMTU2LjE3NlYtMTA4LjY5N0MyMTc5LjIzNyAtODEuOTM5IDIxNzQuNDcxIC01Ni4yODYgMjE2NC45OTMgLTMxLjY2NEMyMTU1LjQ3OSAtNy4wMjIgMjEzOC4yNTQgMTYuNzE3IDIxMTMuMjgyIDM5LjU3M0MyMDg4LjMxIDYyLjQ0NyAyMDUyLjI0IDg1LjEzOCAyMDA1LjExMSAxMDcuNjQ0TDE5NTQuNDQ5IDEzMS45MTdIMjE3My45NTVWMzU4LjgwM1pNMjIzNi4yMTEgLTM1OC44MDdIMjU4OS43NDRWMTI3LjcwM0gyODA5LjI1VjM1OC44MDNIMjIzNi4yMTFWLTM1OC44MDdaTTM0OTYuMzExIDI2OS41NUMzNjczLjgyMyAyNjkuNTUgMzc4Ny43MTcgMTYwLjc5MSAzNzg3LjcxNyAtMC4zMDVDMzc4Ny43MTcgLTE2MS40MDIgMzY3My44MjMgLTI3MC4xNDMgMzQ5Ni4zMTEgLTI3MC4xNDNIMzMwMi4zODVWMjY5LjU1SDM0OTYuMzExWk0zMTk5Ljc5IC0zNTkuNDMySDM1MDIuNDU4QzM3MzMuMzM3IC0zNTkuNDMyIDM4OTAuMzExIC0yMTMuNzIxIDM4OTAuMzExIC0wLjMwNUMzODkwLjMxMSAyMTMuMTI4IDM3MzMuMzM3IDM1OC44MjEgMzUwMi40NTggMzU4LjgyMUgzMTk5Ljc5Vi0zNTkuNDMyWk00MDU3LjQ5OSAtMzU5LjQzMkg0MTYwLjA5NFYzNTguODAzSDQwNTcuNDk5Vi0zNTkuNDMyWk00ODgzLjQyNiAtNC40MDlINDk4MS45MzZWMjc1LjY5N0M0OTEwLjExIDMzNi4yNDEgNDgxMC41ODkgMzY3LjAyOSA0NzEwLjAxOSAzNjcuMDI5QzQ0ODkuNDI3IDM2Ny4wMjkgNDMyNy4zIDIxMi4wOTcgNDMyNy4zIC0wLjMwNUM0MzI3LjMgLTIxMi42OSA0NDg5LjQyNyAtMzY3LjYyMiA0NzEyLjA4IC0zNjcuNjIyQzQ4MjUuOTczIC0zNjcuNjIyIDQ5MjIuNDIyIC0zMjkuNjc1IDQ5ODguMDgyIC0yNTYuODE5TDQ5MjQuNDY0IC0xOTMuMjAyQzQ4NjQuOTY5IC0yNTAuNjczIDQ3OTcuMjI5IC0yNzYuMzA4IDQ3MTYuMTg0IC0yNzYuMzA4QzQ1NDkuOTcxIC0yNzYuMzA4IDQ0MjkuOTEzIC0xNjAuMzcxIDQ0MjkuOTEzIC0wLjMwNUM0NDI5LjkxMyAxNTcuNzE4IDQ1NDkuOTcxIDI3NS42OTcgNDcxNS4xNTMgMjc1LjY5N0M0Nzc1LjY5OCAyNzUuNjk3IDQ4MzIuMTM4IDI2Mi4zNTUgNDg4My40MjYgMjI5LjUyNVYtNC40MDlaTTUxODguMSAtMzU5LjQzMkg1MjkwLjY5NVYzNTguODAzSDUxODguMVYtMzU5LjQzMlpNNTY1OS4wNDEgLTI3MC4xNDNINTQxMi43NzdWLTM1OS40MzJINjAwNi44NjlWLTI3MC4xNDNINTc2MC42MjRWMzU4LjgyMUg1NjU5LjA0MVYtMjcwLjE0M1pNNjUxNC43MjYgOTcuMTU1IDYzNTkuNzk0IC0yNTQuNzc3IDYyMDQuODYyIDk3LjE1NUg2NTE0LjcyNlpNNjU1MC42NDcgMTc5LjI2N0g2MTY4Ljk1OUw2MDg5Ljk1NyAzNTguODIxSDU5ODQuMjdMNjMwOS41MzcgLTM1OS40NTFINjQxMS4xMDFMNjczNy4zOTcgMzU4LjgyMUg2NjI5LjY1TDY1NTAuNjQ3IDE3OS4yNjdaTTY4NTQuMzA5IC0zNTkuNDMySDY5NTYuOTAzVjI2OS41NUg3MzQ1Ljc4N1YzNTguODAzSDY4NTQuMzA5Vi0zNTkuNDMyWk04Mzc3LjkxNiAtMzU5LjQzMlYzNTguODAzSDgyNzUuMzIxVjM4LjY5SDc4NjIuODQ1VjM1OC44MDNINzc2MC4yNTFWLTM1OS40MzJINzg2Mi44NDVWLTUwLjU4MUg4Mjc1LjMyMVYtMzU5LjQzMkg4Mzc3LjkxNlpNODU5Ny40NDEgNDguOTRWLTM1OS40MzJIODcwMC4wNTRWNDQuODE4Qzg3MDAuMDU0IDIwMy44NzEgODc3Mi44OTEgMjc1LjY3OCA4OTAyLjE4OCAyNzUuNjc4QzkwMzEuNDY2IDI3NS42NzggOTEwNS4zNTMgMjAzLjg3MSA5MTA1LjM1MyA0NC44MThWLTM1OS40MzJIOTIwNC44NzRWNDguOTRDOTIwNC44NzQgMjU3LjIyMSA5MDkwLjk2MiAzNjcuMDExIDg5MDEuMTU3IDM2Ny4wMTFDODcxMi4zNjUgMzY3LjAxMSA4NTk3LjQ0MSAyNTcuMjIxIDg1OTcuNDQxIDQ4Ljk0TTk5MzkuNDY5IDE1Ni42ODdDOTkzOS40NjkgNzMuNTYzIDk4NzcuODk0IDM2LjY0NyA5NzY0LjAxOSAzNi42NDdIOTUyOC4wMjRWMjc1LjY5N0g5NzY0LjAxOUM5ODc3Ljg5NCAyNzUuNjk3IDk5MzkuNDY5IDIzOS43OTMgOTkzOS40NjkgMTU2LjY4N005NTI4LjAyNCAtMjc2LjMwOFYtNDYuNDc4SDk3MzguMzQ3Qzk4NDMuMDIxIC00Ni40NzggOTkwMi41MTcgLTg1LjQ3MyA5OTAyLjUxNyAtMTYxLjQwMkM5OTAyLjUxNyAtMjM3LjMxMyA5ODQzLjAyMSAtMjc2LjMwOCA5NzM4LjM0NyAtMjc2LjMwOEg5NTI4LjAyNFpNMTAwNDMuMDk0IDE2NC44NzZDMTAwNDMuMDk0IDI4OC4wMjcgOTk0OS43MzggMzU4LjgwMyA5NzY4LjEwNCAzNTguODAzSDk0MjUuNDExVi0zNTkuNDMySDk3NDcuNTg1Qzk5MTIuNzg2IC0zNTkuNDMyIDEwMDA1LjEzIC0yODkuNjUgMTAwMDUuMTMgLTE3My43MTNDMTAwMDUuMTMgLTk1Ljc0MSA5OTY1LjEyMyAtNDEuMzYyIDk5MDguNjgyIC0xMy42NDdDOTk4OS43MjcgOC45MzMgMTAwNDMuMDk0IDY5LjQ3NyAxMDA0My4wOTQgMTY0Ljg3NiIvPjwvc3ZnPg==";

/* ---------- o arquivo da proposta ---------- */
function coItens(o){const l=[];
  if(o.v>0)l.push(o.edicao?`Edição de até <b>${coQtd(o.v,"vídeo","vídeos")}</b> por mês`:`<b>${coQtd(o.v,"vídeo","vídeos")}</b> por mês`);
  if(o.a>0)l.push(`<b>${coQtd(o.a,"arte","artes")}</b> por mês`);
  if(o.s)l.push("<b>Social Media</b> em todas as plataformas");
  if(o.t)l.push(`<b>Tráfego Pago</b> (${o.tiktok?"Meta, Google e TikTok Ads":"Meta e Google Ads"})`);
  return l}
function coProposta(p){
  const nome=p.cliente.trim()||"Nome do cliente",ops=p.ops,duas=ops.length>1,tem=k=>ops.some(o=>k==="c"?o.v>0||o.a>0:o[k]),todas=k=>ops.every(o=>k==="c"?o.v>0||o.a>0:o[k]);
  const video=ops.some(o=>o.v>0),arte=ops.some(o=>o.a>0),filma=ops.some(o=>o.v>0&&!o.edicao),edita=ops.some(o=>o.v>0&&o.edicao);
  const oq=[tem("s")&&"social media",tem("t")&&"tráfego pago",video&&"vídeos",arte&&"artes"].filter(Boolean),tit=coLista(oq)||"marketing";
  const faz=[tem("s")&&"das suas redes",tem("t")&&"dos seus anúncios",tem("c")&&"da produção do conteúdo"].filter(Boolean);
  const so=k=>!duas||todas(k)?"":`<span class="tag">Não entra em todas as opções</span>`;
  const plats=`Facebook, Instagram, TikTok e Google Meu Negócio`,impl=coNum(p.impl),meses=+p.meses||0,venc=+p.venc||0;
  const cond=[meses&&[coQtd(meses,"mês","meses"),"Duração do contrato"],venc&&[`Todo dia ${venc}`,"Vencimento da mensalidade"],(meses||venc)&&impl&&["Após a assinatura",`Pagamento da implementação de R$ ${coR(impl)}`]].filter(Boolean);
  const inc=[
    tem("s")&&["Social Media","Cuidamos do dia a dia das suas redes pra sua equipe focar em atender e vender. Planejamos o calendário, publicamos por você, usamos templates prontos na identidade da marca e acompanhamos o mercado pra guiar o que publicar. Tudo no Facebook, Instagram e TikTok, com um time dedicado.",so("s")],
    tem("t")&&["Tráfego Pago",`Estruturamos e otimizamos campanhas no ${ops.some(o=>o.t&&o.tiktok)?"Meta Ads, Google Ads e TikTok Ads":"Meta Ads e Google Ads"} com foco em gerar leads qualificados e vender mais. Acompanhamento constante, ajustes semanais e decisões guiadas por dados.`,so("t")],
    tem("c")&&[video&&arte?"Vídeos e artes":video?"Vídeos":"Artes",filma?`Nossa equipe cuida de roteiro, captação, edição e direção de arte, com ${arte?"vídeos e artes pensados":"vídeos pensados"} pra vender.${edita?" Na opção com edição, você manda o material já captado.":""}`:edita?`Você manda o material já captado e a nossa equipe edita os vídeos${arte?" e produz as artes":""}, com direção de arte e foco em vender.`:"Nossa equipe cuida do planejamento, da direção de arte e da produção das artes, pensadas pra vender.",so("c")]
  ].filter(Boolean);
  const card=(o,i)=>`<article class="card plano${duas&&i===ops.length-1||!duas?" hi":""}"><h3>${o.plano==="Personalizado"?(duas?`Opção ${i+1}`:"Plano personalizado"):`Plano ${esc(o.plano)}`}</h3>
      <p class="preco"><small>R$</small>${coR(o.preco)}<em>por mês</em></p><ul>${coItens(o).map(x=>`<li><span>${x}</span></li>`).join("")}</ul></article>`;
  const zap=`https://wa.me/5543991258437?text=${encodeURIComponent(`Olá! Quero fechar a proposta da ${nome}.`)}`;
  return`<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#0b0b0d">
<title>Proposta para ${esc(nome)} | 2L Digital Hub</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
:root{color-scheme:dark;--o:#FF6B1A;--bg:#0b0b0d;--mut:#aeaeb4;--linha:rgba(255,255,255,.09);--borda:rgba(255,255,255,.13);
--vidro:linear-gradient(180deg,rgba(255,255,255,.085),rgba(255,255,255,.035) 45%,rgba(255,255,255,.03));
--brilho:inset 0 1px 0 rgba(255,255,255,.22),inset 1px 1px 1px -.5px rgba(255,255,255,.22),inset -1px -1px 1px -.5px rgba(255,255,255,.2),0 18px 40px -22px rgba(0,0,0,.9);
--botao:0 10px 28px -10px rgba(255,107,26,.75),inset 0 1px 0 rgba(255,255,255,.45),inset 0 -4px 10px -5px rgba(0,0,0,.3)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;background:var(--bg)}
body{margin:0;color:#fff;font-family:Poppins,system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.55;-webkit-font-smoothing:antialiased;
background:radial-gradient(760px 560px at 100% -60px,rgba(255,107,26,.26),transparent 70%),radial-gradient(700px 520px at -10% 100%,rgba(255,107,26,.13),transparent 70%),var(--bg);-webkit-print-color-adjust:exact;print-color-adjust:exact}
a{color:inherit}.w{max-width:1000px;margin:0 auto;padding:28px 22px 48px}
.top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:18px;border-bottom:1px solid var(--linha)}.top img{height:30px;display:block}.top span{font-size:13px;color:var(--mut)}
.pil{display:inline-flex;align-items:center;gap:10px;padding:8px 16px 8px 13px;border-radius:99px;background:rgba(255,107,26,.13);color:var(--o);font-weight:700;font-size:13px;overflow-wrap:anywhere}
.pil::before{content:"";flex:none;width:9px;height:9px;border-radius:50%;background:var(--o);box-shadow:0 0 0 4px rgba(255,107,26,.28)}
.hero{padding:44px 0 36px}h1{margin:20px 0 0;font-size:clamp(32px,6.4vw,56px);line-height:1.08;font-weight:800;letter-spacing:-.03em;max-width:15em}h1 i{font-style:normal;color:var(--o)}
.hero p{margin:18px 0 0;color:var(--mut);font-size:clamp(15px,2.2vw,18px);max-width:36em}
section.b{margin-top:44px}h2{margin:0 0 18px;font-size:26px;font-weight:800;letter-spacing:-.02em}h2 small{display:block;margin-top:2px;font-size:14.5px;font-weight:400;letter-spacing:0;color:var(--mut)}
.g{display:grid;gap:16px}@media(min-width:720px){.g2{grid-template-columns:1fr 1fr}.g3{grid-template-columns:repeat(3,1fr)}}
.card{background:var(--vidro);border:1px solid var(--borda);border-radius:22px;box-shadow:var(--brilho);padding:26px 24px;break-inside:avoid}
.hi{background:radial-gradient(75% 130% at 100% 0,rgba(255,107,26,.34),transparent 72%),var(--vidro);border-color:rgba(255,107,26,.5)}
h3{margin:0;font-size:19px;font-weight:700;letter-spacing:-.01em}.plano h3{color:var(--o)}
.preco{margin:12px 0 20px;font-size:46px;font-weight:800;letter-spacing:-.03em;line-height:1.05}.preco small{font-size:18px;font-weight:700;letter-spacing:0;margin-right:5px}.preco em{font-style:normal;font-size:15px;font-weight:400;letter-spacing:0;color:var(--mut);margin-left:8px;white-space:nowrap}
ul{list-style:none;margin:0;padding:0;display:grid;gap:12px}li{display:grid;grid-template-columns:24px 1fr;gap:10px;font-size:16px;color:#d6d6da}li b{color:#fff}
li::before{content:"";width:22px;height:22px;margin-top:1px;border-radius:7px;background:var(--o) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 22 22'%3E%3Cpath d='M6.5 11.5l3 3 6-6.5' fill='none' stroke='%230b0b0d' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/22px}
.um ul{gap:12px 28px}@media(min-width:720px){.um ul{grid-template-columns:1fr 1fr}.im{display:grid;grid-template-columns:1fr auto;gap:36px;align-items:center}.im .preco{margin:0}}
.im p{margin:0;color:var(--mut);font-size:15px}.im .preco{color:#fff;font-size:44px;margin-top:16px}.im .preco em{display:block;margin:8px 0 0}
.co b{display:block;font-size:21px;letter-spacing:-.02em;line-height:1.25}.co span{display:block;margin-top:4px;color:var(--mut);font-size:14px}
.in p{margin:10px 0 0;color:var(--mut);font-size:14.5px}.tag{display:inline-block;margin-top:14px;font-size:12.5px;font-weight:600;color:var(--o)}
.nota{margin:16px 0 0;padding:18px 22px;border-radius:18px;font-size:14.5px;color:var(--mut);white-space:pre-line}.nota b{color:#fff}
.cta{margin-top:52px;text-align:center}.cta p{margin:0 0 18px;font-size:22px;font-weight:700;letter-spacing:-.02em}
.bt{display:inline-block;background:var(--o);color:#0b0b0d;text-decoration:none;font-weight:700;font-size:17px;padding:16px 34px;border-radius:99px;box-shadow:var(--botao)}
footer{margin-top:52px;padding-top:20px;border-top:1px solid var(--linha);display:flex;flex-wrap:wrap;gap:8px 28px;justify-content:space-between;font-size:13px;color:var(--mut)}footer div{display:flex;flex-wrap:wrap;gap:6px 22px}footer a{text-decoration:none}footer i{font-style:italic}
</style></head><body><div class="w">
<header class="top"><img src="${CO_LOGO}" alt="2L Digital Hub"><span>Proposta comercial</span></header>
<section class="hero"><span class="pil">Proposta para ${esc(nome)}</span><h1>${tit[0].toUpperCase()+tit.slice(1)} <i>pra vender mais.</i></h1>
<p>Cuidamos ${coLista(faz)||"do seu marketing"}, pra sua equipe focar em atender e vender.${duas?` Veja as ${ops.length===2?"duas":"três"} opções e escolha a que faz mais sentido.`:""}</p></section>
<section><h2>${duas?"Escolha o plano":"Seu plano"}<small>${duas?"Valores mensais.":meses?`Contrato de ${coQtd(meses,"mês","meses")}.`:"Valor mensal."}</small></h2><div class="g ${duas?"g"+ops.length:"um"}">${ops.map(card).join("")}</div></section>
${impl?`<section class="b"><h2>Implementação<small>Taxa única${duas?", válida para todas as opções":""}.</small></h2><div class="card im"><p>Todo plano começa com a casa em ordem. Atualizamos a identidade digital da marca no ${plats}, criamos os novos templates, atualizamos avatar, capas e destaques e fazemos o onboarding completo com o seu time antes de produzir o primeiro conteúdo.</p><p class="preco"><small>R$</small>${coR(impl)}<em>pagamento único, no início</em></p></div></section>`:""}
${cond.length?`<section class="b"><h2>Condições</h2><div class="g g${Math.min(3,cond.length)}">${cond.map(c=>`<div class="card co"><b>${c[0]}</b><span>${c[1]}</span></div>`).join("")}</div></section>`:""}
<section class="b"><h2>O que está incluso</h2><div class="g g${inc.length}">${inc.map(c=>`<article class="card in"><h3>${c[0]}</h3><p>${c[1]}</p>${c[2]}</article>`).join("")}</div>
${tem("t")?`<p class="card nota"><b>Verba de anúncios.</b> O valor investido nos anúncios é pago direto nas plataformas e não está incluso nos valores acima.</p>`:""}${p.obs.trim()?`<p class="card nota"><b>Observação.</b> ${esc(p.obs.trim())}</p>`:""}</section>
<section class="cta"><p>Quer fechar? Chama a gente no WhatsApp.</p><a class="bt" href="${esc(zap)}" target="_blank" rel="noopener">Falar no WhatsApp</a></section>
<footer><div><a href="https://www.instagram.com/2ldigitalhub" target="_blank" rel="noopener">@2ldigitalhub</a><a href="https://www.2ldigitalhub.com.br" target="_blank" rel="noopener">www.2ldigitalhub.com.br</a><a href="https://wa.me/5543991258437" target="_blank" rel="noopener">(43) 99125-8437</a></div><i>É melhor que sejam 2.</i></footer>
</div></body></html>`}

/* ---------- telas ---------- */
function coEstilo(){if($("#coCss"))return;const st=document.createElement("style");st.id="coCss";st.textContent=`
  .co-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 16px}.co-top h1{margin:0}.co-top>div{display:flex;gap:8px;flex-wrap:wrap}
  .co-tela{display:block;width:min(100%,calc((100vh - 220px)*16/9));min-width:min(100%,640px);margin:0 auto;aspect-ratio:16/9;border:1px solid var(--line);border-radius:var(--r,18px);background:#0b0b0d}.co-tela:fullscreen{width:100%;margin:0;border:0;border-radius:0;aspect-ratio:auto}
  .co-duas{display:grid;grid-template-columns:minmax(320px,400px) minmax(0,1fr);gap:20px;align-items:start}
  .co-form{display:grid;gap:14px}.co-form .sec{display:grid;gap:12px;padding:18px;margin:0}
  .co-l2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.co-l3{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:10px}
  .co-ops{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:14px}.co-ops label{display:inline-flex;align-items:center;gap:8px;min-height:32px;cursor:pointer}
  .co-oh{display:flex;align-items:center;justify-content:space-between;min-height:28px}.co-oh button{border:0;background:none;color:var(--muted);font-size:13px;padding:6px;cursor:pointer}
  .co-ver{position:sticky;top:84px;width:100%;height:calc(100vh - 190px);min-height:520px;border:1px solid var(--line);border-radius:var(--r,18px);background:#0b0b0d}
  @media(max-width:900px){.co-duas{grid-template-columns:minmax(0,1fr)}.co-ver{position:static;height:75vh}.co-l3{grid-template-columns:1fr 1fr}.co-l3>:first-child{grid-column:1/-1}}`;document.head.appendChild(st)}
const coEntra=v=>{flushTimers();S.view=v;S.fichaId=null;renderTop();$("#layer").innerHTML="";coEstilo();return $("#main")};
const coLink=()=>new URL("comercial/",location.origin+location.pathname).href;

function renderApresentacao(){
  if(!can("contratos"))return renderInicio();
  coEntra("apresentacao").innerHTML=`<div class="co-top"><h1>Apresentação</h1><div><button class="btn" id="coCop">Copiar link</button><button class="btn primary" id="coCheia">Tela cheia</button></div></div>
    <iframe class="co-tela" id="coTela" title="Apresentação comercial" src="comercial/" allow="fullscreen" allowfullscreen></iframe>`;
  $("#coCop").onclick=async()=>{try{await navigator.clipboard.writeText(coLink());toast("Link copiado.")}catch(e){prompt("Copie o link:",coLink())}};
  // no iPhone não existe tela cheia para quadro interno: abre a página inteira
  $("#coCheia").onclick=()=>{const f=$("#coTela");if(f.requestFullscreen)f.requestFullscreen().then(()=>f.contentWindow.focus()).catch(()=>window.open(coLink(),"_blank","noopener"));else window.open(coLink(),"_blank","noopener")};
}

function renderPropostas(){
  if(!can("contratos"))return renderInicio();
  const m=coEntra("propostas");
  m.innerHTML=`<div class="co-top"><h1>Propostas</h1><div><button class="btn" id="coLimpa">Limpar</button><button class="btn primary" id="coBaixa">Baixar proposta</button></div></div>
    <div class="co-duas"><div class="co-form" id="coForm"></div><iframe class="co-ver" id="coVer" title="Como o cliente vê" sandbox="allow-popups"></iframe></div>`;
  $("#coLimpa").onclick=()=>{CO=coNova();coForm();coVer(1)};
  $("#coBaixa").onclick=coBaixar;
  const f=$("#coForm");
  const le=e=>{const el=e.target,k=el.dataset.k,i=el.closest("[data-i]")?.dataset.i;if(!k)return;
    if(i==null)CO[k]=el.value;
    else{const o=CO.ops[i];
      if(k==="plano"){CO.ops[i]=coOpcao(el.value);coForm();$(`#coForm [data-i="${i}"] [data-k="plano"]`)?.focus()}
      else if(el.type==="checkbox")o[k]=el.checked?1:0;else if(k==="preco")o[k]=el.value;else o[k]=Math.max(0,Math.min(99,parseInt(el.value,10)||0))}
    coVer()};
  f.addEventListener("input",le);
  f.addEventListener("click",e=>{const r=e.target.closest("[data-tira]");if(r){CO.ops.splice(+r.dataset.tira,1);coForm();coVer(1)}
    else if(e.target.closest("#coMais")&&CO.ops.length<3){CO.ops.push(coOpcao("Crescimento"));coForm();coVer(1)}});
  coForm();coVer(1);
}
function coForm(){
  const f=$("#coForm");if(!f)return;const n=CO.ops.length;
  f.innerHTML=`<section class="sec"><label class="field"><span>Nome do cliente</span><input class="in" data-k="cliente" maxlength="80" autocomplete="off" placeholder="Ex.: Loja Exemplo Veículos" value="${esc(CO.cliente)}"></label></section>
    ${CO.ops.map((o,i)=>`<section class="sec" data-i="${i}">${n>1?`<div class="co-oh"><b>Opção ${i+1}</b><button type="button" data-tira="${i}">Tirar</button></div>`:""}
      <div class="co-l2"><label class="field"><span>Plano</span><select class="in" data-k="plano">${Object.keys(CO_PLANOS).map(x=>`<option${x===o.plano?" selected":""}>${x}</option>`).join("")}</select></label>
      <label class="field"><span>Valor por mês (R$)</span><input class="in" data-k="preco" inputmode="decimal" placeholder="0" value="${o.preco===""?"":esc(typeof o.preco==="number"?coR(o.preco):o.preco)}"></label></div>
      <div class="co-l2"><label class="field"><span>Vídeos por mês</span><input class="in" type="number" min="0" max="99" data-k="v" value="${o.v}"></label><label class="field"><span>Artes por mês</span><input class="in" type="number" min="0" max="99" data-k="a" value="${o.a}"></label></div>
      <div class="co-ops"><label><input type="checkbox" data-k="s"${o.s?" checked":""}> Social Media</label><label><input type="checkbox" data-k="t"${o.t?" checked":""}> Tráfego Pago</label><label><input type="checkbox" data-k="edicao"${o.edicao?" checked":""}> Vídeo só edição</label></div></section>`).join("")}
    ${n<3?`<button class="btn" type="button" id="coMais">+ Outra opção de plano</button>`:""}
    <section class="sec"><div class="co-l3"><label class="field"><span>Implementação (R$)</span><input class="in" data-k="impl" inputmode="decimal" placeholder="Sem taxa" value="${esc(CO.impl)}"></label>
      <label class="field"><span>Contrato</span><select class="in" data-k="meses"><option value="">Não citar</option>${[3,6,12].map(x=>`<option value="${x}"${+CO.meses===x?" selected":""}>${x} meses</option>`).join("")}</select></label>
      <label class="field"><span>Vencimento</span><select class="in" data-k="venc"><option value="">Não citar</option>${[5,10,15,20,25,30].map(x=>`<option value="${x}"${+CO.venc===x?" selected":""}>Dia ${x}</option>`).join("")}</select></label></div>
      <label class="field"><span>Observação (opcional)</span><textarea class="in" data-k="obs" rows="2" maxlength="600" placeholder="Combinado especial, desconto, prazo…">${esc(CO.obs)}</textarea></label></section>`;
}
let coT=0;
function coVer(ja){clearTimeout(coT);coT=setTimeout(()=>{const v=$("#coVer");if(v)v.srcdoc=coProposta(CO)},ja?0:450)}
function coBaixar(){
  if(!CO.cliente.trim()){toast("Falta o nome do cliente.");$('#coForm [data-k="cliente"]').focus();return}
  const sem=CO.ops.findIndex(o=>coNum(o.preco)<=0);if(sem>=0){toast("Falta o valor do plano.");$(`#coForm [data-i="${sem}"] [data-k="preco"]`).focus();return}
  if(CO.ops.some(o=>!coItens(o).length)){toast("Escolha pelo menos um serviço em cada opção.");return}
  const a=document.createElement("a"),u=URL.createObjectURL(new Blob([coProposta(CO)],{type:"text/html;charset=utf-8"}));
  a.href=u;a.download=`Proposta 2L - ${CO.cliente.trim().replace(/[\\/:*?"<>|]+/g," ").replace(/\s+/g," ")}.html`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);
  toast("Proposta baixada. É só mandar o arquivo para o cliente.");
}
GL_GRUPOS.comercial={views:["apresentacao","propostas"],itens:()=>[["apresentacao","Apresentação",()=>renderApresentacao()],["propostas","Propostas",()=>renderPropostas()]]};
