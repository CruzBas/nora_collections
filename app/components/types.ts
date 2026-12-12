// Tipos compartidos del módulo de cartera y cobranza
// Se exportan desde aquí para que todos los componentes los reutilicen

// Estados de cuenta: catálogo en la tabla estados_cuenta (los admin agregan
// estados sin cambiar código). El código solo referencia estas claves fijas.
export const ESTADO_NUEVA = "nueva";
export const ESTADO_RIESGO = "escalacion_legal";

export interface EstadoCuenta {
  clave: string;
  nombre: string;
  descripcion: string | null;
  orden: number;
  activo: boolean;
  esSistema: boolean;
}


export interface CuentaCartera {
  id: string;
  cliente: string;
  telefono?: string | null;
  ultPago: string | null;            // último pago no anulado (calculado)
  saldoVencido: number;              // suma de saldos de facturas (calculado)
  vencimientoPendiente?: string | null; // vencimiento de la factura más antigua con saldo
  estado: string;        // clave en estados_cuenta
  estadoNombre: string;  // nombre para mostrar

  collectorId?: string | null;
  // El cliente es la empresa dueña de la cartera (no el deudor: ver `cliente`).
  clienteId?: string;
  clienteNombre?: string;
  cedula?: string | null;
  correo?: string | null;
  moneda?: string;
  proximoSeguimiento?: string | null;
  ultimaGestionAt?: string | null;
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
  moneda: string;
  metodo: string | null;
  referencia: string | null;
  anulado: boolean;
  motivoAnulacion: string | null;
  facturaUrl?: string;   // ruta del comprobante en el bucket privado
  createdAt: string;
}

// --- Roles y administración ---

export type Rol = "admin" | "collector" | "cliente";

export interface Perfil {
  id: string;
  email: string;
  nombre: string | null;
  rol: Rol;
  activo: boolean;
  clienteId: string | null;
}

// Empresa que asigna su cartera a NÖRA.
export interface Cliente {
  id: string;
  nombre: string;
  identificacion: string | null;
  contactoNombre: string | null;
  contactoCorreo: string | null;
  contactoTelefono: string | null;
  activo: boolean;
}

// Lo único que el servidor le entrega al portal: totales por moneda y estado.
export interface PortalResumen {
  cliente: string;
  actualizado: string;
  monedas: { moneda: string; total: number; cuentas: number; negociacionMonto: number; negociacionCuentas: number }[];
  porEstado: { estado: string; nombre: string; moneda: string; monto: number; cuentas: number }[];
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


