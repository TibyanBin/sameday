import { Link } from 'react-router-dom';

export default function CustomerHelp() {
  return (
    <main className="page">
      <h1>Help</h1>
      <p className="muted">How getting something fixed on SameDay works.</p>

      <div className="card-list">
        <section className="card">
          <h2>Adding an address</h2>
          <p>
            Add your home on your <Link to="/customer/profile">profile</Link> before reporting a problem. SameDay
            currently serves Calgary, so the postal code has to be a Calgary one, for example T2N 1N4.
          </p>
          <p>
            Once a request uses an address it can't be edited or removed, so your past requests stay correct. If you
            move, add the new address instead.
          </p>
        </section>

        <section className="card">
          <h2>Reporting a problem</h2>
          <p>
            Go to <Link to="/customer/requests/new">Report a problem</Link> and choose what's wrong, the address, how
            urgent it is and when you'd like someone to come. A short description helps the technician come prepared.
          </p>
          <p>
            Your request is sent to verified technicians who cover your area and have the right skills. The first one to
            accept it takes the job.
          </p>
        </section>

        <section className="card">
          <h2>Following your request</h2>
          <p>
            Open the request from <Link to="/customer">My requests</Link> to see who accepted it and their updates as
            they go: En route, In progress, then Completed. The technician also records whether the problem was on your
            side (wiring or equipment in the home) or the provider's side (the network outside).
          </p>
        </section>

        <section className="card">
          <h2>Cancelling</h2>
          <p>
            You can cancel a request until the technician posts their first update. After that they are already on the
            way, so it can't be cancelled.
          </p>
        </section>

        <section className="card">
          <h2>Paying and reviewing</h2>
          <p>
            When the technician completes the job they enter the amount they are charging. You then pay that amount
            using the method of your choice and can leave a rating from 1 to 5 stars. Each job can only be paid for and
            reviewed once. Your rating helps other customers and shows on the technician's profile.
          </p>
        </section>

        <section className="card">
          <h2>Contact details</h2>
          <p>
            Keep your phone number up to date on your profile. The technician working on your request can see it, along
            with your email, in case they need to reach you.
          </p>
        </section>
      </div>
    </main>
  );
}
