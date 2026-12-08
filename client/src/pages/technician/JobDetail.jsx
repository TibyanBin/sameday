import { useParams } from 'react-router-dom';
import Placeholder from '../../components/Placeholder.jsx';

export default function JobDetail() {
  const { id } = useParams();
  return (
    <Placeholder
      title={`Job details #${id}`}
      description="Work on one job."
      apiCheck="/technician"
      todo={[
        "Show the request, customer address and photos",
        "Post status updates: En route, In progress, Completed",
        "Record whether the fault was on the customer’s or the provider’s side",
      ]}
    />
  );
}
