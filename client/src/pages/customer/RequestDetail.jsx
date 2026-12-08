import { useParams } from 'react-router-dom';
import Placeholder from '../../components/Placeholder.jsx';

export default function RequestDetail() {
  const { id } = useParams();
  return (
    <Placeholder
      title={`Request details #${id}`}
      description="Follow one request from Open to Completed."
      apiCheck="/customer"
      todo={[
        "Show the request, its category, address and photos",
        "Show the assigned technician’s profile, skills and rating",
        "Show each status update (En route, In progress, Completed)",
        "Cancel the request",
        "Once completed: record payment (amount + method) and leave a review",
      ]}
    />
  );
}
