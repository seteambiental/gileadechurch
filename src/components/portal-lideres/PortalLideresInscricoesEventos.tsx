import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import EnvioEmergenciaDialog from "@/components/impacto/EnvioEmergenciaDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { includesNormalized } from "@/lib/text-utils";
import { Loader2, CalendarDays, MapPin, Phone, ChevronRight, Users, MessageCircle, Filter, ShieldAlert } from "lucide-react";
import { format } from "date-fns";
import { parseLocalDate, todayDateStr } from "@/lib/date-utils";
import { filtrarEventosPortalMinisterio } from "@/lib/eventos-visiveis";
import { ptBR } from "date-fns/locale";

interface PortalLideresInscricoesEventosProps {
  memberId: string;
  verTodosEventos?: boolean;
  onSubNavChange?: (backFn: (() => void) | null) => void;
}

const statusLabels: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pendente: { label: "A pagar", variant: "secondary" },
  confirmado: { label: "Pago", variant: "default" },
  pago: { label: "Pago", variant: "default" },
  parcial: { label: "Parcial", variant: "outline" },
  cancelado: { label: "Cancelado", variant: "destructive" },
};

const tipoInscricaoLabels: Record<string, string> = {
  membro: "Membro",
  nao_membro: "Não Membro",
  crianca: "Criança (pagante)",
  crianca_isenta: "Criança isenta",
  familia: "Líderes e Anfitriões",
  equipe: "Equipe",
  ministrador: "Ministrador",
};

export const PortalLideresInscricoesEventos = ({
  memberId,
  verTodosEventos = false,
  onSubNavChange,
}: PortalLideresInscricoesEventosProps) => {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedEventTitle, setSelectedEventTitle] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("todos");
  const [filterTipos, setFilterTipos] = useState<string[]>([]);
  const [envioOpen, setEnvioOpen] = useState(false);

  // Admin e Pastor Geral veem todos os eventos com inscrições; demais perfis, somente os liberados
  const { data: eventos = [], isLoading: loadingEventos } = useQuery({
    queryKey: ["portal-lideres-acesso-eventos", memberId, verTodosEventos],
    queryFn: async () => {
      const hoje = todayDateStr();
      if (verTodosEventos) {
        const { data, error } = await supabase
          .from("agenda_igreja")
          .select("id, titulo, data_evento, data_fim, local, tipo_evento, cor")
          .eq("necessita_inscricao", true)
          .order("data_evento", { ascending: false });
        if (error) throw error;
        return filtrarEventosPortalMinisterio(data || [], {
          verTodosEventos: true,
          eventoIdsComAcesso: [],
          hojeStr: hoje,
        });
      }

      const { data, error } = await supabase
        .from("evento_inscricoes_acessos")
        .select("evento_id, agenda_igreja(id, titulo, data_evento, data_fim, local, tipo_evento, cor)")
        .eq("member_id", memberId);
      if (error) throw error;
      const eventosLiberados = (data || [])
        .map((r: any) => r.agenda_igreja)
        .filter(Boolean);
      return filtrarEventosPortalMinisterio(eventosLiberados, {
        verTodosEventos: false,
        eventoIdsComAcesso: eventosLiberados.map((evento: any) => evento.id),
        hojeStr: hoje,
      }).sort((a: any, b: any) =>
        (b.data_evento || "").localeCompare(a.data_evento || "")
      );
    },
    enabled: !!memberId,
  });

  // Inscrições do evento selecionado (somente leitura)
  const { data: inscricoes = [], isLoading: loadingInscricoes } = useQuery({
    queryKey: ["portal-lideres-inscricoes", selectedEventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inscricoes_eventos")
        .select("id, member_id, nome_participante, telefone_contato, telefone_emergencia, telefone_responsavel, nome_responsavel, genero, status_pagamento, tipo_inscricao, lista_espera, created_at")
        .eq("evento_id", selectedEventId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      // Pagamentos são lançados pela administração em impacto_inscricoes — buscar o status real lá
      const { data: pagos } = await supabase
        .from("impacto_inscricoes")
        .select("member_id, nome, telefone, status_pagamento, tipo_inscricao")
        .eq("evento_id", selectedEventId!);
      const norm = (t: any) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
      const dig = (t: any) => String(t || "").replace(/\D/g, "");
      const byMember = new Map<string, string>();
      const byNome = new Map<string, string>();
      const byTel = new Map<string, string>();
      // Tipo de inscrição também vem da lista do Impacto (mesma usada no Financeiro e na aba Inscrições)
      const tipoMember = new Map<string, string>();
      const tipoNome = new Map<string, string>();
      (pagos || []).forEach((p: any) => {
        const st = String(p.status_pagamento || "pendente").toLowerCase();
        if (p.member_id) byMember.set(p.member_id, st);
        if (p.nome) byNome.set(norm(p.nome), st);
        if (dig(p.telefone).length >= 10) byTel.set(dig(p.telefone), st);
        if (p.tipo_inscricao) {
          if (p.member_id) tipoMember.set(p.member_id, p.tipo_inscricao);
          if (p.nome) tipoNome.set(norm(p.nome), p.tipo_inscricao);
        }
      });
      return (data || []).map((i: any) => {
        const original = String(i.status_pagamento || "pendente").toLowerCase();
        let st: string | undefined = original === "cancelado" ? "cancelado" : undefined;
        if (!st) st = (i.member_id && byMember.get(i.member_id)) || byNome.get(norm(i.nome_participante)) || byTel.get(dig(i.telefone_contato));
        if (!st) st = original === "confirmado" ? "pago" : original;
        if (st === "confirmado") st = "pago";
        const tipo = (i.member_id && tipoMember.get(i.member_id)) || tipoNome.get(norm(i.nome_participante)) || i.tipo_inscricao;
        return { ...i, status_pagamento: st, tipo_inscricao: tipo };
      });
    },
    enabled: !!selectedEventId,
  });

  // Register back handler for header
  useEffect(() => {
    if (selectedEventId) {
      onSubNavChange?.(() => setSelectedEventId(null));
    } else {
      onSubNavChange?.(null);
    }
    return () => onSubNavChange?.(null);
  }, [selectedEventId, onSubNavChange]);

  const inscricoesFiltradas = useMemo(() => {
    return inscricoes
      .filter((i: any) => {
        const matchSearch = includesNormalized(i.nome_participante, searchTerm);
        const matchStatus =
          filterStatus === "todos" ||
          (filterStatus === "nao_pagas"
            ? !i.lista_espera && i.status_pagamento !== "pago" && i.status_pagamento !== "cancelado"
            : i.status_pagamento === filterStatus);
        const matchTipo = filterTipos.length === 0 || filterTipos.includes(i.tipo_inscricao);
        return matchSearch && matchStatus && matchTipo;
      })
      .sort((a: any, b: any) => a.nome_participante.localeCompare(b.nome_participante, "pt-BR"));
  }, [inscricoes, searchTerm, filterStatus, filterTipos]);

  const tiposDisponiveis = useMemo(() => {
    return Array.from(
      new Set(inscricoes.map((i: any) => i.tipo_inscricao).filter(Boolean))
    ) as string[];
  }, [inscricoes]);

  const totais = useMemo(() => {
    const ativas = inscricoes.filter((i: any) => !i.lista_espera && i.status_pagamento !== "cancelado");
    const espera = inscricoes.filter((i: any) => i.lista_espera);
    const pagas = ativas.filter((i: any) => i.status_pagamento === "pago").length;
    const porTipoMap = new Map<string, number>();
    ativas.forEach((i: any) => {
      const t = i.tipo_inscricao || "nao_informado";
      porTipoMap.set(t, (porTipoMap.get(t) || 0) + 1);
    });
    const porTipo = Array.from(porTipoMap.entries())
      .map(([tipo, qtd]) => ({ tipo, qtd, label: tipoInscricaoLabels[tipo] || (tipo === "nao_informado" ? "Não informado" : tipo) }))
      .sort((a, b) => b.qtd - a.qtd || a.label.localeCompare(b.label, "pt-BR"));
    return { ativas: ativas.length, espera: espera.length, total: inscricoes.length, pagas, aPagar: ativas.length - pagas, porTipo };
  }, [inscricoes]);

  if (loadingEventos) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-8 h-8 text-secondary animate-spin" />
      </div>
    );
  }

  // Lista de eventos
  if (!selectedEventId) {
    return (
      <div className="space-y-4">
        <div>
          <h2 className="font-heading font-bold text-lg">Inscrições de Eventos</h2>
          <p className="text-sm text-muted-foreground">
            {verTodosEventos
              ? "Todos os eventos com inscrições para você acompanhar"
              : "Eventos aos quais você tem acesso para acompanhar as inscrições"}
          </p>
        </div>

        {eventos.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <CalendarDays className="w-12 h-12 mx-auto mb-3 text-muted-foreground/50" />
              <p className="text-muted-foreground">
                Você ainda não tem acesso a inscrições de nenhum evento.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {eventos.map((evento: any) => (
              <Card
                key={evento.id}
                className="cursor-pointer hover:shadow-md transition-shadow"
                style={{ borderLeft: `4px solid ${evento.cor || "hsl(var(--secondary))"}` }}
                onClick={() => {
                  setSelectedEventId(evento.id);
                  setSelectedEventTitle(evento.titulo);
                  setSearchTerm("");
                  setFilterStatus("todos");
                  setFilterTipos([]);
                }}
              >
                <CardContent className="p-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-sm leading-tight truncate">{evento.titulo}</h3>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                      {evento.data_evento && (
                        <span className="flex items-center gap-1">
                          <CalendarDays className="w-3 h-3" />
                          {format(parseLocalDate(evento.data_evento), "dd/MM/yyyy", { locale: ptBR })}
                        </span>
                      )}
                      {evento.local && (
                        <span className="flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3" />
                          <span className="truncate">{evento.local}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Detalhe das inscrições (somente leitura)
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-heading font-bold text-lg leading-tight">{selectedEventTitle}</h2>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <Badge variant="outline" className="text-xs">
            <Users className="w-3 h-3 mr-1" />
            {totais.ativas} inscritos
          </Badge>
          {totais.espera > 0 && (
            <Badge variant="secondary" className="text-xs">
              {totais.espera} na lista de espera
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { key: "todos", label: "Inscrições", valor: totais.ativas, cls: "text-foreground" },
          { key: "pago", label: "Pagas", valor: totais.pagas, cls: "text-success" },
          { key: "nao_pagas", label: "Não pagas", valor: totais.aPagar, cls: "text-destructive" },
        ].map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setFilterStatus(filterStatus === c.key && c.key !== "todos" ? "todos" : c.key)}
            className={`rounded-lg border bg-card p-2 text-center self-start transition-shadow hover:shadow-md ${filterStatus === c.key ? "ring-2 ring-secondary" : ""}`}
          >
            <div className={`text-xl font-bold ${c.cls}`}>{c.valor}</div>
            <div className="text-[11px] text-muted-foreground">{c.label}</div>
            {c.key === "todos" && totais.porTipo.length > 0 && (
              <ul className="mt-1.5 pt-1.5 border-t space-y-0.5 text-left">
                {totais.porTipo.map((t) => (
                  <li key={t.tipo} className="flex items-center justify-between gap-1 text-[10px] leading-tight text-muted-foreground">
                    <span className="truncate">{t.label}</span>
                    <span className="font-semibold text-foreground">{t.qtd}</span>
                  </li>
                ))}
              </ul>
            )}
          </button>
        ))}
      </div>

      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => setEnvioOpen(true)}
      >
        <MessageCircle className="w-4 h-4 mr-2" />
        Enviar mensagem WhatsApp
      </Button>

      <div className="flex flex-col gap-2">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Buscar por nome..."
        />
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            <SelectItem value="pago">Pago</SelectItem>
            <SelectItem value="parcial">Parcial</SelectItem>
            <SelectItem value="pendente">A pagar</SelectItem>
            <SelectItem value="nao_pagas">Não pagas (a pagar + parcial)</SelectItem>
            <SelectItem value="cancelado">Cancelado</SelectItem>
          </SelectContent>
        </Select>
        {tiposDisponiveis.length > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="w-full justify-start font-normal">
                <Filter className="w-4 h-4 mr-2" />
                {filterTipos.length === 0
                  ? "Todos os tipos de participante"
                  : filterTipos
                      .map((t) => tipoInscricaoLabels[t] || t)
                      .join(", ")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-56 p-2" align="start">
              <div className="space-y-1">
                {tiposDisponiveis.map((t) => (
                  <label
                    key={t}
                    className="flex items-center gap-2 px-1 py-1.5 cursor-pointer rounded hover:bg-muted"
                  >
                    <Checkbox
                      checked={filterTipos.includes(t)}
                      onCheckedChange={() =>
                        setFilterTipos((prev) =>
                          prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t],
                        )
                      }
                    />
                    <span className="text-sm">{tipoInscricaoLabels[t] || t}</span>
                  </label>
                ))}
                {filterTipos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilterTipos([])}
                    className="text-xs text-muted-foreground underline px-1 pt-1"
                  >
                    limpar seleção
                  </button>
                )}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>

      {loadingInscricoes ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 text-secondary animate-spin" />
        </div>
      ) : inscricoesFiltradas.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <p className="text-muted-foreground text-sm">Nenhuma inscrição encontrada.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {inscricoesFiltradas.map((i: any) => {
            const status = statusLabels[i.status_pagamento] || { label: i.status_pagamento, variant: "outline" as const };
            return (
              <Card key={i.id}>
                <CardContent className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-sm leading-tight">{i.nome_participante}</p>
                      {i.telefone_contato && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3" />
                          {i.telefone_contato}
                        </p>
                      )}
                      {(i.telefone_emergencia || i.telefone_responsavel) && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <ShieldAlert className="w-3 h-3" />
                          {i.telefone_emergencia || i.telefone_responsavel}
                          {i.nome_responsavel ? ` (${i.nome_responsavel})` : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge variant="outline" className="text-[10px]">
                        {tipoInscricaoLabels[i.tipo_inscricao] || i.tipo_inscricao || "—"}
                      </Badge>
                      <Badge
                        variant={status.variant}
                        className={`text-[10px] ${status.label === "Pago" ? "bg-success text-success-foreground border-transparent hover:bg-success/90" : ""}`}
                      >
                        {status.label}
                      </Badge>
                      {i.lista_espera && (
                        <Badge variant="secondary" className="text-[10px]">Lista de espera</Badge>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {selectedEventId && (
        <EnvioEmergenciaDialog
          open={envioOpen}
          onOpenChange={setEnvioOpen}
          eventoId={selectedEventId}
          eventoTipo="agenda"
          eventoTitulo={selectedEventTitle}
          intervaloMinutos={5}
          lockOrigem
          permitirProgramacao={false}
        />
      )}
    </div>
  );
};
