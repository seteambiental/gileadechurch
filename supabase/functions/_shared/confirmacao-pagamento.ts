import { campoDoFormularioHabilitado } from "./evento-formulario.ts";

/** Só informa pagamento quando o evento cobra e coleta essa informação. */
export function formaPagamentoNaConfirmacao(
  temCusto: boolean | null | undefined,
  camposFormulario: unknown,
  formaPagamento: string | null | undefined,
): string {
  if (temCusto !== true || !campoDoFormularioHabilitado(camposFormulario, "forma_pagamento")) return "";
  const forma = formaPagamento?.trim();
  if (!forma || forma === "null" || forma === "undefined") return "";
  const nomes: Record<string, string> = {
    pix: "PIX",
    cartao_credito: "Cartão de Crédito",
    cartao_debito: "Cartão de Débito",
  };
  return nomes[forma] || forma;
}