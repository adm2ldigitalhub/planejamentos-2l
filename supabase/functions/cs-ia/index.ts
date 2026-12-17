// Função do Supabase: lê a transcrição da ligação de CS e preenche as respostas do roteiro.
// Segredo necessário: ANTHROPIC_API_KEY (o mesmo da esteira). Opcional: CS_MODELO (padrão claude-opus-5-5).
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
const MODELO = Deno.env.get("CS_MODELO") || "claude-opus-5-5";

// só quem tem a permissão "cs" na AURIA usa esta função
async function podeUsar(req: Request) {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data } = await sb.auth.getUser(jwt);
  const email = (data?.user?.email || "").toLowerCase();
  if (!email) return false;
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  return !!t?.perms?.includes("cs");
}

const S = (d = "") => ({ type: "string", description: d });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await podeUsar(req))) return json({ erro: "Seu login não tem acesso ao CS." }, 403);
  try {
    const body = await req.json();
    const perguntas = (body.perguntas || []) as { id: string; texto: string; nota?: boolean }[];
    const notas = (body.notas || []) as string[];
    const saudes = (body.saudes || []) as string[];
    const system = `Você ajuda o time de Customer Success da 2L Digital Hub, agência de marketing (artes, vídeos, social media e tráfego pago) para lojas, principalmente de veículos, em Londrina/PR.
Você recebe um texto falado e transcrito pelo microfone do computador (pode ter erros de reconhecimento e trechos faltando) e as anotações do atendente. O texto pode ser a própria ligação com o cliente OU o atendente contando, depois da ligação, o que o cliente falou ("ela disse que...", "o cliente achou..."). Nos dois casos, trate como o feedback do cliente.
Tarefa: preencher o roteiro de feedback com a opinião do cliente.
Regras:
- Use só o que está na transcrição e nas anotações. Nunca invente opinião, nota ou fato. Se o assunto não apareceu, deixe "nota" e "texto" vazios ("").
- "texto": SEMPRE que o assunto da pergunta aparecer, escreva 1 a 2 frases com o que o cliente disse sobre aquele ponto, em português do Brasil, em terceira pessoa, com os detalhes concretos que ele citou ("Gosta das artes, mas acha os vídeos repetitivos e pediu mais vídeos de estoque"). Se você deu uma "nota", o "texto" não pode ficar vazio.
- "nota": só se der para entender a avaliação do cliente, uma destas: ${notas.join(", ")}.
- "nps": número de 0 a 10 só se o cliente disse explicitamente; senão null.
- "saude": sua sugestão da saúde do cliente, uma destas: ${saudes.join(", ")}. Use "critico" só se houver risco claro de cancelamento ou reclamação grave.
- "resumo": SEMPRE preencha, com 2 a 4 frases sobre o principal da conversa (como o cliente está, o que elogiou, o que reclamou, o que pediu).
- "pendencias": cada coisa que a 2L precisa fazer ou resolver por causa da conversa (pedidos, ajustes, reclamações a tratar, retornos combinados), um item por linha começando com "- ", com o verbo no início ("- Ajustar as cores das artes"). "" só se não houver nada a fazer.`;
    const user = `<cliente>${body.cliente || ""}</cliente>
<roteiro>
${perguntas.map((p) => `<pergunta id="${p.id}">${p.texto}</pergunta>`).join("\n")}
</roteiro>
<anotacoes_do_atendente>
${body.obs || "(nenhuma)"}
</anotacoes_do_atendente>
<transcricao>
${body.transcricao || "(sem transcrição)"}
</transcricao>`;
    const schema = {
      type: "object", additionalProperties: false,
      properties: {
        respostas: { type: "array", items: { type: "object", additionalProperties: false, properties: { id: S(), nota: S(), texto: S() }, required: ["id", "nota", "texto"] } },
        nps: { type: ["integer", "null"] },
        saude: S(), resumo: S(), pendencias: S(),
      },
      required: ["respostas", "nps", "saude", "resumo", "pendencias"],
    };
    const r = await client.beta.messages.create({
      model: MODELO,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system,
      messages: [{ role: "user", content: user }],
    } as any);
    if (r.stop_reason === "refusal") throw new Aviso("A IA recusou este pedido. Preencha à mão.");
    const out = JSON.parse((r.content as any[]).filter((b) => b.type === "text").map((b) => b.text).join(""));
    out.respostas = Object.fromEntries((out.respostas || []).map((x: any) => [x.id, { nota: notas.includes(x.nota) ? x.nota : "", texto: x.texto || "" }]));
    if (!saudes.includes(out.saude)) out.saude = "";
    return json(out);
  } catch (e) {
    return json({ erro: generico(e) }, 500);
  }
});
