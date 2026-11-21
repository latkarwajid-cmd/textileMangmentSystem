import React, { useEffect, useMemo, useState } from 'react';
import { PackageCheck, Plus, Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { Modal } from '../components/Modal';
import { formatDateDDMMYYYY, todayISO } from '../utils/dateFormat';

const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const formatQty = value => Number.isFinite(value)
  ? value.toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
  : '-';
const parseRequirements = value => {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const YarnFromWeavingView = () => {
  const { addToast, yarnCounts = [] } = useApp();
  const [dispatches, setDispatches] = useState([]);
  const [remainderStock, setRemainderStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedSetKey, setSelectedSetKey] = useState('');
  const [selectedDispatchId, setSelectedDispatchId] = useState('');
  const [remainderOpen, setRemainderOpen] = useState(false);
  const [savingRemainder, setSavingRemainder] = useState(false);
  const [remainderForm, setRemainderForm] = useState({
    setKey: '',
    dispatchId: '',
    countName: '',
    returnDate: todayISO(),
    weightKg: '',
    remark: '',
  });

  useEffect(() => {
    let active = true;
    Promise.all([api.weftDispatches.getAll(), api.yarnInward.getAll()])
      .then(([dispatchRows, stockRows]) => {
        if (active) {
          setDispatches(Array.isArray(dispatchRows) ? dispatchRows : []);
          setRemainderStock(Array.isArray(stockRows)
            ? stockRows.filter(row => String(row.type || '').toUpperCase() === 'WEAVING_REMAINDER')
            : []);
        }
      })
      .catch(error => {
        if (!active) return;
        const message = error.message || 'Could not load yarn weaving dispatches';
        setLoadError(message);
        addToast(message, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [addToast]);

  const sets = useMemo(() => {
    const uniqueSets = new Map();
    dispatches.forEach(dispatch => {
      const setNo = String(dispatch.setNo || dispatch.sizingSet?.setNo || '').trim();
      if (!setNo) return;
      const key = String(dispatch.sizingSet?.sizingSetId || setNo);
      if (!uniqueSets.has(key)) uniqueSets.set(key, { key, setNo });
    });
    return [...uniqueSets.values()].sort((first, second) =>
      first.setNo.localeCompare(second.setNo, undefined, { numeric: true })
    );
  }, [dispatches]);

  const dispatchesForSet = useMemo(() => dispatches.filter(dispatch => {
    const key = String(dispatch.sizingSet?.sizingSetId || dispatch.setNo || '');
    return key === selectedSetKey;
  }), [dispatches, selectedSetKey]);

  const selectedDispatch = dispatchesForSet.find(dispatch =>
    String(dispatch.weftDispatchId) === selectedDispatchId
  );

  const countRows = useMemo(() => {
    if (!selectedDispatch) return [];
    const yarnByCount = new Map();
    (selectedDispatch.lines || []).forEach(line => {
      const count = String(line.countName || line.count || 'Unknown').trim() || 'Unknown';
      const key = normalize(count);
      const current = yarnByCount.get(key) || { count, issuedKg: 0 };
      current.issuedKg += Number(line.grossWeightKg ?? line.grossWeight ?? 0) || 0;
      yarnByCount.set(key, current);
    });

    const requiredByCount = new Map();
    parseRequirements(selectedDispatch.weftRequirements).forEach(requirement => {
      const count = String(requirement.count || '').trim();
      if (!count) return;
      const key = normalize(count);
      const current = requiredByCount.get(key) || { requiredKg: 0, countNumber: null, hasRequirement: false };
      const requiredKg = Number(requirement.requiredWeft);
      if (Number.isFinite(requiredKg)) {
        current.requiredKg += requiredKg;
        current.hasRequirement = true;
      }
      const countNumber = Number(requirement.countNumber);
      if (Number.isFinite(countNumber) && countNumber > 0) current.countNumber = countNumber;
      requiredByCount.set(key, current);
      if (!yarnByCount.has(key)) yarnByCount.set(key, { count, issuedKg: 0 });
    });

    return [...yarnByCount.entries()]
      .map(([key, row]) => {
        const requirement = requiredByCount.get(key);
        const transferredKg = dispatches.reduce((sum, dispatch) => sum + (dispatch.lines || [])
          .filter(line => String(line.sourceType || '').toUpperCase() === 'WEAVING_REMAINDER'
            && String(line.sourceId) === String(selectedDispatch.weftDispatchId)
            && normalize(line.countName) === key)
          .reduce((lineTotal, line) => lineTotal + (Number(line.grossWeightKg || 0) || 0), 0), 0);
        return {
          ...row,
          countNumber: requirement?.countNumber ?? null,
          requiredKg: requirement?.hasRequirement ? requirement.requiredKg : null,
          remainingKg: requirement?.hasRequirement
            ? Math.max(0, requirement.requiredKg - row.issuedKg - transferredKg)
            : null,
        };
      })
      .sort((first, second) => first.count.localeCompare(second.count));
  }, [dispatches, selectedDispatch]);

  const remainderSets = sets;
  const remainderDispatches = dispatches.filter(dispatch => {
    const key = String(dispatch.sizingSet?.sizingSetId || dispatch.setNo || '');
    return key === remainderForm.setKey;
  });
  const selectedRemainderDispatch = remainderDispatches.find(dispatch =>
    String(dispatch.weftDispatchId) === remainderForm.dispatchId
  );
  const remainderCountOptions = [...new Set((selectedRemainderDispatch?.lines || [])
    .map(line => String(line.countName || '').trim())
    .filter(count => count && normalize(count) !== 'unknown' && count !== '-'))]
    .sort((first, second) => first.localeCompare(second));

  const openAddRemainder = () => {
    setRemainderForm({
      setKey: '',
      dispatchId: '',
      countName: '',
      returnDate: todayISO(),
      weightKg: '',
      remark: '',
    });
    setRemainderOpen(true);
  };

  const saveRemainder = async event => {
    event.preventDefault();
    if (!selectedRemainderDispatch) {
      addToast('Select the source Set No. and gatepass first', 'error');
      return;
    }
    const weightKg = Number(remainderForm.weightKg);
    if (!remainderForm.countName || !Number.isFinite(weightKg) || weightKg <= 0) {
      addToast('Select a yarn count and enter remaining weight greater than zero', 'error');
      return;
    }
    const count = yarnCounts.find(item => normalize(item.countName) === normalize(remainderForm.countName));
    if (!count) {
      addToast(`Yarn count "${remainderForm.countName}" is not available in master data`, 'error');
      return;
    }
    setSavingRemainder(true);
    try {
      const gatepass = selectedRemainderDispatch.internalGatepassNo
        || selectedRemainderDispatch.challanNo
        || `Dispatch ${selectedRemainderDispatch.weftDispatchId}`;
      await api.yarnInward.create({
        inwardDate: remainderForm.returnDate,
        countId: count.countId,
        type: 'WEAVING_REMAINDER',
        originalBags: weightKg,
        bags: weightKg,
        weightKg,
        weightPerBag: 1,
        sourceSetNo: selectedRemainderDispatch.setNo || selectedRemainderDispatch.sizingSet?.setNo || '',
        sourceGatepassNo: gatepass,
        remark: remainderForm.remark.trim() || `Yarn remainder recorded from weaving gatepass ${gatepass}`,
      });
      const stockRows = await api.yarnInward.getAll();
      setRemainderStock(Array.isArray(stockRows)
        ? stockRows.filter(row => String(row.type || '').toUpperCase() === 'WEAVING_REMAINDER')
        : []);
      setRemainderOpen(false);
      addToast('Weaving yarn remainder added to available yarn stock', 'success');
    } catch (error) {
      addToast(error.message || 'Could not add weaving yarn remainder', 'error');
    } finally {
      setSavingRemainder(false);
    }
  };

  const handleSetChange = event => {
    setSelectedSetKey(event.target.value);
    setSelectedDispatchId('');
  };

  return (
    <div className="content-area">
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">
            <PackageCheck size={20} color="var(--primary-blue)" />
            <div>
              <h3 style={{ margin: 0 }}>Yarn from Weaving</h3>
              <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>
                View yarn issued and remaining by count, set, and internal gatepass.
              </span>
            </div>
            <button type="button" className="btn btn-primary" onClick={openAddRemainder}>
              <Plus size={16} /> Add Yarn Remainder
            </button>
          </div>
        </div>
        <div className="form-grid-4" style={{ padding: 16 }}>
          <div className="form-group">
            <label>Set No.</label>
            <select className="form-control" value={selectedSetKey} onChange={handleSetChange} disabled={loading}>
              <option value="">Select set number</option>
              {sets.map(set => <option key={set.key} value={set.key}>{set.setNo}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Internal Gatepass No.</label>
            <select
              className="form-control"
              value={selectedDispatchId}
              onChange={event => setSelectedDispatchId(event.target.value)}
              disabled={!selectedSetKey}
            >
              <option value="">Select gatepass number</option>
              {dispatchesForSet.map(dispatch => (
                <option key={dispatch.weftDispatchId} value={String(dispatch.weftDispatchId)}>
                  {dispatch.internalGatepassNo || dispatch.challanNo || `Dispatch ${dispatch.weftDispatchId}`}
                  {dispatch.dispatchDate ? ` - ${dispatch.dispatchDate}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading && <div className="section-card" style={{ marginTop: 16, padding: 20 }}>Loading weaving yarn records...</div>}
      {loadError && <div className="section-card" style={{ marginTop: 16, padding: 20, color: 'var(--color-danger)' }}>{loadError}</div>}

      {!loading && !loadError && (
        <>
          <div className="section-card" style={{ marginTop: 16 }}>
            <div className="section-card-header">
              <h4 style={{ margin: 0 }}>Yarn by Count</h4>
              <span>
                {selectedDispatch
                  ? `${selectedDispatch.setNo || selectedDispatch.sizingSet?.setNo || ''} · ${selectedDispatch.internalGatepassNo || selectedDispatch.challanNo || ''}`
                  : 'Select a set number and gatepass to view yarn'}
              </span>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr><th>Yarn Count</th><th>Count No.</th><th>Issued (Kg)</th><th>Required (Kg)</th><th>Remaining (Kg)</th></tr>
                </thead>
                <tbody>
                  {countRows.length ? countRows.map(row => (
                    <tr key={normalize(row.count)}>
                      <td>{row.count}</td>
                      <td>{row.countNumber ?? '—'}</td>
                      <td>{formatQty(row.issuedKg)}</td>
                      <td>{row.requiredKg == null ? '—' : formatQty(row.requiredKg)}</td>
                      <td>{row.remainingKg == null ? '—' : formatQty(row.remainingKg)}</td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: 24 }}>
                        {selectedDispatch ? 'No yarn rows found for this gatepass.' : 'Select a set number and gatepass to view yarn.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="section-card" style={{ marginTop: 16 }}>
            <div className="section-card-header">
              <h4 style={{ margin: 0 }}>Yarn Remainders Added from Weaving</h4>
              <span>{remainderStock.length} records · available through yarn issue selectors</span>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead><tr><th>Date</th><th>Set No.</th><th>Source Gatepass</th><th>Yarn Count</th><th>Remaining (Kg)</th><th>Available (Kg)</th><th>Remark</th></tr></thead>
                <tbody>{remainderStock.length ? remainderStock.map(row => (
                  <tr key={row.yarnInwardId}>
                    <td>{formatDateDDMMYYYY(row.inwardDate, '—')}</td><td>{row.sourceSetNo || '—'}</td><td>{row.sourceGatepassNo || '—'}</td>
                    <td>{row.count?.countName || '—'}</td><td>{formatQty(row.originalWeightKg ?? row.weightKg)}</td>
                    <td>{formatQty(row.weightKg)}</td><td>{row.remark || '—'}</td>
                  </tr>
                )) : <tr><td colSpan="7" style={{ textAlign: 'center', padding: 24 }}>No weaving remainder has been added.</td></tr>}</tbody>
              </table>
            </div>
          </div>
        </>
      )}
      <Modal isOpen={remainderOpen} onClose={() => setRemainderOpen(false)} title="Add Yarn Remainder from Weaving" size="md">
        <form onSubmit={saveRemainder}>
          <div className="form-grid">
            <div className="form-group">
              <label>Set No. *</label>
              <select className="form-control" value={remainderForm.setKey} onChange={event => setRemainderForm(form => ({ ...form, setKey: event.target.value, dispatchId: '', countName: '' }))} required>
                <option value="">Select set</option>
                {remainderSets.map(set => <option key={set.key} value={set.key}>{set.setNo}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Gatepass No. *</label>
              <select className="form-control" value={remainderForm.dispatchId} onChange={event => setRemainderForm(form => ({ ...form, dispatchId: event.target.value, countName: '' }))} disabled={!remainderForm.setKey} required>
                <option value="">Select gatepass</option>
                {remainderDispatches.map(dispatch => <option key={dispatch.weftDispatchId} value={String(dispatch.weftDispatchId)}>{dispatch.internalGatepassNo || dispatch.challanNo}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Yarn Count *</label>
              <select className="form-control" value={remainderForm.countName} onChange={event => setRemainderForm(form => ({ ...form, countName: event.target.value }))} disabled={!selectedRemainderDispatch} required>
                <option value="">Select count from gatepass</option>
                {remainderCountOptions.map(count => <option key={count} value={count}>{count}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Return Date *</label>
              <input className="form-control" type="date" value={remainderForm.returnDate} onChange={event => setRemainderForm(form => ({ ...form, returnDate: event.target.value }))} required />
            </div>
            <div className="form-group">
              <label>Remaining Yarn (Kg) *</label>
              <input className="form-control" type="number" min="0.001" step="0.001" value={remainderForm.weightKg} onChange={event => setRemainderForm(form => ({ ...form, weightKg: event.target.value }))} required />
            </div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label>Remark</label>
              <textarea className="form-control" value={remainderForm.remark} onChange={event => setRemainderForm(form => ({ ...form, remark: event.target.value }))} rows="2" />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setRemainderOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingRemainder}><Save size={16} />{savingRemainder ? 'Saving...' : 'Add Remainder'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default YarnFromWeavingView;
