-- Fase 3: perfil del deudor y trabajo diario del collector.

-- «Hoy» en Costa Rica (la cola del día y los seguimientos usan esta fecha).
create function private.hoy()
returns date
language sql stable
as $$ select (now() at time zone 'America/Costa_Rica')::date $$;
grant execute on function private.hoy() to authenticated;

-- ---------------------------------------------------------------------------
-- Datos de la cuenta
-- ---------------------------------------------------------------------------

alter table public.cuenta_cartera
  add column cedula text,
  add column correo text,
  add column moneda text not null default 'CRC' check (moneda in ('CRC', 'USD')),
  add column proximo_seguimiento date,
  add column ultima_gestion_at timestamptz;

create index cuenta_cartera_seguimiento_idx on public.cuenta_cartera (proximo_seguimiento);

-- Teléfono en formato internacional (+506 si tiene 8 dígitos) y correo en
-- minúsculas, para poder identificar al deudor en correos y llamadas.
create function public.cuenta_cartera_normalizar_contacto()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  digitos text;
begin
  if new.telefono is not null then
    digitos := regexp_replace(new.telefono, '\D', '', 'g');
    new.telefono := case
      when digitos = '' then null
      when length(digitos) = 8 then '+506' || digitos
      when length(digitos) = 11 and left(digitos, 3) = '506' then '+' || digitos
      when left(trim(new.telefono), 1) = '+' then '+' || digitos
      else digitos
    end;
  end if;
  new.correo := nullif(lower(trim(new.correo)), '');
  new.cedula := nullif(trim(new.cedula), '');
  return new;
end;
$$;

create trigger cuenta_cartera_normalizar_contacto
  before insert or update of telefono, correo, cedula on public.cuenta_cartera
  for each row execute function public.cuenta_cartera_normalizar_contacto();

update public.cuenta_cartera set telefono = telefono where telefono is not null;

-- Deshacer una gestión puede devolver una cuenta desde «Cliente fallecido».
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
       and not private.is_admin()
       and coalesce(current_setting('nora.deshacer', true), '') <> '1' then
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

-- ---------------------------------------------------------------------------
-- Actividades: gestiones, comentarios, correos y llamadas (manual, Outlook, Ring)
-- cuenta_id nulo = bandeja «Sin asignar» (correo o llamada sin deudor).
-- ---------------------------------------------------------------------------

create table public.actividades (
  id                    uuid primary key default gen_random_uuid(),
  cuenta_id             uuid references public.cuenta_cartera (id) on delete cascade,
  tipo                  text not null check (tipo in ('gestion', 'comentario', 'correo', 'llamada')),
  canal                 text check (canal in ('llamada', 'whatsapp', 'correo', 'sms', 'visita')),
  resultado             text,
  texto                 text,
  estado_anterior       text references public.estados_cuenta (clave),
  estado_nuevo          text references public.estados_cuenta (clave),
  seguimiento_anterior  date,
  seguimiento_nuevo     date,
  autor                 uuid references auth.users (id) on delete set null default auth.uid(),
  fecha                 timestamptz not null default now(),
  origen                text not null default 'manual' check (origen in ('manual', 'outlook', 'ring')),
  identificador_externo text,
  datos                 jsonb,
  -- Evita registrar dos veces el mismo correo o llamada.
  unique (origen, identificador_externo)
);
create index actividades_cuenta_idx on public.actividades (cuenta_id, fecha desc);
create index actividades_sin_asignar_idx on public.actividades (fecha desc) where cuenta_id is null;

alter table public.actividades enable row level security;

create policy actividades_select on public.actividades
  for select to authenticated
  using (private.is_staff()
         and (cuenta_id is null
              or exists (select 1 from public.cuenta_cartera c where c.id = cuenta_id)));
-- Los comentarios los escribe el staff a su nombre; el autor sale de la sesión.
create policy actividades_insert_comentario on public.actividades
  for insert to authenticated
  with check (private.is_staff() and tipo = 'comentario' and origen = 'manual'
              and autor = auth.uid() and cuenta_id is not null);
-- Asignar un correo o llamada de «Sin asignar» a una cuenta.
create policy actividades_asignar on public.actividades
  for update to authenticated
  using (private.is_staff() and cuenta_id is null)
  with check (private.is_staff());
-- Los comentarios no se editan; un admin puede eliminarlos (queda en auditoría).
create policy actividades_delete on public.actividades
  for delete to authenticated using (private.is_admin());

create trigger auditar_actividades_eliminadas
  after delete on public.actividades
  for each row when (old.tipo = 'comentario')
  execute function private.auditar();

-- ---------------------------------------------------------------------------
-- Documentos (archivos en el bucket privado «documentos»)
-- ---------------------------------------------------------------------------

create table public.documentos (
  id         uuid primary key default gen_random_uuid(),
  cuenta_id  uuid not null references public.cuenta_cartera (id) on delete cascade,
  ruta       text not null unique,
  nombre     text not null,
  tipo_mime  text not null check (tipo_mime in ('application/pdf', 'image/jpeg', 'image/png')),
  tamano     bigint,
  subido_por uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index documentos_cuenta_idx on public.documentos (cuenta_id, created_at desc);

alter table public.documentos enable row level security;
create policy documentos_select on public.documentos
  for select to authenticated
  using (private.is_staff() and exists (select 1 from public.cuenta_cartera c where c.id = cuenta_id));
create policy documentos_insert on public.documentos
  for insert to authenticated
  with check (private.is_staff() and subido_por = auth.uid());
create policy documentos_delete on public.documentos
  for delete to authenticated using (private.is_admin());

-- ---------------------------------------------------------------------------
-- Resultado rápido: estado que asigna y días al próximo seguimiento (editables)
-- ---------------------------------------------------------------------------

create table public.resultados_rapidos (
  clave             text primary key,
  etiqueta          text not null,
  estado            text not null references public.estados_cuenta (clave),
  dias_seguimiento  integer check (dias_seguimiento is null or dias_seguimiento >= 0),
  -- Si es true, solo cambia el estado desde los estados «tempranos»
  -- (Nueva, Sin contacto, Contactado, Número no existe, Número bloqueado).
  sin_retroceso     boolean not null default false,
  orden             integer not null
);

insert into public.resultados_rapidos (clave, etiqueta, estado, dias_seguimiento, sin_retroceso, orden) values
  ('no_contesto',      'No contestó',      'sin_contacto',      1,    true,  10),
  ('deje_mensaje',     'Dejé mensaje',     'sin_contacto',      2,    true,  20),
  ('contactado',       'Contactado',       'contactado',        3,    true,  30),
  ('en_negociacion',   'En negociación',   'en_negociacion',    2,    false, 40),
  ('numero_no_existe', 'Número no existe', 'numero_no_existe',  null, false, 50),
  ('numero_bloqueado', 'Número bloqueado', 'numero_bloqueado',  null, false, 60),
  ('fuera_del_pais',   'Fuera del país',   'fuera_del_pais',    7,    false, 70),
  ('fallecido',        'Fallecido',        'cliente_fallecido', null, false, 80);

alter table public.resultados_rapidos enable row level security;
create policy resultados_rapidos_select on public.resultados_rapidos
  for select to authenticated using (private.is_staff());
create policy resultados_rapidos_update on public.resultados_rapidos
  for update to authenticated using (private.is_admin()) with check (private.is_admin());

create trigger auditar_resultados_rapidos
  after update on public.resultados_rapidos
  for each row execute function private.auditar('dias_seguimiento', 'estado');

-- ---------------------------------------------------------------------------
-- Plantillas de correo (editables por admin)
-- Variables: {deudor} {saldo} {cliente} {collector}
-- ---------------------------------------------------------------------------

create table public.plantillas_correo (
  clave  text primary key,
  nombre text not null,
  asunto text not null,
  cuerpo text not null,
  orden  integer not null
);

insert into public.plantillas_correo (clave, nombre, asunto, cuerpo, orden) values
  ('recordatorio', 'Recordatorio', 'Recordatorio de saldo pendiente',
   E'Estimado(a) {deudor}:\n\nLe recordamos que mantiene un saldo pendiente de {saldo} con {cliente}. Con gusto le ayudamos a ponerse al día.\n\nSaludos,\n{collector}\nNÖRA Collections', 10),
  ('propuesta_acuerdo', 'Propuesta de acuerdo', 'Propuesta de arreglo de pago',
   E'Estimado(a) {deudor}:\n\nQueremos proponerle un arreglo de pago para su saldo de {saldo} con {cliente}. Responda este correo o llámenos para definir el plazo que mejor le funcione.\n\nSaludos,\n{collector}\nNÖRA Collections', 20),
  ('seguimiento_promesa', 'Seguimiento de promesa', 'Seguimiento a su promesa de pago',
   E'Estimado(a) {deudor}:\n\nDamos seguimiento a la promesa de pago que acordamos. Su saldo actual es de {saldo}. Si ya realizó el pago, por favor envíenos el comprobante.\n\nSaludos,\n{collector}\nNÖRA Collections', 30),
  ('detalle_saldo', 'Detalle del saldo', 'Detalle de su saldo con {cliente}',
   E'Estimado(a) {deudor}:\n\nSu saldo pendiente con {cliente} es de {saldo}. Quedamos atentos a cualquier consulta.\n\nSaludos,\n{collector}\nNÖRA Collections', 40);

alter table public.plantillas_correo enable row level security;
create policy plantillas_correo_select on public.plantillas_correo
  for select to authenticated using (private.is_staff());
create policy plantillas_correo_update on public.plantillas_correo
  for update to authenticated using (private.is_admin()) with check (private.is_admin());

-- ---------------------------------------------------------------------------
-- Promesas de pago (de una gestión)
-- ---------------------------------------------------------------------------

create table public.promesas_pago (
  id           uuid primary key default gen_random_uuid(),
  cuenta_id    uuid not null references public.cuenta_cartera (id) on delete cascade,
  actividad_id uuid references public.actividades (id) on delete cascade,
  monto        numeric not null check (monto > 0),
  fecha        date not null,
  estado       text not null default 'pendiente' check (estado in ('pendiente', 'cumplida', 'incumplida')),
  creado_por   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index promesas_pago_fecha_idx on public.promesas_pago (fecha) where estado = 'pendiente';

alter table public.promesas_pago enable row level security;
create policy promesas_pago_select on public.promesas_pago
  for select to authenticated
  using (private.is_staff() and exists (select 1 from public.cuenta_cartera c where c.id = cuenta_id));
create policy promesas_pago_update on public.promesas_pago
  for update to authenticated using (private.is_staff()) with check (private.is_staff());

-- ---------------------------------------------------------------------------
-- Registrar una gestión (resultado rápido o formulario completo), en una sola
-- transacción: guarda la actividad, cambia estado y seguimiento, y la promesa.
-- Devuelve lo necesario para «Deshacer».
-- ---------------------------------------------------------------------------

create function public.registrar_gestion(
  p_cuenta          uuid,
  p_canal           text,
  p_resultado       text default null,
  p_estado          text default null,
  p_nota            text default null,
  p_seguimiento     date default null,
  p_promesa_monto   numeric default null,
  p_promesa_fecha   date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cta     public.cuenta_cartera%rowtype;
  rr      public.resultados_rapidos%rowtype;
  estado_final text;
  seguimiento_final date;
  act_id  uuid;
begin
  if not private.is_staff() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if p_canal is null or p_canal not in ('llamada', 'whatsapp', 'correo', 'sms', 'visita') then
    raise exception 'Canal inválido.' using errcode = '22023';
  end if;

  select * into cta from public.cuenta_cartera where id = p_cuenta for update;
  if not found or not private.puede_ver_cuenta(cta.user_id) then
    raise exception 'Cuenta no encontrada.' using errcode = 'P0002';
  end if;
  if cta.estado = 'cliente_fallecido' and not private.is_admin() then
    raise exception 'La cuenta está en «Cliente fallecido»: las gestiones se detienen hasta que un admin la revise.'
      using errcode = '42501';
  end if;

  if p_resultado is not null then
    select * into rr from public.resultados_rapidos where clave = p_resultado;
    if not found then
      raise exception 'Resultado «%» inválido.', p_resultado using errcode = '22023';
    end if;
    estado_final := rr.estado;
    if rr.sin_retroceso
       and cta.estado not in ('nueva', 'sin_contacto', 'contactado', 'numero_no_existe', 'numero_bloqueado') then
      estado_final := cta.estado;
    end if;
    seguimiento_final := case when rr.dias_seguimiento is null then null
                              else private.hoy() + rr.dias_seguimiento end;
  else
    estado_final := coalesce(p_estado, cta.estado);
    seguimiento_final := p_seguimiento;
  end if;

  if (p_promesa_monto is null) <> (p_promesa_fecha is null) then
    raise exception 'La promesa de pago necesita monto y fecha.' using errcode = '22023';
  end if;
  if p_promesa_fecha is not null and seguimiento_final is null then
    seguimiento_final := p_promesa_fecha;
  end if;

  update public.cuenta_cartera
     set estado = estado_final,
         proximo_seguimiento = seguimiento_final,
         ultima_gestion_at = now()
   where id = p_cuenta;

  insert into public.actividades
    (cuenta_id, tipo, canal, resultado, texto, estado_anterior, estado_nuevo,
     seguimiento_anterior, seguimiento_nuevo, datos)
  values
    (p_cuenta, 'gestion', p_canal, p_resultado, nullif(trim(p_nota), ''), cta.estado, estado_final,
     cta.proximo_seguimiento, seguimiento_final,
     jsonb_build_object('ultima_gestion_anterior', cta.ultima_gestion_at))
  returning id into act_id;

  if p_promesa_monto is not null then
    insert into public.promesas_pago (cuenta_id, actividad_id, monto, fecha)
    values (p_cuenta, act_id, p_promesa_monto, p_promesa_fecha);
  end if;

  return jsonb_build_object(
    'actividad_id', act_id,
    'estado_anterior', cta.estado,
    'estado_nuevo', estado_final,
    'seguimiento_anterior', cta.proximo_seguimiento,
    'seguimiento_nuevo', seguimiento_final
  );
end;
$$;

-- Deshace la última gestión de quien la registró (dentro de 10 minutos):
-- devuelve el estado y el seguimiento anteriores y borra la gestión.
create function public.deshacer_gestion(p_actividad uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  act public.actividades%rowtype;
begin
  select * into act from public.actividades where id = p_actividad for update;
  if not found or act.tipo <> 'gestion' or act.autor is distinct from auth.uid() or not private.is_staff() then
    raise exception 'No se puede deshacer esta gestión.' using errcode = '42501';
  end if;
  if act.fecha < now() - interval '10 minutes' then
    raise exception 'Ya pasó el tiempo para deshacer esta gestión.' using errcode = '22023';
  end if;
  if exists (select 1 from public.actividades
             where cuenta_id = act.cuenta_id and tipo = 'gestion' and fecha > act.fecha) then
    raise exception 'Solo se puede deshacer la última gestión de la cuenta.' using errcode = '22023';
  end if;

  perform set_config('nora.deshacer', '1', true);
  update public.cuenta_cartera
     set estado = act.estado_anterior,
         proximo_seguimiento = act.seguimiento_anterior,
         ultima_gestion_at = (act.datos ->> 'ultima_gestion_anterior')::timestamptz
   where id = act.cuenta_id;
  perform set_config('nora.deshacer', '', true);

  delete from public.actividades where id = p_actividad;
end;
$$;

-- Cola del día (usa el RLS de quien consulta):
--  1. seguimiento vencido o para hoy, del más antiguo al más reciente;
--  2. nunca gestionadas, de mayor a menor saldo;
--  3. las demás sin seguimiento programado, de mayor a menor saldo.
-- Excluye pagadas, fallecidos, gestionadas hoy y con seguimiento futuro.
create function public.cola_del_dia()
returns table (cuenta_id uuid, grupo integer)
language sql
stable
security invoker
set search_path = public
as $$
  select c.id,
         case when c.proximo_seguimiento is not null then 1
              when c.ultima_gestion_at is null then 2
              else 3 end as grupo
  from public.cuenta_cartera c
  where c.estado not in ('pagada', 'cliente_fallecido')
    and (c.ultima_gestion_at is null
         or (c.ultima_gestion_at at time zone 'America/Costa_Rica')::date < private.hoy())
    and (c.proximo_seguimiento is null or c.proximo_seguimiento <= private.hoy())
  order by grupo,
           case when c.proximo_seguimiento is not null then c.proximo_seguimiento end asc,
           c.saldo_vencido desc nulls last,
           c.id;
$$;

revoke execute on function public.registrar_gestion(uuid, text, text, text, text, date, numeric, date) from public, anon;
revoke execute on function public.deshacer_gestion(uuid) from public, anon;
revoke execute on function public.cola_del_dia() from public, anon;
grant execute on function public.registrar_gestion(uuid, text, text, text, text, date, numeric, date) to authenticated;
grant execute on function public.deshacer_gestion(uuid) to authenticated;
grant execute on function public.cola_del_dia() to authenticated;
revoke execute on function public.cuenta_cartera_normalizar_contacto() from public, anon, authenticated;
