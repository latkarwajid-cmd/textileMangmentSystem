import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Edit2, Eye, Plus, Save, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

const today = () => new Date().toISOString().slice(0, 10);

const getReceiptLines = receipts => receipts.flatMap(receipt =>
  (receipt.lines || []).map(line => ({
    ...line,
    processName: receipt.processName,
    receiptDate: receipt.receiptDate,
    receiptChallanNo: receipt.challanNo,
  }))
);

export const FabricInwardFromProcessView = () => {
  const { addToast } = useApp();
  const [issues, setIssues] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [viewingReceipt, setViewingReceipt] = useState(null);
  const [editingReceipt, setEditingReceipt] = useState(null);
  const [receiptToDelete, setReceiptToDelete] = useState(null);
  const [editReceiptForm, setEditReceiptForm] = useState({ receiptDate: '', challanNo: '', receivedMeter: '', lines: [] });
  const [updatingReceipt, setUpdatingReceipt] = useState(false);
  const [processName, setProcessName] = useState('');
  const [receiptDate, setReceiptDate] = useState(today);
  const [challanNo, setChallanNo] = useState('');
  const [selectedProcessingIssueId, setSelectedProcessingIssueId] = useState('');
  const [receiptRows, setReceiptRows] = useState([]);
  const [rowsToAdd, setRowsToAdd] = useState('1');
  const [documentFile, setDocumentFile] = useState(null);
  const [extracting, setExtracting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [issueData, receiptData] = await Promise.all([
        api.fabricProcessingIssues.getAll(),
        api.fabricProcessingReceipts.getAll(),
      ]);
      setIssues(Array.isArray(issueData) ? issueData : []);
      setReceipts(Array.isArray(receiptData) ? receiptData : []);
    } catch (error) {
      addToast(error.message || 'Could not load process inward records', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const receivedIssueLineIds = useMemo(() => new Set(
    getReceiptLines(receipts).map(line => String(line.sourceIssueLineId))
  ), [receipts]);

  const outstandingLines = useMemo(() => issues.flatMap(issue =>
    (issue.lines || [])
      .filter(line => line.fabricProcessingIssueLineId != null
        && !receivedIssueLineIds.has(String(line.fabricProcessingIssueLineId)))
      .map(line => ({
        ...line,
        issueId: issue.fabricProcessingIssueId,
        processName: issue.processName || '',
        processingChallanNo: issue.processingChallanNo || '',
        issueDate: issue.issueDate,
        orderNo: issue.orderNo || issue.sizingSet?.order?.orderNo || '',
        setNo: issue.setNo || issue.sizingSet?.setNo || '',
      }))
  ), [issues, receivedIssueLineIds]);

  const selectedIssue = issues.find(issue =>
    String(issue.fabricProcessingIssueId) === String(selectedProcessingIssueId)
  );
  const processLines = outstandingLines.filter(line =>
    String(line.issueId) === String(selectedProcessingIssueId)
  );
  const totalSentMeter = processLines.reduce((total, line) => total + Number(line.meter || 0), 0);
  const totalReceivedMeter = Number(receiptRows.reduce(
    (total, row) => total + (Number(row.receivedMeter) || 0), 0
  ).toFixed(3));
  const shrinkageMeter = Math.max(0, totalSentMeter - totalReceivedMeter);
  const shrinkagePercent = totalSentMeter > 0 ? (shrinkageMeter / totalSentMeter) * 100 : 0;
  const selectableIssues = issues
    .filter(issue => !issue.deleted && outstandingLines.some(line =>
      String(line.issueId) === String(issue.fabricProcessingIssueId)
    ))
    .sort((first, second) =>
      Number(second.fabricProcessingIssueId || 0) - Number(first.fabricProcessingIssueId || 0)
    );

  const openReceipt = () => {
    setProcessName('');
    setReceiptDate(today());
    setChallanNo('');
    setSelectedProcessingIssueId('');
    setReceiptRows([]);
    setRowsToAdd('1');
    setDocumentFile(null);
    setReceiptOpen(true);
  };

  const selectProcessingIssue = issue => {
    setSelectedProcessingIssueId(String(issue.fabricProcessingIssueId));
    setProcessName(issue.processName || '');
    setReceiptRows([]);
    setRowsToAdd('1');
    setDocumentFile(null);
  };

  const addReceiptRows = () => {
    const count = Number(rowsToAdd);
    const availableLineIds = new Set(receiptRows.map(row => String(row.issueLineId)).filter(Boolean));
    const unassignedLines = processLines.filter(line =>
      !availableLineIds.has(String(line.fabricProcessingIssueLineId))
    );
    if (!Number.isInteger(count) || count < 1) {
      addToast('Enter a whole number of rows greater than zero', 'error');
      return;
    }
    if (count > unassignedLines.length) {
      addToast(`Only ${unassignedLines.length} unassigned Taga row(s) are available`, 'error');
      return;
    }
    setReceiptRows(previous => [
      ...previous,
      ...unassignedLines.slice(0, count).map(line => ({
        issueLineId: String(line.fabricProcessingIssueLineId),
        receivedMeter: '',
      })),
    ]);
  };

  const updateReceiptRow = (index, receivedMeterValue) => setReceiptRows(previous =>
    previous.map((row, rowIndex) => rowIndex === index
      ? { ...row, receivedMeter: receivedMeterValue }
      : row)
  );

  const removeReceiptRow = index => setReceiptRows(previous =>
    previous.filter((_, rowIndex) => rowIndex !== index)
  );

  const extractReceiptRows = async () => {
    if (!documentFile) {
      addToast('Choose a PDF or JPEG challan first', 'error');
      return;
    }
    if (!processLines.length) {
      addToast('Select a processing challan with outstanding Taga first', 'error');
      return;
    }

    setExtracting(true);
    try {
      const extracted = await api.fabricInwardFromWeavers.extractTagaRows(documentFile);
      const extractedRows = Array.isArray(extracted.tagaRows) ? extracted.tagaRows : [];
      if (extractedRows.length > processLines.length) {
        addToast(`The document has ${extractedRows.length} rows, but only ${processLines.length} outstanding Taga are available. Review the document and try again.`, 'error');
        return;
      }
      const unmatchedLines = [...processLines];
      const rows = extractedRows.map(extractedRow => {
        const tagaNo = String(extractedRow.tagaNo || '').trim();
        const matchIndex = unmatchedLines.findIndex(line =>
          tagaNo && String(line.tagaNo || '').trim().toLocaleLowerCase() === tagaNo.toLocaleLowerCase()
        );
        const matchedLine = matchIndex >= 0
          ? unmatchedLines.splice(matchIndex, 1)[0]
          : null;
        return {
          issueLineId: matchedLine ? String(matchedLine.fabricProcessingIssueLineId) : '',
          receivedMeter: extractedRow.meter == null ? '' : String(extractedRow.meter),
        };
      });
      setReceiptRows(rows);
      setRowsToAdd(String(Math.max(1, rows.length)));
      if (extracted.challanNo) setChallanNo(String(extracted.challanNo));
      addToast(`Extracted ${rows.length} Taga row(s). Assign any unmatched rows and review all meters before saving.`, 'success');
    } catch (error) {
      addToast(error.message || 'Could not extract Taga details from this file', 'error');
    } finally {
      setExtracting(false);
    }
  };

  const submitReceipt = async event => {
    event.preventDefault();
    if (!selectedIssue || !processName) {
      addToast('Select a process and processing challan', 'error');
      return;
    }
    if (!processLines.length || receiptRows.length !== processLines.length) {
      addToast('Add one received row for every outstanding Taga in this processing challan', 'error');
      return;
    }
    if (receiptRows.some(row => !row.issueLineId)) {
      addToast('Assign each received row to an outstanding Taga', 'error');
      return;
    }
    if (new Set(receiptRows.map(row => String(row.issueLineId))).size !== receiptRows.length) {
      addToast('Each outstanding Taga can only be selected once', 'error');
      return;
    }
    if (receiptRows.some(row => !Number.isFinite(Number(row.receivedMeter)) || Number(row.receivedMeter) <= 0)) {
      addToast('Enter a received meter greater than zero for every Taga', 'error');
      return;
    }
    if (totalReceivedMeter > totalSentMeter) {
      addToast('Total received meter cannot exceed the outstanding meter sent for this processing challan', 'error');
      return;
    }
    if (receiptRows.length === 0) {
      addToast('No unreceived Taga are available for this processing challan', 'error');
      return;
    }
    if (!Number.isFinite(totalReceivedMeter) || totalReceivedMeter <= 0) {
      addToast('Enter a total received meter greater than zero', 'error');
      return;
    }

    setSaving(true);
    try {
      await api.fabricProcessingReceipts.create({
        processName,
        receiptDate,
        challanNo: challanNo.trim() || null,
        receivedMeter: totalReceivedMeter,
        lines: receiptRows.map(row => ({
          issueLineId: Number(row.issueLineId),
          receivedMeter: Number(Number(row.receivedMeter).toFixed(3)),
        })),
      });
      addToast('Fabric receipt from process saved', 'success');
      setReceiptOpen(false);
      await loadData();
    } catch (error) {
      addToast(error.message || 'Could not save process inward', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEditReceipt = receipt => {
    setEditingReceipt(receipt);
    setEditReceiptForm({
      receiptDate: receipt.receiptDate || today(),
      challanNo: receipt.challanNo || '',
      receivedMeter: String(receipt.receivedMeter ?? ''),
      lines: (receipt.lines || []).some(line => line.receivedMeter != null)
        ? (receipt.lines || []).map(line => ({
          issueLineId: String(line.sourceIssueLineId),
          tagaNo: line.tagaNo || '',
          receivedMeter: line.receivedMeter == null ? '' : String(line.receivedMeter),
        }))
        : [],
    });
  };

  const saveReceiptEdit = async event => {
    event.preventDefault();
    if (!editingReceipt) return;
    const hasLineMeters = editReceiptForm.lines.length > 0;
    if (hasLineMeters && editReceiptForm.lines.some(line =>
      !Number.isFinite(Number(line.receivedMeter)) || Number(line.receivedMeter) <= 0
    )) {
      addToast('Enter a received meter greater than zero for every Taga', 'error');
      return;
    }
    const meter = hasLineMeters
      ? Number(editReceiptForm.lines.reduce((total, line) => total + Number(line.receivedMeter), 0).toFixed(3))
      : Number(editReceiptForm.receivedMeter);
    if (!Number.isFinite(meter) || meter <= 0) {
      addToast('Enter a total received meter greater than zero', 'error');
      return;
    }
    setUpdatingReceipt(true);
    try {
      await api.fabricProcessingReceipts.update(editingReceipt.fabricProcessingReceiptId, {
        receiptDate: editReceiptForm.receiptDate,
        challanNo: editReceiptForm.challanNo.trim() || null,
        receivedMeter: meter,
        ...(hasLineMeters && {
          lines: editReceiptForm.lines.map(line => ({
            issueLineId: Number(line.issueLineId),
            receivedMeter: Number(Number(line.receivedMeter).toFixed(3)),
          })),
        }),
      });
      await loadData();
      setEditingReceipt(null);
      addToast('Process receipt updated', 'success');
    } catch (error) {
      addToast(error.message || 'Could not update process receipt', 'error');
    } finally {
      setUpdatingReceipt(false);
    }
  };

  const deleteReceipt = async () => {
    if (!receiptToDelete) return;
    try {
      await api.fabricProcessingReceipts.delete(receiptToDelete.fabricProcessingReceiptId);
      await loadData();
      setReceiptToDelete(null);
      setViewingReceipt(null);
      addToast('Process receipt deleted; its Taga are available to receive again', 'success');
    } catch (error) {
      addToast(error.message || 'Could not delete process receipt', 'error');
    }
  };

  const receiptSummaries = receipts.map(receipt => ({
    ...receipt,
    tagaCount: receipt.lines?.length || 0,
    sentMeter: (receipt.lines || []).reduce((total, line) => total + Number(line.sentMeter || 0), 0),
    receivedMeter: Number(receipt.receivedMeter)
      || (receipt.lines || []).reduce((total, line) => total + Number(line.receivedMeter || 0), 0),
  })).map(receipt => ({
    ...receipt,
    shrinkageMeter: Math.max(0, receipt.sentMeter - receipt.receivedMeter),
    shrinkagePercent: receipt.sentMeter > 0
      ? Math.max(0, receipt.sentMeter - receipt.receivedMeter) / receipt.sentMeter * 100
      : 0,
  }));

  return (
    <div className="content-area">
      <div className="section-card">
        <div className="section-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div className="section-card-title">
            <ClipboardList size={20} color="var(--primary-blue)" />
            <div>
              <h3 style={{ margin: 0 }}>Fabric Inward from Process</h3>
              <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>
                Record returned Taga and the meter actually received from each process
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-primary" onClick={openReceipt}>
            <Plus size={16} /> Add Process Inward
          </button>
        </div>
      </div>

      <div className="section-card" style={{ marginTop: 18 }}>
        <div className="section-card-header">
          <div>
            <h3 style={{ margin: 0 }}>Process Receipt History</h3>
            <span style={{ fontSize: '.8rem', color: 'var(--text-muted)' }}>
              Sent, received, and shrinkage meters are tracked separately.
            </span>
          </div>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr><th>Sr. No.</th><th>Receipt Date</th><th>Process</th><th>Fabric Inward from Process Challan No.</th><th>Taga Count</th><th>Sent Meter</th><th>Received Meter</th><th>Shrinkage Meter</th><th>Shrinkage (%)</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {receiptSummaries.length ? receiptSummaries.map((receipt, index) => (
                <tr key={receipt.fabricProcessingReceiptId}>
                  <td>{index + 1}</td>
                  <td>{receipt.receiptDate || '-'}</td>
                  <td>{receipt.processName}</td>
                  <td>{receipt.challanNo || '-'}</td>
                  <td>{receipt.tagaCount}</td>
                  <td>{receipt.sentMeter.toFixed(3)}</td>
                  <td>{receipt.receivedMeter.toFixed(3)}</td>
                  <td>{receipt.shrinkageMeter.toFixed(3)}</td>
                  <td>{receipt.shrinkagePercent.toFixed(2)}%</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn-icon" title="View received Taga details" onClick={() => setViewingReceipt(receipt)}><Eye size={15} /></button>
                      <button type="button" className="btn-icon" title="Update receipt details" onClick={() => openEditReceipt(receipt)}><Edit2 size={15} /></button>
                      <button type="button" className="btn-icon" title="Delete receipt and make Taga receivable again" style={{ color: 'var(--color-danger)' }} onClick={() => setReceiptToDelete(receipt)}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="10" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                  {loading ? 'Loading process receipt history...' : 'No fabric has been received from processing yet.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={receiptOpen} onClose={() => setReceiptOpen(false)} title="Add Fabric Inward from Process" size="lg">
        <form onSubmit={submitReceipt}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 18 }}>
            <div className="form-group" style={{ margin: 0, gridColumn: '1 / -1' }}>
              <label htmlFor="process-receipt-process">Process Name *</label>
              <select
                id="process-receipt-process"
                className="form-control"
                value={selectedProcessingIssueId}
                onChange={event => {
                  const issue = selectableIssues.find(item =>
                    String(item.fabricProcessingIssueId) === event.target.value
                  );
                  if (issue) selectProcessingIssue(issue);
                  else {
                    setSelectedProcessingIssueId('');
                    setProcessName('');
                    setReceiptRows([]);
                  }
                }}
                required
              >
                <option value="">Select a process and processing challan</option>
                {selectableIssues.map(issue => (
                  <option key={issue.fabricProcessingIssueId} value={issue.fabricProcessingIssueId}>
                    {issue.processName || 'Process'} — Challan {issue.processingChallanNo || issue.fabricProcessingIssueId}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label htmlFor="process-receipt-date">Receipt Date *</label>
              <input id="process-receipt-date" type="date" className="form-control" value={receiptDate} onChange={event => setReceiptDate(event.target.value)} required />
            </div>
            <div className="form-group" style={{ margin: 0 }}>
              <label htmlFor="process-receipt-challan">Fabric Inward from Process Challan No.</label>
              <input id="process-receipt-challan" className="form-control" value={challanNo} onChange={event => setChallanNo(event.target.value)} placeholder="Enter receipt challan number" />
            </div>
          </div>
          {selectedIssue && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 16 }}>
              {[
                ['PROCESS', processName || '-'],
                ['QUALITY', selectedIssue.sizingSet?.quality || '-'],
                ['ORDER NO.', selectedIssue.orderNo || selectedIssue.sizingSet?.order?.orderNo || '-'],
                ['PROCESS CHALLAN', selectedIssue.processingChallanNo || '-'],
                ['TOTAL TAGA SENT', processLines.length],
                ['TOTAL METER GIVEN TO PROCESS', `${totalSentMeter.toFixed(3)} m`],
              ].map(([label, value]) => (
                <div key={label} style={{ padding: '11px 13px', borderRadius: 8, background: 'var(--surface-muted, #f5f8fc)', border: '1px solid var(--border-color, #e5eaf1)' }}>
                  <small style={{ color: 'var(--text-muted)' }}>{label}</small>
                  <div><strong>{value}</strong></div>
                </div>
              ))}
            </div>
          )}

          {selectedIssue && processLines.length > 0 && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 10, marginBottom: 14 }}>
                <div className="form-group" style={{ margin: 0, width: 150 }}>
                  <label htmlFor="process-receipt-row-count">Rows to add</label>
                  <input id="process-receipt-row-count" type="number" min="1" step="1" className="form-control" value={rowsToAdd} onChange={event => setRowsToAdd(event.target.value)} />
                </div>
                <button type="button" className="btn btn-secondary" onClick={addReceiptRows}>
                  <Plus size={15} /> Add Rows
                </button>
                <div className="form-group" style={{ margin: 0, flex: '1 1 260px' }}>
                  <label htmlFor="process-receipt-document">Upload challan (PDF or JPEG)</label>
                  <input id="process-receipt-document" type="file" className="form-control" accept="application/pdf,image/jpeg,.pdf,.jpg,.jpeg" onChange={event => setDocumentFile(event.target.files?.[0] || null)} />
                </div>
                <button type="button" className="btn btn-secondary" onClick={extractReceiptRows} disabled={!documentFile || extracting}>
                  {extracting ? <Sparkles size={16} /> : <Upload size={16} />}
                  {extracting ? 'Reading challan...' : 'Fill from document'}
                </button>
                <small style={{ flexBasis: '100%', color: 'var(--text-muted)' }}>The PDF/JPEG is sent to Gemini for extraction and is not stored by this app. Review extracted values before saving.</small>
              </div>
              <div className="table-responsive" style={{ marginBottom: 16 }}>
                <table className="data-table">
                  <thead><tr><th>Sr. No.</th><th>Taga No.</th><th>L No.</th><th>Sent Meter</th><th>Received Meter *</th><th>Action</th></tr></thead>
                  <tbody>
                    {receiptRows.length ? receiptRows.map((row, index) => {
                      const line = processLines.find(item =>
                        String(item.fabricProcessingIssueLineId) === String(row.issueLineId)
                      );
                      const alreadySelected = new Set(receiptRows
                        .filter((_, rowIndex) => rowIndex !== index)
                        .map(item => String(item.issueLineId)));
                      return (
                        <tr key={`${row.issueLineId || 'new'}-${index}`}>
                          <td>{index + 1}</td>
                          <td>
                            <select className="form-control" value={row.issueLineId} onChange={event => {
                              const chosenLine = processLines.find(item =>
                                String(item.fabricProcessingIssueLineId) === event.target.value
                              );
                              setReceiptRows(previous => previous.map((item, rowIndex) => rowIndex === index
                                ? { ...item, issueLineId: chosenLine ? String(chosenLine.fabricProcessingIssueLineId) : '' }
                                : item));
                            }} required>
                              <option value="">Select Taga</option>
                              {processLines.filter(item =>
                                String(item.fabricProcessingIssueLineId) === String(row.issueLineId)
                                  || !alreadySelected.has(String(item.fabricProcessingIssueLineId))
                              ).map(item => (
                                <option key={item.fabricProcessingIssueLineId} value={item.fabricProcessingIssueLineId}>
                                  {item.tagaNo || `Taga ${item.srNo ?? ''}`}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>{line?.lNo || '-'}</td>
                          <td>{Number(line?.meter || 0).toFixed(3)}</td>
                          <td><input type="number" min="0.001" step="0.001" className="form-control" value={row.receivedMeter} onChange={event => updateReceiptRow(index, event.target.value)} placeholder="Received meter" required /></td>
                          <td><button type="button" className="btn-icon" title="Remove row" onClick={() => removeReceiptRow(index)}><Trash2 size={15} /></button></td>
                        </tr>
                      );
                    }) : (
                      <tr><td colSpan="6" style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>Add one row for each outstanding Taga or fill rows from a PDF/JPEG challan.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14, marginBottom: 16 }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="process-receipt-total-received">Total Received Meter</label>
                  <input id="process-receipt-total-received" type="number" className="form-control" value={totalReceivedMeter.toFixed(3)} readOnly />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="process-receipt-shrinkage-meter">Shrinkage Meter</label>
                  <input id="process-receipt-shrinkage-meter" type="number" className="form-control" value={shrinkageMeter.toFixed(3)} readOnly />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label htmlFor="process-receipt-shrinkage-percent">Shrinkage (%)</label>
                  <input id="process-receipt-shrinkage-percent" type="number" className="form-control" value={shrinkagePercent.toFixed(2)} readOnly />
                </div>
              </div>
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setReceiptOpen(false)}><X size={15} /> Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving || !selectedIssue || !processLines.length || receiptRows.length !== processLines.length || totalReceivedMeter <= 0}>
              <Save size={15} /> {saving ? 'Saving...' : `Save Receipt (${receiptRows.length} Taga)`}
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(editingReceipt)} onClose={() => setEditingReceipt(null)} title="Update Process Receipt">
        {editingReceipt && (
          <form onSubmit={saveReceiptEdit}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <div className="form-group">
                <label htmlFor="edit-process-receipt-date">Receipt Date *</label>
                <input id="edit-process-receipt-date" type="date" className="form-control" value={editReceiptForm.receiptDate} onChange={event => setEditReceiptForm(current => ({ ...current, receiptDate: event.target.value }))} required />
              </div>
              <div className="form-group">
                <label htmlFor="edit-process-receipt-challan">Fabric Inward from Process Challan No.</label>
                <input id="edit-process-receipt-challan" className="form-control" value={editReceiptForm.challanNo} onChange={event => setEditReceiptForm(current => ({ ...current, challanNo: event.target.value }))} />
              </div>
              {editReceiptForm.lines.length === 0 ? (
                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="edit-total-process-received-meter">Total Received Meter *</label>
                  <input id="edit-total-process-received-meter" type="number" min="0.001" step="0.001" className="form-control" value={editReceiptForm.receivedMeter} onChange={event => setEditReceiptForm(current => ({ ...current, receivedMeter: event.target.value }))} required />
                </div>
              ) : (
                <>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label>Total Received Meter</label>
                    <input type="number" className="form-control" value={Number(editReceiptForm.lines.reduce((total, line) => total + (Number(line.receivedMeter) || 0), 0).toFixed(3))} readOnly />
                  </div>
                  <div className="table-responsive" style={{ gridColumn: '1 / -1' }}>
                    <table className="data-table">
                      <thead><tr><th>Taga No.</th><th>Received Meter *</th></tr></thead>
                      <tbody>{editReceiptForm.lines.map((line, index) => (
                        <tr key={line.issueLineId}>
                          <td>{line.tagaNo || '-'}</td>
                          <td>
                            <input
                              type="number"
                              min="0.001"
                              step="0.001"
                              className="form-control"
                              value={line.receivedMeter}
                              onChange={event => setEditReceiptForm(current => ({
                                ...current,
                                lines: current.lines.map((item, lineIndex) => lineIndex === index
                                  ? { ...item, receivedMeter: event.target.value }
                                  : item),
                              }))}
                              required
                            />
                          </td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
            <p style={{ color: 'var(--text-muted)' }}>The Taga linked to this receipt will remain unchanged.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditingReceipt(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={updatingReceipt}><Save size={15} /> {updatingReceipt ? 'Updating...' : 'Update'}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(receiptToDelete)} onClose={() => setReceiptToDelete(null)} title="Delete Process Receipt">
        {receiptToDelete && (
          <>
            <p>Delete this <strong>{receiptToDelete.processName}</strong> receipt? Its linked Taga will become available to receive again.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setReceiptToDelete(null)}>Cancel</button>
              <button type="button" className="btn btn-danger" onClick={deleteReceipt}>Delete Receipt</button>
            </div>
          </>
        )}
      </Modal>

      <Modal isOpen={Boolean(viewingReceipt)} onClose={() => setViewingReceipt(null)} title="Received Taga Details" size="lg">
        {viewingReceipt && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginBottom: 16 }}>
              <div><small>Process</small><div><strong>{viewingReceipt.processName}</strong></div></div>
              <div><small>Receipt Date</small><div><strong>{viewingReceipt.receiptDate || '-'}</strong></div></div>
              <div><small>Fabric Inward from Process Challan No.</small><div><strong>{viewingReceipt.challanNo || '-'}</strong></div></div>
            </div>
            <div className="table-responsive">
              <table className="data-table">
                <thead><tr><th>Issue Challan</th><th>Order No</th><th>Set No</th><th>Sr. No.</th><th>Taga No.</th><th>L No.</th><th>Sent Meter</th><th>Received Meter</th></tr></thead>
                <tbody>{(viewingReceipt.lines || []).map(line => (
                  <tr key={line.fabricProcessingReceiptLineId}>
                    <td>{line.sourceChallanNo || '-'}</td>
                    <td>{line.orderNo || '-'}</td>
                    <td>{line.setNo || '-'}</td>
                    <td>{line.srNo ?? '-'}</td>
                    <td>{line.tagaNo || '-'}</td>
                    <td>{line.lNo || '-'}</td>
                    <td>{Number(line.sentMeter || 0).toFixed(3)}</td>
                    <td>{line.receivedMeter == null ? '-' : Number(line.receivedMeter).toFixed(3)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div style={{ marginTop: 12 }}>
              <strong>Total received meter: </strong>
              {(Number(viewingReceipt.receivedMeter)
                || (viewingReceipt.lines || []).reduce((total, line) => total + Number(line.receivedMeter || 0), 0)
              ).toFixed(3)} m
            </div>
            <div style={{ marginTop: 6 }}>
              <strong>Shrinkage: </strong>
              {Math.max(0,
                (viewingReceipt.lines || []).reduce((total, line) => total + Number(line.sentMeter || 0), 0)
                - (Number(viewingReceipt.receivedMeter)
                  || (viewingReceipt.lines || []).reduce((total, line) => total + Number(line.receivedMeter || 0), 0))
              ).toFixed(3)} m
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};
