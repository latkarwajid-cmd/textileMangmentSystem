import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Printer, Save, Search, Settings2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import './InwardBillsView.css';

const FIRM_STORAGE_KEY = 'textile_inward_bill_firm';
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
const today = () => new Date().toISOString().slice(0, 10);
const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
const money = value => (Number(value) || 0).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const lineAmount = line => Number(((Number(line.quantity) || 0) * (Number(line.rate) || 0)).toFixed(2));
const stateCodeFromGstin = value => String(value || '').trim().match(/^(\d{2})/)?.[1] || '';
const readFirm = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(FIRM_STORAGE_KEY) || '{}');
    return {
      name: saved.name || '',
      address: saved.address || '',
      gstin: saved.gstin || '',
      stateCode: saved.stateCode || stateCodeFromGstin(saved.gstin),
      bankDetails: saved.bankDetails || '',
    };
  } catch (error) {
    console.error('Could not read inward bill firm details:', error);
    return { name: '', address: '', gstin: '', stateCode: '', bankDetails: '' };
  }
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
const dateLabel = value => {
  if (Array.isArray(value)) {
    return `${value[0]}-${String(value[1]).padStart(2, '0')}-${String(value[2]).padStart(2, '0')}`;
  }
  return String(value || '').slice(0, 10) || '-';
};
const sourceIdentity = (type, record, index) => {
  const ids = {
    YARN: record.yarnInwardId,
    SIZING: record.sizingInwardId,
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
  if (type === 'PROCESSING') {
    return records.flatMap(receipt => (receipt.lines || []).map((line, index) => ({
      sourceId: `PROCESSING-${receipt.fabricProcessingReceiptId}-${line.fabricProcessingReceiptLineId ?? index}`,
      recordId: receipt.fabricProcessingReceiptId,
      sourceDate: receipt.receiptDate,
      sourceNo: receipt.challanNo || `Receipt ${receipt.fabricProcessingReceiptId}`,
      description: [
        receipt.processName,
        line.setNo && `Set ${line.setNo}`,
        line.tagaNo && `Taga ${line.tagaNo}`,
        line.lNo && `L No. ${line.lNo}`,
      ].filter(Boolean).join(' · ') || 'Processed fabric',
      quantity: Number(line.receivedMeter) || 0,
      unit: 'm',
      rate: '',
      hsn: '',
      partyName: receipt.processName || '',
    })));
  }

  if (type === 'REWINDING') {
    return records.flatMap(receipt => (receipt.lines || []).map((line, index) => ({
      sourceId: `REWINDING-${receipt.rewindingYarnReceiveId}-${line.rewindingYarnReceiveLineId ?? index}`,
      recordId: receipt.rewindingYarnReceiveId,
      sourceDate: receipt.receiveDate,
      sourceNo: receipt.rewindingIssue?.getpassNo || `Receipt ${receipt.rewindingYarnReceiveId}`,
      description: line.countAndTicket || line.packageType || 'Rewound yarn',
      quantity: Number(line.grossWeightKg) || 0,
      unit: 'Kg',
      rate: '',
      hsn: '',
      partyName: receipt.rewindingIssue?.rewindingName || '',
    })));
  }

  return records.map((record, index) => {
    if (type === 'YARN' || (type === 'REWINDING' && record.type === 'REWOUND')) {
      return {
        sourceId: sourceIdentity(type, record, index),
        recordId: record.yarnInwardId,
        sourceDate: record.inwardDate,
        sourceNo: record.billNo || `Inward ${record.yarnInwardId}`,
        description: [record.count?.countName, record.tickit?.tickitName, record.type]
          .filter(Boolean).join(' · ') || 'Yarn',
        quantity: Number(record.weightKg) || 0,
        unit: 'Kg',
        rate: record.rate ?? '',
        hsn: '',
        partyName: getPartyName('YARN', record),
      };
    }
    if (type === 'SIZING') {
      return {
        sourceId: sourceIdentity(type, record, index),
        recordId: record.sizingInwardId,
        sourceDate: record.inwardDate,
        sourceNo: record.order?.orderNo || record.sizingSet?.setNo || `Inward ${record.sizingInwardId}`,
        description: [record.itemType, record.countAndTicket || record.count?.countName, record.tickit?.tickitName]
          .filter(Boolean).join(' · ') || 'Yarn return from sizing',
        quantity: Number(record.weightKg) || 0,
        unit: 'Kg',
        rate: '',
        hsn: '',
        partyName: getPartyName('SIZING', record),
      };
    }
    if (type === 'WEAVING') {
      return {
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
        hsn: '',
        partyName: getPartyName('WEAVING', record),
      };
    }
    if (type === 'YARN_DYEING') {
      return {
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
        hsn: '',
        partyName: getPartyName('YARN_DYEING', record),
      };
    }
    return null;
  }).filter(Boolean);
};

const getBillLabel = type => BILL_TYPES.find(item => item.value === type)?.label || type;

export const InwardBillsView = () => {
  const { currentTab, parties, addToast } = useApp();
  const [firm, setFirm] = useState(readFirm);
  const [firmSaved, setFirmSaved] = useState(false);
  const [billType, setBillType] = useState('YARN');
  const [inwardDate, setInwardDate] = useState(today);
  const [invoiceDate, setInvoiceDate] = useState(today);
  const [billNo, setBillNo] = useState('');
  const [partyName, setPartyName] = useState('');
  const [partyGstin, setPartyGstin] = useState('');
  const [partyStateCode, setPartyStateCode] = useState('');
  const [sourceData, setSourceData] = useState({ key: '', records: [], error: '' });
  const [search, setSearch] = useState('');
  const [selectedLines, setSelectedLines] = useState([]);
  const [customLine, setCustomLine] = useState({ description: '', quantity: '1', unit: 'Nos' });
  const [savedBills, setSavedBills] = useState([]);
  const [billsLoaded, setBillsLoaded] = useState(false);
  const [savingBill, setSavingBill] = useState(false);
  const [currentBill, setCurrentBill] = useState(null);

  const selectedParty = parties.find(party => normalize(party.partyName) === normalize(partyName));
  const sourceRequestKey = `${currentTab}:${billType}`;
  const sourceRecords = sourceData.key === sourceRequestKey ? sourceData.records : EMPTY_SOURCE_RECORDS;
  const sourceLoading = currentTab === 'bills' && sourceData.key !== sourceRequestKey;
  const sourceError = sourceData.key === sourceRequestKey ? sourceData.error : '';
  const loadingBills = currentTab === 'bills' && !billsLoaded;
  const normalizedSourceRows = useMemo(() => getSourceRows(billType, sourceRecords), [billType, sourceRecords]);
  const availableParties = useMemo(() => [...new Set([
    ...parties.filter(party => party.status !== false).map(party => party.partyName).filter(Boolean),
    ...normalizedSourceRows.map(row => row.partyName).filter(Boolean),
  ])].sort((first, second) => first.localeCompare(second)), [parties, normalizedSourceRows]);
  const filteredSourceRows = useMemo(() => normalizedSourceRows.filter(row => {
    if (partyName && normalize(row.partyName) !== normalize(partyName)) return false;
    const query = normalize(search);
    if (!query) return true;
    return [row.sourceNo, row.sourceDate, row.description, row.partyName]
      .some(value => normalize(value).includes(query));
  }), [normalizedSourceRows, partyName, search]);

  const stateCode = firm.stateCode || stateCodeFromGstin(firm.gstin);
  const buyerState = partyStateCode || stateCodeFromGstin(partyGstin);
  const sameState = Boolean(stateCode && buyerState && stateCode === buyerState);
  const taxableAmount = Number(selectedLines.reduce((sum, line) => sum + lineAmount(line), 0).toFixed(2));
  const cgstAmount = sameState ? Number((taxableAmount * 0.025).toFixed(2)) : 0;
  const sgstAmount = sameState ? Number((taxableAmount * 0.025).toFixed(2)) : 0;
  const igstAmount = stateCode && buyerState && !sameState ? Number((taxableAmount * 0.05).toFixed(2)) : 0;
  const totalAmount = Number((taxableAmount + cgstAmount + sgstAmount + igstAmount).toFixed(2));
  const currentBillLines = currentBill ? parseLines(currentBill.lineItemsJson) : [];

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
      SIZING: () => api.sizingYarnInward.getAll(),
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

  const saveFirmDetails = event => {
    event.preventDefault();
    const next = {
      ...firm,
      stateCode: firm.stateCode || stateCodeFromGstin(firm.gstin),
    };
    try {
      localStorage.setItem(FIRM_STORAGE_KEY, JSON.stringify(next));
      setFirm(next);
      setFirmSaved(true);
      addToast('Firm bill details saved on this device', 'success');
    } catch (error) {
      console.error('Could not save inward bill firm details:', error);
      addToast('Could not save firm details in this browser', 'error');
    }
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
      sourceDate: inwardDate,
      sourceNo: billNo || 'Other',
      description: customLine.description.trim(),
      quantity: Number(customLine.quantity),
      unit: customLine.unit || 'Nos',
      rate: '',
      hsn: '',
    }]);
    setCustomLine({ description: '', quantity: '1', unit: 'Nos' });
  };

  const resetBill = () => {
    setBillType('YARN');
    setInwardDate(today());
    setInvoiceDate(today());
    setBillNo('');
    setPartyName('');
    setPartyGstin('');
    setPartyStateCode('');
    setSearch('');
    setSelectedLines([]);
    setCurrentBill(null);
  };

  const saveBill = async event => {
    event.preventDefault();
    if (!firm.name.trim()) {
      addToast('Enter and save your firm details first', 'error');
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
      inwardDate,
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
    setSavingBill(true);
    try {
      const saved = await api.inwardBills.create(bill);
      setSavedBills(previous => [saved, ...previous]);
      setCurrentBill(saved);
      addToast('Inward bill saved', 'success');
    } catch (error) {
      addToast(error.message || 'Could not save inward bill', 'error');
    } finally {
      setSavingBill(false);
    }
  };

  const startNewBill = () => {
    resetBill();
    setFirmSaved(false);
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
            <span style={{ fontSize: '.78rem', color: 'var(--text-muted)' }}>Saved in this browser and copied onto each printed bill.</span></div>
        </div>
        <form className="bill-firm-form" onSubmit={saveFirmDetails}>
          <label className="form-group"><span>Firm Name *</span><input className="form-control" value={firm.name} onChange={event => { setFirmSaved(false); setFirm(previous => ({ ...previous, name: event.target.value })); }} required /></label>
          <label className="form-group"><span>Address</span><textarea className="form-control" rows="2" value={firm.address} onChange={event => setFirm(previous => ({ ...previous, address: event.target.value }))} /></label>
          <label className="form-group"><span>Firm GSTIN</span><input className="form-control" value={firm.gstin} onChange={event => setFirm(previous => ({ ...previous, gstin: event.target.value.toUpperCase(), stateCode: stateCodeFromGstin(event.target.value) || previous.stateCode }))} /></label>
          <label className="form-group"><span>Firm State Code *</span><input className="form-control" inputMode="numeric" maxLength="2" value={firm.stateCode} onChange={event => setFirm(previous => ({ ...previous, stateCode: event.target.value.replace(/\D/g, '').slice(0, 2) }))} required /></label>
          <label className="form-group bill-firm-bank"><span>Bank Details</span><textarea className="form-control" rows="2" placeholder="Bank name, account number and IFSC" value={firm.bankDetails} onChange={event => setFirm(previous => ({ ...previous, bankDetails: event.target.value }))} /></label>
          <div className="bill-firm-actions"><button type="submit" className="btn btn-secondary"><Save size={15} /> Save Firm Details</button>{firmSaved && <small>Saved</small>}</div>
        </form>
      </div>

      <form className="section-card bill-builder" style={{ marginTop: 16 }} onSubmit={saveBill}>
        <div className="section-card-header"><h4 style={{ margin: 0 }}>Bill Information</h4><span>Choose inward records and enter bill rates.</span></div>
        <div className="bill-header-grid">
          <label className="form-group"><span>Inward Date *</span><input type="date" className="form-control" value={inwardDate} onChange={event => setInwardDate(event.target.value)} required /></label>
          <label className="form-group"><span>Bill Type *</span><select className="form-control" value={billType} onChange={event => { setBillType(event.target.value); setPartyName(''); setPartyGstin(''); setPartyStateCode(''); setSearch(''); setCurrentBill(null); }} required>{BILL_TYPES.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
          <label className="form-group"><span>Invoice Date *</span><input type="date" className="form-control" value={invoiceDate} onChange={event => setInvoiceDate(event.target.value)} required /></label>
          <label className="form-group"><span>Bill No. *</span><input className="form-control" value={billNo} onChange={event => setBillNo(event.target.value)} required /></label>
          <label className="form-group"><span>Party Name *</span><input className="form-control" list="inward-bill-party-options" value={partyName} onChange={event => selectParty(event.target.value)} placeholder="Select or search party" required /><datalist id="inward-bill-party-options">{availableParties.map(name => <option key={name} value={name} />)}</datalist></label>
          <label className="form-group"><span>Party GSTIN</span><input className="form-control" value={partyGstin} onChange={event => { setPartyGstin(event.target.value.toUpperCase()); setPartyStateCode(stateCodeFromGstin(event.target.value) || partyStateCode); }} placeholder="From Parties Master" /></label>
          <label className="form-group"><span>Party State Code *</span><input className="form-control" inputMode="numeric" maxLength="2" value={partyStateCode} onChange={event => setPartyStateCode(event.target.value.replace(/\D/g, '').slice(0, 2))} required /></label>
        </div>
        <div className="bill-selection-heading">
          <div><h4 style={{ margin: 0 }}>Select Inward Records</h4><small>Records are filtered by bill type and party.</small></div>
          <label className="bill-search"><Search size={16} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search challan, date or description" aria-label="Search inward records" /></label>
        </div>
        {sourceError && <div className="bill-error">{sourceError}</div>}
        <div className="table-responsive">
          <table className="data-table bill-source-table">
            <thead><tr><th>Date</th><th>Source / Challan</th><th>Party</th><th>Description</th><th>Qty</th><th>Action</th></tr></thead>
            <tbody>
              {sourceLoading ? <tr><td colSpan="6" className="bill-empty">Loading inward records...</td></tr>
                : filteredSourceRows.length ? filteredSourceRows.map(row => (
                  <tr key={row.sourceId}>
                    <td>{dateLabel(row.sourceDate)}</td><td>{row.sourceNo || '-'}</td><td>{row.partyName || '-'}</td><td>{row.description}</td>
                    <td>{row.quantity.toLocaleString('en-IN', { maximumFractionDigits: 3 })} {row.unit}</td>
                    <td><button type="button" className="btn btn-secondary" disabled={selectedLines.some(line => line.sourceId === row.sourceId)} onClick={() => selectSource(row)}>{selectedLines.some(line => line.sourceId === row.sourceId) ? 'Selected' : 'Select'}</button></td>
                  </tr>
                )) : <tr><td colSpan="6" className="bill-empty">{billType === 'OTHER' ? 'Add custom lines below.' : partyName ? 'No inward records found for this party.' : 'Select a party to show its inward records.'}</td></tr>}
            </tbody>
          </table>
        </div>
        {billType === 'OTHER' && (
          <div className="bill-custom-line">
            <label className="form-group"><span>Description</span><input className="form-control" value={customLine.description} onChange={event => setCustomLine(previous => ({ ...previous, description: event.target.value }))} /></label>
            <label className="form-group"><span>Quantity</span><input type="number" min="0.001" step="0.001" className="form-control" value={customLine.quantity} onChange={event => setCustomLine(previous => ({ ...previous, quantity: event.target.value }))} /></label>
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
          <div><span>Taxable Amount</span><strong>₹ {money(taxableAmount)}</strong></div>
          {sameState ? <>
            <div><span>CGST @ 2.5%</span><strong>₹ {money(cgstAmount)}</strong></div>
            <div><span>SGST @ 2.5%</span><strong>₹ {money(sgstAmount)}</strong></div>
          </> : <div><span>IGST @ 5%</span><strong>₹ {money(igstAmount)}</strong></div>}
          {(!stateCode || !buyerState) && <small>Enter both state codes to calculate GST.</small>}
          <div className="bill-grand-total"><span>Grand Total</span><strong>₹ {money(totalAmount)}</strong></div>
        </div>
        <div className="bill-form-actions">
          <button type="submit" className="btn btn-primary" disabled={savingBill || !firm.name}>{savingBill ? 'Saving...' : <><Save size={16} /> Save Inward Bill</>}</button>
        </div>
      </form>

      <div className="section-card bill-history" style={{ marginTop: 16 }}>
        <div className="section-card-header"><h4 style={{ margin: 0 }}>Saved Bills</h4><span>{savedBills.length} bill{savedBills.length === 1 ? '' : 's'}</span></div>
        <div className="table-responsive">
          <table className="data-table">
            <thead><tr><th>Invoice No.</th><th>Invoice Date</th><th>Inward Date</th><th>Bill Type</th><th>Party</th><th>Total (₹)</th><th>Action</th></tr></thead>
            <tbody>{loadingBills ? <tr><td colSpan="7" className="bill-empty">Loading saved bills...</td></tr>
              : savedBills.length ? savedBills.map(bill => (
                <tr key={bill.inwardBillId}>
                  <td>{bill.billNo}</td><td>{dateLabel(bill.invoiceDate)}</td><td>{dateLabel(bill.inwardDate)}</td><td>{getBillLabel(bill.billType)}</td><td>{bill.partyName}</td><td>{money(bill.totalAmount)}</td>
                  <td><button type="button" className="btn btn-secondary" onClick={() => setCurrentBill(bill)}><FileText size={15} /> View / Print</button></td>
                </tr>
              )) : <tr><td colSpan="7" className="bill-empty">No inward bills have been saved.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {currentBill && (
        <section className="section-card bill-preview-section" style={{ marginTop: 18 }}>
          <div className="section-card-header bill-preview-actions">
            <h4 style={{ margin: 0 }}>Invoice Preview · {currentBill.billNo}</h4>
            <div><button type="button" className="btn btn-secondary" onClick={() => window.print()}><Printer size={16} /> Print Invoice</button><button type="button" className="btn btn-secondary" onClick={() => setCurrentBill(null)}>Close</button></div>
          </div>
          <article className="bill-print-area">
            <div className="bill-print-title">TAX INVOICE</div>
            <header className="bill-print-header">
              <div><h1>{currentBill.firmName}</h1><p>{currentBill.firmAddress || '-'}</p><p><strong>GSTIN:</strong> {currentBill.firmGstin || '-'} <strong>State Code:</strong> {currentBill.firmStateCode}</p></div>
              <div className="bill-invoice-number"><strong>Invoice No.</strong><span>{currentBill.billNo}</span><strong>Invoice Date</strong><span>{dateLabel(currentBill.invoiceDate)}</span></div>
            </header>
            <div className="bill-party-grid">
              <div><strong>Bill To</strong><h3>{currentBill.partyName}</h3><p>{currentBill.partyAddress || '-'}</p><p><strong>GSTIN:</strong> {currentBill.partyGstin || '-'} <strong>State Code:</strong> {currentBill.partyStateCode}</p></div>
              <div><strong>Bill Details</strong><p><strong>Type:</strong> {getBillLabel(currentBill.billType)}</p><p><strong>Inward Date:</strong> {dateLabel(currentBill.inwardDate)}</p><p><strong>Bill No.:</strong> {currentBill.billNo}</p></div>
            </div>
            <table className="bill-print-table">
              <thead><tr><th>#</th><th>Source</th><th>Description of Goods / Services</th><th>HSN/SAC</th><th>Qty</th><th>Rate (₹)</th><th>Amount (₹)</th></tr></thead>
              <tbody>{currentBillLines.map((line, index) => (
                <tr key={line.sourceId || index}><td>{index + 1}</td><td>{line.sourceNo || '-'}</td><td>{line.description}</td><td>{line.hsn || '-'}</td><td>{Number(line.quantity).toLocaleString('en-IN', { maximumFractionDigits: 3 })} {line.unit}</td><td>{money(line.rate)}</td><td>{money(line.amount ?? lineAmount(line))}</td></tr>
              ))}</tbody>
            </table>
            <div className="bill-print-bottom">
              <div className="bill-bank-details"><strong>Bank Details</strong><p>{currentBill.bankDetails || '-'}</p><div className="bill-signature">For {currentBill.firmName}<br /><br /><br />Authorised Signatory</div></div>
              <div className="bill-print-totals">
                <div><span>Taxable Amount</span><strong>₹ {money(currentBill.taxableAmount)}</strong></div>
                {Number(currentBill.cgstAmount) > 0 && <div><span>CGST @ 2.5%</span><strong>₹ {money(currentBill.cgstAmount)}</strong></div>}
                {Number(currentBill.sgstAmount) > 0 && <div><span>SGST @ 2.5%</span><strong>₹ {money(currentBill.sgstAmount)}</strong></div>}
                {Number(currentBill.igstAmount) > 0 && <div><span>IGST @ 5%</span><strong>₹ {money(currentBill.igstAmount)}</strong></div>}
                <div className="bill-print-grand"><span>Grand Total</span><strong>₹ {money(currentBill.totalAmount)}</strong></div>
              </div>
            </div>
            <footer className="bill-print-footer">This is a computer-generated inward bill.</footer>
          </article>
        </section>
      )}
    </div>
  );
};

export default InwardBillsView;
