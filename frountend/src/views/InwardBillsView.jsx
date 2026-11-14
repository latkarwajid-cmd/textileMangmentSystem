import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Save, Search, Settings2, Truck, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import './InwardBillsView.css';

const EMPTY_SOURCE_RECORDS = [];
const BILL_TYPES = [
  { value: 'YARN', label: 'Yarn Bill' },
  { value: 'SIZING', label: 'Sizing Bill' },
  { value: 'REWINDING', label: 'Rewinding Bill' },
  { value: 'WEAVING', label: 'Weaving Bill' },
  { value: 'PROCESSING', label: 'Processing Bill' },
  { value: 'YARN_DYEING', label: 'Yarn Dyeing Bill' },
  { value: 'OTHER', label: 'Other' },
];
const GST_RATES = [0, 5, 12, 18];
const DEFAULT_HSN = { YARN: '52052410', SIZING: '9988', REWINDING: '52052410', WEAVING: '9988', PROCESSING: '9988', YARN_DYEING: '52052410', OTHER: '' };
const SOURCE_COLUMNS = {
  YARN: ['Inward Date', 'Order No', 'Supplier Party', 'Yarn Count', 'Tickit', 'Type', 'Bags', 'Cone', 'Weight/Bag (Kg)', 'Total Weight (Kg)', 'Rate'],
  SIZING: ['Inward Date', 'Set No', 'Order No', 'Sizing Unit', 'Quality', 'Part', 'Total Ends', 'Received Beam (m)', 'Used Yarn (Kg)'],
  REWINDING: ['Inward Date', 'Challan/Ref No', 'Party', 'Yarn Count', 'Tickit', 'Cones', 'Net Weight (Kg)'],
  WEAVING: ['Inward Date', 'Challan No', 'Weaver Party', 'Order No', 'Quality', 'Takas/Rolls', 'Net Meters'],
  PROCESSING: ['Inward Date', 'Challan No', 'Processor Party', 'Quality', 'Grey Meters', 'Finished Meters'],
  YARN_DYEING: ['Inward Date', 'Challan No', 'Dyeing Party', 'Yarn Count', 'Tickit', 'Shade/Color', 'Net Weight (Kg)'],
};
const today = () => new Date().toISOString().slice(0, 10);
const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
const money = value => (Number(value) || 0).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const lineAmount = line => Number(((Number(line.quantity) || 0) * (Number(line.rate) || 0)).toFixed(2));
const stateCodeFromGstin = value => String(value || '').trim().match(/^(\d{2})/)?.[1] || '';
const amountInWords = value => {
  const number = Math.round(Number(value) || 0);
  if (!number) return 'Rupees Zero Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const underThousand = n => n < 20 ? ones[n] : n < 100 ? `${tens[Math.floor(n / 10)]} ${ones[n % 10]}`.trim() : `${ones[Math.floor(n / 100)]} Hundred ${underThousand(n % 100)}`.trim();
  const parts = [];
  if (number >= 10000000) { parts.push(`${underThousand(Math.floor(number / 10000000))} Crore`); }
  if (number >= 100000) { parts.push(`${underThousand(Math.floor((number % 10000000) / 100000))} Lakh`); }
  if (number >= 1000) { parts.push(`${underThousand(Math.floor((number % 100000) / 1000))} Thousand`); }
  if (number % 1000) parts.push(underThousand(number % 1000));
  return `Rupees ${parts.join(' ')} Only`;
};
const parseLines = value => {
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error('Could not read saved inward bill lines:', error);
    return [];
  }
};
const parseTransport = value => {
  try { return typeof value === 'string' ? JSON.parse(value || '{}') : (value || {}); } catch { return {}; }
};
const dateLabel = value => {
  if (Array.isArray(value)) {
    return `${value[0]}-${String(value[1]).padStart(2, '0')}-${String(value[2]).padStart(2, '0')}`;
  }
  return String(value || '').slice(0, 10) || '-';
};
const sourceIdentity = (type, record, index) => {
  const ids = {
    YARN: record.yarnInwardId,
    SIZING: record.beamId || record.sizingInwardId,
    REWINDING: record.rewindingYarnReceiveId,
    WEAVING: record.fabricInwardId,
    PROCESSING: record.fabricProcessingReceiptId,
    YARN_DYEING: record.yarnReceiveDyeingId,
  };
  const id = ids[type];
  return `${type}-${id ?? index}`;
};
const getPartyName = (type, record) => {
  if (type === 'YARN') return record.supplier?.partyName || '';
  if (type === 'SIZING') return record.party?.partyName || '';
  if (type === 'REWINDING') return record.rewindingIssue?.rewindingName || '';
  if (type === 'WEAVING') return record.weaverName || record.weavingUnit || '';
  if (type === 'PROCESSING') return record.processName || '';
  if (type === 'YARN_DYEING') return record.yarnOutDyeing?.party?.partyName || '';
  return '';
};
const getSourceRows = (type, records) => {
  const row = (record, index, values) => ({
    ...values,
    sourceId: sourceIdentity(type, record, index),
    recordId: values.recordId || record[`${type.toLowerCase()}Id`],
    hsn: DEFAULT_HSN[type],
  });
  if (type === 'PROCESSING') {
    return records.flatMap(receipt => (receipt.lines || []).map((line, index) => row(receipt, index, {
      sourceId: `PROCESSING-${receipt.fabricProcessingReceiptId}-${line.fabricProcessingReceiptLineId ?? index}`,
      recordId: receipt.fabricProcessingReceiptId, sourceDate: receipt.receiptDate, sourceNo: receipt.challanNo,
      partyName: receipt.processName, quality: line.quality || receipt.quality || '-',
      greyMeters: line.sentMeter || line.greyMeter || 0, finishedMeters: line.receivedMeter || 0,
      description: [receipt.processName, line.quality].filter(Boolean).join(' · ') || 'Processed fabric',
      quantity: Number(line.receivedMeter) || 0, unit: 'm', rate: '', hsn: DEFAULT_HSN.PROCESSING,
    })));
  }

  if (type === 'REWINDING') {
    return records.flatMap(receipt => (receipt.lines || []).map((line, index) => row(receipt, index, {
      sourceId: `REWINDING-${receipt.rewindingYarnReceiveId}-${line.rewindingYarnReceiveLineId ?? index}`,
      recordId: receipt.rewindingYarnReceiveId, sourceDate: receipt.receiveDate,
      sourceNo: receipt.rewindingIssue?.getpassNo || `Receipt ${receipt.rewindingYarnReceiveId}`,
      partyName: receipt.rewindingIssue?.rewindingName || '', yarnCount: line.countAndTicket || '-',
      tickit: line.tickit?.tickitName || '-', cones: line.cone || line.cones || 0,
      netWeight: line.netWeightKg || line.grossWeightKg || 0,
      description: line.countAndTicket || line.packageType || 'Rewound yarn',
      quantity: Number(line.netWeightKg || line.grossWeightKg) || 0, unit: 'Kg', rate: '', hsn: DEFAULT_HSN.REWINDING,
    })));
  }

  return records.map((record, index) => {
    if (type === 'YARN' || (type === 'REWINDING' && record.type === 'REWOUND')) {
      return row(record, index, {
        sourceId: sourceIdentity(type, record, index),
        recordId: record.yarnInwardId,
        sourceDate: record.inwardDate,
        sourceNo: record.billNo || `Inward ${record.yarnInwardId}`,
        description: [record.count?.countName, record.tickit?.tickitName, record.type]
          .filter(Boolean).join(' · ') || 'Yarn',
        quantity: Number(record.weightKg) || 0,
        unit: 'Kg',
        rate: record.rate ?? '',
        orderNo: record.order?.orderNo || '-', supplierParty: record.supplier?.partyName || '-',
        yarnCount: record.count?.countName || '-', tickit: record.tickit?.tickitName || '-',
        bags: record.bags || 0, cone: record.yCone || 0, weightPerBag: record.weightPerBag || 0,
        totalWeight: record.weightKg || 0,
        hsn: DEFAULT_HSN.YARN,
        partyName: getPartyName('YARN', record),
      });
    }
    if (type === 'SIZING') {
      return row(record, index, {
        sourceId: sourceIdentity(type, record, index),
        recordId: record.beamId || record.sizingInwardId,
        sourceDate: record.inwardDate,
        sourceNo: record.order?.orderNo || record.sizingSet?.setNo || `Inward ${record.sizingInwardId}`,
        description: [record.itemType, record.countAndTicket || record.count?.countName, record.tickit?.tickitName]
          .filter(Boolean).join(' · ') || 'Yarn return from sizing',
        quantity: Number(record.weightKg) || 0,
        unit: 'Kg',
        rate: '',
        setNo: record.sizingSet?.setNo || record.sourceRowNo || '-',
        setType: record.sizingSet?.setType || record.sizingSet?.type || 'Regular',
        orderNo: record.order?.orderNo || '-', sizingUnit: record.sizingUnit?.sizingName || record.sizingUnit?.name || '-',
        quality: record.quality || record.sizingSet?.quality || '-', part: record.part || '-',
        totalEnds: record.totalEnds || 0, receivedBeam: record.meter || 0, usedYarn: record.weightKg || 0,
        hsn: DEFAULT_HSN.SIZING,
        partyName: getPartyName('SIZING', record),
      });
    }
    if (type === 'WEAVING') {
      return row(record, index, {
        sourceId: sourceIdentity(type, record, index),
        recordId: record.fabricInwardId,
        sourceDate: record.inwardDate,
        sourceNo: record.challanNo || `Inward ${record.fabricInwardId}`,
        description: [
          record.quality || record.sizingSet?.quality,
          record.setNo || record.sizingSet?.setNo,
          record.fold != null && `Fold ${record.fold}`,
        ].filter(Boolean).join(' · ') || 'Fabric from weaving',
        quantity: Number(record.meter) || 0,
        unit: 'm',
        rate: '',
        challanNo: record.challanNo || '-', weaverParty: getPartyName('WEAVING', record),
        orderNo: record.orderNo || '-', quality: record.quality || '-',
        takas: record.tagaRows?.length || record.fold || 0, netMeters: record.meter || 0,
        hsn: DEFAULT_HSN.WEAVING,
        partyName: getPartyName('WEAVING', record),
      });
    }
    if (type === 'YARN_DYEING') {
      return row(record, index, {
        sourceId: sourceIdentity(type, record, index),
        recordId: record.yarnReceiveDyeingId,
        sourceDate: record.receiveDate,
        sourceNo: record.gatePassNo || `Receipt ${record.yarnReceiveDyeingId}`,
        description: [
          record.yarnOutDyeing?.count?.countName,
          record.yarnOutDyeing?.tickit?.tickitName,
          record.targetShade || record.yarnOutDyeing?.targetShade,
        ].filter(Boolean).join(' · ') || 'Dyed yarn',
        quantity: Number(record.receivedWeight) || 0,
        unit: 'Kg',
        rate: '',
        challanNo: record.gatePassNo || '-', dyeingParty: getPartyName('YARN_DYEING', record),
        yarnCount: record.yarnOutDyeing?.count?.countName || '-', tickit: record.yarnOutDyeing?.tickit?.tickitName || '-',
        shade: record.targetShade || record.yarnOutDyeing?.targetShade || '-', netWeight: record.receivedWeight || 0,
        hsn: DEFAULT_HSN.YARN_DYEING,
        partyName: getPartyName('YARN_DYEING', record),
      });
    }
    return null;
  }).filter(Boolean);
};

const getBillLabel = type => BILL_TYPES.find(item => item.value === type)?.label || type;
const sourceCell = (type, row, column) => {
  const values = {
    'Inward Date': dateLabel(row.sourceDate),
    'Order No': row.orderNo || '-',
    'Supplier Party': row.supplierParty || row.partyName || '-',
    'Yarn Count': row.yarnCount || '-',
    Tickit: row.tickit || '-',
    Type: row.type || '-',
    Bags: row.bags || 0,
    Cone: row.cone || 0,
    'Weight/Bag (Kg)': row.weightPerBag || 0,
    'Total Weight (Kg)': row.totalWeight || row.quantity || 0,
    Rate: row.rate || '-',
    'Set No': <>{row.setNo || '-'} <span className="bill-source-badge">{row.setType || 'Regular'}</span></>,
    'Sizing Unit': row.sizingUnit || '-',
    Quality: row.quality || '-',
    Part: row.part || '-',
    'Total Ends': row.totalEnds || 0,
    'Received Beam (m)': row.receivedBeam || 0,
    'Used Yarn (Kg)': row.usedYarn || 0,
    'Challan/Ref No': row.sourceNo || '-',
    Party: row.partyName || '-',
    Cones: row.cones || 0,
    'Net Weight (Kg)': row.netWeight || row.quantity || 0,
    'Challan No': row.challanNo || row.sourceNo || '-',
    'Weaver Party': row.weaverParty || row.partyName || '-',
    'Processor Party': row.partyName || '-',
    'Takas/Rolls': row.takas || 0,
    'Net Meters': row.netMeters || row.quantity || 0,
    'Dyeing Party': row.dyeingParty || row.partyName || '-',
    'Shade/Color': row.shade || '-',
    'Grey Meters': row.greyMeters || 0,
    'Finished Meters': row.finishedMeters || 0,
  };
  return values[column] ?? '-';
};

export const InwardBillsView = () => {
  const { currentTab, parties, addToast } = useApp();
  const [firm, setFirm] = useState({ name: '', address: '', gstin: '', stateCode: '', bankDetails: '' });
  const [billType, setBillType] = useState('YARN');
  const [invoiceDate, setInvoiceDate] = useState(today);
  const [billNo, setBillNo] = useState('');
  const [partyName, setPartyName] = useState('');
  const [partyGstin, setPartyGstin] = useState('');
  const [partyStateCode, setPartyStateCode] = useState('');
  const [brokerName, setBrokerName] = useState('');
  const [creditDays, setCreditDays] = useState('0');
  const [transport, setTransport] = useState({ gatepassNo: '', lrNo: '', vehicleNo: '', driverNo: '', ewayBillNo: '', rcm: 'No' });
  const [gstRate, setGstRate] = useState('5');
  const [adjustments, setAdjustments] = useState({ add: '0', less: '0' });
  const [sourceData, setSourceData] = useState({ key: '', records: [], error: '' });
  const [search, setSearch] = useState('');
  const [selectedLines, setSelectedLines] = useState([]);
  const [customLine, setCustomLine] = useState({ description: '', hsn: '', quantity: '1', rate: '', unit: 'Nos' });
  const [savedBills, setSavedBills] = useState([]);
  const [billsLoaded, setBillsLoaded] = useState(false);
  const [savingBill, setSavingBill] = useState(false);
  const [editingBillId, setEditingBillId] = useState(null);

  const firmParties = useMemo(() => parties
    .filter(party => party.status !== false && String(party.partyType || '').trim().toUpperCase() === 'FIRM')
    .sort((first, second) => String(first.partyName || '').localeCompare(String(second.partyName || ''))), [parties]);
  const selectedParty = parties.find(party => normalize(party.partyName) === normalize(partyName));
  const sourceRequestKey = `${currentTab}:${billType}`;
  const sourceRecords = sourceData.key === sourceRequestKey ? sourceData.records : EMPTY_SOURCE_RECORDS;
  const sourceLoading = currentTab === 'bills' && sourceData.key !== sourceRequestKey;
  const sourceError = sourceData.key === sourceRequestKey ? sourceData.error : '';
  const loadingBills = currentTab === 'bills' && !billsLoaded;
  const normalizedSourceRows = useMemo(() => getSourceRows(billType, sourceRecords), [billType, sourceRecords]);
  const sourceColumns = SOURCE_COLUMNS[billType] || [];
  const availableParties = useMemo(() => [...new Set([
    ...parties.filter(party => party.status !== false).map(party => party.partyName).filter(Boolean),
    ...normalizedSourceRows.map(row => row.partyName).filter(Boolean),
  ])].sort((first, second) => first.localeCompare(second)), [parties, normalizedSourceRows]);
  const filteredSourceRows = useMemo(() => normalizedSourceRows.filter(row => {
    const billedByOtherBill = savedBills.some(bill => bill.inwardBillId !== editingBillId
      && parseLines(bill.lineItemsJson).some(line => line.sourceId === row.sourceId));
    if (partyName && normalize(row.partyName) !== normalize(partyName)) return false;
    if (billedByOtherBill) return false;
    const query = normalize(search);
    if (!query) return true;
    return [row.sourceNo, row.sourceDate, row.description, row.partyName]
      .some(value => normalize(value).includes(query));
  }), [normalizedSourceRows, partyName, search, savedBills, editingBillId]);

  const stateCode = firm.stateCode || stateCodeFromGstin(firm.gstin);
  const buyerState = partyStateCode || stateCodeFromGstin(partyGstin);
  const sameState = Boolean(stateCode && buyerState && stateCode === buyerState);
  const subTotal = Number(selectedLines.reduce((sum, line) => sum + lineAmount(line), 0).toFixed(2));
  const taxableAmount = Number((subTotal + (Number(adjustments.add) || 0) - (Number(adjustments.less) || 0)).toFixed(2));
  const rate = Number(gstRate) || 0;
  const gstAmount = Number((taxableAmount * rate / 100).toFixed(2));
  const cgstAmount = sameState ? Number((gstAmount / 2).toFixed(2)) : 0;
  const sgstAmount = sameState ? Number((gstAmount / 2).toFixed(2)) : 0;
  const igstAmount = stateCode && buyerState && !sameState ? gstAmount : 0;
  const grossTotal = Number((taxableAmount + gstAmount).toFixed(2));
  const roundOff = Number((Math.round(grossTotal) - grossTotal).toFixed(2));
  const totalAmount = Math.round(grossTotal);
  const dueDate = invoiceDate ? new Date(`${invoiceDate}T00:00:00`) : null;
  if (dueDate) dueDate.setDate(dueDate.getDate() + (Number(creditDays) || 0));
  const dueDateLabel = dueDate ? dueDate.toISOString().slice(0, 10) : '';
  useEffect(() => {
    if (currentTab !== 'bills') return;
    let active = true;
    api.inwardBills.getAll()
      .then(rows => {
        if (active) {
          setSavedBills(Array.isArray(rows) ? rows : []);
          setBillsLoaded(true);
        }
      })
      .catch(error => {
        if (active) {
          setBillsLoaded(true);
          addToast(error.message || 'Could not load saved bills', 'error');
        }
      });
    return () => { active = false; };
  }, [addToast, currentTab]);

  useEffect(() => {
    if (currentTab !== 'bills') return;
    let active = true;
    const requestKey = `${currentTab}:${billType}`;
    const loaders = {
      YARN: () => api.yarnInward.getAll().then(rows => (Array.isArray(rows) ? rows : [])
        .filter(row => !row.archived && String(row.type || '').toUpperCase() !== 'REWOUND')),
      SIZING: () => api.beamInward.getAll(),
      REWINDING: () => api.rewindingYarnReceive.getAll(),
      WEAVING: () => api.fabricInwardFromWeavers.getAll(),
      PROCESSING: () => api.fabricProcessingReceipts.getAll(),
      YARN_DYEING: () => api.yarnReceiveDyeing.getAll(),
      OTHER: async () => [],
    };
    loaders[billType]()
      .then(rows => {
        if (!active) return;
        setSourceData({ key: requestKey, records: Array.isArray(rows) ? rows : [], error: '' });
      })
      .catch(error => {
        if (!active) return;
        const message = error.message || `Could not load ${getBillLabel(billType).toLowerCase()} inward records`;
        setSourceData({ key: requestKey, records: [], error: message });
        addToast(message, 'error');
      });
    return () => { active = false; };
  }, [addToast, billType, currentTab]);

  const selectFirm = value => {
    const selectedFirm = firmParties.find(party => normalize(party.partyName) === normalize(value));
    if (!selectedFirm) {
      setFirm(previous => ({ ...previous, name: value, gstin: '', stateCode: '' }));
      return;
    }
    setFirm(previous => ({
      ...previous,
      name: selectedFirm.partyName,
      address: selectedFirm.address || '',
      gstin: selectedFirm.gstNo || '',
      stateCode: selectedFirm.stateCode || stateCodeFromGstin(selectedFirm.gstNo),
    }));
  };

  const selectParty = value => {
    setPartyName(value);
    const party = parties.find(item => normalize(item.partyName) === normalize(value));
    setPartyGstin(party?.gstNo || '');
    setPartyStateCode(stateCodeFromGstin(party?.gstNo));
    setSelectedLines([]);
  };

  const selectSource = row => {
    if (selectedLines.some(line => line.sourceId === row.sourceId)) return;
    setSelectedLines(previous => [...previous, {
      ...row,
      hsn: row.hsn || '',
      rate: row.rate ?? '',
    }]);
  };

  const updateLine = (sourceId, field, value) => {
    setSelectedLines(previous => previous.map(line =>
      line.sourceId === sourceId ? { ...line, [field]: value } : line
    ));
  };

  const removeLine = sourceId => setSelectedLines(previous =>
    previous.filter(line => line.sourceId !== sourceId)
  );

  const addOtherLine = () => {
    if (!customLine.description.trim() || Number(customLine.quantity) <= 0) {
      addToast('Enter an item description and a quantity greater than zero', 'error');
      return;
    }
    setSelectedLines(previous => [...previous, {
      sourceId: `OTHER-${Date.now()}-${Math.random()}`,
      sourceDate: invoiceDate,
      sourceNo: billNo || 'Other',
      description: customLine.description.trim(),
      quantity: Number(customLine.quantity),
      unit: customLine.unit || 'Nos',
      rate: customLine.rate || '',
      hsn: customLine.hsn || '',
    }]);
    setCustomLine({ description: '', hsn: '', quantity: '1', rate: '', unit: 'Nos' });
  };

  const resetBill = () => {
    setBillType('YARN');
    setInvoiceDate(today());
    setBillNo('');
    setPartyName('');
    setPartyGstin('');
    setPartyStateCode('');
    setBrokerName('');
    setCreditDays('0');
    setTransport({ gatepassNo: '', lrNo: '', vehicleNo: '', driverNo: '', ewayBillNo: '', rcm: 'No' });
    setGstRate('5');
    setAdjustments({ add: '0', less: '0' });
    setSearch('');
    setSelectedLines([]);
    setCustomLine({ description: '', hsn: '', quantity: '1', rate: '', unit: 'Nos' });
  };

  const saveBill = async event => {
    event.preventDefault();
    if (!firm.name.trim()) {
      addToast('Select a firm first', 'error');
      return;
    }
    if (!partyName.trim()) {
      addToast('Select or enter a party name', 'error');
      return;
    }
    if (!billNo.trim()) {
      addToast('Enter the bill number', 'error');
      return;
    }
    if (!selectedLines.length) {
      addToast('Select at least one inward record', 'error');
      return;
    }
    if (!stateCode || !buyerState) {
      addToast('Enter valid firm and party state codes or GSTINs to calculate GST', 'error');
      return;
    }
    if (selectedLines.some(line => !line.hsn.trim()
      || !Number.isFinite(Number(line.quantity))
      || Number(line.quantity) <= 0
      || !Number.isFinite(Number(line.rate))
      || Number(line.rate) < 0)) {
      addToast('Enter HSN, a valid quantity, and rate for each bill item', 'error');
      return;
    }

    const bill = {
      billType,
      invoiceDate,
      billNo: billNo.trim(),
      partyName: partyName.trim(),
      partyAddress: selectedParty?.address || '',
      partyGstin: partyGstin.trim(),
      partyStateCode: buyerState,
      firmName: firm.name.trim(),
      firmAddress: firm.address.trim(),
      firmGstin: firm.gstin.trim(),
      firmStateCode: stateCode,
      bankDetails: firm.bankDetails.trim(),
      brokerName: brokerName.trim(),
      creditDays: Number(creditDays) || 0,
      dueDate: dueDateLabel,
      transportDetailsJson: JSON.stringify(transport),
      gstRate: rate,
      addAmount: Number(adjustments.add) || 0,
      lessAmount: Number(adjustments.less) || 0,
      roundOff,
      lineItemsJson: JSON.stringify(selectedLines.map(line => ({
        ...line,
        quantity: Number(line.quantity),
        rate: Number(line.rate),
        amount: lineAmount(line),
      }))),
      taxableAmount: Number(taxableAmount.toFixed(2)),
      cgstAmount,
      sgstAmount,
      igstAmount,
      totalAmount,
    };
    const wasEditing = Boolean(editingBillId);
    setSavingBill(true);
    try {
      const saved = editingBillId
        ? await api.inwardBills.update(editingBillId, bill)
        : await api.inwardBills.create(bill);
      setSavedBills(previous => editingBillId
        ? previous.map(item => item.inwardBillId === editingBillId ? saved : item)
        : [saved, ...previous]);
      setEditingBillId(null);
      resetBill();
      addToast(wasEditing ? 'Inward bill updated' : 'Inward bill saved', 'success');
    } catch (error) {
      addToast(error.message || 'Could not save inward bill', 'error');
    } finally {
      setSavingBill(false);
    }
  };

  const startNewBill = () => {
    resetBill();
    setEditingBillId(null);
  };

  const deleteSavedBill = async bill => {
    if (!window.confirm(`Delete inward bill ${bill.billNo}? Its inward records will become available again.`)) return;
    try {
      await api.inwardBills.delete(bill.inwardBillId);
      setSavedBills(previous => previous.filter(item => item.inwardBillId !== bill.inwardBillId));
      if (editingBillId === bill.inwardBillId) {
        resetBill();
        setEditingBillId(null);
      }
      addToast('Inward bill deleted', 'success');
    } catch (error) {
      addToast(error.message || 'Could not delete inward bill', 'error');
    }
  };

  const editSavedBill = bill => {
    let savedTransport = {};
    try {
      savedTransport = parseTransport(bill.transportDetailsJson);
    } catch (error) {
      console.error('Could not read saved inward bill transport details:', error);
    }

    setEditingBillId(bill.inwardBillId);
    setBillType(bill.billType || 'YARN');
    setInvoiceDate(dateLabel(bill.invoiceDate) === '-' ? today() : dateLabel(bill.invoiceDate));
    setBillNo(bill.billNo || '');
    setPartyName(bill.partyName || '');
    setPartyGstin(bill.partyGstin || '');
    setPartyStateCode(bill.partyStateCode || '');
    setBrokerName(bill.brokerName || '');
    setCreditDays(String(bill.creditDays ?? 0));
    setTransport({ gatepassNo: '', lrNo: '', vehicleNo: '', driverNo: '', ewayBillNo: '', rcm: 'No', ...savedTransport });
    setGstRate(String(bill.gstRate ?? 5));
    setAdjustments({ add: String(bill.addAmount ?? 0), less: String(bill.lessAmount ?? 0) });
    setFirm(previous => ({
      ...previous,
      name: bill.firmName || '',
      address: bill.firmAddress || '',
      gstin: bill.firmGstin || '',
      stateCode: bill.firmStateCode || stateCodeFromGstin(bill.firmGstin),
      bankDetails: bill.bankDetails || '',
    }));
    setSelectedLines(parseLines(bill.lineItemsJson).map(line => ({
      ...line,
      hsn: line.hsn || DEFAULT_HSN[bill.billType] || '',
      quantity: line.quantity ?? '',
      rate: line.rate ?? '',
    })));
    setSearch('');
    window.setTimeout(() => document.querySelector('.bill-builder')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  return (
    <div className="content-area inward-bills-view">
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">
            <FileText size={20} color="var(--primary-blue)" />
            <div>
              <h3 style={{ margin: 0 }}>Inward Bills</h3>
              <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>Create and print GST bills from inward records.</span>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={startNewBill}><Plus size={16} /> New Bill</button>
        </div>
      </div>

      <div className="section-card bill-firm-card" style={{ marginTop: 16 }}>
        <div className="section-card-header">
          <div><h4 style={{ margin: 0 }}><Settings2 size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />Our Firm Details</h4>
            <span style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>Select a firm from Parties Master.</span></div>
        </div>
        <div className="bill-firm-form">
          <label className="form-group"><span>Firm Name *</span><select className="form-control" value={firm.name} onChange={event => selectFirm(event.target.value)} required><option value="">-- Select Firm --</option>{firmParties.map(party => <option key={party.partyId} value={party.partyName}>{party.partyName}</option>)}</select></label>
        </div>
      </div>

      <form className="section-card bill-builder" style={{ marginTop: 16 }} onSubmit={saveBill}>
        <div className="section-card-header"><h4 style={{ margin: 0 }}>{editingBillId ? `Edit Inward Bill · ${billNo}` : 'Bill Information'}</h4><span>Choose inward records and enter bill rates.</span></div>
        <div className="bill-header-grid">
          <label className="form-group"><span>Bill Type *</span><select className="form-control" value={billType} onChange={event => { setBillType(event.target.value); setPartyName(''); setPartyGstin(''); setPartyStateCode(''); setSearch(''); }} required>{BILL_TYPES.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
          <label className="form-group"><span>Invoice Date *</span><input type="date" className="form-control" value={invoiceDate} onChange={event => setInvoiceDate(event.target.value)} required /></label>
          <label className="form-group"><span>Bill No. *</span><input className="form-control" value={billNo} onChange={event => setBillNo(event.target.value)} required /></label>
          <label className="form-group"><span>Party Name *</span><select className="form-control" value={partyName} onChange={event => selectParty(event.target.value)} required><option value="">-- Select Party --</option>{availableParties.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
          <label className="form-group"><span>Party GSTIN</span><input className="form-control" value={partyGstin} onChange={event => { setPartyGstin(event.target.value.toUpperCase()); setPartyStateCode(stateCodeFromGstin(event.target.value) || partyStateCode); }} placeholder="From Parties Master" /></label>
          <label className="form-group"><span>Party State Code *</span><input className="form-control" inputMode="numeric" maxLength="2" value={partyStateCode} onChange={event => setPartyStateCode(event.target.value.replace(/\D/g, '').slice(0, 2))} required /></label>
          <label className="form-group"><span>Broker Name</span><input className="form-control" value={brokerName} onChange={event => setBrokerName(event.target.value)} /></label>
          <label className="form-group"><span>Credit Days</span><input type="number" min="0" className="form-control" value={creditDays} onChange={event => setCreditDays(event.target.value)} /><small>Due: {dueDateLabel || '-'}</small></label>
        </div>
        <div className="bill-transport"><div className="bill-transport-heading"><Truck size={15} /> <span>Transport Details</span></div><div className="bill-header-grid">
          {[
            ['gatepassNo', 'Gatepass No'], ['lrNo', 'L.R. No'], ['vehicleNo', 'Vehicle No'], ['driverNo', 'Driver No'], ['ewayBillNo', 'E-Way Bill No'],
          ].map(([field, label]) => <label className="form-group" key={field}><span>{label}</span><input className="form-control" value={transport[field]} onChange={event => setTransport(previous => ({ ...previous, [field]: event.target.value }))} /></label>)}
          <label className="form-group"><span>R.C.M.</span><select className="form-control" value={transport.rcm} onChange={event => setTransport(previous => ({ ...previous, rcm: event.target.value }))}><option>Yes</option><option>No</option></select></label>
        </div></div>
        {billType !== 'OTHER' && <><div className="bill-selection-heading">
          <div><h4 style={{ margin: 0 }}>Select Inward Records</h4><small>Records are filtered by bill type and party.</small></div>
          <label className="bill-search"><Search size={16} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search challan, date or description" aria-label="Search inward records" /></label>
        </div>
        {sourceError && <div className="bill-error">{sourceError}</div>}
        <div className="table-responsive">
          <table className="data-table bill-source-table">
            <thead><tr>{sourceColumns.map(column => <th key={column}>{column}</th>)}<th>Action (Select)</th></tr></thead>
            <tbody>
              {sourceLoading ? <tr><td colSpan={sourceColumns.length + 1} className="bill-empty">Loading inward records...</td></tr>
                : filteredSourceRows.length ? filteredSourceRows.map(row => (
                  <tr key={row.sourceId}>
                    {sourceColumns.map(column => <td key={column}>{sourceCell(billType, row, column)}</td>)}
                    <td><button type="button" className="btn btn-secondary" disabled={selectedLines.some(line => line.sourceId === row.sourceId)} onClick={() => selectSource(row)}>{selectedLines.some(line => line.sourceId === row.sourceId) ? 'Selected' : 'Select'}</button></td>
                  </tr>
                )) : <tr><td colSpan={sourceColumns.length + 1} className="bill-empty">{billType === 'OTHER' ? 'Add custom lines below.' : partyName ? 'No inward records found for this party.' : 'No inward records found.'}</td></tr>}
            </tbody>
          </table>
        </div></>}
        {billType === 'OTHER' && (
          <div className="bill-custom-line">
            <label className="form-group"><span>Description</span><input className="form-control" value={customLine.description} onChange={event => setCustomLine(previous => ({ ...previous, description: event.target.value }))} /></label>
            <label className="form-group"><span>HSN/SAC</span><input className="form-control" value={customLine.hsn} onChange={event => setCustomLine(previous => ({ ...previous, hsn: event.target.value }))} /></label>
            <label className="form-group"><span>Qty</span><input type="number" min="0.001" step="0.001" className="form-control" value={customLine.quantity} onChange={event => setCustomLine(previous => ({ ...previous, quantity: event.target.value }))} /></label>
            <label className="form-group"><span>Rate</span><input type="number" min="0" step="0.01" className="form-control" value={customLine.rate} onChange={event => setCustomLine(previous => ({ ...previous, rate: event.target.value }))} /></label>
            <label className="form-group"><span>Unit</span><input className="form-control" value={customLine.unit} onChange={event => setCustomLine(previous => ({ ...previous, unit: event.target.value }))} /></label>
            <button type="button" className="btn btn-secondary" onClick={addOtherLine}><Plus size={15} /> Add Item</button>
          </div>
        )}

        <div className="bill-selection-heading">
          <div><h4 style={{ margin: 0 }}>Bill Items</h4><small>{selectedLines.length} selected record{selectedLines.length === 1 ? '' : 's'}</small></div>
        </div>
        <div className="table-responsive">
          <table className="data-table bill-items-table">
            <thead><tr><th>#</th><th>Source No.</th><th>Description</th><th>HSN/SAC</th><th>Qty</th><th>Unit</th><th>Rate (₹)</th><th>Amount (₹)</th><th></th></tr></thead>
            <tbody>{selectedLines.length ? selectedLines.map((line, index) => (
              <tr key={line.sourceId}>
                <td>{index + 1}</td><td>{line.sourceNo || '-'}</td><td>{line.description}</td>
                <td><input className="form-control" value={line.hsn} onChange={event => updateLine(line.sourceId, 'hsn', event.target.value)} aria-label={`HSN for ${line.description}`} /></td>
                <td><input type="number" min="0.001" step="0.001" className="form-control" value={line.quantity} onChange={event => updateLine(line.sourceId, 'quantity', event.target.value)} aria-label={`Quantity for ${line.description}`} /></td>
                <td>{line.unit}</td>
                <td><input type="number" min="0" step="0.01" className="form-control" value={line.rate} onChange={event => updateLine(line.sourceId, 'rate', event.target.value)} aria-label={`Rate for ${line.description}`} /></td>
                <td>{money(lineAmount(line))}</td>
                <td><button type="button" className="btn-icon bill-remove" onClick={() => removeLine(line.sourceId)} aria-label={`Remove ${line.description}`}>×</button></td>
              </tr>
            )) : <tr><td colSpan="9" className="bill-empty">Select inward records above to add items to the bill.</td></tr>}</tbody>
          </table>
        </div>
        <div className="bill-totals">
          <div><span>Sub-Total</span><strong>₹ {money(subTotal)}</strong></div>
          <div><label>Add (+)</label><input type="number" step="0.01" className="form-control bill-adjustment" value={adjustments.add} onChange={event => setAdjustments(previous => ({ ...previous, add: event.target.value }))} /></div>
          <div><label>Less (-)</label><input type="number" step="0.01" className="form-control bill-adjustment" value={adjustments.less} onChange={event => setAdjustments(previous => ({ ...previous, less: event.target.value }))} /></div>
          <div><span>Taxable Amount</span><strong>₹ {money(taxableAmount)}</strong></div>
          <label className="bill-gst-selector"><span>GST Slab</span><select className="form-control" value={gstRate} onChange={event => setGstRate(event.target.value)}>{GST_RATES.map(item => <option key={item} value={item}>{item}%</option>)}</select></label>
          {sameState ? <>
            <div><span>CGST @ {rate / 2}%</span><strong>₹ {money(cgstAmount)}</strong></div>
            <div><span>SGST @ {rate / 2}%</span><strong>₹ {money(sgstAmount)}</strong></div>
          </> : <div><span>IGST @ {rate}%</span><strong>₹ {money(igstAmount)}</strong></div>}
          {(!stateCode || !buyerState) && <small>Enter both state codes to calculate GST.</small>}
          <div><span>Round Off</span><strong>₹ {money(roundOff)}</strong></div>
          <div className="bill-grand-total"><span>Grand Total</span><strong>₹ {money(totalAmount)}</strong></div>
          <small>{amountInWords(totalAmount)}</small>
        </div>
        <div className="bill-form-actions">
          <button type="submit" className="btn btn-primary" disabled={savingBill || !firm.name}>{savingBill ? 'Saving...' : <><Save size={16} /> {editingBillId ? 'Update Inward Bill' : 'Save Inward Bill'}</>}</button>
          {editingBillId && <button type="button" className="btn btn-secondary" onClick={startNewBill}>Cancel Edit</button>}
        </div>
      </form>

      <div className="section-card bill-history" style={{ marginTop: 16 }}>
        <div className="section-card-header"><h4 style={{ margin: 0 }}>Saved Bills</h4><span>{savedBills.length} bill{savedBills.length === 1 ? '' : 's'}</span></div>
        <div className="table-responsive">
          <table className="data-table">
            <thead><tr><th>Invoice No.</th><th>Invoice Date</th><th>Bill Type</th><th>Party</th><th>Total (₹)</th><th>Action</th></tr></thead>
            <tbody>{loadingBills ? <tr><td colSpan="6" className="bill-empty">Loading saved bills...</td></tr>
              : savedBills.length ? savedBills.map(bill => (
                <tr key={bill.inwardBillId}>
                  <td>{bill.billNo}</td><td>{dateLabel(bill.invoiceDate)}</td><td>{getBillLabel(bill.billType)}</td><td>{bill.partyName}</td><td>{money(bill.totalAmount)}</td>
                  <td><button type="button" className="btn btn-secondary" onClick={() => editSavedBill(bill)}><FileText size={15} /> Edit Bill</button> <button type="button" className="btn btn-secondary" onClick={() => deleteSavedBill(bill)}><Trash2 size={15} /> Delete</button></td>
                </tr>
              )) : <tr><td colSpan="6" className="bill-empty">No inward bills have been saved.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};

export default InwardBillsView;
