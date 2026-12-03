'use client';

import { ReactNode, useEffect, useState } from 'react';
import { STORE_KEYS } from '@/src/configs/store.config';

// Returns from Meta that /connect/finish can complete without a Uri Social session.
const META_RETURNS = new Set([
  'facebook_pending',
  'instagram_pending',
  'instagram_direct',
  'facebook_direct',
  'facebook_ads_pick',
  'facebook_ads',
  'false',
]);

function signedIn(): boolean {
  try {
    return !!JSON.parse(localStorage.getItem(STORE_KEYS.USER_TOKENS) || '{}')?.accessToken;
  } catch {
    return false;
  }
}

/**
 * Meta's sign-in can hand off to the Facebook app and send the person back into Facebook's
 * own browser, where they aren't signed in to Uri Social. The workspace would then see no
 * session and go to the login page, losing the connection. Such a return goes to
 * /connect/finish instead, which completes it. Everyone else sees the workspace as before.
 */
export default function ConnectReturnGate({ children }: { children: ReactNode }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!signedIn() && META_RETURNS.has(params.get('connected') ?? '')) {
      window.location.replace(`/connect/finish/?${params.toString()}`);
      return;
    }
    setShow(true);
  }, []);

  return show ? <>{children}</> : null;
}
