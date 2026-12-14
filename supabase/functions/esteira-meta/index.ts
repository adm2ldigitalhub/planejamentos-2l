// Postagem direta da Esteira no Instagram e no Facebook das lojas (app de conteúdo do BM Agência).
// Token: segredo META_POSTAGEM_TOKEN (usuário do sistema "Esteira"), em Supabase > Edge Functions > Secrets.
// Quem pode chamar: o agendador do banco (cabeçalho x-cron-secret, conferido no cofre)
// ou um login com a permissão "esteira" no 2L Core (Ajustes > Acessos).
// Publicado com verify_jwt = false porque o agendador não tem login; a checagem é feita aqui.
// Ações:
//   contas: lista as Páginas e os Instagrams que o token enxerga (só leitura).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const API = "https://graph.facebook.com/v24.0";
const ORIGENS = ["https://auria.2ldigitalhub.com", "https://core.2ldigitalhub.com"];
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function headers(req: Request) {
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGENS.includes(o) ? o : ORIGENS[0],
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };
}

class ErroMeta extends Error {}
const token = () => {
  const t = (Deno.env.get("META_POSTAGEM_TOKEN") || "").trim();
  if (!t) throw new ErroMeta("O token da postagem (META_POSTAGEM_TOKEN) não foi configurado no Supabase.");
  return t;
};

// GET na API da Meta seguindo as páginas. O token vai no cabeçalho, nunca na URL nem em registro.
async function ler(caminho: string, params: Record<string, string> = {}, maxPaginas = 20) {
  const out: Record<string, any>[] = [];
  let url: string | null = `${API}/${caminho}?${new URLSearchParams(params)}`;
  for (let p = 0; url && p < maxPaginas; p++) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${token()}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new ErroMeta(`A Meta recusou (${j.error?.code ?? r.status}): ${j.error?.message ?? "erro desconhecido"}`);
    if (Array.isArray(j.data)) out.push(...j.data); else return [j];
    url = j.paging?.next || null;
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
  return (t?.perms || []).includes("esteira") ? email : null;
}

// Páginas e Instagrams que o usuário do sistema enxerga, mais as permissões que o token tem.
// Pede os campos um a um para a Meta NÃO devolver o token de cada página.
async function contas() {
  const [eu] = await ler("me", { fields: "id,name" });
  const perms = (await ler("me/permissions")).filter((p) => p.status === "granted").map((p) => p.permission);
  const paginas = await ler("me/accounts", { fields: "id,name,tasks,instagram_business_account{id,username,name}", limit: "100" });
  return {
    usuario: eu?.name || "",
    permissoes: perms,
    paginas: paginas.map((p) => ({
      id: p.id, nome: p.name, pode_postar: (p.tasks || []).includes("CREATE_CONTENT"),
      instagram: p.instagram_business_account ? { id: p.instagram_business_account.id, usuario: p.instagram_business_account.username || "" } : null,
    })),
  };
}

Deno.serve(async (req) => {
  const h = headers(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: h });
  if (!(await autorizado(req))) return json({ error: "Seu login não tem acesso à esteira." }, 403);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.acao === "contas") return json(await contas());
    return json({ error: "ação desconhecida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof ErroMeta ? e.message : "Erro ao falar com a Meta." }, e instanceof ErroMeta ? 502 : 500);
  }
});
