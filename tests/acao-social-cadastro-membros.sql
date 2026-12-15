BEGIN;

SELECT set_config(
  'request.jwt.claim.sub',
  COALESCE((SELECT user_id::text FROM public.user_roles WHERE role = 'admin' LIMIT 1), ''),
  true
);

DO $test$
DECLARE
  v_payload jsonb;
  v_resultado jsonb;
  v_familia_id uuid;
  v_responsavel_id uuid;
  v_membro_existente_id uuid;
  v_quantidade integer;
BEGIN
  IF current_setting('request.jwt.claim.sub', true) = '' THEN
    RAISE EXCEPTION 'Teste requer um administrador existente.';
  END IF;

  SELECT id INTO v_membro_existente_id FROM public.members
  WHERE excluido IS NOT TRUE ORDER BY created_at LIMIT 1;
  IF v_membro_existente_id IS NULL THEN
    RAISE EXCEPTION 'Teste requer um membro existente.';
  END IF;

  v_payload := jsonb_build_object(
    'familia', jsonb_build_object(
      'nome_familia', 'TESTE TEMPORARIO MARIA',
      'endereco', 'Rua Temporaria', 'numero', '100', 'complemento', '',
      'bairro', 'Centro', 'cidade', 'Curitiba', 'estado', 'PR', 'cep', '80000-000',
      'telefone', '(41) 99999-0000', 'whatsapp', '(41) 99999-0000',
      'email', 'teste.temporario@example.com', 'casa_refugio_id', null,
      'lider_responsavel_id', null, 'tipo_ajuda', 'Cesta básica',
      'frequencia_ajuda', 'Eventual', 'observacoes', 'Teste revertido', 'ativo', true
    ),
    'integrantes', jsonb_build_array(
      jsonb_build_object(
        'key', 'crianca-teste', 'member_id', null, 'nome', 'TESTE TEMPORARIO ANA',
        'parentesco', 'Filha', 'data_nascimento', '2020-05-10', 'genero', 'Feminino'
      ),
      jsonb_build_object(
        'key', 'membro-existente', 'member_id', v_membro_existente_id,
        'nome', 'Membro já cadastrado', 'parentesco', 'Outro'
      )
    ),
    'novos_membros', jsonb_build_array(
      jsonb_build_object(
        'key', 'responsavel', 'responsavel', true, 'full_name', 'TESTE TEMPORARIO MARIA',
        'birth_date', '1980-01-10', 'genero', 'feminino', 'estado_civil', 'casado',
        'cpf', '99988877711', 'whatsapp', '41999990000', 'email', 'teste.temporario@example.com',
        'cep', '80000000', 'address', 'Rua Temporaria', 'number', '100', 'complement', null,
        'neighborhood', 'Centro', 'city', 'Curitiba', 'state', 'PR',
        'photo_url', 'https://example.com/foto-temporaria.jpg'
      ),
      jsonb_build_object(
        'key', 'crianca-teste', 'responsavel', false, 'full_name', 'TESTE TEMPORARIO ANA',
        'birth_date', '2020-05-10', 'genero', 'feminino', 'estado_civil', 'solteiro',
        'cpf', '99988877722', 'whatsapp', null, 'email', null,
        'cep', '80000000', 'address', 'Rua Temporaria', 'number', '100', 'complement', null,
        'neighborhood', 'Centro', 'city', 'Curitiba', 'state', 'PR',
        'photo_url', 'https://example.com/foto-temporaria-2.jpg'
      )
    )
  );

  SELECT public.cadastrar_familia_acao_social_com_membros(v_payload) INTO v_resultado;
  v_familia_id := (v_resultado->>'familia_id')::uuid;
  v_responsavel_id := (v_resultado->>'responsavel_member_id')::uuid;

  IF (v_resultado->>'membros_criados')::integer <> 2 THEN
    RAISE EXCEPTION 'Quantidade incorreta de fichas criadas: %', v_resultado;
  END IF;

  SELECT COUNT(*) INTO v_quantidade FROM public.acao_social_familia_membros
  WHERE familia_id = v_familia_id AND member_id IS NOT NULL;
  IF v_quantidade <> 2 THEN
    RAISE EXCEPTION 'Integrantes não ficaram vinculados às fichas gerais.';
  END IF;

  SELECT COUNT(*) INTO v_quantidade FROM public.acao_social_familia_membros
  WHERE familia_id = v_familia_id AND member_id = v_membro_existente_id;
  IF v_quantidade <> 1 THEN
    RAISE EXCEPTION 'Membro existente não foi apenas vinculado.';
  END IF;

  SELECT COUNT(*) INTO v_quantidade FROM public.acao_social_familias
  WHERE id = v_familia_id AND responsavel_member_id = v_responsavel_id;
  IF v_quantidade <> 1 THEN
    RAISE EXCEPTION 'Responsável não ficou vinculado à família.';
  END IF;

  SELECT COUNT(*) INTO v_quantidade
  FROM public.kids_responsaveis kr
  JOIN public.members crianca ON crianca.id = kr.crianca_member_id
  WHERE crianca.cpf = '99988877722'
    AND kr.responsavel_member_id = v_responsavel_id
    AND kr.principal = true;
  IF v_quantidade <> 1 THEN
    RAISE EXCEPTION 'Criança não ficou vinculada ao responsável.';
  END IF;

  BEGIN
    PERFORM public.cadastrar_familia_acao_social_com_membros(v_payload);
    RAISE EXCEPTION 'Um CPF já cadastrado foi aceito indevidamente.';
  EXCEPTION
    WHEN OTHERS THEN
      IF SQLERRM NOT LIKE '%Já existe uma ficha com o CPF informado%' THEN
        RAISE;
      END IF;
  END;

  PERFORM set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  BEGIN
    PERFORM public.cadastrar_familia_acao_social_com_membros(v_payload);
    RAISE EXCEPTION 'Uma conta sem permissão conseguiu criar membros.';
  EXCEPTION
    WHEN OTHERS THEN
      IF SQLERRM NOT LIKE '%não tem permissão para criar membros%' THEN
        RAISE;
      END IF;
  END;
END;
$test$;

ROLLBACK;
