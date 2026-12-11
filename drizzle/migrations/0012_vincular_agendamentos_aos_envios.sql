ALTER TABLE public.emergencia_envios_log
  ADD COLUMN IF NOT EXISTS config_id uuid NULL REFERENCES public.evento_emergencia_config(id) ON DELETE SET NULL;

ALTER TABLE public.comunicacao_fila
  ADD COLUMN IF NOT EXISTS config_id uuid NULL REFERENCES public.evento_emergencia_config(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS emergencia_envios_log_config_enviado_idx
  ON public.emergencia_envios_log (config_id, enviado_em DESC);

CREATE INDEX IF NOT EXISTS comunicacao_fila_config_idx
  ON public.comunicacao_fila (config_id);

COMMENT ON COLUMN public.emergencia_envios_log.config_id IS 'Configuração de mensagem programada que originou este registro.';
COMMENT ON COLUMN public.comunicacao_fila.config_id IS 'Configuração de mensagem programada que originou este item da fila.';