type LogoProps = { size?: number; withWordmark?: boolean; className?: string };

/** Midas mark: crisp geometric M with institutional emerald facet. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size * 1.26} height={size} viewBox="0 0 478 380" aria-hidden="true">
      <path fill="#F3F5F9" d="M0 0H118L237 265 355 0H478V380H392V117L275 380H204L85 117V380H0Z" />
      <path
        fill="#34D399"
        d="M278 0C268 34 262 62 293 93 260 104 232 138 215 168 220 130 214 104 187 85 222 72 250 40 278 0Z"
      />
    </svg>
  );
}

export default function Logo({ size = 20, withWordmark = true, className = "" }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <LogoMark size={size} />
      {withWordmark && <span className="num text-[18px] font-semibold tracking-[-0.025em] text-fg">Midas</span>}
    </span>
  );
}
