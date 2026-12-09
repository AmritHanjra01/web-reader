import type { Metadata } from "next";
import "./globals.css";
import { NotificationProvider } from '@/lib/contexts/NotificationContext';
import Navbar from '@/components/Navbar';

export const metadata: Metadata = {
  title: "LNReader Web",
  description: "Web version of LNReader",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <NotificationProvider>
          <Navbar />
          {children}
        </NotificationProvider>
      </body>
    </html>
  );
}
