const formatoColones = new Intl.NumberFormat("es-CR", {
  style: "currency",
  currency: "CRC",
});

export const formatColones = (val: number | string | null | undefined) =>
  formatoColones.format(Number(val) || 0);
