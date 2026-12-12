import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// Recibe correos (Outlook) y llamadas (Ring) y los registra en el historial del
// deudor. La llaman integraciones del servidor (p. ej. un flujo de Power
// Automate o el webhook de Ring) con el token INTEGRACIONES_TOKEN; nunca el
// navegador. El mismo evento (origen + id) no se registra dos veces.
//
// POST { origen: "outlook" | "ring", id, tipo: "correo" | "llamada",
//        contacto (correo o teléfono del deudor), fecha (ISO),
//        texto?, duracion_segundos?, usuario_email? (collector) }

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const tokenIntegraciones = process.env.INTEGRACIONES_TOKEN || "";

function tokenValido(recibido: string): boolean {
  const a = Buffer.from(recibido);
  const b = Buffer.from(tokenIntegraciones);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!serviceRoleKey || !tokenIntegraciones) {
    return Response.json({ error: "Integraciones no configuradas en el servidor." }, { status: 503 });
  }
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token || !tokenValido(token)) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }

  let body: {
    origen?: string; id?: string; tipo?: string; contacto?: string; fecha?: string;
    texto?: string; duracion_segundos?: number; usuario_email?: string;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Cuerpo de la petición inválido." }, { status: 400 });
  }

  const { origen, id, tipo, contacto, fecha, texto, duracion_segundos, usuario_email } = body;
  if ((origen !== "outlook" && origen !== "ring") || (tipo !== "correo" && tipo !== "llamada")) {
    return Response.json({ error: "origen debe ser outlook o ring, y tipo correo o llamada." }, { status: 400 });
  }
  if (!id || !contacto) {
    return Response.json({ error: "id y contacto son obligatorios." }, { status: 400 });
  }
  if (fecha && Number.isNaN(Date.parse(fecha))) {
    return Response.json({ error: "fecha no válida (usa ISO 8601)." }, { status: 400 });
  }
  if (duracion_segundos !== undefined && !(Number.isFinite(duracion_segundos) && duracion_segundos >= 0)) {
    return Response.json({ error: "duracion_segundos no válida." }, { status: 400 });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await admin.rpc("registrar_evento_externo", {
    p_origen: origen,
    p_identificador: String(id),
    p_tipo: tipo,
    p_contacto: String(contacto),
    p_fecha: fecha ?? new Date().toISOString(),
    p_texto: texto?.slice(0, 4000) ?? null,
    p_datos: duracion_segundos !== undefined ? { duracion_segundos } : {},
    p_usuario_email: usuario_email ?? null,
  });
  if (error) {
    console.error("Error registrando evento externo:", error);
    return Response.json({ error: error.message }, { status: 400 });
  }
  return Response.json(data);
}
