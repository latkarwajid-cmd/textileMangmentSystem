import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { CalendarDays, ClipboardList, Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { formatDateDDMMYYYY, todayISO } from '../utils/dateFormat';

const today = todayISO;

const emptyForm = () => ({
  bookingNo: '',
  bookingDate: today(),
  supplierId: '',
  countId: '',
  tickitId: '',
  bags: '',
  conePerBag: '',
  weightPerBag: '',
  rate: '',
  gstPercent: '5',
  expectedDeliveryDate: '',
  status: 'BOOKED',
  remarks: '',
});

const formatDate = value => formatDateDDMMYYYY(value);
const money = value => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const YarnBookingView = () => {
  const { currentTab, parties, yarnCounts, tickits, addToast } = useApp();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [bookingToDelete, setBookingToDelete] = useState(null);

  const suppliers = parties.filter(party =>
    party.status !== false && ['SUPPLIER', 'CUSTOMER'].includes(String(party.partyType || '').toUpperCase())
  );

  const fetchBookings = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.yarnBookings.getAll();
      setBookings(Array.isArray(result) ? result : []);
    } catch (error) {
      addToast(error.message || 'Failed to load yarn bookings', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (currentTab === 'yarn-booking') fetchBookings();
  }, [currentTab, fetchBookings]);

  const calculated = useMemo(() => {
    const bags = Number(formData.bags) || 0;
    const conePerBag = Number(formData.conePerBag) || 0;
    const weightPerBag = Number(formData.weightPerBag) || 0;
    const rate = Number(formData.rate) || 0;
    const gstPercent = Number(formData.gstPercent) || 0;
    const weightKg = bags * weightPerBag;
    return {
      totalCones: bags > 0 && formData.conePerBag !== '' ? bags * conePerBag : 0,
      weightKg,
      estimatedAmount: weightKg * rate * (1 + gstPercent / 100),
    };
  }, [formData.bags, formData.conePerBag, formData.weightPerBag, formData.rate, formData.gstPercent]);

  const openCreate = () => {
    setEditingBooking(null);
    setFormData(emptyForm());
    setIsModalOpen(true);
  };

  const openEdit = booking => {
    setEditingBooking(booking);
    setFormData({
      bookingNo: booking.bookingNo || '',
      bookingDate: formatDate(booking.bookingDate) === '-' ? today() : formatDate(booking.bookingDate),
      supplierId: booking.supplier?.partyId || '',
      countId: booking.count?.countId || '',
      tickitId: booking.tickit?.tickitId || '',
      bags: booking.bags ?? '',
      conePerBag: booking.conePerBag ?? '',
      weightPerBag: booking.weightPerBag ?? '',
      rate: booking.rate ?? '',
      gstPercent: booking.gstPercent ?? '5',
      expectedDeliveryDate: booking.expectedDeliveryDate ? formatDate(booking.expectedDeliveryDate) : '',
      status: booking.status || 'BOOKED',
      remarks: booking.remarks || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async event => {
    event.preventDefault();
    const payload = {
      ...formData,
      bookingNo: formData.bookingNo.trim(),
      supplierId: Number(formData.supplierId),
      countId: formData.countId ? Number(formData.countId) : null,
      tickitId: formData.tickitId ? Number(formData.tickitId) : null,
      bags: Number(formData.bags),
      conePerBag: formData.conePerBag === '' ? null : Number(formData.conePerBag),
      weightPerBag: Number(formData.weightPerBag),
      rate: Number(formData.rate),
      gstPercent: formData.gstPercent === '' ? 0 : Number(formData.gstPercent),
      expectedDeliveryDate: formData.expectedDeliveryDate || null,
    };
    try {
      if (editingBooking) {
        await api.yarnBookings.update(editingBooking.yarnBookingId, payload);
      } else {
        await api.yarnBookings.create(payload);
      }
      addToast(`Yarn booking ${editingBooking ? 'updated' : 'created'} successfully`, 'success');
      setIsModalOpen(false);
      await fetchBookings();
    } catch (error) {
      addToast(error.message || 'Failed to save yarn booking', 'error');
    }
  };

  const handleDelete = async () => {
    if (!bookingToDelete) return;
    try {
      await api.yarnBookings.delete(bookingToDelete.yarnBookingId);
      addToast('Yarn booking deleted', 'success');
      setBookingToDelete(null);
      await fetchBookings();
    } catch (error) {
      addToast(error.message || 'Failed to delete yarn booking', 'error');
    }
  };

  const filteredBookings = bookings.filter(booking => {
    const query = search.trim().toLowerCase();
    const matchesText = !query || [
      booking.bookingNo,
      booking.supplier?.partyName,
      booking.count?.countName,
      booking.tickit?.tickitName,
    ].some(value => String(value || '').toLowerCase().includes(query));
    return matchesText && (statusFilter === 'ALL' || booking.status === statusFilter);
  });

  return (
    <div className="content-area">
      <PageHeader
        title="Yarn Booking"
        description="Manage forward supplier yarn bookings, delivery schedules, and estimated allocations."
        badge={`${filteredBookings.length} Bookings`}
        actions={
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} />
            <span>New Yarn Booking</span>
          </button>
        }
      />

      <div className="section-card">
        <div className="section-card-header">
          <div className="section-card-title">
            <h3 style={{ fontSize: '0.92rem' }}>All Yarn Bookings</h3>
          </div>
          <div className="section-card-actions">
            <div className="search-box">
              <Search size={15} />
              <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search booking, supplier, count..." />
            </div>
            <select className="form-control" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              <option value="ALL">All Statuses</option>
              {['BOOKED', 'PARTIAL', 'RECEIVED', 'CANCELLED'].map(status => <option key={status} value={status}>{status}</option>)}
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Booking No</th><th>Booking Date</th><th>Supplier</th><th>Count</th><th>Tickit</th>
                <th>Bags</th><th>Cone / Bag</th><th>Total Cone</th><th>Weight / Bag</th><th>Total Kg</th>
                <th>Rate / Kg</th><th>Est. Amount</th><th>Expected Delivery</th><th>Status</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="15" style={{ textAlign: 'center', padding: 28 }}>Loading yarn bookings...</td></tr>
              ) : filteredBookings.length === 0 ? (
                <tr><td colSpan="15" style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>No yarn bookings found.</td></tr>
              ) : filteredBookings.map(booking => (
                <tr key={booking.yarnBookingId}>
                  <td><strong>{booking.bookingNo}</strong></td><td>{formatDate(booking.bookingDate)}</td>
                  <td>{booking.supplier?.partyName || '-'}</td><td>{booking.count?.countName || '-'}</td>
                  <td>{booking.tickit?.tickitName || '-'}</td><td>{booking.bags}</td><td>{booking.conePerBag ?? '-'}</td>
                  <td>{booking.totalCones ?? '-'}</td><td>{booking.weightPerBag} kg</td><td>{booking.weightKg} kg</td>
                  <td>{money(booking.rate)}</td><td><strong>{money(booking.estimatedAmount)}</strong></td>
                  <td>{formatDate(booking.expectedDeliveryDate)}</td>
                  <td><span className={`badge ${booking.status === 'RECEIVED' ? 'badge-success' : booking.status === 'CANCELLED' ? 'badge-danger' : 'badge-info'}`}>{booking.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn-icon" onClick={() => openEdit(booking)} title="Edit booking"><Edit2 size={15} /></button>
                      <button className="btn-icon" onClick={() => setBookingToDelete(booking)} title="Delete booking" style={{ color: 'var(--color-danger)' }}><Trash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingBooking ? `Edit Yarn Booking ${editingBooking.bookingNo}` : 'New Yarn Booking'} size="lg">
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label>Booking No *</label>
              <input className="form-control" value={formData.bookingNo} onChange={event => setFormData({ ...formData, bookingNo: event.target.value })} required maxLength={50} />
            </div>
            <div className="form-group">
              <label>Booking Date *</label>
              <input type="date" className="form-control" value={formData.bookingDate} onChange={event => setFormData({ ...formData, bookingDate: event.target.value })} required />
            </div>
            <div className="form-group">
              <label>Yarn Supplier *</label>
              <select className="form-control" value={formData.supplierId} onChange={event => setFormData({ ...formData, supplierId: event.target.value })} required>
                <option value="">-- Select Supplier --</option>
                {suppliers.map(supplier => <option key={supplier.partyId} value={supplier.partyId}>{supplier.partyName}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Yarn Count</label>
              <select className="form-control" value={formData.countId} onChange={event => setFormData({ ...formData, countId: event.target.value })}>
                <option value="">-- Select Count --</option>
                {yarnCounts.map(count => <option key={count.countId} value={count.countId}>{count.countName} ({count.countType || 'Standard'})</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Tickit</label>
              <select className="form-control" value={formData.tickitId} onChange={event => setFormData({ ...formData, tickitId: event.target.value })}>
                <option value="">-- Select Tickit --</option>
                {tickits.map(tickit => (
                  <option key={tickit.tickitId} value={tickit.tickitId}>
                    {tickit.tickitName}{tickit.party?.partyName ? ` · ${tickit.party.partyName}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Bags *</label>
              <input type="number" min="0.001" step="0.001" className="form-control" value={formData.bags} onChange={event => setFormData({ ...formData, bags: event.target.value })} required />
            </div>
            <div className="form-group">
              <label>Cone per Bag</label>
              <input type="number" min="0" step="0.001" className="form-control" value={formData.conePerBag} onChange={event => setFormData({ ...formData, conePerBag: event.target.value })} />
            </div>
            <div className="form-group">
              <label>Total Cone (Auto)</label>
              <input className="form-control" value={calculated.totalCones || ''} readOnly />
            </div>
            <div className="form-group">
              <label>Weight per Bag (Kg) *</label>
              <input type="number" min="0.001" step="0.001" className="form-control" value={formData.weightPerBag} onChange={event => setFormData({ ...formData, weightPerBag: event.target.value })} required />
            </div>
            <div className="form-group">
              <label>Total Weight (Kg) (Auto)</label>
              <input className="form-control" value={calculated.weightKg ? calculated.weightKg.toFixed(3) : ''} readOnly />
            </div>
            <div className="form-group">
              <label>Rate per Kg (₹) *</label>
              <input type="number" min="0" step="0.01" className="form-control" value={formData.rate} onChange={event => setFormData({ ...formData, rate: event.target.value })} required />
            </div>
            <div className="form-group">
              <label>GST %</label>
              <input type="number" min="0" step="0.01" className="form-control" value={formData.gstPercent} onChange={event => setFormData({ ...formData, gstPercent: event.target.value })} />
            </div>
            <div className="form-group">
              <label>Estimated Amount (₹) (Auto)</label>
              <input className="form-control" value={calculated.estimatedAmount ? calculated.estimatedAmount.toFixed(2) : ''} readOnly />
            </div>
            <div className="form-group">
              <label><CalendarDays size={14} style={{ verticalAlign: 'middle' }} /> Expected Delivery</label>
              <input type="date" className="form-control" min={formData.bookingDate || undefined} value={formData.expectedDeliveryDate} onChange={event => setFormData({ ...formData, expectedDeliveryDate: event.target.value })} />
            </div>
            <div className="form-group">
              <label>Status</label>
              <select className="form-control" value={formData.status} onChange={event => setFormData({ ...formData, status: event.target.value })}>
                {['BOOKED', 'PARTIAL', 'RECEIVED', 'CANCELLED'].map(status => <option key={status} value={status}>{status}</option>)}
              </select>
            </div>
            <div className="form-group col-span-2">
              <label>Remarks</label>
              <textarea className="form-control" rows="2" value={formData.remarks} onChange={event => setFormData({ ...formData, remarks: event.target.value })} maxLength={2000} />
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editingBooking ? 'Save Changes' : 'Create Booking'}</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(bookingToDelete)} onClose={() => setBookingToDelete(null)} title="Delete Yarn Booking">
        <p>Delete booking <strong>{bookingToDelete?.bookingNo}</strong>? Bookings linked to an inward record cannot be deleted.</p>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={() => setBookingToDelete(null)}>Cancel</button>
          <button className="btn btn-danger" onClick={handleDelete}>Delete Booking</button>
        </div>
      </Modal>
    </div>
  );
};
