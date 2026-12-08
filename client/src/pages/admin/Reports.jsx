import Placeholder from '../../components/Placeholder.jsx';

export default function Reports() {
  return (
    <Placeholder
      title="Reports"
      description="Performance across SameDay."
      apiCheck="/admin"
      todo={[
        "Average response time (request created to job accepted)",
        "Top technicians by rating and jobs completed",
        "Customer-side vs provider-side faults",
      ]}
    />
  );
}
