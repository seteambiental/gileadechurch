import { describe, expect, test } from "bun:test";
import { podeProgramarTodosDoEvento } from "../src/lib/programacao-destinatarios";

const escopo = {
  destino: "todos", eventoId: "batismo", eventoTipo: "agenda",
  origemId: "batismo", origemTipo: "agenda", tipos: [], statusEspirituais: [],
};

describe("destinatários permitidos na programação", () => {
  test("permite todos os participantes do próprio evento sem filtros", () => {
    expect(podeProgramarTodosDoEvento(escopo)).toBe(true);
  });
  test("não permite ignorar uma pessoa ou seleção de participantes", () => {
    expect(podeProgramarTodosDoEvento({ ...escopo, destino: "um" })).toBe(false);
    expect(podeProgramarTodosDoEvento({ ...escopo, destino: "selecionados" })).toBe(false);
  });
  test("não permite ignorar filtros de tipo ou de situação espiritual", () => {
    expect(podeProgramarTodosDoEvento({ ...escopo, tipos: ["equipe"] })).toBe(false);
    expect(podeProgramarTodosDoEvento({ ...escopo, statusEspirituais: ["membro"] })).toBe(false);
  });
  test("não permite usar inscritos de outra origem", () => {
    expect(podeProgramarTodosDoEvento({ ...escopo, origemId: "outro" })).toBe(false);
    expect(podeProgramarTodosDoEvento({ ...escopo, origemTipo: "impacto" })).toBe(false);
  });
});