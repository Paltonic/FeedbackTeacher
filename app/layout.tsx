// app/layout.tsx
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import StaleDeployGuard from "./components/StaleDeployGuard";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Nakamura School - Feedback Form",
  description: "Student Feedback on Teacher Performance",
  icons: {
    icon: "/icon.png", 
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <StaleDeployGuard />
        {children}
      </body>
    </html>
  );
}