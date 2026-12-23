// Função do Supabase: conclui a conexão do WhatsApp de uma loja (botão "Conectar WhatsApp" em Tráfego › WhatsApp).
// A janela da Meta (cadastro incorporado, coexistência) devolve um código de uso único; aqui ele vira a chave da loja,
// que fica só no Vault (whatsapp_token_<id da conexão>) e nunca volta para a tela.
// Ações: "concluir" {conexao, code, waba?} · "escolher" {conexao, numero} (loja com mais de um número) ·
//        "historico" {conexao} (pedir de novo o histórico, só nas primeiras 24 h).
// Não registra número (/register derrubaria o uso no celular) e não envia mensagem nenhuma.
// Só Head/Sênior do tráfego ou administrador, e só com o passo "Loja aceitou o termo" marcado.
// Publicada com verify_jwt = false; o login é conferido aqui.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const API = "https://graph.facebook.com/v27.0";
const APP = "1889520795406432";
const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "https://auria.2ldigitalhub.com",
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });

class Aviso extends Error {} // mensagem que pode aparecer na tela
const idOk = (x: unknown): x is string => typeof x === "string" && /^\d{5,25}$/.test(x);
const uuidOk = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x);

async function meta(caminho: string, token: string | null, op: { metodo?: string; params?: Record<string, string>; corpo?: unknown } = {}) {
  const q = op.params ? "?" + new URLSearchParams(op.params) : "";
  const r = await fetch(`${API}/${caminho}${q}`, {
    method: op.metodo || "GET",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(op.corpo ? { "Content-Type": "application/json" } : {}) },
    body: op.corpo ? JSON.stringify(op.corpo) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j?.error) {
    console.error("meta", caminho.replace(/\d{6,}/g, "#"), r.status, j?.error?.code, j?.error?.error_subcode);
    throw new Aviso(`A Meta recusou (código ${j?.error?.code ?? r.status}): ${String(j?.error?.message || "sem detalhe").slice(0, 200)}`);
  }
  return j;
}

async function quem(req: Request): Promise<string | null> {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data } = await sb.auth.getUser(jwt);
  const email = (data?.user?.email || "").toLowerCase();
  if (!email) return null;
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  const p: string[] = t?.perms || [];
  return p.includes("trafego_lider") || p.includes("acessos") ? email : null;
}

type Numero = { id: string; display_phone_number?: string; is_on_biz_app?: boolean; platform_type?: string };
const final4 = (n: Numero) => String(n.display_phone_number || "").replace(/\D/g, "").slice(-4);

async function pedirHistorico(conexao: string, numero: string, token: string): Promise<string | null> {
  try {
    await meta(`${numero}/smb_app_data`, token, { metodo: "POST", corpo: { messaging_product: "whatsapp", sync_type: "history" } });
    await sb.from("whatsapp_conexoes").update({ historico_em: new Date().toISOString() }).eq("id", conexao);
    return null;
  } catch (e) { return (e as Error).message; }
}

// liga o app à conta da loja, grava na ficha e só então pede o histórico (o receptor precisa achar o número)
async function ligar(c: any, waba: string, n: Numero, token: string, email: string) {
  const { data: outra } = await sb.from("whatsapp_conexoes").select("id").eq("phone_number_id", n.id).neq("id", c.id).maybeSingle();
  if (outra) throw new Aviso("Este número já está ligado a outra loja na AURIA. Confira se abriu a ficha certa.");
  await meta(`${waba}/subscribed_apps`, token, { metodo: "POST" });
  const em = new Date().toISOString(), passos = { ...(c.passos || {}) };
  for (const p of ["abrir", "login", "numero", "celular", "concluido"]) passos[p] = passos[p] || { em, por: email };
  passos.concluido = { em, por: email };
  const { error } = await sb.from("whatsapp_conexoes").update({
    waba_id: waba, phone_number_id: n.id, numero_final: /^\d{4}$/.test(final4(n)) ? final4(n) : null,
    situacao: null, conectado_em: em, conectado_por: email, historico_em: null, passos,
  }).eq("id", c.id);
  if (error) throw new Aviso("A Meta conectou, mas a AURIA não conseguiu gravar a ficha. Avise a equipe técnica antes de tentar de novo.");
  return { ok: true, final: final4(n), aviso_historico: await pedirHistorico(c.id, n.id, token) };
}

async function numerosDaConta(waba: string, token: string): Promise<Numero[]> {
  const j = await meta(`${waba}/phone_numbers`, token, { params: { fields: "id,display_phone_number,is_on_biz_app,platform_type", limit: "50" } });
  return (j.data || []).filter((n: Numero) => idOk(n.id) && n.is_on_biz_app === true && n.platform_type === "CLOUD_API");
}

async function concluir(c: any, b: any, email: string) {
  if (typeof b.code !== "string" || b.code.length < 20 || b.code.length > 2000) throw new Aviso("A Meta não devolveu o código da conexão. Tente de novo.");
  const { data: seg } = await sb.rpc("whatsapp_segredos");
  const segredo = seg?.whatsapp_app_secret;
  if (!segredo) throw new Aviso("Falta a chave do app no cofre.");

  const t = await meta("oauth/access_token", null, { params: { client_id: APP, client_secret: segredo, code: b.code } });
  const token = String(t.access_token || "");
  if (!token) throw new Aviso("A Meta não devolveu a chave da loja. Tente de novo.");

  // a conta vem da própria chave; o que a tela mandou só serve para escolher entre as liberadas
  const d = await meta("debug_token", `${APP}|${segredo}`, { params: { input_token: token } });
  if (String(d?.data?.app_id) !== APP || !d?.data?.is_valid) throw new Aviso("A chave recebida não é deste app.");
  const contas: string[] = [...new Set<string>((d.data.granular_scopes || []).filter((s: any) => s.scope === "whatsapp_business_management").flatMap((s: any) => s.target_ids || []))];
  const waba = idOk(b.waba) && (!contas.length || contas.includes(b.waba)) ? b.waba : contas.length === 1 ? contas[0] : null;
  if (!idOk(waba)) throw new Aviso("Não deu para saber qual conta de WhatsApp foi escolhida. Refaça escolhendo só a conta da loja.");

  const ns = await numerosDaConta(waba, token);
  if (!ns.length) throw new Aviso("Nenhum número desta conta está ligado ao WhatsApp Business do celular. Refaça escolhendo a opção de usar o app que a loja já tem.");
  const { error } = await sb.rpc("whatsapp_token_salvar", { p_conexao: c.id, p_token: token });
  if (error) throw new Aviso("Não foi possível guardar a chave da loja no cofre.");
  if (ns.length > 1) {
    await sb.from("whatsapp_conexoes").update({ waba_id: waba }).eq("id", c.id);
    return { escolher: ns.map((n) => ({ id: n.id, final: final4(n) })) };
  }
  return ligar(c, waba, ns[0], token, email);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não aceito." }, 405);
  try {
    const email = await quem(req);
    if (!email) return json({ erro: "Só o Head/Sênior do tráfego ou o administrador conecta lojas." }, 403);
    const b = await req.json().catch(() => ({}));
    if (!uuidOk(b.conexao)) return json({ erro: "Loja inválida." }, 400);
    const { data: c } = await sb.from("whatsapp_conexoes").select("*").eq("id", b.conexao).eq("tipo", "loja").maybeSingle();
    if (!c) return json({ erro: "Loja não encontrada." }, 404);
    if (!c.passos?.aditivo) throw new Aviso("Marque antes o passo \"Loja aceitou o termo de WhatsApp\". Sem o aceite, não dá para conectar.");

    if (b.acao === "concluir") return json(await concluir(c, b, email));

    const { data: token } = await sb.rpc("whatsapp_token_ler", { p_conexao: c.id });
    if (!token) throw new Aviso("Esta loja ainda não passou pela janela da Meta.");
    if (b.acao === "escolher") {
      const n = (await numerosDaConta(c.waba_id, token)).find((x) => x.id === b.numero);
      if (!n) throw new Aviso("Número não encontrado nesta conta.");
      return json(await ligar(c, c.waba_id, n, token, email));
    }
    if (b.acao === "historico") {
      if (!c.phone_number_id) throw new Aviso("Conecte a loja antes.");
      if (c.historico_em) throw new Aviso("O histórico já foi pedido. A Meta só aceita um pedido por conexão.");
      const aviso = await pedirHistorico(c.id, c.phone_number_id, token);
      if (aviso) throw new Aviso(aviso);
      return json({ ok: true });
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    if (e instanceof Aviso) return json({ erro: e.message }, 200); // 200 para a tela conseguir ler o motivo
    console.error("whatsapp-conectar:", (e as Error).message);
    return json({ erro: "Não foi possível concluir a conexão." }, 500);
  }
});
