import { useCallback, useEffect, useMemo, useState } from 'react'
import { formatUserError } from '../auth/api'
import type { PropertyOption, RoomAssignmentRecord } from '../tenants/api'
import {
  createCharge, createExpense, createIncome, createReceipt, getSummary, listAuditEvents,
  listCharges, listExpenses, listFinanceProperties, listFinanceAssignments, listIncome,
  listReceipts, reverseReceipt, voidCharge, voidExpense, voidIncome,
} from './api'
import type { AuditEvent, ChargeRecord, DashboardSummary, FinancialEntry, ReceiptRecord } from './api'
import type { OwnerPlanCode } from '../plans/planAccess'
import './FinanceManagement.css'

function localDate() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
function periodStart() { return `${localDate().slice(0, 7)}-01` }
function validAmount(value: string) { return /^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(value) && /[1-9]/.test(value) }
function peso(value: string) { return `₱${value}` }
function ErrorText({ children }: { children: string }) { return <p className="finance-error" role="alert">{children}</p> }

export default function FinanceManagement({ planCode = 'free' }: { planCode?: OwnerPlanCode }) {
  const hasProFeatures = planCode !== 'free'
  const [properties, setProperties] = useState<PropertyOption[]>([])
  const [assignments, setAssignments] = useState<RoomAssignmentRecord[]>([])
  const [charges, setCharges] = useState<ChargeRecord[]>([])
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([])
  const [receiptForCharge, setReceiptForCharge] = useState('')
  const [income, setIncome] = useState<FinancialEntry[]>([])
  const [expenses, setExpenses] = useState<FinancialEntry[]>([])
  const [recordsPropertyId, setRecordsPropertyId] = useState('')
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [propertyId, setPropertyId] = useState('')
  const [chargeId, setChargeId] = useState('')
  const [from, setFrom] = useState(periodStart())
  const [to, setTo] = useState(localDate())
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [actionError, setActionError] = useState('')
  const [chargeForm, setChargeForm] = useState({ assignment_id: '', period: localDate().slice(0, 7), due_date: '', amount: '' })
  const [receiptForm, setReceiptForm] = useState({ amount: '', received_date: localDate() })
  const [incomeForm, setIncomeForm] = useState({ amount: '', category: '', description: '', received_date: localDate(), replacement_for_id: '' })
  const [expenseForm, setExpenseForm] = useState({ amount: '', category: '', description: '', paid_date: localDate(), replacement_for_id: '' })
  const [voidReason, setVoidReason] = useState<Record<string, string>>({})
  const [reversalDraft, setReversalDraft] = useState<Record<string, { amount: string; reason: string }>>({})

  const selectedProperty = properties.find(item => item.id === propertyId)
  const visibleIncome = recordsPropertyId === propertyId ? income : []
  const visibleExpenses = recordsPropertyId === propertyId ? expenses : []
  const propertyAssignments = useMemo(() => assignments.filter(item => item.property_id === propertyId), [assignments, propertyId])
  const propertyCharges = useMemo(() => charges.filter(item => propertyAssignments.some(assignment => assignment.id === item.assignment_id)), [charges, propertyAssignments])
  const effectiveChargeId = propertyCharges.some(item => item.id === chargeId) ? chargeId : (propertyCharges[0]?.id ?? '')
  const selectedCharge = propertyCharges.find(item => item.id === effectiveChargeId)

  const load = useCallback(async (initial: boolean, rangeFrom: string, rangeTo: string) => {
    try {
      const [propertyResult, assignmentResult, chargeResult, eventResult, summaryResult] = await Promise.all([
        listFinanceProperties(), listFinanceAssignments(), listCharges(), listAuditEvents(), getSummary(rangeFrom, rangeTo),
      ])
      setLoadError('')
      setProperties(propertyResult.items)
      setAssignments(assignmentResult.items)
      setCharges(chargeResult.items)
      setEvents(eventResult.items)
      setSummary(summaryResult)
      setPropertyId(current => propertyResult.items.some(item => item.id === current) ? current : (propertyResult.items[0]?.id ?? ''))
    } catch (error) {
      setLoadError(formatUserError(error, 'Could not load your financial records. Please try again.'))
    } finally {
      if (initial) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(true, from, to) }, 0)
    return () => window.clearTimeout(timer)
  }, [load, from, to])
  useEffect(() => {
    const refreshOwnerSummary = () => { void load(false, from, to) }
    window.addEventListener('boardly:owner-data-changed', refreshOwnerSummary)
    return () => window.removeEventListener('boardly:owner-data-changed', refreshOwnerSummary)
  }, [load, from, to])
  useEffect(() => {
    if (!propertyId) return
    if (!hasProFeatures) {
      setIncome([])
      setExpenses([])
      setRecordsPropertyId(propertyId)
      return
    }
    let active = true
    Promise.all([listIncome(propertyId), listExpenses(propertyId)]).then(([i, e]) => {
      if (active) { setIncome(i.items); setExpenses(e.items); setRecordsPropertyId(propertyId) }
    }).catch(error => {
      if (active) setLoadError(formatUserError(error, 'Could not load the property records. Please try again.'))
    })
    return () => { active = false }
  }, [hasProFeatures, propertyId])
  useEffect(() => {
    if (!effectiveChargeId) return
    let active = true
    listReceipts(effectiveChargeId).then(result => { if (active) { setReceipts(result.items); setReceiptForCharge(effectiveChargeId) } }).catch(error => {
      if (active) setLoadError(formatUserError(error, 'Could not load the receipt history. Please try again.'))
    })
    return () => { active = false }
  }, [effectiveChargeId])

  async function perform(action: () => Promise<unknown>, success: string) {
    setBusy(true); setActionError(''); setActionMessage('')
    try {
      await action()
      setActionMessage(success)
      await load(false, from, to)
      if (propertyId && hasProFeatures) {
        const [i, e] = await Promise.all([listIncome(propertyId), listExpenses(propertyId)])
        setIncome(i.items); setExpenses(e.items); setRecordsPropertyId(propertyId)
      }
      if (effectiveChargeId) { setReceipts((await listReceipts(effectiveChargeId)).items); setReceiptForCharge(effectiveChargeId) }
    } catch (error) {
      setActionError(formatUserError(error, 'Could not complete the action. Please check the information and try again.'))
    } finally { setBusy(false) }
  }

  if (loading) return <section className="finance-panel"><p>Loading owner financial records…</p></section>
  return <section className="finance-panel" aria-labelledby="finance-title">
    <header className="finance-header"><div><h2 id="finance-title">Owner finances</h2><p>Records and totals are loaded from your authenticated account.</p></div>
      <button type="button" className="button button-secondary" onClick={() => void load(true, from, to)}>Refresh</button></header>
    {loadError && <div className="finance-alert"><ErrorText>{loadError}</ErrorText><button type="button" onClick={() => void load(true, from, to)}>Retry loading</button></div>}
    {actionMessage && <p className="finance-success" role="status">{actionMessage}</p>}{actionError && <ErrorText>{actionError}</ErrorText>}
    <section className="finance-card"><h3>{hasProFeatures ? 'Dashboard summary' : 'Basic rent summary'}</h3>{hasProFeatures && <div className="finance-period"><label>From <input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label><label>To <input type="date" value={to} onChange={event => setTo(event.target.value)} /></label><button type="button" disabled={busy || !from || !to} onClick={() => void load(true, from, to)}>Load period</button></div>}
      {summary && <><p>Cash basis · {summary.currency} · {summary.period.from} to {summary.period.to}</p><div className="finance-summary">
        <div><span>Rent charges due</span><strong>{peso(summary.rent_charges_due)}</strong></div><div><span>Net rent received</span><strong>{peso(summary.rent_received_net)}</strong></div>{hasProFeatures && <><div><span>Other income</span><strong>{peso(summary.other_income_received ?? '0.00')}</strong></div><div><span>Expenses paid</span><strong>{peso(summary.expenses_paid ?? '0.00')}</strong></div><div><span>Outstanding at period end</span><strong>{peso(summary.outstanding_as_of_end ?? '0.00')}</strong></div><div><span>Overdue at period end</span><strong>{peso(summary.overdue_as_of_end ?? '0.00')}</strong></div><div><span>Net cash result</span><strong>{peso(summary.net_cash_result ?? '0.00')}</strong></div></>}<div><span>Occupied rooms</span><strong>{summary.rooms.occupied} / {summary.rooms.total}</strong></div>
      </div></>}</section>

    <section className="finance-card"><h3>Monthly rent charges</h3>
      <form className="finance-form" onSubmit={event => { event.preventDefault(); if (!chargeForm.assignment_id || !chargeForm.due_date || !validAmount(chargeForm.amount)) return; void perform(async () => { await createCharge(chargeForm.assignment_id, { period: chargeForm.period, due_date: chargeForm.due_date, amount: chargeForm.amount }); setChargeForm(value => ({ ...value, amount: '' })) }, 'Rent charge created.') }}>
        <label>Active room assignment<select required value={chargeForm.assignment_id} onChange={event => setChargeForm({ ...chargeForm, assignment_id: event.target.value })}><option value="">Select assignment</option>{propertyAssignments.filter(item => item.state === 'active').map(item => <option key={item.id} value={item.id}>{item.tenant_name} · {item.room_name ?? 'Room'} · {properties.find(p => p.id === item.property_id)?.name ?? 'Property'}</option>)}</select></label>
        <label>Rental month<input required type="month" value={chargeForm.period} onChange={event => setChargeForm({ ...chargeForm, period: event.target.value })} /></label><label>Due date<input required type="date" value={chargeForm.due_date} onChange={event => setChargeForm({ ...chargeForm, due_date: event.target.value })} /></label><label>Amount (PHP)<input required inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?" title="Enter an amount with up to two decimal places." value={chargeForm.amount} onChange={event => setChargeForm({ ...chargeForm, amount: event.target.value })} placeholder="0.00" /></label><button disabled={busy || !validAmount(chargeForm.amount)}>Create charge</button>
      </form>
      <div className="finance-period"><label>Property filter<select value={propertyId} onChange={event => setPropertyId(event.target.value)}><option value="">Select property</option>{properties.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
      {!propertyCharges.length ? <p className="finance-empty">{selectedProperty ? 'No rent charges for this property yet.' : 'Create a property and room assignment before adding charges.'}</p> : <div className="finance-list">{propertyCharges.map(charge => <article key={charge.id} className="finance-record"><div><strong>{charge.period} · {peso(charge.amount)}</strong><span>Due {charge.due_date} · Paid {peso(charge.paid_amount)} · Balance {peso(charge.outstanding_balance)}</span><span>{charge.status === 'void' ? `Voided: ${charge.void_reason ?? 'reason recorded'}` : charge.is_overdue ? 'Overdue' : 'Open'}{charge.replacement_charge_id ? ' · replacement linked' : ''}</span></div><button type="button" onClick={() => setChargeId(charge.id)}>Receipts</button>{charge.status === 'open' && <><input aria-label={`Reason to void charge ${charge.period}`} placeholder="Reason to void" value={voidReason[charge.id] ?? ''} onChange={event => setVoidReason({ ...voidReason, [charge.id]: event.target.value })} /><button type="button" disabled={busy || !voidReason[charge.id]?.trim()} onClick={() => void perform(() => voidCharge(charge.id, voidReason[charge.id].trim()), 'Charge voided. Create a replacement charge for the same assignment and month to link it.')}>Void</button></>}</article>)}</div>}
    </section>

    <section className="finance-card"><h3>Manual rent receipts</h3>{selectedCharge ? <><p>Selected {selectedCharge.period}: {peso(selectedCharge.outstanding_balance)} outstanding. These are owner-recorded manual receipts, not electronically verified payments.</p><form className="finance-form" onSubmit={event => { event.preventDefault(); if (!validAmount(receiptForm.amount)) return; void perform(() => createReceipt(selectedCharge.id, receiptForm), 'Manual receipt recorded.') }}><label>Charge<select value={effectiveChargeId} onChange={event => setChargeId(event.target.value)}>{propertyCharges.map(item => <option key={item.id} value={item.id}>{item.period} · {peso(item.outstanding_balance)} outstanding</option>)}</select></label><label>Amount received<input required inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?" title="Enter an amount with up to two decimal places." value={receiptForm.amount} onChange={event => setReceiptForm({ ...receiptForm, amount: event.target.value })} /></label><label>Received date<input required type="date" value={receiptForm.received_date} onChange={event => setReceiptForm({ ...receiptForm, received_date: event.target.value })} /></label><button disabled={busy || selectedCharge.status !== 'open' || !validAmount(receiptForm.amount)}>Record receipt</button></form>
      {receiptForCharge !== effectiveChargeId ? <p>Loading receipt history…</p> : !receipts.length ? <p className="finance-empty">No receipts recorded for this charge.</p> : receipts.map(receipt => <article className="finance-record" key={receipt.id}><div><strong>{peso(receipt.amount)} · received {receipt.received_date}</strong><span>{receipt.payment_status} · Applied {peso(receipt.remaining_applied_amount)} · reversed {peso(receipt.reversed_amount)}</span>{receipt.reversals.map(reversal => <span key={reversal.id}>Reversal {peso(reversal.amount)}: {reversal.reason}</span>)}</div>{receipt.remaining_applied_amount !== '0.00' && <form className="finance-inline-form" onSubmit={event => { event.preventDefault(); const draft = reversalDraft[receipt.id]; if (draft && validAmount(draft.amount) && draft.reason.trim()) void perform(() => reverseReceipt(receipt.id, draft.amount, draft.reason.trim()), 'Receipt reversal recorded.') }}><input inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?" title="Enter an amount with up to two decimal places." aria-label="Reversal amount" placeholder="Amount to reverse" value={reversalDraft[receipt.id]?.amount ?? ''} onChange={event => setReversalDraft({ ...reversalDraft, [receipt.id]: { amount: event.target.value, reason: reversalDraft[receipt.id]?.reason ?? '' } })} /><input aria-label="Reversal reason" placeholder="Reason" value={reversalDraft[receipt.id]?.reason ?? ''} onChange={event => setReversalDraft({ ...reversalDraft, [receipt.id]: { amount: reversalDraft[receipt.id]?.amount ?? '', reason: event.target.value } })} /><button disabled={busy || !validAmount(reversalDraft[receipt.id]?.amount ?? '') || !reversalDraft[receipt.id]?.reason.trim()}>Reverse</button></form>}</article>)}</> : <p className="finance-empty">Select a property and create a rent charge to manage receipts.</p>}</section>

    {hasProFeatures && <section className="finance-card"><h3>Other income and expenses</h3><div className="finance-period"><label>Property<select value={propertyId} onChange={event => setPropertyId(event.target.value)}><option value="">Select property</option>{properties.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div>
      {selectedProperty && <><form className="finance-form" onSubmit={event => { event.preventDefault(); if (!validAmount(incomeForm.amount) || !incomeForm.category.trim()) return; const payload = { amount: incomeForm.amount, category: incomeForm.category, description: incomeForm.description, received_date: incomeForm.received_date, ...(incomeForm.replacement_for_id ? { replacement_for_id: incomeForm.replacement_for_id } : {}) }; void perform(() => createIncome(propertyId, payload), 'Income entry saved.') }}><strong>Record income</strong><label>Amount<input inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?" title="Enter an amount with up to two decimal places." required value={incomeForm.amount} onChange={event => setIncomeForm({ ...incomeForm, amount: event.target.value })} /></label><label>Category<input required value={incomeForm.category} onChange={event => setIncomeForm({ ...incomeForm, category: event.target.value })} /></label><label>Description<input value={incomeForm.description} onChange={event => setIncomeForm({ ...incomeForm, description: event.target.value })} /></label><label>Received date<input type="date" required value={incomeForm.received_date} onChange={event => setIncomeForm({ ...incomeForm, received_date: event.target.value })} /></label><select aria-label="Corrected income entry" value={incomeForm.replacement_for_id} onChange={event => setIncomeForm({ ...incomeForm, replacement_for_id: event.target.value })}><option value="">New entry (not a replacement)</option>{visibleIncome.filter(row => row.voided_at && !row.replacement_entry_id).map(row => <option key={row.id} value={row.id}>Replace {row.category} · {peso(row.amount)}</option>)}</select><button disabled={busy || !validAmount(incomeForm.amount) || !incomeForm.category.trim()}>Save income</button></form>
      <form className="finance-form" onSubmit={event => { event.preventDefault(); if (!validAmount(expenseForm.amount) || !expenseForm.category.trim()) return; const payload = { amount: expenseForm.amount, category: expenseForm.category, description: expenseForm.description, paid_date: expenseForm.paid_date, ...(expenseForm.replacement_for_id ? { replacement_for_id: expenseForm.replacement_for_id } : {}) }; void perform(() => createExpense(propertyId, payload), 'Expense entry saved.') }}><strong>Record expense</strong><label>Amount<input inputMode="decimal" pattern="(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?" title="Enter an amount with up to two decimal places." required value={expenseForm.amount} onChange={event => setExpenseForm({ ...expenseForm, amount: event.target.value })} /></label><label>Category<input required value={expenseForm.category} onChange={event => setExpenseForm({ ...expenseForm, category: event.target.value })} /></label><label>Description<input value={expenseForm.description} onChange={event => setExpenseForm({ ...expenseForm, description: event.target.value })} /></label><label>Paid date<input type="date" required value={expenseForm.paid_date} onChange={event => setExpenseForm({ ...expenseForm, paid_date: event.target.value })} /></label><select aria-label="Corrected expense entry" value={expenseForm.replacement_for_id} onChange={event => setExpenseForm({ ...expenseForm, replacement_for_id: event.target.value })}><option value="">New entry (not a replacement)</option>{visibleExpenses.filter(row => row.voided_at && !row.replacement_expense_id).map(row => <option key={row.id} value={row.id}>Replace {row.category} · {peso(row.amount)}</option>)}</select><button disabled={busy || !validAmount(expenseForm.amount) || !expenseForm.category.trim()}>Save expense</button></form>
      <div className="finance-columns"><div><h4>Income history</h4>{visibleIncome.length ? visibleIncome.map(row => <article className="finance-record" key={row.id}><div><strong>{row.category} · {peso(row.amount)}</strong><span>{row.received_date} · {row.voided_at ? `Voided: ${row.void_reason}` : row.description}</span>{!row.voided_at && <input aria-label="Income correction reason" placeholder="Reason to void" value={voidReason[row.id] ?? ''} onChange={event => setVoidReason({ ...voidReason, [row.id]: event.target.value })} />}</div>{!row.voided_at && <button disabled={busy || !voidReason[row.id]?.trim()} onClick={() => void perform(() => voidIncome(row.id, voidReason[row.id].trim()), 'Income entry voided. Record a linked replacement if needed.')}>Void</button>}</article>) : <p className="finance-empty">No income records.</p>}</div><div><h4>Expense history</h4>{visibleExpenses.length ? visibleExpenses.map(row => <article className="finance-record" key={row.id}><div><strong>{row.category} · {peso(row.amount)}</strong><span>{row.paid_date} · {row.voided_at ? `Voided: ${row.void_reason}` : row.description}</span>{!row.voided_at && <input aria-label="Expense correction reason" placeholder="Reason to void" value={voidReason[row.id] ?? ''} onChange={event => setVoidReason({ ...voidReason, [row.id]: event.target.value })} />}</div>{!row.voided_at && <button disabled={busy || !voidReason[row.id]?.trim()} onClick={() => void perform(() => voidExpense(row.id, voidReason[row.id].trim()), 'Expense entry voided. Record a linked replacement if needed.')}>Void</button>}</article>) : <p className="finance-empty">No expense records.</p>}</div></div></>}
    </section>}

    <section className="finance-card"><h3>Owner audit history</h3>{events.length ? <ul className="finance-audit">{events.map(event => <li key={event.id}><strong>{event.action}</strong> · {event.entity_type} · {new Date(event.occurred_at).toLocaleString()}{event.reason ? ` · ${event.reason}` : ''}</li>)}</ul> : <p className="finance-empty">No audit events.</p>}</section>
  </section>
}



