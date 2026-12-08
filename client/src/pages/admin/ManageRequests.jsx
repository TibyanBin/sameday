import Placeholder from '../../components/Placeholder.jsx';

export default function ManageRequests() {
  return (
    <Placeholder
      title="Requests"
      description="Oversee every service request."
      apiCheck="/admin"
      todo={[
        "List all requests with status and assigned technician",
        "Reassign a request to another verified technician (same job, new technician)",
        "Cancel any request",
        "Every reassign and cancel is logged with the admin and time",
      ]}
    />
  );
}
