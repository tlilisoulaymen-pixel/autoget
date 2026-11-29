import * as React from "react"
import { cn } from "@/lib/utils"

// Chamfered button with an inset glow and two lit corner cuts.
// Renders an <a> when given href, otherwise a <button>.
type Size = "default" | "sm"
type Variant = "primary" | "ghost"

type Common = { size?: Size; variant?: Variant; className?: string; children: React.ReactNode }
type AsLink = Common & React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }
type AsButton = Common & React.ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined }

const CUT = 16

export function GlowButton(props: AsLink | AsButton) {
  const { size = "default", variant = "primary", className, children, ...rest } = props
  const line = CUT * Math.SQRT2
  const corner = (pos: "tl" | "br"): React.CSSProperties => ({
    position: "absolute",
    width: line,
    height: 2,
    transform: "rotate(-45deg)",
    ...(pos === "tl" ? { left: CUT / 2 - line / 2, top: CUT / 2 - 1 } : { right: CUT / 2 - line / 2, bottom: CUT / 2 - 1 }),
  })
  const cls = cn(
    "group relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap border font-mono font-medium uppercase transition-all duration-300 ease-out",
    "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#FFC700]/50 disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:size-4 [&_svg]:shrink-0",
    size === "default" ? "h-16 px-7 text-base" : "h-14 px-6 text-sm",
    variant === "primary"
      ? "border-[#FFC700] bg-black text-white [box-shadow:inset_0_0_54px_0_rgba(235,184,0,0.85)] hover:[box-shadow:inset_0_0_54px_0_rgba(235,184,0,0.55)]"
      : "border-[#424242] bg-black/40 text-white/80 hover:text-white hover:border-white/40",
    className,
  )
  const style = {
    clipPath: `polygon(${CUT}px 0, calc(100% - ${CUT}px) 0, 100% ${CUT}px, 100% calc(100% - ${CUT}px), calc(100% - ${CUT}px) 100%, ${CUT}px 100%, 0 calc(100% - ${CUT}px), 0 ${CUT}px)`,
  }
  const lines = (
    <>
      <span aria-hidden="true" style={corner("tl")} className={variant === "primary" ? "bg-[#FFC700]" : "bg-[#424242]"} />
      <span aria-hidden="true" style={corner("br")} className={variant === "primary" ? "bg-[#FFC700]" : "bg-[#424242]"} />
    </>
  )
  if (typeof (rest as AsLink).href === "string") {
    return (
      <a className={cls} style={style} {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}>
        {lines}
        {children}
      </a>
    )
  }
  return (
    <button className={cls} style={style} {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}>
      {lines}
      {children}
    </button>
  )
}
