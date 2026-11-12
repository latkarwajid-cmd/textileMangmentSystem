import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ClipboardCheck, Eye, Plus, RotateCcw, Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { Modal } from '../components/Modal';

const STORAGE_KEY = 'textile_reconciliation_reports';
const EMPTY_SELECTION = [];
const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const nextReconciliationNumber = reports => {
  const highest = reports.reduce((max, report) => {
    const match = String(report.reportNo || '').trim().match(/^(?:REC(?:ONCILIATION)?[-\s]*)?(\d+)$/i);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  let next = highest + 1;
  let reportNo = `REC-${String(next).padStart(3, '0')}`;
  while (reports.some(report => normalize(report.reportNo) === normalize(reportNo))) {
    next += 1;
    reportNo = `REC-${String(next).padStart(3, '0')}`;
  }
  return reportNo;
};
const formatDate = value => {
  if (Array.isArray(value)) {
    return `${value[0]}-${String(value[1]).padStart(2, '0')}-${String(value[2]).padStart(2, '0')}`;
  }
  return String(value || '').slice(0, 10) || '-';
};
const formatQty = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  ? Number(value).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
  : '-';
const getRecordScope = record => ({
  sizingSetId: String(record?.sizingSet?.sizingSetId || record?.sizingSetId || ''),
  quality: normalize(record?.quality || record?.sizingSet?.quality),
});
const matchesQuality = (record, quality) => getRecordScope(record).quality === quality;
const readReports = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch (error) {
    console.error('Could not read reconciliation reports:', error);
    return [];
  }
};
const readArray = value => {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
const findCalculatedCount = (details, countId, countName) => readArray(details)
  .find(item =>
    (countId != null && String(item.countId) === String(countId))
    || normalize(item.countName) === normalize(countName)
  )?.sizingCount;
const beamWeaverName = value => {
  const text = String(value || '').trim();
  const first = text.match(/^weaver\s*\(\s*(.+?)\s*\)$/i);
  const last = text.match(/^(.+?)\s*\(\s*weaver\s*\)$/i);
  const prefix = text.match(/^weaver\s*[:–-]\s*(.+)$/i);
  return (first?.[1] || last?.[1] || prefix?.[1] || text).trim();
};

const getFabricWeaverName = (record, beams, dispatches) => {
  const linkedBeam = beams.find(beam => String(beam.beamId) === String(record.beamInwardId));
  const linkedDispatch = dispatches.find(dispatch =>
    String(dispatch.weftDispatchId) === String(record.weftDispatchId)
  );
  return record.weaverName || record.weavingUnit || linkedBeam?.storedAt && beamWeaverName(linkedBeam.storedAt)
    || linkedDispatch?.weavingUnit || '';
};

const getConsumedYarnRows = (fabricRecord, dispatch, yarnCounts) => {
  if (!dispatch) {
    return [{
      key: `${fabricRecord.fabricInwardId}-unknown`,
      fabricId: String(fabricRecord.fabricInwardId),
      quality: fabricRecord.quality || '-',
      taga: fabricRecord.taga,
      meter: fabricRecord.meter,
      yarnName: 'Unknown',
      count: null,
      consumed: null,
    }];
  }

  const savedRequirements = readArray(dispatch.weftRequirements)
    .filter(requirement => String(requirement.count || '').trim());
  const requirements = savedRequirements.length
    ? savedRequirements
    : [...new Map((dispatch.lines || [])
      .map(line => String(line.countName || '').trim())
      .filter(Boolean)
      .map(count => [normalize(count), { count }]))
      .values()];
  const meter = Number(fabricRecord.meter);
  const beamMeters = Number(dispatch.beamAllocatedMeters);
  const rows = requirements.map((requirement, index) => {
    const count = yarnCounts.find(item =>
      normalize(item.countName) === normalize(requirement.count)
    );
    let consumed = null;
    if (Number.isFinite(meter) && meter >= 0 && beamMeters > 0 && Number(requirement.requiredWeft) >= 0) {
      consumed = Number(requirement.requiredWeft) * meter / beamMeters;
    }
    return {
      key: `${fabricRecord.fabricInwardId}-${index}`,
      fabricId: String(fabricRecord.fabricInwardId),
      quality: fabricRecord.quality || '-',
      taga: fabricRecord.taga,
      meter: fabricRecord.meter,
      yarnName: requirement.count || 'Unknown',
      count: count?.countNumber ?? null,
      consumed,
    };
  });
  return rows.length ? rows : [{
    key: `${fabricRecord.fabricInwardId}-unknown`,
    fabricId: String(fabricRecord.fabricInwardId),
    quality: fabricRecord.quality || '-',
    taga: fabricRecord.taga,
    meter: fabricRecord.meter,
    yarnName: 'Unknown',
    count: null,
    consumed: null,
  }];
};

const emptyDraft = () => ({
  reportNo: '',
  weaverName: '',
  selectedBeamIds: [],
  selectedYarnRows: [],
  selectedFabricIds: [],
  calculatedCountOverrides: {},
});

export const ReconciliationReportView = () => {
  const { currentTab, parties, yarnCounts = [], addToast } = useApp();
  const [reports, setReports] = useState(readReports);
  const [draft, setDraft] = useState(emptyDraft);
  const [viewingReport, setViewingReport] = useState(null);
  const [beams, setBeams] = useState([]);
  const [dispatches, setDispatches] = useState([]);
  const [fabricRecords, setFabricRecords] = useState([]);
  const [weavingReturns, setWeavingReturns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);
  const [selectionModal, setSelectionModal] = useState('');
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [savingReturn, setSavingReturn] = useState(false);
  const [returnForm, setReturnForm] = useState(() => ({
    weaverName: '',
    beamInwardId: '',
    returnDate: new Date().toISOString().slice(0, 10),
    yarnCount: '',
    weightKg: '',
    remark: '',
  }));

  useEffect(() => {
    if (currentTab !== 'reconciliation-report') return undefined;
    let active = true;
    setLoading(true);
    setLoadError('');
    Promise.all([
      api.beamInward.getAll(),
      api.weftDispatches.getAll(),
      api.fabricInwardFromWeavers.getAll(),
      api.yarnWeavingReturns.getAll(),
    ]).then(([beamRows, dispatchRows, fabricRows, returnRows]) => {
      if (!active) return;
      setBeams(Array.isArray(beamRows) ? beamRows.filter(row => !row.archived && String(row.status || '').toUpperCase() !== 'DELETED') : []);
      setDispatches(Array.isArray(dispatchRows) ? dispatchRows : []);
      setFabricRecords(Array.isArray(fabricRows) ? fabricRows.filter(row => !row.archived) : []);
      setWeavingReturns(Array.isArray(returnRows) ? returnRows : []);
    }).catch(error => {
      if (!active) return;
      setLoadError(error.message || 'Could not load reconciliation source records');
      addToast(error.message || 'Could not load reconciliation source records', 'error');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [addToast, currentTab]);

  const weavers = useMemo(() => parties
    .filter(party => party.status !== false && normalize(party.partyType) === 'weaver')
    .sort((a, b) => String(a.partyName || '').localeCompare(String(b.partyName || ''))), [parties]);
  const selectedWeaver = weavers.find(party => normalize(party.partyName) === normalize(draft.weaverName));
  const returnBeams = useMemo(() => beams.filter(beam =>
    normalize(beamWeaverName(beam.storedAt)) === normalize(returnForm.weaverName)
  ), [beams, returnForm.weaverName]);
  const selectedBeamIds = draft.selectedBeamIds || EMPTY_SELECTION;
  const selectedYarnRows = draft.selectedYarnRows || EMPTY_SELECTION;
  const selectedFabricIds = draft.selectedFabricIds || EMPTY_SELECTION;
  const selectedYarnKeys = useMemo(() => new Set(selectedYarnRows), [selectedYarnRows]);
  const selectedFabricKeySet = useMemo(() => new Set(selectedFabricIds.map(String)), [selectedFabricIds]);

  const weaverDispatches = useMemo(() => dispatches.filter(dispatch =>
    normalize(dispatch.weavingUnit) === normalize(draft.weaverName)
  ), [dispatches, draft.weaverName]);

  const weaverBeams = useMemo(() => beams.filter(beam => {
    const assignedWeaver = beamWeaverName(beam.storedAt);
    if (assignedWeaver) return normalize(assignedWeaver) === normalize(draft.weaverName);
    return weaverDispatches.some(dispatch =>
      String(dispatch.sizingSet?.sizingSetId || '') === String(beam.sizingSet?.sizingSetId || '')
      && normalize(dispatch.quality || dispatch.sizingSet?.quality) === normalize(beam.quality || beam.sizingSet?.quality)
    );
  }), [beams, draft.weaverName, weaverDispatches]);

  const beamsUsedByOtherReports = useMemo(() => new Set(reports
    .filter(report => report.reportNo !== viewingReport?.reportNo)
    .flatMap(report => report.selectedBeamIds || [])
    .map(String)), [reports, viewingReport]);

  const beamRows = useMemo(() => weaverBeams.map(beam => {
    const matchingDispatches = weaverDispatches.filter(dispatch =>
      String(dispatch.sizingSet?.sizingSetId || '') === String(beam.sizingSet?.sizingSetId || '')
      && normalize(dispatch.quality || dispatch.sizingSet?.quality) === normalize(beam.quality || beam.sizingSet?.quality)
    );
    return { beam, dispatches: matchingDispatches };
  }), [weaverBeams, weaverDispatches]);
  const availableBeamRows = useMemo(() => beamRows.filter(({ beam }) =>
    !beamsUsedByOtherReports.has(String(beam.beamId))
      || selectedBeamIds.includes(String(beam.beamId))
  ), [beamRows, beamsUsedByOtherReports, selectedBeamIds]);
  const selectedBeamRows = useMemo(() => beamRows.filter(({ beam }) =>
    selectedBeamIds.includes(String(beam.beamId))
  ), [beamRows, selectedBeamIds]);
  const selectedBeamScopes = useMemo(() => {
    const scopes = new Map();
    selectedBeamRows.forEach(({ beam }) => {
      const scope = getRecordScope(beam);
      scopes.set(`${scope.sizingSetId}:${scope.quality}`, scope);
    });
    return [...scopes.values()];
  }, [selectedBeamRows]);
  const selectedBeamQuality = selectedBeamScopes[0]?.quality ?? null;
  const selectedScopeDispatches = useMemo(() => weaverDispatches.filter(dispatch =>
    selectedBeamQuality !== null && matchesQuality(dispatch, selectedBeamQuality)
  ), [weaverDispatches, selectedBeamQuality]);

  const yarnRows = useMemo(() => selectedScopeDispatches.flatMap(dispatch =>
    (dispatch.lines || []).map((line, index) => {
      const count = yarnCounts.find(item => normalize(item.countName) === normalize(line.countName));
      const set = dispatch.sizingSet;
      const beamCounts = weaverBeams
        .filter(beam => String(beam.sizingSet?.sizingSetId || '') === String(set?.sizingSetId || '')
          && normalize(beam.quality || beam.sizingSet?.quality) === normalize(dispatch.quality || set?.quality))
        .map(beam => findCalculatedCount(beam.countMixDetails, count?.countId, line.countName))
        .filter(value => value != null && value !== '');
      const setCount = findCalculatedCount(set?.multipleTypeDetails, count?.countId, line.countName);
      const calculatedValues = [...new Set(beamCounts.length ? beamCounts : setCount != null && setCount !== ''
        ? [setCount]
        : set?.sizingCount != null && set.sizingCount !== '' ? [set.sizingCount] : [])];
      const key = `${dispatch.weftDispatchId}:${line.weftDispatchLineId || index}`;
      const calculatedCount = calculatedValues.length ? calculatedValues.map(value => Number(value).toFixed(2)).join(', ') : '';
      return {
        key,
        dispatch,
        line,
        yarnName: line.countName || 'Unknown',
        setNo: dispatch.setNo || set?.setNo || '-',
        quality: dispatch.quality || set?.quality || '-',
        countNumber: count?.countNumber ?? null,
        calculatedCount: draft.calculatedCountOverrides?.[key] ?? calculatedCount,
      };
    })
  ), [weaverBeams, selectedScopeDispatches, yarnCounts, draft.calculatedCountOverrides]);
  const selectedYarnRowList = useMemo(() => yarnRows.filter(row =>
    selectedYarnKeys.has(row.key)
  ), [yarnRows, selectedYarnKeys]);

  const weaverFabricRecords = useMemo(() => fabricRecords.filter(record =>
    normalize(getFabricWeaverName(record, beams, dispatches)) === normalize(draft.weaverName)
  ), [fabricRecords, beams, dispatches, draft.weaverName]);
  const selectedYarnDispatchIds = useMemo(() => new Set(selectedYarnRowList.map(row =>
    String(row.dispatch.weftDispatchId)
  )), [selectedYarnRowList]);
  const selectedYarnDispatches = useMemo(() => selectedScopeDispatches.filter(dispatch =>
    selectedYarnDispatchIds.has(String(dispatch.weftDispatchId))
  ), [selectedScopeDispatches, selectedYarnDispatchIds]);
  const selectedYarnScopes = useMemo(() => {
    const scopes = new Map();
    selectedYarnDispatches.forEach(dispatch => {
      const scope = getRecordScope(dispatch);
      scopes.set(`${scope.sizingSetId}:${scope.quality}`, scope);
    });
    return [...scopes.values()];
  }, [selectedYarnDispatches]);
  const eligibleFabricRecords = useMemo(() => weaverFabricRecords.filter(record => {
    const linkedBeam = beams.find(beam => String(beam.beamId) === String(record.beamInwardId));
    const scope = getRecordScope({
      ...record,
      sizingSet: record.sizingSet || linkedBeam?.sizingSet,
      quality: record.quality || linkedBeam?.quality || record.sizingSet?.quality,
    });
    return selectedBeamQuality !== null
      && scope.quality === selectedBeamQuality
      && selectedYarnScopes.some(selectedScope => scope.quality === selectedScope.quality);
  }), [weaverFabricRecords, beams, selectedBeamQuality, selectedYarnScopes]);
  const selectedFabricRows = useMemo(() => eligibleFabricRecords.filter(record =>
    selectedFabricKeySet.has(String(record.fabricInwardId))
  ), [eligibleFabricRecords, selectedFabricKeySet]);

  const consumptionRows = useMemo(() => eligibleFabricRecords.flatMap(record => {
    const linkedBeam = beams.find(beam => String(beam.beamId) === String(record.beamInwardId));
    const setId = record.sizingSet?.sizingSetId || linkedBeam?.sizingSet?.sizingSetId;
    const exactDispatch = selectedYarnDispatches.find(item => String(item.weftDispatchId) === String(record.weftDispatchId));
    const matchingDispatches = selectedYarnDispatches.filter(item =>
      String(item.sizingSet?.sizingSetId || '') === String(setId || '')
      && normalize(item.quality || item.sizingSet?.quality) === normalize(record.quality || linkedBeam?.quality || record.sizingSet?.quality)
      && (!linkedBeam?.beamNo || !item.beamSerialNo || normalize(item.beamSerialNo) === normalize(linkedBeam.beamNo))
    );
    const dispatch = exactDispatch || (matchingDispatches.length === 1 ? matchingDispatches[0] : null);
    return getConsumedYarnRows(record, dispatch, yarnCounts);
  }), [eligibleFabricRecords, beams, selectedYarnDispatches, yarnCounts]);

  const selectedConsumptionRows = useMemo(() => consumptionRows.filter(row =>
    selectedFabricKeySet.has(row.fabricId)
  ), [consumptionRows, selectedFabricKeySet]);
  const summaryRows = useMemo(() => {
    const selectedYarn = yarnRows.filter(row => selectedYarnKeys.has(row.key));
    const yarnMap = new Map();
    selectedYarn.forEach(row => {
      const key = `${normalize(row.yarnName)}:${row.countNumber ?? ''}`;
      const current = yarnMap.get(key) || {
        yarnName: row.yarnName,
        countNumber: row.countNumber,
        inwardQty: 0,
        returnedQty: 0,
      };
      current.inwardQty += Number(row.line.grossWeightKg || 0);
      yarnMap.set(key, current);
    });
    const selectedFabricConsumption = consumptionRows.filter(row =>
      selectedFabricKeySet.has(row.fabricId)
    );
    selectedFabricConsumption.forEach(row => {
      const key = `${normalize(row.yarnName)}:${row.count ?? ''}`;
      const current = yarnMap.get(key) || {
        yarnName: row.yarnName,
        countNumber: row.count,
        inwardQty: 0,
        returnedQty: 0,
      };
      if (row.consumed == null || !Number.isFinite(Number(row.consumed))) {
        current.consumptionUnknown = true;
      } else if (!current.consumptionUnknown) {
        current.consumedQty = (current.consumedQty || 0) + Number(row.consumed);
      }
      yarnMap.set(key, current);
    });
    const selectedBeamIdSet = new Set(selectedBeamIds.map(String));
    weavingReturns.forEach(record => {
      if (!selectedBeamIdSet.has(String(record.beamInwardId))) return;
      const countNumber = yarnCounts.find(item =>
        normalize(item.countName) === normalize(record.yarnCount)
      )?.countNumber ?? null;
      const key = `${normalize(record.yarnCount)}:${countNumber ?? ''}`;
      const current = yarnMap.get(key) || {
        yarnName: record.yarnCount,
        countNumber,
        inwardQty: 0,
        returnedQty: 0,
      };
      current.returnedQty += Number(record.weightKg || 0);
      yarnMap.set(key, current);
    });
    return [...yarnMap.values()]
      .map(row => ({ ...row, consumedQty: row.consumptionUnknown ? null : row.consumedQty }))
      .sort((a, b) => a.yarnName.localeCompare(b.yarnName));
  }, [yarnRows, selectedYarnKeys, consumptionRows, selectedFabricKeySet, selectedBeamIds, weavingReturns, yarnCounts]);

  const getFabricScope = record => {
    const linkedBeam = beams.find(beam => String(beam.beamId) === String(record.beamInwardId));
    return getRecordScope({
      ...record,
      sizingSet: record.sizingSet || linkedBeam?.sizingSet,
      quality: record.quality || linkedBeam?.quality || record.sizingSet?.quality,
    });
  };
  const selectedDispatchesForYarnKeys = keys => selectedScopeDispatches.filter(dispatch =>
    (dispatch.lines || []).some((line, index) =>
      keys.includes(`${dispatch.weftDispatchId}:${line.weftDispatchLineId || index}`)
    )
  );
  const fabricIdsForSelectedDispatches = selectedDispatches => {
    const scopes = selectedDispatches.map(getRecordScope);
    return weaverFabricRecords
      .filter(record => {
        const scope = getFabricScope(record);
        return selectedBeamQuality !== null
          && scope.quality === selectedBeamQuality
          && scopes.some(yarnScope => scope.quality === yarnScope.quality);
      })
      .map(record => String(record.fabricInwardId));
  };

  const toggleSelection = (key, selected, field) => {
    setDraft(previous => {
      const current = previous[field] || [];
      const next = selected ? [...new Set([...current, key])] : current.filter(value => value !== key);
      if (field === 'selectedYarnRows') {
        const nextDispatches = selectedDispatchesForYarnKeys(next);
        const allowedFabricIds = new Set(fabricIdsForSelectedDispatches(nextDispatches));
        return {
          ...previous,
          selectedYarnRows: next,
          selectedFabricIds: (previous.selectedFabricIds || []).filter(id => allowedFabricIds.has(String(id))),
        };
      }
      return { ...previous, [field]: next };
    });
  };

  const updateDraftOverride = (field, key, value) => {
    setDraft(previous => ({
      ...previous,
      [field]: { ...(previous[field] || {}), [key]: value },
    }));
  };

  const toggleBeamSelection = (beamId, selected) => {
    if (selected && selectedBeamQuality !== null) {
      const beam = beamRows.find(({ beam: row }) => String(row.beamId) === String(beamId))?.beam;
      if (beam && getRecordScope(beam).quality !== selectedBeamQuality) {
        addToast('Select beams with the same quality', 'error');
        return;
      }
    }
    setDraft(previous => {
      const current = previous.selectedBeamIds || [];
      const nextBeamIds = selected
        ? [...new Set([...current, beamId])]
        : current.filter(value => value !== beamId);
      const scopes = beamRows
        .filter(({ beam }) => nextBeamIds.includes(String(beam.beamId)))
        .map(({ beam }) => getRecordScope(beam));
      const allowedDispatches = weaverDispatches.filter(dispatch =>
        scopes.some(scope => matchesQuality(dispatch, scope.quality))
      );
      const allowedYarnKeys = new Set(allowedDispatches.flatMap(dispatch =>
        (dispatch.lines || []).map((line, index) =>
          `${dispatch.weftDispatchId}:${line.weftDispatchLineId || index}`
        )
      ));
      const nextYarnRows = (previous.selectedYarnRows || []).filter(yarnKey => allowedYarnKeys.has(yarnKey));
      const nextDispatches = selectedDispatchesForYarnKeys(nextYarnRows);
      const allowedFabricIds = new Set(fabricIdsForSelectedDispatches(nextDispatches));
      return {
        ...previous,
        selectedBeamIds: nextBeamIds,
        selectedYarnRows: nextYarnRows,
        selectedFabricIds: (previous.selectedFabricIds || []).filter(id => allowedFabricIds.has(String(id))),
      };
    });
  };

  const openNew = () => {
    setDraft({ ...emptyDraft(), reportNo: nextReconciliationNumber(reports) });
    setViewingReport(null);
    setSelectionModal('');
    setCreating(true);
  };

  const openReport = report => {
    setDraft({ ...emptyDraft(), ...report });
    setViewingReport(report);
    setSelectionModal('');
    setCreating(false);
  };

  const saveReport = event => {
    event.preventDefault();
    if (!draft.reportNo.trim()) return addToast('Enter a reconciliation report number', 'error');
    if (!selectedWeaver) return addToast('Select a weaver', 'error');
    if (!selectedBeamRows.length) return addToast('Select at least one beam row', 'error');
    if (!selectedYarnRowList.length) return addToast('Select at least one yarn issue row from a selected beam set', 'error');
    if (!selectedFabricRows.length) return addToast('Select at least one fabric inward row from the selected set and quality', 'error');
    if (reports.some(report => normalize(report.reportNo) === normalize(draft.reportNo)
      && report.reportNo !== viewingReport?.reportNo)) {
      return addToast('That reconciliation report number already exists', 'error');
    }

    const saved = {
      ...draft,
      selectedBeamIds: selectedBeamRows.map(({ beam }) => String(beam.beamId)),
      selectedYarnRows: selectedYarnRowList.map(row => row.key),
      selectedFabricIds: selectedFabricRows.map(record => String(record.fabricInwardId)),
      reportNo: draft.reportNo.trim(),
      weaverName: selectedWeaver.partyName,
      createdAt: viewingReport?.createdAt || new Date().toISOString(),
      summary: summaryRows,
    };
    const next = viewingReport
      ? reports.map(report => report.reportNo === viewingReport.reportNo ? saved : report)
      : [saved, ...reports];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setReports(next);
      setDraft(saved);
      setViewingReport(saved);
      setCreating(false);
      addToast('Reconciliation report saved', 'success');
    } catch (error) {
      console.error('Could not save reconciliation report:', error);
      addToast('Could not save reconciliation report in this browser', 'error');
    }
  };

  const openWeavingReturn = (weaverName = '') => {
    setReturnForm({
      weaverName,
      beamInwardId: '',
      returnDate: new Date().toISOString().slice(0, 10),
      yarnCount: '',
      weightKg: '',
      remark: '',
    });
    setReturnModalOpen(true);
  };

  const saveWeavingReturn = async event => {
    event.preventDefault();
    const beam = returnBeams.find(row => String(row.beamId) === String(returnForm.beamInwardId));
    if (!beam) {
      addToast('Select an active beam assigned to the selected weaver', 'error');
      return;
    }
    setSavingReturn(true);
    try {
      const savedReturn = await api.yarnWeavingReturns.create({
        beamInwardId: Number(beam.beamId),
        yarnCount: returnForm.yarnCount,
        returnDate: returnForm.returnDate,
        weightKg: Number(returnForm.weightKg),
        remark: returnForm.remark,
      });
      setWeavingReturns(previous => [savedReturn, ...previous]);
      setReturnModalOpen(false);
      addToast('Yarn return from weaving saved', 'success');
    } catch (error) {
      addToast(error.message || 'Could not save yarn return from weaving', 'error');
    } finally {
      setSavingReturn(false);
    }
  };

  return (
    <div className="content-area">
      {!creating && !viewingReport ? (
        <>
          <div className="section-card">
            <div className="section-card-header">
              <div className="section-card-title">
                <ClipboardCheck size={20} color="var(--primary-blue)" />
                <div>
                  <h3 style={{ margin: 0 }}>Reconciliation Report</h3>
                  <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>Review yarn issued, fabric received, and calculated consumption by weaver.</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary" onClick={openWeavingReturn}><RotateCcw size={16} /> Yarn Return from Weaving</button>
                <button type="button" className="btn btn-primary" onClick={openNew}><Plus size={16} /> New Reconciliation Report</button>
              </div>
            </div>
          </div>
          <div className="section-card" style={{ marginTop: 16 }}>
            <div className="section-card-header"><h4 style={{ margin: 0 }}>Report Dashboard</h4><span>{reports.length} saved report{reports.length === 1 ? '' : 's'}</span></div>
            <div className="table-responsive">
              <table className="data-table">
                <thead><tr><th>Report No.</th><th>Weaver</th><th>Created</th><th>Selected Beams</th><th>Yarn Rows</th><th>Fabric Slips</th><th>Action</th></tr></thead>
                <tbody>
                  {reports.length ? reports.map(report => (
                    <tr key={report.reportNo}>
                      <td>{report.reportNo}</td><td>{report.weaverName}</td>
                      <td>{formatDate(report.createdAt)}</td><td>{report.selectedBeamIds?.length || 0}</td>
                      <td>{report.selectedYarnRows?.length || 0}</td><td>{report.selectedFabricIds?.length || 0}</td>
                      <td><button type="button" className="btn-icon" title="Open report" onClick={() => openReport(report)}><Eye size={16} /></button></td>
                    </tr>
                  )) : <tr><td colSpan="7" style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>No reconciliation reports have been created.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
          <div className="section-card" style={{ marginTop: 16 }}>
            <div className="section-card-header">
              <h4 style={{ margin: 0 }}>Yarn Returns from Weaving</h4>
              <span>{weavingReturns.length} saved return{weavingReturns.length === 1 ? '' : 's'}</span>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead><tr><th>Date</th><th>Weaver</th><th>Set No.</th><th>Beam No.</th><th>Yarn Count</th><th>Returned Weight (Kg)</th><th>Remark</th></tr></thead>
                <tbody>{weavingReturns.length ? weavingReturns.map(record => {
                  const beam = beams.find(row => String(row.beamId) === String(record.beamInwardId));
                  return (
                    <tr key={record.yarnWeavingReturnId}>
                      <td>{formatDate(record.returnDate)}</td>
                      <td>{record.weaverName}</td>
                      <td>{beam?.sizingSet?.setNo || '-'}</td>
                      <td>{beam?.beamNo || '-'}</td>
                      <td>{record.yarnCount}</td>
                      <td>{formatQty(record.weightKg)}</td>
                      <td>{record.remark || '-'}</td>
                    </tr>
                  );
                }) : <tr><td colSpan="7" style={{ textAlign: 'center', padding: 24 }}>No yarn returns from weaving have been recorded.</td></tr>}</tbody>
              </table>
            </div>
          </div>
          {reports[0]?.summary?.length > 0 && (
            <div className="section-card" style={{ marginTop: 16 }}>
              <div className="section-card-header">
                <h4 style={{ margin: 0 }}>Latest Summary: {reports[0].reportNo}</h4>
                <span>{reports[0].weaverName}</span>
              </div>
              <div className="table-responsive">
                <table className="data-table">
                  <thead><tr><th>Yarn Name</th><th>Count</th><th>Opening Balance</th><th>Inward Qty (Kg)</th><th>Consumed Qty (Kg)</th><th>Return Weight</th><th>Balance</th></tr></thead>
                  <tbody>{reports[0].summary.map((row, index) => (
                    <tr key={`${row.yarnName}-${row.countNumber}-${index}`}>
                      <td>{row.yarnName}</td><td>{row.countNumber ?? '-'}</td><td>—</td>
                      <td>{formatQty(row.inwardQty)}</td><td>{row.consumedQty == null ? '—' : formatQty(row.consumedQty)}</td>
                      <td>{row.returnedQty ? formatQty(row.returnedQty) : '—'}</td><td>—</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <form onSubmit={saveReport}>
          <div className="section-card">
            <div className="section-card-header">
              <div className="section-card-title">
                <ClipboardCheck size={20} color="var(--primary-blue)" />
                <h3 style={{ margin: 0 }}>{viewingReport ? `Reconciliation Report ${viewingReport.reportNo}` : 'New Reconciliation Report'}</h3>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary" onClick={() => openWeavingReturn(draft.weaverName)}><RotateCcw size={16} /> Yarn Return from Weaving</button>
                <button type="button" className="btn btn-secondary" onClick={() => { setCreating(false); setViewingReport(null); }}><ArrowLeft size={16} /> Back to dashboard</button>
              </div>
            </div>
            <div className="form-grid-4" style={{ padding: 16 }}>
              <div className="form-group">
                <label>Reconciliation Number *</label>
                <input className="form-control" value={draft.reportNo} onChange={event => setDraft(previous => ({ ...previous, reportNo: event.target.value }))} required />
              </div>
              <div className="form-group">
                <label>Weaver Name *</label>
                <select className="form-control" value={selectedWeaver?.partyName || ''} onChange={event => { setSelectionModal(''); setDraft(previous => ({ ...previous, weaverName: event.target.value, selectedBeamIds: [], selectedYarnRows: [], selectedFabricIds: [], calculatedCountOverrides: {} })); }} required>
                  <option value="">Select weaver</option>
                  {weavers.map(party => <option key={party.partyId} value={party.partyName}>{party.partyName}</option>)}
                </select>
              </div>
            </div>
          </div>

          {loading && <div className="section-card" style={{ marginTop: 16, padding: 20 }}>Loading beam, yarn, and fabric records...</div>}
          {loadError && <div className="section-card" style={{ marginTop: 16, padding: 20, color: 'var(--color-danger)' }}>{loadError}</div>}
          {selectedWeaver && !loading && (
            <>
              <div className="section-card" style={{ marginTop: 16 }}>
                <div className="section-card-header">
                  <div><h4 style={{ margin: 0 }}>Beam</h4><span>{selectedBeamRows.length} selected</span></div>
                  <button type="button" className="btn btn-secondary" onClick={() => setSelectionModal('beam')}>Select Beam</button>
                </div>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Challan / Slip No.</th><th>Date</th><th>Set No.</th><th>Cuts</th><th>Beam No.</th><th>Quality</th><th>Sizing Meter</th></tr></thead>
                    <tbody>{selectedBeamRows.length ? selectedBeamRows.map(({ beam }) => (
                      <tr key={beam.beamId}>
                        <td>{beam.challanNo || '-'}</td>
                        <td>{formatDate(beam.challanDate || beam.inwardDate)}</td>
                        <td>{beam.sizingSet?.setNo || '-'}</td><td>{beam.cuts ?? '-'}</td><td>{beam.beamNo || '-'}</td>
                        <td>{beam.quality || beam.sizingSet?.quality || '-'}</td><td>{formatQty(beam.meter)} m</td>
                      </tr>
                    )) : <tr><td colSpan="7" style={{ textAlign: 'center', padding: 24 }}>Select beams for this report.</td></tr>}</tbody>
                  </table>
                </div>
              </div>

              <div className="section-card" style={{ marginTop: 16 }}>
                <div className="section-card-header">
                  <div><h4 style={{ margin: 0 }}>Yarn Issue to Weaving</h4><span>{selectedYarnRowList.length} selected issue rows</span></div>
                  <button type="button" className="btn btn-secondary" disabled={!selectedBeamRows.length} onClick={() => setSelectionModal('yarn')}>Select Yarn</button>
                </div>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Internal Gatepass No.</th><th>Date</th><th>Set No.</th><th>Quality</th><th>Yarn Name</th><th>Count (Decimal)</th><th>Calculated Count</th><th>Bags</th><th>Cones</th><th>Issued Kg</th></tr></thead>
                    <tbody>{selectedYarnRowList.length ? selectedYarnRowList.map(row => (
                      <tr key={row.key}>
                        <td>{row.dispatch.internalGatepassNo || '-'}</td><td>{formatDate(row.dispatch.dispatchDate)}</td><td>{row.setNo}</td><td>{row.quality}</td><td>{row.yarnName}</td>
                        <td>{row.countNumber ?? '-'}</td>
                        <td><input type="text" className="form-control" value={row.calculatedCount} onChange={event => updateDraftOverride('calculatedCountOverrides', row.key, event.target.value)} aria-label={`Calculated count for ${row.yarnName}`} /></td>
                        <td>{formatQty(row.line.issuedBags)}</td><td>{formatQty(row.line.issuedPackages)}</td><td>{formatQty(row.line.grossWeightKg)}</td>
                      </tr>
                    )) : <tr><td colSpan="10" style={{ textAlign: 'center', padding: 24 }}>Select yarn issue rows for this report.</td></tr>}</tbody>
                  </table>
                </div>
              </div>

              <div className="section-card" style={{ marginTop: 16 }}>
                <div className="section-card-header">
                  <div><h4 style={{ margin: 0 }}>Fabric Inward from Weaving</h4><span>{selectedFabricRows.length} selected inward slips</span></div>
                  <button type="button" className="btn btn-secondary" disabled={!selectedYarnRowList.length} onClick={() => setSelectionModal('fabric')}>Select Fabric</button>
                </div>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Challan No.</th><th>Date</th><th>Set No.</th><th>Quality</th><th>Fold</th><th>Total Taga</th><th>Total Meter</th></tr></thead>
                    <tbody>{selectedFabricRows.length ? selectedFabricRows.map(record => (
                      <tr key={record.fabricInwardId}>
                        <td>{record.challanNo || '-'}</td><td>{formatDate(record.inwardDate)}</td><td>{record.setNo || record.sizingSet?.setNo || '-'}</td><td>{record.quality || record.sizingSet?.quality || '-'}</td>
                        <td>{record.fold ?? '-'}</td><td>{record.taga ?? '-'}</td><td>{formatQty(record.meter)} m</td>
                      </tr>
                    )) : <tr><td colSpan="7" style={{ textAlign: 'center', padding: 24 }}>Select fabric inward rows for this report.</td></tr>}</tbody>
                  </table>
                </div>
              </div>

              <div className="section-card" style={{ marginTop: 16 }}>
                <div className="section-card-header"><h4 style={{ margin: 0 }}>Yarn Consumption from Fabric</h4><span>Calculated for selected fabric slips</span></div>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Quality</th><th>Taga</th><th>Meter</th><th>Yarn Name</th><th>Count</th><th>Consumed (Kg)</th></tr></thead>
                    <tbody>{selectedConsumptionRows.length ? selectedConsumptionRows.map(row => (
                      <tr key={row.key}>
                        <td>{row.quality}</td><td>{row.taga ?? '-'}</td><td>{formatQty(row.meter)}</td>
                        <td>{row.yarnName}</td><td>{row.count ?? '-'}</td><td>{row.consumed == null ? '-' : formatQty(row.consumed)}</td>
                      </tr>
                    )) : <tr><td colSpan="6" style={{ textAlign: 'center', padding: 24 }}>Select fabric slips to view yarn consumption.</td></tr>}</tbody>
                  </table>
                </div>
              </div>

              <div className="section-card" style={{ marginTop: 16 }}>
                <div className="section-card-header"><h4 style={{ margin: 0 }}>Yarn Reconciliation Summary</h4><span>Values unavailable in existing records are shown as —</span></div>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Yarn Name</th><th>Count</th><th>Opening Balance</th><th>Inward Qty (Kg)</th><th>Consumed Qty (Kg)</th><th>Return Weight</th><th>Balance</th></tr></thead>
                    <tbody>{summaryRows.length ? summaryRows.map((row, index) => (
                      <tr key={`${row.yarnName}-${row.countNumber}-${index}`}>
                        <td>{row.yarnName}</td><td>{row.countNumber ?? '-'}</td><td>—</td>
                        <td>{formatQty(row.inwardQty)}</td><td>{row.consumedQty == null ? '—' : formatQty(row.consumedQty)}</td>
                        <td>{row.returnedQty ? formatQty(row.returnedQty) : '—'}</td><td>—</td>
                      </tr>
                    )) : <tr><td colSpan="7" style={{ textAlign: 'center', padding: 24 }}>Select yarn and fabric rows to build the summary.</td></tr>}</tbody>
                  </table>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                <button type="submit" className="btn btn-primary"><Save size={16} /> Save Reconciliation Report</button>
              </div>
            </>
          )}
        </form>
      )}
      <Modal
        isOpen={Boolean(selectionModal)}
        onClose={() => setSelectionModal('')}
        title={`${selectionModal === 'beam' ? 'Select Beam' : selectionModal === 'yarn' ? 'Select Yarn Issue' : 'Select Fabric Inward'}${draft.weaverName ? ` — ${draft.weaverName}` : ''}`}
        size="lg"
      >
        <div className="table-responsive">
          {selectionModal === 'beam' ? (
            <table className="data-table">
              <thead><tr><th>Select</th><th>Challan / Slip No.</th><th>Date</th><th>Set No.</th><th>Cuts</th><th>Beam No.</th><th>Quality</th><th>Sizing Meter</th></tr></thead>
              <tbody>{availableBeamRows.length ? availableBeamRows.map(({ beam }) => (
                <tr key={beam.beamId}>
                  <td>
                    <button
                      type="button"
                      className={`btn ${selectedBeamIds.includes(String(beam.beamId)) ? 'btn-secondary' : 'btn-primary'}`}
                      aria-pressed={selectedBeamIds.includes(String(beam.beamId))}
                      disabled={selectedBeamQuality !== null
                        && getRecordScope(beam).quality !== selectedBeamQuality
                        && !selectedBeamIds.includes(String(beam.beamId))}
                      title={selectedBeamQuality !== null
                        && getRecordScope(beam).quality !== selectedBeamQuality
                        ? 'Selected beams must have the same quality'
                        : undefined}
                      onClick={() => toggleBeamSelection(String(beam.beamId), !selectedBeamIds.includes(String(beam.beamId)))}
                    >
                      {selectedBeamIds.includes(String(beam.beamId)) ? 'Remove' : 'Select'}
                    </button>
                  </td>
                  <td>{beam.challanNo || '-'}</td>
                  <td>{formatDate(beam.challanDate || beam.inwardDate)}</td>
                  <td>{beam.sizingSet?.setNo || '-'}</td><td>{beam.cuts ?? '-'}</td><td>{beam.beamNo || '-'}</td>
                  <td>{beam.quality || beam.sizingSet?.quality || '-'}</td><td>{formatQty(beam.meter)} m</td>
                </tr>
              )) : <tr><td colSpan="8" style={{ textAlign: 'center', padding: 24 }}>
                {beamRows.length ? 'All beams for this weaver are already included in saved reconciliation reports.' : 'No beams are assigned to this weaver.'}
              </td></tr>}</tbody>
            </table>
          ) : selectionModal === 'yarn' ? (
            <table className="data-table">
              <thead><tr><th>Select</th><th>Internal Gatepass No.</th><th>Date</th><th>Set No.</th><th>Quality</th><th>Yarn Name</th><th>Count (Decimal)</th><th>Calculated Count</th><th>Bags</th><th>Cones</th><th>Issued Kg</th></tr></thead>
              <tbody>{yarnRows.length ? yarnRows.map(row => (
                <tr key={row.key}>
                  <td><input type="checkbox" checked={selectedYarnKeys.has(row.key)} onChange={event => toggleSelection(row.key, event.target.checked, 'selectedYarnRows')} aria-label={`Select yarn issue row ${row.key}`} /></td>
                  <td>{row.dispatch.internalGatepassNo || '-'}</td><td>{formatDate(row.dispatch.dispatchDate)}</td><td>{row.setNo}</td><td>{row.quality}</td><td>{row.yarnName}</td>
                  <td>{row.countNumber ?? '-'}</td>
                  <td><input type="text" className="form-control" value={row.calculatedCount} onChange={event => updateDraftOverride('calculatedCountOverrides', row.key, event.target.value)} aria-label={`Calculated count for ${row.yarnName}`} /></td>
                  <td>{formatQty(row.line.issuedBags)}</td><td>{formatQty(row.line.issuedPackages)}</td><td>{formatQty(row.line.grossWeightKg)}</td>
                </tr>
              )) : <tr><td colSpan="11" style={{ textAlign: 'center', padding: 24 }}>Select a beam first. No yarn issue rows are available for the selected quality.</td></tr>}</tbody>
            </table>
          ) : selectionModal === 'fabric' ? (
            <table className="data-table">
              <thead><tr><th>Select</th><th>Challan No.</th><th>Date</th><th>Set No.</th><th>Quality</th><th>Fold</th><th>Total Taga</th><th>Total Meter</th></tr></thead>
              <tbody>{eligibleFabricRecords.length ? eligibleFabricRecords.map(record => (
                <tr key={record.fabricInwardId}>
                  <td><input type="checkbox" checked={selectedFabricKeySet.has(String(record.fabricInwardId))} onChange={event => toggleSelection(String(record.fabricInwardId), event.target.checked, 'selectedFabricIds')} aria-label={`Select fabric inward ${record.challanNo}`} /></td>
                  <td>{record.challanNo || '-'}</td><td>{formatDate(record.inwardDate)}</td><td>{record.setNo || record.sizingSet?.setNo || '-'}</td>
                  <td>{record.quality || record.sizingSet?.quality || '-'}</td><td>{record.fold ?? '-'}</td><td>{record.taga ?? '-'}</td><td>{formatQty(record.meter)} m</td>
                </tr>
              )) : <tr><td colSpan="8" style={{ textAlign: 'center', padding: 24 }}>Select a beam and yarn issue first. No fabric inward rows match the selected quality.</td></tr>}</tbody>
            </table>
          ) : null}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" className="btn btn-primary" onClick={() => setSelectionModal('')}>Done</button>
        </div>
      </Modal>
      <Modal
        isOpen={returnModalOpen}
        onClose={() => setReturnModalOpen(false)}
        title="Yarn Return from Weaving"
      >
        <form onSubmit={saveWeavingReturn}>
          <p style={{ color: 'var(--text-muted)', marginTop: 0 }}>
            This is a new return entry linked only to the selected beam, not to an earlier yarn dispatch or report.
          </p>
          <div className="form-grid-2">
            <div className="form-group">
              <label>Weaver *</label>
              <select
                className="form-control"
                value={returnForm.weaverName}
                onChange={event => setReturnForm(previous => ({
                  ...previous,
                  weaverName: event.target.value,
                  beamInwardId: '',
                }))}
                required
              >
                <option value="">Select weaver</option>
                {weavers.map(party => <option key={party.partyId} value={party.partyName}>{party.partyName}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Beam *</label>
              <select
                className="form-control"
                value={returnForm.beamInwardId}
                onChange={event => setReturnForm(previous => ({ ...previous, beamInwardId: event.target.value }))}
                disabled={!returnForm.weaverName}
                required
              >
                <option value="">Select beam</option>
                {returnBeams.map(beam => (
                  <option key={beam.beamId} value={beam.beamId}>
                    {`${beam.beamNo || `Beam ${beam.beamId}`} · ${beam.sizingSet?.setNo || 'No set'} · ${beam.quality || beam.sizingSet?.quality || 'No quality'}`}
                  </option>
                ))}
              </select>
              {returnForm.weaverName && !returnBeams.length && (
                <small style={{ color: 'var(--text-muted)' }}>No active beam is assigned to this weaver.</small>
              )}
            </div>
            <div className="form-group">
              <label>Return Date *</label>
              <input
                type="date"
                className="form-control"
                value={returnForm.returnDate}
                onChange={event => setReturnForm(previous => ({ ...previous, returnDate: event.target.value }))}
                required
              />
            </div>
            <div className="form-group">
              <label>Yarn Count *</label>
              <select
                className="form-control"
                value={returnForm.yarnCount}
                onChange={event => setReturnForm(previous => ({ ...previous, yarnCount: event.target.value }))}
                required
              >
                <option value="">Select yarn count</option>
                {yarnCounts.filter(count => count.active !== false).map(count => (
                  <option key={count.countId} value={count.countName}>
                    {count.countNumber ? `${count.countName} (${count.countNumber})` : count.countName}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Returned Weight (Kg) *</label>
              <input
                type="number"
                min="0.001"
                step="0.001"
                className="form-control"
                value={returnForm.weightKg}
                onChange={event => setReturnForm(previous => ({ ...previous, weightKg: event.target.value }))}
                required
              />
            </div>
            <div className="form-group">
              <label>Remark</label>
              <input
                className="form-control"
                value={returnForm.remark}
                onChange={event => setReturnForm(previous => ({ ...previous, remark: event.target.value }))}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setReturnModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingReturn}>
              <Save size={16} /> {savingReturn ? 'Saving...' : 'Save Yarn Return'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ReconciliationReportView;
