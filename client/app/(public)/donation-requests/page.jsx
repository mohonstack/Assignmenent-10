/**
 * /donation-requests — public list of OPEN (pending) donation requests.
 * Server component (metadata) wrapping the client list, which reads the
 * anonymous GET /api/v1/donations/requests/public endpoint.
 */
import PublicRequests from '@/components/requests/PublicRequests';

export const metadata = {
  title: 'Open donation requests — LifeDrop',
  description:
    'Browse open blood donation requests across Bangladesh: recipient, location, blood group, date and time. Sign in to view the full request and accept it.',
};

export default function DonationRequestsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="max-w-2xl">
        <span className="text-sm font-semibold uppercase tracking-widest text-primary">
          Need blood · Give blood
        </span>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          Open blood donation requests
        </h1>
        <p className="mt-3 text-base-content/70">
          Every card below is a pending request — someone waiting for a donor. Open a request to see
          the full details and accept it if you can help. Completed and canceled requests are not
          shown.
        </p>
      </header>

      <PublicRequests />
    </div>
  );
}
