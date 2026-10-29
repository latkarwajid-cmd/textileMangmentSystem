import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  Download,
  FileText,
  Package,
  Printer,
  Search,
  Scale,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

const toDateString = date => date.toISOString().slice(0, 10);
const monthStart = date => new Date(date.getFullYear(), date.getMonth(), 1);
const formatDate = value => {
  if (!value) return '-';
  if (Array.isArray(value)) {
    const [year, month, day] = value;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return String(value).slice(0, 10);
};
const numberValue = value => Number(value) || 0;
const formatNumber = value => numberValue(value).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const formatCurrency = value => `₹${numberValue(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const recordFirm = record => record.firmName || record.order?.firmName || record.order?.supplier?.partyName || '-';
const recordParty = record => record.supplier?.partyName || record.party?.partyName || '-';
const recordCount = record => record.count?.countName || record.countAndTicket || '-';
const recordTicket = record => record.tickit?.tickitName || '-';
const recordAmount = record => record.billAmount ?? record.actualAmount ?? record.calculatedAmount;

const csvValue = value => `"${String(value ?? '').replaceAll('"', '""')}"`;

export const YarnInwardReportView = () => {
  const { parties, yarnCounts, addToast } = useApp();
  const today = new Date();
  const [filters, setFilters] = useState({
    firmId: '',
    fromDate: toDateString(monthStart(today)),
    toDate: toDateString(today),
    partyId: '',
    count: '',
  });
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadReport = useCallback(async nextFilters => {
    if (nextFilters.fromDate && nextFilters.toDate && nextFilters.fromDate > nextFilters.toDate) {
      addToast('From Date cannot be later than To Date', 'error');
      return;
    }
    setLoading(true);
    try {
      const data = await api.reports.yarnInward(nextFilters);
      setRecords(Array.isArray(data) ? data : []);
    } catch (error) {
      addToast(error.message || 'Could not load Yarn Inward report', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    const currentDate = new Date();
    loadReport({
      firmId: '',
      fromDate: toDateString(monthStart(currentDate)),
      toDate: toDateString(currentDate),
      partyId: '',
      count: '',
    });
  }, [loadReport]);

  const firms = useMemo(() => parties
    .filter(party => party.status !== false && String(party.partyType || '').trim().toUpperCase() === 'FIRM')
    .sort((first, second) => first.partyName.localeCompare(second.partyName)), [parties]);
  const summary = useMemo(() => records.reduce((total, record) => ({
    entries: total.entries + 1,
    bags: total.bags + numberValue(record.bags),
    weight: total.weight + numberValue(record.weightKg),
    amount: total.amount + numberValue(recordAmount(record)),
  }), { entries: 0, bags: 0, weight: 0, amount: 0 }), [records]);

  const updateFilter = (name, value) => setFilters(previous => ({ ...previous, [name]: value }));

  const exportCsv = () => {
    const headers = ['Sr. No.', 'Firm Name', 'Inward Date', 'Gatepass / Challan No.', 'Bill / Invoice No.', 'Supplier Party Name', 'Yarn Count & Ticket', 'Lot / Serial No.', 'Total Bags / Boxes', 'Total Cones', 'Gross Weight (Kg)', 'Rate per Kg (₹)', 'Total Amount (₹)'];
    const rows = records.map((record, index) => [
      index + 1, recordFirm(record), formatDate(record.inwardDate), record.gatepassNo || record.challanNo || '-',
      record.billNo || record.invoiceNo || '-', recordParty(record), `${recordCount(record)} / ${recordTicket(record)}`,
      record.lotNo || record.serialNo || '-', record.bags, record.yCone ?? record.cone, record.weightKg, record.rate, recordAmount(record),
    ]);
    const csv = [headers, ...rows].map(row => row.map(csvValue).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `yarn-inward-report-${filters.fromDate || 'all'}-${filters.toDate || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const cards = [
    { label: 'Total Inward Entries', value: formatNumber(summary.entries), icon: FileText, color: '#2563eb' },
    { label: 'Total Inward Bags / Boxes', value: formatNumber(summary.bags), icon: Package, color: '#0891b2' },
    { label: 'Total Net Weight (Kg)', value: formatNumber(summary.weight), icon: Scale, color: '#16a34a' },
    { label: 'Total Invoice / Bill Value', value: formatCurrency(summary.amount), icon: Wallet, color: '#d97706' },
  ];

  return (
    <div className="content-area">
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">
            <BarChart3 size={20} color="var(--primary-blue)" />
            <div>
              <h3 style={{ margin: 0 }}>Yarn Inward Report</h3>
              <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>Filter and review yarn received into inventory</span>
            </div>
          </div>
          <div className="section-card-actions report-actions">
            <button type="button" className="btn btn-secondary" onClick={exportCsv} disabled={!records.length}><Download size={15} /> Export CSV / Excel</button>
            <button type="button" className="btn btn-secondary" onClick={() => window.print()} disabled={!records.length}><Printer size={15} /> Print Report PDF</button>
          </div>
        </div>
        <form className="report-filter-form" onSubmit={event => { event.preventDefault(); loadReport(filters); }}>
          <div className="report-filter-grid">
            <div className="form-group"><label htmlFor="yarn-inward-firm">Firm Name</label><select id="yarn-inward-firm" className="form-control" value={filters.firmId} onChange={event => updateFilter('firmId', event.target.value)}><option value="">All Firms</option>{firms.map(firm => <option key={firm.partyId} value={firm.partyId}>{firm.partyName}</option>)}</select></div>
            <div className="form-group"><label htmlFor="yarn-inward-from">From Date</label><input id="yarn-inward-from" type="date" className="form-control" value={filters.fromDate} max={filters.toDate} onChange={event => updateFilter('fromDate', event.target.value)} /></div>
            <div className="form-group"><label htmlFor="yarn-inward-to">To Date</label><input id="yarn-inward-to" type="date" className="form-control" value={filters.toDate} min={filters.fromDate} onChange={event => updateFilter('toDate', event.target.value)} /></div>
            <div className="form-group"><label htmlFor="yarn-inward-party">Party / Supplier Name</label><select id="yarn-inward-party" className="form-control" value={filters.partyId} onChange={event => updateFilter('partyId', event.target.value)}><option value="">All Parties</option>{parties.filter(party => party.status !== false).map(party => <option key={party.partyId} value={party.partyId}>{party.partyName}</option>)}</select></div>
            <div className="form-group"><label htmlFor="yarn-inward-count">Yarn Count &amp; Ticket</label><select id="yarn-inward-count" className="form-control" value={filters.count} onChange={event => updateFilter('count', event.target.value)}><option value="">All Counts</option>{yarnCounts.filter(count => count.active !== false).map(count => <option key={count.countId} value={count.countId}>{count.countName}</option>)}</select></div>
            <button type="submit" className="btn btn-primary report-generate-button" disabled={loading}><Search size={16} /> {loading ? 'Loading...' : 'Generate Report'}</button>
          </div>
        </form>
      </div>

      <div className="stats-grid report-kpis">{cards.map(({ label, value, icon: Icon, color }) => <div className="stat-card" key={label} style={{ borderLeftColor: color }}><div className="stat-icon" style={{ backgroundColor: color }}><Icon size={21} /></div><div className="stat-info"><h3>{label}</h3><div className="stat-value">{value}</div></div></div>)}</div>

      <div className="section-card report-results">
        <div className="section-card-header"><div className="section-card-title"><CalendarDays size={18} color="var(--primary-blue)" /><div><h3 style={{ margin: 0 }}>Yarn Inward Records</h3><span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>{records.length} {records.length === 1 ? 'record' : 'records'} found</span></div></div></div>
        <div className="table-responsive">
          <table className="data-table report-table">
            <thead><tr><th>Sr. No.</th><th>Firm Name</th><th>Inward Date</th><th>Gatepass No. / Challan No.</th><th>Bill / Invoice No.</th><th>Supplier Party Name</th><th>Yarn Count &amp; Ticket</th><th>Lot / Serial No.</th><th>Total Bags / Boxes</th><th>Total Cones</th><th>Gross Weight (Kg)</th><th>Rate per Kg (₹)</th><th>Total Amount (₹)</th></tr></thead>
            <tbody>{records.length ? records.map((record, index) => <tr key={record.yarnInwardId || `${record.inwardDate}-${index}`}><td>{index + 1}</td><td>{recordFirm(record)}</td><td>{formatDate(record.inwardDate)}</td><td>{record.gatepassNo || record.challanNo || '-'}</td><td>{record.billNo || record.invoiceNo || '-'}</td><td>{recordParty(record)}</td><td>{recordCount(record)}{recordTicket(record) !== '-' ? ` / ${recordTicket(record)}` : ''}</td><td>{record.lotNo || record.serialNo || '-'}</td><td>{formatNumber(record.bags)}</td><td>{formatNumber(record.yCone ?? record.cone)}</td><td>{formatNumber(record.weightKg)}</td><td>{formatCurrency(record.rate)}</td><td>{formatCurrency(recordAmount(record))}</td></tr>) : <tr><td colSpan="13" className="report-empty-state">No Yarn Inward records found for the selected date range and filters.</td></tr>}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
