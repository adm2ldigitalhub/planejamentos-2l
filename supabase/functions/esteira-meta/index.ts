// Postagem direta da Esteira no Instagram e no Facebook das lojas (app de conteúdo do BM Agência).
// Tokens: segredos que começam com META_POSTAGEM_TOKEN (Supabase > Edge Functions > Secrets).
//   META_POSTAGEM_TOKEN = usuário do sistema "Esteira" do BM Agência.
//   META_POSTAGEM_TOKEN_<NOME> = outro BM (ex.: _DUQUE). Pode ser token de usuário do sistema ou de uma Página só.
// Quem pode chamar: o agendador do banco (cabeçalho x-cron-secret, conferido no cofre)
// ou um login com a permissão "esteira" na AURIA (Ajustes > Acessos).
// Publicado com verify_jwt = false porque o agendador não tem login; a checagem é feita aqui.
// Ações:
//   contas:    Páginas e Instagrams que cada token enxerga (só leitura).
//   postar:    publica agora um post da Esteira (as artes já estão no bucket, em postagem.arquivos).
//   agendados: (agendador) publica os posts agendados que já venceram.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const API = "https://graph.facebook.com/v24.0";
const ORIGENS = ["https://auria.2ldigitalhub.com"];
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
// segredos META_POSTAGEM_TOKEN*: nome do segredo -> token
function tokens(): Record<string, string> {
  return Object.fromEntries(Object.entries(Deno.env.toObject())
    .filter(([n, v]) => n.startsWith("META_POSTAGEM_TOKEN") && v.trim()).map(([n, v]) => [n, v.trim()]));
}
function tokenDe(nome?: string) {
  const ts = tokens(), t = ts[nome || "META_POSTAGEM_TOKEN"] || (!nome ? Object.values(ts)[0] : "");
  if (!t) throw new ErroMeta(`O token da postagem (${nome || "META_POSTAGEM_TOKEN"}) não está configurado no Supabase.`);
  return t;
}

// chamadas à API da Meta. O token vai no cabeçalho, nunca na URL nem em registro.
async function meta(token: string, metodo: "GET" | "POST", caminho: string, params: Record<string, string> = {}) {
  const qs = new URLSearchParams(params);
  const url = metodo === "GET" ? `${API}/${caminho}?${qs}` : `${API}/${caminho}`;
  const r = await fetch(url, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(metodo === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: metodo === "POST" ? qs : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = new ErroMeta(`A Meta recusou (${j.error?.code ?? r.status}): ${j.error?.error_user_msg || j.error?.message || "erro desconhecido"}`);
    (e as any).codigo = j.error?.code;
    throw e;
  }
  return j;
}
async function lerTudo(token: string, caminho: string, params: Record<string, string> = {}, maxPaginas = 20) {
  const out: Record<string, any>[] = [];
  let j = await meta(token, "GET", caminho, params);
  for (let p = 0; ; p++) {
    if (!Array.isArray(j.data)) return [j];
    out.push(...j.data);
    if (!j.paging?.next || p >= maxPaginas) return out;
    const r = await fetch(j.paging.next, { headers: { Authorization: `Bearer ${token}` } });
    j = await r.json();
    if (j.error) throw new ErroMeta(`A Meta recusou (${j.error.code}): ${j.error.message}`);
  }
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

// ---------- contas ----------
const IG = "instagram_business_account{id,username}";
async function contas() {
  const out: any[] = [], avisos: string[] = [];
  for (const [nome, token] of Object.entries(tokens())) {
    try {
      let paginas: any[];
      try {
        paginas = await lerTudo(token, "me/accounts", { fields: `id,name,tasks,${IG}`, limit: "100" });
      } catch (e) {
        // token de uma Página só (não de usuário): ele mesmo é a página
        const [p] = await lerTudo(token, "me", { fields: `id,name,${IG}` });
        paginas = [{ ...p, tasks: ["CREATE_CONTENT"] }];
      }
      for (const p of paginas) out.push({
        token: nome, id: p.id, nome: p.name, pode_postar: (p.tasks || []).includes("CREATE_CONTENT"),
        instagram: p.instagram_business_account ? { id: p.instagram_business_account.id, usuario: p.instagram_business_account.username || "" } : null,
      });
    } catch (e) { avisos.push(`${nome}: ${(e as Error).message}`); }
  }
  if (!out.length && !Object.keys(tokens()).length) throw new ErroMeta("Nenhum token de postagem configurado no Supabase.");
  return { paginas: out.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), avisos };
}

// ---------- postar ----------
async function urlsAssinadas(paths: string[]) {
  const out: string[] = [];
  for (const p of paths) {
    const { data, error } = await sb.storage.from("esteira").createSignedUrl(p, 3600);
    if (error || !data?.signedUrl) throw new ErroMeta("Não achei a arte guardada para postar (" + p + "). Gere de novo.");
    out.push(data.signedUrl);
  }
  return out;
}
// o Instagram processa a imagem antes de publicar: espera ficar pronta
async function esperarPronto(token: string, id: string) {
  for (let i = 0; i < 30; i++) {
    const j = await meta(token, "GET", id, { fields: "status_code" });
    if (j.status_code === "FINISHED") return;
    if (j.status_code === "ERROR" || j.status_code === "EXPIRED") throw new ErroMeta("O Instagram não aceitou a imagem (" + j.status_code + ").");
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new ErroMeta("O Instagram demorou demais para processar as imagens. Tente de novo.");
}
async function postarInstagram(token: string, igId: string, urls: string[], legenda: string) {
  let criacao: string;
  if (urls.length === 1) {
    criacao = (await meta(token, "POST", `${igId}/media`, { image_url: urls[0], caption: legenda })).id;
  } else {
    const filhos: string[] = [];
    for (const u of urls) filhos.push((await meta(token, "POST", `${igId}/media`, { image_url: u, is_carousel_item: "true" })).id);
    for (const f of filhos) await esperarPronto(token, f);
    criacao = (await meta(token, "POST", `${igId}/media`, { media_type: "CAROUSEL", children: filhos.join(","), caption: legenda })).id;
  }
  await esperarPronto(token, criacao);
  const pub = await meta(token, "POST", `${igId}/media_publish`, { creation_id: criacao });
  const link = await meta(token, "GET", pub.id, { fields: "permalink" }).then((j) => j.permalink).catch(() => "");
  return { id: pub.id, link };
}
async function postarFacebook(token: string, paginaId: string, urls: string[], legenda: string) {
  // token de usuário do sistema: pede o token da página; se já for token de página, usa ele mesmo
  let tk = token;
  try { const j = await meta(token, "GET", paginaId, { fields: "access_token" }); if (j.access_token) tk = j.access_token; } catch (_) { /* já é da página */ }
  if (urls.length === 1) {
    const j = await meta(tk, "POST", `${paginaId}/photos`, { url: urls[0], caption: legenda, published: "true" });
    const id = j.post_id || j.id;
    return { id, link: `https://www.facebook.com/${id}` };
  }
  const fotos: string[] = [];
  for (const u of urls) fotos.push((await meta(tk, "POST", `${paginaId}/photos`, { url: u, published: "false" })).id);
  const params: Record<string, string> = { message: legenda };
  fotos.forEach((f, i) => { params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: f }); });
  const j = await meta(tk, "POST", `${paginaId}/feed`, params);
  return { id: j.id, link: `https://www.facebook.com/${j.id}` };
}

// publica um post. Quem chama já "pegou" o post (status postando). Grava o resultado no post.
async function publicar(post: any) {
  const pg = post.postagem || {};
  const { data: loja } = await sb.from("esteira_lojas").select("nome,meta").eq("nome", post.loja).maybeSingle();
  const m = loja?.meta || {};
  const res: Record<string, any> = { ...pg, status: "postando", erro: null };
  const erros: string[] = [];
  // só aceita (para publicar e para apagar) artes da pasta deste post
  const base = `fotos/postagens/${post.id}/`, lista: unknown[] = Array.isArray(pg.arquivos) ? pg.arquivos : [];
  const doPost = lista.filter((a): a is string => typeof a === "string" && a.startsWith(base) && !a.split("/").includes(".."));
  const valido = !!(pg.ig || pg.fb) && doPost.length === lista.length;
  try {
    if (!pg.ig && !pg.fb) throw new ErroMeta("Marque Instagram ou Facebook para postar.");
    if (!valido) throw new ErroMeta("Este post aponta para artes de outro lugar. Clique em Postar de novo.");
    const paths = doPost.slice(0, 10);
    if (!paths.length) throw new ErroMeta("Não há artes guardadas para este post. Clique em Postar de novo.");
    if (pg.ig && !m.ig_id) throw new ErroMeta("Esta loja não tem Instagram ligado (Templates > Instagram e Facebook).");
    if (pg.fb && !m.pagina_id) throw new ErroMeta("Esta loja não tem página do Facebook ligada (Templates > Instagram e Facebook).");
    const token = tokenDe(m.token), urls = await urlsAssinadas(paths), legenda = String(post.legenda || "");
    if (pg.ig && !pg.ig_link) {
      try { const r = await postarInstagram(token, m.ig_id, urls, legenda); res.ig_link = r.link || "https://www.instagram.com/" + (m.ig_usuario || ""); res.ig_id = r.id; }
      catch (e) { erros.push("Instagram: " + (e as Error).message); }
    }
    if (pg.fb && !pg.fb_link) {
      try { const r = await postarFacebook(token, m.pagina_id, urls, legenda); res.fb_link = r.link; res.fb_id = r.id; }
      catch (e) { erros.push("Facebook: " + (e as Error).message); }
    }
  } catch (e) { erros.push((e as Error).message); }
  const tudo = valido && (!res.ig || res.ig_link) && (!res.fb || res.fb_link);
  res.status = tudo ? "postado" : "erro";
  res.erro = erros.length ? erros.join(" | ") : null;
  if (tudo) res.postado_em = new Date().toISOString();
  const upd: Record<string, any> = { postagem: res, updated_at: new Date().toISOString() };
  if (tudo) { upd.status = "postado"; upd.postar_em = null; }
  await sb.from("esteira_posts").update(upd).eq("id", post.id);
  // postado: as artes temporárias não precisam mais ficar guardadas
  if (tudo && doPost.length) await sb.storage.from("esteira").remove(doPost).catch(() => {});
  return res;
}

// "pega" o post para ninguém publicar duas vezes (o agendador e um clique ao mesmo tempo)
async function pegar(id: string, de: string[]) {
  const { data: p } = await sb.from("esteira_posts").select("*").eq("id", id).maybeSingle();
  if (!p) throw new ErroMeta("Post não encontrado.");
  const st = p.postagem?.status;
  // "postando" há mais de 10 minutos = a tentativa anterior caiu no meio; libera de novo
  const preso = st === "postando" && Date.now() - new Date(p.postagem?.pegou_em || 0).getTime() > 600000;
  if (!de.includes(st) && !preso) return null;
  const { data } = await sb.from("esteira_posts").update({ postagem: { ...p.postagem, status: "postando", pegou_em: new Date().toISOString() } })
    .eq("id", id).eq("postagem->>status", st).select("*");
  return data?.[0] || null;
}

Deno.serve(async (req) => {
  const h = headers(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: h });
  const quem = await autorizado(req);
  if (!quem) return json({ error: "Seu login não tem acesso à esteira." }, 403);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.acao === "contas") return json(await contas());
    if (body.acao === "postar") {
      if (!body.post_id) return json({ error: "Falta o post." }, 400);
      const p = await pegar(String(body.post_id), ["pronto", "agendado", "erro"]);
      if (!p) return json({ error: "Este post já está sendo postado ou já foi postado." }, 409);
      return json(await publicar(p));
    }
    if (body.acao === "agendados" && quem === "agendador") {
      const { data: lista } = await sb.from("esteira_posts").select("id").eq("postagem->>status", "agendado")
        .lte("postar_em", new Date().toISOString()).order("postar_em").limit(5);
      const feitos: any[] = [];
      for (const { id } of lista || []) {
        const p = await pegar(id, ["agendado"]);
        if (p) feitos.push({ id, status: (await publicar(p)).status });
      }
      return json({ feitos });
    }
    return json({ error: "ação desconhecida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof ErroMeta ? e.message : "Erro ao falar com a Meta." }, e instanceof ErroMeta ? 502 : 500);
  }
});
