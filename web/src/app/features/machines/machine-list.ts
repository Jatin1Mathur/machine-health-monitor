import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, switchMap, timer } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { MachineOverview, MachineStatus } from '../../core/models';
import { RelativeTimePipe } from '../../shared/relative-time.pipe';
import { StatusChip } from '../../shared/status-chip';

/** Refresh interval of the shop-floor overview. */
export const REFRESH_MS = 30_000;

type LoadState = { loading: true } | { loading: false; error: string } | { loading: false; machines: MachineOverview[] };

const ORDER: Record<MachineStatus, number> = { critical: 0, warning: 1, unknown: 2, ok: 3 };

@Component({
  selector: 'app-machine-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatCardModule, MatButtonModule, MatButtonToggleModule, MatProgressBarModule, StatusChip, RelativeTimePipe],
  templateUrl: './machine-list.html',
  styleUrl: './machine-list.scss',
})
export class MachineList {
  private readonly api = inject(ApiService);

  /** Polls the API every 30 s; a failed poll shows an error but the next one retries. */
  private readonly state = toSignal(
    timer(0, REFRESH_MS).pipe(
      switchMap(() =>
        this.api.machines().pipe(
          map((machines): LoadState => ({ loading: false, machines })),
          catchError((err) => of<LoadState>({ loading: false, error: err?.message ?? 'Could not load machines' })),
        ),
      ),
      startWith<LoadState>({ loading: true }),
    ),
    { requireSync: true },
  );

  readonly lineFilter = signal<string>('all');

  readonly loading = computed(() => this.state().loading);
  readonly error = computed(() => {
    const s = this.state();
    return 'error' in s ? s.error : null;
  });
  readonly machines = computed(() => {
    const s = this.state();
    return 'machines' in s ? s.machines : [];
  });
  readonly lines = computed(() => [...new Set(this.machines().map((m) => m.line))].sort());

  /** Worst machines first, so problems are at the top of the screen. */
  readonly visible = computed(() =>
    this.machines()
      .filter((m) => this.lineFilter() === 'all' || m.line === this.lineFilter())
      .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name)),
  );

  readonly summary = computed(() => {
    const ms = this.machines();
    const count = (s: MachineStatus) => ms.filter((m) => m.status === s).length;
    return {
      total: ms.length,
      ok: count('ok'),
      warning: count('warning'),
      critical: count('critical'),
      openAlerts: ms.reduce((sum, m) => sum + m.openAlerts, 0),
    };
  });
}
