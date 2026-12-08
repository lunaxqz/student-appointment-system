import { useState } from 'react';
import Avatar from './Avatar.jsx';
import Icon from './Icons.jsx';

// `notifications` is optional: { count, onClick } shows a bell with a dot while count > 0.
export default function Topbar({ title, user, roleLabel, onLogout, notifications, onOpenMenu, quickAction }) {
  const [open, setOpen] = useState(false);
  const bellLabel = notifications && (notifications.count ? notifications.count + ' pending requests' : 'No pending requests');

  return (
    <header className="topbar">
      <div className="topbar-left">
        {onOpenMenu && (
          <button type="button" className="mobile-menu-btn" aria-label="Open menu" onClick={onOpenMenu}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        )}
        <div className="breadcrumb">WMSU Portal <span>/</span> <b>{title}</b></div>
      </div>

      <div className="topbar-right">
        {quickAction && (
          <button type="button" className="button button-primary button-small topbar-quick-book" onClick={quickAction.onClick}>
            <Icon name="plus" size={15} /> {quickAction.label}
          </button>
        )}

        {notifications && (
          <button className="icon-button" aria-label={bellLabel} title={bellLabel} onClick={notifications.onClick}>
            <Icon name="bell" size={20} />
            {notifications.count > 0 && <span className="icon-button-dot" />}
          </button>
        )}

        <div className="user-menu">
          <button className="user-menu-button" onClick={() => setOpen(!open)}>
            <Avatar name={user.name} small />
            <span>
              <span className="user-menu-name">{user.name}</span>
              <span className="user-menu-role">{roleLabel}</span>
            </span>
            <Icon name="chevronDown" size={16} />
          </button>
          {open && (
            <>
              <button className="user-menu-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />
              <div className="user-menu-dropdown">
                <div className="dropdown-label">Signed in as {roleLabel}</div>
                <div className="dropdown-email">{user.email}</div>
                <button className="dropdown-item" onClick={() => { setOpen(false); onLogout(); }}>Sign out</button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
