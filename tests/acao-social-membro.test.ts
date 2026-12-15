import { describe, expect, test } from "bun:test";
import {
  dadosFamiliaDoMembro,
  resumoCadastroMembro,
  type MembroParaFamilia,
} from "../src/lib/acao-social-membro";

const membro: MembroParaFamilia = {
  id: "membro-1",
  full_name: "Maria da Silva",
  whatsapp: "(41) 99999-1234",
  email: "maria@exemplo.com",
  cep: "80000-000",
  address: "Rua das Flores",
  number: "123",
  complement: "Casa",
  neighborhood: "Centro",
  city: "Curitiba",
  state: "PR",
  casa_refugio_id: "cr-1",
  birth_date: "1980-04-12",
  genero: "Feminino",
  estado_civil: "Casada",
  member_since: "2010-01-10",
  ministerios_interesse: ["Ação Social", "Louvor"],
  casa_refugio: {
    id: "cr-1",
    name: "CR Centro",
    lider_id: "lider-1",
    lider_esposa_id: "lider-2",
  },
  member_functions: [
    {
      function_type: "integrante_ministerio",
      ministries: { name: "Ação Social" },
    },
    {
      function_type: "membro",
      casas_refugio: { name: "CR Centro" },
    },
  ],
};

describe("preenchimento da família pelo cadastro do membro", () => {
  test("preenche todos os contatos e o endereço correspondentes", () => {
    expect(dadosFamiliaDoMembro(membro)).toMatchObject({
      nome_familia: "Maria da Silva",
      responsavel_member_id: "membro-1",
      telefone: "(41) 99999-1234",
      whatsapp: "(41) 99999-1234",
      email: "maria@exemplo.com",
      cep: "80000-000",
      endereco: "Rua das Flores",
      numero: "123",
      complemento: "Casa",
      bairro: "Centro",
      cidade: "Curitiba",
      estado: "PR",
    });
  });

  test("preenche a Casa Refúgio e seu líder principal", () => {
    expect(dadosFamiliaDoMembro(membro)).toMatchObject({
      casa_refugio_id: "cr-1",
      lider_responsavel_id: "lider-1",
    });
  });

  test("usa a liderança esposa quando não há líder principal cadastrado", () => {
    const semLiderPrincipal = {
      ...membro,
      casa_refugio: { ...membro.casa_refugio!, lider_id: null },
    };
    expect(dadosFamiliaDoMembro(semLiderPrincipal).lider_responsavel_id).toBe("lider-2");
  });

  test("limpa dados do membro anterior quando o novo cadastro não tem a informação", () => {
    const dados = dadosFamiliaDoMembro({
      id: "membro-2",
      full_name: "João Sem Contato",
      whatsapp: null,
      email: null,
      casa_refugio_id: null,
      casa_refugio: null,
    });
    expect(dados.telefone).toBe("");
    expect(dados.whatsapp).toBe("");
    expect(dados.email).toBe("");
    expect(dados.casa_refugio_id).toBe("");
    expect(dados.lider_responsavel_id).toBe("");
  });

  test("resume as demais informações disponíveis sem expor documentos", () => {
    const resumo = resumoCadastroMembro(membro, () => "12/04/1980");
    expect(resumo).toEqual([
      { rotulo: "Data de nascimento", valor: "12/04/1980" },
      { rotulo: "Gênero", valor: "Feminino" },
      { rotulo: "Estado civil", valor: "Casada" },
      { rotulo: "Membro desde", valor: "12/04/1980" },
      { rotulo: "Casa Refúgio", valor: "CR Centro" },
      {
        rotulo: "Funções na igreja",
        valor: "Integrante de Ministério — Ação Social; Membro — CR Centro",
      },
      { rotulo: "Ministérios de interesse", valor: "Ação Social, Louvor" },
    ]);
    expect(resumo.some((item) => item.rotulo.toLowerCase().includes("cpf"))).toBe(false);
  });
});
