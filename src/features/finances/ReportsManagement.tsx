import { useCallback, useEffect, useState } from 'react'
import { formatUserError } from '../auth/api'
import {
  downloadFinancialReport,
  getFinancialReport,
  getOccupancyReport,
  listFinanceProperties,
  type FinancialReport,
  type OccupancyReport,
} from './api'

const today = new Date().toISOString().slice(0, 10)
const monthStart = `${today.slice(0, 7)}-01`

function peso(value: string) {
  return `₱${Number(value).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function ReportsManagement() {
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(today)
  const [propertyId, setPropertyId] = useState('')
  const [properties, setProperties] = useState<{ id: string; name: string }[]>([])
  const [financial, setFinancial] = useState<FinancialReport | null>(null)
  const [occupancy, setOccupancy] = useState<OccupancyReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [propertyResult, financialResult, occupancyResult] = await Promise.all([
        listFinanceProperties(),
        getFinancialReport(from, to, propertyId || undefined),
        getOccupancyReport(from, to, propertyId || undefined),
      ])
      setProperties(propertyResult.items.map((property) => ({ id: property.id, name: property.name })))
      setFinancial(financialResult)
      setOccupancy(occupancyResult)
    } catch (loadError) {
      setError(formatUserError(loadError, 'Could not load reports. Please try again.'))
    } finally {
      setLoading(false)
    }
  }, [from, propertyId, to])

  useEffect(() => { void load() }, [load])

  const download = async () => {
    setBusy(true)
    setError('')
    try {
      const blob = await downloadFinancialReport(from, to, propertyId || undefined)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'boardly-financial-report.csv'
      link.click()
      URL.revokeObjectURL(url)
    } catch (downloadError) {
      setError(formatUserError(downloadError, 'Could not download the report. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return <section className="reports-panel" aria-labelledby="reports-title">
    <div className="page-heading reports-heading"><div><span className="eyebrow">OWNER REPORTING</span><h1 id="reports-title">Reports</h1><p className="welcome-copy">Live financial and occupancy summaries calculated from your records.</p></div><button className="button button-primary" type="button" disabled={busy || loading} onClick={() => void download()}>Download CSV</button></div>
    <div className="reports-filters panel"><label>From<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label><label>To<input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} /></label><label>Property<select value={propertyId} onChange={(event) => setPropertyId(event.target.value)}><option value="">All properties</option>{properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}</select></label><button className="button button-secondary" type="button" disabled={loading} onClick={() => void load()}>Refresh</button></div>
    {error && <p className="connected-owner-alert" role="alert">{error}</p>}
    {loading ? <div className="panel reports-empty" role="status"><strong>Loading reports…</strong><p>Calculating totals from your financial records.</p></div> : financial && occupancy ? <>
      <div className="stats-grid section-stats reports-stats"><article className="stat-card"><span className="stat-heading">Total income</span><strong className="stat-value money">{peso(financial.totals.total_income)}</strong><span className="stat-foot">Cash basis</span></article><article className="stat-card"><span className="stat-heading">Expenses</span><strong className="stat-value money">{peso(financial.totals.expenses)}</strong><span className="stat-foot">Recorded costs</span></article><article className="stat-card profit-card"><span className="stat-heading">Net cash result</span><strong className="stat-value money">{peso(financial.totals.net_cash_result)}</strong><span className="stat-foot">Income less expenses</span></article></div>
      <div className="reports-grid"><section className="panel"><div className="panel-header"><div><h2>Monthly breakdown</h2><p>{financial.period.from} to {financial.period.to}</p></div></div>{financial.period_breakdown.length === 0 ? <p className="reports-empty-copy">No financial records in this period.</p> : <div className="reports-table-wrap"><table className="reports-table"><thead><tr><th>Period</th><th>Income</th><th>Expenses</th><th>Net</th></tr></thead><tbody>{financial.period_breakdown.map((row) => <tr key={row.period}><th scope="row">{row.period}</th><td>{peso(row.income)}</td><td>{peso(row.expenses)}</td><td>{peso(row.net_cash_result)}</td></tr>)}</tbody></table></div>}</section><section className="panel"><div className="panel-header"><div><h2>Occupancy</h2><p>Current room availability snapshot.</p></div></div>{occupancy.items.length === 0 ? <p className="reports-empty-copy">No properties yet.</p> : <div className="reports-occupancy-list">{occupancy.items.map((item) => <article key={item.property_id}><div><strong>{item.property_name}</strong><span>{item.occupied_rooms} occupied · {item.available_rooms} available</span></div><strong>{item.occupancy_rate}%</strong></article>)}</div>}</section></div>
      <div className="reports-grid"><section className="panel"><h2>Income by category</h2>{financial.income_by_category.length === 0 ? <p className="reports-empty-copy">No income recorded.</p> : <ul className="reports-category-list">{financial.income_by_category.map((item) => <li key={item.category}><span>{item.category}</span><strong>{peso(item.amount)}</strong></li>)}</ul>}</section><section className="panel"><h2>Expenses by category</h2>{financial.expenses_by_category.length === 0 ? <p className="reports-empty-copy">No expenses recorded.</p> : <ul className="reports-category-list">{financial.expenses_by_category.map((item) => <li key={item.category}><span>{item.category}</span><strong>{peso(item.amount)}</strong></li>)}</ul>}</section></div>
    </> : <div className="panel reports-empty"><strong>No report data</strong><p>There are no records available for the selected period.</p></div>}
  </section>
}
