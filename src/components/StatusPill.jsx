const LABELS = {
  pending: 'Waiting for approval',
  approved: 'Confirmed',
  completed: 'Completed',
  rejected: 'Declined',
  cancelled: 'Cancelled',
};

export default function StatusPill({ status }) {
  const text = LABELS[status] || (status[0].toUpperCase() + status.slice(1));
  return <span className={'status-pill status-' + status}>{text}</span>;
}
