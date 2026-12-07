CREATE OR REPLACE FUNCTION public.inativar_impacto_ao_excluir_agenda()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.impacto_eventos SET ativo = false WHERE id = OLD.id;
  RETURN OLD;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.inativar_impacto_ao_excluir_agenda() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_inativar_impacto_ao_excluir_agenda
AFTER DELETE ON public.agenda_igreja
FOR EACH ROW EXECUTE FUNCTION public.inativar_impacto_ao_excluir_agenda();