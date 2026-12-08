import Placeholder from '../../components/Placeholder.jsx';

export default function AdminDashboard() {
  return (
    <Placeholder
      title="Admin dashboard"
      description="Overview of SameDay activity."
      apiCheck="/admin"
      todo={[
        "Counts of open requests, pending technicians, jobs in progress",
        "Quick links to the admin tools",
      ]}
    />
  );
}
