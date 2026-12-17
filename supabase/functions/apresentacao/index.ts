// Função do Supabase: apresentação da atualização de identidade (lista IMPLEMENTAÇÃO do ClickUp).
// O designer salva o HTML e o PDF da apresentação na pasta do cliente no Drive (01.INSTITUCIONAL, aberta para quem tem o link)
// e cola o link dos dois arquivos num comentário da tarefa do cliente. Quando a tarefa entra em "pronto para aprovação"
// ou "aprovação cliente", esta função baixa o HTML do Drive e guarda em cliente_apresentacao:
//   - a equipe vê na ficha desde "pronto para aprovação";
//   - o cliente vê na área do cliente a partir de "aprovação cliente" (e depois: alteração, pagamento, aplicação, concluída);
//   - em "aprovação cliente" sem a etiqueta "pago", avisa o administrador no sino (uma vez por tarefa) para passar ao financeiro;
//   - em "aprovação cliente" com a apresentação no ar, avisa a coordenação/social para mandar ao cliente (uma vez por versão).
// Três jeitos de rodar:
//   1. webhook do ClickUp (na hora): mudança de status, de etiqueta ou comentário novo. Conferido pela assinatura X-Signature.
//   2. robô (x-cron-secret, a cada 30 min): confere a lista inteira e religa o webhook se o ClickUp tiver suspendido.
//   3. botão "Puxar agora" na ficha (login com Clientes, Coordenação, Esteira ou administrador).
// Segredo necessário: CLICKUP_TOKEN (o mesmo da função clickup).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "https://auria.2ldigitalhub.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const API = "https://api.clickup.com/api/v2";
const URL_FUNCAO = "https://qzfonkzhhbifbjcxrzdb.supabase.co/functions/v1/apresentacao";
const MAX_HTML = 25 * 1024 * 1024;
const idOk = (x: unknown) => typeof x === "string" && /^\w+$/.test(x);
const sem = (x: string) => String(x || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\b(ltda|eireli|me)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
const baixo = (x: string) => String(x || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const RX_DRIVE = /(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/g;
const driveIds = (t: string) => [...String(t || "").matchAll(RX_DRIVE)].map((m) => m[1]);
// status (sem acento, minúsculo)
const IMPORTA = /pronto para aprova|aprovacao cliente/;
const CLIENTE_VE = /aprovacao cliente|altera|aguardando pagamento|para aplica|complete|conclu/;

const token = Deno.env.get("CLICKUP_TOKEN") || "";
async function call(method: string, path: string, body?: unknown, tentativa = 0): Promise<any> {
  const r = await fetch(API + path, { method, headers: { Authorization: token, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 429 && tentativa < 3) { await new Promise((ok) => setTimeout(ok, 5000)); return call(method, path, body, tentativa + 1); }
  if (!r.ok) { console.error("ClickUp", r.status, (await r.text()).slice(0, 300)); throw new Error(`ClickUp respondeu ${r.status}.`); }
  const t = await r.text();
  return t ? JSON.parse(t) : {};
}
const get = (p: string) => call("GET", p);

async function hex(alg: "SHA-256", dados: Uint8Array) {
  return [...new Uint8Array(await crypto.subtle.digest(alg, dados))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmac(segredo: string, texto: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(texto)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function listaImpl(): Promise<string> {
  const { data } = await sb.from("clickup_cache").select("chave,dados").in("chave", ["implantacao", "listas"]);
  const impl = data?.find((x) => x.chave === "implantacao")?.dados?.lista?.id;
  if (idOk(String(impl || ""))) return String(impl);
  const l = ((data?.find((x) => x.chave === "listas")?.dados || []) as any[]).find((x) => /implementa|implanta/i.test(x.nome) && /projeto/i.test(x.pasta || ""));
  return l ? String(l.id) : "";
}

async function acharCliente(t: any) {
  const { data } = await sb.from("clients").select("id,name,impl_task,status");
  const cs = (data || []) as any[];
  return cs.find((c) => c.impl_task === t.id) || cs.find((c) => !c.impl_task && sem(c.name) && sem(c.name) === sem(t.name)) || null;
}

// baixa um arquivo aberto do Drive; só vale se o Drive mandar como anexo (página de login ou aviso não serve)
async function baixar(id: string): Promise<{ nome: string; bytes: Uint8Array } | null> {
  try {
    const r = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, { redirect: "follow" });
    const disp = r.headers.get("content-disposition") || "";
    if (!r.ok || !/attachment/i.test(disp)) { await r.body?.cancel(); return null; }
    const nome = decodeURIComponent((disp.match(/filename\*=UTF-8''([^;]+)/i)?.[1]) || (disp.match(/filename="([^"]+)"/i)?.[1]) || "");
    // do PDF basta o link; imagem, vídeo e outros arquivos nem são baixados
    if (!/\.html?$/i.test(nome)) { await r.body?.cancel(); return { nome, bytes: new Uint8Array() }; }
    const tam = +(r.headers.get("content-length") || 0);
    if (tam > MAX_HTML) { await r.body?.cancel(); return { nome: "(grande demais)", bytes: new Uint8Array() }; }
    const bytes = new Uint8Array(await r.arrayBuffer());
    return { nome, bytes };
  } catch (_) { return null; }
}

async function processar(t: any, forcar = false) {
  const st = baixo(t.status?.status || "");
  const fechado = ["closed", "done"].includes(t.status?.type);
  const cli = await acharCliente(t);
  if (!cli) return { tarefa: t.name, erro: "Não achei o cliente desta tarefa na AURIA (ligue a tarefa na ficha)." };
  const { data: reg } = await sb.from("cliente_apresentacao").select("html_hash,cobranca_task,aviso_cliente_hash").eq("client_id", cli.id).maybeSingle();
  // tarefa que ainda não chegou na aprovação e não tem apresentação: nada a fazer
  if (!forcar && !reg && !IMPORTA.test(st)) return { cliente: cli.name, ignorado: true };
  const pago = (t.tags || []).some((x: any) => /^pago$/i.test(x.name || ""));
  const agora = new Date().toISOString();
  const up: Record<string, unknown> = { client_id: cli.id, task_id: t.id, task_status: t.status?.status || "", task_atualizado: String(t.date_updated || ""),
    cliente_ve: fechado || CLIENTE_VE.test(st), pago, verificado_em: agora };
  let novo = false;
  if (forcar || IMPORTA.test(st)) {
    // links: comentários do mais novo para o mais velho, depois a descrição
    let ids: string[] = [];
    try { const { comments } = await get(`/task/${t.id}/comment`); for (const c of comments || []) ids.push(...driveIds(JSON.stringify(c))); } catch (_) { /* sem comentários */ }
    ids.push(...driveIds(t.text_content || t.description || ""));
    ids = [...new Set(ids)].slice(0, 10);
    let html = "", htmlId = "", pdfId = "", grande = false;
    for (const id of ids) {
      if (html && pdfId) break;
      const a = await baixar(id);
      if (!a) continue;
      if (a.nome === "(grande demais)") { grande = true; continue; }
      if (/\.pdf$/i.test(a.nome)) { if (!pdfId) pdfId = id; continue; }
      if (!html && /\.html?$/i.test(a.nome) && a.bytes.length && a.bytes.length <= MAX_HTML) { html = new TextDecoder().decode(a.bytes); htmlId = id; }
    }
    if (html) {
      const h = await hex("SHA-256", new TextEncoder().encode(html));
      if (h !== reg?.html_hash) { up.html = html; up.html_hash = h; up.atualizado_em = agora; novo = true; }
      up.html_drive = htmlId; up.aviso = null;
    } else up.aviso = grande ? "O arquivo .html passou de 25 MB. Diminua as imagens e salve de novo."
      : ids.length ? "Achei links do Drive na tarefa, mas nenhum é um arquivo .html aberto. Confira se o arquivo está na pasta 01.INSTITUCIONAL do cliente."
      : "A tarefa ainda não tem o link do arquivo .html da apresentação. Cole o link do HTML e do PDF num comentário.";
    if (pdfId) up.pdf_drive = pdfId;
  }
  const { error } = await sb.from("cliente_apresentacao").upsert(up, { onConflict: "client_id" });
  if (error) throw error;
  // cobrança: entrou em aprovação do cliente sem estar pago → avisa o administrador (uma vez por tarefa)
  let cobrou = false;
  if (/aprovacao cliente/.test(st) && !pago && reg?.cobranca_task !== t.id) {
    await sb.from("notificacoes").insert({ tipo: "cobranca", publico: "admin", client_id: cli.id, titulo: `Cobrar: ${cli.name}`,
      texto: "Atualização de identidade em aprovação do cliente e a implementação ainda não está marcada como paga. Passe para o financeiro.", por: "ClickUp" });
    await sb.from("cliente_apresentacao").update({ cobranca_task: t.id }).eq("client_id", cli.id);
    cobrou = true;
  }
  // apresentação no ar para o cliente: a social manda a mensagem (uma vez por versão)
  const hashAtual = (up.html_hash as string) || reg?.html_hash || "";
  let avisou = false;
  if (/aprovacao cliente/.test(st) && hashAtual && reg?.aviso_cliente_hash !== hashAtual) {
    await sb.from("notificacoes").insert({ tipo: "apresentacao", publico: "coord", client_id: cli.id, titulo: `Mandar apresentação: ${cli.name}`,
      texto: "A apresentação da nova identidade já está na área do cliente. Na ficha, use \"Mensagem da apresentação\" para mandar no grupo.", por: "ClickUp" });
    await sb.from("cliente_apresentacao").update({ aviso_cliente_hash: hashAtual }).eq("client_id", cli.id);
    avisou = true;
  }
  // a implementação na AURIA (ficha e área do cliente) lê o guardado do ClickUp: atualiza esta tarefa nele na hora
  const { data: c } = await sb.from("clickup_cache").select("dados").eq("chave", "implantacao").maybeSingle();
  const x = (c?.dados?.tarefas || []).find((k: any) => k.id === t.id);
  if (x) {
    Object.assign(x, { status: t.status?.status || "", cor: t.status?.color || "", tipo: t.status?.type || "", tags: (t.tags || []).map((g: any) => g.name) });
    await sb.from("clickup_cache").update({ dados: c!.dados }).eq("chave", "implantacao");
  }
  return { cliente: cli.name, status: t.status?.status, apresentacao: novo ? "nova versão" : up.aviso ? null : "sem mudança", aviso: up.aviso || null, cliente_ve: up.cliente_ve, cobranca: cobrou, aviso_social: avisou };
}

// webhook: cria se não existe e religa se o ClickUp suspendeu
async function garantirWebhook(lista: string) {
  const { teams } = await get("/team");
  const time = teams?.[0]?.id;
  if (!time) return "sem equipe";
  const { data: meus } = await sb.from("clickup_webhook").select("id");
  const { webhooks } = await get(`/team/${time}/webhook`);
  const ids = new Set((meus || []).map((x) => x.id));
  const w = (webhooks || []).find((x: any) => ids.has(x.id) && x.endpoint === URL_FUNCAO);
  if (w) {
    if (w.health?.status && w.health.status !== "active") { await call("PUT", `/webhook/${w.id}`, { status: "active" }); return "religado"; }
    return "ok";
  }
  const r = await call("POST", `/team/${time}/webhook`, { endpoint: URL_FUNCAO, list_id: Number(lista), events: ["taskStatusUpdated", "taskTagUpdated", "taskCommentPosted"] });
  const id = r.id || r.webhook?.id, segredo = r.webhook?.secret;
  if (!id || !segredo) return "não criou";
  await sb.from("clickup_webhook").delete().neq("id", "");
  await sb.from("clickup_webhook").insert({ id, segredo });
  return "criado";
}

async function permissoes(req: Request): Promise<string[]> {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return [];
  const { data } = await sb.auth.getUser(jwt);
  const email = (data?.user?.email || "").toLowerCase();
  if (!email) return [];
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  return Array.isArray(t?.perms) ? t.perms : [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  if (!token) return json({ erro: "Falta o token do ClickUp." }, 500);
  const corpo = await req.text();

  // 1. webhook do ClickUp
  const assinatura = req.headers.get("x-signature");
  if (assinatura) {
    const { data: ws } = await sb.from("clickup_webhook").select("segredo");
    let ok = false;
    for (const w of ws || []) if (await hmac(w.segredo, corpo) === assinatura.toLowerCase()) ok = true;
    if (!ok) return json({ erro: "Assinatura inválida." }, 401);
    const ev = JSON.parse(corpo || "{}");
    if (idOk(ev.task_id)) {
      const trabalho = (async () => {
        try { const t = await get(`/task/${ev.task_id}`); console.log(ev.event, JSON.stringify(await processar(t))); }
        catch (e) { console.error("webhook", e); }
      })();
      // responde já para o ClickUp e termina o trabalho em segundo plano
      // deno-lint-ignore no-explicit-any
      const rt = (globalThis as any).EdgeRuntime;
      if (rt?.waitUntil) rt.waitUntil(trabalho); else await trabalho;
    }
    return json({ ok: true });
  }

  const b = JSON.parse(corpo || "{}");
  // 2. robô
  const cron = req.headers.get("x-cron-secret");
  if (cron) {
    const { data: ok } = await sb.rpc("trafego_cron_ok", { p: cron });
    if (ok !== true) return json({ erro: "Chave errada." }, 401);
    const lista = await listaImpl();
    if (!idOk(lista)) return json({ erro: "Sem a lista IMPLEMENTAÇÃO no guardado do ClickUp." }, 404);
    let webhook = "";
    try { webhook = await garantirWebhook(lista); } catch (e) { webhook = "erro: " + (e as Error).message; }
    const tasks: any[] = [];
    for (let page = 0; page < 10; page++) {
      const r = await get(`/list/${lista}/task?archived=false&include_closed=true&subtasks=false&page=${page}`);
      tasks.push(...(r.tasks || []));
      if (r.last_page === true || (r.tasks || []).length < 100) break;
    }
    const { data: regs } = await sb.from("cliente_apresentacao").select("task_id,task_atualizado");
    const visto = new Map((regs || []).map((r) => [r.task_id, r.task_atualizado]));
    const feitos: unknown[] = [];
    for (const t of tasks) {
      const st = baixo(t.status?.status || "");
      const interessa = IMPORTA.test(st) || visto.has(t.id);
      if (!interessa || visto.get(t.id) === String(t.date_updated || "")) continue;
      if (feitos.length >= 15) break;
      try { feitos.push(await processar(t)); } catch (e) { feitos.push({ tarefa: t.name, erro: (e as Error).message }); }
    }
    return json({ ok: true, webhook, conferidas: tasks.length, processadas: feitos });
  }

  // 3. botão na ficha
  const perms = await permissoes(req);
  if (!perms.some((p) => ["clientes", "coordenacao", "esteira", "acessos"].includes(p))) return json({ erro: "Seu login não pode puxar a apresentação." }, 403);
  if (b.acao !== "atualizar") return json({ erro: "Ação desconhecida." }, 400);
  const cid = String(b.client_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(cid)) return json({ erro: "Cliente inválido." }, 400);
  try {
    const [{ data: cli }, { data: reg }] = await Promise.all([
      sb.from("clients").select("id,name,impl_task").eq("id", cid).maybeSingle(),
      sb.from("cliente_apresentacao").select("task_id").eq("client_id", cid).maybeSingle()]);
    if (!cli) return json({ erro: "Cliente não encontrado." }, 404);
    let tid = [reg?.task_id, cli.impl_task].find((x) => idOk(x)) as string | undefined;
    if (!tid) {
      const lista = await listaImpl();
      if (!idOk(lista)) return json({ erro: "Não achei a lista IMPLEMENTAÇÃO. Abra a aba de implementação uma vez e tente de novo." }, 404);
      for (let page = 0; page < 10 && !tid; page++) {
        const r = await get(`/list/${lista}/task?archived=false&include_closed=true&subtasks=false&page=${page}`);
        tid = (r.tasks || []).find((t: any) => sem(t.name) === sem(cli.name))?.id;
        if (r.last_page === true || (r.tasks || []).length < 100) break;
      }
    }
    if (!tid) return json({ erro: "Não achei a tarefa deste cliente na lista IMPLEMENTAÇÃO do ClickUp." }, 404);
    const t = await get(`/task/${tid}`);
    if (t.id !== cli.impl_task && !cli.impl_task) await sb.from("clients").update({ impl_task: t.id }).eq("id", cid);
    return json(await processar(t, true));
  } catch (e) {
    console.error(e);
    return json({ erro: "Não deu para falar com o ClickUp agora. Tente de novo em 1 minuto." }, 500);
  }
});
