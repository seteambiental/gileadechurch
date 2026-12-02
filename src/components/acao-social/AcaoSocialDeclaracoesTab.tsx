import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ManualDateInput } from "@/components/ui/manual-date-input";
import { FileText, Plus, Pencil, Send, Download, Printer, Loader2, Search, Eye } from "lucide-react";
import { formatCNPJ, formatCPF, formatCep, formatPhone } from "@/lib/masks";
import { todayDateStr, parseLocalDate } from "@/lib/date-utils";
import { format } from "date-fns";
import { cnpjValido, cpfValido, formatarQuantidade, somenteDigitos, type Unidade } from "@/lib/declaracao-doacao";
import { DeclaracaoDocumento, type IgrejaDados } from "./declaracoes/DeclaracaoDocumento";
import { gerarPdfDeclaracao, imprimirPdf } from "./declaracoes/declaracaoPdf";

type Doador = {
  id?: string; tipo_documento: "cpf" | "cnpj"; documento: string; nome: string; nome_fantasia: string | null;
  member_id: string | null; whatsapp: string | null; email: string | null; cep: string | null; endereco: string | null;
  numero: string | null; complemento: string | null; bairro: string | null; cidade: string | null; estado: string | null;
  representante_nome: string | null; representante_cpf: string | null; representante_whatsapp: string | null;
};
type Declaracao = {
  id: string; numero: number; doador_id: string; unidade: Unidade; quantidade: number; descricao: string | null;
  data_doacao: string; doador: Doador & { id: string };
};

const doadorVazio = (tipo: "cpf" | "cnpj"): Doador => ({
  tipo_documento: tipo, documento: "", nome: "", nome_fantasia: null, member_id: null, whatsapp: null, email: null,
  cep: null, endereco: null, numero: null, complemento: null, bairro: null, cidade: null, estado: null,
  representante_nome: null, representante_cpf: null, representante_whatsapp: null,
});

export function AcaoSocialDeclaracoesTab() {
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<Declaracao | null>(null);
  const [visualizando, setVisualizando] = useState<Declaracao | null>(null);

  const { data: igreja } = useQuery({
    queryKey: ["igreja_config_declaracao"],
    queryFn: async () => {
      const { data } = await supabase.from("igreja_config").select("*").limit(1).maybeSingle();
      return data as IgrejaDados | null;
    },
  });

  const { data: declaracoes = [], isLoading } = useQuery({
    queryKey: ["acao_social_declaracoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("acao_social_declaracoes")
        .select("*, doador:acao_social_doadores(*)")
        .order("numero", { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as Declaracao[];
    },
  });

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return declaracoes;
    const d = somenteDigitos(t);
    return declaracoes.filter((x) => x.doador.nome.toLowerCase().includes(t) || (d && x.doador.documento.includes(d)));
  }, [busca, declaracoes]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Buscar por doador, CPF ou CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <Button onClick={() => { setEditando(null); setFormAberto(true); }} className="bg-destructive hover:bg-destructive/90">
          <Plus className="w-4 h-4 mr-2" /> Nova declaração
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : filtradas.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-muted-foreground">Nenhuma declaração emitida ainda.</CardContent></Card>
      ) : (
        <div className="grid gap-2">
          {filtradas.map((d) => (
            <Card key={d.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold">{d.doador.nome}</span>
                    <Badge variant="outline">{d.doador.tipo_documento === "cnpj" ? "CNPJ" : "CPF"}</Badge>
                    {d.doador.member_id && <Badge className="bg-green-600">Membro</Badge>}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    Nº {String(d.numero).padStart(5, "0")} · {format(parseLocalDate(d.data_doacao), "dd/MM/yyyy")} · {formatarQuantidade(d.unidade, Number(d.quantidade))}
                  </div>
                </div>
                <div className="flex gap-1 flex-wrap">
                  <Button size="sm" variant="outline" onClick={() => setVisualizando(d)}><Eye className="w-4 h-4 mr-1" />Abrir</Button>
                  <Button size="sm" variant="outline" onClick={() => { setEditando(d); setFormAberto(true); }}><Pencil className="w-4 h-4 mr-1" />Editar</Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {formAberto && (
        <DeclaracaoFormDialog
          declaracao={editando}
          onClose={() => setFormAberto(false)}
          onSaved={(d) => { setFormAberto(false); qc.invalidateQueries({ queryKey: ["acao_social_declaracoes"] }); setVisualizando(d); }}
        />
      )}
      {visualizando && igreja && (
        <DeclaracaoVisualizarDialog
          declaracao={visualizando}
          igreja={igreja}
          onClose={() => setVisualizando(null)}
          onEditar={() => { setEditando(visualizando); setVisualizando(null); setFormAberto(true); }}
        />
      )}
    </div>
  );
}

function DeclaracaoFormDialog({ declaracao, onClose, onSaved }: { declaracao: Declaracao | null; onClose: () => void; onSaved: (d: Declaracao) => void }) {
  const { toast } = useToast();
  const [doador, setDoador] = useState<Doador>(declaracao ? { ...declaracao.doador } : doadorVazio("cpf"));
  const [unidade, setUnidade] = useState<Unidade>(declaracao?.unidade || "reais");
  const [quantidade, setQuantidade] = useState(declaracao ? String(declaracao.quantidade).replace(".", ",") : "");
  const [descricao, setDescricao] = useState(declaracao?.descricao || "");
  const [data, setData] = useState(declaracao?.data_doacao || todayDateStr());
  const [buscando, setBuscando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const set = (campo: keyof Doador, valor: string | null) => setDoador((d) => ({ ...d, [campo]: valor || null }));
  const isCnpj = doador.tipo_documento === "cnpj";

  const buscarDocumento = async (documentoFormatado: string) => {
    const doc = somenteDigitos(documentoFormatado);
    const completo = isCnpj ? doc.length === 14 : doc.length === 11;
    if (!completo) return;
    if (isCnpj ? !cnpjValido(doc) : !cpfValido(doc)) { setAviso(`${isCnpj ? "CNPJ" : "CPF"} inválido.`); return; }
    setBuscando(true); setAviso(null);
    try {
      // 1) Doador já cadastrado em doações anteriores
      const { data: existente } = await supabase.from("acao_social_doadores").select("*").eq("documento", doc).maybeSingle();
      if (existente) { setDoador(existente as Doador); setAviso("Doador já cadastrado — dados carregados."); return; }
      if (!isCnpj) {
        // 2) Cadastro de membros
        const { data: m } = await supabase.from("members")
          .select("id, full_name, whatsapp, email, cep, address, number, complement, neighborhood, city, state")
          .eq("cpf", doc).or("excluido.is.null,excluido.eq.false").maybeSingle();
        if (m) {
          setDoador((d) => ({ ...d, documento: doc, member_id: m.id, nome: m.full_name, whatsapp: m.whatsapp, email: m.email,
            cep: m.cep, endereco: m.address, numero: m.number, complemento: m.complement, bairro: m.neighborhood, cidade: m.city, estado: m.state }));
          setAviso("Membro encontrado — dados preenchidos do cadastro.");
        } else {
          setDoador((d) => ({ ...d, member_id: null }));
          setAviso("Não é membro — preencha os dados manualmente. Ficará salvo para as próximas doações.");
        }
      } else {
        // 3) Consulta pública de CNPJ
        const { data: j, error: erroCnpj } = await supabase.functions.invoke("consultar-cnpj", { body: { cnpj: doc } });
        if (erroCnpj || !j || j.error) { setAviso("Não foi possível consultar o CNPJ automaticamente. Preencha manualmente."); return; }
        const socio = (j.qsa || [])[0];
        setDoador((d) => ({ ...d, documento: doc, nome: j.razao_social || "", nome_fantasia: j.nome_fantasia || null,
          email: j.email ? String(j.email).toLowerCase() : d.email,
          whatsapp: d.whatsapp || (j.ddd_telefone_1 ? formatPhone(j.ddd_telefone_1) : null),
          cep: j.cep ? formatCep(String(j.cep)) : null,
          endereco: [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(" ") || null, numero: j.numero || null,
          complemento: j.complemento || null, bairro: j.bairro || null, cidade: j.municipio || null, estado: j.uf || null,
          representante_nome: d.representante_nome || socio?.nome_socio || null }));
        setAviso("Dados da empresa preenchidos automaticamente. Confira o representante legal.");
      }
    } catch {
      setAviso("Não foi possível consultar automaticamente. Preencha manualmente.");
    } finally { setBuscando(false); }
  };

  const buscarCep = async (cep: string) => {
    const c = somenteDigitos(cep);
    if (c.length !== 8) return;
    const r = await fetch(`https://viacep.com.br/ws/${c}/json/`).catch(() => null);
    const j = r && r.ok ? await r.json() : null;
    if (j && !j.erro) setDoador((d) => ({ ...d, endereco: j.logradouro || d.endereco, bairro: j.bairro || d.bairro, cidade: j.localidade || d.cidade, estado: j.uf || d.estado }));
  };

  const salvar = async () => {
    const doc = somenteDigitos(doador.documento);
    const qtd = Number(quantidade.replace(/\./g, "").replace(",", "."));
    if (isCnpj ? !cnpjValido(doc) : !cpfValido(doc)) return toast({ title: `${isCnpj ? "CNPJ" : "CPF"} inválido`, variant: "destructive" });
    if (!doador.nome.trim()) return toast({ title: "Informe o nome do doador", variant: "destructive" });
    if (isCnpj && !doador.representante_nome?.trim()) return toast({ title: "Informe o representante legal", variant: "destructive" });
    if (!qtd || qtd <= 0) return toast({ title: `Informe ${unidade === "kg" ? "a quantidade em kg" : "o valor em R$"}`, variant: "destructive" });
    if (!data) return toast({ title: "Informe a data da doação", variant: "destructive" });
    setSalvando(true);
    try {
      const { id, ...resto } = doador as Doador & { created_at?: string; updated_at?: string };
      delete (resto as any).created_at; delete (resto as any).updated_at;
      const payload = { ...resto, documento: doc, nome: doador.nome.trim(),
        representante_cpf: doador.representante_cpf ? somenteDigitos(doador.representante_cpf) : null };
      const { data: salvo, error: e1 } = await supabase.from("acao_social_doadores").upsert(payload, { onConflict: "documento" }).select().single();
      if (e1) throw e1;
      const { data: { user } } = await supabase.auth.getUser();
      const dec = { doador_id: salvo.id, unidade, quantidade: qtd, descricao: descricao.trim() || null, data_doacao: data };
      const q = declaracao
        ? supabase.from("acao_social_declaracoes").update(dec).eq("id", declaracao.id)
        : supabase.from("acao_social_declaracoes").insert({ ...dec, created_by: user?.id ?? null });
      const { data: d, error: e2 } = await q.select("*, doador:acao_social_doadores(*)").single();
      if (e2) throw e2;
      toast({ title: declaracao ? "Declaração atualizada" : "Declaração emitida" });
      onSaved(d as unknown as Declaracao);
    } catch (err: any) {
      toast({ title: "Erro ao salvar", description: err.message, variant: "destructive" });
    } finally { setSalvando(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{declaracao ? "Editar declaração" : "Nova declaração de doação"}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Doador</Label>
            <RadioGroup className="flex gap-6 mt-2" value={doador.tipo_documento} disabled={!!declaracao}
              onValueChange={(v) => { setDoador(doadorVazio(v as "cpf" | "cnpj")); setAviso(null); }}>
              <label className="flex items-center gap-2"><RadioGroupItem value="cpf" />Pessoa física (CPF)</label>
              <label className="flex items-center gap-2"><RadioGroupItem value="cnpj" />Empresa (CNPJ)</label>
            </RadioGroup>
          </div>
          <div>
            <Label>{isCnpj ? "CNPJ" : "CPF"} *</Label>
            <div className="flex gap-2 items-center">
              <Input inputMode="numeric" value={isCnpj ? formatCNPJ(doador.documento) : formatCPF(doador.documento)}
                placeholder={isCnpj ? "00.000.000/0000-00" : "000.000.000-00"}
                onChange={(e) => { const v = somenteDigitos(e.target.value).slice(0, isCnpj ? 14 : 11); set("documento", v); buscarDocumento(v); }} />
              {buscando && <Loader2 className="w-4 h-4 animate-spin" />}
            </div>
            {aviso && <p className="text-xs text-muted-foreground mt-1">{aviso}</p>}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2"><Label>{isCnpj ? "Razão social" : "Nome completo"} *</Label><Input value={doador.nome} onChange={(e) => set("nome", e.target.value)} /></div>
            {isCnpj && <div className="sm:col-span-2"><Label>Nome fantasia</Label><Input value={doador.nome_fantasia || ""} onChange={(e) => set("nome_fantasia", e.target.value)} /></div>}
            <div><Label>WhatsApp</Label><Input value={formatPhone(doador.whatsapp || "")} onChange={(e) => set("whatsapp", formatPhone(e.target.value))} /></div>
            <div><Label>E-mail</Label><Input value={doador.email || ""} onChange={(e) => set("email", e.target.value)} /></div>
            <div><Label>CEP</Label><Input value={formatCep(doador.cep || "")} onChange={(e) => { set("cep", formatCep(e.target.value)); buscarCep(e.target.value); }} /></div>
            <div><Label>Endereço</Label><Input value={doador.endereco || ""} onChange={(e) => set("endereco", e.target.value)} /></div>
            <div><Label>Número</Label><Input value={doador.numero || ""} onChange={(e) => set("numero", e.target.value)} /></div>
            <div><Label>Bairro</Label><Input value={doador.bairro || ""} onChange={(e) => set("bairro", e.target.value)} /></div>
            <div><Label>Cidade</Label><Input value={doador.cidade || ""} onChange={(e) => set("cidade", e.target.value)} /></div>
            <div><Label>UF</Label><Input maxLength={2} value={doador.estado || ""} onChange={(e) => set("estado", e.target.value.toUpperCase())} /></div>
          </div>
          {isCnpj && (
            <div className="rounded-lg border p-3 space-y-3">
              <p className="font-medium text-sm">Representante legal</p>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-3"><Label>Nome *</Label><Input value={doador.representante_nome || ""} onChange={(e) => set("representante_nome", e.target.value)} /></div>
                <div><Label>CPF</Label><Input value={formatCPF(doador.representante_cpf || "")} onChange={(e) => set("representante_cpf", somenteDigitos(e.target.value).slice(0, 11))} /></div>
                <div className="sm:col-span-2"><Label>WhatsApp</Label><Input value={formatPhone(doador.representante_whatsapp || "")} onChange={(e) => set("representante_whatsapp", formatPhone(e.target.value))} /></div>
              </div>
            </div>
          )}
          <div className="rounded-lg border p-3 space-y-3">
            <p className="font-medium text-sm">Doação</p>
            <RadioGroup className="flex gap-6" value={unidade} onValueChange={(v) => setUnidade(v as Unidade)}>
              <label className="flex items-center gap-2"><RadioGroupItem value="reais" />Valor em R$</label>
              <label className="flex items-center gap-2"><RadioGroupItem value="kg" />Peso em KG</label>
            </RadioGroup>
            <div className="grid sm:grid-cols-2 gap-3">
              <div><Label>{unidade === "kg" ? "Quantidade (kg) *" : "Valor (R$) *"}</Label>
                <Input inputMode="decimal" placeholder={unidade === "kg" ? "Ex.: 150,5" : "Ex.: 500,00"} value={quantidade} onChange={(e) => setQuantidade(e.target.value.replace(/[^\d.,]/g, ""))} /></div>
              <div><Label>Data da doação *</Label><ManualDateInput value={data} onChange={(v) => setData(v || "")} /></div>
            </div>
            <div><Label>Descrição (opcional)</Label>
              <Textarea rows={2} placeholder={unidade === "kg" ? "Ex.: alimentos não perecíveis" : "Ex.: transferência via PIX"} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button onClick={salvar} disabled={salvando} className="bg-destructive hover:bg-destructive/90">
              {salvando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileText className="w-4 h-4 mr-2" />}
              {declaracao ? "Salvar" : "Gerar declaração"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DeclaracaoVisualizarDialog({ declaracao, igreja, onClose, onEditar }: { declaracao: Declaracao; igreja: IgrejaDados; onClose: () => void; onEditar: () => void }) {
  const { toast } = useToast();
  const ref = useRef<HTMLDivElement>(null);
  const [acao, setAcao] = useState<string | null>(null);
  const d = declaracao.doador;
  const telefone = d.tipo_documento === "cnpj" ? d.representante_whatsapp || d.whatsapp : d.whatsapp;
  const nomeArquivo = `declaracao-doacao-${String(declaracao.numero).padStart(5, "0")}.pdf`;

  const gerar = async () => { if (!ref.current) throw new Error("Documento não carregado"); return gerarPdfDeclaracao(ref.current); };

  const executar = async (nome: string, fn: () => Promise<void>) => {
    setAcao(nome);
    try { await fn(); } catch (e: any) { toast({ title: "Não foi possível concluir", description: e.message, variant: "destructive" }); }
    finally { setAcao(null); }
  };

  const baixar = () => executar("pdf", async () => {
    const blob = await gerar();
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nomeArquivo; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  const imprimir = () => executar("imprimir", async () => imprimirPdf(await gerar()));
  const enviar = () => executar("whatsapp", async () => {
    if (!telefone) throw new Error("Doador sem WhatsApp cadastrado. Use Editar para incluir.");
    const blob = await gerar();
    const path = `declaracoes/${declaracao.id}_${Date.now()}.pdf`;
    const { error } = await supabase.storage.from("whatsapp-anexos").upload(path, blob, { contentType: "application/pdf", upsert: true });
    if (error) throw error;
    const { data: pub } = supabase.storage.from("whatsapp-anexos").getPublicUrl(path);
    const primeiroNome = (d.tipo_documento === "cnpj" ? d.representante_nome || d.nome : d.nome).split(" ")[0];
    const mensagem = `Olá, ${primeiroNome}! 🙏\n\nSegue a declaração de doação de ${formatarQuantidade(declaracao.unidade, Number(declaracao.quantidade))} recebida pela ${igreja.nome_fantasia}.\n\nMuito obrigado pela sua generosidade!`;
    const { data, error: e2 } = await supabase.functions.invoke("enviar-whatsapp", {
      body: { action: "mensagem_direta", telefone: somenteDigitos(telefone), mensagem, nome: d.nome, midiaUrl: pub.publicUrl, midiaFileName: nomeArquivo },
    });
    if (e2 || data?.success === false) throw new Error(data?.error || e2?.message || "Falha no envio");
    toast({ title: "Declaração enviada por WhatsApp", description: formatPhone(telefone) });
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Declaração Nº {String(declaracao.numero).padStart(5, "0")}</DialogTitle></DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onEditar} disabled={!!acao}><Pencil className="w-4 h-4 mr-2" />Editar</Button>
          <Button onClick={enviar} disabled={!!acao} className="bg-green-600 hover:bg-green-700 text-white">
            {acao === "whatsapp" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}Enviar por WhatsApp</Button>
          <Button variant="outline" onClick={baixar} disabled={!!acao}>
            {acao === "pdf" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}Baixar PDF</Button>
          <Button variant="outline" onClick={imprimir} disabled={!!acao}>
            {acao === "imprimir" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Printer className="w-4 h-4 mr-2" />}Imprimir</Button>
        </div>
        {!telefone && <p className="text-xs text-muted-foreground">Sem WhatsApp cadastrado para este doador.</p>}
        <div className="overflow-x-auto border rounded bg-muted/30 p-2">
          <div style={{ width: 794 * 0.85, height: 1123 * 0.85 }} className="mx-auto">
            <div style={{ transform: "scale(0.85)", transformOrigin: "top left" }}>
              <DeclaracaoDocumento igreja={igreja} doador={d} declaracao={{ ...declaracao, quantidade: Number(declaracao.quantidade) }} />
            </div>
          </div>
        </div>
        {/* Cópia em tamanho real, fora da tela, usada para gerar o PDF */}
        <div style={{ position: "fixed", left: -10000, top: 0 }} aria-hidden>
          <DeclaracaoDocumento ref={ref} igreja={igreja} doador={d} declaracao={{ ...declaracao, quantidade: Number(declaracao.quantidade) }} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
