import { notFound } from "next/navigation";
import SectionViews from "./SectionViews";

const SECTIONS = ["wallets", "activity", "security", "profile"] as const;
type SectionKey = (typeof SECTIONS)[number];

export function generateStaticParams() {
  return SECTIONS.map((section) => ({ section }));
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!SECTIONS.includes(section as SectionKey)) notFound();
  return <SectionViews section={section as SectionKey} />;
}
