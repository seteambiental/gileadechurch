import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ManualDateInput } from "@/components/ui/manual-date-input";
import { isoDateToManual } from "@/lib/manual-date";
import {
  dateTimeLocalIgrejaParaIso,
  isoParaDateTimeLocalIgreja,
  resumoDataHoraIgreja,
} from "@/lib/datetime-igreja";
import WhatsappAnexoUpload, {
  detectWhatsappAnexoType,
  type WhatsappAnexo,
} from "@/components/whatsapp/WhatsappAnexoUpload";

const TIPOS_MENSAGEM = [
  ["confirmacao_inscricao", "Confirmação de inscrição"],
  ["inscricao_recebida", "Inscrição recebida"],
  ["lembrete_pagamento", "Lembrete de pagamento"],
  ["vaga_liberada", "Vaga liberada"],
  ["contato_emergencia", "Contato de emergência"],
  ["aviso_importante", "Aviso importante"],
  ["lembrete_evento", "Lembrete do evento"],
  ["culto_batismo", "Culto de Batismo"],
  ["apresentacao_criancas", "Apresentação de Crianças"],
  ["ceia_senhor", "Ceia do Senhor"],
  ["prestacao_contas", "Prestação de Contas"],
  ["evento_especial", "Evento Especial"],
] as const;

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

type FormState = {
  id: string | null;
  eventoTipo: "impacto" | "agenda";
  tipoMensagem: string;
  mensagem: string;
  ativo: boolean;
  modo: "unico" | "recorrente";
  dataEnvioUnico: string;
  recorrenciaTipo: "dia" | "semana" | "mes";
  diasSemana: number[];
  meses: number[];
  ordinal: string;
  diaSemana: number | null;
  hora: string;
  dataFim: string;
  anexo: WhatsappAnexo | null;
};

type Props = {
  eventoId: string;
  eventoTipo: "impacto" | "agenda";
  mensagemAtual: string;
  anexoAtual: WhatsappAnexo | null;
  tipoMensagemAtual: string;
  permitirNovaProgramacao: boolean;
};

function tipoLabel(tipo?: string | null) {
  return TIPOS_MENSAGEM.find(([value]) => value === tipo)?.[1] || "Contato de emergência";
}

function paraDateTimeLocal(valor?: string | null) {
  return isoParaDateTimeLocalIgreja(valor) || "";
}

function resumoProgramacao(c: any) {
  if (!c.ativo || !c.enviar_recorrente) return "Envio desativado";
  if (c.modo_envio === "unico") {
    if (!c.data_envio_unico) return "Envio único — data não definida";
    return `Envio único — ${resumoDataHoraIgreja(c.data_envio_unico) || "data inválida"}`;
  }
  const hora = String(c.recorrencia_hora || "08:00").slice(0, 5);
  const dias = (c.recorrencia_dias_semana || []).map((d: number) => DIAS[d]).join(", ");
  let texto = "Recorrente";
  if (c.recorrencia_tipo === "dia") texto = `Diário${dias ? ` — ${dias}` : ""}`;
  if (c.recorrencia_tipo === "semana") texto = `Semanal${dias ? ` — ${dias}` : ""}`;
  if (c.recorrencia_tipo === "mes") {
    const meses = (c.recorrencia_meses || []).map((m: number) => MESES[m - 1]).join(", ");
    texto = `Mensal${meses ? ` — ${meses}` : ""}`;
  }
  return `${texto} • ${hora}${c.data_fim_recorrencia ? ` • até ${isoDateToManual(c.data_fim_recorrencia)}` : ""}`;
}

function formDeConfig(c: any): FormState {
  return {
    id: c.id,
    eventoTipo: c.evento_tipo === "agenda" ? "agenda" : "impacto",
    tipoMensagem: c.tipo_mensagem || "contato_emergencia",
    mensagem: c.mensagem_recorrente || "",
    ativo: c.ativo !== false && c.enviar_recorrente !== false,
    modo: c.modo_envio === "unico" ? "unico" : "recorrente",
    dataEnvioUnico: paraDateTimeLocal(c.data_envio_unico),
    recorrenciaTipo: c.recorrencia_tipo || "semana",
    diasSemana: c.recorrencia_dias_semana || [],
    meses: c.recorrencia_meses || [],
    ordinal: c.recorrencia_semana_ordinal || "",
    diaSemana: c.recorrencia_dia_semana ?? null,
    hora: String(c.recorrencia_hora || "08:00").slice(0, 5),
    dataFim: c.data_fim_recorrencia || "",
    anexo: c.midia_recorrente_url
      ? {
          url: c.midia_recorrente_url,
          fileName: c.midia_recorrente_nome || "Anexo da mensagem",
          type: detectWhatsappAnexoType(c.midia_recorrente_nome || c.midia_recorrente_url),
        }
      : null,
  };
}

export default function MensagensProgramadasEvento({
  eventoId,
  eventoTipo,
  mensagemAtual,
  anexoAtual,
  tipoMensagemAtual,
  permitirNovaProgramacao,
}: Props) {
  const queryClient = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState<FormState | null>(null);

  const { data: configuracoes = [], isLoading } = useQuery({
    queryKey: ["mensagens-programadas-evento", eventoId, eventoTipo],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("evento_emergencia_config")
        .select("*")
        .eq("evento_id", eventoId)
        .in("evento_tipo", ["agenda", "impacto"])
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const invalidar = () => {
    queryClient.invalidateQueries({ queryKey: ["mensagens-programadas-evento"] });
    queryClient.invalidateQueries({ queryKey: ["emerg-cfg-list"] });
    queryClient.invalidateQueries({ queryKey: ["emerg-cfg-homepage"] });
  };

  const salvarMutation = useMutation({
    mutationFn: async () => {
      if (!form) return;
      if (!form.id && !permitirNovaProgramacao) throw new Error("Selecione todos os participantes do próprio evento e remova os filtros para programar.");
      if (!form.mensagem.trim()) throw new Error("Digite a mensagem");
      const conflito = configuracoes.find(
        (c) => c.evento_tipo === form.eventoTipo &&
          c.tipo_mensagem === form.tipoMensagem &&
          c.id !== form.id,
      );
      if (conflito) {
        throw new Error(`Já existe uma programação de ${tipoLabel(form.tipoMensagem)}. Edite a que já está salva.`);
      }
      if (form.modo === "unico" && !dateTimeLocalIgrejaParaIso(form.dataEnvioUnico)) {
        throw new Error("Informe uma data e hora válidas para o envio");
      }
      if (form.modo === "recorrente" && form.recorrenciaTipo === "semana" && form.diasSemana.length === 0) {
        throw new Error("Selecione pelo menos um dia da semana");
      }
      if (form.modo === "recorrente" && form.recorrenciaTipo === "mes" && (!form.ordinal || form.diaSemana === null)) {
        throw new Error("Informe a semana do mês e o dia da semana");
      }

      const payload: any = {
        evento_id: eventoId,
        evento_tipo: form.eventoTipo,
        tipo_mensagem: form.tipoMensagem,
        mensagem_recorrente: form.mensagem,
        ativo: form.ativo,
        enviar_recorrente: form.ativo,
        modo_envio: form.modo,
        data_envio_unico: form.modo === "unico"
          ? dateTimeLocalIgrejaParaIso(form.dataEnvioUnico)
          : null,
        recorrencia_tipo: form.recorrenciaTipo,
        recorrencia_dias_semana: form.diasSemana,
        recorrencia_meses: form.meses,
        recorrencia_semana_ordinal: form.ordinal || null,
        recorrencia_dia_semana: form.diaSemana,
        recorrencia_hora: form.hora,
        data_fim_recorrencia: form.modo === "recorrente" ? form.dataFim || null : null,
        midia_recorrente_url: form.anexo?.url || null,
        midia_recorrente_nome: form.anexo?.fileName || null,
      };

      const { error } = form.id
        ? await supabase.from("evento_emergencia_config").update(payload).eq("id", form.id)
        : await supabase.from("evento_emergencia_config").upsert(
            { ...payload, mensagem_inicial: "" },
            { onConflict: "evento_id,evento_tipo,tipo_mensagem" },
          );
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Mensagem programada salva");
      setForm(null);
      invalidar();
    },
    onError: (error: any) => toast.error(error.message || "Erro ao salvar programação"),
  });

  const excluirMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("evento_emergencia_config").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Programação removida");
      invalidar();
    },
    onError: (error: any) => toast.error(error.message || "Erro ao remover programação"),
  });

  const iniciarNovo = () => {
    if (!permitirNovaProgramacao) return;
    if (!mensagemAtual.trim()) {
      toast.error("Digite a mensagem antes de programar");
      return;
    }
    setAberto(true);
    setForm({
      id: null,
      eventoTipo: configuracoes[0]?.evento_tipo === "agenda" ? "agenda" : eventoTipo,
      tipoMensagem: tipoMensagemAtual,
      mensagem: mensagemAtual,
      ativo: true,
      modo: "unico",
      dataEnvioUnico: "",
      recorrenciaTipo: "semana",
      diasSemana: [],
      meses: [],
      ordinal: "",
      diaSemana: null,
      hora: "08:00",
      dataFim: "",
      anexo: anexoAtual,
    });
  };

  return (
    <div className="rounded-lg border bg-muted/20">
      <div className="flex items-center justify-between gap-2 p-3">
        <Button
          type="button"
          variant="ghost"
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
          onClick={() => setAberto((value) => !value)}
          aria-expanded={aberto}
        >
          <CalendarClock className="h-4 w-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">Mensagens programadas</span>
            <span className="block text-xs text-muted-foreground">
              Envio único ou repetido, com dia e horário
            </span>
          </span>
          {configuracoes.length > 0 && <Badge variant="secondary">{configuracoes.length}</Badge>}
          {aberto ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={iniciarNovo} disabled={!permitirNovaProgramacao}>
          <Plus className="mr-1 h-4 w-4" />
          Programar
        </Button>
      </div>

      <p className="px-3 pb-3 text-xs text-muted-foreground">
        {permitirNovaProgramacao
          ? "Programação para todos os participantes não cancelados deste evento."
          : "Para programar, selecione todos os participantes deste evento e remova os filtros."}
      </p>

      {aberto && (
        <div className="space-y-3 border-t p-3">
          {isLoading ? (
            <p className="py-2 text-center text-xs text-muted-foreground">Carregando programações...</p>
          ) : configuracoes.length === 0 ? (
            <p className="py-2 text-center text-xs text-muted-foreground">Nenhuma mensagem programada neste evento.</p>
          ) : (
            <div className="divide-y rounded-md border bg-background">
              {configuracoes.map((c: any) => (
                <div key={c.id} className="space-y-2 p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-medium">{tipoLabel(c.tipo_mensagem)}</p>
                    {(!c.ativo || !c.enviar_recorrente) && <Badge variant="secondary">inativa</Badge>}
                    {c.midia_recorrente_url && (
                      <Badge variant="outline" className="gap-1 text-[10px]">
                        <Paperclip className="h-3 w-3" /> anexo
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{resumoProgramacao(c)}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Para todos os participantes não cancelados deste evento: {c.tipo_mensagem === "contato_emergencia" || !c.tipo_mensagem
                      ? "contatos de emergência"
                      : "telefone principal dos participantes"}
                  </p>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setForm(formDeConfig(c))}>
                      <Pencil className="mr-1 h-3.5 w-3.5" /> Editar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-destructive"
                      disabled={excluirMutation.isPending}
                      onClick={() => {
                        if (confirm(`Remover a programação de ${tipoLabel(c.tipo_mensagem)}?`)) {
                          excluirMutation.mutate(c.id);
                        }
                      }}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" /> Excluir
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {form && (
            <div className="space-y-4 rounded-md border bg-background p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label className="text-sm font-semibold">{form.id ? "Editar programação" : "Nova programação"}</Label>
                  <p className="text-xs text-muted-foreground">O horário considerado é o de Brasília.</p>
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor="programacao-ativa" className="text-xs">Ativa</Label>
                  <Switch
                    id="programacao-ativa"
                    checked={form.ativo}
                    onCheckedChange={(ativo) => setForm({ ...form, ativo })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Tipo de mensagem</Label>
                <Select
                  value={form.tipoMensagem}
                  onValueChange={(tipoMensagem) => setForm({ ...form, tipoMensagem })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPOS_MENSAGEM.map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {form.tipoMensagem === "contato_emergencia"
                    ? "Será enviada ao contato de emergência informado na inscrição."
                    : "Será enviada ao telefone principal de cada participante."}
                </p>
              </div>

              <div className="space-y-2">
                <Label>Mensagem</Label>
                <Textarea
                  rows={6}
                  value={form.mensagem}
                  onChange={(event) => setForm({ ...form, mensagem: event.target.value })}
                />
              </div>

              <div className="flex gap-2">
                {(["unico", "recorrente"] as const).map((modo) => (
                  <Button
                    key={modo}
                    type="button"
                    variant={form.modo === modo ? "default" : "outline"}
                    size="sm"
                    onClick={() => setForm({ ...form, modo })}
                  >
                    {modo === "unico" ? "Uma vez" : "Repetir"}
                  </Button>
                ))}
              </div>

              {form.modo === "unico" ? (
                <div className="space-y-2">
                  <Label>Data e hora do envio</Label>
                  <Input
                    type="datetime-local"
                    value={form.dataEnvioUnico}
                    onChange={(event) => setForm({ ...form, dataEnvioUnico: event.target.value })}
                  />
                  <p className="text-[11px] text-muted-foreground">A verificação acontece a cada 5 minutos.</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label>Repetir por</Label>
                      <Select
                        value={form.recorrenciaTipo}
                        onValueChange={(value) => setForm({ ...form, recorrenciaTipo: value as "dia" | "semana" | "mes" })}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="dia">Dia</SelectItem>
                          <SelectItem value="semana">Semana</SelectItem>
                          <SelectItem value="mes">Mês</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Horário</Label>
                      <Input
                        type="time"
                        value={form.hora}
                        onChange={(event) => setForm({ ...form, hora: event.target.value })}
                      />
                    </div>
                  </div>

                  {(form.recorrenciaTipo === "dia" || form.recorrenciaTipo === "semana") && (
                    <div className="space-y-2">
                      <Label>Dias da semana</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {DIAS.map((label, day) => {
                          const selecionado = form.diasSemana.includes(day);
                          return (
                            <Button
                              key={label}
                              type="button"
                              size="sm"
                              variant={selecionado ? "default" : "outline"}
                              onClick={() => setForm({
                                ...form,
                                diasSemana: selecionado
                                  ? form.diasSemana.filter((d) => d !== day)
                                  : [...form.diasSemana, day].sort(),
                              })}
                            >
                              {label}
                            </Button>
                          );
                        })}
                      </div>
                      {form.recorrenciaTipo === "dia" && (
                        <p className="text-[11px] text-muted-foreground">Sem dias marcados, repete todos os dias.</p>
                      )}
                    </div>
                  )}

                  {form.recorrenciaTipo === "mes" && (
                    <>
                      <div className="space-y-2">
                        <Label>Meses (vazio = todos)</Label>
                        <div className="flex flex-wrap gap-1.5">
                          {MESES.map((label, index) => {
                            const month = index + 1;
                            const selecionado = form.meses.includes(month);
                            return (
                              <Button
                                key={label}
                                type="button"
                                size="sm"
                                variant={selecionado ? "default" : "outline"}
                                onClick={() => setForm({
                                  ...form,
                                  meses: selecionado ? form.meses.filter((m) => m !== month) : [...form.meses, month].sort(),
                                })}
                              >
                                {label}
                              </Button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                          <Label>Semana do mês</Label>
                          <Select value={form.ordinal} onValueChange={(ordinal) => setForm({ ...form, ordinal })}>
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="primeiro">Primeira</SelectItem>
                              <SelectItem value="segundo">Segunda</SelectItem>
                              <SelectItem value="terceiro">Terceira</SelectItem>
                              <SelectItem value="quarto">Quarta</SelectItem>
                              <SelectItem value="ultimo">Última</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Dia da semana</Label>
                          <Select
                            value={form.diaSemana === null ? "" : String(form.diaSemana)}
                            onValueChange={(value) => setForm({ ...form, diaSemana: Number(value) })}
                          >
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              {DIAS.map((label, day) => <SelectItem key={label} value={String(day)}>{label}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </>
                  )}

                  <div className="space-y-2">
                    <Label>Último dia de envio (opcional)</Label>
                    <ManualDateInput
                      aria-label="Último dia da programação"
                      value={form.dataFim}
                      onChange={(dataFim) => setForm({ ...form, dataFim })}
                    />
                  </div>
                </>
              )}

              <WhatsappAnexoUpload
                value={form.anexo}
                onChange={(anexo) => setForm({ ...form, anexo })}
                disabled={salvarMutation.isPending}
              />

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setForm(null)} disabled={salvarMutation.isPending}>
                  Cancelar
                </Button>
                <Button type="button" onClick={() => salvarMutation.mutate()} disabled={salvarMutation.isPending}>
                  {salvarMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Salvar programação
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
