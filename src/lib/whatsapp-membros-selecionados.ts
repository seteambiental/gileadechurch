export interface MembroDestinatario {
  id: string;
  full_name: string;
  whatsapp: string | null;
}

export function destinatariosSelecionados(membros: MembroDestinatario[]) {
  return membros.filter((membro, index) =>
    !!membro.whatsapp?.trim() && membros.findIndex(item => item.id === membro.id) === index
  );
}