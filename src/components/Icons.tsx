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
export const QrCode = (p: P) => <Base {...p}><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="15" y="3" width="6" height="6" rx="1" /><rect x="3" y="15" width="6" height="6" rx="1" /><path d="M15 15h2v2h-2zM19 15h2v6h-6v-2h4zM15 19h2v2h-2z" /></Base>;
export const Scan = (p: P) => <Base {...p}><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" /><path d="M7 12h10" /></Base>;
export const Receipt = (p: P) => <Base {...p}><path d="M5 3v18l2.5-1.5L10 21l2-1.5L14 21l2.5-1.5L19 21V3l-2.5 1.5L14 3l-2 1.5L10 3 7.5 4.5z" /><path d="M9 9h6M9 13h6M9 17h3" /></Base>;
export const Snowflake = (p: P) => <Base {...p}><path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93L4.93 19.07" /></Base>;
export const Sliders = (p: P) => <Base {...p}><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" fill="currentColor" /><circle cx="15" cy="12" r="2" fill="currentColor" /><circle cx="11" cy="18" r="2" fill="currentColor" /></Base>;
export const KeyRound = (p: P) => <Base {...p}><circle cx="8" cy="15" r="4" /><path d="M10.85 12.15L19 4M18 5l2 2M15 8l2 2" /></Base>;
export const Share = (p: P) => <Base {...p}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" /></Base>;
export const Split = (p: P) => <Base {...p}><path d="M16 3h5v5M8 3H3v5M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3M21 3l-7.83 7.83A4 4 0 0 0 12 13.7" /></Base>;
export const Utensils = (p: P) => <Base {...p}><path d="M7 3v7a3 3 0 0 0 6 0V3M10 3v7M10 13v8M17 3v18M17 3c2 1 3 3 3 6h-3" /></Base>;
export const Car = (p: P) => <Base {...p}><path d="M5 13l2-5h10l2 5M3 13h18v5H3zM7 18v2M17 18v2" /><circle cx="7.5" cy="15.5" r="1" /><circle cx="16.5" cy="15.5" r="1" /></Base>;
export const ShoppingBag = (p: P) => <Base {...p}><path d="M6 7h12l1 13H5z" /><path d="M9 7V6a3 3 0 0 1 6 0v1" /></Base>;
export const Zap = (p: P) => <Base {...p}><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></Base>;
export const Plane = (p: P) => <Base {...p}><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" /></Base>;
export const Laptop = (p: P) => <Base {...p}><rect x="4" y="5" width="16" height="11" rx="2" /><path d="M2 19h20" /></Base>;
export const Copy = (p: P) => <Base {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></Base>;
export const ChevronRight = (p: P) => <Base {...p}><path d="M9 5l7 7-7 7" /></Base>;
export const Sparkles = (p: P) => <Base {...p}><path d="M12 3l1.6 4.8L18.4 9.4l-4.8 1.6L12 15.8l-1.6-4.8-4.8-1.6 4.8-1.6zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></Base>;

