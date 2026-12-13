export type OwnerPlanCode = 'free' | 'pro' | 'premium'

export type OwnerPlanFeature =
  | 'expenses'
  | 'financial_overview'
  | 'reports'
  | 'vacancy_insights'

const planRanks: Record<OwnerPlanCode, number> = { free: 0, pro: 1, premium: 2 }
const featureMinimumPlan: Record<OwnerPlanFeature, OwnerPlanCode> = {
  expenses: 'pro',
  financial_overview: 'pro',
  reports: 'pro',
  vacancy_insights: 'premium',
}

export const ownerPlanNames: Record<OwnerPlanCode, string> = {
  free: 'Free',
  pro: 'Pro',
  premium: 'Premium',
}

export function canUseOwnerPlanFeature(plan: OwnerPlanCode, feature: OwnerPlanFeature) {
  return planRanks[plan] >= planRanks[featureMinimumPlan[feature]]
}

export function minimumPlanForFeature(feature: OwnerPlanFeature) {
  return featureMinimumPlan[feature]
}

export function normalizeOwnerPlan(value: unknown): OwnerPlanCode {
  return value === 'pro' || value === 'premium' ? value : 'free'
}
