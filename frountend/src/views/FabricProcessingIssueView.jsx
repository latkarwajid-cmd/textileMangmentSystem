import React, { useEffect, useState } from 'react';
import { CheckSquare, Edit2, Eye, PackageCheck, Plus, Save, Square, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { Modal } from '../components/Modal';
import { SelectionButton } from '../components/SelectionButton';
import { formatDateDDMMYYYY, todayISO } from '../utils/dateFormat';

const hasRemainingFabric = record =>
  (record.tagaRows || []).some(row => !row.issuedForProcessing);

export const FabricProcessingIssueView = () => {
  const { addToast } = useApp();
  const [records, setRecords] = useState([]);
  const [issues, setIssues] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [parties, setParties] = useState([]);
  const [historyQuery, setHistoryQuery] = useState('');
  const [sourceInwardId, setSourceInwardId] = useState('');
  const [selectedTagaIds, setSelectedTagaIds] = useState([]);
  const [processName, setProcessName] = useState('');
  const [processingFormOpen, setProcessingFormOpen] = useState(false);
  const [processingChallanNo, setProcessingChallanNo] = useState('');
  const [viewingIssue, setViewingIssue] = useState(null);
  const [editingIssue, setEditingIssue] = useState(null);
  const [editIssueForm, setEditIssueForm] = useState({ issueDate: '', processName: '', processingChallanNo: '' });
  const [editRetainedLineIds, setEditRetainedLineIds] = useState([]);
  const [updatingIssue, setUpdatingIssue] = useState(false);
  const [issueToDelete, setIssueToDelete] = useState(null);
  const [issueDate, setIssueDate] = useState(todayISO());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [inward, history, partiesData, receiptData] = await Promise.all([
        api.fabricInwardFromWeavers.getAll(),
        api.fabricProcessingIssues.getAll(),
        api.parties.getAll(),
        api.fabricProcessingReceipts.getAll(),
      ]);
      setRecords(Array.isArray(inward) ? inward : []);
      setIssues(Array.isArray(history) ? history : []);
      setParties(Array.isArray(partiesData) ? partiesData : []);
      setReceipts(Array.isArray(receiptData) ? receiptData : []);
    } catch (error) {
      addToast(error.message || 'Could not load fabric processing data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const selectableInwards = records
    .filter(record => !record.archived && hasRemainingFabric(record))
    .sort((first, second) =>
      Number(second.fabricInwardId || 0) - Number(first.fabricInwardId || 0)
    );
  const inwardGroups = [...selectableInwards.reduce((groups, record) => {
    const sizingSetId = record.sizingSet?.sizingSetId;
    const quality = String(record.quality || record.sizingSet?.quality || '').trim();
    const key = `${sizingSetId}|${quality.toLocaleLowerCase()}`;
    const group = groups.get(key) || { key, records: [], quality };
    group.records.push(record);
    groups.set(key, group);
    return groups;
  }, new Map()).values()].map(group => ({
    ...group,
    representative: group.records[0],
    availableTagaRows: group.records.flatMap(record => (record.tagaRows || [])
      .filter(row => !row.issuedForProcessing)
      .map(row => ({
        ...row,
        sourceInwardId: record.fabricInwardId,
        sourceChallanNo: record.challanNo,
      }))),
    challanNos: [...new Set(group.records.map(record => record.challanNo).filter(Boolean))],
    weaverNames: [...new Set(group.records.map(record => record.weaverName).filter(Boolean))],
    meter: group.records.reduce((total, record) => total + Number(record.meter || 0), 0),
    weight: group.records.reduce((total, record) => total + Number(record.weight || 0), 0),
  }));
  const selectedInwardGroup = inwardGroups.find(group => group.key === sourceInwardId);
  const selectedInward = selectedInwardGroup?.representative;
  const availableTagaRows = selectedInwardGroup?.availableTagaRows || [];
  const availableTagaIds = availableTagaRows.map(row => String(row.fabricInwardTagaRowId));
  const allTagasSelected = availableTagaIds.length > 0
    && availableTagaIds.every(id => selectedTagaIds.includes(id));
  const selectedTagaRows = availableTagaRows.filter(row =>
    selectedTagaIds.includes(String(row.fabricInwardTagaRowId))
  );
  const selectedTotals = selectedTagaRows.reduce((totals, row) => ({
    taga: totals.taga + 1,
    meter: totals.meter + Number(row.meter || 0),
    weight: totals.weight + Number(row.weight || 0),
  }), { taga: 0, meter: 0, weight: 0 });
  const processParties = parties
    .filter(party => party.status !== false && String(party.partyType || '').toUpperCase() === 'PROCESS')
    .sort((first, second) => (first.partyName || '').localeCompare(second.partyName || ''));
  const receivedIssueLineIds = new Set(
    receipts.flatMap(receipt => (receipt.lines || []).map(line => String(line.sourceIssueLineId)))
  );

  const visibleIssues = issues.filter(issue => {
    const query = historyQuery.trim().toLocaleLowerCase();
    const searchable = `${issue.processName || ''} ${issue.processingChallanNo || ''} ${issue.orderNo || ''} ${issue.setNo || issue.sizingSet?.setNo || ''}`.toLocaleLowerCase();
    return !query || searchable.includes(query);
  }).sort((first, second) =>
    Number(second.fabricProcessingIssueId || 0) - Number(first.fabricProcessingIssueId || 0)
  );

  const toggleTaga = tagaId => {
    const id = String(tagaId);
    setSelectedTagaIds(current => current.includes(id)
      ? current.filter(selectedId => selectedId !== id)
      : [...current, id]);
  };

  const toggleAllTagas = () => {
    setSelectedTagaIds(allTagasSelected ? [] : availableTagaIds);
  };

  const openProcessingForm = () => {
    setIssueDate(todayISO());
    setProcessingChallanNo('');
    setSourceInwardId('');
    setSelectedTagaIds([]);
    setProcessName('');
    setProcessingFormOpen(true);
  };

  const selectInward = group => {
    if (!group.availableTagaRows.length) return;
    setSourceInwardId(group.key);
    setSelectedTagaIds([]);
    setProcessName('');
  };

  const closeProcessingForm = () => {
    setProcessingFormOpen(false);
    setSourceInwardId('');
    setSelectedTagaIds([]);
    setProcessName('');
    setProcessingChallanNo('');
  };

  const submit = async event => {
    event.preventDefault();
    if (!selectedInward) {
      addToast('Select a Fabric Inward record first', 'error');
      return;
    }
    if (!selectedTagaRows.length) {
      addToast('Select at least one available Taga for processing', 'error');
      return;
    }

    setSaving(true);
    try {
      await api.fabricProcessingIssues.create({
        sizingSetId: Number(selectedInward.sizingSet?.sizingSetId),
        processName,
        processingChallanNo: processingChallanNo.trim(),
        issueDate,
        lines: [...selectedTagaRows.reduce((groups, row) => {
          const sourceInwardId = String(row.sourceInwardId);
          const tagaRowIds = groups.get(sourceInwardId) || [];
          tagaRowIds.push(Number(row.fabricInwardTagaRowId));
          groups.set(sourceInwardId, tagaRowIds);
          return groups;
        }, new Map()).entries()].map(([sourceInwardId, tagaRowIds]) => ({
          sourceInwardId: Number(sourceInwardId),
          tagaRowIds,
        })),
      });
      addToast('Selected Taga issued for processing; Fabric Inward stock updated', 'success');
      const [inward, history] = await Promise.all([
        api.fabricInwardFromWeavers.getAll(),
        api.fabricProcessingIssues.getAll(),
      ]);
      setRecords(Array.isArray(inward) ? inward : []);
      setIssues(Array.isArray(history) ? history : []);
      setSelectedTagaIds([]);
      setProcessName('');
      closeProcessingForm();
    } catch (error) {
      addToast(error.message || 'Could not issue selected Taga for processing', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteIssue = async () => {
    if (!issueToDelete) return;
    try {
      await api.fabricProcessingIssues.delete(issueToDelete.fabricProcessingIssueId);
      const [inward, history] = await Promise.all([
        api.fabricInwardFromWeavers.getAll(),
        api.fabricProcessingIssues.getAll(),
      ]);
      setRecords(Array.isArray(inward) ? inward : []);
      setIssues(Array.isArray(history) ? history : []);
      setIssueToDelete(null);
      setViewingIssue(null);
      addToast('Processing history deleted and Taga restored to inward stock', 'success');
    } catch (error) {
      addToast(error.message || 'Could not delete processing history', 'error');
    }
  };

  const openEditIssue = issue => {
    setEditingIssue(issue);
    setEditRetainedLineIds((issue.lines || []).map(line => String(line.fabricProcessingIssueLineId)));
    setEditIssueForm({
      issueDate: issue.issueDate || todayISO(),
      processName: issue.processName || '',
      processingChallanNo: issue.processingChallanNo || '',
    });
  };

  const saveIssueEdit = async event => {
    event.preventDefault();
    if (!editingIssue) return;
    setUpdatingIssue(true);
    try {
      await api.fabricProcessingIssues.update(editingIssue.fabricProcessingIssueId, {
        issueDate: editIssueForm.issueDate,
        processName: editIssueForm.processName,
        processingChallanNo: editIssueForm.processingChallanNo.trim(),
        retainedIssueLineIds: editRetainedLineIds.map(Number),
      });
      const [history, inward, receiptData] = await Promise.all([
        api.fabricProcessingIssues.getAll(),
        api.fabricInwardFromWeavers.getAll(),
        api.fabricProcessingReceipts.getAll(),
      ]);
      setIssues(Array.isArray(history) ? history : []);
      setRecords(Array.isArray(inward) ? inward : []);
      setReceipts(Array.isArray(receiptData) ? receiptData : []);
      setEditingIssue(null);
      addToast('Processing history updated', 'success');
    } catch (error) {
      addToast(error.message || 'Could not update processing history', 'error');
    } finally {
      setUpdatingIssue(false);
    }
  };

  return (
    <div className="content-area">
      <div className="section-card">
        <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div className="section-card-title">
            <PackageCheck size={20} color="var(--primary-blue)" />
            <div>
              <h3 style={{ margin: 0 }}>Fabric Processing</h3>
              <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>Issue selected Taga from Fabric Inward to a process</span>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={openProcessingForm}>
            <Plus size={16} /> Add Processing
          </button>
        </div>

        {processingFormOpen && (
          <form onSubmit={submit} className="processing-entry-form">
            <div className="processing-entry-grid">
              <div className="form-group processing-entry-field">
                <label htmlFor="processing-issue-date">Processing Date *</label>
                <input id="processing-issue-date" type="date" className="form-control" value={issueDate} onChange={event => setIssueDate(event.target.value)} required />
              </div>
              <div className="form-group processing-entry-field">
                <label htmlFor="processing-challan-no">Processing Challan No. *</label>
                <input
                  id="processing-challan-no"
                  type="text"
                  className="form-control"
                  value={processingChallanNo}
                  onChange={event => setProcessingChallanNo(event.target.value)}
                  placeholder="Enter challan number sent for processing"
                  autoComplete="off"
                  required
                />
              </div>
            </div>

            <div className="section-card" style={{ marginTop: 18 }}>
              <div className="section-card-header">
                <div>
                  <h4 style={{ margin: 0 }}>Select Fabric Inward</h4>
                  <span style={{ color: 'var(--text-muted)', fontSize: '.8rem' }}>Fabric is grouped by Set No. and Quality; meters are combined across its inward challans.</span>
                </div>
              </div>
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr><th>Select</th><th>Order No.</th><th>Set No.</th><th>Inward Challan(s)</th><th>Weaver(s)</th><th>Quality</th><th>Available Taga</th><th>Available Meter</th></tr>
                  </thead>
                  <tbody>
                    {inwardGroups.length ? inwardGroups.map(group => {
                      const record = group.representative;
                      const isSelected = group.key === sourceInwardId;
                      return (
                        <tr key={group.key} style={isSelected ? { background: 'var(--primary-blue-light)' } : undefined}>
                          <td>
                            <button type="button" className={isSelected ? 'btn btn-primary' : 'btn btn-secondary'} onClick={() => selectInward(group)}>
                              {isSelected ? 'Selected' : 'Select'}
                            </button>
                          </td>
                          <td>{record.orderNo || record.sizingSet?.order?.orderNo || '-'}</td>
                          <td>{record.setNo || record.sizingSet?.setNo || '-'}</td>
                          <td>{group.challanNos.join(', ') || '-'}</td>
                          <td>{group.weaverNames.join(', ') || '-'}</td>
                          <td>{group.quality || '-'}</td>
                          <td>{group.availableTagaRows.length}</td>
                          <td>{group.meter.toFixed(3)}</td>
                        </tr>
                      );
                    }) : (
                      <tr><td colSpan="8" style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>
                        {loading ? 'Loading Fabric Inward records...' : 'No Fabric Inward records with available Taga.'}
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedInward && (
              <>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginTop: 16, padding: 14, borderRadius: 8, background: 'var(--surface-muted, #f5f8fc)' }}>
                <div><small style={{ display: 'block', color: 'var(--text-muted)' }}>INWARD DATE(S)</small><strong>{[...new Set(selectedInwardGroup.records.map(record => formatDateDDMMYYYY(record.inwardDate)).filter(Boolean))].join(', ') || '-'}</strong></div>
                <div><small style={{ display: 'block', color: 'var(--text-muted)' }}>SELECTED ORDER</small><strong>{selectedInward.orderNo || '-'}</strong></div>
                <div><small style={{ display: 'block', color: 'var(--text-muted)' }}>SELECTED SET</small><strong>{selectedInward.setNo || selectedInward.sizingSet?.setNo || '-'}</strong></div>
                <div><small style={{ display: 'block', color: 'var(--text-muted)' }}>SOURCE CHALLANS</small><strong>{selectedInwardGroup.challanNos.join(', ') || '-'}</strong></div>
                <div><small style={{ display: 'block', color: 'var(--text-muted)' }}>WEAVER(S)</small><strong>{selectedInwardGroup.weaverNames.join(', ') || '-'}</strong></div>
                <div><small style={{ display: 'block', color: 'var(--text-muted)' }}>QUALITY</small><strong>{selectedInwardGroup.quality || '-'}</strong></div>
                <div><small style={{ display: 'block', color: 'var(--text-muted)' }}>AVAILABLE METER (SET + QUALITY)</small><strong>{selectedInwardGroup.meter.toFixed(3)}</strong></div>
                <div><small style={{ display: 'block', color: 'var(--text-muted)' }}>AVAILABLE WEIGHT (KG)</small><strong>{selectedInwardGroup.weight.toFixed(3)}</strong></div>
                <div className="form-group" style={{ margin: 0, minWidth: 220 }}>
                  <label htmlFor="processing-process-name">Process Name *</label>
                  <select id="processing-process-name" className="form-control" value={processName} onChange={event => setProcessName(event.target.value)} required>
                    <option value="">Select process</option>
                    {processParties.map(party => <option key={party.partyId} value={party.partyName}>{party.partyName}</option>)}
                  </select>
                </div>
              </div>

              <div className="section-card" style={{ marginTop: 14 }}>
                <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div>
                    <h4 style={{ margin: 0 }}>Select Taga for Processing</h4>
                    <span style={{ color: 'var(--text-muted)', fontSize: '.8rem' }}>Choose Taga across the selected Set and Quality. Sent meters are preserved per Taga for receipt tracking.</span>
                  </div>
                  <button type="button" className="btn btn-secondary" onClick={toggleAllTagas} disabled={!availableTagaIds.length}>
                    {allTagasSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                    {allTagasSelected ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
                <div className="table-responsive">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Selection</th>
                        <th>Inward Challan</th>
                        <th>Sr. No.</th>
                        <th>Taga No.</th>
                        <th>Meter</th>
                        <th>Weight (Kg)</th>
                        <th>Gram</th>
                        <th>L No.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {availableTagaRows.length ? availableTagaRows.map(row => {
                        const id = String(row.fabricInwardTagaRowId);
                        return (
                          <tr key={id}>
                            <td>
                              <SelectionButton
                                selected={selectedTagaIds.includes(id)}
                                onClick={() => toggleTaga(id)}
                                ariaLabel={`${selectedTagaIds.includes(id) ? 'Deselect' : 'Select'} Taga ${row.tagaNo || row.srNo}`}
                              />
                            </td>
                            <td>{row.sourceChallanNo || '-'}</td>
                            <td>{row.srNo ?? '-'}</td>
                            <td>{row.tagaNo || '-'}</td>
                            <td>{Number(row.meter || 0).toFixed(3)}</td>
                            <td>{Number(row.weight || 0).toFixed(3)}</td>
                            <td>{row.gram ?? '-'}</td>
                            <td>{row.lNo || '-'}</td>
                          </tr>
                        );
                      }) : (
                        <tr><td colSpan="8" style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>
                          {selectedInwardGroup.records.some(record => (record.tagaRows || []).length)
                            ? 'All Taga for this Set and Quality have already been issued for processing.'
                            : 'These inward records have no individual Taga details, so Taga-level processing selection is unavailable.'}
                        </td></tr>
                      )}
                    </tbody>
                    {selectedTagaRows.length > 0 && (
                      <tfoot>
                        <tr>
                          <th colSpan="3">Selected totals ({selectedTotals.taga} Taga)</th>
                          <th>{selectedTotals.meter.toFixed(3)}</th>
                          <th>{selectedTotals.weight.toFixed(3)}</th>
                          <th colSpan="2"></th>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
                <button type="button" className="btn btn-secondary" onClick={closeProcessingForm}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={loading || saving || !selectedTagaRows.length || !processName || !processingChallanNo.trim()}>
                  <Save size={16} /> {saving ? 'Processing...' : `Send ${selectedTagaRows.length} Taga for Processing`}
                </button>
              </div>
              </>
            )}
          </form>
        )}
      </div>

      <div className="section-card" style={{ marginTop: 18 }}>
        <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <h3 style={{ margin: 0 }}>Processing History</h3>
            <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>{issues.length} processing records</span>
          </div>
          <input className="form-control" style={{ maxWidth: 320 }} aria-label="Search processing history by process, order, or set" placeholder="Search process, order, or set..." value={historyQuery} onChange={event => setHistoryQuery(event.target.value)} />
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr><th>Sr. No.</th><th>Processing Date</th><th>Process Name</th><th>Processing Challan</th><th>Order No</th><th>Set No</th><th>Fabric Inward Challan(s)</th><th>Taga Rows</th><th>Total Meter</th><th>Total Weight (Kg)</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {visibleIssues.length ? visibleIssues.map((issue, index) => (
                <tr key={issue.fabricProcessingIssueId}>
                  <td>{index + 1}</td>
                  <td>{issue.issueDate || '-'}</td>
                  <td>{issue.processName || '-'}</td>
                  <td>{issue.processingChallanNo || '-'}</td>
                  <td>{issue.orderNo || issue.sizingSet?.order?.orderNo || '-'}</td>
                  <td>{issue.setNo || issue.sizingSet?.setNo || '-'}</td>
                  <td>{[...new Set((issue.lines || []).map(line => line.sourceChallanNo).filter(Boolean))].join(', ') || '-'}</td>
                  <td>{issue.lines?.length || 0}</td>
                  <td>{(issue.lines || []).reduce((sum, line) => sum + Number(line.meter || 0), 0).toFixed(3)}</td>
                  <td>{(issue.lines || []).reduce((sum, line) => sum + Number(line.weight || 0), 0).toFixed(3)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn-icon" title="View processed Taga" onClick={() => setViewingIssue(issue)}><Eye size={15} /></button>
                      <button type="button" className="btn-icon" title="Update processing details" onClick={() => openEditIssue(issue)}><Edit2 size={15} /></button>
                      <button type="button" className="btn-icon" title="Delete history and restore Taga" style={{ color: 'var(--color-danger)' }} onClick={() => setIssueToDelete(issue)}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="11" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                  {loading ? 'Loading processing history...' : historyQuery.trim() ? 'No processing records match this search.' : 'No fabric processing records yet.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Modal isOpen={Boolean(viewingIssue)} onClose={() => setViewingIssue(null)} title="Processed Taga Details" size="lg">
        {viewingIssue && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginBottom: 16 }}>
              <div><small>Process Name</small><div><strong>{viewingIssue.processName || '-'}</strong></div></div>
              <div><small>Processing Challan</small><div><strong>{viewingIssue.processingChallanNo || '-'}</strong></div></div>
              <div><small>Order No</small><div><strong>{viewingIssue.orderNo || viewingIssue.sizingSet?.order?.orderNo || '-'}</strong></div></div>
              <div><small>Set No</small><div><strong>{viewingIssue.setNo || viewingIssue.sizingSet?.setNo || '-'}</strong></div></div>
              <div><small>Processing Date</small><div><strong>{viewingIssue.issueDate || '-'}</strong></div></div>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead><tr><th>Source Challan</th><th>Sr. No.</th><th>Taga No.</th><th>L No.</th><th>Meter</th><th>Weight (Kg)</th><th>Gram</th></tr></thead>
                <tbody>{(viewingIssue.lines || []).map(line => (
                  <tr key={line.fabricProcessingIssueLineId}>
                    <td>{line.sourceChallanNo || '-'}</td>
                    <td>{line.srNo ?? '-'}</td>
                    <td>{line.tagaNo || '-'}</td>
                    <td>{line.lNo || '-'}</td>
                    <td>{Number(line.meter || 0).toFixed(3)}</td>
                    <td>{Number(line.weight || 0).toFixed(3)}</td>
                    <td>{line.gram ?? '-'}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
      </Modal>
      <Modal isOpen={Boolean(editingIssue)} onClose={() => setEditingIssue(null)} title="Update Processing Details">
        {editingIssue && (
          <form onSubmit={saveIssueEdit}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <div className="form-group">
                <label htmlFor="edit-processing-date">Processing Date *</label>
                <input id="edit-processing-date" type="date" className="form-control" value={editIssueForm.issueDate} onChange={event => setEditIssueForm(current => ({ ...current, issueDate: event.target.value }))} required />
              </div>
              <div className="form-group">
                <label htmlFor="edit-processing-name">Process Name *</label>
                <select id="edit-processing-name" className="form-control" value={editIssueForm.processName} onChange={event => setEditIssueForm(current => ({ ...current, processName: event.target.value }))} required>
                  <option value="">Select process</option>
                  {processParties.map(party => <option key={party.partyId} value={party.partyName}>{party.partyName}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="edit-processing-challan">Processing Challan No. *</label>
                <input id="edit-processing-challan" className="form-control" value={editIssueForm.processingChallanNo} onChange={event => setEditIssueForm(current => ({ ...current, processingChallanNo: event.target.value }))} required />
              </div>
            </div>
            <div style={{ margin: '16px 0' }}>
              <h4 style={{ margin: '0 0 8px' }}>Select Taga to Keep in Processing</h4>
              <p style={{ color: 'var(--text-muted)', margin: '0 0 10px' }}>
                Use Restore to remove a Taga from this processing record and return it to Fabric Inward. If it was already received, its link to the receipt history will also be removed.
              </p>
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr><th>Keep</th><th>Sr. No.</th><th>Taga No.</th><th>Source Challan</th><th>L No.</th><th>Meter</th><th>Weight (Kg)</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {(editingIssue.lines || []).map(line => {
                      const lineId = String(line.fabricProcessingIssueLineId);
                      const received = receivedIssueLineIds.has(lineId);
                      const retained = editRetainedLineIds.includes(lineId);
                      return (
                        <tr key={lineId}>
                          <td>
                            <SelectionButton
                              selected={retained}
                              selectedLabel="Keep"
                              unselectedLabel="Restore"
                              ariaLabel={`${retained ? 'Keep' : 'Restore'} Taga ${line.tagaNo || line.srNo || lineId} ${retained ? 'in processing' : 'to inward'}`}
                              onClick={() => setEditRetainedLineIds(current => current.includes(lineId)
                                ? current.filter(id => id !== lineId)
                                : [...current, lineId])}
                            />
                          </td>
                          <td>{line.srNo ?? '-'}</td>
                          <td>{line.tagaNo || '-'}</td>
                          <td>{line.sourceChallanNo || '-'}</td>
                          <td>{line.lNo || '-'}</td>
                          <td>{Number(line.meter || 0).toFixed(3)}</td>
                          <td>{Number(line.weight || 0).toFixed(3)}</td>
                          <td>{received ? 'Received - receipt link will be removed if unchecked' : retained ? 'Keep' : 'Will be restored to inward'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingIssue(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={updatingIssue}><Save size={15} /> {updatingIssue ? 'Updating...' : 'Update'}</button>
            </div>
          </form>
        )}
      </Modal>
      <Modal isOpen={Boolean(issueToDelete)} onClose={() => setIssueToDelete(null)} title="Delete Processing History">
        {issueToDelete && (
          <>
            <p>Delete this <strong>{issueToDelete.processName || 'processing'}</strong> record? Its Taga rows and quantities will be restored to Fabric Inward and can be issued again.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setIssueToDelete(null)}>Cancel</button>
              <button type="button" className="btn btn-danger" onClick={deleteIssue}>Delete and Restore Taga</button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};
