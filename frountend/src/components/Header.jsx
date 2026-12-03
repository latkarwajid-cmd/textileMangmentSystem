import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Settings, RefreshCw, PanelLeft, CheckCircle2 } from 'lucide-react';
import { Modal } from './Modal';

export const Header = ({ onToggleSidebar, isSidebarOpen }) => {
  const { currentTab, apiUrl, updateApiUrl, refreshMasters, loadingMasters } = useApp();
  const [showSettings, setShowSettings] = useState(false);
  const [tempUrl, setTempUrl] = useState(apiUrl);

  const getTabInfo = (tab) => {
    switch (tab) {
      case 'dashboard':
        return { group: 'Overview', title: 'Dashboard Overview' };
      case 'parties':
        return { group: 'Masters', title: 'Parties Master' };
      case 'yarn-counts':
        return { group: 'Masters', title: 'Yarn Counts Master' };
      case 'tickits':
        return { group: 'Masters', title: 'Tickits Master' };
      case 'sizing-units':
        return { group: 'Masters', title: 'Sizing Units Master' };
      case 'fabric-orders':
        return { group: 'Masters', title: 'Fabric Orders' };
      case 'open-fabric-orders':
        return { group: 'Masters', title: 'Open Fabric Orders' };
      case 'yarn-inward':
        return { group: 'Yarn Management', title: 'Yarn Inward' };
      case 'yarn-booking':
        return { group: 'Yarn Management', title: 'Yarn Booking' };
      case 'sizing-yarn-inward':
        return { group: 'Yarn Management', title: 'Yarn Return from Sizing' };
      case 'rewinding-issue':
        return { group: 'Yarn Management', title: 'Yarn Issue to Rewinding' };
      case 'rewinding-yarn':
        return { group: 'Yarn Management', title: 'Yarn from Rewinding' };
      case 'yarn-out-dyeing':
        return { group: 'Yarn Management', title: 'Yarn Out Dyeing' };
      case 'yarn-receive-dyeing':
        return { group: 'Yarn Management', title: 'Yarn Receive from Dyeing' };
      case 'sizing-sets':
        return { group: 'Production', title: 'Sizing Sets' };
      case 'beam-inward':
        return { group: 'Production', title: 'Beam Inward' };
      case 'weft-dispatch':
        return { group: 'Production', title: 'Yarn Issue to Weaving (Weft)' };
      case 'yarn-from-weaving':
        return { group: 'Production', title: 'Yarn Return from Weaving' };
      case 'fabric-inward-from-weaver':
        return { group: 'Production', title: 'Fabric Inward from Weaver' };
      case 'fabric-processing-issue':
        return { group: 'Production', title: 'Fabric Inward to Process' };
      case 'fabric-inward-from-process':
        return { group: 'Production', title: 'Fabric Inward from Process' };
      case 'fabric-dispatch':
        return { group: 'Production', title: 'Fabric Dispatch to Customer' };
      case 'bills':
        return { group: 'Bills', title: 'Inward Bills' };
      case 'yarn-inward-report':
        return { group: 'Reports', title: 'Yarn Inward Report' };
      case 'sizing-set-report':
        return { group: 'Reports', title: 'Sizing Set Report' };
      case 'pending-sizing-sets-report':
        return { group: 'Reports', title: 'Pending Sets at Sizing Report' };
      case 'reconciliation-report':
        return { group: 'Reports', title: 'Reconciliation Report' };
      default:
        return { group: 'ERP', title: 'Textile Management System' };
    }
  };

  const handleSaveSettings = (e) => {
    e.preventDefault();
    updateApiUrl(tempUrl);
    setShowSettings(false);
  };

  const tabInfo = getTabInfo(currentTab);

  return (
    <>
      <header className="top-header">
        <div className="header-title">
          <button
            type="button"
            className="btn-icon header-sidebar-toggle"
            onClick={onToggleSidebar}
            title={isSidebarOpen ? 'Hide sidebar (Ctrl+B)' : 'Open sidebar (Ctrl+B)'}
            aria-label={isSidebarOpen ? 'Hide sidebar' : 'Open sidebar'}
          >
            <PanelLeft size={16} />
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 500 }}>
              {tabInfo.group}
            </span>
            <span style={{ color: 'var(--border-color)', fontSize: '0.8rem' }}>/</span>
            <h1>{tabInfo.title}</h1>
          </div>
        </div>

        <div className="header-actions">
          <span className="header-status-badge">
            <span className="status-dot"></span>
            Online
          </span>

          <button 
            className="btn-icon" 
            onClick={refreshMasters} 
            title="Refresh Master Data"
            disabled={loadingMasters}
            aria-label="Refresh Master Data"
          >
            <RefreshCw size={15} className={loadingMasters ? 'animate-spin' : ''} />
          </button>

          <button 
            className="btn-icon" 
            onClick={() => { setTempUrl(apiUrl); setShowSettings(true); }}
            title="Backend Settings"
            aria-label="Backend Settings"
          >
            <Settings size={15} />
          </button>
        </div>
      </header>

      <Modal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        title="Backend API Configuration"
      >
        <form onSubmit={handleSaveSettings}>
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label htmlFor="api-base-url">Spring Boot API Base URL</label>
            <input
              id="api-base-url"
              type="text"
              className="form-control"
              value={tempUrl}
              onChange={(e) => setTempUrl(e.target.value)}
              placeholder={apiUrl}
              required
            />
            <small style={{ color: 'var(--text-muted)', marginTop: '4px', fontSize: '0.74rem' }}>
              {import.meta.env.DEV
                ? 'Development default: http://localhost:8080.'
                : 'Production defaults to this site’s address. Set VITE_API_BASE_URL at build time if the API is hosted elsewhere.'}
            </small>
          </div>

          <div className="modal-footer" style={{ padding: '12px 0 0', border: 'none', background: 'transparent' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowSettings(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save & Connect
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
};
