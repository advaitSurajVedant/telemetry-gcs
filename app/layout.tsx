import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TeensyPilot GCS",
  description: "Real-time serial telemetry dashboard for Teensy microcontrollers",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased dark" suppressHydrationWarning>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>{children}</body>
    </html>
  );
}
