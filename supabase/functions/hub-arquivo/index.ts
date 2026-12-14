// Cópia de segurança do sistema do gestor de tráfego (2L Hub) dentro do Core. SÓ LÊ o Hub; nunca altera nada lá.
// Chave: segredo HUB_SERVICE_KEY (Supabase do Core > Edge Functions > Secrets), colado pelo dono. Nunca vai para código nem chat.
// Guarda cada linha em public.hub_arquivo (tabela, dados) com o dia da cópia (lote). Rodar de novo no mesmo dia substitui a cópia daquele dia.
// Fica de fora: tabelas de senhas/acessos/configuração e qualquer coluna com nome de senha, token, segredo ou chave.
// Quem pode chamar: o banco (x-cron-secret, como os robôs do tráfego) ou um login de administrador.
// Corpo: { "tabelas": ["clientes", ...] } (opcional; sem isso copia todas). Responde quantas linhas de cada tabela.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const HUB = "https://siqussfgajgsgcdcxygu.supabase.co";
const FORA = new Set(["acessos_internos", "acessos_senhas_log", "cliente_acessos", "configuracoes", "cs_config", "pedidos_acesso", "tutoriais_vistos", "midia_objetos"]);
const COLUNA_SENSIVEL = /senha|password|token|secret|segredo|chave|api_key|apikey/i;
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

async function autorizado(req: Request) {
  const chave = req.headers.get("x-cron-secret");
  if (chave) {
    const { data } = await sb.rpc("trafego_cron_ok", { p: chave });
    return data === true;
  }
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return false;
  const { data: who } = await sb.auth.getUser(jwt);
  const email = (who?.user?.email || "").toLowerCase();
  if (!email) return false;
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  return (t?.perms || []).includes("acessos");
}

function hubHeaders(key: string, extra: Record<string, string> = {}) {
  return { apikey: key, Authorization: `Bearer ${key}`, ...extra };
}
async function tabelasDoHub(key: string): Promise<string[]> {
  const r = await fetch(`${HUB}/rest/v1/`, { headers: hubHeaders(key, { Accept: "application/openapi+json" }) });
  if (!r.ok) throw new Error(`Hub respondeu ${r.status} ao listar as tabelas`);
  const j = await r.json();
  return Object.keys(j.definitions || {}).filter((t) => !FORA.has(t)).sort();
}
async function lerTabela(key: string, tabela: string) {
  const out: Record<string, unknown>[] = [];
  for (let de = 0; ; de += 1000) {
    const r = await fetch(`${HUB}/rest/v1/${encodeURIComponent(tabela)}?select=*`, {
      headers: hubHeaders(key, { "Range-Unit": "items", Range: `${de}-${de + 999}` }),
    });
    if (!r.ok && r.status !== 206) throw new Error(`Hub respondeu ${r.status} em ${tabela}`);
    const lote = (await r.json()) as Record<string, unknown>[];
    for (const l of lote) {
      for (const c of Object.keys(l)) if (COLUNA_SENSIVEL.test(c)) delete l[c];
      out.push(l);
    }
    if (lote.length < 1000) break;
  }
  return out;
}

Deno.serve(async (req) => {
  { const o = req.headers.get("origin") || ""; cors["Access-Control-Allow-Origin"] = ORIGENS.includes(o) ? o : ORIGENS[0]; }
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await autorizado(req))) return json({ erro: "sem permissão" }, 403);
  const key = (Deno.env.get("HUB_SERVICE_KEY") || "").trim();
  if (!key) return json({ erro: "Falta o segredo HUB_SERVICE_KEY no Core." }, 400);
  const body = await req.json().catch(() => ({}));
  const lote = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const inicio = Date.now();
  try {
    const todas = await tabelasDoHub(key);
    const pedidas: string[] = Array.isArray(body.tabelas) ? body.tabelas.filter((t: string) => todas.includes(t)) : todas;
    const feitas: Record<string, number> = {}, faltam: string[] = [];
    for (const t of pedidas) {
      if (Date.now() - inicio > 110_000) { faltam.push(t); continue; }   // perto do limite: o resto fica para a próxima chamada
      const linhas = await lerTabela(key, t);
      await sb.from("hub_arquivo").delete().eq("lote", lote).eq("tabela", t);
      for (let i = 0; i < linhas.length; i += 500) {
        const { error } = await sb.from("hub_arquivo").insert(linhas.slice(i, i + 500).map((d) => ({ lote, tabela: t, dados: d })));
        if (error) throw new Error(`Core: ${error.message} (${t})`);
      }
      feitas[t] = linhas.length;
    }
    await sb.from("hub_arquivo_log").insert({ lote, tabelas: feitas, faltam });
    return json({ lote, feitas, faltam, todas: todas.length });
  } catch (e) {
    return json({ erro: String((e as Error).message || e).slice(0, 300) }, 500);
  }
});
