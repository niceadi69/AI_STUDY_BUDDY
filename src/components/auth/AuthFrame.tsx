import type { ReactNode } from 'react';
import { SparklesIcon } from '../ui/Icons';
import './auth.css';

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <span className="auth-brand-mark"><SparklesIcon size={24} /></span>
          <span className="auth-brand-name">Lumina <span>AI Study Buddy</span></span>
        </div>
        {children}
      </section>
    </main>
  );
}
