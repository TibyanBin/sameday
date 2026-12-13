// coloured badge for request statuses, updates, tech status and priority

const COLORS = {
  Open: 'blue',
  Claimed: 'amber',
  'En route': 'amber',
  'In progress': 'amber',
  Completed: 'green',
  Verified: 'green',
  Cancelled: 'gray',
  Pending: 'amber',
  Rejected: 'red',
  Low: 'gray',
  Medium: 'blue',
  High: 'red',
};

export default function StatusBadge({ status }) {
  if (!status) return null;
  return <span className={`badge badge-${COLORS[status] || 'gray'}`}>{status}</span>;
}
