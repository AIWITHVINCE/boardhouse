import { authRequest, authRequestBlob } from '../auth/api'
import type { PropertyOption, RoomAssignmentRecord } from '../tenants/api'

export type ChargeRecord = {
  id: string
  assignment_id: string
  period: string
  due_date: string
  amount: string
  paid_amount: string
  outstanding_balance: string
  status: 'open' | 'void'
  is_overdue: boolean
  void_reason: string | null
  predecessor_charge_id: string | null
  replacement_charge_id: string | null
}

export type ReceiptRecord = {
  id: string
  charge_id: string
  amount: string
  reversed_amount: string
  remaining_applied_amount: string
  received_date: string
  recorded_at: string
  source: 'manual'
  payment_status: string
  reversals: { id: string; amount: string; reason: string; reversed_at: string }[]
}

export type FinancialEntry = {
  id: string
  property_id: string
  amount: string
  category: string
  description: string
  voided_at: string | null
  void_reason: string | null
  recorded_at: string
  received_date?: string
  paid_date?: string
  predecessor_entry_id?: string | null
  replacement_entry_id?: string | null
  predecessor_expense_id?: string | null
  replacement_expense_id?: string | null
}

export type DashboardSummary = {
  period: { from: string; to: string }
  basis: string
  currency: string
  rooms: { total: number; occupied: number }
  rent_charges_due: string
  rent_received_net: string
  other_income_received: string | null
  expenses_paid: string | null
  outstanding_as_of_end: string | null
  overdue_as_of_end: string | null
  net_cash_result: string | null
}

export type RecentPayment = {
  id: string
  property_id: string
  property_name: string
  room_name: string
  tenant_name: string
  charge_period: string
  amount: string
  reversed_amount: string
  net_amount: string
  received_date: string
  recorded_at: string
  payment_status: string
}

export type AuditEvent = {
  id: string
  action: string
  entity_type: string
  entity_id: string
  occurred_at: string
  reason: string | null
}

export type FinancialReport = {
  period: { from: string; to: string }
  property_id: string | null
  currency: string
  basis: string
  totals: {
    rent_received: string
    other_income: string
    total_income: string
    expenses: string
    net_cash_result: string
  }
  income_by_category: { category: string; amount: string }[]
  expenses_by_category: { category: string; amount: string }[]
  period_breakdown: { period: string; income: string; expenses: string; net_cash_result: string }[]
}

export type OccupancyReport = {
  period: { from: string; to: string }
  items: { property_id: string; property_name: string; total_rooms: number; occupied_rooms: number; available_rooms: number; occupancy_rate: string }[]
}

const getItems = <T>(path: string) => authRequest<{ items: T[] }>(path)
const post = <T>(path: string, body: unknown) => authRequest<T>(path, { method: 'POST', body: JSON.stringify(body) })

export const listFinanceProperties = () =>
  authRequest<{ items: PropertyOption[] }>('/api/v1/properties')
export const listFinanceAssignments = () =>
  authRequest<{ items: RoomAssignmentRecord[] }>('/api/v1/assignments')
export const listCharges = () => getItems<ChargeRecord>('/api/v1/rent-charges')
export const createCharge = (assignmentId: string, payload: { period: string; due_date: string; amount: string }) =>
  post<ChargeRecord>(`/api/v1/assignments/${assignmentId}/rent-charges`, payload)
export const voidCharge = (chargeId: string, reason: string) =>
  post<ChargeRecord>(`/api/v1/rent-charges/${chargeId}/void`, { reason })
export const listReceipts = (chargeId: string) => getItems<ReceiptRecord>(`/api/v1/rent-charges/${chargeId}/receipts`)
export const createReceipt = (chargeId: string, payload: { amount: string; received_date: string }) =>
  post<ReceiptRecord>(`/api/v1/rent-charges/${chargeId}/receipts`, payload)
export const reverseReceipt = (receiptId: string, amount: string, reason: string) =>
  post<{ id: string }>(`/api/v1/rent-receipts/${receiptId}/reversals`, { amount, reason })
export const listIncome = (propertyId: string) => getItems<FinancialEntry>(`/api/v1/properties/${propertyId}/income?include_voided=true`)
export const createIncome = (propertyId: string, payload: { amount: string; category: string; description: string; received_date: string; replacement_for_id?: string }) =>
  post<FinancialEntry>(`/api/v1/properties/${propertyId}/income`, payload)
export const voidIncome = (id: string, reason: string) => post<FinancialEntry>(`/api/v1/income/${id}/void`, { reason })
export const listExpenses = (propertyId: string) => getItems<FinancialEntry>(`/api/v1/properties/${propertyId}/expenses?include_voided=true`)
export const createExpense = (propertyId: string, payload: { amount: string; category: string; description: string; paid_date: string; replacement_for_id?: string }) =>
  post<FinancialEntry>(`/api/v1/properties/${propertyId}/expenses`, payload)
export const voidExpense = (id: string, reason: string) => post<FinancialEntry>(`/api/v1/expenses/${id}/void`, { reason })
export const getSummary = (from: string, to: string, propertyId?: string) => {
  const propertyQuery = propertyId ? `&property_id=${encodeURIComponent(propertyId)}` : ''
  return authRequest<DashboardSummary>(`/api/v1/dashboard/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${propertyQuery}`)
}
export const listRecentPayments = (propertyId?: string) =>
  authRequest<{ items: RecentPayment[] }>(`/api/v1/dashboard/recent-payments?limit=5${propertyId ? `&property_id=${encodeURIComponent(propertyId)}` : ''}`)
export const listAuditEvents = () => getItems<AuditEvent>('/api/v1/audit-events?limit=50')
export const getFinancialReport = (from: string, to: string, propertyId?: string) =>
  authRequest<FinancialReport>(`/api/v1/reports/financial?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${propertyId ? `&property_id=${encodeURIComponent(propertyId)}` : ''}`)
export const getOccupancyReport = (from: string, to: string, propertyId?: string) =>
  authRequest<OccupancyReport>(`/api/v1/reports/occupancy?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${propertyId ? `&property_id=${encodeURIComponent(propertyId)}` : ''}`)
export const downloadFinancialReport = (from: string, to: string, propertyId?: string) =>
  authRequestBlob(`/api/v1/reports/financial.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${propertyId ? `&property_id=${encodeURIComponent(propertyId)}` : ''}`)
