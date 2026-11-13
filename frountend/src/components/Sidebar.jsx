import React from 'react';
import { useApp } from '../context/AppContext';
import logoImg from '../assets/logo.webp';
import { 
  LayoutDashboard, 
  Users, 
  ShoppingBag,
  Ticket, 
  Layers, 
  ArrowDownLeft, 
  RotateCcw,
  Layers3,
  Droplets,
  RefreshCcw,
  PackageCheck,
  Send,
  Factory,
  ClipboardList,
  FileText,
  Truck,
  ClipboardCheck,
  ReceiptText,
  LogOut
} from 'lucide-react';

export const Sidebar = ({ onLogout }) => {
  const { currentTab, setCurrentTab } = useApp();

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'Overview' },
    { id: 'parties', label: 'Parties Master', icon: Users, section: 'Masters' },
    { id: 'tickits', label: 'Tickits Master', icon: Ticket, section: 'Masters' },
    { id: 'yarn-counts', label: 'Yarn Counts', icon: Layers, section: 'Masters' },
    { id: 'fabric-orders', label: 'Fabric Orders', icon: ShoppingBag, section: 'Transactions' },
    { id: 'open-fabric-orders', label: 'Open Fabric Orders', icon: ShoppingBag, section: 'Transactions' },
    { id: 'yarn-booking', label: 'Yarn Booking', icon: ClipboardList, section: 'Transactions' },
    { id: 'yarn-inward', label: 'Yarn Inward', icon: ArrowDownLeft, section: 'Transactions' },
    { id: 'sizing-sets', label: 'Sizing Sets', icon: Layers3, section: 'Transactions' },
    { id: 'beam-inward', label: 'Beam Inward', icon: ArrowDownLeft, section: 'Transactions' },
    { id: 'sizing-yarn-inward', label: 'Yarn Return from Sizing', icon: RotateCcw, section: 'Transactions' },
    { id: 'rewinding-issue', label: 'Yarn Issue to Rewinding', icon: RefreshCcw, section: 'Transactions' },
    { id: 'rewinding-yarn', label: 'Yarn from Rewinding', icon: RotateCcw, section: 'Transactions' },
    { id: 'weft-dispatch', label: 'Yarn Issue to Weaving', icon: Send, section: 'Transactions' },
    { id: 'yarn-from-weaving', label: 'Yarn from Weaving', icon: PackageCheck, section: 'Transactions' },
    { id: 'fabric-inward-from-weaver', label: 'Fabric Inward from Weaver', icon: PackageCheck, section: 'Transactions' },
    { id: 'fabric-processing-issue', label: 'Fabric Inward to Process', icon: Factory, section: 'Transactions' },
    { id: 'fabric-inward-from-process', label: 'Fabric Inward from Process', icon: ClipboardList, section: 'Transactions' },
    { id: 'fabric-dispatch', label: 'Fabric Dispatch to Customer', icon: Truck, section: 'Transactions' },
    { id: 'yarn-out-dyeing', label: 'Yarn Out Dyeing', icon: Droplets, section: 'Transactions' },
    { id: 'yarn-receive-dyeing', label: 'Yarn Receive from Dyeing', icon: PackageCheck, section: 'Transactions' },
    { id: 'bills', label: 'Inward Bills', icon: ReceiptText, section: 'Bills' },
    { id: 'yarn-inward-report', label: 'Yarn Inward Report', icon: FileText, section: 'Report' },
    { id: 'sizing-set-report', label: 'Sizing Set Report', icon: FileText, section: 'Report' },
    { id: 'pending-sizing-sets-report', label: 'Pending Sets at Sizing', icon: FileText, section: 'Report' },
    { id: 'reconciliation-report', label: 'Reconciliation Report', icon: ClipboardCheck, section: 'Report' },
  ];

  const sections = ['Overview', 'Masters', 'Transactions', 'Bills', 'Report'];

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <img src={logoImg} alt="Textile Logo" className="sidebar-logo" />
        <div className="sidebar-title">
          <h2>Textile ERP</h2>
          <span>Management</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        {sections.map(section => (
          <React.Fragment key={section}>
            <div className="nav-section-label">{section}</div>
            {navItems
              .filter(item => item.section === section)
              .map(item => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => setCurrentTab(item.id)}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </React.Fragment>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-connection">
          <span>Spring Boot API</span>
          <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>Connected</span>
        </div>
        <button className="sidebar-logout" onClick={onLogout}>
          <LogOut size={16} />
          <span>Log out</span>
        </button>
      </div>
    </aside>
  );
};
