import "./globals.css";
import type { Metadata } from "next";
import ChatBot from "../components/ChatBot";

export const metadata: Metadata ={
  title: "Campus Lost & Found",
  description: "Find what you lost.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {/* Your normal website pages */}
        {children}
        
        {/* The new Floating AI ChatBot */}
        <ChatBot />
      </body>
    </html>
  );
}