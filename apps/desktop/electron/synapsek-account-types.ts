/** Renderer-safe account projection. Never put credentials in this contract. */
export interface AccountSnapshot {
  userId: string
  email: string
  managedInferenceEnabled?: boolean
  developerAccess?: boolean
  usage?: {
    period: string
    remainingIncludedCredits: number
    reservedIncludedCredits: number
    purchasedAvailableCredits: number
    monthTokens: number
    debtCredits: number
    hasPurchasedCredits?: boolean
    modelSpend?: { availableUsd: number; basis: 'paid_period' }
  }
  billing: { plan: string; sku: string | null; status: string; includedMonthlyCredits: number; accessSource: string; personalPricingRevision?: string }
}
export interface SynapsekAccountView {
  state: 'signed_out' | 'signed_in' | 'unavailable'
  account?: AccountSnapshot
  recoveryUserId?: string
  error?: string
}
