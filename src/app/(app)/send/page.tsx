import SendForm from "./SendForm";
import { sendScreen } from "@/lib/queries";
import { requireRole } from "@/lib/session";

export default async function SendPage({ searchParams }: { searchParams: Promise<{ to?: string; amount?: string }> }) {
  const session = await requireRole("customer");
  const { wallets, contacts } = await sendScreen(session);
  const { to, amount } = await searchParams;
  const initialContact = contacts.find((c) => c.id === to)?.id ?? contacts[0]?.id ?? "";
  const initialAmount = amount && /^\d{1,9}$/.test(amount) ? Number(amount) : 0;
  return <SendForm contacts={contacts} wallets={wallets} initialContactId={initialContact} initialAmount={initialAmount} />;
}
