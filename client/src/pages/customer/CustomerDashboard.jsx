import Placeholder from '../../components/Placeholder.jsx';

export default function CustomerDashboard() {
  return (
    <Placeholder
      title="My requests"
      description="Track every request you have submitted."
      apiCheck="/customer"
      todo={[
        "List my requests with their status (Open, Claimed, Completed, Cancelled)",
        "Show the assigned technician once a request is claimed",
        "Link to each request’s detail page",
      ]}
    />
  );
}
