// Função do Supabase: lê listas e tarefas do ClickUp para a aba Postagens. Só leitura, nunca altera nada no ClickUp.
// Segredo necessário: CLICKUP_TOKEN (token pessoal do ClickUp, começa com "pk_"). Quem cadastra é o administrador.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const API = "https://api.clickup.com/api/v2";

async function podeUsar(req: Request) {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data } = await sb.auth.getUser(jwt);
  const email = (data?.user?.email || "").toLowerCase();
  if (!email) return false;
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  return !!t?.perms?.some((p: string) => p === "postagens" || p === "acessos");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await podeUsar(req))) return json({ erro: "Seu login não tem acesso a Postagens." }, 403);
  const token = Deno.env.get("CLICKUP_TOKEN");
  if (!token) return json({ semToken: true });
  const get = async (path: string) => {
    const r = await fetch(API + path, { headers: { Authorization: token } });
    if (r.status === 401) throw new Error("O token do ClickUp não foi aceito. Gere outro e atualize o segredo CLICKUP_TOKEN.");
    if (r.status === 429) throw new Error("O ClickUp pediu para esperar um pouco (muitas consultas). Tente de novo em 1 minuto.");
    if (!r.ok) throw new Error(`ClickUp respondeu ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.json();
  };
  try {
    const b = await req.json().catch(() => ({}));
    if (b.acao === "listas") {
      const out: Record<string, string>[] = [];
      const { teams } = await get("/team");
      for (const t of teams || []) {
        const { spaces } = await get(`/team/${t.id}/space?archived=false`);
        await Promise.all((spaces || []).map(async (s: any) => {
          const [{ folders }, { lists }] = await Promise.all([get(`/space/${s.id}/folder?archived=false`), get(`/space/${s.id}/list?archived=false`)]);
          for (const f of folders || []) for (const l of f.lists || []) out.push({ id: l.id, nome: l.name, pasta: f.name, espaco: s.name, equipe: t.name });
          for (const l of lists || []) out.push({ id: l.id, nome: l.name, pasta: "", espaco: s.name, equipe: t.name });
        }));
      }
      return json({ listas: out });
    }
    if (b.acao === "tarefas") {
      const ids = (Array.isArray(b.listas) ? b.listas : []).map(String).filter((x: string) => /^\w+$/.test(x)).slice(0, 60);
      const desde = Date.now() - 45 * 864e5;   // abertas + fechadas nos últimos 45 dias
      const tarefas: Record<string, unknown>[] = [];
      const umaLista = async (id: string) => {
        for (let page = 0; page < 5; page++) {
          const { tasks, last_page } = await get(`/list/${id}/task?archived=false&include_closed=true&subtasks=true&page=${page}&date_updated_gt=${desde}`);
          for (const t of tasks || []) tarefas.push({
            id: t.id, lista: id, nome: t.name, url: t.url, status: t.status?.status || "", cor: t.status?.color || "", tipo: t.status?.type || "",
            prazo: t.due_date ? +t.due_date : null, feito: t.date_done ? +t.date_done : t.date_closed ? +t.date_closed : null,
            responsaveis: (t.assignees || []).map((a: any) => a.username || a.email || ""), tags: (t.tags || []).map((x: any) => x.name),
            pai: t.parent || null,
          });
          if (last_page !== false || (tasks || []).length < 100) break;
        }
      };
      for (let i = 0; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map(umaLista));
      return json({ tarefas });
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: String((e as Error)?.message || e) }, 500);
  }
});
