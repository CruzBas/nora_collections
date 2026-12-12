// Capa de acceso a datos de Nora Collections
//
// Aquí viven todas las consultas y mutaciones contra las tablas de Supabase
// (cuenta_cartera, tareas, acuerdos, historial_pagos), junto con los mappers
// que traducen las filas de la base de datos (snake_case) a los tipos que
// consume la app (camelCase, definidos en app/components/types.ts).

// Los componentes y páginas NO deben llamar a `supabase.from(...)`
// directamente: deben usar las funciones exportadas de este módulo (o de
// lib/gestion.ts, para el perfil del deudor y el trabajo diario). Así el
// esquema de la base de datos vive en un solo lugar y se evita duplicar la
// lógica de mapeo en cada componente.

import { supabase } from "@/lib/supabase";
import { ESTADO_RIESGO } from "@/app/components/types";
import type {
    Acuerdo,
    CuentaCartera,
    EstadoCuenta,
    HistorialPago,
    Perfil,
    RendimientoCollector,
    Rol,
    Tarea,
} from "@/app/components/types";

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/** Devuelve el id del usuario autenticado actual, o null si no hay sesión. */
export async function getCurrentUserId(): Promise<string | null> {
    const { data: { user } } = await supabase.auth.getUser();
    return user?.id ?? null;
}

// ---------------------------------------------------------------------------
// Mappers: fila de Supabase (snake_case) -> tipo de la app (camelCase)
// ---------------------------------------------------------------------------

export function mapCuentaCartera(row: any): CuentaCartera {
    return {
        id: row.id,
        cliente: row.cliente,
        telefono: row.telefono ?? null,
        ultPago: row.ult_pago ?? null,
        saldoVencido: Number(row.saldo_vencido),
        vencimientoPendiente: row.vencimiento_pendiente ?? null,
        estado: row.estado,
        estadoNombre: row.estados_cuenta?.nombre ?? row.estado,
        collectorId: row.user_id,
        clienteId: row.cliente_id,
        clienteNombre: row.clientes?.nombre ?? "",
        cedula: row.cedula ?? null,
        correo: row.correo ?? null,
        moneda: row.moneda ?? "CRC",
        proximoSeguimiento: row.proximo_seguimiento ?? null,
        ultimaGestionAt: row.ultima_gestion_at ?? null,
    };
}

function mapTarea(row: any): Tarea {
    return {
        id: row.id,
        user_id: row.user_id,
        nombre: row.nombre,
        descripcion: row.descripcion,
        fecha_creacion: row.fecha_creacion,
        completado: row.completado,
    };
}

function mapAcuerdo(row: any): Acuerdo {
    return {
        id: row.id,
        persona: row.persona,
        fechaVencimiento: row.fecha_vencimiento,
        montoAcuerdo: row.monto_acuerdo,
        fechaPago: row.fecha_pago,
        montodeuda: Number(row.monto_deuda),
        cuota: Number(row.cuota),
        fechaAcuerdo: row.fecha_acuerdo,
        numeroPagos: row.numero_pagos,
        frecuencia: row.frecuencia,
        tipoAcuerdo: row.tipo_acuerdo,
        collectorId: row.user_id,
    };
}

function mapPerfil(row: any): Perfil {
    return {
        id: row.id,
        email: row.email,
        nombre: row.nombre,
        rol: row.role,
        activo: row.activo ?? true,
        clienteId: row.cliente_id ?? null,
    };
}

function mapRendimiento(row: any): RendimientoCollector {
    return {
        collectorId: row.collector_id,
        nombre: row.nombre,
        email: row.email,
        totalCuentas: Number(row.total_cuentas),
        montoCartera: Number(row.monto_cartera),
        cuentasRiesgo: Number(row.cuentas_riesgo),
        acuerdosActivos: Number(row.acuerdos_activos),
        montoRecuperado: Number(row.monto_recuperado),
        facturasSubidas: Number(row.facturas_subidas),
    };
}

function mapHistorialPago(row: any): HistorialPago {
    return {
        id: row.id,
        cuentaId: row.cuenta_id,
        acuerdoId: row.acuerdo_id,
        userId: row.user_id,
        fechaPago: row.fecha_pago,
        monto: Number(row.monto),
        moneda: row.moneda ?? "CRC",
        metodo: row.metodo ?? null,
        referencia: row.referencia ?? null,
        anulado: row.anulado ?? false,
        motivoAnulacion: row.motivo_anulacion ?? null,
        facturaUrl: row.factura_url,
        createdAt: row.created_at,
    };
}

// ---------------------------------------------------------------------------
// cuenta_cartera
// ---------------------------------------------------------------------------

// Columnas de cuenta_cartera más el nombre de su estado (join por FK).
export const CUENTA_SELECT = "*, estados_cuenta(nombre), clientes(nombre)";

/**
 * Cuentas de cartera que el usuario actual puede ver (lo decide el RLS:
 * hoy cada collector ve todas). Con `collectorId`, solo las asignadas a él.
 */
export async function fetchCuentasCartera(collectorId?: string): Promise<CuentaCartera[]> {
    let query = supabase.from("cuenta_cartera").select(CUENTA_SELECT).order("saldo_vencido", { ascending: false });
    if (collectorId) query = query.eq("user_id", collectorId);
    const { data, error } = await query;

    if (error) {
        console.error("Error fetching cuentas:", error);
        return [];
    }
    return (data ?? []).map(mapCuentaCartera);
}

/**
 * Cambia el estado de una cuenta. El historial (quién, cuándo, estado
 * anterior) lo registra la base de datos.
 */
export async function actualizarEstadoCuenta(
    id: string,
    estado: string
): Promise<{ error: Error | null }> {
    const { error } = await supabase.from("cuenta_cartera").update({ estado }).eq("id", id);
    if (error) console.error("Error actualizando estado:", error);
    return { error };
}

// ---------------------------------------------------------------------------
// estados_cuenta (catálogo; solo admin crea o edita)
// ---------------------------------------------------------------------------

interface EstadoRow {
    clave: string;
    nombre: string;
    descripcion: string | null;
    orden: number;
    activo: boolean;
    es_sistema: boolean;
}

function mapEstado(row: EstadoRow): EstadoCuenta {
    return {
        clave: row.clave,
        nombre: row.nombre,
        descripcion: row.descripcion ?? null,
        orden: row.orden,
        activo: row.activo,
        esSistema: row.es_sistema,
    };
}

/** Estados de cuenta en orden; por defecto solo los activos. */
export async function fetchEstados(incluirInactivos = false): Promise<EstadoCuenta[]> {
    let query = supabase.from("estados_cuenta").select("*").order("orden").order("nombre");
    if (!incluirInactivos) query = query.eq("activo", true);
    const { data, error } = await query;
    if (error) {
        console.error("Error fetching estados:", error);
        return [];
    }
    return (data ?? []).map(mapEstado);
}

/** «Cliente fuera del país» -> "cliente_fuera_del_pais" */
function claveDesdeNombre(nombre: string): string {
    return nombre
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

/** Agrega un estado al catálogo (requiere rol admin). */
export async function crearEstado(datos: {
    nombre: string;
    descripcion?: string | null;
    orden: number;
}): Promise<{ error: Error | null }> {
    const nombre = datos.nombre.trim();
    const clave = claveDesdeNombre(nombre);
    if (!clave) return { error: new Error("El nombre del estado no es válido.") };

    const { error } = await supabase.from("estados_cuenta").insert([
        { clave, nombre, descripcion: datos.descripcion?.trim() || null, orden: datos.orden },
    ]);
    if (error) console.error("Error creando estado:", error);
    return { error };
}

/** Edita nombre, descripción, orden o si está activo (requiere rol admin). */
export async function actualizarEstado(
    clave: string,
    cambios: Partial<Pick<EstadoCuenta, "nombre" | "descripcion" | "orden" | "activo">>
): Promise<{ error: Error | null }> {
    const { error } = await supabase.from("estados_cuenta").update(cambios).eq("clave", clave);
    if (error) console.error("Error actualizando estado:", error);
    return { error };
}

// ---------------------------------------------------------------------------
// tareas
// ---------------------------------------------------------------------------

/** Tareas pendientes (no completadas) de un usuario. */
export async function fetchTareasPendientes(userId: string): Promise<Tarea[]> {
    const { data, error } = await supabase
        .from("tareas")
        .select("*")
        .eq("user_id", userId)
        .eq("completado", false);

    if (error) {
        console.error("Error fetchTareas:", error);
        return [];
    }
    return (data ?? []).map(mapTarea);
}

/** Crea una tarea nueva y devuelve la fila insertada. */
export async function crearTarea(
    userId: string,
    nombre: string,
    descripcion: string
): Promise<Tarea | null> {
    const { data, error } = await supabase
        .from("tareas")
        .insert([{ user_id: userId, nombre, descripcion }])
        .select();

    if (error || !data || data.length === 0) {
        console.error("Error creating tarea:", error);
        return null;
    }
    return mapTarea(data[0]);
}

/** Marca una tarea como completada. */
export async function completarTarea(id: string): Promise<{ error: Error | null }> {
    const { error } = await supabase.from("tareas").update({ completado: true }).eq("id", id);
    if (error) console.error("Error completing tarea:", error);
    return { error };
}

// ---------------------------------------------------------------------------
// acuerdos
// ---------------------------------------------------------------------------

/** Acuerdos de pago de un usuario. */
export async function fetchAcuerdos(userId: string): Promise<Acuerdo[]> {
    const { data, error } = await supabase
        .from("acuerdos")
        .select("*")
        .eq("user_id", userId);

    if (error) {
        console.error("Error fetching acuerdos:", error);
        return [];
    }
    return (data ?? []).map(mapAcuerdo);
}

export interface AcuerdoPayload {
    userId: string;
    persona: string;
    montoAcuerdo: string | number;
    fechaPago: string;
    montoDeuda: number;
    cuota: number;
    fechaAcuerdo: string;
    numeroPagos: number;
    frecuencia: string;
    tipoAcuerdo: string;
    fechaVencimiento: string;
    /** Cuenta del acuerdo: al crearlo, la base la pasa a «Acuerdo de pago». */
    cuentaId?: string | null;
}

/** Crea un acuerdo nuevo, o actualiza uno existente si se pasa `id`. */
export async function guardarAcuerdo(
    payload: AcuerdoPayload,
    id?: string
): Promise<{ error: Error | null }> {
    const row = {
        user_id: payload.userId,
        persona: payload.persona,
        monto_acuerdo: String(payload.montoAcuerdo),
        fecha_pago: payload.fechaPago,
        monto_deuda: payload.montoDeuda,
        cuota: payload.cuota,
        fecha_acuerdo: payload.fechaAcuerdo,
        numero_pagos: payload.numeroPagos,
        frecuencia: payload.frecuencia,
        tipo_acuerdo: payload.tipoAcuerdo,
        fecha_vencimiento: payload.fechaVencimiento,
        ...(payload.cuentaId ? { cuenta_id: payload.cuentaId } : {}),
    };

    const { error } = id
        ? await supabase.from("acuerdos").update(row).eq("id", id)
        : await supabase.from("acuerdos").insert([row]);

    if (error) console.error("Error guardando acuerdo:", error);
    return { error };
}

/** Elimina un acuerdo de pago. */
export async function eliminarAcuerdo(id: string): Promise<{ error: Error | null }> {
    const { error } = await supabase.from("acuerdos").delete().eq("id", id);
    if (error) console.error("Error deleting acuerdo:", error);
    return { error };
}

// ---------------------------------------------------------------------------
// historial_pagos
// ---------------------------------------------------------------------------

/** Historial de pagos asociado a una cuenta de cartera. */
export async function fetchHistorialPorCuenta(cuentaId: string): Promise<HistorialPago[]> {
    const { data, error } = await supabase
        .from("historial_pagos")
        .select("*")
        .eq("cuenta_id", cuentaId)
        .order("fecha_pago", { ascending: false });

    if (error) {
        console.error("Error al obtener historial de pagos:", error);
        return [];
    }
    return (data ?? []).map(mapHistorialPago);
}

/** Historial de pagos completo de un usuario (todas sus cuentas/acuerdos). */
export async function fetchHistorialPorUsuario(userId: string): Promise<HistorialPago[]> {
    const { data, error } = await supabase
        .from("historial_pagos")
        .select("*")
        .eq("user_id", userId);

    if (error) {
        console.error("Error fetchPagos:", error);
        return [];
    }
    return (data ?? []).map(mapHistorialPago);
}

/**
 * Sube el comprobante de un pago al bucket privado `facturas` y devuelve su
 * ruta. Se abre con abrirArchivo (enlace firmado, solo con sesión).
 */
export async function subirFactura(file: File, clienteNombre: string): Promise<string> {
    const fileExt = file.name.split(".").pop();
    const cleanClientName = clienteNombre.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
    const fileName = `${cleanClientName}/${Date.now()}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
        .from("facturas")
        .upload(fileName, file, { cacheControl: "3600", upsert: false });

    if (uploadError) throw uploadError;
    return fileName;
}

/** Abre un archivo privado en una pestaña nueva con un enlace firmado de 60 s. */
export async function abrirArchivo(bucket: "facturas" | "documentos", ruta: string): Promise<{ error: Error | null }> {
    // Pagos antiguos guardaban la URL pública completa: se extrae la ruta.
    const rutaLimpia = ruta.includes(`/object/public/${bucket}/`)
        ? ruta.split(`/object/public/${bucket}/`)[1]
        : ruta;
    const ventana = window.open("", "_blank");
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(rutaLimpia, 60);
    if (error || !data) {
        ventana?.close();
        return { error: error ?? new Error("No se pudo abrir el archivo.") };
    }
    if (ventana) ventana.location.href = data.signedUrl;
    return { error: null };
}

// ---------------------------------------------------------------------------
// Roles y administración (tabla profiles)
// ---------------------------------------------------------------------------

/** Perfil (con rol) del usuario autenticado actual. */
export async function fetchMiPerfil(): Promise<Perfil | null> {
    const userId = await getCurrentUserId();
    if (!userId) return null;

    const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single();
    if (error || !data) {
        console.error("Error fetching perfil:", error);
        return null;
    }
    return mapPerfil(data);
}

/** Todos los perfiles (solo un admin puede ver los de otros usuarios, por RLS). */
export async function fetchTodosLosPerfiles(): Promise<Perfil[]> {
    const { data, error } = await supabase.from("profiles").select("*").order("email");
    if (error) {
        console.error("Error fetching perfiles:", error);
        return [];
    }
    return (data ?? []).map(mapPerfil);
}

/** Perfiles con rol "collector" — para asignar cuentas o filtrar reportes. */
export async function fetchCollectors(): Promise<Perfil[]> {
    const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("role", "collector")
        .order("email");

    if (error) {
        console.error("Error fetching collectors:", error);
        return [];
    }
    return (data ?? []).map(mapPerfil);
}

/** Cambia el rol de un usuario (solo permitido a un admin, por RLS). */
export async function actualizarRolUsuario(userId: string, rol: Rol): Promise<{ error: Error | null }> {
    const { error } = await supabase.from("profiles").update({ role: rol }).eq("id", userId);
    if (error) console.error("Error actualizando rol:", error);
    return { error };
}

export interface NuevoUsuarioInput {
    email: string;
    password: string;
    rol: Rol;
    /** Obligatorio cuando rol es "cliente". */
    clienteId?: string;
}

/**
 * Registra un usuario nuevo desde el panel de admin. El registro público
 * (auto-signup) está deshabilitado; esta es la única puerta de entrada para
 * crear cuentas, y la ruta server-side (/api/admin/usuarios) vuelve a
 * verificar que quien llama sea admin antes de crear nada — el chequeo de
 * rol en el cliente es solo para la UI, no es la barrera de seguridad real.
 *
 * La contraseña que pone el admin es solo temporal: la ruta le manda al
 * usuario un correo de "restablecer contraseña" (ver /actualizar-password)
 * para que defina la suya antes de entrar con sus credenciales.
 */
export async function registrarUsuario(
    datos: NuevoUsuarioInput
): Promise<{ error: string | null; aviso?: string }> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return { error: "No hay una sesión activa." };

    try {
        const res = await fetch("/api/admin/usuarios", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify(datos),
        });
        const body = await res.json();

        if (!res.ok) {
            console.error("Error registrando usuario:", body.error);
            return { error: body.error || "No se pudo registrar el usuario." };
        }
        return { error: null, aviso: body.avisoCorreo };
    } catch (err) {
        console.error("Error registrando usuario:", err);
        return { error: "No se pudo contactar al servidor." };
    }
}

// ---------------------------------------------------------------------------
// Cartera — vistas y acciones de admin
// ---------------------------------------------------------------------------

/**
 * Activa o desactiva un usuario (requiere rol admin). Pasa por la API del
 * servidor porque además de profiles.activo bloquea el inicio de sesión.
 */
export async function actualizarActivoUsuario(userId: string, activo: boolean): Promise<{ error: Error | null }> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return { error: new Error("No hay sesión activa.") };
    const res = await fetch("/api/admin/usuarios", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ userId, activo }),
    });
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        return { error: new Error(body.error || "No se pudo actualizar el usuario.") };
    }
    return { error: null };
}

/** Valor de configuración (tabla configuracion). */
export async function fetchConfiguracion<T>(clave: string, porDefecto: T): Promise<T> {
    const { data, error } = await supabase.from("configuracion").select("valor").eq("clave", clave).maybeSingle();
    if (error || !data) return porDefecto;
    return data.valor as T;
}

/** Cambia un valor de configuración (requiere rol admin). */
export async function guardarConfiguracion(clave: string, valor: unknown): Promise<{ error: Error | null }> {
    const { error } = await supabase.from("configuracion").update({ valor }).eq("clave", clave);
    return { error };
}

export interface RegistroAuditoria {
    id: number;
    tabla: string;
    registroId: string;
    accion: string;
    antes: Record<string, unknown> | null;
    despues: Record<string, unknown> | null;
    usuario: string | null;
    fecha: string;
}

/** Últimos registros de auditoría (requiere rol admin). */
export async function fetchAuditoria(limite = 200): Promise<RegistroAuditoria[]> {
    const { data, error } = await supabase
        .from("auditoria")
        .select("*")
        .order("fecha", { ascending: false })
        .limit(limite);
    if (error) {
        console.error("Error fetching auditoría:", error);
        return [];
    }
    return (data ?? []).map((row) => ({
        id: row.id,
        tabla: row.tabla,
        registroId: row.registro_id,
        accion: row.accion,
        antes: row.antes,
        despues: row.despues,
        usuario: row.usuario,
        fecha: row.fecha,
    }));
}

/** Todos los acuerdos de todos los collectors (requiere rol admin). */
export async function fetchTodosLosAcuerdos(): Promise<Acuerdo[]> {
    const { data, error } = await supabase.from("acuerdos").select("*");
    if (error) {
        console.error("Error fetching todos los acuerdos:", error);
        return [];
    }
    return (data ?? []).map(mapAcuerdo);
}

/** Datos de alta o edición de una cuenta (cliente = nombre del deudor). */
export interface DatosCuenta {
    cliente: string;
    clienteId: string;
    cedula: string | null;
    telefono: string | null;
    correo: string | null;
    moneda: string;
    saldoVencido: number;
    collectorId: string | null;
    estado: string;
}

function filaCuenta(d: DatosCuenta) {
    return {
        cliente: d.cliente,
        cliente_id: d.clienteId,
        cedula: d.cedula,
        telefono: d.telefono,
        correo: d.correo,
        moneda: d.moneda,
        user_id: d.collectorId,
        estado: d.estado,
    };
}

/**
 * Crea cuentas (solo admin, por RLS). El saldo se convierte en su factura de
 * «saldo inicial»; desde ahí cambia solo con facturas y pagos.
 */
export async function crearCuentas(datos: DatosCuenta[]): Promise<{ error: Error | null }> {
    const { error } = await supabase
        .from("cuenta_cartera")
        .insert(datos.map((d) => ({ ...filaCuenta(d), saldo_vencido: d.saldoVencido })));
    if (error) console.error("Error creando cuentas:", error);
    return { error };
}

export const crearCuenta = (datos: DatosCuenta) => crearCuentas([datos]);

/** Edita los datos de una cuenta (el saldo no: sale de facturas y pagos). */
export async function editarCuenta(id: string, datos: DatosCuenta): Promise<{ error: Error | null }> {
    const { error } = await supabase.from("cuenta_cartera").update(filaCuenta(datos)).eq("id", id);
    if (error) console.error("Error editando cuenta:", error);
    return { error };
}

/** Reasigna un acuerdo de pago existente a otro collector. */
export async function reasignarAcuerdo(
    acuerdoId: string,
    nuevoCollectorId: string
): Promise<{ error: Error | null }> {
    const { error } = await supabase
        .from("acuerdos")
        .update({ user_id: nuevoCollectorId })
        .eq("id", acuerdoId);
    if (error) console.error("Error reasignando acuerdo:", error);
    return { error };
}

// ---------------------------------------------------------------------------
// Reportes de rendimiento (requiere rol admin)
// ---------------------------------------------------------------------------

/**
 * Métricas agregadas por collector: cuentas asignadas, monto de cartera,
 * cuentas en riesgo, acuerdos activos, monto recuperado y facturas subidas.
 * Corre en la base de datos vía RPC (ver migración get_rendimiento_collectors)
 * para no tener que traer todas las filas de cada tabla al cliente.
 */
export async function fetchRendimientoCollectors(): Promise<RendimientoCollector[]> {
    const { data, error } = await supabase.rpc("get_rendimiento_collectors");
    if (error) {
        console.error("Error fetching rendimiento de collectors:", error);
        return [];
    }
    return (data ?? []).map(mapRendimiento);
}

export interface MetricasAdmin {
    totalCollectors: number;
    totalCuentas: number;
    montoCartera: number;
    montoRecuperado: number;
    cuentasRiesgo: number;
}


export async function fetchMetricasAdmin(): Promise<MetricasAdmin> {
    const [collectorsRes, cuentasRes, pagosRes] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "collector"),
        supabase.from("cuenta_cartera").select("saldo_vencido, estado"),
        supabase.from("historial_pagos").select("monto"),
    ]);

    if (collectorsRes.error) console.error("Error fetching collectors count:", collectorsRes.error);
    if (cuentasRes.error) console.error("Error fetching cuentas para metricas:", cuentasRes.error);
    if (pagosRes.error) console.error("Error fetching pagos para metricas:", pagosRes.error);

    const totalCollectors = collectorsRes.count ?? 0;

    const cuentas = cuentasRes.data ?? [];
    const totalCuentas = cuentas.length;
    const montoCartera = cuentas.reduce((acc, c) => acc + (Number(c.saldo_vencido) || 0), 0);

    const cuentasRiesgo = cuentas.filter((c) => c.estado === ESTADO_RIESGO).length;

    const pagos = pagosRes.data ?? [];
    const montoRecuperado = pagos.reduce((acc, p) => acc + (Number(p.monto) || 0), 0);

    return {
        totalCollectors,
        totalCuentas,
        montoCartera,
        montoRecuperado,
        cuentasRiesgo,
    };
}

