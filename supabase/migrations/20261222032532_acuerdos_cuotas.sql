-- Fase 7: acuerdos de pago con cuotas.
--
--  * Una cuenta tiene a lo sumo un acuerdo vigente.
--  * Monto a financiar = total a liquidar − prima. Interés = un % único sobre el
--    monto a financiar. Cuota = (financiar + interés) / cuotas; la última absorbe
--    el redondeo. La prima es la cuota número 0 y no lleva interés.
--  * Un pago con acuerdo vigente se aplica a las cuotas en orden. La parte de
--    interés de cada cuota no baja facturas ni genera comisión; la parte de
--    capital se aplica a facturas como cualquier pago.
--  * Si el total a liquidar es menor que el saldo, la diferencia se descuenta
--    solo al cumplirse el acuerdo completo (ajustes_saldo). No es dinero recuperado.
--  * Incumplido = vigente con una cuota vencida sin pagar (se calcula al leer).
--
-- La tabla acuerdos anterior está vacía y su modelo (persona en texto, fechas
-- en texto) no sirve: se reemplaza.

drop trigger acuerdos_marcar_cuenta on public.acuerdos;
drop function public.acuerdos_marcar_cuenta();
alter table public.historial_pagos drop constraint historial_pagos_acuerdo_id_fkey;
drop table public.acuerdos;

create table public.acuerdos (
  id                uuid primary key default gen_random_uuid(),
  cuenta_id         uuid not null references public.cuenta_cartera(id) on delete cascade,
  creado_por        uuid default auth.uid() references auth.users(id),
  created_at        timestamptz not null default now(),
  moneda            text not null check (moneda in ('CRC', 'USD')),
  saldo_al_crear    numeric(14, 2) not null,
  total_liquidar    numeric(14, 2) not null check (total_liquidar > 0),
  prima             numeric(14, 2) not null default 0 check (prima >= 0),
  cuotas            integer not null check (cuotas between 1 and 120),
  frecuencia        text not null check (frecuencia in ('semanal', 'quincenal', 'mensual')),
  interes_pct       numeric(6, 3) not null default 0 check (interes_pct between 0 and 100),
  monto_interes     numeric(14, 2) not null default 0,
  descuento_pactado numeric(14, 2) not null default 0 check (descuento_pactado >= 0),
  estado            text not null default 'vigente' check (estado in ('vigente', 'cumplido', 'cancelado')),
  cerrado_en        timestamptz,
  cerrado_por       uuid references auth.users(id),
  motivo_cierre     text,
  check (prima < total_liquidar)
);
create unique index acuerdos_un_vigente on public.acuerdos (cuenta_id) where estado = 'vigente';
alter table public.acuerdos enable row level security;
create policy acuerdos_select on public.acuerdos for select to authenticated
  using (private.is_staff() and exists (select 1 from public.cuenta_cartera c where c.id = acuerdos.cuenta_id));
revoke all on public.acuerdos from anon, authenticated;
grant select on public.acuerdos to authenticated;

create table public.acuerdo_cuotas (
  id             uuid primary key default gen_random_uuid(),
  acuerdo_id     uuid not null references public.acuerdos(id) on delete cascade,
  numero         integer not null check (numero >= 0),
  fecha          date not null,
  monto          numeric(14, 2) not null check (monto > 0),
  interes        numeric(14, 2) not null default 0 check (interes >= 0 and interes <= monto),
  pagado         numeric(14, 2) not null default 0 check (pagado >= 0 and pagado <= monto),
  interes_pagado numeric(14, 2) not null default 0 check (interes_pagado >= 0 and interes_pagado <= interes),
  unique (acuerdo_id, numero)
);
create index acuerdo_cuotas_fecha_idx on public.acuerdo_cuotas (fecha);
alter table public.acuerdo_cuotas enable row level security;
create policy acuerdo_cuotas_select on public.acuerdo_cuotas for select to authenticated
  using (private.is_staff() and exists (select 1 from public.acuerdos a where a.id = acuerdo_cuotas.acuerdo_id));
revoke all on public.acuerdo_cuotas from anon, authenticated;
grant select on public.acuerdo_cuotas to authenticated;

create table public.cuota_pagos (
  pago_id  uuid not null references public.historial_pagos(id) on delete cascade,
  cuota_id uuid not null references public.acuerdo_cuotas(id) on delete cascade,
  monto    numeric(14, 2) not null check (monto > 0),
  interes  numeric(14, 2) not null default 0 check (interes >= 0),
  primary key (pago_id, cuota_id)
);
alter table public.cuota_pagos enable row level security;
create policy cuota_pagos_select on public.cuota_pagos for select to authenticated
  using (private.is_staff() and exists (select 1 from public.historial_pagos p where p.id = cuota_pagos.pago_id));
revoke all on public.cuota_pagos from anon, authenticated;
grant select on public.cuota_pagos to authenticated;

-- Descuentos acordados que bajan el saldo sin ser pagos.
create table public.ajustes_saldo (
  id         uuid primary key default gen_random_uuid(),
  factura_id uuid not null references public.facturas(id),
  acuerdo_id uuid references public.acuerdos(id) on delete cascade,
  monto      numeric(14, 2) not null check (monto > 0),
  tipo       text not null default 'descuento' check (tipo in ('descuento')),
  creado_por uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.ajustes_saldo enable row level security;
create policy ajustes_saldo_select on public.ajustes_saldo for select to authenticated
  using (private.is_staff() and exists (select 1 from public.facturas f where f.id = ajustes_saldo.factura_id));
revoke all on public.ajustes_saldo from anon, authenticated;
grant select on public.ajustes_saldo to authenticated;

alter table public.historial_pagos
  add constraint historial_pagos_acuerdo_id_fkey foreign key (acuerdo_id) references public.acuerdos(id),
  add column monto_interes numeric(14, 2) not null default 0 check (monto_interes >= 0);

create trigger auditar_acuerdos
  after insert or update or delete on public.acuerdos
  for each row execute function private.auditar('estado', 'total_liquidar', 'prima', 'cuotas', 'interes_pct');

-- ---------------------------------------------------------------------------
-- crear_acuerdo
-- ---------------------------------------------------------------------------
create function public.crear_acuerdo(
  p_cuenta         uuid,
  p_total          numeric,
  p_prima          numeric,
  p_cuotas         integer,
  p_frecuencia     text,
  p_interes_pct    numeric,
  p_fecha_prima    date,
  p_primera_cuota  date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  c            record;
  v_id         uuid;
  v_financiar  numeric;
  v_interes    numeric;
  v_total_c    numeric;
  v_cuota      numeric;
  v_int_cuota  numeric;
  v_fecha      date;
  i            integer;
begin
  if not private.is_staff() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  select id, user_id, saldo_vencido, moneda, estado into c
    from public.cuenta_cartera where id = p_cuenta for update;
  if not found or not private.puede_ver_cuenta(c.user_id) then
    raise exception 'Cuenta no encontrada' using errcode = 'P0002';
  end if;
  if c.estado = 'cliente_fallecido' and not private.is_admin() then
    raise exception 'La cuenta está en «Cliente fallecido».' using errcode = '42501';
  end if;
  if exists (select 1 from public.acuerdos where cuenta_id = p_cuenta and estado = 'vigente') then
    raise exception 'La cuenta ya tiene un acuerdo vigente.' using errcode = '23505';
  end if;
  if p_total is null or p_total <= 0 or p_total > c.saldo_vencido then
    raise exception 'El total a liquidar debe ser mayor que cero y no mayor que el saldo (%).', c.saldo_vencido using errcode = '23514';
  end if;
  p_prima := coalesce(p_prima, 0);
  if p_prima < 0 or p_prima >= p_total then
    raise exception 'La prima debe ser menor que el total a liquidar.' using errcode = '23514';
  end if;
  if p_cuotas is null or p_cuotas < 1 or p_cuotas > 120 then
    raise exception 'El número de cuotas debe estar entre 1 y 120.' using errcode = '23514';
  end if;
  if p_frecuencia not in ('semanal', 'quincenal', 'mensual') then
    raise exception 'Frecuencia no válida.' using errcode = '23514';
  end if;
  p_interes_pct := coalesce(p_interes_pct, 0);
  if p_interes_pct < 0 or p_interes_pct > 100 then
    raise exception 'El interés debe estar entre 0 y 100 %%.' using errcode = '23514';
  end if;
  if p_primera_cuota is null or (p_prima > 0 and p_fecha_prima is null) then
    raise exception 'Faltan las fechas del acuerdo.' using errcode = '23514';
  end if;

  v_financiar := p_total - p_prima;
  v_interes := round(v_financiar * p_interes_pct / 100, 2);
  v_total_c := v_financiar + v_interes;
  v_cuota := round(v_total_c / p_cuotas, 2);
  v_int_cuota := round(v_interes / p_cuotas, 2);
  if v_cuota <= 0 or v_total_c - v_cuota * (p_cuotas - 1) <= 0 then
    raise exception 'Con tantas cuotas, el monto de cada una queda en cero.' using errcode = '23514';
  end if;

  insert into public.acuerdos (cuenta_id, moneda, saldo_al_crear, total_liquidar, prima, cuotas, frecuencia,
                               interes_pct, monto_interes, descuento_pactado)
  values (p_cuenta, c.moneda, c.saldo_vencido, p_total, p_prima, p_cuotas, p_frecuencia,
          p_interes_pct, v_interes, greatest(c.saldo_vencido - p_total, 0))
  returning id into v_id;

  if p_prima > 0 then
    insert into public.acuerdo_cuotas (acuerdo_id, numero, fecha, monto, interes)
    values (v_id, 0, p_fecha_prima, p_prima, 0);
  end if;

  for i in 1 .. p_cuotas loop
    v_fecha := case p_frecuencia
      when 'semanal'   then p_primera_cuota + (i - 1) * 7
      when 'quincenal' then p_primera_cuota + (i - 1) * 15
      else (p_primera_cuota + make_interval(months => i - 1))::date
    end;
    insert into public.acuerdo_cuotas (acuerdo_id, numero, fecha, monto, interes)
    values (v_id, i, v_fecha,
            case when i < p_cuotas then v_cuota else v_total_c - v_cuota * (p_cuotas - 1) end,
            case when i < p_cuotas then v_int_cuota else v_interes - v_int_cuota * (p_cuotas - 1) end);
  end loop;

  update public.cuenta_cartera set estado = 'acuerdo_pago'
   where id = p_cuenta and estado not in ('acuerdo_pago', 'pagada', 'cliente_fallecido');

  return v_id;
end;
$$;
revoke all on function public.crear_acuerdo(uuid, numeric, numeric, integer, text, numeric, date, date) from public, anon;
grant execute on function public.crear_acuerdo(uuid, numeric, numeric, integer, text, numeric, date, date) to authenticated;

create function public.cancelar_acuerdo(p_acuerdo uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a record;
begin
  if not private.is_staff() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if nullif(btrim(p_motivo), '') is null then
    raise exception 'Escribe el motivo.' using errcode = '23514';
  end if;
  select ac.id, ac.estado, c.user_id into a
    from public.acuerdos ac join public.cuenta_cartera c on c.id = ac.cuenta_id
   where ac.id = p_acuerdo for update of ac;
  if not found or not private.puede_ver_cuenta(a.user_id) then
    raise exception 'Acuerdo no encontrado' using errcode = 'P0002';
  end if;
  if a.estado <> 'vigente' then
    raise exception 'Solo se cancela un acuerdo vigente.' using errcode = '23514';
  end if;
  update public.acuerdos
     set estado = 'cancelado', cerrado_en = now(), cerrado_por = auth.uid(), motivo_cierre = btrim(p_motivo)
   where id = p_acuerdo;
end;
$$;
revoke all on function public.cancelar_acuerdo(uuid, text) from public, anon;
grant execute on function public.cancelar_acuerdo(uuid, text) to authenticated;

-- Reparte un descuento sobre las facturas con saldo de la cuenta (la más
-- antigua primero) y lo deja en ajustes_saldo. Devuelve lo que no cupo.
create function private.distribuir_ajuste(p_cuenta uuid, p_acuerdo uuid, p_monto numeric)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  f        record;
  v_resto  numeric := p_monto;
  v_aplica numeric;
begin
  for f in select id, saldo from public.facturas
            where cuenta_id = p_cuenta and saldo > 0
            order by vencimiento nulls last, created_at, numero for update
  loop
    exit when v_resto <= 0;
    v_aplica := least(f.saldo, v_resto);
    update public.facturas set saldo = saldo - v_aplica where id = f.id;
    insert into public.ajustes_saldo (factura_id, acuerdo_id, monto) values (f.id, p_acuerdo, v_aplica);
    v_resto := v_resto - v_aplica;
  end loop;
  return v_resto;
end;
$$;
revoke all on function private.distribuir_ajuste(uuid, uuid, numeric) from public, anon, authenticated;

-- Al cumplirse un acuerdo se descuenta lo pactado (hasta donde haya saldo).
create function private.aplicar_descuento(p_acuerdo uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a record;
begin
  select cuenta_id, descuento_pactado into a from public.acuerdos where id = p_acuerdo;
  if a.descuento_pactado > 0 then
    perform private.distribuir_ajuste(a.cuenta_id, p_acuerdo, a.descuento_pactado);
  end if;
end;
$$;
revoke all on function private.aplicar_descuento(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- registrar_pago, ahora con acuerdos
-- ---------------------------------------------------------------------------
create or replace function public.registrar_pago(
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
  c          record;
  a          record;
  q          record;
  v_pago     uuid;
  v_resto    numeric;
  v_aplica   numeric;
  v_int      numeric;
  v_capital  numeric;
  v_pend     numeric;
  v_nueva    record;
  v_cumplido boolean := false;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  select id, user_id, saldo_vencido, moneda, estado into c from public.cuenta_cartera where id = p_cuenta for update;
  if not found or not private.puede_ver_cuenta(c.user_id) then raise exception 'Cuenta no encontrada' using errcode = 'P0002'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'El monto debe ser mayor que cero.' using errcode = '23514'; end if;
  if p_moneda is distinct from c.moneda then raise exception 'La cuenta está en %; el pago debe ser en la misma moneda.', c.moneda using errcode = '23514'; end if;
  if p_fecha is null or p_fecha > private.hoy() then raise exception 'La fecha del pago no puede ser futura.' using errcode = '23514'; end if;

  select id into a from public.acuerdos where cuenta_id = p_cuenta and estado = 'vigente' for update;

  if a.id is not null then
    select coalesce(sum(monto - pagado), 0) into v_pend from public.acuerdo_cuotas where acuerdo_id = a.id;
    if p_monto > v_pend then
      raise exception 'El pago supera lo pendiente del acuerdo (%).', v_pend using errcode = '23514';
    end if;
  elsif p_monto > c.saldo_vencido then
    raise exception 'El pago supera el saldo de la cuenta (%).', c.saldo_vencido using errcode = '23514';
  end if;

  insert into public.historial_pagos (user_id, cuenta_id, acuerdo_id, monto, fecha_pago, moneda, metodo, referencia, factura_url)
  values (auth.uid(), p_cuenta, a.id, p_monto, p_fecha, p_moneda, p_metodo, nullif(btrim(p_referencia), ''), nullif(p_comprobante, ''))
  returning id into v_pago;

  v_capital := p_monto;
  if a.id is not null then
    -- Cuotas en orden; el interés de cada cuota se paga en proporción.
    v_resto := p_monto;
    v_capital := 0;
    for q in select * from public.acuerdo_cuotas where acuerdo_id = a.id and pagado < monto order by numero for update loop
      exit when v_resto <= 0;
      v_aplica := least(q.monto - q.pagado, v_resto);
      v_int := case when q.pagado + v_aplica = q.monto then q.interes - q.interes_pagado
                    else least(round(v_aplica * q.interes / q.monto, 2), q.interes - q.interes_pagado) end;
      update public.acuerdo_cuotas set pagado = pagado + v_aplica, interes_pagado = interes_pagado + v_int where id = q.id;
      insert into public.cuota_pagos (pago_id, cuota_id, monto, interes) values (v_pago, q.id, v_aplica, v_int);
      v_capital := v_capital + v_aplica - v_int;
      v_resto := v_resto - v_aplica;
    end loop;
    update public.historial_pagos set monto_interes = p_monto - v_capital where id = v_pago;
    if v_capital > c.saldo_vencido then
      raise exception 'El capital del pago supera el saldo de la cuenta (%).', c.saldo_vencido using errcode = '23514';
    end if;
  end if;

  if v_capital > 0 then
    v_resto := private.aplicar_pago(v_pago, p_cuenta, v_capital, p_facturas);
    if v_resto > 0 then raise exception 'No hay facturas con saldo suficiente para aplicar el pago.' using errcode = '23514'; end if;
  end if;

  if a.id is not null and not exists (select 1 from public.acuerdo_cuotas where acuerdo_id = a.id and pagado < monto) then
    update public.acuerdos set estado = 'cumplido', cerrado_en = now(), cerrado_por = auth.uid() where id = a.id;
    perform private.aplicar_descuento(a.id);
    v_cumplido := true;
  end if;

  perform private.recalcular_cuenta(p_cuenta);
  select saldo_vencido, estado, ult_pago into v_nueva from public.cuenta_cartera where id = p_cuenta;
  if v_nueva.estado = 'pagada' and c.estado <> 'pagada' then
    update public.historial_pagos set estado_previo = c.estado where id = v_pago;
  end if;

  update public.promesas_pago set estado = 'cumplida'
   where id = (select id from public.promesas_pago where cuenta_id = p_cuenta and estado = 'pendiente' and monto <= p_monto order by fecha limit 1);

  return jsonb_build_object('pago_id', v_pago, 'saldo', v_nueva.saldo_vencido, 'estado', v_nueva.estado,
                            'ult_pago', v_nueva.ult_pago, 'acuerdo_cumplido', v_cumplido);
end;
$$;

-- ---------------------------------------------------------------------------
-- anular_pago, ahora con acuerdos
-- ---------------------------------------------------------------------------
create or replace function public.anular_pago(p_pago uuid, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p         record;
  v_detalle jsonb;
  v_cuenta  record;
begin
  if not private.is_admin() then raise exception 'Solo un admin puede anular pagos.' using errcode = '42501'; end if;
  if nullif(btrim(p_motivo), '') is null then raise exception 'Escribe el motivo de la anulación.' using errcode = '23514'; end if;
  select * into p from public.historial_pagos where id = p_pago for update;
  if not found then raise exception 'Pago no encontrado' using errcode = 'P0002'; end if;
  if p.anulado then raise exception 'El pago ya estaba anulado.' using errcode = '23514'; end if;
  perform 1 from public.cuenta_cartera where id = p.cuenta_id for update;

  select jsonb_build_object(
           'facturas', coalesce((select jsonb_agg(jsonb_build_object('factura_id', factura_id, 'monto', monto))
                                   from public.pago_aplicaciones where pago_id = p_pago), '[]'::jsonb),
           'cuotas', coalesce((select jsonb_agg(jsonb_build_object('cuota_id', cuota_id, 'monto', monto, 'interes', interes))
                                 from public.cuota_pagos where pago_id = p_pago), '[]'::jsonb))
    into v_detalle;

  -- Si el pago había cumplido el acuerdo, se reabre y se revierte el descuento.
  if p.acuerdo_id is not null and exists (select 1 from public.acuerdos where id = p.acuerdo_id and estado = 'cumplido') then
    update public.facturas f set saldo = f.saldo + aj.monto
      from public.ajustes_saldo aj where aj.acuerdo_id = p.acuerdo_id and aj.factura_id = f.id;
    delete from public.ajustes_saldo where acuerdo_id = p.acuerdo_id;
    update public.acuerdos set estado = 'vigente', cerrado_en = null, cerrado_por = null, motivo_cierre = null
     where id = p.acuerdo_id;
  end if;

  update public.acuerdo_cuotas q set pagado = q.pagado - cp.monto, interes_pagado = q.interes_pagado - cp.interes
    from public.cuota_pagos cp where cp.pago_id = p_pago and cp.cuota_id = q.id;
  delete from public.cuota_pagos where pago_id = p_pago;

  update public.facturas f set saldo = f.saldo + ap.monto
    from public.pago_aplicaciones ap where ap.pago_id = p_pago and ap.factura_id = f.id;
  delete from public.pago_aplicaciones where pago_id = p_pago;

  update public.historial_pagos
     set anulado = true, anulado_por = auth.uid(), anulado_en = now(), motivo_anulacion = btrim(p_motivo), aplicaciones_anuladas = v_detalle
   where id = p_pago;

  perform private.recalcular_cuenta(p.cuenta_id);
  select saldo_vencido, estado into v_cuenta from public.cuenta_cartera where id = p.cuenta_id;
  if v_cuenta.estado = 'pagada' and v_cuenta.saldo_vencido > 0 then
    update public.cuenta_cartera set estado = coalesce(p.estado_previo,
      (select estado_anterior from public.cuenta_estado_historial where cuenta_id = p.cuenta_id and estado_nuevo = 'pagada' order by cambiado_en desc limit 1), 'contactado')
     where id = p.cuenta_id;
  end if;
  return jsonb_build_object('pago_id', p_pago, 'cuenta_id', p.cuenta_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- cargar_facturas: además de los pagos, traslada los descuentos de acuerdos
-- cumplidos del saldo inicial a las facturas reales.
-- ---------------------------------------------------------------------------
create or replace function public.cargar_facturas(p_filas jsonb, p_confirmar_diferencias boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cuenta  uuid;
  v_dif     jsonb := '[]'::jsonb;
  v_actual  numeric;
  v_nuevo   numeric;
  v_inicial record;
  v_otros   numeric;
  v_suma    numeric;
  v_fila    jsonb;
  v_ap      record;
  v_aj      record;
  v_resto   numeric;
  v_total   integer := 0;
begin
  if not private.is_admin() then raise exception 'Solo un admin puede cargar facturas.' using errcode = '42501'; end if;
  if jsonb_typeof(p_filas) <> 'array' or jsonb_array_length(p_filas) = 0 then
    raise exception 'No hay facturas para cargar.' using errcode = '23514';
  end if;
  for v_fila in select * from jsonb_array_elements(p_filas) loop
    if nullif(btrim(v_fila ->> 'numero'), '') is null then raise exception 'Hay una factura sin número.' using errcode = '23514'; end if;
    if coalesce((v_fila ->> 'monto')::numeric, 0) <= 0 then
      raise exception 'La factura % no tiene un monto válido.', v_fila ->> 'numero' using errcode = '23514';
    end if;
    if not exists (select 1 from public.cuenta_cartera where id = (v_fila ->> 'cuenta_id')::uuid) then
      raise exception 'La factura % no tiene una cuenta válida.', v_fila ->> 'numero' using errcode = '23514';
    end if;
    if exists (select 1 from public.facturas where cuenta_id = (v_fila ->> 'cuenta_id')::uuid and numero = btrim(v_fila ->> 'numero')) then
      raise exception 'La factura % ya está cargada en esa cuenta.', v_fila ->> 'numero' using errcode = '23505';
    end if;
  end loop;
  if (select count(*) from jsonb_array_elements(p_filas))
     <> (select count(distinct ((e ->> 'cuenta_id') || '|' || btrim(e ->> 'numero'))) from jsonb_array_elements(p_filas) e) then
    raise exception 'La misma factura viene repetida en la carga.' using errcode = '23505';
  end if;

  for v_cuenta in select distinct (e ->> 'cuenta_id')::uuid from jsonb_array_elements(p_filas) e loop
    select saldo_vencido into v_actual from public.cuenta_cartera where id = v_cuenta for update;
    select id, monto, saldo into v_inicial from public.facturas where cuenta_id = v_cuenta and es_saldo_inicial;
    select coalesce(sum(saldo), 0) into v_otros from public.facturas where cuenta_id = v_cuenta and not es_saldo_inicial;
    select sum((e ->> 'monto')::numeric) into v_suma from jsonb_array_elements(p_filas) e where (e ->> 'cuenta_id')::uuid = v_cuenta;
    -- Lo ya bajado del saldo inicial (pagos y descuentos) se descuenta de las facturas nuevas.
    if v_inicial.id is not null then
      v_nuevo := v_otros + v_suma - (v_inicial.monto - v_inicial.saldo);
    else
      v_nuevo := v_actual + v_suma;
    end if;
    if v_nuevo < 0 then
      raise exception 'Los pagos ya registrados superan las facturas nuevas en una cuenta.' using errcode = '23514';
    end if;
    if v_inicial.id is not null and v_nuevo <> v_actual then
      v_dif := v_dif || jsonb_build_object('cuenta_id', v_cuenta, 'deudor', (select cliente from public.cuenta_cartera where id = v_cuenta),
                                           'saldo_actual', v_actual, 'saldo_nuevo', v_nuevo);
    end if;
  end loop;
  if jsonb_array_length(v_dif) > 0 and not p_confirmar_diferencias then
    return jsonb_build_object('guardado', false, 'diferencias', v_dif);
  end if;

  insert into public.facturas (cuenta_id, numero, vencimiento, monto)
  select (e ->> 'cuenta_id')::uuid, btrim(e ->> 'numero'), nullif(e ->> 'vencimiento', '')::date, (e ->> 'monto')::numeric
    from jsonb_array_elements(p_filas) e;
  get diagnostics v_total = row_count;

  for v_cuenta in select distinct (e ->> 'cuenta_id')::uuid from jsonb_array_elements(p_filas) e loop
    select id into v_inicial from public.facturas where cuenta_id = v_cuenta and es_saldo_inicial;
    if v_inicial.id is not null then
      -- Pagos y descuentos del saldo inicial pasan a las facturas reales; el
      -- saldo inicial queda en cero para que no reciba nada más.
      update public.facturas set saldo = 0 where id = v_inicial.id;
      for v_ap in select ap.id, ap.pago_id, ap.monto from public.pago_aplicaciones ap join public.historial_pagos p on p.id = ap.pago_id
                   where ap.factura_id = v_inicial.id order by p.fecha_pago, p.created_at
      loop
        delete from public.pago_aplicaciones where id = v_ap.id;
        v_resto := private.aplicar_pago(v_ap.pago_id, v_cuenta, v_ap.monto, null);
        if v_resto > 0 then
          raise exception 'Los pagos ya registrados superan las facturas nuevas en una cuenta.' using errcode = '23514';
        end if;
      end loop;
      for v_aj in select acuerdo_id, sum(monto) as monto from public.ajustes_saldo where factura_id = v_inicial.id group by acuerdo_id loop
        delete from public.ajustes_saldo where factura_id = v_inicial.id and acuerdo_id is not distinct from v_aj.acuerdo_id;
        v_resto := private.distribuir_ajuste(v_cuenta, v_aj.acuerdo_id, v_aj.monto);
        if v_resto > 0 then
          raise exception 'Los pagos y descuentos ya registrados superan las facturas nuevas en una cuenta.' using errcode = '23514';
        end if;
      end loop;
      delete from public.facturas where id = v_inicial.id;
    end if;
    perform private.recalcular_cuenta(v_cuenta);
  end loop;
  return jsonb_build_object('guardado', true, 'facturas', v_total, 'diferencias', v_dif);
end;
$$;

-- Rendimiento por collector y moneda (nunca se suman monedas distintas).
-- Cuenta los acuerdos vigentes de las cuentas asignadas a cada collector; el
-- recuperado es lo cobrado (incluye interés de acuerdos) por quien registró.
drop function public.get_rendimiento_collectors();
create function public.get_rendimiento_collectors()
returns table(collector_id uuid, nombre text, email text, moneda text, total_cuentas bigint, monto_cartera numeric,
              cuentas_riesgo bigint, acuerdos_activos bigint, monto_recuperado numeric, facturas_subidas bigint)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  return query
  with cc as (
         select c.user_id, c.moneda, count(*) as n, sum(c.saldo_vencido) as monto,
                count(*) filter (where c.estado = 'escalacion_legal') as riesgo
           from public.cuenta_cartera c group by c.user_id, c.moneda),
       ac as (
         select c.user_id, a.moneda, count(*) as n
           from public.acuerdos a join public.cuenta_cartera c on c.id = a.cuenta_id
          where a.estado = 'vigente' group by c.user_id, a.moneda),
       hp as (
         select h.user_id, h.moneda, sum(h.monto) as monto, count(*) filter (where h.factura_url is not null) as facturas
           from public.historial_pagos h where not h.anulado group by h.user_id, h.moneda),
       pares as (
         select cc.user_id, cc.moneda from cc
         union select ac.user_id, ac.moneda from ac
         union select hp.user_id, hp.moneda from hp)
  select p.id, p.nombre, p.email, coalesce(m.moneda, 'CRC'),
         coalesce(cc.n, 0), coalesce(cc.monto, 0), coalesce(cc.riesgo, 0),
         coalesce(ac.n, 0), coalesce(hp.monto, 0), coalesce(hp.facturas, 0)
    from public.profiles p
    left join pares m on m.user_id = p.id
    left join cc on cc.user_id = p.id and cc.moneda = m.moneda
    left join ac on ac.user_id = p.id and ac.moneda = m.moneda
    left join hp on hp.user_id = p.id and hp.moneda = m.moneda
   where p.role = 'collector'
   order by p.nombre, p.email, 4;
end;
$$;
revoke all on function public.get_rendimiento_collectors() from public, anon;
grant execute on function public.get_rendimiento_collectors() to authenticated;

-- Meta mensual de recuperación (por moneda), editable por un admin.
insert into public.configuracion (clave, valor, descripcion)
values ('meta_mensual', '{"CRC": 0, "USD": 0}'::jsonb, 'Meta de recuperación mensual por moneda')
on conflict (clave) do nothing;
