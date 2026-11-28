/** Format integer centavos as pesos, split into whole and decimal parts for styling. */
export function peso(centavos: number) {
  const abs = Math.abs(centavos);
  const whole = Math.floor(abs / 100).toLocaleString("en-PH");
  const cents = String(abs % 100).padStart(2, "0");
  return { whole, cents, text: `₱${whole}.${cents}` };
}

/** Signed peso string, e.g. "+₱5,000.00" / "−₱1,200.00". */
export function signedPeso(centavos: number) {
  const { text } = peso(centavos);
  if (centavos > 0) return `+${text}`;
  if (centavos < 0) return `−${text}`;
  return text;
}

export function shortTime(iso: string) {
  return new Date(iso).toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Manila",
  });
}

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}
