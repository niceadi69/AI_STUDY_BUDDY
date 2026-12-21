
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../contexts/AuthProvider';
import { Button } from '../ui/Button';
import { AuthFrame } from './AuthFrame';

interface LoginPageProps {
    onSwitchToSignup: () => void;
}

export function LoginPage({ onSwitchToSignup }: LoginPageProps) {
    const { signIn } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        setLoading(true);

        try {
            await signIn(email.trim(), password);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Login failed.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <AuthFrame>
                <h1>Welcome back</h1>
                <p>Log in to continue your learning journey.</p>

                <form onSubmit={handleSubmit}>
                    <label htmlFor="login-email">Email</label>
                    <input
                        id="login-email"
                        type="email"
                        className="input"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                    />

                    <label htmlFor="login-password">Password</label>
                    <input
                        id="login-password"
                        type="password"
                        className="input"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        required
                    />

                    {error && <p role="alert" className="auth-error">{error}</p>}

                    <Button type="submit" variant="primary" disabled={loading}>
                        {loading ? 'Logging in...' : 'Log in'}
                    </Button>
                </form>

                <p className="auth-switch">
                    Don't have an account?{' '}
                    <button type="button" onClick={onSwitchToSignup}>
                        Sign up
                    </button>
                </p>
        </AuthFrame>
    );
}
