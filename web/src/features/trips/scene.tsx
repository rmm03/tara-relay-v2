import { cn } from '@/lib/cn'

/** Mountain artwork from the prototype, redrawn as one static component. */
export function Scene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" className={cn('size-full object-cover', className)} aria-hidden>
      <rect width="400" height="180" fill="#c7e3ff" />
      <circle cx="316" cy="56" r="24" fill="#ffcd72" />
      <path d="M120 64h115q-6-13-29-9q-22-35-48-1q-23-7-38 10M278 32h-73q9-9 20-5q14-17 29-2q15-4 24 7" fill="#f1f9ff" />
      <path d="M0 120 82 73 165 109 264 53 302 80 357 45 400 71V185H0Z" fill="#98c2ee" />
      <path d="M0 87 88 112 175 81 223 110 264 88 297 106 400 59V185H0Z" fill="#629adc" />
      <path d="M0 145 94 111 186 134 266 105 316 121 400 90V185H0Z" fill="#3668c0" />
      <path d="M0 166 188 142 260 156 400 118V185H0Z" fill="#1b438e" />
    </svg>
  )
}
