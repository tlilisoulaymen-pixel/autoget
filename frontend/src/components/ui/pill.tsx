import * as React from "react"
import { cn } from "@/lib/utils"

// Small octagonal label with a glowing dot.
const CUT = 6

export function Pill({ children, className, dot = "#FFC700" }: { children: React.ReactNode; className?: string; dot?: string }) {
  const line = CUT * Math.SQRT2
  const off = CUT / 2 - line / 2
  const base: React.CSSProperties = { position: "absolute", width: line, height: 2 }
  const y = CUT / 2 - 1
  return (
    <div
      className={cn(
        "relative inline-flex h-8 items-center justify-center border border-[#424242] bg-[#0a0a0a]/60 px-3 font-mono text-xs font-medium uppercase tracking-[0.14em] text-white/80 backdrop-blur-xs transform-gpu",
        className,
      )}
      style={{ clipPath: `polygon(${CUT}px 0, calc(100% - ${CUT}px) 0, 100% ${CUT}px, 100% calc(100% - ${CUT}px), calc(100% - ${CUT}px) 100%, ${CUT}px 100%, 0 calc(100% - ${CUT}px), 0 ${CUT}px)` }}
    >
      <span aria-hidden="true" className="bg-[#424242]" style={{ ...base, top: y, left: off, transform: "rotate(-45deg)" }} />
      <span aria-hidden="true" className="bg-[#424242]" style={{ ...base, top: y, right: off, transform: "rotate(45deg)" }} />
      <span aria-hidden="true" className="bg-[#424242]" style={{ ...base, bottom: y, left: off, transform: "rotate(45deg)" }} />
      <span aria-hidden="true" className="bg-[#424242]" style={{ ...base, bottom: y, right: off, transform: "rotate(-45deg)" }} />
      <span aria-hidden="true" className="mr-2 size-2.5 rounded-full" style={{ background: dot, boxShadow: `0 0 10px 2px color-mix(in srgb, ${dot} 50%, transparent)` }} />
      {children}
    </div>
  )
}
