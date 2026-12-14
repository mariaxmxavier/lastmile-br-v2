// pt-BR BRL formatting. Money values are JSON numbers in BRL with 2 decimals.
const formatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats 1000 as "R$ 1.000,00" (plain spaces; Intl uses a no-break space). */
export function formatBRL(value: number): string {
  return formatter.format(value).replace(/ /g, " ");
}
