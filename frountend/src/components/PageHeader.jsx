import React from 'react';

export const PageHeader = ({ title, description, badge, actions, children }) => {
  return (
    <div className="page-header" style={{
      display: 'flex',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: '16px',
      marginBottom: '18px',
      flexWrap: 'wrap'
    }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h2 style={{
            fontSize: '1.25rem',
            fontWeight: 700,
            color: 'var(--text-main)',
            letterSpacing: '-0.02em',
            margin: 0
          }}>
            {title}
          </h2>
          {badge && (
            <span className="badge badge-subtle" style={{ fontSize: '0.72rem' }}>
              {badge}
            </span>
          )}
        </div>
        {description && (
          <p style={{
            color: 'var(--text-muted)',
            fontSize: '0.82rem',
            marginTop: '3px',
            marginBottom: 0
          }}>
            {description}
          </p>
        )}
      </div>

      {(actions || children) && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap'
        }}>
          {actions}
          {children}
        </div>
      )}
    </div>
  );
};

