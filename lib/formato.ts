// Formato de montos de NÖRA: ₡24,072,846 (sin decimales cuando son cero).
const formatoColones = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "CRC",
  currencyDisplay: "narrowSymbol",
  maximumFractionDigits: 2,
  trailingZeroDisplay: "stripIfInteger",
});

export const formatColones = (val: number | string | null | undefined) =>
  formatoColones.format(Number(val) || 0);

const formatoDolares = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
  trailingZeroDisplay: "stripIfInteger",
});

/** Monto en su moneda (CRC por defecto). Nunca se suman monedas distintas. */
export const formatMonto = (val: number | string | null | undefined, moneda: string = "CRC") =>
  moneda === "USD" ? formatoDolares.format(Number(val) || 0) : formatColones(val);

// "2026-12-21" se interpreta como fecha local (no UTC) para no correr un día.
const aFecha = (valor: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T00:00:00`) : new Date(valor);

/** 21/12/2026 */
export const formatFecha = (valor: string | null | undefined) =>
  valor ? aFecha(valor).toLocaleDateString("es-CR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

/** 21/12/2026, 3:45 p. m. */
export const formatFechaHora = (valor: string | null | undefined) =>
  valor ? aFecha(valor).toLocaleString("es-CR", { dateStyle: "short", timeStyle: "short" }) : "—";

/** Fecha de hoy en Costa Rica como "YYYY-MM-DD". */
export const hoyCR = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });

/** Suma por moneda y la muestra sin mezclar: "₡1,000 + $50". */
export function formatPorMoneda(filas: { moneda?: string | null; monto: number }[]): string {
  const t = new Map<string, number>();
  filas.forEach((f) => t.set(f.moneda ?? "CRC", (t.get(f.moneda ?? "CRC") ?? 0) + f.monto));
  return t.size ? Array.from(t, ([m, v]) => formatMonto(v, m)).join(" + ") : formatMonto(0);
}
