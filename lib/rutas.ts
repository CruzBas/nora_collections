// Pantalla de inicio de cada rol.
export function rutaInicio(rol?: string | null): string {
  if (rol === "admin") return "/dashboard-admin";
  if (rol === "cliente") return "/portal";
  return "/dashboard-recolectores";
}
