import SendForm from "./SendForm";

/** ?to=<wallet id> preselects a recipient; ?amount=<centavos> prefills the amount. */
export default async function SendPage({ searchParams }: { searchParams: Promise<{ to?: string; amount?: string }> }) {
  const { to, amount } = await searchParams;
  const initialContact = to && /^\d+$/.test(to) ? to : "";
  const initialAmount = amount && /^\d{1,9}$/.test(amount) ? Number(amount) : 0;
  return <SendForm initialContactId={initialContact} initialAmount={initialAmount} />;
}
