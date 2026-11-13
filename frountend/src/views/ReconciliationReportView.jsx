import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ClipboardCheck, Eye, Plus, RotateCcw, Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { Modal } from '../components/Modal';
import { SelectionButton } from '../components/SelectionButton';

const STORAGE_KEY = 'textile_reconciliation_reports';
const EMPTY_SELECTION = [];
const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const getYarnSourceKey = (dispatchId, lineId) => dispatchId != null && lineId != null
  ? `${dispatchId}:${lineId}`
  : '';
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
const getFabricInput = (record, field, draft) => {
  const key = String(record.fabricInwardId);
  const override = draft.fabricCalculationOverrides?.[key]?.[field];
  if (override !== undefined && override !== null) return override;
  if (field === 'foldPercent') {
    return draft.foldPercentOverrides?.[key] ?? record.fold ?? '';
  }
  return record[field] ?? '';
};
const getFoldPercent = (record, draft) => {
  const value = getFabricInput(record, 'foldPercent', draft);
  const percent = Number(value);
  return value !== '' && value != null && Number.isFinite(percent) && percent >= 0 ? percent : 0;
};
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

const emptyDraft = () => ({
  reportNo: '',
  weaverName: '',
  selectedBeamIds: [],
  selectedYarnRows: [],
  selectedFabricIds: [],
  selectedWeavingReturnIds: [],
  calculatedCountOverrides: {},
  foldPercentOverrides: {},
  fabricCalculationOverrides: {},
  openingSourceReportId: '',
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
      api.yarnReconciliationReports.getAll(),
    ]).then(([beamRows, dispatchRows, fabricRows, returnRows, savedReports]) => {
      if (!active) return;
      setBeams(Array.isArray(beamRows) ? beamRows.filter(row => !row.archived && String(row.status || '').toUpperCase() !== 'DELETED') : []);
      setDispatches(Array.isArray(dispatchRows) ? dispatchRows : []);
      setFabricRecords(Array.isArray(fabricRows) ? fabricRows.filter(row => !row.archived) : []);
      setWeavingReturns(Array.isArray(returnRows) ? returnRows : []);
      if (Array.isArray(savedReports)) {
        const remoteReportNos = new Set(savedReports.map(report => normalize(report.reportNo)));
        const legacyReports = readReports().filter(report => !remoteReportNos.has(normalize(report.reportNo)));
        setReports([...savedReports, ...legacyReports]);
      }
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
    (draft.selectedBeamIds || EMPTY_SELECTION).includes(String(beam.beamId))
  ), [beams, draft.selectedBeamIds]);
  const selectedBeamIds = draft.selectedBeamIds || EMPTY_SELECTION;
  const selectedYarnRows = draft.selectedYarnRows || EMPTY_SELECTION;
  const selectedFabricIds = draft.selectedFabricIds || EMPTY_SELECTION;
  const selectedWeavingReturnIds = draft.selectedWeavingReturnIds || EMPTY_SELECTION;
  const selectedYarnKeys = useMemo(() => new Set(selectedYarnRows), [selectedYarnRows]);
  const selectedFabricKeySet = useMemo(() => new Set(selectedFabricIds.map(String)), [selectedFabricIds]);
  const selectedWeavingReturnIdSet = useMemo(() => new Set(selectedWeavingReturnIds.map(String)), [selectedWeavingReturnIds]);
  const selectedWeavingReturnRows = useMemo(() => weavingReturns.filter(record =>
    selectedWeavingReturnIdSet.has(String(record.yarnWeavingReturnId))
  ), [weavingReturns, selectedWeavingReturnIdSet]);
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

  const beamRows = useMemo(() => weaverBeams.map(beam => {
    const matchingDispatches = weaverDispatches.filter(dispatch =>
      String(dispatch.sizingSet?.sizingSetId || '') === String(beam.sizingSet?.sizingSetId || '')
      && normalize(dispatch.quality || dispatch.sizingSet?.quality) === normalize(beam.quality || beam.sizingSet?.quality)
    );
    return { beam, dispatches: matchingDispatches };
  }), [weaverBeams, weaverDispatches]);
  const availableBeamRows = beamRows;
  const yarnRowsUsedByOtherReports = useMemo(() => new Set(reports
    .filter(report => report.reportNo !== viewingReport?.reportNo)
    .flatMap(report => Array.isArray(report.selectedYarnSources)
      ? report.selectedYarnSources.map(source => getYarnSourceKey(source.dispatchId, source.lineId))
      : [])
    .filter(Boolean)), [reports, viewingReport]);
  const fabricRowsUsedByOtherReports = useMemo(() => new Set(reports
    .filter(report => report.reportNo !== viewingReport?.reportNo)
    .flatMap(report => report.selectedFabricIds || [])
    .map(String)), [reports, viewingReport]);
  const returnsUsedByOtherReports = useMemo(() => new Set(reports
    .filter(report => report.reportNo !== viewingReport?.reportNo)
    .flatMap(report => report.selectedWeavingReturnIds || [])
    .map(String)), [reports, viewingReport]);
  const eligibleWeavingReturns = useMemo(() => weavingReturns.filter(record =>
    selectedBeamIds.includes(String(record.beamInwardId))
      && normalize(record.weaverName) === normalize(draft.weaverName)
      && !returnsUsedByOtherReports.has(String(record.yarnWeavingReturnId))
  ), [weavingReturns, selectedBeamIds, draft.weaverName, returnsUsedByOtherReports]);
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
  const selectedSizingSetId = selectedBeamScopes[0]?.sizingSetId ?? '';
  const selectedSizingSetNo = selectedBeamRows[0]?.beam.sizingSet?.setNo || '';
  const selectedBeamQuality = selectedBeamScopes[0]?.quality ?? null;
  const selectedScopeDispatches = useMemo(() => weaverDispatches.filter(dispatch =>
    selectedBeamQuality !== null
      && String(dispatch.sizingSet?.sizingSetId || '') === selectedSizingSetId
      && matchesQuality(dispatch, selectedBeamQuality)
  ), [weaverDispatches, selectedBeamQuality, selectedSizingSetId]);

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
      const key = getYarnSourceKey(dispatch.weftDispatchId, line.weftDispatchLineId)
        || `${dispatch.weftDispatchId}:${index}`;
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
    if (fabricRowsUsedByOtherReports.has(String(record.fabricInwardId))) return false;
    const linkedBeam = beams.find(beam => String(beam.beamId) === String(record.beamInwardId));
    const scope = getRecordScope({
      ...record,
      sizingSet: record.sizingSet || linkedBeam?.sizingSet,
      quality: record.quality || linkedBeam?.quality || record.sizingSet?.quality,
    });
    return selectedBeamQuality !== null
      && scope.sizingSetId === selectedSizingSetId
      && scope.quality === selectedBeamQuality
      && selectedYarnScopes.some(selectedScope =>
        scope.sizingSetId === selectedScope.sizingSetId
          && scope.quality === selectedScope.quality
      );
  }), [weaverFabricRecords, beams, selectedBeamQuality, selectedSizingSetId, selectedYarnScopes, fabricRowsUsedByOtherReports]);
  const selectedFabricRows = useMemo(() => eligibleFabricRecords.filter(record =>
    selectedFabricKeySet.has(String(record.fabricInwardId))
  ), [eligibleFabricRecords, selectedFabricKeySet]);

  const consumptionRows = useMemo(() => selectedFabricRows.map(record => {
    const meter = Number(record.meter);
    const pick = Number(getFabricInput(record, 'pick', draft));
    const reedSpace = Number(getFabricInput(record, 'reedSpace', draft));
    const actualCount = Number(getFabricInput(record, 'actualCount', draft));
    const foldPercent = getFoldPercent(record, draft);
    const foldMeter = Number.isFinite(meter) && meter >= 0 ? meter * foldPercent / 100 : null;
    const validInputs = [meter, pick, reedSpace, actualCount].every(Number.isFinite)
      && meter > 0 && pick > 0 && reedSpace > 0 && actualCount > 0;
    const weftConsumption = validInputs
      ? (reedSpace * pick) / (1693.33 * actualCount) * 1.05
      : null;
    const usedYarn = foldMeter != null && weftConsumption != null
      ? foldMeter * weftConsumption
      : null;
    const matchedCount = yarnCounts.find(item =>
      Number(item.countNumber) === actualCount
    );
    return {
      key: String(record.fabricInwardId),
      fabricId: String(record.fabricInwardId),
      quality: record.quality || record.sizingSet?.quality || '-',
      taga: record.taga,
      meter,
      foldPercent,
      foldMeter,
      pick,
      actualCount,
      reedSpace,
      yarnName: matchedCount?.countName || (actualCount > 0 ? `Count ${actualCount}` : 'Unknown'),
      count: actualCount > 0 ? actualCount : null,
      weftConsumption,
      consumed: usedYarn,
    };
  }), [selectedFabricRows, yarnCounts, draft]);

  const selectedConsumptionRows = useMemo(() => consumptionRows.filter(row =>
    selectedFabricKeySet.has(row.fabricId)
  ), [consumptionRows, selectedFabricKeySet]);
  const summaryRows = useMemo(() => {
    const yarnMap = new Map();
    const addRow = yarnName => {
      const key = normalize(yarnName);
      const current = yarnMap.get(key) || {
        yarnName,
        inwardQty: 0,
        consumedQty: 0,
      };
      yarnMap.set(key, current);
      return current;
    };
    selectedYarnRowList.forEach(row => {
      addRow(row.yarnName).inwardQty += Number(row.line.grossWeightKg || 0);
    });
    selectedWeavingReturnRows.forEach(record => {
      const current = addRow(record.yarnCount);
      current.returnedQty = (current.returnedQty || 0) + Number(record.weightKg || 0);
    });
    consumptionRows.forEach(row => {
      const current = addRow(row.yarnName);
      if (row.consumed == null || !Number.isFinite(row.consumed)) {
        current.consumptionUnknown = true;
      } else {
        current.consumedQty += row.consumed;
      }
    });
    return [...yarnMap.values()].sort((a, b) => a.yarnName.localeCompare(b.yarnName));
  }, [selectedYarnRowList, selectedWeavingReturnRows, consumptionRows]);
  const selectedInwardYarnKg = summaryRows.reduce((total, row) =>
    total + row.inwardQty - (row.returnedQty || 0), 0);
  const selectedUsedYarnKg = consumptionRows.reduce((total, row) =>
    total + (row.consumed == null ? 0 : row.consumed), 0);
  const previousSetReports = useMemo(() => reports
    .filter(report => String(report.sizingSetId || '') === selectedSizingSetId
      && Number.isFinite(Number(report.remainingYarnKg))
      && report.id != null
      && String(report.id) !== String(viewingReport?.id || '')
      && report.reportNo !== viewingReport?.reportNo)
    .sort((first, second) => String(second.createdAt || '').localeCompare(String(first.createdAt || ''))),
  [reports, selectedSizingSetId, viewingReport]);
  const latestPreviousSetReport = previousSetReports[0] || null;
  const openingSourceReport = draft.openingSourceReportId === 'none'
    ? null
    : previousSetReports.find(report => String(report.id) === String(draft.openingSourceReportId))
      || (draft.openingSourceReportId === '' ? latestPreviousSetReport : null);
  const openingYarnKg = Number(openingSourceReport?.remainingYarnKg || 0);
  const remainingYarnKg = openingYarnKg + selectedInwardYarnKg - selectedUsedYarnKg;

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
          && scope.sizingSetId === selectedSizingSetId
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

  const updateFabricInput = (fabricId, field, value) => {
    setDraft(previous => ({
      ...previous,
      fabricCalculationOverrides: {
        ...(previous.fabricCalculationOverrides || {}),
        [fabricId]: {
          ...(previous.fabricCalculationOverrides?.[fabricId] || {}),
          [field]: value,
        },
      },
    }));
  };

  const toggleBeamSelection = (beamId, selected) => {
    if (selected && selectedBeamRows.length) {
      const beam = beamRows.find(({ beam: row }) => String(row.beamId) === String(beamId))?.beam;
      const beamScope = beam ? getRecordScope(beam) : null;
      if (beamScope && (beamScope.quality !== selectedBeamQuality
          || beamScope.sizingSetId !== selectedSizingSetId)) {
        addToast('A reconciliation can include beams from only one set and quality', 'error');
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
        scopes.some(scope => String(dispatch.sizingSet?.sizingSetId || '') === scope.sizingSetId
          && matchesQuality(dispatch, scope.quality))
      );
      const allowedYarnKeys = new Set(allowedDispatches.flatMap(dispatch =>
        (dispatch.lines || []).map((line, index) =>
          `${dispatch.weftDispatchId}:${line.weftDispatchLineId || index}`
        )
      ));
      const nextYarnRows = (previous.selectedYarnRows || []).filter(yarnKey => allowedYarnKeys.has(yarnKey));
      const nextDispatches = selectedDispatchesForYarnKeys(nextYarnRows);
      const allowedFabricIds = new Set(fabricIdsForSelectedDispatches(nextDispatches));
      const nextBeamIdSet = new Set(nextBeamIds.map(String));
      return {
        ...previous,
        selectedBeamIds: nextBeamIds,
        selectedYarnRows: nextYarnRows,
        selectedFabricIds: (previous.selectedFabricIds || []).filter(id => allowedFabricIds.has(String(id))),
        selectedWeavingReturnIds: (previous.selectedWeavingReturnIds || []).filter(id => {
          const record = weavingReturns.find(row => String(row.yarnWeavingReturnId) === String(id));
          return record && nextBeamIdSet.has(String(record.beamInwardId));
        }),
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
    const reportBeamIds = (report.selectedBeamIds || []).map(String);
    const returnIds = report.selectedWeavingReturnIds ?? weavingReturns
      .filter(record => reportBeamIds.includes(String(record.beamInwardId)))
      .map(record => String(record.yarnWeavingReturnId));
    const openingSourceReportId = Object.prototype.hasOwnProperty.call(report, 'openingSourceReportId')
      ? report.openingSourceReportId == null ? 'none' : String(report.openingSourceReportId)
      : '';
    setDraft({ ...emptyDraft(), ...report, openingSourceReportId, selectedWeavingReturnIds: returnIds });
    setViewingReport(report);
    setSelectionModal('');
    setCreating(false);
  };

  const saveReport = async event => {
    event.preventDefault();
    if (!draft.reportNo.trim()) return addToast('Enter a reconciliation report number', 'error');
    if (!selectedWeaver) return addToast('Select a weaver', 'error');
    if (!selectedBeamRows.length) return addToast('Select at least one beam row', 'error');
    if (!selectedYarnRowList.length) return addToast('Select at least one yarn issue row from a selected beam set', 'error');
    if (!selectedFabricRows.length) return addToast('Select at least one fabric inward row from the selected set and quality', 'error');
    if (!selectedSizingSetId) return addToast('Selected beams must belong to one sizing set', 'error');
    if (consumptionRows.some(row => row.consumed == null || !Number.isFinite(row.consumed))) {
      return addToast('Each selected fabric row needs valid Meter, Pick, Count, Reed Space, and Fold Percentage values', 'error');
    }
    if (reports.some(report => normalize(report.reportNo) === normalize(draft.reportNo)
      && report.reportNo !== viewingReport?.reportNo)) {
      return addToast('That reconciliation report number already exists', 'error');
    }

    const saved = {
      ...draft,
      selectedBeamIds: selectedBeamRows.map(({ beam }) => String(beam.beamId)),
      selectedYarnRows: selectedYarnRowList.map(row => row.key),
      selectedFabricIds: selectedFabricRows.map(record => String(record.fabricInwardId)),
      selectedWeavingReturnIds: selectedWeavingReturnRows.map(record => String(record.yarnWeavingReturnId)),
      openingSourceReportId: openingSourceReport?.id ?? null,
      openingSourceReportNo: openingSourceReport?.reportNo ?? null,
      fabricCalculationOverrides: Object.fromEntries(selectedFabricRows.map(record => {
        const key = String(record.fabricInwardId);
        return [key, {
          foldPercent: getFabricInput(record, 'foldPercent', draft),
          pick: getFabricInput(record, 'pick', draft),
          actualCount: getFabricInput(record, 'actualCount', draft),
          reedSpace: getFabricInput(record, 'reedSpace', draft),
        }];
      })),
      selectedYarnSources: selectedYarnRowList.map(row => ({
        dispatchId: row.dispatch.weftDispatchId,
        lineId: row.line.weftDispatchLineId,
      })),
      foldPercentOverrides: Object.fromEntries(selectedFabricRows.map(record => {
        const key = String(record.fabricInwardId);
        return [key, getFabricInput(record, 'foldPercent', draft)];
      })),
      reportNo: draft.reportNo.trim(),
      weaverName: selectedWeaver.partyName,
      sizingSetId: Number(selectedSizingSetId),
      sizingSetNo: selectedSizingSetNo,
      createdAt: viewingReport?.createdAt || new Date().toISOString(),
      summary: summaryRows,
    };
    try {
      const persisted = viewingReport?.id
        ? await api.yarnReconciliationReports.update(viewingReport.id, {
          sizingSetId: Number(selectedSizingSetId),
          reportNo: saved.reportNo,
          weaverName: selectedWeaver.partyName,
          reportData: saved,
        })
        : await api.yarnReconciliationReports.create({
          sizingSetId: Number(selectedSizingSetId),
          reportNo: saved.reportNo,
          weaverName: selectedWeaver.partyName,
          reportData: saved,
        });
      const next = viewingReport
        ? reports.map(report => report.reportNo === viewingReport.reportNo ? persisted : report)
        : [persisted, ...reports];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setReports(next);
      setDraft(persisted);
      setViewingReport(persisted);
      setCreating(false);
      addToast('Reconciliation report saved', 'success');
    } catch (error) {
      addToast(error.message || 'Could not save reconciliation report', 'error');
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
      if ((creating || viewingReport)
          && selectedBeamIds.includes(String(savedReturn.beamInwardId))) {
        setDraft(previous => ({
          ...previous,
          selectedWeavingReturnIds: [...new Set([
            ...(previous.selectedWeavingReturnIds || []),
            String(savedReturn.yarnWeavingReturnId),
          ])],
        }));
      }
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
                <select className="form-control" value={selectedWeaver?.partyName || ''} onChange={event => { setSelectionModal(''); setDraft(previous => ({ ...previous, weaverName: event.target.value, selectedBeamIds: [], selectedYarnRows: [], selectedFabricIds: [], selectedWeavingReturnIds: [], calculatedCountOverrides: {}, foldPercentOverrides: {}, fabricCalculationOverrides: {} })); }} required>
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
                  <div><h4 style={{ margin: 0 }}>Yarn Return from Weaving</h4><span>{selectedWeavingReturnRows.length} selected return rows</span></div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn btn-secondary" disabled={!selectedBeamRows.length} onClick={() => setSelectionModal('return')}>Select Yarn Return</button>
                    <button type="button" className="btn btn-secondary" disabled={!selectedBeamRows.length} onClick={() => openWeavingReturn(draft.weaverName)}><RotateCcw size={16} /> Add Yarn Return</button>
                  </div>
                </div>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Date</th><th>Set No.</th><th>Beam No.</th><th>Yarn Count</th><th>Returned Weight (Kg)</th><th>Remark</th></tr></thead>
                    <tbody>{selectedWeavingReturnRows.length ? selectedWeavingReturnRows.map(record => {
                      const beam = beams.find(row => String(row.beamId) === String(record.beamInwardId));
                      return (
                        <tr key={record.yarnWeavingReturnId}>
                          <td>{formatDate(record.returnDate)}</td>
                          <td>{beam?.sizingSet?.setNo || '-'}</td>
                          <td>{beam?.beamNo || '-'}</td>
                          <td>{record.yarnCount}</td>
                          <td>{formatQty(record.weightKg)}</td>
                          <td>{record.remark || '-'}</td>
                        </tr>
                      );
                    }) : <tr><td colSpan="6" style={{ textAlign: 'center', padding: 24 }}>Select yarn return rows for this report.</td></tr>}</tbody>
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
                    <thead><tr><th>Challan No.</th><th>Date</th><th>Set No.</th><th>Quality</th><th>Meter</th><th>Fold (%)</th><th>Fold Meter</th><th>Pick</th><th>Count</th><th>Reed Space</th><th>Used Yarn (Kg)</th></tr></thead>
                    <tbody>{selectedFabricRows.length ? selectedFabricRows.map(record => {
                      const key = String(record.fabricInwardId);
                      const foldPercent = getFoldPercent(record, draft);
                      const foldMeter = Number(record.meter || 0) * foldPercent / 100;
                      const consumption = consumptionRows.find(row => row.fabricId === String(record.fabricInwardId));
                      return (
                        <tr key={record.fabricInwardId}>
                          <td>{record.challanNo || '-'}</td><td>{formatDate(record.inwardDate)}</td><td>{record.setNo || record.sizingSet?.setNo || '-'}</td><td>{record.quality || record.sizingSet?.quality || '-'}</td>
                          <td>{formatQty(record.meter)}</td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              step="0.001"
                              className="form-control"
                              value={getFabricInput(record, 'foldPercent', draft)}
                              onChange={event => updateFabricInput(key, 'foldPercent', event.target.value)}
                              aria-label={`Fold percentage for challan ${record.challanNo || record.fabricInwardId}`}
                            />
                          </td>
                          <td>{formatQty(foldMeter)} m</td>
                          <td>
                            <input type="number" min="0.001" step="0.001" className="form-control"
                              value={getFabricInput(record, 'pick', draft)}
                              onChange={event => updateFabricInput(key, 'pick', event.target.value)}
                              aria-label={`Pick for challan ${record.challanNo || record.fabricInwardId}`} />
                          </td>
                          <td>
                            <input type="number" min="0.001" step="0.001" className="form-control"
                              value={getFabricInput(record, 'actualCount', draft)}
                              onChange={event => updateFabricInput(key, 'actualCount', event.target.value)}
                              aria-label={`Count for challan ${record.challanNo || record.fabricInwardId}`} />
                          </td>
                          <td>
                            <input type="number" min="0.001" step="0.001" className="form-control"
                              value={getFabricInput(record, 'reedSpace', draft)}
                              onChange={event => updateFabricInput(key, 'reedSpace', event.target.value)}
                              aria-label={`Reed space for challan ${record.challanNo || record.fabricInwardId}`} />
                          </td>
                          <td>{consumption?.consumed == null ? 'Check inputs' : formatQty(consumption.consumed)}</td>
                        </tr>
                      );
                    }) : <tr><td colSpan="11" style={{ textAlign: 'center', padding: 24 }}>Select fabric inward rows for this report.</td></tr>}</tbody>
                  </table>
                </div>
              </div>

              <div className="section-card" style={{ marginTop: 16 }}>
                <div className="section-card-header"><h4 style={{ margin: 0 }}>Yarn Consumption from Fabric</h4><span>Calculated for selected fabric slips</span></div>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Quality</th><th>Fabric Row</th><th>Count Number</th><th>Fold Meter</th><th>Weft Consumption</th><th>Yarn Name</th><th>Used Yarn (Kg)</th></tr></thead>
                    <tbody>{selectedConsumptionRows.length ? selectedConsumptionRows.map(row => (
                      <tr key={row.key}>
                        <td>{row.quality}</td><td>{row.fabricId}</td><td>{row.actualCount || '-'}</td>
                        <td>{row.foldMeter == null ? '-' : formatQty(row.foldMeter)}</td>
                        <td>{row.weftConsumption == null ? '-' : Number(row.weftConsumption).toFixed(6)}</td>
                        <td>{row.yarnName}</td><td>{row.consumed == null ? 'Check inputs' : formatQty(row.consumed)}</td>
                      </tr>
                    )) : <tr><td colSpan="7" style={{ textAlign: 'center', padding: 24 }}>Select fabric slips to view yarn consumption.</td></tr>}</tbody>
                  </table>
                </div>
              </div>

              <div className="section-card" style={{ marginTop: 16 }}>
                <div className="section-card-header"><h4 style={{ margin: 0 }}>Yarn Reconciliation Summary · {selectedSizingSetNo || 'Selected set'}</h4><span>Opening balance carries forward for this set only</span></div>
                <div className="form-group" style={{ margin: '16px 16px 0', maxWidth: 560 }}>
                  <label htmlFor="opening-yarn-source">Opening yarn source</label>
                  <select
                    id="opening-yarn-source"
                    className="form-control"
                    value={draft.openingSourceReportId === 'none'
                      || (viewingReport && draft.openingSourceReportId === null)
                      ? 'none'
                      : openingSourceReport?.id == null ? 'none' : String(openingSourceReport.id)}
                    disabled={!selectedSizingSetId}
                    onChange={event => setDraft(previous => ({
                      ...previous,
                      openingSourceReportId: event.target.value,
                    }))}
                  >
                    <option value="none">No previous balance (0.000 kg)</option>
                    {previousSetReports.map(report => (
                      <option key={report.id} value={String(report.id)}>
                        {report.reportNo} · {formatDate(report.createdAt)} · Remaining {formatQty(report.remainingYarnKg)} kg
                      </option>
                    ))}
                  </select>
                  <small style={{ color: 'var(--text-muted)' }}>
                    Choose a saved reconciliation for {selectedSizingSetNo || 'this sizing set'} or start at zero.
                  </small>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, padding: 16 }}>
                  <div><strong>Opening Yarn</strong><div>{formatQty(openingYarnKg)} kg</div></div>
                  <div><strong>Inward Yarn</strong><div>{formatQty(selectedInwardYarnKg)} kg</div></div>
                  <div><strong>Used Yarn</strong><div>{formatQty(selectedUsedYarnKg)} kg</div></div>
                  <div><strong>Remaining Yarn</strong><div>{formatQty(remainingYarnKg)} kg</div></div>
                </div>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Yarn Name</th><th>Inward Yarn (Kg)</th><th>Returned Yarn (Kg)</th><th>Used Yarn (Kg)</th></tr></thead>
                    <tbody>{summaryRows.length ? summaryRows.map((row, index) => (
                      <tr key={`${row.yarnName}-${row.countNumber}-${index}`}>
                        <td>{row.yarnName}</td>
                        <td>{formatQty(row.inwardQty)}</td>
                        <td>{formatQty(row.returnedQty || 0)}</td>
                        <td>{row.consumptionUnknown ? 'Check inputs' : formatQty(row.consumedQty)}</td>
                      </tr>
                    )) : <tr><td colSpan="4" style={{ textAlign: 'center', padding: 24 }}>Select yarn and fabric rows to build the summary.</td></tr>}</tbody>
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
        title={`${selectionModal === 'beam' ? 'Select Beam' : selectionModal === 'yarn' ? 'Select Yarn Issue' : selectionModal === 'return' ? 'Select Yarn Return' : 'Select Fabric Inward'}${draft.weaverName ? ` — ${draft.weaverName}` : ''}`}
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
              <tbody>{yarnRows.length ? yarnRows.map(row => {
                const alreadyUsed = yarnRowsUsedByOtherReports.has(row.key) && !selectedYarnKeys.has(row.key);
                return (
                <tr key={row.key}>
                  <td title={alreadyUsed ? 'This yarn issue is already included in another saved reconciliation report.' : undefined}>
                    <SelectionButton
                      selected={selectedYarnKeys.has(row.key)}
                      disabled={alreadyUsed}
                      onClick={() => toggleSelection(row.key, !selectedYarnKeys.has(row.key), 'selectedYarnRows')}
                      ariaLabel={`Select yarn issue row ${row.key}${alreadyUsed ? ', already used in another reconciliation report' : ''}`}
                      title={alreadyUsed ? 'This yarn issue is already included in another saved reconciliation report.' : undefined}
                    />
                    {alreadyUsed && <small style={{ display: 'block', color: 'var(--text-muted)', fontSize: '0.7rem' }}>Already used</small>}
                  </td>
                  <td>{row.dispatch.internalGatepassNo || '-'}</td><td>{formatDate(row.dispatch.dispatchDate)}</td><td>{row.setNo}</td><td>{row.quality}</td><td>{row.yarnName}</td>
                  <td>{row.countNumber ?? '-'}</td>
                  <td><input type="text" className="form-control" value={row.calculatedCount} onChange={event => updateDraftOverride('calculatedCountOverrides', row.key, event.target.value)} aria-label={`Calculated count for ${row.yarnName}`} /></td>
                  <td>{formatQty(row.line.issuedBags)}</td><td>{formatQty(row.line.issuedPackages)}</td><td>{formatQty(row.line.grossWeightKg)}</td>
                </tr>
              )}) : <tr><td colSpan="11" style={{ textAlign: 'center', padding: 24 }}>Select a beam first. No yarn issue rows are available for the selected set and quality.</td></tr>}</tbody>
            </table>
          ) : selectionModal === 'return' ? (
            <table className="data-table">
              <thead><tr><th>Select</th><th>Date</th><th>Weaver</th><th>Set No.</th><th>Beam No.</th><th>Yarn Count</th><th>Returned Weight (Kg)</th><th>Remark</th></tr></thead>
              <tbody>{eligibleWeavingReturns.length ? eligibleWeavingReturns.map(record => {
                const selected = selectedWeavingReturnIdSet.has(String(record.yarnWeavingReturnId));
                const beam = beams.find(row => String(row.beamId) === String(record.beamInwardId));
                return (
                  <tr key={record.yarnWeavingReturnId}>
                    <td><SelectionButton selected={selected} onClick={() => toggleSelection(String(record.yarnWeavingReturnId), !selected, 'selectedWeavingReturnIds')} ariaLabel={`Select yarn return ${record.yarnWeavingReturnId}`} /></td>
                    <td>{formatDate(record.returnDate)}</td>
                    <td>{record.weaverName}</td>
                    <td>{beam?.sizingSet?.setNo || '-'}</td>
                    <td>{beam?.beamNo || '-'}</td>
                    <td>{record.yarnCount}</td>
                    <td>{formatQty(record.weightKg)}</td>
                    <td>{record.remark || '-'}</td>
                  </tr>
                );
              }) : <tr><td colSpan="8" style={{ textAlign: 'center', padding: 24 }}>No yarn returns are recorded for the selected beam rows.</td></tr>}</tbody>
            </table>
          ) : selectionModal === 'fabric' ? (
            <table className="data-table">
                <thead><tr><th>Select</th><th>Challan No.</th><th>Date</th><th>Set No.</th><th>Quality</th><th>Meter</th><th>Fold (%)</th><th>Fold Meter</th><th>Pick</th><th>Count</th><th>Reed Space</th></tr></thead>
              <tbody>{eligibleFabricRecords.length ? eligibleFabricRecords.map(record => (
                <tr key={record.fabricInwardId}>
                  <td><SelectionButton selected={selectedFabricKeySet.has(String(record.fabricInwardId))} onClick={() => toggleSelection(String(record.fabricInwardId), !selectedFabricKeySet.has(String(record.fabricInwardId)), 'selectedFabricIds')} ariaLabel={`Select fabric inward ${record.challanNo}`} /></td>
                  <td>{record.challanNo || '-'}</td><td>{formatDate(record.inwardDate)}</td><td>{record.setNo || record.sizingSet?.setNo || '-'}</td>
                  <td>{record.quality || record.sizingSet?.quality || '-'}</td>
                  <td>{formatQty(record.meter)}</td>
                  <td>{getFoldPercent(record, draft)}</td>
                  <td>{formatQty(Number(record.meter || 0) * getFoldPercent(record, draft) / 100)} m</td>
                  <td>{getFabricInput(record, 'pick', draft) || '-'}</td>
                  <td>{getFabricInput(record, 'actualCount', draft) || '-'}</td>
                  <td>{getFabricInput(record, 'reedSpace', draft) || '-'}</td>
                </tr>
              )) : <tr><td colSpan="11" style={{ textAlign: 'center', padding: 24 }}>Select a beam and yarn issue first. No fabric inward rows match the selected set and quality.</td></tr>}</tbody>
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
                disabled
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
