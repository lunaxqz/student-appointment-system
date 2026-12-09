import { useState } from 'react';
import Avatar from './Avatar.jsx';
import Icon from './Icons.jsx';
import SaliMascot from './SaliMascot.jsx';

export default function Topbar({
  title,
  user,
  roleLabel,
  portalLabel,
  notifications,
  darkMode = false,
  onToggleDark,
  onSettings,
}) {
  const [open, setOpen] = useState(false);
  const bellLabel = notifications && (notifications.count ? notifications.count + ' pending requests' : 'No pending requests');

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          <div className="topbar-mobile-brand">
            <SaliMascot size={28} />
            <span>WMSU <b>Book</b></span>
          </div>
          <span className="topbar-role-badge">
            <b>{portalLabel}</b> · {title}
          </span>
        </div>

        <div className="topbar-right">
          {onToggleDark && (
            <button
              type="button"
              className="tap button-small"
              onClick={onToggleDark}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? 'Light mode' : 'Dark mode'}
            </button>
          )}

          {notifications && (
            <button
              type="button"
              className="icon-button"
              aria-label={bellLabel}
              title={bellLabel}
              onClick={notifications.onClick}
            >
              <Icon name="bell" size={19} />
              {notifications.count > 0 && <span className="icon-button-dot" />}
            </button>
          )}

          <div className="user-menu">
            <button type="button" className="user-menu-button" onClick={() => setOpen(!open)}>
              <Avatar name={user.name} small />
              <span>
                <span className="user-menu-name">{user.name}</span>
                <span className="user-menu-role">{roleLabel}</span>
              </span>
              <Icon name="chevronDown" size={15} />
            </button>
            {open && (
              <>
                <button type="button" className="user-menu-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />
                <div className="user-menu-dropdown">
                  <div className="dropdown-label">Signed in as {roleLabel}</div>
                  <div className="dropdown-email">{user.email}</div>
                  {onSettings && (
                    <button
                      type="button"
                      className="dropdown-item dropdown-item-neutral"
                      onClick={() => { setOpen(false); onSettings(); }}
                    >
                      <Icon name="settings" size={16} />
                      <span>Settings</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
