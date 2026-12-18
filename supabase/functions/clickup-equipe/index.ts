// Função do Supabase: confere a equipe de cada cliente pelas tarefas em RAIZ do ClickUp e arruma os responsáveis.
// "raiz" (administrador ou coordenação, só leitura): quem está em cada tarefa em RAIZ das listas pedidas.
// "raiz" também aceita o robô (x-cron-secret), só leitura.
// "ajustar" (só administrador): recebe a lista exata de tarefas e quem entra/sai. O site mostra a prévia e só chama depois do clique.
// Usa o mesmo segredo CLICKUP_TOKEN da função "clickup".
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// S4: só mensagens pensadas para a tela (Aviso) voltam para o site; o resto fica só no registro da função.
class Aviso extends Error {}
const generico = (e: unknown) => { if (!(e instanceof Aviso)) console.error(e); return e instanceof Aviso ? e.message : "Algo deu errado aqui dentro. Tente de novo; se continuar, avise o administrador."; };
const cors = {
  "Access-Control-Allow-Origin": "https://auria.2ldigitalhub.com",   // S4: só a AURIA chama do navegador
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const API = "https://api.clickup.com/api/v2";
const ids = (x: unknown) => (Array.isArray(x) ? x : []).map(Number).filter((n) => Number.isFinite(n) && n > 0).slice(0, 20);
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tipoDaTag = (tags: string[]) => tags.some((t) => /v[ií]deo/i.test(t)) ? "video" : tags.some((t) => /arte/i.test(t)) ? "arte" : "";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b0 = await req.clone().json().catch(() => ({}));
    // robô (x-cron-secret): só a leitura "raiz", para a conferência de entregáveis (ficha x ClickUp)
    const cron = req.headers.get("x-cron-secret");
    let robo = false;
    if (cron && b0.acao === "raiz") { const { data: ok } = await sb.rpc("trafego_cron_ok", { p: cron }); robo = ok === true; }
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(jwt);
    const email = (u?.user?.email || "").toLowerCase();
    const { data: t } = email ? await sb.from("team").select("perms").eq("email", email).maybeSingle() : { data: null };
    const perms: string[] = Array.isArray(t?.perms) ? t.perms : [];
    const admin = perms.includes("acessos");   // S4: administrador = só "acessos"
    const coord = admin || perms.includes("coordenacao");
    if (!coord && !robo) return json({ erro: "Só administrador ou coordenação." }, 403);
    const token = Deno.env.get("CLICKUP_TOKEN");
    if (!token) return json({ semToken: true });
    const call = async (method: string, path: string, body?: unknown, n = 0): Promise<any> => {
      const r = await fetch(API + path, { method, headers: { Authorization: token, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
      if (r.status === 429 && n < 4) {
        const reset = Number(r.headers.get("X-RateLimit-Reset") || 0) * 1000;
        await espera(Math.min(30000, Math.max(2000, reset ? reset - Date.now() + 500 : 6000)));
        return call(method, path, body, n + 1);
      }
      if (!r.ok) { console.error("ClickUp", r.status, (await r.text()).slice(0, 500)); throw new Aviso(`ClickUp respondeu ${r.status}.`); }
      const txt = await r.text();
      return txt ? JSON.parse(txt) : {};
    };
    const b = await req.json().catch(() => ({}));

    if (b.acao === "raiz") {
      const listas: string[] = [...new Set((Array.isArray(b.listas) ? b.listas : []).map(String).filter((x: string) => /^\w+$/.test(x)))].slice(0, 300) as string[];
      const alvo = String(b.status || "raiz").toLowerCase();
      const tarefas: Record<string, unknown>[] = [];
      const nomes: Record<string, string> = {};
      const { teams } = await call("GET", "/team");
      for (const tm of teams || []) {
        for (const m of tm.members || []) if (m.user?.id) nomes[m.user.id] = m.user.username || m.user.email || String(m.user.id);
        for (let i = 0; i < listas.length; i += 80) {
          const qs = listas.slice(i, i + 80).map((x) => `list_ids[]=${x}`).join("&");
          for (let page = 0; page < 60; page++) {
            const { tasks, last_page } = await call("GET", `/team/${tm.id}/task?${qs}&statuses[]=${encodeURIComponent(alvo)}&archived=false&subtasks=true&page=${page}`);
            for (const k of tasks || []) {
              if (String(k.status?.status || "").toLowerCase() !== alvo) continue;
              tarefas.push({ id: k.id, lista: String(k.list?.id || ""), nome: k.name, tipo: tipoDaTag((k.tags || []).map((x: any) => x.name)),
                resp: (k.assignees || []).map((x: any) => Number(x.id)), pai: k.parent || null });
              for (const x of k.assignees || []) if (x.id && !nomes[x.id]) nomes[x.id] = x.username || x.email || String(x.id);
            }
            if (last_page === true || (tasks || []).length < 100) break;
          }
        }
      }
      return json({ tarefas, nomes });
    }

    if (b.acao === "ajustar") {
      if (!admin) return json({ erro: "Só o administrador pode mudar os responsáveis no ClickUp." }, 403);
      const itens = (Array.isArray(b.itens) ? b.itens : []).slice(0, 40)
        .map((x: any) => ({ id: String(x.id || ""), add: ids(x.add), rem: ids(x.rem) }))
        .filter((x: any) => /^\w+$/.test(x.id) && (x.add.length || x.rem.length));
      let alteradas = 0;
      const avisos: string[] = [];
      for (const x of itens) {
        try { await call("PUT", `/task/${x.id}`, { assignees: { add: x.add, rem: x.rem } }); alteradas++; }
        catch (e) { avisos.push(`${x.id}: ${(e as Error).message}`); }
      }
      await sb.from("clickup_cache").delete().eq("chave", "tarefas");
      return json({ alteradas, avisos });
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: generico(e) }, 500);
  }
});
