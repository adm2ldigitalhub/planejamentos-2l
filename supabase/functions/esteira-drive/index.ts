// Função do Supabase: cria as pastas e sobe as artes no Google Drive da agência.
// Quem mexe no Drive é o script do Google "Drive 2L" (drive/organizar-drive-2l.gs, função doPost),
// que roda como dono das pastas. O link do App da Web fica em esteira_config (data.drive_script_url).
// O script confere sozinho, com o login de quem pediu, se a pessoa tem acesso à Esteira.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const admin = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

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

// drive_script_url = script "Drive 2L" (conta criativo: pastas dos clientes e Esteira)
// contratos_script_url = script "Contratos 2L" (conta adm: PDF e arquivo dos contratos)
async function script(body: Record<string, unknown>, jwt: string, chave = "drive_script_url") {
  const { data } = await admin().from("esteira_config").select("data").eq("id", 1).maybeSingle();
  const url = String(data?.data?.[chave] || "");
  if (!url) throw new Aviso(chave === "contratos_script_url" ? "O script de contratos (conta adm) ainda não foi configurado." : "O Drive ainda não foi configurado (falta o link do script do Google).");
  const r = await fetch(url, { method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ ...body, jwt }) });
  const t = await r.text();
  let j: any;
  try { j = JSON.parse(t); } catch { throw new Aviso("O script do Drive não respondeu direito. Confira se a implantação é App da Web com acesso para qualquer pessoa."); }
  if (j.error) throw new Aviso("Drive: " + j.error);
  return j;
}

// só quem tem a permissão "esteira" na AURIA (Ajustes > Acessos) usa esta função
const jwtDe = (req: Request) => (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
async function permsDe(req: Request): Promise<string[]> {
  const sb = admin();
  const { data } = await sb.auth.getUser(jwtDe(req));
  const email = (data?.user?.email || "").toLowerCase();
  if (!email) return [];
  const { data: t } = await sb.from("team").select("perms").eq("email", email).maybeSingle();
  return t?.perms || [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const perms = await permsDe(req);
  try {
    const b = await req.json();
    // contratos (aba Contratos da AURIA): .docx -> PDF e arquivo do PDF assinado no Drive do adm
    if (b.acao === "pdf" || b.acao === "arquivar") {
      if (!perms.includes("contratos")) return json({ erro: "Seu login não tem acesso a contratos." }, 403);
      const corpo = b.acao === "pdf"
        ? { acao: "pdf", nome: String(b.nome || "contrato.docx"), base64: b.base64 }
        : { acao: "arquivar", tipo: String(b.tipo || "cliente"), pessoa: String(b.pessoa || ""), nome: String(b.nome || "contrato.pdf"), base64: b.base64 };
      return json(await script(corpo, jwtDe(req), "contratos_script_url"));
    }
    // offboarding: pasta do cliente de Ativos para Inativos (ou de volta), pelo id que a Esteira guarda (esteira_lojas.drive_pasta_id)
    if (b.acao === "mover_cliente") {
      if (!["clientes", "coordenacao", "acessos"].some((p) => perms.includes(p))) return json({ erro: "Seu login não pode mover pastas de clientes." }, 403);
      const { data: l } = await admin().from("esteira_lojas").select("drive_pasta_id").eq("client_id", String(b.client_id || "")).not("drive_pasta_id", "is", null).limit(1).maybeSingle();
      if (!l?.drive_pasta_id) throw new Aviso("Este cliente não tem a pasta do Drive ligada na Esteira. Mova à mão.");
      return json(await script({ acao: "mover_cliente", pasta: String(l.drive_pasta_id), para: b.para === "ativos" ? "ativos" : "inativos" }, jwtDe(req)));
    }
    if (!perms.includes("esteira")) return json({ erro: "Seu login não tem acesso à esteira." }, 403);
    if (b.acao === "pasta") {
      // caminho relativo à pasta do cliente, ex.: "06.CARROS/2026/11.NOVEMBRO/CARROS/VOLKSWAGEN SAVEIRO 2023"
      if (!b.base) throw new Aviso("Loja sem pasta base no Drive.");
      return json(await script({ acao: "pasta", base: String(b.base), caminho: String(b.caminho || "") }, jwtDe(req)));
    }
    if (b.acao === "arquivo") {
      return json(await script({ acao: "arquivo", pasta: String(b.pasta), nome: String(b.nome), mime: b.mime, base64: b.base64 }, jwtDe(req)));
    }
    return json({ error: "ação desconhecida" }, 400);
  } catch (e) {
    return json({ error: generico(e) }, 500);
  }
});
