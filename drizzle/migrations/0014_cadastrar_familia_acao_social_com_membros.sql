ALTER TABLE public.acao_social_familia_membros
  ADD COLUMN IF NOT EXISTS member_id uuid REFERENCES public.members(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS acao_social_familia_membros_member_id_idx
  ON public.acao_social_familia_membros(member_id);

COMMENT ON COLUMN public.acao_social_familia_membros.member_id IS
  'Ficha geral do integrante, quando ele também pertence ao cadastro de membros.';

CREATE OR REPLACE FUNCTION public.cadastrar_familia_acao_social_com_membros(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_familia jsonb := COALESCE(payload->'familia', '{}'::jsonb);
  v_integrantes jsonb := COALESCE(payload->'integrantes', '[]'::jsonb);
  v_novos jsonb := COALESCE(payload->'novos_membros', '[]'::jsonb);
  v_pessoa jsonb;
  v_integrante jsonb;
  v_mapa jsonb := '{}'::jsonb;
  v_familia_id uuid;
  v_responsavel_id uuid;
  v_member_id uuid;
  v_existente_id uuid;
  v_cpf text;
  v_nascimento date;
  v_adulto boolean;
  v_quantidade integer;
  v_criados integer := 0;
BEGIN
  IF NOT public.can_manage_member_requests() THEN
    RAISE EXCEPTION 'Seu perfil não tem permissão para criar membros.';
  END IF;

  IF jsonb_typeof(v_familia) <> 'object'
    OR jsonb_typeof(v_integrantes) <> 'array'
    OR jsonb_typeof(v_novos) <> 'array' THEN
    RAISE EXCEPTION 'Os dados enviados são inválidos.';
  END IF;

  IF NULLIF(BTRIM(v_familia->>'nome_familia'), '') IS NULL THEN
    RAISE EXCEPTION 'Informe o nome do responsável pela família.';
  END IF;

  SELECT COUNT(*) INTO v_quantidade
  FROM jsonb_array_elements(v_novos) AS item(value)
  WHERE COALESCE((item.value->>'responsavel')::boolean, false);

  IF v_quantidade <> 1 THEN
    RAISE EXCEPTION 'Informe exatamente um responsável para criar no cadastro geral.';
  END IF;

  FOR v_pessoa IN SELECT value FROM jsonb_array_elements(v_novos)
  LOOP
    IF NULLIF(BTRIM(v_pessoa->>'full_name'), '') IS NULL
      OR NULLIF(BTRIM(v_pessoa->>'genero'), '') IS NULL
      OR NULLIF(BTRIM(v_pessoa->>'photo_url'), '') IS NULL
      OR NULLIF(BTRIM(v_pessoa->>'address'), '') IS NULL
      OR NULLIF(BTRIM(v_pessoa->>'number'), '') IS NULL
      OR NULLIF(BTRIM(v_pessoa->>'neighborhood'), '') IS NULL
      OR NULLIF(BTRIM(v_pessoa->>'city'), '') IS NULL
      OR NULLIF(BTRIM(v_pessoa->>'state'), '') IS NULL
      OR LENGTH(REGEXP_REPLACE(COALESCE(v_pessoa->>'cep', ''), '\D', '', 'g')) <> 8 THEN
      RAISE EXCEPTION 'Complete os dados pessoais, a foto e o endereço de %.', COALESCE(v_pessoa->>'full_name', 'da pessoa');
    END IF;

    v_cpf := REGEXP_REPLACE(COALESCE(v_pessoa->>'cpf', ''), '\D', '', 'g');
    IF v_cpf !~ '^\d{11}$' THEN
      RAISE EXCEPTION 'Informe um CPF válido para %.', v_pessoa->>'full_name';
    END IF;

    BEGIN
      v_nascimento := (v_pessoa->>'birth_date')::date;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Informe uma data de nascimento válida para %.', v_pessoa->>'full_name';
    END;

    IF v_nascimento IS NULL OR v_nascimento > CURRENT_DATE THEN
      RAISE EXCEPTION 'Informe uma data de nascimento válida para %.', v_pessoa->>'full_name';
    END IF;

    v_adulto := v_nascimento <= (CURRENT_DATE - INTERVAL '12 years')::date;

    IF COALESCE((v_pessoa->>'responsavel')::boolean, false) AND NOT v_adulto THEN
      RAISE EXCEPTION 'O responsável pela família precisa ter 12 anos ou mais.';
    END IF;

    IF v_adulto AND (
      LENGTH(REGEXP_REPLACE(COALESCE(v_pessoa->>'whatsapp', ''), '\D', '', 'g')) < 10
      OR NULLIF(BTRIM(v_pessoa->>'email'), '') IS NULL
      OR NULLIF(BTRIM(v_pessoa->>'estado_civil'), '') IS NULL
    ) THEN
      RAISE EXCEPTION 'Complete WhatsApp, e-mail e estado civil de %.', v_pessoa->>'full_name';
    END IF;

    SELECT COUNT(*) INTO v_quantidade
    FROM jsonb_array_elements(v_novos) AS item(value)
    WHERE REGEXP_REPLACE(COALESCE(item.value->>'cpf', ''), '\D', '', 'g') = v_cpf;

    IF v_quantidade > 1 THEN
      RAISE EXCEPTION 'O mesmo CPF foi informado para mais de uma pessoa.';
    END IF;

    SELECT m.id INTO v_existente_id
    FROM public.members m
    WHERE m.cpf = v_cpf
    LIMIT 1;

    IF v_existente_id IS NOT NULL THEN
      RAISE EXCEPTION 'Já existe uma ficha com o CPF informado para %. Busque e vincule essa pessoa em vez de criar outra.', v_pessoa->>'full_name';
    END IF;

    SELECT m.id INTO v_existente_id
    FROM public.members m
    WHERE COALESCE(m.excluido, false) = false
      AND LOWER(BTRIM(m.full_name)) = LOWER(BTRIM(v_pessoa->>'full_name'))
      AND m.birth_date = v_nascimento
    LIMIT 1;

    IF v_existente_id IS NOT NULL THEN
      RAISE EXCEPTION 'Já existe uma ficha ativa com o mesmo nome e nascimento de %. Busque e vincule essa pessoa em vez de criar outra.', v_pessoa->>'full_name';
    END IF;

    v_existente_id := NULL;
  END LOOP;

  FOR v_pessoa IN SELECT value FROM jsonb_array_elements(v_novos)
  LOOP
    IF COALESCE((v_pessoa->>'responsavel')::boolean, false) THEN
      INSERT INTO public.members (
        full_name, birth_date, cep, address, number, complement, neighborhood,
        city, state, whatsapp, email, photo_url, casa_refugio_id, genero, cpf,
        estado_civil, responsavel_id
      ) VALUES (
        BTRIM(v_pessoa->>'full_name'), (v_pessoa->>'birth_date')::date,
        REGEXP_REPLACE(COALESCE(v_pessoa->>'cep', ''), '\D', '', 'g'),
        NULLIF(BTRIM(v_pessoa->>'address'), ''), NULLIF(BTRIM(v_pessoa->>'number'), ''),
        NULLIF(BTRIM(v_pessoa->>'complement'), ''), NULLIF(BTRIM(v_pessoa->>'neighborhood'), ''),
        NULLIF(BTRIM(v_pessoa->>'city'), ''), UPPER(BTRIM(v_pessoa->>'state')),
        NULLIF(REGEXP_REPLACE(COALESCE(v_pessoa->>'whatsapp', ''), '\D', '', 'g'), ''),
        NULLIF(LOWER(BTRIM(v_pessoa->>'email')), ''), v_pessoa->>'photo_url',
        NULLIF(v_familia->>'casa_refugio_id', '')::uuid, LOWER(v_pessoa->>'genero'),
        REGEXP_REPLACE(v_pessoa->>'cpf', '\D', '', 'g'),
        NULLIF(v_pessoa->>'estado_civil', ''), NULL
      ) RETURNING id INTO v_responsavel_id;

      v_mapa := jsonb_set(v_mapa, ARRAY[v_pessoa->>'key'], to_jsonb(v_responsavel_id::text));
      v_criados := v_criados + 1;
    END IF;
  END LOOP;

  INSERT INTO public.acao_social_familias (
    nome_familia, endereco, numero, complemento, bairro, cidade, estado, cep,
    telefone, whatsapp, email, casa_refugio_id, lider_responsavel_id,
    tipo_ajuda, frequencia_ajuda, observacoes, ativo, responsavel_member_id
  ) VALUES (
    BTRIM(v_familia->>'nome_familia'), NULLIF(BTRIM(v_familia->>'endereco'), ''),
    NULLIF(BTRIM(v_familia->>'numero'), ''), NULLIF(BTRIM(v_familia->>'complemento'), ''),
    NULLIF(BTRIM(v_familia->>'bairro'), ''), NULLIF(BTRIM(v_familia->>'cidade'), ''),
    NULLIF(UPPER(BTRIM(v_familia->>'estado')), ''), NULLIF(BTRIM(v_familia->>'cep'), ''),
    NULLIF(BTRIM(v_familia->>'telefone'), ''), NULLIF(BTRIM(v_familia->>'whatsapp'), ''),
    NULLIF(LOWER(BTRIM(v_familia->>'email')), ''),
    NULLIF(v_familia->>'casa_refugio_id', '')::uuid,
    NULLIF(v_familia->>'lider_responsavel_id', '')::uuid,
    NULLIF(v_familia->>'tipo_ajuda', ''), NULLIF(v_familia->>'frequencia_ajuda', ''),
    NULLIF(v_familia->>'observacoes', ''), COALESCE((v_familia->>'ativo')::boolean, true),
    v_responsavel_id
  ) RETURNING id INTO v_familia_id;

  FOR v_pessoa IN SELECT value FROM jsonb_array_elements(v_novos)
  LOOP
    IF NOT COALESCE((v_pessoa->>'responsavel')::boolean, false) THEN
      v_nascimento := (v_pessoa->>'birth_date')::date;
      v_adulto := v_nascimento <= (CURRENT_DATE - INTERVAL '12 years')::date;

      INSERT INTO public.members (
        full_name, birth_date, cep, address, number, complement, neighborhood,
        city, state, whatsapp, email, photo_url, casa_refugio_id, genero, cpf,
        estado_civil, responsavel_id
      ) VALUES (
        BTRIM(v_pessoa->>'full_name'), v_nascimento,
        REGEXP_REPLACE(COALESCE(v_pessoa->>'cep', ''), '\D', '', 'g'),
        NULLIF(BTRIM(v_pessoa->>'address'), ''), NULLIF(BTRIM(v_pessoa->>'number'), ''),
        NULLIF(BTRIM(v_pessoa->>'complement'), ''), NULLIF(BTRIM(v_pessoa->>'neighborhood'), ''),
        NULLIF(BTRIM(v_pessoa->>'city'), ''), UPPER(BTRIM(v_pessoa->>'state')),
        NULLIF(REGEXP_REPLACE(COALESCE(v_pessoa->>'whatsapp', ''), '\D', '', 'g'), ''),
        NULLIF(LOWER(BTRIM(v_pessoa->>'email')), ''), v_pessoa->>'photo_url',
        NULLIF(v_familia->>'casa_refugio_id', '')::uuid, LOWER(v_pessoa->>'genero'),
        REGEXP_REPLACE(v_pessoa->>'cpf', '\D', '', 'g'),
        CASE WHEN v_adulto THEN NULLIF(v_pessoa->>'estado_civil', '') ELSE 'solteiro' END,
        CASE WHEN v_adulto THEN NULL ELSE v_responsavel_id END
      ) RETURNING id INTO v_member_id;

      v_mapa := jsonb_set(v_mapa, ARRAY[v_pessoa->>'key'], to_jsonb(v_member_id::text));
      v_criados := v_criados + 1;
    END IF;
  END LOOP;

  FOR v_integrante IN SELECT value FROM jsonb_array_elements(v_integrantes)
  LOOP
    IF NULLIF(v_integrante->>'member_id', '') IS NOT NULL THEN
      v_member_id := (v_integrante->>'member_id')::uuid;
      IF NOT EXISTS (
        SELECT 1 FROM public.members m
        WHERE m.id = v_member_id AND COALESCE(m.excluido, false) = false
      ) THEN
        RAISE EXCEPTION 'Um dos membros vinculados não está mais ativo. Atualize a família e tente novamente.';
      END IF;
    ELSE
      v_member_id := NULLIF(v_mapa->>(v_integrante->>'key'), '')::uuid;
      IF v_member_id IS NULL THEN
        RAISE EXCEPTION 'Não foi possível vincular %. Complete os dados dessa pessoa.', v_integrante->>'nome';
      END IF;
    END IF;

    INSERT INTO public.acao_social_familia_membros (
      familia_id, nome, parentesco, data_nascimento, genero, member_id
    ) VALUES (
      v_familia_id, BTRIM(v_integrante->>'nome'), NULLIF(v_integrante->>'parentesco', ''),
      NULLIF(v_integrante->>'data_nascimento', '')::date, NULLIF(v_integrante->>'genero', ''),
      v_member_id
    );

    IF NULLIF(v_integrante->>'member_id', '') IS NULL
      AND NULLIF(v_integrante->>'data_nascimento', '')::date > (CURRENT_DATE - INTERVAL '12 years')::date THEN
      INSERT INTO public.kids_responsaveis (
        crianca_member_id, responsavel_member_id, parentesco, principal, notificar_ausencia
      ) VALUES (
        v_member_id, v_responsavel_id, 'responsavel', true, true
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'familia_id', v_familia_id,
    'responsavel_member_id', v_responsavel_id,
    'membros_criados', v_criados
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.cadastrar_familia_acao_social_com_membros(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cadastrar_familia_acao_social_com_membros(jsonb) TO authenticated;