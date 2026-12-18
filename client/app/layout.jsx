import './globals.css';
import { AuthProvider } from '@/lib/auth';

export const metadata = {
  title: 'Blood Donation Management',
  description: 'Find donors, request blood and manage donation campaigns.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="blood">
      <body className="min-h-screen bg-base-200 text-base-content">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
