import Link from 'next/link';

export default function Landing() {
  return (
    <main className="landing">
      <div className="landing-photo" aria-hidden="true" />
      <section className="landing-copy">
        <span className="wordmark">Rideway</span>
        <h1>Where are you going?</h1>
        <p>Check fares, choose a ride, and follow your captain as they head to your pickup.</p>
        <div className="button-row">
          <Link className="button" href="/login">Book a ride</Link>
          <Link className="button button-secondary" href="/captain-login">Drive with Rideway</Link>
        </div>
      </section>
    </main>
  );
}
