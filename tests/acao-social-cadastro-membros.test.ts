import { describe, expect, test } from "bun:test";
import {
  criarPessoasCadastro,
  montarPayloadCadastroFamilia,
  validarPessoasCadastro,
  type PessoaCadastroFamilia,
} from "../src/lib/acao-social-cadastro-membros";

const familia = {
  nome_familia: "Maria Externa",
  whatsapp: "(41) 99999-0000",
  telefone: "(41) 3333-0000",
  email: "maria@exemplo.com",
  cep: "80000-000",
  endereco: "Rua das Flores",
  numero: "123",
  complemento: "Casa",
  bairro: "Centro",
  cidade: "Curitiba",
  estado: "PR",
  casa_refugio_id: "casa-1",
  lider_responsavel_id: "lider-1",
  ativo: true,
};

const integrantes = [
  {
    id: "filha-externa",
    nome: "Ana Externa",
    parentesco: "Filha",
    data_nascimento: "2020-05-10",
    genero: "Feminino",
  },
  {
    id: "integrante-existente",
    nome: "Membro Existente",
    parentesco: "Irmão",
    member_id: "member-1",
  },
];

function pessoaCompleta(pessoa: PessoaCadastroFamilia): PessoaCadastroFamilia {
  return {
    ...pessoa,
    birth_date: pessoa.responsavel ? "1980-01-10" : pessoa.birth_date,
    genero: pessoa.genero || "feminino",
    estado_civil: pessoa.responsavel ? "casado" : pessoa.estado_civil,
    cpf: pessoa.responsavel ? "111.444.777-35" : "935.411.347-80",
    whatsapp: pessoa.responsavel ? "(41) 99999-0000" : pessoa.whatsapp,
    email: pessoa.responsavel ? "maria@exemplo.com" : pessoa.email,
    photoFile: new File(["foto"], "foto.jpg", { type: "image/jpeg" }),
    photoPreview: "data:image/jpeg;base64,Zm90bw==",
  };
}

describe("cadastro da família no cadastro geral", () => {
  test("inclui o responsável e somente os integrantes externos", () => {
    const pessoas = criarPessoasCadastro(familia, integrantes);
    expect(pessoas.map((pessoa) => pessoa.key)).toEqual(["responsavel", "filha-externa"]);
    expect(pessoas[1]).toMatchObject({
      full_name: "Ana Externa",
      birth_date: "2020-05-10",
      genero: "feminino",
      address: "Rua das Flores",
      city: "Curitiba",
    });
  });

  test("exige foto e dados completos do responsável", () => {
    const pessoas = criarPessoasCadastro(familia, []);
    const erros = validarPessoasCadastro(pessoas);
    expect(erros[0].erros).toContain("Tire uma foto ou selecione uma imagem.");
    expect(erros[0].erros).toContain("Informe um CPF válido.");
    expect(erros[0].erros).toContain("Informe uma data de nascimento válida.");
  });

  test("criança não precisa de e-mail, WhatsApp ou estado civil, mas mantém responsável", () => {
    const pessoas = criarPessoasCadastro(familia, [integrantes[0]]).map(pessoaCompleta);
    const erros = validarPessoasCadastro(pessoas);
    expect(erros).toEqual([]);
    const payload = montarPayloadCadastroFamilia(familia, [integrantes[0]], pessoas, {
      responsavel: "https://exemplo.com/maria.jpg",
      "filha-externa": "https://exemplo.com/ana.jpg",
    });
    const crianca = payload.novos_membros.find((pessoa) => pessoa.key === "filha-externa");
    expect(crianca).toMatchObject({ estado_civil: "solteiro", email: null, whatsapp: null });
  });

  test("não aceita o mesmo CPF em duas pessoas", () => {
    const pessoas = criarPessoasCadastro(familia, [integrantes[0]]).map(pessoaCompleta);
    pessoas[1].cpf = pessoas[0].cpf;
    const erros = validarPessoasCadastro(pessoas);
    expect(erros.some((item) => item.erros.some((erro) => erro.includes("CPF já foi informado")))).toBe(true);
  });

  test("preserva o membro existente e cria somente as fichas externas", () => {
    const pessoas = criarPessoasCadastro(familia, integrantes).map(pessoaCompleta);
    const payload = montarPayloadCadastroFamilia(familia, integrantes, pessoas, {
      responsavel: "https://exemplo.com/maria.jpg",
      "filha-externa": "https://exemplo.com/ana.jpg",
    });
    expect(payload.novos_membros).toHaveLength(2);
    expect(payload.integrantes.find((item) => item.key === "integrante-existente")?.member_id).toBe("member-1");
    expect(payload.novos_membros.some((item) => item.key === "integrante-existente")).toBe(false);
    expect(payload.familia.nome_familia).toBe("Maria Externa");
  });
});
