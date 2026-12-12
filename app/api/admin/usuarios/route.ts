import { createClient } from "@supabase/supabase-js";

// Ruta server-side: crea usuarios usando la service role key de Supabase.
// Nunca se expone al cliente (no tiene el prefijo NEXT_PUBLIC_) y esta ruta
// verifica que quien llama sea un admin antes de crear nada.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

export async function POST(request: Request) {
  if (!serviceRoleKey) {
    return Response.json(
      { error: "Falta configurar SUPABASE_SERVICE_ROLE_KEY en el servidor (.env.local)." },
      { status: 500 }
    );
  }

  // 1. Extrae y valida el token de sesión de quien hace la petición
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) {
    return Response.json({ error: "No autenticado." }, { status: 401 });
  }

  const clienteVerificador = createClient(supabaseUrl, supabaseAnonKey);
  const { data: { user: llamante }, error: authError } = await clienteVerificador.auth.getUser(token);
  if (authError || !llamante) {
    return Response.json({ error: "Sesión inválida o expirada." }, { status: 401 });
  }

  // 2. Cliente con service role: bypassa RLS, solo vive en este servidor
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 3. Confirma que quien llama es admin ANTES de crear nada
  const { data: perfilLlamante, error: perfilError } = await admin
    .from("profiles")
    .select("role, activo")
    .eq("id", llamante.id)
    .single();

  if (perfilError || perfilLlamante?.role !== "admin" || !perfilLlamante.activo) {
    return Response.json({ error: "Solo un administrador puede registrar usuarios." }, { status: 403 });
  }

  // 4. Valida el payload
  let body: { email?: string; password?: string; rol?: string; clienteId?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Cuerpo de la petición inválido." }, { status: 400 });
  }

  const { email, password, rol, clienteId } = body;
  if (!email || !password || password.length < 6) {
    return Response.json(
      { error: "Correo y contraseña (mínimo 6 caracteres) son obligatorios." },
      { status: 400 }
    );
  }
  if (rol !== "admin" && rol !== "collector" && rol !== "cliente") {
    return Response.json({ error: "Rol inválido." }, { status: 400 });
  }
  if (rol === "cliente") {
    if (!clienteId) {
      return Response.json({ error: "Elige el cliente al que pertenece el usuario." }, { status: 400 });
    }
    const { data: cliente } = await admin.from("clientes").select("id, activo").eq("id", clienteId).maybeSingle();
    if (!cliente?.activo) {
      return Response.json({ error: "El cliente no existe o está inactivo." }, { status: 400 });
    }
  }

  // 5. Crea el usuario ya confirmado (el admin lo está dando de alta a mano,
  //    no necesita confirmar correo)
  //    El rol también va en app_metadata (solo la service role lo escribe)
  //    para que el trigger cree el perfil con ese rol desde el inicio.
  const { data: creado, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: rol === "cliente" ? { rol, cliente_id: clienteId } : { rol },
  });

  if (createError || !creado.user) {
    return Response.json(
      { error: createError?.message || "No se pudo crear el usuario." },
      { status: 400 }
    );
  }

  // 6. Fija el rol y el cliente en el perfil con la sesión del admin (así la
  //    auditoría registra quién lo hizo) y confirma que quedó bien. Si no,
  //    el usuario se borra: nunca debe quedar un usuario con un rol distinto.
  const comoLlamante = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const clienteEsperado = rol === "cliente" ? clienteId! : null;
  const { data: perfil, error: perfilUpdateError } = await comoLlamante
    .from("profiles")
    .update({ role: rol, cliente_id: clienteEsperado })
    .eq("id", creado.user.id)
    .select("role, cliente_id")
    .single();
  if (perfilUpdateError || perfil?.role !== rol || perfil?.cliente_id !== clienteEsperado) {
    await admin.auth.admin.deleteUser(creado.user.id);
    console.error("No se pudo fijar el rol del usuario nuevo:", perfilUpdateError);
    return Response.json({ error: "No se pudo asignar el rol; el usuario no se creó." }, { status: 500 });
  }

  // 7. La contraseña que puso el admin es solo temporal: se le manda al
  //    usuario un correo de "restablecer contraseña" para que ponga la suya.
  //    Al hacer clic queda con una sesión de recuperación en /actualizar-password,
  //    donde define su contraseña real y de ahí entra a la app con sus credenciales.
  const origin = new URL(request.url).origin;
  const clienteCorreo = createClient(supabaseUrl, supabaseAnonKey);
  const { error: resetError } = await clienteCorreo.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/actualizar-password`,
  });
  if (resetError) {
    // El usuario ya quedó creado; solo avisamos que el correo no salió,
    // para que el admin pueda reenviarlo o compartir la contraseña temporal.
    console.error("Usuario creado pero falló el correo de contraseña:", resetError);
    return Response.json({
      id: creado.user.id,
      email: creado.user.email,
      avisoCorreo: "El usuario se creó, pero no se pudo enviar el correo para definir su contraseña.",
    });
  }

  return Response.json({ id: creado.user.id, email: creado.user.email });
}

// Activa o desactiva un usuario. Desactivado: profiles.activo = false (el RLS
// le niega todos los datos al instante, aunque tenga una sesión abierta) y se
// bloquea su inicio de sesión en Supabase Auth. Su historial no se borra.
export async function PATCH(request: Request) {
  if (!serviceRoleKey) {
    return Response.json({ error: "Falta configurar SUPABASE_SERVICE_ROLE_KEY en el servidor." }, { status: 500 });
  }

  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "No autenticado." }, { status: 401 });

  const clienteVerificador = createClient(supabaseUrl, supabaseAnonKey);
  const { data: { user: llamante }, error: authError } = await clienteVerificador.auth.getUser(token);
  if (authError || !llamante) {
    return Response.json({ error: "Sesión inválida o expirada." }, { status: 401 });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: perfilLlamante } = await admin
    .from("profiles")
    .select("role, activo")
    .eq("id", llamante.id)
    .single();
  if (perfilLlamante?.role !== "admin" || !perfilLlamante.activo) {
    return Response.json({ error: "Solo un administrador puede activar o desactivar usuarios." }, { status: 403 });
  }

  let body: { userId?: string; activo?: boolean };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Cuerpo de la petición inválido." }, { status: 400 });
  }
  const { userId, activo } = body;
  if (!userId || typeof activo !== "boolean") {
    return Response.json({ error: "userId y activo son obligatorios." }, { status: 400 });
  }
  if (userId === llamante.id) {
    return Response.json({ error: "No puedes desactivar tu propio usuario." }, { status: 400 });
  }

  // Primero el bloqueo de inicio de sesión; si falla, no se toca el perfil.
  const { error: banError } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: activo ? "none" : "876000h",
  });
  if (banError) {
    return Response.json({ error: banError.message }, { status: 400 });
  }

  // El perfil se actualiza con la sesión del admin (el RLS se lo permite) para
  // que la auditoría registre quién hizo el cambio.
  const comoLlamante = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: updateError } = await comoLlamante.from("profiles").update({ activo }).eq("id", userId);
  if (updateError) {
    return Response.json({ error: updateError.message }, { status: 400 });
  }

  return Response.json({ id: userId, activo });
}
