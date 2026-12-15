// Robô do Meta Ads da área de Tráfego. SÓ LÊ o Meta; nunca altera campanha.
// Tokens: segredos que começam com META_ACCESS_TOKEN (Supabase > Edge Functions > Secrets).
//   META_ACCESS_TOKEN = BM principal; META_ACCESS_TOKEN_DUQUE, META_ACCESS_TOKEN_2L = BMs à parte.
// Quem pode chamar: o agendador do banco (cabeçalho x-cron-secret, conferido no cofre)
// ou um login com a permissão "Tráfego (Head/Sênior)" ou de administrador.
// Publicado com verify_jwt = false porque o agendador não tem login; a checagem é feita aqui.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const API = "https://graph.facebook.com/v24.0";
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
  return { tokens: resumoTokens, contas_meta_na_auria: (nossas || []).length, vistas, ativas_nao_vistas: naoVistas, novas_nao_cadastradas: novas };
}

// ---------------------------------------------------------------------------------------------
// Ação "sincronizar": números de cada conta ligada a cliente (mesma regra do 2L Hub).
//   resultado = leads + conversas iniciadas (como a coluna do Gerenciador).
//   Grava: trafego_dia (por dia, desde o 1º dia do mês anterior), trafego_hora (ontem e hoje),
//   saldo/fatura/situação em trafego_contas, depósitos e cobranças em trafego_verba.
//   { desde: "aaaa-mm-dd" } busca um período maior (histórico); { dias_verba: n } lê n dias de atividades.
// ---------------------------------------------------------------------------------------------
const hojeSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const somarDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const r2 = (n: number) => Math.round(n * 100) / 100;
type Acao = { action_type: string; value: string };
const soma = (a: Acao[] | undefined, tipo: string) => Number((a ?? []).find((x) => x.action_type === tipo)?.value ?? 0);
const resultados = (a: Acao[] | undefined) => soma(a, "lead") + soma(a, "onsite_conversion.messaging_conversation_started_7d");
const EH_FALHA = /(charge|billing|payment|funding).*(fail|declin)|(fail|declin).*(charge|billing|payment|funding)/i;
const SITUACAO_FALHA = /pagamento necess|per[ií]odo de car[eê]ncia|unsettled|grace/i;
const TEMPO_MAXIMO_MS = 100_000;

async function emParalelo<T>(itens: T[], n: number, tarefa: (item: T) => Promise<void>) {
  let i = 0;
  const trabalhador = async () => { while (i < itens.length) await tarefa(itens[i++]); };
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, trabalhador));
}

// Qual token enxerga cada conta (o primeiro que enxergar).
async function mapaTokens() {
  const mapa = new Map<string, string>();
  for (const t of tokens()) {
    try {
      for (const c of await ler(t.token, "me/adaccounts", { fields: "account_id", limit: "500" })) if (!mapa.has(c.account_id)) mapa.set(c.account_id, t.token);
    } catch { /* token com problema: as contas dele aparecem como "sem acesso" */ }
  }
  return mapa;
}

type Conta = { id: string; conta_id: string; client_id: string; nome: string };

async function gravarAtividades(token: string, c: Conta, dias: number) {
  const eventos = await ler(token, `act_${c.conta_id}/activities`, {
    fields: "event_type,event_time,translated_event_type,extra_data",
    since: String(Math.floor(Date.now() / 1000) - dias * 86400), limit: "100",
  }, 5);
  const linhas: Record<string, unknown>[] = [];
  for (const ev of eventos) {
    const tipoEv = String(ev.event_type ?? "");
    let dados: Record<string, any> = {};
    try { dados = typeof ev.extra_data === "string" ? JSON.parse(ev.extra_data) : (ev.extra_data ?? {}); } catch { /* sem detalhes */ }
    const base = { conta: c.id, client_id: c.client_id, em: new Date(ev.event_time).toISOString(), origem: "robo" };
    if (tipoEv === "funding_event_successful") {
      const valor = Number(dados.amount ?? dados.provider_amount ?? 0) / 100;   // o Meta manda em centavos
      if (valor > 0) linhas.push({ ...base, tipo: "deposito", valor, externo_id: `${c.conta_id}:${ev.event_time}:${Math.round(valor * 100)}`, detalhe: { forma: dados.network_id || null } });
      continue;
    }
    let tipo: string | null = null, texto: string | null = null;
    if (tipoEv === "ad_account_update_status") {
      const de = String(dados.old_value ?? ""), para = String(dados.new_value ?? "");
      if (SITUACAO_FALHA.test(para)) { tipo = "falha"; texto = para; }
      else if (SITUACAO_FALHA.test(de) && /ativa|active/i.test(para)) { tipo = "regularizado"; texto = `${de} → ${para}`; }
    } else if (EH_FALHA.test(tipoEv)) { tipo = "falha"; texto = String(ev.translated_event_type ?? tipoEv); }
    else if (tipoEv === "ad_account_billing_charge") tipo = "cobranca";
    else if (tipoEv === "ad_account_billing_refund") tipo = "reembolso";
    if (!tipo) continue;
    const centavos = tipoEv === "ad_account_update_status" ? NaN : Number(dados.new_value ?? dados.amount ?? dados.provider_amount ?? NaN);
    linhas.push({ ...base, tipo, valor: Number.isFinite(centavos) ? centavos / 100 : null,
      externo_id: `${c.conta_id}:${tipoEv}:${dados.transaction_id ?? ev.event_time}`, detalhe: texto ? { texto: texto.slice(0, 300) } : null });
  }
  if (!linhas.length) return 0;
  const { data, error } = await sb.from("trafego_verba").upsert(linhas, { onConflict: "externo_id", ignoreDuplicates: true }).select("tipo");
  if (error) throw new Error(`verba: ${error.message}`);
  return (data || []).filter((x: any) => x.tipo === "deposito").length;
}

async function lerConta(token: string, c: Conta, desde: string, hoje: string, agora: string, diasVerba: number) {
  // 1) números por dia
  const dias = await ler(token, `act_${c.conta_id}/insights`, {
    level: "account", fields: "spend,impressions,clicks,actions", time_increment: "1",
    time_range: JSON.stringify({ since: desde, until: hoje }), limit: "500",
  });
  const linhas = dias.filter((d) => d.date_start).map((d) => ({
    conta: c.id, dia: d.date_start, campanha_id: "", gasto: r2(Number(d.spend ?? 0)),
    impressoes: Number(d.impressions ?? 0), cliques: Number(d.clicks ?? 0), resultados: resultados(d.actions),
    tipo_resultado: "leads+conversas",
    acoes: Object.fromEntries((d.actions ?? []).map((a: Acao) => [a.action_type, Number(a.value)])),
    atualizado_em: agora,
  }));
  const { error: e1 } = await sb.from("trafego_dia").delete().eq("conta", c.id).eq("campanha_id", "").gte("dia", desde);
  if (e1) throw new Error(`apagar dias: ${e1.message}`);
  if (linhas.length) {
    const { error } = await sb.from("trafego_dia").insert(linhas);
    if (error) throw new Error(`gravar dias: ${error.message}`);
  }
  // 2) ontem e hoje hora a hora (Ao vivo). Falha aqui não derruba a conta.
  try {
    const ontem = somarDias(hoje, -1);
    const horas = await ler(token, `act_${c.conta_id}/insights`, {
      level: "account", fields: "spend,actions", time_increment: "1",
      breakdowns: "hourly_stats_aggregated_by_advertiser_time_zone",
      time_range: JSON.stringify({ since: ontem, until: hoje }), limit: "100",
    });
    const mapa = new Map<string, { conta: string; dia: string; hora: number; gasto: number; resultados: number }>();
    for (const h of horas) {
      const hora = Number(String(h.hourly_stats_aggregated_by_advertiser_time_zone ?? "").slice(0, 2));
      if (!h.date_start || !Number.isInteger(hora) || hora < 0 || hora > 23) continue;
      const k = `${h.date_start}:${hora}`;
      const x = mapa.get(k) ?? { conta: c.id, dia: h.date_start, hora, gasto: 0, resultados: 0 };
      x.gasto = r2(x.gasto + Number(h.spend ?? 0)); x.resultados += resultados(h.actions);
      mapa.set(k, x);
    }
    await sb.from("trafego_hora").delete().eq("conta", c.id).gte("dia", ontem);
    const hs = [...mapa.values()].filter((h) => h.gasto > 0 || h.resultados > 0);
    if (hs.length) await sb.from("trafego_hora").insert(hs);
    await sb.from("trafego_hora").delete().eq("conta", c.id).lt("dia", somarDias(hoje, -2));
  } catch { /* tenta na próxima */ }
  // 3) depósitos, cobranças e falhas de pagamento
  let depositos = 0;
  try { depositos = await gravarAtividades(token, c, diasVerba); } catch { /* sem permissão no registro de atividades */ }
  // 4) como a conta paga e quanto resta
  const upd: Record<string, unknown> = { numeros_em: agora };
  try {
    const [x] = await ler(token, `act_${c.conta_id}`, { fields: "balance,is_prepay_account,spend_cap,amount_spent,account_status" });
    const prePaga = x?.is_prepay_account === true;
    let modo = "pre_pago";
    if (!prePaga) {
      const { count } = await sb.from("trafego_verba").select("id", { count: "exact", head: true })
        .eq("conta", c.id).eq("tipo", "deposito").gte("em", new Date(Date.now() - 90 * 86400000).toISOString());
      modo = count ? "hibrida" : "cartao";
    }
    Object.assign(upd, {
      pagamento_modo: modo,
      saldo_prepago: prePaga && Number(x?.spend_cap) > 0 ? r2((Number(x.spend_cap) - Number(x.amount_spent ?? 0)) / 100) : null,
      fatura_aberta: prePaga ? null : r2(Math.max(0, Number(x?.balance ?? 0)) / 100),
      situacao: SITUACAO[x?.account_status] || `Situação ${x?.account_status}`,
    });
  } catch { /* tenta na próxima */ }
  await sb.from("trafego_contas").update(upd).eq("id", c.id);
  return depositos;
}

async function sincronizar(b: Record<string, any>) {
  const hoje = hojeSP(), agora = new Date().toISOString();
  const m = new Date(`${hoje.slice(0, 7)}-01T12:00:00Z`); m.setUTCMonth(m.getUTCMonth() - 1);
  const desde = typeof b.desde === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.desde) && b.desde < hoje ? b.desde : m.toISOString().slice(0, 10);
  const diasVerba = Math.min(60, Math.max(1, Number(b.dias_verba) || 3));
  const tok = await mapaTokens();
  const { data: lista, error } = await sb.from("trafego_contas").select("id,conta_id,client_id,nome")
    .eq("plataforma", "meta").eq("ativa", true).not("client_id", "is", null)
    .not("finalidade", "in", "(so_social,ignorada)").order("numeros_em", { ascending: true, nullsFirst: true });
  if (error) throw error;
  const inicio = Date.now();
  const r = { desde, contas: (lista || []).length, ok: 0, depositos_novos: 0, pendentes: 0, sem_acesso: [] as string[], erros: [] as string[] };
  await emParalelo((lista || []) as Conta[], 6, async (c) => {
    const token = tok.get(c.conta_id);
    if (!token) { r.sem_acesso.push(c.nome); return; }
    if (Date.now() - inicio > TEMPO_MAXIMO_MS) { r.pendentes++; return; }
    try { r.depositos_novos += await lerConta(token, c, desde, hoje, agora, diasVerba); r.ok++; }
    catch (e) { r.erros.push(`${c.nome}: ${(e as Error).message}`.slice(0, 300)); }
  });
  return r;
}

// ---------------------------------------------------------------------------------------------
// Ação "estrutura" (para o Monitor): campanhas, conjuntos e anúncios de cada conta, com situação e
// orçamento, e o desempenho (campanha por dia em 14 dias; conjunto e anúncio somados em 7 dias).
// SÓ LEITURA. Grava em trafego_objetos e trafego_desempenho (mesma leitura do 2L Hub).
// Agendada de madrugada em 4 rodadas (3h, 4h, 5h, 6h): cada rodada pula as contas já lidas hoje ({ todas: true } relê tudo).
// ---------------------------------------------------------------------------------------------
type Nivel = "campanha" | "conjunto" | "anuncio";
const MAX_PAG_ESTR = 5; // até ~1.000 itens por nível em cada conta
const ESTADOS: Record<Nivel, string[]> = {
  campanha: ["ACTIVE", "PAUSED", "IN_PROCESS", "WITH_ISSUES"],
  // Conjuntos e anúncios pausados ficam de fora (14/12): o Monitor, os Alertas e o Analista só usam
  // os ativos e os reprovados, e as contas grandes (WR, Emporium) passavam de 1.000 itens.
  conjunto: ["ACTIVE", "IN_PROCESS", "WITH_ISSUES"],
  anuncio: ["ACTIVE", "IN_PROCESS", "WITH_ISSUES", "PENDING_REVIEW", "DISAPPROVED", "PREAPPROVED", "PENDING_BILLING_INFO"],
};
// Leitura mais calma (14/12): 3 contas por vez (eram 6), pausa entre elas; se o Meta disser "limite
// atingido" ou "serviço indisponível", a rodada para e o resto fica para a próxima tentativa
// (4 tentativas: 3h, 4h, 5h e 6h, antes do Monitor das 9h05).
const PARALELO_ESTR = 3, PAUSA_ESTR_MS = 1000;
const LIMITE_META = /request limit|rate limit|too many calls|temporarily unavailable/i;
const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const filtro = (n: Nivel) => JSON.stringify([{ field: "effective_status", operator: "IN", value: ESTADOS[n] }]);
const reais = (v: unknown) => (v == null || v === "" || Number(v) === 0 ? null : Number(v) / 100);
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

async function emPartes(tabela: string, linhas: Record<string, unknown>[], onConflict: string) {
  for (let i = 0; i < linhas.length; i += 500) {
    const { error } = await sb.from(tabela).upsert(linhas.slice(i, i + 500), { onConflict });
    if (error) throw new Error(`gravar ${tabela}: ${error.message}`);
  }
}

async function lerEstrutura(token: string, c: Conta & { conta_id: string }, agora: string, janela7: string, janelaAnt: string) {
  const act = `act_${c.conta_id}`;
  const base = { plataforma: "meta", client_id: c.client_id, conta_id: c.conta_id, visto_em: agora };
  const avisos: string[] = [];
  const lerN = async (caminho: string, params: Record<string, string>, oque: string) => {
    const l = await ler(token, caminho, { ...params, limit: "200" }, MAX_PAG_ESTR);
    if (l.length >= MAX_PAG_ESTR * 200) avisos.push(`Mais de ${MAX_PAG_ESTR * 200} ${oque}: só os primeiros foram lidos.`);
    return l;
  };
  // Semana anterior por anúncio (8 a 14 dias atrás): o agente Criativos compara com os últimos 7 dias
  // para ver frequência subindo, clique caindo e custo subindo (anúncio cansado).
  const fimAnt = somarDias(janela7, -1);
  const [camp, conj, anun, diasCamp, conj7, anun7, anunAnt] = await Promise.all([
    lerN(`${act}/campaigns`, { fields: "id,name,status,effective_status,objective,daily_budget,lifetime_budget,budget_remaining,bid_strategy,start_time,stop_time", filtering: filtro("campanha") }, "campanhas"),
    lerN(`${act}/adsets`, { fields: "id,name,campaign_id,status,effective_status,daily_budget,lifetime_budget,bid_strategy,bid_amount,optimization_goal,destination_type,start_time,end_time", filtering: filtro("conjunto") }, "conjuntos"),
    lerN(`${act}/ads`, { fields: "id,name,adset_id,campaign_id,status,effective_status,creative{id,object_type},ad_review_feedback", filtering: filtro("anuncio") }, "anúncios"),
    lerN(`${act}/insights`, { level: "campaign", time_increment: "1", date_preset: "last_14d", fields: "campaign_id,spend,impressions,clicks,reach,frequency,actions" }, "linhas"),
    lerN(`${act}/insights`, { level: "adset", date_preset: "last_7d", fields: "adset_id,spend,impressions,clicks,reach,frequency,actions" }, "linhas"),
    lerN(`${act}/insights`, { level: "ad", date_preset: "last_7d", fields: "ad_id,spend,impressions,clicks,reach,frequency,actions" }, "linhas"),
    lerN(`${act}/insights`, { level: "ad", time_range: JSON.stringify({ since: janelaAnt, until: fimAnt }), fields: "ad_id,spend,impressions,clicks,reach,frequency,actions" }, "linhas"),
  ]);
  const objetos: Record<string, unknown>[] = [
    ...camp.map((x) => ({ ...base, nivel: "campanha", objeto_id: String(x.id), pai_id: null, campanha_id: String(x.id), nome: x.name ?? null,
      situacao: x.status ?? null, situacao_efetiva: x.effective_status ?? null, objetivo: x.objective ?? null,
      orcamento_diario: reais(x.daily_budget), orcamento_total: reais(x.lifetime_budget), estrategia_lance: x.bid_strategy ?? null,
      detalhe: { restante: reais(x.budget_remaining), inicio: x.start_time ?? null, fim: x.stop_time ?? null } })),
    ...conj.map((x) => ({ ...base, nivel: "conjunto", objeto_id: String(x.id), pai_id: String(x.campaign_id), campanha_id: String(x.campaign_id), nome: x.name ?? null,
      situacao: x.status ?? null, situacao_efetiva: x.effective_status ?? null, objetivo: x.optimization_goal ?? null,
      orcamento_diario: reais(x.daily_budget), orcamento_total: reais(x.lifetime_budget), estrategia_lance: x.bid_strategy ?? null,
      detalhe: { lance: reais(x.bid_amount), destino: x.destination_type ?? null, inicio: x.start_time ?? null, fim: x.end_time ?? null } })),
    ...anun.map((x) => ({ ...base, nivel: "anuncio", objeto_id: String(x.id), pai_id: String(x.adset_id), campanha_id: String(x.campaign_id), nome: x.name ?? null,
      situacao: x.status ?? null, situacao_efetiva: x.effective_status ?? null, objetivo: null,
      orcamento_diario: null, orcamento_total: null, estrategia_lance: null,
      detalhe: { criativo_id: x.creative?.id ?? null, criativo_tipo: x.creative?.object_type ?? null, ...(x.ad_review_feedback ? { revisao: x.ad_review_feedback } : {}) } })),
  ];
  const linha = (nivel: Nivel, id: string, ini: string, fim: string, r: any) => ({
    plataforma: "meta", client_id: c.client_id, conta_id: c.conta_id, nivel, objeto_id: id, data_inicio: ini, data_fim: fim,
    gasto: r2(Number(r.spend ?? 0)), impressoes: Number(r.impressions ?? 0), cliques: Number(r.clicks ?? 0), resultados: resultados(r.actions),
    detalhe: { leads: soma(r.actions, "lead"), conversas: soma(r.actions, "onsite_conversion.messaging_conversation_started_7d"), alcance: num(r.reach), frequencia: num(r.frequency) },
    buscado_em: agora,
  });
  const desempenho = [
    ...diasCamp.filter((r) => r.campaign_id && r.date_start).map((r) => linha("campanha", String(r.campaign_id), r.date_start, r.date_start, r)),
    ...conj7.filter((r) => r.adset_id).map((r) => linha("conjunto", String(r.adset_id), r.date_start, r.date_stop, r)),
    ...anun7.filter((r) => r.ad_id).map((r) => linha("anuncio", String(r.ad_id), r.date_start, r.date_stop, r)),
    ...anunAnt.filter((r) => r.ad_id).map((r) => linha("anuncio", String(r.ad_id), r.date_start, r.date_stop, r)),
  ];
  await emPartes("trafego_objetos", objetos, "plataforma,nivel,objeto_id");
  await emPartes("trafego_desempenho", desempenho, "plataforma,nivel,objeto_id,data_inicio,data_fim");
  // O que não apareceu nesta leitura (nível lido por inteiro) saiu da conta (arquivado/apagado)
  for (const n of ["campanha", "conjunto", "anuncio"] as Nivel[]) {
    if (objetos.filter((o) => o.nivel === n).length >= MAX_PAG_ESTR * 200) continue;
    await sb.from("trafego_objetos").update({ situacao_efetiva: "FORA_DA_LEITURA" })
      .eq("plataforma", "meta").eq("conta_id", c.conta_id).eq("nivel", n).lt("visto_em", agora);
  }
  await sb.from("trafego_desempenho").delete().eq("plataforma", "meta").eq("conta_id", c.conta_id).eq("nivel", "conjunto").neq("data_inicio", janela7);
  await sb.from("trafego_desempenho").delete().eq("plataforma", "meta").eq("conta_id", c.conta_id).eq("nivel", "anuncio")
    .not("data_inicio", "in", `(${janela7},${janelaAnt})`);
  await sb.from("trafego_desempenho").delete().eq("plataforma", "meta").eq("conta_id", c.conta_id).eq("nivel", "campanha").lt("data_inicio", somarDias(hojeSP(), -90));
  await sb.from("trafego_contas").update({ estrutura_em: agora }).eq("id", c.id);
  return avisos;
}

async function estrutura(b: Record<string, any>) {
  const hoje = hojeSP(), agora = new Date().toISOString(), janela7 = somarDias(hoje, -7), janelaAnt = somarDias(hoje, -14);
  const tok = await mapaTokens();
  const { data: lista, error } = await sb.from("trafego_contas").select("id,conta_id,client_id,nome,estrutura_em")
    .eq("plataforma", "meta").eq("ativa", true).not("client_id", "is", null)
    .not("finalidade", "in", "(so_social,ignorada)").order("estrutura_em", { ascending: true, nullsFirst: true });
  if (error) throw error;
  const fila = (lista || []).filter((c: any) => b.todas || !c.estrutura_em ||
    new Date(c.estrutura_em).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) !== hoje);
  const inicio = Date.now();
  const r = { contas: fila.length, ok: 0, pendentes: 0, sem_acesso: [] as string[], erros: [] as string[], avisos: [] as string[], parou_no_limite: false };
  await emParalelo(fila as Conta[], PARALELO_ESTR, async (c) => {
    const token = tok.get(c.conta_id);
    if (!token) { r.sem_acesso.push(c.nome); return; }
    if (r.parou_no_limite || Date.now() - inicio > TEMPO_MAXIMO_MS) { r.pendentes++; return; }
    try { const av = await lerEstrutura(token, c, agora, janela7, janelaAnt); r.ok++; for (const a of av) r.avisos.push(`${c.nome}: ${a}`); }
    catch (e) {
      const msg = (e as Error).message;
      // Conta não lida hoje continua na fila da próxima tentativa (estrutura_em não muda).
      if (LIMITE_META.test(msg)) { r.parou_no_limite = true; r.pendentes++; }
      else r.erros.push(`${c.nome}: ${msg}`.slice(0, 300));
    }
    await esperar(PAUSA_ESTR_MS);
  });
  if (r.parou_no_limite) r.avisos.push("O Meta avisou limite de consultas: a rodada parou e as contas restantes ficam para a próxima tentativa.");
  return r;
}

Deno.serve(async (req) => {
  { const o = req.headers.get("origin") || ""; cors["Access-Control-Allow-Origin"] = ORIGENS.includes(o) ? o : ORIGENS[0]; }
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  const quem = await autorizado(req);
  if (!quem) return json({ erro: "Sem permissão." }, 403);
  const b = await req.json().catch(() => ({}));
  const { data: ex } = await sb.from("trafego_execucoes").insert({ robo: "meta", acao: String(b.acao || "") }).select("id").single();
  const fim = (situacao: string, resumo: unknown) => {
    const x = (resumo ?? {}) as Record<string, any>;
    const ok = typeof x.ok === "number" ? x.ok : typeof x.vistas === "number" ? x.vistas : null;
    const erro = (x.erros?.length || 0) + (x.sem_acesso?.length || 0);
    return sb.from("trafego_execucoes").update({ fim: new Date().toISOString(), situacao, erros: resumo, resumo: `por ${quem}`,
      ...(ok != null ? { itens_ok: ok, itens_erro: erro } : {}) }).eq("id", ex?.id);
  };
  try {
    if (tokens().length === 0) { await fim("erro", { erro: "Nenhum META_ACCESS_TOKEN nos Secrets." }); return json({ erro: "Nenhum token do Meta nos Secrets." }, 412); }
    let r: unknown;
    switch (b.acao) {
      case "contas": r = await contas(); break;
      case "sincronizar": r = await sincronizar(b); break;
      case "estrutura": r = await estrutura(b); break;
      default: await fim("erro", { erro: "ação desconhecida" }); return json({ erro: "Ação desconhecida." }, 400);
    }
    const x = r as Record<string, any>;
    await fim(x.erros?.length || x.pendentes || x.sem_acesso?.length ? "parcial" : "ok", r);
    return json(r);
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    await fim("erro", { erro: msg });
    return json({ erro: msg }, 500);
  }
});
