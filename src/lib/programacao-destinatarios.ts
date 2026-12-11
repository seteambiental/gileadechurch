type EscopoProgramacao = {
  destino: string;
  eventoId: string;
  eventoTipo: string;
  origemId: string;
  origemTipo: string;
  tipos: readonly string[];
  statusEspirituais: readonly string[];
};

/** Programações atuais abrangem todos os inscritos não cancelados do próprio evento. */
export function podeProgramarTodosDoEvento(escopo: EscopoProgramacao): boolean {
  return escopo.destino === "todos" &&
    escopo.eventoId === escopo.origemId &&
    escopo.eventoTipo === escopo.origemTipo &&
    escopo.tipos.length === 0 &&
    escopo.statusEspirituais.length === 0;
}