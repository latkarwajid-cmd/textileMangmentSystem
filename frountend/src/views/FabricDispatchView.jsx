import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Eye, FileText, PackageCheck, Plus, Printer, RefreshCw, Save, Truck, X } from 'lucide-react';
import { Modal } from '../components/Modal';
import { SelectionButton } from '../components/SelectionButton';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

const today = () => new Date().toISOString().slice(0, 10);
const money = value => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const meters = value => Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateValue = value => Array.isArray(value) ? `${value[0]}-${String(value[1]).padStart(2, '0')}-${String(value[2]).padStart(2, '0')}` : String(value || '').slice(0, 10);
const openStatuses = new Set(['OPEN', 'IN_PROGRESS', 'PARTIALLY_DISPATCHED', 'PARTIAL']);

const PrintGatepass = ({ dispatch, order, form, rows, totals }) => {
  const record = dispatch || { order, ...form, lines: rows };
  const selectedRows = record.lines || rows || [];
  const selectedOrder = record.order || order || {};
  const total = totals || {
    count: selectedRows.length,
    meters: selectedRows.reduce((sum, row) => sum + Number(row.meter || 0), 0),
    weight: selectedRows.reduce((sum, row) => sum + Number(row.weight || 0), 0),
  };
  const htmlRows = selectedRows.map(row => `<tr><td>${row.tagaNo || '-'}</td><td>${meters(row.meter)}</td><td>${meters(row.weight)}</td><td>${row.shade || '-'}</td><td>${row.warehouseLocation || '-'}</td></tr>`).join('');
  const popup = window.open('', '_blank', 'width=900,height=700');
  if (!popup) return;
  popup.document.write(`<!doctype html><html><head><title>Fabric Delivery Challan ${record.challanNo || ''}</title><style>body{font:14px Arial;color:#17202a;margin:36px}h1{text-align:center;font-size:22px;margin:0 0 4px}h2{text-align:center;font-size:14px;font-weight:400;margin:0 0 24px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 28px;border:1px solid #bbb;padding:14px;margin-bottom:18px}.meta b{display:inline-block;min-width:145px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #999;padding:8px;text-align:left}th{background:#eef2f5}.total{font-weight:bold;margin-top:14px;text-align:right}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:80px;margin-top:90px}.signatures div{border-top:1px solid #555;padding-top:8px;text-align:center}</style></head><body><h1>FABRIC DELIVERY CHALLAN / GATEPASS</h1><h2>Textile Management ERP</h2><div class="meta"><div><b>Customer / Client</b>${selectedOrder.party?.partyName || '-'}</div><div><b>Order No</b>${selectedOrder.orderNo || '-'}</div><div><b>Firm Name</b>${selectedOrder.supplier?.partyName || '-'}</div><div><b>Dispatch Date</b>${dateValue(record.dispatchDate) || '-'}</div><div><b>Challan No</b>${record.challanNo || '-'}</div><div><b>Invoice No</b>${record.invoiceNo || '-'}</div><div><b>Vehicle No</b>${record.vehicleNo || '-'}</div><div><b>Transport Party</b>${record.transportPartyName || '-'}</div><div><b>Quality</b>${selectedOrder.quality || '-'}</div></div><table><thead><tr><th>Taga / Roll No</th><th>Piece Length (m)</th><th>Net Weight (kg)</th><th>Shade / Color</th><th>Warehouse</th></tr></thead><tbody>${htmlRows}</tbody></table><div class="total">Total Rolls: ${total.count} | Total Meters: ${meters(total.meters)} | Total Weight: ${meters(total.weight)} kg</div><div class="signatures"><div>Prepared By</div><div>Driver / Receiver Signature</div></div><script>window.onload=()=>window.print()</script></body></html>`);
  popup.document.close();
};

const emptyForm = () => ({ dispatchDate: today(), challanNo: '', invoiceNo: '', vehicleNo: '', transportPartyName: '' });

export const FabricDispatchView = () => {
  const { parties, fabricOrders, addToast, refreshMasters } = useApp();
  const [dispatches, setDispatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailsRecord, setDetailsRecord] = useState(null);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [orderId, setOrderId] = useState('');
  const [source, setSource] = useState('WEAVER');
  const [stock, setStock] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [loadingStock, setLoadingStock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const activeOrders = useMemo(() => fabricOrders.filter(order => !order.archived && !order.complete && openStatuses.has(String(order.status || 'OPEN').toUpperCase())).sort((a, b) => String(a.orderNo || '').localeCompare(String(b.orderNo || ''))), [fabricOrders]);
  const customerIds = useMemo(() => new Set(activeOrders.map(order => String(order.party?.partyId)).filter(Boolean)), [activeOrders]);
  const customers = useMemo(() => parties.filter(party => party.status !== false && customerIds.has(String(party.partyId))).sort((a, b) => String(a.partyName || '').localeCompare(String(b.partyName || ''))), [parties, customerIds]);
  const selectedOrder = fabricOrders.find(order => String(order.orderId) === String(orderId));
  const customerOrders = activeOrders.filter(order => String(order.party?.partyId) === String(selectedOrder?.party?.partyId));
  const selectedRows = stock.filter(row => selectedIds.has(`${row.sourceType}:${row.sourceId}`));
  const totals = { count: selectedRows.length, meters: selectedRows.reduce((sum, row) => sum + Number(row.meter || 0), 0), weight: selectedRows.reduce((sum, row) => sum + Number(row.weight || 0), 0) };
  const remaining = Math.max(0, Number(selectedOrder?.orderedMeters || 0) - Number(selectedOrder?.dispatchedMeters || 0));
  const estimatedValue = totals.meters * Number(selectedOrder?.rate || 0);

  const loadDispatches = async () => {
    setLoading(true);
    try {
      const data = await api.fabricDispatches.getAll();
      setDispatches(Array.isArray(data) ? data.sort((a, b) => dateValue(b.dispatchDate).localeCompare(dateValue(a.dispatchDate))) : []);
    } catch (error) { addToast(error.message || 'Could not load fabric dispatches', 'error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadDispatches(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadStock = async () => {
    if (!orderId) { setStock([]); return; }
    setLoadingStock(true);
    setSelectedIds(new Set());
    try {
      const data = await api.fabricDispatches.getStock(orderId, source);
      setStock(Array.isArray(data) ? data : []);
    } catch (error) { setStock([]); addToast(error.message || 'Could not load available fabric stock', 'error'); }
    finally { setLoadingStock(false); }
  };

  useEffect(() => { if (modalOpen) loadStock(); }, [orderId, source, modalOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const openNew = () => {
    setOrderId(''); setSource('WEAVER'); setStock([]); setSelectedIds(new Set()); setForm(emptyForm()); setModalOpen(true);
  };

  const setCustomer = partyId => {
    const first = activeOrders.find(order => String(order.party?.partyId) === String(partyId));
    setOrderId(first ? String(first.orderId) : '');
  };

  const toggleRow = row => setSelectedIds(previous => {
    const next = new Set(previous); const key = `${row.sourceType}:${row.sourceId}`;
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const save = async event => {
    event.preventDefault();
    if (!selectedOrder || !selectedRows.length) return addToast('Select at least one roll or Taga', 'error');
    if (totals.meters > remaining) return addToast(`Selected meters exceed the remaining ${meters(remaining)} meters`, 'error');
    setSaving(true);
    try {
      const saved = await api.fabricDispatches.create({ orderId: Number(orderId), ...form, lines: selectedRows.map(row => ({ ...row, meter: Number(row.meter), weight: row.weight == null ? null : Number(row.weight) })) });
      setDispatches(previous => [saved, ...previous]);
      setModalOpen(false);
      addToast('Fabric dispatch saved and stock locked', 'success');
      await refreshMasters();
    } catch (error) { addToast(error.message || 'Could not save fabric dispatch', 'error'); }
    finally { setSaving(false); }
  };

  const filteredDispatches = dispatches.filter(dispatch => {
    const order = dispatch.order || {};
    const haystack = [dispatch.challanNo, dispatch.invoiceNo, order.orderNo, order.party?.partyName].join(' ').toLowerCase();
    const date = dateValue(dispatch.dispatchDate);
    return (!search || haystack.includes(search.toLowerCase())) && (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
  });
  const tableTotals = filteredDispatches.reduce((summary, dispatch) => ({ value: summary.value + Number(dispatch.totalMeters || 0) * Number(dispatch.order?.rate || 0), meters: summary.meters + Number(dispatch.totalMeters || 0), tagas: summary.tagas + (dispatch.lines?.length || 0) }), { value: 0, meters: 0, tagas: 0 });

  return <div className="content-area">
    <div className="page-header"><div><h1><Truck size={24} /> Fabric Dispatches</h1><p>Sales delivery and customer gatepass ledger</p></div><button className="btn btn-primary" type="button" onClick={openNew}><Plus size={16} /> Record New Dispatch</button></div>
    <div className="toolbar" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end', marginBottom: 18 }}><div className="form-group" style={{ minWidth: 260, flex: 1 }}><label>Search dispatches</label><input className="form-control" value={search} onChange={event => setSearch(event.target.value)} placeholder="Challan, customer, or order no" /></div><div className="form-group"><label>From date</label><input className="form-control" type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} /></div><div className="form-group"><label>To date</label><input className="form-control" type="date" value={toDate} onChange={event => setToDate(event.target.value)} /></div><button className="btn btn-secondary" type="button" onClick={loadDispatches}><RefreshCw size={16} /> Refresh</button></div>
    <div className="stats-grid" style={{ marginBottom: 20 }}><div className="stat-card"><div className="stat-icon"><FileText size={21} /></div><div className="stat-info"><h3>Total Dispatched Value</h3><div className="stat-value">₹ {money(tableTotals.value)}</div></div></div><div className="stat-card"><div className="stat-icon"><PackageCheck size={21} /></div><div className="stat-info"><h3>Total Meters Dispatched</h3><div className="stat-value">{meters(tableTotals.meters)}</div></div></div><div className="stat-card"><div className="stat-icon"><CheckSquare size={21} /></div><div className="stat-info"><h3>Total Dispatched Tagas / Rolls</h3><div className="stat-value">{tableTotals.tagas}</div></div></div></div>
    <div className="table-container"><table className="data-table"><thead><tr><th>Dispatch Date</th><th>Delivery Challan No</th><th>Invoice No</th><th>Customer Name</th><th>Order No</th><th>Quality / Spec</th><th>Total Tagas</th><th>Total Meters</th><th>Total Weight (Kg)</th><th>Total Value (₹)</th><th>Actions</th></tr></thead><tbody>{loading ? <tr><td colSpan="11" className="empty-state">Loading dispatches...</td></tr> : filteredDispatches.length === 0 ? <tr><td colSpan="11" className="empty-state">No fabric dispatches found.</td></tr> : filteredDispatches.map(dispatch => { const order = dispatch.order || {}; const value = Number(dispatch.totalMeters || 0) * Number(order.rate || 0); return <tr key={dispatch.fabricDispatchId}><td>{dateValue(dispatch.dispatchDate)}</td><td>{dispatch.challanNo || '-'}</td><td>{dispatch.invoiceNo || '-'}</td><td>{order.party?.partyName || '-'}</td><td>{order.orderNo || '-'}</td><td>{order.quality || '-'}</td><td>{dispatch.lines?.length || 0}</td><td>{meters(dispatch.totalMeters)}</td><td>{meters(dispatch.totalWeight)}</td><td>₹ {money(value)}</td><td><div style={{ display: 'flex', gap: 6 }}><button className="btn-icon" type="button" title="View details" onClick={() => setDetailsRecord(dispatch)}><Eye size={16} /></button><button className="btn-icon" type="button" title="Print gatepass" onClick={() => PrintGatepass({ dispatch })}><Printer size={16} /></button></div></td></tr>; })}</tbody></table></div>

    <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Record New Fabric Dispatch" size="lg"><form onSubmit={save}><div className="form-section"><div className="form-section-title"><FileText size={17} /> Order & Dispatch Details</div><div className="form-grid"><div className="form-group"><label>Customer / Client</label><select className="form-control" value={selectedOrder?.party?.partyId || ''} onChange={event => setCustomer(event.target.value)} required><option value="">Select customer</option>{customers.map(party => <option key={party.partyId} value={party.partyId}>{party.partyName}</option>)}</select></div><div className="form-group"><label>Order No</label><select className="form-control" value={orderId} onChange={event => setOrderId(event.target.value)} required><option value="">Select order</option>{customerOrders.map(order => <option key={order.orderId} value={order.orderId}>{order.orderNo} | {order.quality || 'No quality'}</option>)}</select></div><div className="form-group"><label>Dispatch Date</label><input className="form-control" type="date" value={form.dispatchDate} onChange={event => setForm(previous => ({ ...previous, dispatchDate: event.target.value }))} required /></div><div className="form-group"><label>Delivery Challan No</label><input className="form-control" value={form.challanNo} onChange={event => setForm(previous => ({ ...previous, challanNo: event.target.value }))} /></div><div className="form-group"><label>Invoice No</label><input className="form-control" value={form.invoiceNo} onChange={event => setForm(previous => ({ ...previous, invoiceNo: event.target.value }))} /></div><div className="form-group"><label>Vehicle No</label><input className="form-control" value={form.vehicleNo} onChange={event => setForm(previous => ({ ...previous, vehicleNo: event.target.value }))} /></div><div className="form-group"><label>Transport Party Name</label><input className="form-control" value={form.transportPartyName} onChange={event => setForm(previous => ({ ...previous, transportPartyName: event.target.value }))} /></div></div><div className="stats-grid" style={{ marginTop: 16 }}><div className="stat-card"><div className="stat-info"><h3>Firm Name</h3><div className="stat-value" style={{ fontSize: '1rem' }}>{selectedOrder?.supplier?.partyName || '-'}</div></div></div><div className="stat-card"><div className="stat-info"><h3>Quality / Construction</h3><div className="stat-value" style={{ fontSize: '1rem' }}>{selectedOrder?.quality || '-'}</div></div></div><div className="stat-card"><div className="stat-info"><h3>Ordered / Dispatched</h3><div className="stat-value" style={{ fontSize: '1rem' }}>{meters(selectedOrder?.orderedMeters)} / {meters(selectedOrder?.dispatchedMeters)}</div></div></div><div className="stat-card"><div className="stat-info"><h3>Remaining Meters</h3><div className="stat-value" style={{ fontSize: '1rem' }}>{meters(remaining)}</div></div></div></div></div><div className="form-section"><div className="form-section-title"><CheckSquare size={17} /> Fabric Stock</div><div className="tabs" style={{ marginBottom: 16 }}><button type="button" className={`tab-button ${source === 'PROCESSED' ? 'active' : ''}`} onClick={() => setSource('PROCESSED')}>Processed Fabric Stock</button><button type="button" className={`tab-button ${source === 'WEAVER' ? 'active' : ''}`} onClick={() => setSource('WEAVER')}>Direct Grey Fabric Stock</button></div><div className="table-container"><table className="data-table"><thead><tr><th>Select</th><th>Taga / Roll No</th><th>Piece Length (m)</th><th>Net Weight (kg)</th><th>Shade / Color</th><th>Warehouse Location</th></tr></thead><tbody>{loadingStock ? <tr><td colSpan="6" className="empty-state">Loading available stock...</td></tr> : stock.length === 0 ? <tr><td colSpan="6" className="empty-state">No available rolls match this order and quality.</td></tr> : stock.map(row => { const key = `${row.sourceType}:${row.sourceId}`; return <tr key={key}>    <td><SelectionButton selected={selectedIds.has(key)} onClick={() => toggleRow(row)} ariaLabel={`${selectedIds.has(key) ? 'Deselect' : 'Select'} taga ${row.tagaNo || row.sourceId}`} /></td><td>{row.tagaNo || '-'}</td><td>{meters(row.meter)}</td><td>{meters(row.weight)}</td><td>{row.shade || '-'}</td><td>{row.warehouseLocation || '-'}</td></tr>; })}</tbody></table></div></div><div className="summary-bar" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 18 }}><div><span>Selected Tagas</span><strong>{totals.count}</strong></div><div><span>Dispatched Meters</span><strong>{meters(totals.meters)}</strong></div><div><span>Total Weight</span><strong>{meters(totals.weight)} kg</strong></div><div><span>Rate / Meter</span><strong>₹ {money(selectedOrder?.rate)}</strong></div><div><span>Estimated Value</span><strong>₹ {money(estimatedValue)}</strong></div></div><div className="form-actions"><button className="btn btn-secondary" type="button" onClick={() => setModalOpen(false)}><X size={16} /> Cancel</button><button className="btn btn-primary" type="submit" disabled={saving || !selectedOrder || !selectedRows.length}><Save size={16} /> {saving ? 'Saving...' : 'Save & Dispatch Fabric'}</button></div></form></Modal>

    <Modal isOpen={Boolean(detailsRecord)} onClose={() => setDetailsRecord(null)} title="Fabric Dispatch Details" size="lg">{detailsRecord && <div><div className="form-grid"><div><strong>Customer</strong><div>{detailsRecord.order?.party?.partyName || '-'}</div></div><div><strong>Order No</strong><div>{detailsRecord.order?.orderNo || '-'}</div></div><div><strong>Challan No</strong><div>{detailsRecord.challanNo || '-'}</div></div><div><strong>Vehicle No</strong><div>{detailsRecord.vehicleNo || '-'}</div></div></div><div className="table-container" style={{ marginTop: 18 }}><table className="data-table"><thead><tr><th>Taga / Roll</th><th>Meters</th><th>Weight (Kg)</th><th>Shade</th><th>Warehouse</th></tr></thead><tbody>{(detailsRecord.lines || []).map(line => <tr key={line.fabricDispatchLineId}><td>{line.tagaNo || '-'}</td><td>{meters(line.meter)}</td><td>{meters(line.weight)}</td><td>{line.shade || '-'}</td><td>{line.warehouseLocation || '-'}</td></tr>)}</tbody></table></div><div className="form-actions"><button className="btn btn-primary" type="button" onClick={() => PrintGatepass({ dispatch: detailsRecord })}><Printer size={16} /> Print Gatepass PDF</button></div></div>}</Modal>
  </div>;
};
