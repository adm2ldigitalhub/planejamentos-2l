// Função do Supabase: recebe as conversas do WhatsApp Business das lojas clientes (app da Meta "Auria WPP 2L").
// SÓ RECEBE: não existe aqui nenhuma chamada que envie mensagem.
//   GET  = a Meta confere o endereço (hub.challenge) com o token de verificação.
//   POST = avisos da Meta, aceitos só com a assinatura X-Hub-Signature-256 certa (chave secreta do app).
// O que guarda (whatsapp_contatos / whatsapp_mensagens, pela função whatsapp_receber do banco):
//   nome, texto, data, tipo e o anúncio de origem. O telefone entra mascarado + um código embaralhado (HMAC);
//   o id da mensagem também é embaralhado, porque o wamid traz o telefone dentro. CPF, telefone, cartão e e-mail
//   escritos no texto são trocados por "[... oculto]". Mídia não é baixada. Mais de 90 dias não entra e some sozinho.
//   Número que não está em whatsapp_conexoes (ou está pausado/desligado) é ignorado.
// Segredos no Vault: whatsapp_app_secret, whatsapp_verify_token, whatsapp_hash_key.
// Publicar com verify_jwt = false (quem chama é a Meta).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const enc = new TextEncoder();
const LOTE = 300;

type Segredos = { whatsapp_app_secret?: string; whatsapp_verify_token?: string; whatsapp_hash_key?: string };
let guardados: { s: Segredos; ate: number } | null = null;
async function segredos(): Promise<Segredos> {
  if (guardados && guardados.ate > Date.now()) return guardados.s;
  const { data, error } = await sb.rpc("whatsapp_segredos");
  if (error) throw new Error("segredos: " + error.message);
  guardados = { s: data || {}, ate: Date.now() + 60_000 };
  return guardados.s;
}

const chave = (segredo: string) => crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
async function hmac(k: CryptoKey, dados: Uint8Array) {
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, dados))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function igual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function mascara(tel: string): string | null {
  const n = tel.replace(/\D/g, "");
  if (n.length < 8) return null;
  const ddd = n.startsWith("55") && n.length >= 12 ? `(${n.slice(2, 4)}) ` : "";
  return `${ddd}•••••-${n.slice(-4)}`;
}
function limpa(t: unknown): string | null {
  if (typeof t !== "string" || !t) return null;
  return t
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[e-mail oculto]")
    .replace(/(?<!\d)\d{4}[ .-]?\d{4}[ .-]?\d{4}[ .-]?\d{4}(?!\d)/g, "[cartão oculto]")
    .replace(/(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/g, "[CNPJ oculto]")
    .replace(/(?<!\d)\d{3}\.\d{3}\.\d{3}-?\d{2}(?!\d)/g, "[CPF oculto]")
    .replace(/(?<![\w.])(?:\+?55[ .-]?)?\(?\d{2}\)?[ .-]?(?!(?:19|20)\d{2}[ .-](?:19|20)\d{2}(?!\d))9?[ .-]?\d{4}[ .-]?\d{4}(?!\d)/g, "[número oculto]")
    .replace(/(?<![\w.])\d{11}(?!\d)/g, "[número oculto]")
    .replace(/(?<![\w.])(?!(?:19|20)\d{2}-(?:19|20)\d{2}(?!\d))9?\d{4}-\d{4}(?!\d)/g, "[número oculto]")
    .slice(0, 5000);
}

const ROTULO: Record<string, string> = {
  image: "[imagem]", video: "[vídeo]", audio: "[áudio]", voice: "[áudio]", document: "[documento]", sticker: "[figurinha]",
  location: "[localização]", contacts: "[contato]", order: "[pedido]", unsupported: "[mensagem não suportada]", media_placeholder: "[mídia]",
};
function conteudo(m: any): string | null {
  const t = m?.type;
  const legenda = m?.[t]?.caption;
  const txt = m?.text?.body ?? m?.button?.text ?? m?.interactive?.button_reply?.title ?? m?.interactive?.list_reply?.title ??
    m?.interactive?.body?.text ?? m?.reaction?.emoji ?? null;
  if (txt) return limpa(txt);
  return [ROTULO[t] || `[${String(t || "mensagem").slice(0, 25)}]`, limpa(legenda)].filter(Boolean).join(" ");
}
function anuncio(m: any) {
  const r = m?.referral;
  if (!r) return null;
  const c = (x: unknown, n: number) => (typeof x === "string" && x ? x.slice(0, n) : null);
  return { id: c(r.source_id, 60), tipo: c(r.source_type, 20), titulo: c(r.headline, 300), url: c(r.source_url, 500), clid: c(r.ctwa_clid, 500) };
}

async function traduz(corpo: any, k: CryptoKey) {
  const itens: any[] = [], contas: { waba: string; situacao: string | null }[] = [];
  const h = (x: string) => hmac(k, enc.encode(x));

  async function mensagem(numero: string, m: any, da_loja: boolean, fonte: string, quem: string, nome?: string | null) {
    if (!m?.id) return;
    if (m.type === "revoke" || m.type === "edit") {
      const alvo = m[m.type]?.original_message_id;
      if (alvo) itens.push({ numero, acao: m.type === "revoke" ? "apagar" : "editar", msg: await h(alvo), texto: m.type === "edit" ? conteudo(m.edit?.message || {}) : null });
      return;
    }
    if (!quem || !m.timestamp) return;
    const soNumero = /^\+?\d+$/.test(quem) ? quem.replace(/\D/g, "") : "";
    itens.push({
      numero, msg: await h(m.id), contato: await h(soNumero || quem), telefone: soNumero ? mascara(soNumero) : null,
      nome: nome ? limpa(nome) : null, da_loja, tipo: String(m.type || "outro"), texto: conteudo(m), fonte, em: Number(m.timestamp), anuncio: anuncio(m),
    });
  }

  for (const e of corpo?.entry || []) for (const c of e?.changes || []) {
    const v = c?.value || {}, numero = String(v?.metadata?.phone_number_id || "");
    if (c.field === "messages") {
      for (const m of v.messages || []) {
        const quem = m.from || m.from_user_id || "";
        const ct = (v.contacts || []).find((x: any) => x.wa_id === quem || x.user_id === quem) || v.contacts?.[0];
        await mensagem(numero, m, false, "ao_vivo", quem, ct?.profile?.name);
      }
    } else if (c.field === "smb_message_echoes") {
      for (const m of v.message_echoes || []) await mensagem(numero, m, true, "ao_vivo", m.to || m.to_user_id || "");
    } else if (c.field === "history") {
      const loja = String(v?.metadata?.display_phone_number || "").replace(/\D/g, "");
      for (const b of v.history || []) {
        if (b?.errors?.length) console.warn("histórico não veio:", b.errors[0]?.code);
        for (const t of b.threads || []) for (const m of t.messages || []) {
          await mensagem(numero, m, !!loja && String(m.from || "").replace(/\D/g, "") === loja, "historico", String(t.id || ""));
        }
      }
    } else if (c.field === "account_update") {
      const waba = String(v?.waba_info?.waba_id || e.id || ""), ev = String(v?.event || "");
      if (/^(PARTNER_REMOVED|ACCOUNT_OFFBOARDED)$/.test(ev)) contas.push({ waba, situacao: "desligada" });
      else if (/^(ACCOUNT_DELETED|DISABLED_UPDATE|ACCOUNT_VIOLATION|ACCOUNT_RESTRICTION)$/.test(ev)) contas.push({ waba, situacao: "problema" });
    }
    // smb_app_state_sync (agenda de contatos da loja) não é guardado: não precisamos dela
  }
  return { itens, contas };
}

Deno.serve(async (req) => {
  try {
    const s = await segredos();
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams, tk = q.get("hub.verify_token") || "";
      if (q.get("hub.mode") === "subscribe" && s.whatsapp_verify_token && igual(tk, s.whatsapp_verify_token)) {
        return new Response((q.get("hub.challenge") || "").replace(/[^\w-]/g, ""), { headers: { "Content-Type": "text/plain" } });
      }
      return new Response("não autorizado", { status: 403 });
    }
    if (req.method !== "POST") return new Response("método não aceito", { status: 405 });
    if (!s.whatsapp_app_secret || !s.whatsapp_hash_key) return new Response("receptor ainda sem a chave do app", { status: 503 });

    const bruto = new Uint8Array(await req.arrayBuffer());
    const ass = (req.headers.get("x-hub-signature-256") || "").toLowerCase();
    if (!igual(ass, "sha256=" + await hmac(await chave(s.whatsapp_app_secret), bruto))) return new Response("assinatura inválida", { status: 401 });

    let corpo: any;
    try { corpo = JSON.parse(new TextDecoder().decode(bruto)); } catch { return new Response("corpo inválido", { status: 400 }); }
    if (corpo?.object !== "whatsapp_business_account") return new Response("ok");

    const { itens, contas } = await traduz(corpo, await chave(s.whatsapp_hash_key));
    for (let i = 0; i < itens.length; i += LOTE) {
      const { data, error } = await sb.rpc("whatsapp_receber", { p_itens: itens.slice(i, i + LOTE) });
      if (error) throw new Error("gravar: " + error.code); // devolve 500 e a Meta manda de novo; repetida não duplica
      console.log("whatsapp", JSON.stringify(data));
    }
    for (const c of contas) {
      const { error } = await sb.rpc("whatsapp_conta_mudou", { p_waba: c.waba, p_situacao: c.situacao });
      if (error) throw new Error("conta: " + error.code);
    }
    return new Response("ok");
  } catch (e) {
    console.error("whatsapp-receptor:", (e as Error).message); // nunca registrar o corpo: tem conversa de cliente
    return new Response("erro", { status: 500 });
  }
});
