export type OrdemNome = "asc" | "desc";

const getNomeLanc = (lancamento: any) =>
  (lancamento.member?.full_name || lancamento.condominio?.name || lancamento.nome_manual || "")
    .trim();

export function ordenarLancamentos(lista: any[], ordem: OrdemNome = "asc") {
  const direcao = ordem === "asc" ? 1 : -1;

  return [...lista].sort((a, b) => {
    const porNome = getNomeLanc(a).localeCompare(getNomeLanc(b), "pt-BR", { sensitivity: "base" });
    if (porNome !== 0) return porNome * direcao;

    return (b.data_lancamento || "").localeCompare(a.data_lancamento || "");
  });
}
