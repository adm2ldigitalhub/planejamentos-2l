// Robô do Google Ads da área de Tráfego. SÓ LÊ o Google Ads; nunca altera campanha.
// Acesso: conta de serviço do Google Cloud (a mesma forma do sistema do gestor), entrando pela conta de administrador (MCC).
//   GOOGLE_ADS_SERVICE_ACCOUNT    = o arquivo JSON da chave da conta de serviço (inteiro, ou em base64)
//   GOOGLE_ADS_LOGIN_CUSTOMER_ID  = o ID da MCC da agência (com ou sem traços)
//   (opcional) GOOGLE_ADS_DEVELOPER_TOKEN, se o Google pedir.
// Os segredos ficam em Supabase > Edge Functions > Secrets, colados pelo dono. Nunca no código nem no chat.
// Quem pode chamar: o agendador do banco (x-cron-secret, conferido no cofre) ou um login Head/Sênior do tráfego ou administrador.
// Ações:
//   { "acao": "testar" }       confere o acesso e compara as contas que a MCC enxerga com as contas Google cadastradas na AURIA
//   { "acao": "sincronizar" }  números por dia (desde o 1º dia do mês anterior) e hora a hora (ontem e hoje) de cada conta Google
//                              ativa ligada a cliente; grava em trafego_dia e trafego_hora, como o robô do Meta.
//                              { "desde": "aaaa-mm-dd" } busca um período maior.
//   { "acao": "estrutura" }    campanhas, grupos de anúncio e anúncios ativos de cada conta, com orçamento e situação, e o desempenho
//                              (campanha por dia em 14 dias; grupo e anúncio somados em 7 dias, e anúncio também nos 7 anteriores).
//                              Grava em trafego_objetos e trafego_desempenho com plataforma "google", no mesmo formato do Meta
//                              (grupo de anúncio = nível "conjunto"). Pula as contas já lidas hoje ({ "todas": true } relê tudo;
//                              { "conta": "123-456-7890" } lê só uma conta, para teste).
//   { "acao": "termos" }       termos de pesquisa (o que a pessoa digitou) com clique nos últimos 30 dias, por grupo e palavra-chave,
//                              em trafego_termos (base para sugerir palavras negativas). Mesmas opções "todas" e "conta".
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
// o sistema (AURIA) abre em auria.2ldigitalhub.com
const ORIGENS = ["https://auria.2ldigitalhub.com"];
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
  const daAuria = new Set((nossas || []).map((c: any) => soNumeros(c.conta_id)));
  const ativas = (nossas || []).filter((c: any) => c.ativa && c.client_id);
  return {
    mcc_ok: true,
    contas_na_mcc: vistas.size,
    contas_google_na_auria: (nossas || []).length,
    ativas_na_auria: ativas.length,
    ativas_que_a_mcc_enxerga: ativas.filter((c: any) => vistas.has(soNumeros(c.conta_id))).length,
    ativas_fora_da_mcc: ativas.filter((c: any) => !vistas.has(soNumeros(c.conta_id))).map((c: any) => `${c.clients?.name ?? c.nome} [${c.conta_id}]`),
    na_mcc_sem_cadastro: [...vistas.entries()].filter(([id]) => !daAuria.has(id)).map(([id, v]) => `${v.nome} [${id}] · ${v.status}`),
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

// ---------- estrutura (campanhas, grupos e anúncios; SÓ LEITURA) ----------
// Mesmo vocabulário do Meta para os agentes: ENABLED vira ACTIVE; anúncio reprovado vira DISAPPROVED.
const EFETIVA: Record<string, string> = { ENABLED: "ACTIVE", PAUSED: "PAUSED", REMOVED: "DELETED" };
const efetiva = (st: unknown, aprovacao?: unknown) =>
  aprovacao === "DISAPPROVED" ? "DISAPPROVED" : (EFETIVA[String(st ?? "")] ?? (String(st ?? "") || null));
async function emPartes(tabela: string, linhas: Record<string, unknown>[], onConflict: string) {
  for (let i = 0; i < linhas.length; i += 500) {
    const { error } = await sb.from(tabela).upsert(linhas.slice(i, i + 500), { onConflict });
    if (error) throw new Error(`gravar ${tabela}: ${error.message}`);
  }
}
async function lerEstrutura(acesso: string, c: Conta, agora: string, hoje: string) {
  const id = soNumeros(c.conta_id), ontem = somarDias(hoje, -1);
  const j7 = somarDias(hoje, -7), j14 = somarDias(hoje, -14), fimAnt = somarDias(j7, -1);
  const entre = (a: string, b: string) => `segments.date BETWEEN '${a}' AND '${b}'`;
  const M = "metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value";
  const [camp, grupos, anuncios, campDia, grupo7, anun7, anunAnt] = await Promise.all([
    consultar(acesso, id, `SELECT campaign.id, campaign.name, campaign.status, campaign.primary_status, campaign.advertising_channel_type,
      campaign.bidding_strategy_type, campaign_budget.amount_micros, campaign_budget.explicitly_shared
      FROM campaign WHERE campaign.status IN ('ENABLED','PAUSED')`),
    consultar(acesso, id, `SELECT ad_group.id, ad_group.name, ad_group.status, ad_group.type, ad_group.cpc_bid_micros, campaign.id
      FROM ad_group WHERE ad_group.status = 'ENABLED' AND campaign.status = 'ENABLED'`),
    consultar(acesso, id, `SELECT ad_group_ad.ad.id, ad_group_ad.ad.name, ad_group_ad.ad.type, ad_group_ad.status,
      ad_group_ad.policy_summary.approval_status, ad_group.id, campaign.id
      FROM ad_group_ad WHERE ad_group_ad.status = 'ENABLED' AND ad_group.status = 'ENABLED' AND campaign.status = 'ENABLED'`),
    consultar(acesso, id, `SELECT campaign.id, segments.date, ${M}, metrics.search_impression_share, metrics.search_budget_lost_impression_share
      FROM campaign WHERE ${entre(j14, ontem)}`),
    consultar(acesso, id, `SELECT ad_group.id, ${M} FROM ad_group WHERE ${entre(j7, ontem)}`),
    consultar(acesso, id, `SELECT ad_group.id, ad_group_ad.ad.id, ${M} FROM ad_group_ad WHERE ${entre(j7, ontem)}`),
    consultar(acesso, id, `SELECT ad_group.id, ad_group_ad.ad.id, ${M} FROM ad_group_ad WHERE ${entre(j14, fimAnt)}`),
  ]);
  const base = { plataforma: "google", client_id: c.client_id, conta_id: id, visto_em: agora };
  const idAnuncio = (l: any) => `${l.adGroup?.id}~${l.adGroupAd?.ad?.id}`; // o mesmo anúncio pode estar em vários grupos
  const objetos: Record<string, unknown>[] = [
    ...camp.map((l) => ({ ...base, nivel: "campanha", objeto_id: String(l.campaign.id), pai_id: null, campanha_id: String(l.campaign.id),
      nome: l.campaign.name ?? null, situacao: l.campaign.status ?? null, situacao_efetiva: efetiva(l.campaign.status),
      objetivo: l.campaign.advertisingChannelType ?? null,
      orcamento_diario: l.campaignBudget?.amountMicros ? reais(l.campaignBudget.amountMicros) : null, orcamento_total: null,
      estrategia_lance: l.campaign.biddingStrategyType ?? null,
      detalhe: { situacao_google: l.campaign.primaryStatus ?? null, orcamento_compartilhado: !!l.campaignBudget?.explicitlyShared } })),
    ...grupos.map((l) => ({ ...base, nivel: "conjunto", objeto_id: String(l.adGroup.id), pai_id: String(l.campaign.id), campanha_id: String(l.campaign.id),
      nome: l.adGroup.name ?? null, situacao: l.adGroup.status ?? null, situacao_efetiva: efetiva(l.adGroup.status),
      objetivo: l.adGroup.type ?? null, orcamento_diario: null, orcamento_total: null, estrategia_lance: null,
      detalhe: { lance_cpc: l.adGroup.cpcBidMicros ? reais(l.adGroup.cpcBidMicros) : null } })),
    ...anuncios.map((l) => ({ ...base, nivel: "anuncio", objeto_id: idAnuncio(l), pai_id: String(l.adGroup.id), campanha_id: String(l.campaign.id),
      nome: l.adGroupAd?.ad?.name ?? null, situacao: l.adGroupAd?.status ?? null,
      situacao_efetiva: efetiva(l.adGroupAd?.status, l.adGroupAd?.policySummary?.approvalStatus),
      objetivo: null, orcamento_diario: null, orcamento_total: null, estrategia_lance: null,
      detalhe: { tipo: l.adGroupAd?.ad?.type ?? null, aprovacao: l.adGroupAd?.policySummary?.approvalStatus ?? null } })),
  ];
  const linha = (nivel: string, oid: string, ini: string, fim: string, m: any, extra: Record<string, unknown> = {}) => ({
    plataforma: "google", client_id: c.client_id, conta_id: id, nivel, objeto_id: oid, data_inicio: ini, data_fim: fim,
    gasto: reais(m?.costMicros), impressoes: Number(m?.impressions ?? 0), cliques: Number(m?.clicks ?? 0),
    resultados: r2(Number(m?.conversions ?? 0)),
    detalhe: { conversoes: r2(Number(m?.conversions ?? 0)), valor_conversoes: r2(Number(m?.conversionsValue ?? 0)), ...extra },
    buscado_em: agora,
  });
  const comGasto = (m: any) => Number(m?.costMicros ?? 0) > 0 || Number(m?.impressions ?? 0) > 0;
  const desempenho = [
    ...campDia.filter((l) => l.segments?.date && comGasto(l.metrics)).map((l) => linha("campanha", String(l.campaign.id), l.segments.date, l.segments.date, l.metrics, {
      parcela_impressoes: l.metrics?.searchImpressionShare ?? null, perdida_orcamento: l.metrics?.searchBudgetLostImpressionShare ?? null })),
    ...grupo7.filter((l) => comGasto(l.metrics)).map((l) => linha("conjunto", String(l.adGroup.id), j7, ontem, l.metrics)),
    ...anun7.filter((l) => comGasto(l.metrics)).map((l) => linha("anuncio", idAnuncio(l), j7, ontem, l.metrics)),
    ...anunAnt.filter((l) => comGasto(l.metrics)).map((l) => linha("anuncio", idAnuncio(l), j14, fimAnt, l.metrics)),
  ];
  await emPartes("trafego_objetos", objetos, "plataforma,nivel,objeto_id");
  await emPartes("trafego_desempenho", desempenho, "plataforma,nivel,objeto_id,data_inicio,data_fim");
  // O que não apareceu nesta leitura saiu da conta, foi removido ou pausado (grupos e anúncios só entram ativos)
  await sb.from("trafego_objetos").update({ situacao_efetiva: "FORA_DA_LEITURA" })
    .eq("plataforma", "google").eq("conta_id", id).lt("visto_em", agora);
  await sb.from("trafego_desempenho").delete().eq("plataforma", "google").eq("conta_id", id).eq("nivel", "conjunto").neq("data_inicio", j7);
  await sb.from("trafego_desempenho").delete().eq("plataforma", "google").eq("conta_id", id).eq("nivel", "anuncio")
    .not("data_inicio", "in", `(${j7},${j14})`);
  await sb.from("trafego_desempenho").delete().eq("plataforma", "google").eq("conta_id", id).eq("nivel", "campanha").lt("data_inicio", somarDias(hoje, -90));
  await sb.from("trafego_contas").update({ estrutura_em: agora }).eq("id", c.id);
  return { campanhas: camp.length, grupos: grupos.length, anuncios: anuncios.length };
}
async function estrutura(acesso: string, b: Record<string, any>) {
  const hoje = hojeSP(), agora = new Date().toISOString();
  const { data: lista, error } = await sb.from("trafego_contas").select("id,conta_id,client_id,nome,estrutura_em")
    .eq("plataforma", "google").eq("ativa", true).not("client_id", "is", null)
    .not("finalidade", "in", "(so_social,ignorada)").order("estrutura_em", { ascending: true, nullsFirst: true });
  if (error) throw error;
  const so = soNumeros(b.conta);
  const fila = (lista || []).filter((c: any) => so ? soNumeros(c.conta_id) === so
    : b.todas || !c.estrutura_em || new Date(c.estrutura_em).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) !== hoje);
  const inicio = Date.now();
  const r = { contas: fila.length, ok: 0, pendentes: 0, campanhas: 0, grupos: 0, anuncios: 0, erros: [] as string[] };
  await emParalelo(fila as Conta[], 4, async (c) => {
    if (Date.now() - inicio > TEMPO_MAXIMO_MS) { r.pendentes++; return; }
    try { const x = await lerEstrutura(acesso, c, agora, hoje); r.ok++; r.campanhas += x.campanhas; r.grupos += x.grupos; r.anuncios += x.anuncios; }
    catch (e) { r.erros.push(`${c.nome}: ${(e as Error).message}`.slice(0, 300)); }
  });
  return r;
}

// ---------- termos de pesquisa (o que a pessoa digitou antes de clicar; SÓ LEITURA) ----------
// Últimos 30 dias até ontem, só termos com clique (sem clique não há custo). Base para sugerir palavras negativas.
// Performance Max não aparece aqui (o Google não entrega termo por grupo nessas campanhas).
// Número longo e e-mail digitados na pesquisa viram "•••": a base dos agentes não guarda dado pessoal.
const limparTermo = (t: string) => t.replace(/\S+@\S+/g, "•••").replace(/\d[\d\s().-]{6,}\d/g, "•••").trim().slice(0, 300);
async function lerTermos(acesso: string, c: Conta, agora: string, hoje: string) {
  const id = soNumeros(c.conta_id), ontem = somarDias(hoje, -1), d30 = somarDias(hoje, -30);
  const linhas = await consultar(acesso, id, `SELECT search_term_view.search_term, search_term_view.status, campaign.id, ad_group.id,
    segments.keyword.info.text, segments.keyword.info.match_type,
    metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions, metrics.conversions_value
    FROM search_term_view WHERE segments.date BETWEEN '${d30}' AND '${ontem}' AND metrics.clicks > 0`);
  const juntos = new Map<string, Record<string, any>>();
  for (const l of linhas) {
    const termo = limparTermo(String(l.searchTermView?.searchTerm ?? ""));
    if (!termo) continue;
    const k = {
      conta_id: id, client_id: c.client_id, campanha_id: String(l.campaign?.id ?? ""), grupo_id: String(l.adGroup?.id ?? ""), termo,
      palavra_chave: String(l.segments?.keyword?.info?.text ?? ""),
    };
    const chave = `${k.campanha_id}|${k.grupo_id}|${k.termo}|${k.palavra_chave}`;
    const m = l.metrics ?? {};
    const x = juntos.get(chave) ?? { ...k, correspondencia: l.segments?.keyword?.info?.matchType ?? null, situacao: l.searchTermView?.status ?? null,
      data_inicio: d30, data_fim: ontem, gasto: 0, impressoes: 0, cliques: 0, conversoes: 0, valor_conversoes: 0, buscado_em: agora };
    x.gasto = r2(x.gasto + reais(m.costMicros)); x.impressoes += Number(m.impressions ?? 0); x.cliques += Number(m.clicks ?? 0);
    x.conversoes = r2(x.conversoes + Number(m.conversions ?? 0)); x.valor_conversoes = r2(x.valor_conversoes + Number(m.conversionsValue ?? 0));
    juntos.set(chave, x);
  }
  const { error: e1 } = await sb.from("trafego_termos").delete().eq("conta_id", id);
  if (e1) throw new Error(`apagar termos: ${e1.message}`);
  await emPartes("trafego_termos", [...juntos.values()], "conta_id,campanha_id,grupo_id,termo,palavra_chave");
  await sb.from("trafego_contas").update({ termos_em: agora }).eq("id", c.id);
  return juntos.size;
}
async function termos(acesso: string, b: Record<string, any>) {
  const hoje = hojeSP(), agora = new Date().toISOString();
  const { data: lista, error } = await sb.from("trafego_contas").select("id,conta_id,client_id,nome,termos_em")
    .eq("plataforma", "google").eq("ativa", true).not("client_id", "is", null)
    .not("finalidade", "in", "(so_social,ignorada)").order("termos_em", { ascending: true, nullsFirst: true });
  if (error) throw error;
  const so = soNumeros(b.conta);
  const fila = (lista || []).filter((c: any) => so ? soNumeros(c.conta_id) === so
    : b.todas || !c.termos_em || new Date(c.termos_em).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) !== hoje);
  const inicio = Date.now();
  const r = { contas: fila.length, ok: 0, pendentes: 0, termos: 0, erros: [] as string[] };
  await emParalelo(fila as Conta[], 4, async (c) => {
    if (Date.now() - inicio > TEMPO_MAXIMO_MS) { r.pendentes++; return; }
    try { const n = await lerTermos(acesso, c, agora, hoje); r.termos += n; r.ok++; }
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
      await fim("erro", { erro: `Falta ${falta} nos Secrets da AURIA.` });
      return json({ erro: `Falta ${falta} nos Secrets da AURIA.` }, 412);
    }
    const acesso = await acessoGoogle(sa);
    let r: Record<string, any>;
    switch (b.acao) {
      case "testar": r = await testar(acesso); break;
      case "sincronizar": r = await sincronizar(acesso, b); break;
      case "estrutura": r = await estrutura(acesso, b); break;
      case "termos": r = await termos(acesso, b); break;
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
