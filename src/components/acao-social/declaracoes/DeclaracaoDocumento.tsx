import { forwardRef } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { parseLocalDate } from "@/lib/date-utils";
import logoGileade from "@/assets/logo-gileade.jpeg";
import assinaturaPastor from "@/assets/assinatura-pastor.png.asset.json";
import { formatCNPJ, formatCPF, formatCep, formatPhone } from "@/lib/masks";
import { formatarQuantidade, quantidadePorExtenso, type Unidade } from "@/lib/declaracao-doacao";

export interface IgrejaDados {
  razao_social: string; nome_fantasia: string; cnpj: string;
  address: string | null; number: string | null; neighborhood: string | null; city: string | null;
  state: string | null; cep: string | null; telefone: string | null; email: string | null;
  responsavel_legal: string; cargo_responsavel: string | null;
}
export interface DoadorDados {
  tipo_documento: string; documento: string; nome: string; nome_fantasia?: string | null;
  endereco?: string | null; numero?: string | null; bairro?: string | null; cidade?: string | null; estado?: string | null;
  representante_nome?: string | null; representante_cpf?: string | null;
}
export interface DeclaracaoDados {
  numero: number; unidade: Unidade; quantidade: number; descricao: string | null; data_doacao: string;
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());

export const DeclaracaoDocumento = forwardRef<HTMLDivElement, { igreja: IgrejaDados; doador: DoadorDados; declaracao: DeclaracaoDados }>(
  ({ igreja, doador, declaracao }, ref) => {
    const doc = doador.tipo_documento === "cnpj" ? formatCNPJ(doador.documento) : formatCPF(doador.documento);
    const endDoador = [doador.endereco && `${doador.endereco}${doador.numero ? ", " + doador.numero : ""}`, doador.bairro, doador.cidade && `${doador.cidade}${doador.estado ? "/" + doador.estado : ""}`].filter(Boolean).join(" – ");
    const endIgreja = `${igreja.address || ""}, ${igreja.number || ""} – ${igreja.neighborhood || ""} – ${igreja.city || ""}/${igreja.state || ""} – CEP ${formatCep(igreja.cep || "")}`;
    const data = parseLocalDate(declaracao.data_doacao);
    const dataExt = format(data, "d 'de' MMMM 'de' yyyy", { locale: ptBR });
    const pastor = titleCase(igreja.responsavel_legal);
    return (
      <div ref={ref} style={{ width: 794, height: 1123, background: "#fff", color: "#111", fontFamily: "Georgia, 'Times New Roman', serif", position: "relative", boxSizing: "border-box", overflow: "hidden" }}>
        {/* Faixa superior do papel timbrado */}
        <div style={{ height: 10, background: "linear-gradient(90deg,#000 0%,#000 55%,#c1121f 55%,#c1121f 80%,#f77f00 80%)" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "28px 60px 18px", borderBottom: "1px solid #ddd" }}>
          <img src={logoGileade} alt="" style={{ width: 86, height: 86, borderRadius: "50%", objectFit: "cover" }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: 1 }}>{igreja.nome_fantasia.toUpperCase()}</div>
            <div style={{ fontSize: 12.5, marginTop: 2 }}>{igreja.razao_social}</div>
            <div style={{ fontSize: 11.5, color: "#555", marginTop: 2 }}>CNPJ {formatCNPJ(igreja.cnpj)}</div>
          </div>
        </div>
        {/* Marca d'água */}
        <img src={logoGileade} alt="" style={{ position: "absolute", left: 247, top: 400, width: 300, height: 300, borderRadius: "50%", opacity: 0.05 }} />

        <div style={{ padding: "44px 70px 0", position: "relative" }}>
          <div style={{ textAlign: "center", fontSize: 22, fontWeight: 700, letterSpacing: 3 }}>DECLARAÇÃO DE DOAÇÃO</div>
          <div style={{ textAlign: "center", fontSize: 12, color: "#666", marginTop: 6 }}>Nº {String(declaracao.numero).padStart(5, "0")}/{format(data, "yyyy")}</div>

          <p style={{ fontSize: 15.5, lineHeight: 1.85, textAlign: "justify", marginTop: 40 }}>
            A <b>{igreja.razao_social}</b> ({igreja.nome_fantasia}), inscrita no CNPJ sob o nº {formatCNPJ(igreja.cnpj)}, com sede à {endIgreja},
            declara para os devidos fins que recebeu de <b>{doador.nome}</b>
            {doador.nome_fantasia ? ` (${doador.nome_fantasia})` : ""}, inscrito(a) no {doador.tipo_documento === "cnpj" ? "CNPJ" : "CPF"} sob o nº <b>{doc}</b>
            {endDoador ? `, com endereço em ${endDoador}` : ""}
            {doador.tipo_documento === "cnpj" && doador.representante_nome ? `, neste ato representado(a) por ${doador.representante_nome}${doador.representante_cpf ? `, CPF ${formatCPF(doador.representante_cpf)}` : ""}` : ""},
            a doação de <b>{formatarQuantidade(declaracao.unidade, declaracao.quantidade)}</b> ({quantidadePorExtenso(declaracao.unidade, declaracao.quantidade)})
            {declaracao.descricao ? ` em ${declaracao.descricao}` : declaracao.unidade === "kg" ? " em alimentos/materiais" : ""}, em {dataExt}.
          </p>
          <p style={{ fontSize: 15.5, lineHeight: 1.85, textAlign: "justify" }}>
            A doação foi realizada de forma voluntária e gratuita, sem qualquer contrapartida, e será destinada às atividades de assistência social desenvolvidas pela igreja em favor de famílias e pessoas em situação de vulnerabilidade.
          </p>
          <p style={{ fontSize: 15.5, lineHeight: 1.85 }}>Agradecemos a generosidade e o apoio à nossa missão.</p>

          <p style={{ fontSize: 15, marginTop: 34, textAlign: "right" }}>{igreja.city || "Curitiba"}, {dataExt}.</p>

          <div style={{ marginTop: 20, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <img src={assinaturaPastor.url} alt="" crossOrigin="anonymous" style={{ width: 230, height: "auto", marginBottom: -26 }} />
            <div style={{ width: 320, borderTop: "1px solid #111" }} />
            <div style={{ fontSize: 15, fontWeight: 700, marginTop: 6 }}>Pr. {pastor}</div>
            <div style={{ fontSize: 13 }}>Pastor Sênior – {igreja.nome_fantasia}</div>
            <div style={{ fontSize: 12, color: "#555" }}>Representante legal</div>
          </div>
        </div>

        {/* Rodapé do papel timbrado */}
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <div style={{ textAlign: "center", fontSize: 11, color: "#444", padding: "10px 40px", borderTop: "1px solid #ddd" }}>
            {endIgreja}{igreja.telefone ? ` · ${formatPhone(igreja.telefone)}` : ""}{igreja.email ? ` · ${igreja.email}` : ""}
          </div>
          <div style={{ height: 10, background: "linear-gradient(90deg,#f77f00 0%,#f77f00 20%,#c1121f 20%,#c1121f 45%,#000 45%)" }} />
        </div>
      </div>
    );
  },
);
DeclaracaoDocumento.displayName = "DeclaracaoDocumento";
