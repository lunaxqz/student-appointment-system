import { f12, tm } from './utils.js';

export const DURATIONS = [
  { value: 30, label: '30 minutes' },
  { value: 60, label: '1 hour (60 mins)' },
];

export const ONLINE_PLATFORMS = [
  'Google Meet',
  'Zoom',
  'Microsoft Teams',
  'Discord',
  'Messenger',
  'Other',
];

export function addMinutes(hhmm, mins) {
  if (!hhmm) return '';
  const total = tm(hhmm) + mins;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function timeRange(startTime, durationMinutes = 30) {
  if (!startTime) return '';
  const end = addMinutes(startTime, Number(durationMinutes) || 30);
  return `${f12(startTime)} – ${f12(end)}`;
}

export function durationLabel(durationMinutes = 30) {
  return Number(durationMinutes) === 60 ? '1 hour (60 mins)' : '30 mins';
}

export function formatVenue(appt) {
  const mode = appt?.meeting_mode || 'in_person';
  const platform = (appt?.meeting_platform || '').trim();
  const location = (appt?.meeting_location || '').trim();
  if (mode === 'online') {
    const base = platform ? `Online · ${platform}` : 'Online';
    return location ? `${base} (${location})` : base;
  }
  return location ? `In-Person · ${location}` : 'In-Person · Faculty Office';
}

export function venueBadgeText(appt) {
  const mode = appt?.meeting_mode || 'in_person';
  const platform = (appt?.meeting_platform || '').trim();
  if (mode === 'online') return platform ? `Online · ${platform}` : 'Online';
  return 'In-Person';
}
