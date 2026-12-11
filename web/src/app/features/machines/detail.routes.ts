import { Routes } from '@angular/router';
import { provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { MachineDetail } from './machine-detail';

/**
 * Lazy routes of the machine detail page. Chart.js is registered here, so it is
 * only downloaded when someone opens a machine, not with the overview.
 */
export const detailRoutes: Routes = [
  { path: '', component: MachineDetail, providers: [provideCharts(withDefaultRegisterables())] },
];
