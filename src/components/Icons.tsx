import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Base({ size = 18, children, strokeWidth = 2, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const Home = (p: P) => <Base {...p}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></Base>;
export const Wallet = (p: P) => <Base {...p}><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18" /></Base>;
export const Transfer = (p: P) => <Base {...p}><path d="M7 7h13l-3-3M17 17H4l3 3" /></Base>;
export const Activity = (p: P) => <Base {...p}><path d="M4 12h4l3-7 4 14 3-7h2" /></Base>;
export const Shield = (p: P) => <Base {...p}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /></Base>;
export const Bell = (p: P) => <Base {...p}><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" /></Base>;
export const Search = (p: P) => <Base {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></Base>;
export const Eye = (p: P) => <Base {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></Base>;
export const EyeOff = (p: P) => <Base {...p}><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.8-1.3" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></Base>;
export const ArrowUpRight = (p: P) => <Base {...p}><path d="M7 17L17 7M9 7h8v8" /></Base>;
export const ArrowDownLeft = (p: P) => <Base {...p}><path d="M17 7L7 17M15 17H7V9" /></Base>;
export const ArrowRight = (p: P) => <Base {...p}><path d="M5 12h14M13 6l6 6-6 6" /></Base>;
export const ChevronLeft = (p: P) => <Base {...p}><path d="M15 5l-7 7 7 7" /></Base>;
export const ChevronDown = (p: P) => <Base {...p}><path d="M6 9l6 6 6-6" /></Base>;
export const Plus = (p: P) => <Base {...p}><path d="M12 5v14M5 12h14" /></Base>;
export const Minus = (p: P) => <Base {...p}><path d="M5 12h14" /></Base>;
export const Check = (p: P) => <Base {...p}><path d="M5 12l5 5 9-10" /></Base>;
export const User = (p: P) => <Base {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></Base>;
export const Users = (p: P) => <Base {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3 2.2 3.5 5" /></Base>;
export const Logout = (p: P) => <Base {...p}><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11" /></Base>;
export const Contactless = (p: P) => <Base {...p}><path d="M8 8a6 6 0 0 1 0 8M12 5a10 10 0 0 1 0 14M16 3a13 13 0 0 1 0 18" /></Base>;
export const Database = (p: P) => <Base {...p}><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></Base>;
export const Alert = (p: P) => <Base {...p}><path d="M12 3l10 18H2z" /><path d="M12 10v4M12 17.5v.5" /></Base>;
export const Lock = (p: P) => <Base {...p}><rect x="4" y="10" width="16" height="11" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></Base>;
export const Refresh = (p: P) => <Base {...p}><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" /></Base>;
export const Backspace = (p: P) => <Base {...p}><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9l-5 6M12 9l5 6" /></Base>;
