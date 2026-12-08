import Placeholder from '../../components/Placeholder.jsx';

export default function Profile() {
  return (
    <Placeholder
      title="My profile"
      description="Manage your contact details and addresses."
      apiCheck="/customer"
      todo={[
        "Edit name, preferred contact method and phone numbers",
        "Add, edit or remove saved addresses (zone comes from the postal code)",
      ]}
    />
  );
}
