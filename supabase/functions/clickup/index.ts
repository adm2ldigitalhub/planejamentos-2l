// Função do Supabase: conversa com o ClickUp para a aba Postagens e para o onboarding de cliente.
// Leitura (Postagens): listas e tarefas. Escrita (administrador ou coordenação, só quando aperta "Criar no ClickUp"):
// cria a lista do cliente na mesma pasta da lista modelo, copia as visualizações escolhidas do modelo e cria as tarefas do pacote;
// e, quando o administrador troca alguém da equipe do cliente, troca o responsável nas tarefas em RAIZ daquela lista.
// Planejamento: lê as tarefas de arte do mês com o link do Drive (quem tem Planejamentos também pode).
// Robô das artes (acao "robo_artes", só o agendador do banco com x-cron-secret): a cada 20 min grava em cliente_artes as artes
// do mês atual e do próximo de cada cliente (pronto, programado/agendado ou postado) com os links do Drive; o link do cliente lê de lá.
// Lê as tarefas numa busca só e só abre os comentários de tarefa nova ou que mudou (no máximo 40 por rodada).
// Implementação: lê a lista IMPLEMENTAÇÃO (pasta PROJETOS), guardada 1 hora; o administrador põe/tira a etiqueta "pago" de uma tarefa.
// Briefing de atualização (acao "atualizacao", coordenação): tarefa do cliente na IMPLEMENTAÇÃO com o designer da roleta e os links.
// Só apaga uma lista quando o administrador pede na ficha e digita APAGAR para confirmar.
// Limite do ClickUp: 100 consultas por minuto por token. Por isso as tarefas vêm numa busca só (todas as listas juntas),
// o resultado fica guardado 5 minutos na tabela clickup_cache (vale para todo mundo) e, se o ClickUp pedir pausa, a função espera e tenta de novo.
// Segredo necessário: CLICKUP_TOKEN (token pessoal do ClickUp, começa com "pk_"). Quem cadastra é o administrador.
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
const idOk = (x: unknown) => typeof x === "string" && /^\w+$/.test(x);
const idsUsuarios = (x: unknown) => (Array.isArray(x) ? x : []).map(Number).filter((n) => Number.isFinite(n) && n > 0).slice(0, 20);

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function lerCache(chave: string, maxMin: number) {
  const { data } = await sb.from("clickup_cache").select("dados,em").eq("chave", chave).maybeSingle();
  if (!data || Date.now() - new Date(data.em).getTime() > maxMin * 60000) return null;
  return data as { dados: any; em: string };
}
async function gravarCache(chave: string, dados: unknown) {
  const em = new Date().toISOString();
  await sb.from("clickup_cache").upsert({ chave, dados, em });
  return em;
}

async function permissoes(req: Request): Promise<string[]> {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data } = await sb.auth.getUser(jwt);
  const email = (data?.user?.email || "").toLowerCase();
  if (!email) return [];
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  return Array.isArray(t?.perms) ? t.perms : [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const cronH = req.headers.get("x-cron-secret");
  let robo = false;
  if (cronH) {
    const { data: ok } = await sb.rpc("trafego_cron_ok", { p: cronH });
    if (ok !== true) return json({ erro: "Chave errada." }, 401);
    robo = true;
  }
  const perms = robo ? [] : await permissoes(req);
  const le = perms.some((p) => p === "postagens" || p === "acessos" || p === "contratos" || p === "coordenacao");
  const admin = perms.includes("acessos");   // S4: administrador = só "acessos"
  const escreve = admin || perms.includes("coordenacao");   // coordenação cria lista e troca equipe
  const planeja = perms.includes("planejamentos");   // social media: só lê as artes do mês (acao "artes")
  if (!robo && !le && !planeja) return json({ erro: "Seu login não tem acesso a Postagens." }, 403);
  const token = Deno.env.get("CLICKUP_TOKEN");
  if (!token) return json({ semToken: true });
  const call = async (method: string, path: string, body?: unknown, tentativa = 0): Promise<any> => {
    const r = await fetch(API + path, {
      method,
      headers: { Authorization: token, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 429 && tentativa < 3) {
      // o ClickUp diz quando libera (X-RateLimit-Reset, em segundos); espera até lá (no máximo 25 s) e tenta de novo
      const reset = Number(r.headers.get("X-RateLimit-Reset") || 0) * 1000;
      await espera(Math.min(25000, Math.max(2000, reset ? reset - Date.now() + 500 : 5000)));
      return call(method, path, body, tentativa + 1);
    }
    if (r.status === 401) throw new Aviso("O token do ClickUp não foi aceito. Gere outro e atualize o segredo CLICKUP_TOKEN.");
    if (r.status === 429) throw new Aviso("O ClickUp pediu para esperar um pouco (muitas consultas). Tente de novo em 1 minuto.");
    if (!r.ok) { console.error("ClickUp", r.status, (await r.text()).slice(0, 500)); throw new Aviso(`ClickUp respondeu ${r.status}.`); }
    const txt = await r.text();
    return txt ? JSON.parse(txt) : {};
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
  // ---------- robô das artes: tarefas de arte das listas dos clientes → cliente_artes ----------
  const RX_DRIVE = /(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=|thumbnail\?id=)([\w-]{20,})/g;
  const driveIds = (t: string) => [...String(t || "").matchAll(RX_DRIVE)].map((m) => m[1]);
  async function roboArtes(so: string) {
    const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    const sem = (x: string) => String(x || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
    const br = new Date(Date.now() - 3 * 36e5), y = br.getUTCFullYear(), mo = br.getUTCMonth();
    const chave = (yy: number, mm: number) => { const d = new Date(Date.UTC(yy, mm, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
    const m0 = chave(y, mo), m1 = chave(y, mo + 1);
    const { data: cfg } = await sb.from("post_clientes").select("client_id,clickup_list").not("clickup_list", "is", null);
    const { data: cls } = await sb.from("clients").select("id,status,due_day");
    const venceDia: Record<string, number> = {};
    for (const c of cls || []) venceDia[c.id] = +c.due_day || 30;
    const vivos = new Set((cls || []).filter((c: any) => !["inativo", "encerrado"].includes(String(c.status || ""))).map((c: any) => c.id));
    const porLista: Record<string, string[]> = {};
    for (const r of cfg || []) if (vivos.has(r.client_id) && idOk(r.clickup_list) && (!so || r.client_id === so)) (porLista[r.clickup_list] ||= []).push(r.client_id);
    const listas = Object.keys(porLista);
    if (!listas.length) return { ok: true, clientes: 0 };
    // artes (mesma regra da acao "artes"): tag de vídeo não; tag de arte ou nome começando com "arte" sim
    const ehArte = (k: any) => {
      const tg = (k.tags || []).map((x: any) => sem(x.name || ""));
      if (tg.some((x: string) => /video/.test(x))) return false;
      if (tg.some((x: string) => /arte/.test(x))) return true;
      return /^arte\b/.test(sem(k.name || ""));
    };
    // só o que pode aparecer para o cliente (a regra fina fica no status-clickup.js do site)
    const visivel = (k: any) => ["closed", "done"].includes(k.status?.type) || /pronto|programad|agendad|conclu|postad/.test(sem(k.status?.status || ""));
    // mês da arte (regra do dono, 18/12/2026): a etiqueta do mês manda (é o pacote daquele mês), a não ser que a data da tarefa
    // passe mais de 15 dias do vencimento do cliente para aquele pacote; aí vale o mês da data. Sem etiqueta: o mês da data; sem nada, o mês atual.
    // Vencimento do pacote (pós-pago): quem vence dia 10 paga o pacote no dia 10 do mês seguinte; dia 20 ou 30, no próprio mês.
    const mesDe = (k: any, cid: string) => {
      const q = +k.due_date || +k.date_done || +k.date_closed || 0;
      const porData = q ? (() => { const d = new Date(q - 3 * 36e5); return chave(d.getUTCFullYear(), d.getUTCMonth()); })() : "";
      let ty = 0, ti = -1;
      for (const t of k.tags || []) {
        const i = MESES.indexOf(sem(t.name || "")); if (i < 0) continue;
        ty = y; const dd = i - mo; if (dd > 6) ty--; else if (dd < -6) ty++; ti = i; break;
      }
      if (ti < 0) return porData || m0;
      if (!q) return chave(ty, ti);
      const dia = venceDia[cid] || 30, mv = ti + (dia <= 10 ? 1 : 0);
      const ultimo = new Date(Date.UTC(ty, mv + 1, 0)).getUTCDate();
      const limite = Date.UTC(ty, mv, Math.min(dia, ultimo) + 15, 23, 59, 59) + 3 * 36e5;   // fim do 15º dia, horário de Brasília
      return q <= limite ? chave(ty, ti) : porData;
    };
    const tarefas: any[] = [];
    let chamadas = 0;
    const { teams } = await get("/team"); chamadas++;
    const desde = Date.now() - 75 * 864e5;
    for (const t of teams || []) for (let i = 0; i < listas.length; i += 80) {
      const qs = listas.slice(i, i + 80).map((x) => `list_ids[]=${x}`).join("&");
      for (let page = 0; page < 40; page++) {
        const { tasks, last_page } = await get(`/team/${t.id}/task?${qs}&archived=false&include_closed=true&subtasks=false&date_updated_gt=${desde}&page=${page}`); chamadas++;
        for (const k of tasks || []) if (!k.parent && ehArte(k) && visivel(k)) {
          // o mês depende do vencimento de cada cliente da lista
          const meses: Record<string, string> = {};
          for (const cid of porLista[String(k.list?.id || "")] || []) { const m = mesDe(k, cid); if (m === m0 || m === m1) meses[cid] = m; }
          if (Object.keys(meses).length) tarefas.push({ k, meses });
        }
        if (last_page === true || (tasks || []).length < 100) break;
      }
    }
    const ids = [...new Set(Object.values(porLista).flat())];
    const { data: antes } = await sb.from("cliente_artes").select("task_id,client_id,drive,atualizado").in("client_id", ids);
    const velho: Record<string, { drive: string[]; atualizado: string }> = {};
    for (const r of antes || []) velho[r.task_id] = { drive: r.drive || [], atualizado: r.atualizado || "" };
    const em = new Date().toISOString(), linhas: any[] = [], ficam = new Set<string>();
    let lidos = 0, faltam = 0;
    for (const { k, meses } of tarefas) {
      const v = velho[k.id], mudou = !v || v.atualizado !== String(k.date_updated || "");
      let drive = v ? v.drive : [], leu = false;
      if (mudou) {
        if (lidos >= 40) { faltam++; if (!v) continue; }   // fica para a próxima rodada
        else {
          lidos++; leu = true;
          let achados = [...driveIds(k.text_content || k.description || "")];
          for (const a of k.attachments || []) achados.push(...driveIds(a.url || ""));
          try {
            const { comments } = await get(`/task/${k.id}/comment`); chamadas++;
            // o link fica no texto ou no cartão de imagem (bookmark) do comentário: procura no comentário inteiro.
            // Os comentários vêm do mais novo para o mais velho. Carrossel (uma imagem por comentário): todos, do mais velho
            // para o mais novo (ordem dos slides). Arte simples: só o comentário mais novo que tiver link (a versão final).
            const carrossel = /carross|card\s*2/i.test(`${k.name} ${k.text_content || ""} ${(k.tags || []).map((x: any) => x.name).join(" ")}`);
            const porComentario = (comments || []).map((c: any) => driveIds(JSON.stringify(c))).filter((x: string[]) => x.length);
            if (carrossel) achados = [...porComentario.reverse().flat(), ...achados];
            else if (porComentario.length) achados = [...porComentario[0], ...achados];
          } catch (_) { /* sem comentários */ }
          drive = [...new Set(achados)].slice(0, 20);
        }
      }
      const atualizado = leu ? String(k.date_updated || "") : (v?.atualizado || "");
      for (const cid of Object.keys(meses)) {
        ficam.add(k.id + "|" + cid);
        linhas.push({ task_id: k.id, client_id: cid, mes: meses[cid], nome: k.name || "", status: k.status?.status || "", tipo: k.status?.type || "",
          prazo: k.due_date ? +k.due_date : null, feito: k.date_done ? +k.date_done : k.date_closed ? +k.date_closed : null, drive, atualizado, em });
      }
    }
    for (let i = 0; i < linhas.length; i += 300) {
      const { error } = await sb.from("cliente_artes").upsert(linhas.slice(i, i + 300));
      if (error) throw error;
    }
    // tira o que não aparece mais (status voltou, mudou de mês, saiu da lista)
    const sai = (antes || []).filter((r: any) => !ficam.has(r.task_id + "|" + r.client_id));
    for (const r of sai) await sb.from("cliente_artes").delete().eq("task_id", r.task_id).eq("client_id", r.client_id);
    return { ok: true, meses: [m0, m1], clientes: ids.length, artes: tarefas.length, comentarios_lidos: lidos, faltam_ler: faltam, removidas: sai.length, chamadas, em };
  }
  const tipoDaTag = (tags: string[]) => tags.some((t) => /v[ií]deo/i.test(t)) ? "video" : tags.some((t) => /arte/i.test(t)) ? "arte" : "";

  try {
    const b = await req.json().catch(() => ({}));
    if (robo) {
      if (b.acao === "robo_artes") return json(await roboArtes(typeof b.cliente === "string" ? b.cliente : ""));
      // diagnóstico (só o agendador): de onde vem a imagem de uma tarefa (comentários, descrição, anexos)
      if (b.acao === "robo_ver" && idOk(b.tarefa)) {
        const t = await get(`/task/${b.tarefa}`), { comments } = await get(`/task/${b.tarefa}/comment`);
        return json({ desc: String(t.text_content || "").slice(0, 300), anexos: (t.attachments || []).map((a: any) => ({ url: a.url, ext: a.extension })),
          comentarios: (comments || []).slice(0, 4).map((c: any) => JSON.stringify(c.comment || []).slice(0, 700)) });
      }
      return json({ erro: "Ação desconhecida." }, 400);
    }
    if (!le && b.acao !== "artes") return json({ erro: "Seu login não tem acesso a Postagens." }, 403);

    // ---------- artes do mês para o planejamento: tarefas de arte da lista do cliente + link do Drive (comentários, descrição ou anexos) ----------
    // O nome da tarefa é o nome da arte. Conta para o mês pela etiqueta do mês (ex.: "janeiro") ou, sem etiqueta, pelo prazo.
    if (b.acao === "artes") {
      const lista = idOk(b.lista) ? String(b.lista) : "";
      const mes = /^\d{4}-\d{2}$/.test(String(b.mes || "")) ? String(b.mes) : "";
      if (!lista || !mes) return json({ erro: "Faltou a lista do ClickUp ou o mês." }, 400);
      const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
      const sem = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
      const nomeMes = MESES[+mes.slice(5) - 1];
      const ehArte = (k: any) => {
        const tg = (k.tags || []).map((x: any) => sem(x.name || ""));
        if (tg.some((x: string) => /video/.test(x))) return false;
        if (tg.some((x: string) => /arte/.test(x))) return true;
        return /^arte\b/.test(sem(k.name || ""));
      };
      const doMes = (k: any) => {
        const tg = (k.tags || []).map((x: any) => sem(x.name || ""));
        const algumMes = tg.filter((x: string) => MESES.includes(x));
        if (algumMes.length) return algumMes.includes(nomeMes);
        if (!k.due_date) return false;
        const d = new Date(+k.due_date - 3 * 3600e3);   // horário de Brasília
        return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}` === mes;
      };
      const tarefas: any[] = [];
      for (let page = 0; page < 10; page++) {
        const { tasks, last_page } = await get(`/list/${lista}/task?archived=false&include_closed=true&subtasks=false&page=${page}`);
        for (const k of tasks || []) if (ehArte(k) && doMes(k)) tarefas.push(k);
        if (last_page === true || (tasks || []).length < 100) break;
      }
      const RX = /(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=|thumbnail\?id=)([\w-]{20,})/g;
      const idsDe = (t: string) => [...String(t || "").matchAll(RX)].map((m) => m[1]);
      const out: Record<string, unknown>[] = [];
      for (const k of tarefas.slice(0, 60)) {
        let ids = [...idsDe(k.text_content || k.description || "")];
        for (const a of k.attachments || []) ids.push(...idsDe(a.url || ""));
        try {
          const { comments } = await get(`/task/${k.id}/comment`);
          // comentários vêm do mais novo para o mais velho; vale o mais novo que tiver link
          for (const c of comments || []) {
            const achou = idsDe(JSON.stringify(c));   // texto ou cartão de imagem (bookmark)
            if (achou.length) { ids = [...achou, ...ids]; break; }
          }
        } catch (_) { /* sem comentários */ }
        ids = [...new Set(ids)];
        out.push({ id: k.id, nome: k.name, url: k.url, status: k.status?.status || "", prazo: k.due_date ? +k.due_date : null, drive: ids });
      }
      out.sort((a: any, b: any) => (a.prazo || 9e15) - (b.prazo || 9e15));
      return json({ artes: out, total: tarefas.length });
    }
    if (b.acao === "listas") {
      if (!b.novo) { const c = await lerCache("listas", 10); if (c) return json({ listas: c.dados, em: c.em }); }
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
      const em = await gravarCache("listas", out);
      return json({ listas: out, em });
    }
    if (b.acao === "tarefas") {
      const ids: string[] = [...new Set((Array.isArray(b.listas) ? b.listas : []).map(String).filter((x: string) => /^\w+$/.test(x)))].slice(0, 200) as string[];
      if (!ids.length) return json({ tarefas: [] });
      const filtra = (ts: any[], em: string) => json({ tarefas: ts.filter((t) => ids.includes(t.lista)), em });
      if (!b.novo) {
        const c = await lerCache("tarefas", 5);
        if (c && ids.every((x) => (c.dados.listas || []).includes(x))) return filtra(c.dados.tarefas || [], c.em);
      }
      const desde = Date.now() - 45 * 864e5;   // abertas + fechadas nos últimos 45 dias
      const tarefas: Record<string, unknown>[] = [];
      const { teams } = await get("/team");
      for (const t of teams || []) {
        for (let i = 0; i < ids.length; i += 80) {
          const qs = ids.slice(i, i + 80).map((x) => `list_ids[]=${x}`).join("&");
          for (let page = 0; page < 40; page++) {
            const { tasks, last_page } = await get(`/team/${t.id}/task?${qs}&archived=false&include_closed=true&subtasks=true&date_updated_gt=${desde}&page=${page}`);
            for (const k of tasks || []) tarefas.push({
              id: k.id, lista: String(k.list?.id || ""), nome: k.name, url: k.url, status: k.status?.status || "", cor: k.status?.color || "", tipo: k.status?.type || "",
              prazo: k.due_date ? +k.due_date : null, feito: k.date_done ? +k.date_done : k.date_closed ? +k.date_closed : null,
              responsaveis: (k.assignees || []).map((x: any) => x.username || x.email || ""), tags: (k.tags || []).map((x: any) => x.name),
              pai: k.parent || null,
            });
            if (last_page === true || (tasks || []).length < 100) break;
          }
        }
      }
      const em = await gravarCache("tarefas", { listas: ids, tarefas });
      return filtra(tarefas, em);
    }

    // ---------- implementação: lista IMPLEMENTAÇÃO da pasta PROJETOS (uma tarefa por cliente) ----------
    if (b.acao === "implantacao") {
      if (!b.novo) { const c = await lerCache("implantacao", 60); if (c) return json({ ...c.dados, em: c.em }); }
      let lista = idOk(b.lista) ? String(b.lista) : "";
      if (!lista) {   // acha pelo nome: lista "IMPLEMENTAÇÃO" na pasta "PROJETOS"
        const c = await lerCache("listas", 60 * 24 * 30);
        const ach = ((c?.dados || []) as any[]).find((l) => /implementa|implanta/i.test(l.nome) && /projeto/i.test(l.pasta || ""));
        if (ach) lista = String(ach.id);
      }
      if (!lista) return json({ erro: "Não achei a lista IMPLEMENTAÇÃO na pasta PROJETOS. Abra Postagens > Listas uma vez e tente de novo." }, 404);
      const info = await get(`/list/${lista}`);
      const tarefas: Record<string, unknown>[] = [];
      for (let page = 0; page < 10; page++) {
        const r = await get(`/list/${lista}/task?archived=false&include_closed=true&subtasks=false&page=${page}`);
        for (const k of r.tasks || []) tarefas.push({
          id: k.id, nome: k.name, url: k.url, status: k.status?.status || "", cor: k.status?.color || "", tipo: k.status?.type || "",
          tags: (k.tags || []).map((x: any) => x.name), prazo: k.due_date ? +k.due_date : null, criado: k.date_created ? +k.date_created : null,
          feito: k.date_done ? +k.date_done : k.date_closed ? +k.date_closed : null, responsaveis: (k.assignees || []).map((x: any) => x.username || x.email || ""),
        });
        if (r.last_page === true || (r.tasks || []).length < 100) break;
      }
      const dados = { lista: { id: lista, nome: info.name }, status: (info.statuses || []).map((s: any) => ({ nome: s.status, tipo: s.type, cor: s.color })), tarefas };
      const em = await gravarCache("implantacao", dados);
      return json({ ...dados, em });
    }
    if (b.acao === "etiqueta") {
      // marca/desmarca a etiqueta (ex.: "pago") numa tarefa da implementação. Só administrador.
      if (!admin) return json({ erro: "Só o administrador marca como pago." }, 403);
      const tag = String(b.tag || "").trim().toLowerCase();
      if (!idOk(b.tarefa) || !/^[\p{L}\d ._-]{1,30}$/u.test(tag)) return json({ erro: "Tarefa ou etiqueta inválida." }, 400);
      await call(b.ligar ? "POST" : "DELETE", `/task/${b.tarefa}/tag/${encodeURIComponent(tag)}`);
      await sb.from("clickup_cache").delete().eq("chave", "implantacao");
      return json({ ok: true });
    }

    // ---------- briefing de atualização (reunião de onboarding): tarefa do cliente na lista IMPLEMENTAÇÃO ----------
    // Acha a tarefa do cliente (ligada na ficha, salva antes ou pelo nome) ou cria uma; põe o designer da vez (roleta
    // Eduardo → Jéssica → Eduardo…), a social media e o tráfego pago (se o cliente tem), prazo de 10 dias, status "briefing ok"
    // e um comentário com o link do briefing e do PDF no Drive. Com so_link, só comenta o link do Drive.
    if (b.acao === "atualizacao") {
      if (!escreve) return json({ erro: "Só administrador ou coordenação gera o briefing no ClickUp." }, 403);
      const cid = String(b.client_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(cid)) return json({ erro: "Cliente inválido." }, 400);
      const urlOk = (u: unknown, re: RegExp) => typeof u === "string" && re.test(u) && u.length < 400 ? u : "";
      const briefing = urlOk(b.briefing_url, /^https:\/\/auria\.2ldigitalhub\.com\/atualizacao\.html\?c=[0-9a-f-]{36}$/i);
      const drive = urlOk(b.drive_url, /^https:\/\/drive\.google\.com\/file\/d\/[\w-]{20,}\/view$/);
      const [{ data: cli }, { data: reg }] = await Promise.all([
        sb.from("clients").select("id,name,traffic,impl_task").eq("id", cid).maybeSingle(),
        sb.from("cliente_atualizacao").select("designer,clickup_task").eq("client_id", cid).maybeSingle()]);
      if (!cli) return json({ erro: "Cliente não encontrado." }, 404);
      const avisos: string[] = [];
      const comentar = (id: string, linhas: string[]) => call("POST", `/task/${id}/comment`, { comment_text: linhas.filter(Boolean).join("\n"), notify_all: false });
      if (b.so_link) {
        const id = reg?.clickup_task || cli.impl_task;
        if (!idOk(id) || !drive) return json({ ok: false });
        await comentar(id, [`📁 PDF do briefing no Drive: ${drive}`]);
        return json({ ok: true });
      }
      // lista IMPLEMENTAÇÃO
      let lista = "";
      { const c = await lerCache("implantacao", 60 * 24 * 30); lista = String(c?.dados?.lista?.id || ""); }
      if (!idOk(lista)) {
        const c = await lerCache("listas", 60 * 24 * 30);
        lista = String(((c?.dados || []) as any[]).find((l) => /implementa|implanta/i.test(l.nome) && /projeto/i.test(l.pasta || ""))?.id || "");
      }
      if (!idOk(lista)) return json({ erro: "Não achei a lista IMPLEMENTAÇÃO. Abra Postagens > Listas uma vez e tente de novo." }, 404);
      const [{ teams }, info] = await Promise.all([get("/team"), get(`/list/${lista}`)]);
      const membros = membrosDe(teams) as unknown as { id: number; nome: string }[];
      const quem = (re: RegExp) => membros.find((m) => re.test(m.nome.normalize("NFD").replace(/\p{M}/gu, "")));
      const RODA = [quem(/eduardo.*design/i) || quem(/^eduardo/i), quem(/jessica/i)].filter(Boolean) as { id: number; nome: string }[];
      const social = quem(/camila/i), trafego = quem(/trafego pago/i);
      const primeiro = (m?: { nome: string }) => m ? m.nome.split(/\s+/)[0] : "";
      // tarefas da lista (para achar a do cliente e ver quem foi o último designer)
      const tasks: any[] = [];
      for (let page = 0; page < 10; page++) {
        const r = await get(`/list/${lista}/task?archived=false&include_closed=true&subtasks=false&page=${page}`);
        tasks.push(...(r.tasks || []));
        if (r.last_page === true || (r.tasks || []).length < 100) break;
      }
      const sem = (x: string) => String(x || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\b(ltda|eireli|me)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
      const alvoId = [reg?.clickup_task, cli.impl_task].find((x) => idOk(x));
      let task = alvoId ? tasks.find((t) => t.id === alvoId) : null;
      if (!task) task = tasks.filter((t) => sem(t.name) === sem(cli.name)).sort((a, b) => +b.date_created - +a.date_created)[0] || null;
      // designer: o que já está na tarefa, o salvo antes ou o próximo da roleta
      const ehRoda = (id: number) => RODA.find((m) => +m.id === +id);
      let designer = task ? (task.assignees || []).map((a: any) => ehRoda(a.id)).find(Boolean) : null;
      if (!designer && reg?.designer) designer = RODA.find((m) => primeiro(m) === reg.designer) || null;
      if (!designer && RODA.length) {
        const { data: ult } = await sb.from("cliente_atualizacao").select("designer,gerado_em").not("designer", "is", null).neq("client_id", cid).order("gerado_em", { ascending: false, nullsFirst: false }).limit(1);
        let ultimo = ult?.[0]?.designer ? RODA.find((m) => primeiro(m) === ult[0].designer) : null;
        if (!ultimo) for (const t of [...tasks].sort((a, b) => +b.date_created - +a.date_created)) {
          const d = (t.assignees || []).map((a: any) => ehRoda(a.id)).find(Boolean); if (d) { ultimo = d; break; }
        }
        designer = RODA[ultimo ? (RODA.indexOf(ultimo) + 1) % RODA.length : 0];
      }
      if (!designer) avisos.push("Não achei o Eduardo nem a Jéssica no ClickUp: a tarefa ficou sem designer.");
      const add = [designer, social, cli.traffic ? trafego : null].filter(Boolean).map((m: any) => +m.id);
      const statuses = (info.statuses || []).map((s: any) => String(s.status));
      const stOk = statuses.find((s: string) => /briefing ok/i.test(s));
      const prazoMs = Date.now() + 10 * 864e5;
      const prazo = new Date(prazoMs - 3 * 36e5).toISOString().slice(0, 10).split("-").reverse().join("/");
      let criada = false;
      if (task) {
        const tem = new Set((task.assignees || []).map((a: any) => +a.id));
        const body: Record<string, unknown> = { assignees: { add: add.filter((x) => !tem.has(x)), rem: [] } };
        if (stOk && /aguardando briefing/i.test(task.status?.status || "")) body.status = stOk;
        if (!task.due_date) { body.due_date = prazoMs; body.due_date_time = false; }
        await call("PUT", `/task/${task.id}`, body);
      } else {
        task = await call("POST", `/list/${lista}/task`, { name: String(cli.name).toUpperCase(), assignees: add, ...(stOk ? { status: stOk } : {}), due_date: prazoMs, due_date_time: false });
        criada = true;
      }
      try {
        await comentar(task.id, ["📝 Briefing de atualização preenchido na reunião de onboarding.", briefing && `Briefing: ${briefing}`, drive && `📁 PDF no Drive: ${drive}`,
          designer ? `🎨 Designer: ${primeiro(designer)}` : "", `⏰ Prazo: ${task.due_date && !criada ? new Date(+task.due_date - 3 * 36e5).toISOString().slice(0, 10).split("-").reverse().join("/") : prazo}`]);
      } catch (e) { avisos.push("A tarefa ficou pronta, mas o comentário com os links não entrou: " + (e as Error).message); }
      const url = task.url || `https://app.clickup.com/t/${task.id}`;
      await sb.from("cliente_atualizacao").upsert({ client_id: cid, designer: primeiro(designer) || null, clickup_task: task.id, clickup_url: url }, { onConflict: "client_id" });
      if (!cli.impl_task) await sb.from("clients").update({ impl_task: task.id }).eq("id", cid);
      await sb.from("clickup_cache").delete().eq("chave", "implantacao");
      return json({ criada, id: task.id, url, designer: primeiro(designer), prazo: task.due_date && !criada ? new Date(+task.due_date - 3 * 36e5).toISOString().slice(0, 10).split("-").reverse().join("/") : prazo, avisos });
    }

    // ---------- onboarding: criar e trocar = administrador ou coordenação; modelo e apagar = só administrador ----------
    if ((b.acao === "criar" || b.acao === "trocar") && !escreve) return json({ erro: "Só administrador ou coordenação mexe no ClickUp." }, 403);
    if ((b.acao === "modelo" || b.acao === "apagar") && !admin) return json({ erro: "Só o administrador pode fazer isso." }, 403);
    if (b.acao === "apagar") {
      // primeiro mostra o que vai ser apagado; só apaga com confirmar=true (o administrador digitou APAGAR)
      if (!idOk(b.lista)) return json({ erro: "Lista inválida." }, 400);
      const r = await fetch(`${API}/list/${b.lista}`, { headers: { Authorization: token } });
      if (r.status === 429) return json({ erro: "O ClickUp pediu para esperar um pouco. Tente de novo em 1 minuto." }, 429);
      if (!r.ok) return json({ naoExiste: true });
      const lista = await r.json();
      if (!b.confirmar) {
        const t = await get(`/list/${b.lista}/task?archived=false&include_closed=true&subtasks=true&page=0`);
        return json({ nome: lista.name, tarefas: (t.tasks || []).length, mais: (t.tasks || []).length >= 100 });
      }
      await call("DELETE", `/list/${b.lista}`);
      await sb.from("clickup_cache").delete().in("chave", ["listas", "tarefas"]);
      return json({ ok: true });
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
      // modelos de lista salvos no ClickUp (Templates): com eles a lista nova já nasce com as visualizações na ordem e com os ícones certos
      const modelos: { id: string; nome: string }[] = [];
      for (const t of teams || []) {
        try { const r = await get(`/team/${t.id}/list_template`); for (const x of r.templates || []) modelos.push({ id: x.id, nome: x.name }); } catch (_) { /* sem acesso a modelos */ }
      }
      return json({
        lista: { id: lista.id, nome: lista.name },
        pasta: lista.folder && !lista.folder.hidden ? { id: lista.folder.id, nome: lista.folder.name } : null,
        espaco: lista.space ? { id: lista.space.id, nome: lista.space.name } : null,
        status: (lista.statuses || []).map((s: any) => s.status),
        views: viewsDe(vr).map((v: any) => ({ nome: v.name, tipo: v.type })),
        tags: [...tags],
        membros: membrosDe(teams),
        modelos,
        sugestao: { arte: Object.keys(sug.arte).map(Number), video: Object.keys(sug.video).map(Number) },
      });
    }
    if (b.acao === "criar") {
      const nome = String(b.nome || "").trim().slice(0, 120);
      if (!nome) return json({ erro: "Falta o nome do cliente." }, 400);
      if (!idOk(b.modelo)) return json({ erro: "Escolha a lista modelo nos ajustes do onboarding." }, 400);
      const artes = Math.max(0, Math.min(60, Math.floor(+b.artes || 0))), videos = Math.max(0, Math.min(60, Math.floor(+b.videos || 0)));
      const c = b.cfg || {};
      const ids = idsUsuarios;
      const soViews: string[] | null = Array.isArray(c.views) && c.views.length ? c.views.map(String) : null;   // só as visualizações escolhidas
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

      const tpl = typeof c.template === "string" && /^t-\w+$/.test(c.template) ? c.template : null;
      let nova: any;
      const views: string[] = [];
      if (tpl) {
        // lista criada pelo modelo salvo no ClickUp: visualizações (ordem, ícones, filtros) e status vêm prontos
        const r = await call("POST", `/folder/${pasta}/list_template/${tpl}`, { name: nome, options: { return_immediately: true, include_views: true } });
        const id = String(r.id || r.list?.id || "");
        if (!id) return json({ erro: "O ClickUp não devolveu a lista criada pelo modelo." }, 500);
        for (let i = 0; i < 12; i++) {   // o ClickUp termina de montar a lista em segundo plano
          try { nova = await get(`/list/${id}`); if ((nova.statuses || []).length) break; } catch (_) { /* ainda não existe */ }
          await espera(1500);
        }
        if (!nova) return json({ erro: "O ClickUp ainda está montando a lista pelo modelo. Espere 1 minuto e clique de novo (ele vai achar a lista e perguntar se liga)." }, 500);
        views.push("as do modelo");
        // não mexer nas visualizações criadas pelo modelo: alterar pela API apaga os ícones delas (testado em 08/12/2026)
        try { const ex = await get(`/list/${id}/task?archived=false&page=0`); if ((ex.tasks || []).length) avisos.push(`O modelo trouxe ${ex.tasks.length} tarefa(s) junto. Salve o modelo a partir de uma lista sem tarefas.`); } catch (_) { /* segue */ }
      } else nova = await call("POST", `/folder/${pasta}/list`, { name: nome });
      await sb.from("clickup_cache").delete().eq("chave", "listas");   // a lista nova tem que aparecer na hora

      // visualizações: copia as do modelo (Lista, Quadro, Calendário, Artes, Vídeos…). As que o ClickUp já criou sozinho são ajustadas.
      const campos = (v: any) => {
        const o: Record<string, unknown> = { name: v.name, type: v.type };
        for (const k of ["grouping", "divide", "sorting", "filters", "columns", "team_sidebar", "settings"]) if (v[k] !== undefined) o[k] = v[k];
        return o;
      };
      if (!tpl) try {
        const [vm, vn] = await Promise.all([get(`/list/${b.modelo}/view`), get(`/list/${nova.id}/view`)]);
        const livres = viewsDe(vn);
        const ord = (x: any) => Number(x.orderindex ?? 999);
        for (const v of viewsDe(vm).filter((x: any) => !soViews || soViews.includes(x.name)).sort((a: any, b: any) => ord(a) - ord(b))) {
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
    if (b.acao === "trocar") {
      // troca responsáveis só nas tarefas do status escolhido (RAIZ) de uma lista: ex. social media Bruna -> Vitória
      if (!idOk(b.lista)) return json({ erro: "Cliente sem lista do ClickUp." }, 400);
      const alvo = String(b.status || "raiz").toLowerCase();
      const trocas = (Array.isArray(b.trocas) ? b.trocas : []).slice(0, 10)
        .map((t: any) => ({ tipo: String(t.tipo || "todos"), add: idsUsuarios(t.add), rem: idsUsuarios(t.rem) }))
        .filter((t: any) => t.add.length || t.rem.length);
      if (!trocas.length) return json({ alteradas: 0 });
      const tasks: any[] = [];
      for (let page = 0; page < 10; page++) {
        const r = await get(`/list/${b.lista}/task?archived=false&subtasks=true&page=${page}`);
        tasks.push(...(r.tasks || []));
        if (r.last_page === true || (r.tasks || []).length < 100) break;
      }
      let alteradas = 0;
      const avisos: string[] = [];
      for (const t of tasks) {
        if (String(t.status?.status || "").toLowerCase() !== alvo) continue;
        const tipo = tipoDaTag((t.tags || []).map((x: any) => x.name));
        const tem = new Set((t.assignees || []).map((a: any) => Number(a.id)));
        const add = new Set<number>(), rem = new Set<number>();
        for (const tr of trocas) {
          if (tr.tipo !== "todos" && tr.tipo !== tipo) continue;
          for (const x of tr.rem) if (tem.has(x)) rem.add(x);
          for (const x of tr.add) if (!tem.has(x)) add.add(x);
        }
        for (const x of add) rem.delete(x);
        if (!add.size && !rem.size) continue;
        try { await call("PUT", `/task/${t.id}`, { assignees: { add: [...add], rem: [...rem] } }); alteradas++; }
        catch (e) { avisos.push(`${t.name}: ${(e as Error).message}`); }
      }
      await sb.from("clickup_cache").delete().eq("chave", "tarefas");
      return json({ alteradas, avisos });
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: generico(e) }, 500);
  }
});
