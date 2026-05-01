import { Injectable, signal } from '@angular/core';

import { LoginRequest } from '../models/api-contract.models';
import { SessionState } from '../models/session.models';
import { IndexedDbService } from './indexed-db.service';
import { MobileApiService } from './mobile-api.service';

const defaultSession: SessionState = {
  key: 'session',
  isAuthenticated: false,
  userName: 'Backend session pending',
  role: 'Not authenticated',
  lastValidatedAt: new Date(0).toISOString(),
};

@Injectable({ providedIn: 'root' })
export class SessionService {
  readonly session = signal<SessionState>(defaultSession);

  constructor(
    private readonly indexedDbService: IndexedDbService,
    private readonly mobileApiService: MobileApiService,
  ) {}

  async initialize(): Promise<void> {
    const storedSession = await this.indexedDbService.getByKey<SessionState>('session', 'session');

    if (storedSession) {
      this.session.set(storedSession);
      return;
    }

    await this.persist({
      ...defaultSession,
      lastValidatedAt: new Date().toISOString(),
    });
  }

  async login(credentials: LoginRequest): Promise<void> {
    const response = await this.mobileApiService.login(credentials);
    const timestamp = new Date().toISOString();

    await this.persist({
      key: 'session',
      isAuthenticated: true,
      userName: response.name,
      email: response.email,
      userId: response.id,
      username: response.username,
      role: response.role ?? (response.isSystemAdmin ? 'System administrator' : 'CDMS user'),
      isSystemAdmin: response.isSystemAdmin,
      permissions: response.permissions,
      expiresIn: response.expiresIn,
      lastLoginAt: timestamp,
      lastValidatedAt: timestamp,
    });
  }

  async logout(): Promise<void> {
    try {
      await this.mobileApiService.logout();
    } catch {
      // Keep logout resilient even if the backend session has already expired.
    }

    await this.persist({
      ...defaultSession,
      lastValidatedAt: new Date().toISOString(),
    });
  }

  async markUnauthenticated(): Promise<void> {
    await this.persist({
      ...defaultSession,
      lastValidatedAt: new Date().toISOString(),
    });
  }

  async clearLocalSession(): Promise<void> {
    await this.markUnauthenticated();
  }

  private async persist(session: SessionState): Promise<void> {
    await this.indexedDbService.put('session', session);
    this.session.set(session);
  }
}
