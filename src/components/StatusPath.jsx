// 3-step visual status path: Sent -> Reviewed -> Confirmed
export default function StatusPath({ status }) {
  const states = status === 'pending'
    ? ['done', 'now', '']
    : status === 'rejected' || status === 'cancelled'
      ? ['done', 'no', '']
      : ['done', 'done', 'done'];

  const icons = [
    '✓',
    status === 'rejected' || status === 'cancelled' ? '✕' : (states[1] === 'done' ? '✓' : '…'),
    states[2] === 'done' ? '✓' : '',
  ];

  const labels = status === 'cancelled'
    ? ['Sent', 'Cancelled', 'Confirmed']
    : status === 'completed'
      ? ['Sent', 'Reviewed', 'Done']
      : ['Sent', 'Reviewed', 'Confirmed'];

  return (
    <div className="path" aria-label={`Status progress: ${labels.join(' to ')}`}>
      {labels.map((label, i) => {
        const barFilled = states[i] === 'done' || (states[i] && states[i - 1] === 'done');
        return (
          <div key={label + i} style={{ display: 'contents' }}>
            {i > 0 && <div className={'bar' + (barFilled ? ' f' : '')} />}
            <div className={'node' + (states[i] ? ' ' + states[i] : '')}>
              <i>{icons[i]}</i>
              <span>{label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
