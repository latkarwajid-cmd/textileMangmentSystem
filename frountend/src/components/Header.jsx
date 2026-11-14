import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Settings, RefreshCw, PanelLeft } from 'lucide-react';
import { Modal } from './Modal';

export const Header = ({ onToggleSidebar, isSidebarOpen }) => {
  const { currentTab, apiUrl, updateApiUrl, refreshMasters, loadingMasters } = useApp();
  const [showSettings, setShowSettings] = useState(false);
  const [tempUrl, setTempUrl] = useState(apiUrl);

  const getTabTitle = (tab) => {
    switch (tab) {
      case 'dashboard': return 'Dashboard Overview';
      case 'parties': return 'Parties Master';
      case 'fabric-orders': return 'Fabric Orders Master';
      case 'tickits': return 'Tickits Master';
      case 'yarn-counts': return 'Yarn Counts Master';
      case 'yarn-inward': return 'Yarn Inward Inventory';
      case 'sizing-sets': return 'Sizing Sets';
      case 'beam-inward': return 'Beam Inward';
      case 'sizing-yarn-inward': return 'Yarn Return from Sizing';
      case 'yarn-out-dyeing': return 'Yarn Out Dyeing';
      case 'yarn-receive-dyeing': return 'Yarn Receive from Dyeing';
      case 'bills': return 'Inward Bills';
      case 'yarn-inward-report': return 'Yarn Inward Report';
      case 'sizing-set-report': return 'Sizing Set Report';
      case 'pending-sizing-sets-report': return 'Pending Sets at Sizing';
      default: return 'Textile Management System';
    }
  };

  const handleSaveSettings = (e) => {
    e.preventDefault();
    updateApiUrl(tempUrl);
    setShowSettings(false);
  };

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
            <PanelLeft size={18} />
          </button>
          <h1>{getTabTitle(currentTab)}</h1>
        </div>

        <div className="header-actions">
          <button 
            className="btn-icon" 
            onClick={refreshMasters} 
            title="Refresh Masters Data"
            disabled={loadingMasters}
          >
            <RefreshCw size={16} className={loadingMasters ? 'animate-spin' : ''} />
          </button>

          <button 
            className="btn-icon" 
            onClick={() => { setTempUrl(apiUrl); setShowSettings(true); }}
            title="Backend Settings"
          >
            <Settings size={16} />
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
            <label>Spring Boot API Base URL</label>
            <input
              type="text"
              className="form-control"
              value={tempUrl}
              onChange={(e) => setTempUrl(e.target.value)}
              placeholder="http://localhost:8080"
              required
            />
            <small style={{ color: 'var(--text-muted)', marginTop: '4px', fontSize: '0.75rem' }}>
              Ensure your backend Spring Boot service is accessible at this address.
            </small>
          </div>

          <div className="modal-footer" style={{ padding: '0', border: 'none', background: 'transparent' }}>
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
