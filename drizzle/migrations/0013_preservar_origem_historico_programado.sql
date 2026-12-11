ALTER TABLE public.emergencia_envios_log ADD COLUMN IF NOT EXISTS config_original_id uuid;
UPDATE public.emergencia_envios_log SET config_original_id = config_id WHERE config_id IS NOT NULL AND config_original_id IS NULL;
COMMENT ON COLUMN public.emergencia_envios_log.config_original_id IS 'Identidade original da programação, preservada após exclusão para distinguir histórico programado de emergência legada.';
CREATE OR REPLACE FUNCTION public.preservar_origem_log_programado() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.config_original_id := COALESCE(OLD.config_original_id, OLD.config_id, NEW.config_id);
  ELSE
    NEW.config_original_id := NEW.config_id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.preservar_origem_log_programado() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_preservar_origem_log_programado BEFORE INSERT OR UPDATE ON public.emergencia_envios_log FOR EACH ROW EXECUTE FUNCTION public.preservar_origem_log_programado();