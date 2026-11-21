import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Edit2, Eye, PackageCheck, Plus, Save, Sparkles, Trash2, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { Modal } from '../components/Modal';
import { SelectionButton } from '../components/SelectionButton';
import { formatDateDDMMYYYY, todayISO } from '../utils/dateFormat';

const emptyForm = () => ({
  sizingSetId: '',
  weaverName: '',
  quality: '',
  selectedAllocationIds: [],
  inwardDate: todayISO(),
  challanNo: '',
  taga: '',
  meter: '',
  weight: '',
  weightGramPerMeter: '',
  tagaRows: [emptyTagaRow()],
});

function emptyTagaRow() {
  return { tagaNo: '', meter: '', weight: '', gram: '', lNo: '' };
}

function calculateWeightGramPerMeter(weight, meter) {
  const weightKg = Number(weight);
  const meterValue = Number(meter);
  if (!String(weight ?? '').trim() || !String(meter ?? '').trim()
      || !Number.isFinite(weightKg) || !Number.isFinite(meterValue) || meterValue <= 0) {
    return '';
  }
  return ((weightKg * 1000) / meterValue).toFixed(3);
}

function getTagaTotals(rows) {
  const populatedRows = rows.filter(row =>
    Object.values(row).some(value => String(value ?? '').trim() !== '')
  );
  const sum = field => Number(populatedRows.reduce(
    (total, row) => total + (Number(row[field]) || 0),
    0
  ).toFixed(3));

  return {
    taga: populatedRows.length,
    meter: sum('meter'),
    weight: sum('weight'),
  };
}

function getBeamWeaverName(storedAt = '') {
  const value = String(storedAt).trim();
  const weaverFirst = value.match(/^weaver\s*\(\s*(.+?)\s*\)$/i);
  const weaverLast = value.match(/^(.+?)\s*\(\s*weaver\s*\)$/i);
  const weaverPrefix = value.match(/^weaver\s*:\s*(.+)$/i);
  const weaverDash = value.match(/^weaver\s*[-–]\s*(.+)$/i);
  return (weaverFirst?.[1] || weaverLast?.[1] || weaverPrefix?.[1] || weaverDash?.[1] || value).trim();
}

const getRecordWeaverName = (record, beams = []) => {
  const assignedWeaver = beam => getBeamWeaverName(beam.storedAt);
  const linkedBeam = beams.find(beam => String(beam.beamId) === String(record.beamInwardId));
  const sizingSetId = record.sizingSet?.sizingSetId;
  const quality = normalizeQuality(record.quality || record.sizingSet?.quality || '');
  const matchingSetWeavers = [...new Set(beams
    .filter(beam => !beam.archived
      && String(beam.status || '').toUpperCase() !== 'DELETED'
      && String(beam.sizingSet?.sizingSetId) === String(sizingSetId)
      && normalizeQuality(beam.sizingSet?.quality || beam.quality || '') === quality)
    .map(assignedWeaver)
    .filter(Boolean))];

  if (matchingSetWeavers.length === 1) return matchingSetWeavers[0];
  if (linkedBeam?.storedAt) return assignedWeaver(linkedBeam);
  return String(record.weaverName || '').trim();
};

function normalizeWeaverName(name = '') {
  return String(name).trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function normalizeQuality(quality = '') {
  return String(quality).trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

export const FabricInwardFromWeaverView = () => {
  const { addToast } = useApp();
  const [sizingSets, setSizingSets] = useState([]);
  const [beamRecords, setBeamRecords] = useState([]);
  const [records, setRecords] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [viewingRecord, setViewingRecord] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [documentFile, setDocumentFile] = useState(null);
  const [extracting, setExtracting] = useState(false);
  const [tagaRowsToAdd, setTagaRowsToAdd] = useState('1');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [sets, inwardRecords, beams] = await Promise.all([
        api.sizingSets.getAll(),
        api.fabricInwardFromWeavers.getAll(),
        api.beamInward.getAll(),
      ]);
      setSizingSets(Array.isArray(sets) ? sets.filter(set => set.status !== 'DELETED') : []);
      setRecords(Array.isArray(inwardRecords) ? inwardRecords : []);
      setBeamRecords(Array.isArray(beams) ? beams : []);
    } catch (error) {
      addToast(error.message || 'Could not load fabric inward records', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedSet = useMemo(
    () => sizingSets.find(set => String(set.sizingSetId) === String(form.sizingSetId)),
    [sizingSets, form.sizingSetId]
  );
  const allBeamAllocations = useMemo(() => beamRecords
    .filter(beam => !beam.archived && String(beam.status || '').toUpperCase() !== 'DELETED')
    .map(beam => ({
      beamId: beam.beamId,
      sizingSetId: beam.sizingSet?.sizingSetId || '',
      setNo: beam.sizingSet?.setNo || beam.setNo || '',
      orderNo: beam.sizingSet?.order?.orderNo || '',
      weaverName: getBeamWeaverName(beam.storedAt),
      quality: beam.sizingSet?.quality || beam.quality || '',
      meter: Number(beam.meter || 0),
    }))
    .filter(row => row.weaverName)
    .sort((first, second) => {
      const weaverOrder = first.weaverName.localeCompare(second.weaverName);
      if (weaverOrder !== 0) return weaverOrder;
      return (first.setNo || '').localeCompare(second.setNo || '');
    }),
  [beamRecords]);
  const weaversForAvailableSelection = useMemo(() => {
    const grouped = new Map();
    allBeamAllocations.forEach(beam => {
      const key = normalizeWeaverName(beam.weaverName);
      if (!grouped.has(key)) {
        grouped.set(key, { key, name: beam.weaverName, totalMeter: 0 });
      }
      const group = grouped.get(key);
      group.totalMeter += Number(beam.meter || 0);
    });
    return [...grouped.values()].sort((first, second) => first.name.localeCompare(second.name));
  }, [allBeamAllocations]);
  const selectedWeaver = weaversForAvailableSelection.find(weaver =>
    weaver.key === normalizeWeaverName(form.weaverName)
  );
  const selectionRowsForWeaver = useMemo(() => allBeamAllocations.filter(row =>
    normalizeWeaverName(row.weaverName) === normalizeWeaverName(form.weaverName)
  ), [allBeamAllocations, form.weaverName]);
  const qualitiesForSelectedWeaver = useMemo(() => [...new Map(selectionRowsForWeaver
    .filter(row => row.quality)
    .map(row => [normalizeQuality(row.quality), row.quality])).values()]
    .sort((first, second) => first.localeCompare(second)),
  [selectionRowsForWeaver]);
  const selectedQualityForWeaver = form.quality || '';
  const selectedQualityRowsForWeaver = useMemo(() => selectionRowsForWeaver.filter(row =>
    normalizeQuality(row.quality) === normalizeQuality(selectedQualityForWeaver)
  ), [selectionRowsForWeaver, selectedQualityForWeaver]);
  const selectedSetRowsForWeaver = selectedQualityRowsForWeaver;
  const groupedAllocationsForWeaver = useMemo(() => {
    const groups = new Map();
    selectedSetRowsForWeaver.forEach(row => {
      const key = `${row.sizingSetId}:${normalizeQuality(row.quality)}`;
      const current = groups.get(key) || {
        key,
        sizingSetId: row.sizingSetId,
        setNo: row.setNo,
        orderNo: row.orderNo,
        weaverName: row.weaverName,
        quality: row.quality,
        beamIds: [],
        meter: 0,
      };
      current.beamIds.push(String(row.beamId));
      current.meter += Number(row.meter || 0);
      groups.set(key, current);
    });
    return [...groups.values()];
  }, [selectedSetRowsForWeaver]);
  const selectedAllocationIds = Array.isArray(form.selectedAllocationIds) ? form.selectedAllocationIds : [];
  const selectedAllocationRows = useMemo(() => selectedSetRowsForWeaver.filter(row =>
    selectedAllocationIds.includes(String(row.beamId))
  ), [selectedAllocationIds, selectedSetRowsForWeaver]);
  const selectedAllocationMeter = selectedAllocationRows.reduce((total, row) => total + Number(row.meter || 0), 0);
  const selectedSetForSelectedAllocation = selectedAllocationRows[0]?.sizingSetId ? String(selectedAllocationRows[0].sizingSetId) : String(form.sizingSetId || '');
  const selectedSetDisplayName = useMemo(() => {
    const directMatch = selectedSetRowsForWeaver.find(row => String(row.sizingSetId) === String(form.sizingSetId));
    if (directMatch?.setNo) return directMatch.setNo;
    if (selectedSetForSelectedAllocation) {
      return sizingSets.find(set => String(set.sizingSetId) === String(selectedSetForSelectedAllocation))?.setNo || '';
    }
    return '';
  }, [form.sizingSetId, selectedSetForSelectedAllocation, selectedSetRowsForWeaver, sizingSets]);
  const orderNo = selectedSet?.order?.orderNo || '';
  const customerName = selectedSet?.order?.party?.partyName || selectedSet?.party?.partyName || '';
  // Preserve compatibility with forms already mounted by Vite HMR before taga rows were added.
  const tagaRows = Array.isArray(form.tagaRows) ? form.tagaRows : [emptyTagaRow()];
  const tagaTotals = useMemo(() => getTagaTotals(tagaRows), [tagaRows]);
  const previouslyReceivedMeters = selectedWeaver
    ? records
      .filter(record => {
        if (record.fabricInwardId === editingRecord?.fabricInwardId) return false;
        const recordWeaver = getRecordWeaverName(record, beamRecords);
        const recordQuality = record.quality || record.sizingSet?.quality || selectedQualityForWeaver;
        return normalizeWeaverName(recordWeaver) === selectedWeaver.key
          && normalizeQuality(recordQuality) === normalizeQuality(selectedQualityForWeaver)
          && (!selectedSetForSelectedAllocation
            || String(record.sizingSet?.sizingSetId || '') === selectedSetForSelectedAllocation);
      })
      .reduce((total, record) => total + Number(record.meter || 0), 0)
    : 0;
  const totalMetersForQuality = selectedSetRowsForWeaver.reduce((total, row) => total + Number(row.meter || 0), 0);
  const allocatedMeters = selectedAllocationIds.length ? selectedAllocationMeter : totalMetersForQuality;
  const currentEntryMeters = Number.isFinite(Number(form.meter)) ? Number(form.meter) : 0;
  const receivedMeters = previouslyReceivedMeters + currentEntryMeters;
  const remainingMeters = allocatedMeters - receivedMeters;

  const openNew = () => {
    setEditingRecord(null);
    setForm(emptyForm());
    setDocumentFile(null);
    setTagaRowsToAdd('1');
    setFormOpen(true);
  };

  const openEdit = record => {
    setEditingRecord(record);
    setDocumentFile(null);
    setForm({
      sizingSetId: String(record.sizingSet?.sizingSetId || sizingSets.find(set => set.setNo === record.setNo)?.sizingSetId || ''),
      weaverName: getRecordWeaverName(record, beamRecords),
      quality: String(record.quality || record.sizingSet?.quality || ''),
      selectedAllocationIds: [],
      inwardDate: record.inwardDate || todayISO(),
      challanNo: record.challanNo || '',
      taga: record.taga || '',
      meter: record.meter ?? '',
      weight: record.weight ?? '',
      weightGramPerMeter: calculateWeightGramPerMeter(record.weight, record.meter),
      tagaRows: Array.isArray(record.tagaRows) && record.tagaRows.length ? record.tagaRows.map(row => ({
        tagaNo: row.tagaNo ?? '', meter: row.meter ?? '', weight: row.weight ?? '', gram: row.gram ?? '', lNo: row.lNo ?? '',
      })) : [emptyTagaRow()],
    });
    setFormOpen(true);
  };

  const toggleAllocationSelection = allocation => setForm(previous => {
    const groupIds = allocation.beamIds.map(String);
    const isSelected = groupIds.every(id => previous.selectedAllocationIds?.includes(id));
    return {
      ...previous,
      selectedAllocationIds: isSelected ? [] : groupIds,
      sizingSetId: isSelected ? '' : String(allocation.sizingSetId || ''),
    };
  });

  const submit = async event => {
    event.preventDefault();
    if (!selectedWeaver) {
      addToast('Select a weaver from Beam Inward first', 'error');
      return;
    }
    if (!selectedAllocationIds.length) {
      addToast('Select at least one beam allocation row for the selected weaver', 'error');
      return;
    }
    const resolvedSizingSetId = selectedAllocationRows[0]?.sizingSetId ? Number(selectedAllocationRows[0].sizingSetId) : Number(form.sizingSetId || 0);
    if (!resolvedSizingSetId) {
      addToast('Select a valid sizing set for this weaver', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        sizingSetId: resolvedSizingSetId,
        beamInwardId: selectedAllocationRows.length === 1 ? Number(selectedAllocationRows[0].beamId) : null,
        weaverName: selectedWeaver.name,
        inwardDate: form.inwardDate,
        challanNo: form.challanNo.trim(),
        taga: form.taga.trim(),
        meter: Number(form.meter),
        weight: Number(form.weight),
        weightGramPerMeter: form.weightGramPerMeter === '' ? null : Number(form.weightGramPerMeter),
        tagaRows: tagaRows
          .filter(row => row.tagaNo || row.meter || row.weight || row.gram || row.lNo)
          .map((row, index) => ({
            srNo: index + 1,
            tagaNo: row.tagaNo,
            meter: row.meter === '' ? null : Number(row.meter),
            weight: row.weight === '' ? null : Number(row.weight),
            gram: row.gram === '' ? null : Number(row.gram),
            lNo: row.lNo,
          })),
      };
      if (editingRecord) {
        await api.fabricInwardFromWeavers.update(editingRecord.fabricInwardId, payload);
      } else {
        await api.fabricInwardFromWeavers.create(payload);
      }
      addToast(editingRecord ? 'Fabric inward record updated' : 'Fabric inward from weaver saved', 'success');
      setFormOpen(false);
      setEditingRecord(null);
      setForm(emptyForm());
      setDocumentFile(null);
      const refreshed = await api.fabricInwardFromWeavers.getAll();
      setRecords(Array.isArray(refreshed) ? refreshed : []);
    } catch (error) {
      addToast(error.message || 'Could not save fabric inward record', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateTagaRow = (index, field, value) => setForm(previous => {
    const rows = Array.isArray(previous.tagaRows) ? previous.tagaRows : [emptyTagaRow()];
    const tagaRows = rows.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row);
    const totals = getTagaTotals(tagaRows);
    return {
      ...previous,
      taga: String(totals.taga),
      meter: String(totals.meter),
      weight: String(totals.weight),
      weightGramPerMeter: calculateWeightGramPerMeter(totals.weight, totals.meter),
      tagaRows,
    };
  });

  const addTagaRow = () => {
    const count = Number(tagaRowsToAdd);
    if (!Number.isInteger(count) || count < 1) {
      addToast('Enter a whole number of rows greater than zero', 'error');
      return;
    }
    setForm(previous => {
      const currentRows = Array.isArray(previous.tagaRows) ? previous.tagaRows : [emptyTagaRow()];
      return {
        ...previous,
        tagaRows: [...currentRows, ...Array.from({ length: count }, emptyTagaRow)],
      };
    });
  };

  const extractTagaDetails = async () => {
    if (!documentFile) {
      addToast('Choose a PDF or JPEG challan first', 'error');
      return;
    }
    setExtracting(true);
    try {
      const extracted = await api.fabricInwardFromWeavers.extractTagaRows(documentFile);
      const extractedRows = Array.isArray(extracted.tagaRows) ? extracted.tagaRows.map(row => ({
        tagaNo: row.tagaNo || '',
        meter: row.meter == null ? '' : String(row.meter),
        weight: row.weight == null ? '' : String(row.weight),
        gram: row.gram == null ? '' : String(row.gram),
        lNo: row.lNo || '',
      })) : [];
      const totals = getTagaTotals(extractedRows);
      setForm(previous => ({
        ...previous,
        challanNo: extracted.challanNo || previous.challanNo,
        taga: extractedRows.length ? String(totals.taga) : extracted.taga == null ? previous.taga : String(extracted.taga),
        meter: extractedRows.length ? String(totals.meter) : extracted.meter == null ? previous.meter : String(extracted.meter),
        weight: extractedRows.length ? String(totals.weight) : extracted.weight == null ? previous.weight : String(extracted.weight),
        weightGramPerMeter: calculateWeightGramPerMeter(
          extractedRows.length ? totals.weight : extracted.weight == null ? previous.weight : extracted.weight,
          extractedRows.length ? totals.meter : extracted.meter == null ? previous.meter : extracted.meter
        ),
        tagaRows: extractedRows.length ? [...extractedRows, emptyTagaRow()] : previous.tagaRows,
      }));
      addToast(`Extracted ${extractedRows.length} Taga detail row(s). Review the values before saving.`, 'success');
    } catch (error) {
      addToast(error.message || 'Could not extract Taga details from this file', 'error');
    } finally {
      setExtracting(false);
    }
  };

  const removeTagaRow = index => setForm(previous => {
    const rows = Array.isArray(previous.tagaRows) ? previous.tagaRows : [emptyTagaRow()];
    const tagaRows = rows.length === 1 ? [emptyTagaRow()] : rows.filter((_, rowIndex) => rowIndex !== index);
    const totals = getTagaTotals(tagaRows);
    return {
      ...previous,
      taga: String(totals.taga),
      meter: String(totals.meter),
      weight: String(totals.weight),
      weightGramPerMeter: calculateWeightGramPerMeter(totals.weight, totals.meter),
      tagaRows,
    };
  });

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      await api.fabricInwardFromWeavers.delete(itemToDelete.fabricInwardId);
      addToast('Fabric inward record deleted', 'success');
      setItemToDelete(null);
      const refreshed = await api.fabricInwardFromWeavers.getAll();
      setRecords(Array.isArray(refreshed) ? refreshed : []);
    } catch (error) {
      addToast(error.message || 'Could not delete fabric inward record', 'error');
    }
  };

  return (
    <div className="content-area">
      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">
            <PackageCheck size={20} color="var(--primary-blue)" />
            <div>
              <h3 style={{ margin: 0 }}>Fabric Inward from Weaver</h3>
              <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>Fabric received against a sizing set</span>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={16} /> New Fabric Inward
          </button>
        </div>

        <div className="table-responsive" style={{ marginTop: 20 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Sr. No.</th>
                <th>Set No</th>
                <th>Inward Date</th>
                <th>P.S / Challan No.</th>
                <th>Order No</th>
                <th>Customer</th>
                <th>Weaver</th>
                <th>Quality</th>
                <th>Taga</th>
                <th>Meter</th>
                <th>Weight (Kg)</th>
                <th>Weight (Gram / Meter)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="13" style={{ textAlign: 'center', padding: 28 }}>Loading fabric inward records...</td></tr>
              ) : records.length ? records.map((record, index) => (
                <tr key={record.fabricInwardId}>
                  <td>{index + 1}</td>
                  <td>{record.setNo || record.sizingSet?.setNo || '-'}</td>
                  <td>{formatDateDDMMYYYY(record.inwardDate)}</td>
                  <td>{record.challanNo || '-'}</td>
                  <td>{record.orderNo || '-'}</td>
                  <td>{record.sizingSet?.order?.party?.partyName || record.sizingSet?.party?.partyName || '-'}</td>
                  <td>{getRecordWeaverName(record, beamRecords) || '-'}</td>
                  <td>{record.quality || '-'}</td>
                  <td>{record.taga || '-'}</td>
                  <td>{record.meter ?? '-'}</td>
                  <td>{record.weight ?? '-'}</td>
                  <td>{record.weightGramPerMeter ?? '-'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn-icon" title="View record" onClick={() => setViewingRecord(record)}><Eye size={15} /></button>
                      <button type="button" className="btn-icon" title="Edit record" onClick={() => openEdit(record)}><Edit2 size={15} /></button>
                      <button type="button" className="btn-icon" title="Delete record" style={{ color: 'var(--color-danger)' }} onClick={() => setItemToDelete(record)}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="13" style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>No fabric inward records yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={formOpen} onClose={() => { setFormOpen(false); setEditingRecord(null); }} title={editingRecord ? 'Edit Fabric Inward' : 'New Fabric Inward'} size="lg">
        <form onSubmit={submit}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label>Weaver *</label>
              <select className="form-control" value={form.weaverName} onChange={event => setForm(previous => ({ ...previous, weaverName: event.target.value, quality: '', selectedAllocationIds: [], sizingSetId: '' }))} required>
                <option value="">Select a weaver from Beam Inward</option>
                {weaversForAvailableSelection.map(weaver => (
                  <option key={weaver.key} value={weaver.name}>
                    {`${weaver.name} · ${weaver.totalMeter.toFixed(3)} m total beam meter`}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Quality *</label>
              <select className="form-control" value={form.quality} onChange={event => setForm(previous => ({
                ...previous,
                quality: event.target.value,
                selectedAllocationIds: [],
                sizingSetId: '',
              }))} disabled={!form.weaverName} required>
                <option value="">Select quality</option>
                {qualitiesForSelectedWeaver.map(value => (
                  <option key={normalizeQuality(value)} value={value}>{value}</option>
                ))}
              </select>
            </div>
            {selectedWeaver && form.quality && (
              <div style={{ gridColumn: '1 / -1' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                  <div style={{ padding: 12, borderRadius: 8, background: '#eff6ff', color: '#1d4ed8' }}>
                    <strong>{selectedWeaver.name} · Total meter for selected allocation</strong><div>{allocatedMeters.toFixed(3)} m</div>
                  </div>
                  <div style={{ padding: 12, borderRadius: 8, background: '#f5f3ff', color: '#6d28d9' }}>
                    <strong><CheckCircle2 size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />Received for selected quality</strong><div>{receivedMeters.toFixed(3)} m</div>
                  </div>
                  <div style={{ padding: 12, borderRadius: 8, background: remainingMeters > 0 ? '#f0fdf4' : '#fef2f2', color: remainingMeters > 0 ? '#15803d' : '#b91c1c' }}>
                    <strong>{remainingMeters > 0 ? <CheckCircle2 size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} /> : <AlertTriangle size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />}Remaining</strong><div>{remainingMeters.toFixed(3)} m</div>
                  </div>
                </div>
                <div className="table-responsive" style={{ marginTop: 12 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Select</th>
                        <th>Order No</th>
                        <th>Set No</th>
                        <th>Weaver</th>
                        <th>Quality</th>
                        <th>Meter</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupedAllocationsForWeaver.map(row => {
                        const selected = row.beamIds.every(id => selectedAllocationIds.includes(id));
                        return (
                        <tr key={row.key}>
                          <td>
                            <SelectionButton
                              selected={selected}
                              onClick={() => toggleAllocationSelection(row)}
                              ariaLabel={`${selected ? 'Deselect' : 'Select'} beam meters for set ${row.setNo} and quality ${row.quality}`}
                            />
                          </td>
                          <td>{row.orderNo || '-'}</td>
                          <td>{row.setNo || '-'}</td>
                          <td>{row.weaverName || '-'}</td>
                          <td>{row.quality || '-'}</td>
                          <td>{Number(row.meter || 0).toFixed(3)}</td>
                        </tr>
                      );})}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <div className="form-group">
              <label>Inward Date *</label>
              <input type="date" className="form-control" value={form.inwardDate} onChange={event => setForm(previous => ({ ...previous, inwardDate: event.target.value }))} required />
            </div>
            <div className="form-group">
              <label>P.S / Challan Number *</label>
              <input className="form-control" value={form.challanNo} onChange={event => setForm(previous => ({ ...previous, challanNo: event.target.value }))} required />
            </div>
            <div className="form-group">
              <label>Order No</label>
              <input className="form-control" value={orderNo} readOnly placeholder="Fetched from Set No" />
            </div>
            <div className="form-group">
              <label>Customer</label>
              <input className="form-control" value={customerName} readOnly placeholder="Fetched from Sizing Set" />
            </div>
            <div className="form-group">
              <label>Set No</label>
              <input className="form-control" value={selectedSetDisplayName} readOnly placeholder="Select a set row below" />
            </div>
            <div className="form-group">
              <label>Taga *</label>
              <input type="number" min="0" step="1" className="form-control" value={form.taga} onChange={event => setForm(previous => ({ ...previous, taga: event.target.value }))} required />
            </div>
            <div className="form-group">
              <label>Meter *</label>
              <input type="number" min="0" step="0.001" className="form-control" value={form.meter} onChange={event => setForm(previous => ({
                ...previous,
                meter: event.target.value,
                weightGramPerMeter: calculateWeightGramPerMeter(previous.weight, event.target.value),
              }))} required />
            </div>
            <div className="form-group">
              <label>Weight (Kg) *</label>
              <input type="number" min="0" step="0.001" className="form-control" value={form.weight} onChange={event => setForm(previous => ({
                ...previous,
                weight: event.target.value,
                weightGramPerMeter: calculateWeightGramPerMeter(event.target.value, previous.meter),
              }))} required />
            </div>
            <div className="form-group">
              <label>Weight Gram per Meter *</label>
              <input type="number" min="0" step="0.001" className="form-control" value={form.weightGramPerMeter} readOnly placeholder="Calculated from weight and meter" />
            </div>
          </div>
          <div className="section-card" style={{ marginTop: 18 }}>
            <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <h4 style={{ margin: 0 }}>Taga Details</h4>
                <span style={{ color: 'var(--text-muted)', fontSize: '.8rem' }}>Add individual taga measurements and L No.</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'end', gap: 8 }}>
                <div className="form-group" style={{ margin: 0, width: 110 }}>
                  <label htmlFor="fabric-inward-taga-row-count">Rows to add</label>
                  <input
                    id="fabric-inward-taga-row-count"
                    type="number"
                    min="1"
                    step="1"
                    className="form-control"
                    value={tagaRowsToAdd}
                    onChange={event => setTagaRowsToAdd(event.target.value)}
                  />
                </div>
                <button type="button" className="btn btn-secondary" onClick={addTagaRow}><Plus size={15} /> Add Row</button>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 10, padding: '14px 16px', borderBottom: '1px solid var(--border-color, #e5eaf1)' }}>
              <div className="form-group" style={{ margin: 0, flex: '1 1 280px' }}>
                <label htmlFor="fabric-inward-document">Upload challan (PDF or JPEG)</label>
                <input id="fabric-inward-document" type="file" className="form-control" accept="application/pdf,image/jpeg,.pdf,.jpg,.jpeg" onChange={event => setDocumentFile(event.target.files?.[0] || null)} />
              </div>
              <button type="button" className="btn btn-secondary" onClick={extractTagaDetails} disabled={!documentFile || extracting}>
                {extracting ? <Sparkles size={16} /> : <Upload size={16} />}
                {extracting ? 'Reading challan...' : 'Fill from document'}
              </button>
              <small style={{ flexBasis: '100%', color: 'var(--text-muted)' }}>The document is sent to Gemini for extraction and is not stored by this app. Check the extracted values before saving.</small>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead><tr><th>Sr. No.</th><th>Taga No.</th><th>Meter</th><th>Weight</th><th>Gram</th><th>L No.</th><th>Action</th></tr></thead>
                <tbody>{tagaRows.map((row, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>
                    <td><input className="form-control" value={row.tagaNo} onChange={event => updateTagaRow(index, 'tagaNo', event.target.value)} placeholder="Taga no." /></td>
                    <td><input type="number" min="0" step="0.001" className="form-control" value={row.meter} onChange={event => updateTagaRow(index, 'meter', event.target.value)} placeholder="Meter" /></td>
                    <td><input type="number" min="0" step="0.001" className="form-control" value={row.weight} onChange={event => updateTagaRow(index, 'weight', event.target.value)} placeholder="Weight" /></td>
                    <td><input type="number" min="0" step="0.001" className="form-control" value={row.gram} onChange={event => updateTagaRow(index, 'gram', event.target.value)} placeholder="Gram" /></td>
                    <td><input className="form-control" value={row.lNo} onChange={event => updateTagaRow(index, 'lNo', event.target.value)} placeholder="L No." /></td>
                    <td><button type="button" className="btn-icon" title="Remove row" onClick={() => removeTagaRow(index)}><Trash2 size={15} /></button></td>
                  </tr>
                ))}</tbody>
                <tfoot>
                  <tr>
                    <th colSpan="2">Total ({tagaTotals.taga} Taga)</th>
                    <th>{tagaTotals.meter.toFixed(3)}</th>
                    <th>{tagaTotals.weight.toFixed(3)}</th>
                    <th colSpan="3"></th>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}><Save size={16} /> {saving ? 'Saving...' : editingRecord ? 'Update Fabric Inward' : 'Save Fabric Inward'}</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(viewingRecord)} onClose={() => setViewingRecord(null)} title="Fabric Inward Details">
        {viewingRecord && (
          <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
            {[
              ['Set No', viewingRecord.setNo || viewingRecord.sizingSet?.setNo],
              ['Inward Date', viewingRecord.inwardDate],
              ['P.S / Challan No.', viewingRecord.challanNo],
              ['Order No', viewingRecord.orderNo],
              ['Customer', viewingRecord.sizingSet?.order?.party?.partyName || viewingRecord.sizingSet?.party?.partyName],
              ['Weaver', getRecordWeaverName(viewingRecord, beamRecords)],
              ['Quality', viewingRecord.quality],
              ['Taga', viewingRecord.taga],
              ['Meter', viewingRecord.meter],
              ['Weight (Kg)', viewingRecord.weight],
              ['Weight (Gram / Meter)', viewingRecord.weightGramPerMeter],
            ].map(([label, value]) => (
              <div key={label}>
                <div style={{ color: 'var(--text-muted)', fontSize: '.78rem' }}>{label}</div>
                <div style={{ fontWeight: 600 }}>{value ?? '-'}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 20 }}>
            <h4 style={{ margin: '0 0 10px' }}>Taga Details</h4>
            <div className="table-responsive">
              <table className="data-table">
                <thead><tr><th>Sr. No.</th><th>Taga No.</th><th>Meter</th><th>Weight</th><th>Gram</th><th>L No.</th></tr></thead>
                <tbody>{Array.isArray(viewingRecord.tagaRows) && viewingRecord.tagaRows.length ? viewingRecord.tagaRows.map((row, index) => (
                  <tr key={row.fabricInwardTagaRowId || index}>
                    <td>{row.srNo || index + 1}</td><td>{row.tagaNo || '-'}</td><td>{row.meter ?? '-'}</td>
                    <td>{row.weight ?? '-'}</td><td>{row.gram ?? '-'}</td><td>{row.lNo || '-'}</td>
                  </tr>
                )) : <tr><td colSpan="6" style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>No individual taga details were entered.</td></tr>}</tbody>
              </table>
            </div>
          </div>
          </>
        )}
      </Modal>

      <Modal isOpen={Boolean(itemToDelete)} onClose={() => setItemToDelete(null)} title="Confirm Fabric Inward Deletion">
        <p style={{ color: 'var(--text-muted)', marginBottom: 20 }}>
          Are you sure you want to delete fabric inward record <strong style={{ color: 'var(--text-main)' }}>#{itemToDelete?.fabricInwardId} ({itemToDelete?.challanNo || 'No Challan No'})</strong>?
        </p>
        <div className="modal-footer" style={{ padding: 0, border: 'none', background: 'transparent' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setItemToDelete(null)}>Cancel</button>
          <button type="button" className="btn btn-danger" onClick={confirmDelete}>Delete Record</button>
        </div>
      </Modal>

    </div>
  );
};
