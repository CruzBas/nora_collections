-- Fase 4: clientes (empresas que asignan cartera) y portal del cliente.
--
-- Ojo con el nombre: cuenta_cartera.cliente guarda el nombre del DEUDOR (columna
-- histórica). La empresa es public.clientes, enlazada por cuenta_cartera.cliente_id.

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------
create table public.clientes (
  id                uuid primary key default gen_random_uuid(),
  nombre            text not null unique check (btrim(nombre) <> ''),
  identificacion    text,
  contacto_nombre   text,
  contacto_correo   text,
  contacto_telefono text,
  activo            boolean not null default true,
  created_at        timestamptz not null default now()
);

alter table public.clientes enable row level security;

insert into public.clientes (nombre) values ('Dias Verdes S.A.');

-- Cada cuenta pertenece a un cliente. Las 19 cuentas actuales son de Dias Verdes.
alter table public.cuenta_cartera add column cliente_id uuid references public.clientes(id);
update public.cuenta_cartera
   set cliente_id = (select id from public.clientes where nombre = 'Dias Verdes S.A.')
 where cliente_id is null;
alter table public.cuenta_cartera alter column cliente_id set not null;
create index cuenta_cartera_cliente_id_idx on public.cuenta_cartera (cliente_id);

-- ---------------------------------------------------------------------------
-- Rol cliente: un usuario cliente está ligado a exactamente un cliente.
-- ---------------------------------------------------------------------------
alter table public.profiles add column cliente_id uuid references public.clientes(id);
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'collector', 'cliente'));
alter table public.profiles add constraint profiles_cliente_check
  check ((role = 'cliente') = (cliente_id is not null));
create index profiles_cliente_id_idx on public.profiles (cliente_id);

-- El cliente del usuario actual (null si no es un usuario cliente activo).
create or replace function private.cliente_actual()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select cliente_id from public.profiles
   where id = auth.uid() and role = 'cliente' and activo;
$$;
revoke all on function private.cliente_actual() from public, anon;
grant execute on function private.cliente_actual() to authenticated;

-- El perfil nace con el rol que puso el servidor en app_metadata (solo la
-- service role puede escribirlo), así no hay un instante en que un usuario
-- cliente o admin exista como collector.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_rol text := coalesce(new.raw_app_meta_data ->> 'rol', 'collector');
begin
  if v_rol not in ('admin', 'collector', 'cliente') then
    v_rol := 'collector';
  end if;
  insert into public.profiles (id, email, role, cliente_id)
  values (new.id, new.email, v_rol,
          case when v_rol = 'cliente' then (new.raw_app_meta_data ->> 'cliente_id')::uuid end)
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Los perfiles los crea solo el trigger (security definer) o un admin.
drop policy profiles_insert on public.profiles;
create policy profiles_insert on public.profiles
  for insert to authenticated with check (private.is_admin());

-- ---------------------------------------------------------------------------
-- RLS de clientes: el equipo ve los datos de contacto (sin comisiones, que
-- viven aparte y solo para admin); el cliente ve únicamente su propia fila.
-- ---------------------------------------------------------------------------
create policy clientes_select on public.clientes
  for select to authenticated
  using (private.is_staff() or id = private.cliente_actual());
create policy clientes_insert on public.clientes
  for insert to authenticated with check (private.is_admin());
create policy clientes_update on public.clientes
  for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy clientes_delete on public.clientes
  for delete to authenticated using (private.is_admin());

-- Auditoría
create trigger auditar_clientes
  after insert or update or delete on public.clientes
  for each row execute function private.auditar();

drop trigger auditar_profiles on public.profiles;
create trigger auditar_profiles
  after insert or update or delete on public.profiles
  for each row execute function private.auditar('role', 'activo', 'email', 'cliente_id');

drop trigger auditar_cuenta_cartera on public.cuenta_cartera;
create trigger auditar_cuenta_cartera
  after insert or update or delete on public.cuenta_cartera
  for each row execute function private.auditar('estado', 'saldo_vencido', 'user_id', 'cliente', 'telefono', 'cliente_id');

-- ---------------------------------------------------------------------------
-- Portal: solo totales, nunca la lista de cuentas.
-- Un usuario cliente siempre recibe los de su propio cliente (el parámetro se
-- ignora); un admin puede pasar p_cliente para ver el portal de un cliente.
-- ---------------------------------------------------------------------------
create or replace function public.portal_resumen(p_cliente uuid default null)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_cliente uuid;
  v_nombre  text;
begin
  if p_cliente is not null and private.is_admin() then
    v_cliente := p_cliente;
  else
    v_cliente := private.cliente_actual();
  end if;

  if v_cliente is null then
    raise exception 'Sin acceso al portal' using errcode = '42501';
  end if;

  select nombre into v_nombre from public.clientes where id = v_cliente;
  if v_nombre is null then
    raise exception 'Cliente no encontrado' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'cliente', v_nombre,
    'actualizado', now(),
    -- Cartera activa (todo menos «Pagada»), por moneda: nunca se suman monedas.
    'monedas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'moneda', moneda,
               'total', total,
               'cuentas', cuentas,
               'negociacion_monto', neg_monto,
               'negociacion_cuentas', neg_cuentas) order by moneda)
        from (select moneda,
                     sum(saldo_vencido) as total,
                     count(*) as cuentas,
                     coalesce(sum(saldo_vencido) filter (where estado = 'en_negociacion'), 0) as neg_monto,
                     count(*) filter (where estado = 'en_negociacion') as neg_cuentas
                from public.cuenta_cartera
               where cliente_id = v_cliente and estado <> 'pagada'
               group by moneda) t), '[]'::jsonb),
    'por_estado', coalesce((
      select jsonb_agg(jsonb_build_object(
               'estado', clave, 'nombre', nombre, 'moneda', moneda,
               'monto', monto, 'cuentas', cuentas) order by orden, moneda)
        from (select e.clave, e.nombre, e.orden, c.moneda,
                     sum(c.saldo_vencido) as monto, count(*) as cuentas
                from public.cuenta_cartera c
                join public.estados_cuenta e on e.clave = c.estado
               where c.cliente_id = v_cliente
               group by e.clave, e.nombre, e.orden, c.moneda) t), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.portal_resumen(uuid) from public, anon;
grant execute on function public.portal_resumen(uuid) to authenticated;
