import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import sawaLogo from '../assets/sawa-logo.svg';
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
  LogOut,
  ChevronsLeft,
  ChevronsRight,
  PanelLeftClose,
  ChevronDown,
  Folder
} from 'lucide-react';

export const Sidebar = ({
  onLogout,
  sidebarWidth,
  isCollapsed,
  isOpen,
  setSidebarWidth,
  setIsCollapsed,
  setIsOpen,
}) => {
  const { currentTab, setCurrentTab } = useApp();
  const [isResizing, setIsResizing] = useState(false);
  const [openSections, setOpenSections] = useState(() => new Set(['Overview', 'Masters', 'Transactions', 'Bills', 'Report']));
  const resizeStart = useRef(null);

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
  const startResize = event => {
    event.preventDefault();
    resizeStart.current = { x: event.clientX, width: sidebarWidth };
    setIsResizing(true);
  };

  useEffect(() => {
    if (!isResizing) return undefined;
    const handleMove = event => {
      const start = resizeStart.current;
      if (!start) return;
      const nextWidth = start.width + event.clientX - start.x;
      if (nextWidth < 150) {
        setIsCollapsed(true);
        setSidebarWidth(200);
      } else {
        setIsCollapsed(false);
        setSidebarWidth(Math.min(380, Math.max(200, nextWidth)));
      }
    };
    const stopResize = () => {
      resizeStart.current = null;
      setIsResizing(false);
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', stopResize);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', stopResize);
    };
  }, [isResizing, setIsCollapsed, setSidebarWidth]);

  const toggleSection = section => {
    setOpenSections(previous => {
      const next = new Set(previous);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  };

  return (
    <aside
      className={`sidebar ${isResizing ? 'is-resizing' : ''} ${isCollapsed ? 'sidebar-collapsed' : ''} ${!isOpen ? 'sidebar-closed' : ''}`}
      style={{ width: isOpen ? (isCollapsed ? 72 : sidebarWidth) : 0 }}
    >
      <svg className="sidebar-weave-mark" aria-hidden="true" viewBox="0 0 80 80">
        <path d="M0 10h80M0 30h80M0 50h80M0 70h80M10 0v80M30 0v80M50 0v80M70 0v80" />
      </svg>
      <div className="sidebar-header">
        <img
          src={sawaLogo}
          alt="SAWA Logo"
          className="sidebar-logo h-10 w-10 object-contain shrink-0"
          style={{ filter: 'brightness(0) invert(1)' }}
        />
        <div className="sidebar-title">
          <h2 className="text-white font-bold text-lg tracking-wider leading-tight">SAWA</h2>
          <span className="font-semibold text-[11px] tracking-widest uppercase">TEXTILE ERP</span>
        </div>
        {!isCollapsed && isOpen && (
          <div className="sidebar-header-actions">
            <button type="button" className="sidebar-control" onClick={() => setIsCollapsed(true)} title="Collapse sidebar" aria-label="Collapse sidebar">
              <ChevronsLeft size={17} />
            </button>
            <button type="button" className="sidebar-control" onClick={() => setIsOpen(false)} title="Close sidebar" aria-label="Close sidebar">
              <PanelLeftClose size={17} />
            </button>
          </div>
        )}
        {isCollapsed && isOpen && (
          <div className="sidebar-header-actions">
            <button type="button" className="sidebar-control" onClick={() => setIsCollapsed(false)} title="Expand sidebar" aria-label="Expand sidebar">
              <ChevronsRight size={17} />
            </button>
            <button type="button" className="sidebar-control" onClick={() => setIsOpen(false)} title="Close sidebar" aria-label="Close sidebar">
              <PanelLeftClose size={17} />
            </button>
          </div>
        )}
      </div>

      <nav className="sidebar-nav">
        {sections.map(section => (
          <React.Fragment key={section}>
            {!isCollapsed && (
              <button type="button" className="nav-section-label" onClick={() => toggleSection(section)}>
                <span><Folder size={14} />{section}</span>
                <ChevronDown size={14} className={openSections.has(section) ? '' : 'section-closed'} />
              </button>
            )}
            {isCollapsed && (
              <button
                type="button"
                className="nav-section-mini"
                onClick={() => setIsCollapsed(false)}
                title={`Expand ${section}`}
                aria-label={`Expand ${section}`}
              >
                <Folder size={15} />
              </button>
            )}
            {(isCollapsed || openSections.has(section)) && navItems
              .filter(item => item.section === section)
              .map(item => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    className={`nav-item ${isCollapsed ? 'nav-item-mini' : ''} ${isActive ? 'active' : ''}`}
                    onClick={() => setCurrentTab(item.id)}
                    title={isCollapsed ? item.label : undefined}
                    aria-label={item.label}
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
      {isOpen && !isCollapsed && <div className="sidebar-resize-handle" onMouseDown={startResize} />}
    </aside>
  );
};
