interface IdentityUser {
  email?: string;
  user_metadata?: Record<string, unknown>;
}

export function displayUserName(user: IdentityUser | null, preferredName?: string): string {
  if (typeof preferredName === 'string' && preferredName.trim()) return preferredName.trim();
  const metadata = user?.user_metadata;
  for (const value of [metadata?.display_name, metadata?.full_name, metadata?.name]) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return user?.email?.split('@')[0]?.trim() || 'Student';
}

