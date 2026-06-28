import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AstroQuery - Hybrid Search Telemetry",
  description: "Advanced Retrieval-Augmented Generation & hybrid search dashboard for space and aerospace reports.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

