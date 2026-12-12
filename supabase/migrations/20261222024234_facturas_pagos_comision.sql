-- Fase 5: facturas, pagos aplicados a facturas y comisión.
--
-- Reglas:
--  * El saldo de una cuenta es la suma de los saldos de sus facturas; nadie lo
--    escribe a mano. Las cuentas actuales reciben una factura «SALDO-INICIAL»
--    (sin vencimiento) por su saldo exacto; al cargar las facturas reales, éstas
--    la reemplazan y los pagos que tenía se vuelven a aplicar.
--  * La mora sale del vencimiento de la factura más antigua con saldo
--    (cuenta_cartera.vencimiento_pendiente); sin vencimiento es «Sin fecha».
--  * Un pago se registra y aplica en una sola transacción (registrar_pago).
--  * La comisión = monto aplicado × tasa del cliente según el tramo de la factura
--    el día del pago. La tasa queda fija; si falta el vencimiento o la tasa queda
--    «por definir» y se calcula sola al completar el dato.
--  * Tasas y comisiones viven en tablas que solo un admin puede leer.

alter function private.hoy() set search_path = '';

-- ---------------------------------------------------------------------------
-- Columnas de cuenta y pago (las tablas de pagos y acuerdos están vacías y
-- ult_pago / dias_mora no tienen datos)
-- ---------------------------------------------------------------------------
alter table public.cuenta_cartera alter column ult_pago type date using nullif(ult_pago, '')::date;
alter table public.cuenta_cartera drop column dias_mora;
alter table public.cuenta_cartera add column vencimiento_pendiente date;

alter table public.historial_pagos alter column fecha_pago type date using nullif(fecha_pago, '')::date;
alter table public.historial_pagos
  alter column fecha_pago set not null,
  alter column monto set not null,
  alter column cuenta_id set not null,
  alter column user_id set default auth.uid(),
  add constraint historial_pagos_monto_positivo check (monto > 0),
  add column moneda text not null default 'CRC' check (moneda in ('CRC', 'USD')),
  add column metodo text check (metodo in ('transferencia', 'sinpe', 'deposito', 'efectivo', 'tarjeta', 'cheque', 'otro')),
  add column referencia text,
  add column estado_previo text references public.estados_cuenta(clave),
  add column anulado boolean not null default false,
  add column anulado_por uuid references auth.users(id),
  add column anulado_en timestamptz,
  add column motivo_anulacion text,
  add column aplicaciones_anuladas jsonb;
create index historial_pagos_cuenta_idx on public.historial_pagos (cuenta_id);
create index historial_pagos_fecha_idx on public.historial_pagos (fecha_pago);

-- Los pagos solo se escriben con registrar_pago / anular_pago.
drop policy historial_pagos_insert on public.historial_pagos;
drop policy historial_pagos_update on public.historial_pagos;
drop policy historial_pagos_delete on public.historial_pagos;
drop policy historial_pagos_select on public.historial_pagos;
create policy historial_pagos_select on public.historial_pagos
  for select to authenticated
  using (private.is_staff() and exists (select 1 from public.cuenta_cartera c where c.id = historial_pagos.cuenta_id));
revoke insert, update, delete on public.historial_pagos from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Facturas
-- ---------------------------------------------------------------------------
create table public.facturas (
  id               uuid primary key default gen_random_uuid(),
  cuenta_id        uuid not null references public.cuenta_cartera(id) on delete cascade,
  numero           text not null check (btrim(numero) <> ''),
  vencimiento      date,
  monto            numeric(14, 2) not null check (monto > 0),
  saldo            numeric(14, 2) not null check (saldo >= 0),
  es_saldo_inicial boolean not null default false,
  creado_por       uuid default auth.uid() references auth.users(id),
  created_at       timestamptz not null default now(),
  unique (cuenta_id, numero),
  check (saldo <= monto)
);
create index facturas_cuenta_idx on public.facturas (cuenta_id);
alter table public.facturas enable row level security;

create policy facturas_select on public.facturas
  for select to authenticated
  using (private.is_staff() and exists (select 1 from public.cuenta_cartera c where c.id = facturas.cuenta_id));
-- El equipo completa vencimientos; número y monto solo un admin (trigger).
create policy facturas_update on public.facturas
  for update to authenticated
  using (private.is_staff() and exists (select 1 from public.cuenta_cartera c where c.id = facturas.cuenta_id))
  with check (private.is_staff());
create policy facturas_delete on public.facturas
  for delete to authenticated using (private.is_admin());

revoke all on public.facturas from anon, authenticated;
grant select, delete on public.facturas to authenticated;
grant update (vencimiento, numero, monto) on public.facturas to authenticated;

create function public.facturas_reglas()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.numero := btrim(new.numero);
    new.saldo := new.monto;
    return new;
  end if;

  if (new.numero is distinct from old.numero or new.monto is distinct from old.monto)
     and auth.uid() is not null and not private.is_admin() then
    raise exception 'Solo un admin puede cambiar el número o el monto de una factura.' using errcode = '42501';
  end if;
  new.numero := btrim(new.numero);
  if new.monto is distinct from old.monto then
    new.saldo := old.saldo + (new.monto - old.monto);
    if new.saldo < 0 then
      raise exception 'La factura ya tiene % aplicado en pagos; el monto no puede ser menor.', old.monto - old.saldo
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger facturas_reglas
  before insert or update on public.facturas
  for each row execute function public.facturas_reglas();

-- Saldo, mora y último pago de la cuenta, siempre calculados.
create function private.recalcular_cuenta(p_cuenta uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('nora.recalculo', '1', true);
  update public.cuenta_cartera c
     set saldo_vencido = coalesce((select sum(f.saldo) from public.facturas f where f.cuenta_id = c.id), 0),
         vencimiento_pendiente = (select min(f.vencimiento) from public.facturas f
                                   where f.cuenta_id = c.id and f.saldo > 0),
         ult_pago = (select max(p.fecha_pago) from public.historial_pagos p
                      where p.cuenta_id = c.id and not p.anulado)
   where c.id = p_cuenta;
  perform set_config('nora.recalculo', '', true);
end;
$$;
revoke all on function private.recalcular_cuenta(uuid) from public, anon, authenticated;

create function private.facturas_recalcular()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform private.recalcular_cuenta(coalesce(new.cuenta_id, old.cuenta_id));
  return null;
end;
$$;
revoke all on function private.facturas_recalcular() from public, anon, authenticated;
create trigger facturas_recalcular
  after insert or update or delete on public.facturas
  for each row execute function private.facturas_recalcular();

-- Nadie escribe saldo, mora ni último pago a mano; la moneda no cambia si ya hay facturas.
create function public.cuenta_cartera_saldo_calculado()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.saldo_vencido is distinct from old.saldo_vencido
      or new.vencimiento_pendiente is distinct from old.vencimiento_pendiente
      or new.ult_pago is distinct from old.ult_pago)
     and coalesce(current_setting('nora.recalculo', true), '') <> '1' then
    raise exception 'El saldo, la mora y el último pago se calculan con las facturas y los pagos.'
      using errcode = '42501';
  end if;
  if new.moneda is distinct from old.moneda
     and exists (select 1 from public.facturas where cuenta_id = new.id) then
    raise exception 'No se puede cambiar la moneda de una cuenta que ya tiene facturas.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.cuenta_cartera_saldo_calculado() from public, anon, authenticated;
create trigger cuenta_cartera_saldo_calculado
  before update on public.cuenta_cartera
  for each row execute function public.cuenta_cartera_saldo_calculado();

-- Una cuenta nueva con saldo nace con su factura de saldo inicial.
create function private.cuenta_saldo_inicial()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.saldo_vencido, 0) > 0 then
    insert into public.facturas (cuenta_id, numero, monto, es_saldo_inicial)
    values (new.id, 'SALDO-INICIAL', new.saldo_vencido, true);
  else
    perform private.recalcular_cuenta(new.id);
  end if;
  return null;
end;
$$;
revoke all on function private.cuenta_saldo_inicial() from public, anon, authenticated;
create trigger cuenta_cartera_saldo_inicial
  after insert on public.cuenta_cartera
  for each row execute function private.cuenta_saldo_inicial();

-- ---------------------------------------------------------------------------
-- Aplicaciones de pago a facturas (visibles al equipo, sin comisión)
-- ---------------------------------------------------------------------------
create table public.pago_aplicaciones (
  id         uuid primary key default gen_random_uuid(),
  pago_id    uuid not null references public.historial_pagos(id) on delete cascade,
  factura_id uuid not null references public.facturas(id),
  monto      numeric(14, 2) not null check (monto > 0),
  created_at timestamptz not null default now()
);
create index pago_aplicaciones_pago_idx on public.pago_aplicaciones (pago_id);
create index pago_aplicaciones_factura_idx on public.pago_aplicaciones (factura_id);
alter table public.pago_aplicaciones enable row level security;
create policy pago_aplicaciones_select on public.pago_aplicaciones
  for select to authenticated
  using (private.is_staff() and exists (select 1 from public.historial_pagos p where p.id = pago_aplicaciones.pago_id));
revoke all on public.pago_aplicaciones from anon, authenticated;
grant select on public.pago_aplicaciones to authenticated;

-- ---------------------------------------------------------------------------
-- Comisión: tasas por tramo y comisiones calculadas. Solo admin.
-- ---------------------------------------------------------------------------
create table public.comision_tramos (
  id         uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  tramo      text not null check (tramo in ('por_vencer', '1_30', '31_60', '61_90', 'mas_90')),
  tasa       numeric(6, 3) not null check (tasa >= 0 and tasa <= 100),
  unique (cliente_id, tramo)
);
alter table public.comision_tramos enable row level security;
create policy comision_tramos_admin on public.comision_tramos
  for all to authenticated using (private.is_admin()) with check (private.is_admin());
revoke all on public.comision_tramos from anon;

create table public.comisiones (
  aplicacion_id uuid primary key references public.pago_aplicaciones(id) on delete cascade,
  tramo         text,
  tasa          numeric(6, 3),
  monto         numeric(14, 2),
  estado        text not null check (estado in ('calculada', 'por_definir')),
  motivo        text check (motivo in ('sin_vencimiento', 'sin_tasa')),
  calculado_en  timestamptz not null default now()
);
alter table public.comisiones enable row level security;
create policy comisiones_select on public.comisiones
  for select to authenticated using (private.is_admin());
revoke all on public.comisiones from anon, authenticated;
grant select on public.comisiones to authenticated;

create trigger auditar_facturas
  after insert or update or delete on public.facturas
  for each row execute function private.auditar('numero', 'vencimiento', 'monto');
create trigger auditar_comision_tramos
  after insert or update or delete on public.comision_tramos
  for each row execute function private.auditar();

create function private.tramo(p_dias integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_dias <= 0  then 'por_vencer'
    when p_dias <= 30 then '1_30'
    when p_dias <= 60 then '31_60'
    when p_dias <= 90 then '61_90'
    else 'mas_90'
  end;
$$;

-- Calcula la comisión de una aplicación. Una comisión ya calculada no cambia.
create function private.calcular_comision(p_aplicacion uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a      record;
  v_tramo text;
  v_tasa  numeric;
begin
  if exists (select 1 from public.comisiones where aplicacion_id = p_aplicacion and estado = 'calculada') then
    return;
  end if;

  select ap.monto, p.fecha_pago, f.vencimiento, c.cliente_id
    into a
    from public.pago_aplicaciones ap
    join public.historial_pagos p on p.id = ap.pago_id
    join public.facturas f on f.id = ap.factura_id
    join public.cuenta_cartera c on c.id = f.cuenta_id
   where ap.id = p_aplicacion;
  if not found then
    return;
  end if;

  if a.vencimiento is null then
    insert into public.comisiones (aplicacion_id, estado, motivo)
    values (p_aplicacion, 'por_definir', 'sin_vencimiento')
    on conflict (aplicacion_id) do update
      set estado = 'por_definir', motivo = 'sin_vencimiento', tramo = null, tasa = null, monto = null, calculado_en = now();
    return;
  end if;

  v_tramo := private.tramo(a.fecha_pago - a.vencimiento);
  select tasa into v_tasa from public.comision_tramos where cliente_id = a.cliente_id and tramo = v_tramo;

  if v_tasa is null then
    insert into public.comisiones (aplicacion_id, tramo, estado, motivo)
    values (p_aplicacion, v_tramo, 'por_definir', 'sin_tasa')
    on conflict (aplicacion_id) do update
      set estado = 'por_definir', motivo = 'sin_tasa', tramo = v_tramo, tasa = null, monto = null, calculado_en = now();
  else
    insert into public.comisiones (aplicacion_id, tramo, tasa, monto, estado)
    values (p_aplicacion, v_tramo, v_tasa, round(a.monto * v_tasa / 100, 2), 'calculada')
    on conflict (aplicacion_id) do update
      set estado = 'calculada', motivo = null, tramo = v_tramo, tasa = v_tasa,
          monto = round(a.monto * v_tasa / 100, 2), calculado_en = now();
  end if;
end;
$$;
revoke all on function private.calcular_comision(uuid) from public, anon, authenticated;

-- Al completar un vencimiento o una tasa, se calculan las comisiones pendientes.
create function private.recalcular_por_vencimiento()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  for r in select ap.id from public.pago_aplicaciones ap
             join public.comisiones co on co.aplicacion_id = ap.id and co.estado = 'por_definir'
            where ap.factura_id = new.id
  loop
    perform private.calcular_comision(r.id);
  end loop;
  return null;
end;
$$;
revoke all on function private.recalcular_por_vencimiento() from public, anon, authenticated;
create trigger facturas_recalcular_comision
  after update of vencimiento on public.facturas
  for each row when (old.vencimiento is distinct from new.vencimiento)
  execute function private.recalcular_por_vencimiento();

create function private.recalcular_por_tasa()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  for r in select ap.id from public.pago_aplicaciones ap
             join public.comisiones co on co.aplicacion_id = ap.id and co.estado = 'por_definir'
             join public.facturas f on f.id = ap.factura_id
             join public.cuenta_cartera c on c.id = f.cuenta_id
            where c.cliente_id = new.cliente_id
  loop
    perform private.calcular_comision(r.id);
  end loop;
  return null;
end;
$$;
revoke all on function private.recalcular_por_tasa() from public, anon, authenticated;
create trigger comision_tramos_recalcular
  after insert or update on public.comision_tramos
  for each row execute function private.recalcular_por_tasa();

-- ---------------------------------------------------------------------------
-- Aplicar un monto a las facturas abiertas de una cuenta: primero las elegidas,
-- luego de la más antigua a la más nueva. Devuelve lo que no se pudo aplicar.
-- ---------------------------------------------------------------------------
create function private.aplicar_pago(p_pago uuid, p_cuenta uuid, p_monto numeric, p_facturas uuid[])
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resto  numeric := p_monto;
  f        record;
  v_aplica numeric;
  v_ap     uuid;
begin
  for f in
    select id, saldo from public.facturas
     where cuenta_id = p_cuenta and saldo > 0
     order by coalesce(array_position(p_facturas, id), 2147483647), vencimiento nulls last, created_at, numero
     for update
  loop
    exit when v_resto <= 0;
    v_aplica := least(f.saldo, v_resto);
    update public.facturas set saldo = saldo - v_aplica where id = f.id;
    insert into public.pago_aplicaciones (pago_id, factura_id, monto)
    values (p_pago, f.id, v_aplica) returning id into v_ap;
    perform private.calcular_comision(v_ap);
    v_resto := v_resto - v_aplica;
  end loop;
  return v_resto;
end;
$$;
revoke all on function private.aplicar_pago(uuid, uuid, numeric, uuid[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- registrar_pago: el equipo registra un pago; no devuelve nada de comisión.
-- ---------------------------------------------------------------------------
create function public.registrar_pago(
  p_cuenta      uuid,
  p_monto       numeric,
  p_fecha       date,
  p_moneda      text,
  p_metodo      text,
  p_referencia  text default null,
  p_comprobante text default null,
  p_facturas    uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c        record;
  v_pago   uuid;
  v_resto  numeric;
  v_nueva  record;
begin
  if not private.is_staff() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  select id, user_id, saldo_vencido, moneda, estado into c
    from public.cuenta_cartera where id = p_cuenta for update;
  if not found or not private.puede_ver_cuenta(c.user_id) then
    raise exception 'Cuenta no encontrada' using errcode = 'P0002';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto debe ser mayor que cero.' using errcode = '23514';
  end if;
  if p_moneda is distinct from c.moneda then
    raise exception 'La cuenta está en %; el pago debe ser en la misma moneda.', c.moneda using errcode = '23514';
  end if;
  if p_fecha is null or p_fecha > private.hoy() then
    raise exception 'La fecha del pago no puede ser futura.' using errcode = '23514';
  end if;
  if p_monto > c.saldo_vencido then
    raise exception 'El pago supera el saldo de la cuenta (%).', c.saldo_vencido using errcode = '23514';
  end if;

  insert into public.historial_pagos (user_id, cuenta_id, monto, fecha_pago, moneda, metodo, referencia, factura_url)
  values (auth.uid(), p_cuenta, p_monto, p_fecha, p_moneda, p_metodo,
          nullif(btrim(p_referencia), ''), nullif(p_comprobante, ''))
  returning id into v_pago;

  v_resto := private.aplicar_pago(v_pago, p_cuenta, p_monto, p_facturas);
  if v_resto > 0 then
    raise exception 'No hay facturas con saldo suficiente para aplicar el pago.' using errcode = '23514';
  end if;

  perform private.recalcular_cuenta(p_cuenta);

  select saldo_vencido, estado, ult_pago into v_nueva from public.cuenta_cartera where id = p_cuenta;
  if v_nueva.estado = 'pagada' and c.estado <> 'pagada' then
    update public.historial_pagos set estado_previo = c.estado where id = v_pago;
  end if;

  -- La promesa pendiente más próxima que este pago cubre queda cumplida.
  update public.promesas_pago set estado = 'cumplida'
   where id = (select id from public.promesas_pago
                where cuenta_id = p_cuenta and estado = 'pendiente' and monto <= p_monto
                order by fecha limit 1);

  return jsonb_build_object('pago_id', v_pago, 'saldo', v_nueva.saldo_vencido,
                            'estado', v_nueva.estado, 'ult_pago', v_nueva.ult_pago);
end;
$$;
revoke all on function public.registrar_pago(uuid, numeric, date, text, text, text, text, uuid[]) from public, anon;
grant execute on function public.registrar_pago(uuid, numeric, date, text, text, text, text, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- anular_pago: solo admin. Devuelve el saldo a las facturas y, si el pago había
-- dejado la cuenta en «Pagada», la regresa al estado que tenía.
-- ---------------------------------------------------------------------------
create function public.anular_pago(p_pago uuid, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p        record;
  v_detalle jsonb;
  v_cuenta record;
begin
  if not private.is_admin() then
    raise exception 'Solo un admin puede anular pagos.' using errcode = '42501';
  end if;
  if nullif(btrim(p_motivo), '') is null then
    raise exception 'Escribe el motivo de la anulación.' using errcode = '23514';
  end if;

  select * into p from public.historial_pagos where id = p_pago for update;
  if not found then
    raise exception 'Pago no encontrado' using errcode = 'P0002';
  end if;
  if p.anulado then
    raise exception 'El pago ya estaba anulado.' using errcode = '23514';
  end if;
  perform 1 from public.cuenta_cartera where id = p.cuenta_id for update;

  select coalesce(jsonb_agg(jsonb_build_object('factura_id', factura_id, 'monto', monto)), '[]'::jsonb)
    into v_detalle from public.pago_aplicaciones where pago_id = p_pago;

  update public.facturas f
     set saldo = f.saldo + ap.monto
    from public.pago_aplicaciones ap
   where ap.pago_id = p_pago and ap.factura_id = f.id;
  delete from public.pago_aplicaciones where pago_id = p_pago;

  update public.historial_pagos
     set anulado = true, anulado_por = auth.uid(), anulado_en = now(),
         motivo_anulacion = btrim(p_motivo), aplicaciones_anuladas = v_detalle
   where id = p_pago;

  perform private.recalcular_cuenta(p.cuenta_id);

  select saldo_vencido, estado into v_cuenta from public.cuenta_cartera where id = p.cuenta_id;
  if v_cuenta.estado = 'pagada' and v_cuenta.saldo_vencido > 0 then
    update public.cuenta_cartera
       set estado = coalesce(p.estado_previo,
                             (select estado_anterior from public.cuenta_estado_historial
                               where cuenta_id = p.cuenta_id and estado_nuevo = 'pagada'
                               order by cambiado_en desc limit 1),
                             'contactado')
     where id = p.cuenta_id;
  end if;

  return jsonb_build_object('pago_id', p_pago, 'cuenta_id', p.cuenta_id);
end;
$$;
revoke all on function public.anular_pago(uuid, text) from public, anon;
grant execute on function public.anular_pago(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- cargar_facturas: solo admin. p_filas = [{cuenta_id, numero, vencimiento, monto}].
-- Las facturas reales reemplazan la factura de saldo inicial y sus pagos se
-- vuelven a aplicar. Si el saldo de alguna cuenta cambia y no se confirmó,
-- no guarda nada y devuelve las diferencias para que un admin las confirme.
-- ---------------------------------------------------------------------------
create function public.cargar_facturas(p_filas jsonb, p_confirmar_diferencias boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cuenta      uuid;
  v_dif         jsonb := '[]'::jsonb;
  v_actual      numeric;
  v_nuevo       numeric;
  v_inicial     record;
  v_otros       numeric;
  v_suma        numeric;
  v_fila        jsonb;
  v_ap          record;
  v_resto       numeric;
  v_total       integer := 0;
begin
  if not private.is_admin() then
    raise exception 'Solo un admin puede cargar facturas.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_filas) <> 'array' or jsonb_array_length(p_filas) = 0 then
    raise exception 'No hay facturas para cargar.' using errcode = '23514';
  end if;

  -- Validación de filas
  for v_fila in select * from jsonb_array_elements(p_filas) loop
    if nullif(btrim(v_fila ->> 'numero'), '') is null then
      raise exception 'Hay una factura sin número.' using errcode = '23514';
    end if;
    if coalesce((v_fila ->> 'monto')::numeric, 0) <= 0 then
      raise exception 'La factura % no tiene un monto válido.', v_fila ->> 'numero' using errcode = '23514';
    end if;
    if not exists (select 1 from public.cuenta_cartera where id = (v_fila ->> 'cuenta_id')::uuid) then
      raise exception 'La factura % no tiene una cuenta válida.', v_fila ->> 'numero' using errcode = '23514';
    end if;
    if exists (select 1 from public.facturas
                where cuenta_id = (v_fila ->> 'cuenta_id')::uuid and numero = btrim(v_fila ->> 'numero')) then
      raise exception 'La factura % ya está cargada en esa cuenta.', v_fila ->> 'numero' using errcode = '23505';
    end if;
  end loop;
  if (select count(*) from jsonb_array_elements(p_filas))
     <> (select count(distinct ((e ->> 'cuenta_id') || '|' || btrim(e ->> 'numero'))) from jsonb_array_elements(p_filas) e) then
    raise exception 'La misma factura viene repetida en la carga.' using errcode = '23505';
  end if;

  -- Diferencias de saldo por cuenta
  for v_cuenta in select distinct (e ->> 'cuenta_id')::uuid from jsonb_array_elements(p_filas) e loop
    select saldo_vencido into v_actual from public.cuenta_cartera where id = v_cuenta for update;
    select id, monto, saldo into v_inicial from public.facturas where cuenta_id = v_cuenta and es_saldo_inicial;
    select coalesce(sum(saldo), 0) into v_otros from public.facturas where cuenta_id = v_cuenta and not es_saldo_inicial;
    select sum((e ->> 'monto')::numeric) into v_suma
      from jsonb_array_elements(p_filas) e where (e ->> 'cuenta_id')::uuid = v_cuenta;
    if v_inicial.id is not null then
      v_nuevo := v_otros + v_suma - (v_inicial.monto - v_inicial.saldo);
    else
      v_nuevo := v_actual + v_suma;
    end if;
    if v_nuevo < 0 then
      raise exception 'Los pagos ya registrados superan las facturas nuevas en una cuenta.' using errcode = '23514';
    end if;
    if v_inicial.id is not null and v_nuevo <> v_actual then
      v_dif := v_dif || jsonb_build_object(
        'cuenta_id', v_cuenta,
        'deudor', (select cliente from public.cuenta_cartera where id = v_cuenta),
        'saldo_actual', v_actual, 'saldo_nuevo', v_nuevo);
    end if;
  end loop;

  if jsonb_array_length(v_dif) > 0 and not p_confirmar_diferencias then
    return jsonb_build_object('guardado', false, 'diferencias', v_dif);
  end if;

  -- Guardar
  insert into public.facturas (cuenta_id, numero, vencimiento, monto)
  select (e ->> 'cuenta_id')::uuid, btrim(e ->> 'numero'),
         nullif(e ->> 'vencimiento', '')::date, (e ->> 'monto')::numeric
    from jsonb_array_elements(p_filas) e;
  get diagnostics v_total = row_count;

  for v_cuenta in select distinct (e ->> 'cuenta_id')::uuid from jsonb_array_elements(p_filas) e loop
    select id into v_inicial from public.facturas where cuenta_id = v_cuenta and es_saldo_inicial;
    if v_inicial.id is not null then
      -- Los pagos aplicados al saldo inicial pasan a las facturas reales; el
      -- saldo inicial queda en cero para que no vuelva a recibir pagos.
      update public.facturas set saldo = 0 where id = v_inicial.id;
      for v_ap in
        select ap.id, ap.pago_id, ap.monto from public.pago_aplicaciones ap
          join public.historial_pagos p on p.id = ap.pago_id
         where ap.factura_id = v_inicial.id
         order by p.fecha_pago, p.created_at
      loop
        delete from public.pago_aplicaciones where id = v_ap.id;
        v_resto := private.aplicar_pago(v_ap.pago_id, v_cuenta, v_ap.monto, null);
        if v_resto > 0 then
          raise exception 'Los pagos ya registrados superan las facturas nuevas en una cuenta.' using errcode = '23514';
        end if;
      end loop;
      delete from public.facturas where id = v_inicial.id;
    end if;
    perform private.recalcular_cuenta(v_cuenta);
  end loop;

  return jsonb_build_object('guardado', true, 'facturas', v_total, 'diferencias', v_dif);
end;
$$;
revoke all on function public.cargar_facturas(jsonb, boolean) from public, anon;
grant execute on function public.cargar_facturas(jsonb, boolean) to authenticated;

-- Recalcula, a pedido de un admin, todas las comisiones por definir.
create function public.recalcular_comisiones()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  n integer := 0;
begin
  if not private.is_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  for r in select aplicacion_id from public.comisiones where estado = 'por_definir' loop
    perform private.calcular_comision(r.aplicacion_id);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.recalcular_comisiones() from public, anon;
grant execute on function public.recalcular_comisiones() to authenticated;

-- ---------------------------------------------------------------------------
-- Datos actuales: cada cuenta con saldo recibe su factura de saldo inicial.
-- La cartera debe seguir sumando lo mismo.
-- ---------------------------------------------------------------------------
do $$
declare
  v_antes numeric := (select coalesce(sum(saldo_vencido), 0) from public.cuenta_cartera);
  v_despues numeric;
begin
  insert into public.facturas (cuenta_id, numero, monto, es_saldo_inicial)
  select id, 'SALDO-INICIAL', saldo_vencido, true
    from public.cuenta_cartera where saldo_vencido > 0;

  v_despues := (select coalesce(sum(saldo_vencido), 0) from public.cuenta_cartera);
  if v_despues <> v_antes
     or v_despues <> (select coalesce(sum(saldo), 0) from public.facturas) then
    raise exception 'La cartera cambió al migrar: % -> %', v_antes, v_despues;
  end if;
end;
$$;

-- El reporte de rendimiento ignora pagos anulados.
create or replace function public.get_rendimiento_collectors()
returns table(collector_id uuid, nombre text, email text, total_cuentas bigint, monto_cartera numeric,
              cuentas_riesgo bigint, acuerdos_activos bigint, monto_recuperado numeric, facturas_subidas bigint)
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
    from public.historial_pagos where not anulado group by user_id
  ) hp on hp.user_id = p.id
  where p.role = 'collector';
end;
$$;
