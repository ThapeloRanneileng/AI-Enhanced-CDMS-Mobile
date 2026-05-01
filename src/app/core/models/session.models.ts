export interface SessionState {
  key: 'session';
  isAuthenticated: boolean;
  userName: string;
  email?: string;
  userId?: number;
  username?: string;
  role?: string;
  isSystemAdmin?: boolean;
  permissions?: unknown;
  expiresIn?: number;
  lastLoginAt?: string;
  lastValidatedAt: string;
}
