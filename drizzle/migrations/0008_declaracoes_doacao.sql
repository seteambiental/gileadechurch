CREATE TABLE public.acao_social_doadores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo_documento text NOT NULL CHECK (tipo_documento IN ('cpf','cnpj')),
  documento text NOT NULL UNIQUE,
  nome text NOT NULL,
  nome_fantasia text,
  member_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
  whatsapp text,
  email text,
  cep text, endereco text, numero text, complemento text, bairro text, cidade text, estado text,
  representante_nome text,
  representante_cpf text,
  representante_whatsapp text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.acao_social_doadores TO authenticated;
GRANT ALL ON public.acao_social_doadores TO service_role;
ALTER TABLE public.acao_social_doadores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Igreja gerencia doadores" ON public.acao_social_doadores FOR ALL TO authenticated
  USING (public.is_church_user()) WITH CHECK (public.is_church_user());
CREATE TRIGGER update_acao_social_doadores_updated_at BEFORE UPDATE ON public.acao_social_doadores
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.acao_social_declaracoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero serial,
  doador_id uuid NOT NULL REFERENCES public.acao_social_doadores(id) ON DELETE RESTRICT,
  unidade text NOT NULL CHECK (unidade IN ('kg','reais')),
  quantidade numeric(12,2) NOT NULL CHECK (quantidade > 0),
  descricao text,
  data_doacao date NOT NULL DEFAULT CURRENT_DATE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.acao_social_declaracoes TO authenticated;
GRANT USAGE ON SEQUENCE public.acao_social_declaracoes_numero_seq TO authenticated;
GRANT ALL ON public.acao_social_declaracoes TO service_role;
ALTER TABLE public.acao_social_declaracoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Igreja gerencia declaracoes" ON public.acao_social_declaracoes FOR ALL TO authenticated
  USING (public.is_church_user()) WITH CHECK (public.is_church_user());
CREATE TRIGGER update_acao_social_declaracoes_updated_at BEFORE UPDATE ON public.acao_social_declaracoes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();