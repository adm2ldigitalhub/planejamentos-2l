// Agente ESTOQUE · leitura do site da loja. SÓ LÊ; não mexe em campanha nem no site.
// Para cada loja ligada em trafego_estoque_site, abre a página de estoque do site (endereço cadastrado no banco)
// e grava a lista de carros (nome, ano, link, preço) em trafego_estoque_site.carros. A tela de Estoque compara
// essa lista com os carros dos anúncios ativos: carro que saiu do site e ainda tem anúncio = possível vendido.
// Tipos de site: autocerto (sistema AutoCerto), vehica (WordPress com o tema Vehica), tz_portfolio (Joomla).
// Quem pode chamar: o agendador do banco (x-cron-secret) ou alguém da equipe de tráfego logado.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "https://auria.2ldigitalhub.com",
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
// o sistema (AURIA) abre em auria.2ldigitalhub.com; o endereço antigo core. continua aceito
const ORIGENS = ["https://auria.2ldigitalhub.com", "https://core.2ldigitalhub.com"];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const UA = "Mozilla/5.0 (compatible; EstoqueBot/1.0)";
const MAX_BYTES = 3_000_000;

type Carro = { nome: string; ano: number | null; url: string; preco: string | null };

async function autorizado(req: Request) {
  const chave = req.headers.get("x-cron-secret");
  if (chave) {
    const { data } = await sb.rpc("trafego_cron_ok", { p: chave });
    return data === true ? "agendador" : null;
  }
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data: who } = await sb.auth.getUser(jwt);
  const email = (who?.user?.email || "").toLowerCase();
  if (!email) return null;
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  const p: string[] = t?.perms || [];
  return p.includes("trafego") || p.includes("trafego_lider") || p.includes("acessos") ? email : null;
}

Deno.serve(async (req) => {
  { const o = req.headers.get("origin") || ""; cors["Access-Control-Allow-Origin"] = ORIGENS.includes(o) ? o : ORIGENS[0]; }
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  const quem = await autorizado(req);
  if (!quem) return json({ erro: "Só a equipe de tráfego lê os sites." }, 403);
  const corpo = await req.json().catch(() => ({}));
  let q = sb.from("trafego_estoque_site").select("client_id, tipo, url").eq("ligado", true);
  if (corpo?.cliente_id) q = q.eq("client_id", String(corpo.cliente_id));
  const { data: lojas, error } = await q;
  if (error) return json({ erro: error.message }, 500);
  const inicio = new Date().toISOString();
  const resultado = await Promise.all((lojas || []).map(async (l) => {
    try {
      const carros = await ler(l.tipo, l.url);
      if (!carros.length) throw new Error("Nenhum carro encontrado na página (o site pode ter mudado).");
      await sb.from("trafego_estoque_site").update({ carros, lido_em: new Date().toISOString(), erro: null }).eq("client_id", l.client_id);
      return { cliente: l.client_id, ok: true, carros: carros.length };
    } catch (e) {
      const erro = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      await sb.from("trafego_estoque_site").update({ erro, lido_em: new Date().toISOString() }).eq("client_id", l.client_id);
      return { cliente: l.client_id, ok: false, erro };
    }
  }));
  const ok = resultado.filter((r) => r.ok).length;
  await sb.from("trafego_execucoes").insert({
    robo: "estoque", acao: "site", inicio, fim: new Date().toISOString(), situacao: ok === resultado.length ? "ok" : "parcial",
    itens_ok: ok, itens_erro: resultado.length - ok,
    resumo: (`Sites lidos: ${ok} de ${resultado.length}` + (quem !== "agendador" ? ` · por ${quem}` : "")).slice(0, 500),
    detalhe: { resultado },
  });
  return json({ ok: ok === resultado.length, resultado });
});

// Alguns sites às vezes demoram a responder ao servidor: tenta de novo uma vez
async function buscar(url: string, accept: string): Promise<Response> {
  for (let i = 0; ; i++) {
    try { return await fetch(url, { headers: { "User-Agent": UA, Accept: accept }, signal: AbortSignal.timeout(25_000) }); }
    catch (e) { if (i >= 1) throw new Error("O site não respondeu a tempo."); }
  }
}

async function baixar(url: string): Promise<string> {
  const r = await buscar(url, "text/html,application/json");
  if (!r.ok) throw new Error(`O site respondeu ${r.status} em ${new URL(url).pathname}`);
  const buf = new Uint8Array(await r.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error("Página grande demais.");
  const ct = r.headers.get("content-type") || "";
  let cs = (ct.match(/charset=([\w-]+)/i) || [])[1];
  if (!cs) {
    const ini = new TextDecoder("latin1").decode(buf.slice(0, 4000));
    cs = (ini.match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || "utf-8";
  }
  try { return new TextDecoder(cs.toLowerCase()).decode(buf); } catch { return new TextDecoder().decode(buf); }
}

const ENT: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
const texto = (s: string) =>
  s.replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ").trim();
const anoDe = (s: string) => {
  const m = [...s.matchAll(/(?:^|\D)(19[5-9]\d|20[0-3]\d)(?!\d)/g)].map((x) => +x[1]);
  return m.length ? m[m.length - 1] : null;
};
const mesmoSite = (base: string, href: string) => {
  const u = new URL(href, base);
  if (u.host !== new URL(base).host) throw new Error("Link fora do site da loja.");
  return u.toString();
};

async function ler(tipo: string, url: string): Promise<Carro[]> {
  if (tipo === "autocerto") return lerAutocerto(url);
  if (tipo === "vehica") return lerVehica(url);
  if (tipo === "tz_portfolio") return lerTz(url);
  throw new Error("Tipo de site desconhecido: " + tipo);
}

// AutoCerto: cada carro da lista tem o botão de WhatsApp com "Marca Modelo Ano - Versão - R$ preço <link>"
async function lerAutocerto(url: string): Promise<Carro[]> {
  const html = await baixar(url);
  const vistos = new Map<string, Carro>();
  for (const m of html.matchAll(/text=([^"'&]*?ve%C3%ADculo%3A[^"'&]*)/g)) {
    let t = "";
    try { t = decodeURIComponent(m[1].replace(/\+/g, " ")); } catch { continue; }
    const r = t.match(/ve[ií]culo:\s*[^:]+:\s*(.+?)\s+-\s+(.*?)\s+-\s+R\$\s*([\d.,]+)\s+(https?:\/\/\S+)/);
    if (!r) continue;
    const link = mesmoSite(url, r[4]);
    const nome = `${r[1]} ${r[2]}`.replace(/\s+/g, " ").trim();
    vistos.set(link, { nome, ano: anoDe(r[1]), url: link, preco: "R$ " + r[3] });
  }
  return [...vistos.values()];
}

// WordPress + Vehica: lista pública de carros em /wp-json/wp/v2/cars
async function lerVehica(url: string): Promise<Carro[]> {
  const out: Carro[] = [];
  for (let p = 1; p <= 10; p++) {
    const r = await buscar(`${url.replace(/\/$/, "")}/wp-json/wp/v2/cars?per_page=100&page=${p}&_fields=id,title,link,status`, "application/json");
    if (r.status === 400 && p > 1) break;
    if (!r.ok) throw new Error(`O site respondeu ${r.status} na lista de carros`);
    const lista = await r.json() as { title?: { rendered?: string }; link?: string; status?: string }[];
    for (const c of lista) {
      if (c.status && c.status !== "publish") continue;
      const nome = texto(c.title?.rendered || "");
      if (nome) out.push({ nome, ano: anoDe(nome), url: c.link ? mesmoSite(url, c.link) : url, preco: null });
    }
    if (+(r.headers.get("x-wp-totalpages") || 1) <= p) break;
  }
  return out;
}

// Joomla + TZ Portfolio: lista paginada (?start=10, 20…) e o ano fica na página de cada carro
async function lerTz(url: string): Promise<Carro[]> {
  const base = new URL(url);
  const links = new Map<string, { titulo: string; preco: string | null }>();
  for (let start = 0; start <= 300; start += 10) {
    const html = await baixar(`${url}${url.includes("?") ? "&" : "?"}start=${start}`);
    const antes = links.size;
    const caminho = base.pathname.replace(/\/$/, "");
    const re = new RegExp(`href="(${caminho.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}/[^"/]+/\\d+)"`, "g");
    for (const m of html.matchAll(re)) {
      const link = mesmoSite(url, m[1]);
      if (!links.has(link)) links.set(link, { titulo: "", preco: null });
    }
    if (links.size === antes) break;
  }
  const lista = [...links.keys()];
  const out: Carro[] = [];
  for (let i = 0; i < lista.length; i += 4) {
    const parte = await Promise.all(lista.slice(i, i + 4).map(async (link) => {
      try {
        const html = await baixar(link);
        const titulo = texto((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "");
        const desc = texto((html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i) || [])[1] || "");
        const preco = (texto(html).match(/R\$\s*[\d.]+,\d{2}/) || [])[0] || null;
        const ano = anoDe(titulo) ?? anoDe(desc.slice(0, 200));
        return titulo ? { nome: titulo + (ano && !anoDe(titulo) ? ` ${ano}` : ""), ano, url: link, preco } : null;
      } catch { return null; }
    }));
    for (const c of parte) if (c) out.push(c);
  }
  return out;
}
