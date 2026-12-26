'use client';

import { useEffect } from 'react';
import { ReplacementDialog } from '@/components/compare/ReplacementDialog';
import { EmailAuthModal } from '@/components/auth/EmailAuthModal';
import { useAuthStore } from '@/stores/authStore';

export function GlobalProviders({ children }: { children: React.ReactNode }) {
  const initialize = useAuthStore((state) => state.initialize);

  useEffect(() => {
    try {
      initialize();
    } catch {
      // Supabase not configured - silently ignore
    }
  }, [initialize]);

  return (
    <>
      <EmailAuthModal />
      <ReplacementDialog />
      {children}
    </>
  );
}
