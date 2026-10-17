import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, FileText, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

const recordDate = record => {
  if (!record?.outDate) return '';
  if (Array.isArray(record.outDate)) {
    const [year, month, day] = record.outDate;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return String(record.outDate).slice(0, 10);
};

export const YarnReportView = () => {
  const { addToast } = useApp();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [firmName, setFirmName] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    let active = true;
    api.yarnOutDyeing.getAll()
      .then(data => { if (active) setRecords(Array.isArray(data) ? data : []); })
      .catch(error => { if (active) addToast(error.message || 'Could not load yarn report data', 'error'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [addToast]);

  const firms = useMemo(() => [...new Set(records.map(record => record.firmName?.trim()).filter(Boolean))]
    .sort((first, second) => first.localeCompare(second)), [records]);

  const reportRows = useMemo(() => records
    .filter(record => !firmName || record.firmName === firmName)
    .filter(record => {
      const date = recordDate(record);
      return (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo);
    })
    .sort((first, second) => recordDate(second).localeCompare(recordDate(first))
      || Number(second.dyeingOutId || 0) - Number(first.dyeingOutId || 0)),
  [records, firmName, dateFrom, dateTo]);

  const generateReport = event => {
    event.preventDefault();
    if (dateFrom && dateTo && dateFrom > dateTo) {
      addToast('Date From cannot be later than Date To', 'error');
      return;
    }
    setHasSearched(true);
  };

  return (
    <div className="content-area">
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">
            <FileText size={20} color="var(--primary-blue)" />
            <div>
              <h3 style={{ margin: 0 }}>Yarn Report</h3>
              <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>Review yarn issued for dyeing by firm and date</span>
            </div>
          </div>
        </div>

        <form onSubmit={generateReport} style={{ padding: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14, alignItems: 'end' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label htmlFor="yarn-report-firm">Firm Name</label>
              <select id="yarn-report-firm" className="form-control" value={firmName} onChange={event => setFirmName(event.target.value)}>
                <option value="">All Firms</option>
                {firms.map(firm => <option key={firm} value={firm}>{firm}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label htmlFor="yarn-report-from">Date From</label>
              <input id="yarn-report-from" type="date" className="form-control" value={dateFrom} max={dateTo || undefined} onChange={event => setDateFrom(event.target.value)} />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label htmlFor="yarn-report-to">Date To</label>
              <input id="yarn-report-to" type="date" className="form-control" value={dateTo} min={dateFrom || undefined} onChange={event => setDateTo(event.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary" style={{ minHeight: 42 }} disabled={loading}>
              <Search size={16} /> {loading ? 'Loading...' : 'Generate Report'}
            </button>
          </div>
        </form>
      </div>

      {hasSearched && <div className="section-card" style={{ marginTop: 18 }}>
        <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div className="section-card-title">
            <CalendarDays size={18} color="var(--primary-blue)" />
            <div>
              <h3 style={{ margin: 0 }}>Yarn Report Results</h3>
              <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>
                {reportRows.length} {reportRows.length === 1 ? 'record' : 'records'}
                {firmName ? ` - ${firmName}` : ' - All Firms'}
                {dateFrom || dateTo ? ` - ${dateFrom || 'Any date'} to ${dateTo || 'Any date'}` : ''}
              </span>
            </div>
          </div>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead><tr>
              <th>Sr. No.</th><th>Firm Name</th><th>Party</th><th>Count</th><th>Tickit</th>
              <th>Bags</th><th>Cone</th><th>Weight (Kg)</th><th>Bill</th><th>Getpass No.</th>
            </tr></thead>
            <tbody>{reportRows.length ? reportRows.map((record, index) => (
              <tr key={record.dyeingOutId}>
                <td>{index + 1}</td>
                <td>{record.firmName || '-'}</td>
                <td>{record.party?.partyName || '-'}</td>
                <td>{record.count?.countName || record.sizingCount || '-'}</td>
                <td>{record.tickit?.tickitName || '-'}</td>
                <td>{record.bags ?? '-'}</td>
                <td>{record.cone ?? '-'}</td>
                <td>{record.weightKg ?? '-'}</td>
                <td>{record.billNo || '-'}</td>
                <td>{record.gatePassNo || '-'}</td>
              </tr>
            )) : <tr><td colSpan="10" style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>No yarn records match the selected filters.</td></tr>}</tbody>
          </table>
        </div>
      </div>}
    </div>
  );
};
