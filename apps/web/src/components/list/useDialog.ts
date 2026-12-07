'use client';

import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled])';

/**
 * What every dialog over the list page shares: focus goes in on open and back to the opener on
 * close, the page behind does not scroll, and the returned key handler traps Tab and closes on Escape.
 */
export function useDialog(ref: RefObject<HTMLElement | null>, onClose: () => void) {
  // Taken while rendering, once: an effect runs twice under StrictMode, and its second run would
  // find the dialog's own button focused and hand focus back to that.
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, [ref, opener]);

  // Escape is heard on the document, so it works wherever focus has gone (even to the page body).
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close.current();
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, []);

  return function onKeyDown(event: React.KeyboardEvent) {
    const root = ref.current;
    if (event.key !== 'Tab' || !root) return;
    const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const firstItem = items[0];
    const lastItem = items[items.length - 1];
    if (!firstItem || !lastItem) return;
    const active = document.activeElement;
    if (!root.contains(active)) {
      event.preventDefault();
      firstItem.focus();
    } else if (event.shiftKey && active === firstItem) {
      event.preventDefault();
      lastItem.focus();
    } else if (!event.shiftKey && active === lastItem) {
      event.preventDefault();
      firstItem.focus();
    }
  };
}
