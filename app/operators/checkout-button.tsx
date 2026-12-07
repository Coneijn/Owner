'use client';

import { useRef, useState } from 'react';
import { OPERATORS_COPY, type Lang } from './copy';

export default function OperatorCheckoutButton({
  lang,
  className,
  wrapperClassName,
  children,
}: {
  lang: Lang;
  className?: string;
  wrapperClassName?: string;
  children: React.ReactNode;
}) {
  const copy = OPERATORS_COPY[lang].paywall;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const pendingRef = useRef(false);

  const startCheckout = async () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError('');

    const utm: Record<string, string> = {};
    try {
      ['utm_campaign', 'utm_source', 'utm_medium', 'utm_content'].forEach((key) => {
        const value = sessionStorage.getItem(key);
        if (value) utm[key] = value;
      });
    } catch {
      // sessionStorage can be blocked; checkout still proceeds.
    }

    try {
      const response = await fetch('/api/operators/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang, utm }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.url !== 'string') {
        throw new Error(`Operator checkout failed: ${response.status}`);
      }
      window.location.assign(data.url);
    } catch (err) {
      console.error(err);
      pendingRef.current = false;
      setPending(false);
      setError(copy.error);
    }
  };

  return (
    <span className={wrapperClassName}>
      <button
        type="button"
        onClick={startCheckout}
        disabled={pending}
        className={`cursor-pointer disabled:cursor-wait ${className ?? ''}`}
      >
        {pending ? copy.submitting : children}
      </button>
      {error && <span className="mt-2 block text-left text-xs text-red-400">{error}</span>}
    </span>
  );
}
