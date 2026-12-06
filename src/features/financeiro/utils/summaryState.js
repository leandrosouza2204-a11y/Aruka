export function financialSummaryValue(value, { loading, loadError }) {
  if (loading) return "…";
  if (loadError) return "Indisponível";
  return value;
}
