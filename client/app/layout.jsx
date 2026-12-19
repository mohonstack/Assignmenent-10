import './globals.css';
import { AuthProvider } from '@/lib/auth';
import ChatbotWidget from '@/components/chatbot/ChatbotWidget';

export const metadata = {
  title: {
    default: 'LifeDrop — Find blood donors across Bangladesh',
    template: '%s | LifeDrop',
  },
  description: 'LifeDrop connects voluntary blood donors with patients in need — search donors, open a request and help save lives.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="blood">
      <body className="min-h-screen bg-base-200 text-base-content">
        <AuthProvider>{children}</AuthProvider>
        {/* Floating blood-donation assistant — available on every page. */}
        <ChatbotWidget />
      </body>
    </html>
  );
}
