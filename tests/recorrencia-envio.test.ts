import { describe, expect, test } from "bun:test";
import {
  dataLocalIgreja,
  motivoParaNaoEnviar,
  recorrenciaExpirou,
} from "../supabase/functions/_shared/recorrencia-envio";

describe("encerramento das mensagens recorrentes", () => {
  test("continua enviando no último dia informado", () => {
    expect(recorrenciaExpirou("2026-12-20", "2026-12-20")).toBe(false);
  });

  test("para no dia seguinte à data final", () => {
    expect(recorrenciaExpirou("2026-12-21", "2026-12-20")).toBe(true);
  });

  test("mantém as configurações antigas sem data final", () => {
    expect(recorrenciaExpirou("2026-12-21", null)).toBe(false);
  });
});

describe("dia e horário das mensagens recorrentes", () => {
  const domingo10h = new Date("2026-11-29T13:00:00.000Z");
  const configuracao = {
    modo_envio: "recorrente",
    recorrencia_tipo: "semana",
    recorrencia_dias_semana: [0],
    recorrencia_hora: "10:00",
    data_fim_recorrencia: "2026-12-06",
  };

  test("libera domingo às 10h no horário da igreja", () => {
    expect(dataLocalIgreja(domingo10h)).toBe("2026-11-29");
    expect(motivoParaNaoEnviar(configuracao, domingo10h)).toBeNull();
  });

  test("não envia antes das 10h nem em outro dia da semana", () => {
    expect(motivoParaNaoEnviar(configuracao, new Date("2026-11-29T12:59:00.000Z")))
      .toBe("aguardando_horario");
    expect(motivoParaNaoEnviar(configuracao, new Date("2026-11-30T13:00:00.000Z")))
      .toBe("dia_da_semana_nao_selecionado");
  });

  test("não repete no mesmo dia e respeita a data final", () => {
    expect(motivoParaNaoEnviar(configuracao, domingo10h, "2026-11-29T13:05:00.000Z"))
      .toBe("ja_processado_hoje");
    expect(motivoParaNaoEnviar(configuracao, new Date("2026-12-07T13:00:00.000Z")))
      .toBe("data_final_encerrada");
  });

  test("executa envio único somente depois da data e uma única vez", () => {
    const unico = {
      modo_envio: "unico",
      data_envio_unico: "2026-11-29T13:00:00.000Z",
    };
    expect(motivoParaNaoEnviar(unico, new Date("2026-11-29T12:59:00.000Z")))
      .toBe("aguardando_horario");
    expect(motivoParaNaoEnviar(unico, domingo10h)).toBeNull();
    expect(motivoParaNaoEnviar(unico, domingo10h, "2026-11-29T13:01:00.000Z"))
      .toBe("envio_unico_ja_realizado");
  });
});
