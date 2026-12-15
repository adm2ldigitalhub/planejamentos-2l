// Robô do catálogo de veículos (agente Estoque) da área de Tráfego.
// Ação "criar" (clientes: ids das lojas, até 5): cria catálogo de veículos vazio na BM da 2L e guarda em trafego_catalogos.
// Ação "enviar" (loja opcional): manda os veículos do cadastro para o catálogo e tira os vendidos.
// Ação "conferir" (loja opcional): lê o catálogo no Meta e marca o que não chegou.
// As outras só leem. Ação "achar": catálogos usados pelos anúncios das lojas de veículos. Ação "permissoes" confere, para cada token do Meta, se ele tem permissão de catálogo
// (catalog_management) e quais catálogos as BMs já têm.
// Tokens: META_CATALOGO_TOKEN (catálogo) e os META_ACCESS_TOKEN* de leitura. O token vai só no cabeçalho.
// Quem pode chamar: o agendador do banco (x-cron-secret, conferido no cofre) ou login "Tráfego (Head/Sênior)"/administrador.
// Publicado com verify_jwt = false porque o agendador não tem login; a checagem é feita aqui.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const API = "https://graph.facebook.com/v24.0";
const ORIGENS = ["https://auria.2ldigitalhub.com"];
const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": ORIGENS[0],
  "Vary": "Origin",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Token = { rotulo: string; token: string };
// Token do catálogo (META_CATALOGO_TOKEN, usuário do sistema "AURIA ESTEIRA" com catalog_management).
// Os META_ACCESS_TOKEN* são os de leitura das campanhas; entram só na conferência de permissões.
function tokens(): Token[] {
  const cat = (Deno.env.get("META_CATALOGO_TOKEN") || "").trim();
  const leitura = Object.entries(Deno.env.toObject())
    .filter(([n, v]) => n.startsWith("META_ACCESS_TOKEN") && v.trim())
    .map(([n, v]) => {
      const resto = n.replace(/^META_ACCESS_TOKEN_?/, "");
      return { rotulo: resto ? resto.replace(/_/g, " ") : "Principal", token: v.trim() };
    })
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo));
  return [...(cat ? [{ rotulo: "CATALOGO", token: cat }] : []), ...leitura];
}

async function ler(token: string, caminho: string, params: Record<string, string> = {}, maxPaginas = 10) {
  const out: Record<string, any>[] = [];
  let url: string | null = `${API}/${caminho}?${new URLSearchParams(params)}`;
  for (let p = 0; url && p < maxPaginas; p++) {
    const r: Response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j?.error) throw new Error(String(j?.error?.message || `Código ${r.status}`).slice(0, 300));
    if (!Array.isArray(j.data)) return [j];
    out.push(...j.data);
    url = j.paging?.next ?? null;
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
  const p: string[] = t?.perms || [];
  return p.includes("trafego_lider") || p.includes("acessos") ? email : null;
}

// Para cada token: quem é, que permissões tem e que catálogos as BMs dele já têm.
async function permissoes() {
  const saida: Record<string, unknown>[] = [];
  for (const t of tokens()) {
    const r: Record<string, unknown> = { token: t.rotulo };
    try {
      const [eu] = await ler(t.token, "me", { fields: "id,name" });
      r.usuario = eu?.name || eu?.id;
      const perms = await ler(t.token, "me/permissions");
      r.concedidas = perms.filter((p) => p.status === "granted").map((p) => p.permission);
      r.catalogo = (r.concedidas as string[]).includes("catalog_management");
      if (eu?.id) {
        try {
          const cats = await ler(t.token, `${eu.id}/assigned_product_catalogs`, { fields: "id,name,vertical,product_count,business{id,name}", limit: "100" });
          r.catalogos_atribuidos = cats.map((c) => ({ id: c.id, nome: c.name, tipo: c.vertical, itens: c.product_count, bm: c.business?.name, bm_id: c.business?.id }));
        } catch (e) { r.erro_catalogos = (e as Error).message; }
      }
      try {
        const bms = await ler(t.token, "me/businesses", { fields: "id,name", limit: "100" });
        r.bms = [];
        for (const b of bms.slice(0, 20)) {
          const x: Record<string, unknown> = { bm: b.name };
          try {
            const cats = await ler(t.token, `${b.id}/owned_product_catalogs`, { fields: "id,name,vertical,product_count", limit: "100" });
            x.catalogos = cats.map((c) => ({ id: c.id, nome: c.name, tipo: c.vertical, itens: c.product_count }));
          } catch (e) { x.erro = (e as Error).message; }
          (r.bms as unknown[]).push(x);
        }
      } catch (e) { r.erro_bms = (e as Error).message; }
    } catch (e) { r.erro = (e as Error).message; }
    saida.push(r);
  }
  return { tokens: saida };
}

// Acha os catálogos que os anúncios das lojas de veículos usam (conjuntos com promoted_object.product_catalog_id)
// e confere se o token do catálogo consegue ler cada um. Só lê.
async function achar() {
  const lista = tokens();
  const cat = lista.find((t) => t.rotulo === "CATALOGO");
  const leitura = lista.filter((t) => t.rotulo !== "CATALOGO");
  const { data: contas } = await sb.from("trafego_contas")
    .select("conta_id, client_id, clients!inner(name, segmento)")
    .eq("plataforma", "meta").eq("clients.segmento", "veiculos");
  const achados: Record<string, { lojas: Set<string>; contas: Set<string> }> = {};
  const semAcesso: string[] = [];
  const fila = [...(contas || [])];
  async function uma(c: any) {
    for (const t of leitura) {
      try {
        const sets = await ler(t.token, `act_${c.conta_id}/adsets`, { fields: "promoted_object", limit: "200" }, 3);
        for (const s of sets) {
          const id = s.promoted_object?.product_catalog_id;
          if (!id) continue;
          achados[id] ??= { lojas: new Set(), contas: new Set() };
          achados[id].lojas.add(c.clients?.name);
          achados[id].contas.add(c.conta_id);
        }
        return;
      } catch { /* tenta o próximo token */ }
    }
    semAcesso.push(`${c.clients?.name} (${c.conta_id})`);
  }
  while (fila.length) await Promise.all(fila.splice(0, 8).map(uma));
  const catalogos: Record<string, unknown>[] = [];
  for (const [id, a] of Object.entries(achados)) {
    const x: Record<string, unknown> = { id, lojas: [...a.lojas], contas: [...a.contas] };
    if (cat) {
      try {
        const [c] = await ler(cat.token, id, { fields: "name,vertical,product_count,business{id,name}" });
        Object.assign(x, { nome: c.name, tipo: c.vertical, itens: c.product_count, bm: c.business?.name, token_catalogo_le: true });
      } catch (e) { x.token_catalogo_le = false; x.erro = (e as Error).message; }
    }
    catalogos.push(x);
  }
  return { contas_lidas: (contas || []).length - semAcesso.length, sem_acesso: semAcesso, catalogos };
}

async function gravar(token: string, caminho: string, params: Record<string, string>) {
  const r = await fetch(`${API}/${caminho}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j?.error) throw new Error(String(j?.error?.error_user_msg || j?.error?.message || `Código ${r.status}`).slice(0, 300));
  return j;
}

// Descobre o id da BM da 2L pela conta de anúncio dela (tokens de leitura).
async function bm2L(): Promise<string> {
  const { data } = await sb.from("trafego_contas").select("conta_id").eq("plataforma", "meta").ilike("bm", "BM - 2L Digital Hub%");
  for (const c of data || []) {
    for (const t of tokens().filter((x) => x.rotulo !== "CATALOGO")) {
      try {
        const [a] = await ler(t.token, `act_${c.conta_id}`, { fields: "business{id,name}" });
        if (a?.business?.id) return a.business.id;
      } catch { /* próximo */ }
    }
  }
  throw new Error("Não achei a BM da 2L.");
}

// Cria um catálogo do tipo veículos na BM da 2L para cada loja pedida (no máximo 5 por vez).
// Não mexe em anúncio nenhum: o catálogo nasce vazio e parado.
async function criar(clientes: string[], quem: string, bmPedida?: string) {
  const cat = tokens().find((t) => t.rotulo === "CATALOGO");
  if (!cat) throw new Error("Falta o META_CATALOGO_TOKEN nos Secrets.");
  if (!Array.isArray(clientes) || !clientes.length || clientes.length > 5) throw new Error("Mande de 1 a 5 lojas.");
  // A BM onde o AURIA ESTEIRA é administrador pode vir no pedido (só números); senão, procura a da 2L.
  const bm = /^\d{5,25}$/.test(String(bmPedida || "")) ? String(bmPedida) : await bm2L();
  const saida: Record<string, unknown>[] = [];
  for (const id of clientes) {
    const { data: cl } = await sb.from("clients").select("id, name, segmento").eq("id", id).maybeSingle();
    if (!cl) { saida.push({ client_id: id, erro: "loja não encontrada" }); continue; }
    if (cl.segmento !== "veiculos") { saida.push({ loja: cl.name, erro: "não é loja de veículos" }); continue; }
    const { data: ja } = await sb.from("trafego_catalogos").select("catalogo_id").eq("client_id", id).maybeSingle();
    if (ja) { saida.push({ loja: cl.name, catalogo_id: ja.catalogo_id, aviso: "já tinha catálogo" }); continue; }
    const nome = `AURIA · ${cl.name} · Veículos`;
    try {
      const r = await gravar(cat.token, `${bm}/owned_product_catalogs`, { name: nome, vertical: "vehicles" });
      await sb.from("trafego_catalogos").insert({ client_id: id, catalogo_id: r.id, nome, bm_id: bm, criado_por: quem });
      let confere: unknown = null;
      try { const [c] = await ler(cat.token, r.id, { fields: "name,vertical,product_count" }); confere = c; } catch (e) { confere = { erro: (e as Error).message }; }
      saida.push({ loja: cl.name, catalogo_id: r.id, nome, confere });
    } catch (e) { saida.push({ loja: cl.name, erro: (e as Error).message }); }
  }
  return { bm, catalogos: saida };
}

// ---------- Envio dos veículos para o catálogo (ação "enviar") ----------
// Para cada loja com catálogo (trafego_catalogos): veículo à venda que mudou desde o último envio
// (atualizado_em > catalogo_em, ou nunca enviado) vai como UPDATE (cria se não existir);
// veículo vendido que ainda está no catálogo (catalogo_item) vai como DELETE.
// Grava catalogo_item, catalogo_em e catalogo_erro em trafego_veiculos. Não mexe em anúncio nenhum.
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function combustivel(c?: string) {
  const t = semAcento(c || "");
  if (t.includes("flex")) return "FLEX";
  if (t.includes("diesel")) return "DIESEL";
  if (t.includes("hibrid")) return "HYBRID";
  if (t.includes("eletric")) return "ELECTRIC";
  if (t.includes("gasolina")) return "GASOLINE";
  return t ? "OTHER" : undefined;
}
function cambio(c?: string) {
  const t = semAcento(c || "");
  if (!t) return undefined;
  return t.includes("manual") ? "MANUAL" : "AUTOMATIC";
}
function endereco(txt?: string) {
  // "Rua Uruguai, 235 – Centro | Londrina/PR" -> rua, cidade, UF
  const t = String(txt || "");
  const m = t.match(/([^|–\-,]+)\s*\/\s*([A-Z]{2})\b/);
  const rua = t.split(/[–|]/)[0].trim();
  return { addr1: rua || undefined, city: m ? m[1].trim() : undefined, region: m ? m[2] : undefined, country: "BR" };
}
function itemVeiculo(v: any, loja: any) {
  const dados = loja?.dados || {}, meta = loja?.meta || {};
  const fotos = (Array.isArray(v.fotos) ? v.fotos : []).map((f: any) => (typeof f === "string" ? f : f?.url)).filter(Boolean).slice(0, 20);
  const site = dados.site ? (String(dados.site).startsWith("http") ? dados.site : `https://${dados.site}`) : null;
  const url = v.post_url || site || (meta.ig_usuario ? `https://www.instagram.com/${meta.ig_usuario}/` : null);
  const d: Record<string, unknown> = {
    vehicle_id: v.id,
    title: String(v.nome || `${v.marca || ""} ${v.modelo || ""} ${v.ano || ""}`).trim().slice(0, 150),
    description: String(v.descricao || v.nome || "").slice(0, 5000),
    url,
    make: v.marca,
    model: v.modelo,
    year: v.ano,
    trim: v.versao ? String(v.versao).slice(0, 50) : undefined,
    mileage: { value: Number(v.km || 0), unit: "KM" },
    price: v.preco ? `${Number(v.preco).toFixed(2)} BRL` : undefined,
    image: fotos.map((u: string) => ({ url: u })),
    body_style: "OTHER",
    exterior_color: v.cor || "Outra",
    state_of_vehicle: Number(v.km || 0) <= 100 && v.km != null ? "NEW" : "USED",
    availability: "available",
    vehicle_type: v.tipo === "moto" ? "MOTORCYCLE" : "CAR_TRUCK",
    fuel_type: combustivel(v.combustivel),
    transmission: cambio(v.cambio),
    address: endereco(dados.endereco),
    fb_page_id: meta.pagina_id,
  };
  for (const k of Object.keys(d)) if (d[k] === undefined || d[k] === null || d[k] === "") delete d[k];
  return d;
}
function faltando(v: any) {
  const f: string[] = [];
  if (!v.marca) f.push("marca");
  if (!v.modelo) f.push("modelo");
  if (!v.ano) f.push("ano");
  if (!v.preco) f.push("preço");
  if (!Array.isArray(v.fotos) || !v.fotos.length) f.push("foto");
  return f;
}

async function enviar(soLoja?: string) {
  const cat = tokens().find((t) => t.rotulo === "CATALOGO");
  if (!cat) throw new Error("Falta o META_CATALOGO_TOKEN nos Secrets.");
  let q = sb.from("trafego_catalogos").select("client_id, catalogo_id, nome");
  if (soLoja) q = q.eq("client_id", soLoja);
  const { data: cats } = await q;
  const saida: Record<string, unknown>[] = [];
  for (const c of cats || []) {
    const { data: loja } = await sb.from("esteira_lojas").select("dados, meta").eq("client_id", c.client_id).maybeSingle();
    const { data: veics } = await sb.from("trafego_veiculos")
      .select("id, nome, tipo, marca, modelo, versao, ano, preco, km, cor, cambio, combustivel, fotos, descricao, post_url, vendido_em, atualizado_em, catalogo_item, catalogo_em")
      .eq("client_id", c.client_id).in("origem", ["cadastro", "post"]);
    const reqs: Record<string, unknown>[] = [];
    const quais: { id: string; acao: string }[] = [];
    let pulados = 0;
    for (const v of veics || []) {
      const mudou = !v.catalogo_em || (v.atualizado_em && new Date(v.atualizado_em) > new Date(v.catalogo_em));
      if (v.vendido_em) {
        if (v.catalogo_item) { reqs.push({ method: "DELETE", data: { vehicle_id: v.catalogo_item } }); quais.push({ id: v.id, acao: "tirar" }); }
        continue;
      }
      if (!mudou) continue;
      const f = faltando(v);
      if (f.length) {
        pulados++;
        await sb.from("trafego_veiculos").update({ catalogo_erro: `Falta ${f.join(", ")} para ir ao catálogo.`, catalogo_em: new Date().toISOString() }).eq("id", v.id);
        continue;
      }
      reqs.push({ method: "UPDATE", data: itemVeiculo(v, loja) });
      quais.push({ id: v.id, acao: "enviar" });
    }
    const r: Record<string, unknown> = { loja: c.nome, enviar: quais.filter((x) => x.acao === "enviar").length, tirar: quais.filter((x) => x.acao === "tirar").length, incompletos: pulados };
    if (!reqs.length) { saida.push(r); continue; }
    const agora = new Date().toISOString();
    try {
      const res = await gravar(cat.token, `${c.catalogo_id}/items_batch`, { item_type: "VEHICLE", allow_upsert: "true", requests: JSON.stringify(reqs) });
      const handle = res.handles?.[0];
      // Erros por item que o Meta já devolve na hora.
      const errosItem: Record<string, string> = {};
      for (const s of res.validation_status || []) {
        const msg = [...(s.errors || [])].map((e: any) => e.message).join(" | ");
        if (msg) errosItem[s.retailer_id] = msg.slice(0, 300);
      }
      let status: unknown = null;
      if (handle) {
        for (let i = 0; i < 5; i++) {
          await new Promise((ok) => setTimeout(ok, 2000));
          try {
            const [st] = await ler(cat.token, `${c.catalogo_id}/check_batch_request_status`, { handle, load_ids_of_invalid_requests: "true", fields: "status,errors_total_count,errors,warnings,ids_of_invalid_requests" });
            status = st?.data?.[0] ?? st;
            const s0: any = status;
            if (s0?.status && s0.status !== "started" && s0.status !== "in_progress") {
              for (const e of s0.errors || []) if (e?.id) errosItem[e.id] = String(e.message || "erro").slice(0, 300);
              break;
            }
          } catch (e) { status = { erro: (e as Error).message }; break; }
        }
      }
      for (const q2 of quais) {
        const erro = errosItem[q2.id] || null;
        if (q2.acao === "tirar") {
          await sb.from("trafego_veiculos").update(erro ? { catalogo_erro: erro } : { catalogo_item: null, catalogo_em: agora, catalogo_erro: null }).eq("id", q2.id);
        } else {
          await sb.from("trafego_veiculos").update(erro ? { catalogo_erro: erro, catalogo_em: agora } : { catalogo_item: q2.id, catalogo_em: agora, catalogo_erro: null }).eq("id", q2.id);
        }
      }
      Object.assign(r, { handle, status, erros: errosItem });
    } catch (e) {
      const msg = (e as Error).message;
      for (const q2 of quais) await sb.from("trafego_veiculos").update({ catalogo_erro: msg }).eq("id", q2.id);
      r.erro = msg;
    }
    saida.push(r);
  }
  return { lojas: saida };
}

// Ação "conferir": lê o que está de fato em cada catálogo e compara com o cadastro.
// Veículo marcado como enviado que não aparece no catálogo ganha catalogo_erro (e volta a ser enviado na próxima vez).
async function conferir(soLoja?: string) {
  const cat = tokens().find((t) => t.rotulo === "CATALOGO");
  if (!cat) throw new Error("Falta o META_CATALOGO_TOKEN nos Secrets.");
  let q = sb.from("trafego_catalogos").select("client_id, catalogo_id, nome");
  if (soLoja) q = q.eq("client_id", soLoja);
  const { data: cats } = await q;
  const saida: Record<string, unknown>[] = [];
  for (const c of cats || []) {
    const r: Record<string, unknown> = { loja: c.nome, catalogo_id: c.catalogo_id };
    try {
      const itens = await ler(cat.token, `${c.catalogo_id}/vehicles`, { fields: "id,vehicle_id,title,price,availability,url,images", limit: "500" }, 20);
      const noMeta = new Set(itens.map((i) => String(i.vehicle_id)));
      r.no_catalogo = itens.length;
      r.amostra = itens.slice(0, 3);
      const { data: veics } = await sb.from("trafego_veiculos").select("id, catalogo_item, vendido_em").eq("client_id", c.client_id).not("catalogo_item", "is", null);
      const sumiram = (veics || []).filter((v) => !v.vendido_em && !noMeta.has(String(v.catalogo_item)));
      for (const v of sumiram) await sb.from("trafego_veiculos").update({ catalogo_item: null, catalogo_em: null, catalogo_erro: "Não apareceu no catálogo do Meta; será enviado de novo." }).eq("id", v.id);
      r.nao_apareceram = sumiram.length;
    } catch (e) { r.erro = (e as Error).message; }
    saida.push(r);
  }
  return { lojas: saida };
}

Deno.serve(async (req) => {
  { const o = req.headers.get("origin") || ""; cors["Access-Control-Allow-Origin"] = ORIGENS.includes(o) ? o : ORIGENS[0]; }
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  const quem = await autorizado(req);
  if (!quem) return json({ erro: "Sem permissão." }, 403);
  const b = await req.json().catch(() => ({}));
  const { data: ex } = await sb.from("trafego_execucoes").insert({ robo: "catalogo", acao: String(b.acao || "") }).select("id").single();
  const fim = (situacao: string, r: unknown) =>
    sb.from("trafego_execucoes").update({ fim: new Date().toISOString(), situacao, erros: r, resumo: `por ${quem}` }).eq("id", ex?.id);
  try {
    if (!tokens().length) { await fim("erro", { erro: "Nenhum META_ACCESS_TOKEN nos Secrets." }); return json({ erro: "Nenhum token do Meta." }, 412); }
    if (!["permissoes", "achar", "criar", "enviar", "conferir"].includes(b.acao)) { await fim("erro", { erro: "ação desconhecida" }); return json({ erro: "Ação desconhecida." }, 400); }
    const r = b.acao === "conferir" ? await conferir(typeof b.loja === "string" ? b.loja : undefined) : b.acao === "enviar" ? await enviar(typeof b.loja === "string" ? b.loja : undefined) : b.acao === "criar" ? await criar(b.clientes, quem, b.bm) : b.acao === "achar" ? await achar() : await permissoes();
    await fim("ok", r);
    return json(r);
  } catch (e) {
    const msg = (e as Error)?.message || String(e);
    await fim("erro", { erro: msg });
    return json({ erro: msg }, 500);
  }
});
