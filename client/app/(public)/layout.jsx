/**
 * Public website shell — header (client) + footer around every public page.
 * Route group `(public)`: URLs stay /, /donation-requests, /search, /funding.
 */
import SiteHeader from '@/components/layout/SiteHeader';
import SiteFooter from '@/components/layout/SiteFooter';

export default function PublicLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-base-100">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
