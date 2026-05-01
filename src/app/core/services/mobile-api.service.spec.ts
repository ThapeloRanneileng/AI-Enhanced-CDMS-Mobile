import { provideHttpClient } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AppSettingsService } from './app-settings.service';
import { MobileApiService } from './mobile-api.service';

describe('MobileApiService', () => {
  let service: MobileApiService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AppSettingsService,
          useValue: {
            getApiBaseUrl: () => 'http://localhost:3000/',
          },
        },
      ],
    });

    service = TestBed.inject(MobileApiService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('logs in through /users/login with credentials enabled', async () => {
    const promise = service.login({ email: 'admin@climsoft.org', password: '123' });
    const request = httpTestingController.expectOne('http://localhost:3000/users/login');

    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ email: 'admin@climsoft.org', password: '123' });

    request.flush({
      id: 1,
      name: 'Admin',
      email: 'admin@climsoft.org',
      username: 'admin',
      isSystemAdmin: true,
      permissions: ['metadata.read'],
      expiresIn: 3600,
    });

    await expect(promise).resolves.toEqual(
      expect.objectContaining({ email: 'admin@climsoft.org' }),
    );
  });

  it('fetches station, element, and source metadata with credentials enabled', async () => {
    const stationsPromise = service.fetchStations();
    const stationsRequest = httpTestingController.expectOne(
      'http://localhost:3000/stations?pageSize=5000',
    );
    expect(stationsRequest.request.withCredentials).toBe(true);
    stationsRequest.flush([{ id: 'LESBUT01', name: 'BUTHA-BUTHE' }]);

    const elementsPromise = service.fetchElements();
    const elementsRequest = httpTestingController.expectOne(
      'http://localhost:3000/elements?pageSize=5000',
    );
    expect(elementsRequest.request.withCredentials).toBe(true);
    elementsRequest.flush([{ id: 1, abbreviation: 'RF', name: 'Rainfall' }]);

    const sourcesPromise = service.fetchSourceSpecifications();
    const sourcesRequest = httpTestingController.expectOne(
      'http://localhost:3000/source-specifications',
    );
    expect(sourcesRequest.request.withCredentials).toBe(true);
    sourcesRequest.flush([{ id: 1, name: 'Daily Data Form', sourceType: 'form' }]);

    await expect(stationsPromise).resolves.toEqual([{ id: 'LESBUT01', name: 'BUTHA-BUTHE' }]);
    await expect(elementsPromise).resolves.toEqual([
      { id: 1, abbreviation: 'RF', name: 'Rainfall' },
    ]);
    await expect(sourcesPromise).resolves.toEqual([
      { id: 1, name: 'Daily Data Form', sourceType: 'form' },
    ]);
  });

  it('maps connection test failures to user-facing settings messages', () => {
    expect(service.getConnectionTestMessage(new HttpErrorResponse({ status: 403 }))).toBe(
      'Backend reached, but login is required or permissions are insufficient.',
    );
    expect(service.getConnectionTestMessage(new HttpErrorResponse({ status: 404 }))).toBe(
      'Endpoint not found. Check backend route configuration.',
    );
    expect(service.getConnectionTestMessage(new HttpErrorResponse({ status: 0 }))).toBe(
      'Backend unavailable.',
    );
  });
});
