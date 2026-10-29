import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, CalendarDays, Download, FileText, Layers, Printer, Search, Scale, Ruler } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

const formatDate = value => {
  if (!value) return '-';
  if (Array.isArray(value)) {
    const [year, month, day] = value;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return String(value).slice(0, 10);
};
const numeric = value => Number(value) || 0;
const numberText = value => numeric(value).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const setDate = set => set.setDate || set.outDate;
const firmName = set => set.firmName || set.order?.firmName || set.order?.supplier?.partyName || '-';
const partyName = set => set.party?.partyName || set.order?.party?.partyName || '-';
const sizingUnit = set => set.sizingUnit?.sizingName || set.sizingUnit?.party?.partyName || '-';
const yarnWeight = set => set.weightKg ?? (set.yarnLines || []).reduce((sum, line) => sum + numeric(line.weightKg), 0);
const yarnSpec = set => set.sizingCount || [set.count?.countName, set.tickit?.tickitName].filter(Boolean).join(' / ') || '-';
const csvValue = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
const setNumber = value => {
  const match = String(value || '').trim().match(/(\d+)$/);
  return match ? Number(match[1]) : null;
};
const compareSetRange = (fromSet, toSet) => {
  const fromNumber = setNumber(fromSet);
  const toNumber = setNumber(toSet);
  if (fromNumber !== null && toNumber !== null) return fromNumber - toNumber;
  return String(fromSet || '').localeCompare(String(toSet || ''), undefined, { sensitivity: 'base' });
};

const rowValues = (set, index) => [
  index + 1,
  set.setNo || '-',
  formatDate(setDate(set)),
  set.order?.orderNo || '-',
  firmName(set),
  partyName(set),
  sizingUnit(set),
  set.quality || set.order?.quality || '-',
  set.totalEnds ?? set.totalEnd ?? '-',
  set.lasa || '-',
  set.partNo || '-',
  set.sizingMeters ?? set.sizingMtr ?? 0,
  yarnWeight(set),
  yarnSpec(set),
];

export const SizingSetReportView = () => {
  const { parties, addToast } = useApp();
  const [filters, setFilters] = useState({ firmId: '', fromSet: '', toSet: '', fromDate: '', toDate: '' });
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const firms = useMemo(() => parties
    .filter(party => party.status !== false && String(party.partyType || '').toUpperCase() === 'FIRM')
    .sort((first, second) => first.partyName.localeCompare(second.partyName)), [parties]);

  const loadReport = useCallback(async nextFilters => {
    if (nextFilters.fromDate && nextFilters.toDate && nextFilters.fromDate > nextFilters.toDate) {
      addToast('From Date cannot be later than To Date', 'error');
      return;
    }
    if (nextFilters.fromSet && nextFilters.toSet && compareSetRange(nextFilters.fromSet, nextFilters.toSet) > 0) {
      addToast('From Set No. cannot be later than To Set No.', 'error');
      return;
    }
    setLoading(true);
    try {
      const data = await api.reports.sizingSet(nextFilters);
      setRecords(Array.isArray(data) ? data : []);
    } catch (error) {
      addToast(error.message || 'Could not load sizing set report', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadReport(filters);
  }, [loadReport]); // Load the register once with no filters by default.

  const summary = useMemo(() => {
    const meters = records.reduce((sum, set) => sum + numeric(set.sizingMeters ?? set.sizingMtr), 0);
    const yarn = records.reduce((sum, set) => sum + yarnWeight(set), 0);
    return { sets: records.length, meters, yarn, average: meters ? (yarn / meters) * 100 : 0 };
  }, [records]);

  const updateFilter = (name, value) => setFilters(previous => ({ ...previous, [name]: value }));
  const exportCsv = () => {
    const headers = ['Sr. No.', 'Set No.', 'Date', 'Order No.', 'Firm Name', 'Customer / Party Name', 'Sizing Unit', 'Quality / Construction', 'Total Ends', 'Tara', 'Part', 'Sizing Meter (m)', 'Given Yarn (Kg)', 'Sizing Count / Yarn Spec'];
    const csv = [headers, ...records.map(rowValues)].map(row => row.map(csvValue).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `sizing-set-report-${filters.fromSet || 'all'}-${filters.toSet || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const cards = [
    { label: 'Total Sets Generated', value: numberText(summary.sets), icon: Layers, color: '#2563eb' },
    { label: 'Total Sizing Meters Sized (m)', value: numberText(summary.meters), icon: Ruler, color: '#0891b2' },
    { label: 'Total Yarn Issued / Consumed (Kg)', value: numberText(summary.yarn), icon: Scale, color: '#16a34a' },
    { label: 'Avg. Yarn Consumption / 100m (Kg)', value: numberText(summary.average), icon: BarChart3, color: '#d97706' },
  ];

  return (
    <div className="content-area">
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title"><BarChart3 size={20} color="var(--primary-blue)" /><div><h3 style={{ margin: 0 }}>Sizing Set Report</h3><span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>Review sizing production by set range and firm</span></div></div>
          <div className="section-card-actions report-actions"><button type="button" className="btn btn-secondary" onClick={exportCsv} disabled={!records.length}><Download size={15} /> Export CSV / Excel</button><button type="button" className="btn btn-secondary" onClick={() => window.print()} disabled={!records.length}><Printer size={15} /> Print Report PDF</button></div>
        </div>
        <form className="report-filter-form" onSubmit={event => { event.preventDefault(); loadReport(filters); }}>
          <div className="report-filter-grid sizing-report-filter-grid">
            <div className="form-group"><label htmlFor="sizing-report-firm">Firm Name</label><select id="sizing-report-firm" className="form-control" value={filters.firmId} onChange={event => updateFilter('firmId', event.target.value)}><option value="">All Firms</option>{firms.map(firm => <option key={firm.partyId} value={firm.partyId}>{firm.partyName}</option>)}</select></div>
            <div className="form-group"><label htmlFor="sizing-report-from-set">From Set No.</label><input id="sizing-report-from-set" className="form-control" placeholder="SET-01" value={filters.fromSet} onChange={event => updateFilter('fromSet', event.target.value.toUpperCase())} /></div>
            <div className="form-group"><label htmlFor="sizing-report-to-set">To Set No.</label><input id="sizing-report-to-set" className="form-control" placeholder="SET-10" value={filters.toSet} onChange={event => updateFilter('toSet', event.target.value.toUpperCase())} /></div>
            <div className="form-group"><label htmlFor="sizing-report-from-date">From Date</label><input id="sizing-report-from-date" type="date" className="form-control" value={filters.fromDate} max={filters.toDate || undefined} onChange={event => updateFilter('fromDate', event.target.value)} /></div>
            <div className="form-group"><label htmlFor="sizing-report-to-date">To Date</label><input id="sizing-report-to-date" type="date" className="form-control" value={filters.toDate} min={filters.fromDate || undefined} onChange={event => updateFilter('toDate', event.target.value)} /></div>
            <button type="submit" className="btn btn-primary report-generate-button" disabled={loading}><Search size={16} /> {loading ? 'Loading...' : 'Generate Report'}</button>
          </div>
        </form>
      </div>
      <div className="stats-grid report-kpis">{cards.map(({ label, value, icon: Icon, color }) => <div className="stat-card" key={label} style={{ borderLeftColor: color }}><div className="stat-icon" style={{ backgroundColor: color }}><Icon size={21} /></div><div className="stat-info"><h3>{label}</h3><div className="stat-value">{value}</div></div></div>)}</div>
      <div className="section-card report-results">
        <div className="section-card-header"><div className="section-card-title"><CalendarDays size={18} color="var(--primary-blue)" /><div><h3 style={{ margin: 0 }}>Sizing Set Register</h3><span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>{records.length} {records.length === 1 ? 'set' : 'sets'} found</span></div></div></div>
        <div className="table-responsive"><table className="data-table report-table sizing-report-table"><thead><tr><th>Sr. No.</th><th>Set No.</th><th>Date</th><th>Order No.</th><th>Firm Name</th><th>Customer / Party Name</th><th>Sizing Unit (Sizer Name)</th><th>Quality / Construction</th><th>Total Ends</th><th>Tara</th><th>Part</th><th>Sizing Meter (m)</th><th>Given Yarn (Kg)</th><th>Sizing Count / Yarn Spec</th></tr></thead><tbody>{records.length ? records.map((set, index) => { const values = rowValues(set, index); return <tr key={set.sizingSetId || set.setNo}>{values.map((value, cellIndex) => <td key={`${set.sizingSetId || set.setNo}-${cellIndex}`}>{cellIndex === 11 || cellIndex === 12 ? numberText(value) : value}</td>)}</tr>; }) : <tr><td colSpan="14" className="report-empty-state">No sizing sets found in the selected set range.</td></tr>}</tbody></table></div>
      </div>
    </div>
  );
};
