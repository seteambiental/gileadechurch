export interface FuncaoMembroResumo {
  function_type: string;
  ministries?: { name: string } | null;
  casas_refugio?: { name: string } | null;
  condominios?: { name: string } | null;
}

export interface MembroParaFamilia {
  id: string;
  full_name: string;
  whatsapp?: string | null;
  email?: string | null;
  cep?: string | null;
  address?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  casa_refugio_id?: string | null;
  birth_date?: string | null;
  genero?: string | null;
  estado_civil?: string | null;
  member_since?: string | null;
  ministerios_interesse?: string[] | null;
  casa_refugio?: {
    id: string;
    name: string;
    lider_id?: string | null;
    lider_esposa_id?: string | null;
  } | null;
  member_functions?: FuncaoMembroResumo[] | null;
}

const ROTULOS_FUNCOES: Record<string, string> = {
  pastor_geral: "Pastor Geral",
  pastor_auxiliar: "Pastor Auxiliar",
  sindico_condominio: "Síndico de Condomínio",
  supervisor_condominio: "Supervisor de Condomínio",
  supervisor_casa_refugio: "Supervisor de Casa Refúgio",
  lider_casa_refugio: "Líder de Casa Refúgio",
  secretario_casa_refugio: "Secretário(a) de Casa Refúgio",
  anfitriao_casa_refugio: "Anfitrião de Casa Refúgio",
  lider_ministerio: "Líder de Ministério",
  integrante_ministerio: "Integrante de Ministério",
  membro: "Membro",
};

export function dadosFamiliaDoMembro(membro: MembroParaFamilia) {
  return {
    nome_familia: membro.full_name,
    responsavel_member_id: membro.id,
    telefone: membro.whatsapp ?? "",
    whatsapp: membro.whatsapp ?? "",
    email: membro.email ?? "",
    cep: membro.cep ?? "",
    endereco: membro.address ?? "",
    numero: membro.number ?? "",
    complemento: membro.complement ?? "",
    bairro: membro.neighborhood ?? "",
    cidade: membro.city ?? "",
    estado: membro.state ?? "",
    casa_refugio_id: membro.casa_refugio_id ?? membro.casa_refugio?.id ?? "",
    lider_responsavel_id:
      membro.casa_refugio?.lider_id ?? membro.casa_refugio?.lider_esposa_id ?? "",
  };
}

function rotuloFuncao(funcao: FuncaoMembroResumo) {
  const rotulo =
    ROTULOS_FUNCOES[funcao.function_type] ?? funcao.function_type.replace(/_/g, " ");
  const local =
    funcao.ministries?.name ?? funcao.casas_refugio?.name ?? funcao.condominios?.name;
  return local ? `${rotulo} — ${local}` : rotulo;
}

export function resumoCadastroMembro(
  membro: MembroParaFamilia,
  formatarData: (data: string) => string,
) {
  const funcoes = [...new Set((membro.member_functions ?? []).map(rotuloFuncao))];
  const itens = [
    {
      rotulo: "Data de nascimento",
      valor: membro.birth_date ? formatarData(membro.birth_date) : "",
    },
    { rotulo: "Gênero", valor: membro.genero ?? "" },
    { rotulo: "Estado civil", valor: membro.estado_civil ?? "" },
    {
      rotulo: "Membro desde",
      valor: membro.member_since ? formatarData(membro.member_since) : "",
    },
    { rotulo: "Casa Refúgio", valor: membro.casa_refugio?.name ?? "" },
    { rotulo: "Funções na igreja", valor: funcoes.join("; ") },
    {
      rotulo: "Ministérios de interesse",
      valor: (membro.ministerios_interesse ?? []).join(", "),
    },
  ];

  return itens.filter((item) => item.valor.trim().length > 0);
}
