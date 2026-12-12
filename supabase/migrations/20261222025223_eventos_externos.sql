-- Fase 6: registro automático de correos (Outlook) y llamadas (Ring).
--
-- Cada evento se identifica por (origen, identificador_externo), así el mismo
-- correo o llamada nunca se registra dos veces. El deudor se busca por correo o
-- teléfono en formato internacional: si coincide con una cuenta, va a su
-- historial; si no coincide o coincide con varias, va a la bandeja «Sin asignar»
-- (con los candidatos) y un collector la asigna.
--
-- La función solo la llama el servidor (service role) desde la ruta
-- /api/integraciones/eventos; los usuarios no pueden ejecutarla.

create function private.normalizar_contacto(p_contacto text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  t text := btrim(coalesce(p_contacto, ''));
  digitos text;
begin
  if t = '' then
    return null;
  end if;
  if position('@' in t) > 0 then
    return lower(t);
  end if;
  digitos := regexp_replace(t, '\D', '', 'g');
  return case
    when digitos = '' then null
    when length(digitos) = 8 then '+506' || digitos
    when length(digitos) = 11 and left(digitos, 3) = '506' then '+' || digitos
    else '+' || digitos
  end;
end;
$$;

create function public.registrar_evento_externo(
  p_origen        text,
  p_identificador text,
  p_tipo          text,
  p_contacto      text,
  p_fecha         timestamptz,
  p_texto         text default null,
  p_datos         jsonb default '{}'::jsonb,
  p_usuario_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contacto   text := private.normalizar_contacto(p_contacto);
  v_candidatos uuid[];
  v_cuenta     uuid;
  v_autor      uuid;
  v_id         uuid;
begin
  if p_origen not in ('outlook', 'ring') or p_tipo not in ('correo', 'llamada') then
    raise exception 'Origen o tipo no válido.' using errcode = '23514';
  end if;
  if nullif(btrim(p_identificador), '') is null then
    raise exception 'Falta el identificador del evento.' using errcode = '23514';
  end if;

  select coalesce(array_agg(id), '{}') into v_candidatos
    from public.cuenta_cartera
   where v_contacto is not null and (correo = v_contacto or telefono = v_contacto);
  if cardinality(v_candidatos) = 1 then
    v_cuenta := v_candidatos[1];
  end if;

  select id into v_autor from public.profiles
   where lower(email) = lower(btrim(p_usuario_email)) and role in ('admin', 'collector');

  insert into public.actividades (cuenta_id, tipo, canal, texto, autor, fecha, origen, identificador_externo, datos)
  values (v_cuenta, p_tipo, p_tipo, nullif(btrim(p_texto), ''), v_autor, coalesce(p_fecha, now()), p_origen,
          btrim(p_identificador),
          coalesce(p_datos, '{}'::jsonb) || jsonb_build_object('contacto', v_contacto, 'candidatos', to_jsonb(v_candidatos)))
  on conflict (origen, identificador_externo) do nothing
  returning id into v_id;

  if v_id is null then
    return jsonb_build_object('duplicado', true);
  end if;

  if v_cuenta is not null then
    update public.cuenta_cartera
       set ultima_gestion_at = greatest(coalesce(ultima_gestion_at, '-infinity'), coalesce(p_fecha, now()))
     where id = v_cuenta;
  end if;

  return jsonb_build_object('duplicado', false, 'actividad_id', v_id, 'cuenta_id', v_cuenta,
                            'candidatos', cardinality(v_candidatos));
end;
$$;
revoke all on function public.registrar_evento_externo(text, text, text, text, timestamptz, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.registrar_evento_externo(text, text, text, text, timestamptz, text, jsonb, text) to service_role;

-- Desde la bandeja, el equipo solo puede asignar la cuenta de un evento.
revoke update on public.actividades from anon, authenticated;
grant update (cuenta_id) on public.actividades to authenticated;
