import { describe, expect, test } from "bun:test";
import { cpfValido, cnpjValido, formatarQuantidade, quantidadePorExtenso } from "../src/lib/declaracao-doacao";

describe("declaração de doação", () => {
  test("CPF válido e inválido", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
  });
  test("CNPJ da igreja é válido", () => {
    expect(cnpjValido("06.074.337/0001-20")).toBe(true);
    expect(cnpjValido("06.074.337/0001-21")).toBe(false);
  });
  test("formata kg e reais", () => {
    expect(formatarQuantidade("kg", 150.5)).toBe("150,5 kg");
    expect(formatarQuantidade("reais", 1250).replace(/\s/g, " ")).toBe("R$ 1.250,00");
  });
  test("valor por extenso", () => {
    expect(quantidadePorExtenso("reais", 1250.5)).toBe("mil duzentos e cinquenta reais e cinquenta centavos");
    expect(quantidadePorExtenso("kg", 100)).toBe("cem quilos");
    expect(quantidadePorExtenso("reais", 1)).toBe("um real");
  });
});
