// Função do Supabase: lê as agendas de gravação (Google Agenda, endereço secreto no formato iCal) e devolve os próximos dias.
// Os endereços ficam na tabela agenda_fontes (só o administrador vê). Quem chama precisa estar na equipe; o endereço nunca volta para o site.
// Sem login, com { link: <token do cliente> }: só as próximas gravações daquele cliente (para o link do cliente).
// O resultado fica guardado 3 minutos na memória da função ("force" lê de novo na hora). Lê de 120 dias atrás até 62 dias à frente.
// Foto do dia (acao "foto"): todo dia às 6h o agendador do banco (x-cron-secret) grava em cliente_gravacoes as gravações de cada cliente,
// do dia 1º do mês atual até o fim do mês que vem; o link do cliente lê dessa foto. Alguém da equipe também pode pedir a foto na hora.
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
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

type Ev = { ini: string; fim: string; dia: boolean; titulo: string; local: string };
const cache = new Map<string, { em: number; evs: Ev[]; erro?: string }>();

// "linhas dobradas" do iCal: linha que começa com espaço continua a anterior
const desdobra = (t: string) => t.replace(/\r?\n[ \t]/g, "");
const texto = (v: string) => v.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
// data do iCal -> ISO. Sem fuso ("flutuante") ou com TZID: horário de Brasília (-03:00)
function data(v: string, params: string): { iso: string; dia: boolean } | null {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  if (!m[4] || /VALUE=DATE(?!-)/.test(params)) return { iso: `${m[1]}-${m[2]}-${m[3]}`, dia: true };
  const base = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
  return { iso: new Date(base + (m[7] ? "Z" : "-03:00")).toISOString(), dia: false };
}
const somaDias = (iso: string, n: number, dia: boolean) => {
  if (dia) { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  const d = new Date(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString();
};
const DIAS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

function eventos(ics: string, de: Date, ate: Date): Ev[] {
  const out: Ev[] = [];
  const blocos = desdobra(ics).split("BEGIN:VEVENT").slice(1);
  const canc = new Set<string>();
  for (const b of blocos) {
    const corpo = b.split("END:VEVENT")[0];
    const campo = (k: string) => { const m = corpo.match(new RegExp(`^${k}((?:;[^:\\n]*)?):(.*)$`, "m")); return m ? { p: m[1] || "", v: m[2].trim() } : null; };
    const st = campo("STATUS")?.v;
    const ini = campo("DTSTART"), fim = campo("DTEND");
    if (!ini) continue;
    const a = data(ini.v, ini.p); if (!a) continue;
    const z = fim ? data(fim.v, fim.p) : null;
    const uid = campo("UID")?.v || "";
    const rid = campo("RECURRENCE-ID");
    if (rid) canc.add(uid + "|" + (data(rid.v, rid.p)?.iso || ""));
    if (st === "CANCELLED") continue;
    const titulo = texto(campo("SUMMARY")?.v || "(sem título)"), local = texto(campo("LOCATION")?.v || "");
    const dur = z ? (a.dia ? 0 : new Date(z.iso).getTime() - new Date(a.iso).getTime()) : 0;
    const diasDur = z && a.dia ? Math.max(1, Math.round((new Date(z.iso).getTime() - new Date(a.iso).getTime()) / 864e5)) : 1;
    const fimDe = (iso: string) => a.dia ? somaDias(iso, diasDur, true) : new Date(new Date(iso).getTime() + dur).toISOString();
    const dentro = (iso: string) => { const t = new Date(a.dia ? iso + "T12:00:00-03:00" : iso).getTime(); return t >= de.getTime() - 864e5 && t <= ate.getTime(); };
    const ex = new Set((corpo.match(/^EXDATE[^:]*:(.*)$/gm) || []).flatMap((l) => l.split(":")[1].split(",")).map((v) => data(v.trim(), a.dia ? "VALUE=DATE" : "")?.iso || ""));
    const rr = campo("RRULE")?.v;
    const add = (iso: string) => { if (!ex.has(iso) && !canc.has(uid + "|" + iso) && dentro(iso)) out.push({ ini: iso, fim: fimDe(iso), dia: a.dia, titulo, local }); };
    if (!rr || rid) { if (dentro(a.iso) || (z && new Date(z.iso) >= de && new Date(a.iso) <= ate)) out.push({ ini: a.iso, fim: z ? z.iso : fimDe(a.iso), dia: a.dia, titulo, local }); continue; }
    // repetição simples: diária, semanal (com dias da semana) ou mensal
    const r = Object.fromEntries(rr.split(";").map((x) => x.split("=")));
    const passo = Math.max(1, +(r.INTERVAL || 1));
    const ateR = r.UNTIL ? data(r.UNTIL, "")?.iso : null;
    let n = 0; const max = +(r.COUNT || 0) || 1e9;
    let cur = a.iso;
    for (let i = 0; i < 800 && n < max; i++) {
      const t = new Date(a.dia ? cur + "T12:00:00-03:00" : cur);
      if (t > ate || (ateR && cur > ateR)) break;
      if (r.FREQ === "WEEKLY" && r.BYDAY) {
        for (let k = 0; k < 7 && n < max; k++) {
          const d = somaDias(cur, k, a.dia), w = new Date(a.dia ? d + "T12:00:00-03:00" : d);
          const dow = DIAS[new Date(w.getTime() - 3 * 36e5).getUTCDay()];
          if (r.BYDAY.split(",").some((x: string) => x.endsWith(dow)) && d >= a.iso) { n++; if (!(ateR && d > ateR)) add(d); }
        }
        cur = somaDias(cur, 7 * passo, a.dia);
      } else {
        n++; add(cur);
        if (r.FREQ === "DAILY") cur = somaDias(cur, passo, a.dia);
        else if (r.FREQ === "WEEKLY") cur = somaDias(cur, 7 * passo, a.dia);
        else if (r.FREQ === "MONTHLY") { const d = new Date(a.dia ? cur + "T12:00:00Z" : cur); d.setUTCMonth(d.getUTCMonth() + passo); cur = a.dia ? d.toISOString().slice(0, 10) : d.toISOString(); }
        else break;
      }
    }
  }
  return out.sort((x, y) => x.ini.localeCompare(y.ini));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    // link do cliente (sem login): só as próximas gravações DAQUELE cliente — data, hora e primeiro nome do filmmaker
    if (body?.link) return json(await doLink(String(body.link)));
    const cron = req.headers.get("x-cron-secret");
    if (cron) {
      const { data: ok } = await sb.rpc("trafego_cron_ok", { p: cron });
      if (ok !== true) return json({ erro: "Chave errada." }, 401);
      if (body?.acao === "foto") return json(await doFoto());
      return json({ erro: "Ação desconhecida." }, 400);
    }
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(jwt);
    const email = (u?.user?.email || "").toLowerCase();
    if (!email) return json({ erro: "Faça login." }, 401);
    const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
    if (!t) return json({ erro: "Sem acesso." }, 403);
    const perms: string[] = t.perms || [];
    if (body?.acao === "foto") return json(await doFoto(true));
    if (body?.acao === "marcar") {
      // marca a gravação direto na agenda do filmmaker pelo script do Google da conta adm (precisa da agenda compartilhada com o adm)
      if (!perms.includes("coordenacao") && !perms.includes("acessos")) return json({ erro: "Só administrador ou coordenação marcam gravações." }, 403);
      const { data: f } = await sb.from("agenda_fontes").select("id,ical_url").eq("nome", String(body.filmmaker || "")).maybeSingle();
      const agenda = emailDe(f?.ical_url || "");
      if (!agenda) return json({ erro: "Essa agenda ainda não foi ligada." }, 400);
      const { data: cfg } = await sb.from("esteira_config").select("data").eq("id", 1).maybeSingle();
      const url = String(cfg?.data?.contratos_script_url || "");
      if (!url) return json({ erro: "O script do Google da conta adm não está configurado.", semScript: true, agenda }, 400);
      const r = await fetch(url, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ acao: "agenda_marcar", jwt, agenda, titulo: body.titulo, ini: body.ini, fim: body.fim, repetir: body.repetir, obs: body.obs, local: body.local }) });
      let j: any; const txt = await r.text();
      try { j = JSON.parse(txt); } catch { return json({ erro: "O script do Google não respondeu direito.", semScript: true, agenda }, 502); }
      if (j.error) return json({ erro: j.error, semScript: /ação desconhecida|compartilhada/.test(j.error), agenda }, 400);
      if (f) cache.delete(f.id);   // a próxima leitura já traz o evento novo
      return json({ ok: true, ...j, agenda });
    }
    // dias: quantos dias para frente (até 62); antes: quantos dias para trás (até 120, para saber a frequência de cada cliente)
    const dias = Math.min(62, Math.max(1, +(body?.dias || 14)));
    const antes = Math.min(120, Math.max(0, +(body?.antes || 0)));
    const hoje = new Date(Date.now() - 3 * 36e5); hoje.setUTCHours(0, 0, 0, 0);   // meia-noite em Brasília
    const de0 = new Date(hoje.getTime() + 3 * 36e5);
    const de = new Date(de0.getTime() - antes * 864e5);
    const ate = new Date(de0.getTime() + dias * 864e5);
    const pessoas = await lerAgendas(!!body?.force, de0);
    const lim = ate.toISOString();
    return json({ de: de.toISOString(), ate: lim, pessoas: pessoas.map((p) => ({ ...p, eventos: p.eventos.filter((e: Ev) => (e.dia ? e.ini + "T23:59:59-03:00" : e.fim) >= de.toISOString() && e.ini <= lim) })) });
  } catch (e) {
    return json({ erro: generico(e) }, 500);
  }
});

// e-mail da agenda (está no próprio endereço iCal: .../ical/<e-mail>/private-.../basic.ics). Não é segredo; o endereço é.
const emailDe = (u: string) => { try { return decodeURIComponent((u.match(/\/ical\/([^/]+)\//) || [])[1] || ""); } catch { return ""; } };
type Pessoa = { nome: string; cor: string; email?: string; ligada: boolean; eventos: Ev[]; erro?: string };
async function lerAgendas(force: boolean, de0: Date): Promise<Pessoa[]> {
    const { data: fontes, error } = await sb.from("agenda_fontes").select("id,nome,cor,ical_url,ordem").order("ordem");
    if (error) throw error;
    return await Promise.all((fontes || []).map(async (f) => {
      if (!f.ical_url) return { nome: f.nome, cor: f.cor, ligada: false, eventos: [] };
      const email = emailDe(f.ical_url);
      const c = cache.get(f.id);
      if (c && !force && Date.now() - c.em < 3 * 60000) return { nome: f.nome, cor: f.cor, email, ligada: true, eventos: c.evs, erro: c.erro };
      try {
        const url = f.ical_url.replace(/^webcal:/i, "https:");
        if (!/^https:\/\/calendar\.google\.com\/calendar\/ical\//.test(url)) throw new Aviso("Endereço precisa ser o iCal do Google Agenda.");
        const r = await fetch(url);
        if (!r.ok) throw new Aviso(`Google respondeu ${r.status}`);
        const evs = eventos(await r.text(), new Date(de0.getTime() - 121 * 864e5), new Date(de0.getTime() + 63 * 864e5));
        cache.set(f.id, { em: Date.now(), evs });
        return { nome: f.nome, cor: f.cor, email, ligada: true, eventos: evs };
      } catch (e) {
        // o erro de rede pode trazer o endereço secreto da agenda: para a tela vai só o texto genérico
        const erro = e instanceof Aviso ? e.message : (console.error(e), "A agenda não abriu agora.");
        cache.set(f.id, { em: Date.now(), evs: [], erro });
        return { nome: f.nome, cor: f.cor, email, ligada: true, eventos: [], erro };
      }
    }));
}

/* ---------- link do cliente: qual cliente é cada evento (mesma regra do agenda.js do site) ---------- */
const semAc = (x: string) => String(x || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const COMUNS = new Set("de da do das dos e a o ltda me eireli epp sa s/a grupo loja lojas comercio veiculos veiculo imoveis imobiliaria auto autos motors multimarcas semijoias clinica studio estudio protecao veicular".split(" "));
type Cli = { id: string; name: string; gravacao: { apelido?: string } | null };
function chaves(c: Cli, unicas: Record<string, number>): string[] {
  const out: string[] = [];
  if (c.gravacao?.apelido) out.push(...String(c.gravacao.apelido).split(",").map(semAc).filter(Boolean));
  const n = semAc(c.name).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); if (n) out.push(n);
  const fortes = n.split(" ").filter((w) => w.length >= 4 && !COMUNS.has(w)); if (fortes[0]) out.push(fortes[0]);
  for (const w of fortes.slice(1)) if (w.length >= 5 && unicas[w] === 1) out.push(w);
  return [...new Set(out)];
}
// qual cliente é o evento (o nome mais comprido que aparece no título ganha)
function casador(cs: Cli[]) {
  const unicas: Record<string, number> = {};
  for (const c of cs) for (const w of new Set(semAc(c.name).replace(/[^a-z0-9 ]/g, " ").split(/\s+/))) if (w) unicas[w] = (unicas[w] || 0) + 1;
  const lista = cs.map((c) => ({ c, k: chaves(c, unicas) }));
  return (titulo: string) => {
    const t = " " + semAc(titulo).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ") + " ";
    let melhor: Cli | null = null, tam = 0;
    for (const { c, k } of lista) for (const x of k) if (t.includes(" " + x + " ") && x.length > tam) { melhor = c; tam = x.length; }
    return melhor;
  };
}
// foto do dia: gravações de cada cliente do dia 1º do mês atual até o fim do mês que vem
async function doFoto(force = false) {
  const { data: todos } = await sb.from("clients").select("id,name,gravacao,status");
  const cs = (todos || []) as (Cli & { status?: string })[];
  const doEvento = casador(cs);
  const br = new Date(Date.now() - 3 * 36e5);
  const y = br.getUTCFullYear(), m = br.getUTCMonth();
  const ini = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const fim = new Date(Date.UTC(y, m + 2, 0)).toISOString().slice(0, 10);   // último dia do mês que vem
  const hoje = new Date(br); hoje.setUTCHours(0, 0, 0, 0);
  const pessoas = await lerAgendas(force, new Date(hoje.getTime() + 3 * 36e5));
  const erros = pessoas.filter((p) => p.ligada && p.erro).map((p) => p.nome);
  const por: Record<string, { ini: string; dia: boolean; filmmaker: string }[]> = {};
  for (const p of pessoas) for (const e of p.eventos) {
    const d = e.dia ? e.ini.slice(0, 10) : new Date(new Date(e.ini).getTime() - 3 * 36e5).toISOString().slice(0, 10);
    if (d < ini || d > fim || /reuni|onboarding/i.test(e.titulo)) continue;
    const c = doEvento(e.titulo); if (!c) continue;
    (por[c.id] ||= []).push({ ini: e.ini, dia: e.dia, filmmaker: p.nome.split(" ")[0] });
  }
  const em = new Date().toISOString();
  // se alguma agenda não abriu, não apaga o que já estava gravado para os clientes dela: só atualiza quem tem evento
  const linhas = cs.filter((c) => !["inativo", "encerrado"].includes(String(c.status || "")))
    .filter((c) => !erros.length || por[c.id])
    .map((c) => ({ client_id: c.id, gravacoes: (por[c.id] || []).sort((a, b) => a.ini.localeCompare(b.ini)), em }));
  for (let i = 0; i < linhas.length; i += 200) {
    const { error } = await sb.from("cliente_gravacoes").upsert(linhas.slice(i, i + 200));
    if (error) throw error;
  }
  return { ok: true, clientes: linhas.length, com_gravacao: Object.keys(por).length, de: ini, ate: fim, agendas_com_erro: erros, em };
}
async function doLink(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { gravacoes: [] };
  const { data: eu } = await sb.from("clients").select("id,status").eq("link_token", token).maybeSingle();
  if (!eu || ["inativo", "encerrado"].includes(String(eu.status || ""))) return { gravacoes: [] };
  const { data: todos } = await sb.from("clients").select("id,name,gravacao");
  const doEvento = casador((todos || []) as Cli[]);
  const hoje = new Date(Date.now() - 3 * 36e5); hoje.setUTCHours(0, 0, 0, 0);
  const de0 = new Date(hoje.getTime() + 3 * 36e5), ate = new Date(de0.getTime() + 62 * 864e5).toISOString();
  const hojeIso = de0.toISOString().slice(0, 10);
  const pessoas = await lerAgendas(false, de0);
  const gravacoes = pessoas.flatMap((p) => p.eventos
      .filter((e) => (e.dia ? e.ini >= hojeIso : e.fim >= new Date().toISOString()) && e.ini <= ate && !/reuni|onboarding/i.test(e.titulo) && doEvento(e.titulo)?.id === eu.id)
      .map((e) => ({ ini: e.ini, dia: e.dia, filmmaker: p.nome.split(" ")[0] })))
    .sort((a, b) => a.ini.localeCompare(b.ini)).slice(0, 8);
  return { gravacoes };
}
