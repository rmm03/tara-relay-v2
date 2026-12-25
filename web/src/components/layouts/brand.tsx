/* eslint-disable @next/next/no-img-element -- a 200-byte SVG gains nothing from image optimisation */
export function Brand() {
  return (
    <span className="flex items-center gap-1.5 text-[1.24rem] font-extrabold tracking-[-0.055em]">
      <img src="/logo.svg" alt="" width={31} height={31} />
      <span>Tara<span className="text-brand-text">Relay</span></span>
    </span>
  )
}
