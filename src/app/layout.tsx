import type { Metadata, Viewport } from "next";
import "./globals.css";
import Navigation from "@/components/Navigation";
import Toaster from "@/components/Toaster";
import { PromptProvider } from "@/components/Prompt";
import { getSessionUser } from "@/lib/session";
import { SessionProvider } from "@/components/SessionProvider";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: "Cookbook",
  description: "Your personal recipe collection and cooking companion",
};

/**
 * Identity is resolved here, once, and handed down.
 *
 * The alternative -- letting the nav fetch it on mount -- renders every section
 * for a moment before taking back the ones that are not yours, which is a worse
 * thing to show someone than a beat of nothing. Reading the cookie makes every
 * route render on request; the pages here read the database anyway.
 */
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getSessionUser();

  return (
    <html lang="en" className="antialiased">
      <body className="min-h-screen flex flex-col bg-background text-text">
        <SessionProvider
          value={{
            role: user?.role ?? 'owner',
            displayName: user?.display_name || user?.username || '',
          }}
        >
        <PromptProvider>
          {/* Top header (all sizes) + mobile bottom bar */}
          <Navigation
            role={user?.role ?? 'owner'}
            displayName={user?.display_name || user?.username || ''}
          />

          {/* Main Content */}
          <main className="flex-1 pb-20 md:pb-0">
            {children}
          </main>

          <Toaster />
        </PromptProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
