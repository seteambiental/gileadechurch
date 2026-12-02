import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.object({ cnpj: z.string().regex(/^\d{14}$/) });

// Consulta em fontes públicas, com alternativas caso uma falhe.
async function consultar(cnpj: string) {
  try {
    const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
    if (r.ok) return await r.json();
  } catch (_) { /* tenta a próxima */ }
  try {
    const r = await fetch(`https://open.cnpja.com/office/${cnpj}`);
    if (r.ok) {
      const j = await r.json();
      const tel = (j.phones || [])[0];
      return {
        razao_social: j.company?.name, nome_fantasia: j.alias, email: (j.emails || [])[0]?.address,
        ddd_telefone_1: tel ? `${tel.area}${tel.number}` : null, cep: j.address?.zip,
        logradouro: j.address?.street, numero: j.address?.number, complemento: j.address?.details,
        bairro: j.address?.district, municipio: j.address?.city, uf: j.address?.state,
        qsa: (j.company?.members || []).map((m: any) => ({ nome_socio: m.person?.name })),
      };
    }
  } catch (_) { /* sem resultado */ }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const auth = req.headers.get("Authorization") || "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await sb.auth.getUser(auth.replace("Bearer ", ""));
  if (!user) return json({ error: "Não autorizado" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const dados = await consultar(parsed.data.cnpj);
  if (!dados) return json({ error: "CNPJ não encontrado" }, 404);
  return json(dados);
});
