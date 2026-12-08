import Placeholder from '../../components/Placeholder.jsx';

export default function NewRequest() {
  return (
    <Placeholder
      title="Report a problem"
      description="Submit a new service request."
      apiCheck="/customer"
      todo={[
        "Pick a category, one of my saved addresses, a priority and a preferred time from menus",
        "Optional short description (the only typed input)",
        "Attach one or more photos",
        "On submit, notify matching technicians in the address’s zone",
      ]}
    />
  );
}
