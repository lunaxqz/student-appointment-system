import { collegeCode } from '../lib/wmsuCatalog.js';
import { initials } from './Avatar.jsx';

// Distinct vibrant college-colored tiles matching WMSU Book redesign.
const COLLEGE_COLORS = {
  CCS: '#7a5af8',
  COE: '#d9740b',
  CTE: '#2f7fd8',
  CED: '#2f7fd8',
  CN: '#0e8f86',
  CSM: '#0d9488',
  CLA: '#c25e1a',
  CA: '#6366f1',
  CAg: '#4d7c0f',
  CFES: '#15803d',
  CCJE: '#9f1239',
  CHE: '#db2777',
  CPADS: '#4338ca',
  CSWCD: '#c2410c',
  CAIS: '#0f766e',
  CSSPE: '#e11d48',
  CL: '#57534e',
  CM: '#be123c',
};

const FALLBACK_COLORS = ['#7a5af8', '#d9740b', '#2f7fd8', '#0e8f86', '#b83260', '#4f46e5'];

export function collegeTileInfo(college, fallbackName = '') {
  const code = collegeCode(college);
  if (code) {
    return {
      label: code,
      color: COLLEGE_COLORS[code] || FALLBACK_COLORS[code.charCodeAt(0) % FALLBACK_COLORS.length],
    };
  }
  const source = college || fallbackName || 'WMSU';
  const short = college
    ? college.replace(/^Office of (the )?/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
    : initials(fallbackName || 'WM');
  const hash = [...source].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return {
    label: (short || 'WM').slice(0, 4),
    color: FALLBACK_COLORS[hash % FALLBACK_COLORS.length],
  };
}

export default function CollegeBadge({ college, name = '', small = false }) {
  const { label, color } = collegeTileInfo(college, name);
  return (
    <span
      className={'college-tile' + (small ? ' small' : '')}
      style={{ background: color }}
      title={college || name}
    >
      {label}
    </span>
  );
}
