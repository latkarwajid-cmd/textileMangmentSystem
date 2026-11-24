import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Factory,
  FileText,
  Layers3,
  PackageCheck,
  Plus,
  RefreshCw,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { formatDateDDMMYYYY } from '../utils/dateFormat';

const TABS = [
  { id: 'yarn', label: 'Yarn Inward', tab: 'yarn-inward' },
  { id: 'sizing', label: 'Sizing Sets', tab: 'sizing-sets' },
  { id: 'fabric', label: 'Fabric Inward', tab: 'fabric-inward-from-weaver' },
  { id: 'bills', label: 'Inward Bills', tab: 'bills' },
];

const formatDate = date => formatDateDDMMYYYY(date);

const toNumber = (...values) => Number(values.find(item => item !== null && item !== undefined && item !== '')) || 0;
const isDeleted = item => item?.archived === true || String(item?.status || '').toUpperCase() === 'DELETED' || item?.deleted === true;
const isOpenOrder = order => !isDeleted(order) && !order.complete && !['COMPLETED', 'CONVERTED', 'CANCELLED'].includes(String(order.status || '').toUpperCase());
const isPendingSizing = set => !isDeleted(set) && !['COMPLETED', 'CLOSED'].includes(String(set.status || '').toUpperCase()) && (toNumber(set.balanceInSizing, set.sizingMeters, set.sizingMtr) > 0 || !set.status || String(set.status).toUpperCase() === 'OPEN');
const displayName = item => item?.party?.partyName || item?.supplier?.partyName || item?.supplierName || item?.weaverName || item?.partyName || '-';
const getDate = item => item?.inwardDate || item?.setDate || item?.outDate || item?.issueDate || item?.invoiceDate || item?.createdAt;
const sortRecent = (items, idField) => [...items].sort((a, b) => (new Date(getDate(b) || 0) - new Date(getDate(a) || 0)) || toNumber(b[idField]) - toNumber(a[idField]));

const extractBillLineIds = bills => bills.flatMap(bill => {
  try {
    return JSON.parse(bill.lineItemsJson || '[]').flatMap(line => [line.yarnInwardId, line.fabricInwardId, line.inwardId].filter(Boolean).map(String));
  } catch {
    return [];
  }
});

const sumProcessingWeight = issues => issues.reduce((total, issue) => total + (issue.lines || []).reduce((lineTotal, line) => lineTotal + toNumber(line.weight, line.meter), 0), 0);
const EmptyState = ({ children }) => <div className="dashboard-empty">{children}</div>;

export const DashboardView = () => {
  const { setCurrentTab } = useApp();
  const [activeTab, setActiveTab] = useState('yarn');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    inward: [],
    sizing: [],
    orders: [],
    beams: [],
    dyeing: [],
    processing: [],
    fabric: [],
    bills: [],
    parties: [],
  });

  useEffect(() => {
    let active = true;
    const loadDashboard = async () => {
      setLoading(true);
      const results = await Promise.allSettled([
        api.yarnInward.getAll(),
        api.sizingSets.getAll(),
        api.fabricOrders.getAll(),
        api.beamInward.getAll(),
        api.yarnOutDyeing.getAll(),
        api.fabricProcessingIssues.getAll(),
        api.fabricInwardFromWeavers.getAll(),
        api.inwardBills.getAll(),
        api.parties.getAll(),
      ]);
      if (!active) return;
      const values = results.map(result => result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : []);
      setData({
        inward: values[0],
        sizing: values[1],
        orders: values[2],
        beams: values[3],
        dyeing: values[4],
        processing: values[5],
        fabric: values[6],
        bills: values[7],
        parties: values[8],
      });
      setLoading(false);
    };
    loadDashboard();
    return () => { active = false; };
  }, []);

  const activeOrders = useMemo(() => data.orders.filter(isOpenOrder), [data.orders]);
  const pendingSets = useMemo(() => data.sizing.filter(isPendingSizing), [data.sizing]);
  const activeBeams = useMemo(() => data.beams.filter(beam => !isDeleted(beam)), [data.beams]);
  const availableYarnKg = useMemo(() => data.inward.reduce((total, item) => total + toNumber(item.availableWeightKg, item.remainingWeightKg, item.balanceWeightKg, item.weightKg), 0), [data.inward]);
  const weavingMeters = useMemo(() => activeBeams.filter(beam => ['LOADED ON LOOM', 'RUNNING', 'IN PROGRESS'].includes(String(beam.status || '').toUpperCase())).reduce((total, beam) => total + toNumber(beam.meter, beam.meters), 0), [activeBeams]);
  const dyeingQuantity = useMemo(() => data.dyeing.filter(item => ['ACTIVE AT DYEING UNIT', 'PARTIAL', 'OPEN', 'IN_PROGRESS'].includes(String(item.status || '').toUpperCase())).reduce((total, item) => total + toNumber(item.weightKg, item.sizingReceivedWeight, item.sizingMeters), 0) + sumProcessingWeight(data.processing), [data.dyeing, data.processing]);
  const unbilledInwards = useMemo(() => Math.max(0, data.inward.length + data.fabric.length - new Set(extractBillLineIds(data.bills)).size), [data.inward, data.fabric, data.bills]);
  
  const stockByCount = useMemo(() => {
    const totals = new Map();
    data.inward.forEach(item => {
      const count = item.count?.countName || item.countName || 'Unspecified count';
      totals.set(count, (totals.get(count) || 0) + toNumber(item.availableWeightKg, item.remainingWeightKg, item.balanceWeightKg, item.weightKg));
    });
    return [...totals.entries()].sort((a, b) => b[1] - a[1]);
  }, [data.inward]);

  const pipeline = [
    ['Raw Stock (Available)', availableYarnKg],
    ['Sizing Stage (WIP)', pendingSets.reduce((total, item) => total + toNumber(item.sizingMeters, item.sizingMtr), 0)],
    ['Weaving Floor (Meters)', weavingMeters],
    ['Dyeing / Processing (WIP)', dyeingQuantity],
    ['Ready for Dispatch (Meters)', data.fabric.reduce((total, item) => total + toNumber(item.meter), 0)],
  ];
  const maxPipelineValue = Math.max(...pipeline.map(([, value]) => value), 1);

  const recentRows = useMemo(() => ({
    yarn: sortRecent(data.inward, 'yarnInwardId'),
    sizing: sortRecent(data.sizing, 'sizingSetId'),
    fabric: sortRecent(data.fabric, 'fabricInwardId'),
    bills: sortRecent(data.bills, 'inwardBillId'),
  }[activeTab] || []).slice(0, 5), [activeTab, data]);

  const kpis = [
    { label: 'Available Yarn Stock', value: availableYarnKg, unit: 'kg', icon: PackageCheck, tab: 'yarn-inward', iconClass: 'stat-icon-blue' },
    { label: 'Open Fabric Orders', value: activeOrders.length, unit: 'orders', icon: ShoppingBag, tab: 'open-fabric-orders', iconClass: 'stat-icon-indigo' },
    { label: 'Pending at Sizing', value: pendingSets.length, unit: 'sets', icon: Layers3, tab: 'pending-sizing-sets-report', iconClass: 'stat-icon-amber' },
    { label: 'Active at Weaving', value: weavingMeters, unit: 'meters', icon: Factory, tab: 'beam-inward', iconClass: 'stat-icon-purple' },
    { label: 'At Dyeing & Processing', value: dyeingQuantity, unit: 'kg / m', icon: RefreshCw, tab: 'yarn-out-dyeing', iconClass: 'stat-icon-rose' },
    { label: 'Registered Parties', value: data.parties.length, unit: 'parties', icon: Users, tab: 'parties', iconClass: 'stat-icon-emerald' },
  ];

  const renderRecentRow = item => {
    if (activeTab === 'yarn') {
      return (
        <>
          <td style={{ fontWeight: 600 }}>#{item.yarnInwardId || '-'}</td>
          <td>{formatDate(item.inwardDate)}</td>
          <td>{displayName(item)}</td>
          <td>{item.count?.countName || item.countName || '-'}</td>
          <td style={{ fontWeight: 600 }}>{toNumber(item.weightKg).toLocaleString()} kg</td>
        </>
      );
    }
    if (activeTab === 'sizing') {
      return (
        <>
          <td style={{ fontWeight: 600 }}>{item.setNo || `#${item.sizingSetId || '-'}`}</td>
          <td>{formatDate(item.setDate)}</td>
          <td>{item.order?.orderNo || item.orderNo || '-'}</td>
          <td>{item.quality || '-'}</td>
          <td>
            <span className={`badge ${String(item.status).toUpperCase() === 'COMPLETED' ? 'badge-success' : 'badge-warning'}`}>
              {item.status || 'OPEN'}
            </span>
          </td>
        </>
      );
    }
    if (activeTab === 'fabric') {
      return (
        <>
          <td style={{ fontWeight: 600 }}>#{item.fabricInwardId || '-'}</td>
          <td>{formatDate(item.inwardDate)}</td>
          <td>{item.weaverName || item.weavingUnit || '-'}</td>
          <td>{item.challanNo || '-'}</td>
          <td style={{ fontWeight: 600 }}>{toNumber(item.meter).toLocaleString()} m</td>
        </>
      );
    }
    return (
      <>
        <td style={{ fontWeight: 600 }}>{item.billNo || `#${item.inwardBillId || '-'}`}</td>
        <td>{formatDate(item.invoiceDate || item.inwardDate)}</td>
        <td>{item.partyName || '-'}</td>
        <td><span className="badge badge-subtle">{item.billType || '-'}</span></td>
        <td style={{ fontWeight: 600 }}>₹{toNumber(item.totalAmount).toLocaleString()}</td>
      </>
    );
  };

  const renderRecentHeaders = () => {
    if (activeTab === 'yarn') return <><th>Inward ID</th><th>Date</th><th>Supplier</th><th>Count</th><th>Weight</th></>;
    if (activeTab === 'sizing') return <><th>Set No</th><th>Date</th><th>Fabric Order</th><th>Quality</th><th>Status</th></>;
    if (activeTab === 'fabric') return <><th>Inward ID</th><th>Date</th><th>Weaver</th><th>Challan No</th><th>Meters</th></>;
    return <><th>Bill No</th><th>Date</th><th>Party</th><th>Bill Type</th><th>Total Amount</th></>;
  };

  return (
    <div className="content-area dashboard-view">
      {/* Quick Actions Row */}
      <div className="dashboard-quick-actions" aria-label="Quick actions">
        <button className="btn btn-primary" onClick={() => setCurrentTab('yarn-inward')} style={{ backgroundColor: '#1e40af', borderColor: '#1e40af' }}>
          <Plus size={15} /> Yarn Inward
        </button>
        <button className="btn btn-secondary" onClick={() => setCurrentTab('sizing-sets')}>
          <Plus size={15} /> Issue Yarn
        </button>
        <button className="btn btn-secondary" onClick={() => setCurrentTab('sizing-sets')}>
          <Plus size={15} /> New Sizing Set
        </button>
        <button className="btn btn-secondary" onClick={() => setCurrentTab('fabric-inward-from-weaver')}>
          <Plus size={15} /> Fabric Inward
        </button>
        <button className="btn btn-secondary" onClick={() => setCurrentTab('bills')}>
          <Plus size={15} /> New Inward Bill
        </button>
        <button className="btn btn-secondary" onClick={() => setCurrentTab('parties')}>
          <Plus size={15} /> Add Party
        </button>
      </div>

      {/* KPI Cards Grid */}
      <div className="stats-grid dashboard-kpi-grid">
        {kpis.map(({ label, value, unit, icon: Icon, tab, iconClass }) => (
          <button
            key={label}
            className="stat-card dashboard-kpi-card"
            onClick={() => setCurrentTab(tab)}
          >
            <div className={`stat-icon ${iconClass}`}>
              <Icon size={19} />
            </div>
            <div className="stat-info">
              <h3>{label}</h3>
              <div className="stat-value">
                {loading ? '...' : value.toLocaleString()} <span>{unit}</span>
              </div>
            </div>
            <ArrowRight className="dashboard-kpi-arrow" size={16} />
          </button>
        ))}
      </div>

      {/* Analytics: Pipeline & Yarn Stock by Count */}
      <div className="dashboard-grid dashboard-analytics-grid">
        <section className="section-card dashboard-card">
          <div className="section-card-header">
            <div className="section-card-title">
              <BarChart3 size={17} color="var(--text-main)" />
              <h3>Production Pipeline (WIP Overview)</h3>
            </div>
          </div>
          <div className="pipeline-chart">
            {pipeline.map(([label, value]) => (
              <div className="pipeline-row" key={label}>
                <div className="pipeline-label">
                  <span>{label}</span>
                  <strong>{loading ? '...' : value.toLocaleString()}</strong>
                </div>
                <div className="pipeline-track">
                  <span style={{ width: `${Math.max(4, (value / maxPipelineValue) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="section-card dashboard-card">
          <div className="section-card-header">
            <div className="section-card-title">
              <PackageCheck size={17} color="var(--text-main)" />
              <h3>Available Yarn Stock by Count</h3>
            </div>
          </div>
          <div className="stock-breakdown">
            {stockByCount.length === 0 ? (
              <EmptyState>No yarn stock data available.</EmptyState>
            ) : (
              stockByCount.slice(0, 6).map(([count, value]) => (
                <div className="stock-row" key={count}>
                  <div className="stock-label">
                    <span>{count}</span>
                    <strong>{value.toLocaleString()} kg</strong>
                  </div>
                  <div className="stock-track">
                    <span style={{ width: `${Math.max(5, (value / Math.max(stockByCount[0][1], 1)) * 100)}%` }} />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Activity & Follow-ups */}
      <div className="dashboard-grid dashboard-activity-grid">
        <section className="section-card dashboard-card follow-up-card">
          <div className="section-card-header">
            <div className="section-card-title">
              <ClipboardList size={17} color="var(--text-main)" />
              <h3>Action Required & Follow-ups</h3>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => setCurrentTab('pending-sizing-sets-report')}>
              View Report
            </button>
          </div>
          <div className="follow-up-list">
            {pendingSets.slice(0, 3).map(item => (
              <button
                className="follow-up-item"
                key={item.sizingSetId}
                onClick={() => setCurrentTab('pending-sizing-sets-report')}
              >
                <span>
                  <strong>{item.setNo || `Set #${item.sizingSetId}`}</strong>
                  <small>{item.order?.orderNo || item.orderNo || 'Sizing set'} · {formatDate(item.setDate)}</small>
                </span>
                <span className="badge badge-warning">Pending sizing</span>
              </button>
            ))}
            {activeOrders.slice(0, 3).map(item => (
              <button
                className="follow-up-item"
                key={`order-${item.orderId}`}
                onClick={() => setCurrentTab('open-fabric-orders')}
              >
                <span>
                  <strong>{item.orderNo || `Order #${item.orderId}`}</strong>
                  <small>{displayName(item)} · {formatDate(item.orderDate)}</small>
                </span>
                <span className="badge badge-info">Open order</span>
              </button>
            ))}
            {pendingSets.length === 0 && activeOrders.length === 0 && (
              <EmptyState>No follow-ups require immediate attention.</EmptyState>
            )}
          </div>
        </section>

        <section className="section-card dashboard-card recent-activity-card">
          <div className="section-card-header">
            <div className="section-card-title">
              <CheckCircle2 size={17} color="var(--text-main)" />
              <h3>Recent Floor Activity</h3>
            </div>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setCurrentTab(TABS.find(tab => tab.id === activeTab)?.tab || 'yarn-inward')}
            >
              View All
            </button>
          </div>
          <div className="dashboard-tabs" role="tablist">
            {TABS.map(tab => (
              <button
                key={tab.id}
                className={activeTab === tab.id ? 'active' : ''}
                onClick={() => setActiveTab(tab.id)}
                role="tab"
                aria-selected={activeTab === tab.id}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="table-responsive">
            <table className="data-table dashboard-activity-table">
              <thead>
                <tr>{renderRecentHeaders()}</tr>
              </thead>
              <tbody>
                {recentRows.length === 0 ? (
                  <tr>
                    <td colSpan="5">
                      <EmptyState>No recent floor activity records found.</EmptyState>
                    </td>
                  </tr>
                ) : (
                  recentRows.map((item, index) => (
                    <tr key={item.yarnInwardId || item.sizingSetId || item.fabricInwardId || item.inwardBillId || index}>
                      {renderRecentRow(item)}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
