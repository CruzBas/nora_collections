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
