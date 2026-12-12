// Datos del perfil del deudor y del trabajo diario del collector:
// actividades (gestiones y comentarios), documentos, resultado rápido,
// cola del día, plantillas de correo, promesas y cambios en grupo.

import { supabase } from "@/lib/supabase";
import { CUENTA_SELECT, mapCuentaCartera } from "@/lib/appdata";
import type { CuentaCartera } from "@/app/components/types";

type Resultado<T = null> = { data: T | null; error: Error | null };

export type Canal = "llamada" | "whatsapp" | "correo" | "sms" | "visita";
export const CANALES: { valor: Canal; etiqueta: string }[] = [
  { valor: "llamada", etiqueta: "Llamada" },
  { valor: "whatsapp", etiqueta: "WhatsApp" },
  { valor: "correo", etiqueta: "Correo" },
  { valor: "sms", etiqueta: "SMS" },
  { valor: "visita", etiqueta: "Visita" },
];

export interface Actividad {
  id: string;
  cuentaId: string | null;
  tipo: "gestion" | "comentario" | "correo" | "llamada";
  canal: Canal | null;
  resultado: string | null;
  texto: string | null;
  estadoAnterior: string | null;
  estadoNuevo: string | null;
  seguimientoNuevo: string | null;
  autor: string | null;
  fecha: string;
  origen: "manual" | "outlook" | "ring";
  datos: Record<string, unknown> | null;
}

export interface ResultadoRapido {
  clave: string;
  etiqueta: string;
  estado: string;
  diasSeguimiento: number | null;
  sinRetroceso: boolean;
  orden: number;
}

export interface Plantilla {
  clave: string;
  nombre: string;
  asunto: string;
  cuerpo: string;
}

export interface Documento {
  id: string;
  cuentaId: string;
  ruta: string;
  nombre: string;
  tipoMime: string;
  tamano: number | null;
  subidoPor: string | null;
  createdAt: string;
}

export interface Promesa {
  id: string;
  cuentaId: string;
  monto: number;
  fecha: string;
  estado: "pendiente" | "cumplida" | "incumplida";
  creadoPor: string | null;
}

export interface CambioEstado {
  id: string;
  estadoAnterior: string | null;
  estadoNuevo: string;
  cambiadoPor: string | null;
  cambiadoEn: string;
}

export interface ResultadoGestion {
  actividadId: string;
  estadoAnterior: string;
  estadoNuevo: string;
  seguimientoAnterior: string | null;
  seguimientoNuevo: string | null;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- filas de Supabase sin tipos generados */
const mapActividad = (r: any): Actividad => ({
  id: r.id,
  cuentaId: r.cuenta_id,
  tipo: r.tipo,
  canal: r.canal,
  resultado: r.resultado,
  texto: r.texto,
  estadoAnterior: r.estado_anterior,
  estadoNuevo: r.estado_nuevo,
  seguimientoNuevo: r.seguimiento_nuevo,
  autor: r.autor,
  fecha: r.fecha,
  origen: r.origen,
  datos: r.datos,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

// ---------------------------------------------------------------------------
// Cuenta
// ---------------------------------------------------------------------------

export async function fetchCuenta(id: string): Promise<CuentaCartera | null> {
  const { data, error } = await supabase.from("cuenta_cartera").select(CUENTA_SELECT).eq("id", id).maybeSingle();
  if (error || !data) return null;
  return mapCuentaCartera(data);
}

/** Busca cuentas por nombre del deudor, cédula, teléfono o correo. */
export async function buscarCuentas(texto: string): Promise<CuentaCartera[]> {
  const q = texto.replace(/[,()%*\\]/g, " ").trim();
  if (q.length < 2) return [];
  const { data, error } = await supabase
    .from("cuenta_cartera")
    .select(CUENTA_SELECT)
    .or(`cliente.ilike.%${q}%,cedula.ilike.%${q}%,telefono.ilike.%${q}%,correo.ilike.%${q}%`)
    .order("cliente")
    .limit(8);
  if (error) return [];
  return (data ?? []).map(mapCuentaCartera);
}

/** Guarda un dato de contacto; devuelve el valor como quedó (normalizado). */
export async function actualizarCampoCuenta(
  id: string,
  campo: "telefono" | "correo" | "cedula" | "cliente",
  valor: string
): Promise<Resultado<string | null>> {
  const { data, error } = await supabase
    .from("cuenta_cartera")
    .update({ [campo]: valor.trim() || null })
    .eq("id", id)
    .select(campo)
    .single();
  if (error) return { data: null, error };
  return { data: (data as Record<string, string | null>)[campo] ?? null, error: null };
}

/** Cambia el estado de varias cuentas (cada cambio queda en el historial). */
export async function actualizarEstadoEnGrupo(ids: string[], estado: string): Promise<Resultado<number>> {
  const { data, error } = await supabase.from("cuenta_cartera").update({ estado }).in("id", ids).select("id");
  return { data: data?.length ?? 0, error };
}

/** Asigna (o desasigna con null) varias cuentas a un collector. Solo admin. */
export async function asignarEnGrupo(ids: string[], collectorId: string | null): Promise<Resultado<number>> {
  const { data, error } = await supabase.from("cuenta_cartera").update({ user_id: collectorId }).in("id", ids).select("id");
  return { data: data?.length ?? 0, error };
}

/** Cuántas cuentas no tienen teléfono, correo o collector. */
export async function contarDatosPorCompletar(): Promise<{ sinTelefono: number; sinCorreo: number; sinCollector: number; sinVencimiento: number }> {
  const contar = async (columna: string) => {
    const { count } = await supabase
      .from("cuenta_cartera")
      .select("id", { count: "exact", head: true })
      .is(columna, null)
      .gt("saldo_vencido", 0);
    return count ?? 0;
  };
  const [sinTelefono, sinCorreo, sinCollector, sinVencimiento] = await Promise.all([
    contar("telefono"), contar("correo"), contar("user_id"), contar("vencimiento_pendiente"),
  ]);
  return { sinTelefono, sinCorreo, sinCollector, sinVencimiento };
}

// ---------------------------------------------------------------------------
// Actividades e historial
// ---------------------------------------------------------------------------

export async function fetchActividades(cuentaId: string): Promise<Actividad[]> {
  const { data, error } = await supabase
    .from("actividades")
    .select("*")
    .eq("cuenta_id", cuentaId)
    .order("fecha", { ascending: false });
  if (error) return [];
  return (data ?? []).map(mapActividad);
}

export async function fetchHistorialEstados(cuentaId: string): Promise<CambioEstado[]> {
  const { data, error } = await supabase
    .from("cuenta_estado_historial")
    .select("*")
    .eq("cuenta_id", cuentaId)
    .order("cambiado_en", { ascending: false });
  if (error) return [];
  return (data ?? []).map((r) => ({
    id: r.id,
    estadoAnterior: r.estado_anterior,
    estadoNuevo: r.estado_nuevo,
    cambiadoPor: r.cambiado_por,
    cambiadoEn: r.cambiado_en,
  }));
}

/** Guarda un comentario; el autor y la hora los pone el servidor. */
export async function crearComentario(cuentaId: string, texto: string): Promise<Resultado<Actividad>> {
  const { data, error } = await supabase
    .from("actividades")
    .insert([{ cuenta_id: cuentaId, tipo: "comentario", texto: texto.trim() }])
    .select("*")
    .single();
  return { data: data ? mapActividad(data) : null, error };
}

/** Elimina un comentario (solo admin; queda en la auditoría). */
export async function eliminarActividad(id: string): Promise<Resultado<number>> {
  const { data, error } = await supabase.from("actividades").delete().eq("id", id).select("id");
  if (!error && (data?.length ?? 0) === 0) return { data: 0, error: new Error("No tienes permiso para eliminarlo.") };
  return { data: data?.length ?? 0, error };
}

// ---------------------------------------------------------------------------
// Gestión, resultado rápido, deshacer y cola del día
// ---------------------------------------------------------------------------

export async function registrarGestion(params: {
  cuentaId: string;
  canal: Canal;
  resultado?: string | null;
  estado?: string | null;
  nota?: string | null;
  seguimiento?: string | null;
  promesaMonto?: number | null;
  promesaFecha?: string | null;
}): Promise<Resultado<ResultadoGestion>> {
  const { data, error } = await supabase.rpc("registrar_gestion", {
    p_cuenta: params.cuentaId,
    p_canal: params.canal,
    p_resultado: params.resultado ?? null,
    p_estado: params.estado ?? null,
    p_nota: params.nota ?? null,
    p_seguimiento: params.seguimiento || null,
    p_promesa_monto: params.promesaMonto ?? null,
    p_promesa_fecha: params.promesaFecha || null,
  });
  if (error || !data) return { data: null, error: error ?? new Error("No se pudo guardar la gestión.") };
  return {
    data: {
      actividadId: data.actividad_id,
      estadoAnterior: data.estado_anterior,
      estadoNuevo: data.estado_nuevo,
      seguimientoAnterior: data.seguimiento_anterior,
      seguimientoNuevo: data.seguimiento_nuevo,
    },
    error: null,
  };
}

export async function deshacerGestion(actividadId: string): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc("deshacer_gestion", { p_actividad: actividadId });
  return { error };
}

/** Ids de la cola del día, en orden. */
export async function fetchColaDelDia(): Promise<string[]> {
  const { data, error } = await supabase.rpc("cola_del_dia");
  if (error) return [];
  return (data ?? []).map((r: { cuenta_id: string }) => r.cuenta_id);
}

export async function fetchResultadosRapidos(): Promise<ResultadoRapido[]> {
  const { data, error } = await supabase.from("resultados_rapidos").select("*").order("orden");
  if (error) return [];
  return (data ?? []).map((r) => ({
    clave: r.clave,
    etiqueta: r.etiqueta,
    estado: r.estado,
    diasSeguimiento: r.dias_seguimiento,
    sinRetroceso: r.sin_retroceso,
    orden: r.orden,
  }));
}

/** Cambia los días de seguimiento de un botón (solo admin). */
export async function actualizarDiasResultado(clave: string, dias: number | null): Promise<{ error: Error | null }> {
  const { error } = await supabase.from("resultados_rapidos").update({ dias_seguimiento: dias }).eq("clave", clave);
  return { error };
}

export async function fetchPromesas(cuentaId: string): Promise<Promesa[]> {
  const { data, error } = await supabase
    .from("promesas_pago")
    .select("*")
    .eq("cuenta_id", cuentaId)
    .order("fecha", { ascending: false });
  if (error) return [];
  return (data ?? []).map((r) => ({
    id: r.id,
    cuentaId: r.cuenta_id,
    monto: Number(r.monto),
    fecha: r.fecha,
    estado: r.estado,
    creadoPor: r.creado_por,
  }));
}

export interface PromesaListada extends Promesa {
  deudor: string;
  moneda: string;
  collectorId: string | null;
}

/** Promesas pendientes de todas las cuentas visibles, de la más antigua a la más nueva. */
export async function fetchPromesasPendientes(): Promise<PromesaListada[]> {
  const { data, error } = await supabase
    .from("promesas_pago")
    .select("*, cuenta_cartera(cliente, moneda, user_id)")
    .eq("estado", "pendiente")
    .order("fecha");
  if (error) {
    console.error("Error fetching promesas:", error);
    return [];
  }
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  return (data ?? []).map((r: any) => ({
    id: r.id,
    cuentaId: r.cuenta_id,
    monto: Number(r.monto),
    fecha: r.fecha,
    estado: r.estado,
    creadoPor: r.creado_por,
    deudor: r.cuenta_cartera?.cliente ?? "",
    moneda: r.cuenta_cartera?.moneda ?? "CRC",
    collectorId: r.cuenta_cartera?.user_id ?? null,
  }));
}

// ---------------------------------------------------------------------------
// Plantillas de correo
// ---------------------------------------------------------------------------

export async function fetchPlantillas(): Promise<Plantilla[]> {
  const { data, error } = await supabase.from("plantillas_correo").select("*").order("orden");
  if (error) return [];
  return (data ?? []).map((r) => ({ clave: r.clave, nombre: r.nombre, asunto: r.asunto, cuerpo: r.cuerpo }));
}

export async function actualizarPlantilla(clave: string, cambios: { asunto: string; cuerpo: string }): Promise<{ error: Error | null }> {
  const { error } = await supabase.from("plantillas_correo").update(cambios).eq("clave", clave);
  return { error };
}

/** Rellena {deudor} {saldo} {cliente} {collector} en un texto de plantilla. */
export function rellenarPlantilla(texto: string, valores: Record<string, string>): string {
  return texto.replace(/\{(\w+)\}/g, (m, clave: string) => valores[clave] ?? m);
}

// ---------------------------------------------------------------------------
// Documentos (bucket privado «documentos»)
// ---------------------------------------------------------------------------

export const TIPOS_DOCUMENTO = ["application/pdf", "image/jpeg", "image/png"];

export async function fetchDocumentos(cuentaId: string): Promise<Documento[]> {
  const { data, error } = await supabase
    .from("documentos")
    .select("*")
    .eq("cuenta_id", cuentaId)
    .order("created_at", { ascending: false });
  if (error) return [];
  return (data ?? []).map((r) => ({
    id: r.id,
    cuentaId: r.cuenta_id,
    ruta: r.ruta,
    nombre: r.nombre,
    tipoMime: r.tipo_mime,
    tamano: r.tamano,
    subidoPor: r.subido_por,
    createdAt: r.created_at,
  }));
}

export async function subirDocumento(cuentaId: string, file: File): Promise<Resultado<Documento>> {
  if (!TIPOS_DOCUMENTO.includes(file.type)) {
    return { data: null, error: new Error("Solo se aceptan archivos PDF, JPG o PNG.") };
  }
  if (file.size > 10 * 1024 * 1024) {
    return { data: null, error: new Error("El archivo supera los 10 MB.") };
  }
  const nombreSeguro = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_");
  const ruta = `${cuentaId}/${Date.now()}-${nombreSeguro}`;
  const { error: errorSubida } = await supabase.storage.from("documentos").upload(ruta, file, { upsert: false });
  if (errorSubida) return { data: null, error: errorSubida };

  const { data, error } = await supabase
    .from("documentos")
    .insert([{ cuenta_id: cuentaId, ruta, nombre: file.name, tipo_mime: file.type, tamano: file.size }])
    .select("*")
    .single();
  if (error || !data) return { data: null, error: error ?? new Error("No se pudo registrar el documento.") };
  return {
    data: {
      id: data.id,
      cuentaId: data.cuenta_id,
      ruta: data.ruta,
      nombre: data.nombre,
      tipoMime: data.tipo_mime,
      tamano: data.tamano,
      subidoPor: data.subido_por,
      createdAt: data.created_at,
    },
    error: null,
  };
}

// ---------------------------------------------------------------------------
// Bandeja «Sin asignar»: correos y llamadas que no coincidieron con una sola cuenta
// ---------------------------------------------------------------------------

export async function fetchSinAsignar(): Promise<Actividad[]> {
  const { data, error } = await supabase
    .from("actividades")
    .select("*")
    .is("cuenta_id", null)
    .order("fecha", { ascending: false })
    .limit(200);
  if (error) {
    console.error("Error fetching bandeja sin asignar:", error);
    return [];
  }
  return (data ?? []).map(mapActividad);
}

/** Asigna un evento de la bandeja a una cuenta (solo si sigue sin asignar). */
export async function asignarActividad(actividadId: string, cuentaId: string): Promise<{ error: Error | null }> {
  const { data, error } = await supabase
    .from("actividades")
    .update({ cuenta_id: cuentaId })
    .eq("id", actividadId)
    .is("cuenta_id", null)
    .select("id");
  if (error) return { error };
  if (!data?.length) return { error: new Error("Otra persona ya asignó este evento.") };
  return { error: null };
}
