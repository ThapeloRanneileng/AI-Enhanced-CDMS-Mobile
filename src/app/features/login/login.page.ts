import { CommonModule, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AppSettingsService } from '../../core/services/app-settings.service';
import { MetadataCacheService } from '../../core/services/metadata-cache.service';
import { MobileApiService } from '../../core/services/mobile-api.service';
import { NetworkStatusService } from '../../core/services/network-status.service';
import { SessionService } from '../../core/services/session.service';

@Component({
  selector: 'app-login-page',
  imports: [CommonModule, DatePipe, FormsModule, RouterLink],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly sessionService = inject(SessionService);
  private readonly metadataCacheService = inject(MetadataCacheService);
  private readonly mobileApiService = inject(MobileApiService);
  private readonly networkStatusService = inject(NetworkStatusService);
  private readonly appSettingsService = inject(AppSettingsService);
  private readonly router = inject(Router);

  protected readonly session = this.sessionService.session;
  protected readonly metadata = this.metadataCacheService.metadata;
  protected readonly settings = this.appSettingsService.settings;
  protected readonly isOnline = this.networkStatusService.isOnline;
  protected readonly credentials = signal({ email: 'admin@climsoft.org', password: '123' });
  protected readonly signingIn = signal(false);
  protected readonly message = signal('Use your Climsoft backend account. Passwords are never stored locally.');

  protected updateCredential(field: 'email' | 'password', value: string): void {
    this.credentials.update((current) => ({ ...current, [field]: value }));
  }

  protected async login(): Promise<void> {
    if (!this.isOnline()) {
      this.message.set('Device is offline. Backend sign-in requires network access.');
      return;
    }

    this.signingIn.set(true);
    try {
      await this.sessionService.login(this.credentials());
      await this.metadataCacheService.refreshMetadata();
      this.message.set('Authenticated and refreshed backend metadata.');
      await this.router.navigateByUrl('/dashboard');
    } catch (error) {
      this.message.set(this.mobileApiService.getErrorMessage(error));
    } finally {
      this.signingIn.set(false);
    }
  }

  protected async logout(): Promise<void> {
    await this.sessionService.logout();
    this.message.set('Backend session cleared. Cached metadata and local history remain on this device.');
  }
}
