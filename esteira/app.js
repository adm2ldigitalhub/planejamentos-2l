// Esteira de posts — 2L Digital Hub
// Página separada do sistema de planejamentos: mesmo login (Supabase) e mesmo config.js.
"use strict";
const CFG = window.APP_CONFIG || {};
const R = window.EsteiraRender;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
const ok = ({ data, error }) => { if (error) throw error; return data; };
const S = { email: null, admin: false, lojas: [], tpls: [], cfg: {}, clients: [], fontsReady: false };
const MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
const TIPOS = { anuncio: "Anúncio", vendido: "Vendido", comunicado: "Comunicado", imovel: "Imóvel" };
const STATUS = { novo: "Novo", revisado: "Revisado", salvo: "Salvo no Drive", concluido: "Concluído", postado: "Postado" };
// status antigos ("pronto", "erro") contam como novo; a ordem serve para ordenar a lista
const stDe = s => STATUS[s] ? s : "novo";
const ST_ORDEM = { novo: 0, revisado: 1, salvo: 2, concluido: 3, postado: 4 };
// concluído e postado saem da lista "em andamento"
const fim = s => s === "concluido" || s === "postado";
const CAMPOS_CARRO = [["marca", "Marca"], ["modelo", "Modelo"], ["versao", "Versão"], ["ano", "Ano"], ["km", "KM"], ["valor", "Valor (R$)"], ["valor_de", "Preço antigo (De), só na versão De/Por"],
  ["cambio", "Câmbio"], ["motor", "Motor"], ["combustivel", "Combustível"], ["detalhes", "Detalhe curto (capa)"]];
const CAMPOS_IMOVEL = [["tipo_imovel", "Tipo (CASA, APTO…)"], ["negocio", "Negócio (Venda/Locação)"], ["valor", "Valor (R$)"], ["bairro", "Bairro"], ["cidade", "Cidade"],
  ["condominio", "Condomínio"], ["area", "Área (m²)"], ["quartos", "Quartos"], ["suites", "Suítes"], ["banheiros", "Banheiros"], ["vagas", "Vagas"], ["destaque", "Destaque"]];

// ---------------- utilidades ----------------
function toast(msg, ms = 3200) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
function erro(e) { console.error(e); toast("Erro: " + (e?.message || e), 6000); }
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
const safeKey = p => p.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._\/-]+/g, "_");
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
const fmtData = d => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
function baixar(blob, nome) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const canvasBlob = (cv, type = "image/png", q) => new Promise(r => cv.toBlob(r, type, q));
const blobB64 = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(",")[1]); f.readAsDataURL(b); });

// arquivos do bucket (camadas, fontes, fotos) -> URL local
const blobCache = new Map(), imgCache = new Map();
function fileUrl(path) {
  if (!blobCache.has(path)) {
    const p = (async () => { const { data, error } = await sb.storage.from("esteira").download(path); if (error) throw error; return URL.createObjectURL(data); })();
    blobCache.set(path, p); p.catch(() => blobCache.delete(path));
  }
  return blobCache.get(path);
}
function storageImg(path) {
  if (!imgCache.has(path)) { const p = fileUrl(path).then(R.loadImage); imgCache.set(path, p); p.catch(() => imgCache.delete(path)); }
  return imgCache.get(path);
}
async function fontsReady() {
  if (S.fontsReady) return;
  if (!S.cfg.fontes) throw new Error("Os templates ainda não foram importados (aba Lojas).");
  await R.loadFonts(S.cfg.fontes, a => fileUrl(a));
  S.fontsReady = true;
}
// funções do Supabase (IA e Drive)
async function fn(nome, body) {
  const { data, error } = await sb.functions.invoke(nome, { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); msg = j.erro || j.error || msg; } catch (e) {}
    if (/not found|404|Failed to send/i.test(msg)) msg = ({ "esteira-ia": "A IA", "esteira-meta": "A postagem" }[nome] || "O Drive") + " ainda não foi configurado no Supabase (ver LEIA-ME da esteira).";
    throw new Error(msg);
  }
  return data;
}

// ---------------- dados base ----------------
async function loadBase() {
  const [lojas, tpls, cfg, clients] = await Promise.all([
    sb.from("esteira_lojas").select("*").order("nome"),
    sb.from("esteira_templates").select("*"),
    sb.from("esteira_config").select("data").eq("id", 1).maybeSingle(),
    sb.from("clients").select("id,name,status,interno,social").order("name")
  ]);
  S.lojas = ok(lojas) || []; S.tpls = ok(tpls) || []; S.cfg = (ok(cfg) || {}).data || {}; S.clients = ok(clients) || [];
  // quem tem social media: só o que está marcado no pacote do cliente (ficha da AURIA). O "Responsável" da aba
  // Postagens não conta: cliente sem social media com conteúdo também tem uma social media para enviar o material.
  S.social = new Set(S.clients.filter(c => c.social).map(c => c.id));
  if (!S.social.size) S.social = null;   // sem dado nenhum, não restringe
}
const lojaObj = nome => S.lojas.find(l => l.nome === nome) || { nome, dados: {} };
const lojaLabel = nome => { const l = lojaObj(nome); const c = S.clients.find(c => c.id === l.client_id); return c ? c.name : nome; };
function tplDo(loja, tipo, variacao = "padrao") {
  const tt = tipo === "anuncio" ? "anuncio" : tipo;
  const list = S.tpls.filter(t => t.loja === loja && t.tipo === tt && t.liberado);
  return list.find(t => t.variacao === variacao) || list.find(t => t.variacao === "padrao") || null;
}
const variacoes = (loja, tipo) => [...new Set(S.tpls.filter(t => t.loja === loja && t.tipo === tipo && t.liberado).map(t => t.variacao))];
const tiposDaLoja = loja => Object.keys(TIPOS).filter(t => tplDo(loja, t));
// loja fora da esteira: desligada à mão ("Usar na esteira: Não") ou cliente encerrado/em pausa na AURIA
const CLI_FORA = { encerrado: "cliente inativo", pausado: "cliente em pausa" };
const foraCli = l => { const c = l.client_id && S.clients.find(c => c.id === l.client_id); return c ? CLI_FORA[c.status] || "" : ""; };
const lojaUsavel = l => l.ativo !== false && !foraCli(l);
// cliente sem social media na AURIA: a loja fica só para comunicado (não entra em lotes de anúncio/vendido)
const soComunicado = l => !!(S.social && l.client_id && !S.social.has(l.client_id));
const lojasCom = tipo => S.lojas.filter(l => lojaUsavel(l) && (tipo === "comunicado" || !soComunicado(l)) && tplDo(l.nome, tipo));
// artes que a loja precisa ter liberadas: comunicado sempre; com social media, também a do post (anúncio ou imóvel)
function faltaArte(l) {
  const f = [];
  if (!soComunicado(l) && !tplDo(l.nome, "anuncio") && !tplDo(l.nome, "imovel")) f.push("post");
  if (!tplDo(l.nome, "comunicado")) f.push("comunicado");
  return f;
}
// todo cliente ativo ou em iniciação da AURIA ganha a loja sozinho (administrador, ao abrir a esteira)
async function criarLojasQueFaltam() {
  // esteira_config.sem_esteira: clientes que não usam a esteira nem para comunicado (ex.: só recebem conteúdo)
  const comLoja = new Set(S.lojas.map(l => l.client_id).filter(Boolean)), nomes = new Set(S.lojas.map(l => l.nome)), fora = new Set(S.cfg.sem_esteira || []);
  const rows = S.clients.filter(c => !c.interno && !fora.has(c.id) && ["ativo", "onboarding"].includes(c.status || "ativo") && !comLoja.has(c.id) && !nomes.has(c.name))
    .map(c => ({ nome: c.name, client_id: c.id }));
  if (!rows.length) return;
  const { error } = await sb.from("esteira_lojas").upsert(rows, { onConflict: "nome", ignoreDuplicates: true });
  if (error) return console.warn("lojas novas:", error);
  await loadBase();
}

// ---------------- login / navegação ----------------
async function boot() {
  if (!CFG.SUPABASE_URL) { $("#main").innerHTML = `<div class="empty">Preencha o config.js do sistema primeiro.</div>`; return; }
  const { data } = await sb.auth.getSession();
  if (!data.session) return viewLogin();
  S.email = data.session.user.email;
  // permissões da AURIA (Ajustes > Acessos): "esteira" para usar, "acessos" para configurar lojas e templates
  let perms = [];
  try { perms = ok(await sb.rpc("my_perms")) || []; } catch (e) { console.error(e); }
  S.admin = perms.includes("acessos");
  // templates: administrador e a equipe Social (social media e designers). O banco confere de novo ao gravar
  S.editaTpl = S.admin;
  if (!S.admin) try { S.editaTpl = ok(await sb.rpc("pode_template")) === true; } catch (e) { console.error(e); }
  $("#who").textContent = S.email + (S.admin ? " · admin" : "");
  if (!perms.includes("esteira")) {
    $("#main").innerHTML = `<div class="empty"><strong>Seu login não tem acesso à esteira</strong>Peça para o administrador liberar em Ajustes &gt; Gerenciar acessos.</div>`;
    return;
  }
  try { await loadBase(); } catch (e) {
    $("#main").innerHTML = `<div class="empty"><strong>Banco da esteira não encontrado</strong>Rode o arquivo <b>esteira/esteira.sql</b> no Supabase (SQL Editor) e recarregue.<br><span class="small">${esc(e.message)}</span></div>`;
    return;
  }
  if (S.admin) await criarLojasQueFaltam().catch(e => console.warn(e));
  window.addEventListener("hashchange", route);
  route();
}
function viewLogin() {
  $("#tabs").innerHTML = "";
  $("#main").innerHTML = `<form class="login card" id="lf"><h1>Entrar</h1><p class="sub">Mesmo login do sistema de planejamentos.</p>
    <input id="le" type="email" placeholder="e-mail" required style="margin-bottom:8px"><input id="lp" type="password" placeholder="senha" required style="margin-bottom:12px">
    <button class="btn primary" style="width:100%">Entrar</button></form>`;
  $("#lf").onsubmit = async ev => {
    ev.preventDefault();
    const { error } = await sb.auth.signInWithPassword({ email: $("#le").value, password: $("#lp").value });
    if (error) return toast("Login inválido");
    location.reload();
  };
}
function renderTabs(v) {
  $("#tabs").innerHTML = v === "lojas" ? `<a href="#fila" class="gerenciar">‹ Voltar aos posts</a>`
    : S.editaTpl ? `<a href="#lojas" class="gerenciar" title="${S.admin ? "Lojas, artes, fontes e instruções da IA" : "Artes e chamadas finais de cada loja"}">Gerenciar modelos</a>` : "";
  const t = document.querySelector(".top"); if (t) document.documentElement.style.setProperty("--topH", t.offsetHeight + "px");
}
let leaveHooks = [];
function route() {
  leaveHooks.forEach(f => { try { f(); } catch (e) {} }); leaveHooks = [];
  let [v, ...rest] = (location.hash.slice(1) || "fila").split("/");
  if (!S.editaTpl && (v === "lojas" || v === "ajustar")) { v = "fila"; rest = []; history.replaceState(null, "", "#fila"); }   // templates: só quem edita
  const arg = rest.length ? decodeURIComponent(rest.join("/")) : null;
  renderTabs(v === "post" || v === "novo" || v === "comunicado" ? "fila" : v === "ajustar" ? "lojas" : v);
  window.scrollTo(0, 0);
  const views = { fila: viewFila, novo: viewNovo, post: viewPost, comunicado: viewComunicado, lojas: viewLojas, ajustar: viewAjustar };
  Promise.resolve((views[v] || viewFila)(arg)).catch(erro);
}

// ---------------- leitura simples da mensagem do lojista (sem IA) ----------------
const MARCAS = ["VOLKSWAGEN", "VW", "CHEVROLET", "GM", "FIAT", "FORD", "HONDA", "TOYOTA", "HYUNDAI", "RENAULT", "NISSAN", "JEEP", "PEUGEOT", "CITROEN", "CITROËN",
  "MITSUBISHI", "KIA", "BMW", "AUDI", "MERCEDES", "MERCEDES-BENZ", "YAMAHA", "CAOA CHERY", "CHERY", "BYD", "GWM", "RAM", "VOLVO", "LAND ROVER", "SUZUKI", "SUBARU",
  "DODGE", "PORSCHE", "MINI", "JAC", "LIFAN", "TROLLER", "KAWASAKI", "DAFRA", "SHINERAY", "HAOJUE", "TRIUMPH", "HARLEY-DAVIDSON", "BAJAJ"];
const MODELO_MARCA = {
  CHEVROLET: "ONIX PRISMA S10 CRUZE TRACKER SPIN COBALT CELTA CORSA MONTANA CAMARO EQUINOX TRAILBLAZER AGILE CLASSIC ASTRA VECTRA MERIVA ZAFIRA",
  VOLKSWAGEN: "GOL SAVEIRO POLO VIRTUS T-CROSS NIVUS AMAROK UP FOX VOYAGE JETTA GOLF TIGUAN TAOS CROSSFOX SPACEFOX PARATI KOMBI",
  FIAT: "PALIO UNO STRADA TORO MOBI ARGO CRONOS SIENA DOBLO DOBLÒ FIORINO PULSE FASTBACK IDEA PUNTO BRAVO WEEKEND GRAND",
  HYUNDAI: "HB20 HB20S CRETA TUCSON IX35 AZERA ELANTRA SANTA", HONDA: "CIVIC CITY FIT HR-V HRV WR-V CR-V CG BIZ CB XRE POP PCX TITAN FAN TWISTER BROS NXR",
  TOYOTA: "COROLLA HILUX ETIOS YARIS SW4 RAV4 PRIUS", FORD: "KA FIESTA FOCUS ECOSPORT RANGER FUSION EDGE TERRITORY MAVERICK",
  RENAULT: "SANDERO LOGAN DUSTER KWID OROCH CAPTUR CLIO MEGANE FLUENCE STEPWAY", JEEP: "COMPASS RENEGADE COMMANDER WRANGLER CHEROKEE",
  NISSAN: "KICKS VERSA FRONTIER MARCH SENTRA LIVINA TIIDA", PEUGEOT: "208 2008 3008 207 206 308 408 PARTNER", CITROEN: "C3 C4 AIRCROSS CACTUS",
  MITSUBISHI: "L200 PAJERO OUTLANDER ASX ECLIPSE LANCER", YAMAHA: "FAZER FACTOR XTZ LANDER CROSSER NMAX MT-03 MT-07 YBR NEO", KIA: "SPORTAGE CERATO SORENTO PICANTO SOUL STONIC",
};
function parseMensagem(msg) {
  const d = {}; if (!msg) return d;
  const txt = msg.replace(/\r/g, "");
  const linhas = txt.split("\n").map(l => l.trim()).filter(Boolean);
  const vm = txt.match(/R\$\s*([\d.]+(?:,\d{2})?)/i) || txt.match(/(?:valor|pre[cç]o|por)\s*:?\s*([\d]{2,3}(?:\.\d{3})+)/i);
  if (vm) d.valor = vm[1];
  const km = txt.match(/([\d][\d.]*)\s*(?:mil\s*)?km\b/i) || txt.match(/\bkm\s*:?\s*([\d.]+)/i);
  if (km) d.km = /mil\s*km/i.test(km[0]) ? String(parseInt(km[1]) * 1000) : km[1];
  const ano = txt.match(/\b((?:19[89]|20[0-4])\d)\s*\/\s*((?:19[89]|20[0-4])\d|\d{2})\b/) || txt.match(/\b((?:19[89]|20[0-4])\d)\b/);
  if (ano) d.ano = ano[2] ? `${ano[1]}/${ano[2].length === 2 ? ano[1].slice(0, 2) + ano[2] : ano[2]}` : ano[1];
  const cam = txt.match(/autom[aá]tic[oa]|manual|cvt|automatizad[oa]/i); if (cam) d.cambio = cam[0][0].toUpperCase() + cam[0].slice(1).toLowerCase();
  const comb = txt.match(/\b(flex|diesel|gasolina|el[eé]trico|h[ií]brido|gnv)\b/i); if (comb) d.combustivel = comb[1][0].toUpperCase() + comb[1].slice(1).toLowerCase();
  const mot = txt.match(/\b(\d\.\d)(\s*(?:turbo|tsi|tfsi|t))?\b/i); if (mot) d.motor = mot[0].trim().toUpperCase().replace(/\s+/g, " ");
  // título: primeira linha
  let t = (linhas[0] || "").toUpperCase().replace(/R\$.*$/, "").replace(/\b(19[89]\d|20[0-4]\d)(\s*\/\s*\d{2,4})?\b/g, "").replace(/\s{2,}/g, " ").trim();
  let marca = MARCAS.find(m => t.startsWith(m + " "));
  if (marca) t = t.slice(marca.length).trim();
  const palavras = t.split(" ").filter(Boolean);
  if (!marca && palavras[0]) marca = Object.keys(MODELO_MARCA).find(k => MODELO_MARCA[k].split(" ").includes(palavras[0]));
  if (marca) d.marca = marca === "VW" ? "VOLKSWAGEN" : marca === "GM" ? "CHEVROLET" : marca;
  if (palavras.length) { d.modelo = palavras[0]; d.versao = palavras.slice(1).join(" "); }
  // destaques para a legenda: linhas que não são título/valor/km
  d.destaques = linhas.slice(1).filter(l => !/R\$|^\d[\d.]*\s*km$/i.test(l) && l.length < 80);
  return d;
}
function nomeCarro(d) {
  if (d.tipo === "imovel") return [d.tipo_imovel, d.bairro].filter(Boolean).join(" ").toUpperCase() || "IMOVEL";
  return [d.marca, d.modelo, d.versao, (d.ano || "").split("/").pop()].filter(Boolean).join(" ").toUpperCase().replace(/[\\/:*?"<>|]+/g, "-").trim() || "CARRO";
}
// conversa exportada do WhatsApp (_chat.txt): só o texto das mensagens
function textoDoChat(chat) {
  return chat.replace(/\r/g, "").split("\n").map(l => l
    .replace(/^‎?\[?\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\]?\s*(?:-\s*)?/, "")
    .replace(/^[^:]{1,40}:\s/, "")).filter(l => l && !/<anexado|anexado:|\.(jpe?g|png|webp|heic|mp4|opus)\b|omitid|mensagens e chamadas|criptografia/i.test(l)).join("\n").trim();
}
// foto -> JPEG até 1600px (economiza espaço no Supabase)
async function comprimir(blob) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  const out = await canvasBlob(cv, "image/jpeg", 0.86);
  return { blob: out, w: cv.width, h: cv.height };
}

// ---------------- ARQUIVOS DE UM POST (usado no editor e no "baixar vários") ----------------
const fundoDe = t => t?.render?.fundo_camada ? S.tpls.find(x => x.loja === t.loja && x.arte === t.render.fundo_camada && x.variacao === t.variacao) || S.tpls.find(x => x.loja === t.loja && x.arte === t.render.fundo_camada) : null;
// chamadas finais (último card do carrossel): a loja pode ter várias. Cada post fica com uma, escolhida no editor ou pelo revezamento.
// O sorteio usa o id do post: chamada nova só muda os posts que caírem nela, os outros continuam com a mesma.
const ctasDe = loja => S.tpls.filter(t => t.loja === loja && t.tipo === "cta" && t.liberado);
const hashTxt = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
function ctaDe(P) {
  const l = ctasDe(P.loja); if (l.length < 2) return l[0];
  return l.find(t => t.id === P.textos?._cta) || l.reduce((a, b) => hashTxt(P.id + b.id) > hashTxt(P.id + a.id) ? b : a);
}
async function ctaCanvas(t, P) {
  if (t.caixas?.length) await R.ensureFonts(t);
  const camada = await storageImg(t.camada_path), fundo = t.render?.fundo_path ? await storageImg(t.render.fundo_path) : null;
  return R.renderArte({ tpl: t, camada, fundo, foto: null, textos: R.textosPadrao(t, { ...(P.dados || {}), tipo: P.tipo }) });
}
// campos de dados que aparecem na arte (o resto só ajuda a legenda)
function camposDaArte(tpl) {
  const s = new Set();
  for (const cx of tpl?.caixas || []) for (const md of [cx.modelo, ...(cx.trechos || []).map(r => r.modelo)])
    for (const [, k] of String(md || "").matchAll(/\{(\w+)\}/g)) s.add(k === "valor_cent" ? "valor" : k === "valor_de_cent" ? "valor_de" : k);
  return s;
}
const tituloPost = P => P.tipo === "comunicado" ? "COMUNICADO " + lojaLabel(P.loja) : (P.tipo === "vendido" ? "VENDIDO " : "") + nomeCarro({ ...(P.dados || {}), tipo: P.tipo });
function textosDoPost(tpl, P) {
  const auto = R.textosPadrao(tpl, { ...(P.dados || {}), tipo: P.tipo }), out = { ...auto };
  for (const [k, v] of Object.entries(P.textos || {})) if (v != null && k in auto) out[k] = v;
  return out;
}
async function capaDoPost(P, tpl, imgs) {
  await R.ensureFonts(tpl);
  const camada = await storageImg(tpl.camada_path);
  const ft = fundoDe(tpl), fundo = ft ? await storageImg(ft.camada_path) : tpl.render?.fundo_path ? await storageImg(tpl.render.fundo_path) : null;
  const img = imgs[P.capa || 0];
  // post que ninguém abriu ainda: enquadra o veículo antes de montar
  let pos = P.foto_pos;
  if (!pos && img && (P.tipo === "anuncio" || P.tipo === "vendido")) pos = await enquadrarCarro(tpl, img).catch(() => null);
  return R.renderArte({ tpl, camada, fundo, foto: img && P.tipo !== "comunicado" ? { img, pos: pos || R.fotoPadrao(tpl, img) } : null, textos: textosDoPost(tpl, P), escalas: (P.textos || {})._esc });
}
async function arquivosDoPost(P) {
  await fontsReady();
  const tpl = tplDo(P.loja, P.tipo, P.variacao);
  if (!tpl) throw new Error(`${lojaLabel(P.loja)} não tem template liberado para ${TIPOS[P.tipo]}.`);
  const imgs = await Promise.all((P.fotos || []).map(f => storageImg(f.path).catch(() => null)));
  const out = [], pad = n => String(n).padStart(2, "0");
  out.push({ nome: `${pad(1)} - capa.png`, blob: await canvasBlob(await capaDoPost(P, tpl, imgs)) });
  if (P.tipo === "anuncio" || P.tipo === "imovel") {
    let n = 2;
    const ordem = P.ordem ?? (P.fotos || []).map((_, i) => i).filter(i => i !== (P.capa || 0));
    for (const i of ordem) {
      const img = imgs[i]; if (!img) continue;
      const cv = R.renderFotoSolta(img, tpl.largura, tpl.altura, P.fotos_pos?.[i]);
      out.push({ nome: `${pad(n++)} - foto.jpg`, blob: await canvasBlob(cv, "image/jpeg", 0.92) });
    }
    const cta = ctaDe(P);
    if (cta) out.push({ nome: `${pad(n++)} - cta.png`, blob: await canvasBlob(await ctaCanvas(cta, P)) });
    const site = tplDo(P.loja, "site");
    if (site) {
      const img = imgs[P.capa || 0], camada = await storageImg(site.camada_path);
      const cv = R.renderArte({ tpl: site, camada, foto: img ? { img } : null, textos: R.textosPadrao(site, { ...(P.dados || {}), tipo: P.tipo }) });
      out.push({ nome: `site.png`, blob: await canvasBlob(cv) });
    }
  }
  if (P.legenda) out.push({ nome: "legenda.txt", blob: new Blob([P.legenda], { type: "text/plain;charset=utf-8" }) });
  return out;
}
// cria a pasta do mês/carro no Drive da loja e sobe os arquivos
async function salvarNoDrive(P, fs, onProg) {
  const loja = lojaObj(P.loja);
  if (!loja.drive_pasta_id) throw new Error(`Falta a pasta do Drive de ${lojaLabel(P.loja)} (aba Lojas).`);
  const hoje = new Date();
  const padrao = (P.tipo === "vendido" && loja.dados?.drive_padrao_vendido) || (P.tipo === "comunicado" && loja.dados?.drive_padrao_comunicado) || loja.drive_padrao || "{CARRO}";
  const nome = P.tipo === "comunicado" ? "COMUNICADO " + hoje.toLocaleDateString("pt-BR").replace(/\//g, "-") : tituloPost(P);
  const caminho = padrao.replace(/\{MES_NUM\}/g, String(hoje.getMonth() + 1).padStart(2, "0")).replace(/\{MES_NOME\}/g, MESES[hoje.getMonth()])
    .replace(/\{ANO\}/g, hoje.getFullYear()).replace(/\{CARRO\}/g, nome).replace(/\{TIPO\}/g, TIPOS[P.tipo].toUpperCase());
  const pasta = await fn("esteira-drive", { acao: "pasta", base: loja.drive_pasta_id, caminho });
  let n = 0;
  for (const f of fs) {
    await fn("esteira-drive", { acao: "arquivo", pasta: pasta.id, nome: f.nome, mime: f.blob.type || "application/octet-stream", base64: await blobB64(f.blob) });
    onProg && onProg(++n, fs.length);
  }
  ok(await sb.from("esteira_posts").update({ drive_url: pasta.url, status: "salvo" }).eq("id", P.id));
  return pasta.url;
}

// ---------------- POSTAR NO INSTAGRAM / FACEBOOK ----------------
// a loja ligada à página e ao Instagram dela (Templates > Instagram e Facebook)
const redesDe = loja => lojaObj(loja).meta || {};
// o Instagram só aceita JPEG: transparência vira fundo branco
async function paraJpeg(blob) {
  if (blob.type === "image/jpeg") return blob;
  const u = URL.createObjectURL(blob);
  try {
    const img = await R.loadImage(u), cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
    const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(img, 0, 0);
    return await canvasBlob(cv, "image/jpeg", 0.92);
  } finally { URL.revokeObjectURL(u); }
}
// gera as artes do post, guarda no bucket e posta agora (ou deixa agendado para o robô)
async function prepararPostagem(P, { ig, fb, quando }, onProg) {
  const m = redesDe(P.loja), nome = tituloPost(P);
  if (!ig && !fb) throw new Error(!m.ig_id && !m.pagina_id ? `${nome}: ${lojaLabel(P.loja)} não tem Instagram nem Facebook ligado.` : `${nome}: marque Instagram ou Facebook.`);
  if (ig && !m.ig_id) throw new Error(`${lojaLabel(P.loja)} não tem Instagram ligado (Templates → Instagram e Facebook).`);
  if (fb && !m.pagina_id) throw new Error(`${lojaLabel(P.loja)} não tem página do Facebook ligada (Templates → Instagram e Facebook).`);
  if (!String(P.legenda || "").trim()) throw new Error(`${nome}: falta a legenda.`);
  if (String(P.legenda).length > 2200) throw new Error(`${nome}: a legenda passa de 2.200 caracteres (limite do Instagram).`);
  if (P.postagem?.status === "postando" && Date.now() - new Date(P.postagem.pegou_em || 0) < 600000) throw new Error(`${nome}: já está sendo postado.`);
  const fs = (await arquivosDoPost(P)).filter(f => /\.(png|jpe?g)$/i.test(f.nome) && f.nome !== "site.png").slice(0, 10);
  const base = `fotos/postagens/${P.id}/${Date.now().toString(36)}`, arquivos = [];
  for (const [i, f] of fs.entries()) {
    const path = `${base}-${String(i + 1).padStart(2, "0")}.jpg`;
    ok(await sb.storage.from("esteira").upload(path, await paraJpeg(f.blob), { upsert: true, contentType: "image/jpeg" }));
    arquivos.push(path); onProg && onProg(i + 1, fs.length);
  }
  // tentativa depois de erro: o que já saiu numa rede não sai de novo
  const ant = P.postagem?.status === "erro" ? P.postagem : {};
  const postagem = { status: quando ? "agendado" : "pronto", ig: !!ig, fb: !!fb, arquivos, por: S.email,
    ig_link: ig ? ant.ig_link || null : null, fb_link: fb ? ant.fb_link || null : null };
  const postar_em = quando ? new Date(quando).toISOString() : null;
  ok(await sb.from("esteira_posts").update({ postagem, postar_em }).eq("id", P.id));
  Object.assign(P, { postagem, postar_em });
  if (quando) return postagem;
  const r = await fn("esteira-meta", { acao: "postar", post_id: P.id });
  P.postagem = r; if (r.status === "postado") { P.status = "postado"; P.postar_em = null; }
  if (r.status !== "postado") throw new Error(`${nome}: ${r.erro || "não deu para postar."}`);
  return r;
}
async function cancelarAgendamento(P) {
  const arqs = P.postagem?.arquivos || [];
  ok(await sb.from("esteira_posts").update({ postagem: null, postar_em: null }).eq("id", P.id).eq("postagem->>status", "agendado"));
  if (arqs.length) sb.storage.from("esteira").remove(arqs).catch(() => {});
  P.postagem = null; P.postar_em = null;
}
// etiqueta da postagem (lista e editor)
function pillPostagem(p) {
  const g = p.postagem; if (!g) return "";
  if (g.status === "agendado") return `<span class="pill agenda" title="Agendado para postar">📅 ${fmtData(p.postar_em)}</span>`;
  if (g.status === "postando" || g.status === "pronto") return `<span class="pill agenda">postando…</span>`;
  if (g.status === "erro") return `<span class="pill erro" title="${esc(g.erro || "")}">falhou ao postar</span>`;
  return "";
}
// janela "Postar": um post (editor) ou vários (seleção da lista)
// miniatura da capa pronta (mesmo cache da lista)
function miniCapa(P) {
  const k = P.id + "|" + P.updated_at;
  if (!miniCache.has(k)) miniCache.set(k, (async () => {
    await fontsReady();
    const tpl = tplDo(P.loja, P.tipo, P.variacao); if (!tpl) return "";
    const imgs = []; const f = (P.fotos || [])[P.capa || 0];
    if (f && P.tipo !== "comunicado") imgs[P.capa || 0] = await storageImg(f.path).catch(() => null);
    const cv = await capaDoPost(P, tpl, imgs);
    const t = document.createElement("canvas"); t.width = 132; t.height = Math.round(132 * cv.height / cv.width);
    t.getContext("2d").drawImage(cv, 0, 0, t.width, t.height); return t.toDataURL("image/jpeg", 0.8);
  })().catch(e => { console.warn(e); return ""; }));
  return miniCache.get(k);
}
// quantas imagens o post leva (capa + fotos do carrossel + CTA), no máximo 10
function nImagens(P) {
  if (P.tipo !== "anuncio" && P.tipo !== "imovel") return 1;
  const fotos = (P.ordem ?? (P.fotos || []).map((_, i) => i).filter(i => i !== (P.capa || 0))).length;
  return Math.min(10, 1 + fotos + (ctasDe(P.loja).length ? 1 : 0));
}
// ---------------- CATÁLOGO DA LOJA ----------------
// O carro do post de anúncio entra no estoque da loja (o mesmo cadastro do agente Estoque, na aba Tráfego).
// O robô do Estoque leva o estoque para o catálogo de veículos da Meta. Se o carro já está lá, só atualiza (preço, km...).
async function catalogoVer(posts) {
  const ids = posts.filter(p => p.tipo === "anuncio").map(p => p.id);
  if (!ids.length) return {};
  const { data, error } = await sb.rpc("esteira_catalogo_ver", { p_posts: ids });
  if (error) throw error;
  return Object.fromEntries((data || []).map(x => [x.post_id, x]));
}
// fotos do carro (capa primeiro, depois as do carrossel) copiadas para a pasta pública que o catálogo lê
async function fotosParaCatalogo(P) {
  const fotos = P.fotos || [], capa = P.capa || 0;
  const seq = [capa, ...(P.ordem ?? fotos.map((_, i) => i))].filter((i, k, a) => fotos[i] && a.indexOf(i) === k).slice(0, 10);
  const base = `veiculos/esteira/${P.id}/${Date.now().toString(36)}`, urls = [];
  for (const [k, i] of seq.entries()) {
    const { data: blob, error } = await sb.storage.from("esteira").download(fotos[i].path);
    if (error) throw error;
    const path = `${base}-${String(k + 1).padStart(2, "0")}.jpg`;
    ok(await sb.storage.from("artes").upload(path, await paraJpeg(blob), { contentType: "image/jpeg", cacheControl: "31536000" }));
    urls.push(sb.storage.from("artes").getPublicUrl(path).data.publicUrl);
  }
  return urls;
}
async function mandarCatalogo(P, info) {
  // carro que já está no estoque e já tem fotos: só atualiza os dados (troca de preço não reenvia fotos)
  const fotos = info?.veiculo_id && info.tem_fotos ? null : await fotosParaCatalogo(P);
  const { data, error } = await sb.rpc("esteira_catalogo_salvar", { p_post: P.id, p_fotos: fotos });
  if (error) throw new Error(error.message);
  P.veiculo_id = data.veiculo_id;
  return data;
}
// janela "Postar": um post (editor) ou vários (seleção da lista), com o resumo do que vai para onde
function dialogoPostar(posts, onFeito) {
  const um = posts.length === 1;
  const lojas = [...new Set(posts.map(p => p.loja))].sort((a, b) => lojaLabel(a).localeCompare(lojaLabel(b), "pt-BR"));
  const pad = n => String(n).padStart(2, "0"), d = new Date(Date.now() + 60 * 60000);
  const sugest = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
  // o que impede de postar (o post já vem desmarcado)
  const problema = P => { const m = redesDe(P.loja);
    if (!tplDo(P.loja, P.tipo, P.variacao)) return "sem template liberado";
    if (!m.ig_id && !m.pagina_id) return "loja sem Instagram e Facebook ligados";
    if (!String(P.legenda || "").trim()) return "sem legenda";
    if (String(P.legenda).length > 2200) return "legenda passa de 2.200 caracteres";
    if (P.postagem?.status === "agendado") return "já está agendado";
    return ""; };
  const aviso = P => P.postagem?.status === "postado" ? "já foi postado: vai sair de novo" : "";
  const vai = new Set(posts.filter(p => !problema(p)).map(p => p.id));
  // catálogo: vem marcado em todo anúncio; "atualizar" quando o carro já está no estoque da loja
  let catInfo = null; const cat = new Set(posts.filter(p => p.tipo === "anuncio").map(p => p.id));
  const catOk = P => P.tipo === "anuncio" && catInfo && catInfo[P.id] && !catInfo[P.id].falta;
  const catLinha = P => {
    if (!catInfo) return `<span class="muted">Conferindo o catálogo da loja…</span>`;
    const x = catInfo[P.id];
    if (!x) return `<span class="muted">Catálogo: não deu para conferir.</span>`;
    if (x.falta) return `<span class="muted">Não vai para o catálogo: ${esc(x.falta)}.</span>`;
    return `<label><input type="checkbox" data-pc="${P.id}" ${cat.has(P.id) ? "checked" : ""}> ${x.veiculo_id ? "Atualizar no catálogo da loja" : "Adicionar ao catálogo da loja"}</label>`
      + (x.veiculo_id ? ` <span class="muted">(o carro já está lá: atualiza preço, km e textos)</span>` : "");
  };
  const ligaCat = () => $$("[data-pc]", el).forEach(c => c.onchange = () => { c.checked ? cat.add(c.dataset.pc) : cat.delete(c.dataset.pc); contar(); });
  const algumIg = lojas.some(l => redesDe(l).ig_id), algumFb = lojas.some(l => redesDe(l).pagina_id);
  const { el, fechar } = abrirModal(`<h2 style="margin-right:44px">${um ? "Postar: " + esc(tituloPost(posts[0])) : `Postar ${posts.length} posts`}</h2>
    <p class="sub" style="margin-top:-6px">Confira para onde vai cada post. Cada um sai com as artes dele (em carrossel, até 10 imagens) e a legenda.</p>
    <div class="destinos">
      <button type="button" class="dest on" aria-pressed="true">Meta <small>Instagram e Facebook</small></button>
      <button type="button" class="dest" disabled title="Em breve">Site <small>em breve</small></button>
      <button type="button" class="dest" disabled title="Em breve">TikTok <small>em breve</small></button></div>
    <div class="row" style="gap:18px;margin-bottom:10px;flex-wrap:wrap">
      <label class="small"><input type="checkbox" id="p_ig" ${algumIg ? "checked" : "disabled"}> Instagram</label>
      <label class="small"><input type="checkbox" id="p_fb" ${algumFb ? "checked" : "disabled"}> Facebook</label>
      ${posts.some(p => p.tipo === "anuncio") ? `<span class="small muted">Anúncios também podem ir para o catálogo da loja (marque em cada post).</span>` : ""}</div>
    <div id="p_res" style="margin-bottom:10px"></div>
    <div class="row" style="gap:14px;flex-wrap:wrap;align-items:center;padding-top:10px;border-top:1px solid var(--line)">
      <label class="small"><input type="radio" name="p_q" value="agora" checked> Postar agora</label>
      <label class="small row" style="gap:8px"><input type="radio" name="p_q" value="agendar"> Agendar para <input type="datetime-local" id="p_dt" value="${sugest}" style="width:auto"></label>
      <span class="small muted grow" id="p_st" title="O agendado sai até 5 minutos depois do horário marcado. Dá para cancelar no post enquanto não sair."></span>
      <button class="btn primary" id="p_ok">Postar agora</button></div>`);
  el.classList.add("sheet-postar");
  const destinos = l => { const m = redesDe(l), ig = $("#p_ig", el).checked, fb = $("#p_fb", el).checked;
    return [ig && m.ig_id ? `Instagram <b>@${esc(m.ig_usuario || "")}</b>` : ig ? `<span class="erro-txt">sem Instagram ligado</span>` : "",
      fb && m.pagina_id ? `Facebook <b>${esc(m.pagina_nome || "")}</b>` : fb ? `<span class="erro-txt">sem Facebook ligado</span>` : ""].filter(Boolean).join(" · ") || `<span class="erro-txt">nenhuma rede</span>`; };
  function resumo() {
    $("#p_res", el).innerHTML = lojas.map(l => {
      const ps = posts.filter(p => p.loja === l);
      return `<div class="card" style="margin-bottom:8px;padding:10px 12px">
        <div class="row" style="margin-bottom:6px"><b class="grow">${esc(lojaLabel(l))}</b><span class="small">→ ${destinos(l)}</span></div>
        ${ps.map(P => { const pr = problema(P), av = aviso(P), leg = String(P.legenda || "");
          return `<div class="row" data-pp="${P.id}" style="align-items:flex-start;gap:10px;padding:6px 0;border-top:1px solid var(--line, #2a2a2a)">
            <input type="checkbox" data-pv="${P.id}" ${vai.has(P.id) ? "checked" : ""} ${pr && !catOk(P) ? "disabled" : ""} title="Tirar ou incluir este post" style="margin-top:18px">
            <img class="thumb" data-mini="${P.id}" alt="">
            <div class="grow" style="min-width:0">
              <div><b>${esc(tituloPost(P))}</b> <span class="small muted">${TIPOS[P.tipo] || P.tipo} · ${nImagens(P)} imagem(ns)</span></div>
              ${pr ? `<div class="small erro-txt">⚠ Não vai para as redes: ${esc(pr)}${catOk(P) ? " (pode ir só para o catálogo)" : ""}</div>` : av ? `<div class="small" style="color:#d4a017">⚠ ${esc(av)}</div>` : ""}
              ${leg ? `<details><summary class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(leg.split("\n").find(x => x.trim()) || "")}</summary><pre class="small" style="white-space:pre-wrap;max-height:200px;overflow:auto;margin:6px 0 0">${esc(leg)}</pre></details>` : ""}
              ${P.tipo === "anuncio" ? `<div class="small" data-pcw="${P.id}">${catLinha(P)}</div>` : ""}
              <div class="small" data-pst="${P.id}"></div>
            </div></div>`; }).join("")}</div>`;
    }).join("");
    $$("[data-pv]", el).forEach(c => c.onchange = () => { c.checked ? vai.add(c.dataset.pv) : vai.delete(c.dataset.pv); contar(); });
    ligaCat();
    $$("img[data-mini]", el).forEach(async img => { const P = posts.find(p => p.id === img.dataset.mini); const src = await miniCapa(P); if (src && img.isConnected) img.src = src; });
    contar();
  }
  const modo = () => $("input[name=p_q]:checked", el).value;
  const redes = () => $("#p_ig", el).checked || $("#p_fb", el).checked;
  // o que vai acontecer com cada post marcado
  const plano = P => ({ rede: redes() && !problema(P), cat: cat.has(P.id) && !!catOk(P) });
  function contar() {
    const lista = posts.filter(p => vai.has(p.id)), n = lista.filter(p => { const x = plano(p); return x.rede || x.cat; }).length;
    const soCat = !redes(), ag = !soCat && modo() === "agendar";
    $$("input[name=p_q]", el).forEach(r => r.disabled = soCat); $("#p_dt", el).disabled = soCat;
    $("#p_ok", el).textContent = (soCat ? "Atualizar catálogo" : ag ? "Agendar" : "Postar agora") + (um ? "" : ` (${n})`);
    $("#p_ok", el).disabled = !n;
    $("#p_st", el).textContent = soCat ? "Sem Instagram e Facebook: só o catálogo é atualizado." : ag ? "Sai até 5 min depois do horário. Dá para cancelar no post. O catálogo é atualizado na hora." : "";
  }
  resumo();
  catalogoVer(posts).then(r => { catInfo = r; }).catch(e => { console.warn(e); catInfo = {}; }).then(() => { if (el.isConnected) resumo(); });
  $("#p_ig", el).onchange = $("#p_fb", el).onchange = resumo;
  $$("input[name=p_q]", el).forEach(r => r.onchange = contar);
  $("#p_dt", el).onfocus = () => { $("input[value=agendar]", el).checked = true; contar(); };
  $("#p_ok", el).onclick = async () => {
    const ig = $("#p_ig", el).checked, fb = $("#p_fb", el).checked, agendar = modo() === "agendar", quando = agendar ? $("#p_dt", el).value : null;
    const soCat = !ig && !fb;
    if (!soCat && agendar && (!quando || new Date(quando) < new Date(Date.now() - 60000))) return toast("Escolha um dia e hora no futuro.");
    const lista = posts.filter(p => vai.has(p.id)).filter(p => { const x = plano(p); return x.rede || x.cat; });
    if (!lista.length) return toast("Marque Instagram, Facebook ou o catálogo.");
    if (lista.some(p => plano(p).rede && p.postagem?.status === "postado") && !confirm("Algum post marcado já foi postado e vai sair de novo nas redes. Continuar?")) return;
    const b = $("#p_ok", el); b.disabled = true; $$("[data-pv],[data-pc],input[name=p_q]", el).forEach(c => c.disabled = true); $("#p_ig", el).disabled = $("#p_fb", el).disabled = true;
    let feitos = 0, falhas = 0;
    for (const [i, P] of lista.entries()) {
      const m = redesDe(P.loja), linha = $(`[data-pst="${P.id}"]`, el), x = plano(P), partes = [];
      const st = t => { linha.innerHTML = `<span class="muted">${t}</span>`; $("#p_st", el).textContent = `${i + 1} de ${lista.length}…`; };
      let erro = null;
      if (x.rede) try {
        st("Montando as artes…");
        await prepararPostagem(P, { ig: ig && !!m.ig_id, fb: fb && !!m.pagina_id, quando: agendar ? quando : null }, (n, t) => st(`Guardando as artes ${n}/${t}…`));
        if (!agendar) { const g = P.postagem || {};
          partes.push(`✓ Postado ${[g.ig_link && `<a href="${esc(g.ig_link)}" target="_blank" rel="noopener">Instagram ↗</a>`, g.fb_link && `<a href="${esc(g.fb_link)}" target="_blank" rel="noopener">Facebook ↗</a>`].filter(Boolean).join(" · ")}`); }
        else partes.push(`📅 Agendado para ${fmtData(P.postar_em)}`);
      } catch (e) { console.error(e); erro = e.message || String(e); }
      if (x.cat) try {
        st(catInfo[P.id].veiculo_id ? "Atualizando no catálogo…" : "Colocando no catálogo…");
        const v = await mandarCatalogo(P, catInfo[P.id]);
        partes.push(`✓ ${catInfo[P.id].veiculo_id ? "Atualizado" : "Adicionado"} no catálogo${v.preco ? " · R$ " + Number(v.preco).toLocaleString("pt-BR") : ""}`);
        catInfo[P.id] = { ...catInfo[P.id], veiculo_id: v.veiculo_id, tem_fotos: true };
      } catch (e) { console.error(e); erro = (erro ? erro + " · " : "") + "Catálogo: " + (e.message || String(e)); }
      linha.innerHTML = partes.join("<br>") + (erro ? `${partes.length ? "<br>" : ""}<span class="erro-txt">⚠ ${esc(erro)}</span>` : "");
      erro ? falhas++ : feitos++;
    }
    const verbo = soCat ? "atualizado(s) no catálogo" : agendar ? "agendado(s)" : "postado(s)";
    $("#p_st", el).innerHTML = falhas ? `<span class="erro-txt">${feitos} ${verbo}, ${falhas} com problema (veja em cada post acima).</span>` : `${feitos} ${verbo} ✓`;
    b.textContent = "Fechar"; b.disabled = false; b.onclick = fechar;
    if (!falhas) toast(`${feitos} post(s) ${verbo} ✓`, 5000);
    onFeito && onFeito();
  };
}

// ---------------- POSTS (fila) ----------------
// ordem e filtro da lista ficam guardados nesta aba do navegador; o editor usa a mesma sequência no "próximo"
const memo = (k, v) => { try { if (v === undefined) return JSON.parse(sessionStorage.getItem("esteira-" + k)); sessionStorage.setItem("esteira-" + k, JSON.stringify(v)); } catch (e) { return null; } };
const ORDENS = {
  loja: p => norm(lojaLabel(p.loja)),
  post: p => norm((TIPOS[p.tipo] || "") + " " + tituloPost(p)),
  status: p => ST_ORDEM[stDe(p.status)],
  atualizado: p => p.updated_at || p.created_at,
};
function ordenarPosts(lista, ord) {
  const f = ORDENS[ord.k] || ORDENS.atualizado;
  return [...lista].sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * ord.dir || (b.created_at > a.created_at ? 1 : -1); });
}
async function viewFila(filtroLote) {
  const m = $("#main");
  const ord = memo("ordem") || { k: "atualizado", dir: -1 };
  // duas listas separadas: anúncios e vendidos (lotes de carros) e comunicados
  const aba = memo("aba") === "comunicados" ? "comunicados" : "anuncios", com = aba === "comunicados";
  const doGrupo = p => (p.tipo === "comunicado") === com;
  m.innerHTML = `<div class="fila-head"><div class="row" style="margin-bottom:8px"><a class="btn primary" href="${com ? "#comunicado" : "#novo"}">${com ? "+ Novo comunicado" : "+ Novo lote"}</a>
      <span class="small muted grow">Clique no post para revisar. Marque vários (Shift marca o intervalo) para mudar o status, baixar ou salvar no Drive.</span></div>
    <nav class="subtabs"><button data-aba="anuncios" class="${com ? "" : "on"}">Anúncios e vendidos</button><button data-aba="comunicados" class="${com ? "on" : ""}">Comunicados</button></nav>
    <div class="row" style="margin-bottom:10px">
      <select id="fs" style="max-width:220px"><option value="">Em andamento (sem concluídos e postados)</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">Só ${v.toLowerCase()}</option>`).join("")}<option value="*">Todos, com concluídos</option></select>
      <select id="fl" style="max-width:240px"><option value="">Todas as lojas</option>${[...S.lojas].sort((a, b) => lojaLabel(a.nome).localeCompare(lojaLabel(b.nome), "pt-BR")).map(l => `<option value="${esc(l.nome)}">${esc(lojaLabel(l.nome))}</option>`).join("")}</select>
      <input id="fq" placeholder="Buscar carro ou loja…" class="search">
      <label class="pill" id="fmeL" title="Mostra só os posts que você criou. Desmarque para ver os de toda a equipe." style="cursor:pointer;user-select:none"><input type="checkbox" id="fme" style="margin:0 6px 0 0;vertical-align:-2px">Modo eu</label>
      ${filtroLote ? `<span class="pill">só este lote <a href="#fila">×</a></span>` : ""}
    </div></div><div id="lista" style="margin-top:12px"><p class="muted">Carregando…</p></div><div id="selbar"></div>`;
  const f0 = memo("filtro") || {};
  $("#fs").value = f0.fs || ""; $("#fl").value = f0.fl || ""; $("#fq").value = f0.fq || "";
  // "Modo eu": cada pessoa vê só os posts que criou; fica lembrado neste computador (começa ligado)
  const modoEu = () => { try { return localStorage.getItem("esteira-modoeu") !== "0"; } catch (e) { return true; } };
  $("#fme").checked = modoEu();
  $("#fme").onchange = e => { try { localStorage.setItem("esteira-modoeu", e.target.checked ? "1" : "0"); } catch (err) {} desenhar(); };
  if (com) $("#fq").placeholder = "Buscar loja ou texto…";
  $$("[data-aba]").forEach(b => b.onclick = () => { if (b.dataset.aba === aba) return; memo("aba", b.dataset.aba); memo("seq", null); viewFila(filtroLote); });
  let posts = [], vis = [], ultimo = null;
  const marcados = new Set();
  async function carregar() {
    let q = sb.from("esteira_posts").select("*").order("created_at", { ascending: false }).limit(400);
    if (filtroLote) q = q.eq("lote_id", filtroLote);
    posts = ok(await q);
    for (const id of [...marcados]) if (!posts.some(p => p.id === id)) marcados.delete(id);
    desenhar();
  }
  async function mudarStatus(st, ids) {
    ok(await sb.from("esteira_posts").update({ status: st }).in("id", ids));
    posts.forEach(p => { if (ids.includes(p.id)) p.status = st; });
    if (fim(st)) ids.forEach(id => marcados.delete(id));
    toast(`${ids.length} post(s): ${STATUS[st]}.`); desenhar();
  }
  function barra() {
    const n = marcados.size;
    $("#selbar").innerHTML = n ? `<div class="selbar"><b>${n} selecionado(s)</b><span class="grow"></span>
      <button class="btn small ghost" id="sLimpa">Limpar</button>
      <select id="sSt" style="width:auto"><option value="">Mudar status para…</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
      <button class="btn small" id="sZip">Baixar (.zip)</button><button class="btn small primary" id="sDrv">Salvar no Drive</button>
      <button class="btn small" id="sConc" title="Marca como concluído e tira da lista">Concluir ✓</button>
      <button class="btn small primary" id="sPost" title="Posta (ou agenda) no Instagram e no Facebook de cada loja e atualiza o catálogo">Postar…</button>
      <span class="small muted" id="sProg" style="width:100%"></span></div>` : "";
    if (!n) return;
    $("#sLimpa").onclick = () => { marcados.clear(); desenhar(); };
    const sel = () => vis.filter(p => marcados.has(p.id)).concat(posts.filter(p => marcados.has(p.id) && !vis.includes(p)));
    const prog = t => { $("#sProg").textContent = t; };
    $("#sSt").onchange = async e => { const st = e.target.value; if (!st) return; try { await mudarStatus(st, [...marcados]); } catch (err) { erro(err); } };
    $("#sConc").onclick = async () => { try { await mudarStatus("concluido", [...marcados]); } catch (err) { erro(err); } };
    $("#sPost").onclick = () => { const ps = sel(); if (ps.length > 30) return toast("Escolha até 30 posts por vez."); dialogoPostar(ps, () => carregar()); };
    $("#sZip").onclick = async () => {
      const b = $("#sZip"); b.disabled = true;
      try {
        const z = new JSZip(), usados = new Set(); let i = 0, falhas = 0;
        for (const P of sel()) {
          prog(`Montando ${++i} de ${marcados.size}: ${tituloPost(P)}…`);
          try {
            let pasta = `${lojaLabel(P.loja)}/${tituloPost(P)}`; while (usados.has(pasta)) pasta += " (2)"; usados.add(pasta);
            for (const f of await arquivosDoPost(P)) z.file(`${pasta}/${f.nome}`, f.blob);
          } catch (e) { falhas++; console.error(e); }
        }
        prog("Compactando…");
        baixar(await z.generateAsync({ type: "blob" }), `posts ${new Date().toLocaleDateString("pt-BR").replace(/\//g, "-")}.zip`);
        prog(falhas ? `${falhas} post(s) não montaram (sem template?).` : "Baixado ✓");
      } catch (e) { erro(e); }
      b.disabled = false;
    };
    $("#sDrv").onclick = async () => {
      const b = $("#sDrv"); b.disabled = true; let i = 0, feitos = 0;
      for (const P of sel()) {
        prog(`Salvando ${++i} de ${marcados.size}: ${tituloPost(P)}…`);
        try { await salvarNoDrive(P, await arquivosDoPost(P)); feitos++; } catch (e) { toast(`${tituloPost(P)}: ${e.message}`, 6000); if (/não foi configurad/.test(e.message)) break; }
      }
      prog(`${feitos} de ${marcados.size} salvo(s) no Drive.`); b.disabled = false; await carregar();
    };
  }
  const seta = k => ord.k === k ? (ord.dir > 0 ? " ▲" : " ▼") : " ↕";
  function desenhar() {
    const fs = $("#fs").value, fl = $("#fl").value, fq = norm($("#fq").value);
    memo("filtro", { fs, fl, fq: $("#fq").value });
    const eu = $("#fme").checked, meu = p => !eu || (p.criado_por || "").toLowerCase() === (S.email || "").toLowerCase();
    $("#fmeL").classList.toggle("revisado", eu);
    vis = ordenarPosts(posts.filter(p => doGrupo(p) && meu(p) && (fs === "*" || (fs ? stDe(p.status) === fs : !fim(stDe(p.status)))) && (!fl || p.loja === fl)
      && (!fq || norm(tituloPost(p) + " " + lojaLabel(p.loja)).includes(fq))), ord);
    const ocultos = fs === "" ? posts.filter(p => doGrupo(p) && meu(p) && fim(stDe(p.status))).length : 0;
    const deOutros = eu ? posts.filter(p => doGrupo(p) && !meu(p)).length : 0;
    if (!vis.length) {
      $("#lista").innerHTML = `<div class="empty"><strong>Nada por aqui</strong>${deOutros ? `Modo eu ligado: ${deOutros} post(s) da equipe escondido(s) (<a href="#" class="desligaEu">ver todos</a>). ` : ""}${ocultos ? `${ocultos} concluído(s) escondido(s) (<a href="#" id="verConc">mostrar</a>). ` : ""}${com ? "Clique em <b>+ Novo comunicado</b> para escrever um." : "Clique em <b>+ Novo lote</b> e arraste os ZIPs do WhatsApp."}</div>`;
      $("#verConc") && ($("#verConc").onclick = e => { e.preventDefault(); $("#fs").value = "*"; desenhar(); });
      $$(".desligaEu").forEach(a => a.onclick = e => { e.preventDefault(); $("#fme").checked = false; $("#fme").onchange({ target: $("#fme") }); });
      barra(); return;
    }
    const agora = Date.now(), todos = vis.every(p => marcados.has(p.id));
    const th = (k, l) => `<th><button class="ord" data-ord="${k}" title="Ordenar">${l}<span>${seta(k)}</span></button></th>`;
    $("#lista").innerHTML = `<table class="list"><thead><tr><th class="ck"><input type="checkbox" id="ckAll" ${todos ? "checked" : ""} title="Selecionar todos"></th><th></th>${th("loja", "Loja")}${th("post", "Post")}${th("status", "Status")}${th("atualizado", "Atualizado")}</tr></thead><tbody>${vis.map(p => {
      const lock = p.editando_por && p.editando_por !== S.email && agora - new Date(p.editando_em) < 180000, st = stDe(p.status);
      const titulo = p.tipo === "comunicado" ? (p.dados?.comunicado || "").slice(0, 60) : nomeCarro({ ...p.dados, tipo: p.tipo });
      return `<tr class="click" data-id="${p.id}"><td class="ck"><input type="checkbox" data-ck="${p.id}" ${marcados.has(p.id) ? "checked" : ""}></td>
        <td><img class="thumb" data-path="${esc(p.fotos?.[p.capa || 0]?.path || "")}" ${p.tipo === "comunicado" ? `data-arte="${p.id}"` : ""} alt=""></td>
        <td>${esc(lojaLabel(p.loja))}</td><td><b>${esc(titulo)}</b><div class="small muted">${TIPOS[p.tipo] || p.tipo}</div>${p.erro ? `<div class="small erro-txt" data-erro="${p.id}">⚠ ${esc(p.erro)}</div>` : `<div class="small erro-txt" data-erro="${p.id}"></div>`}</td>
        <td><span class="pill ${st}">${STATUS[st]}</span> ${pillPostagem(p)}${lock ? ` <span class="pill lock">✎ ${esc(p.editando_por.split("@")[0])}</span>` : ""}</td>
        <td class="small muted">${fmtData(p.updated_at)}${p.atualizado_por ? "<br>" + esc(p.atualizado_por.split("@")[0]) : ""}</td></tr>`;
    }).join("")}</tbody></table>${ocultos || deOutros ? `<p class="small muted" style="margin-top:8px">${ocultos ? `${ocultos} concluído(s) ou postado(s) escondido(s). <a href="#" id="verConc">Mostrar</a>. ` : ""}${deOutros ? `Modo eu: ${deOutros} post(s) da equipe escondido(s). <a href="#" class="desligaEu">Ver todos</a>` : ""}</p>` : ""}`;
    $$("#lista tr.click").forEach(tr => tr.onclick = e => {
      if (e.target.closest(".ck")) return;
      memo("seq", vis.map(p => p.id)); location.hash = "post/" + tr.dataset.id;
    });
    const marcar = (id, on, shift) => {
      const i = vis.findIndex(p => p.id === id), j = shift && ultimo != null ? vis.findIndex(p => p.id === ultimo) : -1;
      const ids = j >= 0 ? vis.slice(Math.min(i, j), Math.max(i, j) + 1).map(p => p.id) : [id];
      ids.forEach(x => on ? marcados.add(x) : marcados.delete(x)); ultimo = id;
      $$("#lista [data-ck]").forEach(c => c.checked = marcados.has(c.dataset.ck));
      $("#ckAll").checked = vis.every(p => marcados.has(p.id)); barra();
    };
    $$("#lista [data-ck]").forEach(c => c.onclick = e => { e.stopPropagation(); marcar(c.dataset.ck, c.checked, e.shiftKey); });
    // clicar na célula em volta da caixinha também marca
    $$("#lista td.ck").forEach(td => td.onclick = e => { if (e.target.matches("input")) return; const c = $("[data-ck]", td); if (c) marcar(c.dataset.ck, !c.checked, e.shiftKey); });
    $("#ckAll").onchange = e => { vis.forEach(p => e.target.checked ? marcados.add(p.id) : marcados.delete(p.id)); desenhar(); };
    $$("#lista [data-ord]").forEach(b => b.onclick = () => { const k = b.dataset.ord; if (ord.k === k) ord.dir *= -1; else { ord.k = k; ord.dir = k === "atualizado" ? -1 : 1; } memo("ordem", ord); desenhar(); });
    $("#verConc") && ($("#verConc").onclick = e => { e.preventDefault(); $("#fs").value = "*"; desenhar(); });
    $$(".desligaEu").forEach(a => a.onclick = e => { e.preventDefault(); $("#fme").checked = false; $("#fme").onchange({ target: $("#fme") }); });
    $$("#lista img[data-path]").forEach(async img => { if (img.dataset.path && !img.dataset.arte) try { img.src = await fileUrl(img.dataset.path); } catch (e) {} });
    miniaturasArte($$("#lista img[data-arte]"), id => posts.find(p => p.id === id));
    barra();
  }
  ["fs", "fl"].forEach(id => $("#" + id).onchange = desenhar); $("#fq").oninput = desenhar;
  await carregar();
  let t; const ch = sb.channel("fila-" + uuid()).on("postgres_changes", { event: "*", schema: "public", table: "esteira_posts" }, () => { clearTimeout(t); t = setTimeout(carregar, 600); }).subscribe();
  leaveHooks.push(() => sb.removeChannel(ch));
}

// texto que não coube no quadro vira erro no post (e sai quando passar a caber)
const NAO_COUBE = /^Texto não coube/;
function conferirAvisos(P, avisos) {
  const novo = avisos?.[0] || (NAO_COUBE.test(P.erro || "") ? null : P.erro || null);
  if ((novo || null) === (P.erro || null)) return;
  P.erro = novo;
  sb.from("esteira_posts").update({ erro: novo }).eq("id", P.id).then(({ error }) => error && console.warn(error));
  const el = document.querySelector(`[data-erro="${P.id}"]`); if (el) el.textContent = novo ? "⚠ " + novo : "";
}

// miniatura da arte pronta (comunicados não têm foto): monta só quando aparece na tela e guarda
const miniCache = new Map();
let miniObs = null;
function miniaturasArte(imgs, achar) {
  miniObs?.disconnect();
  miniObs = new IntersectionObserver(es => es.forEach(async en => {
    if (!en.isIntersecting) return; const img = en.target; miniObs.unobserve(img);
    const P = achar(img.dataset.arte); if (!P) return;
    const k = P.id + "|" + P.updated_at;
    if (!miniCache.has(k)) miniCache.set(k, (async () => {
      await fontsReady();
      const tpl = tplDo(P.loja, P.tipo, P.variacao); if (!tpl) return "";
      const cv = await capaDoPost(P, tpl, []);
      conferirAvisos(P, cv.avisos);
      const t = document.createElement("canvas"); t.width = 132; t.height = Math.round(132 * cv.height / cv.width);
      t.getContext("2d").drawImage(cv, 0, 0, t.width, t.height); return t.toDataURL("image/jpeg", 0.8);
    })().catch(e => { console.warn(e); return ""; }));
    const src = await miniCache.get(k); if (src && img.isConnected) img.src = src;
  }), { rootMargin: "200px" });
  imgs.forEach(i => miniObs.observe(i));
}

// ---------------- NOVO LOTE ----------------
const FOTOS_CARROSSEL = 8;   // capa + 8 fotos + CTA = 10 cards
// fotos que entram no post: a capa primeiro, depois as outras marcadas, na ordem do ZIP
const fotosEscolhidas = it => [it.capa, ...it.sel.filter(i => i !== it.capa)].filter(i => i != null);
function escolhaPadrao(it) {
  it.capa = it.fotos.length ? 0 : null;
  it.sel = it.tipo === "anuncio" || it.tipo === "imovel" ? it.fotos.map((_, i) => i).slice(0, FOTOS_CARROSSEL + 1) : it.fotos.length ? [0] : [];
}
async function viewNovo() {
  const lojas = S.lojas.filter(l => lojaUsavel(l) && !soComunicado(l) && (tplDo(l.nome, "anuncio") || tplDo(l.nome, "vendido") || tplDo(l.nome, "imovel")))
    .sort((a, b) => lojaLabel(a.nome).localeCompare(lojaLabel(b.nome), "pt-BR"));
  const m = $("#main");
  m.innerHTML = `<a href="#fila" class="muted small">← Posts</a><h1>Novo lote</h1>
    <p class="sub">Arraste os ZIPs do WhatsApp, um por carro. Fotos soltas também funcionam e viram um carro só.</p>
    <label class="drop" id="drop">Solte os ZIPs aqui ou <u>clique para escolher</u><input type="file" id="fi" multiple accept=".zip,image/*" hidden></label>
    <div id="rows" class="card hidden" style="padding:0;margin-top:14px"></div>
    <div class="row hidden" id="acts" style="margin-top:14px"><span class="grow muted small" id="resumo"></span><button class="btn primary" id="criar">Criar lote e enviar fotos</button></div>
    <div id="progbox" class="hidden card" style="margin-top:14px"><b id="progtxt">Enviando…</b><div class="prog"><i id="progbar"></i></div></div>`;
  const itens = [];
  const lojaOpts = sel => `<option value="">Escolha a loja…</option>` + lojas.map(l => `<option value="${esc(l.nome)}" ${l.nome === sel ? "selected" : ""}>${esc(lojaLabel(l.nome))}</option>`).join("");
  function adivinharLoja(texto) {
    const n = norm(texto);
    return (lojas.find(l => n.includes(norm(lojaLabel(l.nome)))) || lojas.find(l => n.includes(norm(l.nome)))
      || lojas.find(l => { const p = norm(lojaLabel(l.nome)).split(" ")[0]; return p.length > 2 && n.includes(p); }))?.nome || "";
  }
  async function addArquivos(files) {
    const soltas = [];
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) {
        try {
          const zip = await JSZip.loadAsync(f);
          const fotos = [], ents = Object.values(zip.files).filter(e => !e.dir).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
          let chat = "";
          for (const e of ents) {
            if (/\.(jpe?g|png|webp)$/i.test(e.name)) fotos.push(new File([await e.async("blob")], e.name.split("/").pop(), { type: "image/jpeg" }));
            else if (/\.txt$/i.test(e.name)) chat += await e.async("string") + "\n";
          }
          const heic = ents.some(e => /\.heic$/i.test(e.name));
          const msg = chat ? textoDoChat(chat) : "";
          const it = { nome: f.name, fotos, loja: adivinharLoja(f.name + " " + chat.slice(0, 400)), tipo: /vendid/i.test(f.name + msg) ? "vendido" : "anuncio", mensagem: msg, aviso: heic ? "Tem fotos HEIC (iPhone) que o navegador não lê: mande em JPG." : "" };
          escolhaPadrao(it); itens.push(it);
        } catch (e) { toast("Não consegui abrir " + f.name); }
      } else if (/^image\//.test(f.type)) soltas.push(f);
    }
    if (soltas.length) { const it = { nome: "Fotos soltas", fotos: soltas, loja: "", tipo: "anuncio", mensagem: "" }; escolhaPadrao(it); itens.push(it); }
    desenhar();
  }
  const urlDe = (it, f) => (it._u = it._u || {})[f.name] || (it._u[f.name] = URL.createObjectURL(f));
  function desenhar() {
    $("#rows").classList.toggle("hidden", !itens.length); $("#acts").classList.toggle("hidden", !itens.length);
    $("#rows").innerHTML = itens.map((it, i) => {
      const tipos = it.loja ? tiposDaLoja(it.loja).filter(t => t !== "comunicado") : ["anuncio", "vendido"];
      const carrossel = it.tipo === "anuncio" || it.tipo === "imovel", esc_ = fotosEscolhidas(it);
      return `<div class="lote-item" data-i="${i}"><div class="lote-row">
      <div><div class="small muted">${esc(it.nome)}${it.aviso ? ` · <b style="color:var(--bad)">${esc(it.aviso)}</b>` : ""}</div>
        <textarea data-k="mensagem" placeholder="Cole aqui a mensagem do lojista (modelo, ano, km, valor…)">${esc(it.mensagem)}</textarea></div>
      <div><label class="f">Loja</label><select data-k="loja">${lojaOpts(it.loja)}</select></div>
      <div><label class="f">Tipo</label><select data-k="tipo">${tipos.map(t => `<option value="${t}" ${t === it.tipo ? "selected" : ""}>${TIPOS[t]}</option>`).join("")}</select></div>
      <button class="btn small ghost" data-rm="${i}" title="Tirar este item">×</button></div>
      ${it.fotos.length ? `<div class="pick-h">${carrossel
        ? `<b>${esc_.length} de ${it.fotos.length} fotos</b> vão para o carrossel (recomendado: capa + ${FOTOS_CARROSSEL}). Clique na foto para marcar ou desmarcar; “capa” escolhe a foto da arte. A CTA entra sozinha no fim. Só as marcadas são enviadas.`
        : `<b>Escolha a foto da arte</b> (“capa”). Só ela é enviada.`}</div>
      <div class="pick">${it.fotos.map((f, k) => { const on = esc_.includes(k), pos = esc_.indexOf(k);
        return `<div class="ft ${on ? "on" : ""} ${k === it.capa ? "capa" : ""}" data-f="${k}"><img src="${urlDe(it, f)}" alt="">${on ? `<span class="n">${pos + 1}</span>` : ""}<button class="cp" data-cp="${k}">${k === it.capa ? "capa" : "★"}</button></div>`; }).join("")}</div>` : ""}
      </div>`;
    }).join("");
    $$("#rows [data-k]").forEach(el => el.onchange = el.oninput = () => {
      const it = itens[el.closest("[data-i]").dataset.i]; it[el.dataset.k] = el.value;
      if (el.dataset.k === "tipo") escolhaPadrao(it);
      if (el.dataset.k !== "mensagem") desenhar();
    });
    $$("#rows [data-rm]").forEach(b => b.onclick = () => { itens.splice(+b.dataset.rm, 1); desenhar(); });
    $$("#rows .ft").forEach(el => el.onclick = e => {
      const it = itens[el.closest("[data-i]").dataset.i], k = +el.dataset.f, carrossel = it.tipo === "anuncio" || it.tipo === "imovel";
      if (e.target.closest("[data-cp]") || !carrossel) { it.capa = k; if (!it.sel.includes(k)) it.sel = carrossel ? [...it.sel, k] : [k]; if (!carrossel) it.sel = [k]; }
      else if (it.sel.includes(k)) { if (k === it.capa) return toast("Essa é a capa. Escolha outra capa antes de tirar."); it.sel = it.sel.filter(x => x !== k); }
      else it.sel = [...it.sel, k].sort((a, b) => a - b);
      desenhar();
    });
    const falta = itens.filter(i => !i.loja).length, fotos = itens.reduce((s, it) => s + fotosEscolhidas(it).length, 0);
    $("#resumo").textContent = `${itens.length} item(ns) · ${fotos} foto(s) para enviar` + (falta ? ` · ${falta} sem loja` : "");
  }
  const drop = $("#drop");
  drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); addArquivos([...e.dataTransfer.files]); };
  $("#fi").onchange = e => { addArquivos([...e.target.files]); e.target.value = ""; };
  let loteNovo = null;   // se algo falhar no meio, tentar de novo continua o mesmo lote, sem repetir o que já foi criado
  $("#criar").onclick = async () => {
    if (itens.some(i => !i.loja)) return toast("Escolha a loja de todos os itens.");
    if (itens.some(i => !fotosEscolhidas(i).length && i.tipo !== "comunicado")) return toast("Tem item sem foto marcada.");
    $("#criar").disabled = true; $("#progbox").classList.remove("hidden");
    try {
      const lote = loteNovo = loteNovo || ok(await sb.from("esteira_lotes").insert({ nome: new Date().toLocaleString("pt-BR") }).select().single());
      const faltam = itens.filter(it => !it.criado), total = faltam.reduce((s, it) => s + fotosEscolhidas(it).length, 0); let feito = 0;
      for (const it of faltam) {
        const id = uuid(), fotos = [];
        for (const [k, idx] of fotosEscolhidas(it).entries()) {
          $("#progtxt").textContent = `Enviando fotos (${feito + 1}/${total})…`;
          const c = await comprimir(it.fotos[idx]);
          const path = `fotos/${id}/${String(k + 1).padStart(2, "0")}.jpg`;
          ok(await sb.storage.from("esteira").upload(path, c.blob, { contentType: "image/jpeg", upsert: true }));
          fotos.push({ path, w: c.w, h: c.h, nome: it.fotos[idx].name });
          feito++; $("#progbar").style.width = (100 * feito / total) + "%";
        }
        const dados = { ...parseMensagem(it.mensagem), tipo: it.tipo };
        ok(await sb.from("esteira_posts").insert({ id, lote_id: lote.id, loja: it.loja, tipo: it.tipo, mensagem: it.mensagem, fotos, dados, status: "novo",
          capa: 0, ordem: fotos.map((_, i) => i).filter(i => i !== 0) }));
        it.criado = true;
      }
      // IA em segundo plano (se configurada): processa o lote
      $("#progtxt").textContent = "Lendo as mensagens com IA…";
      await processarLoteIA(lote.id, (n, t) => { $("#progtxt").textContent = `Lendo as mensagens com IA (${n}/${t})…`; $("#progbar").style.width = (100 * n / t) + "%"; });
      toast("Lote criado!"); memo("aba", "anuncios"); location.hash = "fila/" + lote.id;
    } catch (e) { erro(e); $("#criar").disabled = false; }
  };
}

// IA: extrai dados e escreve a legenda. Sem IA configurada, fica o que a leitura simples achou.
async function processarLoteIA(loteId, onProg) {
  const posts = ok(await sb.from("esteira_posts").select("*").eq("lote_id", loteId));
  let n = 0;
  for (const p of posts) {
    n++; onProg && onProg(n, posts.length);
    try { await processarPostIA(p); }
    catch (e) {
      if (/não foi configurad/.test(e.message)) { toast("IA ainda não configurada: dados lidos sem IA. Confira cada carro."); break; }
      await sb.from("esteira_posts").update({ erro: "IA: " + e.message }).eq("id", p.id);
    }
  }
}
async function processarPostIA(p) {
  const loja = lojaObj(p.loja);
  const r = await fn("esteira-ia", { acao: p.tipo === "vendido" ? "vendido" : p.tipo === "imovel" ? "imovel" : "anuncio",
    mensagem: p.mensagem, loja: { nome: lojaLabel(p.loja), legenda_modelo: loja.legenda_modelo || "", dados: loja.dados || {} } });
  const dados = { ...p.dados, ...(r.dados || {}), tipo: p.tipo };
  if (Array.isArray(r.faltando)) dados.faltando = r.faltando.filter(Boolean);   // aviso interno, não vai na legenda
  const upd = { dados, legenda: r.legenda || p.legenda || "", erro: null };
  ok(await sb.from("esteira_posts").update(upd).eq("id", p.id));
  return upd;
}

// ---------------- EDITOR DO POST ----------------
async function viewPost(id) {
  const m = $("#main");
  m.innerHTML = `<p class="muted">Abrindo…</p>`;
  let P = ok(await sb.from("esteira_posts").select("*").eq("id", id).single());
  await fontsReady();
  const E = { fotos: [], salvarT: null, canvas: null, travado: false };
  // trava para uma pessoa por vez
  async function pegar(forcar) {
    const r = ok(await sb.rpc("esteira_pegar", { pid: id, forcar: !!forcar }));
    E.travado = !r.ok; E.travadoPor = r.por; return r.ok;
  }
  await pegar(false);
  const hb = setInterval(() => { if (!E.travado) sb.rpc("esteira_pegar", { pid: id, forcar: false }); }, 60000);
  leaveHooks.push(() => { clearInterval(hb); if (!E.travado) sb.rpc("esteira_soltar", { pid: id }); flush(); });

  const imovel = P.tipo === "imovel", comunicado = P.tipo === "comunicado";
  const campos = imovel ? CAMPOS_IMOVEL : CAMPOS_CARRO;
  let tpl = tplDo(P.loja, P.tipo, P.variacao);
  if (P.ordem == null) P.ordem = (P.fotos || []).map((_, i) => i).filter(i => i !== (P.capa || 0));
  const vars = variacoes(P.loja, P.tipo);
  // anterior / próximo: a mesma ordem da lista de Posts (ou os em andamento, se abriu direto pelo link)
  memo("aba", comunicado ? "comunicados" : "anuncios");   // o "← Posts" volta para a lista certa
  let seq = memo("seq") || [];
  if (!seq.includes(id)) {
    const ps = ok(await sb.from("esteira_posts").select("id,status,loja,tipo,dados,created_at,updated_at").order("created_at", { ascending: false }).limit(400));
    seq = ordenarPosts(ps.filter(p => (p.tipo === "comunicado") === comunicado && (!fim(stDe(p.status)) || p.id === id)), memo("ordem") || { k: "atualizado", dir: -1 }).map(p => p.id);
    memo("seq", seq);
  }
  const pos = Math.max(0, seq.indexOf(id)), ant = seq[pos - 1], prox = seq[pos + 1];

  m.innerHTML = `<a href="#fila" class="muted small">← Posts</a>
    <div id="lockbar"></div>
    <div class="row" style="margin:6px 0 16px"><div class="grow"><h1 style="margin:0">${esc(lojaLabel(P.loja))}</h1><span class="muted small">${TIPOS[P.tipo]} · criado por ${esc((P.criado_por || "").split("@")[0])} ${fmtData(P.created_at)}</span></div>
      <select id="st" style="max-width:190px">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${stDe(P.status) === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
    ${!tpl ? `<div class="lockbar">Esta loja não tem template liberado para ${TIPOS[P.tipo]}.</div>` : ""}
    <div id="errobar"></div>
    <div id="postbar"></div>
    <div class="editor">
      <div class="stage">
        <canvas id="cv"></canvas>
        ${comunicado ? "" : `<div class="row small" style="margin-top:8px"><span class="muted">Zoom</span><input type="range" id="zoom" min="0.3" max="3" step="0.01" class="grow">
          ${imovel ? "" : `<button class="btn small ghost" id="enq" title="Acha o veículo na foto e enquadra inteiro, com folga dos lados">Enquadrar veículo</button>`}<button class="btn small ghost" id="cent">Centralizar</button></div>
          <div class="small muted">Arraste a foto para posicionar. Clique numa miniatura para trocar a foto da capa; o “×” tira a foto do carrossel; arraste para reordenar.</div>
          <div class="strip" id="strip"></div>`}
      </div>
      <div>
        ${vars.length > 1 ? `<div class="card" style="margin-bottom:12px"><label class="f">Variação do template</label><select id="var">${vars.map(v => `<option ${v === (P.variacao || "padrao") ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></div>` : ""}
        <div class="card" style="margin-bottom:12px">
          <div class="row" style="margin-bottom:8px"><h2 class="grow" style="margin:0">${comunicado ? "Texto do comunicado" : "Dados"}</h2>
            </div>
          ${comunicado ? `<textarea id="com" rows="7">${esc(P.dados?.comunicado || "")}</textarea>` :
          `<details ${P.mensagem ? "" : "open"}><summary>Mensagem do lojista</summary><textarea id="msg" rows="4">${esc(P.mensagem || "")}</textarea>
             <div class="row" style="margin-top:6px"><button class="btn small ghost" id="reler">Ler a mensagem de novo</button><span class="small muted">Use se corrigir a mensagem: preenche os dados de novo.</span></div></details>
           <div id="campos">${(() => {
             const inp = ([k, l]) => `<div><label class="f">${l}</label><input data-c="${k}" value="${esc(P.dados?.[k] ?? "")}"></div>`;
             const usados = camposDaArte(tpl), naArte = tpl ? campos.filter(([k]) => usados.has(k)) : campos, outros = campos.filter(c => !naArte.includes(c));
             return `<div class="grid2">${naArte.map(inp).join("")}</div>${outros.length ? `<details style="margin-top:10px"><summary>Outros dados (não aparecem na arte, só ajudam a escrever a legenda)</summary><div class="grid2">${outros.map(inp).join("")}</div></details>` : ""}`;
           })()}</div>`}
        </div>
        <div class="card" style="margin-bottom:12px"><h2>Textos da capa</h2><p class="small muted" style="margin-top:-6px">Saem dos dados. Se mudar algum aqui, ele fica fixo (↺ volta ao automático).</p><div id="boxes"></div></div>
        ${`<div class="card" style="margin-bottom:12px"><div class="row" style="margin-bottom:8px"><h2 class="grow" style="margin:0">Legenda</h2>
          <button class="btn small ghost" id="leg">Gerar com IA</button></div><div id="falta"></div><textarea id="legenda" rows="12">${esc(P.legenda || "")}</textarea></div>`}
      </div>
    </div>
    <div class="navbar">
      <button class="btn small ghost" id="nAnt" ${ant ? "" : "disabled"} title="Post anterior da lista">← Anterior</button>
      <span class="pos">${pos + 1} de ${seq.length}</span>
      <button class="btn small" id="bcapa">Baixar só a capa</button>
      ${comunicado || P.tipo === "vendido" ? "" : `<button class="btn small" id="bzip">Baixar carrossel (.zip)</button>`}
      <button class="btn small" id="bpost" title="Posta ou agenda no Instagram e no Facebook da loja e atualiza o catálogo">Postar…</button>
      <button class="btn small" id="bdrive">Salvar no Drive</button>
      ${P.drive_url ? `<a class="small" href="${esc(P.drive_url)}" target="_blank" rel="noopener">Pasta no Drive ↗</a>` : ""}
      <span class="small muted grow" id="savest"></span>
      <button class="btn small primary" id="nRev">${prox ? "Revisado ✓ e próximo →" : "Revisado ✓ e voltar à lista"}</button>
      <button class="btn small ghost" id="nProx" ${prox ? "" : "disabled"} title="Próximo post sem mudar o status">Próximo →</button>
      <div id="drvprog" class="hidden" style="width:100%"><div class="prog"><i></i></div></div>
    </div>`;
  E.canvas = $("#cv");

  function lockUI() {
    $("#lockbar").innerHTML = E.travado ? `<div class="lockbar">✎ <b>${esc(E.travadoPor || "Outra pessoa")}</b> está editando este post agora. Você está vendo sem poder salvar.
      <button class="btn small" id="assumir" style="margin-left:8px">Assumir mesmo assim</button></div>` : "";
    if (E.travado) $("#assumir").onclick = async () => { await pegar(true); lockUI(); };
    $$("#main input, #main textarea, #main select").forEach(el => { if (!el.closest("#lockbar")) el.disabled = E.travado; });
  }

  // fotos
  const fotoImgs = await Promise.all((P.fotos || []).map(f => storageImg(f.path).catch(() => null)));
  const dadosAtuais = () => ({ ...(P.dados || {}), tipo: P.tipo });
  function textosFinais() {
    if (!tpl) return {};
    const auto = R.textosPadrao(tpl, dadosAtuais());
    const out = { ...auto };
    for (const [k, v] of Object.entries(P.textos || {})) if (v != null && k in auto) out[k] = v;
    return out;
  }
  async function desenhar() {
    if (!tpl) return;
    await R.ensureFonts(tpl);
    const camada = await storageImg(tpl.camada_path);
    const ft = fundoDe(tpl); const fundo = ft ? await storageImg(ft.camada_path) : tpl.render?.fundo_path ? await storageImg(tpl.render.fundo_path) : null;
    const img = fotoImgs[P.capa || 0];
    if (img && !P.foto_pos) P.foto_pos = R.fotoPadrao(tpl, img);
    R.renderArte({ tpl, camada, fundo, foto: img && !comunicado ? { img, pos: P.foto_pos } : null, textos: textosFinais(), escalas: (P.textos || {})._esc, canvas: E.canvas });
    if (comunicado) { const antes = P.erro || null; conferirAvisos(P, E.canvas.avisos); if ((P.erro || null) !== antes) mostrarErro(); }
    if ($("#zoom") && P.foto_pos) $("#zoom").value = P.foto_pos.s / R.fotoPadrao(tpl, img || { width: 1, height: 1 }).s;
  }
  function desenharBoxes() {
    if (!tpl) { $("#boxes").innerHTML = ""; return; }
    const auto = R.textosPadrao(tpl, dadosAtuais()), fin = textosFinais();
    const escs = (P.textos && P.textos._esc) || {};
    const tam = cx => `<span class="tam" title="Tamanho deste texto só neste post"><button data-tam="${cx.id}" data-d="-0.05">A−</button><b>${Math.round((escs[cx.id] || 1) * 100)}%</b><button data-tam="${cx.id}" data-d="0.05">A+</button></span>`;
    $("#boxes").innerHTML = tpl.caixas.map(cx => {
      const editado = P.textos && P.textos[cx.id] != null;
      if (cx.trechos) return cx.trechos.map((r, i) => `<div class="box-txt ${editado ? "edit" : ""}"><div><label class="f">${esc(cx.campo)} · ${esc(r.nome)}${i === 0 ? tam(cx) : ""}</label>
        <input data-box="${cx.id}" data-run="${i}" value="${esc((fin[cx.id] || [])[i] || "")}"></div>${i === 0 ? `<button class="auto" data-reset="${cx.id}" title="Voltar ao automático">↺</button>` : "<span></span>"}</div>`).join("");
      const multi = /\{comunicado\}/.test(cx.modelo || "");
      return `<div class="box-txt ${editado ? "edit" : ""}"><div><label class="f">${esc(cx.campo)}${tam(cx)}</label>${multi && !comunicado ? `<textarea data-box="${cx.id}" rows="3">${esc(fin[cx.id])}</textarea>` : multi ? `<div class="small muted">(vem do texto do comunicado acima)</div>` : `<input data-box="${cx.id}" value="${esc(fin[cx.id])}">`}</div>
        <button class="auto" data-reset="${cx.id}" title="Voltar ao automático: ${esc(auto[cx.id])}">↺</button></div>`;
    }).join("");
    $$("#boxes [data-box]").forEach(el => el.oninput = () => {
      P.textos = P.textos || {};
      const cx = tpl.caixas.find(c => c.id === el.dataset.box);
      if (cx.trechos) { const arr = [...(textosFinais()[cx.id] || [])]; arr[+el.dataset.run] = el.value; P.textos[cx.id] = arr; }
      else P.textos[cx.id] = el.value;
      el.closest(".box-txt").classList.add("edit"); mudou();
    });
    $$("#boxes [data-reset]").forEach(b => b.onclick = () => { if (P.textos) delete P.textos[b.dataset.reset]; desenharBoxes(); mudou(); });
    $$("#boxes [data-tam]").forEach(b => b.onclick = e => {
      e.preventDefault(); P.textos = P.textos || {}; const m = { ...(P.textos._esc || {}) }, id = b.dataset.tam;
      const f = Math.round(Math.min(1.5, Math.max(0.4, (m[id] || 1) + +b.dataset.d)) * 100) / 100;
      if (f === 1) delete m[id]; else m[id] = f;
      P.textos._esc = m; desenharBoxes(); desenhar(); mudou();
    });
    if (E.travado) lockUI();
  }
  function desenharStrip() {
    const st = $("#strip"); if (!st) return;
    st.innerHTML = (P.fotos || []).map((f, i) => `<div class="it ${i === (P.capa || 0) ? "capa" : ""} ${i !== (P.capa || 0) && !P.ordem.includes(i) ? "off" : ""}" draggable="true" data-i="${i}">
      <img data-p="${esc(f.path)}" alt="foto ${i + 1}"><button class="x" data-x="${i}" title="Tirar/colocar no carrossel">${P.ordem.includes(i) ? "×" : "+"}</button></div>`).join("");
    // ordem visual: capa primeiro, depois a ordem do carrossel, depois as tiradas
    const seq = [P.capa || 0, ...P.ordem.filter(i => i !== (P.capa || 0)), ...(P.fotos || []).map((_, i) => i).filter(i => i !== (P.capa || 0) && !P.ordem.includes(i))];
    seq.forEach(i => st.appendChild(st.querySelector(`[data-i="${i}"]`)));
    $$("#strip img").forEach(async im => im.src = await fileUrl(im.dataset.p));
    $$("#strip .it").forEach(it => {
      it.querySelector("img").onclick = () => {
        const i = +it.dataset.i; if (i === (P.capa || 0)) return;
        const antiga = P.capa || 0; P.capa = i; P.ordem = P.ordem.filter(x => x !== i); if (!P.ordem.includes(antiga)) P.ordem.unshift(antiga);
        P.foto_pos = null; desenharStrip(); desenhar(); mudou();
      };
      it.ondragstart = e => e.dataTransfer.setData("text/plain", it.dataset.i);
      it.ondragover = e => e.preventDefault();
      it.ondrop = e => {
        e.preventDefault(); const de = +e.dataTransfer.getData("text/plain"), para = +it.dataset.i;
        if (de === para || de === (P.capa || 0) || para === (P.capa || 0)) return;
        const o = P.ordem.filter(x => x !== de); const pos = o.indexOf(para); o.splice(pos < 0 ? o.length : pos, 0, de); P.ordem = o;
        desenharStrip(); mudou();
      };
    });
    $$("#strip [data-x]").forEach(b => b.onclick = e => {
      e.stopPropagation(); const i = +b.dataset.x; if (i === (P.capa || 0)) return;
      P.ordem = P.ordem.includes(i) ? P.ordem.filter(x => x !== i) : [...P.ordem, i]; desenharStrip(); mudou();
    });
    // a CTA da loja fecha o carrossel (entra sozinha no download)
    const cta = (P.tipo === "anuncio" || P.tipo === "imovel") && ctaDe(P);
    if (cta) {
      const l = ctasDe(P.loja), varias = l.length > 1, d = document.createElement("div"); d.className = "it cta" + (varias ? " troca" : "");
      d.title = varias ? "Chamada final. Clique para trocar pela próxima da loja" : "Chamada final da loja: entra sozinha no fim do carrossel";
      d.innerHTML = `<img alt="Chamada final"><span class="lb">${varias ? `Chamada ${l.indexOf(cta) + 1}/${l.length} ↻` : "Chamada"}</span>`; st.appendChild(d);
      ctaCanvas(cta, P).then(cv => { d.querySelector("img").src = cv.toDataURL("image/jpeg", 0.8); }).catch(() => {});
      if (varias) d.onclick = () => {
        if (E.travado) return;
        P.textos = { ...(P.textos || {}), _cta: l[(l.indexOf(cta) + 1) % l.length].id }; desenharStrip(); mudou();
      };
    }
  }

  // arrastar/zoom da foto
  if (!comunicado && tpl) {
    const cv = E.canvas; let drag = null;
    const k = () => cv.width / cv.getBoundingClientRect().width;
    cv.onpointerdown = e => { if (E.travado || !P.foto_pos) return; drag = { x: e.clientX, y: e.clientY, p: { ...P.foto_pos } }; cv.setPointerCapture(e.pointerId); cv.classList.add("drag"); };
    cv.onpointermove = e => { if (!drag) return; P.foto_pos = { ...drag.p, x: drag.p.x + (e.clientX - drag.x) * k(), y: drag.p.y + (e.clientY - drag.y) * k() }; desenhar(); };
    cv.onpointerup = cv.onpointercancel = () => { if (drag) { drag = null; cv.classList.remove("drag"); mudou(); } };
    const zoomPara = (ns, cxp, cyp) => {
      const p = P.foto_pos; if (!p) return;
      P.foto_pos = { s: ns, x: cxp - (cxp - p.x) * ns / p.s, y: cyp - (cyp - p.y) * ns / p.s }; desenhar(); mudou();
    };
    cv.onwheel = e => {
      if (E.travado || !P.foto_pos) return; e.preventDefault();
      const r = cv.getBoundingClientRect(); const px = (e.clientX - r.left) * k(), py = (e.clientY - r.top) * k();
      zoomPara(P.foto_pos.s * (e.deltaY < 0 ? 1.04 : 1 / 1.04), px, py);
    };
    $("#zoom").oninput = e => {
      const img = fotoImgs[P.capa || 0]; if (!img) return;
      const base = R.fotoPadrao(tpl, img).s; const a = R.areaFoto(tpl);
      zoomPara(base * +e.target.value, a.left + a.width / 2, a.top + a.height / 2);
    };
    $("#cent").onclick = () => { const img = fotoImgs[P.capa || 0]; if (img) { P.foto_pos = R.fotoPadrao(tpl, img); desenhar(); mudou(); } };
    $("#enq") && ($("#enq").onclick = async () => {
      const img = fotoImgs[P.capa || 0]; if (!img) return;
      $("#enq").disabled = true; $("#enq").textContent = "Procurando o veículo…";
      try { const pos = await enquadrarCarro(tpl, img); if (pos) { P.foto_pos = pos; desenhar(); mudou(); } else toast("Não achei o veículo na foto. Ajuste à mão."); }
      catch (e) { erro(e); }
      $("#enq").disabled = false; $("#enq").textContent = "Enquadrar veículo";
    });
  }

  // salvar (automático)
  const savest = $("#savest");   // guardado aqui: ao sair do post a tela troca e o aviso não pode cair no post seguinte
  function mudou() {
    if (E.travado) return;
    savest.textContent = "alterado…";
    clearTimeout(E.salvarT); E.salvarT = setTimeout(salvar, 1200);
  }
  async function salvar() {
    clearTimeout(E.salvarT); E.salvarT = null;
    if (E.travado) return;
    try {
      const row = { dados: P.dados, textos: P.textos || {}, legenda: P.legenda || "", capa: P.capa || 0, foto_pos: P.foto_pos, ordem: P.ordem,
        status: P.status, variacao: P.variacao || "padrao", mensagem: P.mensagem || "" };
      const r = ok(await sb.from("esteira_posts").update(row).eq("id", id).select("updated_at").single());
      P.updated_at = r.updated_at; savest.textContent = "salvo ✓"; return true;
    } catch (e) { savest.textContent = "não salvou"; erro(e); return false; }
  }
  function flush() { if (E.salvarT) salvar(); }
  function mostrarErro() {
    const b = $("#errobar"); if (!b) return;
    b.innerHTML = P.erro ? `<div class="lockbar erro">⚠ ${esc(P.erro)} <button class="btn small" id="errok" style="margin-left:8px">Já resolvi</button></div>` : "";
    if (P.erro) $("#errok").onclick = async () => {
      try { ok(await sb.from("esteira_posts").update({ erro: null }).eq("id", id)); P.erro = null; mostrarErro(); } catch (e) { erro(e); }
    };
  }
  mostrarErro();

  // eventos do formulário
  $$("#campos [data-c]").forEach(el => el.oninput = () => {
    P.dados = { ...(P.dados || {}), [el.dataset.c]: el.value };
    if (el.dataset.c === "valor_de") deporAuto();
    desenharBoxes(); desenhar(); mudou();
  });
  // preço antigo preenchido: usa sozinho a versão "De / Por" da loja; apagado: volta para a padrão
  function deporAuto() {
    const dp = variacoes(P.loja, P.tipo).find(v => ehDePor(v)), tem = String(P.dados.valor_de || "").trim() !== "";
    const nova = tem ? dp : ehDePor(P.variacao) ? "padrao" : null;
    if (tem && !dp) { if (!E.avisouDePor) toast("Esta loja ainda não tem a versão De / Por do template. Peça ao designer.", 6000); E.avisouDePor = true; return; }
    if (!nova || nova === (P.variacao || "padrao")) return;
    P.variacao = nova; tpl = tplDo(P.loja, P.tipo, P.variacao); P.foto_pos = null;
    if ($("#var")) $("#var").value = nova;
    toast(tem ? "Usando a versão De / Por (preço antigo riscado)." : "Voltou para a versão padrão.", 3500);
  }
  $("#com") && ($("#com").oninput = e => {
    P.dados = { ...(P.dados || {}), comunicado: e.target.value };
    if (/^IA /.test(P.erro || "")) { P.erro = null; mostrarErro(); sb.from("esteira_posts").update({ erro: null }).eq("id", id).then(() => {}); }
    desenhar(); mudou();
  });
  $("#msg") && ($("#msg").oninput = e => { P.mensagem = e.target.value; mudou(); });
  $("#legenda") && ($("#legenda").oninput = e => { P.legenda = e.target.value; mudou(); });
  $("#st").onchange = e => { P.status = e.target.value; mudou(); };
  $("#var") && ($("#var").onchange = e => { P.variacao = e.target.value; tpl = tplDo(P.loja, P.tipo, P.variacao); P.foto_pos = null; desenharBoxes(); desenhar(); mudou(); });
  // ler a mensagem de novo: com IA quando estiver ligada; sem ela, a leitura simples
  $("#reler") && ($("#reler").onclick = async () => {
    const b = $("#reler"), txt = b.textContent; b.disabled = true; b.textContent = "Lendo…";
    try { await salvar(); const upd = await processarPostIA({ ...P }); P.dados = upd.dados; P.legenda = P.legenda || upd.legenda; pintarFalta(); }
    catch (e) {
      if (!/não foi configurad/.test(e.message)) toast("IA: " + e.message, 5000);
      const d = parseMensagem(P.mensagem); P.dados = { ...(P.dados || {}), ...Object.fromEntries(Object.entries(d).filter(([, v]) => v)) };
    }
    $$("#campos [data-c]").forEach(el => el.value = P.dados[el.dataset.c] ?? "");
    if ($("#legenda")) $("#legenda").value = P.legenda || "";
    desenharBoxes(); desenhar(); mudou(); b.disabled = false; b.textContent = txt;
  });
  $("#leg") && ($("#leg").onclick = async () => {
    const btn = $("#leg"), txt = btn.textContent; btn.disabled = true; btn.textContent = "Escrevendo…";
    if (comunicado) {   // comunicado: a legenda sai do texto do card e do cadastro da loja
      try {
        await salvar();
        const l = lojaObj(P.loja), r = await fn("esteira-ia", { acao: "comunicado_legenda", texto: P.dados?.comunicado || "", assunto: P.mensagem || "", loja: { nome: lojaLabel(P.loja), dados: l.dados || {} } });
        P.legenda = r.legenda || ""; $("#legenda").value = P.legenda; mudou();
      } catch (e) { erro(e); }
      btn.disabled = false; btn.textContent = txt; return;
    }
    try { await salvar(); const upd = await processarPostIA({ ...P }); P.legenda = upd.legenda; P.dados = { ...(P.dados || {}), faltando: upd.dados.faltando }; $("#legenda").value = P.legenda || ""; pintarFalta(); mudou(); }
    catch (e) { erro(e); }
    btn.disabled = false; btn.textContent = txt;
  });

  // saídas
  async function capaCanvas() { await desenhar(); const c = document.createElement("canvas"); c.width = E.canvas.width; c.height = E.canvas.height; c.getContext("2d").drawImage(E.canvas, 0, 0); return c; }
  async function arquivos() { await salvar(); return arquivosDoPost({ ...P, id }); }
  $("#bcapa").onclick = async () => { const c = await capaCanvas(); baixar(await canvasBlob(c), `${comunicado ? "COMUNICADO " + lojaLabel(P.loja) : nomeCarro(dadosAtuais())} - capa.png`); };
  $("#bzip") && ($("#bzip").onclick = async () => {
    try { const z = new JSZip(); for (const f of await arquivos()) z.file(f.nome, f.blob); baixar(await z.generateAsync({ type: "blob" }), nomeCarro(dadosAtuais()) + ".zip"); }
    catch (e) { erro(e); }
  });
  $("#bdrive").onclick = async () => {
    const b = $("#bdrive"); b.disabled = true; const bar = $("#drvprog"); bar.classList.remove("hidden");
    try {
      const url = await salvarNoDrive({ ...P, id }, await arquivos(), (n, t) => { bar.querySelector("i").style.width = (100 * n / t) + "%"; });
      P.drive_url = url; P.status = "salvo"; $("#st").value = "salvo";
      toast("Salvo no Drive ✓");
    } catch (e) { erro(e); }
    b.disabled = false; bar.classList.add("hidden");
  };

  // postar no Instagram / Facebook
  function pintarPostagem() {
    const g = P.postagem, box = $("#postbar"); if (!box) return;
    const links = g ? [g.ig_link && `<a href="${esc(g.ig_link)}" target="_blank" rel="noopener">Ver no Instagram ↗</a>`, g.fb_link && `<a href="${esc(g.fb_link)}" target="_blank" rel="noopener">Ver no Facebook ↗</a>`].filter(Boolean).join(" · ") : "";
    const redes = g ? [g.ig && "Instagram", g.fb && "Facebook"].filter(Boolean).join(" e ") : "";
    box.innerHTML = !g ? "" :
      g.status === "agendado" ? `<div class="lockbar">📅 Agendado para <b>${fmtData(P.postar_em)}</b> no ${redes}. Mudou algo no post? Cancele e agende de novo para sair com a versão nova. <button class="btn small ghost" id="pcanc" style="margin-left:6px">Cancelar agendamento</button></div>` :
      g.status === "postado" ? `<div class="lockbar" style="border-color:#7c3aed">✓ Postado ${g.postado_em ? fmtData(g.postado_em) : ""} no ${redes}. ${links}</div>` :
      g.status === "erro" ? `<div class="lockbar" style="border-color:var(--bad)">⚠ Não deu para postar: ${esc(g.erro || "erro desconhecido")}${links ? " · Já saiu: " + links : ""} <button class="btn small ghost" id="ptenta" style="margin-left:6px">Tentar de novo</button></div>` :
      `<div class="lockbar">Postando…</div>`;
    $("#pcanc") && ($("#pcanc").onclick = async () => { try { await cancelarAgendamento(P); pintarPostagem(); toast("Agendamento cancelado."); } catch (e) { erro(e); } });
    $("#ptenta") && ($("#ptenta").onclick = () => $("#bpost").click());
  }
  pintarPostagem();
  $("#bpost").onclick = async () => {
    if (E.travado) return toast("Outra pessoa está editando este post.");
    if (P.postagem?.status === "postado" && !confirm("Este post já foi postado. Postar de novo?")) return;
    if (P.postagem?.status === "agendado") return toast("Este post já está agendado. Cancele o agendamento para mudar.");
    try { await salvar(); } catch (e) { return erro(e); }
    if (P.postagem?.status === "postado") P.postagem = null;
    dialogoPostar([P], () => { pintarPostagem(); if (P.status === "postado") $("#st").value = "postado"; });
  };

  // o que a IA viu que faltou na mensagem (aviso para a equipe, fora da legenda)
  function pintarFalta() {
    const f = P.dados?.faltando || [], box = $("#falta"); if (!box) return;
    box.innerHTML = f.length ? `<div class="lockbar" style="margin-bottom:8px">⚠️ Faltou na mensagem do lojista: <b>${f.map(esc).join(", ")}</b>. Peça para a loja ou siga sem.</div>` : "";
  }
  pintarFalta();

  // navegação entre posts
  const ir = pid => { flush(); location.hash = "post/" + pid; };
  $("#nAnt").onclick = () => ant && ir(ant);
  $("#nProx").onclick = () => prox && ir(prox);
  $("#nRev").onclick = async () => {
    if (E.travado) return toast("Outra pessoa está editando este post.");
    P.status = "revisado"; $("#st").value = "revisado";
    if (!await salvar()) return;   // não salvou: fica no post para não perder o que foi feito
    if (prox) ir(prox); else { toast("Esse era o último da lista."); location.hash = "fila"; }
  };

  lockUI(); desenharStrip(); desenharBoxes(); await desenhar();
  // primeira vez que abre: enquadra o veículo sozinho
  if (!P.foto_pos && !E.travado && (P.tipo === "anuncio" || P.tipo === "vendido") && fotoImgs[P.capa || 0] && tpl) {
    const pos = await enquadrarCarro(tpl, fotoImgs[P.capa || 0]).catch(() => null);
    if (pos && !P.foto_pos) { P.foto_pos = pos; desenhar(); mudou(); }
  }
}

// detecção do carro (modelo gratuito que roda no navegador)
let cocoP = null;
function carregarScript(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
async function enquadrarCarro(tpl, img) {
  if (!cocoP) cocoP = (async () => {
    await carregarScript("https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js");
    await carregarScript("https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js");
    return window.cocoSsd.load({ base: "lite_mobilenet_v2" });
  })();
  const model = await cocoP;
  const preds = (await model.detect(img)).filter(p => ["car", "truck", "motorcycle", "bus"].includes(p.class));
  if (!preds.length) return null;
  const [bx, by, bw, bh] = preds.sort((a, b) => b.bbox[2] * b.bbox[3] - a.bbox[2] * a.bbox[3])[0].bbox;
  const a = R.areaFoto(tpl);
  // foto deitada num post em pé: entra inteira com o fundo desfocado (não corta para cobrir)
  if (R.encaixa(img, a.width, a.height)) return R.fotoPadrao(tpl, img);
  // a foto sempre cobre a área toda; dentro disso, o veículo inteiro ocupa no máximo 86% da largura
  // (7% de folga de cada lado) e 80% da altura, para nunca sair cortado
  const cover = Math.max(a.width / img.width, a.height / img.height);
  const s = Math.max(cover, Math.min(a.width * 0.86 / bw, a.height * 0.8 / bh));
  let x = a.left + a.width / 2 - (bx + bw / 2) * s, y = a.top + a.height * 0.55 - (by + bh / 2) * s;
  x = Math.min(a.left, Math.max(a.left + a.width - img.width * s, x));
  y = Math.min(a.top, Math.max(a.top + a.height - img.height * s, y));
  return { x, y, s };
}

// ---------------- COMUNICADOS ----------------
async function viewComunicado() {
  const lojas = lojasCom("comunicado");
  $("#main").innerHTML = `<a href="#fila" class="muted small">← Posts</a><h1>Novo comunicado</h1><p class="sub">Escreva o assunto uma vez, marque as lojas e a IA escreve um texto diferente para cada uma. Depois é só revisar em Posts &gt; Comunicados.</p>
    <div class="card" style="margin-bottom:12px"><label class="f">Assunto</label><textarea id="ass" rows="4" placeholder="Ex.: sexta 20/11 feriado da Consciência Negra, loja fechada, volta sábado normal"></textarea>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px" class="small"><input type="checkbox" id="mesmo"> Usar exatamente este texto em todas (sem IA)</label></div>
    <div class="card"><div class="row" style="margin-bottom:8px"><h2 class="grow" style="margin:0">Lojas (${lojas.length}) <span class="small muted" id="nmarc"></span></h2>
        <input id="cq" class="search" placeholder="Buscar loja…"><button class="btn small ghost" id="todas">Marcar todas</button><button class="btn small ghost" id="nenhuma">Desmarcar</button></div>
      <div class="grid3">${[...lojas].sort((a, b) => lojaLabel(a.nome).localeCompare(lojaLabel(b.nome), "pt-BR")).map(l => `<label class="small" data-nm="${esc(norm(lojaLabel(l.nome)))}" style="display:flex;gap:8px;align-items:center"><input type="checkbox" value="${esc(l.nome)}" class="lj"> ${esc(lojaLabel(l.nome))}</label>`).join("")}</div></div>
    <div class="row" style="margin-top:14px"><span class="grow small muted" id="cst"></span><button class="btn primary" id="gerar">Criar comunicados</button></div>`;
  const conta = () => { const n = $$(".lj:checked").length; $("#nmarc").textContent = n ? `· ${n} marcada(s)` : ""; };
  const visiveis = () => $$(".lj").filter(c => c.closest("label").style.display !== "none");
  $("#cq").oninput = e => { const q = norm(e.target.value); $$("[data-nm]").forEach(l => l.style.display = !q || l.dataset.nm.includes(q) ? "flex" : "none"); };
  $("#todas").onclick = () => { visiveis().forEach(c => c.checked = true); conta(); };
  $("#nenhuma").onclick = () => { visiveis().forEach(c => c.checked = false); conta(); };
  $$(".lj").forEach(c => c.onchange = conta);
  $("#gerar").onclick = async () => {
    const assunto = $("#ass").value.trim(), sel = $$(".lj:checked").map(c => c.value);
    if (!assunto || !sel.length) return toast("Escreva o assunto e marque as lojas.");
    $("#gerar").disabled = true;
    try {
      let textos = {}, legendas = {}, falhaIA = "";
      const semIA = $("#mesmo").checked;
      if (!semIA) {
        $("#cst").textContent = "A IA está escrevendo os textos…";
        try {
          const r = await fn("esteira-ia", { acao: "comunicado", assunto, lojas: sel.map(n => ({ id: n, nome: lojaLabel(n), dados: lojaObj(n).dados || {} })) });
          textos = r.textos || {}; legendas = r.legendas || {};
        } catch (e) { falhaIA = e.message || String(e); toast(falhaIA + " Usei o mesmo texto para todas.", 6000); }
      }
      // motivo gravado no post quando algo sai diferente do esperado (aparece em vermelho na lista)
      const motivo = n => !tplDo(n, "comunicado") ? "Loja sem template de comunicado liberado"
        : semIA ? null
        : falhaIA ? "IA não respondeu (" + falhaIA.slice(0, 80) + "). Ficou o texto do assunto"
        : !textos[n] ? "IA não escreveu o texto desta loja. Ficou o texto do assunto" : null;
      const lote = ok(await sb.from("esteira_lotes").insert({ nome: "Comunicado: " + assunto.slice(0, 40) }).select().single());
      ok(await sb.from("esteira_posts").insert(sel.map(n => ({ lote_id: lote.id, loja: n, tipo: "comunicado", status: "novo", mensagem: assunto, dados: { comunicado: textos[n] || assunto }, legenda: legendas[n] || "", erro: motivo(n) }))));
      toast("Comunicados criados!"); memo("aba", "comunicados"); location.hash = "fila/" + lote.id;
    } catch (e) { erro(e); $("#gerar").disabled = false; }
  };
}

// ---------------- LOJAS E TEMPLATES ----------------
const ARTES = {
  anuncio: { nome: "Anúncio (capa do carro)", arte: "FEED" },
  vendido: { nome: "Vendido", arte: "VENDIDO FEED" },
  comunicado: { nome: "Comunicado", arte: "COMUNICADO FEED" },
  cta: { nome: "Chamada final (último card do carrossel)", arte: "CTA" },
  imovel: { nome: "Imóvel", arte: "IMOVEIS FEED" },
  site: { nome: "Site", arte: "SITE" },
};
const nomeArte = t => (ARTES[t.tipo]?.nome.split(" (")[0] || t.arte) + (t.tipo !== "cta" && t.variacao && t.variacao !== "padrao" ? ` · ${t.variacao}` : "");
// janela por cima da página (fecha no ×, no Esc ou clicando fora)
function abrirModal(html, onClose) {
  const w = document.createElement("div"); w.className = "modal";
  w.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="fechar" aria-label="Fechar" title="Fechar">×</button>${html}</div>`;
  document.body.appendChild(w);
  const k = e => { if (e.key === "Escape") fechar(); };
  function fechar() { if (!w.isConnected) return; w.remove(); document.removeEventListener("keydown", k); onClose && onClose(); }
  document.addEventListener("keydown", k);
  w.onmousedown = e => { if (e.target === w) fechar(); };
  $(".fechar", w).onclick = fechar;
  leaveHooks.push(fechar);
  return { el: $(".sheet", w), fechar };
}
// clientes ativos primeiro, depois os outros
const clientesOrdenados = () => [...S.clients].sort((a, b) => ((a.status || "ativo") === "encerrado") - ((b.status || "ativo") === "encerrado") || a.name.localeCompare(b.name, "pt-BR"));

async function viewLojas() {
  const m = $("#main");
  const tpLoja = n => S.tpls.filter(t => t.loja === n && t.tipo !== "fundo");
  const lista = [...S.lojas].sort((a, b) => lojaLabel(a.nome).localeCompare(lojaLabel(b.nome), "pt-BR"));
  const semCli = lista.filter(l => !l.client_id).length;
  m.innerHTML = `<div class="row" style="margin-bottom:4px"><h1 class="grow" style="margin:0">Templates</h1>${S.admin ? `<button class="btn ghost" id="fontesBt" title="Ver e adicionar as fontes usadas nas artes">Fontes</button><button class="btn ghost" id="instr" title="As regras de legenda que valem para todas as lojas">Instruções da IA</button><button class="btn ghost" id="redesBt" title="Ligar cada loja à página do Facebook e ao Instagram dela, para postar direto">Instagram e Facebook</button>` : ""}${S.editaTpl ? `<button class="btn primary" id="novoTpl">+ Template</button>` : ""}</div>
    <p class="sub">Cada loja é um cliente da AURIA com os templates dele. Clique na loja para ver o Drive, o modelo de legenda e as artes.</p>
    ${semCli && S.admin ? `<div class="lockbar">${semCli} loja(s) sem cliente ligado. Abra a loja e escolha o cliente, ou <button class="btn small ghost" id="vinc">Ligar pelo nome</button></div>` : ""}
    <div class="row" style="margin-bottom:12px"><input id="lq" class="search" placeholder="Buscar loja…"></div>
    <div id="ll"></div>
    ${S.admin ? `<details style="margin-top:22px"><summary>Importar pacote de templates do computador (pasta esteira-2l)</summary><div class="card" style="margin-top:8px">
      <p class="small muted" style="margin-top:0">Só serve para atualizar os templates feitos pelo pacote do computador. Para cliente novo, use <b>+ Template</b>. Ajustes feitos aqui não são apagados.</p>
      <div class="row"><input type="file" id="pasta" webkitdirectory directory multiple style="max-width:420px"><button class="btn primary" id="imp">Importar</button></div>
      <div id="impbox" class="hidden"><div class="prog"><i id="impbar"></i></div><span class="small" id="imptxt"></span></div></div></details>` : ""}`;
  function desenhar() {
    const q = norm($("#lq").value);
    const vis = lista.filter(l => !q || norm(lojaLabel(l.nome) + " " + l.nome).includes(q));
    $("#ll").innerHTML = !S.lojas.length ? `<div class="empty"><strong>Nenhuma loja ainda</strong>Clique em + Template para cadastrar a primeira.</div>`
      : !vis.length ? `<div class="empty">Nenhuma loja com esse nome.</div>`
      : `<table class="list"><thead><tr><th>Loja</th><th>Artes</th><th>Drive</th><th>Redes</th><th>Legenda</th></tr></thead><tbody>${vis.map(l => {
        const ts = tpLoja(l.nome), lib = ts.filter(t => t.liberado), falta = lojaUsavel(l) ? faltaArte(l) : [];
        return `<tr class="click" data-ed="${esc(l.nome)}"><td><b>${esc(lojaLabel(l.nome))}</b>${!l.client_id ? ` <span class="pill erro">sem cliente</span>` : ""}${l.ativo === false ? ` <span class="pill">inativa</span>` : ""}${foraCli(l) ? ` <span class="pill" title="Some da esteira enquanto o cliente estiver assim na AURIA">${foraCli(l)}</span>` : ""}${soComunicado(l) ? ` <span class="pill" title="Cliente sem social media no pacote (ficha da AURIA): a loja fica só para comunicado">só comunicado</span>` : ""}</td>
          <td class="small">${esc([...new Set(lib.map(nomeArte))].join(", ")) || "—"}${lib.length < ts.length ? ` <span class="pill erro">${ts.length - lib.length} bloqueada(s)</span>` : ""}${falta.length ? ` <span class="pill erro" title="Suba em + Template">falta ${falta.join(" e ")}</span>` : ""}</td>
          <td>${l.drive_pasta_id ? "✓" : `<span class="muted">—</span>`}</td><td class="small">${[l.meta?.ig_id && "IG", l.meta?.pagina_id && "FB"].filter(Boolean).join(" + ") || `<span class="muted">—</span>`}</td><td>${l.legenda_modelo ? "✓" : `<span class="muted">—</span>`}</td></tr>`;
      }).join("")}</tbody></table>`;
    $$("#ll [data-ed]").forEach(tr => tr.onclick = () => editarLoja(tr.dataset.ed));
  }
  $("#lq").oninput = desenhar; desenhar();
  if (S.editaTpl) $("#novoTpl").onclick = () => novoTemplate();
  if (S.admin) {
    $("#imp").onclick = () => importar($("#pasta").files).catch(erro);
    $("#vinc") && ($("#vinc").onclick = vincularClientes);
    $("#instr").onclick = instrucoesIA;
    $("#fontesBt").onclick = gerenciarFontes;
    $("#redesBt").onclick = ligarRedes;
  }
}
// liga cada loja à página do Facebook e ao Instagram dela (o que o token de postagem enxerga)
async function ligarRedes() {
  const { el, fechar } = abrirModal(`<h2 style="margin-right:44px">Instagram e Facebook das lojas</h2>
    <p class="sub" style="margin-top:-6px">Escolha a página de cada loja. O Instagram vem junto, pelo que está ligado à página na Meta. Não achou a página? Ela precisa estar atribuída ao usuário do sistema "Esteira" no BM.</p>
    <div id="r_box"><p class="muted">Buscando as páginas na Meta…</p></div>`);
  let r;
  try { r = await fn("esteira-meta", { acao: "contas" }); }
  catch (e) { $("#r_box", el).innerHTML = `<div class="lockbar erro">⚠ ${esc(e.message)}</div>`; return; }
  const pags = r.paginas || [], chave = p => p.token + "|" + p.id;
  const tira = s => norm(s).replace(/\b(VEICULOS|MULTIMARCAS|AUTOMOVEIS|MOTORS|MOTOS|AUTO|CAR|CARS|SEMINOVOS|LTDA)\b/g, "").replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const sugere = l => {
    const a = tira(lojaLabel(l.nome)) || tira(l.nome); if (a.length < 3) return null;
    return pags.find(p => tira(p.nome) === a) || pags.find(p => p.instagram && tira(p.instagram.usuario) === a.replace(/ /g, ""))
      || pags.find(p => { const b = tira(p.nome); return b.length > 3 && (b.startsWith(a) || a.startsWith(b)); }) || null;
  };
  const lojas = [...S.lojas].filter(l => lojaUsavel(l)).sort((a, b) => lojaLabel(a.nome).localeCompare(lojaLabel(b.nome), "pt-BR"));
  const escolha = {};
  for (const l of lojas) {
    const m = l.meta || {};
    const atual = m.pagina_id && pags.find(p => p.id === m.pagina_id && (!m.token || p.token === m.token));
    const sug = !m.pagina_id ? sugere(l) : null;
    escolha[l.nome] = atual ? chave(atual) : m.pagina_id ? "manter" : sug ? chave(sug) : "";
    l._sug = !!sug;
  }
  const opc = (l) => `<option value="">— nenhuma —</option>${l.meta?.pagina_id && escolha[l.nome] === "manter" ? `<option value="manter">${esc(l.meta.pagina_nome || l.meta.pagina_id)} (não achada agora)</option>` : ""}${pags.map(p => `<option value="${esc(chave(p))}">${esc(p.nome)}${p.instagram ? " · @" + esc(p.instagram.usuario) : " · sem Instagram"}${p.pode_postar ? "" : " · sem permissão de postar"}${p.token !== "META_POSTAGEM_TOKEN" ? " · " + esc(p.token.replace("META_POSTAGEM_TOKEN_", "")) : ""}</option>`).join("")}`;
  const nSug = lojas.filter(l => l._sug).length;
  $("#r_box", el).innerHTML = `${(r.avisos || []).map(a => `<div class="lockbar erro">⚠ ${esc(a)}</div>`).join("")}
    <p class="small muted">${pags.length} página(s) encontrada(s).${nSug ? ` <b>${nSug} sugestão(ões) pelo nome</b> marcadas com ✨: confira antes de salvar.` : ""}</p>
    <input id="r_q" class="search" placeholder="Buscar loja…" style="margin-bottom:8px">
    <div style="max-height:52vh;overflow:auto"><table class="list"><thead><tr><th>Loja</th><th>Página do Facebook (e Instagram)</th></tr></thead><tbody>${lojas.map(l => `<tr data-l="${esc(l.nome)}">
      <td><b>${esc(lojaLabel(l.nome))}</b>${soComunicado(l) ? ` <span class="pill">só comunicado</span>` : ""}${l._sug ? ` <span title="Sugerido pelo nome">✨</span>` : ""}</td>
      <td><select data-r="${esc(l.nome)}">${opc(l)}</select></td></tr>`).join("")}</tbody></table></div>
    <div class="row" style="margin-top:12px"><span class="grow small muted" id="r_st"></span><button class="btn primary" id="r_ok">Salvar</button></div>`;
  $$("[data-r]", el).forEach(sel => { sel.value = escolha[sel.dataset.r]; sel.onchange = () => { escolha[sel.dataset.r] = sel.value; }; });
  $("#r_q", el).oninput = e => { const q = norm(e.target.value); $$("tr[data-l]", el).forEach(tr => tr.style.display = !q || norm(lojaLabel(tr.dataset.l)).includes(q) ? "" : "none"); };
  $("#r_ok", el).onclick = async () => {
    const b = $("#r_ok", el); b.disabled = true; let n = 0;
    try {
      for (const l of lojas) {
        const v = escolha[l.nome]; if (v === "manter") continue;
        const p = v ? pags.find(x => chave(x) === v) : null;
        const meta = p ? { pagina_id: p.id, pagina_nome: p.nome, ig_id: p.instagram?.id || null, ig_usuario: p.instagram?.usuario || null, token: p.token } : null;
        if (JSON.stringify(meta) === JSON.stringify(l.meta || null)) continue;
        $("#r_st", el).textContent = "Salvando " + lojaLabel(l.nome) + "…";
        ok(await sb.from("esteira_lojas").update({ meta, updated_at: new Date().toISOString() }).eq("nome", l.nome));
        l.meta = meta; n++;
      }
      toast(n ? `${n} loja(s) atualizada(s) ✓` : "Nada mudou."); fechar(); viewLojas();
    } catch (e) { b.disabled = false; erro(e); }
  };
}
// fontes das artes: lista, adicionar arquivo novo (substitui a mesma família + peso + itálico) e tirar da lista
function gerenciarFontes() {
  const { el } = abrirModal(`<h2 style="margin-right:44px">Fontes das artes</h2>
    <p class="sub" style="margin-top:-6px">Suba o arquivo da fonte (.ttf, .otf ou .woff). O nome da família tem que ser igual ao usado no template. Se já existir a mesma família com o mesmo peso, o arquivo novo substitui o antigo.</p>
    <div class="row" style="margin-bottom:8px"><input type="file" id="f_arq" accept=".ttf,.otf,.woff,.woff2" multiple></div>
    <div id="f_novas"></div>
    <div id="f_lista" style="margin-top:14px"></div>`);
  let novas = [];
  const arqs = () => (S.cfg.fontes?.arquivos || []);
  const pesoNome = p => ({ 100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" })[p] || p;
  const usoDe = fam => S.tpls.filter(t => JSON.stringify(t.caixas || []).includes(`"fonte":"${fam}"`)).length;
  function lista() {
    const fams = [...new Set(arqs().map(a => a.familia))].sort((a, b) => a.localeCompare(b));
    $("#f_lista", el).innerHTML = `<table class="list"><thead><tr><th>Família</th><th>Variações</th><th>Artes</th></tr></thead><tbody>${fams.map(f =>
      `<tr><td><b style="font-family:'${esc(f)}'">${esc(f)}</b></td><td class="small">${arqs().filter(a => a.familia === f).sort((a, b) => a.peso - b.peso).map(a =>
        `<span class="pill">${pesoNome(a.peso)}${a.italico ? " itálico" : ""} <a href="#" data-tira="${esc(a.arquivo)}" title="Tirar da lista (o arquivo não é apagado)" style="text-decoration:none">×</a></span>`).join(" ")}</td><td class="small">${usoDe(f) || "—"}</td></tr>`).join("")}</tbody></table>`;
    $$("[data-tira]", el).forEach(a => a.onclick = async e => {
      e.preventDefault(); const arq = a.dataset.tira, it = arqs().find(x => x.arquivo === arq);
      if (!confirm(`Tirar ${it.familia} ${pesoNome(it.peso)}${it.italico ? " itálico" : ""} da lista de fontes? As artes que usam essa variação vão mostrar outra fonte até subir o arquivo certo.`)) return;
      const man = { ...S.cfg.fontes, arquivos: arqs().filter(x => x.arquivo !== arq) };
      try { ok(await sb.from("esteira_config").update({ data: { ...S.cfg, fontes: man } }).eq("id", 1)); S.cfg.fontes = man; lista(); toast("Fonte tirada da lista. Recarregue a página para ver o efeito nas artes."); }
      catch (err) { erro(err); }
    });
  }
  lista();
  $("#f_arq", el).onchange = e => {
    novas = [...e.target.files].map(f => { const x = lerFonte(f.name); const igual = arqs().find(a => a.familia.toLowerCase() === x.familia.toLowerCase()); return { f, ...x, familia: igual ? igual.familia : x.familia }; });
    $("#f_novas", el).innerHTML = novas.length ? `<label class="f">Confira o nome e o peso de cada fonte (igual ao template)</label>` + novas.map((x, i) => `<div class="grid3" style="margin-bottom:6px">
      <input data-fi="${i}" data-k="familia" value="${esc(x.familia)}" title="${esc(x.f.name)}">
      <select data-fi="${i}" data-k="peso">${[100, 200, 300, 400, 500, 600, 700, 800, 900].map(p => `<option value="${p}" ${p === x.peso ? "selected" : ""}>${p} ${pesoNome(p)}</option>`).join("")}</select>
      <label class="small"><input type="checkbox" data-fi="${i}" data-k="italico" ${x.italico ? "checked" : ""}> itálico</label></div>`).join("") +
      `<button class="btn primary" id="f_env">Salvar fontes</button> <span class="small muted" id="f_st"></span>` : "";
    $$("[data-fi]", el).forEach(inp => inp.onchange = inp.oninput = () => { const x = novas[+inp.dataset.fi]; x[inp.dataset.k] = inp.type === "checkbox" ? inp.checked : inp.dataset.k === "peso" ? +inp.value : inp.value.trim(); });
    $("#f_env", el) && ($("#f_env", el).onclick = async () => {
      const b = $("#f_env", el); b.disabled = true;
      try {
        let man = { ...(S.cfg.fontes || {}), arquivos: [...arqs()] };
        for (const x of novas) {
          if (!x.familia) throw new Error("Falta o nome da família de " + x.f.name);
          $("#f_st", el).textContent = "Testando " + x.f.name + "…";
          const teste = new FontFace("teste-" + Date.now(), await x.f.arrayBuffer()); await teste.load();   // arquivo quebrado para aqui
          const arquivo = `fontes/${safeKey(x.familia)}/${Date.now().toString(36)}-${safeKey(x.f.name)}`;
          $("#f_st", el).textContent = "Enviando " + x.f.name + "…";
          ok(await sb.storage.from("esteira").upload(arquivo, x.f, { upsert: true, contentType: "font/" + (x.f.name.split(".").pop() || "ttf").toLowerCase() }));
          const a = { familia: x.familia, peso: x.peso, italico: !!x.italico, variavel: false, arquivo };
          man.arquivos = man.arquivos.filter(o => !(o.familia === a.familia && o.peso === a.peso && !!o.italico === a.italico)).concat(a);
          try { await registrarFonte(a); } catch (e) { console.warn(e); }
        }
        ok(await sb.from("esteira_config").update({ data: { ...S.cfg, fontes: man } }).eq("id", 1)); S.cfg.fontes = man;
        novas = []; $("#f_novas", el).innerHTML = ""; $("#f_arq", el).value = ""; lista();
        toast("Fontes salvas. Recarregue a página para as artes usarem o arquivo novo.", 6000);
      } catch (err) { b.disabled = false; $("#f_st", el).textContent = ""; toast("Não deu para salvar: " + (String(err?.message || err).includes("teste") || /font|decode|OTS/i.test(String(err)) ? "esse arquivo de fonte está com defeito." : (err?.message || err)), 7000); }
    });
  };
}
// regras de legenda da agência (o prompt do "Atlas"), valem para todas as lojas
function instrucoesIA() {
  const { el, fechar } = abrirModal(`<h2 style="margin-right:44px">Instruções da IA para as legendas</h2>
    <p class="sub" style="margin-top:-6px">Valem para todas as lojas. O que é de cada loja (endereço, WhatsApp, slogan, emojis, CTA, modelo de legenda) fica no cadastro dela. Se a loja tiver modelo de legenda, a IA segue o modelo e usa estas regras para o resto.</p>
    <textarea id="i_txt" rows="22" style="font-size:13px;line-height:1.5">${esc(S.cfg.instrucoes_legenda || "")}</textarea>
    <div class="row" style="margin-top:12px"><span class="grow small muted">${(S.cfg.instrucoes_legenda || "").length} caracteres</span><button class="btn primary" id="i_ok">Salvar instruções</button></div>`);
  $("#i_ok", el).onclick = async () => {
    try {
      const cfg = ok(await sb.from("esteira_config").select("data").eq("id", 1).single()).data || {};
      cfg.instrucoes_legenda = $("#i_txt", el).value.trim();
      ok(await sb.from("esteira_config").update({ data: cfg }).eq("id", 1));
      S.cfg = cfg; toast("Instruções salvas ✓"); fechar();
    } catch (e) { erro(e); }
  };
}
function editarLoja(nome, naChamada) {
  const l = lojaObj(nome), d = l.dados || {}, dis = S.admin ? "" : "disabled";
  const cts = S.tpls.filter(t => t.loja === nome && t.tipo === "cta");
  const ts = S.tpls.filter(t => t.loja === nome && t.tipo !== "fundo" && t.tipo !== "cta").sort((a, b) => nomeArte(a).localeCompare(nomeArte(b)));
  const { el, fechar } = abrirModal(`<h2 style="margin-right:44px">${esc(lojaLabel(nome))}</h2>
    ${!l.client_id ? `<p class="small muted" style="margin-top:-6px">Nome no pacote de templates: ${esc(nome)}. Escolha abaixo qual cliente da AURIA é esta loja.</p>` : ""}
    ${S.admin ? "" : `<details><summary>Dados da loja (só o administrador altera)</summary>`}
    <div class="grid2" style="margin:8px 0 10px">
      <div><label class="f">Cliente da AURIA</label><select id="e_cli" ${dis}><option value="">— escolha —</option>${clientesOrdenados().map(c => `<option value="${c.id}" ${c.id === l.client_id ? "selected" : ""}>${esc(c.name)}${c.status === "encerrado" ? " (encerrado)" : ""}</option>`).join("")}</select></div>
      <div><label class="f">Usar na esteira</label><select id="e_at" ${dis}><option value="1" ${l.ativo !== false ? "selected" : ""}>Sim</option><option value="0" ${l.ativo === false ? "selected" : ""}>Não</option></select></div>
      <div><label class="f">Pasta do Drive da loja (cole o link ou o código)</label><input id="e_drv" value="${esc(l.drive_pasta_id || "")}" ${dis} placeholder="https://drive.google.com/drive/folders/…"></div>
      <div><label class="f">Subpastas dos carros ({MES_NUM}, {MES_NOME}, {ANO}, {CARRO})</label><input id="e_pad" value="${esc(l.drive_padrao || "")}" ${dis}></div>
      <div><label class="f">Subpastas dos vendidos (vazio = igual aos carros)</label><input id="e_padv" value="${esc(d.drive_padrao_vendido || "")}" ${dis}></div>
      <div><label class="f">WhatsApp</label><input id="e_wpp" value="${esc(d.whatsapp || "")}" ${dis}></div>
      <div><label class="f">Endereço</label><input id="e_end" value="${esc(d.endereco || "")}" ${dis}></div>
      <div><label class="f">Site / Instagram</label><input id="e_site" value="${esc(d.site || "")}" ${dis}></div>
      <div><label class="f">Slogan (opcional)</label><input id="e_slo" value="${esc(d.slogan || "")}" ${dis}></div>
      <div><label class="f">Emojis preferidos (opcional)</label><input id="e_emo" value="${esc(d.emojis || "")}" ${dis} placeholder="💰 💳 📍 📲"></div>
      <div><label class="f">CTA da legenda (opcional)</label><input id="e_cta" value="${esc(d.cta || "")}" ${dis} placeholder="Ex.: Gostou desse veículo? Chama no Whats!"></div>
      <div><label class="f">Observações e condições da loja (opcional)</label><input id="e_obs" value="${esc(d.observacoes || "")}" ${dis} placeholder="Ex.: aceita troca; financia em até 60x; não cita valor"></div>
    </div>
    <label class="f">Modelo e exemplos de legenda da loja (cole 1 a 3 legendas reais, separadas por uma linha com ---; a IA segue o formato e varia o texto)</label><textarea id="e_leg" rows="9" ${dis}>${esc(l.legenda_modelo || "")}</textarea>
    ${S.admin ? `<div class="row" style="margin:10px 0 4px"><button class="btn primary" id="e_save">Salvar loja</button></div>` : `</details>`}
    <div class="sec-h"><h2 class="grow">Artes</h2>${S.editaTpl ? `<button class="btn small" id="e_novo">+ Template</button>` : ""}</div>
    ${ts.length ? `<table class="list"><thead><tr><th>Arte</th><th>Status</th><th></th></tr></thead><tbody>${ts.map(t => `<tr>
      <td><b>${esc(nomeArte(t))}</b><div class="small muted">${t.largura}×${t.altura}</div></td>
      <td>${t.liberado ? `<span class="pill salvo">liberada</span>` : `<span class="pill erro" title="${esc(t.bloqueio || "")}">bloqueada</span><div class="small muted">${esc(t.bloqueio || "")}</div>`}${t.ajustado ? ` <span class="pill">ajustada</span>` : ""}</td>
      <td style="text-align:right">${t.caixas?.length || S.editaTpl ? `<a class="btn small ghost" href="#ajustar/${t.id}" title="Posicionar os textos e a foto da arte">Ajustar textos</a> ` : ""}${S.editaTpl && t.render?.figma ? `<button class="btn small ghost" data-fig="${t.id}" title="Ler de novo o frame do Figma e trocar a arte e os textos">Atualizar do Figma</button> ` : ""}${S.editaTpl ? `<button class="btn small ghost" data-png="${t.id}" title="Subir uma arte de fundo nova, mantendo os textos e as fontes">Trocar PNG</button> <button class="btn small ghost" data-lib="${t.id}">${t.liberado ? "Bloquear" : "Liberar"}</button>` : ""}</td></tr>`).join("")}</tbody></table>`
    : `<div class="empty">Esta loja ainda não tem arte. Clique em + Template.</div>`}
    <div class="sec-h" id="c_sec"><h2 class="grow">Chamada final <span class="muted" style="cursor:help;font-weight:400;font-size:14px" title="O último card do carrossel. Com mais de uma ligada, elas se revezam entre os posts, e dá para trocar no post clicando no card. Prefira &quot;veículo&quot; no lugar de &quot;carro&quot;: serve para carro, moto e caminhonete.">?</span></h2>${S.editaTpl ? `<button class="btn small" id="c_nova">+ Chamada</button>` : ""}</div>
    ${cts.length ? `<div class="chamadas">${cts.map((t, i) => `<div class="ch ${t.liberado ? "" : "off"}"><img data-cimg="${t.id}" alt="Chamada ${i + 1}">
      ${S.editaTpl ? `<div class="acts"><button class="btn small ghost" data-ctroca="${t.id}">Trocar</button><button class="btn small ghost" data-lib="${t.id}">${t.liberado ? "Desligar" : "Ligar"}</button>${t.render?.figma ? `<button class="btn small ghost" data-fig="${t.id}">Atualizar do Figma</button>` : ""}${t.caixas?.length ? `<a class="btn small ghost" href="#ajustar/${t.id}">Textos</a>` : ""}</div>` : ""}</div>`).join("")}</div>`
    : `<div class="empty">Sem chamada final: o carrossel termina na última foto.</div>`}
    <input type="file" id="c_arq" accept="image/png,image/jpeg" class="hidden">`);
  cts.forEach(t => ctaCanvas(t, { tipo: "anuncio", dados: EXEMPLO_TPL }).then(cv => { const im = $(`[data-cimg="${t.id}"]`, el); if (im) im.src = cv.toDataURL("image/jpeg", 0.85); }).catch(e => console.warn(e)));
  if (naChamada) $("#c_sec", el).scrollIntoView({ block: "center" });
  if (S.editaTpl) ligarEdicaoArtes();
  if (!S.admin) return;
  $("#e_save", el).onclick = async () => {
    try {
      const row = { client_id: $("#e_cli", el).value || null, drive_pasta_id: $("#e_drv", el).value.trim().replace(/^.*folders\//, "").replace(/[?#].*$/, ""),
        drive_padrao: $("#e_pad", el).value.trim(), legenda_modelo: $("#e_leg", el).value, ativo: $("#e_at", el).value === "1",
        dados: { ...d, endereco: $("#e_end", el).value, whatsapp: $("#e_wpp", el).value, site: $("#e_site", el).value,
          slogan: $("#e_slo", el).value.trim(), emojis: $("#e_emo", el).value.trim(), cta: $("#e_cta", el).value.trim(), observacoes: $("#e_obs", el).value.trim(), drive_padrao_vendido: $("#e_padv", el).value.trim() }, updated_at: new Date().toISOString() };
      ok(await sb.from("esteira_lojas").update(row).eq("nome", nome));
      Object.assign(l, row); toast("Loja salva ✓"); fechar(); viewLojas();
    } catch (e) { erro(e); }
  };
  function ligarEdicaoArtes() {
    $("#e_novo", el).onclick = () => { fechar(); novoTemplate(nome); };
    $$("[data-png]", el).forEach(b => b.onclick = () => { fechar(); trocarPng(S.tpls.find(x => x.id === b.dataset.png), nome); });
    $$("[data-fig]", el).forEach(b => b.onclick = () => { fechar(); atualizarDoFigma(S.tpls.find(x => x.id === b.dataset.fig), nome); });
    $$("[data-lib]", el).forEach(b => b.onclick = async () => {
      const t = S.tpls.find(x => x.id === b.dataset.lib);
      try { ok(await sb.from("esteira_templates").update({ liberado: !t.liberado }).eq("id", t.id)); t.liberado = !t.liberado; fechar(); editarLoja(nome, t.tipo === "cta"); } catch (e) { erro(e); }
    });
    let alvo = null;
    const pedir = t => { alvo = t; const f = $("#c_arq", el); f.value = ""; f.click(); };
    $("#c_nova", el).onclick = () => pedir(null);
    $$("[data-ctroca]", el).forEach(b => b.onclick = () => pedir(cts.find(t => t.id === b.dataset.ctroca)));
    $("#c_arq", el).onchange = e => { const f = e.target.files[0]; if (f) { fechar(); confirmarChamada(nome, alvo, f); } };
  }
}
// chamada final nova (ou no lugar de outra): só a imagem pronta, com a prévia antes de gravar
async function confirmarChamada(nome, t, file) {
  let im; try { im = await R.loadImage(URL.createObjectURL(file)); } catch { return toast("Não deu para abrir essa imagem. Use PNG ou JPG."); }
  const W = im.naturalWidth, H = im.naturalHeight, capa = S.tpls.find(x => x.loja === nome && x.tipo === "anuncio" && x.liberado) || S.tpls.find(x => x.loja === nome && x.tipo === "imovel" && x.liberado);
  const torta = capa && Math.abs(W / H - capa.largura / capa.altura) > 0.01;
  const { el, fechar } = abrirModal(`<h2 style="margin-right:44px">${t ? "Trocar a chamada final" : "Nova chamada final"} · ${esc(lojaLabel(nome))}</h2>
    <img id="c_pv" alt="Prévia da chamada" style="display:block;width:min(320px,100%);border-radius:10px;border:1px solid var(--line)">
    <p class="small muted">${W}×${H}${t ? " · entra no lugar da atual nos próximos posts baixados ou postados" : ""}</p>
    ${torta ? `<div class="lockbar erro">⚠ O formato é diferente da capa da loja (${capa.largura}×${capa.altura}). No carrossel o Instagram corta a imagem.</div>` : ""}
    ${t?.caixas?.length ? `<div class="lockbar">Os textos que a Esteira escreve por cima da chamada atual saem. Suba a imagem já com a frase.</div>` : ""}
    <div class="row" style="margin-top:12px"><span class="grow small muted" id="c_st"></span><button class="btn ghost" id="c_no">Cancelar</button><button class="btn primary" id="c_ok">${t ? "Trocar" : "Salvar"}</button></div>`);
  $("#c_pv", el).src = im.src;
  $("#c_no", el).onclick = () => { fechar(); editarLoja(nome, true); };
  $("#c_ok", el).onclick = async () => {
    const b = $("#c_ok", el); b.disabled = true; $("#c_st", el).textContent = "Gravando…";
    try {
      const jpg = file.type === "image/jpeg", usados = new Set(S.tpls.filter(x => x.loja === nome && x.arte === "CTA").map(x => x.variacao || "padrao"));
      let variacao = "padrao"; for (let n = 2; usados.has(variacao); n++) variacao = "chamada " + n;
      const camada_path = `camadas/${safeKey(nome)}/CTA-${Date.now().toString(36)}.${jpg ? "jpg" : "png"}`;
      ok(await sb.storage.from("esteira").upload(camada_path, file, { contentType: jpg ? "image/jpeg" : "image/png" }));
      // png_site: reimportar o pacote do computador não desfaz esta troca
      const row = { camada_path, largura: W, altura: H, foto: null, caixas: [], render: { png_site: true }, liberado: true, bloqueio: null, updated_at: new Date().toISOString() };
      const r = t ? ok(await sb.from("esteira_templates").update(row).eq("id", t.id).select().single())
        : ok(await sb.from("esteira_templates").insert({ ...row, loja: nome, arte: "CTA", tipo: "cta", variacao, ajustado: true }).select().single());
      if (t) Object.assign(t, r); else S.tpls.push(r);
      toast(t ? "Chamada trocada ✓" : "Chamada salva ✓"); fechar(); editarLoja(nome, true);
    } catch (e) { erro(e); b.disabled = false; $("#c_st", el).textContent = ""; }
  };
}
async function vincularClientes() {
  const tira = s => norm(s).replace(/\b(VEICULOS|MULTIMARCAS|AUTOMOVEIS|MOTORS|MOTOS|AUTO|CAR)\b/g, "").replace(/\s+/g, " ").trim();
  const palavras = s => tira(s).split(" ").filter(w => w.length > 1);
  const clientes = clientesOrdenados();
  let n = 0;
  for (const l of S.lojas.filter(l => !l.client_id)) {
    const alvo = tira(l.nome), pa = palavras(l.nome);
    const c = clientes.find(c => tira(c.name) === alvo)
      || clientes.find(c => tira(c.name).startsWith(alvo) || alvo.startsWith(tira(c.name)) && tira(c.name).length > 3)
      || (pa.length && pa.join("").length > 3 ? clientes.find(c => { const pc = palavras(c.name); return pa.every(w => pc.includes(w)); }) : null);
    if (c) { ok(await sb.from("esteira_lojas").update({ client_id: c.id }).eq("nome", l.nome)); l.client_id = c.id; n++; }
  }
  toast(`${n} loja(s) ligada(s). Abra as que ficaram sem cliente e escolha à mão.`); viewLojas();
}

// ---- cadastrar template pelo site: PNG transparente + print de referência + fontes ----
const PESOS = [["bld", 700], ["thin", 100], ["hairline", 100], ["extralight", 200], ["ultralight", 200], ["light", 300], ["regular", 400], ["book", 400], ["normal", 400],
  ["medium", 500], ["semibold", 600], ["demibold", 600], ["extrabold", 800], ["ultrabold", 800], ["bold", 700], ["black", 900], ["heavy", 900]];
// "BigShouldersDisplay-SemiBoldItalic.ttf" -> { familia: "Big Shoulders Display", peso: 600, italico: true }
function lerFonte(nomeArquivo) {
  const base = nomeArquivo.replace(/\.(ttf|otf|woff2?)$/i, "").replace(/^fonnts\.com-/i, "");
  const [fam, ...resto] = base.split(/[-_]/);
  const estilo = resto.join("").toLowerCase();
  const peso = (PESOS.find(([k]) => estilo.replace("italic", "").includes(k)) || [, 400])[1];
  return { familia: fam.replace(/([a-z])([A-Z])/g, "$1 $2").trim(), peso, italico: /italic|oblique|it$/.test(estilo) };
}
const familiasFonte = () => [...new Set(["Poppins", ...((S.cfg.fontes?.arquivos) || []).map(a => a.familia)])].sort((a, b) => a.localeCompare(b));
function caixaPadrao(i, w, fonte, campo, modelo, extra = {}) {
  return { id: "cx" + Date.now().toString(36) + i, campo, modelo, exemplo: "", top: 80 + i * 90, left: 60, largura: w - 120, alinhamento: "center",
    entrelinha: 1.2, espacamento: 0, maiusculas: true, fonte, peso: 700, italico: false, tamanho: 52, cor: "#ffffff", ...extra };
}
// nome curto de uma parte de texto: "{marca} " -> "marca", "{modelo} {versao}" -> "modelo + versao"
const nomeParte = md => (String(md).match(/\{(\w+)\}/g) || []).map(x => x.slice(1, -1)).join(" + ") || String(md).trim().slice(0, 20) || "parte";
const CAMPOS_PRONTOS = [
  ["Marca e modelo", "{marca} {modelo}"], ["Versão", "{versao}"], ["Ano", "{ano}"], ["KM", "{km} km"], ["Ano e KM", "{ano} | {km} km"],
  ["Valor", "R$ {valor}"], ["Valor com centavos", "R$ {valor_cent}"], ["Motor e câmbio", "{motor} {cambio}"], ["Detalhe curto", "{detalhes}"],
  ["Texto do comunicado", "{comunicado}"], ["Texto fixo", "TEXTO"]];
function caixasIniciais(tipo, w, fonte) {
  if (tipo === "anuncio") return [caixaPadrao(0, w, fonte, "Marca e modelo", "{marca} {modelo}"), caixaPadrao(1, w, fonte, "Versão", "{versao}", { peso: 400, tamanho: 38 }), caixaPadrao(2, w, fonte, "Ano e KM", "{ano} | {km} km", { peso: 400, tamanho: 34 })];
  if (tipo === "vendido") return [caixaPadrao(0, w, fonte, "Marca e modelo", "{marca} {modelo}")];
  if (tipo === "comunicado") return [caixaPadrao(0, w, fonte, "Texto do comunicado", "{comunicado}", { maiusculas: false, peso: 500, tamanho: 40, multilinha: true, top: 400 })];
  if (tipo === "imovel") return [caixaPadrao(0, w, fonte, "Tipo e bairro", "{tipo_imovel} {bairro}"), caixaPadrao(1, w, fonte, "Valor", "R$ {valor}")];
  return [];
}
async function registrarFonte(a) {
  const face = new FontFace(a.familia, `url("${await fileUrl(a.arquivo)}")`, { weight: String(a.peso), style: a.italico ? "italic" : "normal" });
  await face.load(); document.fonts.add(face);
}
// ---------------- TEMPLATE PELO FIGMA ----------------
// O designer marca no frame: textos que mudam com {campo} ({marca} {modelo}, R$ {valor}, De R$ {valor_de}) e a camada FOTO.
// A função esteira-figma lê o frame; aqui juntamos os pedaços em PNG (por baixo e por cima da foto) e montamos as caixas.
const ehDePor = v => /de\s*[-\/ ]?\s*por/i.test(String(v || ""));
const EXEMPLO_TPL = { marca: "TOYOTA", modelo: "COROLLA", versao: "XEI 2.0", ano: "2021", km: "45000", valor: "119900", valor_de: "129900",
  cambio: "AUTOMÁTICO", motor: "2.0", combustivel: "FLEX", detalhes: "ÚNICO DONO", comunicado: "A loja abre normalmente neste feriado.\nTe esperamos!",
  tipo_imovel: "CASA", bairro: "GLEBA PALHANO", cidade: "LONDRINA" };
const b64Img = b64 => R.loadImage("data:image/png;base64," + b64);
// ---- plugin versão 2: a arte vem em itens (textos, imagens e peças, na ordem das camadas) e a IA diz o que cada um é ----
// campos que a Esteira sabe preencher; a lista da tela usa os mais comuns (CAMPOS_FIGMA)
const CAMPOS_FIGMA = [["Marca e modelo", "{marca} {modelo}"], ["Marca", "{marca}"], ["Modelo", "{modelo}"], ["Versão", "{versao}"], ["Modelo e versão", "{modelo} {versao}"],
  ["Ano", "{ano}"], ["KM", "{km} km"], ["KM, só o número", "{km}"], ["Ano e KM", "{ano} | {km} km"], ["Preço", "R$ {valor}"], ["Preço, só o número", "{valor}"], ["Preço com centavos", "R$ {valor_cent}"],
  ["Preço antigo (De)", "De R$ {valor_de}"], ["Preço antigo, só o número", "{valor_de}"], ["Motor", "{motor}"], ["Câmbio", "{cambio}"], ["Combustível", "{combustivel}"], ["Detalhe curto", "{detalhes}"],
  ["Texto do comunicado", "{comunicado}"], ["Tipo e bairro (imóvel)", "{tipo_imovel} {bairro}"], ["Cidade (imóvel)", "{cidade}"]];
const CAMPOS_OK = new Set([...CAMPOS_CARRO, ...CAMPOS_IMOVEL].map(c => c[0]).concat("valor_cent", "valor_de_cent", "comunicado"));
const modeloOk = m => { const cs = [...String(m || "").matchAll(/\{(\w+)\}/g)].map(x => x[1]); return cs.length > 0 && cs.every(c => CAMPOS_OK.has(c)); };
const figmaTextos = d => d.itens.filter(i => i.tipo === "texto" && i.caixa);
const areaDe = i => i.area.w * i.area.h;
// imagens que podem ser a foto (ícone e logo pequeno ficam de fora), da maior para a menor
const figmaImagens = d => d.itens.filter(i => i.tipo === "imagem" && (i.marcada || areaDe(i) >= d.largura * d.altura * 0.05)).sort((a, b) => areaDe(b) - areaDe(a));
// divide o modelo pelas partes do texto (cada cor/peso é uma parte); null se não der para dividir
function partirModelo(modelo, n) {
  const ps = modelo.match(/[^{}]*\{\w+\}/g) || []; if (!ps.length) return null;
  const resto = modelo.slice(ps.join("").length);
  if (ps.length === n) { ps[n - 1] += resto; return ps; }
  if (ps.length === 1 && n === 2) { const i = ps[0].indexOf("{"); if (i > 0 && !resto) return [ps[0].slice(0, i), ps[0].slice(i)]; if (!i && resto) return [ps[0], resto]; }
  return null;
}
function figmaEscolha(it, modelo, partes) {
  if (!modeloOk(modelo)) return null;
  const tr = it.caixa.trechos; if (!tr) return { modelo };
  let ps = partes?.length === tr.length && modeloOk(partes.join("")) ? partes : partirModelo(modelo, tr.length);
  // o espaço entre as partes é o que estava no Figma
  if (ps) ps = ps.map((p, i) => tr[i].modelo.match(/^\s*/)[0] + p.trim() + (tr[i].modelo.trim() ? tr[i].modelo.match(/\s*$/)[0] : ""));
  return { modelo, partes: ps };
}
// escolhas = { textos: { id: null (fixo) | {modelo, partes} }, foto: id | "" }. "antes" = template que já existe (Atualizar do Figma)
async function figmaClassificar(d, tipo, antes) {
  const textos = figmaTextos(d), imgs = figmaImagens(d), esc_ = { textos: {}, foto: (d.itens.find(i => i.tipo === "imagem" && i.marcada) || {}).id };
  const f = antes?.render?.figma || {}, falta = [];
  for (const t of textos) {
    const tr = t.caixa.trechos, cx = antes?.caixas?.find(c => c.id === t.caixa.id);
    if (t.marcada) esc_.textos[t.id] = { modelo: t.caixa.modelo, partes: tr ? tr.map(x => x.modelo) : null };
    else if (cx) esc_.textos[t.id] = figmaEscolha(t, cx.trechos ? cx.trechos.map(x => x.modelo).join("") : cx.modelo, cx.trechos?.map(x => x.modelo));
    else if ((f.fixos || []).includes(t.id)) esc_.textos[t.id] = null;
    else falta.push(t);
  }
  if (esc_.foto == null && f.foto_id != null && (!f.foto_id || imgs.some(i => i.id === f.foto_id))) esc_.foto = f.foto_id;
  const pedeFoto = esc_.foto == null && imgs.length > 0;
  if (falta.length || pedeFoto) {
    try {
      const ref = await b64Img(d.referencia), k = Math.min(1, 1400 / Math.max(ref.width, ref.height)), w = Math.round(ref.width * k), h = Math.round(ref.height * k);
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(ref, 0, 0, w, h);
      const pos = a => ({ x: Math.round(a.x * k), y: Math.round(a.y * k), largura: Math.round(a.w * k), altura: Math.round(a.h * k) });
      const out = await fn("esteira-ia", { acao: "classificar_arte", imagem: cv.toDataURL("image/jpeg", 0.9).split(",")[1], largura: w, altura: h, tipo,
        campos: [...CAMPOS_FIGMA].map(([nome, modelo]) => ({ nome, modelo })),
        textos: falta.map((t, i) => ({ id: "t" + i, texto: t.caixa.modelo, ...(t.caixa.trechos ? { partes: t.caixa.trechos.map(p => p.modelo) } : {}), ...(t.caixa.riscado || t.caixa.trechos?.some(p => p.riscado) ? { riscado: true } : {}), ...pos(t.area) })),
        imagens: imgs.map((t, i) => ({ id: "i" + i, nome: t.nome, ...pos(t.area) })) });
      for (const o of out.textos || []) { const t = falta[+String(o.id).slice(1)]; if (t) esc_.textos[t.id] = o.muda ? figmaEscolha(t, o.modelo, o.partes) : null; }
      if (pedeFoto) esc_.foto = imgs[/^i\d+$/.test(out.foto_id || "") ? +out.foto_id.slice(1) : -1]?.id || "";
    } catch (e) { console.error(e); esc_.semIA = true; }
  }
  for (const t of textos) if (esc_.textos[t.id] === undefined) esc_.textos[t.id] = null;
  if (esc_.foto == null) esc_.foto = "";
  return esc_;
}
// itens + escolhas -> o mesmo pacote de sempre (o que fica por baixo e por cima da foto, caixas de texto e área da foto)
function figmaAplicar(d, escolhas) {
  const r = { ...d, abaixo: [], acima: [], caixas: [], foto: null, clip: null, fixos: [], avisos: [...(d.avisos || [])] }, fontes = {};
  const foto = d.itens.find(i => i.tipo === "imagem" && i.id === escolhas.foto);
  let passou = !foto;
  for (const i of d.itens) {
    if (i === foto) {
      const x = Math.max(0, i.area.x), y = Math.max(0, i.area.y);
      r.foto = { left: Math.round(x), top: Math.round(y), width: Math.round(Math.min(d.largura, i.area.x + i.area.w) - x), height: Math.round(Math.min(d.altura, i.area.y + i.area.h) - y) };
      if (i.area.raio > 0.5) r.clip = { ...r.foto, raio: Math.round(Math.min(i.area.raio, r.foto.width / 2, r.foto.height / 2)) };
      passou = true; continue;
    }
    if (i.tipo === "sobre" && i.de !== foto?.id) continue;   // já está desenhado junto com a imagem dele
    const e = i.tipo === "texto" ? escolhas.textos[i.id] : null;
    if (e) {
      const cx = { ...i.caixa, modelo: e.modelo, alinhamento: { left: "start", right: "end" }[i.caixa.alinhamento] || i.caixa.alinhamento };
      cx.campo = CAMPOS_FIGMA.find(c => c[1].toLowerCase() === e.modelo.toLowerCase())?.[0] || cx.campo;
      if (cx.trechos) { if (e.partes) cx.trechos = cx.trechos.map((t, k) => ({ ...t, modelo: e.partes[k], nome: nomeParte(e.partes[k]) }));
        else { const m = cx.trechos.reduce((a, b) => b.modelo.trim().length > a.modelo.trim().length ? b : a); Object.assign(cx, { fonte: m.fonte, peso: m.peso, tamanho: m.tamanho, italico: m.italico, cor: m.cor, riscado: m.riscado }); delete cx.trechos; } }
      r.caixas.push(cx); r.avisos.push(...(i.avisos || []));
      for (const t of cx.trechos || [cx]) fontes[`${t.fonte}|${t.peso}|${!!t.italico}`] = { familia: t.fonte, peso: t.peso, italico: !!t.italico };
      continue;
    }
    if (i.tipo === "texto") r.fixos.push(i.id);
    if (i.png) (passou ? r.acima : r.abaixo).push(i);
  }
  // marca e modelo em textos separados na mesma linha: um nome maior encosta no outro
  const so = c => r.caixas.find(x => x.modelo.trim() === c), ma = so("{marca}"), mo = so("{modelo}");
  if (ma && mo && Math.abs(ma.top - mo.top) < ma.tamanho * 0.6) r.avisos.push("Marca e modelo estão em dois textos na mesma linha: nomes maiores podem encostar. No Figma, junte os dois num texto só e mande de novo.");
  r.fontes = Object.values(fontes); r.foto_id = foto?.id || "";
  return r;
}
// tela: o que a IA entendeu de cada item, para a pessoa confirmar ou trocar
function figmaConfirmar(caixa, d, escolhas, aoTrocar) {
  const textos = figmaTextos(d), imgs = figmaImagens(d);
  const linha = t => {
    const e = escolhas.textos[t.id], m = e?.modelo || "", pronto = CAMPOS_FIGMA.some(c => c[1] === m);
    return `<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(150px,230px);gap:10px;align-items:center;padding:5px 0;border-bottom:1px solid var(--line)">
      <div class="small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(t.caixa.modelo)}">${esc(t.caixa.modelo.replace(/\s+/g, " "))}</div>
      <select data-tx="${esc(t.id)}" aria-label="O que é: ${esc(t.caixa.modelo.slice(0, 40))}"><option value="">Texto fixo</option>${m && !pronto ? `<option value="${esc(m)}" selected>${esc(m)}</option>` : ""}${CAMPOS_FIGMA.map(([n, md]) => `<option value="${esc(md)}" ${md === m ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>`;
  };
  const mudam = textos.filter(t => escolhas.textos[t.id]), fixos = textos.filter(t => !escolhas.textos[t.id]);
  const aberto = caixa.querySelector("details")?.open;
  caixa.innerHTML = `<b>Confira o que muda a cada post</b>
    ${escolhas.semIA ? `<div class="small erro-txt" style="margin:4px 0">A IA não respondeu agora. Escolha abaixo o que é cada texto.</div>` : `<div class="small muted">A IA preencheu. Troque o que estiver errado e a prévia se ajusta.</div>`}
    <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(150px,230px);gap:10px;align-items:center;padding:8px 0 5px;border-bottom:1px solid var(--line)"><div class="small"><b>Foto que troca</b></div>
      <select data-foto aria-label="Foto que troca"><option value="">Sem foto</option>${imgs.map((i, n) => `<option value="${esc(i.id)}" ${i.id === escolhas.foto ? "selected" : ""}>${esc(i.nome || "Imagem")} (${Math.round(i.area.w)}×${Math.round(i.area.h)})${n ? "" : " · a maior"}</option>`).join("")}</select></div>
    ${mudam.map(linha).join("") || `<div class="small muted" style="padding:6px 0">Nenhum texto que muda. Se tiver, escolha em Textos fixos.</div>`}
    ${fixos.length ? `<details style="margin-top:8px" ${aberto || !mudam.length ? "open" : ""}><summary class="small">Textos fixos (${fixos.length})</summary>${fixos.map(linha).join("")}</details>` : ""}`;
  const mudou = () => { figmaConfirmar(caixa, d, escolhas, aoTrocar); aoTrocar(); };
  $$("[data-tx]", caixa).forEach(s => s.onchange = () => { const t = textos.find(x => x.id === s.dataset.tx); escolhas.textos[t.id] = s.value ? figmaEscolha(t, s.value) : null; mudou(); });
  $("[data-foto]", caixa).onchange = e => { escolhas.foto = e.target.value; mudou(); };
}
async function figmaMontar(r) {
  const tela = () => { const cv = document.createElement("canvas"); cv.width = r.largura; cv.height = r.altura; return cv; };
  const fundoImg = async x => { if (!r.fundo_img) return; const im = await b64Img(r.fundo_img), s = Math.max(r.largura / im.width, r.altura / im.height);
    x.drawImage(im, (r.largura - im.width * s) / 2, (r.altura - im.height * s) / 2, im.width * s, im.height * s); };
  const pinta = async (pecas, comFundo) => { const cv = tela(), x = cv.getContext("2d"); if (comFundo) await fundoImg(x);
    for (const p of pecas) {
      const im = await b64Img(p.png); x.save();
      if (p.corte) { x.beginPath(); if (p.corte.raio) x.roundRect(p.corte.x, p.corte.y, p.corte.w, p.corte.h, p.corte.raio); else x.rect(p.corte.x, p.corte.y, p.corte.w, p.corte.h); x.clip(); }
      if (p.op != null) x.globalAlpha = p.op;
      if (p.mescla) x.globalCompositeOperation = p.mescla.toLowerCase().replace(/_/g, "-");   // nome desconhecido o navegador ignora
      x.drawImage(im, p.x, p.y, p.w, p.h); x.restore();
    }
    return cv; };
  const fundo = r.foto && (r.abaixo.length || r.fundo_img) ? await pinta(r.abaixo, true) : null;
  return { fundo, camada: await pinta(r.acima, !r.foto) };
}
// fontes que o frame usa e ainda não estão cadastradas na Esteira
const fontesFaltando = r => (r.fontes || []).filter(f => !((S.cfg.fontes?.arquivos) || []).some(a => a.familia === f.familia && +a.peso === +f.peso && !!a.italico === !!f.italico));
async function subirFontes(fontes) {
  const novas = [];
  for (const x of fontes) {
    const arquivo = `fontes/${safeKey(x.f.name)}`;
    ok(await sb.storage.from("esteira").upload(arquivo, x.f, { upsert: true, contentType: "font/" + (x.f.name.split(".").pop() || "ttf").toLowerCase() }));
    const a = { familia: x.familia, peso: x.peso, italico: !!x.italico, variavel: false, arquivo };
    novas.push(a);
    try { await registrarFonte(a); } catch (e) { console.warn(e); }
  }
  S.cfg.fontes = ok(await sb.rpc("esteira_add_fontes", { novas }));
}
// foto de exemplo para a prévia (cinza com o texto FOTO)
function fotoExemplo() {
  const cv = document.createElement("canvas"); cv.width = 1200; cv.height = 900; const x = cv.getContext("2d");
  const g = x.createLinearGradient(0, 0, 1200, 900); g.addColorStop(0, "#5b6470"); g.addColorStop(1, "#2b3038"); x.fillStyle = g; x.fillRect(0, 0, 1200, 900);
  x.fillStyle = "rgba(255,255,255,.35)"; x.font = "bold 120px sans-serif"; x.textAlign = "center"; x.fillText("FOTO DO CARRO", 600, 490); return cv;
}
// lê o frame, monta camada/fundo e desenha a prévia com um carro de exemplo
async function figmaPrevia(url, tipo, st) {
  st("Lendo o Figma… (pode levar uns 20 segundos)");
  const r = await fn("esteira-figma", { acao: "ler", url });
  if (r.escolher) return { escolher: r.escolher, nome: r.nome };
  return figmaPreviaDe(r, tipo, st);
}
async function figmaPreviaDe(r, tipo, st) {
  st("Montando a arte…");
  const m = await figmaMontar(r);
  const tpl = { tipo, largura: r.largura, altura: r.altura, caixas: r.caixas, foto: r.foto, render: { ...(r.fundo_cor ? { fundo_cor: r.fundo_cor } : {}), ...(r.clip ? { clip: r.clip } : {}) } };
  await fontsReady().catch(() => {}); await R.ensureFonts(tpl).catch(() => {});
  const foto = r.foto ? fotoExemplo() : null;
  const cv = R.renderArte({ tpl, camada: m.camada, fundo: m.fundo, foto: foto ? { img: foto, pos: R.fotoPadrao(tpl, foto) } : null,
    textos: R.textosPadrao(tpl, { ...EXEMPLO_TPL, tipo }) });
  return { r, m, tpl, cv };
}
// grava (novo ou atualização): PNGs no bucket e a linha do template
async function figmaGravar(x, { nomeLoja, tipo, variacao, url, id }) {
  const { r, m } = x, pasta = `camadas/${safeKey(nomeLoja)}`, suf = `${safeKey(ARTES[tipo].arte + " " + variacao).replace(/\s+/g, "_")}-${Date.now().toString(36)}`;
  const sobe = async (path, cvOuB64) => {
    const blob = typeof cvOuB64 === "string" ? await (await fetch("data:image/png;base64," + cvOuB64)).blob() : await canvasBlob(cvOuB64, "image/png");
    ok(await sb.storage.from("esteira").upload(path, blob, { upsert: true, contentType: "image/png" })); return path;
  };
  const camada_path = await sobe(`${pasta}/${suf}.png`, m.camada);
  const fundo_path = m.fundo ? await sobe(`${pasta}/${suf}-fundo.png`, m.fundo) : null;
  const ref_path = r.referencia ? await sobe(`refs/${safeKey(nomeLoja)}/${suf}.png`, r.referencia) : null;
  const temFoto = ["anuncio", "vendido", "imovel", "site"].includes(tipo);
  const render = { ...(ref_path ? { ref_path } : {}), ...(fundo_path ? { fundo_path } : {}), ...(r.fundo_cor ? { fundo_cor: r.fundo_cor } : {}), ...(r.clip ? { clip: r.clip } : {}),
    figma: { ...(r.itens ? { fixos: r.fixos, foto_id: r.foto_id } : {}), url, arquivo: r.arquivo, no: r.no, nome: r.nome, lido_em: new Date().toISOString(), por: S.email } };
  const row = { loja: nomeLoja, arte: ARTES[tipo].arte, variacao, tipo, largura: r.largura, altura: r.altura, camada_path,
    foto: r.foto || (temFoto ? { top: 0, left: 0, width: r.largura, height: r.altura } : null), render, caixas: r.caixas,
    bloqueio: null, ajustado: true, updated_at: new Date().toISOString() };
  const t = id ? ok(await sb.from("esteira_templates").update(row).eq("id", id).select().single())
    : ok(await sb.from("esteira_templates").upsert({ ...row, liberado: true }, { onConflict: "loja,arte,variacao" }).select().single());
  await loadBase(); [camada_path, fundo_path].filter(Boolean).forEach(k => { blobCache.delete(k); imgCache.delete(k); });
  return t;
}
// plugin "Mandar para a Esteira": gera o código (vale 15 min) e fica esperando a arte; chama aoReceber(dados)
function esperarPlugin(el, caixa, aoReceber) {
  let vivo = true, timer = null;
  const parar = () => { vivo = false; clearTimeout(timer); };
  (async () => {
    caixa.innerHTML = `<span class="small muted">Gerando código…</span>`;
    try {
      const { codigo, expira_em } = await fn("esteira-figma", { acao: "codigo" });
      const fim = new Date(expira_em).getTime();
      caixa.innerHTML = `<div class="row" style="gap:12px;align-items:center;flex-wrap:wrap">
        <b style="font:700 26px/1 ui-monospace,Menlo,monospace;letter-spacing:6px;padding:8px 14px;border:1px dashed var(--line);border-radius:8px">${esc(codigo)}</b>
        <span class="small muted grow" id="pl_st">No Figma: selecione a arte, abra o plugin <b>Mandar para a Esteira</b> e digite este código. Esperando a arte…</span></div>`;
      const tick = async () => {
        if (!vivo || !document.body.contains(el)) return;
        if (Date.now() > fim) { caixa.innerHTML = `<span class="small muted">O código venceu. Clique em Gerar código de novo.</span>`; return; }
        try {
          const r = await fn("esteira-figma", { acao: "buscar", codigo });
          if (r.vencido) { caixa.innerHTML = `<span class="small muted">O código venceu. Clique em Gerar código de novo.</span>`; return; }
          if (r.pronto) { vivo = false; caixa.innerHTML = `<span class="small" style="color:var(--ok,#1a9d55)">✓ Arte recebida do plugin.</span>`; await aoReceber(r.dados); return; }
        } catch (e) { console.warn(e); }
        timer = setTimeout(tick, 3000);
      };
      timer = setTimeout(tick, 3000);
    } catch (e) { erro(e); caixa.innerHTML = ""; }
  })();
  return parar;
}
function avisosFigma(r, el) {
  const falta = fontesFaltando(r);
  const velho = r.origem === "plugin" && !r.itens ? `<div class="erro-txt" style="margin-bottom:6px"><b>Esta arte veio do plugin antigo.</b> No Figma, use o <b>Mandar para a Esteira V2 (2L)</b> e mande de novo. Não crie o template por aqui.</div>` : "";
  return velho + (falta.length ? `<div class="small erro-txt" style="margin-bottom:6px">⚠ Fonte que ainda não está na Esteira: ${falta.map(f => esc(`${f.familia} ${f.peso}${f.italico ? " itálico" : ""}`)).join(", ")}. Suba o arquivo abaixo (a prévia usa uma fonte parecida até lá).</div>` : "")
    + (r.avisos || []).map(a => `<div class="small" style="color:#d4a017">⚠ ${esc(a)}</div>`).join("")
    + `<div class="small muted" style="margin-top:4px">${r.caixas.length} texto(s): ${r.caixas.map(c => esc(c.modelo || (c.trechos || []).map(t => t.modelo).join(""))).join(" · ")}${r.foto ? " · com FOTO" : " · sem FOTO"}</div>`;
}
function novoTemplate(lojaNome) {
  const loja = lojaNome ? lojaObj(lojaNome) : null;
  const { el, fechar } = abrirModal(`<h2 style="margin-right:44px">Novo template</h2>${modoTpl("figma")}
    <p class="sub" style="margin-top:-6px">Mande a arte do Figma pelo plugin, com um carro de exemplo. A IA diz o que é preço, modelo, texto fixo e foto, e você confere antes de criar.</p>
    <div class="grid2">
      <div><label class="f">Cliente</label>${loja ? `<input value="${esc(lojaLabel(loja.nome))}" disabled>` : `<select id="f_cli"><option value="">— escolha —</option>${clientesOrdenados().filter(c => c.status !== "encerrado").map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>`}</div>
      <div><label class="f">Arte</label><select id="f_tipo">${Object.entries(ARTES).map(([k, a]) => `<option value="${k}">${a.nome}</option>`).join("")}</select></div>
      <div style="grid-column:1/-1"><label class="f">Pelo plugin do Figma (funciona no Figma gratuito)</label>
        <div class="row" style="gap:10px;align-items:center"><button class="btn" id="f_cod" type="button">Gerar código</button><div class="grow" id="f_plug"><span class="small muted">Gere o código e digite no plugin <b>Mandar para a Esteira</b>, com a arte selecionada.</span></div></div></div>
      <div style="grid-column:1/-1"><label class="f">Ou o link do frame (só com Figma pago: no gratuito o Figma limita a poucas leituras por mês)</label><input id="f_url" placeholder="https://www.figma.com/design/…?node-id=…"></div>
      <div><label class="f">Versão</label><input id="f_var" value="padrao" list="f_vars"><datalist id="f_vars"><option>padrao</option><option>de-por</option><option>black friday</option><option>natal</option></datalist>
        <div class="small muted">"de-por" é a do preço antigo riscado: entra sozinha quando o post tem o Preço antigo.</div></div>
      <div><label class="f">Fonte que falta (.ttf, .otf), só se pedir</label><input type="file" id="f_fon" accept=".ttf,.otf,.woff,.woff2" multiple></div>
    </div>
    <div id="f_res" style="margin-top:12px"></div><div id="f_conf" style="margin-top:14px"></div>
    <div class="row" style="margin-top:12px"><span class="grow small muted" id="f_st"></span><button class="btn" id="f_ler">Ler / atualizar prévia</button><button class="btn primary" id="f_ok" disabled>Criar template</button></div>`);
  ligaModoTpl(el, fechar, lojaNome);
  const st = t => { $("#f_st", el).textContent = t; };
  let x = null, fontes = [];
  $("#f_fon", el).onchange = e => { fontes = [...e.target.files].map(f => ({ f, ...lerFonte(f.name) })); };
  let daPlugin = null, pararPlugin = null, escolhas = null, vez = 0;
  // refaz a prévia da arte que veio do plugin (a escolha de cada item continua a mesma)
  const refazer = async () => {
    const n = ++vez; $("#f_ok", el).disabled = true;
    try { const y = await figmaPreviaDe(daPlugin.itens ? figmaAplicar(daPlugin, escolhas) : daPlugin, $("#f_tipo", el).value, st); if (n !== vez) return; x = y; mostrar(); }
    catch (e) { if (n === vez) { erro(e); st(""); } }
  };
  const mandarFontes = async () => { if (fontes.length) { st("Enviando as fontes…"); await subirFontes(fontes); fontes = []; $("#f_fon", el).value = ""; } };
  $("#f_url", el).oninput = () => { vez++; x = null; daPlugin = null; $("#f_conf", el).innerHTML = ""; $("#f_ok", el).disabled = true; };
  $("#f_tipo", el).onchange = () => { if (daPlugin) return refazer(); x = null; $("#f_ok", el).disabled = true; };
  const mostrar = () => {
    const w = Math.min(330, x.r.largura / 3);
    $("#f_res", el).innerHTML = `<div class="row" style="align-items:flex-start;gap:14px;flex-wrap:wrap">
      <div><div class="small muted">Como a Esteira monta (carro de exemplo)</div><img id="f_pv" style="width:${w}px;border-radius:8px;border:1px solid var(--line)"></div>
      ${x.r.referencia ? `<div><div class="small muted">Como está no Figma</div><img src="data:image/png;base64,${x.r.referencia}" style="width:${w}px;border-radius:8px;border:1px solid var(--line)"></div>` : ""}
      <div class="grow" style="min-width:220px"><b>${esc(x.r.nome)}</b> <span class="small muted">${x.r.largura}×${x.r.altura}</span>${avisosFigma(x.r, el)}</div></div>`;
    $("#f_pv", el).src = x.cv.toDataURL("image/jpeg", 0.85);
    st("Confira a prévia. Dá para ajustar detalhes depois, na tela Ajustar.");
    $("#f_ok", el).disabled = false;
  };
  $("#f_cod", el).onclick = () => {
    if (pararPlugin) pararPlugin();
    pararPlugin = esperarPlugin(el, $("#f_plug", el), async dados => {
      try {
        await mandarFontes(); $("#f_url", el).value = ""; $("#f_conf", el).innerHTML = "";
        if (dados.itens) { st("A IA está lendo a arte…"); escolhas = await figmaClassificar(dados, $("#f_tipo", el).value); }
        daPlugin = dados; await refazer();
        if (dados.itens) figmaConfirmar($("#f_conf", el), dados, escolhas, refazer);
      } catch (e) { erro(e); st(""); }
    });
  };
  $("#f_ler", el).onclick = async () => {
    const url = $("#f_url", el).value.trim();
    if (daPlugin) { try { await mandarFontes(); await refazer(); } catch (e) { erro(e); st(""); } return; }
    if (!url) return toast("Gere o código para o plugin, ou cole o link do frame.");
    const b = $("#f_ler", el); b.disabled = true; $("#f_ok", el).disabled = true; $("#f_res", el).innerHTML = "";
    try {
      if (fontes.length) { st("Enviando as fontes…"); await subirFontes(fontes); fontes = []; $("#f_fon", el).value = ""; }
      x = await figmaPrevia(url, $("#f_tipo", el).value, st);
      // o link era de uma página/seção: mostra as artes de lá para escolher uma
      if (x.escolher) {
        const lista = x.escolher, pagina = x.nome; x = null;
        $("#f_res", el).innerHTML = `<div class="small" style="margin-bottom:6px">O link é de <b>${esc(pagina || "uma página")}</b>, que tem várias artes. Escolha qual vira o template:</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:260px;overflow:auto">${lista.map(a => `<button class="btn small ghost" data-fr="${esc(a.id)}" title="${esc(a.onde || "")}">${esc(a.nome)} <span class="muted">${a.largura}×${a.altura}</span></button>`).join("")}</div>`;
        $$("[data-fr]", el).forEach(bt => bt.onclick = () => {
          const u = $("#f_url", el).value.trim().replace(/([?&]node-id=)[^&#]*/, "$1" + encodeURIComponent(bt.dataset.fr.replace(/:/g, "-")));
          $("#f_url", el).value = u; $("#f_ler", el).click(); });
        st(""); return;
      }
      daPlugin = null; mostrar();
    } catch (e) { erro(e); st(""); } finally { b.disabled = false; }
  };
  $("#f_ok", el).onclick = async () => {
    if (!x) return;
    const tipo = $("#f_tipo", el).value, variacao = $("#f_var", el).value.trim().toLowerCase() || "padrao", cid = loja ? loja.client_id : $("#f_cli", el).value;
    if (!loja && !cid) return toast("Escolha o cliente.");
    if (["anuncio", "vendido", "imovel"].includes(tipo) && !x.r.foto && !confirm("Nenhuma foto foi escolhida. Criar assim mesmo (a foto ocupa a arte inteira)?")) return;
    const b = $("#f_ok", el); b.disabled = true;
    try {
      let nomeLoja = loja?.nome || S.lojas.find(l => l.client_id === cid)?.nome;
      if (!nomeLoja) { nomeLoja = ok(await sb.rpc("esteira_criar_loja", { cid })); }
      if (S.tpls.some(t => t.loja === nomeLoja && t.arte === ARTES[tipo].arte && (t.variacao || "padrao") === variacao)
        && !confirm(`${lojaLabel(nomeLoja)} já tem ${ARTES[tipo].nome} na versão "${variacao}". Substituir pela do Figma?`)) { b.disabled = false; return; }
      st("Gravando o template…");
      await figmaGravar(x, { nomeLoja, tipo, variacao, url: $("#f_url", el).value.trim() || x.r.url || "" });
      if (pararPlugin) pararPlugin(); toast("Template criado pelo Figma ✓", 5000); fechar(); viewLojas();
    } catch (e) { erro(e); b.disabled = false; st(""); }
  };
}
// "Atualizar do Figma": lê o mesmo frame de novo e troca arte, textos e foto (os ids das caixas ficam iguais)
function atualizarDoFigma(t, nome) {
  const f = t.render?.figma; if (!f) return;
  const { el, fechar } = abrirModal(`<h2 style="margin-right:44px">Atualizar do Figma</h2>
    <p class="sub" style="margin-top:-6px">${esc(nomeArte(t))} · lê de novo o frame <b>${esc(f.nome || "")}</b> e troca a arte, os textos e a área da foto pelo que está no Figma agora. Ajustes feitos na tela Ajustar são substituídos.</p>
    <label class="f">Pelo plugin do Figma (funciona no Figma gratuito)</label>
    <div class="row" style="gap:10px;align-items:center;margin-bottom:10px"><button class="btn" id="a_cod" type="button">Gerar código</button><div class="grow" id="a_plug"><span class="small muted">Selecione a arte no Figma e mande pelo plugin <b>Mandar para a Esteira</b>.</span></div></div>
    <label class="f">Ou o link do frame (só com Figma pago)</label><input id="a_url" value="${esc(f.url || "")}">
    <div id="a_res" style="margin-top:12px"></div><div id="a_conf" style="margin-top:14px"></div>
    <div class="row" style="margin-top:12px"><span class="grow small muted" id="a_st"></span><button class="btn" id="a_ler">Ler o Figma</button><button class="btn primary" id="a_ok" disabled>Atualizar</button></div>`);
  const st = s => { $("#a_st", el).textContent = s; };
  let x = null, pararPlugin = null;
  const mostrarA = () => {
    $("#a_res", el).innerHTML = `<img id="a_pv" style="width:${Math.min(330, x.r.largura / 3)}px;border-radius:8px;border:1px solid var(--line)">${avisosFigma(x.r, el)}`;
    $("#a_pv", el).src = x.cv.toDataURL("image/jpeg", 0.85); st("Confira a prévia."); $("#a_ok", el).disabled = false;
  };
  $("#a_cod", el).onclick = () => {
    if (pararPlugin) pararPlugin();
    pararPlugin = esperarPlugin(el, $("#a_plug", el), async dados => {
      try {
        if (dados.url) $("#a_url", el).value = dados.url;
        if (!dados.itens) { x = await figmaPreviaDe(dados, t.tipo, st); return mostrarA(); }
        st("Lendo a arte…"); const escolhas = await figmaClassificar(dados, t.tipo, t); let vez = 0;
        const refazer = async () => { const n = ++vez; $("#a_ok", el).disabled = true;
          try { const y = await figmaPreviaDe(figmaAplicar(dados, escolhas), t.tipo, st); if (n === vez) { x = y; mostrarA(); } } catch (e) { erro(e); st(""); } };
        await refazer(); figmaConfirmar($("#a_conf", el), dados, escolhas, refazer);
      } catch (e) { erro(e); st(""); }
    });
  };
  $("#a_ler", el).onclick = async () => {
    const b = $("#a_ler", el); b.disabled = true;
    try {
      $("#a_conf", el).innerHTML = ""; x = await figmaPrevia($("#a_url", el).value.trim(), t.tipo, st);
      if (x.escolher) { x = null; throw new Error("Esse link é de uma página com várias artes. Use o link do frame da arte."); }
      mostrarA();
    } catch (e) { erro(e); st(""); } finally { b.disabled = false; }
  };
  $("#a_ok", el).onclick = async () => {
    const b = $("#a_ok", el); b.disabled = true;
    try { st("Gravando…"); await figmaGravar(x, { nomeLoja: t.loja, tipo: t.tipo, variacao: t.variacao || "padrao", url: $("#a_url", el).value.trim(), id: t.id });
      toast("Template atualizado do Figma ✓", 4000); fechar(); editarLoja(nome); }
    catch (e) { erro(e); b.disabled = false; st(""); }
  };
}
// "Novo template": pelo link do Figma (rápido) ou manual (PNG + posicionar os textos)
const modoTpl = (atual) => `<div class="destinos" style="margin-top:-4px">
  <button type="button" class="dest ${atual === "figma" ? "on" : ""}" data-modo="figma" style="cursor:pointer">Pelo Figma <small>plugin ou link, monta sozinho</small></button>
  <button type="button" class="dest ${atual === "manual" ? "on" : ""}" data-modo="manual" style="cursor:pointer">Manual <small>PNG + posicionar textos</small></button></div>`;
const ligaModoTpl = (el, fechar, lojaNome) => $$("[data-modo]", el).forEach(b => b.onclick = () => {
  fechar(); (b.dataset.modo === "figma" ? novoTemplate : novoTemplateManual)(lojaNome); });
function novoTemplateManual(lojaNome) {
  const loja = lojaNome ? lojaObj(lojaNome) : null;
  const { el, fechar } = abrirModal(`<h2 style="margin-right:44px">Novo template</h2>${modoTpl("manual")}
    <p class="sub" style="margin-top:-6px">Suba a arte do Canva sem os textos e sem a foto (PNG com fundo transparente), o print da arte pronta e as fontes. Depois você posiciona os textos por cima do print.</p>
    <div class="grid2">
      <div><label class="f">Cliente</label>${loja ? `<input value="${esc(lojaLabel(loja.nome))}" disabled>` : `<select id="t_cli"><option value="">— escolha —</option>${clientesOrdenados().filter(c => c.status !== "encerrado").map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>`}</div>
      <div><label class="f">Arte</label><select id="t_tipo">${Object.entries(ARTES).map(([k, a]) => `<option value="${k}">${a.nome}</option>`).join("")}</select></div>
      <div><label class="f">PNG da arte sem textos e sem foto (fundo transparente)</label><input type="file" id="t_png" accept="image/png"></div>
      <div><label class="f">Print da arte pronta (referência, opcional)</label><input type="file" id="t_ref" accept="image/*"></div>
      <div><label class="f">Fonte dos textos (já cadastradas)</label><select id="t_fsel">${familiasFonte().map(f => `<option ${f === "Poppins" ? "selected" : ""}>${esc(f)}</option>`).join("")}</select></div>
      <div><label class="f">Fonte nova, só se não estiver na lista (.ttf, .otf)</label><input type="file" id="t_fon" accept=".ttf,.otf,.woff,.woff2" multiple></div>
      <div class="full" style="grid-column:1/-1"><label class="f">Prévia da fonte</label><div id="t_prev" style="font-size:30px;font-weight:700;line-height:1.3;padding:6px 10px;border:1px solid var(--line,#ddd);border-radius:var(--r-sm,10px)">TOYOTA COROLLA XEI 2.0 · 2021 | 45.000 km · R$ 119.900</div></div>
      <div><label class="f">Versão (só se a loja tiver mais de uma arte do mesmo tipo)</label><input id="t_var" value="padrao"></div>
    </div>
    <div id="t_fontes" style="margin-top:10px"></div>
    <div class="row" style="margin-top:14px"><span class="grow small muted" id="t_st"></span><button class="btn primary" id="t_ok">Criar e posicionar os textos</button></div>`);
  ligaModoTpl(el, fechar, lojaNome);
  let fontes = [];
  const prev = () => { $("#t_prev", el).style.fontFamily = `"${$("#t_fsel", el).value}", sans-serif`; };
  $("#t_fsel", el).onchange = prev; prev();
  fontsReady().then(prev).catch(() => {});
  $("#t_fon", el).onchange = e => {
    fontes = [...e.target.files].map(f => ({ f, ...lerFonte(f.name) }));
    $("#t_fontes", el).innerHTML = fontes.length ? `<label class="f">Confira o nome e o peso de cada fonte (igual ao Canva)</label>` + fontes.map((x, i) => `<div class="grid3" style="margin-bottom:6px">
      <input data-fi="${i}" data-k="familia" value="${esc(x.familia)}"><select data-fi="${i}" data-k="peso">${[100, 200, 300, 400, 500, 600, 700, 800, 900].map(p => `<option ${p === x.peso ? "selected" : ""}>${p}</option>`).join("")}</select>
      <label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-fi="${i}" data-k="italico" ${x.italico ? "checked" : ""} style="width:auto"> itálico · <span class="muted">${esc(x.f.name)}</span></label></div>`).join("") : "";
    $$("[data-fi]", el).forEach(inp => inp.onchange = inp.oninput = () => { const x = fontes[+inp.dataset.fi]; x[inp.dataset.k] = inp.type === "checkbox" ? inp.checked : inp.dataset.k === "peso" ? +inp.value : inp.value.trim(); });
    // a fonte nova já fica escolhida na lista
    if (fontes.length) { const s = $("#t_fsel", el), f = fontes[0].familia; if (![...s.options].some(o => o.value === f)) s.add(new Option(f, f)); s.value = f; prev(); }
  };
  $("#t_ok", el).onclick = async () => {
    const tipo = $("#t_tipo", el).value, png = $("#t_png", el).files[0], ref = $("#t_ref", el).files[0], variacao = $("#t_var", el).value.trim() || "padrao";
    const cid = loja ? loja.client_id : $("#t_cli", el).value;
    if (!loja && !cid) return toast("Escolha o cliente.");
    if (!png) return toast("Suba o PNG da arte.");
    const b = $("#t_ok", el), st = t => { $("#t_st", el).textContent = t; }; b.disabled = true;
    try {
      // loja da esteira ligada ao cliente (cria se ainda não existe)
      let nomeLoja = loja?.nome || S.lojas.find(l => l.client_id === cid)?.nome;
      if (!nomeLoja) {
        nomeLoja = ok(await sb.rpc("esteira_criar_loja", { cid }));
      }
      const pasta = `camadas/${safeKey(nomeLoja)}`, sufixo = `${safeKey(ARTES[tipo].arte + " " + variacao).replace(/\s+/g, "_")}-${Date.now().toString(36)}`;
      st("Enviando o PNG…");
      const camada_path = `${pasta}/${sufixo}.png`;
      ok(await sb.storage.from("esteira").upload(camada_path, png, { upsert: true, contentType: "image/png" }));
      const im = await R.loadImage(URL.createObjectURL(png)), largura = im.naturalWidth, altura = im.naturalHeight;
      let ref_path = null;
      if (ref) { st("Enviando o print…"); ref_path = `refs/${safeKey(nomeLoja)}/${sufixo}.${(ref.name.split(".").pop() || "png").toLowerCase()}`; ok(await sb.storage.from("esteira").upload(ref_path, ref, { upsert: true, contentType: ref.type || "image/png" })); }
      if (fontes.length) {
        st("Enviando as fontes…");
        await subirFontes(fontes);
      }
      st("Gravando o template…");
      const temFoto = ["anuncio", "vendido", "imovel", "site"].includes(tipo);
      const row = { loja: nomeLoja, arte: ARTES[tipo].arte, variacao, tipo, largura, altura, camada_path, foto: temFoto ? { top: 0, left: 0, width: largura, height: altura } : null,
        render: ref_path ? { ref_path } : {}, caixas: caixasIniciais(tipo, largura, $("#t_fsel", el).value || fontes[0]?.familia || "Poppins"), liberado: true, bloqueio: null, ajustado: true, updated_at: new Date().toISOString() };
      const t = ok(await sb.from("esteira_templates").upsert(row, { onConflict: "loja,arte,variacao" }).select().single());
      await loadBase(); blobCache.delete(camada_path); imgCache.delete(camada_path);
      toast("Template criado. Agora posicione os textos e a área da foto.", 5000); fechar();
      location.hash = (tipo === "cta" ? "lojas" : "ajustar/" + t.id);
      if (tipo === "cta") viewLojas();
    } catch (e) { erro(e); b.disabled = false; st(""); }
  };
}
// ---- trocar só o PNG de uma arte que já existe (textos, fontes e ajustes continuam) ----
// Se a área da foto do PNG não for transparente (ex.: quadro branco de cantos arredondados), acha esse quadro
// e coloca a foto por cima dele, recortada no mesmo formato. Assim não precisa baixar o PNG de novo.
async function analisarCamada(file, tpl) {
  const im = await R.loadImage(URL.createObjectURL(file));
  const W = im.naturalWidth, H = im.naturalHeight;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d", { willReadFrequently: true }); ctx.drawImage(im, 0, 0);
  const px = ctx.getImageData(0, 0, W, H).data;
  const at = (x, y) => { const i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
  if (!tpl.foto) return { W, H, transparente: true, semFoto: true };   // arte sem foto (comunicado, CTA)
  const f = tpl.foto;
  const sx = W / tpl.largura, sy = H / tpl.altura;
  const cx = Math.min(W - 1, Math.round((f.left + f.width / 2) * sx)), cy = Math.min(H - 1, Math.round((f.top + f.height / 2) * sy));
  const c0 = at(cx, cy);
  if (c0[3] < 20) return { W, H, transparente: true };
  const igual = (x, y) => { const p = at(x, y); return p[3] > 200 && Math.abs(p[0] - c0[0]) + Math.abs(p[1] - c0[1]) + Math.abs(p[2] - c0[2]) < 40; };
  let l = cx, r = cx, t = cy, b = cy;
  while (l > 0 && igual(l - 1, cy)) l--;
  while (r < W - 1 && igual(r + 1, cy)) r++;
  while (t > 0 && igual(cx, t - 1)) t--;
  while (b < H - 1 && igual(cx, b + 1)) b++;
  const w = r - l + 1, h = b - t + 1;
  if (w < W * 0.2 || h < H * 0.15) return { W, H, transparente: false, quadro: null };
  // cantos arredondados: anda na diagonal a partir do canto até entrar no quadro
  let d = 0; while (d < Math.min(w, h) / 2 && !igual(l + d, t + d)) d++;
  const raio = d > 1 ? Math.round(d / (1 - Math.SQRT1_2)) : 0;
  return { W, H, transparente: false, quadro: { left: l, top: t, width: w, height: h, raio } };
}
function trocarPng(t, nome) {
  if (!t) return;
  const fams = familiasFonte(), atuais = [...new Set((t.caixas || []).map(c => c.fonte).filter(Boolean))];
  const { el, fechar } = abrirModal(`<h2 style="margin-right:44px">Trocar o PNG · ${esc(nomeArte(t))}</h2>
    <p class="sub" style="margin-top:-6px">Os textos, as posições e as fontes continuam. Só a arte de fundo muda.</p>
    <div class="grid2">
      <div><label class="f">PNG novo (sem os textos e sem a foto)</label><input type="file" id="p_png" accept="image/png"></div>
      <div><label class="f">Fonte dos textos${atuais.length ? ` (hoje: ${esc(atuais.join(", "))})` : ""}</label><select id="p_fon"><option value="">Manter como está</option>${fams.map(f => `<option>${esc(f)}</option>`).join("")}</select></div>
    </div>
    <div id="p_info" class="small" style="margin-top:10px"></div>
    <div class="row" style="margin-top:14px"><span class="grow small muted" id="p_st"></span><button class="btn ghost" id="p_no">Cancelar</button><button class="btn primary" id="p_ok" disabled>Trocar</button></div>`);
  let an = null, file = null;
  $("#p_no", el).onclick = fechar;
  $("#p_png", el).onchange = async e => {
    file = e.target.files[0]; an = null; $("#p_ok", el).disabled = true; $("#p_info", el).innerHTML = ""; if (!file) return;
    try {
      an = await analisarCamada(file, t);
      const msgs = [];
      if (an.W !== t.largura || an.H !== t.altura) msgs.push(`O tamanho mudou de ${t.largura}×${t.altura} para ${an.W}×${an.H}. Os textos e a foto vão na mesma proporção.`);
      if (an.semFoto) msgs.push("✓ Esta arte não tem foto.");
      else if (an.transparente) msgs.push("✓ A área da foto está transparente: a foto entra por baixo da arte.");
      else if (an.quadro) msgs.push(`✓ A área da foto não está transparente, mas achei o quadro onde ela entra (${an.quadro.width}×${an.quadro.height}${an.quadro.raio ? `, cantos arredondados` : ""}). A foto vai por cima dele, recortada no mesmo formato.`);
      else msgs.push("⚠ A área da foto não está transparente e não achei o quadro da foto. A foto ficaria escondida atrás da arte. Baixe do Canva com fundo transparente.");
      $("#p_info", el).innerHTML = msgs.map(m => `<p style="margin:4px 0">${esc(m)}</p>`).join("");
      $("#p_ok", el).disabled = !an.transparente && !an.quadro;
    } catch (err) { erro(err); }
  };
  $("#p_ok", el).onclick = async () => {
    if (!file || !an) return;
    const b = $("#p_ok", el), st = s => { $("#p_st", el).textContent = s; }; b.disabled = true;
    try {
      const sx = an.W / t.largura, sy = an.H / t.altura;
      const escala = o => o && { ...o, top: o.top * sy, left: o.left * sx, width: o.width * sx, height: o.height * sy };
      let foto = escala(t.foto);
      const render = { ...(t.render || {}) };
      if (render.clip) render.clip = { ...escala(render.clip), raio: render.clip.raio };
      if (an.transparente) { if (render.auto_quadro) { delete render.clip; delete render.por_cima; delete render.auto_quadro; } }
      else { render.clip = { ...an.quadro }; render.por_cima = true; render.auto_quadro = true; foto = { top: an.quadro.top, left: an.quadro.left, width: an.quadro.width, height: an.quadro.height }; }
      render.png_site = true;   // reimportar o pacote do computador não desfaz esta troca
      const fonte = $("#p_fon", el).value;
      const caixas = (t.caixas || []).map(c => ({ ...c, top: c.top * sy, left: c.left * sx, largura: c.largura * sx, tamanho: Math.round(c.tamanho * Math.min(sx, sy)),
        ...(fonte ? { fonte, ...(c.trechos ? { trechos: c.trechos.map(r => ({ ...r, fonte })) } : {}) } : {}) }));
      st("Enviando o PNG…");
      const camada_path = `camadas/${safeKey(nome)}/${safeKey(t.arte + " " + (t.variacao || "padrao")).replace(/\s+/g, "_")}-${Date.now().toString(36)}.png`;
      ok(await sb.storage.from("esteira").upload(camada_path, file, { upsert: true, contentType: "image/png" }));
      st("Gravando…");
      const upd = { camada_path, largura: an.W, altura: an.H, foto, render, caixas, liberado: true, bloqueio: null, updated_at: new Date().toISOString() };
      ok(await sb.from("esteira_templates").update(upd).eq("id", t.id));
      Object.assign(t, upd); blobCache.delete(camada_path); imgCache.delete(camada_path);
      toast("PNG trocado ✓ Confira em Ajustar textos.", 5000); fechar(); editarLoja(nome);
    } catch (err) { erro(err); b.disabled = false; st(""); }
  };
}
async function importar(files) {
  if (!files || !files.length) return toast("Escolha a pasta esteira-2l.");
  const map = new Map();
  for (const f of files) map.set(f.webkitRelativePath.split("/").slice(1).join("/"), f);
  const tj = map.get("build/templates.json"), fj = map.get("build/fontes.json");
  if (!tj || !fj) return toast("Essa pasta não tem build/templates.json. Escolha a pasta esteira-2l.");
  const T = JSON.parse(await tj.text()), F = JSON.parse(await fj.text());
  const ups = new Map(), faltam = [];
  for (const a of F.arquivos) { const k = safeKey(a.arquivo); ups.set(k, a.arquivo); a.arquivo = k; }
  for (const c of T.clientes) for (const t of c.artes) { const k = safeKey(t.camada); ups.set(k, t.camada); t.camada_key = k; }
  $("#impbox").classList.remove("hidden");
  let n = 0;
  for (const [key, src] of ups) {
    const f = map.get(src); n++;
    $("#imptxt").textContent = `Enviando ${n}/${ups.size}: ${src}`; $("#impbar").style.width = (100 * n / ups.size) + "%";
    if (!f) { faltam.push(src); continue; }
    const type = /\.png$/i.test(src) ? "image/png" : /\.otf$/i.test(src) ? "font/otf" : "font/ttf";
    const { error } = await sb.storage.from("esteira").upload(key, f, { upsert: true, contentType: type });
    if (error) throw new Error(src + ": " + error.message);
  }
  $("#imptxt").textContent = "Gravando templates…";
  ok(await sb.from("esteira_lojas").upsert(T.clientes.map(c => ({ nome: c.nome })), { onConflict: "nome", ignoreDuplicates: true }));
  const exist = ok(await sb.from("esteira_templates").select("loja,arte,variacao,ajustado,render"));
  const trocados = new Set(exist.filter(e => e.render?.png_site).map(e => `${e.loja}|${e.arte}|${e.variacao}`));
  const ajust = new Set(exist.filter(e => e.ajustado).map(e => `${e.loja}|${e.arte}|${e.variacao}`));
  const rows = [];
  for (const c of T.clientes) for (const t of c.artes) {
    const row = { loja: c.nome, arte: t.arte, variacao: t.variacao || "padrao", tipo: t.tipo, largura: t.largura, altura: t.altura, camada_path: t.camada_key,
      foto: t.foto, render: t.render || {}, liberado: t.liberado && !faltam.includes(t.camada), bloqueio: faltam.includes(t.camada) ? "PNG não encontrado na importação" : t.bloqueio || null,
      updated_at: new Date().toISOString() };
    if (!ajust.has(`${c.nome}|${t.arte}|${row.variacao}`)) row.caixas = t.caixas;
    if (trocados.has(`${c.nome}|${t.arte}|${row.variacao}`)) continue;   // PNG trocado pelo site: fica como está
    rows.push(row);
  }
  // linhas com e sem "caixas" separadas (upsert exige as mesmas colunas)
  const com = rows.filter(r => r.caixas), sem = rows.filter(r => !r.caixas);
  if (com.length) ok(await sb.from("esteira_templates").upsert(com, { onConflict: "loja,arte,variacao" }));
  if (sem.length) ok(await sb.from("esteira_templates").upsert(sem, { onConflict: "loja,arte,variacao" }));
  ok(await sb.from("esteira_config").update({ data: { ...S.cfg, fontes: F, importado_em: new Date().toISOString() } }).eq("id", 1));
  await loadBase(); S.fontsReady = false; blobCache.clear(); imgCache.clear();
  toast(`Importado: ${rows.length} templates${faltam.length ? `, ${faltam.length} arquivo(s) faltando` : ""}.`, 6000);
  viewLojas();
}

// ---------------- AJUSTAR TEXTOS DO TEMPLATE (com o print da arte pronta por cima) ----------------
async function viewAjustar(id) {
  const t0 = S.tpls.find(t => t.id === id); if (!t0) return viewLojas();
  const tpl = JSON.parse(JSON.stringify(t0)); tpl.caixas = tpl.caixas || [];
  await fontsReady();
  const exemplo = { marca: "VOLKSWAGEN", modelo: "SAVEIRO", versao: "ROBUST 1.6", ano: "2022/2023", km: "42000", valor: "66900", cambio: "Manual", motor: "1.6", combustivel: "Flex", detalhes: "Completo",
    comunicado: "Informamos aos nossos clientes que, nesta sexta-feira (20/11), nossa loja estará fechada. Retornamos no sábado.",
    tipo_imovel: "CASA", negocio: "Venda", bairro: "Gleba Palhano", cidade: "Londrina/PR", area: "190", quartos: "3", suites: "1", banheiros: "2", vagas: "2", destaque: "Pronto para morar", condominio: "Royal Park" };
  const textos = {};
  for (const cx of tpl.caixas) if (cx.exemplo && !cx.trechos) textos[cx.id] = String(cx.exemplo).replace(/\\n/g, "\n");
  let ref = null, sel = 0, opac = 0.5;
  $("#main").innerHTML = `<a href="#lojas" class="muted small">← Lojas</a><h1>Ajustar textos: ${esc(lojaLabel(tpl.loja))} · ${esc(nomeArte(tpl))}</h1>
    <p class="sub">Coloque o print da arte pronta por cima e arraste cada texto até ficar no lugar. Clique num texto da arte para escolher qual mexer. ${S.editaTpl ? "" : "(só administrador salva)"}</p>
    <div class="editor"><div class="stage"><canvas id="cv"></canvas>
      <div class="row small" style="margin-top:8px"><label class="btn small ghost">${tpl.render?.ref_path ? "Trocar print" : "Print da arte por cima"}<input type="file" id="ref" accept="image/*" hidden></label>
      <span class="muted">Transparência do print</span><input type="range" id="op" min="0" max="1" step="0.05" value="0.5" class="grow"></div></div>
      <div>
        <div class="card" style="margin-bottom:12px"><div class="row" style="margin-bottom:8px"><label class="f grow" style="margin:0">Texto da arte</label>
          ${S.editaTpl ? `<button class="btn small ghost" id="ia" title="A IA olha o print da arte pronta e cria os textos com posição, tamanho, cor e fundo">✨ Ler o print</button><button class="btn small ghost" id="add">+ Texto</button><button class="btn small ghost" id="junta" title="Junta este texto com o próximo da lista num texto só, cada parte com a sua cor (ex.: marca branca + modelo verde). Assim o modelo vem sempre logo depois da marca.">Juntar com o próximo</button><button class="btn small ghost" id="del">Tirar</button>` : ""}</div>
          <select id="cxs"></select>
          <div id="props" style="margin-top:10px"></div>
          <p class="small muted">Setas do teclado também movem o texto (Shift = 10px).</p></div>
        ${tpl.foto ? `<div class="card" style="margin-bottom:12px"><label class="f">Área da foto do carro (onde a foto aparece)</label><div class="grid2" id="fotoA"></div></div>` : ""}
        ${S.editaTpl ? `<div class="row"><button class="btn primary" id="salvar">Salvar ajustes</button><button class="btn ghost" id="desf">Desfazer tudo</button></div>` : ""}</div></div>`;
  const cv = $("#cv");
  const camada = await storageImg(tpl.camada_path);
  if (tpl.render?.ref_path) try { ref = await storageImg(tpl.render.ref_path); } catch (e) {}
  const NUM = [["top", "Topo"], ["left", "Esquerda"], ["largura", "Largura"], ["tamanho", "Tamanho"], ["espacamento", "Espaçamento"], ["entrelinha", "Entrelinha"], ["inclinacao", "Inclinação (graus)"]];
  const caixaAt = () => tpl.caixas[sel];
  async function draw() {
    await R.ensureFonts(tpl);
    const tx = { ...R.textosPadrao(tpl, exemplo), ...textos };
    // área da foto em cinza para enxergar onde ela entra
    R.renderArte({ tpl, camada, foto: null, textos: tx, canvas: cv });
    const ctx = cv.getContext("2d");
    if (tpl.foto) { ctx.save(); ctx.globalCompositeOperation = "destination-over"; ctx.fillStyle = "#9a9a94"; ctx.fillRect(tpl.foto.left, tpl.foto.top, tpl.foto.width, tpl.foto.height); ctx.restore(); }
    if (ref) { ctx.globalAlpha = opac; ctx.drawImage(ref, 0, 0, cv.width, cv.height); ctx.globalAlpha = 1; }
    const c = caixaAt(); if (!c) return;
    ctx.strokeStyle = "#ff00aa"; ctx.lineWidth = 3; ctx.setLineDash([10, 6]);
    const linha = c.tamanho * (c.entrelinha || 1.2), n = c.linhas_max || 1;
    const altBox = R.ehComunicado(c) && c.preencher !== false ? R.areaComunicado(ctx, c) : linha * n;
    const topo = R.ehComunicado(c) ? c.top : c.ancora === "base" ? c.top - (n - 1) * linha : c.ancora === "meio" ? c.top - (n - 1) * linha / 2 : c.top;
    ctx.save();
    if (+c.inclinacao) {   // o tracejado gira junto com o texto
      const px = c.left + c.largura / 2, py = topo + altBox / 2;
      ctx.translate(px, py); ctx.rotate(-c.inclinacao * Math.PI / 180); ctx.translate(-px, -py);
    }
    ctx.strokeRect(c.left, topo, c.largura, altBox); ctx.restore(); ctx.setLineDash([]);
  }
  function lista() {
    $("#cxs").innerHTML = tpl.caixas.length ? tpl.caixas.map((c, i) => `<option value="${i}" ${i === sel ? "selected" : ""}>${esc(c.campo || "Texto " + (i + 1))}</option>`).join("") : `<option>Nenhum texto. Clique em + Texto.</option>`;
  }
  function props() {
    const c = caixaAt();
    if (!c) { $("#props").innerHTML = ""; return; }
    const fams = familiasFonte(); if (!fams.includes(c.fonte)) fams.unshift(c.fonte);
    $("#props").innerHTML = `
      <div style="margin-bottom:8px"><label class="f">O que vai escrito (use os campos: {marca} {modelo} {versao} {ano} {km} {valor} {valor_cent} {motor} {cambio} {detalhes} {comunicado})</label>
        ${c.trechos ? `<div class="small muted" style="margin-bottom:4px">Texto em partes: cada parte tem a sua cor e vem sempre logo depois da anterior. Deixe um espaço no fim da parte quando a próxima for outra palavra.</div>
          ${c.trechos.map((r, i) => `<div class="row" style="gap:6px;margin-bottom:4px"><input data-t="modelo" data-i="${i}" value="${esc(r.modelo || "")}" class="grow" title="O que vai escrito nesta parte">
            <input type="color" data-t="cor" data-i="${i}" value="${esc(/^#[0-9a-f]{6}$/i.test(r.cor || "") ? r.cor : "#000000")}" style="height:38px;width:46px;padding:2px" title="Cor desta parte">
            <select data-t="peso" data-i="${i}" style="width:auto" title="Peso desta parte">${[300, 400, 500, 600, 700, 800, 900].map(p => `<option ${p === +r.peso ? "selected" : ""}>${p}</option>`).join("")}</select>
            ${S.editaTpl ? `<button class="btn small ghost" data-t="tira" data-i="${i}" title="Tirar esta parte">✕</button>` : ""}</div>`).join("")}
          ${S.editaTpl ? `<button class="btn small ghost" data-t="add">+ Parte</button>` : ""}`
        : `<input data-s="modelo" value="${esc(c.modelo || "")}">`}</div>
      <div class="grid3" style="margin-bottom:8px">
        <div><label class="f">Fonte</label><select data-s="fonte">${fams.map(f => `<option ${f === c.fonte ? "selected" : ""}>${esc(f)}</option>`).join("")}</select></div>
        ${c.trechos ? "" : `<div><label class="f">Peso</label><select data-s="peso">${[100, 200, 300, 400, 500, 600, 700, 800, 900].map(p => `<option ${p === +c.peso ? "selected" : ""}>${p}</option>`).join("")}</select></div>
        <div><label class="f">Cor</label><input type="color" data-s="cor" value="${esc(/^#[0-9a-f]{6}$/i.test(c.cor || "") ? c.cor : "#000000")}" style="height:38px;padding:2px"></div>`}
        <div><label class="f">Alinhamento</label><select data-s="alinhamento">${[["start", "Esquerda"], ["center", "Centro"], ["end", "Direita"]].map(([k, l]) => `<option value="${k}" ${(c.alinhamento || "start") === k || (k === "end" && c.alinhamento === "right") ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div><label class="f">Maiúsculas</label><select data-s="maiusculas"><option value="1" ${c.maiusculas ? "selected" : ""}>Sim</option><option value="0" ${!c.maiusculas ? "selected" : ""}>Não</option></select></div>
        <div><label class="f">Itálico</label><select data-s="italico"><option value="0" ${!c.italico ? "selected" : ""}>Não</option><option value="1" ${c.italico ? "selected" : ""}>Sim</option></select></div>
      </div>
      <div class="grid3">${NUM.map(([k, l]) => `<div><label class="f">${l}</label><input type="number" step="${k === "entrelinha" || k === "espacamento" ? 0.01 : 1}" data-p="${k}" value="${Math.round((c[k] ?? 0) * 100) / 100}"></div>`).join("")}
        ${R.ehComunicado(c) ? `<div><label class="f" title="O texto do comunicado cresce ou diminui para preencher esta altura e fica centralizado nela (o tracejado rosa mostra a área)">Altura da área</label><input type="number" step="1" data-p="altura_max" value="${Math.round(c.altura_max || R.areaComunicado(cv.getContext("2d"), c))}"></div>` : ""}</div>
      ${R.ehComunicado(c) ? "" : `<div class="grid3" style="margin-top:8px">
        <div><label class="f" title="O que fazer quando o texto (ex.: nome do carro) for maior que a largura">Se não couber</label><select data-r="linhas_max">${[[1, "Diminuir a letra (1 linha)"], [2, "Quebrar em 2 linhas"], [3, "Quebrar em até 3 linhas"]].map(([k, l]) => `<option value="${k}" ${(c.linhas_max || 1) === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div><label class="f" title="Para onde a caixa cresce quando o texto vai para 2 linhas (o tracejado rosa mostra o espaço)">Ao quebrar, cresce</label><select data-r="ancora">${[["topo", "Para baixo"], ["base", "Para cima"], ["meio", "Para os dois lados"]].map(([k, l]) => `<option value="${k}" ${(c.ancora || "topo") === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div></div></div>`}
      <div class="grid3" style="margin-top:8px">
        <div><label class="f" title="Efeito 'Fundo' do Canva: faixa sólida atrás do texto">Fundo do texto</label><select data-r="fundo"><option value="0">Sem fundo</option><option value="1" ${c.fundo ? "selected" : ""}>Com fundo sólido</option></select></div>
        ${c.fundo ? `<div><label class="f">Cor do fundo</label><input type="color" data-r="fundo_cor" value="${esc(/^#[0-9a-f]{6}$/i.test(c.fundo.cor || "") ? c.fundo.cor : "#000000")}" style="height:38px;padding:2px"></div>
        <div><label class="f" title="Quanto o fundo passa do texto (0 a 1)">Folga</label><input type="number" step="0.05" min="0" max="1.5" data-r="fundo_folga" value="${c.fundo.folga ?? 0.3}"></div>
        <div><label class="f" title="0 = cantos retos, 1 = bem redondo">Arredondar</label><input type="number" step="0.1" min="0" max="1" data-r="fundo_raio" value="${c.fundo.raio ?? 0.2}"></div>
        <div><label class="f" title="1 = sólido">Opacidade</label><input type="number" step="0.1" min="0" max="1" data-r="fundo_op" value="${c.fundo.opacidade ?? 1}"></div>` : ""}
      </div>
      <div class="grid3" style="margin-top:8px">
        <div><label class="f" title="Brilho (glow) em volta das letras, como o efeito Neon/Brilho do Canva">Brilho do texto</label><select data-r="brilho"><option value="0">Sem brilho</option><option value="1" ${c.brilho ? "selected" : ""}>Com brilho</option></select></div>
        ${c.brilho ? `<div><label class="f" title="0.1 = brilho leve, 0.3 = médio, 0.6 ou mais = forte">Força</label><input type="number" step="0.05" min="0.05" max="1.5" data-r="brilho_forca" value="${c.brilho.forca ?? 0.3}"></div>
        <div><label class="f" title="Mesma cor do texto (cada parte brilha na sua cor) ou uma cor só">Cor do brilho</label><div class="row" style="gap:6px"><select data-r="brilho_modo" style="width:auto"><option value="texto">Do texto</option><option value="outra" ${c.brilho.cor ? "selected" : ""}>Outra</option></select>
          ${c.brilho.cor ? `<input type="color" data-r="brilho_cor" value="${esc(/^#[0-9a-f]{6}$/i.test(c.brilho.cor) ? c.brilho.cor : "#ffffff")}" style="height:38px;width:46px;padding:2px">` : ""}</div></div>` : ""}
      </div>
      <div style="margin-top:8px"><label class="f">Texto de teste (só para ver aqui, ex.: um nome bem grande)</label><input id="txt"></div>`;
    $$("#props [data-r]").forEach(el => el.oninput = el.onchange = () => {
      const k = el.dataset.r, v = el.value;
      if (k === "linhas_max") { if (+v > 1) c.linhas_max = +v; else delete c.linhas_max; }
      else if (k === "ancora") { if (v === "topo") delete c.ancora; else c.ancora = v; }
      else if (k === "fundo") { if (v === "1") c.fundo = c.fundo || { cor: "#000000", folga: 0.3, raio: 0.2 }; else delete c.fundo; props(); }
      else if (k === "brilho") { if (v === "1") c.brilho = c.brilho || { forca: 0.3 }; else delete c.brilho; props(); }
      else if (k === "brilho_forca") c.brilho.forca = Math.max(0, parseFloat(v) || 0);
      else if (k === "brilho_modo") { if (v === "outra") c.brilho.cor = c.brilho.cor || "#ffffff"; else delete c.brilho.cor; props(); }
      else if (k === "brilho_cor") c.brilho.cor = v;
      else if (c.fundo) { const m = { fundo_cor: "cor", fundo_folga: "folga", fundo_raio: "raio", fundo_op: "opacidade" }[k]; c.fundo[m] = k === "fundo_cor" ? v : parseFloat(v) || 0; }
      draw();
    });
    $$("#props [data-p]").forEach(el => el.oninput = () => { c[el.dataset.p] = parseFloat(el.value) || 0; if (el.dataset.p === "tamanho" && c.trechos) c.trechos.forEach(r => r.tamanho = c.tamanho); draw(); });
    $$("#props [data-s]").forEach(el => el.oninput = el.onchange = () => {
      const k = el.dataset.s, v = el.value;
      if (k === "modelo") { c.modelo = v; delete textos[c.id]; }
      else if (k === "maiusculas" || k === "italico") c[k] = v === "1";
      else if (k === "peso") c.peso = +v;
      else c[k] = v;
      if (c.trechos && ["fonte", "italico"].includes(k)) c.trechos.forEach(r => r[k] = c[k]);
      draw();
    });
    // partes do texto (cada uma com sua cor e peso)
    $$("#props [data-t]").forEach(el => {
      const k = el.dataset.t, i = +el.dataset.i, r = c.trechos?.[i];
      if (k === "add") el.onclick = () => {
        const ult = c.trechos[c.trechos.length - 1];
        if (ult && !/\s$/.test(ult.modelo || "")) ult.modelo = (ult.modelo || "") + " ";
        c.trechos.push({ ...ult, nome: "parte", modelo: "" }); delete textos[c.id]; props(); draw();
      };
      else if (k === "tira") el.onclick = () => {
        c.trechos.splice(i, 1); delete textos[c.id];
        if (c.trechos.length === 1) {   // sobrou uma parte só: volta a ser texto simples
          const u = c.trechos[0]; c.modelo = (u.modelo || "").trim(); c.cor = u.cor; c.peso = u.peso; delete c.trechos;
        }
        props(); draw();
      };
      else el.oninput = el.onchange = () => {
        if (k === "modelo") { r.modelo = el.value; r.nome = nomeParte(el.value); delete textos[c.id]; }
        else if (k === "peso") r.peso = +el.value;
        else r.cor = el.value;
        draw();
      };
    });
    const v = { ...R.textosPadrao(tpl, exemplo), ...textos }[c.id];
    $("#txt").value = Array.isArray(v) ? v.join("|") : v || "";
    $("#txt").oninput = e => { textos[c.id] = c.trechos ? e.target.value.split("|") : e.target.value; draw(); };
  }
  function fotoProps() {
    if (!tpl.foto) return;
    $("#fotoA").innerHTML = [["top", "Topo"], ["left", "Esquerda"], ["width", "Largura"], ["height", "Altura"]].map(([k, l]) => `<div><label class="f">${l}</label><input type="number" data-fa="${k}" value="${Math.round(tpl.foto[k])}"></div>`).join("");
    $$("#fotoA [data-fa]").forEach(el => el.oninput = () => { tpl.foto[el.dataset.fa] = parseFloat(el.value) || 0; draw(); });
  }
  const tudo = () => { lista(); props(); draw(); };
  $("#cxs").onchange = e => { sel = +e.target.value; props(); draw(); };
  $("#op").oninput = e => { opac = +e.target.value; draw(); };
  $("#ref").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    ref = await R.loadImage(URL.createObjectURL(f)); draw();
    if (S.editaTpl) try {   // guarda o print junto do template para a próxima vez
      const p = `refs/${safeKey(tpl.loja)}/${safeKey(tpl.arte + " " + tpl.variacao).replace(/\s+/g, "_")}-${Date.now().toString(36)}.${(f.name.split(".").pop() || "png").toLowerCase()}`;
      ok(await sb.storage.from("esteira").upload(p, f, { upsert: true, contentType: f.type || "image/png" })); tpl.render = { ...(tpl.render || {}), ref_path: p };
    } catch (err) { console.warn(err); }
  };
  if (S.editaTpl) {
    $("#add").onclick = () => {
      const op = abrirModal(`<h2>Novo texto</h2><p class="sub">Escolha o que vai escrito. Depois é só arrastar para o lugar.</p>
        <div class="grid2">${CAMPOS_PRONTOS.map(([n, md], i) => `<button class="btn ghost" data-nc="${i}" style="justify-content:flex-start">${esc(n)} <span class="small muted">${esc(md)}</span></button>`).join("")}</div>`);
      $$("[data-nc]", op.el).forEach(b => b.onclick = () => {
        const [n, md] = CAMPOS_PRONTOS[+b.dataset.nc], base = caixaAt();
        tpl.caixas.push(caixaPadrao(tpl.caixas.length, tpl.largura, base?.fonte || familiasFonte()[0], n, md, base ? { cor: base.cor, fonte: base.fonte, top: Math.min(tpl.altura - 80, base.top + 90) } : {}));
        sel = tpl.caixas.length - 1; op.fechar(); tudo();
      });
    };
    $("#ia").onclick = async () => {
      if (!ref) return toast("Primeiro suba o print da arte pronta (botão embaixo da arte).", 5000);
      if (tpl.caixas.length && !confirm("Trocar os textos atuais pelos que a IA ler no print? (Só vale depois de Salvar ajustes.)")) return;
      const b = $("#ia"); b.disabled = true; b.textContent = "Lendo o print…";
      try {
        const k = Math.min(1, 1400 / Math.max(ref.width, ref.height)), w = Math.round(ref.width * k), h = Math.round(ref.height * k);
        const c2 = document.createElement("canvas"); c2.width = w; c2.height = h; c2.getContext("2d").drawImage(ref, 0, 0, w, h);
        const imagem = c2.toDataURL("image/jpeg", 0.9).split(",")[1];
        const out = await fn("esteira-ia", { acao: "ler_arte", imagem, largura: w, altura: h, tipo: tpl.tipo, campos: CAMPOS_PRONTOS.map(([n, m]) => ({ nome: n, modelo: m })) });
        const sx = tpl.largura / w, sy = tpl.altura / h, fonte = caixaAt()?.fonte || familiasFonte()[0] || "Poppins";
        const novas = (out.textos || []).map((t, i) => {
          const tam = Math.max(10, (t.altura_maiusculas || 30) * sy / 0.7);
          const cx = caixaPadrao(i, tpl.largura, fonte, t.campo || "Texto", t.modelo || t.texto_visto || "TEXTO", {
            left: Math.round(t.esquerda * sx), largura: Math.round(t.largura * sx), top: Math.round(t.topo_maiusculas * sy - tam * 0.25), tamanho: Math.round(tam),
            cor: /^#[0-9a-f]{6}$/i.test(t.cor) ? t.cor : "#ffffff", alinhamento: ["start", "center", "end"].includes(t.alinhamento) ? t.alinhamento : "center",
            maiusculas: !!t.maiusculas, peso: [300, 400, 500, 600, 700, 800, 900].includes(+t.peso) ? +t.peso : 700, italico: !!t.italico });
          // mesma linha com cores diferentes (ex.: marca branca + modelo verde): um texto só, com partes
          const partes = (t.partes || []).filter(p => p && (p.modelo || p.texto_visto));
          if (partes.length > 1) {
            cx.trechos = partes.map((p, j) => {
              let md = p.modelo || p.texto_visto || "";
              if (j < partes.length - 1 && !/\s$/.test(md)) md += " ";
              return { nome: nomeParte(md), modelo: md, cor: /^#[0-9a-f]{6}$/i.test(p.cor) ? p.cor : cx.cor,
                peso: [300, 400, 500, 600, 700, 800, 900].includes(+p.peso) ? +p.peso : cx.peso, fonte: cx.fonte, italico: cx.italico, tamanho: cx.tamanho };
            });
            delete cx.modelo;
          }
          if (/^#[0-9a-f]{6}$/i.test(t.fundo_cor || "")) cx.fundo = { cor: t.fundo_cor, folga: 0.3, raio: 0.2 };
          // brilho (glow) e inclinação que a IA viu no print
          if (+t.brilho > 0.02) {
            cx.brilho = { forca: Math.round(Math.min(1.5, Math.max(0.05, +t.brilho)) * 100) / 100 };
            if (/^#[0-9a-f]{6}$/i.test(t.brilho_cor || "") && t.brilho_cor.toLowerCase() !== String(cx.cor).toLowerCase()) cx.brilho.cor = t.brilho_cor;
          }
          if (Math.abs(+t.inclinacao) >= 1 && Math.abs(+t.inclinacao) <= 45) cx.inclinacao = Math.round(+t.inclinacao * 2) / 2;
          if (t.linhas > 1 && !R.ehComunicado(cx)) cx.linhas_max = Math.min(3, t.linhas);
          return cx;
        });
        if (!novas.length) return toast("A IA não achou textos no print.", 5000);
        tpl.caixas = novas; sel = 0; tudo();
        toast(`A IA criou ${novas.length} texto(s). Confira com o print por cima, ajuste a fonte e clique em Salvar ajustes.`, 7000);
      } catch (e) { erro(e); } finally { b.disabled = false; b.textContent = "✨ Ler o print"; }
    };
    $("#junta").onclick = () => {
      const a = caixaAt(), b = tpl.caixas[sel + 1];
      if (!a || !b) return toast("Escolha um texto que tenha outro logo abaixo dele na lista.", 5000);
      if (R.ehComunicado(a) || R.ehComunicado(b)) return toast("O texto do comunicado não pode ser juntado.", 5000);
      if (!confirm(`Juntar "${a.campo}" e "${b.campo}" num texto só? A segunda parte vai vir sempre logo depois da primeira.`)) return;
      const partesDe = x => x.trechos ? x.trechos.map(r => ({ ...r })) : [{ nome: nomeParte(x.modelo || ""), modelo: x.modelo || "", cor: x.cor, peso: x.peso, fonte: x.fonte, italico: x.italico }];
      const pa = partesDe(a), pb = partesDe(b), ult = pa[pa.length - 1];
      if (!/\s$/.test(ult.modelo || "")) ult.modelo = (ult.modelo || "") + " ";
      const dir = Math.max(a.left + a.largura, b.left + b.largura);
      a.trechos = [...pa, ...pb].map(r => ({ ...r, tamanho: a.tamanho }));
      a.left = Math.min(a.left, b.left); a.largura = dir - a.left;
      a.campo = a.campo === b.campo ? a.campo : `${a.campo} + ${b.campo}`;
      delete a.modelo; delete a.exemplo; delete textos[a.id]; delete textos[b.id];
      tpl.caixas.splice(sel + 1, 1); tudo();
      toast("Juntado. Confira com o print por cima e clique em Salvar ajustes.", 6000);
    };
    $("#del").onclick = () => { if (!caixaAt() || !confirm(`Tirar o texto "${caixaAt().campo}" desta arte?`)) return; tpl.caixas.splice(sel, 1); sel = Math.max(0, sel - 1); tudo(); };
  }
  // arrastar o texto (ou escolher clicando nele)
  let drag = null;
  const ponto = e => { const r = cv.getBoundingClientRect(), k = cv.width / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }; };
  const dentro = (c, p) => p.x >= c.left && p.x <= c.left + c.largura && p.y >= c.top - 10 && p.y <= c.top + c.tamanho * (c.entrelinha || 1.2) * 1.5;
  cv.onpointerdown = e => {
    const p = ponto(e);
    const hit = tpl.caixas.findIndex(c => dentro(c, p));
    if (hit >= 0 && hit !== sel) { sel = hit; lista(); props(); draw(); }
    const c = caixaAt(); if (!c || !dentro(c, p)) return;
    drag = { x: p.x, y: p.y, top: c.top, left: c.left }; cv.setPointerCapture(e.pointerId); cv.classList.add("drag");
  };
  cv.onpointermove = e => {
    if (!drag) return; const p = ponto(e), c = caixaAt();
    c.left = Math.round(drag.left + p.x - drag.x); c.top = Math.round(drag.top + p.y - drag.y); draw();
  };
  cv.onpointerup = cv.onpointercancel = () => { if (drag) { drag = null; cv.classList.remove("drag"); props(); } };
  const onKey = e => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || !caixaAt()) return;
    e.preventDefault(); const c = caixaAt(), d = e.shiftKey ? 10 : 1;
    if (e.key === "ArrowUp") c.top -= d; if (e.key === "ArrowDown") c.top += d; if (e.key === "ArrowLeft") c.left -= d; if (e.key === "ArrowRight") c.left += d;
    props(); draw();
  };
  document.addEventListener("keydown", onKey); leaveHooks.push(() => document.removeEventListener("keydown", onKey));
  if (S.editaTpl) {
    $("#salvar").onclick = async () => {
      try {
        const upd = { caixas: tpl.caixas, foto: tpl.foto, render: tpl.render || {}, ajustado: true, updated_at: new Date().toISOString() };
        ok(await sb.from("esteira_templates").update(upd).eq("id", id)); Object.assign(t0, upd); toast("Ajustes salvos ✓");
      } catch (e) { erro(e); }
    };
    $("#desf").onclick = () => viewAjustar(id);
  }
  fotoProps(); tudo();
}

boot();
