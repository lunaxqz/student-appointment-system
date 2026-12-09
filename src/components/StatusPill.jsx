const LABELS = {
  pending: 'Waiting for review',
  approved: 'Confirmed',
  completed: 'Done',
  rejected: 'Declined',
  cancelled: 'Cancelled',
};

export default function StatusPill({ status }) {
  const text = LABELS[status] || (status[0].toUpperCase() + status.slice(1));
  return <span className={'pill status-pill p-' + status + ' status-' + status}>{text}</span>;
}
