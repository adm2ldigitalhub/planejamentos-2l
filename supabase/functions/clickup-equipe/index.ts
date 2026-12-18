// Função do Supabase: confere a equipe de cada cliente pelas tarefas em RAIZ do ClickUp e arruma os responsáveis.
// "raiz" (administrador ou coordenação, só leitura): quem está em cada tarefa em RAIZ das listas pedidas.
// "raiz" também aceita o robô (x-cron-secret), só leitura.
// "conferir" (robô ou coordenação): compara a ficha (vídeos/artes) com as tarefas em RAIZ de cada cliente, guarda em
//   conferencia_clickup e avisa a coordenação no sino quando aparece uma diferença nova. Cliente com conf_clickup=false fica de fora.
// "repor" (robô ou administrador): cria na RAIZ as tarefas que faltam (só nomes "VIDEO NN" / "ARTE NN"), copiando etiqueta e
//   responsáveis de outra tarefa do mesmo tipo da raiz. "duplicada" (robô ou administrador): tira a cópia mais nova de um nome repetido na raiz.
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
    if (cron && ["raiz", "conferir", "repor", "duplicada"].includes(b0.acao)) { const { data: ok } = await sb.rpc("trafego_cron_ok", { p: cron }); robo = ok === true; }
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(jwt);
    const email = (u?.user?.email || "").toLowerCase();
    const { data: t } = email ? await sb.from("team").select("perms").eq("email", email).maybeSingle() : { data: null };
    const perms: string[] = Array.isArray(t?.perms) ? t.perms : [];
    const admin = perms.includes("acessos");   // S4: administrador = só "acessos"
    const coord = admin || perms.includes("coordenacao");
    if (robo && b0.acao !== "raiz" && b0.acao !== "conferir" && b0.acao !== "repor" && b0.acao !== "duplicada") return json({ erro: "Não permitido." }, 403);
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

    // tarefas num status (RAIZ) de várias listas de uma vez
    const lerStatus = async (listas: string[], alvo: string) => {
      const tarefas: any[] = [];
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
                resp: (k.assignees || []).map((x: any) => Number(x.id)), pai: k.parent || null, tags: (k.tags || []).map((x: any) => x.name),
                status: k.status?.status || "", criada: Number(k.date_created || 0) });
              for (const x of k.assignees || []) if (x.id && !nomes[x.id]) nomes[x.id] = x.username || x.email || String(x.id);
            }
            if (last_page === true || (tasks || []).length < 100) break;
          }
        }
      }
      return { tarefas, nomes };
    };
    const NOME_OK = /^(VIDEO|VÍDEO|ARTE) \d{2}$/i;
    const numDe = (n: string) => { const m = String(n).match(/(\d+)\s*$/); return m ? +m[1] : 0; };

    if (b.acao === "raiz") {
      const listas: string[] = [...new Set((Array.isArray(b.listas) ? b.listas : []).map(String).filter((x: string) => /^\w+$/.test(x)))].slice(0, 300) as string[];
      const { tarefas, nomes } = await lerStatus(listas, String(b.status || "raiz").toLowerCase());
      return json({ tarefas: tarefas.map(({ tags, status, criada, ...t }) => t), nomes });
    }

    if (b.acao === "conferir") {
      if (!robo && !coord) return json({ erro: "Só coordenação." }, 403);
      const [{ data: cls }, { data: pcs }] = await Promise.all([
        sb.from("clients").select("id,name,videos,arts,videos_unl,arts_unl,status,interno,conf_clickup"),
        sb.from("post_clientes").select("client_id,clickup_list"),
      ]);
      const listaDe: Record<string, string> = {};
      for (const p of pcs || []) if (p.clickup_list) listaDe[p.client_id] = String(p.clickup_list);
      const vivos = (cls || []).filter((c: any) => !["encerrado", "pausado"].includes(c.status) && !c.interno && c.conf_clickup !== false);
      const { tarefas } = await lerStatus([...new Set(vivos.map((c: any) => listaDe[c.id]).filter(Boolean))], "raiz");
      const { data: antes } = await sb.from("conferencia_clickup").select("client_id,assinatura");
      const ant: Record<string, string> = {};
      for (const a of antes || []) ant[a.client_id] = a.assinatura;
      const linhas: any[] = [], avisos: any[] = [], resumo: any[] = [];
      for (const c of vivos) {
        const ev = c.videos_unl ? null : Math.max(0, +c.videos || 0), ea = c.arts_unl ? null : Math.max(0, +c.arts || 0);
        const probs: string[] = [];
        const l = listaDe[c.id];
        if (!l) { if ((ev || 0) + (ea || 0) > 0) probs.push(`Sem lista no ClickUp (pacote: ${ev || 0} vídeos e ${ea || 0} artes).`); }
        else {
          const ts = tarefas.filter((t) => t.lista === l && !t.pai);
          for (const [tipo, esp, rot] of [["video", ev, "Vídeos"], ["arte", ea, "Artes"]] as [string, number | null, string][]) {
            const xs = ts.filter((t) => t.tipo === tipo);
            const cont: Record<string, number> = {};
            for (const t of xs) { const k = String(t.nome).trim().toUpperCase(); cont[k] = (cont[k] || 0) + 1; }
            const dup = Object.entries(cont).filter(([, n]) => n > 1).map(([k]) => k);
            if (dup.length) probs.push(`${rot}: repetida na raiz: ${dup.join(", ")}.`);
            if (esp === null || xs.length === esp) continue;
            const tem = new Set(xs.map((t) => numDe(t.nome)));
            const falta: string[] = []; for (let i = 1; i <= esp; i++) if (!tem.has(i)) falta.push(String(i).padStart(2, "0"));
            probs.push(`${rot}: pacote ${esp}, raiz ${xs.length}` + (falta.length && xs.length < esp ? ` (faltam ${falta.join(", ")})` : "") + ".");
          }
          const sem = ts.filter((t) => !t.tipo).map((t) => t.nome);
          if (sem.length) probs.push(`Sem etiqueta de vídeo ou arte na raiz: ${sem.slice(0, 5).join(", ")}.`);
        }
        const ass = probs.join(" ");
        linhas.push({ client_id: c.id, problemas: probs, assinatura: ass, em: new Date().toISOString() });
        if (probs.length) resumo.push({ cliente: c.name, problemas: probs });
        if (ass && ass !== (ant[c.id] || "")) avisos.push({ tipo: "clickup", publico: "coord", client_id: c.id, titulo: `ClickUp fora do pacote: ${c.name}`, texto: ass, por: "Conferência" });
      }
      for (let i = 0; i < linhas.length; i += 200) await sb.from("conferencia_clickup").upsert(linhas.slice(i, i + 200), { onConflict: "client_id" });
      if (avisos.length) await sb.from("notificacoes").insert(avisos);
      return json({ conferidos: vivos.length, com_problema: resumo.length, avisos: avisos.length, resumo });
    }

    if (b.acao === "repor" || b.acao === "duplicada") {
      if (!robo && !admin) return json({ erro: "Só o administrador." }, 403);
      const lista = String(b.lista || "");
      if (!/^\w+$/.test(lista)) return json({ erro: "Lista inválida." }, 400);
      const { tarefas } = await lerStatus([lista], "raiz");
      const raiz = tarefas.filter((t) => t.lista === lista && !t.pai);
      if (b.acao === "duplicada") {
        const nome = String(b.nome || "").trim().toUpperCase();
        const iguais = raiz.filter((t) => String(t.nome).trim().toUpperCase() === nome).sort((x, y) => x.criada - y.criada);
        if (iguais.length < 2) return json({ removidas: 0, aviso: "Não está repetida." });
        let removidas = 0;
        for (const t of iguais.slice(1)) { await call("DELETE", `/task/${t.id}`); removidas++; }
        return json({ removidas, ficou: iguais[0].id });
      }
      const nomes = (Array.isArray(b.nomes) ? b.nomes : []).map((x: any) => String(x).trim().toUpperCase()).filter((x: string) => NOME_OK.test(x)).slice(0, 30);
      const ja = new Set(raiz.map((t) => String(t.nome).trim().toUpperCase()));
      const st = raiz[0]?.status || "raiz";
      const criadas: string[] = [], avisos: string[] = [];
      for (const nome of nomes) {
        if (ja.has(nome)) { avisos.push(`${nome} já existe na raiz.`); continue; }
        const tipo = /^ARTE/i.test(nome) ? "arte" : "video";
        const mod = raiz.filter((t) => t.tipo === tipo).sort((x, y) => numDe(x.nome) - numDe(y.nome))[0];
        if (!mod) { avisos.push(`${nome}: não há outra tarefa de ${tipo} na raiz para copiar etiqueta e equipe.`); continue; }
        await call("POST", `/list/${lista}/task`, { name: nome, status: st, tags: mod.tags, assignees: mod.resp });
        criadas.push(nome); ja.add(nome);
      }
      return json({ criadas, avisos });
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
