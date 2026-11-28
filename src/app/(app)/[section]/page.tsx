import Link from "next/link";
import { notFound } from "next/navigation";

const SECTIONS: Record<string, string> = {
  wallets: "Wallets",
  activity: "Activity",
  security: "Security",
  profile: "Profile",
};

export function generateStaticParams() {
  return Object.keys(SECTIONS).map((section) => ({ section }));
}

/** Placeholder for screens not built yet, so the nav never hits a 404. */
export default async function SectionPlaceholder({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const title = SECTIONS[section];
  if (!title) notFound();
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 text-center">
      <h1 className="num text-3xl font-semibold">{title}</h1>
      <p className="text-muted">This screen isn&apos;t built yet.</p>
      <Link href="/dashboard" className="rounded-full bg-blue px-6 py-3 font-semibold text-white">Back to home</Link>
    </div>
  );
}
