import { format, isValid, parse } from "date-fns";
import { needsResponsible } from "@/lib/age-utils";
import { unformatCep, unformatPhone } from "@/lib/masks";
import { formatNameField, toTitleCase } from "@/lib/text-utils";

export interface FamiliaFormParaCadastro {
  nome_familia: string;
  endereco?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  estado?: string;
  cep?: string;
  telefone?: string;
  whatsapp?: string;
  email?: string;
  casa_refugio_id?: string;
  lider_responsavel_id?: string;
  tipo_ajuda?: string;
  frequencia_ajuda?: string;
  observacoes?: string;
  ativo?: boolean;
}

export interface IntegranteFamiliaParaCadastro {
  id: string;
  nome: string;
  parentesco: string;
  member_id?: string | null;
  data_nascimento?: string;
  genero?: string;
}

export interface PessoaCadastroFamilia {
  key: string;
  full_name: string;
  parentesco: string;
  responsavel: boolean;
  birth_date: string;
  genero: string;
  estado_civil: string;
  cpf: string;
  whatsapp: string;
  email: string;
  cep: string;
  address: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  photoFile: File | null;
  photoPreview: string | null;
}

export interface ErrosPessoaCadastro {
  key: string;
  nome: string;
  erros: string[];
}

function enderecoDaFamilia(familia: FamiliaFormParaCadastro) {
  return {
    cep: familia.cep || "",
    address: familia.endereco || "",
    number: familia.numero || "",
    complement: familia.complemento || "",
    neighborhood: familia.bairro || "",
    city: familia.cidade || "",
    state: familia.estado || "",
  };
}

function normalizarGenero(genero?: string) {
  const valor = (genero || "").trim().toLowerCase();
  if (valor === "masculino" || valor === "feminino") return valor;
  return "";
}

export function criarPessoasCadastro(
  familia: FamiliaFormParaCadastro,
  integrantes: IntegranteFamiliaParaCadastro[],
): PessoaCadastroFamilia[] {
  const endereco = enderecoDaFamilia(familia);
  const responsavel: PessoaCadastroFamilia = {
    key: "responsavel",
    full_name: familia.nome_familia || "",
    parentesco: "Responsável",
    responsavel: true,
    birth_date: "",
    genero: "",
    estado_civil: "",
    cpf: "",
    whatsapp: familia.whatsapp || familia.telefone || "",
    email: familia.email || "",
    ...endereco,
    photoFile: null,
    photoPreview: null,
  };

  const externos = integrantes
    .filter((integrante) => !integrante.member_id)
    .map((integrante): PessoaCadastroFamilia => ({
      key: integrante.id,
      full_name: integrante.nome,
      parentesco: integrante.parentesco,
      responsavel: false,
      birth_date: integrante.data_nascimento || "",
      genero: normalizarGenero(integrante.genero),
      estado_civil: "",
      cpf: "",
      whatsapp: "",
      email: "",
      ...endereco,
      photoFile: null,
      photoPreview: null,
    }));

  return [responsavel, ...externos];
}

function dataISOValida(valor: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const data = parse(valor, "yyyy-MM-dd", new Date());
  return isValid(data) && format(data, "yyyy-MM-dd") === valor;
}

export function errosPessoaCadastro(pessoa: PessoaCadastroFamilia): string[] {
  const erros: string[] = [];
  const nome = pessoa.full_name.trim() || "Pessoa";

  if (pessoa.full_name.trim().length < 3) erros.push("Informe o nome completo.");
  if (!dataISOValida(pessoa.birth_date) || pessoa.birth_date > format(new Date(), "yyyy-MM-dd")) {
    erros.push("Informe uma data de nascimento válida.");
  }
  if (!normalizarGenero(pessoa.genero)) erros.push("Selecione o gênero.");
  if (pessoa.cpf.replace(/\D/g, "").length !== 11) erros.push("Informe um CPF válido.");
  if (!pessoa.photoFile) erros.push("Tire uma foto ou selecione uma imagem.");
  if (pessoa.cep.replace(/\D/g, "").length !== 8) erros.push("Informe um CEP válido.");
  if (pessoa.address.trim().length < 3) erros.push("Informe o endereço.");
  if (!pessoa.number.trim()) erros.push("Informe o número do endereço.");
  if (pessoa.neighborhood.trim().length < 2) erros.push("Informe o bairro.");
  if (pessoa.city.trim().length < 2) erros.push("Informe a cidade.");
  if (pessoa.state.trim().length !== 2) erros.push("Informe o estado com duas letras.");

  const dataValida = dataISOValida(pessoa.birth_date);
  const adulto = dataValida && !needsResponsible(pessoa.birth_date);
  if (pessoa.responsavel && dataValida && !adulto) {
    erros.push(`${nome}: o responsável pela família precisa ter 12 anos ou mais.`);
  }
  if (adulto) {
    if (pessoa.whatsapp.replace(/\D/g, "").length < 10) {
      erros.push("Informe o WhatsApp.");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pessoa.email.trim())) {
      erros.push("Informe um e-mail válido.");
    }
    if (!pessoa.estado_civil) erros.push("Selecione o estado civil.");
  }

  return erros;
}

export function validarPessoasCadastro(
  pessoas: PessoaCadastroFamilia[],
): ErrosPessoaCadastro[] {
  const resultado = pessoas.map((pessoa) => ({
    key: pessoa.key,
    nome: pessoa.full_name.trim() || "Pessoa",
    erros: errosPessoaCadastro(pessoa),
  }));

  const cpfs = new Map<string, string>();
  const emails = new Map<string, string>();
  pessoas.forEach((pessoa) => {
    const destino = resultado.find((item) => item.key === pessoa.key)!;
    const cpf = pessoa.cpf.replace(/\D/g, "");
    if (cpf.length === 11) {
      if (cpfs.has(cpf)) {
        destino.erros.push(`O CPF já foi informado para ${cpfs.get(cpf)}.`);
      } else {
        cpfs.set(cpf, destino.nome);
      }
    }

    const email = pessoa.email.trim().toLowerCase();
    if (email) {
      if (emails.has(email)) {
        destino.erros.push(`O e-mail já foi informado para ${emails.get(email)}.`);
      } else {
        emails.set(email, destino.nome);
      }
    }
  });

  return resultado.filter((item) => item.erros.length > 0);
}

function generoParaFamilia(genero: string) {
  const normalizado = normalizarGenero(genero);
  return normalizado ? normalizado[0].toUpperCase() + normalizado.slice(1) : null;
}

export function montarPayloadCadastroFamilia(
  familia: FamiliaFormParaCadastro,
  integrantes: IntegranteFamiliaParaCadastro[],
  pessoas: PessoaCadastroFamilia[],
  fotos: Record<string, string>,
) {
  const responsavel = pessoas.find((pessoa) => pessoa.responsavel);
  if (!responsavel) throw new Error("Responsável não encontrado.");

  return {
    familia: {
      ...familia,
      nome_familia: formatNameField(responsavel.full_name),
      cep: responsavel.cep,
      endereco: responsavel.address ? toTitleCase(responsavel.address) : "",
      numero: responsavel.number,
      complemento: responsavel.complement,
      bairro: responsavel.neighborhood ? toTitleCase(responsavel.neighborhood) : "",
      cidade: responsavel.city ? toTitleCase(responsavel.city) : "",
      estado: responsavel.state.toUpperCase(),
      whatsapp: responsavel.whatsapp,
      email: responsavel.email.trim().toLowerCase(),
      casa_refugio_id: familia.casa_refugio_id || null,
      lider_responsavel_id: familia.lider_responsavel_id || null,
    },
    integrantes: integrantes.map((integrante) => {
      const pessoa = pessoas.find((item) => item.key === integrante.id);
      return {
        key: integrante.id,
        member_id: integrante.member_id || null,
        nome: formatNameField(pessoa?.full_name || integrante.nome),
        parentesco: integrante.parentesco || null,
        data_nascimento: pessoa?.birth_date || integrante.data_nascimento || null,
        genero: pessoa ? generoParaFamilia(pessoa.genero) : integrante.genero || null,
      };
    }),
    novos_membros: pessoas.map((pessoa) => ({
      key: pessoa.key,
      responsavel: pessoa.responsavel,
      full_name: formatNameField(pessoa.full_name),
      birth_date: pessoa.birth_date,
      genero: normalizarGenero(pessoa.genero),
      estado_civil: needsResponsible(pessoa.birth_date) ? "solteiro" : pessoa.estado_civil,
      cpf: pessoa.cpf.replace(/\D/g, ""),
      whatsapp: pessoa.whatsapp ? unformatPhone(pessoa.whatsapp) : null,
      email: pessoa.email.trim().toLowerCase() || null,
      cep: unformatCep(pessoa.cep),
      address: toTitleCase(pessoa.address),
      number: pessoa.number,
      complement: pessoa.complement || null,
      neighborhood: toTitleCase(pessoa.neighborhood),
      city: toTitleCase(pessoa.city),
      state: pessoa.state.toUpperCase(),
      photo_url: fotos[pessoa.key],
    })),
  };
}
