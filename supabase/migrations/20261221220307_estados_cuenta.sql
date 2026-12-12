-- Fase 2: los 11 estados de cuenta.
--
-- Migración aditiva: cuenta_cartera.etapa se conserva porque la versión
-- desplegada todavía la lee y escribe. Se elimina en una migración posterior,
-- cuando el frontend que usa `estado` esté en producción.
--
-- Nota: las 4 migraciones anteriores (add_owner_rls_policies, etc.) existen
-- solo en Supabase; esta es la primera guardada en el repositorio.

-- ---------------------------------------------------------------------------
-- Catálogo de estados (los admin agregan estados sin cambiar código)
-- ---------------------------------------------------------------------------

create table public.estados_cuenta (
  clave       text primary key check (clave ~ '^[a-z0-9_]+$'),
  nombre      text not null unique check (length(trim(nombre)) > 0),
  descripcion text,
  orden       integer not null default 1000,
  activo      boolean not null default true,
  -- Los estados del sistema los usan las reglas automáticas y las métricas:
  -- no se desactivan ni cambian de clave. Su nombre y descripción sí se editan.
  es_sistema  boolean not null default false,
  created_at  timestamptz not null default now()
);

insert into public.estados_cuenta (clave, nombre, descripcion, orden, es_sistema) values
  ('nueva',             'Nueva',                  'Cuenta cargada que nadie ha gestionado',                 10, true),
  ('sin_contacto',      'Sin contacto',           'Se intentó y no hubo respuesta',                         20, true),
  ('contactado',        'Contactado',             'Se habló con el deudor, sin acuerdo todavía',            30, true),
  ('en_negociacion',    'En negociación',         'Se está conversando monto, plazo o descuento',           40, true),
  ('acuerdo_pago',      'Acuerdo de pago',        'Hay un plan de cuotas vigente',                          50, true),
  ('numero_no_existe',  'Número no existe',       'El teléfono registrado no es válido',                    60, true),
  ('numero_bloqueado',  'Número bloqueado',       'El deudor bloqueó el número de NÖRA',                    70, true),
  ('fuera_del_pais',    'Cliente fuera del país', 'Confirmado que vive fuera de Costa Rica',                80, true),
  ('cliente_fallecido', 'Cliente fallecido',      'Se detienen las gestiones hasta que un admin la revise', 90, true),
  ('escalacion_legal',  'Escalación legal',       'El caso pasa a abogados',                               100, true),
  ('pagada',            'Pagada',                 'Saldo en cero; sale de la cartera activa',              110, true);

-- Protege la clave y los estados del sistema. Los estados que agrega un admin
-- nunca son del sistema.
create function public.estados_cuenta_proteger()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.es_sistema := false;
    return new;
  end if;

  if new.clave <> old.clave then
    raise exception 'La clave de un estado no se puede cambiar.' using errcode = '23514';
  end if;
  if old.es_sistema and (not new.es_sistema or not new.activo) then
    raise exception 'Los estados del sistema no se pueden desactivar.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger estados_cuenta_proteger
  before insert or update on public.estados_cuenta
  for each row execute function public.estados_cuenta_proteger();

alter table public.estados_cuenta enable row level security;

create policy estados_cuenta_select on public.estados_cuenta
  for select to authenticated using (true);
create policy estados_cuenta_admin_insert on public.estados_cuenta
  for insert to authenticated with check (public.is_admin());
create policy estados_cuenta_admin_update on public.estados_cuenta
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
-- Sin política de DELETE: un estado se desactiva, no se borra.

-- ---------------------------------------------------------------------------
-- Estado de cada cuenta (las 19 cuentas actuales no tienen etapa: quedan en Nueva)
-- ---------------------------------------------------------------------------

alter table public.cuenta_cartera
  add column estado text not null default 'nueva'
    references public.estados_cuenta (clave);

create index cuenta_cartera_estado_idx on public.cuenta_cartera (estado);

-- Reglas de estado, aplicadas en el servidor:
--  * un pago que deja el saldo en cero pasa la cuenta a «Pagada»;
--  * solo un admin saca una cuenta de «Cliente fallecido»;
--  * no se puede asignar un estado inactivo.
create function public.cuenta_cartera_reglas_estado()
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
       and not public.is_admin() then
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

create trigger cuenta_cartera_reglas_estado
  before update on public.cuenta_cartera
  for each row execute function public.cuenta_cartera_reglas_estado();

-- ---------------------------------------------------------------------------
-- Historial: quién cambió el estado, cuándo y cuál era el anterior
-- ---------------------------------------------------------------------------

create table public.cuenta_estado_historial (
  id              uuid primary key default gen_random_uuid(),
  cuenta_id       uuid not null references public.cuenta_cartera (id) on delete cascade,
  estado_anterior text references public.estados_cuenta (clave),
  estado_nuevo    text not null references public.estados_cuenta (clave),
  cambiado_por    uuid references auth.users (id) on delete set null,
  cambiado_en     timestamptz not null default now()
);

create index cuenta_estado_historial_cuenta_idx
  on public.cuenta_estado_historial (cuenta_id, cambiado_en desc);

-- Lo escribe solo el trigger (SECURITY DEFINER): no hay política de INSERT.
-- Trigger por fila sin lista de columnas, para registrar también los cambios
-- que hace cuenta_cartera_reglas_estado (p. ej. «Pagada» tras un pago).
create function public.cuenta_cartera_registrar_estado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.cuenta_estado_historial (cuenta_id, estado_anterior, estado_nuevo, cambiado_por)
  values (new.id, old.estado, new.estado, auth.uid());
  return null;
end;
$$;

create trigger cuenta_cartera_registrar_estado
  after update on public.cuenta_cartera
  for each row
  when (old.estado is distinct from new.estado)
  execute function public.cuenta_cartera_registrar_estado();

alter table public.cuenta_estado_historial enable row level security;

-- Cada quien ve el historial de las cuentas que puede ver (se apoya en el RLS
-- de cuenta_cartera).
create policy cuenta_estado_historial_select on public.cuenta_estado_historial
  for select to authenticated
  using (exists (select 1 from public.cuenta_cartera c where c.id = cuenta_id));

-- ---------------------------------------------------------------------------
-- Acuerdos ligados a su cuenta: guardar un acuerdo la pasa a «Acuerdo de pago»
-- ---------------------------------------------------------------------------

alter table public.acuerdos
  add column cuenta_id uuid references public.cuenta_cartera (id) on delete set null;

create index acuerdos_cuenta_id_idx on public.acuerdos (cuenta_id);

-- SECURITY DEFINER porque la cuenta puede no pertenecer a quien guarda el
-- acuerdo (las 19 cuentas actuales no tienen collector). No toca cuentas
-- pagadas ni de deudores fallecidos.
create function public.acuerdos_marcar_cuenta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.cuenta_id is not null then
    update public.cuenta_cartera
       set estado = 'acuerdo_pago'
     where id = new.cuenta_id
       and estado not in ('acuerdo_pago', 'pagada', 'cliente_fallecido');
  end if;
  return null;
end;
$$;

create trigger acuerdos_marcar_cuenta
  after insert on public.acuerdos
  for each row execute function public.acuerdos_marcar_cuenta();

revoke execute on function public.estados_cuenta_proteger() from public, anon, authenticated;
revoke execute on function public.cuenta_cartera_reglas_estado() from public, anon, authenticated;
revoke execute on function public.cuenta_cartera_registrar_estado() from public, anon, authenticated;
revoke execute on function public.acuerdos_marcar_cuenta() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rendimiento por collector: «en riesgo» pasa de etapa Pre-legal a
-- estado «Escalación legal».
-- ---------------------------------------------------------------------------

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
  if not public.is_admin() then
    raise exception 'No autorizado';
  end if;

  return query
  select
    p.id,
    p.nombre,
    p.email,
    coalesce(cc.total_cuentas, 0),
    coalesce(cc.monto_cartera, 0),
    coalesce(cc.cuentas_riesgo, 0),
    coalesce(ac.acuerdos_activos, 0),
    coalesce(hp.monto_recuperado, 0),
    coalesce(hp.facturas_subidas, 0)
  from public.profiles p
  left join (
    select user_id, count(*) as total_cuentas, sum(saldo_vencido) as monto_cartera,
      count(*) filter (where estado = 'escalacion_legal') as cuentas_riesgo
    from public.cuenta_cartera
    group by user_id
  ) cc on cc.user_id = p.id
  left join (
    select user_id, count(*) as acuerdos_activos
    from public.acuerdos
    group by user_id
  ) ac on ac.user_id = p.id
  left join (
    select user_id, sum(monto) as monto_recuperado,
      count(*) filter (where factura_url is not null) as facturas_subidas
    from public.historial_pagos
    group by user_id
  ) hp on hp.user_id = p.id
  where p.role = 'collector';
end;
$$;
