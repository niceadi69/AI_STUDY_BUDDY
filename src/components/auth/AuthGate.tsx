
import { useState } from 'react';
import { useAuth } from '../../contexts/AuthProvider';
import { LoginPage } from './LoginPage';
import { SignupPage } from './SignupPage';

interface AuthGateProps {
    children: React.ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
    const { user, loading } = useAuth();
    const [showSignup, setShowSignup] = useState(false);

    if (loading) {
        return (
            <main className="auth-page">
                <section className="auth-card">
                    <h2>Loading Study Buddy...</h2>
                    <p>Checking your session.</p>
                </section>
            </main>
        );
    }

    if (!user) {
        return showSignup ? (
            <SignupPage onSwitchToLogin={() => setShowSignup(false)} />
        ) : (
            <LoginPage onSwitchToSignup={() => setShowSignup(true)} />
        );
    }

    return <>{children}</>;
}
