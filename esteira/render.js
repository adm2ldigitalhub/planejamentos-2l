// Esteira 2L — montagem das artes no navegador (camada PNG + foto + textos).
// Sem dependências. Usado pela plataforma (esteira/index.html) e pelo teste local.
(function (global) {
  "use strict";

  // ---------- fontes ----------
  // Fontes que não temos em arquivo, ou variações que faltam: vêm do Google Fonts.
  const GOOGLE_CSS = "https://fonts.googleapis.com/css2?" + [
    "family=Arimo:wght@400..700",
    "family=Archivo+Black",
    "family=DM+Sans:wght@400;500;700",
    "family=Raleway:wght@500",
    "family=Montserrat:ital,wght@1,200;1,800"
  ].join("&") + "&display=block";

  const fontState = { loaded: false, faces: [] };

  // manifest = build/fontes.json ; urlFor(arquivo) -> URL acessível do arquivo
  async function loadFonts(manifest, urlFor) {
    if (fontState.loaded) return;
    if (!document.querySelector('link[data-esteira-fonts]')) {
      const l = document.createElement("link");
      l.rel = "stylesheet"; l.href = GOOGLE_CSS; l.dataset.esteiraFonts = "1";
      document.head.appendChild(l);
      await new Promise(r => { l.onload = r; l.onerror = r; });
    }
    const jobs = manifest.arquivos.map(async f => {
      try {
        const url = await urlFor(f.arquivo);
        const desc = { style: f.italico ? "italic" : "normal" };
        desc.weight = f.variavel ? "100 900" : String(f.peso);
        const face = new FontFace(f.familia, `url("${url}")`, desc);
        await face.load();
        document.fonts.add(face);
        fontState.faces.push(face);
      } catch (e) { console.warn("fonte falhou", f.arquivo, e); }
    });
    await Promise.all(jobs);
    fontState.loaded = true;
  }

  function fontCss(run, size) {
    return `${run.italico ? "italic " : ""}${run.peso || 400} ${size}px "${run.fonte}"`;
  }

  async function ensureFonts(tpl) {
    const reqs = new Set();
    for (const cx of tpl.caixas || []) {
      for (const r of cx.trechos || [cx]) reqs.add(fontCss({ ...cx, ...r }, 40));
    }
    await Promise.all([...reqs].map(f => document.fonts.load(f, "AÇãé0123")));
  }

  // ---------- dados -> texto ----------
  const fmtNum = n => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 0 });
  function valorNum(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") return v;
    const s = String(v).replace(/[^\d,\.]/g, "");
    if (!s) return null;
    // "66.900" / "66.900,00" / "66900"
    const t = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/\./g, "");
    const n = parseFloat(t);
    return isNaN(n) ? null : n;
  }
  function campos(d) {
    d = d || {};
    const v = valorNum(d.valor);
    const km = valorNum(d.km), de = valorNum(d.valor_de);
    return {
      ...d,
      valor: v == null ? "" : fmtNum(v),
      valor_cent: v == null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      // preço antigo da versão "De / Por" (vem riscado na arte)
      valor_de: de == null ? "" : fmtNum(de),
      valor_de_cent: de == null ? "" : de.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      km: km == null ? (d.km || "") : fmtNum(km),
    };
  }
  // Preenche "{marca} {modelo}" e limpa separadores que sobraram de campos vazios.
  function preencher(modelo, dados) {
    if (!modelo) return "";
    const c = campos(dados);
    // campo vazio some junto com o prefixo/unidade ("Ano: {ano}", "{km} km", "KM {km}")
    let s = modelo.replace(/((?:Ano|ANO|Km|KM)(?::\s*|\s+))?\{(\w+)\}(\s*(?:km|Km|KM|m²|m2)(?![A-Za-z]))?/g,
      (all, pre, k, suf) => {
        const v = c[k] == null ? "" : String(c[k]).trim();
        return v ? (pre || "") + v + (suf || "") : "";
      });
    // "2020 |  | 40.000 km" -> "2020 | 40.000 km"
    for (const sep of ["|", "-", "/", "•"]) {
      const e = sep.replace(/[|\-\/]/g, "\\$&");
      s = s.replace(new RegExp(`\\s*${e}\\s*(?=${e})`, "g"), "");
      s = s.replace(new RegExp(`^\\s*${e}\\s*|\\s*${e}\\s*$`, "g"), "");
    }
    return s.replace(/[ \t]{2,}/g, m => (modelo.includes(m) ? m : " ")).replace(/^\s+$/, "");
  }
  // textos da arte a partir dos dados do carro (o que a equipe pode editar depois)
  function textosPadrao(tpl, dados) {
    const out = {};
    for (const cx of tpl.caixas || []) {
      out[cx.id] = cx.trechos ? cx.trechos.map(r => preencher(r.modelo, dados)) : preencher(cx.modelo, dados);
    }
    return out;
  }

  // ---------- layout de texto (mesmo modelo do Canva/CSS) ----------
  function measure(ctx, text, run, size, esp) {
    ctx.font = fontCss(run, size);
    try { ctx.letterSpacing = (esp * size) + "px"; } catch (e) {}
    return ctx.measureText(text);
  }

  function layoutBox(ctx, cx, valor) {
    // monta runs
    let runs;
    if (cx.trechos) {
      const vals = Array.isArray(valor) ? valor : [valor];
      runs = cx.trechos.map((r, i) => ({ ...cx, ...r, texto: vals[i] || "" }));
    } else {
      const txt = String(valor || "");
      if (cx.separador && cx.cor_separador) {
        runs = [];
        txt.split(cx.separador).forEach((p, i) => {
          if (i) runs.push({ ...cx, cor: cx.cor_separador, texto: cx.separador });
          runs.push({ ...cx, texto: p });
        });
      } else runs = [{ ...cx, texto: txt }];
    }
    if (cx.maiusculas) runs.forEach(r => r.texto = r.texto.toLocaleUpperCase("pt-BR"));
    // quebra em pedaços (palavras / espaços / quebras de linha)
    const pieces = [];
    for (const r of runs) {
      for (const tok of r.texto.split(/(\n| +)/)) {
        if (tok === "") continue;
        pieces.push({ run: r, t: tok });
      }
    }
    const esp = cx.espacamento || 0;
    const W = cx.largura;
    const lines = [[]]; let lw = 0;
    for (const p of pieces) {
      if (p.t === "\n") { lines.push([]); lw = 0; continue; }
      const size = p.run.tamanho;
      const w = measure(ctx, p.t, p.run, size, esp).width;
      const isSpace = /^ +$/.test(p.t);
      if (!isSpace && lw + w > W + 0.5 && lines[lines.length - 1].some(q => !/^ +$/.test(q.t))) {
        // tira espaço do fim da linha atual
        const cur = lines[lines.length - 1];
        while (cur.length && /^ +$/.test(cur[cur.length - 1].t)) cur.pop();
        lines.push([]); lw = 0;
      }
      if (isSpace && lines[lines.length - 1].length === 0 && lines.length > 1) continue;
      lines[lines.length - 1].push({ ...p, w });
      lw += w;
    }
    return { lines, esp };
  }

  // Caixas de uma linha (tudo menos comunicado/textos com quebra): se o texto não couber,
  // diminui a fonte até caber (mínimo 60%), como a equipe faz à mão no Canva.
  function umaLinha(cx, valor) {
    if (cx.multilinha != null) return !cx.multilinha;
    const txt = Array.isArray(valor) ? valor.join("") : String(valor || "");
    const mod = cx.modelo || (cx.trechos || []).map(r => r.modelo).join("");
    return !txt.includes("\n") && !/\{comunicado\}/.test(mod) && !cx.altura_max;
  }
  function escalar(cx, f) {
    const o = { ...cx, tamanho: cx.tamanho * f };
    if (cx.trechos) o.trechos = cx.trechos.map(r => ({ ...r, tamanho: r.tamanho * f }));
    return o;
  }
  // Comunicado: o texto cresce (até 1,6x) ou diminui até ocupar bem a área do card e fica centralizado
  // na altura dela. A área é a "altura_max" da caixa; sem ela, uma área padrão abaixo do topo da caixa.
  const ehComunicado = cx => /\{comunicado\}/.test(cx.modelo || (cx.trechos || []).map(r => r.modelo).join(""));
  const GAP = 0.6;   // linha em branco entre blocos ocupa 60% de uma linha
  function alturaTexto(cx, lay) {
    const lh = cx.tamanho * (cx.entrelinha || 1.2);
    return lay.lines.reduce((s, l) => s + (l.length ? lh : lh * GAP), 0);
  }
  function areaComunicado(ctx, cx) {
    if (cx.altura_max) return cx.altura_max;
    const H = ctx.canvas.height;
    return Math.max(cx.tamanho * 3, Math.min(H * 0.4, H * 0.88 - cx.top));
  }
  function drawBox(ctx, cx0, valor, avisos) {
    let cx = cx0, lay = layoutBox(ctx, cx, valor), dy = 0;
    if (ehComunicado(cx0) && cx0.preencher !== false) {
      const area = areaComunicado(ctx, cx0);
      for (let f = 1.6; f >= 0.5; f -= 0.04) {
        cx = escalar(cx0, f); lay = layoutBox(ctx, cx, valor);
        if (alturaTexto(cx, lay) <= area) break;
      }
      // nem no menor tamanho coube: avisa quem chamou (o post fica marcado com erro)
      if (avisos && alturaTexto(cx, lay) > area + 1) avisos.push("Texto não coube no quadro (diminua o texto)");
      dy = Math.max(0, (area - alturaTexto(cx, lay)) / 2);
    } else if ((cx0.linhas_max || 0) >= 2) {
      // "quebrar em até N linhas": nome grande vai para a 2ª linha; se nem assim couber, diminui
      for (let f = 0.97; f >= 0.5 && lay.lines.length > cx0.linhas_max; f -= 0.03) {
        cx = escalar(cx0, f); lay = layoutBox(ctx, cx, valor);
      }
    } else if (umaLinha(cx0, valor) && lay.lines.length > 1) {
      for (let f = 0.97; f >= 0.6; f -= 0.03) {
        cx = escalar(cx0, f); lay = layoutBox(ctx, cx, valor);
        if (lay.lines.length <= 1) break;
      }
    } else if (cx0.altura_max) {
      const alt = l => l.lines.length * cx.tamanho * (cx.entrelinha || 1.2);
      for (let f = 0.97; f >= 0.6 && alt(lay) > cx0.altura_max; f -= 0.03) {
        cx = escalar(cx0, f); lay = layoutBox(ctx, cx, valor);
      }
    }
    const { lines, esp } = lay;
    // quando quebra, a caixa pode crescer para cima ("base") ou para os dois lados ("meio")
    if (!ehComunicado(cx0) && cx0.ancora && cx0.ancora !== "topo") {
      const um = cx0.tamanho * (cx0.entrelinha || 1.2), tot = lines.length * cx.tamanho * (cx.entrelinha || 1.2);
      dy += cx0.ancora === "base" ? um - tot : (um - tot) / 2;
    }
    let y = cx.top + dy;
    const pinta = [];
    const comun = ehComunicado(cx0) && cx0.preencher !== false;
    for (const line of lines) {
      if (comun && !line.length) { y += cx.tamanho * (cx.entrelinha || 1.2) * GAP; continue; }
      const maxSize = Math.max(cx.tamanho, ...line.map(p => p.run.tamanho));
      const lh = maxSize * (cx.entrelinha || 1.2);
      // métricas da maior fonte da linha
      const big = line.reduce((a, p) => (p.run.tamanho > (a ? a.run.tamanho : 0) ? p : a), null) || { run: cx };
      const m = measure(ctx, "Hg", big.run, maxSize, esp);
      const asc = m.fontBoundingBoxAscent ?? maxSize * 0.9;
      const desc = m.fontBoundingBoxDescent ?? maxSize * 0.25;
      const base = y + (lh - (asc + desc)) / 2 + asc;
      // largura sem espaços no fim
      while (line.length && /^ +$/.test(line[line.length - 1].t)) line.pop();
      const total = line.reduce((s, p) => s + p.w, 0) - (line.length ? esp * line[line.length - 1].run.tamanho : 0);
      let x = cx.left;
      const al = cx.alinhamento;
      if (al === "center") x = cx.left + (cx.largura - total) / 2;
      else if (al === "end" || al === "right") x = cx.left + cx.largura - total;
      pinta.push({ line, x, base, total, asc, desc, maxSize });
      y += lh;
    }
    // inclinação (graus, positivo = sobe para a direita): gira o texto (com fundo e brilho) em volta do centro dele
    const incl = +cx0.inclinacao || 0;
    ctx.save();
    if (incl && pinta.length) {
      const L0 = pinta[0], L1 = pinta[pinta.length - 1];
      const px = cx.left + cx.largura / 2, py = ((L0.base - L0.asc) + (L1.base + L1.desc)) / 2;
      ctx.translate(px, py); ctx.rotate(-incl * Math.PI / 180); ctx.translate(-px, -py);
    }
    // efeito "fundo" do Canva: faixa sólida atrás de cada linha
    const fd = cx0.fundo;
    if (fd && fd.cor) {
      ctx.save(); ctx.fillStyle = fd.cor; ctx.globalAlpha = fd.opacidade == null ? 1 : fd.opacidade;
      for (const L of pinta) {
        if (!L.line.length) continue;
        const folga = fd.folga == null ? 0.3 : fd.folga, px = folga * L.maxSize, py = folga * L.maxSize * 0.45;
        const h = L.asc + L.desc + 2 * py;
        roundRect(ctx, L.x - px, L.base - L.asc - py, L.total + 2 * px, h, (fd.raio == null ? 0.2 : fd.raio) * h / 2);
        ctx.fill();
      }
      ctx.restore();
    }
    // brilho (glow): o texto é pintado antes com uma sombra desfocada da cor do brilho (ou da própria cor
    // de cada parte); a força é proporcional ao tamanho da letra, então acompanha quando a letra diminui
    const br = cx0.brilho;
    if (br && +br.forca > 0) {
      ctx.save();
      for (let k = 0; k < (+br.forca > 0.5 ? 3 : 2); k++) for (const L of pinta) {
        let x = L.x;
        for (const p of L.line) {
          measure(ctx, p.t, p.run, p.run.tamanho, esp);
          ctx.shadowColor = br.cor || p.run.cor || "#ffffff"; ctx.shadowBlur = +br.forca * p.run.tamanho;
          ctx.fillStyle = p.run.cor || "#000"; ctx.textBaseline = "alphabetic";
          if (!/^ +$/.test(p.t)) ctx.fillText(p.t, x, L.base);
          x += p.w;
        }
      }
      ctx.restore();
    }
    for (const L of pinta) {
      let x = L.x;
      for (const p of L.line) {
        measure(ctx, p.t, p.run, p.run.tamanho, esp);
        ctx.fillStyle = p.run.cor || "#000";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(p.t, x, L.base);
        // texto riscado (preço antigo do "De / Por"): linha no meio da altura das letras
        if (p.run.riscado) {
          const lw = Math.max(2, p.run.tamanho * 0.07), w = p.w - (L.line[L.line.length - 1] === p ? esp * p.run.tamanho : 0);
          ctx.fillRect(x, L.base - p.run.tamanho * 0.3 - lw / 2, w, lw);
        }
        x += p.w;
      }
    }
    ctx.restore();
    try { ctx.letterSpacing = "0px"; } catch (e) {}
    return y - cx.top;
  }

  // ---------- foto ----------
  function areaFoto(tpl) {
    const r = tpl.render || {};
    if (r.clip) return { top: r.clip.top, left: r.clip.left, width: r.clip.width, height: r.clip.height };
    if (tpl.foto) return { ...tpl.foto };
    return { top: 0, left: 0, width: tpl.largura, height: tpl.altura };
  }
  // deitada x em pé: quando a foto e a área têm orientações diferentes (ex.: foto deitada num post em pé),
  // a foto entra inteira e o resto da área fica com a mesma foto desfocada atrás
  const orient = (w, h) => w >= h * 1.05 ? "deitada" : h >= w * 1.05 ? "empe" : "quadrada";
  function encaixa(img, w, h) {
    const o = orient(img.width, img.height), a = orient(w, h);
    return o !== "quadrada" && a !== "quadrada" && o !== a;
  }
  function escalaPadrao(img, w, h) {
    return encaixa(img, w, h) ? Math.min(w / img.width, h / img.height) : Math.max(w / img.width, h / img.height);
  }
  // posição inicial: em pé num post em pé cobre tudo; deitada entra inteira, centralizada
  function fotoPadrao(tpl, img) {
    const a = areaFoto(tpl);
    const s = escalaPadrao(img, a.width, a.height);
    return { x: a.left + (a.width - img.width * s) / 2, y: a.top + (a.height - img.height * s) / 2, s };
  }
  // fundo: a própria foto cobrindo a área, desfocada e um pouco escurecida
  function desenharDesfocado(ctx, img, a) {
    ctx.save();
    ctx.beginPath(); ctx.rect(a.left, a.top, a.width, a.height); ctx.clip();
    const s = Math.max(a.width / img.width, a.height / img.height) * 1.12;
    const w = img.width * s, h = img.height * s, x = a.left + (a.width - w) / 2, y = a.top + (a.height - h) / 2;
    const raio = Math.round(Math.max(a.width, a.height) / 30);
    let feito = false;
    if (typeof ctx.filter === "string") {
      ctx.filter = `blur(${raio}px)`; ctx.drawImage(img, x, y, w, h); ctx.filter = "none";
      feito = true;
    }
    if (!feito) {   // navegador sem filtro: reduz muito e amplia de volta (fica borrado)
      const p = document.createElement("canvas"); p.width = Math.max(8, Math.round(w / 40)); p.height = Math.max(8, Math.round(h / 40));
      const pc = p.getContext("2d"); pc.imageSmoothingQuality = "high"; pc.drawImage(img, 0, 0, p.width, p.height);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(p, x, y, w, h);
    }
    ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(a.left, a.top, a.width, a.height);
    ctx.restore();
  }
  // a foto (na posição pos) deixa algum pedaço da área descoberto?
  const descobre = (img, pos, a) => pos.x > a.left + 0.5 || pos.y > a.top + 0.5 ||
    pos.x + img.width * pos.s < a.left + a.width - 0.5 || pos.y + img.height * pos.s < a.top + a.height - 0.5;
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r || 0);
    else ctx.rect(x, y, w, h);
  }
  function drawPhoto(ctx, tpl, foto) {
    if (!foto || !foto.img) return;
    const r = tpl.render || {};
    const pos = foto.pos || fotoPadrao(tpl, foto.img);
    ctx.save();
    if (r.clip) { roundRect(ctx, r.clip.left, r.clip.top, r.clip.width, r.clip.height, r.clip.raio || 0); ctx.clip(); }
    const a = areaFoto(tpl);
    if (descobre(foto.img, pos, a)) desenharDesfocado(ctx, foto.img, a);
    ctx.drawImage(foto.img, pos.x, pos.y, foto.img.width * pos.s, foto.img.height * pos.s);
    ctx.restore();
    if (r.borda && r.clip) {
      ctx.save(); ctx.lineWidth = r.borda.largura; ctx.strokeStyle = r.borda.cor;
      roundRect(ctx, r.clip.left, r.clip.top, r.clip.width, r.clip.height, r.clip.raio || 0); ctx.stroke(); ctx.restore();
    }
  }

  // ---------- arte completa ----------
  // opts: { tpl, camada: Image, fundo: Image|null, foto: {img,pos}|null, textos: {id: string|string[]}, canvas? }
  function renderArte(opts) {
    const { tpl } = opts;
    const cv = opts.canvas || document.createElement("canvas");
    cv.width = tpl.largura; cv.height = tpl.altura;
    const ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    const r = tpl.render || {};
    if (r.fundo_cor) { ctx.fillStyle = r.fundo_cor; ctx.fillRect(0, 0, cv.width, cv.height); }
    if (opts.fundo) ctx.drawImage(opts.fundo, 0, 0, cv.width, cv.height);
    if (!r.por_cima) drawPhoto(ctx, tpl, opts.foto);
    if (opts.camada) ctx.drawImage(opts.camada, 0, 0, cv.width, cv.height);
    if (r.por_cima) drawPhoto(ctx, tpl, opts.foto);
    const textos = opts.textos || {};
    cv.avisos = [];
    for (const cx of tpl.caixas || []) {
      const v = textos[cx.id];
      if (v == null || (Array.isArray(v) ? v.every(x => !x) : v === "")) continue;
      const f = +((opts.escalas || {})[cx.id]) || 1;   // "A-  A+" na revisão do post
      drawBox(ctx, f !== 1 ? { ...escalar(cx, f), linhas_max: cx.linhas_max, ancora: cx.ancora } : cx, v, cv.avisos);
    }
    return cv;
  }

  // Foto solta do carrossel: corta no formato da arte (ex.: 1080x1350), centralizada ou com pos.
  function renderFotoSolta(img, largura, altura, pos) {
    const cv = document.createElement("canvas");
    cv.width = largura; cv.height = altura;
    const ctx = cv.getContext("2d");
    const s = pos?.s || escalaPadrao(img, largura, altura);
    const x = pos?.x ?? (largura - img.width * s) / 2;
    const y = pos?.y ?? (altura - img.height * s) / 2;
    const a = { left: 0, top: 0, width: largura, height: altura };
    if (descobre(img, { x, y, s }, a)) desenharDesfocado(ctx, img, a);
    ctx.drawImage(img, x, y, img.width * s, img.height * s);
    return cv;
  }

  function loadImage(src) {
    return new Promise((res, rej) => {
      const i = new Image(); i.crossOrigin = "anonymous";
      i.onload = () => res(i); i.onerror = rej; i.src = src;
    });
  }

  global.EsteiraRender = { loadFonts, ensureFonts, renderArte, renderFotoSolta, textosPadrao, preencher, ehComunicado, areaComunicado,
    fotoPadrao, areaFoto, loadImage, valorNum, encaixa, escalar };
})(window);
