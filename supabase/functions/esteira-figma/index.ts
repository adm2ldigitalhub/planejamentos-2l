// Função do Supabase: lê um frame do Figma e devolve o que a Esteira precisa para montar um template.
// Regras para o designer, dentro do frame:
//   - texto que muda a cada post leva o campo entre chaves: "{marca} {modelo}", "R$ {valor}", "De R$ {valor_de}";
//   - o lugar da foto do carro é uma camada chamada FOTO;
//   - o resto (fundo, logo, faixas, textos fixos) vira a arte de fundo.
// O que fica abaixo da FOTO vira o "fundo" (por baixo da foto); o que fica acima vira a "camada" (por cima).
// Cada pedaço é renderizado pelo Figma em PNG e volta em base64; o navegador junta tudo no tamanho do frame.
// Token: segredo FIGMA_TOKEN (token pessoal do Figma, só leitura de arquivos). Vai só no cabeçalho.
// Quem pode chamar: login da AURIA com a permissão "esteira".
// Também gera e busca os códigos do plugin "Mandar para a Esteira" (o envio do plugin chega pela esteira-figma-plugin).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const API = "https://api.figma.com/v1";
const admin = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
class Aviso extends Error {}
const cors = {
  "Access-Control-Allow-Origin": "https://auria.2ldigitalhub.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function quem(req: Request): Promise<{ email: string; perms: string[] }> {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return { email: "", perms: [] };
  const sb = admin();
  const { data } = await sb.auth.getUser(jwt);
  const email = (data?.user?.email || "").toLowerCase();
  if (!email) return { email: "", perms: [] };
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  return { email, perms: t?.perms || [] };
}

// ---- códigos do plugin ----
const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
async function novoCodigo(email: string) {
  const sb = admin();
  // limpeza: códigos de mais de 1 dia (e o arquivo que ficou)
  const { data: velhos } = await sb.from("esteira_figma_codigos").select("codigo,path").lt("criado_em", new Date(Date.now() - 864e5).toISOString());
  if (velhos?.length) {
    const arqs = velhos.map((v: any) => v.path).filter(Boolean);
    if (arqs.length) await sb.storage.from("esteira").remove(arqs);
    await sb.from("esteira_figma_codigos").delete().in("codigo", velhos.map((v: any) => v.codigo));
  }
  for (let t = 0; t < 5; t++) {
    const r = crypto.getRandomValues(new Uint32Array(6));
    const codigo = Array.from(r, (n) => LETRAS[n % LETRAS.length]).join("");
    const expira_em = new Date(Date.now() + 15 * 60e3).toISOString();
    const { error } = await sb.from("esteira_figma_codigos").insert({ codigo, email, expira_em });
    if (!error) return { codigo, expira_em };
  }
  throw new Error("não consegui gerar o código");
}
async function buscarEnvio(email: string, codigo: string) {
  const sb = admin();
  const c = String(codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const { data: row } = await sb.from("esteira_figma_codigos").select("*").eq("codigo", c).eq("email", email).maybeSingle();
  if (!row) return { vencido: true };
  if (!row.enviado_em) return new Date(row.expira_em) < new Date() ? { vencido: true } : { pronto: false };
  const { data: arq, error } = await sb.storage.from("esteira").download(row.path);
  if (error || !arq) throw new Aviso("A arte chegou, mas não consegui abrir o arquivo. Mande de novo pelo plugin.");
  const dados = JSON.parse(await arq.text());
  await sb.storage.from("esteira").remove([row.path]);
  await sb.from("esteira_figma_codigos").delete().eq("codigo", c);
  return { pronto: true, dados };
}

function token() {
  const t = (Deno.env.get("FIGMA_TOKEN") || "").trim();
  if (!t) throw new Aviso("O Figma ainda não foi ligado: falta o segredo FIGMA_TOKEN no Supabase.");
  return t;
}
async function figma(caminho: string) {
  const r = await fetch(API + caminho, { headers: { "X-Figma-Token": token() } });
  const j = await r.json().catch(() => ({}));
  if (r.status === 403) throw new Aviso("O Figma recusou: o token não tem acesso a este arquivo (ou venceu).");
  if (r.status === 404) throw new Aviso("Não achei esse arquivo ou frame no Figma. Confira o link.");
  if (r.status === 429) {
    const seg = +(r.headers.get("retry-after") || 0);
    const quanto = seg > 90 ? `cerca de ${Math.ceil(seg / 60)} minutos` : seg > 0 ? `${seg} segundos` : "1 minuto";
    throw new Aviso(`O Figma pediu para esperar (limite de leituras do plano). Tente de novo em ${quanto}.`);
  }
  if (!r.ok || j.err || j.error) throw new Aviso("Figma: " + String(j.err || j.message || `código ${r.status}`).slice(0, 200));
  return j;
}

// link do Figma -> arquivo e frame ("node-id=185-777" vira "185:777")
function lerLink(url: string) {
  const m = String(url).match(/figma\.com\/(?:design|file|proto)\/([A-Za-z0-9]+)/);
  if (!m) throw new Aviso("Esse não parece um link do Figma. Copie o link do frame (botão direito no frame → Copiar link).");
  const n = (String(url).match(/[?&]node-id=([^&#]+)/) || [])[1];
  if (!n) throw new Aviso("O link não aponta para um frame. No Figma, clique no frame e use Copiar link para a seleção.");
  return { chave: m[1], no: decodeURIComponent(n).replace(/-/g, ":") };
}

const hex = (c: any, op = 1) => {
  if (!c) return "#000000";
  const h = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0");
  const a = (c.a ?? 1) * op;
  return "#" + h(c.r) + h(c.g) + h(c.b) + (a < 0.999 ? h(a) : "");
};
const DIN = /\{\w+\}/;
const ehFoto = (n: any) => /^\s*foto\s*$/i.test(String(n.name || ""));
const ehTexto = (n: any) => n.type === "TEXT" && DIN.test(String(n.characters || ""));
const visivel = (n: any) => n.visible !== false && (n.opacity ?? 1) > 0;
const temDinamico = (n: any): boolean => ehFoto(n) || ehTexto(n) || (n.children || []).some((c: any) => visivel(c) && temDinamico(c));

type Peca = { id: string; x: number; y: number; w: number; h: number; nome: string };

function caixa(n: any, F: any, W: number, avisos: string[]) {
  const s = n.style || {}, b = n.absoluteBoundingBox;
  let left = b.x - F.x, top = b.y - F.y, largura = b.width;
  const tam = +s.fontSize || 40;
  const al = s.textAlignHorizontal === "CENTER" ? "center" : s.textAlignHorizontal === "RIGHT" ? "right" : "left";
  // texto de largura automática: no Figma a caixa tem o tamanho do texto de exemplo; aqui ela precisa caber nomes maiores
  if (n.style?.textAutoResize === "WIDTH_AND_HEIGHT" || s.textAutoResize === "WIDTH_AND_HEIGHT") {
    const m = 40;
    if (al === "center") { const c = left + largura / 2, meia = Math.max(largura / 2, Math.min(c, W - c) - m); left = c - meia; largura = meia * 2; }
    else if (al === "right") { const d = left + largura; left = m; largura = d - m; }
    else largura = Math.max(largura, W - left - m);
  }
  const fill = (n.fills || []).find((f: any) => f.visible !== false);
  if (fill && fill.type !== "SOLID") avisos.push(`"${n.name}": cor em degradê ou imagem no texto não é copiada (ficou a primeira cor).`);
  const cor = fill?.type === "SOLID" ? hex(fill.color, fill.opacity ?? 1) : fill?.gradientStops?.[0] ? hex(fill.gradientStops[0].color) : "#ffffff";
  const linhaPx = s.lineHeightUnit === "INTRINSIC_%" || !s.lineHeightPx ? tam * 1.2 : +s.lineHeightPx;
  if (n.rotation && Math.abs(n.rotation) > 0.01) avisos.push(`"${n.name}": texto girado no Figma; ajuste a inclinação na tela Ajustar.`);
  if ((n.effects || []).some((e: any) => e.visible !== false)) avisos.push(`"${n.name}": sombra ou brilho do Figma não é copiado; use o brilho da Esteira se precisar.`);
  const base = {
    fonte: s.fontFamily || "Poppins", peso: +s.fontWeight || 400, italico: !!s.italic, tamanho: Math.round(tam), cor,
    maiusculas: s.textCase === "UPPER", riscado: s.textDecoration === "STRIKETHROUGH",
  };
  const cx: Record<string, unknown> = {
    id: "fg" + String(n.id).replace(/[^0-9A-Za-z]/g, "_"), campo: String(n.name || "").slice(0, 40), modelo: String(n.characters || ""), exemplo: "",
    top: Math.round(top), left: Math.round(left), largura: Math.round(largura), alinhamento: al,
    entrelinha: +(linhaPx / tam).toFixed(3), espacamento: +((+s.letterSpacing || 0) / tam).toFixed(4),
    ...base, multilinha: /\n/.test(n.characters || "") || b.height > linhaPx * 1.6,
  };
  if (s.textAlignVertical === "BOTTOM") cx.ancora = "base"; else if (s.textAlignVertical === "CENTER" && b.height > linhaPx * 1.6) cx.ancora = "meio";
  // partes com estilos diferentes no mesmo texto (ex.: "De R$" fino e o preço em negrito)
  const ov: number[] = n.characterStyleOverrides || [], tab = n.styleOverrideTable || {};
  if (ov.some((v) => v)) {
    const chars = Array.from(String(n.characters || "")), trechos: any[] = [];
    let ini = 0;
    for (let i = 1; i <= chars.length; i++) {
      if (i === chars.length || (ov[i] || 0) !== (ov[ini] || 0)) {
        const o = tab[ov[ini] || 0] || {}, f = (o.fills || []).find((x: any) => x.visible !== false);
        trechos.push({
          modelo: chars.slice(ini, i).join(""),
          ...(o.fontFamily ? { fonte: o.fontFamily } : {}), ...(o.fontWeight ? { peso: +o.fontWeight } : {}),
          ...(o.fontSize ? { tamanho: Math.round(+o.fontSize) } : {}), ...(o.italic != null ? { italico: !!o.italic } : {}),
          ...(o.textDecoration ? { riscado: o.textDecoration === "STRIKETHROUGH" } : {}),
          ...(f?.type === "SOLID" ? { cor: hex(f.color, f.opacity ?? 1) } : {}),
        });
        ini = i;
      }
    }
    if (trechos.length > 1) cx.trechos = trechos;
  }
  return cx;
}

async function ler(url: string) {
  const { chave, no } = lerLink(url);
  const j = await figma(`/files/${chave}/nodes?ids=${encodeURIComponent(no)}`);
  const F = j.nodes?.[no]?.document;
  if (!F) throw new Aviso("Não achei esse frame no arquivo. Confira o link.");
  // link de uma página ou seção (várias artes): devolve as artes que estão lá dentro para escolher
  const ARTE = ["FRAME", "COMPONENT", "INSTANCE", "COMPONENT_SET"];
  if (F.type === "CANVAS" || F.type === "SECTION" || (F.type === "GROUP" && (F.children || []).some((c: any) => ARTE.includes(c.type)))) {
    const lista: any[] = [];
    const junta = (n: any, onde: string) => {
      for (const c of n.children || []) {
        if (c.visible === false) continue;
        const grupoArte = c.type === "GROUP" && !(c.children || []).some((x: any) => ARTE.includes(x.type) || x.type === "SECTION");
        if ((ARTE.includes(c.type) || grupoArte) && c.absoluteBoundingBox) lista.push({ id: c.id, nome: c.name, onde, largura: Math.round(c.absoluteBoundingBox.width), altura: Math.round(c.absoluteBoundingBox.height) });
        else if (c.type === "SECTION" || c.type === "GROUP") junta(c, c.name);
      }
    };
    junta(F, F.name);
    // página vazia
    if (!lista.length && F.type === "CANVAS") {
      throw new Aviso(`A página "${String(F.name).trim()}" está vazia no Figma. Abra a página onde está a arte, clique no frame e use botão direito → Copiar link.`);
    }
    // seção vazia: as artes estão na página, só posicionadas por cima dela. Busca as que ficam dentro da área
    // (ou, se nenhuma, todas as artes da mesma página)
    if (!lista.length && F.type !== "CANVAS") {
      const arv = await figma(`/files/${chave}?depth=2`);
      const pag = (arv.document?.children || []).find((pg: any) => (pg.children || []).some((c: any) => c.id === no));
      if (pag) {
        const bb = F.absoluteBoundingBox;
        const dentro = (c: any) => { const b = c.absoluteBoundingBox; if (!b || !bb) return false; const cx = b.x + b.width / 2, cy = b.y + b.height / 2; return cx >= bb.x && cx <= bb.x + bb.width && cy >= bb.y && cy <= bb.y + bb.height; };
        const artes = (pag.children || []).filter((c: any) => c.visible !== false && c.id !== no && ARTE.includes(c.type) && c.absoluteBoundingBox);
        const perto = artes.filter(dentro);
        for (const c of perto.length ? perto : artes) lista.push({ id: c.id, nome: c.name, onde: pag.name, largura: Math.round(c.absoluteBoundingBox.width), altura: Math.round(c.absoluteBoundingBox.height) });
      }
    }
    if (!lista.length) {
      throw new Aviso(`O link aponta para "${String(F.name).trim()}", que não tem nenhuma arte (frame) dentro. Clique no frame da arte e use botão direito → Copiar link.`);
    }
    return { escolher: lista.slice(0, 200), arquivo: chave, nome: F.name };
  }
  if (!F.absoluteBoundingBox || !F.children) throw new Aviso(`O link aponta para "${F.name}" (${F.type}), que é uma camada solta. Copie o link do frame da arte inteira.`);
  const box = F.absoluteBoundingBox, W = Math.round(box.width), H = Math.round(box.height);
  const avisos: string[] = [], caixas: any[] = [], abaixo: Peca[] = [], acima: Peca[] = [];
  let foto: any = null, fundo_cor: string | null = null, fundo_img: string | null = null;
  const fontes = new Map<string, { familia: string; peso: number; italico: boolean }>();
  const fonte = (f: any) => fontes.set(`${f.fonte}|${f.peso}|${f.italico}`, { familia: f.fonte, peso: f.peso, italico: !!f.italico });

  // fundo do próprio frame
  const ff = (F.fills || []).filter((f: any) => f.visible !== false);
  for (const f of ff) {
    if (f.type === "SOLID") fundo_cor = hex(f.color, f.opacity ?? 1);
    else if (f.type === "IMAGE") fundo_img = f.imageRef;
    else avisos.push("O fundo do frame tem degradê: ele não é copiado. Use um retângulo com o degradê dentro do frame.");
  }
  const peca = (n: any): Peca => {
    const b = n.absoluteRenderBounds || n.absoluteBoundingBox;
    return { id: n.id, nome: n.name, x: b.x - box.x, y: b.y - box.y, w: b.width, h: b.height };
  };
  // percorre de baixo para cima (ordem das camadas do Figma)
  const andar = (n: any) => {
    for (const c of n.children || []) {
      if (!visivel(c)) continue;
      if (ehFoto(c)) {
        if (foto) { avisos.push("Há mais de uma camada FOTO; usei a primeira."); continue; }
        const b = c.absoluteBoundingBox;
        foto = { left: Math.round(b.x - box.x), top: Math.round(b.y - box.y), width: Math.round(b.width), height: Math.round(b.height) };
      } else if (ehTexto(c)) {
        const cx = caixa(c, box, W, avisos);
        caixas.push(cx); fonte(cx);
        for (const t of (cx.trechos as any[]) || []) fonte({ fonte: t.fonte || cx.fonte, peso: t.peso || cx.peso, italico: t.italico ?? cx.italico });
      } else if (c.children && temDinamico(c)) {
        if (c.clipsContent || (c.fills || []).some((f: any) => f.visible !== false) || (c.opacity ?? 1) < 1)
          avisos.push(`"${c.name}" tem fundo, recorte ou transparência e também tem texto/FOTO dentro: confira na prévia.`);
        andar(c);
      } else (foto ? acima : abaixo).push(peca(c));
    }
  };
  andar(F);
  // sem FOTO: tudo é camada (não há o que ficar por baixo)
  if (!foto) { acima.unshift(...abaixo); abaixo.length = 0; }
  if (!caixas.length) avisos.push("Nenhum texto com {campo} achado. Escreva os textos que mudam como {marca} {modelo}, R$ {valor}…");

  // PNGs: cada pedaço + a arte inteira (vira o print de referência da tela Ajustar)
  const ids = [...abaixo, ...acima].map((p) => p.id).concat(F.id);
  const urls: Record<string, string> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const r = await figma(`/images/${chave}?ids=${encodeURIComponent(ids.slice(i, i + 50).join(","))}&format=png&scale=1`);
    Object.assign(urls, r.images || {});
  }
  let fundoUrl: string | null = null;
  if (fundo_img) { const r = await figma(`/files/${chave}/images`); fundoUrl = r.meta?.images?.[fundo_img] || null; }
  const baixar = async (u: string | null) => {
    if (!u) return null;
    const r = await fetch(u); if (!r.ok) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const comPng = async (ps: Peca[]) => {
    const out = [];
    for (const p of ps) {
      const b64 = await baixar(urls[p.id]);
      if (!b64) { avisos.push(`"${p.nome}" não pôde ser renderizado pelo Figma e ficou de fora.`); continue; }
      out.push({ ...p, png: b64 });
    }
    return out;
  };
  return {
    arquivo: chave, no, nome: F.name, largura: W, altura: H, foto, fundo_cor,
    fundo_img: await baixar(fundoUrl), abaixo: await comPng(abaixo), acima: await comPng(acima),
    referencia: await baixar(urls[F.id]), caixas, fontes: [...fontes.values()], avisos,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  try {
    const eu = await quem(req);
    if (!eu.perms.includes("esteira")) return json({ erro: "Seu login não tem acesso à esteira." }, 403);
    const b = await req.json().catch(() => ({}));
    if (b.acao === "ler") return json(await ler(String(b.url || "")));
    if (b.acao === "codigo") return json(await novoCodigo(eu.email));
    if (b.acao === "buscar") return json(await buscarEnvio(eu.email, b.codigo));
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    if (!(e instanceof Aviso)) console.error(e);
    return json({ erro: e instanceof Aviso ? e.message : "Algo deu errado ao ler o Figma. Tente de novo; se continuar, avise o administrador." }, e instanceof Aviso ? 400 : 500);
  }
});
