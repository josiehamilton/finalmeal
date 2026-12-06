'use client';

import { useCallback, useEffect, useState } from 'react';
import { getMyProfile, signOut as apiSignOut } from '@finalmeal/api';
import type { MyProfile } from '@finalmeal/api';
import { browserClient } from './browser-client';

export interface WebSession {
  status: 'loading' | 'signed_out' | 'signed_in';
  profile: MyProfile | null;
  signOut(): Promise<void>;
}

/** Who is signed in in this browser. Signed in only counts with a profile (someone mid sign-up is signed out). */
export function useWebSession(): WebSession {
  const [state, setState] = useState<{ status: WebSession['status']; profile: MyProfile | null }>({
    status: 'loading',
    profile: null,
  });

  useEffect(() => {
    let alive = true;
    const read = async () => {
      try {
        const profile = await getMyProfile(browserClient());
        if (alive)
          setState(
            profile ? { status: 'signed_in', profile } : { status: 'signed_out', profile: null },
          );
      } catch {
        if (alive) setState({ status: 'signed_out', profile: null });
      }
    };
    void read();
    let unsubscribe = () => {};
    try {
      const { data } = browserClient().auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') setState({ status: 'signed_out', profile: null });
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      // No client (the URL or key is missing): `read` has already said signed out.
    }
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiSignOut(browserClient(), 'local');
    } catch {
      // The stored session is dropped below either way.
    }
    setState({ status: 'signed_out', profile: null });
  }, []);

  return { ...state, signOut };
}
