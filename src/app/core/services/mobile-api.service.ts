import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

import { mobileEnvironment } from '../config/mobile-environment';
import {
  BackendReportsStatusResponse,
  BackendElementResponse,
  BackendQcAlertResponse,
  BackendSourceSpecificationResponse,
  BackendStationResponse,
  LoggedInUserResponse,
  LoginRequest,
} from '../models/api-contract.models';
import { ObservationSyncPayload } from '../models/api-contract.models';
import { AppSettingsService } from './app-settings.service';

@Injectable({ providedIn: 'root' })
export class MobileApiService {
  private readonly http = inject(HttpClient);
  private readonly appSettingsService = inject(AppSettingsService);

  isConfigured(): boolean {
    return this.appSettingsService.getApiBaseUrl().length > 0;
  }

  getApiBaseUrl(): string {
    return this.appSettingsService.getApiBaseUrl();
  }

  getExpectedIntegrationPoints(): string[] {
    return [
      `POST ${mobileEnvironment.loginEndpoint}`,
      `GET ${mobileEnvironment.stationsEndpoint}`,
      `GET ${mobileEnvironment.elementsEndpoint}`,
      `GET ${mobileEnvironment.sourceSpecificationsEndpoint}`,
      `PUT ${mobileEnvironment.observationSyncEndpoint}`,
      `GET ${mobileEnvironment.qcAlertsEndpoint}`,
      `GET ${mobileEnvironment.reportsStatusEndpoint}`,
    ];
  }

  async login(payload: LoginRequest): Promise<LoggedInUserResponse> {
    return firstValueFrom(
      this.http.post<LoggedInUserResponse>(
        this.buildUrl(mobileEnvironment.loginEndpoint),
        payload,
        { withCredentials: true },
      ),
    );
  }

  async testConnection(): Promise<{ ok: true; message: string }> {
    try {
      await this.fetchStations();
      return {
        ok: true,
        message: 'Backend session is authenticated. Metadata endpoint returned real station data.',
      };
    } catch (error) {
      throw new Error(this.getConnectionTestMessage(error));
    }
  }

  async logout(): Promise<void> {
    await firstValueFrom(
      this.http.post<{ message: string }>(
        this.buildUrl(mobileEnvironment.logoutEndpoint),
        {},
        { withCredentials: true },
      ),
    );
  }

  async fetchStations(): Promise<BackendStationResponse[]> {
    const params = new HttpParams().set('pageSize', '5000');

    return firstValueFrom(
      this.http.get<BackendStationResponse[] | { data?: BackendStationResponse[]; items?: BackendStationResponse[] }>(
        this.buildUrl(mobileEnvironment.stationsEndpoint),
        {
          params,
          withCredentials: true,
        },
      ),
    ).then((response) => this.unwrapArray(response));
  }

  async fetchElements(): Promise<BackendElementResponse[]> {
    const params = new HttpParams().set('pageSize', '5000');

    return firstValueFrom(
      this.http.get<BackendElementResponse[] | { data?: BackendElementResponse[]; items?: BackendElementResponse[] }>(
        this.buildUrl(mobileEnvironment.elementsEndpoint),
        {
          params,
          withCredentials: true,
        },
      ),
    ).then((response) => this.unwrapArray(response));
  }

  async fetchSourceSpecifications(): Promise<BackendSourceSpecificationResponse[]> {
    return firstValueFrom(
      this.http.get<
        | BackendSourceSpecificationResponse[]
        | { data?: BackendSourceSpecificationResponse[]; items?: BackendSourceSpecificationResponse[] }
      >(
        this.buildUrl(mobileEnvironment.sourceSpecificationsEndpoint),
        { withCredentials: true },
      ),
    ).then((response) => this.unwrapArray(response));
  }

  async syncObservations(payload: ObservationSyncPayload[]): Promise<{ message: string }> {
    return firstValueFrom(
      this.http.put<{ message: string }>(
        this.buildUrl(mobileEnvironment.observationSyncEndpoint),
        payload,
        { withCredentials: true },
      ),
    );
  }

  async fetchLmsQcAlerts(): Promise<BackendQcAlertResponse[]> {
    // TODO: align this path with the finalized web backend LMS AI/QC review endpoint.
    return firstValueFrom(
      this.http.get<BackendQcAlertResponse[]>(
        this.buildUrl(mobileEnvironment.qcAlertsEndpoint),
        { withCredentials: true },
      ),
    );
  }

  async fetchReportsStatus(): Promise<BackendReportsStatusResponse> {
    // TODO: align this path with the finalized supervisor reports/status endpoint.
    return firstValueFrom(
      this.http.get<BackendReportsStatusResponse>(
        this.buildUrl(mobileEnvironment.reportsStatusEndpoint),
        { withCredentials: true },
      ),
    );
  }

  getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 403) {
        return 'Authentication required or session expired.';
      }

      if (error.status === 0 || error.status === 502 || error.status === 504 || error.status === 530) {
        return 'Network connection to the CDMS backend failed.';
      }

      if (typeof error.error?.message === 'string') {
        return error.error.message;
      }

      return `Backend request failed with status ${error.status}.`;
    }

    return error instanceof Error ? error.message : 'Backend response could not be interpreted.';
  }

  isAuthenticationError(error: unknown): boolean {
    return error instanceof HttpErrorResponse && error.status === 403;
  }

  getConnectionTestMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 403) {
        return 'Backend reached, but login is required or permissions are insufficient.';
      }

      if (error.status === 404) {
        return 'Endpoint not found. Check backend route configuration.';
      }

      if (error.status === 0 || error.status === 502 || error.status === 504 || error.status === 530) {
        return 'Backend unavailable.';
      }
    }

    return this.getErrorMessage(error);
  }

  private buildUrl(path: string): string {
    const baseUrl = this.getApiBaseUrl().replace(/\/+$/, '');
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;

    return `${baseUrl}${normalizedPath}`;
  }

  private unwrapArray<T>(response: T[] | { data?: T[]; items?: T[] }): T[] {
    if (Array.isArray(response)) {
      return response;
    }

    return response.data ?? response.items ?? [];
  }
}
