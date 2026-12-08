import Placeholder from '../../components/Placeholder.jsx';

export default function ManageCatalog() {
  return (
    <Placeholder
      title="Catalog"
      description="Manage categories, skills and zones."
      apiCheck="/admin"
      todo={[
        "Add, edit and remove categories, including which skills each one requires",
        "Add, edit and remove skills",
        "Add, edit and remove zones",
      ]}
    />
  );
}
