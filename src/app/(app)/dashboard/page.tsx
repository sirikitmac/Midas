import DashboardClient from "./DashboardClient";
import { formatManilaFullDate } from "@/lib/format";
import { getManilaGreeting } from "@/lib/wallet-logic";

export default function DashboardPage() {
  const now = new Date();
  const today = formatManilaFullDate(now);
  const greeting = getManilaGreeting(now);
  return <DashboardClient today={today} greeting={greeting} />;
}
