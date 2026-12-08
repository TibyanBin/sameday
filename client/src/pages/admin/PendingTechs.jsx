import Placeholder from '../../components/Placeholder.jsx';

export default function PendingTechs() {
  return (
    <Placeholder
      title="Technicians"
      description="Review technician registrations."
      apiCheck="/admin"
      todo={[
        "List pending technicians with their skills, zones and details",
        "Approve (Verified) or reject with a note; record which admin and when",
      ]}
    />
  );
}
