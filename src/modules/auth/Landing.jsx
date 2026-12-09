import { useEffect, useRef, useState } from 'react';
import SaliMascot from '../../components/SaliMascot.jsx';
import Icon from '../../components/Icons.jsx';
import './Landing.css';

const COLLEGES_WALL = [
  ['Computing Studies', '#9f87ff'],
  ['Engineering', '#f59a3d'],
  ['Nursing', '#2ec4b6'],
  ['Teacher Education', '#5ea8f5'],
  ['Science & Mathematics', '#43d2c2'],
  ['Liberal Arts', '#ff7b89'],
  ['Architecture', '#a7b2ff'],
];

const ADVISERS = [
  {
    code: 'CCS',
    color: '#7a5af8',
    name: 'Dr. Maria Reyes',
    short: 'Dr. Reyes',
    dept: 'Computing Studies',
    meta: 'CCS Room 204 · 30-minute meetings · In-person or Online',
    room: 'CCS Room 204',
    taken: { 'Mon 9:00 AM': 1, 'Wed 3:00 PM': 1, 'Thu 10:00 AM': 1, 'Fri 8:30 AM': 1 },
  },
  {
    code: 'COE',
    color: '#d9740b',
    name: 'Engr. Jun Alonzo',
    short: 'Engr. Alonzo',
    dept: 'Engineering',
    meta: 'COE Faculty Hall 102 · 30-minute or 1-hour meetings',
    room: 'COE Faculty Hall 102',
    taken: { 'Mon 9:30 AM': 1, 'Tue 2:00 PM': 1, 'Thu 9:00 AM': 1 },
  },
  {
    code: 'CN',
    color: '#0e8f86',
    name: 'Prof. Liza Cruz',
    short: 'Prof. Cruz',
    dept: 'Nursing',
    meta: 'CN Clinical Wing · Online via Google Meet or In-person',
    room: 'CN Clinical Wing',
    taken: { 'Tue 10:00 AM': 1, 'Wed 9:30 AM': 1, 'Fri 2:30 PM': 1 },
  },
  {
    code: 'REG',
    color: '#6d5d60',
    name: 'Office of the Registrar',
    short: 'Registrar',
    dept: 'Campus office',
    meta: 'Admin Building Window 3 · Document & record requests',
    room: 'Admin Building Window 3',
    taken: { 'Mon 1:00 PM': 1, 'Wed 10:30 AM': 1, 'Fri 1:30 PM': 1 },
  },
];

const DEMO_DAYS = [
  ['Mon', ['9:00 AM', '9:30 AM', '1:00 PM']],
  ['Tue', ['9:00 AM', '10:00 AM', '2:00 PM']],
  ['Wed', ['9:30 AM', '10:30 AM', '3:00 PM']],
  ['Thu', ['9:00 AM', '9:30 AM', '10:00 AM']],
  ['Fri', ['8:30 AM', '1:30 PM', '2:30 PM']],
];

const WHO_OPTIONS = [
  { value: 'any', label: 'Any adviser', advIndex: 0 },
  { value: '0', label: 'Dr. Maria Reyes', advIndex: 0 },
  { value: '1', label: 'Engr. Jun Alonzo', advIndex: 1 },
  { value: '2', label: 'Prof. Liza Cruz', advIndex: 2 },
  { value: '3', label: 'Registrar’s Office', advIndex: 3 },
];

const COLLEGE_OPTIONS = [
  { value: 'all', label: 'All 17 colleges & offices', advIndex: null },
  { value: '0', label: 'Computing Studies (CCS)', advIndex: 0 },
  { value: '1', label: 'Engineering (COE)', advIndex: 1 },
  { value: '2', label: 'Nursing (CN)', advIndex: 2 },
  { value: '3', label: 'Campus Offices', advIndex: 3 },
];

const FORMAT_OPTIONS = [
  { value: 'both', label: 'In-person or online' },
  { value: 'in_person', label: 'In-person' },
  { value: 'online', label: 'Online · Google Meet' },
];

function SearchDropdown({ id, label, value, options, openId, setOpenId, onSelect }) {
  const isOpen = openId === id;
  const active = options.find((o) => o.value === value) || options[0];

  return (
    <div className={'lp-field' + (isOpen ? ' is-open' : '')}>
      <button
        type="button"
        className="lp-field-trigger"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setOpenId(isOpen ? null : id)}
      >
        <span className="lp-field-label">{label}</span>
        <span className="lp-field-val-row">
          <span className="lp-field-val">{active.label}</span>
          <span className={'lp-field-chev' + (isOpen ? ' is-open' : '')}>
            <Icon name="chevronDown" size={16} />
          </span>
        </span>
      </button>

      {isOpen && (
        <div className="lp-dropdown-menu" role="listbox" aria-label={label}>
          {options.map((opt) => {
            const selected = opt.value === active.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={'lp-dropdown-opt' + (selected ? ' is-sel' : '')}
                onClick={() => {
                  onSelect(opt);
                  setOpenId(null);
                }}
              >
                <span>{opt.label}</span>
                {selected && <Icon name="check" size={15} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Landing({ onAuth, darkMode = false, onToggleDark }) {
  const [whoVal, setWhoVal] = useState('any');
  const [collegeVal, setCollegeVal] = useState('all');
  const [formatVal, setFormatVal] = useState('both');
  const [openDropdown, setOpenDropdown] = useState(null);

  const [activeAdv, setActiveAdv] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState('Thu 9:30 AM');
  // 'idle' | 'sent' | 'reviewing' | 'confirmed' | 'declined'
  const [demoPhase, setDemoPhase] = useState('idle');

  const searchRef = useRef(null);
  const previewRef = useRef(null);
  const timersRef = useRef([]);

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (!openDropdown) return undefined;
    const onDocDown = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setOpenDropdown(null);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenDropdown(null);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openDropdown]);

  const adviser = ADVISERS[activeAdv];
  const isBusy = demoPhase === 'sent' || demoPhase === 'reviewing';
  const isDone = demoPhase === 'confirmed' || demoPhase === 'declined';

  const switchAdviser = (idx) => {
    clearTimers();
    setActiveAdv(idx);
    setDemoPhase('idle');
    if (ADVISERS[idx].taken[selectedSlot]) {
      setSelectedSlot('Thu 9:30 AM');
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setOpenDropdown(null);
    const chosenCollege = COLLEGE_OPTIONS.find((c) => c.value === collegeVal);
    const chosenWho = WHO_OPTIONS.find((w) => w.value === whoVal);
    const targetIdx = chosenCollege?.advIndex != null ? chosenCollege.advIndex : (chosenWho?.advIndex ?? 0);
    switchAdviser(targetIdx);
    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSlotPick = (slotKey) => {
    if (isBusy) return;
    if (isDone) {
      clearTimers();
      setDemoPhase('idle');
    }
    setSelectedSlot(slotKey);
  };

  const handleRequestDemo = () => {
    if (isBusy) return;
    if (isDone) {
      clearTimers();
      setDemoPhase('idle');
      return;
    }
    clearTimers();
    setDemoPhase('sent');
    timersRef.current.push(setTimeout(() => setDemoPhase('reviewing'), 850));
    timersRef.current.push(setTimeout(() => {
      setDemoPhase(selectedSlot === 'Tue 9:00 AM' ? 'declined' : 'confirmed');
    }, 1950));
  };

  const chipInfo = {
    idle: { text: 'Pick a time', cls: 'p-completed' },
    sent: { text: 'Waiting for review', cls: 'p-pending' },
    reviewing: { text: 'Waiting for review', cls: 'p-pending' },
    confirmed: { text: `Confirmed · ${selectedSlot}`, cls: 'p-approved' },
    declined: { text: 'Declined', cls: 'p-rejected' },
  }[demoPhase];

  const demoMessage = {
    idle: 'Try it: tap Request to watch the status path live, or pick Tue 9:00 AM to see a faculty decline note.',
    sent: `Sent to ${adviser.short} for ${selectedSlot}…`,
    reviewing: `${adviser.short} is reviewing your request…`,
    confirmed: `Confirmed! See you at ${formatVal === 'online' ? 'Google Meet' : adviser.room}.`,
    declined: `${adviser.short}: “I have a class at 9:00. Try 9:30 instead.”`,
  }[demoPhase];

  const n1State = demoPhase === 'idle' ? '' : 'done';
  const n2State = demoPhase === 'reviewing' ? 'now' : (demoPhase === 'confirmed' ? 'done' : (demoPhase === 'declined' ? 'no' : ''));
  const n3State = demoPhase === 'confirmed' ? 'done' : (demoPhase === 'declined' ? 'no' : '');

  return (
    <div className="lp-root">
      <header className="lp-hdr">
        <div className="lp-w lp-hdr-in">
          <a href="#top" className="lp-brand">
            <SaliMascot size={34} />
            <span>WMSU <b>Book</b></span>
          </a>

          <nav className="lp-nav" aria-label="Landing sections">
            <a href="#how">How it works</a>
            <a href="#colleges">Colleges</a>
            <a href="#faq">FAQ</a>
          </nav>

          <div className="lp-hdr-acts">
            {onToggleDark && (
              <button type="button" className="tap button-small" onClick={onToggleDark}>
                {darkMode ? 'Light mode' : 'Dark mode'}
              </button>
            )}
            <button type="button" className="tap button-small" onClick={() => onAuth('in')}>Log in</button>
            <button type="button" className="tap btn button-small" onClick={() => onAuth('up')}>Get started</button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* HERO — Dedicated Full Initial Viewport */}
        <section className="lp-hero">
          <div className="lp-w lp-hero-fold">
            <div className="lp-hero-center">
              <span className="lp-eyebrow">Western Mindanao State University</span>
              <h1>
                Meet your adviser. <span>Skip the chasing.</span>
              </h1>
              <p className="lp-hero-sub">
                Book time with any professor or office at Western Mindanao State University, and see the answer the moment they give it.
              </p>

              <form className="lp-search-bar" ref={searchRef} onSubmit={handleSearchSubmit}>
                <SearchDropdown
                  id="who"
                  label="Who"
                  value={whoVal}
                  options={WHO_OPTIONS}
                  openId={openDropdown}
                  setOpenId={setOpenDropdown}
                  onSelect={(opt) => setWhoVal(opt.value)}
                />
                <SearchDropdown
                  id="college"
                  label="College"
                  value={collegeVal}
                  options={COLLEGE_OPTIONS}
                  openId={openDropdown}
                  setOpenId={setOpenDropdown}
                  onSelect={(opt) => setCollegeVal(opt.value)}
                />
                <SearchDropdown
                  id="format"
                  label="Format"
                  value={formatVal}
                  options={FORMAT_OPTIONS}
                  openId={openDropdown}
                  setOpenId={setOpenDropdown}
                  onSelect={(opt) => setFormatVal(opt.value)}
                />
                <button type="submit" className="tap btn lp-search-go">
                  Find a time
                </button>
              </form>

              <button type="button" className="lp-ghost-link" onClick={() => onAuth('in')}>
                Already have an account? Log in →
              </button>
            </div>

            <a href="#preview" className="lp-scroll-cue" aria-label="Scroll down to try the interactive preview">
              <span>Scroll to try it live</span>
              <span className="lp-scroll-circle" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 5v14M5 12l7 7 7-7" />
                </svg>
              </span>
            </a>
          </div>

          {/* INTERACTIVE BOOKING PREVIEW — Cleanly Below the Fold */}
          <div className="lp-stage" id="preview" ref={previewRef}>
            <div className="lp-w">
              <div className="lp-stage-head">
                <h2>See how booking works</h2>
                <p className="mut">Pick an adviser, tap an open time, and watch the status path update live.</p>
              </div>

              <div className="lp-win">
                <aside className="lp-win-side" aria-label="Sample advisers">
                  <div className="lp-win-side-lbl">Advisers</div>
                  {ADVISERS.map((a, idx) => (
                    <button
                      key={a.code}
                      type="button"
                      className={'lp-adv-btn' + (activeAdv === idx ? ' on' : '')}
                      onClick={() => switchAdviser(idx)}
                    >
                      <span className="college-tile" style={{ background: a.color }}>{a.code}</span>
                      <span>
                        <b>{a.name}</b>
                        <small>{a.dept}</small>
                      </span>
                    </button>
                  ))}
                </aside>

                <div className="lp-win-main">
                  <div className="lp-mh">
                    <div>
                      <h3>{adviser.name}</h3>
                      <div className="mut">{adviser.meta}</div>
                    </div>
                    <span className={'pill ' + chipInfo.cls} role="status">{chipInfo.text}</span>
                  </div>

                  <div className="lp-slot-cols">
                    {DEMO_DAYS.map(([day, times]) => (
                      <div key={day}>
                        <div className="lp-col-day">{day}</div>
                        {times.map((t) => {
                          const key = `${day} ${t}`;
                          const taken = Boolean(adviser.taken[key]);
                          const active = selectedSlot === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              className={'lp-slot-btn' + (active ? ' sel' : '')}
                              disabled={taken}
                              aria-pressed={active}
                              onClick={() => handleSlotPick(key)}
                            >
                              {t}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  <div className="lp-win-track">
                    <div className="path" style={{ flex: 1, marginTop: 0, minWidth: 250 }}>
                      <div className={'node' + (n1State ? ' ' + n1State : '')}>
                        <i>{n1State ? '✓' : '1'}</i>
                        <span>Sent</span>
                      </div>
                      <div className={'bar' + (n2State ? ' f' : '')} />
                      <div className={'node' + (n2State ? ' ' + n2State : '')}>
                        <i>{n2State === 'done' ? '✓' : (n2State === 'now' ? '…' : (n2State === 'no' ? '✕' : '2'))}</i>
                        <span>Reviewed</span>
                      </div>
                      <div className={'bar' + (n3State === 'done' ? ' f' : (n3State === 'no' ? ' lp-bar-bad' : ''))} />
                      <div className={'node' + (n3State ? ' ' + n3State : '')}>
                        <i>{n3State === 'done' ? '✓' : (n3State === 'no' ? '✕' : '3')}</i>
                        <span>{demoPhase === 'declined' ? 'Declined' : 'Confirmed'}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="tap btn"
                      disabled={isBusy}
                      onClick={handleRequestDemo}
                    >
                      {isDone ? 'Try another time' : `Request ${selectedSlot}`}
                    </button>
                  </div>

                  <div className={'lp-demo-msg' + (demoPhase === 'confirmed' ? ' ok' : (demoPhase === 'declined' ? ' no' : ''))}>
                    {demoMessage}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* COLLEGES SHOWCASE (Warm Burgundy Band) */}
        <section className="lp-band-dark" id="colleges">
          <div className="lp-w">
            <h2 className="lp-sec-h2">
              17 colleges and offices.<br />One calendar.
            </h2>
            <p className="lp-sec-lead">
              Every college has its own color-coded tile, so the right adviser is easy to spot at a glance.
            </p>
            <p className="lp-colleges-wall">
              {COLLEGES_WALL.map(([name, color], idx) => (
                <span key={name}>
                  {idx > 0 && <> <s>/</s> </>}
                  <span className="lp-col-name" style={{ '--c': color }}>{name}</span>
                </span>
              ))}
              {' '}<s>/ and 10 more.</s>
            </p>
          </div>
        </section>

        {/* HOW IT WORKS (Reference Horizontal Progress Bar + Straight Solid Red Quote) */}
        <section className="lp-band-light" id="how">
          <div className="lp-w">
            <h2 className="lp-sec-h2">
              Always know where<br />your request stands.
            </h2>
            <p className="lp-sec-lead">
              Every request moves through the same three steps. When plans change, faculty tell you why.
            </p>

            <div className="lp-tl">
              <div>
                <h3>Sent</h3>
                <p>Pick an open 30-minute or 1-hour slot, in-person or online.</p>
              </div>
              <div>
                <h3>Reviewed</h3>
                <p>Your adviser sees it and decides.</p>
              </div>
              <div>
                <h3>Confirmed or declined</h3>
                <p>Confirmed shows in blue. Declined shows in red.</p>
              </div>
            </div>

            <div className="lp-note">
              “I have a class at 9:00. Try 9:30 instead.”
              <small>A decline always comes with a note from faculty.</small>
            </div>
          </div>
        </section>

        {/* BOTH SIDES OF THE DESK (Warm Burgundy Band) */}
        <section className="lp-band-dark">
          <div className="lp-w">
            <h2 className="lp-sec-h2">Built for both sides of the desk.</h2>
            <div className="lp-desk-rows">
              <div className="lp-desk-row">
                <h3>Students see who is free before asking.</h3>
                <p>Open times, college tiles, rooms, and online formats are visible up front — no more waiting on an email reply.</p>
              </div>
              <div className="lp-desk-row">
                <h3>Faculty set open hours once.</h3>
                <p>Publish your open slots, inspect student details in a click, and confirm or decline in a tap.</p>
              </div>
              <div className="lp-desk-row">
                <h3>Everything lives in one list.</h3>
                <p>The request, the answer, the booking ticket, and the final time stay together so nothing gets lost in chat.</p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ (Soft Blush Band) */}
        <section className="lp-band-blush" id="faq">
          <div className="lp-w">
            <h2 className="lp-sec-h2">Questions.</h2>
            <div className="lp-faq-list">
              <details open>
                <summary>Who can use WMSU Book?</summary>
                <p>Students, faculty members, and campus offices of Western Mindanao State University with an <b>@wmsu.edu.ph</b> email.</p>
              </details>
              <details>
                <summary>What happens if my request is declined?</summary>
                <p>You see it in red with a note from the faculty member explaining why, then you can choose another open time or adviser.</p>
              </details>
              <details>
                <summary>Can I meet online?</summary>
                <p>Yes. When booking, you can pick In-person or Online (Google Meet, Zoom, MS Teams, or another platform).</p>
              </details>
              <details>
                <summary>How long are meetings?</summary>
                <p>Advisers offer 30-minute slots, or 1-hour meetings whenever two consecutive open slots are free.</p>
              </details>
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="lp-fin" id="join">
          <div className="lp-w">
            <SaliMascot size={76} className="lp-fin-mascot" />
            <h2>Your next meeting is a few taps away.</h2>
            <div className="lp-fin-acts">
              <button type="button" className="tap btn button-large" onClick={() => onAuth('up')}>
                Create an account
              </button>
              <button type="button" className="tap button-large lp-fin-alt" onClick={() => onAuth('in')}>
                I already have an account
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-ftr">
        <div className="lp-w lp-ftr-in">
          <span>WMSU Book · Western Mindanao State University</span>
          <span>@wmsu.edu.ph</span>
        </div>
      </footer>
    </div>
  );
}
