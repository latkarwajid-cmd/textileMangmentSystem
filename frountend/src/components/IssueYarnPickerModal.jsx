import { CheckCircle2, Loader2, Package, Search } from 'lucide-react';
import { useMemo } from 'react';
import { Modal } from './Modal';
import { CalculatorInput } from './CalculatorInput';
import { SelectionButton } from './SelectionButton';

export const IssueYarnPickerModal = ({
  isOpen,
  onClose,
  rows,
  loading = false,
  search,
  onSearchChange,
  sourceFilter,
  onSourceFilterChange,
  onToggle,
  onBagsChange,
  onConesChange,
  onDone,
  showSetNo = false,
  showConeDetails = false,
  showSizingType = false,
  weavingSetNo = '',
}) => {
  const columnCount = 11 + (showSetNo ? 1 : 0) + (showConeDetails ? 2 : 0) + (showSizingType ? 1 : 0);
  const filterCards = [
    { value: 'all', label: 'All Stock', matches: () => true },
    { value: 'yarnIn', label: 'Fresh Yarn Inward', shortLabel: 'YIn', matches: row => row.sourceType === 'yarnIn' && row.origin !== 'rewinding' && row.origin !== 'weavingRemainder' },
    { value: 'rewinding', label: 'Rewinded Yarn', matches: row => row.sourceType === 'yarnIn' && row.origin === 'rewinding' },
    { value: 'dyeing', label: 'Dyeing Yarn', matches: row => row.origin === 'dyeing' },
    { value: 'sizingIn', label: 'Sizing Return', shortLabel: 'SIn', matches: row => row.sourceType === 'sizingIn' && String(row.sizingType || '').toLowerCase() !== 'kharad' },
    { value: 'remaining', label: 'Kharad / Remaining', matches: row => row.sourceType === 'weavingRemainder' || row.origin === 'weavingRemainder' || String(row.sizingType || '').toLowerCase() === 'kharad' },
  ];
  const normalizedSearch = search.trim().toLowerCase();
  const activeCard = filterCards.find(card => card.value === sourceFilter) || filterCards[0];
  const visibleRows = useMemo(() => rows.filter(row => {
    if (!activeCard.matches(row)) return false;
    if (!normalizedSearch) return true;
    return [
      row.serialLabel,
      row.sourceLabel,
      row.type,
      row.setNo,
      row.countName,
      row.tickitName,
      row.supplierName,
      row.inwardDate,
    ].join(' ').toLowerCase().includes(normalizedSearch);
  }), [rows, activeCard, normalizedSearch]);
  const selectedSummary = useMemo(() => rows.reduce((summary, row) => {
    if (!row.checked) return summary;
    summary.lots += 1;
    summary.bags += Number(row.issueBags || 0);
    return summary;
  }, { lots: 0, bags: 0 }), [rows]);

  const getCardSummary = card => {
    const matchingRows = rows.filter(card.matches);
    return {
      lots: matchingRows.length,
      bags: matchingRows.reduce((total, row) => total + Number(row.remainingBags || 0), 0),
    };
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Issue Yarn" size="lg">
      <div className="issue-yarn-picker">
        <div className="issue-yarn-picker-search">
          <div className="search-box" style={{ flex: 1, minWidth: 220 }}>
            <Search size={16} />
            <input
              type="text"
              placeholder="Search by serial, count, tickit, date..."
              value={search}
              onChange={event => onSearchChange(event.target.value)}
            />
          </div>
        </div>

        <div className="issue-yarn-filter-tabs" role="tablist" aria-label="Available yarn stock source">
          {filterCards.map(card => (
            <button
              type="button"
              key={card.value}
              className={`issue-yarn-filter-card ${sourceFilter === card.value ? 'active' : ''}`}
              onClick={() => onSourceFilterChange(card.value)}
              role="tab"
              aria-selected={sourceFilter === card.value}
            >
              <span>{card.label}{card.shortLabel ? ` (${card.shortLabel})` : ''}</span>
              <strong>{getCardSummary(card).lots}</strong>
              <small>{getCardSummary(card).bags.toFixed(2)} bags</small>
            </button>
          ))}
        </div>

        <div className="issue-yarn-picker-heading">
          <h4>
            {sourceFilter === 'remaining'
              ? `Yarn Remaining from Weaving${weavingSetNo ? ` — Set ${weavingSetNo}` : ''}`
              : 'Available Yarn Stock'}
          </h4>
          <span>
            {sourceFilter === 'remaining'
              ? 'Remaining amount by yarn count and source gatepass'
              : 'Select stock by source, count, and gatepass'}
          </span>
        </div>
        <div className="table-responsive issue-yarn-picker-table">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 100, textAlign: 'center' }}>Select</th>
                {showSetNo && <th>Set No</th>}
                <th>Serial</th>
                <th>Type</th>
                {showSizingType && <th>Sizing Type</th>}
                <th>Count</th>
                <th>Tickit</th>
                <th>Available Bags / Kg</th>
                <th>Given Bags / Kg</th>
                {showConeDetails && <th>Cone/Bag</th>}
                {showConeDetails && <th>Total Cones</th>}
                <th>{showConeDetails ? 'Given Cones' : 'Cone'}</th>
                <th>Weight/Bag (Kg)</th>
                <th>Weight (Kg)</th>
                <th>Inward Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={columnCount} style={{ textAlign: 'center', padding: 35 }}>
                    <Loader2 size={22} className="animate-spin" style={{ margin: '0 auto 8px' }} />
                    <div>Loading available yarn...</div>
                  </td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} style={{ textAlign: 'center', padding: 35, color: 'var(--text-muted)' }}>
                    <Package size={28} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
                    <div style={{ fontWeight: 600 }}>No Yarn Available</div>
                    <div style={{ fontSize: '0.8rem', marginTop: 4 }}>No available yarn matches this selection.</div>
                  </td>
                </tr>
              ) : visibleRows.map(row => (
                <tr key={row.key}>
                  <td style={{ textAlign: 'center' }}>
                    <SelectionButton
                      selected={row.checked}
                      onClick={() => onToggle(row.key, !row.checked)}
                      ariaLabel={`${row.checked ? 'Deselect' : 'Select'} yarn ${row.serialLabel}`}
                    />
                  </td>
                  {showSetNo && <td>{row.setNo || '-'}</td>}
                  <td><span className="badge badge-info">{row.serialLabel}</span></td>
                  <td>
                    <span
                      className="badge"
                      style={row.origin === 'rewinding'
                        ? { background: '#ffedd5', color: '#c2410c', border: '1px solid #fdba74' }
                        : row.origin === 'dyeing'
                          ? { background: '#e0e7ff', color: '#4338ca', border: '1px solid #a5b4fc' }
                          : undefined}
                    >
                      {row.origin === 'rewinding' ? 'REWINDED' : row.origin === 'dyeing' ? 'DYED' : row.sourceLabel || row.type || 'FRESH'}
                    </span>
                  </td>
                  {showSizingType && (() => {
                    const type = row.sizingType || '';
                    const color = type === 'Full Bag'
                      ? { background: '#dcfce7', color: '#166534', border: '1px solid #86efac' }
                      : type === 'Kharad'
                        ? { background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5' }
                        : { background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' };
                    return <td>{type ? <span style={{ ...color, display: 'inline-block', padding: '4px 8px', borderRadius: 6, whiteSpace: 'nowrap' }}>{type}</span> : '-'}</td>;
                  })()}
                  <td>{row.countName || '-'}</td>
                  <td>{row.tickitName || '-'}</td>
                  <td style={{ fontWeight: 700, textAlign: 'right' }}>{row.remainingBags}</td>
                  <td>
                    <CalculatorInput
                      min="0"
                      max={row.remainingBags}
                      step={row.sourceType === 'weavingRemainder' || row.origin === 'weavingRemainder' ? '0.001' : '1'}
                      className="form-control"
                      value={row.issueBags}
                      disabled={!row.checked}
                      onChange={value => onBagsChange(row.key, value)}
                      placeholder={String(row.remainingBags)}
                    />
                  </td>
                  {showConeDetails && <td>{row.conePerBag == null ? '-' : Number(row.conePerBag).toFixed(3)}</td>}
                  {showConeDetails && <td>{row.availableCones == null ? '-' : Number(row.availableCones).toFixed(3)}</td>}
                  <td>
                    <CalculatorInput
                      min="0"
                      step="1"
                      className="form-control"
                      value={row.issueCones ?? ''}
                      disabled={!row.checked}
                      onChange={value => onConesChange(row.key, value)}
                      placeholder="Cone"
                    />
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>{row.sourceType === 'weavingRemainder' ? '-' : Number(row.weightPerBag || 0).toFixed(2)}</td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>
                    {(Number(row.issueBags || 0) * Number(row.weightPerBag || 0)).toFixed(2)}
                  </td>
                  <td>{row.inwardDate || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="issue-yarn-picker-footer">
          <span>
            <strong>{selectedSummary.lots}</strong> selected lots
            <span className="issue-yarn-picker-footer-divider">·</span>
            <strong>{selectedSummary.bags.toFixed(3)}</strong> bags/kg
          </span>
          <button type="button" className="btn btn-primary" onClick={onDone}>
            <CheckCircle2 size={16} /> <span>Done</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};
