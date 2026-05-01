const browserOrigin =
  typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';

export const mobileEnvironment = {
  defaultApiBaseUrl:
    browserOrigin && browserOrigin.includes('localhost:4200')
      ? 'http://localhost:3000'
      : browserOrigin
        ? browserOrigin
        : 'http://localhost:3000',
  loginEndpoint: '/users/login',
  logoutEndpoint: '/users/logout',
  stationsEndpoint: '/stations',
  elementsEndpoint: '/elements',
  sourceSpecificationsEndpoint: '/source-specifications',
  observationSyncEndpoint: '/observations/data-entry',
  qcAlertsEndpoint: '/observation-ai/lms-review/alerts',
  reportsStatusEndpoint: '/reports/status',
  defaultObservationSourceId: 1,
  defaultObservationLevel: 0,
  defaultObservationInterval: 1440,
};
