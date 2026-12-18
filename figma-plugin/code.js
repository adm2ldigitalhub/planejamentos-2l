// Plugin "Mandar para a Esteira" (2L Digital Hub).
// Lê a arte selecionada e monta o mesmo pacote que a leitura pelo link do Figma monta:
//   - textos com {campo} viram caixas de texto (fonte, peso, tamanho, cor, alinhamento, riscado, partes com estilos diferentes);
//   - a camada chamada FOTO vira a área da foto do carro;
//   - o resto vira PNG: o que fica abaixo da FOTO vai por baixo da foto, o que fica acima vai por cima.
// O envio (com o código gerado na Esteira) é feito pela tela (ui.html).
figma.showUI(__html__, { width: 360, height: 400, themeColors: true });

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
function temDinamico(n) {
  if (ehFoto(n) || ehTexto(n)) return true;
  if (!temFilhos(n)) return false;
  return n.children.some(function (c) { return visivel(c) && temDinamico(c); });
}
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

function corDe(fills, avisos, nome) {
  var f = (fills === figma.mixed ? [] : fills || []).filter(function (x) { return x.visible !== false; })[0];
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

async function png(node) {
  var bytes = await node.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 1 } });
  return figma.base64Encode(bytes);
}

async function montar(F) {
  var box = F.absoluteBoundingBox, W = Math.round(box.width), H = Math.round(box.height);
  var avisos = [], caixas = [], abaixo = [], acima = [], foto = null, fundo_cor = null, fundoPeca = null;
  var fontes = {};
  var fonte = function (f, p, i) { fontes[f + "|" + p + "|" + i] = { familia: f, peso: p, italico: !!i }; };

  // fundo do próprio frame: cor lisa vira fundo_cor; degradê ou imagem vira um PNG só do fundo
  var fills = (F.fills === figma.mixed ? [] : F.fills || []).filter(function (f) { return f.visible !== false; });
  if (fills.length === 1 && fills[0].type === "SOLID") fundo_cor = hex(fills[0].color, fills[0].opacity === undefined ? 1 : fills[0].opacity);
  else if (fills.length) {
    var tmp = figma.createFrame();
    try {
      tmp.resize(F.width, F.height); tmp.fills = F.fills;
      if (typeof F.cornerRadius === "number") tmp.cornerRadius = F.cornerRadius;
      tmp.x = F.x; tmp.y = F.y - F.height - 200;
      fundoPeca = { id: "fundo", nome: "fundo do frame", x: 0, y: 0, w: W, h: H, png: await png(tmp) };
    } finally { tmp.remove(); }
  }

  var pecas = [];
  function andar(n) {
    for (var i = 0; i < n.children.length; i++) {
      var c = n.children[i];
      if (!visivel(c)) continue;
      if (ehFoto(c)) {
        if (foto) { avisos.push("Há mais de uma camada FOTO; usei a primeira."); continue; }
        var b = c.absoluteBoundingBox;
        foto = { left: Math.round(b.x - box.x), top: Math.round(b.y - box.y), width: Math.round(b.width), height: Math.round(b.height) };
      } else if (ehTexto(c)) {
        var cx = caixa(c, box, W, avisos);
        caixas.push(cx); fonte(cx.fonte, cx.peso, cx.italico);
        (cx.trechos || []).forEach(function (t) { fonte(t.fonte, t.peso, t.italico); });
      } else if (temFilhos(c) && temDinamico(c)) {
        if (c.clipsContent || ((c.fills === figma.mixed ? [] : c.fills) || []).some(function (f) { return f.visible !== false; }) || (c.opacity !== undefined && c.opacity < 1))
          avisos.push('"' + c.name + '" tem fundo, recorte ou transparência e também tem texto/FOTO dentro: confira na prévia.');
        andar(c);
      } else {
        var rb = c.absoluteRenderBounds || c.absoluteBoundingBox;
        if (!rb) continue;
        var p = { node: c, id: c.id, nome: c.name, x: rb.x - box.x, y: rb.y - box.y, w: rb.width, h: rb.height };
        (foto ? acima : abaixo).push(p); pecas.push(p);
      }
    }
  }
  andar(F);
  // sem FOTO: tudo vai por cima (não há o que ficar por baixo); o fundo do frame é sempre o primeiro
  if (!foto) { acima = abaixo.concat(acima); abaixo = []; }
  if (fundoPeca) (foto ? abaixo : acima).unshift(fundoPeca);
  if (!caixas.length) avisos.push("Nenhum texto com {campo} achado. Escreva os textos que mudam como {marca} {modelo}, R$ {valor}…");

  for (var k = 0; k < pecas.length; k++) {
    figma.ui.postMessage({ tipo: "status", texto: "Exportando " + (k + 1) + " de " + pecas.length + "…" });
    try { pecas[k].png = await png(pecas[k].node); }
    catch (e) { avisos.push('"' + pecas[k].nome + '" não pôde ser exportado e ficou de fora.'); pecas[k].png = null; }
  }
  var limpa = function (l) { return l.filter(function (p) { return p.png; }).map(function (p) { return { id: p.id, nome: p.nome, x: p.x, y: p.y, w: p.w, h: p.h, png: p.png }; }); };
  figma.ui.postMessage({ tipo: "status", texto: "Exportando a arte inteira…" });
  var chave = figma.fileKey || "";
  return {
    origem: "plugin", arquivo: chave, no: F.id, nome: F.name, largura: W, altura: H, foto: foto, fundo_cor: fundo_cor, fundo_img: null,
    abaixo: limpa(abaixo), acima: limpa(acima), referencia: await png(F), caixas: caixas,
    fontes: Object.keys(fontes).map(function (k2) { return fontes[k2]; }), avisos: avisos,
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
