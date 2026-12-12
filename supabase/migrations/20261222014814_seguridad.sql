-- Seguridad de cuentas y accesos por rol (documento de requerimientos,
-- «Accesos por rol» y «Seguridad de las cuentas»).
--
--  * Usuarios activos/inactivos: un usuario desactivado pierde el acceso a
--    los datos de inmediato (todas las políticas pasan por private.is_staff /
--    private.is_admin, que exigen activo = true) sin borrar su historial.
--  * Collectors ven todas las cuentas, con un ajuste listo para limitarlo a las
--    asignadas (configuracion.collectors_ven_todas).
--  * Permisos de escritura por rol aplicados en el servidor.
--  * Auditoría de estados, montos, pagos, permisos y asignaciones.
--  * Comprobantes y documentos privados (solo con sesión de staff).
--  * Elimina cuenta_cartera.etapa, que ya no usa el código desplegado.

-- ---------------------------------------------------------------------------
-- Funciones de permisos en un esquema que la API no expone
-- ---------------------------------------------------------------------------

create schema if not exists private;
grant usage on schema private to authenticated;

alter table public.profiles add column activo boolean not null default true;

create table public.configuracion (
  clave text primary key,
  valor jsonb not null,
  descripcion text
);
insert into public.configuracion (clave, valor, descripcion) values
  ('collectors_ven_todas', 'true',
   'Si es true, cada collector ve todas las cuentas; si es false, solo las asignadas a él.');

create function private.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and activo
  );
$$;

create function private.is_staff()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'collector') and activo
  );
$$;

-- ¿El usuario actual puede ver una cuenta asignada a `collector`?
create function private.puede_ver_cuenta(collector uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select private.is_admin()
      or (private.is_staff()
          and (coalesce((select (valor)::boolean from public.configuracion
                         where clave = 'collectors_ven_todas'), true)
               or collector = auth.uid()));
$$;

revoke all on function private.is_admin(), private.is_staff(), private.puede_ver_cuenta(uuid) from public, anon;
grant execute on function private.is_admin(), private.is_staff(), private.puede_ver_cuenta(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Políticas: se reemplazan las anteriores (dueño por user_id) por roles
-- ---------------------------------------------------------------------------

do $$
declare p record;
begin
  for p in
    select tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('cuenta_cartera', 'acuerdos', 'historial_pagos', 'tareas', 'profiles',
                        'estados_cuenta', 'cuenta_estado_historial')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- cuenta_cartera: ver/editar staff; crear y eliminar solo admin.
create policy cuenta_cartera_select on public.cuenta_cartera
  for select to authenticated using (private.puede_ver_cuenta(user_id));
create policy cuenta_cartera_insert on public.cuenta_cartera
  for insert to authenticated with check (private.is_admin());
create policy cuenta_cartera_update on public.cuenta_cartera
  for update to authenticated
  using (private.puede_ver_cuenta(user_id)) with check (private.is_staff());
create policy cuenta_cartera_delete on public.cuenta_cartera
  for delete to authenticated using (private.is_admin());

-- Solo un admin asigna cuentas a collectors.
create function public.cuenta_cartera_solo_admin_asigna()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.user_id is distinct from old.user_id
     and auth.uid() is not null and not private.is_admin() then
    raise exception 'Solo un admin puede asignar cuentas a collectors.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger cuenta_cartera_solo_admin_asigna
  before update on public.cuenta_cartera
  for each row execute function public.cuenta_cartera_solo_admin_asigna();

-- acuerdos: staff; cada quien crea a su nombre; elimina el admin o quien lo creó.
create policy acuerdos_select on public.acuerdos
  for select to authenticated using (private.is_staff());
create policy acuerdos_insert on public.acuerdos
  for insert to authenticated with check (private.is_staff() and user_id = auth.uid());
create policy acuerdos_update on public.acuerdos
  for update to authenticated using (private.is_staff()) with check (private.is_staff());
create policy acuerdos_delete on public.acuerdos
  for delete to authenticated using (private.is_admin() or (private.is_staff() and user_id = auth.uid()));

-- historial_pagos: staff registra a su nombre; solo admin modifica (anula).
create policy historial_pagos_select on public.historial_pagos
  for select to authenticated using (private.is_staff());
create policy historial_pagos_insert on public.historial_pagos
  for insert to authenticated with check (private.is_staff() and user_id = auth.uid());
create policy historial_pagos_update on public.historial_pagos
  for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy historial_pagos_delete on public.historial_pagos
  for delete to authenticated using (private.is_admin());

-- tareas: personales del staff.
create policy tareas_own on public.tareas
  for all to authenticated
  using (private.is_staff() and user_id = auth.uid())
  with check (private.is_staff() and user_id = auth.uid());

-- profiles: cada quien ve el suyo; el staff ve a todos (nombres de autores);
-- solo admin cambia roles o activa/desactiva.
create policy profiles_select on public.profiles
  for select to authenticated using (id = auth.uid() or private.is_staff());
create policy profiles_insert on public.profiles
  for insert to authenticated with check (id = auth.uid() or private.is_admin());
create policy profiles_update on public.profiles
  for update to authenticated using (private.is_admin()) with check (private.is_admin());

-- estados_cuenta e historial: mismas reglas, con las funciones nuevas.
create policy estados_cuenta_select on public.estados_cuenta
  for select to authenticated using (true);
create policy estados_cuenta_admin_insert on public.estados_cuenta
  for insert to authenticated with check (private.is_admin());
create policy estados_cuenta_admin_update on public.estados_cuenta
  for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy cuenta_estado_historial_select on public.cuenta_estado_historial
  for select to authenticated
  using (exists (select 1 from public.cuenta_cartera c where c.id = cuenta_id));

-- configuracion: el staff la lee, el admin la cambia.
alter table public.configuracion enable row level security;
create policy configuracion_select on public.configuracion
  for select to authenticated using (private.is_staff());
create policy configuracion_update on public.configuracion
  for update to authenticated using (private.is_admin()) with check (private.is_admin());

-- ---------------------------------------------------------------------------
-- Funciones existentes: pasan a usar private.* y se cierra su ejecución pública
-- ---------------------------------------------------------------------------

create or replace function public.cuenta_cartera_reglas_estado()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  automatico boolean := false;
begin
  if coalesce(old.saldo_vencido, 0) > 0 and coalesce(new.saldo_vencido, 0) <= 0 then
    new.estado := 'pagada';
    automatico := true;
  end if;

  if new.estado is distinct from old.estado and not automatico then
    if old.estado = 'cliente_fallecido'
       and auth.uid() is not null
       and not private.is_admin() then
      raise exception 'Solo un admin puede sacar una cuenta de «Cliente fallecido».'
        using errcode = '42501';
    end if;
    if not exists (select 1 from public.estados_cuenta where clave = new.estado and activo) then
      raise exception 'El estado «%» no existe o está inactivo.', new.estado
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.get_rendimiento_collectors()
returns table (
  collector_id uuid, nombre text, email text, total_cuentas bigint,
  monto_cartera numeric, cuentas_riesgo bigint, acuerdos_activos bigint,
  monto_recuperado numeric, facturas_subidas bigint
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not private.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  return query
  select
    p.id, p.nombre, p.email,
    coalesce(cc.total_cuentas, 0), coalesce(cc.monto_cartera, 0), coalesce(cc.cuentas_riesgo, 0),
    coalesce(ac.acuerdos_activos, 0), coalesce(hp.monto_recuperado, 0), coalesce(hp.facturas_subidas, 0)
  from public.profiles p
  left join (
    select user_id, count(*) as total_cuentas, sum(saldo_vencido) as monto_cartera,
      count(*) filter (where estado = 'escalacion_legal') as cuentas_riesgo
    from public.cuenta_cartera group by user_id
  ) cc on cc.user_id = p.id
  left join (
    select user_id, count(*) as acuerdos_activos from public.acuerdos group by user_id
  ) ac on ac.user_id = p.id
  left join (
    select user_id, sum(monto) as monto_recuperado,
      count(*) filter (where factura_url is not null) as facturas_subidas
    from public.historial_pagos group by user_id
  ) hp on hp.user_id = p.id
  where p.role = 'collector';
end;
$$;

drop function public.is_admin();

revoke execute on function public.get_rendimiento_collectors() from public, anon;
grant execute on function public.get_rendimiento_collectors() to authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
revoke execute on function public.cuenta_cartera_solo_admin_asigna() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Auditoría: quién cambió estados, montos, pagos, permisos y asignaciones
-- ---------------------------------------------------------------------------

create table public.auditoria (
  id          bigint generated always as identity primary key,
  tabla       text not null,
  registro_id text not null,
  accion      text not null check (accion in ('INSERT', 'UPDATE', 'DELETE')),
  antes       jsonb,
  despues     jsonb,
  usuario     uuid default auth.uid(),
  fecha       timestamptz not null default now()
);
create index auditoria_registro_idx on public.auditoria (tabla, registro_id, fecha desc);
create index auditoria_fecha_idx on public.auditoria (fecha desc);

alter table public.auditoria enable row level security;
create policy auditoria_select on public.auditoria
  for select to authenticated using (private.is_admin());
-- Sin políticas de escritura: solo la escriben los triggers.

-- Registra las columnas indicadas en TG_ARGV (todas si no se indican).
create function private.auditar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  viejo jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  nuevo jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  antes jsonb := '{}';
  despues jsonb := '{}';
  col text;
begin
  if tg_nargs = 0 then
    antes := viejo;
    despues := nuevo;
  else
    foreach col in array tg_argv loop
      if tg_op <> 'UPDATE' or (viejo -> col) is distinct from (nuevo -> col) then
        if viejo is not null then antes := antes || jsonb_build_object(col, viejo -> col); end if;
        if nuevo is not null then despues := despues || jsonb_build_object(col, nuevo -> col); end if;
      end if;
    end loop;
    if tg_op = 'UPDATE' and antes = '{}' then
      return null;
    end if;
  end if;

  insert into public.auditoria (tabla, registro_id, accion, antes, despues)
  values (tg_table_name,
          coalesce(nuevo ->> 'id', viejo ->> 'id', nuevo ->> 'clave', viejo ->> 'clave'), tg_op,
          nullif(antes, '{}'), nullif(despues, '{}'));
  return null;
end;
$$;
revoke all on function private.auditar() from public, anon, authenticated;

create trigger auditar_cuenta_cartera
  after insert or update or delete on public.cuenta_cartera
  for each row execute function private.auditar('estado', 'saldo_vencido', 'user_id', 'cliente', 'telefono');
create trigger auditar_historial_pagos
  after insert or update or delete on public.historial_pagos
  for each row execute function private.auditar();
create trigger auditar_profiles
  after insert or update or delete on public.profiles
  for each row execute function private.auditar('role', 'activo', 'email');
create trigger auditar_estados_cuenta
  after insert or update on public.estados_cuenta
  for each row execute function private.auditar();
create trigger auditar_configuracion
  after update on public.configuracion
  for each row execute function private.auditar('valor');

-- ---------------------------------------------------------------------------
-- Archivos privados: comprobantes (facturas) y documentos, solo staff
-- ---------------------------------------------------------------------------

update storage.buckets
   set public = false,
       file_size_limit = 10485760,
       allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png']
 where id = 'facturas';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy archivos_staff_select on storage.objects
  for select to authenticated
  using (bucket_id in ('facturas', 'documentos') and private.is_staff());
create policy archivos_staff_insert on storage.objects
  for insert to authenticated
  with check (bucket_id in ('facturas', 'documentos') and private.is_staff());
create policy archivos_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id in ('facturas', 'documentos') and private.is_admin());

-- ---------------------------------------------------------------------------
-- etapa ya no la usa el código desplegado (reemplazada por estado)
-- ---------------------------------------------------------------------------

alter table public.cuenta_cartera drop column etapa;
