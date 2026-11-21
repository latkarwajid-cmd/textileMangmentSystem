import {
  Fragment,
  useEffect,
  useMemo,
  useState,
  useCallback
} from 'react';
import { formatDateDDMMYYYY, todayISO } from '../utils/dateFormat';

import {
  Plus,
  Search,
  Layers,
  ArrowUp,
  ArrowDown,
  Edit2,
  Eye,
  Trash2,
  ArrowLeft,
  Loader2,
  Package,
  Calendar,
  Building2,
  FileText,
  Tag,
  Hash,
  CheckCircle2,
  Check,
  Calculator
} from 'lucide-react';

import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { IssueYarnPickerModal } from '../components/IssueYarnPickerModal';
import { Modal } from '../components/Modal';
import { getYarnInwardOrigin, sortIssueStockRows } from '../utils/sizingYarnReturn';


/* =========================================================
   CONSTANTS
========================================================= */

const today = () =>
  todayISO();


/* =========================================================
   HELPERS
========================================================= */

const formatDate = (date) => {
  return formatDateDDMMYYYY(date, '');
};


const toNumberOrNull = (value) => {
  if (
    value === '' ||
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const parsed = Number(value);

  return Number.isNaN(parsed)
    ? null
    : parsed;
};

const nextSetNoFromList = (
  existingSets = []
) => {

  let maxNumber = 0;

  existingSets.forEach(item => {
    const match = String(item?.setNo || '').match(/(\d+)$/);
    if (match) {

      const parsed =
        Number(match[1]);

      if (
        !Number.isNaN(parsed) &&
        parsed > maxNumber
      ) {
        maxNumber = parsed;
      }
    }
  });
  // 2-digit padding: single digit gets one leading zero (SET-01), 10+ no extra zeros
  return `SET-${String(maxNumber + 1).padStart(2, '0')}`;
};


const createEmptyHeader = () => ({
  setNo: '',
  setDate: today(),

  orderNo: '',
  orderId: '',

  partyId: '',
  firmName: '',
  orderFirmName: '',
  sizingPartyId: '',
  sizingName: '',

  quality: '',
  lasa: '',
  cone: '',
  receivedBeam: '',
  receivedYarn: '',
  sizingCount: '',
  sizingCountManual: false,
  setType: 'REGULAR_SET',

  countId: '',
  tickitId: '',

  status: 'OPEN'
});

const normalizeQualityOptions = (source = []) => {
  const rows = Array.isArray(source) ? source : [];
  const seen = new Set();

  return rows.reduce((options, item, index) => {
    const quality = typeof item === 'string'
      ? item
      : item?.quality || item?.qualityName || item?.name || item?.description || '';
    const value = String(quality).trim();
    const key = value.toLowerCase();
    if (!value || seen.has(key)) return options;

    seen.add(key);
    options.push({
      key,
      value,
      label: item?.itemNo || item?.lineNo || item?.item
        ? `Item ${item.itemNo || item.lineNo || item.item}: ${value}`
        : `Item ${index + 1}: ${value}`,
      lasa: item?.lasa ?? item?.lasaValue ?? '',
      tara: item?.tara ?? item?.defaultTara ?? '',
      part: item?.part ?? item?.defaultPart ?? '',
      countId: item?.countId ?? item?.yarnCountId ?? item?.count?.countId ?? ''
    });
    return options;
  }, []);
};

const createEmptyTaraPartRow = (defaults = {}) => ({
  id: `tara-part-${Date.now()}-${Math.random()}`,
  orderId: defaults.orderId || '',
  orderNo: defaults.orderNo || '',
  partyId: defaults.partyId || '',
  partyName: defaults.partyName || '',
  quality: defaults.quality || '',
  lasa: defaults.lasa || '',
  countId: defaults.countId || '',
  tara: '',
  part: '',
  usedMeasure: '',
  measureType: 'REGULAR',
});

const parseTaraPartDetails = details => {
  if (!details) return [createEmptyTaraPartRow()];
  try {
    const rows = typeof details === 'string' ? JSON.parse(details) : details;
    return Array.isArray(rows) && rows.length
      ? rows.map(row => ({ ...createEmptyTaraPartRow(), ...row }))
      : [createEmptyTaraPartRow()];
  } catch (error) {
    console.error('Could not restore tara / part details:', error);
    return [createEmptyTaraPartRow()];
  }
};

const parseSavedTaraPartRows = details => {
  if (!details) return [];
  try {
    const rows = typeof details === 'string' ? JSON.parse(details) : details;
    return Array.isArray(rows) ? rows.filter(row => row && typeof row === 'object') : [];
  } catch (error) {
    console.error('Could not load saved tara / part details:', error);
    return [];
  }
};

const createMultipleTypeRow = (values = {}) => ({
  id: `multiple-count-${Date.now()}-${Math.random()}`,
  countId: '',
  tickitId: '',
  ratio: '1',
  sizingCount: '',
  allocatedEnds: null,
  issuedWeightKg: null,
  returnedWeightKg: null,
  netYarnConsumedKg: null,
  ...values,
});

const parseMultipleTypeDetails = details => {
  if (!details) return [createMultipleTypeRow(), createMultipleTypeRow()];
  try {
    const rows = typeof details === 'string' ? JSON.parse(details) : details;
    if (!Array.isArray(rows) || !rows.length) return [createMultipleTypeRow(), createMultipleTypeRow()];
    return rows.map(row => createMultipleTypeRow({
      countId: row.countId == null ? '' : String(row.countId),
      tickitId: row.tickitId == null ? '' : String(row.tickitId),
      ratio: row.ratio == null ? '1' : String(row.ratio),
      sizingCount: row.sizingCount == null ? '' : String(row.sizingCount),
      allocatedEnds: row.allocatedEnds ?? null,
      issuedWeightKg: row.issuedWeightKg ?? null,
      returnedWeightKg: row.returnedWeightKg ?? null,
      netYarnConsumedKg: row.netYarnConsumedKg ?? null,
    }));
  } catch (error) {
    console.error('Could not restore multiple type details:', error);
    return [createMultipleTypeRow(), createMultipleTypeRow()];
  }
};

const getSizingSetTypeLabel = setType => ({
  SPLIT_SET: 'Split Set',
  MULTIPLE_TYPE: 'Multiple Type',
  REGULAR_SET: 'Regular Set',
}[setType] || 'Regular Set');

const SIZING_SET_DRAFT_KEY = 'textile_sizing_set_draft';

const readSizingSetDraft = () => {
  try {
    const saved = localStorage.getItem(SIZING_SET_DRAFT_KEY);
    if (!saved) return null;
    return JSON.parse(saved);
  } catch (error) {
    console.error('Could not restore the sizing set draft:', error);
    try {
      localStorage.removeItem(SIZING_SET_DRAFT_KEY);
    } catch (removeError) {
      console.error('Could not clear the invalid sizing set draft:', removeError);
    }
    return null;
  }
};

/* =========================================================
   COMPONENT
========================================================= */

export const SizingSetsView = () => {

  const {
    fabricOrders,
    parties,
    tickits,
    yarnCounts,
    addToast
  } = useApp();

  const [sizingOrders, setSizingOrders] = useState(fabricOrders);

  useEffect(() => {
    setSizingOrders(fabricOrders);
  }, [fabricOrders]);
  const sizingParties = useMemo(
    () => parties.filter(party => party.partyType?.toUpperCase() === 'SIZING' && party.status !== false),
    [parties]
  );
  const taraPartyOptions = useMemo(() => {
    const allowedTypes = new Set(['CUSTOMER', 'CLIENT', 'TRADER', 'BUYER', 'SUPPLIER']);
    return parties
      .filter(party => party.status !== false && allowedTypes.has(party.partyType?.trim().toUpperCase()))
      .sort((first, second) => (first.partyName || '').localeCompare(second.partyName || ''));
  }, [parties]);
  const [initialDraft] = useState(readSizingSetDraft);


  /* =========================================================
     ORDERS
  ========================================================= */

  // Keep every fabric order available here. The previous OPEN/complete filter
  // hid orders whose status or completion flag was set by another workflow.
  const openOrders = useMemo(
    () => sizingOrders.filter(order => order?.orderNo),
    [sizingOrders]
  );


  /* =========================================================
     SIZING SET STATE
  ========================================================= */

  const [sizingSets, setSizingSets] =
    useState([]);

  const [loadingSets, setLoadingSets] =
    useState(false);

  const [search, setSearch] =
    useState('');

  const [editorOpen, setEditorOpen] =
    useState(false);

  const [editingSet, setEditingSet] =
    useState(() => initialDraft?.editingSet || null);

  const [saving, setSaving] =
    useState(false);

  const [viewingSet, setViewingSet] =
    useState(null);

  const [loadingOrderDetails, setLoadingOrderDetails] =
    useState(false);

  const [orderYarnInwards, setOrderYarnInwards] = useState([]);

  const [orderQualityOptions, setOrderQualityOptions] =
    useState(() => normalizeQualityOptions(
      initialDraft?.header?.quality ? [initialDraft.header.quality] : []
    ));

  /* =========================================================
     ISSUE YARN STATE
  ========================================================= */

  const [issueModalOpen, setIssueModalOpen] =
    useState(false);

  const [issueRows, setIssueRows] =
    useState([]);

  // Rows confirmed with Done stay out of the picker for this sizing-set form.
  const [excludedIssueKeys, setExcludedIssueKeys] =
    useState([]);

  const [issueSearch, setIssueSearch] =
    useState('');

  const [issueTypeFilter, setIssueTypeFilter] =
    useState('all');

  const [loadingIssueRows, setLoadingIssueRows] =
    useState(false);


  /* =========================================================
     GATE PASS STATE
  ========================================================= */

  const [gatePassLots, setGatePassLots] =
    useState([]);

  const [loadingLots, setLoadingLots] =
    useState(false);


  /* =========================================================
     HEADER
  ========================================================= */

  const [header, setHeader] =
    useState(() => initialDraft?.header
      ? {
        ...initialDraft.header,
        setType: ['SPLIT_SET', 'MULTIPLE_TYPE'].includes(initialDraft.header.setType)
          ? initialDraft.header.setType
          : 'REGULAR_SET',
      }
      : createEmptyHeader());

  const hasRowSpecificDetails = header.setType === 'SPLIT_SET';
  const hasCountSpecificDetails = header.setType === 'MULTIPLE_TYPE';

  const [taraPartRows, setTaraPartRows] =
    useState(() => initialDraft?.taraPartRows || [createEmptyTaraPartRow()]);

  const [multipleTypeRows, setMultipleTypeRows] = useState(() =>
    parseMultipleTypeDetails(initialDraft?.multipleTypeRows)
  );

  const [remarks, setRemarks] = useState('');
  const [saveConfirmationOpen, setSaveConfirmationOpen] = useState(false);
  /* =========================================================
     YARN ALLOCATION
     
     IMPORTANT:
     These rows ONLY come from Issue Yarn.
     They are never manually added.
  ========================================================= */

  const [yarnLines, setYarnLines] =
    useState(() => initialDraft?.yarnLines || []);

  useEffect(() => {
    if (!editorOpen) {
      localStorage.removeItem(SIZING_SET_DRAFT_KEY);
      return;
    }
    try {
      localStorage.setItem(SIZING_SET_DRAFT_KEY, JSON.stringify({
        editorOpen,
        editingSet,
        header,
        taraPartRows,
        multipleTypeRows,
        yarnLines,
      }));
    } catch (error) {
      console.error('Could not save the sizing set draft:', error);
    }
  }, [editorOpen, editingSet, header, taraPartRows, multipleTypeRows, yarnLines]);

  const [editingAllocationKey, setEditingAllocationKey] =
    useState(null);

  const updateAllocationLine = (lineKey, field, value) => {
    setYarnLines(prev => prev.map(line => {
      if (line.key !== lineKey) return line;

      const nextLine = { ...line, [field]: value };
      if (field === 'givenBags') {
        nextLine.weightKg = Number(value || 0) * Number(line.weightPerBag || 0);
        nextLine.cones = Number(value || 0) * Number(line.conePerBag || 0);
      }
      return nextLine;
    }));
  };


  /* =========================================================
     FETCH SIZING SETS
  ========================================================= */

  const fetchSizingSets =
    useCallback(async () => {

      setLoadingSets(true);

      try {

        const data =
          await api.sizingSets.getAll();

        const sets = Array.isArray(data) ? data : [];
        setSizingSets(
          sets.filter(
                item =>
                  item.status !== 'DELETED'
              )
        );

      } catch (err) {

        addToast(
          err.message ||
            'Failed to fetch sizing sets',
          'error'
        );

      } finally {

        setLoadingSets(false);

      }

    }, [addToast]);


  /* =========================================================
     FETCH GATE PASS LOTS
  ========================================================= */

  const fetchGatePassLots =
    useCallback(async () => {

      setLoadingLots(true);

      try {

        const lots =
          await api.gatePasses.getActiveYarn();

        setGatePassLots(
          Array.isArray(lots)
            ? lots
            : []
        );

        return lots;

      } catch (err) {

        console.warn(
          'Could not load gate passes:',
          err
        );

        return [];

      } finally {

        setLoadingLots(false);

      }

    }, []);


  /* =========================================================
     INITIAL LOAD
  ========================================================= */

  useEffect(() => {

    fetchSizingSets();

  }, [fetchSizingSets]);


  /* =========================================================
     HEADER UPDATE
  ========================================================= */

  const updateHeader = (
    field,
    value
  ) => {

    setHeader(prev => ({
      ...prev,
      [field]: value
    }));

  };

  /* =========================================================
     FILTER SIZING SETS
  ========================================================= */

  const filteredSets = useMemo(() => {

    const searchText =
      search.toLowerCase().trim();

    if (!searchText) {
      return sizingSets;
    }

    return sizingSets.filter(item => (

      item.setNo
        ?.toLowerCase()
        .includes(searchText)

      ||

      item.order?.orderNo
        ?.toLowerCase()
        .includes(searchText)

      ||

      item.party?.partyName
        ?.toLowerCase()
        .includes(searchText)

      ||

      item.quality
        ?.toLowerCase()
        .includes(searchText)

      ||

      item.partNo
        ?.toLowerCase()
        .includes(searchText)

    ));

  }, [
    sizingSets,
    search
  ]);


  /* =========================================================
     TOTALS
  ========================================================= */

  const totals = useMemo(() => {

    return yarnLines.reduce(
      (acc, line) => ({

        bags:
          acc.bags +
          Number(
            line.givenBags ?? line.bags ?? 0
          ),

        cones:
          acc.cones +
          Number(
            line.cones ?? 0
          ),

        weightKg:
          acc.weightKg +
          Number(
            line.weightKg ?? 0
          )

      }),

      {
        bags: 0,
        cones: 0,
        weightKg: 0
      }
    );

  }, [yarnLines]);

  // Derive the average yarn weight per cone from the selected inward lots.
  // Prefer each source's per-bag values; legacy allocations may only have
  // their stored weight/cone totals, so use those when per-bag data is absent.
  const coneWeightTotals = yarnLines.reduce((sum, line) => {
    const bags = Number(line.givenBags ?? line.bags ?? 0);
    const perBagWeight = Number(line.weightPerBag || 0);
    const perBagCones = Number(line.conePerBag || 0);
    const allocatedWeight = perBagWeight > 0
      ? bags * perBagWeight
      : Number(line.weightKg || 0);
    const allocatedCones = perBagCones > 0
      ? bags * perBagCones
      : Number(line.cones || 0);
    return {
      weight: sum.weight + allocatedWeight,
      cones: sum.cones + allocatedCones,
    };
  }, { weight: 0, cones: 0 });
  const relevantOrderYarnInwards = header.setType === 'MULTIPLE_TYPE' || !header.countId
    ? orderYarnInwards
    : orderYarnInwards.filter(item =>
      String(item.count?.countId || item.countId || '') === String(header.countId)
    );
  const orderConeWeightTotals = relevantOrderYarnInwards.reduce((sum, item) => {
    const bags = Number(item.bags ?? item.originalBags ?? 0);
    const perBagWeight = Number(item.weightPerBag ?? (
      bags > 0 ? Number(item.weightKg || 0) / bags : 0
    ));
    const perBagCones = Number(item.conePerBag ?? (
      bags > 0 ? Number(item.yCone || 0) / bags : 0
    ));
    return {
      weight: sum.weight + bags * perBagWeight,
      cones: sum.cones + bags * perBagCones,
    };
  }, { weight: 0, cones: 0 });
  const orderNetConeWeight = orderConeWeightTotals.cones > 0
    ? orderConeWeightTotals.weight / orderConeWeightTotals.cones
    : 0;
  const netConeWeight = coneWeightTotals.cones > 0
    ? coneWeightTotals.weight / coneWeightTotals.cones
    : orderNetConeWeight;

  const getAllocatedLineCountId = line => {
    const directId = line?.countId || line?.count?.countId;
    if (directId) return String(directId);
    const lineCountName = String(line?.countName || line?.count?.countName || '').trim().toLowerCase();
    return String(yarnCounts.find(count => String(count.countName || '').trim().toLowerCase() === lineCountName)?.countId || '');
  };
  const getAllocatedLineTickitId = line => String(line?.tickitId || line?.tickit?.tickitId || '');

  const issuedCountOptions = useMemo(() => {
    const issuedIds = new Set(yarnLines
      .filter(line => Number(line.givenBags ?? line.bags ?? 0) > 0)
      .map(line => {
        const matchedCount = yarnCounts.find(count =>
          String(count.countName || '').trim().toLowerCase() === String(line.countName || line.count?.countName || '').trim().toLowerCase()
        );
        return String(line.countId || line.count?.countId || matchedCount?.countId || '');
      })
      .filter(Boolean));
    return yarnCounts.filter(count => issuedIds.has(String(count.countId)));
  }, [yarnLines, yarnCounts]);
  const issuedCountIds = useMemo(
    () => new Set(issuedCountOptions.map(count => String(count.countId))),
    [issuedCountOptions]
  );
  const multiplePatternCountIds = useMemo(
    () => new Set(multipleTypeRows.map(row => String(row.countId || '')).filter(Boolean)),
    [multipleTypeRows]
  );
  const taraCountOptions = header.setType === 'MULTIPLE_TYPE'
    ? issuedCountOptions.filter(count => multiplePatternCountIds.has(String(count.countId)))
    : issuedCountOptions;

  const selectedCount = yarnCounts.find(item => String(item.countId) === String(header.countId || yarnLines[0]?.countId));
  const countNumberForId = countId => {
    const count = yarnCounts.find(item => String(item.countId) === String(countId));
    return Number(count?.countNumber)
      || Number(String(count?.countName || '').match(/\d+(?:\.\d+)?/)?.[0])
      || 0;
  };
  const multipleTypeTotals = multipleTypeRows.reduce((result, row) => {
    const ratio = Number(row.ratio) || 0;
    const countNumber = countNumberForId(row.countId);
    if (ratio > 0 && countNumber > 0) {
      result.threads += ratio;
      result.inverseCount += ratio / countNumber;
    }
    return result;
  }, { threads: 0, inverseCount: 0 });
  const multipleEffectiveCount = multipleTypeTotals.inverseCount > 0
    ? multipleTypeTotals.threads / multipleTypeTotals.inverseCount
    : 0;
  const selectedCountNumber = header.setType === 'MULTIPLE_TYPE'
    ? multipleEffectiveCount
    : Number(selectedCount?.countNumber)
      || Number(String(selectedCount?.countName || '').match(/\d+(?:\.\d+)?/)?.[0])
      || 0;
  const netConeWeightForCount = countId => {
    const countLines = yarnLines.filter(line => {
      const matchedCount = yarnCounts.find(count =>
        String(count.countName || '').trim().toLowerCase() === String(line.countName || line.count?.countName || '').trim().toLowerCase()
      );
      return String(line.countId || line.count?.countId || matchedCount?.countId || '') === String(countId || '');
    });
    const countTotals = countLines.reduce((sum, line) => {
      const bags = Number(line.givenBags ?? line.bags ?? 0);
      const perBagWeight = Number(line.weightPerBag || 0);
      const perBagCones = Number(line.conePerBag || 0);
      return {
        weight: sum.weight + (perBagWeight > 0 ? bags * perBagWeight : Number(line.weightKg || 0)),
        cones: sum.cones + (perBagCones > 0 ? bags * perBagCones : Number(line.cones || 0)),
      };
    }, { weight: 0, cones: 0 });
    // Do not let a Multiple Type row inherit another count's set-wide average.
    return countTotals.cones > 0 ? countTotals.weight / countTotals.cones : 0;
  };
  const getMultipleTypeSummary = details => parseMultipleTypeDetails(details)
    .map(row => {
      const countName = yarnCounts.find(count => String(count.countId) === String(row.countId))?.countName;
      const tickitName = tickits.find(ticket => String(ticket.tickitId) === String(row.tickitId))?.tickitName;
      if (!countName) return null;
      return `${countName}${tickitName ? ` / ${tickitName}` : ''} × ${row.ratio}`;
    })
    .filter(Boolean)
    .join(' · ');
  const multiplePatternParts = [];
  multipleTypeRows.forEach(row => {
    const countName = yarnCounts.find(item => String(item.countId) === String(row.countId))?.countName;
    const ratio = Math.max(0, Math.floor(Number(row.ratio) || 0));
    for (let index = 0; countName && index < ratio && multiplePatternParts.length < 24; index++) {
      multiplePatternParts.push(countName);
    }
  });
  const multiplePatternLength = multipleTypeRows.reduce((sum, row) => sum + Math.max(0, Math.floor(Number(row.ratio) || 0)), 0);
  const updateMultipleTypeRow = (id, field, value) => setMultipleTypeRows(rows =>
    rows.map(row => {
      if (row.id !== id) return row;
      const updated = { ...row, [field]: value };
      if (field === 'countId' && updated.tickitId && !yarnLines.some(line =>
        getAllocatedLineCountId(line) === String(value)
        && getAllocatedLineTickitId(line) === String(updated.tickitId)
      )) {
        updated.tickitId = '';
      }
      return updated;
    })
  );
  const addMultipleTypeRow = () => setMultipleTypeRows(rows => [...rows, createMultipleTypeRow()]);
  const removeMultipleTypeRow = id => setMultipleTypeRows(rows => rows.length > 2 ? rows.filter(row => row.id !== id) : rows);
  const moveMultipleTypeRow = (index, direction) => setMultipleTypeRows(rows => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= rows.length) return rows;
    const reordered = [...rows];
    [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
    return reordered;
  });

  const taraPartCalculations = useMemo(() => {
    return taraPartRows.reduce((rows, row, index) => {
      const tara = Number(row.tara);
      const part = Number(row.part);
      const countNumber = header.setType === 'MULTIPLE_TYPE'
        ? countNumberForId(row.countId)
        : selectedCountNumber;
      const rowNetConeWeight = header.setType === 'MULTIPLE_TYPE'
        ? netConeWeightForCount(row.countId)
        : netConeWeight;
      const rowOffset = countNumber < 40 ? 3000 : 4000;
      const baseMeasure = rowNetConeWeight > 0 && countNumber > 0
        ? (countNumber * rowNetConeWeight * 1693.33) - rowOffset
        : 0;
      const previousSameCount = header.setType === 'MULTIPLE_TYPE'
        ? [...rows].reverse().find(previous => String(previous.countId || '') === String(row.countId || ''))
        : null;
      const startingMeasure = header.setType === 'SPLIT_SET' && index > 0
        ? rows[index - 1].remainingMeasure
        : header.setType === 'MULTIPLE_TYPE' && row.measureType === 'SPLIT' && previousSameCount
          ? previousSameCount.remainingMeasure
          : baseMeasure;
      const totalEnds = tara > 0 && part > 0 ? tara * part : 0;
      const availableMeasurePerPart = part > 0
        ? Math.round((startingMeasure / part) / 100) * 100
        : 0;
      const usedMeasureValue = Number(row.usedMeasure);
      const remainingMeasure = startingMeasure - (usedMeasureValue > 0 && part > 0 ? usedMeasureValue * part : 0);
      const sizingOutputMeters = usedMeasureValue > 0 && part > 0
        ? usedMeasureValue * part
        : 0;

      rows.push({
        ...row,
        rowNo: index + 1,
        countNumber,
        netConeWeight: rowNetConeWeight,
        startingMeasure,
        totalEnds,
        availableMeasurePerPart,
        usedMeasure: row.usedMeasure ?? '',
        remainingMeasure,
        sizingOutputMeters,
      });
      return rows;
    }, []);
  }, [header.countId, header.setType, taraPartRows, yarnLines, yarnCounts, selectedCountNumber, netConeWeight]);

  const taraPartTotals = useMemo(() => taraPartCalculations.reduce((sum, row) => ({
    totalEnds: sum.totalEnds + (row.totalEnds || 0),
    totalPart: sum.totalPart + (Number(row.part) || 0),
    totalTara: sum.totalTara + (Number(row.tara) || 0),
    sizingMeter: sum.sizingMeter + (row.sizingOutputMeters || 0),
    finalRemainingMeasure: row.remainingMeasure,
  }), { totalEnds: 0, totalPart: 0, totalTara: 0, sizingMeter: 0, finalRemainingMeasure: 0 }), [taraPartCalculations]);

  const requiredTara = header.setType === 'SPLIT_SET'
    ? Number(taraPartCalculations[0]?.tara || 0)
    : taraPartTotals.totalTara;
  const summaryTara = requiredTara;
  const assignedCones = totals.cones;
  const taraValidation = assignedCones === requiredTara
    ? { tone: 'success', message: `Cones assigned (${assignedCones}) exactly match the required Tara (${requiredTara}).` }
    : assignedCones > requiredTara
      ? { tone: 'warning', message: `Cones assigned (${assignedCones}) are MORE than required Tara (${requiredTara}). Extra cones are being allocated. Is it ok to send? Kindly send the fresh balance cones (${assignedCones - requiredTara} cones) back.` }
      : { tone: 'warning', message: `Cones assigned (${assignedCones}) are LESS than required Tara (${requiredTara}). ${requiredTara - assignedCones} more cones are required.` };
  const generatedRemark = taraValidation.message;

  const updateTaraPartRow = (id, field, value) => {
    setTaraPartRows(prev => prev.map(row => row.id === id ? { ...row, [field]: value } : row));
  };

  const addTaraPartRow = afterIndex => setTaraPartRows(prev => {
    const newRow = createEmptyTaraPartRow({
      orderId: header.orderId,
      orderNo: header.orderNo,
      partyId: header.partyId,
      partyName: header.firmName,
      quality: header.quality,
      lasa: header.lasa,
      countId: header.setType === 'MULTIPLE_TYPE'
        ? taraCountOptions[0]?.countId || ''
        : header.countId,
    });
    if (!Number.isInteger(afterIndex)) return [...prev, newRow];
    return [...prev.slice(0, afterIndex + 1), newRow, ...prev.slice(afterIndex + 1)];
  });

  const removeTaraPartRow = id => {
    setTaraPartRows(prev => prev.length > 1 ? prev.filter(row => row.id !== id) : prev);
  };


  /* =========================================================
     CREATE EDITOR
  ========================================================= */

  const openCreateEditor =
    async () => {

      // Refresh orders when the form opens so orders created moments ago
      // are available even if the app-wide master refresh is still running.
      try {
        const orders = await api.fabricOrders.getAll();
        if (Array.isArray(orders)) setSizingOrders(orders);
      } catch (err) {
        console.warn('Could not refresh fabric orders:', err);
      }

      setEditingSet(null);

      const next =
        createEmptyHeader();

      next.setNo =
        nextSetNoFromList(
          sizingSets
        );


      try {

        const response =
          await api.sizingSets.nextSetNo();

        if (response?.setNo) {
          next.setNo =
            response.setNo;
        }

      } catch {
        // Keep client-generated number
      }


      setHeader(next);
      setOrderQualityOptions([]);
      setRemarks('');
      setTaraPartRows([createEmptyTaraPartRow()]);
      setMultipleTypeRows([createMultipleTypeRow(), createMultipleTypeRow()]);

      /*
       * Start with NO allocation rows.
       */
      setYarnLines([]);
      setOrderYarnInwards([]);
      setExcludedIssueKeys([]);
      setIssueRows([]);

      setEditorOpen(true);

      await fetchGatePassLots();

    };


  /* =========================================================
     EDIT EXISTING SIZING SET
  ========================================================= */

  const openEditEditor =
    async sizingSet => {

      setEditingSet(
        sizingSet
      );
      setExcludedIssueKeys([]);
      setIssueRows([]);


      setHeader({

        setNo:
          sizingSet.setNo || '',

        setDate:
          formatDate(
            sizingSet.setDate ||
            sizingSet.outDate
          ) || today(),

        orderNo:
          sizingSet.order?.orderNo || '',

        orderId:
          sizingSet.order?.orderId || '',

        partyId:
          sizingSet.party?.partyId || '',

        firmName:
          sizingSet.party?.partyName || '',

        orderFirmName:
          sizingSet.order?.supplier?.partyName || '',

        sizingPartyId:
          sizingSet.sizingUnit?.party?.partyId || '',

        sizingName:
          sizingSet.sizingUnit?.party?.partyName || sizingSet.sizingUnit?.sizingName || '',

        quality:
          sizingSet.quality || '',

        lasa:
          sizingSet.lasa || '',

        cone:
          sizingSet.cone ?? '',

        sizingCount:
          sizingSet.sizingCount ?? '',

        setType: ['SPLIT_SET', 'MULTIPLE_TYPE'].includes(sizingSet.setType) ? sizingSet.setType : 'REGULAR_SET',

        countId:
          sizingSet.count?.countId || '',

        tickitId:
          sizingSet.tickit?.tickitId || '',

        status:
          sizingSet.status || 'OPEN'

      });

      setRemarks(sizingSet.remark || '');
      setOrderQualityOptions(normalizeQualityOptions([
        sizingSet.quality || sizingSet.order?.quality
      ]));
      setTaraPartRows(parseTaraPartDetails(sizingSet.taraPartDetails).map(row => ({
        ...row,
        orderId: row.orderId || sizingSet.order?.orderId || '',
        orderNo: row.orderNo || sizingSet.order?.orderNo || '',
        partyId: row.partyId || sizingSet.party?.partyId || sizingSet.order?.party?.partyId || '',
        partyName: row.partyName || sizingSet.party?.partyName || sizingSet.order?.party?.partyName || '',
        quality: row.quality || sizingSet.quality || sizingSet.order?.quality || '',
        lasa: row.lasa || sizingSet.lasa || sizingSet.order?.lasa || '',
        countId: row.countId || sizingSet.count?.countId || '',
      })));
      setMultipleTypeRows(parseMultipleTypeDetails(sizingSet.multipleTypeDetails));


      /*
       * Existing allocation rows
       * are read-only.
       */
      const lines =
        Array.isArray(
          sizingSet.yarnLines
        )
          ? sizingSet.yarnLines
              .slice()
              .sort(
                (a, b) =>
                  (a.srNo || 0) -
                  (b.srNo || 0)
              )
              .map(line => ({

                key:
                  `line-${
                    line.yarnLineId ||
                    Math.random()
                  }`,

                serialLabel:
                  line.serialLabel ||
                  (
                    line.yarnInward
                      ?.yarnInwardId
                      ? `YIn ${line.yarnInward.yarnInwardId}`
                      : '-'
                  ),

                sourceLabel:
                  line.sourceLabel ||
                  line.sourceFrom ||
                  '-',

                origin:
                  /rewind/i.test(`${line.serialLabel || ''} ${line.sourceLabel || ''} ${line.sourceFrom || ''}`)
                    ? 'rewinding'
                    : /dye/i.test(`${line.serialLabel || ''} ${line.sourceLabel || ''} ${line.sourceFrom || ''}`)
                      ? 'dyeing'
                      : '',

                /*
                 * Persisted issue type.
                 * Backend stores this in freshWinding.
                 */
                type:
                  String(
                    line.freshWinding ||
                    line.type ||
                    'FRESH'
                  ).toUpperCase(),

                freshWinding:
                  String(
                    line.freshWinding ||
                    line.type ||
                    'FRESH'
                  ),

                countId:
                  line.count?.countId ||
                  line.countId ||
                  '',

                countName:
                  line.count?.countName ||
                  line.countName ||
                  '',

                tickitId:
                  line.tickit?.tickitId ||
                  line.tickitId ||
                  '',

                tickitName:
                  line.tickit?.tickitName ||
                  line.tickitName ||
                  '',

                /*
                 * If backend already has
                 * availableBags, use it.
                 *
                 * Otherwise fall back to
                 * the allocated quantity.
                 */
                availableBags:
                  line.availableBags ??
                  line.bags ??
                  0,

                givenBags:
                  line.givenBags ??
                  line.bags ??
                  0,

                cones:
                  line.cones ?? 0,

                conePerBag:
                  line.conePerBag ?? null,

                weightPerBag:
                  line.weightPerBag ?? '',

                weightKg:
                  line.weightKg ?? 0,

                inwardDate:
                  line.inwardDate || '',

                yarnInwardId:
                  line.yarnInward?.yarnInwardId ||
                  line.yarnInwardId ||
                  '',

                sizingInwardId:
                  line.sizingInward?.sizingInwardId ||
                  line.sizingInwardId ||
                  '',

                sourceType:
                  line.sourceType ||
                  (
                    line.sizingInwardId
                      ? 'sizingIn'
                      : 'yarnIn'
                  ),

                readOnly: true

              }))
          : [];


      setYarnLines(
        lines
      );

      setEditorOpen(true);

      await fetchGatePassLots();

    };


  /* =========================================================
     ORDER CHANGE
  ========================================================= */

  const applyQualitySelection = (qualityValue, options = orderQualityOptions) => {
    const option = options.find(item => item.key === String(qualityValue || '').trim().toLowerCase());
    const optionIndex = options.findIndex(item => item.key === option?.key);
    setHeader(prev => ({
      ...prev,
      quality: option?.value || qualityValue || '',
      lasa: option?.lasa ?? '',
      countId: option?.countId || prev.countId,
      setNo: !editingSet && options.length > 1 && optionIndex >= 0
        ? `SET-${String(prev.orderNo.match(/\d+/)?.[0] || prev.setNo.match(/\d+/)?.[0] || '').padStart(2, '0')}${String.fromCharCode(65 + optionIndex)}`
        : prev.setNo
    }));

    setTaraPartRows(prev => prev.map(row => row.countId || !option?.countId
      ? row
      : { ...row, countId: option.countId }));

    if (option?.tara || option?.part) {
      setTaraPartRows(prev => prev.map((row, index) => index === 0
        ? { ...row, tara: option.tara || row.tara, part: option.part || row.part }
        : row));
    }
  };

  const handleTaraRowOrderChange = async (rowId, orderNo) => {
    const selectedOrder = openOrders.find(order => String(order.orderNo) === String(orderNo));
    if (!orderNo) {
      setTaraPartRows(prev => prev.map(row => row.id === rowId ? {
        ...row,
        orderId: '',
        orderNo: '',
        partyId: '',
        partyName: '',
        quality: '',
        lasa: '',
        countId: '',
      } : row));
      return;
    }

    setTaraPartRows(prev => prev.map(row => row.id === rowId ? {
      ...row,
      orderId: selectedOrder?.orderId || '',
      orderNo,
      partyId: selectedOrder?.party?.partyId || '',
      partyName: selectedOrder?.party?.partyName || '',
      quality: selectedOrder?.quality || '',
      lasa: selectedOrder?.lasa || '',
      countId: selectedOrder?.count?.countId || '',
    } : row));

    try {
      const details = await api.fabricOrderDetails.getByOrderNo(orderNo);
      setTaraPartRows(prev => prev.map(row => row.id === rowId && row.orderNo === orderNo ? {
        ...row,
        orderId: details.orderId || selectedOrder?.orderId || '',
        orderNo: details.orderNo || orderNo,
        partyId: details.partyId || selectedOrder?.party?.partyId || '',
        partyName: details.customerName || selectedOrder?.party?.partyName || '',
        quality: details.quality || selectedOrder?.quality || '',
        lasa: details.lasa || selectedOrder?.lasa || '',
        countId: details.countId || selectedOrder?.count?.countId || '',
      } : row));
    } catch (error) {
      if (!selectedOrder) addToast(error.message || `Could not load order ${orderNo}`, 'error');
    }
  };

  const handleTaraRowPartyChange = (rowId, partyId) => {
    const party = parties.find(item => String(item.partyId) === String(partyId));
    setTaraPartRows(prev => prev.map(row => row.id === rowId ? {
      ...row,
      partyId: party?.partyId || '',
      partyName: party?.partyName || '',
    } : row));
  };

  const handleOrderChange = async orderNo => {
    setOrderYarnInwards([]);
    setHeader(prev => ({
      ...prev,
      orderNo,
      orderId: '',
      partyId: '',
      firmName: '',
      orderFirmName: '',
      quality: '',
      lasa: '',
      cone: '',
      countId: '',
      tickitId: ''
    }));
    setOrderQualityOptions([]);

    if (!orderNo) return;

    setLoadingOrderDetails(true);
    try {
      const details = await api.fabricOrderDetails.getByOrderNo(orderNo);
      const order = openOrders.find(item => item.orderNo?.trim().toLowerCase() === orderNo.trim().toLowerCase());
      const resolvedOrderId = details.orderId || order?.orderId;
      if (resolvedOrderId) {
        try {
          const inwardRows = await api.yarnInward.getByOrder(resolvedOrderId);
          setOrderYarnInwards(Array.isArray(inwardRows) ? inwardRows : []);
        } catch {
          setOrderYarnInwards([]);
        }
      }
      const rawQualityRows = details.qualities
        || details.lineItems
        || details.items
        || details.orderLines
        || order?.qualities
        || order?.lineItems
        || order?.items
        || order?.orderLines
        || (details.quality ? [details] : []);
      const options = normalizeQualityOptions(rawQualityRows);
      setOrderQualityOptions(options);
      setHeader(prev => ({
        ...prev,
        orderNo: details.orderNo || orderNo,
        orderId: details.orderId || '',
        partyId: details.partyId || '',
        firmName: details.customerName || '',
        orderFirmName: details.supplierName || details.firmName || order?.supplier?.partyName || '',
        quality: details.quality || prev.quality,
        lasa: details.lasa || prev.lasa,
        cone: details.cone ?? prev.cone,
        countId: details.countId ?? order?.count?.countId ?? '',
        tickitId: details.tickitId ?? order?.tickit?.tickitId ?? ''
      }));
      setTaraPartRows(prev => prev.map(row => row.orderNo ? row : ({
        ...row,
        orderId: details.orderId || '',
        orderNo: details.orderNo || orderNo,
        partyId: details.partyId || '',
        partyName: details.customerName || '',
        quality: details.quality || '',
        lasa: details.lasa || '',
        countId: row.countId || details.countId || '',
      })));
      if (options.length === 1) applyQualitySelection(options[0].value, options);
      addToast(`Order ${details.orderNo || orderNo} details loaded`, 'info');
    } catch (err) {
      const local = openOrders.find(item => item.orderNo?.trim().toLowerCase() === orderNo.trim().toLowerCase());
      if (local) {
        if (local.orderId) {
          try {
            const inwardRows = await api.yarnInward.getByOrder(local.orderId);
            setOrderYarnInwards(Array.isArray(inwardRows) ? inwardRows : []);
          } catch {
            setOrderYarnInwards([]);
          }
        }
        const options = normalizeQualityOptions([
          local.quality
            ? { ...local, quality: local.quality, countId: local.count?.countId }
            : null
        ]);
        setOrderQualityOptions(options);
        setHeader(prev => ({
          ...prev,
          orderId: local.orderId || '',
          partyId: local.party?.partyId || '',
          firmName: local.party?.partyName || '',
          orderFirmName: local.supplier?.partyName || '',
          quality: local.quality || '',
          lasa: local.lasa || '',
          countId: local.count?.countId || '',
          tickitId: local.tickit?.tickitId || ''
        }));
        setTaraPartRows(prev => prev.map(row => row.orderNo ? row : ({
          ...row,
          orderId: local.orderId || '',
          orderNo: local.orderNo || orderNo,
          partyId: local.party?.partyId || '',
          partyName: local.party?.partyName || '',
          quality: local.quality || '',
          lasa: local.lasa || '',
          countId: row.countId || local.count?.countId || '',
        })));
        if (options.length === 1) applyQualitySelection(options[0].value, options);
      } else {
        addToast(err.message || 'Could not load order details', 'error');
      }
    } finally {
      setLoadingOrderDetails(false);
    }
  };


  /* =========================================================
     ISSUE ROW KEY
  ========================================================= */

  const getIssueRowKey =
    (
      sourceType,
      id
    ) =>
      `${sourceType}-${id}`;


  /* =========================================================
     CALCULATE ALREADY ALLOCATED
     
     This is the important inventory logic.
     
     Example:
     
     Original = 500
     Previous allocation = 400
     
     Remaining = 100
  ========================================================= */

  const buildAllocatedMap =
    useCallback(() => {

      const allocatedMap = {};


      /*
       * =====================================================
       * SAVED SIZING SETS
       * =====================================================
       */

      sizingSets.forEach(set => {

        /*
         * When editing a sizing set,
         * do NOT count its own allocations.
         *
         * Otherwise its own 400 bags would
         * incorrectly reduce its available stock.
         */
        if (
          editingSet &&
          String(
            set.sizingSetId
          ) ===
          String(
            editingSet.sizingSetId
          )
        ) {
          return;
        }


        const lines =
          Array.isArray(
            set.yarnLines
          )
            ? set.yarnLines
            : [];


        lines.forEach(line => {

          const quantity =
            Number(
              line.givenBags ??
              line.bags ??
              0
            );


          if (
            !Number.isFinite(
              quantity
            ) ||
            quantity <= 0
          ) {
            return;
          }


          /*
           * YARN INWARD
           */
          if (
            line.yarnInwardId ||
            line.yarnInward?.yarnInwardId
          ) {

            const inwardId =
              line.yarnInwardId ||
              line.yarnInward.yarnInwardId;


            const key =
              getIssueRowKey(
                'yarnIn',
                inwardId
              );


            allocatedMap[key] =
              (
                Number(
                  allocatedMap[key] || 0
                )
              ) + quantity;

          }


          /*
           * SIZING INWARD
           */
          if (
            line.sizingInwardId ||
            line.sizingInward?.sizingInwardId
          ) {

            const inwardId =
              line.sizingInwardId ||
              line.sizingInward.sizingInwardId;


            const key =
              getIssueRowKey(
                'sizingIn',
                inwardId
              );


            allocatedMap[key] =
              (
                Number(
                  allocatedMap[key] || 0
                )
              ) + quantity;

          }

        });

      });


      /*
       * =====================================================
       * CURRENT UNSAVED ALLOCATION
       *
       * This prevents the user from opening Issue Yarn
       * twice and issuing the same quantity twice before
       * saving the sizing set.
       * =====================================================
       */

      yarnLines.forEach(line => {

        const quantity =
          Number(
            line.givenBags ??
            line.bags ??
            0
          );


        if (
          !Number.isFinite(
            quantity
          ) ||
          quantity <= 0
        ) {
          return;
        }


        if (
          line.yarnInwardId
        ) {

          const key =
            getIssueRowKey(
              'yarnIn',
              line.yarnInwardId
            );


          allocatedMap[key] =
            (
              Number(
                allocatedMap[key] || 0
              )
            ) + quantity;

        }


        if (
          line.sizingInwardId
        ) {

          const key =
            getIssueRowKey(
              'sizingIn',
              line.sizingInwardId
            );


          allocatedMap[key] =
            (
              Number(
                allocatedMap[key] || 0
              )
            ) + quantity;

        }

      });


      return allocatedMap;

    }, [
      sizingSets,
      editingSet,
      yarnLines
    ]);


  /* =========================================================
     FETCH ISSUE YARN
  ========================================================= */

  const fetchIssueRows =
    useCallback(async () => {

      setLoadingIssueRows(true);

      try {

        /*
         * Get current inward records.
         */
        const [
          yarnResult,
          sizingResult,
          dyeingReceiptResult,
          dyeingInventoryLinksResult,
          rewindingIssueResult,
          rewindingInventoryLinksResult
        ] =
          await Promise.allSettled([

            api.yarnInward.getAll(),

            api.sizingYarnInward.getAll(),

            api.yarnReceiveDyeing.getAll(),

            api.yarnReceiveDyeing.getInventoryLinks(),

            api.rewindingIssues.getAll(),

            api.rewindingYarnReceive.getInventoryLinks()

          ]);

        const activeDyeingReceiptIds = new Set(
          dyeingReceiptResult.status === 'fulfilled'
            ? dyeingReceiptResult.value.map(receipt => String(receipt.yarnReceiveDyeingId))
            : []
        );
        const dyeingInventoryIds = new Set(
          dyeingInventoryLinksResult.status === 'fulfilled'
            ? dyeingInventoryLinksResult.value.map(link => String(link.inventoryYarnInwardId))
            : []
        );
        const activeDyeingInventoryIds = new Set(
          dyeingInventoryLinksResult.status === 'fulfilled'
            ? dyeingInventoryLinksResult.value
                .filter(link => link.active)
                .map(link => String(link.inventoryYarnInwardId))
            : []
        );
        const activeRewindingGetpasses = new Set(
          rewindingIssueResult.status === 'fulfilled'
            ? rewindingIssueResult.value.map(issue => String(issue.getpassNo || '').trim().toLowerCase())
            : []
        );
        const rewindingInventoryIds = new Set(
          rewindingInventoryLinksResult.status === 'fulfilled'
            ? rewindingInventoryLinksResult.value.map(link => String(link.inventoryYarnInwardId))
            : []
        );
        const activeRewindingInventoryIds = new Set(
          rewindingInventoryLinksResult.status === 'fulfilled'
            ? rewindingInventoryLinksResult.value
                .filter(link => link.active)
                .map(link => String(link.inventoryYarnInwardId))
            : []
        );

        if (dyeingReceiptResult.status === 'rejected') {
          addToast('Could not verify dyeing receipts for Issue Yarn', 'error');
        }
        if (dyeingInventoryLinksResult.status === 'rejected') {
          addToast('Could not verify dyeing inventory for Issue Yarn', 'error');
        }
        if (rewindingIssueResult.status === 'rejected') {
          addToast('Could not verify rewinding issues for Issue Yarn', 'error');
        }
        if (rewindingInventoryLinksResult.status === 'rejected') {
          addToast('Could not verify rewinding inventory for Issue Yarn', 'error');
        }


        /*
         * Get all already allocated quantities.
         */
        const allocatedMap =
          buildAllocatedMap();


        /* ===================================================
           YARN INWARD
        =================================================== */

        const yarnRows = (

          yarnResult.status ===
          'fulfilled'
            ? yarnResult.value
            : []

        )
          .map(
            (item, index) => {

              const rowId =
                item.yarnInwardId ??
                index + 1;


              const key =
                getIssueRowKey(
                  'yarnIn',
                  rowId
                );


              const originalBags =
                Number(
                  item.originalBags ?? item.bags ?? 0
                );

              const currentAvailableBags =
                Number(
                  item.bags ?? 0
                );

              // Yarn Inward API already returns the CURRENT stock.
              // Do not subtract persisted sizing-set allocations again.
              const remainingBags =
                Math.max(
                  0,
                  currentAvailableBags
                );
              const origin = getYarnInwardOrigin(item);
              const originLabel = origin === 'dyeing' ? 'Dyeing' : origin === 'rewinding' ? 'Rewinding' : origin === 'weavingRemainder' ? 'Weaving remainder' : '';


              /*
               * Fully consumed.
               *
               * DO NOT SHOW IT.
               */
              if (
                remainingBags <= 0
              ) {
                return null;
              }


              return {

                key,

                sourceType:
                  'yarnIn',

                origin,

                sourceLabel:
                  origin === 'weavingRemainder' ? 'YARN REMAINDER' : 'FRESH',

                type:
                  origin === 'weavingRemainder' ? 'RETURNED' : 'FRESH',

                serialLabel:
                  `${originLabel ? `${originLabel} · ` : ''}${item.sourceGatepassNo ? `${item.sourceGatepassNo} · ` : ''}${item.billNo || `YIn ${rowId}`}`,

                id:
                  rowId,

                countId:
                  item.count?.countId ||
                  item.countId ||
                  yarnCounts.find(count => String(count.countName || '').trim().toLowerCase() === String(item.countName || item.count?.countName || '').trim().toLowerCase())?.countId ||
                  '',

                countName:
                  item.count?.countName ||
                  item.countName ||
                  '',

                tickitId:
                  item.tickit?.tickitId ||
                  item.tickitId ||
                  '',

                tickitName:
                  item.tickit?.tickitName ||
                  item.tickitName ||
                  '',

                bags:
                  originalBags,

                currentAvailableBags:
                  currentAvailableBags,

                remainingBags:
                  remainingBags,

                conePerBag:
                  origin === 'weavingRemainder' ? 0 : item.conePerBag == null ? null : Number(item.conePerBag),

                availableCones:
                  Number(item.yCone ?? 0),

                weightPerBag:
                  origin === 'weavingRemainder' ? 1 : Number(
                    item.weightPerBag ?? (
                      (item.originalWeightKg && item.originalBags)
                        ? (Number(item.originalWeightKg) / Number(item.originalBags))
                        : (
                            item.weightKg && item.bags
                              ? (Number(item.weightKg) / Number(item.bags))
                              : 0
                          )
                    )
                  ),

                weightKg:
                  Number(item.weightKg ?? 0),

                inwardDate:
                  item.inwardDate ||
                  '',

                billNo:
                  item.billNo || '',

                setNo:
                  item.sourceSetNo || '-',

                remark2:
                  item.remark2 || '',

                sourceFrom:
                  'Warehouse',

                freshWinding:
                  'Fresh',

                checked:
                  false,

                issueBags:
                  '',

                issueCones:
                  Number(item.yCone ?? 0),


              };

            }
          )
          .filter(Boolean)
          .filter(row => {
            const inwardId = String(row.id);
            if (row.origin === 'dyeing') {
              const receiptId = String(row.billNo.match(/-DYED-(\d+)$/i)?.[1] || '');
              return dyeingInventoryIds.has(inwardId)
                && activeDyeingInventoryIds.has(inwardId)
                && receiptId !== ''
                && activeDyeingReceiptIds.has(receiptId);
            }

            if (row.origin === 'rewinding') {
              const getpassNo = String(row.remark2 || '')
                .match(/Rewound yarn received from\s+(.+)$/i)?.[1]
                ?.trim()
                .toLowerCase()
                || String(row.billNo || '').replace(/-\d+$/, '').trim().toLowerCase();
              return rewindingInventoryIds.has(inwardId)
                && activeRewindingInventoryIds.has(inwardId)
                && Boolean(getpassNo && activeRewindingGetpasses.has(getpassNo));
            }

            if (dyeingInventoryIds.has(inwardId)) {
              return activeDyeingInventoryIds.has(inwardId);
            }
            if (rewindingInventoryIds.has(inwardId)) {
              return activeRewindingInventoryIds.has(inwardId);
            }

            return true;
          });


        /* ===================================================
           SIZING INWARD
        =================================================== */

        const sizingRows = (

          sizingResult.status ===
          'fulfilled'
            ? sizingResult.value
            : []

        )
          .map(
            (item, index) => {

              const rowId =
                item.sizingInwardId ??
                index + 1;


              const key =
                getIssueRowKey(
                  'sizingIn',
                  rowId
                );


              // Sizing-yarn inward records store current remaining stock.
              // The backend deducts bags when this source is issued, so do
              // not subtract the persisted allocation map a second time.
              const originalBags = Number(item.bags ?? 0);
              const remainingBags = Math.max(0, originalBags);
              const remarkCones = item.remark?.match(/Cones Returned:\s*([^|]+)/i)?.[1];
              const issuedConesMatch = item.remark?.match(/Issued:\s*([\d.]+)\s*bags?\s*\/\s*([\d.]+)\s*cones/i);
              const availableCones = item.conesReturned != null
                ? Number(item.conesReturned)
                : Number(remarkCones || 0);
              const conesPerBag = item.conesPerBag != null
                ? Number(item.conesPerBag)
                : issuedConesMatch && Number(issuedConesMatch[1]) > 0
                  ? Number(issuedConesMatch[2]) / Number(issuedConesMatch[1])
                  : null;
              const sizingType = item.itemType || item.remark?.split(' | ')[0] || '';
              const isFullBag = sizingType.trim().toLowerCase() === 'full bag';


              /*
               * Fully consumed.
               */
              if (
                remainingBags <= 0
              ) {
                return null;
              }


              return {

                key,

                sourceType:
                  'sizingIn',

                origin: 'sizing',

                sourceLabel:
                  isFullBag ? 'FRESH' : 'RETURNED',

                type:
                  isFullBag ? 'FRESH' : 'RETURNED',

                serialLabel:
                  `SIn ${rowId}`,

                id:
                  rowId,

                countId:
                  item.count?.countId ||
                  item.countId ||
                  yarnCounts.find(count => String(count.countName || '').trim().toLowerCase() === String(item.countName || item.count?.countName || '').trim().toLowerCase())?.countId ||
                  '',

                countName:
                  item.count?.countName ||
                  item.countName ||
                  '',

                tickitId:
                  item.tickit?.tickitId ||
                  item.tickitId ||
                  '',

                tickitName:
                  item.tickit?.tickitName ||
                  item.tickitName ||
                  '',

                bags:
                  originalBags,

                remainingBags:
                  remainingBags,

                conePerBag:
                  conesPerBag,

                availableCones:
                  availableCones,

                sizingType:
                  sizingType,

                weightPerBag:
                  Number(
                    item.weightPerBag ?? (
                      (item.weightKg && item.bags)
                        ? (item.weightKg / item.bags)
                        : 0
                    )
                  ),

                weightKg:
                  Number(
                    item.weightKg ?? 0
                  ),

                inwardDate:
                  item.inwardDate ||
                  '',

                sourceFrom:
                  'Sizing',

                freshWinding:
                  'Fresh',

                checked:
                  false,

                issueBags:
                  '',

                issueCones:
                  availableCones,

                weightPerBag:
                  Number(
                    item.weightPerBag ?? (
                      (item.weightKg && originalBags)
                        ? (item.weightKg / originalBags)
                        : 0
                    )
                  )

              };

            }
          )
          .filter(Boolean);


        /*
         * ===================================================
         * SORT
         * ===================================================
         */

        const sortedRows = sortIssueStockRows([...yarnRows, ...sizingRows]);


        setIssueRows(
          sortedRows.filter(row => !excludedIssueKeys.includes(row.key))
        );


      } catch (err) {

        addToast(
          err.message ||
            'Failed to load issue yarn records',
          'error'
        );

      } finally {

        setLoadingIssueRows(false);

      }

    }, [
      addToast,
      buildAllocatedMap,
      excludedIssueKeys
    ]);


  /* =========================================================
     OPEN ISSUE YARN
  ========================================================= */

  const openIssueYarnSelection =
    async () => {

      setIssueSearch('');

      setIssueTypeFilter(
        'all'
      );

      // Stock can change in Yarn Inward or another sizing set while this
      // editor remains mounted, so never reuse stale picker quantities.
      await fetchIssueRows();

      setIssueModalOpen(true);

    };


  /* =========================================================
     TOGGLE ISSUE ROW
  ========================================================= */

  const toggleIssueRow =
    (
      rowKey,
      checked
    ) => {

      setIssueRows(prev =>
        prev.map(row => {

          if (
            row.key !== rowKey
          ) {
            return row;
          }


          return {

            ...row,

            checked,

            /*
             * When selected, automatically
             * give all available bags.
             */
            issueBags:
              checked
                ? String(
                    Number(
                      row.remainingBags ||
                      0
                    )
                  )
                : '',

            issueCones: checked
              ? String(Number(row.remainingBags || 0) * Number(row.conePerBag || 0))
              : '',

            // keep weightPerBag available for display / calc
            weightPerBag: row.weightPerBag ?? 0,

            // When auto-selecting, precompute weight = issueBags * weightPerBag
            weightKg:
              (checked
                ? Number(row.remainingBags || 0) * (Number(row.weightPerBag || 0))
                : 0),

            type:
              'FRESH',

            freshWinding:
              'Fresh'

          };

        })
      );

    };


  /* =========================================================
     UPDATE GIVEN BAGS
  ========================================================= */

  const updateIssueRowBag =
    (
      rowKey,
      value
    ) => {

      setIssueRows(prev =>
        prev.map(row => {

          if (
            row.key !== rowKey
          ) {
            return row;
          }


          /*
           * Empty input.
           */
          if (
            value === ''
          ) {

            return {

              ...row,

              issueBags: '',

              issueCones: '',

              weightKg:
                0,

              type:
                'FRESH',

              freshWinding:
                'Fresh'

            };

          }


          const parsed =
            Number(value);


          const available =
            Number(
              row.remainingBags || 0
            );


          /*
           * Never allow:
           *
           * Given > Available
           */
          const safeValue =
            Math.min(
              Math.max(
                0,
                Number.isFinite(parsed)
                  ? parsed
                  : 0
              ),
              available
            );


          return {

            ...row,

            issueBags:
              String(
                safeValue
              ),

            // Cones follow the issued bag quantity for this yarn lot.
            issueCones: String(
              safeValue * Number(row.conePerBag || 0)
            ),

            type:
              'FRESH',

            freshWinding:
              'Fresh',

            // Weight is always: Given Bags × Weight Per Bag
            weightKg:
              safeValue * Number(row.weightPerBag || 0)

          };

        })
      );

    };


  /* =========================================================
     UPDATE CONES

     Cone quantity is independent of weight.
     Weight = Given Bags × Weight Per Bag
  ========================================================= */

  const updateIssueRowCone =
    (
      rowKey,
      value
    ) => {

      setIssueRows(prev =>
        prev.map(row => {

          if (row.key !== rowKey) {
            return row;
          }

          const givenBags =
            Number(row.issueBags || 0);

          if (value === '') {
            return {
              ...row,
              issueCones: '',
              weightKg: givenBags * Number(row.weightPerBag || 0)
            };
          }

          const parsed = Number(value);
          const safeCones =
            Math.max(
              0,
              Number.isFinite(parsed) ? parsed : 0
            );

          return {
            ...row,
            issueCones: String(safeCones),
            // Cone quantity does not affect weight.
            // Weight is always: Given Bags × Weight Per Bag
            weightKg: givenBags * Number(row.weightPerBag || 0)
          };

        })
      );

    };


  /* =========================================================
     ISSUE DONE
  ========================================================= */

  const handleIssueDone =
    () => {

      const selected =
        issueRows.filter(
          row => row.checked
        );


      if (
        selected.length === 0
      ) {

        addToast(
          'Select at least one inward record before clicking Done',
          'error'
        );

        return;

      }


      /*
       * Validate each selected quantity.
       */
      const invalid =
        selected.find(row => {

          const qty =
            Number(
              row.issueBags ?? 0
            );


          const available =
            Number(
              row.remainingBags ?? 0
            );


          return (

            !Number.isFinite(
              qty
            )

            ||

            qty <= 0

            ||

            qty > available

          );

        });


      if (invalid) {

        addToast(
          `Enter a valid bag quantity for ${invalid.serialLabel}. Available bags: ${invalid.remainingBags}`,
          'error'
        );

        return;

      }


      /*
       * Create read-only allocation rows.
       */
      const selectedRows =
        selected.map(
          (row, index) => {

            const issuedQuantity =
              Number(
                row.issueBags ||
                0
              );

            const issuedCones =
              Number(row.issueCones || 0);

            // Weight is always: Given Bags × Weight Per Bag
            const issuedWeight =
              issuedQuantity * Number(row.weightPerBag || 0);

            return {

            key:
              `line-${Date.now()}-${index}-${Math.random()
                .toString(36)
                .slice(2, 7)}`,

            /*
             * ISSUE YARN DISPLAY
             */
            serialLabel:
              row.serialLabel ||
              '-',

            sourceLabel:
              row.sourceLabel ||
              '-',

            type:
              'FRESH',

            countId:
              row.countId ||
              '',

            countName:
              row.countName ||
              '',

            tickitId:
              row.tickitId ||
              '',

            tickitName:
              row.tickitName ||
              '',

            /*
             * Available BEFORE this issue.
             */
            availableBags:
              Number(
                row.remainingBags ||
                0
              ),

            /*
             * Actual quantity issued.
             */
            givenBags:
              Number(
                row.issueBags ||
                0
              ),

            cones:
              issuedQuantity * Number(row.conePerBag || 0),

            conePerBag:
              row.conePerBag ?? null,

            weightPerBag:
              row.weightPerBag ?? null,

            weightKg:
              issuedWeight,

            inwardDate:
              row.inwardDate ||
              '',

            sourceType:
              row.sourceType,

            sourceId:
              row.id,

            /*
             * Backend relation.
             */
            yarnInwardId:
              row.sourceType ===
              'yarnIn'
                ? row.id
                : '',

            sizingInwardId:
              row.sourceType ===
              'sizingIn'
                ? row.id
                : '',

            /*
             * Always read-only.
             */
            readOnly:
              true,

            /*
             * Keep the same value used by the backend.
             */
            freshWinding:
              'Fresh'

          };

          }
        );


      /*
       * ADD to existing allocation rows.
       *
       * Do NOT replace them.
       */
      setYarnLines(
        prev => [
          ...prev,
          ...selectedRows
        ]
      );

      const fullyIssuedKeys = selected
        .filter(row => Number(row.issueBags || 0) >= Number(row.remainingBags || 0))
        .map(row => row.key);

      setExcludedIssueKeys(prev => [
        ...new Set([
          ...prev,
          ...fullyIssuedKeys
        ])
      ]);


      /*
       * Remove selected rows
       * from current Issue Yarn list.
       */
      setIssueRows(prev => prev
        .filter(row => !fullyIssuedKeys.includes(row.key))
        .map(row => {
          const issued = selected.find(selectedRow => selectedRow.key === row.key);
          if (!issued) return row;

          const remainingBags = Number(row.remainingBags || 0) - Number(issued.issueBags || 0);
          return {
            ...row,
            checked: false,
            issueBags: '',
            issueCones: 0,
            remainingBags: Math.max(0, remainingBags),
            bags: Math.max(0, remainingBags)
          };
        })
      );


      setIssueModalOpen(
        false
      );


      addToast(
        `${selectedRows.length} yarn issue record(s) added to allocation`,
        'success'
      );

    };


  /* =========================================================
     FILTER ISSUE ROWS
  ========================================================= */

  const filteredIssueRows =
    issueRows.filter(row => {

      const searchText =
        issueSearch
          .toLowerCase()
          .trim();


      const matchesSearch =
        !searchText ||

        [
          row.serialLabel,
          row.sourceLabel,
          row.countName,
          row.tickitName,
          row.inwardDate
        ]
          .join(' ')
          .toLowerCase()
          .includes(
            searchText
          );


      return (
        matchesSearch
      );

    });


  /* =========================================================
     VALIDATE NUMBERS
  ========================================================= */

  const validateNumbers =
    () => {
      if (!header.setType) {
        addToast('Set Type is required', 'error');
        return false;
      }

      if (header.setType === 'MULTIPLE_TYPE') {
        if (!issuedCountOptions.length) {
          addToast('Issue Yarn first; Multiple Type counts must come from allocated yarn', 'error');
          return false;
        }
        if (multipleTypeRows.length < 2) {
          addToast('Multiple Type needs at least two yarn count rows', 'error');
          return false;
        }
        const seenCompositions = new Set();
        for (let i = 0; i < multipleTypeRows.length; i++) {
          const row = multipleTypeRows[i];
          const ratio = Number(row.ratio);
          if (!row.countId) {
            addToast(`Multiple Type row #${i + 1}: select a yarn count`, 'error');
            return false;
          }
          if (!issuedCountIds.has(String(row.countId))) {
            addToast(`Multiple Type row #${i + 1}: this count was not issued through Issue Yarn`, 'error');
            return false;
          }
          if (!Number.isInteger(ratio) || ratio <= 0) {
            addToast(`Multiple Type row #${i + 1}: ratio must be a positive whole number`, 'error');
            return false;
          }
          const key = `${row.countId}:${row.tickitId || ''}`;
          if (seenCompositions.has(key)) {
            addToast('The same Count and Tickit combination appears more than once. Combine its ratio into one row.', 'error');
            return false;
          }
          seenCompositions.add(key);
        }
      } else if (!header.countId) {
        addToast('Yarn Count is required', 'error');
        return false;
      }

      const selectedQuality = header.quality.trim().toLowerCase();
      if (yarnLines.some(line => {
        const lineQuality = String(line.quality || line.qualityName || '').trim().toLowerCase();
        return lineQuality && lineQuality !== selectedQuality;
      })) {
        addToast('All allocated yarn rows must use the selected quality', 'error');
        return false;
      }

      if (header.setType !== 'MULTIPLE_TYPE' && !(netConeWeight > 0)) {
        addToast('Allocate Yarn Inward bags with a valid weight and cone count to calculate Net Cone Weight', 'error');
        return false;
      }

      if (header.setType === 'MULTIPLE_TYPE') {
        const countIds = [...new Set(multipleTypeRows.map(row => String(row.countId || '')).filter(Boolean))];
        for (const countId of countIds) {
          if (!(netConeWeightForCount(countId) > 0)) {
            const countName = yarnCounts.find(count => String(count.countId) === countId)?.countName || `Count ${countId}`;
            addToast(`Allocate Issue Yarn for ${countName} with a valid weight and cones-per-bag value`, 'error');
            return false;
          }
        }
      }

      for (let i = 0; i < taraPartCalculations.length; i++) {
        const row = taraPartCalculations[i];
        if (header.setType === 'MULTIPLE_TYPE' && !issuedCountIds.has(String(row.countId || ''))) {
          addToast(`Tara / Part row #${i + 1}: select a count issued through Issue Yarn`, 'error');
          return false;
        }
        if (header.setType === 'MULTIPLE_TYPE' && !multiplePatternCountIds.has(String(row.countId || ''))) {
          addToast(`Tara / Part row #${i + 1}: select a count included in the repeating pattern`, 'error');
          return false;
        }
        if (header.setType === 'MULTIPLE_TYPE' && !row.countNumber) {
          addToast(`Tara / Part row #${i + 1}: selected count is unavailable in Yarn Count Master`, 'error');
          return false;
        }
        if (header.setType === 'MULTIPLE_TYPE' && !(row.netConeWeight > 0)) {
          const countName = yarnCounts.find(count => String(count.countId) === String(row.countId))?.countName || `Count ${row.countId}`;
          addToast(`Tara / Part row #${i + 1}: no Net Cone Weight is available from Issue Yarn for ${countName}`, 'error');
          return false;
        }
        if (!Number.isInteger(Number(row.tara)) || Number(row.tara) <= 0) {
          addToast(`Pass ${i + 1}: Tara must be a positive integer`, 'error');
          return false;
        }
        if (!Number.isInteger(Number(row.part)) || Number(row.part) <= 0) {
          addToast(`Pass ${i + 1}: Part must be a positive integer`, 'error');
          return false;
        }
        if (!(Number(row.usedMeasure) > 0)) {
          addToast(`Pass ${i + 1}: Used Measure per Part must be greater than zero`, 'error');
          return false;
        }
      }

      for (
        let i = 0;
        i < yarnLines.length;
        i++
      ) {

        const line =
          yarnLines[i];


        if (
          Number(
            line.givenBags ??
            line.bags ??
            0
          ) < 0
        ) {

          addToast(
            `Row #${i + 1}: Bags cannot be negative`,
            'error'
          );

          return false;

        }


        if (
          Number(
            line.cones || 0
          ) < 0
        ) {

          addToast(
            `Row #${i + 1}: Cone cannot be negative`,
            'error'
          );

          return false;

        }


        if (
          Number(
            line.weightKg || 0
          ) < 0
        ) {

          addToast(
            `Row #${i + 1}: Weight cannot be negative`,
            'error'
          );

          return false;

        }

      }


      return true;

    };


  /* =========================================================
     REMOVE ALLOCATED YARN ROW
  ========================================================= */

  const removeAllocatedYarn = (lineKey) => {
    setYarnLines(prev =>
      prev.filter(line => line.key !== lineKey)
    );

    addToast(
      'Yarn allocation removed. The bags are available again.',
      'success'
    );
  };


  /* =========================================================
     SUBMIT
  ========================================================= */

  const handleSubmit =
    async (event, confirmed = false) => {

      event.preventDefault();

      /*
       * Set number.
       */
      if (
        !header.setNo ||
        !header.setNo.trim()
      ) {

        addToast(
          'Set number is required',
          'error'
        );

        return;

      }

      if (!header.orderId || !header.orderNo) {
        addToast('Order No is required', 'error');
        return;
      }

      if (!header.quality) {
        addToast('Quality is required', 'error');
        return;
      }


      /*
       * Must have at least one
       * Issue Yarn allocation.
       */
      if (
        yarnLines.length === 0
      ) {

        addToast(
          'Please select at least one yarn record from Issue Yarn',
          'error'
        );

        return;

      }

      if (header.setType === 'MULTIPLE_TYPE') {
        for (let index = 0; index < multipleTypeRows.length; index++) {
          const composition = multipleTypeRows[index];
          const countAllocations = yarnLines.filter(line =>
            getAllocatedLineCountId(line) === String(composition.countId)
            && Number(line.givenBags ?? line.bags ?? 0) > 0
          );
          const hasMatchingAllocation = countAllocations.some(line =>
            !composition.tickitId || getAllocatedLineTickitId(line) === String(composition.tickitId)
          );
          if (!hasMatchingAllocation) {
            const countName = yarnCounts.find(count => String(count.countId) === String(composition.countId))?.countName || `Count row #${index + 1}`;
            const tickitName = tickits.find(ticket => String(ticket.tickitId) === String(composition.tickitId))?.tickitName;
            addToast(countAllocations.length && composition.tickitId
              ? `Issue Yarn for ${countName} with Tickit ${tickitName || composition.tickitId}, or clear the optional Tickit.`
              : `Issue Yarn for ${countName} before saving this Multiple Type set.`, 'error');
            return;
          }
        }
      }


      if (
        !validateNumbers()
      ) {
        return;
      }

      if (!confirmed) {
        setSaveConfirmationOpen(true);
        return;
      }


      /*
       * =====================================================
       * PAYLOAD
       * =====================================================
       */

      const payload = {

        setNo:
          header.setNo.trim(),

        setDate:
          header.setDate,

        outDate:
          header.setDate,

        orderId:
          toNumberOrNull(header.orderId),

        partyId:
          toNumberOrNull(header.partyId),

        sizingPartyId:
          toNumberOrNull(
            header.sizingPartyId
          ),

        quality:
          header.quality || null,

        lasa:
          header.lasa || null,

        cone:
          header.setType === 'MULTIPLE_TYPE' ? null : (netConeWeight > 0 ? netConeWeight : null),

        setType: header.setType,
        countId: header.setType === 'MULTIPLE_TYPE' ? null : toNumberOrNull(header.countId),
        multipleTypeDetails: header.setType === 'MULTIPLE_TYPE'
          ? JSON.stringify(multipleTypeRows.map((row, index) => ({
            rowNo: index + 1,
            countId: toNumberOrNull(row.countId),
            tickitId: toNumberOrNull(row.tickitId),
            ratio: Number(row.ratio),
            sizingCount: row.sizingCount || null,
            allocatedEnds: row.allocatedEnds,
            issuedWeightKg: row.issuedWeightKg,
            returnedWeightKg: row.returnedWeightKg,
            netYarnConsumedKg: row.netYarnConsumedKg,
          })))
          : null,
        sizingCount: header.sizingCount || null,
        // Split Set total ends are the sum of every Tara × Part row.
        totalEnds: toNumberOrNull(taraPartTotals.totalEnds),
        sizingMeters: toNumberOrNull(taraPartTotals.sizingMeter),
        taraPartDetails: JSON.stringify(taraPartCalculations.map(row => ({
          rowNo: row.rowNo,
          orderId: hasRowSpecificDetails ? toNumberOrNull(row.orderId) : null,
          orderNo: hasRowSpecificDetails ? row.orderNo : null,
          partyId: hasRowSpecificDetails ? toNumberOrNull(row.partyId) : null,
          partyName: hasRowSpecificDetails ? row.partyName : null,
          quality: hasRowSpecificDetails ? row.quality : null,
          lasa: hasRowSpecificDetails ? row.lasa : null,
          countId: hasCountSpecificDetails ? toNumberOrNull(row.countId) : null,
          measureType: hasCountSpecificDetails ? row.measureType : null,
          netConeWeight: row.netConeWeight,
          startingMeasure: row.startingMeasure,
          tara: toNumberOrNull(row.tara),
          part: toNumberOrNull(row.part),
          totalEnds: row.totalEnds,
          availableMeasurePerPart: row.availableMeasurePerPart,
          usedMeasure: row.usedMeasure,
          remainingMeasure: row.remainingMeasure,
          sizingOutputMeters: row.sizingOutputMeters,
        }))),

        /*
         * Count and Tickit are taken from the selected
         * Yarn Inward / Sizing Inward line.
         *
         * Do not send the header IDs here because the
         * header can contain a stale/manual ID.
         */
        tickitId:
          null,

        /*
         * Total allocated bags.
         */
        bags:
          totals.bags ||
          null,

        /*
         * Total weight.
         */
        weightKg:
          totals.weightKg ||
          null,

        status:
          header.status ||
          'OPEN',


        /*
         * =================================================
         * YARN LINES
         *
         * IMPORTANT:
         *
         * givenBags is converted to backend "bags".
         *
         * The UI can call it Given Bags,
         * but backend receives bags.
         * =================================================
         */

        yarnLines:
          yarnLines.map(
            (line, index) => ({

              srNo:
                index + 1,

              countId:
                toNumberOrNull(
                  line.countId
                ),

              tickitId:
                toNumberOrNull(
                  line.tickitId
                ),

              /*
               * ACTUAL ALLOCATED QUANTITY
               */
              bags:
                toNumberOrNull(
                  line.givenBags ??
                  line.bags
                ),

              /*
               * Existing backend field.
               */
              cones:
                toNumberOrNull(
                  line.cones
                ),

              weightKg:
                toNumberOrNull(
                  line.weightKg
                ),

              weightPerBag:
                toNumberOrNull(
                  line.weightPerBag
                ),

              sourceFrom:
                line.sourceType === 'sizingIn'
                  ? 'Sizing'
                  : line.sourceType === 'yarnIn'
                    ? 'Yarn In'
                    : (line.sourceLabel || line.sourceFrom || null),

              freshWinding:
                line.type === 'USED'
                  ? 'Used'
                  : (
                    line.freshWinding ||
                    'Fresh'
                  ),

              remark:
                line.remark
                  ? line.remark.trim()
                  : null,

              /*
               * Yarn Inward relation.
               */
              yarnInwardId:
                toNumberOrNull(
                  line.yarnInwardId
                ),

              /*
               * Sizing Inward relation.
               *
               * If your backend DTO does not yet
               * have this field, add it there.
               */
              sizingInwardId:
                toNumberOrNull(
                  line.sizingInwardId
                )

            })
          )

      };


      setSaving(true);


      try {

        if (
          editingSet
        ) {

          await api.sizingSets.update(
            editingSet.sizingSetId,
            payload
          );


          addToast(
            'Sizing set updated successfully',
            'success'
          );

        } else {

          await api.sizingSets.create(
            payload
          );


          addToast(
            'Sizing set created successfully',
            'success'
          );

        }


        /*
         * Close editor.
         */
        setEditorOpen(false);

        setEditingSet(null);

        setYarnLines([]);


        /*
         * Reload saved data.
         */
        await fetchSizingSets();


      } catch (err) {

        addToast(
          err.message ||
            'Error saving sizing set',
          'error'
        );

      } finally {

        setSaving(false);

      }

    };


  /* =========================================================
     DELETE
  ========================================================= */

  const handleDelete =
    async sizingSet => {

      if (!sizingSet) {
        return;
      }


      const confirmed =
        window.confirm(
          `Are you sure you want to delete Sizing Set ${sizingSet.setNo}?`
        );


      if (!confirmed) {
        return;
      }


      try {

        await api.sizingSets.delete(
          sizingSet.sizingSetId
        );


        addToast(
          `Sizing set ${sizingSet.setNo} deleted`,
          'success'
        );


        await fetchSizingSets();


      } catch (err) {

        addToast(
          err.message ||
            'Failed to delete sizing set',
          'error'
        );

      }

    };


  /* =========================================================
     EDITOR VIEW
  ========================================================= */

  if (editorOpen) {

    return (
      <>
        {/* ===================================================
            ISSUE YARN MODAL
        =================================================== */}

        <IssueYarnPickerModal
          isOpen={issueModalOpen}
          onClose={() => setIssueModalOpen(false)}
          rows={filteredIssueRows}
          loading={loadingIssueRows}
          search={issueSearch}
          onSearchChange={setIssueSearch}
          sourceFilter={issueTypeFilter}
          onSourceFilterChange={setIssueTypeFilter}
          onToggle={toggleIssueRow}
          onBagsChange={updateIssueRowBag}
          onConesChange={updateIssueRowCone}
          onDone={handleIssueDone}
          showConeDetails
          showSizingType
        />

        <Modal
          isOpen={saveConfirmationOpen}
          onClose={() => setSaveConfirmationOpen(false)}
          title="Confirm Sizing Set"
        >
          <div style={{ display: 'grid', gap: 10 }}>
            <div><strong>Set No:</strong> {header.setNo || '-'}</div>
            <div><strong>Order No:</strong> {header.orderNo || '-'}</div>
            <div><strong>Sizing Unit:</strong> {header.sizingName || sizingParties.find(party => String(party.partyId) === String(header.sizingPartyId))?.partyName || '-'}</div>
            <div><strong>Set Type:</strong> {getSizingSetTypeLabel(header.setType)}</div>
            {header.setType === 'MULTIPLE_TYPE' && <div><strong>Repeating Pattern:</strong> {getMultipleTypeSummary(JSON.stringify(multipleTypeRows)) || '-'}</div>}
            <div><strong>Required Tara:</strong> {requiredTara}</div>
            <div><strong>Assigned Cones:</strong> {assignedCones}</div>
            <div style={{
              padding: 10,
              borderRadius: 6,
              color: taraValidation.tone === 'success' ? 'var(--accent-emerald)' : 'var(--accent-amber)',
              background: taraValidation.tone === 'success' ? 'rgba(16, 185, 129, .1)' : 'rgba(245, 158, 11, .1)'
            }}>
              {taraValidation.message}
            </div>
            <p>Are you sure you want to save and confirm this Sizing Set record?</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setSaveConfirmationOpen(false)}>Cancel</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setSaveConfirmationOpen(false);
                  handleSubmit({ preventDefault: () => {} }, true);
                }}
              >
                Confirm &amp; Save
              </button>
            </div>
          </div>
        </Modal>


        {/* ===================================================
            MAIN EDITOR
        =================================================== */}

        <div
          className="content-area"
        >

          <form
            onSubmit={
              handleSubmit
            }
          >

            {/* =================================================
                HEADER CARD
            ================================================= */}

            <div
              className="section-card"
            >

              <div
                className="section-card-header"
              >

                <div
                  className="section-card-title"
                >

                  <Layers
                    size={22}
                    color="var(--primary-blue)"
                  />

                  <div>

                    <h3
                      style={{
                        margin: 0,
                        fontSize:
                          '1.15rem',
                        fontWeight:
                          700
                      }}
                    >
                      {editingSet
                        ? `Edit Sizing Set: ${header.setNo}`
                        : 'Create Sizing Set'}
                    </h3>

                    <span
                      style={{
                        fontSize:
                          '0.8rem',
                        color:
                          'var(--text-muted)'
                      }}
                    >
                      Set metadata & order construction specification
                    </span>

                  </div>

                </div>


                <div
                  className="section-card-actions"
                >

                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={
                      openIssueYarnSelection
                    }
                  >

                    <Package
                      size={16}
                    />

                    <span>
                      Issue Yarn
                    </span>

                  </button>


                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      setEditorOpen(
                        false
                      )
                    }
                  >

                    <ArrowLeft
                      size={16}
                    />

                    <span>
                      Cancel / Back
                    </span>

                  </button>


                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={
                      saving
                    }
                  >

                    {saving ? (

                      <>
                        <Loader2
                          size={16}
                          className="animate-spin"
                        />

                        <span>
                          Saving...
                        </span>
                      </>

                    ) : (

                      <>
                        <CheckCircle2
                          size={16}
                        />

                        <span>
                          {editingSet
                            ? 'Update Sizing Set'
                            : 'Save Sizing Set'}
                        </span>
                      </>

                    )}

                  </button>

                </div>

              </div>


              {/* HEADER FIELDS */}

              <div
                className="form-grid-4"
                style={{
                  marginTop:
                    '12px'
                }}
              >

                {/* SET NO */}

                <div
                  className="form-group"
                >

                  <label>
                    <Hash
                      size={13}
                      color="var(--primary-blue)"
                    />

                    <span>
                      Set No
                    </span>
                  </label>

                  <input
                    type="text"
                    className="form-control"
                    value={
                      header.setNo ?? ''
                    }
                    onChange={e =>
                      updateHeader(
                        'setNo',
                        e.target.value
                      )
                    }
                    style={{
                      fontWeight:
                        600,
                      color:
                        'var(--primary-blue-dark)'
                    }}
                  />

                </div>


                {/* ORDER */}

                <div
                  className="form-group"
                >

                  <label>

                    <FileText
                      size={13}
                      color="var(--primary-blue)"
                    />

                    <span>
                      Order No
                    </span>

                    {loadingOrderDetails && (
                      <Loader2
                        size={13}
                        className="animate-spin"
                        color="var(--primary-blue)"
                      />
                    )}

                  </label>


                  <select
                    className="form-control"
                    value={
                      header.orderNo ?? ''
                    }
                    onChange={e =>
                      handleOrderChange(
                        e.target.value
                      )
                    }
                  >

                    <option value="">
                      -- Select Order --
                    </option>


                    {header.orderNo &&
                      !openOrders.some(
                        o =>
                          o.orderNo ===
                          header.orderNo
                      ) && (

                        <option
                          value={
                            header.orderNo
                          }
                        >
                          {
                            header.orderNo
                          }
                        </option>

                      )}


                    {openOrders.map(
                      order => (

                        <option
                          key={
                            order.orderId
                          }
                          value={
                            order.orderNo
                          }
                        >
                          {
                            order.orderNo
                          }{' '}
                          {
                            order.party
                              ?.partyName
                              ? `(${order.party.partyName})`
                              : ''
                          }
                        </option>

                      )
                    )}

                  </select>

                </div>


                {/* DATE */}

                <div
                  className="form-group"
                >

                  <label>

                    <Calendar
                      size={13}
                      color="var(--primary-blue)"
                    />

                    <span>
                      Date
                    </span>

                  </label>


                  <input
                    type="date"
                    className="form-control"
                    value={
                      header.setDate ?? ''
                    }
                    onChange={e =>
                      updateHeader(
                        'setDate',
                        e.target.value
                      )
                    }
                    required
                  />

                </div>


                {/* PARTY */}

                <div
                  className="form-group"
                >

                  <label>

                    <Building2
                      size={13}
                      color="var(--text-muted)"
                    />

                    <span>
                      Party / Customer
                    </span>

                  </label>


                  <input
                    type="text"
                    className="form-control"
                    value={
                      header.firmName ?? ''
                    }
                    onChange={e =>
                      updateHeader(
                        'firmName',
                        e.target.value
                      )
                    }
                  />

                </div>


                <div className="form-group">
                  <label>Firm Name</label>
                  <input type="text" className="form-control" value={header.orderFirmName || ''} readOnly />
                </div>


                {/* SIZING UNIT */}

                <div className="form-group">
                  <label>Sizing Unit</label>
                  <select
                    className="form-control"
                    value={header.sizingPartyId ?? ''}
                    onChange={e => {
                      setHeader(prev => ({
                        ...prev,
                        sizingPartyId: e.target.value,
                        sizingName: prev.sizingName
                      }));
                    }}
                  >
                    <option value="">-- Select Sizing Unit --</option>
                    {sizingParties.map(party => (
                      <option key={party.partyId} value={party.partyId}>{party.partyName}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Set Type *</label>
                  <select
                    className="form-control"
                    value={header.setType}
                    onChange={e => setHeader(prev => ({
                      ...prev,
                      setType: e.target.value,
                      countId: e.target.value === 'MULTIPLE_TYPE' ? '' : prev.countId,
                      tickitId: e.target.value === 'MULTIPLE_TYPE' ? '' : prev.tickitId,
                    }))}
                    required
                  >
                    <option value="REGULAR_SET">Regular Set</option>
                    <option value="SPLIT_SET">Split Set</option>
                    <option value="MULTIPLE_TYPE">Multiple Type</option>
                  </select>
                </div>

                {header.setType !== 'MULTIPLE_TYPE' && <div className="form-group">
                  <label>Yarn Count *</label>
                  <select
                    className="form-control"
                    value={header.countId}
                    onChange={e => updateHeader('countId', e.target.value)}
                    required
                  >
                    <option value="">-- Select Yarn Count --</option>
                    {yarnCounts.filter(count => count.active !== false).map(count => (
                      <option key={count.countId} value={count.countId}>
                        {count.countName} ({count.countNumber ?? (String(count.countName).match(/\d+(?:\.\d+)?/)?.[0] || '-')})
                      </option>
                    ))}
                  </select>
                  <small style={{ color: 'var(--text-muted)' }}>
                    Count number: {selectedCountNumber || '-'}
                  </small>
                </div>}

                {header.setType === 'MULTIPLE_TYPE' && (
                  <div className="form-group" style={{ marginTop: 4, gridColumn: '1 / -1', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
                      <div>
                        <label style={{ marginBottom: 2 }}>Repeating Yarn Count Pattern *</label>
                        <small style={{ color: 'var(--text-muted)' }}>Only counts allocated through Issue Yarn are available. Row order sets the cycle; each ratio is consecutive threads.</small>
                        {!issuedCountOptions.length && <small style={{ display: 'block', color: 'var(--color-danger)' }}>Allocate yarn with Issue Yarn to enable count selection.</small>}
                      </div>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={addMultipleTypeRow} disabled={!issuedCountOptions.length}>
                        <Plus size={14} /> Add Count
                      </button>
                    </div>

                    <div style={{ border: '1px solid var(--border-color)', borderRadius: 8, overflowX: 'auto', minWidth: 0 }}>
                      <div style={{ minWidth: 760 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '54px minmax(160px, 1.2fr) minmax(160px, 1fr) 150px 100px', gap: 8, padding: '9px 12px', background: 'var(--surface-muted, #f8fafc)', fontSize: '.76rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                        <span>ORDER</span><span>YARN COUNT</span><span>TICKIT (OPTIONAL)</span><span>THREADS / CYCLE</span><span>ACTIONS</span>
                      </div>
                      {multipleTypeRows.map((row, index) => (
                        <div key={row.id} style={{ display: 'grid', gridTemplateColumns: '54px minmax(160px, 1.2fr) minmax(160px, 1fr) 150px 100px', alignItems: 'center', gap: 8, padding: '9px 12px', borderTop: '1px solid var(--border-color)' }}>
                          <strong style={{ textAlign: 'center' }}>{index + 1}</strong>
                          <select className="form-control" value={row.countId} onChange={e => updateMultipleTypeRow(row.id, 'countId', e.target.value)} required disabled={!issuedCountOptions.length}>
                            <option value="">-- Select Issued Count --</option>
                            {issuedCountOptions.map(count => (
                              <option key={count.countId} value={count.countId}>{count.countName} ({count.countNumber ?? (String(count.countName).match(/\d+(?:\.\d+)?/)?.[0] || '-')})</option>
                            ))}
                          </select>
                          <select className="form-control" value={row.tickitId} onChange={e => updateMultipleTypeRow(row.id, 'tickitId', e.target.value)}>
                            <option value="">-- No Tickit --</option>
                            {row.tickitId && !yarnLines.some(line => getAllocatedLineCountId(line) === String(row.countId) && getAllocatedLineTickitId(line) === String(row.tickitId)) && (
                              <option value={row.tickitId}>Selected Tickit (not issued for this count)</option>
                            )}
                            {tickits.filter(ticket => ticket.active !== false && yarnLines.some(line =>
                              Number(line.givenBags ?? line.bags ?? 0) > 0
                              && getAllocatedLineCountId(line) === String(row.countId)
                              && getAllocatedLineTickitId(line) === String(ticket.tickitId)
                            )).map(ticket => (
                              <option key={ticket.tickitId} value={ticket.tickitId}>{ticket.tickitName}{ticket.party?.partyName ? ` · ${ticket.party.partyName}` : ''}</option>
                            ))}
                          </select>
                          <input type="number" className="form-control" min="1" step="1" inputMode="numeric" value={row.ratio} onChange={e => updateMultipleTypeRow(row.id, 'ratio', e.target.value)} required />
                          <div style={{ display: 'flex', justifyContent: 'center', gap: 4 }}>
                            <button type="button" className="btn-icon" onClick={() => moveMultipleTypeRow(index, -1)} disabled={index === 0} title="Move count up" aria-label={`Move count row ${index + 1} up`}><ArrowUp size={14} /></button>
                            <button type="button" className="btn-icon" onClick={() => moveMultipleTypeRow(index, 1)} disabled={index === multipleTypeRows.length - 1} title="Move count down" aria-label={`Move count row ${index + 1} down`}><ArrowDown size={14} /></button>
                            <button type="button" className="btn-icon" onClick={() => removeMultipleTypeRow(row.id)} disabled={multipleTypeRows.length <= 2} title="Remove count row" aria-label={`Remove count row ${index + 1}`}><Trash2 size={14} /></button>
                          </div>
                        </div>
                      ))}
                      </div>
                    </div>

                    <div style={{ marginTop: 12, padding: '12px 14px', border: '1px solid var(--border-color)', borderRadius: 8, background: 'var(--surface-muted, #f8fafc)' }}>
                      <div style={{ fontWeight: 700, marginBottom: 7 }}>One repeating cycle · {multiplePatternLength || 0} threads</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        {multiplePatternParts.length ? multiplePatternParts.map((countName, index) => (
                          <Fragment key={`${countName}-${index}`}>
                            {index > 0 && <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>→</span>}
                            <span className="badge badge-info">{countName}</span>
                          </Fragment>
                        )) : <span style={{ color: 'var(--text-muted)' }}>Choose counts and ratios to preview the thread sequence.</span>}
                        {multiplePatternLength > multiplePatternParts.length && <span style={{ color: 'var(--text-muted)', fontSize: '.82rem' }}>+ {multiplePatternLength - multiplePatternParts.length} more threads</span>}
                        {multiplePatternLength > 0 && <span aria-hidden="true" style={{ color: 'var(--primary-blue)' }}>↻</span>}
                      </div>
                      {selectedCountNumber > 0 && <small style={{ display: 'block', marginTop: 8, color: 'var(--text-muted)' }}>Effective count for measure calculations: {selectedCountNumber.toFixed(2)}</small>}
                    </div>
                  </div>
                )}

                {/* QUALITY */}

                <div
                  className="form-group"
                >

                  <label>

                    <Tag
                      size={13}
                      color="var(--text-muted)"
                    />

                    <span>
                      Quality
                    </span>

                  </label>


                  <input
                    type="text"
                    className="form-control"
                    value={header.quality ?? ''}
                    onChange={e => updateHeader('quality', e.target.value)}
                    required
                  />

                </div>

                {/* LASA */}

                <div className="form-group">
                  <label>Lasa</label>
                  <input
                    type="text"
                    className="form-control"
                    value={header.lasa ?? ''}
                    onChange={e => updateHeader('lasa', e.target.value)}
                  />
                </div>


                {/* NET CONE WEIGHT */}

                <div
                  className="form-group"
                >
                  <label>{header.setType === 'MULTIPLE_TYPE' ? 'Net Cone Weight by Issued Count' : 'Net Cone Weight (Kg)'}</label>
                  <div className="form-control" style={{ background: 'var(--surface-muted)', fontWeight: 600 }}>
                    {header.setType === 'MULTIPLE_TYPE'
                      ? 'Calculated separately per count from Issue Yarn'
                      : netConeWeight > 0 ? netConeWeight.toFixed(6) : 'Calculated from Yarn Inward'}
                  </div>
                  <small className="text-muted">Weight per bag ÷ cones per bag from the selected order or allocations</small>
                </div>

                <div className="form-group">
                  <label>Sizing Count</label>
                  <div className="form-control" style={{ background: 'var(--surface-muted)', fontWeight: 600 }}>
                    {header.sizingCount || 'Pending Inward'}
                  </div>
                </div>

              </div>

            </div>

            <div className="section-card" style={{ marginTop: 20 }}>
              <div className="section-card-header">
                <div className="section-card-title">
                  <Calculator size={20} color="var(--accent-emerald)" />
                  <h3>Tara / Part Details</h3>
                  <span className="badge badge-info">{taraPartRows.length} Rows</span>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={addTaraPartRow}
                  disabled={hasCountSpecificDetails && !taraCountOptions.length}
                >
                  <Plus size={16} /> Add Row
                </button>
              </div>
              <div className="table-responsive" style={{ marginTop: 12 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Pass / Row No</th>
                      {hasCountSpecificDetails && <th>Issued Yarn Count</th>}
                      {hasCountSpecificDetails && <th>Measure Type</th>}
                      {hasRowSpecificDetails && <>
                        <th>Order No</th>
                        <th>Party Name</th>
                        <th>Quality</th>
                        <th>Lasa</th>
                      </>}
                      <th>Tara</th>
                      <th>Part</th>
                      <th>Total Ends</th>
                      {header.setType === 'MULTIPLE_TYPE' && <th>Net Cone Weight (Kg / Cone)</th>}
                      <th>Starting Measure (m)</th>
                      <th>Available Measure / Part (m)</th>
                      <th>Used Measure / Part (m)</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {taraPartCalculations.map(row => (
                      <tr key={row.id}>
                        <td>{row.rowNo}</td>
                        {hasCountSpecificDetails && (
                          <td>
                            <select
                              className="form-control"
                              value={row.countId ?? ''}
                              onChange={e => updateTaraPartRow(row.id, 'countId', e.target.value)}
                              required
                              disabled={!taraCountOptions.length}
                            >
                              <option value="">-- Select Pattern Count --</option>
                              {row.countId && !taraCountOptions.some(count => String(count.countId) === String(row.countId)) && (
                                <option value={row.countId}>
                                  {yarnCounts.find(count => String(count.countId) === String(row.countId))?.countName || `Count ${row.countId}`} (not in pattern)
                                </option>
                              )}
                              {taraCountOptions.map(count => (
                                <option key={count.countId} value={count.countId}>{count.countName}</option>
                              ))}
                            </select>
                          </td>
                        )}
                        {hasCountSpecificDetails && (
                          <td>
                            <select
                              className="form-control"
                              value={row.measureType || 'REGULAR'}
                              onChange={e => updateTaraPartRow(row.id, 'measureType', e.target.value)}
                            >
                              <option value="REGULAR">Regular</option>
                              <option value="SPLIT">Split</option>
                            </select>
                          </td>
                        )}
                        {hasRowSpecificDetails && <>
                          <td>
                            <select
                              className="form-control"
                              value={row.orderNo ?? ''}
                              onChange={e => handleTaraRowOrderChange(row.id, e.target.value)}
                            >
                              <option value="">-- Select Order --</option>
                              {row.orderNo && !openOrders.some(order => String(order.orderNo) === String(row.orderNo)) && (
                                <option value={row.orderNo}>{row.orderNo}</option>
                              )}
                              {openOrders.map(order => (
                                <option key={order.orderId} value={order.orderNo}>
                                  {order.orderNo}{order.party?.partyName ? ` (${order.party.partyName})` : ''}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <select
                              className="form-control"
                              value={row.partyId ?? ''}
                              onChange={e => handleTaraRowPartyChange(row.id, e.target.value)}
                            >
                              <option value="">-- Select Party --</option>
                              {row.partyId && !taraPartyOptions.some(party => String(party.partyId) === String(row.partyId)) && (
                                <option value={row.partyId}>{row.partyName || `Party ${row.partyId}`}</option>
                              )}
                              {taraPartyOptions.map(party => (
                                <option key={party.partyId} value={party.partyId}>{party.partyName}</option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <input
                              className="form-control"
                              value={row.quality ?? ''}
                              onChange={e => updateTaraPartRow(row.id, 'quality', e.target.value)}
                            />
                          </td>
                          <td>
                            <input
                              className="form-control"
                              value={row.lasa ?? ''}
                              onChange={e => updateTaraPartRow(row.id, 'lasa', e.target.value)}
                            />
                          </td>
                        </>}
                        <td>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            className="form-control"
                            value={row.tara}
                            onChange={e => updateTaraPartRow(row.id, 'tara', e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            className="form-control"
                            value={row.part}
                            onChange={e => updateTaraPartRow(row.id, 'part', e.target.value)}
                          />
                        </td>
                        <td>
                          <input className="form-control" value={row.totalEnds ?? ''} readOnly />
                        </td>
                        {header.setType === 'MULTIPLE_TYPE' && (
                          <td>{row.netConeWeight > 0 ? row.netConeWeight.toFixed(6) : 'No matching Issue Yarn'}</td>
                        )}
                        <td>{row.startingMeasure ? row.startingMeasure.toFixed(3) : '0'}</td>
                        <td>
                          <input className="form-control" value={row.availableMeasurePerPart ?? 0} readOnly />
                        </td>
                        <td>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            className="form-control"
                            value={row.usedMeasure ?? ''}
                            onChange={e => updateTaraPartRow(row.id, 'usedMeasure', e.target.value)}
                          />
                        </td>
                        <td>
                          {(hasRowSpecificDetails || hasCountSpecificDetails) && (
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => addTaraPartRow(row.rowNo - 1)}
                              title={`Add a row after row ${row.rowNo}`}
                              aria-label={`Add a row after row ${row.rowNo}`}
                            >
                              <Plus size={16} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ color: 'var(--accent-rose)' }}
                            onClick={() => removeTaraPartRow(row.id)}
                            disabled={taraPartRows.length === 1}
                            title="Delete row"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Summary</th>
                      {hasCountSpecificDetails && <>
                        <th />
                        <th />
                      </>}
                      {hasRowSpecificDetails && <>
                        <th />
                        <th />
                        <th />
                        <th />
                      </>}
                      <th>{summaryTara || ''}</th>
                      <th>{taraPartTotals.totalPart || ''}</th>
                      <th>{taraPartTotals.totalEnds || ''}</th>
                      <th />
                      <th />
                      <th />
                      <th />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: '.8rem', marginTop: 8 }}>
                Starting and remaining measures update reactively. Split Set rows carry remaining measure forward; Multiple Type rows can choose a pattern count and Regular or Split measure handling.
              </div>
            </div>


            {/* =================================================
                YARN ALLOCATION
            ================================================= */}

            <div
              className="section-card"
              style={{
                marginTop: 20
              }}
            >

              <div
                className="section-card-header"
              >

                <div
                  className="section-card-title"
                >

                  <Package
                    size={20}
                    color="var(--primary-blue)"
                  />

                  <div>

                    <h3
                      style={{
                        margin: 0,
                        fontSize:
                          '1.05rem',
                        fontWeight:
                          700
                      }}
                    >
                      Yarn Allocation Records
                    </h3>

                    <span
                      style={{
                        fontSize:
                          '0.8rem',
                        color:
                          'var(--text-muted)'
                      }}
                    >
                      Selected rows from Issue Yarn
                    </span>

                  </div>


                  <span
                    className="badge badge-info"
                    style={{
                      marginLeft: 8
                    }}
                  >
                    {
                      yarnLines.length
                    }{' '}
                    {
                      yarnLines.length ===
                      1
                        ? 'Row'
                        : 'Rows'
                    }
                  </span>

                </div>

              </div>


              {/* ALLOCATION TABLE */}

              <div
                className="table-responsive"
                style={{
                  overflowX:
                    'auto',
                  marginTop:
                    12
                }}
              >

                <table
                  className="data-table"
                >

                  <thead>

                    <tr>

                      <th>
                        Sr No
                      </th>

                      <th>
                        Serial
                      </th>

                      <th>
                        Type
                      </th>

                      <th>
                        Count
                      </th>

                      <th>
                        Tickit
                      </th>

                      <th>
                        Available Bags
                      </th>

                      <th>
                        Given Bags
                      </th>

                      <th>
                        Cone
                      </th>

                      <th>
                        Weight (Kg)
                      </th>

                      <th>
                        Inward Date
                      </th>

                      <th>
                        Action
                      </th>

                    </tr>

                  </thead>


                  <tbody>

                    {yarnLines.length ===
                    0 ? (

                      <tr>

                        <td
                          colSpan="10"
                          style={{
                            textAlign:
                              'center',
                            padding:
                              '35px',
                            color:
                              'var(--text-muted)'
                          }}
                        >

                          <Package
                            size={28}
                            style={{
                              margin:
                                '0 auto 8px',
                              opacity:
                                0.4
                            }}
                          />

                          <div
                            style={{
                              fontWeight:
                                600
                            }}
                          >
                            No Yarn Allocated
                          </div>

                          <div
                            style={{
                              fontSize:
                                '0.8rem',
                              marginTop:
                                4
                            }}
                          >
                            Click "Issue Yarn"
                            and select
                            inward records.
                          </div>

                        </td>

                      </tr>

                    ) : (

                      yarnLines.map(
                        (
                          line,
                          index
                        ) => (

                          <tr
                            key={
                              line.key
                            }
                          >

                            {/* SR NO */}

                            <td
                              style={{
                                textAlign:
                                  'center',
                                fontWeight:
                                  600,
                                color:
                                  'var(--text-muted)'
                              }}
                            >
                              {index + 1}
                            </td>


                            {/* SERIAL */}

                            <td
                              style={{
                                fontWeight:
                                  700,
                                color:
                                  'var(--primary-blue-dark)'
                              }}
                            >
                              {
                                line.serialLabel ||
                                '-'
                              }
                            </td>


                            {/* TYPE */}

                            <td>
                              <span
                                 className="badge"
                                 style={line.origin === 'rewinding'
                                   ? { background: '#ffedd5', color: '#c2410c', border: '1px solid #fdba74' }
                                   : line.origin === 'dyeing'
                                     ? { background: '#e0e7ff', color: '#4338ca', border: '1px solid #a5b4fc' }
                                     : undefined}
                              >
                                {line.origin === 'rewinding'
                                  ? 'REWINDED'
                                  : line.origin === 'dyeing'
                                    ? 'DYED'
                                    : line.type || line.sourceLabel || 'FRESH'}
                              </span>
                            </td>


                            {/* COUNT */}

                            <td>
                              {
                                line.countName ||
                                line.countId ||
                                '-'
                              }
                            </td>


                            {/* TICKIT */}

                            <td>
                              {
                                line.tickitName ||
                                line.tickitId ||
                                '-'
                              }
                            </td>


                            {/* AVAILABLE */}

                            <td
                              style={{
                                textAlign:
                                  'right',
                                fontWeight:
                                  600
                              }}
                            >
                              {
                                line.availableBags ??
                                0
                              }
                            </td>


                            {/* GIVEN */}

                            <td
                              style={{
                                textAlign: 'right',
                                fontWeight: 700,
                                color: 'var(--primary-blue-dark)'
                              }}
                            >
                              {editingAllocationKey === line.key ? (
                                <input
                                  type="number"
                                  min="0"
                                  max={line.availableBags}
                                  step="1"
                                  className="form-control"
                                  value={line.givenBags ?? 0}
                                  onChange={e => updateAllocationLine(line.key, 'givenBags', e.target.value)}
                                  style={{ minWidth: 90, textAlign: 'right' }}
                                />
                              ) : (
                                line.givenBags ?? 0
                              )}
                            </td>


                            {/* CONE */}

                            <td
                              style={{
                                textAlign: 'right',
                                fontWeight: 600
                              }}
                            >
                              {editingAllocationKey === line.key ? (
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  className="form-control"
                                  value={line.cones ?? 0}
                                  onChange={e => updateAllocationLine(line.key, 'cones', e.target.value)}
                                  style={{ minWidth: 90, textAlign: 'right' }}
                                />
                              ) : (
                                Number(line.cones || 0)
                              )}
                            </td>


                            {/* WEIGHT */}

                            <td
                              style={{
                                textAlign:
                                  'right',
                                fontWeight:
                                  600
                              }}
                            >
                              {Number(
                                line.weightKg ||
                                0
                              ).toFixed(
                                2
                              )}
                            </td>


                            {/* DATE */}

                            <td>
                              {
                                line.inwardDate ||
                                '-'
                              }
                            </td>

                            {/* ACTIONS */}
                            <td
                              style={{
                                textAlign: 'center'
                              }}
                            >
                              <div style={{ display: 'inline-flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn-icon"
                                  title={editingAllocationKey === line.key ? 'Done editing allocation' : 'Edit allocation'}
                                  onClick={() => setEditingAllocationKey(current => current === line.key ? null : line.key)}
                                >
                                  {editingAllocationKey === line.key ? <Check size={15} /> : <Edit2 size={15} />}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger"
                                  title="Remove this allocated yarn"
                                  onClick={() => removeAllocatedYarn(line.key)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    padding: '6px 9px'
                                  }}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>

                          </tr>

                        )
                      )

                    )}

                  </tbody>


                  {/* TOTAL */}

                  <tfoot>

                    <tr
                      className="table-totals-row"
                    >

                      <td
                        colSpan="5"
                        style={{
                          textAlign:
                            'right',
                          paddingRight:
                            '16px'
                        }}
                      >
                        TOTAL
                      </td>


                      <td
                        style={{
                          textAlign:
                            'right',
                          fontWeight:
                            700
                        }}
                      >
                        {
                          yarnLines.reduce(
                            (
                              sum,
                              line
                            ) =>
                              sum +
                              Number(
                                line.availableBags ||
                                0
                              ),
                            0
                          )
                        }
                      </td>


                      <td
                        style={{
                          textAlign:
                            'right',
                          fontWeight:
                            700,
                          color:
                            'var(--primary-blue-dark)'
                        }}
                      >
                        {
                          yarnLines.reduce(
                            (
                              sum,
                              line
                            ) =>
                              sum +
                              Number(
                                line.givenBags ||
                                0
                              ),
                            0
                          )
                        }
                      </td>


                      <td
                        style={{
                          textAlign:
                            'right',
                          fontWeight:
                            700
                        }}
                      >
                        {
                          yarnLines.reduce(
                            (sum, line) =>
                              sum + Number(line.cones || 0),
                            0
                          )
                        }
                      </td>


                      <td
                        style={{
                          textAlign:
                            'right',
                          fontWeight:
                            700
                        }}
                      >
                        {
                          yarnLines
                            .reduce(
                              (
                                sum,
                                line
                              ) =>
                                sum +
                                Number(
                                  line.weightKg ||
                                  0
                                ),
                              0
                            )
                            .toFixed(
                              2
                            )
                        }{' '}
                        kg
                      </td>


                      <td />

                    </tr>

                  </tfoot>

                </table>

              </div>

            </div>

            <div className="section-card" style={{ marginTop: 20 }}>
              <div className="section-card-header">
                <div className="section-card-title">
                  <FileText size={20} color="var(--primary-blue)" />
                  <h3>Remarks</h3>
                </div>
              </div>
              <div style={{
                marginTop: 12,
                padding: 10,
                borderRadius: 6,
                color: taraValidation.tone === 'success' ? 'var(--accent-emerald)' : 'var(--accent-amber)',
                background: taraValidation.tone === 'success' ? 'rgba(16, 185, 129, .1)' : 'rgba(245, 158, 11, .1)'
              }}>
                {generatedRemark}
              </div>
              <textarea
                className="form-control"
                rows="6"
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
                style={{ marginTop: 10, width: '100%', minHeight: 140, resize: 'vertical' }}
              />
            </div>

          </form>

        </div>

      </>
    );
  }


  /* =========================================================
     LIST VIEW
  ========================================================= */

  return (

    <div
      className="content-area"
    >

      <div
        className="section-card"
      >

        {/* HEADER */}

        <div
          className="section-card-header"
        >

          <div
            className="section-card-title"
          >

            <Layers
              size={22}
              color="var(--primary-blue)"
            />

            <div>

              <h3
                style={{
                  margin: 0,
                  fontSize:
                    '1.2rem',
                  fontWeight:
                    700
                }}
              >
                Sizing Sets
              </h3>

              <span
                style={{
                  fontSize:
                    '0.8rem',
                  color:
                    'var(--text-muted)'
                }}
              >
                Overview of active sizing batches and allocations
              </span>

            </div>


            <span
              className="badge badge-info"
              style={{
                marginLeft: 8
              }}
            >
              {
                filteredSets.length
              }{' '}
              {
                filteredSets.length ===
                1
                  ? 'Record'
                  : 'Records'
              }
            </span>

          </div>


          <div
            className="section-card-actions"
          >

            <div
              className="search-box"
            >

              <Search
                size={16}
              />

              <input
                type="text"
                placeholder="Search set, order, party..."
                value={
                  search
                }
                onChange={e =>
                  setSearch(
                    e.target.value
                  )
                }
              />

            </div>

            <button
              className="btn btn-primary"
              onClick={openCreateEditor}
            >
              <Plus size={18} />
              <span>New Sizing Set</span>
            </button>
          </div>
        </div>

        {/* LIST TABLE */}

        <div
          className="table-responsive"
        >

          <table
            className="data-table"
          >

            <thead>

              <tr>

                <th>
                  Set No
                </th>

                <th>
                  Date
                </th>

                <th>
                  Order No
                </th>

                <th>
                  Firm / Customer
                </th>

                <th>
                  Quality
                </th>

                <th>
                  Part
                </th>

                <th
                  style={{
                    textAlign:
                      'center'
                  }}
                >
                  Yarn Rows
                </th>

                <th
                  style={{
                    textAlign:
                      'right'
                  }}
                >
                  Total Bags
                </th>

                <th
                  style={{
                    textAlign:
                      'right'
                  }}
                >
                  Total Weight
                </th>

                <th>
                  Status
                </th>

                <th
                  style={{
                    textAlign:
                      'right'
                  }}
                >
                  Actions
                </th>

              </tr>

            </thead>


            <tbody>

              {loadingSets ? (

                <tr>

                  <td
                    colSpan="11"
                    style={{
                      textAlign:
                        'center',
                      padding:
                        '40px'
                    }}
                  >

                    <Loader2
                      size={20}
                      className="animate-spin"
                      style={{
                        margin:
                          '0 auto 8px'
                      }}
                    />

                    Loading sizing sets...

                  </td>

                </tr>

              ) : filteredSets.length ===
                0 ? (

                <tr>

                  <td
                    colSpan="11"
                    style={{
                      textAlign:
                        'center',
                      padding:
                        '48px 24px',
                      color:
                        'var(--text-dim)'
                    }}
                  >

                    <Layers
                      size={36}
                      style={{
                        margin:
                          '0 auto 12px',
                        opacity:
                          0.3
                      }}
                    />

                    <p
                      style={{
                        fontWeight:
                          600,
                        marginBottom:
                          4
                      }}
                    >
                      No Sizing Sets Found
                    </p>

                    <p
                      style={{
                        fontSize:
                          '0.85rem'
                      }}
                    >
                      {
                        search
                          ? 'Try adjusting your search query'
                          : 'Create your first sizing set using the button above'
                      }
                    </p>

                  </td>

                </tr>

              ) : (

                filteredSets.map(
                  item => {

                    const lineCount =
                      Array.isArray(
                        item.yarnLines
                      )
                        ? item.yarnLines.length
                        : 0;


                    const totalLineBags =
                      Array.isArray(
                        item.yarnLines
                      )
                        ? item.yarnLines.reduce(
                            (
                              acc,
                              line
                            ) =>
                              acc +
                              Number(
                                line.givenBags ??
                                line.bags ??
                                0
                              ),
                            0
                          )
                        : Number(
                            item.bags ||
                            0
                          );


                    const totalLineWeight =
                      Array.isArray(
                        item.yarnLines
                      )
                        ? item.yarnLines.reduce(
                            (
                              acc,
                              line
                            ) =>
                              acc +
                              Number(
                                line.weightKg ||
                                0
                              ),
                            0
                          )
                        : Number(
                            item.weightKg ||
                            0
                          );


                    return (

                      <tr
                        key={
                          item.sizingSetId
                        }
                      >

                        <td
                          style={{
                            fontWeight:
                              700,
                            color:
                              'var(--primary-blue-dark)'
                          }}
                        >
                          {
                            item.setNo
                          }
                          <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                            <span className="badge badge-subtle">{getSizingSetTypeLabel(item.setType)}</span>
                            {item.setType === 'MULTIPLE_TYPE' && getMultipleTypeSummary(item.multipleTypeDetails) && (
                              <small style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{getMultipleTypeSummary(item.multipleTypeDetails)}</small>
                            )}
                          </div>
                        </td>


                        <td>
                          {
                            formatDate(
                              item.setDate ||
                              item.outDate
                            ) || '-'
                          }
                        </td>


                        <td
                          style={{
                            fontWeight:
                              600
                          }}
                        >
                          {
                            item.order
                              ?.orderNo ||
                            '-'
                          }
                        </td>


                        <td>
                          {
                            item.party
                              ?.partyName ||
                            item.order
                              ?.party
                              ?.partyName ||
                            '-'
                          }
                        </td>


                        <td>
                          {
                            item.quality ||
                            item.order
                              ?.quality ||
                            '-'
                          }
                        </td>


                        <td>

                          <span
                            className="badge badge-subtle"
                          >
                            {
                              item.partNo ||
                              'Part 1'
                            }
                          </span>

                        </td>


                        <td
                          style={{
                            textAlign:
                              'center'
                          }}
                        >

                          <span
                            className="badge badge-info"
                          >
                            {
                              lineCount
                            }{' '}
                            {
                              lineCount ===
                              1
                                ? 'line'
                                : 'lines'
                            }
                          </span>

                        </td>


                        <td
                          style={{
                            textAlign:
                              'right'
                          }}
                        >
                          {
                            totalLineBags
                          }
                        </td>


                        <td
                          style={{
                            textAlign:
                              'right',
                            fontWeight:
                              600
                          }}
                        >
                          {
                            totalLineWeight >
                            0
                              ? `${totalLineWeight.toFixed(
                                  2
                                )} kg`
                              : '-'
                          }
                        </td>


                        <td>

                          <span
                            className={`badge ${
                              item.status ===
                              'COMPLETED'
                                ? 'badge-success'
                                : 'badge-warning'
                            }`}
                          >
                            {
                              item.status ||
                              'OPEN'
                            }
                          </span>

                        </td>


                        <td
                          style={{
                            textAlign:
                              'right'
                          }}
                        >

                          <div
                            style={{
                              display:
                                'flex',
                              justifyContent:
                                'flex-end',
                              gap: 6
                            }}
                          >

                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => setViewingSet(item)}
                              title="View Sizing Set"
                              aria-label={`View sizing set ${item.setNo}`}
                            >
                              <Eye size={15} />
                            </button>

                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() =>
                                openEditEditor(
                                  item
                                )
                              }
                              title="Edit Sizing Set"
                            >

                              <Edit2
                                size={15}
                              />

                            </button>


                            <button
                              type="button"
                              className="btn-icon"
                              style={{
                                color:
                                  'var(--color-danger)'
                              }}
                              onClick={() =>
                                handleDelete(
                                  item
                                )
                              }
                              title="Delete Sizing Set"
                            >

                              <Trash2
                                size={15}
                              />

                            </button>

                          </div>

                        </td>

                      </tr>

                    );

                  }
                )

              )}

            </tbody>

          </table>

        </div>

      </div>

      <Modal
        isOpen={Boolean(viewingSet)}
        onClose={() => setViewingSet(null)}
        title={`Sizing Set Details${viewingSet?.setNo ? ` - ${viewingSet.setNo}` : ''}`}
        size="lg"
      >
        {viewingSet && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginBottom: 20 }}>
              {[
                ['Set No', viewingSet.setNo],
                ['Date', formatDate(viewingSet.setDate || viewingSet.outDate) || '-'],
                ['Order No', viewingSet.order?.orderNo || '-'],
                ['Set Type', getSizingSetTypeLabel(viewingSet.setType)],
                ['Firm / Customer', viewingSet.party?.partyName || viewingSet.order?.party?.partyName || '-'],
                ['Quality', viewingSet.quality || viewingSet.order?.quality || '-'],
                ['Part No.', viewingSet.partNo || 'Part 1'],
                ['Status', viewingSet.status || 'OPEN'],
                ['Total Bags', (viewingSet.yarnLines || []).reduce(
                  (total, line) => total + Number(line.givenBags ?? line.bags ?? 0),
                  0
                ) || Number(viewingSet.bags || 0)],
                ['Total Weight', `${(viewingSet.yarnLines || []).reduce(
                  (total, line) => total + Number(line.weightKg || 0),
                  0
                ).toFixed(2)} kg`],
                ['Sizing Meters', viewingSet.sizingMeters ?? '-'],
                ['Total Ends', viewingSet.totalEnds ?? '-'],
              ].map(([label, value]) => (
                <div key={label}>
                  <div style={{ color: 'var(--text-muted)', fontSize: '.78rem' }}>{label}</div>
                  <div style={{ fontWeight: 600 }}>{value}</div>
                </div>
              ))}
            </div>

            {viewingSet.setType === 'MULTIPLE_TYPE' && (
              <>
                <h4 style={{ margin: '0 0 10px' }}>Repeating Yarn Count Pattern</h4>
                <div style={{ marginBottom: 10, padding: '10px 12px', borderRadius: 7, background: 'var(--surface-muted, #f8fafc)', color: 'var(--text-main)' }}>
                  <strong>Pattern:</strong> {getMultipleTypeSummary(viewingSet.multipleTypeDetails) || '-'}
                </div>
                <div className="table-responsive" style={{ marginBottom: 20 }}>
                  <table className="data-table">
                    <thead><tr><th>Order</th><th>Yarn Count</th><th>Tickit</th><th>Threads per Cycle</th><th>Sizing Count</th></tr></thead>
                    <tbody>
                      {parseMultipleTypeDetails(viewingSet.multipleTypeDetails).filter(row => row.countId).map((row, index) => (
                        <tr key={`${row.countId}-${row.tickitId}-${index}`}>
                          <td>{index + 1}</td>
                          <td>{yarnCounts.find(count => String(count.countId) === String(row.countId))?.countName || '-'}</td>
                          <td>{tickits.find(ticket => String(ticket.tickitId) === String(row.tickitId))?.tickitName || '-'}</td>
                          <td>{row.ratio}</td>
                          <td>{row.sizingCount ? Number(row.sizingCount).toFixed(2) : '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <h4 style={{ margin: '0 0 10px' }}>Yarn Details</h4>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr><th>#</th><th>Count</th><th>Tickit</th><th>Type</th><th>Bags</th><th>Cones</th><th>Weight (Kg)</th></tr>
                </thead>
                <tbody>
                  {Array.isArray(viewingSet.yarnLines) && viewingSet.yarnLines.length
                    ? viewingSet.yarnLines.map((line, index) => (
                      <tr key={line.sizingSetYarnId || line.yarnLineId || index}>
                        <td>{index + 1}</td>
                        <td>{line.count?.countName || line.countName || '-'}</td>
                        <td>{line.tickit?.tickitName || line.tickitName || '-'}</td>
                        <td>{line.yarnType || line.type || '-'}</td>
                        <td>{line.givenBags ?? line.bags ?? '-'}</td>
                        <td>{line.cones ?? '-'}</td>
                        <td>{line.weightKg ?? '-'}</td>
                      </tr>
                    ))
                    : <tr><td colSpan="7" style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>No yarn rows available.</td></tr>}
                </tbody>
              </table>
            </div>

            <h4 style={{ margin: '20px 0 10px' }}>Tara / Part Details</h4>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pass / Row</th>
                    {viewingSet.setType === 'MULTIPLE_TYPE' && <>
                      <th>Issued Yarn Count</th>
                      <th>Measure Type</th>
                    </>}
                    <th>Order No</th>
                    <th>Party</th>
                    <th>Yarn Count</th>
                    <th>Quality</th>
                    <th>Lasa</th>
                    <th>Tara</th>
                    <th>Part</th>
                    <th>Total Ends</th>
                    <th>Starting Measure (m)</th>
                    <th>Available / Part (m)</th>
                    <th>Used / Part (m)</th>
                    <th>Remaining Measure (m)</th>
                    <th>Sizing Output (m)</th>
                  </tr>
                </thead>
                <tbody>
                  {parseSavedTaraPartRows(viewingSet.taraPartDetails).length
                    ? parseSavedTaraPartRows(viewingSet.taraPartDetails).map((row, index) => {
                      const allocatedCount = (viewingSet.yarnLines || []).find(line =>
                        String(line.count?.countId || line.countId || '') === String(row.countId || '')
                      )?.count?.countName;
                      const setCount = String(viewingSet.count?.countId || '') === String(row.countId || '')
                        ? viewingSet.count?.countName
                        : null;
                      return (
                        <tr key={`${row.rowNo || index}-${row.countId || ''}`}>
                          <td>{row.rowNo ?? index + 1}</td>
                          {viewingSet.setType === 'MULTIPLE_TYPE' && <>
                            <td>{yarnCounts.find(count => String(count.countId) === String(row.countId || ''))?.countName || '-'}</td>
                            <td>{row.measureType === 'SPLIT' ? 'Split' : 'Regular'}</td>
                          </>}
                          <td>{row.orderNo || (String(viewingSet.order?.orderId || '') === String(row.orderId || '') ? viewingSet.order?.orderNo : '') || '-'}</td>
                          <td>{row.partyName || (String(viewingSet.party?.partyId || '') === String(row.partyId || '') ? viewingSet.party?.partyName : '') || '-'}</td>
                          <td>{allocatedCount || setCount || row.countId || '-'}</td>
                          <td>{row.quality || '-'}</td>
                          <td>{row.lasa || '-'}</td>
                          <td>{row.tara ?? '-'}</td>
                          <td>{row.part ?? '-'}</td>
                          <td>{row.totalEnds ?? '-'}</td>
                          <td>{row.startingMeasure ?? '-'}</td>
                          <td>{row.availableMeasurePerPart ?? '-'}</td>
                          <td>{row.usedMeasure ?? '-'}</td>
                          <td>{row.remainingMeasure ?? '-'}</td>
                          <td>{row.sizingOutputMeters ?? '-'}</td>
                        </tr>
                      );
                    })
                    : <tr><td colSpan={viewingSet.setType === 'MULTIPLE_TYPE' ? 16 : 14} style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>No Tara / Part rows were saved for this sizing set.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Modal>

    </div>

  );
};
