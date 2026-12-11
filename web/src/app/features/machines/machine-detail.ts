import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { COMPONENTS, type Alert, type ComponentName, type Cycle, type Machine } from '../../core/models';
import { NotificationService } from '../../core/notification.service';
import { COMPONENT_INFO } from '../../shared/labels';
import { RelativeTimePipe } from '../../shared/relative-time.pipe';
import { StatusChip } from '../../shared/status-chip';
import { SensorChart } from './sensor-chart';

/** Sensor that best shows the condition of each component. */
const KEY_SENSOR: Record<ComponentName, string> = { cooler: 'CE', valve: 'PS1', pump: 'FS1', accumulator: 'PS2' };

interface DetailData {
  machine: Machine;
  cycles: Cycle[];
  alerts: Alert[];
}

/** One machine: component health, sensor trends, recent cycles and its open alerts. */
@Component({
  selector: 'app-machine-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, DatePipe, DecimalPipe, PercentPipe, MatCardModule, MatButtonModule, MatTableModule, MatSortModule,
    MatPaginatorModule, MatProgressBarModule, MatTooltipModule, StatusChip, RelativeTimePipe, SensorChart,
  ],
  templateUrl: './machine-detail.html',
  styleUrl: './machine-detail.scss',
})
export class MachineDetail {
  private readonly api = inject(ApiService);
  private readonly notify = inject(NotificationService);

  /** Route parameter :id, bound by withComponentInputBinding() (inherited from the parent route). */
  readonly id = input.required<string>();
  private readonly reload = signal(0);

  readonly components = COMPONENTS;
  readonly info = COMPONENT_INFO;
  readonly sensors = toSignal(this.api.sensors$, { initialValue: [] });

  /** Machine, cycles and alerts load in parallel and reload together. */
  readonly data = toSignal(
    combineLatest([toObservable(this.id), toObservable(this.reload)]).pipe(
      switchMap(([id]) =>
        combineLatest({
          machine: this.api.machine(+id),
          cycles: this.api.cycles(+id, 60),
          alerts: this.api.alerts('open', +id),
        }).pipe(
          map((d): DetailData | 'error' => d),
          catchError(() => of('error' as const)),
        ),
      ),
    ),
  );

  readonly loaded = computed(() => {
    const d = this.data();
    return d && d !== 'error' ? d : null;
  });
  readonly failed = computed(() => this.data() === 'error');

  /** Newest cycle that has a prediction (the ML service may have been down for the newest). */
  readonly latest = computed(() => this.loaded()?.cycles.find((c) => c.prediction) ?? null);
  readonly status = computed(() => this.latest()?.prediction?.overallStatus ?? 'unknown');

  /** Open the chart on the sensor that explains the worst component (e.g. flow for a leaking pump). */
  readonly focusSensor = computed(() => {
    const p = this.latest()?.prediction;
    if (!p) return 'PS1';
    const rank = { critical: 2, warning: 1, ok: 0 };
    const worst = [...COMPONENTS].sort((a, b) => rank[p.components[b].status] - rank[p.components[a].status])[0];
    return rank[p.components[worst].status] > 0 ? KEY_SENSOR[worst] : 'PS1';
  });

  readonly columns = ['cycleNo', 'recordedAt', 'overall', 'cooler', 'valve', 'pump', 'accumulator', 'latency'];
  readonly table = new MatTableDataSource<Cycle>([]);
  private readonly sort = viewChild(MatSort);
  private readonly paginator = viewChild(MatPaginator);

  constructor() {
    this.table.sortingDataAccessor = (c, col) => {
      if (col === 'recordedAt') return new Date(c.recordedAt).getTime();
      if (col === 'cycleNo') return c.cycleNo;
      if (col === 'latency') return c.prediction?.modelLatencyMs ?? -1;
      return c.prediction?.overallStatus ?? '';
    };
    effect(() => {
      this.table.data = this.loaded()?.cycles ?? [];
    });
    effect(() => {
      this.table.sort = this.sort() ?? null;
      this.table.paginator = this.paginator() ?? null;
    });
  }

  conditionOf(component: ComponentName) {
    return this.latest()?.prediction?.components[component] ?? null;
  }

  acknowledge(alert: Alert): void {
    this.api.acknowledgeAlert(alert.id).subscribe(() => {
      this.notify.success('Alert acknowledged');
      this.reload.update((n) => n + 1);
    });
  }

  refresh(): void {
    this.reload.update((n) => n + 1);
  }
}
