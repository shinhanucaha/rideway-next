'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { roles, type Role } from '@/lib/shared/roles';
import { authClients } from '@/lib/client/auth-client';

export default function SignOut({ role }: { role: Role }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    setError('');
    try {
      const { error: failure } = await authClients[role].signOut();
      if (failure) throw new Error(failure.message);
      router.replace(roles[role].login);
      router.refresh();
    } catch {
      setError('Could not sign out. Please try again.');
      setBusy(false);
    }
  }

  return <div>
    <button type="button" className="button-secondary" onClick={signOut} disabled={busy}>{busy ? 'Signing out…' : 'Sign out'}</button>
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
