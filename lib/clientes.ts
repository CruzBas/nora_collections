// Clientes (empresas que asignan cartera) y portal del cliente.
import { supabase } from "@/lib/supabase";
import { Cliente, Perfil, PortalResumen } from "@/app/components/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapCliente(row: any): Cliente {
  return {
    id: row.id,
    nombre: row.nombre,
    identificacion: row.identificacion,
    contactoNombre: row.contacto_nombre,
    contactoCorreo: row.contacto_correo,
    contactoTelefono: row.contacto_telefono,
    activo: row.activo,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Clientes visibles (el equipo ve todos; un usuario cliente, solo el suyo). */
export async function fetchClientes(soloActivos = false): Promise<Cliente[]> {
  let query = supabase.from("clientes").select("*").order("nombre");
  if (soloActivos) query = query.eq("activo", true);
  const { data, error } = await query;
  if (error) {
    console.error("Error fetching clientes:", error);
    return [];
  }
  return (data ?? []).map(mapCliente);
}

export type DatosCliente = Omit<Cliente, "id">;

/** Crea (id null) o edita un cliente. Solo admin, por RLS. */
export async function guardarCliente(id: string | null, d: DatosCliente): Promise<{ error: Error | null }> {
  const fila = {
    nombre: d.nombre.trim(),
    identificacion: d.identificacion?.trim() || null,
    contacto_nombre: d.contactoNombre?.trim() || null,
    contacto_correo: d.contactoCorreo?.trim().toLowerCase() || null,
    contacto_telefono: d.contactoTelefono?.trim() || null,
    activo: d.activo,
  };
  const { error } = id
    ? await supabase.from("clientes").update(fila).eq("id", id)
    : await supabase.from("clientes").insert(fila);
  if (error) console.error("Error guardando cliente:", error);
  return { error };
}

/** Usuarios del portal de cada cliente (solo los ve el equipo). */
export async function fetchUsuariosPortal(): Promise<Perfil[]> {
  const { data, error } = await supabase.from("profiles").select("*").eq("role", "cliente").order("email");
  if (error) {
    console.error("Error fetching usuarios del portal:", error);
    return [];
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    email: row.email,
    nombre: row.nombre,
    rol: row.role,
    activo: row.activo ?? true,
    clienteId: row.cliente_id,
  }));
}

/**
 * Totales del portal. Un usuario cliente siempre recibe los de su propio
 * cliente (el servidor ignora clienteId); un admin puede pedir los de uno.
 */
export async function fetchPortalResumen(clienteId?: string): Promise<{ data: PortalResumen | null; error: Error | null }> {
  const { data, error } = await supabase.rpc("portal_resumen", clienteId ? { p_cliente: clienteId } : {});
  if (error || !data) return { data: null, error: error ?? new Error("Sin datos") };
  return {
    data: {
      cliente: data.cliente,
      actualizado: data.actualizado,
      monedas: (data.monedas ?? []).map((m: { moneda: string; total: number; cuentas: number; negociacion_monto: number; negociacion_cuentas: number }) => ({
        moneda: m.moneda,
        total: Number(m.total),
        cuentas: m.cuentas,
        negociacionMonto: Number(m.negociacion_monto),
        negociacionCuentas: m.negociacion_cuentas,
      })),
      porEstado: (data.por_estado ?? []).map((e: { estado: string; nombre: string; moneda: string; monto: number; cuentas: number }) => ({
        ...e,
        monto: Number(e.monto),
      })),
    },
    error: null,
  };
}
