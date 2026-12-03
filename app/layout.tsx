import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Necropolis — See what's buried in your repo",
  description:
    "Every repo is haunted. Necropolis reveals the dead code, zombie branches, and forgotten promises lurking in your codebase.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-near-black text-white antialiased">
        {children}
      </body>
    </html>
  );
}
