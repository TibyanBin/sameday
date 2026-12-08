import Placeholder from '../../components/Placeholder.jsx';

export default function MyJobs() {
  return (
    <Placeholder
      title="My jobs"
      description="Jobs you have claimed."
      apiCheck="/technician"
      todo={[
        "List my active and completed jobs",
        "Link to each job’s detail page",
      ]}
    />
  );
}
