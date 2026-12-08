import Placeholder from '../../components/Placeholder.jsx';

export default function TechProfile() {
  return (
    <Placeholder
      title="My profile"
      description="Your technician details and availability."
      apiCheck="/technician"
      todo={[
        "Show verification status (and the rejection note if rejected)",
        "Go on or off shift, update current zone",
        "Manage skills (with certification date) and the zones I serve",
        "Show my average rating and reviews",
      ]}
    />
  );
}
