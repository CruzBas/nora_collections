// Tipos compartidos del módulo de cartera y cobranza
// Se exportan desde aquí para que todos los componentes los reutilicen
export type EtapaCobranza = "Pre-legal" | "Seguimiento" | "Negociación" | "Aviso";


export interface CuentaCartera {
  id: string;
  cliente: string;
  ultPago: string;
  saldoVencido: number;
  diasMora: number;
  etapa: EtapaCobranza;
  // Collector dueño de la cuenta. Solo se llena en las vistas de admin
  // (fetchTodasCuentas); en las vistas de collector se omite.
  collectorId?: string;
}

export interface Tarea {
  id: string;
  user_id: string;
  nombre: string;
  descripcion: string;
  fecha_creacion: string;
  completado: boolean;
}

export interface Card {
  title: string;
  value: number | string;
  icon: string;
  footer: string;
  color: string;


}

export interface Persona {
  id: string;
  nombre: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  deuda: string;
  fechadeUltimoPago: string;
  diasdeMora: number;

}

export interface Acuerdo {
  id: string;
  persona: string;
  fechaVencimiento: string;
  montoAcuerdo: string;
  fechaPago: string;
  montodeuda: number;
  cuota: number,
  fechaAcuerdo: string,
  numeroPagos: number,
  frecuencia: string,
  tipoAcuerdo: string,
  // Collector dueño del acuerdo. Solo se llena en las vistas de admin.
  collectorId?: string;
}

export interface HistorialPago {
  id: string;
  cuentaId?: string;
  acuerdoId?: string;
  userId: string;
  fechaPago: string;
  monto: number;
  facturaUrl?: string;
  createdAt: string;
}

// --- Roles y administración ---

export type Rol = "admin" | "collector";

export interface Perfil {
  id: string;
  email: string;
  nombre: string | null;
  rol: Rol;
}

// Fila del reporte de rendimiento por collector (ver get_rendimiento_collectors)
export interface RendimientoCollector {
  collectorId: string;
  nombre: string | null;
  email: string;
  totalCuentas: number;
  montoCartera: number;
  cuentasRiesgo: number;
  acuerdosActivos: number;
  montoRecuperado: number;
  facturasSubidas: number;
}


