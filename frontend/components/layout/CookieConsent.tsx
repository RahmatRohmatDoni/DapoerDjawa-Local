'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Script from 'next/script';
import { Cookie } from 'lucide-react';

const CF_BEACON_TOKEN =
  process.env.NEXT_PUBLIC_ENABLE_ANALYTICS === 'true'
    ? process.env.NEXT_PUBLIC_CF_BEACON_TOKEN
    : undefined;

export default function CookieConsent() {
  const [show, setShow] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [analyticsAllowed, setAnalyticsAllowed] = useState(false);

  useEffect(() => {
    let consent: string | null = null;
    try {
      consent = localStorage.getItem('cookie-consent');
    } catch {
      consent = null;
    }

    if (consent === 'accepted') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate analytics consent from localStorage on mount
      setAnalyticsAllowed(true);
      return;
    }

    if (!consent) {
      const timer = setTimeout(() => {
        setMounted(true);
        // trigger transition on next frame
        requestAnimationFrame(() => setShow(true));
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAccept = () => {
    try {
      localStorage.setItem('cookie-consent', 'accepted');
    } catch {
      // ignore storage errors
    }
    setAnalyticsAllowed(true);
    setShow(false);
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem('cookie-consent', 'dismissed');
    } catch {
      // ignore storage errors
    }
    setAnalyticsAllowed(false);
    setShow(false);
  };

  return (
    <>
      {analyticsAllowed && CF_BEACON_TOKEN && (
        <Script
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon={JSON.stringify({ token: CF_BEACON_TOKEN })}
          strategy="afterInteractive"
        />
      )}
      {mounted && (
        <div
          className={`fixed bottom-0 left-0 right-0 z-50 transition-transform duration-300 ease-out ${
            show ? 'translate-y-0' : 'translate-y-full'
          }`}
          onTransitionEnd={() => {
            if (!show) setMounted(false);
          }}
        >
          <div className="border-t border-gray-200 bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
            <div className="container mx-auto flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-5 px-4 sm:px-6 py-4">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <Cookie className="h-5 w-5 shrink-0 text-amber-500 mt-0.5" aria-hidden="true" />
                <p className="text-sm text-gray-600 leading-relaxed">
                  Website ini menggunakan cookie untuk menjaga sesi login Anda dan analitik performa non-iklan bila Anda setujui.{' '}
                  <Link href="/privacy-policy" className="font-semibold text-gray-900 hover:underline">
                    Pelajari selengkapnya
                  </Link>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="rounded-xl px-4 py-2.5 text-xs font-semibold text-gray-500 bg-gray-100 hover:bg-gray-200 transition active:scale-[0.98]"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={handleAccept}
                  className="rounded-xl px-5 py-2.5 text-xs font-bold text-white bg-black hover:bg-gray-800 transition active:scale-[0.98]"
                >
                  Terima Semua
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
