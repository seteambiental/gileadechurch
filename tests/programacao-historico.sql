-- Executar em sessão privilegiada; dados de teste são revertidos.
BEGIN;
DO $$
DECLARE
  evento uuid := gen_random_uuid();
  config uuid := gen_random_uuid();
  log_aviso uuid := gen_random_uuid();
  log_legado uuid := gen_random_uuid();
BEGIN
  INSERT INTO public.evento_emergencia_config
    (id, evento_id, evento_tipo, tipo_mensagem, ativo, enviar_recorrente)
    VALUES (config, evento, 'agenda', 'aviso_importante', false, false);
  INSERT INTO public.emergencia_envios_log
    (id, evento_id, evento_tipo, tipo_envio, telefone_destino, mensagem_enviada, status, config_id)
    VALUES (log_aviso, evento, 'agenda', 'recorrente', '41999990000', 'Aviso de teste', 'enviado', config),
           (log_legado, evento, 'agenda', 'recorrente', '41999990001', 'Emergência legada de teste', 'enviado', NULL);
  DELETE FROM public.evento_emergencia_config WHERE id = config;
  IF NOT EXISTS (SELECT 1 FROM public.emergencia_envios_log
    WHERE id = log_aviso AND config_id IS NULL AND config_original_id = config) THEN
    RAISE EXCEPTION 'Excluir aviso deve preservar a identidade original no histórico';
  END IF;
  UPDATE public.emergencia_envios_log SET status = 'enviado' WHERE id = log_aviso;
  IF EXISTS (SELECT 1 FROM public.emergencia_envios_log
    WHERE id = log_aviso AND config_original_id IS NULL) THEN
    RAISE EXCEPTION 'Atualização do histórico não pode apagar sua origem';
  END IF;
  IF (SELECT count(*) FROM public.emergencia_envios_log
    WHERE evento_id = evento AND config_id IS NULL AND config_original_id IS NULL) <> 1 THEN
    RAISE EXCEPTION 'Somente o registro realmente legado pode bloquear mensagem de emergência';
  END IF;
END;
$$;
ROLLBACK;