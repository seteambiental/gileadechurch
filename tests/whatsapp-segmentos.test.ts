import { describe, expect, test } from "bun:test";
import { funcoesDoSegmento } from "../supabase/functions/_shared/whatsapp-segmentos";

describe("grupos de WhatsApp dos cadastros", () => {
  test("o grupo de anfitriões busca a função usada pelos dois anfitriões da casa", () => {
    expect(funcoesDoSegmento("anfitrioes_casa_refugio")).toEqual(["anfitriao_casa_refugio"]);
  });

  test("os grupos anteriores continuam com suas funções", () => {
    expect(funcoesDoSegmento("lideres_casa_refugio")).toEqual([
      "lider_casa_refugio",
      "secretario_casa_refugio",
    ]);
    expect(funcoesDoSegmento("sindicos_condominio")).toEqual(["sindico_condominio"]);
  });
});
