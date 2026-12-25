import type { Centavos } from './trip'

export interface FuelInput {
  distanceKm: number
  kmPerLiter: number
  pricePerLiter: Centavos
  tolls: Centavos
}

/** Null when an input makes the estimate meaningless, such as zero efficiency. */
export function estimateFuel({ distanceKm, kmPerLiter, pricePerLiter, tolls }: FuelInput): { liters: number; cost: Centavos } | null {
  if (![distanceKm, kmPerLiter, pricePerLiter, tolls].every(Number.isFinite)) return null
  if (kmPerLiter <= 0 || distanceKm < 0 || pricePerLiter < 0 || tolls < 0) return null
  const liters = distanceKm / kmPerLiter
  // Cost uses unrounded liters. Only the displayed value is rounded.
  return { liters, cost: Math.round(liters * pricePerLiter) + tolls }
}
