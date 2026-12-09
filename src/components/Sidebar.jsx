import Icon from './Icons.jsx';
import SaliMascot from './SaliMascot.jsx';

export default function Sidebar({
  items,
  page,
  onNavigate,
  portalLabel,
  onLogout,
}) {
  return (
    <nav className="sidebar" aria-label="Main navigation">
      <div className="sidebar-brand-row">
        <SaliMascot size={34} />
        <span>WMSU <b>Book</b></span>
      </div>

      {portalLabel && <div className="sidebar-section-label">{portalLabel}</div>}

      {items.map(([key, label, icon]) => (
        <button
          key={key}
          type="button"
          className={'nav-button' + (page === key ? ' active' : '')}
          onClick={() => onNavigate(key)}
        >
          <Icon name={icon} size={22} />
          <span>{label}</span>
        </button>
      ))}

      <div className="sidebar-footer">
        <button type="button" className="nav-button nav-logout" onClick={onLogout}>
          <Icon name="logout" size={22} />
          <span>Log out</span>
        </button>
      </div>
    </nav>
  );
}
