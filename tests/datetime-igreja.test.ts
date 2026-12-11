import { describe, expect, test } from "bun:test";
import {
  dateTimeLocalIgrejaParaIso,
  isoParaDateTimeLocalIgreja,
  resumoDataHoraIgreja,
} from "../src/lib/datetime-igreja";

describe("data e hora das mensagens programadas", () => {
  test("as 14h35 de Brasília são gravadas como 17h35 UTC", () => {
    expect(dateTimeLocalIgrejaParaIso("2026-12-11T14:35"))
      .toBe("2026-12-11T17:35:00.000Z");
  });

  test("ao editar, 17h35 UTC volta a aparecer como 14h35", () => {
    expect(isoParaDateTimeLocalIgreja("2026-12-11T17:35:00.000Z"))
      .toBe("2026-12-11T14:35");
  });

  test("um horário incompleto não é aceito", () => {
    expect(dateTimeLocalIgrejaParaIso("11/12/2026 14:35")).toBeNull();
  });

  test("o resumo exibe 14h35 de Brasília mesmo em aparelho configurado em UTC", () => {
    expect(resumoDataHoraIgreja("2026-12-11T17:35:00.000Z"))
      .toBe("11/12/2026 às 14:35");
    expect(resumoDataHoraIgreja("inválido")).toBeNull();
  });
});
