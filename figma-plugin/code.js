// Plugin "Mandar para a Esteira" (2L Digital Hub) · versão 2.
// Lê a arte selecionada em pedaços, na ordem das camadas, e manda tudo para a Esteira:
//   - cada texto vai com o estilo (fonte, tamanho, cor, posição) e também desenhado (PNG);
//   - cada foto ou imagem vai desenhada, com a área dela;
//   - o resto (fundos, formas, logos) vai desenhado.
// Quem diz o que é preço, modelo, texto fixo e foto é a IA da Esteira, e a pessoa confirma lá. Ninguém precisa renomear nada.
// Continua valendo para quem quiser marcar no Figma: texto com {campo} e camada chamada FOTO.
// O envio (com o código gerado na Esteira) é feito pela tela (ui.html).
figma.showUI(__html__, { width: 360, height: 440, themeColors: true });

var DIN = /\{\w+\}/;
function hex(c, op) {
  if (!c) return "#000000";
  var h = function (v) { return ("0" + Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16)).slice(-2); };
  var a = (c.a === undefined ? 1 : c.a) * (op === undefined ? 1 : op);
  return "#" + h(c.r) + h(c.g) + h(c.b) + (a < 0.999 ? h(a) : "");
}
function ehFoto(n) { return /^\s*foto\s*$/i.test(String(n.name || "")); }
function ehTexto(n) { return n.type === "TEXT" && DIN.test(String(n.characters || "")); }
function visivel(n) { return n.visible !== false && (n.opacity === undefined || n.opacity > 0); }
function temFilhos(n) { return "children" in n && n.children; }
function fills(n) { return (n.fills === figma.mixed || !n.fills ? [] : n.fills).filter(function (f) { return f.visible !== false && (f.opacity === undefined || f.opacity > 0); }); }
function temImagem(n) { return fills(n).some(function (f) { return f.type === "IMAGE"; }); }
function ehGrupo(n) { return ["FRAME", "GROUP", "COMPONENT", "INSTANCE", "SECTION"].indexOf(n.type) >= 0 && temFilhos(n); }
function algum(n, teste) { return visivel(n) && (teste(n) || (ehGrupo(n) && n.children.some(function (c) { return algum(c, teste); }))); }
function temTexto(n) { return algum(n, function (c) { return c.type === "TEXT" && String(c.characters || "").trim(); }); }
function temFoto(n) { return algum(n, function (c) { return ehFoto(c) || temImagem(c); }); }
function arred(v, d) { var m = Math.pow(10, d); return Math.round(v * m) / m; }

// a arte: o frame de fora (filho direto da página ou de uma seção)
function arteSelecionada() {
  var sel = figma.currentPage.selection;
  if (!sel.length) return null;
  var n = sel[0], arte = null;
  while (n && n.type !== "PAGE" && n.type !== "DOCUMENT") {
    if (["FRAME", "COMPONENT", "INSTANCE"].indexOf(n.type) >= 0) arte = n;
    if (n.parent && (n.parent.type === "PAGE" || n.parent.type === "SECTION")) break;
    n = n.parent;
  }
  return arte;
}

function corDe(lista, avisos, nome) {
  var f = (lista === figma.mixed ? [] : lista || []).filter(function (x) { return x.visible !== false; })[0];
  if (!f) return "#ffffff";
  if (f.type === "SOLID") return hex(f.color, f.opacity === undefined ? 1 : f.opacity);
  if (avisos) avisos.push('"' + nome + '": cor em degradê ou imagem no texto não é copiada (ficou a primeira cor).');
  if (f.gradientStops && f.gradientStops[0]) return hex(f.gradientStops[0].color, 1);
  return "#ffffff";
}
function linhaPx(lh, tam) {
  if (!lh || lh.unit === "AUTO") return tam * 1.2;
  if (lh.unit === "PIXELS") return lh.value;
  return tam * lh.value / 100;
}
function espacamento(ls, tam) {
  if (!ls) return 0;
  return ls.unit === "PERCENT" ? ls.value / 100 : ls.value / tam;
}
function italico(s) { return /italic|oblique/i.test(String(s.fontName && s.fontName.style || "")); }

function caixa(n, box, W, avisos) {
  var b = n.absoluteBoundingBox;
  var left = b.x - box.x, top = b.y - box.y, largura = b.width;
  var segs = n.getStyledTextSegments(["fontName", "fontWeight", "fontSize", "fills", "textDecoration", "textCase", "letterSpacing", "lineHeight"]);
  var s0 = segs[0], tam = s0.fontSize;
  var al = n.textAlignHorizontal === "CENTER" ? "center" : n.textAlignHorizontal === "RIGHT" ? "right" : "left";
  // texto de largura automática: aqui a caixa precisa caber nomes maiores que o do exemplo
  if (n.textAutoResize === "WIDTH_AND_HEIGHT") {
    var m = 40;
    if (al === "center") { var c = left + largura / 2, meia = Math.max(largura / 2, Math.min(c, W - c) - m); left = c - meia; largura = meia * 2; }
    else if (al === "right") { var d = left + largura; left = m; largura = d - m; }
    else largura = Math.max(largura, W - left - m);
  }
  var lp = linhaPx(s0.lineHeight, tam);
  if (n.rotation && Math.abs(n.rotation) > 0.01) avisos.push('"' + n.name + '": texto girado no Figma; ajuste a inclinação na tela Ajustar.');
  if ((n.effects || []).some(function (e) { return e.visible !== false; })) avisos.push('"' + n.name + '": sombra ou brilho do Figma não é copiado; use o brilho da Esteira se precisar.');
  var cx = {
    id: "fg" + String(n.id).replace(/[^0-9A-Za-z]/g, "_"), campo: String(n.name || "").slice(0, 40), modelo: String(n.characters || ""), exemplo: "",
    top: Math.round(top), left: Math.round(left), largura: Math.round(largura), alinhamento: al,
    entrelinha: arred(lp / tam, 3), espacamento: arred(espacamento(s0.letterSpacing, tam), 4),
    fonte: s0.fontName.family, peso: s0.fontWeight || 400, italico: italico(s0), tamanho: Math.round(tam), cor: corDe(s0.fills, avisos, n.name),
    maiusculas: s0.textCase === "UPPER",
    riscado: segs.every(function (s) { return s.textDecoration === "STRIKETHROUGH"; }), // com partes, cada parte diz se é riscada
    multilinha: /\n/.test(n.characters || "") || b.height > lp * 1.6
  };
  if (n.textAlignVertical === "BOTTOM") cx.ancora = "base";
  else if (n.textAlignVertical === "CENTER" && b.height > lp * 1.6) cx.ancora = "meio";
  // partes com estilos diferentes (ex.: "De R$" fino e o preço em negrito, ou o preço antigo riscado)
  if (segs.length > 1) cx.trechos = segs.map(function (s) {
    return { modelo: s.characters, fonte: s.fontName.family, peso: s.fontWeight || 400, tamanho: Math.round(s.fontSize), italico: italico(s),
      riscado: s.textDecoration === "STRIKETHROUGH", cor: corDe(s.fills, null, n.name) };
  });
  return cx;
}

// exporta o PNG e diz onde ele fica (o Figma às vezes desenha a camada inteira, às vezes só a parte que aparece:
// o tamanho do PNG mostra qual das duas medidas vale)
async function desenhar(node) {
  var bytes = await node.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 1 } });
  var w = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19], h = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
  var r = node.absoluteRenderBounds, b = node.absoluteBoundingBox, m = r || b;
  if (r && b) {
    var dif = function (x) { return Math.abs(x.width - w) + Math.abs(x.height - h); };
    if (dif(b) + 2 < dif(r)) m = b;
  }
  return { png: figma.base64Encode(bytes), x: m.x, y: m.y, w: m.width, h: m.height };
}
// desenha só o fundo de um quadro (sem o que está dentro): cópia temporária, apagada em seguida
async function desenharFundo(n, lista, comBorda) {
  var t = figma.createFrame();
  try {
    t.clipsContent = false;
    t.resize(Math.max(0.01, n.width), Math.max(0.01, n.height));
    t.fills = lista;
    if (comBorda && n.strokes && n.strokes.length) {
      t.strokes = n.strokes; t.strokeAlign = n.strokeAlign;
      if (typeof n.strokeWeight === "number") t.strokeWeight = n.strokeWeight;
      else ["strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight"].forEach(function (k) { if (typeof n[k] === "number") t[k] = n[k]; });
    }
    if (raioDe(n)) t.cornerRadius = n.cornerRadius;
    ["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"].forEach(function (k) { if (typeof n[k] === "number") t[k] = n[k]; });
    if (comBorda && n.effects) t.effects = n.effects;
    if (n.rotation) t.rotation = n.rotation;
    var d = await desenhar(t), a = t.absoluteBoundingBox, b = n.absoluteBoundingBox;
    d.x += b.x - a.x; d.y += b.y - a.y;
    return d;
  } finally { t.remove(); }
}
function cruza(a, b) {
  if (!a) return b;
  var x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x: x, y: y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y), raio: b.raio || a.raio || 0 };
}
function raioDe(n) { return typeof n.cornerRadius === "number" ? n.cornerRadius : 0; }
function mistura(n) { return !n.blendMode || n.blendMode === "NORMAL" || n.blendMode === "PASS_THROUGH" ? "" : String(n.blendMode); }

async function montar(F) {
  var box = F.absoluteBoundingBox, W = Math.round(box.width), H = Math.round(box.height);
  var avisos = [], itens = [], fundo_cor = null, tarefas = [];
  var rel = function (b, raio) { return { x: b.x - box.x, y: b.y - box.y, w: b.width, h: b.height, raio: raio || 0 }; };
  // guarda o item no lugar certo da ordem e deixa o desenho para depois
  function por(n, item, como, ctx) {
    item.nome = String(n.name || "").slice(0, 60);
    if (ctx.corte) item.corte = ctx.corte;
    if (ctx.op < 0.999) item.op = ctx.op;
    if (item.mescla === undefined) item.mescla = mistura(n);
    itens.push(item); tarefas.push({ item: item, como: como });
  }
  // a camada de imagem pode ter um degradê por cima da foto (no mesmo elemento): vai separado, para continuar por cima da foto nova
  function imagem(n, idBase, lista, comBorda, ctx, inteira) {
    var area = cruza(ctx.corte, rel(n.absoluteBoundingBox, raioDe(n)));
    por(n, { id: idBase, tipo: "imagem", area: area, marcada: ehFoto(n) }, inteira || function () { return desenharFundo(n, lista, comBorda); }, ctx);
    var ult = -1; lista.forEach(function (f, i) { if (f.type === "IMAGE") ult = i; });
    var cima = ult >= 0 ? lista.slice(ult + 1) : [];
    if (cima.length) por(n, { id: idBase + "_sobre", tipo: "sobre", de: idBase, mescla: "" }, function () { return desenharFundo(n, cima, false); }, ctx);
  }

  function andar(n, ctx) {
    var corte = ctx.corte;
    for (var i = 0; i < n.children.length; i++) (function (c) {
      if (!visivel(c) || !c.absoluteBoundingBox) return;
      // máscara: não aparece, só recorta as camadas seguintes do mesmo grupo
      if (c.isMask) { corte = cruza(ctx.corte, rel(c.absoluteBoundingBox, raioDe(c))); return; }
      var aqui = { corte: corte, op: ctx.op };
      var inteiro = function () { return desenhar(c); };
      if (ehFoto(c)) return imagem(c, c.id, fills(c), true, aqui, inteiro);
      if (c.type === "TEXT") {
        if (!String(c.characters || "").trim()) return;
        var av = [], cx = null;
        try { cx = caixa(c, box, W, av); } catch (e) { cx = null; }
        var b = c.absoluteBoundingBox;
        return por(c, { id: c.id, tipo: "texto", caixa: cx, area: rel(b), avisos: av, marcada: ehTexto(c) }, inteiro, aqui);
      }
      if (ehGrupo(c) && (temTexto(c) || temFoto(c))) {
        // foto dentro de máscara, sem texto: é uma imagem só, com a área da máscara
        var masc = c.children.filter(function (x) { return x.isMask && x.visible !== false && x.absoluteBoundingBox; })[0];
        if (masc && !temTexto(c)) {
          var ar = cruza(corte, rel(masc.absoluteBoundingBox, raioDe(masc)));
          return por(c, { id: c.id, tipo: "imagem", area: ar, marcada: algum(c, ehFoto) }, inteiro, aqui);
        }
        if (c.rotation && Math.abs(c.rotation) > 0.01) avisos.push('"' + c.name + '" está girado no Figma: confira na prévia.');
        var fs = fills(c), dentro = { corte: corte, op: ctx.op * (c.opacity === undefined ? 1 : c.opacity) };
        if (temImagem(c)) imagem(c, c.id, fs, true, dentro);
        else if (fs.length || (c.strokes && c.strokes.length)) por(c, { id: c.id, tipo: "peca" }, function () { return desenharFundo(c, fs, true); }, dentro);
        if (c.clipsContent) dentro = { corte: cruza(corte, rel(c.absoluteBoundingBox, raioDe(c))), op: dentro.op };
        return andar(c, dentro);
      }
      if (temImagem(c)) return imagem(c, c.id, fills(c), true, aqui, inteiro);
      por(c, { id: c.id, tipo: "peca" }, inteiro, aqui);
    })(n.children[i]);
  }

  // fundo da própria arte: cor lisa vira fundo_cor; degradê ou imagem vai desenhado
  var ff = fills(F), base = { corte: null, op: 1 };
  if (ff.length === 1 && ff[0].type === "SOLID") fundo_cor = hex(ff[0].color, ff[0].opacity === undefined ? 1 : ff[0].opacity);
  else if (ff.length && temImagem(F)) imagem(F, "fundo", ff, false, base);
  else if (ff.length) por(F, { id: "fundo", tipo: "peca" }, function () { return desenharFundo(F, ff, false); }, base);
  andar(F, base);

  for (var k = 0; k < tarefas.length; k++) {
    figma.ui.postMessage({ tipo: "status", texto: "Lendo " + (k + 1) + " de " + tarefas.length + "…" });
    var it = tarefas[k].item;
    try { var d = await tarefas[k].como(); it.png = d.png; it.x = d.x - box.x; it.y = d.y - box.y; it.w = d.w; it.h = d.h; }
    catch (e) { it.png = null; if (it.tipo !== "sobre") avisos.push('"' + it.nome + '" não pôde ser desenhado e ficou de fora.'); }
  }
  figma.ui.postMessage({ tipo: "status", texto: "Lendo a arte inteira…" });
  var chave = figma.fileKey || "";
  return {
    origem: "plugin", versao: 2, arquivo: chave, no: F.id, nome: F.name, largura: W, altura: H, fundo_cor: fundo_cor, fundo_img: null,
    itens: itens.filter(function (x) { return x.png || (x.tipo !== "peca" && x.tipo !== "sobre"); }),
    referencia: (await desenhar(F)).png, avisos: avisos,
    url: chave ? "https://www.figma.com/design/" + chave + "/x?node-id=" + F.id.replace(/:/g, "-") : ""
  };
}

function avisarSelecao() {
  var a = arteSelecionada();
  figma.ui.postMessage({ tipo: "selecao", arte: a ? { nome: a.name, largura: Math.round(a.width), altura: Math.round(a.height) } : null });
}
figma.on("selectionchange", avisarSelecao);
avisarSelecao();

figma.ui.onmessage = async function (msg) {
  if (msg.tipo === "ler") {
    var a = arteSelecionada();
    if (!a) return figma.ui.postMessage({ tipo: "erro", texto: "Selecione a arte (o frame) no Figma." });
    try { figma.ui.postMessage({ tipo: "dados", dados: await montar(a) }); }
    catch (e) { figma.ui.postMessage({ tipo: "erro", texto: "Não consegui ler a arte: " + (e && e.message || e) }); }
  }
  if (msg.tipo === "fechar") figma.closePlugin();
};
