import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** "OUTGOING_PAYMENT" → "Outgoing payment". Leaves codes such as "PRJ-112" or "VAT" alone. */
export function humanize(value?: string | null): string {
  if (!value) return ''
  if (!/_/.test(value) && !/^[A-Z]{4,}$/.test(value)) return value
  const s = value.replace(/_/g, ' ').toLowerCase()
  return s.charAt(0).toUpperCase() + s.slice(1)
}
