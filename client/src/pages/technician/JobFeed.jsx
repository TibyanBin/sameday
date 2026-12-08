import Placeholder from '../../components/Placeholder.jsx';

export default function JobFeed() {
  return (
    <Placeholder
      title="Job feed"
      description="Open requests in your zones that match your skills."
      apiCheck="/technician"
      todo={[
        "List open requests where I serve the zone and have every required skill",
        "Only shown to verified, available technicians",
        "Claim a request: first technician wins, and it disappears from everyone else’s feed",
      ]}
    />
  );
}
