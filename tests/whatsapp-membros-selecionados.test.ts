import { describe, expect, test } from "bun:test";
import { destinatariosSelecionados } from "../src/lib/whatsapp-membros-selecionados";

const ana = { id: "ana", full_name: "Ana", whatsapp: "41999999999" };
const bia = { id: "bia", full_name: "Bia", whatsapp: "41888888888" };

describe("destinatários marcados no cadastro de membros", () => {
  test("permite apenas um membro ou vários, sem incluir os demais", () => {
    expect(destinatariosSelecionados([ana])).toEqual([ana]);
    expect(destinatariosSelecionados([bia, ana])).toEqual([bia, ana]);
  });
  test("seleção vazia nunca se transforma em envio para todos", () => {
    expect(destinatariosSelecionados([])).toEqual([]);
  });
  test("não repete membros nem envia para quem não tem telefone", () => {
    expect(destinatariosSelecionados([ana, ana, { ...bia, whatsapp: null }])).toEqual([ana]);
  });
});