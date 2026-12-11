import { Routes } from '@angular/router';
import { machineExistsGuard, unsavedChangesGuard } from './core/guards';

/** Every page is lazy-loaded: the browser only downloads the code of the pages it opens. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'machines' },
  {
    path: 'machines',
    title: 'Overview · Machine Health Monitor',
    loadComponent: () => import('./features/machines/machine-list').then((m) => m.MachineList),
  },
  {
    path: 'machines/new',
    title: 'Add machine · Machine Health Monitor',
    loadComponent: () => import('./features/machines/machine-form').then((m) => m.MachineForm),
    canDeactivate: [unsavedChangesGuard],
  },
  {
    path: 'machines/:id',
    title: 'Machine · Machine Health Monitor',
    loadChildren: () => import('./features/machines/detail.routes').then((m) => m.detailRoutes),
    canActivate: [machineExistsGuard],
  },
  {
    path: 'alerts',
    title: 'Alerts · Machine Health Monitor',
    loadComponent: () => import('./features/alerts/alerts-page').then((m) => m.AlertsPage),
  },
  {
    path: 'not-found',
    title: 'Not found · Machine Health Monitor',
    loadComponent: () => import('./features/not-found').then((m) => m.NotFound),
  },
  { path: '**', redirectTo: 'not-found' },
];
