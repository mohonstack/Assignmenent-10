/**
 * / — LifeDrop landing page (server component for SEO).
 *
 * Section order: hero → impact counters → awareness → open-request
 * preview → how-it-works → contact. The header/footer come from the
 * (public) layout; dynamic pieces (counters, request preview, contact
 * form) are client components.
 */
import Hero from '@/components/home/Hero';
import ImpactStats from '@/components/home/ImpactStats';
import Awareness from '@/components/home/Awareness';
import RecentRequests from '@/components/home/RecentRequests';
import HowItWorks from '@/components/home/HowItWorks';
import ContactSection from '@/components/home/ContactSection';

export const metadata = {
  title: 'LifeDrop — Find blood donors across Bangladesh',
  description:
    'LifeDrop connects voluntary blood donors with patients in need. Search donors by blood group, district and upazila, or open a donation request in minutes.',
};

export default function HomePage() {
  return (
    <>
      <Hero />
      <ImpactStats />
      <Awareness />
      <RecentRequests />
      <HowItWorks />
      <ContactSection />
    </>
  );
}
