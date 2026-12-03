import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { LibraryProvider } from "@/contexts/LibraryContext";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

const interTight = localFont({
  src: "./fonts/InterTight-Variable-latin.woff2",
  variable: "--font-body",
  display: "swap",
  weight: "400 700",
  // Keep the public family name identical to next/font/google's Inter_Tight.
  declarations: [{ prop: "font-family", value: "Inter Tight" }],
});

export const metadata: Metadata = {
  title: "MyVidTV — Your Personal TV",
  description: "A dark, cinematic personal TV experience for your curated YouTube content. No account required — your library lives on your device.",
  metadataBase: new URL("https://myvidtv.vercel.app"),
  openGraph: {
    title: "MyVidTV — Your Personal TV",
    description: "A dark, cinematic personal TV experience for your curated YouTube content. No account required — your library lives on your device.",
    url: "https://myvidtv.vercel.app",
    siteName: "MyVidTV",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "MyVidTV — Your Personal TV",
    description: "A dark, cinematic personal TV experience for your curated YouTube content. No account required.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

// Inline script: reads theme from localStorage and applies data-theme before
// first paint to prevent a flash of the wrong theme.
const themeInitScript = `
(function() {
  try {
    var data = JSON.parse(localStorage.getItem('myvidtv_library') || '{}');
    var theme = data.settings && data.settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${interTight.variable} h-full`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <LibraryProvider>{children}</LibraryProvider>
        <Analytics />
      </body>
    </html>
  );
}
