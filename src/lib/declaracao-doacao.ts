// Regras da declaração de doação (Ação Social).
export const somenteDigitos = (v: string | null | undefined) => (v || "").replace(/\D/g, "");

export function cpfValido(valor: string): boolean {
  const c = somenteDigitos(valor);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const t of [9, 10]) {
    let s = 0;
    for (let i = 0; i < t; i++) s += Number(c[i]) * (t + 1 - i);
    const d = ((s * 10) % 11) % 10;
    if (d !== Number(c[t])) return false;
  }
  return true;
}

export function cnpjValido(valor: string): boolean {
  const c = somenteDigitos(valor);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((a, p, i) => a + Number(c[i]) * p, 0);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}

export type Unidade = "kg" | "reais";

export function formatarQuantidade(unidade: Unidade, quantidade: number): string {
  if (unidade === "reais") {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(quantidade);
  }
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(quantidade)} kg`;
}

const UNID = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CEN = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100;
  const partes: string[] = [];
  if (c) partes.push(CEN[c]);
  if (r) partes.push(r < 20 ? UNID[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? " e " + UNID[r % 10] : ""));
  return partes.join(" e ");
}

export function numeroPorExtenso(n: number): string {
  n = Math.floor(n);
  if (n === 0) return "zero";
  const milhoes = Math.floor(n / 1_000_000), milhares = Math.floor((n % 1_000_000) / 1000), resto = n % 1000;
  const partes: string[] = [];
  if (milhoes) partes.push(milhoes === 1 ? "um milhão" : `${ate999(milhoes)} milhões`);
  if (milhares) partes.push(milhares === 1 ? "mil" : `${ate999(milhares)} mil`);
  if (resto) partes.push(ate999(resto));
  if (partes.length > 1 && resto && (resto < 100 || resto % 100 === 0)) {
    const ult = partes.pop()!;
    return `${partes.join(" ")} e ${ult}`;
  }
  return partes.join(" ");
}

export function quantidadePorExtenso(unidade: Unidade, quantidade: number): string {
  const inteiro = Math.floor(quantidade);
  const centavos = Math.round((quantidade - inteiro) * 100);
  if (unidade === "reais") {
    const r = inteiro ? `${numeroPorExtenso(inteiro)} ${inteiro === 1 ? "real" : "reais"}` : "";
    const c = centavos ? `${numeroPorExtenso(centavos)} ${centavos === 1 ? "centavo" : "centavos"}` : "";
    return [r, c].filter(Boolean).join(" e ") || "zero reais";
  }
  const k = `${numeroPorExtenso(inteiro)} ${inteiro === 1 ? "quilo" : "quilos"}`;
  return centavos ? `${k} e ${numeroPorExtenso(centavos * 10)} gramas` : k;
}
