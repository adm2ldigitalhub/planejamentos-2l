// Função do Supabase: conversa com o ClickUp para a aba Postagens e para o onboarding de cliente.
// Leitura (Postagens): listas e tarefas. Escrita (só administrador, só quando ele aperta "Criar no ClickUp"):
// cria a lista do cliente na mesma pasta da lista modelo, copia as visualizações do modelo e cria as tarefas do pacote.
// Nunca apaga nem altera tarefas existentes.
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
const idOk = (x: unknown) => typeof x === "string" && /^\w+$/.test(x);

async function permissoes(req: Request): Promise<string[]> {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data } = await sb.auth.getUser(jwt);
  const email = (data?.user?.email || "").toLowerCase();
  if (!email) return [];
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  return Array.isArray(t?.perms) ? t.perms : [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const perms = await permissoes(req);
  const le = perms.some((p) => p === "postagens" || p === "acessos" || p === "contratos");
  const escreve = perms.some((p) => p === "acessos" || p === "contratos");
  if (!le) return json({ erro: "Seu login não tem acesso a Postagens." }, 403);
  const token = Deno.env.get("CLICKUP_TOKEN");
  if (!token) return json({ semToken: true });
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(API + path, {
      method,
      headers: { Authorization: token, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401) throw new Error("O token do ClickUp não foi aceito. Gere outro e atualize o segredo CLICKUP_TOKEN.");
    if (r.status === 429) throw new Error("O ClickUp pediu para esperar um pouco (muitas consultas). Tente de novo em 1 minuto.");
    if (!r.ok) throw new Error(`ClickUp respondeu ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.json();
  };
  const get = (path: string) => call("GET", path);
  const membrosDe = (teams: any[]) => {
    const out: Record<string, unknown>[] = [], vistos = new Set();
    for (const t of teams || []) for (const m of t.members || []) {
      const u = m.user || {};
      if (!u.id || vistos.has(u.id)) continue;
      vistos.add(u.id);
      out.push({ id: u.id, nome: u.username || u.email || String(u.id), email: u.email || "", cor: u.color || "", iniciais: u.initials || "" });
    }
    return out.sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  };
  const viewsDe = (r: any) => {
    const req = Object.values(r?.required_views || {}).filter(Boolean) as any[];
    const vs = (r?.views || []) as any[];
    const ids = new Set(), out: any[] = [];
    for (const v of [...req, ...vs]) if (v?.id && !ids.has(v.id)) { ids.add(v.id); out.push(v); }
    return out;
  };
  const tipoDaTag = (tags: string[]) => tags.some((t) => /v[ií]deo/i.test(t)) ? "video" : tags.some((t) => /arte/i.test(t)) ? "arte" : "";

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

    // ---------- onboarding: daqui para baixo só administrador ----------
    if (b.acao === "modelo" || b.acao === "criar") {
      if (!escreve) return json({ erro: "Só o administrador cria listas no ClickUp." }, 403);
    }
    if (b.acao === "modelo") {
      // lê a lista modelo: pasta, status, visualizações e quem costuma ficar nas tarefas de arte e de vídeo
      if (!idOk(b.lista)) return json({ erro: "Escolha a lista modelo." }, 400);
      const [{ teams }, lista, vr, tr] = await Promise.all([
        get("/team"), get(`/list/${b.lista}`), get(`/list/${b.lista}/view`),
        get(`/list/${b.lista}/task?archived=false&subtasks=false&page=0`),
      ]);
      const sug: Record<string, Record<string, number>> = { arte: {}, video: {} };
      const status = String(b.status || "raiz").toLowerCase();
      for (const t of tr.tasks || []) {
        if (String(t.status?.status || "").toLowerCase() !== status) continue;
        const tipo = tipoDaTag((t.tags || []).map((x: any) => x.name));
        if (!tipo) continue;
        for (const a of t.assignees || []) sug[tipo][a.id] = (sug[tipo][a.id] || 0) + 1;
      }
      const tags = new Set<string>();
      for (const t of tr.tasks || []) for (const x of t.tags || []) tags.add(x.name);
      return json({
        lista: { id: lista.id, nome: lista.name },
        pasta: lista.folder && !lista.folder.hidden ? { id: lista.folder.id, nome: lista.folder.name } : null,
        espaco: lista.space ? { id: lista.space.id, nome: lista.space.name } : null,
        status: (lista.statuses || []).map((s: any) => s.status),
        views: viewsDe(vr).map((v: any) => ({ nome: v.name, tipo: v.type })),
        tags: [...tags],
        membros: membrosDe(teams),
        sugestao: { arte: Object.keys(sug.arte).map(Number), video: Object.keys(sug.video).map(Number) },
      });
    }
    if (b.acao === "criar") {
      const nome = String(b.nome || "").trim().slice(0, 120);
      if (!nome) return json({ erro: "Falta o nome do cliente." }, 400);
      if (!idOk(b.modelo)) return json({ erro: "Escolha a lista modelo nos ajustes do onboarding." }, 400);
      const artes = Math.max(0, Math.min(60, Math.floor(+b.artes || 0))), videos = Math.max(0, Math.min(60, Math.floor(+b.videos || 0)));
      const c = b.cfg || {};
      const ids = (x: unknown) => (Array.isArray(x) ? x : []).map(Number).filter((n) => Number.isFinite(n) && n > 0).slice(0, 20);
      const avisos: string[] = [];

      const [{ teams }, modelo] = await Promise.all([get("/team"), get(`/list/${b.modelo}`)]);
      const pasta = modelo.folder && !modelo.folder.hidden ? modelo.folder.id : null;
      if (!pasta) return json({ erro: "A lista modelo não está dentro de uma pasta. Escolha uma lista que esteja na pasta dos clientes." }, 400);

      // não duplica: se já existe lista com esse nome na pasta, devolve ela
      const { lists } = await get(`/folder/${pasta}/list?archived=false`);
      const igual = (lists || []).find((l: any) => String(l.name).trim().toLowerCase() === nome.toLowerCase());
      const equipe = (teams || []).find((t: any) => true)?.id;
      const urlDe = (id: string) => equipe ? `https://app.clickup.com/${equipe}/v/li/${id}` : "";
      if (igual && !b.mesmoAssim) return json({ existe: { id: igual.id, nome: igual.name, url: urlDe(igual.id) } });

      const nova = await call("POST", `/folder/${pasta}/list`, { name: nome });

      // visualizações: copia as do modelo (Lista, Quadro, Calendário, Artes, Vídeos…). As que o ClickUp já criou sozinho são ajustadas.
      const campos = (v: any) => {
        const o: Record<string, unknown> = { name: v.name, type: v.type };
        for (const k of ["grouping", "divide", "sorting", "filters", "columns", "team_sidebar", "settings"]) if (v[k] !== undefined) o[k] = v[k];
        return o;
      };
      const views: string[] = [];
      try {
        const [vm, vn] = await Promise.all([get(`/list/${b.modelo}/view`), get(`/list/${nova.id}/view`)]);
        const livres = viewsDe(vn);
        for (const v of viewsDe(vm)) {
          try {
            const iA = livres.findIndex((x: any) => x.type === v.type && x.name === v.name), iT = iA >= 0 ? iA : livres.findIndex((x: any) => x.type === v.type);
            if (iT >= 0) { const x = livres.splice(iT, 1)[0]; await call("PUT", `/view/${x.id}`, campos(v)); }
            else await call("POST", `/list/${nova.id}/view`, campos(v));
            views.push(v.name);
          } catch (e) { avisos.push(`Visualização "${v.name}" não foi copiada: ${(e as Error).message}`); }
        }
      } catch (e) { avisos.push("Não deu para copiar as visualizações: " + (e as Error).message); }

      // status das tarefas novas (ex.: RAIZ)
      let status: string | undefined;
      try {
        const ln = await get(`/list/${nova.id}`);
        const alvo = String(c.status || "raiz").toLowerCase();
        status = (ln.statuses || []).map((s: any) => s.status).find((s: string) => s.toLowerCase() === alvo);
        if (!status) avisos.push(`A lista nova não tem o status "${c.status || "raiz"}". As tarefas ficaram no primeiro status.`);
      } catch (_) { /* segue sem status */ }

      const tarefas: { name: string; tags: string[]; assignees: number[] }[] = [];
      const n2 = (i: number) => String(i).padStart(2, "0");
      for (let i = 1; i <= artes; i++) tarefas.push({ name: `${c.nomeArte || "ARTE"} ${n2(i)}`, tags: c.tagArte ? [c.tagArte] : [], assignees: ids(c.respArte) });
      for (let i = 1; i <= videos; i++) tarefas.push({ name: `${c.nomeVideo || "VIDEO"} ${n2(i)}`, tags: c.tagVideo ? [c.tagVideo] : [], assignees: ids(c.respVideo) });
      let criadas = 0;
      for (const t of tarefas) {   // uma por vez, para ficarem na ordem (ARTE 01, 02… VIDEO 01, 02…)
        try { await call("POST", `/list/${nova.id}/task`, { ...t, ...(status ? { status } : {}) }); criadas++; }
        catch (e) { avisos.push(`Tarefa ${t.name} não foi criada: ${(e as Error).message}`); }
      }
      return json({ lista: { id: nova.id, nome: nova.name, url: urlDe(nova.id) }, pasta: modelo.folder.name, views, criadas, total: tarefas.length, avisos });
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: String((e as Error)?.message || e) }, 500);
  }
});
