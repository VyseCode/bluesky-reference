import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Atmos — Social, in the open air",
    template: "%s | Atmos",
  },
  description:
    "Atmos is a fictional microblogging reference inspired by Bluesky: feeds you build yourself, starter packs, moderation lists, and a lived-in demo world.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full antialiased">{children}</body>
    </html>
  );
}
