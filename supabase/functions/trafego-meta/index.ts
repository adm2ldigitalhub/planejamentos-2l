// Robô do Meta Ads da área de Tráfego. SÓ LÊ o Meta; nunca altera campanha.
// Tokens: segredos que começam com META_ACCESS_TOKEN (Supabase > Edge Functions > Secrets).
//   META_ACCESS_TOKEN = BM principal; META_ACCESS_TOKEN_DUQUE, META_ACCESS_TOKEN_2L = BMs à parte.
// Quem pode chamar: o agendador do banco (cabeçalho x-cron-secret, conferido no cofre)
// ou um login com a permissão "Tráfego (Head/Sênior)" ou de administrador.
// Publicado com verify_jwt = false porque o agendador não tem login; a checagem é feita aqui.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const API = "https://graph.facebook.com/v24.0";
const cors = {
  "Access-Control-Allow-Origin": "https://core.2ldigitalhub.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Token = { nome: string; rotulo: string; token: string };
function tokens(): Token[] {
  return Object.entries(Deno.env.toObject())
    .filter(([n, v]) => n.startsWith("META_ACCESS_TOKEN") && v.trim())
    .map(([n, v]) => {
      const resto = n.replace(/^META_ACCESS_TOKEN_?/, "");
      return { nome: n, rotulo: resto ? resto.replace(/_/g, " ") : "Principal", token: v.trim() };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

class ErroMeta extends Error {}
// GET na API do Meta seguindo as páginas. O token vai no cabeçalho, nunca na URL nem em registro.
async function ler(token: string, caminho: string, params: Record<string, string> = {}, maxPaginas = 50) {
  const out: Record<string, any>[] = [];
  let url: string | null = `${API}/${caminho}?${new URLSearchParams(params)}`;
  for (let p = 0; url && p < maxPaginas; p++) {
    const r: Response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j?.error) throw new ErroMeta(String(j?.error?.message || `Código ${r.status}`).slice(0, 300));
    if (!Array.isArray(j.data)) return [j];
    out.push(...j.data);
    url = j.paging?.next ?? null;
  }
  return out;
}

const SITUACAO: Record<number, string> = {
  1: "Ativa", 2: "Desativada", 3: "Pagamento pendente", 7: "Em análise de risco", 8: "Aguardando acerto",
  9: "Em período de carência", 100: "Fechamento pendente", 101: "Fechada",
};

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

// Ação "contas": que contas cada token enxerga, comparadas com as contas dos clientes.
// Atualiza só o nome da BM e a situação das contas que já existem. Não cria nem apaga nada.
async function contas() {
  const porConta = new Map<string, { bm: string; token: string; situacao: string; nome: string }>();
  const resumoTokens: Record<string, unknown>[] = [];
  for (const t of tokens()) {
    try {
      const [eu] = await ler(t.token, "me", { fields: "name" });
      const lista = await ler(t.token, "me/adaccounts", { fields: "account_id,name,account_status,business{name}", limit: "200" });
      for (const c of lista) {
        if (!porConta.has(c.account_id)) {
          porConta.set(c.account_id, { bm: c.business?.name || "", token: t.rotulo, situacao: SITUACAO[c.account_status] || `Situação ${c.account_status}`, nome: c.name });
        }
      }
      resumoTokens.push({ segredo: t.nome, robo: eu?.name || "", contas: lista.length });
    } catch (e) {
      resumoTokens.push({ segredo: t.nome, erro: (e as Error).message });
    }
  }
  const { data: nossas, error } = await sb.from("trafego_contas").select("id,conta_id,nome,ativa,client_id,clients(name)").eq("plataforma", "meta");
  if (error) throw error;
  const naoVistas: string[] = [];
  let vistas = 0;
  const conhecidas = new Set<string>();
  for (const c of nossas || []) {
    conhecidas.add(c.conta_id);
    const v = porConta.get(c.conta_id);
    if (!v) { if (c.ativa) naoVistas.push(`${c.nome} (${(c as any).clients?.name || "sem cliente"})`); continue; }
    vistas++;
    await sb.from("trafego_contas").update({ bm: v.bm ? `${v.bm} · ${v.token}` : v.token, situacao: v.situacao, atualizado_em: new Date().toISOString() }).eq("id", c.id);
  }
  const novas = [...porConta.entries()].filter(([id]) => !conhecidas.has(id)).map(([id, v]) => `${v.nome} [${id}] · ${v.bm || v.token} · ${v.situacao}`);
  return { tokens: resumoTokens, contas_meta_no_core: (nossas || []).length, vistas, ativas_nao_vistas: naoVistas, novas_nao_cadastradas: novas };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  const quem = await autorizado(req);
  if (!quem) return json({ erro: "Sem permissão." }, 403);
  const b = await req.json().catch(() => ({}));
  const { data: ex } = await sb.from("trafego_execucoes").insert({ robo: "meta", acao: String(b.acao || "") }).select("id").single();
  const fim = (situacao: string, resumo: unknown) =>
    sb.from("trafego_execucoes").update({ fim: new Date().toISOString(), situacao, erros: resumo, resumo: `por ${quem}` }).eq("id", ex?.id);
  try {
    if (tokens().length === 0) { await fim("erro", { erro: "Nenhum META_ACCESS_TOKEN nos Secrets." }); return json({ erro: "Nenhum token do Meta nos Secrets." }, 412); }
    let r: unknown;
    switch (b.acao) {
      case "contas": r = await contas(); break;
      default: await fim("erro", { erro: "ação desconhecida" }); return json({ erro: "Ação desconhecida." }, 400);
    }
    await fim("ok", r);
    return json(r);
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    await fim("erro", { erro: msg });
    return json({ erro: msg }, 500);
  }
});
