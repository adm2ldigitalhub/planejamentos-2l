// Robô do catálogo de veículos (agente Estoque) da área de Tráfego.
// Por enquanto SÓ LÊ: ação "permissoes" confere, para cada token do Meta, se ele tem permissão de catálogo
// (catalog_management) e quais catálogos as BMs já têm. Não cria nem altera nada.
// Tokens: META_CATALOGO_TOKEN (catálogo) e os META_ACCESS_TOKEN* de leitura. O token vai só no cabeçalho.
// Quem pode chamar: o agendador do banco (x-cron-secret, conferido no cofre) ou login "Tráfego (Head/Sênior)"/administrador.
// Publicado com verify_jwt = false porque o agendador não tem login; a checagem é feita aqui.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const API = "https://graph.facebook.com/v24.0";
const ORIGENS = ["https://auria.2ldigitalhub.com"];
const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": ORIGENS[0],
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Token = { rotulo: string; token: string };
// Token do catálogo (META_CATALOGO_TOKEN, usuário do sistema "AURIA ESTEIRA" com catalog_management).
// Os META_ACCESS_TOKEN* são os de leitura das campanhas; entram só na conferência de permissões.
function tokens(): Token[] {
  const cat = (Deno.env.get("META_CATALOGO_TOKEN") || "").trim();
  const leitura = Object.entries(Deno.env.toObject())
    .filter(([n, v]) => n.startsWith("META_ACCESS_TOKEN") && v.trim())
    .map(([n, v]) => {
      const resto = n.replace(/^META_ACCESS_TOKEN_?/, "");
      return { rotulo: resto ? resto.replace(/_/g, " ") : "Principal", token: v.trim() };
    })
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo));
  return [...(cat ? [{ rotulo: "CATALOGO", token: cat }] : []), ...leitura];
}

async function ler(token: string, caminho: string, params: Record<string, string> = {}, maxPaginas = 10) {
  const out: Record<string, any>[] = [];
  let url: string | null = `${API}/${caminho}?${new URLSearchParams(params)}`;
  for (let p = 0; url && p < maxPaginas; p++) {
    const r: Response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j?.error) throw new Error(String(j?.error?.message || `Código ${r.status}`).slice(0, 300));
    if (!Array.isArray(j.data)) return [j];
    out.push(...j.data);
    url = j.paging?.next ?? null;
  }
  return out;
}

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
  return p.includes("trafego_lider") || p.includes("acessos") ? email : null;
}

// Para cada token: quem é, que permissões tem e que catálogos as BMs dele já têm.
async function permissoes() {
  const saida: Record<string, unknown>[] = [];
  for (const t of tokens()) {
    const r: Record<string, unknown> = { token: t.rotulo };
    try {
      const [eu] = await ler(t.token, "me", { fields: "id,name" });
      r.usuario = eu?.name || eu?.id;
      const perms = await ler(t.token, "me/permissions");
      r.concedidas = perms.filter((p) => p.status === "granted").map((p) => p.permission);
      r.catalogo = (r.concedidas as string[]).includes("catalog_management");
      if (eu?.id) {
        try {
          const cats = await ler(t.token, `${eu.id}/assigned_product_catalogs`, { fields: "id,name,vertical,product_count,business{id,name}", limit: "100" });
          r.catalogos_atribuidos = cats.map((c) => ({ id: c.id, nome: c.name, tipo: c.vertical, itens: c.product_count, bm: c.business?.name, bm_id: c.business?.id }));
        } catch (e) { r.erro_catalogos = (e as Error).message; }
      }
      try {
        const bms = await ler(t.token, "me/businesses", { fields: "id,name", limit: "100" });
        r.bms = [];
        for (const b of bms.slice(0, 20)) {
          const x: Record<string, unknown> = { bm: b.name };
          try {
            const cats = await ler(t.token, `${b.id}/owned_product_catalogs`, { fields: "id,name,vertical,product_count", limit: "100" });
            x.catalogos = cats.map((c) => ({ id: c.id, nome: c.name, tipo: c.vertical, itens: c.product_count }));
          } catch (e) { x.erro = (e as Error).message; }
          (r.bms as unknown[]).push(x);
        }
      } catch (e) { r.erro_bms = (e as Error).message; }
    } catch (e) { r.erro = (e as Error).message; }
    saida.push(r);
  }
  return { tokens: saida };
}

Deno.serve(async (req) => {
  { const o = req.headers.get("origin") || ""; cors["Access-Control-Allow-Origin"] = ORIGENS.includes(o) ? o : ORIGENS[0]; }
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  const quem = await autorizado(req);
  if (!quem) return json({ erro: "Sem permissão." }, 403);
  const b = await req.json().catch(() => ({}));
  const { data: ex } = await sb.from("trafego_execucoes").insert({ robo: "catalogo", acao: String(b.acao || "") }).select("id").single();
  const fim = (situacao: string, r: unknown) =>
    sb.from("trafego_execucoes").update({ fim: new Date().toISOString(), situacao, erros: r, resumo: `por ${quem}` }).eq("id", ex?.id);
  try {
    if (!tokens().length) { await fim("erro", { erro: "Nenhum META_ACCESS_TOKEN nos Secrets." }); return json({ erro: "Nenhum token do Meta." }, 412); }
    if (b.acao !== "permissoes") { await fim("erro", { erro: "ação desconhecida" }); return json({ erro: "Ação desconhecida." }, 400); }
    const r = await permissoes();
    await fim("ok", r);
    return json(r);
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    await fim("erro", { erro: msg });
    return json({ erro: msg }, 500);
  }
});
