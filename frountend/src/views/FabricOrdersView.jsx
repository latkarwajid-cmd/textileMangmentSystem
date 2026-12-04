import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { 
  Plus, 
  Search, 
  Edit2, 
  Trash2, 
  ShoppingBag, 
  Building2, 
  CheckCircle2, 
  Clock,
  TrendingUp,
  PackageCheck,
  AlertCircle,
  FileText,
  X
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { formatDateDDMMYYYY, todayISO } from '../utils/dateFormat';

// Normalize date from backend: handles both "2024-09-18" string and [2024,9,18] array
const formatDate = (date) => {
  return formatDateDDMMYYYY(date);
};

const getNextOrderNo = (orders) => {
  const numberedOrders = orders
    .map(order => String(order.orderNo || '').trim().match(/^(.*?)(\d+)$/))
    .filter(Boolean)
    .map(match => ({ prefix: match[1], number: Number(match[2]), width: match[2].length }));

  if (numberedOrders.length === 0) return '1';

  const latest = numberedOrders.reduce((highest, current) =>
    current.number > highest.number ? current : highest
  );
  return `${latest.prefix}${String(latest.number + 1).padStart(latest.width, '0')}`;
};

const getNextOpenOrderNumber = (orders) => orders.reduce((highest, order) => {
  const match = String(order.originalOpenOrderNo || order.orderNo || '').match(/^OP-(\d+)$/i);
  return match ? Math.max(highest, Number(match[1])) : highest;
}, 0) + 1;

const formatIndianAmount = (amount) => Number(amount || 0).toLocaleString('en-IN', {
  notation: 'standard',
  maximumFractionDigits: 2,
});

const FABRIC_BUYER_TYPES = new Set(['CUSTOMER', 'CLIENT', 'TRADER', 'BUYER', 'SUPPLIER']);

export const FabricOrdersView = ({ openOrdersOnly = false }) => {
  const { parties, yarnCounts, tickits, addToast, refreshMasters } = useApp();
  const firmParties = parties.filter(party => party.status !== false && party.partyType?.trim().toUpperCase() === 'FIRM');
  const customerParties = parties
    .filter(party => party.status !== false && FABRIC_BUYER_TYPES.has(party.partyType?.trim().toUpperCase()))
    .sort((a, b) => (a.partyName || '').localeCompare(b.partyName || ''));
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [formData, setFormData] = useState({
    orderNo: '',
    orderDate: todayISO(),
    partyId: '',
    supplierId: '',
    countId: '',
    tickitId: '',
    quality: '',
    lasa: '',
    taga: '',
    rate: '',
    orderedMeters: '',
    dispatchedMeters: '0',
    status: 'OPEN',
    complete: false,
  });

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState(null);
  const [deleteConfirmationStep, setDeleteConfirmationStep] = useState(1);
  const [deleteOrderNumber, setDeleteOrderNumber] = useState('');
  const [conversionSource, setConversionSource] = useState(null);
  const [conversionDate, setConversionDate] = useState(todayISO());
  const [conversionAllocations, setConversionAllocations] = useState([]);
  const [isConverting, setIsConverting] = useState(false);
  const pageOrders = orders.filter(order => Boolean(order.openOrder) === openOrdersOnly);
  const qualitySuggestions = [...new Set(orders
    .map(order => String(order.quality || '').trim())
    .filter(Boolean))]
    .sort((first, second) => first.localeCompare(second));

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const data = await api.fabricOrders.getAll();
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      addToast(err.message || 'Failed to fetch fabric orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const openCreateModal = () => {
    setEditingOrder(null);
    setFormData({
      orderNo: openOrdersOnly ? `OP-${getNextOpenOrderNumber(orders)}` : getNextOrderNo(orders),
      orderDate: todayISO(),
      partyId: '',
      supplierId: '',
      countId: '',
      tickitId: '',
      quality: '',
      lasa: '',
      taga: '',
      rate: '',
      orderedMeters: '',
      dispatchedMeters: '0',
      status: 'OPEN',
      complete: false,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (order) => {
    setEditingOrder(order);
    setFormData({
      orderNo: order.orderNo || '',
      orderDate: formatDate(order.orderDate),
      partyId: order.party?.partyId || '',
      supplierId: order.supplier?.partyId || '',
      countId: order.count?.countId || '',
      tickitId: order.tickit?.tickitId || '',
      quality: order.quality || '',
      lasa: order.lasa || '',
      taga: order.taga ?? '',
      rate: order.rate || '',
      orderedMeters: order.orderedMeters || '',
      dispatchedMeters: order.dispatchedMeters || '0',
      status: order.status || 'OPEN',
      complete: order.complete || false,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (openOrdersOnly && editingOrder?.openOrder && formData.partyId) {
      addToast('Use Convert to Fabric Order to assign customers while preserving the open-order history.', 'warning');
      return;
    }
    try {
      const payload = {
        orderNo: formData.orderNo,
        orderDate: formData.orderDate,
        partyId: formData.partyId ? Number(formData.partyId) : null,
        supplierId: formData.supplierId ? Number(formData.supplierId) : null,
        countId: formData.countId ? Number(formData.countId) : null,
        tickitId: formData.tickitId ? Number(formData.tickitId) : null,
        quality: formData.quality,
        lasa: formData.lasa,
        taga: formData.taga === '' ? null : Number(formData.taga),
        rate: formData.rate ? Number(formData.rate) : null,
        orderedMeters: formData.orderedMeters ? Number(formData.orderedMeters) : null,
        dispatchedMeters: formData.dispatchedMeters ? Number(formData.dispatchedMeters) : 0,
        status: formData.status,
        complete: formData.complete,
        openOrder: openOrdersOnly && !formData.partyId,
      };

      let savedOrder;
      if (editingOrder) {
        savedOrder = await api.fabricOrders.update(editingOrder.orderId, payload);
      } else {
        savedOrder = await api.fabricOrders.create(payload);
      }
      const missingSelectedTickit = payload.tickitId && !savedOrder?.tickit;
      addToast(
        missingSelectedTickit
          ? `Fabric order ${editingOrder ? 'updated' : 'created'}; the selected Tickit no longer exists, so it was left unlinked.`
          : `Fabric order ${editingOrder ? 'updated' : 'created'} successfully`,
        missingSelectedTickit ? 'warning' : 'success'
      );
      setIsModalOpen(false);
      fetchOrders();
      refreshMasters();
    } catch (err) {
      addToast(err.message || 'Error saving fabric order', 'error');
    }
  };

  const handleDelete = async () => {
    if (!orderToDelete) return;
    if (deleteOrderNumber.trim() !== String(orderToDelete.orderNo).trim()) return;
    try {
      await api.fabricOrders.delete(orderToDelete.orderId);
      addToast('Fabric order deleted successfully', 'success');
      setIsDeleteModalOpen(false);
      setOrderToDelete(null);
      setDeleteConfirmationStep(1);
      setDeleteOrderNumber('');
      fetchOrders();
      refreshMasters();
    } catch (err) {
      addToast(err.message || 'Failed to delete order', 'error');
    }
  };

  const getAllocatedMeters = openOrder => orders
    .filter(order => String(order.sourceOpenOrderId) === String(openOrder.orderId) && !order.archived)
    .reduce((sum, order) => sum + (Number(order.orderedMeters) || 0), 0);

  const openConversionModal = openOrder => {
    const remaining = Math.max(0, (Number(openOrder.orderedMeters) || 0) - getAllocatedMeters(openOrder));
    if (remaining <= 0) {
      addToast('This open order has no meters left to allocate.', 'warning');
      return;
    }
    setConversionSource(openOrder);
    setConversionDate(todayISO());
    setConversionAllocations([{
      orderNo: getNextOrderNo(orders.filter(order => !order.openOrder)),
      partyId: '',
      orderedMeters: String(remaining),
    }]);
  };

  const updateAllocation = (index, field, value) => {
    setConversionAllocations(current => current.map((allocation, rowIndex) =>
      rowIndex === index ? { ...allocation, [field]: value } : allocation
    ));
  };

  const addAllocation = () => {
    const alreadyAllocated = conversionAllocations.reduce(
      (sum, allocation) => sum + (Number(allocation.orderedMeters) || 0), 0
    );
    const remaining = Math.max(
      0,
      (Number(conversionSource?.orderedMeters) || 0) - getAllocatedMeters(conversionSource) - alreadyAllocated
    );
    setConversionAllocations(current => [...current, {
      orderNo: getNextOrderNo([...orders.filter(order => !order.openOrder), ...current.map(allocation => ({ orderNo: allocation.orderNo }))]),
      partyId: '',
      orderedMeters: remaining > 0 ? String(remaining) : '',
    }]);
  };

  const removeAllocation = index => {
    setConversionAllocations(current => current.filter((_, rowIndex) => rowIndex !== index));
  };

  const submitConversion = async event => {
    event.preventDefault();
    if (!conversionSource) return;
    setIsConverting(true);
    try {
      await api.fabricOrders.convertOpenOrder(conversionSource.orderId, {
        orderDate: conversionDate,
        allocations: conversionAllocations.map(allocation => ({
          orderNo: allocation.orderNo.trim(),
          partyId: Number(allocation.partyId),
          orderedMeters: Number(allocation.orderedMeters),
        })),
      });
      addToast('Open order converted to customer fabric order(s)', 'success');
      setConversionSource(null);
      await fetchOrders();
      refreshMasters();
    } catch (error) {
      addToast(error.message || 'Failed to convert open order', 'error');
    } finally {
      setIsConverting(false);
    }
  };

  const totalOrdered = pageOrders.reduce((sum, o) => sum + (Number(o.orderedMeters) || 0), 0);
  const totalDispatched = pageOrders.reduce((sum, o) => sum + (Number(o.dispatchedMeters) || 0), 0);
  const totalValue = pageOrders.reduce((sum, o) => sum + ((Number(o.orderedMeters) || 0) * (Number(o.rate) || 0)), 0);

  const filteredOrders = orders.filter(o => {
    const matchesSearch = 
      (Boolean(o.openOrder) === openOrdersOnly) && (o.orderNo?.toLowerCase().includes(search.toLowerCase()) ||
      o.originalOpenOrderNo?.toLowerCase().includes(search.toLowerCase()) ||
      o.party?.partyName?.toLowerCase().includes(search.toLowerCase()) ||
      o.supplier?.partyName?.toLowerCase().includes(search.toLowerCase()) ||
      o.quality?.toLowerCase().includes(search.toLowerCase()) ||
      String(o.taga ?? '').includes(search));
    const matchesStatus = statusFilter === 'ALL' || o.status?.toUpperCase() === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const displayedOrders = filteredOrders.filter(order => Boolean(order.openOrder) === openOrdersOnly);

  return (
    <div className="content-area">
      <PageHeader
        title={openOrdersOnly ? 'Open Fabric Orders' : 'Fabric Orders Master'}
        description={openOrdersOnly ? 'Manage unassigned open production orders for customer conversion.' : 'Track client fabric orders, delivery meters, rates, and conversion status.'}
        badge={`${displayedOrders.length} Orders`}
        actions={
          <button className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            <span>{openOrdersOnly ? 'New Open Fabric Order' : 'New Fabric Order'}</span>
          </button>
        }
      />

      {/* Quick Summary Cards with Gentle Accents */}
      <div className="stats-grid" style={{ marginBottom: '20px' }}>
        <div className="stat-card">
          <div className="stat-icon stat-icon-indigo">
            <ShoppingBag size={20} />
          </div>
          <div className="stat-info">
            <h3>Total Orders</h3>
            <div className="stat-value">{pageOrders.length}</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-icon-blue">
            <TrendingUp size={20} />
          </div>
          <div className="stat-info">
            <h3>Ordered Meters</h3>
            <div className="stat-value">{totalOrdered.toLocaleString()} <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>m</span></div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-icon-emerald">
            <PackageCheck size={20} />
          </div>
          <div className="stat-info">
            <h3>Dispatched Meters</h3>
            <div className="stat-value">{totalDispatched.toLocaleString()} <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>m</span></div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon stat-icon-amber">
            <FileText size={20} />
          </div>
          <div className="stat-info">
            <h3>Total Order Value</h3>
            <div className="stat-value">₹{formatIndianAmount(totalValue)}</div>
          </div>
        </div>
      </div>

      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">
            <h3 style={{ fontSize: '0.92rem' }}>{openOrdersOnly ? 'Open Orders List' : 'All Fabric Orders'}</h3>
          </div>

          <div className="section-card-actions">
            <div className="search-box">
              <Search size={15} />
              <input
                type="text"
                placeholder="Search order no, customer, quality..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="form-control"
              style={{ width: '150px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
              {openOrdersOnly && <option value="PARTIALLY_CONVERTED">Partially Converted</option>}
              {openOrdersOnly && <option value="CONVERTED">Converted</option>}
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order No</th>
                <th>Order Date</th>
                <th>Customer Party</th>
                <th>Firm Name</th>
                <th>Quality / Spec</th>
                <th>Taga</th>
                <th>Rate (₹)</th>
                <th>Ordered Meters</th>
                <th>Dispatched</th>
                {openOrdersOnly && <th>Allocated (m)</th>}
                <th>{openOrdersOnly ? 'Remaining (m)' : 'Balance (m)'}</th>
                <th>Order Value</th>
                <th>Status</th>
                <th>Complete</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={openOrdersOnly ? 15 : 14} style={{ textAlign: 'center', padding: '32px' }}>
                    <div className="spinner" style={{ margin: '0 auto' }}></div>
                  </td>
                </tr>
              ) : displayedOrders.length === 0 ? (
                <tr>
                  <td colSpan={openOrdersOnly ? 15 : 14} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                    No fabric orders found. Click 'New Fabric Order' to create one.
                  </td>
                </tr>
              ) : (
                displayedOrders.map((order) => {
                  const ordered = Number(order.orderedMeters) || 0;
                  const dispatched = Number(order.dispatchedMeters) || 0;
                  const allocated = openOrdersOnly ? getAllocatedMeters(order) : 0;
                  const balance = Math.max(0, ordered - (openOrdersOnly ? allocated : dispatched));
                  const val = ordered * (Number(order.rate) || 0);

                  return (
                    <tr key={order.orderId}>
                      <td style={{ fontWeight: 700, color: 'var(--primary-blue-dark)' }}>
                        {order.orderNo}{order.openOrder ? <span className="badge badge-info" style={{ marginLeft: 6 }}>Open</span> : null}
                        {order.originalOpenOrderNo ? <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Open ID: {order.originalOpenOrderNo}</div> : null}
                        {openOrdersOnly && getAllocatedMeters(order) > 0 && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400, marginTop: 4 }}>
                            {orders
                              .filter(converted => String(converted.sourceOpenOrderId) === String(order.orderId) && !converted.archived)
                              .map(converted => `${converted.orderNo} · ${converted.party?.partyName || 'Customer'} · ${Number(converted.orderedMeters || 0).toLocaleString()} m`)
                              .join(' | ')}
                          </div>
                        )}
                      </td>
                      <td>{formatDate(order.orderDate)}</td>
                      <td style={{ fontWeight: 600 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Building2 size={15} color="var(--text-muted)" />
                          {order.party?.partyName || '-'}
                        </span>
                      </td>
                      <td>{order.supplier?.partyName || '-'}</td>
                      <td>{order.quality || '-'}</td>
                      <td>{order.taga ?? '-'}</td>
                      <td>{order.rate ? `₹${order.rate}` : '-'}</td>
                      <td style={{ fontWeight: 600 }}>{ordered ? `${ordered.toLocaleString()} m` : '-'}</td>
                      <td style={{ color: dispatched > 0 ? 'var(--color-success)' : 'inherit' }}>
                        {dispatched ? `${dispatched.toLocaleString()} m` : '0 m'}
                      </td>
                      {openOrdersOnly && <td style={{ fontWeight: 600 }}>{allocated.toLocaleString()} m</td>}
                      <td style={{ fontWeight: 600, color: balance > 0 ? 'var(--color-warning)' : 'var(--text-muted)' }}>
                        {balance.toLocaleString()} m
                      </td>
                      <td style={{ fontWeight: 600, color: 'var(--primary-blue-dark)' }}>
                        {val ? `₹${formatIndianAmount(val)}` : '-'}
                      </td>
                      <td>
                        <span className={`badge ${order.status === 'COMPLETED' ? 'badge-success' : (order.status === 'OPEN' ? 'badge-info' : 'badge-warning')}`}>
                          {order.status || 'OPEN'}
                        </span>
                      </td>
                      <td>
                        {order.complete ? (
                          <span className="badge badge-success">Completed</span>
                        ) : (
                          <span className="badge badge-warning">Pending</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                          {openOrdersOnly && order.openOrder && balance > 0 && (
                            <button className="btn-icon" onClick={() => openConversionModal(order)} title="Convert to one or more customer fabric orders">
                              <PackageCheck size={16} />
                            </button>
                          )}
                          <button className="btn-icon" onClick={() => openEditModal(order)} title="Edit Order">
                            <Edit2 size={16} />
                          </button>
                          <button
                            className="btn-icon"
                            style={{ color: 'var(--color-danger)' }}
                            onClick={() => {
                              setOrderToDelete(order);
                              setDeleteConfirmationStep(1);
                              setDeleteOrderNumber('');
                              setIsDeleteModalOpen(true);
                            }}
                            title="Delete Order"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={Boolean(conversionSource)}
        onClose={() => !isConverting && setConversionSource(null)}
        title={`Convert Open Order ${conversionSource?.orderNo || ''}`}
        size="lg"
      >
        {conversionSource && (
          <form onSubmit={submitConversion}>
            <div style={{ marginBottom: 16, padding: 14, borderRadius: 6, background: 'var(--primary-blue-light)' }}>
              <strong>Open order quantity:</strong> {Number(conversionSource.orderedMeters || 0).toLocaleString()} m
              <span style={{ marginLeft: 18 }}>
                <strong>Previously allocated:</strong> {getAllocatedMeters(conversionSource).toLocaleString()} m
              </span>
              <span style={{ marginLeft: 18 }}>
                <strong>Available:</strong> {(Number(conversionSource.orderedMeters || 0) - getAllocatedMeters(conversionSource)).toLocaleString()} m
              </span>
              <div style={{ marginTop: 6, color: 'var(--text-muted)' }}>
                {conversionSource.quality || 'No quality specified'}
                {conversionSource.taga != null ? ` | Taga: ${conversionSource.taga}` : ''}
                {conversionSource.supplier?.partyName ? ` | Firm: ${conversionSource.supplier.partyName}` : ''}
              </div>
            </div>

            <div className="form-group" style={{ maxWidth: 280, marginBottom: 16 }}>
              <label>Customer Order Date *</label>
              <input type="date" className="form-control" value={conversionDate} onChange={event => setConversionDate(event.target.value)} required />
            </div>

            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr><th>Fabric Order Number *</th><th>Customer Party *</th><th>Meters *</th><th /></tr>
                </thead>
                <tbody>
                  {conversionAllocations.map((allocation, index) => (
                    <tr key={`conversion-${index}`}>
                      <td>
                        <input className="form-control" value={allocation.orderNo} onChange={event => updateAllocation(index, 'orderNo', event.target.value)} required maxLength={50} placeholder="Customer order number" />
                      </td>
                      <td>
                        <select className="form-control" value={allocation.partyId} onChange={event => updateAllocation(index, 'partyId', event.target.value)} required>
                          <option value="">-- Select Customer --</option>
                          {customerParties.map(party => <option key={party.partyId} value={party.partyId}>{party.partyName}</option>)}
                        </select>
                      </td>
                      <td>
                        <input type="number" className="form-control" min="0.001" step="0.001" value={allocation.orderedMeters} onChange={event => updateAllocation(index, 'orderedMeters', event.target.value)} required />
                      </td>
                      <td>
                        {conversionAllocations.length > 1 && <button type="button" className="btn-icon" onClick={() => removeAllocation(index)} title="Remove allocation"><X size={16} /></button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" className="btn btn-secondary" style={{ marginTop: 12 }} onClick={addAllocation}>
              <Plus size={16} /> Add another customer
            </button>
            <div style={{ marginTop: 12, color: 'var(--text-muted)' }}>
              Allocated in this conversion: {conversionAllocations.reduce((sum, allocation) => sum + (Number(allocation.orderedMeters) || 0), 0).toLocaleString()} m
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setConversionSource(null)} disabled={isConverting}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={isConverting || conversionAllocations.length === 0}>
                {isConverting ? 'Converting...' : 'Create Fabric Order(s)'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingOrder ? `${openOrdersOnly ? 'Open ' : ''}Fabric Order #${editingOrder.orderNo}` : (openOrdersOnly ? 'Create New Open Fabric Order' : 'Create New Fabric Order')}
        size="lg"
      >
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label>{openOrdersOnly && editingOrder?.openOrder && formData.partyId ? 'Customer Order Number *' : 'Order Number'}</label>
              <input
                type="text"
                className="form-control"
                value={formData.orderNo}
                onChange={(e) => setFormData({ ...formData, orderNo: e.target.value })}
                readOnly={openOrdersOnly && !editingOrder}
                placeholder="e.g. FO-2026-001"
              />
              {openOrdersOnly && editingOrder?.openOrder && <small style={{ color: 'var(--text-muted)' }}>Use Convert to Fabric Order to create customer orders while retaining this open-order record.</small>}
            </div>

                        <div className="form-group">
              <label>Firm Name</label>
              <select
                className="form-control"
                value={formData.supplierId}
                onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
              >
                <option value="">-- Select Firm --</option>
                {firmParties.map(firm => (
                  <option key={firm.partyId} value={firm.partyId}>{firm.partyName}</option>
                ))}
              </select>
            </div>



            <div className="form-group col-span-2">
              <label>Customer / Supplier Party {!openOrdersOnly && '*'}</label>
              <select
                className="form-control"
                value={formData.partyId}
                onChange={(e) => setFormData({ ...formData, partyId: e.target.value })}
                disabled={openOrdersOnly}
                required={!openOrdersOnly}
              >
                <option value="">-- Select Customer / Supplier Party --</option>
                {customerParties.map(p => (
                  <option key={p.partyId} value={p.partyId}>
                    {p.partyName}
                  </option>
                ))}
              </select>
              {openOrdersOnly && !editingOrder && <small style={{ color: 'var(--text-muted)' }}>Create the open-order estimate first, then use Convert to Fabric Order to assign one or more customers.</small>}
            </div>

            <div className="form-group">
              <label>Yarn Count</label>
              <select
                className="form-control"
                value={formData.countId}
                onChange={(e) => setFormData({ ...formData, countId: e.target.value })}
              >
                <option value="">-- Select Count --</option>
                {yarnCounts.map(count => <option key={count.countId} value={count.countId}>{count.countName}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label>Tickit</label>
              <select
                className="form-control"
                value={formData.tickitId}
                onChange={(e) => setFormData({ ...formData, tickitId: e.target.value })}
              >
                <option value="">-- Select Tickit --</option>
                {tickits.map(tickit => (
                  <option key={tickit.tickitId} value={tickit.tickitId}>
                    {tickit.tickitName}{tickit.party?.partyName ? ` · ${tickit.party.partyName}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Fabric Quality / Construction</label>
              <input
                type="text"
                className="form-control"
                list="fabric-quality-suggestions"
                value={formData.quality}
                onChange={(e) => setFormData({ ...formData, quality: e.target.value })}
                placeholder="e.g. 60x60/92x88 Cambric 58 inch"
              />
              <datalist id="fabric-quality-suggestions">
                {qualitySuggestions.map(quality => <option key={quality} value={quality} />)}
              </datalist>
            </div>

            <div className="form-group">
              <label>Lasa</label>
              <input
                type="text"
                className="form-control"
                value={formData.lasa}
                onChange={(e) => setFormData({ ...formData, lasa: e.target.value })}
                placeholder="e.g. 160"
              />
            </div>

            <div className="form-group">
              <label>Taga</label>
              <input
                type="number"
                min="0"
                step="1"
                className="form-control"
                value={formData.taga}
                onChange={(e) => setFormData({ ...formData, taga: e.target.value })}
                placeholder="Enter Taga quantity"
              />
            </div>

              <div className="form-group">
              <label>Order Date *</label>
              <input
                type="date"
                className="form-control"
                value={formData.orderDate}
                onChange={(e) => setFormData({ ...formData, orderDate: e.target.value })}
                required
              />
            </div>



            <div className="form-group">
              <label>Rate per Meter (₹)</label>
              <input
                type="number"
                step="0.01"
                className="form-control"
                value={formData.rate}
                onChange={(e) => setFormData({ ...formData, rate: e.target.value })}
                placeholder="e.g. 85.50"
              />
            </div>

            <div className="form-group">
              <label>Total Ordered Meters (m) *</label>
              <input
                type="number"
                step="0.001"
                className="form-control"
                value={formData.orderedMeters}
                onChange={(e) => setFormData({ ...formData, orderedMeters: e.target.value })}
                placeholder="e.g. 10000.000"
                required
              />
            </div>

            <div className="form-group">
              <label>Dispatched Meters (m)</label>
              <input
                type="number"
                step="0.001"
                className="form-control"
                value={formData.dispatchedMeters}
                onChange={(e) => setFormData({ ...formData, dispatchedMeters: e.target.value })}
                placeholder="0.000"
              />
            </div>

            <div className="form-group">
              <label>Order Lifecycle Status</label>
              <select
                className="form-control"
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              >
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>

            <div className="form-group" style={{ justifyContent: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginTop: '16px' }}>
                <input
                  type="checkbox"
                  checked={formData.complete}
                  onChange={(e) => setFormData({ ...formData, complete: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--primary-blue)' }}
                />
                <span style={{ fontWeight: 600 }}>Mark Order as Complete</span>
              </label>
            </div>

            {formData.orderedMeters && formData.rate && (
              <div className="form-group col-span-2" style={{ 
                background: 'var(--primary-blue-light)', 
                padding: '12px 16px', 
                borderRadius: '6px', 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center' 
              }}>
                <span style={{ color: '#0369a1', fontWeight: 600, fontSize: '0.875rem' }}>
                  Estimated Total Order Value:
                </span>
                <span style={{ color: '#0369a1', fontWeight: 700, fontSize: '1.1rem' }}>
                  ₹{formatIndianAmount(Number(formData.orderedMeters) * Number(formData.rate))}
                </span>
              </div>
            )}
          </div>

          <div className="modal-footer" style={{ padding: '20px 0 0', marginTop: '20px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingOrder ? (openOrdersOnly && !editingOrder.openOrder ? 'Update Assigned Order' : 'Update Order') : (openOrdersOnly ? 'Create Open Fabric Order' : 'Create Fabric Order')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setDeleteConfirmationStep(1);
          setDeleteOrderNumber('');
        }}
        title={deleteConfirmationStep === 1 ? 'Confirm Order Deletion' : 'Final Confirmation Required'}
      >
        {deleteConfirmationStep === 1 ? (
          <>
            <p style={{ color: 'var(--text-muted)', marginBottom: '12px' }}>
              This will permanently remove Fabric Order <strong style={{ color: 'var(--text-main)' }}>{orderToDelete?.orderNo}</strong> and all linked sizing sets, yarn inward, beams, dyeing, and dispatch records.
            </p>
            <p style={{ color: 'var(--color-danger)', fontWeight: 600, marginBottom: '20px' }}>
              This action cannot be undone.
            </p>
          </>
        ) : (
          <>
            <p style={{ color: 'var(--text-muted)', marginBottom: '12px' }}>
              To confirm deletion, type the order number exactly:
            </p>
            <p style={{ fontWeight: 700, color: 'var(--text-main)', marginBottom: '10px' }}>
              {orderToDelete?.orderNo}
            </p>
            <input
              type="text"
              className="form-control"
              value={deleteOrderNumber}
              onChange={(e) => setDeleteOrderNumber(e.target.value)}
              placeholder="Type order number"
              autoFocus
            />
          </>
        )}
        <div className="modal-footer" style={{ padding: '0', border: 'none', background: 'transparent' }}>
          <button className="btn btn-secondary" onClick={() => {
            setIsDeleteModalOpen(false);
            setDeleteConfirmationStep(1);
            setDeleteOrderNumber('');
          }}>
            Cancel
          </button>
          {deleteConfirmationStep === 1 ? (
            <button className="btn btn-danger" onClick={() => setDeleteConfirmationStep(2)}>
              Continue
            </button>
          ) : (
            <button
              className="btn btn-danger"
              onClick={handleDelete}
              disabled={deleteOrderNumber.trim() !== String(orderToDelete?.orderNo || '').trim()}
            >
              Delete Order and Linked Records
            </button>
          )}
        </div>
      </Modal>
    </div>
  );
};
