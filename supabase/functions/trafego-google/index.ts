// Robô do Google Ads da área de Tráfego. SÓ LÊ o Google Ads; nunca altera campanha.
// Acesso: conta de serviço do Google Cloud (a mesma forma do sistema do gestor), entrando pela conta de administrador (MCC).
//   GOOGLE_ADS_SERVICE_ACCOUNT    = o arquivo JSON da chave da conta de serviço (inteiro, ou em base64)
//   GOOGLE_ADS_LOGIN_CUSTOMER_ID  = o ID da MCC da agência (com ou sem traços)
//   (opcional) GOOGLE_ADS_DEVELOPER_TOKEN, se o Google pedir.
// Os segredos ficam em Supabase > Edge Functions > Secrets, colados pelo dono. Nunca no código nem no chat.
// Quem pode chamar: o agendador do banco (x-cron-secret, conferido no cofre) ou um login Head/Sênior do tráfego ou administrador.
// Ações:
//   { "acao": "testar" }       confere o acesso e compara as contas que a MCC enxerga com as contas Google cadastradas no Core
//   { "acao": "sincronizar" }  números por dia (desde o 1º dia do mês anterior) e hora a hora (ontem e hoje) de cada conta Google
//                              ativa ligada a cliente; grava em trafego_dia e trafego_hora, como o robô do Meta.
//                              { "desde": "aaaa-mm-dd" } busca um período maior.
// Resultado no Google = conversões principais (metrics.conversions), como a coluna "Conversões" do Google Ads.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const VERSAO_API = "v26";
const ESCOPO = "https://www.googleapis.com/auth/adwords";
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

// ---------- acesso ----------
type ContaDeServico = { client_email: string; private_key: string; token_uri?: string };
class ErroGoogle extends Error {}
function contaDeServico(): ContaDeServico | null {
  const bruto = (Deno.env.get("GOOGLE_ADS_SERVICE_ACCOUNT") ?? "").trim();
  if (!bruto) return null;
  try {
    const texto = bruto.startsWith("{") ? bruto : new TextDecoder().decode(Uint8Array.from(atob(bruto), (c) => c.charCodeAt(0)));
    const j = JSON.parse(texto);
    return j.client_email && j.private_key ? j : null;
  } catch { return null; }
}
const soNumeros = (t: unknown) => String(t ?? "").replace(/\D/g, "");
const idMcc = () => soNumeros(Deno.env.get("GOOGLE_ADS_LOGIN_CUSTOMER_ID"));
const b64url = (d: Uint8Array | string) => {
  const bytes = typeof d === "string" ? new TextEncoder().encode(d) : d;
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
// Troca a chave da conta de serviço por um acesso de 1 hora. A chave nunca sai do servidor nem vai para registro.
async function acessoGoogle(sa: ContaDeServico) {
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const chave = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const agora = Math.floor(Date.now() / 1000), aud = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const corpo = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify({ iss: sa.client_email, scope: ESCOPO, aud, iat: agora, exp: agora + 3600 }))}`;
  const ass = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", chave, new TextEncoder().encode(corpo)));
  const r = await fetch(aud, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${corpo}.${b64url(ass)}` }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new ErroGoogle(`O Google recusou a chave do robô (${j.error_description ?? j.error ?? r.status}).`);
  return j.access_token as string;
}
// Consulta GAQL numa conta, sempre entrando pela MCC. Junta as páginas.
async function consultar(acesso: string, conta: string, gaql: string) {
  const out: Record<string, any>[] = [];
  const dev = (Deno.env.get("GOOGLE_ADS_DEVELOPER_TOKEN") ?? "").trim();
  let pagina: string | undefined;
  do {
    const r = await fetch(`https://googleads.googleapis.com/${VERSAO_API}/customers/${conta}/googleAds:search`, {
      method: "POST",
      headers: { Authorization: `Bearer ${acesso}`, "login-customer-id": idMcc(), "Content-Type": "application/json", ...(dev ? { "developer-token": dev } : {}) },
      body: JSON.stringify(pagina ? { query: gaql, pageToken: pagina } : { query: gaql }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const det = j?.error?.details?.[0]?.errors?.[0];
      const motivo = det ? `${Object.values(det.errorCode ?? {})[0] ?? ""} ${det.message ?? ""}`.trim() : j?.error?.message;
      throw new ErroGoogle(String(motivo || `Código ${r.status}`).slice(0, 300));
    }
    out.push(...(j.results ?? []));
    pagina = j.nextPageToken;
  } while (pagina);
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

// ---------- datas e números ----------
const hojeSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const somarDias = (dia: string, n: number) => { const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const r2 = (n: number) => Math.round(n * 100) / 100;
const reais = (micros: unknown) => r2(Number(micros ?? 0) / 1e6);
const SITUACAO: Record<string, string> = { ENABLED: "Ativa", CANCELED: "Cancelada", SUSPENDED: "Suspensa", CLOSED: "Fechada" };
const TEMPO_MAXIMO_MS = 100_000;
async function emParalelo<T>(itens: T[], n: number, tarefa: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => { while (i < itens.length) await tarefa(itens[i++]); }));
}
type Conta = { id: string; conta_id: string; nome: string; client_id: string };

// ---------- testar ----------
async function testar(acesso: string) {
  const mcc = idMcc();
  const linhas = await consultar(acesso, mcc,
    "SELECT customer_client.id, customer_client.descriptive_name, customer_client.status, customer_client.manager FROM customer_client WHERE customer_client.level = 1");
  const vistas = new Map<string, { nome: string; status: string }>();
  for (const l of linhas) {
    const c = l.customerClient ?? {};
    if (c.manager) continue;
    vistas.set(soNumeros(c.id), { nome: c.descriptiveName ?? "", status: c.status ?? "" });
  }
  const { data: nossas, error } = await sb.from("trafego_contas").select("conta_id,nome,ativa,client_id,clients(name)").eq("plataforma", "google");
  if (error) throw error;
  const doCore = new Set((nossas || []).map((c: any) => soNumeros(c.conta_id)));
  const ativas = (nossas || []).filter((c: any) => c.ativa && c.client_id);
  return {
    mcc_ok: true,
    contas_na_mcc: vistas.size,
    contas_google_no_core: (nossas || []).length,
    ativas_no_core: ativas.length,
    ativas_que_a_mcc_enxerga: ativas.filter((c: any) => vistas.has(soNumeros(c.conta_id))).length,
    ativas_fora_da_mcc: ativas.filter((c: any) => !vistas.has(soNumeros(c.conta_id))).map((c: any) => `${c.clients?.name ?? c.nome} [${c.conta_id}]`),
    na_mcc_sem_cadastro: [...vistas.entries()].filter(([id]) => !doCore.has(id)).map(([id, v]) => `${v.nome} [${id}] · ${v.status}`),
  };
}

// ---------- sincronizar ----------
async function lerConta(acesso: string, c: Conta, desde: string, hoje: string, agora: string) {
  const id = soNumeros(c.conta_id);
  // 1) por dia
  const dias = await consultar(acesso, id,
    `SELECT segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions FROM customer WHERE segments.date BETWEEN '${desde}' AND '${hoje}'`);
  const linhas = dias.filter((d) => d.segments?.date).map((d) => ({
    conta: c.id, dia: d.segments.date, campanha_id: "", gasto: reais(d.metrics?.costMicros),
    impressoes: Number(d.metrics?.impressions ?? 0), cliques: Number(d.metrics?.clicks ?? 0),
    resultados: r2(Number(d.metrics?.conversions ?? 0)), tipo_resultado: "conversoes", acoes: {}, atualizado_em: agora,
  }));
  const { error: e1 } = await sb.from("trafego_dia").delete().eq("conta", c.id).eq("campanha_id", "").gte("dia", desde);
  if (e1) throw new Error(`apagar dias: ${e1.message}`);
  if (linhas.length) {
    const { error } = await sb.from("trafego_dia").insert(linhas);
    if (error) throw new Error(`gravar dias: ${error.message}`);
  }
  // 2) ontem e hoje, hora a hora (falha aqui não derruba a conta)
  try {
    const ontem = somarDias(hoje, -1);
    const horas = await consultar(acesso, id,
      `SELECT segments.date, segments.hour, metrics.cost_micros, metrics.conversions FROM customer WHERE segments.date BETWEEN '${ontem}' AND '${hoje}'`);
    const hs = horas.map((h) => ({ conta: c.id, dia: h.segments?.date, hora: Number(h.segments?.hour), gasto: reais(h.metrics?.costMicros), resultados: r2(Number(h.metrics?.conversions ?? 0)) }))
      .filter((h) => h.dia && Number.isInteger(h.hora) && h.hora >= 0 && h.hora <= 23 && (h.gasto > 0 || h.resultados > 0));
    await sb.from("trafego_hora").delete().eq("conta", c.id).gte("dia", ontem);
    if (hs.length) await sb.from("trafego_hora").insert(hs);
    await sb.from("trafego_hora").delete().eq("conta", c.id).lt("dia", somarDias(hoje, -2));
  } catch { /* tenta na próxima */ }
  // 3) situação da conta
  const upd: Record<string, unknown> = { numeros_em: agora };
  try {
    const [x] = await consultar(acesso, id, "SELECT customer.status, customer.currency_code FROM customer");
    if (x?.customer?.status) upd.situacao = SITUACAO[x.customer.status] || x.customer.status;
    if (x?.customer?.currencyCode) upd.moeda = x.customer.currencyCode;
  } catch { /* tenta na próxima */ }
  await sb.from("trafego_contas").update(upd).eq("id", c.id);
}
async function sincronizar(acesso: string, b: Record<string, any>) {
  const hoje = hojeSP(), agora = new Date().toISOString();
  const m = new Date(`${hoje.slice(0, 7)}-01T12:00:00Z`); m.setUTCMonth(m.getUTCMonth() - 1);
  const desde = typeof b.desde === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.desde) && b.desde < hoje ? b.desde : m.toISOString().slice(0, 10);
  const { data: lista, error } = await sb.from("trafego_contas").select("id,conta_id,client_id,nome")
    .eq("plataforma", "google").eq("ativa", true).not("client_id", "is", null)
    .not("finalidade", "in", "(so_social,ignorada)").order("numeros_em", { ascending: true, nullsFirst: true });
  if (error) throw error;
  const inicio = Date.now();
  const r = { desde, contas: (lista || []).length, ok: 0, pendentes: 0, erros: [] as string[] };
  await emParalelo((lista || []) as Conta[], 5, async (c) => {
    if (Date.now() - inicio > TEMPO_MAXIMO_MS) { r.pendentes++; return; }
    try { await lerConta(acesso, c, desde, hoje, agora); r.ok++; }
    catch (e) { r.erros.push(`${c.nome}: ${(e as Error).message}`.slice(0, 300)); }
  });
  return r;
}

Deno.serve(async (req) => {
  { const o = req.headers.get("origin") || ""; cors["Access-Control-Allow-Origin"] = ORIGENS.includes(o) ? o : ORIGENS[0]; }
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  const quem = await autorizado(req);
  if (!quem) return json({ erro: "Sem permissão." }, 403);
  const b = await req.json().catch(() => ({}));
  const { data: ex } = await sb.from("trafego_execucoes").insert({ robo: "google", acao: String(b.acao || "") }).select("id").single();
  const fim = (situacao: string, resumo: unknown) => {
    const x = (resumo ?? {}) as Record<string, any>;
    return sb.from("trafego_execucoes").update({
      fim: new Date().toISOString(), situacao, erros: resumo, resumo: `por ${quem}`,
      ...(typeof x.ok === "number" ? { itens_ok: x.ok, itens_erro: x.erros?.length || 0 } : {}),
    }).eq("id", ex?.id);
  };
  try {
    const sa = contaDeServico();
    if (!sa || !idMcc()) {
      const falta = [!sa && "GOOGLE_ADS_SERVICE_ACCOUNT", !idMcc() && "GOOGLE_ADS_LOGIN_CUSTOMER_ID"].filter(Boolean).join(" e ");
      await fim("erro", { erro: `Falta ${falta} nos Secrets do Core.` });
      return json({ erro: `Falta ${falta} nos Secrets do Core.` }, 412);
    }
    const acesso = await acessoGoogle(sa);
    let r: Record<string, any>;
    switch (b.acao) {
      case "testar": r = await testar(acesso); break;
      case "sincronizar": r = await sincronizar(acesso, b); break;
      default: await fim("erro", { erro: "ação desconhecida" }); return json({ erro: "Ação desconhecida." }, 400);
    }
    await fim(r.erros?.length || r.pendentes ? "parcial" : "ok", r);
    return json(r);
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    await fim("erro", { erro: msg });
    return json({ erro: msg }, 500);
  }
});
