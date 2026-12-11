import { describe, expect, test } from "bun:test";
import { dedupeHash } from "../supabase/functions/_shared/whatsapp-queue";

describe("fila das mensagens programadas", () => {
  const item = {
    tipo: "emergencia_recorrente",
    destinatario_telefone: "41999999999",
    evento_id: "evento-1",
    conteudo: "Mensagem de teste",
  };

  test("duas programações diferentes do mesmo evento não são tratadas como duplicata", () => {
    expect(dedupeHash({ ...item, config_id: "config-a" }))
      .not.toBe(dedupeHash({ ...item, config_id: "config-b" }));
  });

  test("a mesma programação mantém a proteção contra duplicatas", () => {
    expect(dedupeHash({ ...item, config_id: "config-a" }))
      .toBe(dedupeHash({ ...item, config_id: "config-a" }));
  });
});
