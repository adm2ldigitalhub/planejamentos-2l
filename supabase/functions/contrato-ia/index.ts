// Função do Supabase: lê um contrato em PDF (feito fora da AURIA) e devolve os dados para preencher a ficha.
// Segredo necessário: ANTHROPIC_API_KEY (o mesmo da esteira). Opcional: CONTRATO_MODELO (padrão claude-opus-5-5).
import Anthropic from "npm:@anthropic-ai/sdk";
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

const client = new Anthropic();
const MODELO = Deno.env.get("CONTRATO_MODELO") || "claude-opus-5-5";

// só quem tem a permissão "contratos" (valores e contratos) usa esta função
async function podeUsar(req: Request) {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data } = await sb.auth.getUser(jwt);
  const email = (data?.user?.email || "").toLowerCase();
  if (!email) return false;
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  return !!t?.perms?.includes("contratos");
}

type Campo = { k: string; label: string; opcoes?: string[]; tipo?: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await podeUsar(req))) return json({ erro: "Seu login não tem acesso a contratos." }, 403);
  try {
    const body = await req.json();
    const campos = (body.campos || []) as Campo[];
    if (!body.pdf || !campos.length) return json({ erro: "Faltou o PDF ou a lista de campos." }, 400);
    const lista = campos.map((c) =>
      `- "${c.k}": ${c.label}${c.tipo === "data" ? " (formato DD/MM/AAAA)" : c.tipo === "dinheiro" ? " (só o número no formato 1.500,00, sem R$)" : ""}${c.opcoes?.length ? `. Use exatamente uma destas opções se alguma corresponder: ${c.opcoes.map((o) => `"${o}"`).join(", ")}` : ""}`
    ).join("\n");
    const system = `Você lê contratos da 2L Digital Hub (GALLI DIGITAL AGÊNCIA DE PUBLICIDADE E MARKETING LTDA), agência de marketing de Londrina/PR, e extrai os dados da OUTRA parte (o cliente ou o prestador), nunca os da 2L.
Regras:
- Copie os dados exatamente como estão no contrato (nomes em maiúsculas se estiverem assim, CNPJ e CPF com pontuação).
- Se um dado não aparecer no contrato, devolva "" para ele. Nunca invente.
- Endereço: quando pedirem as partes separadas (rua/número/bairro, cidade, UF, CEP), separe; quando pedirem o endereço completo, copie inteiro.`;
    const schema = {
      type: "object", additionalProperties: false,
      properties: { campos: { type: "array", items: { type: "object", additionalProperties: false, properties: { k: { type: "string" }, v: { type: "string" } }, required: ["k", "v"] } } },
      required: ["campos"],
    };
    const r = await client.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system,
      messages: [{
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: body.pdf } },
          { type: "text", text: `Tipo de documento: ${body.tipo || "contrato"}.\nExtraia estes campos (use a chave entre aspas em "k"):\n${lista}` },
        ],
      }],
    } as any);
    if (r.stop_reason === "refusal") throw new Aviso("A IA recusou ler este arquivo.");
    const out = JSON.parse((r.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join(""));
    const validos = new Set(campos.map((c) => c.k));
    const res: Record<string, string> = {};
    for (const x of out.campos || []) if (validos.has(x.k) && String(x.v || "").trim()) res[x.k] = String(x.v).trim();
    return json({ campos: res });
  } catch (e) {
    return json({ erro: generico(e) }, 500);
  }
});
