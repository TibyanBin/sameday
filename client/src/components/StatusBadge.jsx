// Coloured label for any status value used in SameDay:
//   request:       Open, Claimed, Completed, Cancelled
//   status update: En route, In progress, Completed
//   technician:    Pending, Verified, Rejected
//   priority:      Low, Medium, High
//
//   <StatusBadge status={request.Status} />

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
