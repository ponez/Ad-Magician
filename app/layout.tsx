import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "Ad Magician",
  description: "Test-only Divar ad rewriting tool",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}


