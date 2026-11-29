import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { enfileirarComDedupe } from "../_shared/whatsapp-queue.ts";
import {
  dataLocalIgreja,
  motivoParaNaoEnviar,
} from "../_shared/recorrencia-envio.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function primeiroNomeDe(nome?: string | null) {
  return (nome || "").trim().split(/\s+/)[0] || "";
}

function preencherTemplate(template: string, vars: any) {
  const nomeCompleto = (vars.nomeCompleto || "").trim();
  const valores: Record<string, string> = {
    NOME_COMPLETO: nomeCompleto,
    NOME: primeiroNomeDe(nomeCompleto) || nomeCompleto,
    NOME_EMERGENCIA: (vars.nomeEmergencia || "").trim() || "responsável",
    EVENTO: vars.evento || "o evento",
    DATA_EVENTO: vars.data || "",
    DATA: vars.data || "",
  };
  return Object.entries(valores).reduce(
    (t, [k, v]) => t.replace(new RegExp(`\\{\\s*${k}\\s*\\}`, "gi"), v),
    template,
  );
}

function formatarDataPt(data?: string | null) {
  if (!data) return "";
  try {
    return new Date(data + "T12:00:00").toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  } catch {
    return data;
  }
}

/** Normaliza telefone para comparação: apenas dígitos, últimos 8. */
function chaveTelefone(tel?: string | null) {
  const d = (tel || "").toString().replace(/\D/g, "");
  return d.length >= 8 ? d.slice(-8) : "";
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const dryRun = body?.dryRun === true;
    const agora = dryRun && body?.agora ? new Date(body.agora) : new Date();
    if (Number.isNaN(agora.getTime())) {
      return new Response(JSON.stringify({ error: "Data de simulação inválida" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const hojeStr = dataLocalIgreja(agora);

    const { data: configs, error: configsError } = await supabase
      .from("evento_emergencia_config")
      .select("*")
      .eq("ativo", true)
      .eq("enviar_recorrente", true);
    if (configsError) throw configsError;

    let totalEnfileirados = 0;
    let totalEventos = 0;
    const detalhes: any[] = [];

    for (const cfg of configs || []) {
      const tabela = cfg.evento_tipo === "impacto" ? "impacto_eventos" : "agenda_igreja";
      const campoData = cfg.evento_tipo === "impacto" ? "data_inicio" : "data_evento";
      const { data: evento, error: eventoError } = await supabase
        .from(tabela)
        .select(`id, titulo, ${campoData}, data_fim`)
        .eq("id", cfg.evento_id)
        .maybeSingle();
      if (eventoError) throw eventoError;
      if (!evento) {
        detalhes.push({ evento_id: cfg.evento_id, motivo: "evento_nao_encontrado" });
        continue;
      }

      const dataRef = (evento as any).data_fim || (evento as any)[campoData];
      if (dataRef && dataRef < hojeStr) {
        detalhes.push({
          evento_id: cfg.evento_id,
          titulo: (evento as any).titulo,
          motivo: "evento_encerrado",
        });
        continue;
      }

      const { data: ultimo, error: ultimoError } = await supabase
        .from("emergencia_envios_log")
        .select("enviado_em")
        .eq("evento_id", cfg.evento_id)
        .eq("evento_tipo", cfg.evento_tipo)
        .eq("tipo_envio", "recorrente")
        .in("status", ["enviado", "em_fila"])
        .order("enviado_em", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (ultimoError) throw ultimoError;

      const motivo = motivoParaNaoEnviar(cfg, agora, ultimo?.enviado_em);
      if (motivo) {
        detalhes.push({
          evento_id: cfg.evento_id,
          titulo: (evento as any).titulo,
          motivo,
        });
        continue;
      }

      const { data: inscricoes, error: inscricoesError } = await supabase
        .from("impacto_inscricoes")
        .select(
          "id, nome, telefone, telefone_emergencia, telefone_responsavel, nome_responsavel",
        )
        .eq("evento_id", cfg.evento_id)
        .neq("status_pagamento", "cancelado");
      if (inscricoesError) throw inscricoesError;

      const dataFmt = formatarDataPt((evento as any)[campoData]);
      const mensagemBase = (cfg.mensagem_recorrente || "").trim();
      if (!mensagemBase) {
        detalhes.push({
          evento_id: cfg.evento_id,
          titulo: (evento as any).titulo,
          motivo: "mensagem_vazia",
        });
        continue;
      }

      // Telefones dos próprios participantes nunca recebem a mensagem de emergência.
      const telefonesParticipantes = new Set<string>();
      (inscricoes || []).forEach((r: any) => {
        const k = chaveTelefone(r.telefone);
        if (k) telefonesParticipantes.add(k);
      });

      let enfileiradosEvento = 0;
      let duplicados = 0;
      let simulados = 0;
      const list = inscricoes || [];
      for (const item of list) {
        const insc = item as any;
        const tel = (insc.telefone_emergencia || insc.telefone_responsavel || "")
          .toString()
          .replace(/\D/g, "");
        if (!tel || tel.length < 10) continue;
        if (telefonesParticipantes.has(chaveTelefone(tel))) continue;

        const final = preencherTemplate(mensagemBase, {
          nomeCompleto: insc.nome,
          nomeEmergencia: insc.nome_responsavel,
          evento: (evento as any).titulo,
          data: dataFmt,
        });

        if (dryRun) {
          simulados++;
          continue;
        }

        try {
          const fila = await enfileirarComDedupe(supabase, {
            tipo: "emergencia_recorrente",
            segmento: "emergencia",
            destinatario_telefone: tel,
            destinatario_nome: insc.nome_responsavel || insc.nome,
            conteudo: final,
            midia_url: cfg.midia_recorrente_url || null,
            evento_id: cfg.evento_id,
          });

          if (!fila.enfileirado) {
            if (fila.motivo?.startsWith("Duplicata")) {
              duplicados++;
              continue;
            }
            throw new Error(fila.motivo || "Não foi possível colocar na fila");
          }

          enfileiradosEvento++;
          const { error: logError } = await supabase.from("emergencia_envios_log").insert({
            inscricao_id: insc.id,
            evento_id: cfg.evento_id,
            evento_tipo: cfg.evento_tipo,
            tipo_envio: "recorrente",
            telefone_destino: tel,
            nome_contato_emergencia: insc.nome_responsavel,
            nome_participante: insc.nome,
            mensagem_enviada: final,
            status: "em_fila",
          });
          if (logError) console.error("Erro ao registrar mensagem em fila:", logError.message);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await supabase.from("emergencia_envios_log").insert({
            inscricao_id: insc.id,
            evento_id: cfg.evento_id,
            evento_tipo: cfg.evento_tipo,
            tipo_envio: "recorrente",
            telefone_destino: tel,
            nome_contato_emergencia: insc.nome_responsavel,
            nome_participante: insc.nome,
            mensagem_enviada: final,
            status: "falhou",
            erro: msg,
          });
        }
      }

      totalEventos++;
      totalEnfileirados += enfileiradosEvento;
      detalhes.push({
        evento_id: cfg.evento_id,
        titulo: (evento as any).titulo,
        enfileirados: enfileiradosEvento,
        duplicados,
        ...(dryRun ? { destinatarios_simulados: simulados } : {}),
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        simulacao: dryRun,
        totalEventos,
        totalEnfileirados,
        detalhes,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Erro processar-emergencia-recorrente:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
