const FUSO_IGREJA = "America/Sao_Paulo";

export function resumoDataHoraIgreja(valor?: string | null): string | null {
  const local = isoParaDateTimeLocalIgreja(valor);
  if (!local) return null;
  const [data, hora] = local.split("T");
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano} às ${hora}`;
}

/** Converte o instante salvo para o campo de data/hora no horário da igreja. */
export function isoParaDateTimeLocalIgreja(valor?: string | null): string | null {
  if (!valor) return null;
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return null;
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_IGREJA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(data);
  const parte = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((item) => item.type === tipo)?.value || "";
  return `${parte("year")}-${parte("month")}-${parte("day")}T${parte("hour")}:${parte("minute")}`;
}

/** Interpreta o campo digitado como horário de Brasília (UTC-3). */
export function dateTimeLocalIgrejaParaIso(valor?: string | null): string | null {
  if (!valor || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  const data = new Date(`${valor}:00-03:00`);
  return Number.isNaN(data.getTime()) ? null : data.toISOString();
}
