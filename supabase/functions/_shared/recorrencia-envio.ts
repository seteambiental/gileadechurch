export type ConfiguracaoRecorrencia = {
  modo_envio?: string | null;
  data_envio_unico?: string | null;
  data_inicio_recorrencia?: string | null;
  data_fim_recorrencia?: string | null;
  recorrencia_tipo?: string | null;
  recorrencia_dias_semana?: number[] | null;
  recorrencia_meses?: number[] | null;
  recorrencia_semana_ordinal?: string | null;
  recorrencia_dia_semana?: number | null;
  recorrencia_hora?: string | null;
  frequencia_dias?: number | null;
};

const TRES_HORAS_MS = 3 * 60 * 60 * 1000;

/** Somente o tipo Contato de Emergência usa o telefone do responsável. */
export function destinatarioTipoParaMensagem(
  tipoMensagem?: string | null,
): "principal" | "emergencia" {
  return (tipoMensagem || "contato_emergencia") === "contato_emergencia"
    ? "emergencia"
    : "principal";
}

/** Cada origem de evento tem sua própria lista de inscritos. */
export function tabelaInscricoesParaEvento(
  eventoTipo?: string | null,
): "impacto_inscricoes" | "inscricoes_eventos" {
  return eventoTipo === "impacto" ? "impacto_inscricoes" : "inscricoes_eventos";
}

/** A data final é inclusiva: no dia seguinte o envio recorrente para. */
export function recorrenciaExpirou(hoje: string, dataFim?: string | null): boolean {
  return Boolean(dataFim && hoje > dataFim);
}

export function dataLocalIgreja(agora: Date): string {
  return new Date(agora.getTime() - TRES_HORAS_MS).toISOString().slice(0, 10);
}

function minutosDoHorario(horario?: string | null): number {
  const [hora, minuto] = (horario || "08:00").slice(0, 5).split(":").map(Number);
  return (hora || 0) * 60 + (minuto || 0);
}

function mesmaDataLocal(anterior: string, agora: Date): boolean {
  const data = new Date(anterior);
  return !Number.isNaN(data.getTime()) && dataLocalIgreja(data) === dataLocalIgreja(agora);
}

function diasEntreDatas(anterior: string, agora: Date): number {
  const data = new Date(anterior);
  if (Number.isNaN(data.getTime())) return Number.POSITIVE_INFINITY;
  return Math.floor((agora.getTime() - data.getTime()) / 86_400_000);
}

function atendeOrdinalMes(
  ordinal: string | null | undefined,
  diaDoMes: number,
  ultimoDiaDoMes: number,
): boolean {
  if (ordinal === "primeiro") return diaDoMes <= 7;
  if (ordinal === "segundo") return diaDoMes >= 8 && diaDoMes <= 14;
  if (ordinal === "terceiro") return diaDoMes >= 15 && diaDoMes <= 21;
  if (ordinal === "quarto") return diaDoMes >= 22 && diaDoMes <= 28;
  if (ordinal === "ultimo") return diaDoMes > ultimoDiaDoMes - 7;
  return false;
}

/**
 * Retorna null quando o envio está liberado ou o motivo pelo qual deve ser pulado.
 * Todos os dias e horários são avaliados no horário da igreja (UTC-3).
 */
export function motivoParaNaoEnviar(
  cfg: ConfiguracaoRecorrencia,
  agora: Date,
  ultimoEnvio?: string | null,
): string | null {
  if (Number.isNaN(agora.getTime())) return "data_atual_invalida";

  const local = new Date(agora.getTime() - TRES_HORAS_MS);
  const hoje = local.toISOString().slice(0, 10);
  if (recorrenciaExpirou(hoje, cfg.data_fim_recorrencia)) return "data_final_encerrada";
  if (cfg.data_inicio_recorrencia && hoje < cfg.data_inicio_recorrencia) {
    return "ainda_nao_iniciou";
  }

  if (cfg.modo_envio === "unico") {
    if (!cfg.data_envio_unico) return "data_unica_nao_definida";
    if (ultimoEnvio) return "envio_unico_ja_realizado";
    const agendado = new Date(cfg.data_envio_unico);
    if (Number.isNaN(agendado.getTime())) return "data_unica_invalida";
    return agora.getTime() >= agendado.getTime() ? null : "aguardando_horario";
  }

  if (ultimoEnvio && mesmaDataLocal(ultimoEnvio, agora)) return "ja_processado_hoje";

  const minutosAtuais = local.getUTCHours() * 60 + local.getUTCMinutes();
  if (minutosAtuais < minutosDoHorario(cfg.recorrencia_hora)) return "aguardando_horario";

  const diaSemana = local.getUTCDay();
  const diasSemana = cfg.recorrencia_dias_semana || [];
  const tipo = cfg.recorrencia_tipo || "semana";

  if (tipo === "dia") {
    return diasSemana.length === 0 || diasSemana.includes(diaSemana)
      ? null
      : "dia_da_semana_nao_selecionado";
  }

  if (tipo === "semana") {
    if (diasSemana.length > 0) {
      return diasSemana.includes(diaSemana) ? null : "dia_da_semana_nao_selecionado";
    }
    if (ultimoEnvio && diasEntreDatas(ultimoEnvio, agora) < (cfg.frequencia_dias || 7)) {
      return "intervalo_ainda_nao_completado";
    }
    return null;
  }

  if (tipo === "mes") {
    const meses = cfg.recorrencia_meses || [];
    const mes = local.getUTCMonth() + 1;
    if (meses.length > 0 && !meses.includes(mes)) return "mes_nao_selecionado";
    if (cfg.recorrencia_dia_semana !== diaSemana) return "dia_da_semana_nao_selecionado";
    const diaDoMes = local.getUTCDate();
    const ultimoDia = new Date(Date.UTC(local.getUTCFullYear(), mes, 0)).getUTCDate();
    return atendeOrdinalMes(cfg.recorrencia_semana_ordinal, diaDoMes, ultimoDia)
      ? null
      : "semana_do_mes_nao_selecionada";
  }

  return "tipo_recorrencia_invalido";
}
