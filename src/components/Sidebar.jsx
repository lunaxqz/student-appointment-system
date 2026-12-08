import { useApp } from '../context.jsx';
import Icon from './Icons.jsx';

export default function Sidebar({
  items,
  footerItems = [],
  brand = 'WMSU Appointment',
  page,
  onNavigate,
  portalLabel,
  onLogout,
  showHelp,
  isOpen = false,
  onClose,
}) {
  const { toast } = useApp();

  const pick = (key) => {
    onNavigate(key);
    if (onClose) onClose();
  };

  return (
    <>
      {isOpen && <button type="button" className="mobile-drawer-backdrop" aria-label="Close navigation menu" onClick={onClose} />}
      <nav className={'sidebar' + (isOpen ? ' is-open' : '')} aria-label="Main navigation">
        <div className="sidebar-brand-row">
          <div className="sidebar-logo"><Icon name="calendarCheck" size={24} /></div>
          <div>
            <div className="sidebar-brand">{brand}</div>
            <div className="sidebar-subtitle">Western Mindanao State Univ.</div>
          </div>
          {onClose && (
            <button type="button" className="sidebar-close-mobile" aria-label="Close menu" onClick={onClose}>✕</button>
          )}
        </div>

        <div className="sidebar-section-label">{portalLabel}</div>
        {items.map(([key, label, icon]) => (
          <button key={key} className={'nav-button' + (page === key ? ' active' : '')} onClick={() => pick(key)}>
            <Icon name={icon} /> {label}
          </button>
        ))}

        <div className="sidebar-footer">
          {footerItems.map(([key, label, icon]) => (
            <button key={key} className={'nav-button' + (page === key ? ' active' : '')} onClick={() => pick(key)}>
              <Icon name={icon} /> {label}
            </button>
          ))}
          <button className="nav-button" onClick={() => { if (onClose) onClose(); onLogout(); }}>
            <Icon name="logout" /> Log out
          </button>
          {showHelp && (
            <div className="help-card">
              <Icon name="sparkle" size={20} />
              <b>Need help booking?</b>
              <p>Pick a college, check open hours, and choose In-Person or Online.</p>
              <button className="help-link" onClick={() => toast('Tip: Use Browse Professors to see open times before booking!')}>
                Quick guide <Icon name="arrow" size={16} />
              </button>
            </div>
          )}
        </div>
      </nav>
    </>
  );
}
