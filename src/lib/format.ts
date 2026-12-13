const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Deterministic integer formatting with comma thousands separators (no ICU/locale drift). */
export function formatInt(value: number) {
  const sign = value < 0 ? "-" : "";
  const digits = Math.trunc(Math.abs(value)).toString();
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** Format integer centavos as pesos, split into whole and decimal parts for styling. */
export function peso(centavos: number) {
  const abs = Math.round(Math.abs(centavos));
  const whole = formatInt(Math.floor(abs / 100));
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

/** Deterministic Asia/Manila (UTC+8, no DST) short timestamp, e.g. "Nov 29, 8:01 PM". */
export function shortTime(iso: string) {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms + MANILA_OFFSET_MS);
  const month = MONTHS_SHORT[d.getUTCMonth()];
  const day = d.getUTCDate();
  const h24 = d.getUTCHours();
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const minute = String(d.getUTCMinutes()).padStart(2, "0");
  return `${month} ${day}, ${h12}:${minute} ${period}`;
}

/** Deterministic UTC month + year for YYYY-MM-DD dates, e.g. "Mar 2026". */
export function shortMonthYear(isoDate: string) {
  const match = /^(\d{4})-(\d{2})/.exec(isoDate);
  if (match) {
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${MONTHS_SHORT[monthIndex]} ${year}`;
    }
  }
  const ms = Date.parse(isoDate);
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms);
  return `${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Deterministic Asia/Manila full date label, e.g. "Sunday, 13 December". */
export function formatManilaFullDate(date: Date) {
  const d = new Date(date.getTime() + MANILA_OFFSET_MS);
  return `${WEEKDAYS_LONG[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]}`;
}

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}
