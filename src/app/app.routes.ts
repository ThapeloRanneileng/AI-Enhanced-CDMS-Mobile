import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'dashboard',
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./features/login/login.page').then((module) => module.LoginPage),
  },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/dashboard.page').then((module) => module.DashboardPage),
  },
  {
    path: 'entry',
    loadComponent: () =>
      import('./features/observation-entry/observation-entry.page').then(
        (module) => module.ObservationEntryPage,
      ),
  },
  {
    path: 'observations/new',
    redirectTo: 'entry',
    pathMatch: 'full',
  },
  {
    path: 'sync',
    loadComponent: () =>
      import('./features/sync-status/sync-status.page').then((module) => module.SyncStatusPage),
  },
  {
    path: 'sync-status',
    redirectTo: 'sync',
    pathMatch: 'full',
  },
  {
    path: 'metadata',
    loadComponent: () =>
      import('./features/stations/stations.page').then((module) => module.StationsPage),
  },
  {
    path: 'stations',
    redirectTo: 'metadata',
    pathMatch: 'full',
  },
  {
    path: 'history',
    loadComponent: () =>
      import('./features/history/history.page').then((module) => module.HistoryPage),
  },
  {
    path: 'qc-alerts',
    loadComponent: () =>
      import('./features/qc-alerts/qc-alerts.page').then((module) => module.QcAlertsPage),
  },
  {
    path: 'reports',
    loadComponent: () =>
      import('./features/reports/reports.page').then((module) => module.ReportsPage),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./features/settings/settings.page').then((module) => module.SettingsPage),
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
