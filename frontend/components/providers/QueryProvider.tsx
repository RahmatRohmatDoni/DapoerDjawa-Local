'use client';

import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig, MotionGlobalConfig } from 'framer-motion';
import { z } from 'zod';

// Prevent Zod v4 from probing `new Function("")` under strict CSP (no 'unsafe-eval')
z.config({ jitless: true });

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export default function QueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  // Sync OS prefers-reduced-motion to MotionGlobalConfig.skipAnimations so reduced motion
  // is respected without triggering MotionConfig reducedMotion="user"'s dev console warning.
  useIsomorphicLayoutEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      MotionGlobalConfig.skipAnimations = mq.matches;
    };
    sync();
    mq.addEventListener('change', sync);
    return () => {
      mq.removeEventListener('change', sync);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="never">
        {children}
      </MotionConfig>
    </QueryClientProvider>
  );
}
