// Lectura de CSV exportado desde Excel: detecta coma o punto y coma, respeta
// comillas y normaliza los encabezados (minúsculas, sin tildes ni espacios).

export function normalizarEncabezado(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export function leerCSV(texto: string): { encabezados: string[]; filas: Record<string, string>[] } {
  const limpio = texto.replace(/^\uFEFF/, "");
  const primeraLinea = limpio.split(/\r?\n/, 1)[0] ?? "";
  const separador = (primeraLinea.match(/;/g)?.length ?? 0) > (primeraLinea.match(/,/g)?.length ?? 0) ? ";" : ",";

  const registros: string[][] = [];
  let campo = "";
  let fila: string[] = [];
  let entreComillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') {
        entreComillas = false;
      } else {
        campo += c;
      }
    } else if (c === '"') {
      entreComillas = true;
    } else if (c === separador) {
      fila.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && limpio[i + 1] === "\n") i++;
      fila.push(campo);
      registros.push(fila);
      fila = [];
      campo = "";
    } else {
      campo += c;
    }
  }
  if (campo !== "" || fila.length > 0) {
    fila.push(campo);
    registros.push(fila);
  }

  const noVacios = registros.filter((r) => r.some((v) => v.trim() !== ""));
  if (noVacios.length === 0) return { encabezados: [], filas: [] };
  const encabezados = noVacios[0].map(normalizarEncabezado);
  const filas = noVacios.slice(1).map((r) => Object.fromEntries(encabezados.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { encabezados, filas };
}

/** Primer valor no vacío entre varios nombres posibles de columna. */
export function valor(fila: Record<string, string>, ...nombres: string[]): string {
  for (const n of nombres) {
    const v = fila[n];
    if (v !== undefined && v !== "") return v;
  }
  return "";
}

/** «₡1,234.50», «1.234,50» o «1234.5» → número; NaN si no se entiende. */
export function leerMonto(texto: string): number {
  let t = texto.replace(/[^\d.,-]/g, "");
  if (!t) return NaN;
  const ultimaComa = t.lastIndexOf(",");
  const ultimoPunto = t.lastIndexOf(".");
  if (ultimaComa > ultimoPunto) {
    // La coma es el decimal si quedan 1-2 dígitos después; si no, es de miles.
    t = /,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else {
    t = t.replace(/,/g, "");
  }
  return Number(t);
}

/** «2026-12-31», «31/12/2026» o «31-12-2026» → «2026-12-31»; null si está vacío; "" si es inválida. */
export function leerFecha(texto: string): string | null {
  const t = texto.trim();
  if (!t) return null;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let anio: number, mes: number, dia: number;
  if (m) {
    [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else {
    m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (!m) return "";
    [dia, mes, anio] = [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return "";
  return fecha.toISOString().slice(0, 10);
}

/** Descarga un CSV (UTF-8 con BOM para que Excel respete las tildes). */
export function descargarCSV(nombreArchivo: string, encabezados: string[], filas: unknown[][]): void {
  const celda = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lineas = [encabezados, ...filas].map((f) => f.map(celda).join(","));
  const blob = new Blob(["\uFEFF" + lineas.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombreArchivo;
  a.click();
  URL.revokeObjectURL(url);
}
