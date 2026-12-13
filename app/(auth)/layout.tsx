import Link from 'next/link';
import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <main className="auth-screen">
    <Link className="wordmark" href="/">Rideway</Link>
    {children}
  </main>;
}
