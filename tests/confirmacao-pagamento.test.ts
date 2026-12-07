import { describe, expect, test } from "bun:test";
import { formaPagamentoNaConfirmacao } from "../supabase/functions/_shared/confirmacao-pagamento";

describe("pagamento na confirmação de inscrição", () => {
  test("Batismo sem cobrança não informa pagamento, mesmo com dado antigo", () => {
    expect(formaPagamentoNaConfirmacao(false, null, "pix")).toBe("");
    expect(formaPagamentoNaConfirmacao(false, ["nome", "telefone"], null)).toBe("");
  });
  test("campo desabilitado não informa pagamento", () => {
    expect(formaPagamentoNaConfirmacao(true, ["nome", "telefone"], "pix")).toBe("");
  });
  test("forma ausente não é convertida para null ou undefined", () => {
    for (const forma of [null, undefined, "", "null", "undefined"]) {
      expect(formaPagamentoNaConfirmacao(true, null, forma)).toBe("");
    }
  });
  test("evento pago continua informando a forma escolhida", () => {
    expect(formaPagamentoNaConfirmacao(true, ["forma_pagamento"], "pix")).toBe("PIX");
    expect(formaPagamentoNaConfirmacao(true, null, "cartao_credito")).toBe("Cartão de Crédito");
  });
});