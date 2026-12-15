import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Baby, CheckCircle2, Loader2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CameraPhotoInput } from "@/components/ui/camera-photo-input";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCepLookup } from "@/hooks/useCepLookup";
import { resizeKeepAspect } from "@/lib/image-resize";
import { formatCep, formatCPF, formatPhone } from "@/lib/masks";
import { needsResponsible } from "@/lib/age-utils";
import {
  criarPessoasCadastro,
  errosPessoaCadastro,
  montarPayloadCadastroFamilia,
  validarPessoasCadastro,
  type FamiliaFormParaCadastro,
  type IntegranteFamiliaParaCadastro,
  type PessoaCadastroFamilia,
} from "@/lib/acao-social-cadastro-membros";

interface FamiliaMembrosCadastroDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  familia: FamiliaFormParaCadastro;
  integrantes: IntegranteFamiliaParaCadastro[];
}

function previewDoArquivo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

interface PessoaCamposProps {
  pessoa: PessoaCadastroFamilia;
  mostrarErros: boolean;
  processandoFoto: boolean;
  onChange: (patch: Partial<PessoaCadastroFamilia>) => void;
  onPhoto: (file: File | null) => void;
}

function PessoaCampos({ pessoa, mostrarErros, processandoFoto, onChange, onPhoto }: PessoaCamposProps) {
  const erros = mostrarErros ? errosPessoaCadastro(pessoa) : [];
  const crianca = pessoa.birth_date && needsResponsible(pessoa.birth_date);

  const { isLoading: buscandoCep } = useCepLookup(pessoa.cep, (dados) => {
    onChange({
      address: dados.address || "",
      neighborhood: dados.neighborhood || "",
      city: dados.city || "",
      state: dados.state || "",
    });
  });

  return (
    <div className="space-y-5 pt-2">
      {erros.length > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Revise esta pessoa</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4 space-y-1">
              {erros.map((erro) => <li key={erro}>{erro}</li>)}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col sm:flex-row gap-4 sm:items-center rounded-lg border p-4">
        <Avatar className="h-20 w-20 shrink-0">
          <AvatarImage src={pessoa.photoPreview || undefined} className="object-cover" />
          <AvatarFallback>{pessoa.full_name.trim().slice(0, 1) || "?"}</AvatarFallback>
        </Avatar>
        <div className="space-y-2">
          <Label>Foto *</Label>
          <CameraPhotoInput
            photoPreview={pessoa.photoPreview}
            onPhotoCapture={onPhoto}
            buttonLabel="Foto da pessoa"
          />
          {processandoFoto && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" /> Preparando imagem...
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`${pessoa.key}-nome`}>Nome completo *</Label>
          <Input
            id={`${pessoa.key}-nome`}
            value={pessoa.full_name}
            onChange={(event) => onChange({ full_name: event.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label>Data de nascimento *</Label>
          <DateInput
            value={pessoa.birth_date}
            onChange={(birth_date) => onChange({ birth_date, estado_civil: needsResponsible(birth_date) ? "solteiro" : pessoa.estado_civil })}
          />
        </div>
        <div className="space-y-2">
          <Label>Gênero *</Label>
          <Select value={pessoa.genero} onValueChange={(genero) => onChange({ genero })}>
            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="masculino">Masculino</SelectItem>
              <SelectItem value="feminino">Feminino</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${pessoa.key}-cpf`}>CPF *</Label>
          <Input
            id={`${pessoa.key}-cpf`}
            inputMode="numeric"
            maxLength={14}
            placeholder="000.000.000-00"
            value={pessoa.cpf}
            onChange={(event) => onChange({ cpf: formatCPF(event.target.value) })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${pessoa.key}-whatsapp`}>WhatsApp {adultoOuVazio(pessoa) && "*"}</Label>
          <Input
            id={`${pessoa.key}-whatsapp`}
            inputMode="tel"
            maxLength={16}
            placeholder="(00) 00000-0000"
            value={pessoa.whatsapp}
            onChange={(event) => onChange({ whatsapp: formatPhone(event.target.value) })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${pessoa.key}-email`}>E-mail {adultoOuVazio(pessoa) && "*"}</Label>
          <Input
            id={`${pessoa.key}-email`}
            type="email"
            placeholder="email@exemplo.com"
            value={pessoa.email}
            onChange={(event) => onChange({ email: event.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label>Estado civil {adultoOuVazio(pessoa) && "*"}</Label>
          {crianca ? (
            <Input value="Solteiro(a) — automático para crianças" disabled />
          ) : (
            <Select value={pessoa.estado_civil} onValueChange={(estado_civil) => onChange({ estado_civil })}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="solteiro">Solteiro(a)</SelectItem>
                <SelectItem value="casado">Casado(a)</SelectItem>
                <SelectItem value="uniao_estavel">União Estável</SelectItem>
                <SelectItem value="viuvo">Viúvo(a)</SelectItem>
                <SelectItem value="divorciado">Divorciado(a)</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {crianca && (
        <Alert>
          <Baby className="h-4 w-4" />
          <AlertDescription>
            Esta criança será vinculada automaticamente ao responsável pela família.
          </AlertDescription>
        </Alert>
      )}

      <div className="space-y-4">
        <h4 className="font-medium">Endereço</h4>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor={`${pessoa.key}-cep`}>CEP *</Label>
            <div className="relative">
              <Input
                id={`${pessoa.key}-cep`}
                inputMode="numeric"
                maxLength={9}
                placeholder="00000-000"
                value={pessoa.cep}
                onChange={(event) => onChange({ cep: formatCep(event.target.value) })}
              />
              {buscandoCep && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin" />}
            </div>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor={`${pessoa.key}-endereco`}>Endereço *</Label>
            <Input
              id={`${pessoa.key}-endereco`}
              value={pessoa.address}
              onChange={(event) => onChange({ address: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${pessoa.key}-numero`}>Número *</Label>
            <Input
              id={`${pessoa.key}-numero`}
              value={pessoa.number}
              onChange={(event) => onChange({ number: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${pessoa.key}-complemento`}>Complemento</Label>
            <Input
              id={`${pessoa.key}-complemento`}
              value={pessoa.complement}
              onChange={(event) => onChange({ complement: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${pessoa.key}-bairro`}>Bairro *</Label>
            <Input
              id={`${pessoa.key}-bairro`}
              value={pessoa.neighborhood}
              onChange={(event) => onChange({ neighborhood: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${pessoa.key}-cidade`}>Cidade *</Label>
            <Input
              id={`${pessoa.key}-cidade`}
              value={pessoa.city}
              onChange={(event) => onChange({ city: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${pessoa.key}-estado`}>Estado *</Label>
            <Input
              id={`${pessoa.key}-estado`}
              maxLength={2}
              placeholder="PR"
              value={pessoa.state}
              onChange={(event) => onChange({ state: event.target.value.toUpperCase() })}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function adultoOuVazio(pessoa: PessoaCadastroFamilia) {
  return !pessoa.birth_date || !needsResponsible(pessoa.birth_date);
}

export function FamiliaMembrosCadastroDialog({
  open,
  onOpenChange,
  onSaved,
  familia,
  integrantes,
}: FamiliaMembrosCadastroDialogProps) {
  const queryClient = useQueryClient();
  const [pessoas, setPessoas] = useState<PessoaCadastroFamilia[]>(() =>
    criarPessoasCadastro(familia, integrantes),
  );
  const [pessoaAtiva, setPessoaAtiva] = useState("responsavel");
  const [mostrarErros, setMostrarErros] = useState(false);
  const [processandoFoto, setProcessandoFoto] = useState<string | null>(null);
  const jaCadastrados = integrantes.filter((integrante) => integrante.member_id).length;

  const atualizarPessoa = (key: string, patch: Partial<PessoaCadastroFamilia>) => {
    setPessoas((atuais) => atuais.map((pessoa) => pessoa.key === key ? { ...pessoa, ...patch } : pessoa));
  };

  const atualizarFoto = async (key: string, file: File | null) => {
    if (!file) {
      atualizarPessoa(key, { photoFile: null, photoPreview: null });
      return;
    }
    setProcessandoFoto(key);
    try {
      const otimizada = await resizeKeepAspect(file, 1200);
      const preview = await previewDoArquivo(otimizada.file);
      atualizarPessoa(key, { photoFile: otimizada.file, photoPreview: preview });
    } catch {
      toast.error("Não foi possível preparar a foto. Tente outra imagem.");
    } finally {
      setProcessandoFoto(null);
    }
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const validacao = validarPessoasCadastro(pessoas);
      if (validacao.length > 0) throw new Error(validacao[0].erros[0]);
      const enviados: string[] = [];
      const fotos: Record<string, string> = {};

      try {
        for (const pessoa of pessoas) {
          const path = `acao-social/${crypto.randomUUID()}.jpg`;
          const { error } = await supabase.storage
            .from("member-photos")
            .upload(path, pessoa.photoFile!, { contentType: "image/jpeg" });
          if (error) throw new Error(error.message);
          enviados.push(path);
          fotos[pessoa.key] = supabase.storage.from("member-photos").getPublicUrl(path).data.publicUrl;
        }

        const payload = montarPayloadCadastroFamilia(familia, integrantes, pessoas, fotos);
        const { data, error } = await supabase.rpc(
          "cadastrar_familia_acao_social_com_membros",
          { payload },
        );
        if (error) throw new Error(error.message);
        if (!(data as any)?.success) throw new Error("O cadastro não foi confirmado.");
        return data as { membros_criados: number };
      } catch (error) {
        if (enviados.length > 0) {
          await supabase.storage.from("member-photos").remove(enviados);
        }
        throw error;
      }
    },
    onSuccess: (resultado) => {
      queryClient.invalidateQueries({ queryKey: ["acao_social_familias"] });
      queryClient.invalidateQueries({ queryKey: ["acao_social_familia_membros_count"] });
      queryClient.invalidateQueries({ queryKey: ["acao_social_familia_membros_summary"] });
      queryClient.invalidateQueries({ queryKey: ["members"] });
      queryClient.invalidateQueries({ queryKey: ["acao_social_responsavel_search"] });
      queryClient.invalidateQueries({ queryKey: ["members_familia_search"] });
      toast.success("Família salva e cadastro geral criado", {
        description: `${resultado.membros_criados} ${resultado.membros_criados === 1 ? "pessoa foi cadastrada" : "pessoas foram cadastradas"}.`,
      });
      onSaved();
    },
    onError: (error) => {
      toast.error("Não foi possível concluir o cadastro", {
        description: error instanceof Error ? error.message : String(error),
      });
    },
  });

  const confirmar = () => {
    const validacao = validarPessoasCadastro(pessoas);
    if (validacao.length > 0) {
      setMostrarErros(true);
      setPessoaAtiva(validacao[0].key);
      toast.error(validacao[0].erros[0]);
      return;
    }
    mutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(valor) => !mutation.isPending && onOpenChange(valor)}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-4xl max-h-[92vh] overflow-hidden p-0">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" /> Completar cadastro da família
          </DialogTitle>
          <DialogDescription>
            Complete os dados de cada pessoa externa. A família e as fichas gerais serão salvas juntas.
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-y-auto max-h-[calc(92vh-170px)] px-6 py-4">
          <Alert className="mb-4">
            <Users className="h-4 w-4" />
            <AlertDescription>
              {jaCadastrados > 0
                ? `${jaCadastrados} ${jaCadastrados === 1 ? "pessoa já cadastrada será apenas vinculada" : "pessoas já cadastradas serão apenas vinculadas"}, sem duplicar fichas.`
                : "Somente as pessoas externas serão cadastradas no cadastro geral."}
            </AlertDescription>
          </Alert>

          <Accordion type="single" collapsible value={pessoaAtiva} onValueChange={setPessoaAtiva} className="space-y-3">
            {pessoas.map((pessoa) => {
              const completa = errosPessoaCadastro(pessoa).length === 0;
              return (
                <AccordionItem key={pessoa.key} value={pessoa.key} className="rounded-lg border px-4">
                  <AccordionTrigger className="hover:no-underline">
                    <div className="flex flex-1 flex-wrap items-center gap-2 pr-3 text-left">
                      <span className="font-medium">{pessoa.full_name || "Pessoa sem nome"}</span>
                      <Badge variant="outline">{pessoa.parentesco}</Badge>
                      {completa ? (
                        <Badge className="gap-1 bg-green-600 hover:bg-green-600">
                          <CheckCircle2 className="h-3 w-3" /> Completo
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Preencher</Badge>
                      )}
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    <PessoaCampos
                      pessoa={pessoa}
                      mostrarErros={mostrarErros}
                      processandoFoto={processandoFoto === pessoa.key}
                      onChange={(patch) => atualizarPessoa(pessoa.key, patch)}
                      onPhoto={(file) => atualizarFoto(pessoa.key, file)}
                    />
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t bg-background px-6 py-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
            Voltar
          </Button>
          <Button type="button" onClick={confirmar} disabled={mutation.isPending || processandoFoto !== null}>
            {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mutation.isPending
              ? "Salvando família e membros..."
              : `Salvar família e criar ${pessoas.length} ${pessoas.length === 1 ? "membro" : "membros"}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
