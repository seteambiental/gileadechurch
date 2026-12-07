-- Executar em uma sessão privilegiada. Todos os dados de teste são revertidos.
BEGIN;
DO $$
DECLARE
  evento_id uuid := gen_random_uuid();
  outro_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.agenda_igreja (id,titulo,data_evento,tipo_evento)
  VALUES (evento_id,'Teste exclusão confraternização','2026-12-11','confraternizacao');
  INSERT INTO public.impacto_eventos (id,titulo,data_inicio,tipo)
  VALUES (evento_id,'Teste exclusão confraternização','2026-12-11','retiro'),
         (outro_id,'Teste evento independente','2026-12-11','retiro');
  DELETE FROM public.agenda_igreja WHERE id=evento_id;
  IF NOT EXISTS (SELECT 1 FROM public.impacto_eventos WHERE id=evento_id AND ativo=false) THEN
    RAISE EXCEPTION 'Evento excluído precisa manter cópia inativa no Impacto';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.impacto_eventos WHERE id=outro_id AND ativo=true) THEN
    RAISE EXCEPTION 'Exclusão não pode afetar evento independente';
  END IF;
END;
$$;
ROLLBACK;