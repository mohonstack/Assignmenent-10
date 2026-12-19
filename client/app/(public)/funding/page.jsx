/**
 * /funding — verified funding records + the Give Fund flow (SSLCommerz).
 *
 * Server component kept thin: it only owns the page metadata and renders the
 * client component (client components cannot export `metadata`). The client
 * half lives in components/funding/FundingClient.jsx.
 */
import FundingClient from '@/components/funding/FundingClient';

export const metadata = {
  title: 'Funding — LifeDrop',
  description:
    'Give fund to LifeDrop through the SSLCommerz secure checkout — only gateway-verified payments are recorded in the public funding table.',
};

export default function FundingPage() {
  return <FundingClient />;
}
