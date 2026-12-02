'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';

type DrawerContextValue = {
  open: boolean;
  toggle: () => void;
  close: () => void;
};

const DrawerContext = createContext<DrawerContextValue | null>(null);

export function useAdminDrawer() {
  const value = useContext(DrawerContext);
  if (!value) {
    throw new Error('useAdminDrawer must be used within AdminDrawerProvider');
  }
  return value;
}

export function AdminDrawerProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openPath, setOpenPath] = useState(pathname);

  if (pathname !== openPath) {
    setOpenPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;

    const media = window.matchMedia('(max-width: 767px)');
    const previous = document.body.style.overflow;

    const applyLock = () => {
      document.body.style.overflow = media.matches ? 'hidden' : previous;
    };

    const onBreakpoint = () => {
      if (!media.matches) {
        document.body.style.overflow = previous;
        setOpen(false);
      } else {
        applyLock();
      }
    };

    applyLock();
    media.addEventListener('change', onBreakpoint);

    return () => {
      media.removeEventListener('change', onBreakpoint);
      document.body.style.overflow = previous;
    };
  }, [open]);

  const value = useMemo<DrawerContextValue>(
    () => ({
      open,
      toggle: () => setOpen((current) => !current),
      close: () => setOpen(false),
    }),
    [open]
  );

  return <DrawerContext.Provider value={value}>{children}</DrawerContext.Provider>;
}

export function AdminMenuButton() {
  const { open, toggle } = useAdminDrawer();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={open}
      aria-controls="admin-mobile-nav"
      className="md:hidden inline-flex items-center justify-center min-h-11 min-w-11 mr-1 rounded-lg text-[#8892a4] hover:text-white hover:bg-white/[0.05]"
    >
      <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
      {open ? (
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path
            d="M4 4l10 10M14 4L4 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path
            d="M3 5h12M3 9h12M3 13h12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )}
    </button>
  );
}
