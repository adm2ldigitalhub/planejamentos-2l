// Função do Supabase: recebe a arte do plugin "Mandar para a Esteira" (Figma).
// O plugin não tem login nem chave: ele usa um código de uso único que a Esteira gerou para quem está logado
// (tabela esteira_figma_codigos, vale 15 minutos). Sem código válido, nada é aceito.
//   acao "inicio" {codigo} -> devolve um link de envio de uso único (Storage, bucket esteira, pasta figma-envios)
//   acao "fim"    {codigo} -> confere que o arquivo chegou e avisa a Esteira (marca enviado_em)
// A arte não passa por aqui: o plugin sobe o JSON direto no link (arquivos grandes não estouram a função).
// Publicada sem verificação de JWT (o plugin não tem sessão); a proteção é o código.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const admin = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = {
  "Access-Control-Allow-Origin": "*", // o plugin roda num iframe do Figma, sem origem fixa
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function codigoValido(codigo: unknown) {
  const c = String(codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z0-9]{6}$/.test(c)) return null;
  const { data } = await admin().from("esteira_figma_codigos").select("*").eq("codigo", c).maybeSingle();
  if (!data || data.enviado_em || new Date(data.expira_em) < new Date()) return null;
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const row = await codigoValido(b.codigo);
    if (!row) return json({ erro: "Código inválido ou vencido. Gere outro na Esteira (+ Template → Gerar código)." }, 400);
    const sb = admin();
    if (b.acao === "inicio") {
      const path = `figma-envios/${row.codigo}-${crypto.randomUUID()}.json`;
      const { data, error } = await sb.storage.from("esteira").createSignedUploadUrl(path);
      if (error || !data) throw error || new Error("sem link");
      await sb.from("esteira_figma_codigos").update({ path }).eq("codigo", row.codigo);
      return json({ url: data.signedUrl });
    }
    if (b.acao === "fim") {
      if (!row.path) return json({ erro: "Mande de novo: o envio não começou." }, 400);
      const pasta = row.path.split("/")[0], nome = row.path.split("/").slice(1).join("/");
      const { data: lista } = await sb.storage.from("esteira").list(pasta, { search: nome });
      if (!lista?.some((f: any) => f.name === nome)) return json({ erro: "A arte não chegou inteira. Tente mandar de novo." }, 400);
      await sb.from("esteira_figma_codigos").update({ enviado_em: new Date().toISOString() }).eq("codigo", row.codigo);
      return json({ ok: true });
    }
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e);
    return json({ erro: "Algo deu errado ao receber a arte. Tente de novo." }, 500);
  }
});
