CREATE OR REPLACE FUNCTION public.sync_impacto_tipo_to_agenda()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF COALESCE(NEW.tipo_inscricao,'') IS NOT DISTINCT FROM COALESCE(OLD.tipo_inscricao,'')
     AND NEW.nome IS NOT DISTINCT FROM OLD.nome THEN
    RETURN NEW;
  END IF;
  UPDATE public.inscricoes_eventos ie SET
    tipo_inscricao = COALESCE(NEW.tipo_inscricao, ie.tipo_inscricao),
    nome_participante = CASE WHEN NEW.nome IS DISTINCT FROM OLD.nome AND NEW.nome IS NOT NULL THEN NEW.nome ELSE ie.nome_participante END
  WHERE ie.evento_id = NEW.evento_id
    AND (
      (OLD.member_id IS NOT NULL AND ie.member_id = OLD.member_id)
      OR (ie.member_id IS NULL AND lower(trim(ie.nome_participante)) = lower(trim(OLD.nome)))
    )
    AND (ie.tipo_inscricao IS DISTINCT FROM NEW.tipo_inscricao OR (NEW.nome IS DISTINCT FROM OLD.nome AND ie.nome_participante IS DISTINCT FROM NEW.nome));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_impacto_tipo_to_agenda ON public.impacto_inscricoes;
CREATE TRIGGER trg_sync_impacto_tipo_to_agenda
AFTER UPDATE OF tipo_inscricao, nome ON public.impacto_inscricoes
FOR EACH ROW EXECUTE FUNCTION public.sync_impacto_tipo_to_agenda();