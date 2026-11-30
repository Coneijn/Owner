'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';

export default function ChatWidget() {
  const pathname = usePathname();

  // Ocultar en admin, el dashboard de vendedores, y la landing de operators
  // (ahí el CTA fijo de móvil ocupa el mismo borde que el launcher del chat).
  const isHiddenRoute =
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/sellerDashboard') ||
    pathname === '/operators';

  if (isHiddenRoute) return null;

  return (
    <Script
      src="https://widgets.leadconnectorhq.com/loader.js"
      data-resources-url="https://widgets.leadconnectorhq.com/chat-widget/loader.js"
      data-widget-id="6982bc477cd1e65428cc69fe"
      strategy="afterInteractive"
    />
  );
}