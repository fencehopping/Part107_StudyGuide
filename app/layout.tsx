import type { Metadata, Viewport } from "next";
import "@fontsource-variable/montserrat/wght.css";
import "@fortawesome/fontawesome-free/css/fontawesome.min.css";
import "@fortawesome/fontawesome-free/css/solid.min.css";
import "@fortawesome/fontawesome-free/css/regular.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FAA Remote Pilot Certificate Prep", template: "%s · Remote Pilot Certificate Prep" },
  description: "Source-backed preparation for the FAA Remote Pilot Certificate and Unmanned Aircraft General – Small knowledge test.",
  applicationName: "FAA Remote Pilot Certificate Prep",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Remote Pilot Prep" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [
  { media: "(prefers-color-scheme: light)", color: "#f5f9fc" },
  { media: "(prefers-color-scheme: dark)", color: "#0e1720" },
] };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}<script dangerouslySetInnerHTML={{ __html: `if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}` }} /></body></html>;
}
