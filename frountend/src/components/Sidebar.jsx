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
  Building2,
} from 'lucide-react';

const sectionMeta = {
  'Overview': { color: '#2563eb', bg: '#eff6ff' },
  'Masters': { color: '#4f46e5', bg: '#eef2ff' },
  'Yarn Management': { color: '#0284c7', bg: '#e0f2fe' },
  'Production': { color: '#d97706', bg: '#fffbeb' },
  'Bills': { color: '#059669', bg: '#ecfdf5' },
  'Reports': { color: '#7c3aed', bg: '#f5f3ff' },
};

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
  const [openSections, setOpenSections] = useState(() => new Set([
    'Overview',
    'Masters',
    'Yarn Management',
    'Production',
    'Bills',
    'Reports'
  ]));
  const resizeStart = useRef(null);

  const navItems = [
    // Overview
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'Overview' },

    // Masters
    { id: 'parties', label: 'Parties', icon: Users, section: 'Masters' },
    { id: 'yarn-counts', label: 'Yarn Counts', icon: Layers, section: 'Masters' },
    { id: 'tickits', label: 'Tickits', icon: Ticket, section: 'Masters' },
    { id: 'sizing-units', label: 'Sizing Units', icon: Building2, section: 'Masters' },
    { id: 'fabric-orders', label: 'Fabric Orders', icon: ShoppingBag, section: 'Masters' },
    { id: 'open-fabric-orders', label: 'Open Fabric Orders', icon: ShoppingBag, section: 'Masters' },

    // Yarn Management
    { id: 'yarn-inward', label: 'Yarn Inward', icon: ArrowDownLeft, section: 'Yarn Management' },
    { id: 'yarn-booking', label: 'Yarn Booking', icon: ClipboardList, section: 'Yarn Management' },
    { id: 'sizing-yarn-inward', label: 'Yarn Return (Sizing)', icon: RotateCcw, section: 'Yarn Management' },
    { id: 'rewinding-issue', label: 'Issue to Rewinding', icon: RefreshCcw, section: 'Yarn Management' },
    { id: 'rewinding-yarn', label: 'Yarn from Rewinding', icon: RotateCcw, section: 'Yarn Management' },
    { id: 'yarn-out-dyeing', label: 'Yarn Out Dyeing', icon: Droplets, section: 'Yarn Management' },
    { id: 'yarn-receive-dyeing', label: 'Yarn from Dyeing', icon: PackageCheck, section: 'Yarn Management' },

    // Production
    { id: 'sizing-sets', label: 'Sizing Sets', icon: Layers3, section: 'Production' },
    { id: 'beam-inward', label: 'Beam Inward', icon: ArrowDownLeft, section: 'Production' },
    { id: 'weft-dispatch', label: 'Yarn Issue to Weaving', icon: Send, section: 'Production' },
    { id: 'yarn-from-weaving', label: 'Yarn from Weaving', icon: PackageCheck, section: 'Production' },
    { id: 'fabric-inward-from-weaver', label: 'Fabric from Weaver', icon: PackageCheck, section: 'Production' },
    { id: 'fabric-processing-issue', label: 'Fabric to Process', icon: Factory, section: 'Production' },
    { id: 'fabric-inward-from-process', label: 'Fabric from Process', icon: ClipboardList, section: 'Production' },
    { id: 'fabric-dispatch', label: 'Fabric Dispatch', icon: Truck, section: 'Production' },

    // Bills
    { id: 'bills', label: 'Inward Bills', icon: ReceiptText, section: 'Bills' },

    // Reports
    { id: 'yarn-inward-report', label: 'Yarn Inward Report', icon: FileText, section: 'Reports' },
    { id: 'sizing-set-report', label: 'Sizing Set Report', icon: FileText, section: 'Reports' },
    { id: 'pending-sizing-sets-report', label: 'Pending Sizing Sets', icon: FileText, section: 'Reports' },
    { id: 'reconciliation-report', label: 'Reconciliation Report', icon: ClipboardCheck, section: 'Reports' },
  ];

  const sections = ['Overview', 'Masters', 'Yarn Management', 'Production', 'Bills', 'Reports'];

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
      if (nextWidth < 160) {
        setIsCollapsed(true);
        setSidebarWidth(200);
      } else {
        setIsCollapsed(false);
        setSidebarWidth(Math.min(360, Math.max(200, nextWidth)));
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
      style={{ width: isOpen ? (isCollapsed ? 70 : sidebarWidth) : 0 }}
    >
      <div className="sidebar-header">
        <img
          src={sawaLogo}
          alt="SAWA Logo"
          className="sidebar-logo"
        />
        <div className="sidebar-title">
          <h2>SAWA</h2>
          <span>TEXTILE MANAGEMENT</span>
        </div>
        {!isCollapsed && isOpen && (
          <div className="sidebar-header-actions">
            <button
              type="button"
              className="sidebar-control"
              onClick={() => setIsCollapsed(true)}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <ChevronsLeft size={16} />
            </button>
            <button
              type="button"
              className="sidebar-control"
              onClick={() => setIsOpen(false)}
              title="Close sidebar"
              aria-label="Close sidebar"
            >
              <PanelLeftClose size={16} />
            </button>
          </div>
        )}
        {isCollapsed && isOpen && (
          <div className="sidebar-header-actions">
            <button
              type="button"
              className="sidebar-control"
              onClick={() => setIsCollapsed(false)}
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <ChevronsRight size={16} />
            </button>
            <button
              type="button"
              className="sidebar-control"
              onClick={() => setIsOpen(false)}
              title="Close sidebar"
              aria-label="Close sidebar"
            >
              <PanelLeftClose size={16} />
            </button>
          </div>
        )}
      </div>

      <nav className="sidebar-nav">
        {sections.map(section => {
          const sectionItems = navItems.filter(item => item.section === section);
          const meta = sectionMeta[section] || { color: '#64748b', bg: '#f1f5f9' };

          return (
            <React.Fragment key={section}>
              {!isCollapsed && (
                <button
                  type="button"
                  className="nav-section-label"
                  onClick={() => toggleSection(section)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: meta.color,
                      display: 'inline-block'
                    }}></span>
                    {section}
                  </span>
                  <ChevronDown
                    size={14}
                    className={openSections.has(section) ? '' : 'section-closed'}
                  />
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
                  <span style={{ fontSize: '10px', fontWeight: 700, color: meta.color }}>
                    {section.slice(0, 2).toUpperCase()}
                  </span>
                </button>
              )}
              {(isCollapsed || openSections.has(section)) && sectionItems.map(item => {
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
                    <Icon size={16} style={{ color: isActive ? meta.color : undefined }} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </React.Fragment>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-connection">
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Backend API</span>
          <span className="sidebar-connection-status">
            <span className="status-dot"></span>
            Connected
          </span>
        </div>
        <button className="sidebar-logout" onClick={onLogout}>
          <LogOut size={15} />
          <span>Log out</span>
        </button>
      </div>
      {isOpen && !isCollapsed && (
        <div className="sidebar-resize-handle" onMouseDown={startResize} />
      )}
    </aside>
  );
};
