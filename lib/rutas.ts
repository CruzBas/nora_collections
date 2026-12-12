// Pantalla de inicio de cada rol.
export function rutaInicio(rol?: string | null): string {
  if (rol === "admin") return "/dashboard-admin";
  if (rol === "cliente") return "/portal";
  return "/dashboard-recolectores";
}

// Base de las pantallas de staff según la ruta actual (admin o collector).
export function baseStaff(pathname: string): string {
  return pathname.startsWith("/dashboard-admin") ? "/dashboard-admin" : "/dashboard-recolectores";
}

/** Ficha (perfil) de una cuenta. */
export function rutaCuenta(pathname: string, cuentaId: string): string {
  return `${baseStaff(pathname)}/cuentas/${cuentaId}`;
}
