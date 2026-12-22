import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SearchInput } from "@/components/ui/search-input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { formatPhone } from "@/lib/masks";
import { destinatariosSelecionados, type MembroDestinatario } from "@/lib/whatsapp-membros-selecionados";

const TAMANHO_PAGINA = 30;

export default function WhatsappSelecionarMembrosDialog({ open, onOpenChange, onConfirm }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (membros: MembroDestinatario[]) => void;
}) {
  const [busca, setBusca] = useState("");
  const [pagina, setPagina] = useState(0);
  const [selecionados, setSelecionados] = useState<MembroDestinatario[]>([]);
  const termo = busca.replace(/[%_(),]/g, " ").trim();
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["whatsapp-selecionar-membros", termo, pagina],
    enabled: open,
    queryFn: async () => {
      let query = supabase.from("members").select("id, full_name, whatsapp", { count: "exact" })
        .or("excluido.is.null,excluido.eq.false")
        .order("full_name").order("id");
      if (termo) query = query.ilike("full_name", `%${termo}%`);
      // Lê até preencher a página mesmo se o serviço limitar cada resposta.
      const membros: MembroDestinatario[] = [];
      let total = 0;
      while (membros.length < TAMANHO_PAGINA) {
        const inicio = pagina * TAMANHO_PAGINA + membros.length;
        const { data: rows, count, error } = await query.range(inicio, pagina * TAMANHO_PAGINA + TAMANHO_PAGINA - 1);
        if (error) throw error;
        total = count ?? 0;
        membros.push(...(rows ?? []));
        if (!rows?.length || inicio + rows.length >= total) break;
      }
      return { membros, total };
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-xl max-h-[90vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle>Selecionar membros para WhatsApp</DialogTitle>
          <DialogDescription>Busque e marque um ou mais membros. A busca não apaga os nomes já selecionados.</DialogDescription>
        </DialogHeader>
        <SearchInput aria-label="Buscar membros para WhatsApp" placeholder="Buscar pelo nome..." value={busca}
          onChange={value => { setBusca(value); setPagina(0); }} />
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm" aria-live="polite">{selecionados.length} membro(s) selecionado(s)</p>
          <Button variant="ghost" size="sm" disabled={!selecionados.length} onClick={() => setSelecionados([])}>Limpar seleção</Button>
        </div>
        {selecionados.length > 0 && <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
          {selecionados.map(membro => <Button key={membro.id} variant="secondary" size="sm" className="h-auto whitespace-normal text-left"
            aria-label={`Remover ${membro.full_name} da seleção`} onClick={() => setSelecionados(atual => atual.filter(item => item.id !== membro.id))}>
            {membro.full_name} ×
          </Button>)}
        </div>}
        <div className="max-h-72 overflow-y-auto border rounded-md" aria-label="Lista de membros para WhatsApp">
          {isFetching ? <p className="p-4 text-sm">Carregando membros...</p> : isError ? <div className="p-4">
            <p>Não foi possível buscar os membros.</p><Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
          </div> : !data?.membros.length ? <p className="p-4 text-sm">Nenhum membro encontrado.</p> : data.membros.map(membro => (
            <label key={membro.id} className="flex gap-3 items-center p-3 border-b last:border-b-0 cursor-pointer">
              <Checkbox aria-label={`Selecionar ${membro.full_name}`} disabled={!membro.whatsapp?.trim()}
                checked={selecionados.some(item => item.id === membro.id)}
                onCheckedChange={checked => setSelecionados(atual => checked === true
                  ? destinatariosSelecionados([...atual, membro]) : atual.filter(item => item.id !== membro.id))} />
              <span className="min-w-0 break-words"><span className="block text-sm font-medium">{membro.full_name}</span>
                <span className="block text-xs text-muted-foreground">{membro.whatsapp?.trim() ? formatPhone(membro.whatsapp) : "Sem WhatsApp cadastrado"}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" size="sm" disabled={pagina === 0 || isFetching} onClick={() => setPagina(atual => atual - 1)}>Anterior</Button>
          <span className="text-xs text-muted-foreground">Página {pagina + 1}</span>
          <Button variant="outline" size="sm" disabled={isFetching || !data || (pagina + 1) * TAMANHO_PAGINA >= data.total}
            onClick={() => setPagina(atual => atual + 1)}>Próxima</Button>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button disabled={!selecionados.length} onClick={() => onConfirm(destinatariosSelecionados(selecionados))}>Continuar com selecionados</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}