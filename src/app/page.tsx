import Link from "next/link";
import Logo from "@/components/Logo";
import { Contactless } from "@/components/Icons";

export default function Welcome() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(120%_60%_at_50%_30%,#10172B_0%,#08080A_65%)] px-5 py-8">
      <div className="flex w-full max-w-5xl flex-col items-center gap-10 lg:flex-row lg:gap-16">
        {/* Floating cards */}
        <div aria-hidden="true" className="relative h-[330px] w-full max-w-[400px] shrink-0">
          <div
            className="absolute left-[7%] top-[96px] h-[156px] w-[250px] rotate-[-14deg] rounded-[22px] px-4.5 py-4 text-ink shadow-[0_20px_40px_rgba(0,0,0,.6)]"
            style={{ background: "linear-gradient(135deg,#8FC417 0%,#C6F432 55%,#E6FF9C 100%)" }}
          >
            <span className="num text-[13px] font-bold">Midas</span>
          </div>
          <div
            className="absolute left-[23%] top-[60px] flex h-[168px] w-[270px] rotate-[9deg] flex-col justify-between rounded-[24px] px-5 py-4.5 shadow-[0_30px_60px_rgba(0,0,0,.65),inset_0_1px_0_rgba(255,255,255,.3)]"
            style={{ background: "linear-gradient(135deg,#132B6B 0%,#3D7BFF 55%,#A9C2FF 100%)" }}
          >
            <div className="flex items-center justify-between">
              <span className="num text-[15px] font-bold">Midas</span>
              <Contactless size={20} />
            </div>
            <div>
              <div className="text-xs opacity-85">Balance</div>
              <div className="num text-[26px] font-semibold">
                ₱32,480<span className="opacity-60">.75</span>
              </div>
            </div>
          </div>
          <div className="absolute right-[4%] top-[240px] flex items-center gap-2 rounded-full border border-[#2A2A31] bg-[rgba(28,28,33,.85)] px-3.5 py-2.5 text-[13px] backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-lime" />
            Sent ₱1,500 to Juan
          </div>
        </div>

        {/* Copy */}
        <div className="flex w-full max-w-md flex-col items-center text-center lg:items-start lg:text-left">
          <Logo size={26} />
          <h1 className="num mt-8 text-[40px] font-semibold leading-[1.08] sm:text-5xl">
            Your money,
            <br />
            locked in.
          </h1>
          <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-muted">
            Send, receive and track every peso across your wallets, with a ledger you can verify.
          </p>
          <div className="mt-8 flex w-full flex-col gap-2.5 sm:flex-row">
            <Link href="/login" className="flex h-14 flex-1 items-center justify-center rounded-full bg-blue text-base font-semibold text-white transition hover:bg-blue-soft">
              Get started
            </Link>
            <Link href="/login" className="flex h-14 flex-1 items-center justify-center rounded-full border border-[#33333B] text-base font-medium transition hover:border-muted">
              Sign in
            </Link>
          </div>
          <p className="mt-6 text-xs text-dim">Simulated funds only. No real money moves.</p>
        </div>
      </div>
    </div>
  );
}
