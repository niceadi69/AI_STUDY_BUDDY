
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../contexts/AuthProvider';
import { Button } from '../ui/Button';
import { AuthFrame } from './AuthFrame';

interface SignupPageProps {
    onSwitchToLogin: () => void;
}

export function SignupPage({ onSwitchToLogin }: SignupPageProps) {
    const { signUp } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        setMessage('');

        if (password.length < 8) {
            setError('Password must be at least 8 characters.');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }

        setLoading(true);

        try {
            await signUp(email.trim(), password);
            setMessage(
                'Account created! Check your email if confirmation is required.'
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Signup failed.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <AuthFrame>
                <h1>Create your account</h1>
                <p>Start building better study habits with your AI Study Buddy.</p>

                <form onSubmit={handleSubmit}>
                    <label htmlFor="signup-email">Email</label>
                    <input
                        id="signup-email"
                        type="email"
                        className="input"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                    />

                    <label htmlFor="signup-password">Password</label>
                    <input
                        id="signup-password"
                        type="password"
                        className="input"
                        placeholder="At least 8 characters"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        minLength={8}
                        required
                    />

                    <label htmlFor="confirm-password">Confirm password</label>
                    <input
                        id="confirm-password"
                        type="password"
                        className="input"
                        placeholder="Enter your password again"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        required
                    />

                    {error && <p role="alert" className="auth-error">{error}</p>}
                    {message && <p role="status" className="auth-success">{message}</p>}

                    <Button type="submit" variant="primary" disabled={loading}>
                        {loading ? 'Creating account...' : 'Create account'}
                    </Button>
                </form>

                <p className="auth-switch">
                    Already have an account?{' '}
                    <button type="button" onClick={onSwitchToLogin}>
                        Log in
                    </button>
                </p>
        </AuthFrame>
    );
}
