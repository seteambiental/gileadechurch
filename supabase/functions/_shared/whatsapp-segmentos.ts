const FUNCOES_POR_SEGMENTO: Record<string, string[]> = {
  lideres_ministerio: ["lider_ministerio"],
  lideres_casa_refugio: ["lider_casa_refugio", "secretario_casa_refugio"],
  supervisores_casa_refugio: ["supervisor_casa_refugio"],
  anfitrioes_casa_refugio: ["anfitriao_casa_refugio"],
  sindicos_condominio: ["sindico_condominio"],
};

export function funcoesDoSegmento(segmento: string): string[] {
  return FUNCOES_POR_SEGMENTO[segmento] || [];
}
