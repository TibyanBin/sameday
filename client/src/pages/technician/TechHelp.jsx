import { Link } from 'react-router-dom';

export default function TechHelp() {
  return (
    <main className="page">
      <h1>Help</h1>
      <p className="muted">How jobs work on SameDay.</p>

      <div className="card-list">
        <section className="card">
          <h2>Getting verified</h2>
          <p>
            New accounts start as pending. An administrator reviews your experience and skills before you can take jobs.
            Until then your job feed stays empty.
          </p>
        </section>

        <section className="card">
          <h2>Which jobs I see</h2>
          <p>The job feed only shows open requests that:</p>
          <ul>
            <li>are in your current zone or one of the zones you serve</li>
            <li>need skills you have (some problems need more than one skill)</li>
          </ul>
          <p>
            You also have to be on shift. Higher priority requests are listed first. The feed checks for new requests
            every 30 seconds, or you can press Refresh.
          </p>
        </section>

        <section className="card">
          <h2>Claiming a job</h2>
          <p>
            Jobs are first come, first served. Once you claim a request it is yours and disappears from everyone else's
            feed. If someone claims it before you, you will see a message and the feed will update.
          </p>
        </section>

        <section className="card">
          <h2>Working on a job</h2>
          <p>
            Open the job from <Link to="/technician/jobs">My jobs</Link> and post updates as you go: En route, In
            progress, then Completed. You can't go back to an earlier status, but you can post In progress more than
            once to add notes. The customer sees every update.
          </p>
          <p>
            Before completing a job you have to record the fault side. Choose customer side if the problem was inside
            the home (their wiring or equipment) and provider side if it was the network outside. When you mark the job
            Completed, enter the amount you are charging. The customer pays that amount, and you can see on the job when
            they have paid. Completing a job can't be undone.
          </p>
        </section>

        <section className="card">
          <h2>Shifts and zones</h2>
          <p>
            Go on or off shift from your <Link to="/technician/profile">profile</Link> and set the zone you are in now.
            A zone is the first three characters of a Calgary postal code, for example T2N. You can also choose other
            zones you are willing to travel to.
          </p>
        </section>

        <section className="card">
          <h2>Skills and ratings</h2>
          <p>
            Keep your skills up to date on your profile, since they decide which jobs you are matched with. Ratings
            customers leave on completed jobs show up on your profile.
          </p>
        </section>
      </div>
    </main>
  );
}
