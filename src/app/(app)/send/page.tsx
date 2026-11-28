import SendForm from "./SendForm";
import { contacts, wallets } from "@/lib/mock-data";

export default async function SendPage({ searchParams }: { searchParams: Promise<{ to?: string; amount?: string }> }) {
  const { to, amount } = await searchParams;
  const initialContact = contacts.find((c) => c.id === to)?.id ?? contacts[0].id;
  const initialAmount = amount && /^\d+$/.test(amount) ? Number(amount) : 0;
  return <SendForm contacts={contacts} wallets={wallets} initialContactId={initialContact} initialAmount={initialAmount} />;
}
