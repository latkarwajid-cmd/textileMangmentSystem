import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { Plus, Search, Edit2, Trash2, RotateCcw, Scale, Calculator } from 'lucide-react';
import { Modal } from '../components/Modal';
import { OrderNumberField } from '../components/OrderNumberField';
import { CalculatorInput } from '../components/CalculatorInput';
import { formatDateDDMMYYYY, toISODate, todayISO } from '../utils/dateFormat';

const createEmptyReturnRow = (srNo = 1, countAndTicket = '', countId = '', tickitId = '', itemType = 'Full Bag') => ({
  id: `ret-${Date.now()}-${Math.random()}`,
  srNo,
  itemType,
  countId,
  tickitId,
  countAndTicket,
  bagsReturned: '',
  conesReturned: '',
  returnedWeightKg: '',
  destinationWarehouse: 'Main Raw Yarn Warehouse',
  remark: ''
});

const getReturnRemark = remark => String(remark || '')
  .split(' | ')
  .filter(part => !/^(Full Bag|Kharad)$/i.test(part.trim()))
  .filter(part => !/^(Count & Ticket:|Cones Returned:|Destination:|Issued:|Tare:)/i.test(part.trim()))
  .join(' | ')
  .trim();

const getReturnRemarkField = (remark, field) => (
  String(remark || '').match(new RegExp(`${field}:\\s*([^|]+)`, 'i'))?.[1]?.trim() || ''
);

const getLegacyIssuedValues = remark => {
  const issued = getReturnRemarkField(remark, 'Issued')
    .match(/([\d.]+)\s*bags?\s*\/\s*([\d.]+)\s*cones?\s*\/\s*([\d.]+)\s*kg/i);
  const tare = getReturnRemarkField(remark, 'Tare').match(/([\d.]+)/);
  return {
    issuedBags: issued?.[1] || '',
    issuedCones: issued?.[2] || '',
    issuedGrossWeight: issued?.[3] || '',
    emptyConeTareGrams: tare?.[1] || '60',
  };
};

const getNumericCount = value => {
  const match = String(value ?? '').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
};

const parseMultipleTypeDetails = details => {
  try {
    const rows = Array.isArray(details) ? details : JSON.parse(details || '[]');
    return Array.isArray(rows) ? rows.filter(row => row && row.countId != null) : [];
  } catch {
    return [];
  }
};

const getSavedSizingCountForCount = (details, countId) => {
  const value = parseMultipleTypeDetails(details)
    .find(row => String(row.countId) === String(countId || ''))?.sizingCount;
  return value == null || value === '' ? null : Number(value);
};

const parseTaraPartRows = details => {
  try {
    const rows = Array.isArray(details) ? details : JSON.parse(details || '[]');
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
};

const SIZING_COUNT_CONSTANT = 1693.33;

const getMeasureEndsProduct = (details, totalEnds, fallbackMeasure, setType) => {
  if (setType === 'SPLIT_SET' || setType === 'MULTIPLE_TYPE') {
    try {
      const rows = Array.isArray(details) ? details : JSON.parse(details || '[]');
      if (Array.isArray(rows) && rows.length) {
        const product = rows.reduce((sum, row) => {
          const usedMeasure = Number(row.usedMeasure) || 0;
          const ends = Number(row.totalEnds) || (Number(row.tara) * Number(row.part)) || 0;
          return sum + usedMeasure * ends;
        }, 0);
        if (product > 0) return product;
      }
    } catch {
      // Fall back to the set's aggregate measure for older sizing sets.
    }
  }

  return (Number(fallbackMeasure) || 0) * (Number(totalEnds) || 0);
};

export const SizingYarnInwardView = () => {
  const { currentTab, parties, fabricOrders, tickits, yarnCounts, sizingUnits, yarnStorageLocations, addToast } = useApp();
  const [inwardList, setInwardList] = useState([]);
  const [sizingSets, setSizingSets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [countWarning, setCountWarning] = useState(null);
  const [formData, setFormData] = useState({
    sizingSetId: '1',
    setNo: '',
    setType: 'REGULAR_SET',
    sizingMeasureEndsProduct: '',
    totalEnds: 0,
    taraPartDetails: [],
    multipleTypeDetails: [],
    issuedYarnByCount: [],
    orderNo: '',
    orderId: '',
    sizingId: '',
    inwardDate: todayISO(),
    countId: '',
    tickitId: '',
    partyId: '',
    remark: '',
    reconciliation: { totalIssuedBags: '', emptyConeTareGrams: '60', conesPerBag: '32', issuedGrossWeight: '' },
    balanceReturns: [],
  });

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState(null);

  const fetchInwardList = async () => {
    setLoading(true);
    try {
      const data = await api.sizingYarnInward.getAll();
      setInwardList(Array.isArray(data) ? data : []);
    } catch (err) {
      addToast(err.message || 'Failed to fetch sizing yarn inward entries', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchSizingSets = useCallback(async () => {
    try {
      const data = await api.sizingSets.getAll();
      setSizingSets(Array.isArray(data) ? data.filter(set => set.status !== 'DELETED') : []);
    } catch {
      // Keep the currently loaded options if the refresh fails.
    }
  }, []);

  useEffect(() => {
    fetchInwardList();
  }, []);

  useEffect(() => {
    if (currentTab === 'sizing-yarn-inward') fetchSizingSets();
  }, [currentTab, fetchSizingSets]);

  const openCreateModal = () => {
    setEditingItem(null);
    setCountWarning(null);
    setFormData({
      sizingSetId: '1',
      setNo: '',
      setType: 'REGULAR_SET',
      sizingMeasureEndsProduct: '',
      totalEnds: 0,
      taraPartDetails: [],
      multipleTypeDetails: [],
      issuedYarnByCount: [],
      orderNo: '',
      orderId: '',
      sizingId: sizingUnits.length > 0 ? sizingUnits[0].sizingId : '',
      inwardDate: todayISO(),
      countId: yarnCounts.length > 0 ? yarnCounts[0].countId : '',
      tickitId: tickits.length > 0 ? tickits[0].tickitId : '',
      partyId: parties.length > 0 ? parties[0].partyId : '',
      remark: '',
      reconciliation: { totalIssuedBags: '', emptyConeTareGrams: '60', conesPerBag: '32', issuedGrossWeight: '' },
      balanceReturns: [createEmptyReturnRow(1)],
    });
    setIsModalOpen(true);
  };

  const openEditModal = async (item) => {
    setEditingItem(item);
    setCountWarning(null);
    const legacyIssued = getLegacyIssuedValues(item.remark);
    let lookup = {};
    if (item.sizingSet?.sizingSetId) {
      try {
        lookup = await api.sizingSets.getInwardLookup(item.sizingSet.sizingSetId);
      } catch {
        // Existing inward details still load if the set lookup is unavailable.
      }
    }
    setFormData({
      sizingSetId: item.sizingSet?.sizingSetId || '1',
      setNo: item.sizingSet?.setNo || '',
      setType: lookup?.setType || item.sizingSet?.setType || 'REGULAR_SET',
      sizingMeasureEndsProduct: getMeasureEndsProduct(
        lookup?.taraPartDetails ?? item.sizingSet?.taraPartDetails,
        lookup?.totalEnds ?? item.sizingSet?.totalEnds,
        lookup?.sizingMeters ?? item.sizingSet?.sizingMeters ?? item.sizingSet?.sizingMtr,
        lookup?.setType || item.sizingSet?.setType
      ),
      totalEnds: lookup?.totalEnds ?? item.sizingSet?.totalEnds ?? 0,
      taraPartDetails: lookup?.taraPartDetails ?? item.sizingSet?.taraPartDetails ?? [],
      multipleTypeDetails: parseMultipleTypeDetails(lookup?.multipleTypeDetails ?? item.sizingSet?.multipleTypeDetails),
      issuedYarnByCount: lookup?.issuedYarnByCount || [],
      orderNo: item.order?.orderNo || '',
      orderId: item.order?.orderId || '',
      sizingId: item.sizingUnit?.sizingId || '',
      inwardDate: toISODate(item.inwardDate) || todayISO(),
      countId: item.count?.countId || '',
      tickitId: item.tickit?.tickitId || '',
      partyId: item.party?.partyId || '',
      remark: getReturnRemark(item.remark),
      reconciliation: {
        totalIssuedBags: item.issuedBags ?? legacyIssued.issuedBags,
        emptyConeTareGrams: item.emptyConeTareGrams ?? legacyIssued.emptyConeTareGrams,
        conesPerBag: item.conesPerBag ?? (
          Number(legacyIssued.issuedBags) > 0
            ? String(Number(legacyIssued.issuedCones) / Number(legacyIssued.issuedBags))
            : '32'
        ),
        issuedGrossWeight: item.issuedGrossWeight ?? legacyIssued.issuedGrossWeight,
      },
      balanceReturns: [createEmptyReturnRow(
        1,
        item.countAndTicket || getReturnRemarkField(item.remark, 'Count & Ticket'),
        item.count?.countId || '',
        item.tickit?.tickitId || '',
        item.itemType || item.remark?.split(' | ')[0] || 'Full Bag'
      )].map(row => ({
        ...row,
        bagsReturned: item.bags ?? '',
        conesReturned: (item.conesReturned ?? getReturnRemarkField(item.remark, 'Cones Returned')) || '',
        returnedWeightKg: item.weightKg ?? '',
        destinationWarehouse: item.destinationWarehouse || getReturnRemarkField(item.remark, 'Destination') || 'Main Raw Yarn Warehouse',
        countAndTicket: item.countAndTicket || getReturnRemarkField(item.remark, 'Count & Ticket'),
        remark: getReturnRemark(item.remark),
      })),
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e, allowCountMismatch = false) => {
    e?.preventDefault();
    try {
      const returnRows = formData.balanceReturns?.filter(row => row.returnedWeightKg || row.bagsReturned || row.conesReturned) || [];
      if (!returnRows.length) {
        addToast('Enter returned bags, cones, or weight in a return row before saving', 'error');
        return;
      }
      if (formData.setType === 'MULTIPLE_TYPE' && returnRows.some(row => !row.countId)) {
        addToast('Select the yarn count for every return row in a Multiple Type set', 'error');
        return;
      }
      const issuedBags = Number(formData.reconciliation?.totalIssuedBags) || 0;
      const returnedBags = reconciliationSummary.returnedBags;
      if (returnedBags > issuedBags) {
        addToast(`Returned bags cannot exceed issued bags (${issuedBags})`, 'error');
        return;
      }
      const incompleteReturnWeight = returnRows.some(row =>
        (row.bagsReturned !== '' && row.bagsReturned != null
          || row.conesReturned !== '' && row.conesReturned != null)
        && (row.returnedWeightKg === '' || row.returnedWeightKg == null)
      );
      if (incompleteReturnWeight) {
        addToast('Enter Returned Wt (Kg) for each return row with bags or cones before saving', 'error');
        return;
      }
      const countCalculationsReady = formData.setType === 'MULTIPLE_TYPE'
        ? multipleSizingCounts.length > 0 && multipleSizingCounts.every(item => item.sizingCount != null)
        : calculatedSizingCount != null;
      if (!countCalculationsReady) {
        addToast(formData.setType === 'MULTIPLE_TYPE'
          ? 'Enter Tara / Part used measures for every pattern count and return weights to calculate each Sizing Count'
          : 'Enter the return weight to calculate Sizing Count before saving', 'error');
        return;
      }
      if (!allowCountMismatch) {
        if (formData.setType === 'MULTIPLE_TYPE') {
          const mismatches = multipleSizingCounts.map(item => {
            const selectedCount = getNumericCount(item.countName);
            return selectedCount == null || Math.abs(item.sizingCount - selectedCount) <= 0.5
              ? null
              : { countName: item.countName, selectedCount, calculatedCount: item.sizingCount, difference: Math.abs(item.sizingCount - selectedCount) };
          }).filter(Boolean);
          if (mismatches.length) {
            setCountWarning({ multiple: true, mismatches });
            return;
          }
        } else {
          const calculatedCount = calculatedSizingCount;
          const selectedCount = getNumericCount(yarnCounts.find(count => String(count.countId) === String(formData.countId))?.countName);
          if (calculatedCount !== null && selectedCount !== null && Math.abs(calculatedCount - selectedCount) > 0.5) {
            setCountWarning({ selectedCount, calculatedCount, difference: Math.abs(calculatedCount - selectedCount) });
            return;
          }
        }
      }
      setCountWarning(null);
      const rowsToSave = returnRows;
      const multipleTypeDetailsToSave = formData.setType === 'MULTIPLE_TYPE'
        ? multiplePatternRows.map(patternRow => {
          const result = multipleSizingCounts.find(item => String(item.countId) === String(patternRow.countId));
          return {
            ...patternRow,
            sizingCount: result?.sizingCount?.toFixed(2) ?? null,
            allocatedEnds: result?.allocatedEnds ?? null,
            issuedWeightKg: result?.issuedWeight ?? null,
            returnedWeightKg: result?.returnedWeight ?? null,
            netYarnConsumedKg: result?.netYarnConsumed ?? null,
          };
        })
        : null;
      let availableTickits = tickits;
      try {
        const latestTickits = await api.tickits.getAll();
        if (Array.isArray(latestTickits)) availableTickits = latestTickits;
      } catch {
        // Use the already loaded master list if refreshing it fails.
      }
      const validTickitIds = new Set(availableTickits.map(tickit => String(tickit.tickitId)));
      const submittedTickitIds = rowsToSave.map(row => row.tickitId || formData.tickitId).filter(Boolean);
      const missingTickitIds = [...new Set(submittedTickitIds.map(String).filter(id => !validTickitIds.has(id)))];
      if (missingTickitIds.length) {
        addToast(`Tickit ${missingTickitIds.join(', ')} is missing from Tickits Master. Saving the return without that Tickit link.`, 'warning');
      }
      const makePayload = row => {
        const requestedTickitId = row.tickitId || formData.tickitId;
        const validTickitId = requestedTickitId && validTickitIds.has(String(requestedTickitId))
          ? Number(requestedTickitId)
          : null;
        return ({
        sizingSetId: formData.sizingSetId ? Number(formData.sizingSetId) : null,
        orderNo: formData.orderNo || null,
        orderId: formData.orderId ? Number(formData.orderId) : null,
        sizingId: formData.sizingId ? Number(formData.sizingId) : null,
        inwardDate: formData.inwardDate,
        countId: row.countId ? Number(row.countId) : (formData.setType === 'MULTIPLE_TYPE' ? null : (formData.countId ? Number(formData.countId) : null)),
        tickitId: validTickitId,
        partyId: formData.partyId ? Number(formData.partyId) : null,
        bags: row.bagsReturned ? Number(row.bagsReturned) : null,
        weightKg: row.returnedWeightKg ? Number(row.returnedWeightKg) : null,
        itemType: row.itemType || null,
        conesReturned: row.conesReturned ? Number(row.conesReturned) : null,
        conesPerBag: formData.reconciliation.conesPerBag ? Number(formData.reconciliation.conesPerBag) : null,
        destinationWarehouse: row.destinationWarehouse || null,
        countAndTicket: row.countAndTicket || null,
        issuedBags: formData.reconciliation.totalIssuedBags ? Number(formData.reconciliation.totalIssuedBags) : null,
        issuedCones: reconciliationSummary.issuedCones ? Number(reconciliationSummary.issuedCones) : null,
        issuedGrossWeight: formData.reconciliation.issuedGrossWeight ? Number(formData.reconciliation.issuedGrossWeight) : null,
        emptyConeTareGrams: formData.reconciliation.emptyConeTareGrams ? Number(formData.reconciliation.emptyConeTareGrams) : null,
        netYarnConsumedKg: reconciliationSummary.consumed,
        sizingCount: sizingCountForSave?.toFixed(2) || null,
        multipleTypeDetails: multipleTypeDetailsToSave ? JSON.stringify(multipleTypeDetailsToSave) : null,
        remark: row.remark || formData.remark || null,
      });
      };

      if (editingItem) {
        await api.sizingYarnInward.update(editingItem.sizingInwardId, makePayload(rowsToSave[0]));
        addToast('Sizing Yarn Inward updated successfully', 'success');
      } else {
        // Each create also updates its linked Sizing Set. Save rows in order
        // so concurrent transactions do not lock the same sizing_sets row.
        for (const row of rowsToSave) {
          await api.sizingYarnInward.create(makePayload(row));
        }
        addToast('Sizing Yarn Inward recorded successfully', 'success');
      }
      setIsModalOpen(false);
      fetchInwardList();
    } catch (err) {
      addToast(err.message || 'Error saving transaction', 'error');
    }
  };

  const handleOrderChange = orderNo => {
    const order = fabricOrders.find(item => item.orderNo?.trim().toLowerCase() === orderNo.trim().toLowerCase());
    setFormData(prev => ({
      ...prev,
      orderNo,
      orderId: order?.orderId || '',
      countId: order?.count?.countId || '',
      tickitId: order?.tickit?.tickitId || '',
      partyId: order?.party?.partyId || '',
    }));
  };
  const selectedOrder = fabricOrders.find(order => String(order.orderId) === String(formData.orderId));

  const handleSizingSetChange = async sizingSetId => {
    setCountWarning(null);
    const selectedSet = sizingSets.find(set => String(set.sizingSetId) === String(sizingSetId));
    if (!sizingSetId) {
      setFormData(prev => ({ ...prev, sizingSetId: '', setNo: '', sizingMeasureEndsProduct: '' }));
      return;
    }
    try {
      const lookup = await api.sizingSets.getInwardLookup(sizingSetId);
      const set = selectedSet || {};
      const order = set.order || {};
      const party = set.party || order.party || {};
      const count = set.count || order.count || {};
      const tickit = set.tickit || order.tickit || {};
      setFormData(prev => ({
        ...prev,
        sizingSetId,
        setNo: lookup?.setNo || set.setNo || '',
        setType: lookup?.setType || set.setType || 'REGULAR_SET',
        sizingMeasureEndsProduct: getMeasureEndsProduct(
          lookup?.taraPartDetails ?? set.taraPartDetails,
          lookup?.totalEnds ?? set.totalEnds,
          lookup?.sizingMeters ?? set.sizingMeters ?? set.sizingMtr,
          lookup?.setType ?? set.setType
        ),
        totalEnds: lookup?.totalEnds ?? set.totalEnds ?? 0,
        taraPartDetails: lookup?.taraPartDetails ?? set.taraPartDetails ?? [],
        multipleTypeDetails: parseMultipleTypeDetails(lookup?.multipleTypeDetails ?? set.multipleTypeDetails),
        issuedYarnByCount: Array.isArray(lookup?.issuedYarnByCount) ? lookup.issuedYarnByCount : [],
        orderNo: lookup?.orderNo || order.orderNo || prev.orderNo,
        orderId: lookup?.orderId || order.orderId || prev.orderId,
        sizingId: lookup?.sizingId || set.sizingUnit?.sizingId || prev.sizingId,
        partyId: lookup?.partyId || party.partyId || prev.partyId,
        countId: lookup?.countId || count.countId || prev.countId,
        tickitId: lookup?.tickitId || tickit.tickitId || prev.tickitId,
        reconciliation: { ...prev.reconciliation, totalIssuedBags: lookup?.issuedBags || prev.reconciliation.totalIssuedBags, issuedGrossWeight: lookup?.issuedWeightKg || prev.reconciliation.issuedGrossWeight },
        balanceReturns: (prev.balanceReturns?.length ? prev.balanceReturns : [createEmptyReturnRow(1)]).map(row => ({
          ...row,
          countId: lookup?.countId || count.countId || row.countId,
          tickitId: lookup?.tickitId || tickit.tickitId || row.tickitId,
          countAndTicket: lookup?.countAndTicket || row.countAndTicket,
          bagsReturned: '',
          conesReturned: '',
          returnedWeightKg: '',
        }))
      }));
    } catch {
      addToast('Could not load sizing set details', 'error');
    }
  };

  const updateReturnRow = (id, field, value) => {
    setCountWarning(null);
    return setFormData(prev => {
      if (field !== 'bagsReturned') return { ...prev, balanceReturns: prev.balanceReturns.map(row => row.id === id ? { ...row, [field]: value } : row) };
      const issuedBags = Number(prev.reconciliation?.totalIssuedBags) || 0;
      const otherReturnedBags = prev.balanceReturns.reduce((sum, row) => row.id === id ? sum : sum + (Number(row.bagsReturned) || 0), 0);
      const maxForRow = Math.max(0, issuedBags - otherReturnedBags);
      const numericValue = value === '' ? '' : Math.min(Math.max(Number(value) || 0, 0), maxForRow).toString();
      return { ...prev, balanceReturns: prev.balanceReturns.map(row => row.id === id ? { ...row, bagsReturned: numericValue } : row) };
    });
  };
  const updateReturnCount = (rowId, countId) => {
    const selected = multipleReturnCountOptions.find(option => String(option.countId) === String(countId));
    setCountWarning(null);
    setFormData(prev => ({
      ...prev,
      balanceReturns: prev.balanceReturns.map(row => row.id === rowId ? {
        ...row,
        countId: selected?.countId || '',
        tickitId: selected?.tickitId || '',
        countAndTicket: selected?.label || '',
      } : row),
    }));
  };
  const addReturnRow = () => setFormData(prev => {
    const rows = prev.balanceReturns || [];
    const previousRow = rows[rows.length - 1];
    const nextRow = createEmptyReturnRow(
      rows.length + 1,
      previousRow?.countAndTicket || '',
      previousRow?.countId || prev.countId,
      previousRow?.tickitId || prev.tickitId
    );
    return { ...prev, balanceReturns: [...rows, nextRow] };
  });
  const removeReturnRow = id => setFormData(prev => ({ ...prev, balanceReturns: prev.balanceReturns.length === 1 ? [createEmptyReturnRow(1, '', prev.countId, prev.tickitId)] : prev.balanceReturns.filter(row => row.id !== id).map((row, index) => ({ ...row, srNo: index + 1 })) }));

  const reconciliationSummary = (() => {
    const issuedBags = Number(formData.reconciliation?.totalIssuedBags) || 0;
    const conesPerBag = Number(formData.reconciliation?.conesPerBag) || 32;
    const issuedCones = issuedBags * conesPerBag;
    const issuedGrossWeight = Number(formData.reconciliation?.issuedGrossWeight) || 0;
    const rows = formData.balanceReturns || [];
    const activeRows = rows.filter(row => [row.bagsReturned, row.conesReturned, row.returnedWeightKg]
      .some(value => value !== '' && value != null));
    const currentReturnedWeight = activeRows.reduce((sum, row) => sum + (Number(row.returnedWeightKg) || 0), 0);
    const currentReturnedBags = activeRows.reduce((sum, row) => sum + (Number(row.bagsReturned) || 0), 0);
    const currentReturnedCones = activeRows.reduce((sum, row) => sum + (Number(row.conesReturned) || 0), 0);
    const previousReturns = inwardList.filter(item =>
      String(item.sizingSet?.sizingSetId || '') === String(formData.sizingSetId || '')
      && String(item.sizingInwardId) !== String(editingItem?.sizingInwardId || '')
    );
    const previousReturnedWeight = previousReturns.reduce((sum, item) => sum + (Number(item.weightKg) || 0), 0);
    const previousReturnedBags = previousReturns.reduce((sum, item) => sum + (Number(item.bags) || 0), 0);
    const previousReturnedCones = previousReturns.reduce((sum, item) => sum + (Number(item.conesReturned) || 0), 0);
    const returnedWeight = previousReturnedWeight + currentReturnedWeight;
    const returnedBags = previousReturnedBags + currentReturnedBags;
    const returnedCones = previousReturnedCones + currentReturnedCones;
    const currentWeightsComplete = activeRows.length > 0
      && activeRows.every(row => row.returnedWeightKg !== '' && row.returnedWeightKg != null);
    const returnWeightsComplete = activeRows.length > 0 && currentWeightsComplete;
    return {
      issuedBags,
      issuedCones,
      issuedGrossWeight,
      returnedWeight,
      returnedBags,
      returnedCones,
      returnWeightsComplete,
      consumed: Math.max(0, issuedGrossWeight - returnedWeight),
    };
  })();

  const multiplePatternRows = parseMultipleTypeDetails(formData.multipleTypeDetails);
  const multipleRatioTotal = multiplePatternRows.reduce((sum, row) => sum + (Number(row.ratio) || 0), 0);
  const multipleCountGroups = [...multiplePatternRows.reduce((groups, row) => {
    const key = String(row.countId);
    const current = groups.get(key) || { countId: key, ratio: 0, tickitId: row.tickitId || '' };
    current.ratio += Number(row.ratio) || 0;
    groups.set(key, current);
    return groups;
  }, new Map()).values()];
  const multipleTaraRows = parseTaraPartRows(formData.taraPartDetails);
  const previousReturnsForSet = inwardList.filter(item =>
    String(item.sizingSet?.sizingSetId || '') === String(formData.sizingSetId || '')
    && String(item.sizingInwardId) !== String(editingItem?.sizingInwardId || '')
  );
  const multipleSizingCounts = formData.setType === 'MULTIPLE_TYPE'
    ? multipleCountGroups.map(group => {
      const count = yarnCounts.find(item => String(item.countId) === group.countId);
      const issued = formData.issuedYarnByCount.find(item => String(item.countId) === group.countId);
      const allocatedEnds = multipleRatioTotal > 0
        ? (Number(formData.totalEnds) || 0) / multipleRatioTotal * group.ratio
        : 0;
      const usedMeasure = multipleTaraRows
        .filter(row => String(row.countId || '') === group.countId)
        .reduce((sum, row) => sum + (Number(row.usedMeasure) || 0), 0);
      const previousReturnedWeight = previousReturnsForSet
        .filter(item => String(item.count?.countId || item.countId || '') === group.countId)
        .reduce((sum, item) => sum + (Number(item.weightKg) || 0), 0);
      const currentReturnedWeight = (formData.balanceReturns || [])
        .filter(row => String(row.countId || '') === group.countId)
        .reduce((sum, row) => sum + (Number(row.returnedWeightKg) || 0), 0);
      const issuedWeight = Number(issued?.weightKg) || 0;
      const returnedWeight = previousReturnedWeight + currentReturnedWeight;
      const netYarnConsumed = Math.max(0, issuedWeight - returnedWeight);
      const measureEndsProduct = usedMeasure * allocatedEnds;
      const sizingCount = reconciliationSummary.returnWeightsComplete
        && usedMeasure > 0
        && allocatedEnds > 0
        && netYarnConsumed > 0
        ? measureEndsProduct / (SIZING_COUNT_CONSTANT * netYarnConsumed)
        : null;
      const tickit = tickits.find(item => String(item.tickitId) === String(group.tickitId));
      return {
        ...group,
        countName: count?.countName || `Count ${group.countId}`,
        tickitName: tickit?.tickitName || '',
        allocatedEnds,
        usedMeasure,
        measureEndsProduct,
        issuedWeight,
        returnedWeight,
        netYarnConsumed,
        sizingCount,
      };
    })
    : [];

  const multipleSizingCountEffective = (() => {
    const valid = multipleSizingCounts.filter(item => item.sizingCount > 0 && item.ratio > 0);
    const ratios = valid.reduce((sum, item) => sum + item.ratio, 0);
    const inverse = valid.reduce((sum, item) => sum + item.ratio / item.sizingCount, 0);
    return valid.length === multipleSizingCounts.length && ratios > 0 && inverse > 0
      ? ratios / inverse
      : null;
  })();

  const calculatedSizingCount = (() => {
    const usedMeasureTimesEnds = Number(formData.sizingMeasureEndsProduct) || 0;
    const netYarnConsumed = reconciliationSummary.consumed;
    if (!reconciliationSummary.returnWeightsComplete || usedMeasureTimesEnds <= 0 || netYarnConsumed <= 0) return null;
    return usedMeasureTimesEnds / (SIZING_COUNT_CONSTANT * netYarnConsumed);
  })();
  const sizingCountForSave = formData.setType === 'MULTIPLE_TYPE'
    ? multipleSizingCountEffective
    : calculatedSizingCount;
  const multipleReturnCountOptions = multipleSizingCounts.map(item => ({
    countId: item.countId,
    tickitId: item.tickitId,
    label: `${item.countName}${item.tickitName ? ` / ${item.tickitName}` : ''}`,
  }));
  const handleDelete = async () => {
    if (!itemToDelete) return;
    try {
      await api.sizingYarnInward.delete(itemToDelete.sizingInwardId);
      addToast('Entry deleted successfully', 'success');
      setIsDeleteModalOpen(false);
      setItemToDelete(null);
      fetchInwardList();
    } catch (err) {
      addToast(err.message || 'Failed to delete entry', 'error');
    }
  };

  const filteredList = inwardList.filter(item =>
    Number(item.bags ?? 0) > 0 && (
      item.party?.partyName?.toLowerCase().includes(search.toLowerCase()) ||
      item.order?.orderNo?.toLowerCase().includes(search.toLowerCase()) ||
      item.sizingUnit?.sizingName?.toLowerCase().includes(search.toLowerCase()) ||
      (item.itemType || item.remark?.split(' | ')[0] || '').toLowerCase().includes(search.toLowerCase()) ||
      item.count?.countName?.toLowerCase().includes(search.toLowerCase()) ||
      item.tickit?.tickitName?.toLowerCase().includes(search.toLowerCase())
    )
  );

  return (
    <div className="content-area">
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">
            <RotateCcw size={20} color="var(--accent-emerald)" />
            <h3>Yarn Return from Sizing</h3>
            <span className="badge badge-info">{filteredList.length} Records</span>
          </div>

          <div className="section-card-actions">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search by party, sizing unit, count..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

          </div>
        </div>

        <div style={{ margin: '16px 0', display: 'flex', justifyContent: 'flex-start' }}>
          <button className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={18} />
            <span>Record Yarn Return</span>
          </button>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Type</th>
                <th>Order No</th>
                <th>Inward Date</th>
                <th>Sizing Unit</th>
                <th>Party</th>
                <th>Yarn Count</th>
                <th>Tickit</th>
                <th>Bags</th>
                <th>Weight (Kg)</th>
                <th>Sizing Count</th>
                <th>Remark</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="13" style={{ textAlign: 'center', padding: '32px' }}>
                    <div className="spinner" style={{ margin: '0 auto' }}></div>
                  </td>
                </tr>
              ) : filteredList.length === 0 ? (
                <tr>
                  <td colSpan="13" style={{ textAlign: 'center', padding: '32px', color: 'var(--text-dim)' }}>
                    No yarn returns from sizing found. Record the first return above.
                  </td>
                </tr>
              ) : (
                filteredList.map((item) => (
                  <tr key={item.sizingInwardId}>
                    <td>#{item.sizingInwardId}</td>
                    <td>
                      {(() => {
                        const itemType = item.itemType || item.remark?.split(' | ')[0] || '';
                        const dashboardType = itemType.trim().toLowerCase() === 'full bag' ? 'FRESH' : itemType;
                        const typeStyle = itemType === 'Full Bag'
                          ? { background: '#dcfce7', color: '#166534', border: '1px solid #86efac' }
                          : itemType === 'Kharad'
                            ? { background: '#fee2e2', color: '#991b1b', border: '1px solid #fca5a5' }
                            : { background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' };
                        return itemType ? (
                          <span style={{ ...typeStyle, display: 'inline-block', padding: '4px 9px', borderRadius: 6, fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {dashboardType}
                          </span>
                        ) : '-';
                      })()}
                    </td>
                    <td style={{ fontWeight: 600, color: 'var(--accent-cyan)' }}>
                      {item.order?.orderNo || '-'}
                    </td>
                    <td>{formatDateDDMMYYYY(item.inwardDate)}</td>
                    <td style={{ fontWeight: 600, color: 'var(--accent-amber)' }}>
                      {item.sizingUnit?.sizingName || '-'}
                    </td>
                    <td>{item.party?.partyName || '-'}</td>
                    <td>{item.count?.countName || '-'}</td>
                    <td>{item.tickit?.tickitName || '-'}</td>
                    <td>{item.bags || '-'}</td>
                    <td style={{ fontWeight: 600, color: 'var(--accent-emerald)' }}>
                      {item.weightKg ? `${item.weightKg} kg` : '-'}
                    </td>
                    <td>{item.sizingSet?.setType === 'MULTIPLE_TYPE'
                      ? (getSavedSizingCountForCount(item.sizingSet.multipleTypeDetails, item.count?.countId)?.toFixed(2) || '-')
                      : (item.sizingSet?.sizingCount ? Number(item.sizingSet.sizingCount).toFixed(2) : '-')}</td>
                    <td style={{ maxWidth: '180px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {getReturnRemark(item.remark) || '-'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                        <button className="btn-icon" onClick={() => openEditModal(item)} title="Edit Entry">
                          <Edit2 size={16} />
                        </button>
                        <button
                          className="btn-icon"
                          style={{ color: 'var(--accent-rose)' }}
                          onClick={() => { setItemToDelete(item); setIsDeleteModalOpen(true); }}
                          title="Delete Entry"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? `Edit Yarn Return #${editingItem.sizingInwardId}` : 'New Yarn Return from Sizing'}
        size="lg"
      >
        <form onSubmit={handleSubmit}>
                                    <div className="form-group">
              <label>Sizing Set</label>
              <select
                className="form-control"
                value={formData.sizingSetId}
                onChange={(e) => handleSizingSetChange(e.target.value)}
              >
                <option value="">-- Select Sizing Set --</option>
                {sizingSets.map(set => <option key={set.sizingSetId} value={set.sizingSetId}>{set.setNo || `Set #${set.sizingSetId}`}</option>)}
              </select>
            </div>
            
          <div className="form-grid">
            <OrderNumberField orders={fabricOrders} value={formData.orderNo} onChange={handleOrderChange} required />
            <div className="form-group">
              <label>Firm Name</label>
              <input className="form-control" value={selectedOrder?.supplier?.partyName || ''} readOnly placeholder="Auto-filled from order" />
            </div>
              

            
            <div className="form-group">
              <label>Inward Date *</label>
              <input
                type="date"
                className="form-control"
                value={formData.inwardDate}
                onChange={(e) => setFormData({ ...formData, inwardDate: e.target.value })}
                required
              />
            </div>



            <div className="form-group">
              <label>Sizing Unit</label>
              <select
                className="form-control"
                value={formData.sizingId}
                onChange={(e) => setFormData({ ...formData, sizingId: e.target.value })}
              >
                <option value="">-- Select Sizing Unit --</option>
                {sizingUnits.map(s => (
                  <option key={s.sizingId} value={s.sizingId}>
                    {s.sizingName}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Party</label>
              <select
                className="form-control"
                value={formData.partyId}
                onChange={(e) => setFormData({ ...formData, partyId: e.target.value })}
              >
                <option value="">-- Select Party --</option>
                {parties.map(p => (
                  <option key={p.partyId} value={p.partyId}>
                    {p.partyName}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Yarn Count</label>
              {formData.setType === 'MULTIPLE_TYPE' ? (
                <div className="form-control" style={{ background: 'var(--surface-muted)', fontWeight: 600 }}>Selected per return row</div>
              ) : (
                <select className="form-control" value={formData.countId} onChange={e => { setCountWarning(null); setFormData({ ...formData, countId: e.target.value }); }}>
                  <option value="">-- Select Count --</option>
                  {yarnCounts.map(count => <option key={count.countId} value={count.countId}>{count.countName}</option>)}
                </select>
              )}
            </div>

            <div className="form-group">
              <label>Tickit</label>
              {formData.setType === 'MULTIPLE_TYPE' ? (
                <div className="form-control" style={{ background: 'var(--surface-muted)', fontWeight: 600 }}>Selected per return row</div>
              ) : (
                <select className="form-control" value={formData.tickitId} onChange={e => setFormData({ ...formData, tickitId: e.target.value })}>
                  <option value="">-- Select Tickit --</option>
                  {tickits.map(ticket => <option key={ticket.tickitId} value={ticket.tickitId}>{ticket.tickitName}</option>)}
                </select>
              )}
            </div>

            {formData.setType === 'MULTIPLE_TYPE' ? (
              <div className="form-group col-span-2">
                <label>Sizing Count by Yarn Count (Auto)</label>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead><tr><th>Yarn Count</th><th>Ratio</th><th>Allocated Ends</th><th>Yarn Given (Kg)</th><th>Yarn Returned (Kg)</th><th>Net Consumed (Kg)</th><th>Used Measure (m)</th><th>Sizing Count</th></tr></thead>
                    <tbody>{multipleSizingCounts.map(item => (
                      <tr key={item.countId}>
                        <td>{item.countName}</td>
                        <td>{item.ratio}</td>
                        <td>{item.allocatedEnds.toFixed(2)}</td>
                        <td>{item.issuedWeight.toFixed(3)}</td>
                        <td>{item.returnedWeight.toFixed(3)}</td>
                        <td>{item.netYarnConsumed.toFixed(3)}</td>
                        <td>{item.usedMeasure.toFixed(3)}</td>
                        <td>{item.sizingCount == null ? 'Enter return weights' : item.sizingCount.toFixed(2)}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
                <small style={{ color: 'var(--text-muted)' }}>Ends per count = total ends ÷ total ratio × count ratio. Net yarn per count = issued weight − returned weight.</small>
              </div>
            ) : (
            <div className="form-group">
              <label>Sizing Count (Auto)</label>
              <input
                type="number"
                className="form-control"
                value={calculatedSizingCount == null ? '' : calculatedSizingCount.toFixed(2)}
                readOnly
                placeholder="Enter returned weight to calculate"
              />
              <small style={{ color: 'var(--text-muted)' }}>
                Uses Sizing Set Used Measure / Part × Total Ends and Net Yarn Consumed after return weights are entered.
              </small>
            </div>
            )}

            <div className="form-group col-span-2">
              <div className="section-card-header" style={{ background: '#fff1f2', margin: '8px 0 12px', padding: '10px 14px' }}>
                <div className="section-card-title"><Scale size={18} color="#e11d48" /><h3 style={{ margin: 0, fontSize: '0.95rem' }}>Yarn Reconciliation and Balance Return</h3></div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addReturnRow}><Plus size={14} /> Add Return Row</button>
              </div>
              <div className="form-grid-4">
                <div className="form-group"><label>Total Yarn Issued (Bags)</label><input type="number" step="0.01" className="form-control" value={formData.reconciliation.totalIssuedBags} readOnly /></div>
                <div className="form-group"><label>Cones Per Bag</label><input type="number" className="form-control" value={formData.reconciliation.conesPerBag} readOnly /></div>
                <div className="form-group"><label>Total Issued Cones</label><input className="form-control" value={reconciliationSummary.issuedCones} readOnly /></div>
                <div className="form-group"><label>Issued Gross Weight (Kg)</label><input type="number" step="0.001" className="form-control" value={formData.reconciliation.issuedGrossWeight} readOnly /></div>
              </div>
              <div className="table-responsive">
                <table className="beam-table">
                  <thead><tr><th>Sr.</th><th>Item Type</th><th>Yarn Count & Ticket</th><th>Bags Returned</th><th>Cones Returned</th><th>Returned Wt (Kg)</th><th>Destination Warehouse</th><th>Remark</th><th>Action</th></tr></thead>
                  <tbody>{(formData.balanceReturns || []).map((row, index) => <tr key={row.id}>
                    <td>{index + 1}</td>
                    <td><select className="beam-table-input" value={row.itemType} onChange={e => updateReturnRow(row.id, 'itemType', e.target.value)}><option>Full Bag</option><option>Kharad</option></select></td>
                    <td>{formData.setType === 'MULTIPLE_TYPE' ? (
                      <select className="beam-table-input" value={row.countId || ''} onChange={e => updateReturnCount(row.id, e.target.value)} required>
                        <option value="">-- Select Count --</option>
                        {row.countId && !multipleReturnCountOptions.some(option => String(option.countId) === String(row.countId)) && (
                          <option value={row.countId}>{row.countAndTicket || `Count ${row.countId}`}</option>
                        )}
                        {multipleReturnCountOptions.map(option => (
                          <option key={`${option.countId}-${option.tickitId}`} value={option.countId}>{option.label}</option>
                        ))}
                      </select>
                    ) : (
                      <input className="beam-table-input" value={row.countAndTicket} onChange={e => updateReturnRow(row.id, 'countAndTicket', e.target.value)} placeholder="Count & Ticket" />
                    )}</td>
                    <td><CalculatorInput min="0" step="0.01" className="beam-table-input" value={row.bagsReturned} onChange={value => updateReturnRow(row.id, 'bagsReturned', value)} /></td>
                    <td><CalculatorInput min="0" className="beam-table-input" value={row.conesReturned} onChange={value => updateReturnRow(row.id, 'conesReturned', value)} /></td>
                    <td><input type="number" step="0.001" min="0" className="beam-table-input" value={row.returnedWeightKg} onChange={e => updateReturnRow(row.id, 'returnedWeightKg', e.target.value)} /></td>
                    <td><select className="beam-table-input" value={row.destinationWarehouse} onChange={e => updateReturnRow(row.id, 'destinationWarehouse', e.target.value)}><option>Main Raw Yarn Warehouse</option><option>Shed 1 Raw Storage</option><option>Shed 2 Raw Storage</option><option>Kalawant Warehouse</option>{yarnStorageLocations.map(loc => <option key={loc.locationId} value={loc.locationName}>{loc.locationName}</option>)}</select></td>
                    <td><input className="beam-table-input" value={row.remark} onChange={e => updateReturnRow(row.id, 'remark', e.target.value)} placeholder="Return notes" /></td>
                    <td><button type="button" className="btn-icon" onClick={() => removeReturnRow(row.id)} title="Delete Return Row"><Trash2 size={14} /></button></td>
                  </tr>)}</tbody>
                  <tfoot><tr><td colSpan="3"><strong>Total Returned</strong></td><td>{reconciliationSummary.returnedBags || '-'}</td><td>{reconciliationSummary.returnedCones || '-'}</td><td>{reconciliationSummary.returnedWeight.toFixed(3)} kg</td><td colSpan="3"></td></tr></tfoot>
                </table>
              </div>
              <div className="reconciliation-card" style={{ marginTop: 12 }}><Calculator size={18} /> Net Yarn Consumed: <strong>{reconciliationSummary.consumed.toFixed(3)} kg</strong></div>
            </div>

            <div className="form-group col-span-2">
              <label>Remarks</label>
              <textarea
                className="form-control"
                value={formData.remark}
                onChange={(e) => setFormData({ ...formData, remark: e.target.value })}
                placeholder="Quality verification, moisture notes, batch details..."
              />
            </div>
          </div>

          {countWarning && (
            <div role="alert" style={{ marginTop: 16, padding: '12px 14px', border: '1px solid #f59e0b', borderRadius: 8, background: '#fffbeb', color: '#92400e' }}>
              {countWarning.multiple ? (
                <>
                  <strong>Yarn count mismatch:</strong> these issued counts differ from their calculated Sizing Counts by more than 0.50:
                  <ul style={{ margin: '8px 0 0', paddingLeft: 22 }}>
                    {countWarning.mismatches.map(item => <li key={item.countName}>{item.countName}: expected {item.selectedCount}, calculated {item.calculatedCount.toFixed(2)} (difference {item.difference.toFixed(2)})</li>)}
                  </ul>
                  Review the values or save anyway.
                </>
              ) : (
                <><strong>Yarn count mismatch:</strong> selected yarn count is {countWarning.selectedCount}, while calculated Sizing Count is {Number(countWarning.calculatedCount).toFixed(2)} (difference {Number(countWarning.difference).toFixed(2)}). The allowed difference is 0.50. Review the values or save anyway.</>
              )}
            </div>
          )}

          <div className="modal-footer" style={{ padding: '20px 0 0', marginTop: '20px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </button>
            {countWarning ? (
              <button type="button" className="btn btn-primary" onClick={() => handleSubmit(null, true)}>
                Save Anyway
              </button>
            ) : (
              <button type="submit" className="btn btn-primary">
                {editingItem ? 'Update Inward' : 'Record Inward'}
              </button>
            )}
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Confirm Entry Deletion"
      >
        <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>
          Are you sure you want to delete Sizing Yarn Inward record <strong style={{ color: 'var(--text-main)' }}>#{itemToDelete?.sizingInwardId}</strong>?
        </p>
        <div className="modal-footer" style={{ padding: '0', border: 'none' }}>
          <button className="btn btn-secondary" onClick={() => setIsDeleteModalOpen(false)}>
            Cancel
          </button>
          <button className="btn btn-danger" onClick={handleDelete}>
            Delete Entry
          </button>
        </div>
      </Modal>
    </div>
  );
};
