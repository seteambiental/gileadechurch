import { describe, expect, test } from "bun:test";
import { ordenarLancamentos } from "../src/lib/missoes-relatorio";

const lancamentos = [
  { id: "1", nome_manual: "Bruno", origem: "membro", data_lancamento: "2026-12-03" },
  { id: "2", nome_manual: "Álvaro", origem: "manual", data_lancamento: "2026-12-02" },
  { id: "3", nome_manual: "Ana", origem: "condominio", data_lancamento: "2026-12-01" },
];

describe("ordenação por nome no relatório de Missões", () => {
  test("ordena todos os nomes de A a Z, sem separar por origem", () => {
    expect(ordenarLancamentos(lancamentos, "asc").map((item) => item.nome_manual))
      .toEqual(["Álvaro", "Ana", "Bruno"]);
  });

  test("inverte a ordem alfabética de Z a A", () => {
    expect(ordenarLancamentos(lancamentos, "desc").map((item) => item.nome_manual))
      .toEqual(["Bruno", "Ana", "Álvaro"]);
  });

  test("não altera a lista original ao ordenar", () => {
    ordenarLancamentos(lancamentos, "desc");
    expect(lancamentos.map((item) => item.id)).toEqual(["1", "2", "3"]);
  });
});
