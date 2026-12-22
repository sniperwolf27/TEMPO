"use client";

import { useEffect, useRef, useState } from "react";

type Settled<T> = { key: string; data?: T; error?: unknown };

/**
 * Loads data for a request key and keeps the result tagged with that key, so
 * "loading" is derived (key changed, result not in yet) rather than set from an
 * effect. Stale responses are ignored. Pass `null` as the key to skip loading.
 *
 * `onData` runs once per fresh, non-stale result (e.g. to auto-select a slot).
 */
export function useKeyedRequest<T>(
  key: string | null,
  load: () => Promise<T>,
  onData?: (data: T) => void,
): { data: T | undefined; error: unknown; loading: boolean } {
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const loadRef = useRef(load);
  const onDataRef = useRef(onData);
  useEffect(() => {
    loadRef.current = load;
    onDataRef.current = onData;
  });

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    loadRef.current().then(
      (data) => {
        if (cancelled) return;
        setSettled({ key, data });
        onDataRef.current?.(data);
      },
      (error: unknown) => {
        if (!cancelled) setSettled({ key, error: error ?? new Error("Request failed") });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key]);

  const current = key !== null && settled?.key === key ? settled : null;
  return { data: current?.data, error: current?.error, loading: key !== null && !current };
}
