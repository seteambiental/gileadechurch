import { describe, it, expect } from "vitest";
import { eventoAindaVisivel, filtrarEventosPortalMinisterio } from "@/lib/eventos-visiveis";

describe("eventoAindaVisivel", () => {
  it("evento futuro aparece", () => {
    expect(eventoAindaVisivel({ data_inicio: "2026-12-13", data_fim: "2026-12-13" }, "2026-11-16")).toBe(true);
  });
  it("evento que terminou há 7 dias ainda aparece", () => {
    expect(eventoAindaVisivel({ data_inicio: "2026-11-08", data_fim: "2026-11-09" }, "2026-11-16")).toBe(true);
  });
  it("evento que terminou há 8 dias ou mais some", () => {
    expect(eventoAindaVisivel({ data_inicio: "2026-11-06", data_fim: "2026-11-08" }, "2026-11-16")).toBe(false);
    expect(eventoAindaVisivel({ data_evento: "2026-11-06", data_fim: "2026-11-07" }, "2026-11-16")).toBe(false);
  });
  it("conta pela data de término, não pela de início", () => {
    expect(eventoAindaVisivel({ data_inicio: "2026-11-01", data_fim: "2026-11-10" }, "2026-11-16")).toBe(true);
  });
});

describe("acesso aos eventos no Portal Ministério", () => {
  const eventos = [
    { id: "liberado", data_evento: "2026-12-13", data_fim: "2026-12-13" },
    { id: "nao-liberado", data_evento: "2026-12-20", data_fim: "2026-12-20" },
  ];

  it("admin vê todos os eventos atuais, mesmo sem liberação individual", () => {
    const visiveis = filtrarEventosPortalMinisterio(eventos, {
      verTodosEventos: true,
      eventoIdsComAcesso: [],
      hojeStr: "2026-12-04",
    });
    expect(visiveis.map((evento) => evento.id)).toEqual(["liberado", "nao-liberado"]);
  });

  it("demais perfis continuam vendo apenas os eventos liberados", () => {
    const visiveis = filtrarEventosPortalMinisterio(eventos, {
      verTodosEventos: false,
      eventoIdsComAcesso: ["liberado"],
      hojeStr: "2026-12-04",
    });
    expect(visiveis.map((evento) => evento.id)).toEqual(["liberado"]);
  });

  it("acesso total do admin não ressuscita eventos encerrados há mais de 7 dias", () => {
    const visiveis = filtrarEventosPortalMinisterio([
      { id: "antigo", data_evento: "2026-11-20", data_fim: "2026-11-22" },
    ], {
      verTodosEventos: true,
      eventoIdsComAcesso: [],
      hojeStr: "2026-12-04",
    });
    expect(visiveis).toEqual([]);
  });
});
