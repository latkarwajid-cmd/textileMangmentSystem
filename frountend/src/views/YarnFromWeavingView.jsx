import React, { useEffect, useMemo, useState } from 'react';
import { PackageCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedSetKey, setSelectedSetKey] = useState('');
  const [selectedDispatchId, setSelectedDispatchId] = useState('');

  useEffect(() => {
    let active = true;
    api.weftDispatches.getAll()
      .then(rows => {
        if (active) setDispatches(Array.isArray(rows) ? rows : []);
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
      const current = requiredByCount.get(key) || { requiredKg: 0, hasRequirement: false };
      const requiredKg = Number(requirement.requiredWeft);
      if (Number.isFinite(requiredKg)) {
        current.requiredKg += requiredKg;
        current.hasRequirement = true;
      }
      requiredByCount.set(key, current);
      if (!yarnByCount.has(key)) yarnByCount.set(key, { count, issuedKg: 0 });
    });

    yarnByCount.forEach((row, key) => {
      if (requiredByCount.get(key)?.hasRequirement) return;
      const countNumber = Number(yarnCounts.find(item =>
        normalize(item.countName) === key
      )?.countNumber);
      const reedSpace = Number(selectedDispatch.reedSpace);
      const pick = Number(selectedDispatch.pick);
      const beamMeters = Number(selectedDispatch.beamAllocatedMeters);
      const crimp = Number(selectedDispatch.crimp || 0);
      if (![countNumber, reedSpace, pick, beamMeters, crimp].every(Number.isFinite)
        || countNumber <= 0 || reedSpace <= 0 || pick <= 0 || beamMeters <= 0 || crimp < 0 || crimp > 100) {
        return;
      }
      const requiredKg = (reedSpace * pick) / (1693.33 * countNumber)
        * 1.05 * beamMeters * (1 - crimp / 100);
      if (Number.isFinite(requiredKg)) {
        requiredByCount.set(key, { requiredKg, hasRequirement: true });
      }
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
          requiredKg: requirement?.hasRequirement ? requirement.requiredKg : null,
          remainingKg: requirement?.hasRequirement
            ? Math.max(0, requirement.requiredKg - row.issuedKg - transferredKg)
            : null,
        };
      })
      .sort((first, second) => first.count.localeCompare(second.count));
  }, [dispatches, selectedDispatch, yarnCounts]);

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
                  <tr><th>Yarn Count</th><th>Issued (Kg)</th><th>Required (Kg)</th><th>Remaining (Kg)</th></tr>
                </thead>
                <tbody>
                  {countRows.length ? countRows.map(row => (
                    <tr key={normalize(row.count)}>
                      <td>{row.count}</td>
                      <td>{formatQty(row.issuedKg)}</td>
                      <td>{row.requiredKg == null ? '—' : formatQty(row.requiredKg)}</td>
                      <td>{row.remainingKg == null ? '—' : formatQty(row.remainingKg)}</td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="4" style={{ textAlign: 'center', padding: 24 }}>
                        {selectedDispatch ? 'No yarn rows found for this gatepass.' : 'Select a set number and gatepass to view yarn.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </>
      )}
    </div>
  );
};

export default YarnFromWeavingView;
