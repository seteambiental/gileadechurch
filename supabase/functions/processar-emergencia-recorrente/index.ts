import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { enfileirarComDedupe } from "../_shared/whatsapp-queue.ts";
import {
  dataLocalIgreja,
  destinatarioTipoParaMensagem,
  motivoParaNaoEnviar,
  tabelaInscricoesParaEvento,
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

async function buscarUltimoEnvio(supabase: any, cfg: any, tipoMensagem: string) {
  const { data, error } = await supabase
    .from("emergencia_envios_log")
    .select("enviado_em")
    .eq("config_id", cfg.id)
    .in("status", ["enviado", "em_fila"])
    .order("enviado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (data) return data;

  // Antes do vínculo por configuração, só existiam mensagens de emergência.
  // O histórico antigo continua válido somente para esse tipo.
  if (tipoMensagem !== "contato_emergencia") return null;
  const { data: legado, error: legadoError } = await supabase
    .from("emergencia_envios_log")
    .select("enviado_em")
    .eq("evento_id", cfg.evento_id)
    .eq("evento_tipo", cfg.evento_tipo)
    .eq("tipo_envio", "recorrente")
    .is("config_id", null)
    .is("config_original_id", null)
    .in("status", ["enviado", "em_fila"])
    .order("enviado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (legadoError) throw legadoError;
  return legado;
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

    const configIdSimulacao = dryRun && typeof body?.configId === "string"
      ? body.configId
      : null;
    let configsQuery = supabase
      .from("evento_emergencia_config")
      .select("*");
    configsQuery = configIdSimulacao
      ? configsQuery.eq("id", configIdSimulacao)
      : configsQuery.eq("ativo", true).eq("enviar_recorrente", true);
    const { data: configs, error: configsError } = await configsQuery;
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

      const tipoMensagem = cfg.tipo_mensagem || "contato_emergencia";
      const destinatarioTipo = destinatarioTipoParaMensagem(tipoMensagem);
      const ultimo = await buscarUltimoEnvio(supabase, cfg, tipoMensagem);
      const motivo = motivoParaNaoEnviar(cfg, agora, ultimo?.enviado_em);
      if (motivo) {
        detalhes.push({
          evento_id: cfg.evento_id,
          titulo: (evento as any).titulo,
          tipo_mensagem: tipoMensagem,
          motivo,
        });
        continue;
      }

      const tabelaInscricoes = tabelaInscricoesParaEvento(cfg.evento_tipo);
      const camposInscricoes = tabelaInscricoes === "impacto_inscricoes"
        ? "id, nome, telefone, telefone_emergencia, telefone_responsavel, nome_responsavel"
        : "id, nome:nome_participante, telefone:telefone_contato, telefone_emergencia, telefone_responsavel, nome_responsavel";
      const { data: inscricoes, error: inscricoesError } = await supabase
        .from(tabelaInscricoes)
        .select(camposInscricoes)
        .eq("evento_id", cfg.evento_id)
        .or("status_pagamento.is.null,status_pagamento.neq.cancelado");
      if (inscricoesError) throw inscricoesError;

      const dataFmt = formatarDataPt((evento as any)[campoData]);
      const mensagemBase = (cfg.mensagem_recorrente || "").trim();
      if (!mensagemBase) {
        detalhes.push({
          evento_id: cfg.evento_id,
          titulo: (evento as any).titulo,
          tipo_mensagem: tipoMensagem,
          motivo: "mensagem_vazia",
        });
        continue;
      }

      // Telefones dos próprios participantes nunca recebem mensagem de emergência.
      const telefonesParticipantes = new Set<string>();
      if (destinatarioTipo === "emergencia") {
        (inscricoes || []).forEach((r: any) => {
          const k = chaveTelefone(r.telefone);
          if (k) telefonesParticipantes.add(k);
        });
      }

      let enfileiradosEvento = 0;
      let duplicados = 0;
      let simulados = 0;
      let semTelefone = 0;
      const list = inscricoes || [];
      for (const item of list) {
        const insc = item as any;
        const telRaw = destinatarioTipo === "principal"
          ? insc.telefone
          : insc.telefone_emergencia || insc.telefone_responsavel;
        const tel = (telRaw || "").toString().replace(/\D/g, "");
        if (!tel || tel.length < 10) {
          semTelefone++;
          continue;
        }
        if (
          destinatarioTipo === "emergencia" &&
          telefonesParticipantes.has(chaveTelefone(tel))
        ) {
          semTelefone++;
          continue;
        }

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
            segmento: destinatarioTipo,
            destinatario_telefone: tel,
            destinatario_nome: destinatarioTipo === "principal"
              ? insc.nome
              : insc.nome_responsavel || insc.nome,
            conteudo: final,
            midia_url: cfg.midia_recorrente_url || null,
            evento_id: cfg.evento_id,
            config_id: cfg.id,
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
            config_id: cfg.id,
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
            config_id: cfg.id,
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
        tipo_mensagem: tipoMensagem,
        destinatario_tipo: destinatarioTipo,
        inscritos_encontrados: list.length,
        sem_telefone: semTelefone,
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
