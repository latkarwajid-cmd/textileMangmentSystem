import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Filter, PackageCheck, Search, Send, Timer } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

const formatDate = value => {
  if (!value) return '-';
  if (Array.isArray(value)) return `${value[0]}-${String(value[1]).padStart(2, '0')}-${String(value[2]).padStart(2, '0')}`;
  return String(value).slice(0, 10);
};
const numberText = value => (Number(value) || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const setOf = row => row.sizingSet || {};
const firmName = set => set.order?.supplier?.partyName || set.firmName || '-';
const partyName = set => set.party?.partyName || set.order?.party?.partyName || '-';
const sizingName = set => set.sizingUnit?.sizingName || set.sizingUnit?.party?.partyName || '-';
const beamStatusText = status => ({ NOT_RECEIVED: 'Beam Not Received', PARTIAL: 'Partially Received', FULL: 'Fully Received' }[status] || status);
const statusClass = status => ({ NOT_RECEIVED: 'badge-danger', PARTIAL: 'badge-warning', FULL: 'badge-success' }[status] || 'badge-subtle');
const pendingStageText = stage => stage === 'YARN_NOT_RECEIVED' ? 'Yarn Not Received' : 'Beam Pending';

export const PendingSizingSetsReportView = () => {
  const { parties, sizingUnits, setCurrentTab, addToast } = useApp();
  const [filters, setFilters] = useState({ firmId: '', sizingId: '', beamStatus: '' });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const firms = useMemo(() => parties.filter(party => party.status !== false && String(party.partyType || '').toUpperCase() === 'FIRM').sort((a, b) => a.partyName.localeCompare(b.partyName)), [parties]);

  const loadReport = useCallback(async nextFilters => {
    setLoading(true);
    try {
      const data = await api.reports.pendingSizingSets(nextFilters);
      setRows(Array.isArray(data) ? data : []);
    } catch (error) {
      addToast(error.message || 'Could not load pending sizing sets', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { loadReport(filters); }, [loadReport]);
  const updateFilter = (name, value) => setFilters(previous => ({ ...previous, [name]: value }));

  const receiveBeam = row => {
    const set = setOf(row);
    localStorage.setItem('textile_beam_inward_draft', JSON.stringify({
      entrySubTab: 'white-slip',
      header: {
        sizingSetId: String(set.sizingSetId || ''),
        setNo: set.setNo || '',
        orderId: String(set.order?.orderId || ''),
        orderNo: set.order?.orderNo || '',
        partyId: String(set.party?.partyId || set.order?.party?.partyId || ''),
        partyName: partyName(set),
        clientName: partyName(set),
        sizingId: String(set.sizingUnit?.sizingId || ''),
        sizingName: sizingName(set),
        quality: set.quality || set.order?.quality || '',
        totalEnds: set.totalEnds || '',
      },
      beamRows: undefined,
    }));
    setCurrentTab('beam-inward');
  };

  const exportCsv = () => {
    const headers = ['Sr. No.', 'Set No.', 'Date', 'Order No.', 'Firm Name', 'Customer Party Name', 'Sizing Unit / Sizer', 'Quality / Construction', 'Tara & Part', 'Sizing Meter (m)', 'Expected Weight (Kg)', 'Total Beams Ordered / Expected', 'Beams Received Count', 'Beam Status', 'Overall Pending Stage'];
    const values = rows.map((row, index) => {
      const set = setOf(row);
      return [index + 1, set.setNo, formatDate(set.setDate), set.order?.orderNo, firmName(set), partyName(set), sizingName(set), set.quality || set.order?.quality, `${set.lasa || '-'} / ${set.partNo || '-'}`, set.sizingMeters ?? set.sizingMtr, set.weightKg, row.expectedBeams, `${row.receivedBeams} / ${row.expectedBeams}`, beamStatusText(row.beamStatus), pendingStageText(row.pendingStage)];
    });
    const csv = [headers, ...values].map(value => value.map(item => `"${String(item ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a'); link.href = url; link.download = 'pending-sizing-sets-report.csv'; link.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="content-area">
      <div className="section-card">
        <div className="section-card-header"><div className="section-card-title"><Filter size={20} color="var(--primary-blue)" /><div><h3 style={{ margin: 0 }}>Pending Sets at Sizing Report</h3><span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>Track yarn and beam receipt status for sizing sets</span></div></div><div className="report-actions"><button type="button" className="btn btn-secondary" onClick={exportCsv} disabled={!rows.length}><FileText size={15} /> Export CSV / Excel</button><button type="button" className="btn btn-secondary" onClick={() => window.print()} disabled={!rows.length}>Print Report PDF</button></div></div>
        <form className="report-filter-form" onSubmit={event => { event.preventDefault(); loadReport(filters); }}><div className="report-filter-grid pending-sizing-filter-grid">
          <div className="form-group"><label htmlFor="pending-firm">Firm Name</label><select id="pending-firm" className="form-control" value={filters.firmId} onChange={event => updateFilter('firmId', event.target.value)}><option value="">All Firms</option>{firms.map(firm => <option key={firm.partyId} value={firm.partyId}>{firm.partyName}</option>)}</select></div>
          <div className="form-group"><label htmlFor="pending-sizing-unit">Sizing Unit / Sizer</label><select id="pending-sizing-unit" className="form-control" value={filters.sizingId} onChange={event => updateFilter('sizingId', event.target.value)}><option value="">All Sizing Units</option>{sizingUnits.filter(unit => unit.active !== false).map(unit => <option key={unit.sizingId} value={unit.sizingId}>{unit.sizingName}</option>)}</select></div>
          <div className="form-group"><label htmlFor="pending-beam-status">Beam Status</label><select id="pending-beam-status" className="form-control" value={filters.beamStatus} onChange={event => updateFilter('beamStatus', event.target.value)}><option value="">All</option><option value="NOT_RECEIVED">Beam Not Received</option><option value="PARTIAL">Partially Received</option><option value="FULL">Fully Received</option></select></div>
          <button type="submit" className="btn btn-primary report-generate-button" disabled={loading}><Search size={16} /> {loading ? 'Loading...' : 'Generate Report'}</button>
        </div></form>
      </div>
      <div className="stats-grid report-kpis">
        {[['Sets Tracked', rows.length, FileText, '#2563eb'], ['Beam Not Received', rows.filter(row => row.beamStatus === 'NOT_RECEIVED').length, AlertCircle, '#dc2626'], ['Partially Received', rows.filter(row => row.beamStatus === 'PARTIAL').length, Timer, '#d97706'], ['Fully Received', rows.filter(row => row.beamStatus === 'FULL').length, CheckCircle2, '#16a34a']].map(([label, value, Icon, color]) => <div className="stat-card" key={label} style={{ borderLeftColor: color }}><div className="stat-icon" style={{ backgroundColor: color }}><Icon size={21} /></div><div className="stat-info"><h3>{label}</h3><div className="stat-value">{numberText(value)}</div></div></div>)}
      </div>
      <div className="section-card report-results"><div className="section-card-header"><div className="section-card-title"><PackageCheck size={18} color="var(--primary-blue)" /><div><h3 style={{ margin: 0 }}>Sizing Set Beam Tracking</h3><span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>{rows.length} sets found</span></div></div></div>
        <div className="table-responsive"><table className="data-table report-table pending-sizing-table"><thead><tr><th>Sr. No.</th><th>Set No.</th><th>Date</th><th>Order No.</th><th>Firm Name</th><th>Customer Party Name</th><th>Sizing Unit / Sizer</th><th>Quality / Construction</th><th>Tara &amp; Part</th><th>Sizing Meter (m)</th><th>Expected Weight (Kg)</th><th>Total Beams Ordered / Expected</th><th>Beams Received Count</th><th>Beam Status</th><th>Overall Pending Stage</th><th>Action</th></tr></thead><tbody>{rows.length ? rows.map((row, index) => { const set = setOf(row); return <tr key={set.sizingSetId || set.setNo}><td>{index + 1}</td><td>{set.setNo || '-'}</td><td>{formatDate(set.setDate)}</td><td>{set.order?.orderNo || '-'}</td><td>{firmName(set)}</td><td>{partyName(set)}</td><td>{sizingName(set)}</td><td>{set.quality || set.order?.quality || '-'}</td><td>{set.lasa || '-'} / {set.partNo || '-'}</td><td>{numberText(set.sizingMeters ?? set.sizingMtr)}</td><td>{numberText(set.weightKg)}</td><td>{row.expectedBeams}</td><td>{row.receivedBeams} / {row.expectedBeams} Beams</td><td><span className={`badge ${statusClass(row.beamStatus)}`}>{beamStatusText(row.beamStatus)}</span></td><td>{pendingStageText(row.pendingStage)}</td><td><button type="button" className="btn btn-primary btn-sm" onClick={() => receiveBeam(row)}><Send size={14} /> Receive Beam</button></td></tr>; }) : <tr><td colSpan="16" className="report-empty-state">No pending sizing sets found for the selected filters.</td></tr>}</tbody></table></div>
      </div>
    </div>
  );
};
