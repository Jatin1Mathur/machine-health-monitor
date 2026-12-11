import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { catchError, combineLatest, map, of, switchMap } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { Alert, AlertFilter } from '../../core/models';
import { NotificationService } from '../../core/notification.service';
import { COMPONENT_INFO } from '../../shared/labels';
import { StatusChip } from '../../shared/status-chip';

/** Maintenance alerts of all machines, filterable and sortable, with acknowledge. */
@Component({
  selector: 'app-alerts-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, MatCardModule, MatTableModule, MatSortModule, MatButtonModule, MatButtonToggleModule, MatProgressBarModule, StatusChip],
  template: `
    <section class="page">
      <header class="page-header">
        <div>
          <h1>Maintenance alerts</h1>
          <p>Raised when a component is not in its optimal state. Acknowledge once maintenance has it.</p>
        </div>
        <mat-button-toggle-group aria-label="Alert filter" [value]="filter()" (change)="filter.set($event.value)">
          <mat-button-toggle value="open">Open</mat-button-toggle>
          <mat-button-toggle value="acknowledged">Acknowledged</mat-button-toggle>
          <mat-button-toggle value="all">All</mat-button-toggle>
        </mat-button-toggle-group>
      </header>

      @if (loading()) {
        <mat-progress-bar mode="indeterminate" aria-label="Loading alerts" />
      }

      <mat-card appearance="outlined">
        <div class="table-wrap">
          <table mat-table [dataSource]="table" matSort aria-label="Alerts">
            <ng-container matColumnDef="severity">
              <th mat-header-cell *matHeaderCellDef mat-sort-header>Severity</th>
              <td mat-cell *matCellDef="let a"><app-status-chip [status]="a.severity" /></td>
            </ng-container>
            <ng-container matColumnDef="machineName">
              <th mat-header-cell *matHeaderCellDef mat-sort-header>Machine</th>
              <td mat-cell *matCellDef="let a"><a [routerLink]="['/machines', a.machineId]">{{ a.machineName }}</a></td>
            </ng-container>
            <ng-container matColumnDef="component">
              <th mat-header-cell *matHeaderCellDef mat-sort-header>Component</th>
              <td mat-cell *matCellDef="let a">{{ componentLabel(a) }}</td>
            </ng-container>
            <ng-container matColumnDef="message">
              <th mat-header-cell *matHeaderCellDef>Message</th>
              <td mat-cell *matCellDef="let a">{{ a.message }} <span class="muted">(cycle #{{ a.cycleNo }})</span></td>
            </ng-container>
            <ng-container matColumnDef="createdAt">
              <th mat-header-cell *matHeaderCellDef mat-sort-header>Raised</th>
              <td mat-cell *matCellDef="let a">{{ a.createdAt | date: 'dd.MM.yyyy HH:mm' }}</td>
            </ng-container>
            <ng-container matColumnDef="action">
              <th mat-header-cell *matHeaderCellDef><span class="cdk-visually-hidden">Action</span></th>
              <td mat-cell *matCellDef="let a">
                @if (!a.acknowledged) {
                  <button mat-stroked-button (click)="acknowledge(a)" [attr.aria-label]="'Acknowledge ' + a.message">Acknowledge</button>
                } @else {
                  <span class="muted">Acknowledged {{ a.acknowledgedAt | date: 'dd.MM. HH:mm' }}</span>
                }
              </td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="columns"></tr>
            <tr mat-row *matRowDef="let row; columns: columns" data-testid="alert-table-row"></tr>
            <tr class="mat-row" *matNoDataRow>
              <td class="mat-cell empty" [attr.colspan]="columns.length">{{ loading() ? '' : 'No alerts here.' }}</td>
            </tr>
          </table>
        </div>
      </mat-card>
    </section>
  `,
  styles: `
    .table-wrap { overflow-x: auto; }
    td a { color: var(--mat-sys-primary); font-weight: 500; text-decoration: none; }
    td a:hover { text-decoration: underline; }
    table { width: 100%; }
    .empty { padding: 24px 16px; color: var(--mat-sys-on-surface-variant); }
  `,
})
export class AlertsPage {
  private readonly api = inject(ApiService);
  private readonly notify = inject(NotificationService);

  readonly columns = ['severity', 'machineName', 'component', 'message', 'createdAt', 'action'];
  readonly filter = signal<AlertFilter>('open');
  private readonly reload = signal(0);
  readonly loading = signal(true);

  readonly table = new MatTableDataSource<Alert>([]);
  private readonly sort = viewChild(MatSort);

  private readonly alerts = toSignal(
    combineLatest([toObservable(this.filter), toObservable(this.reload)]).pipe(
      switchMap(([filter]) => {
        this.loading.set(true);
        return this.api.alerts(filter).pipe(catchError(() => of([] as Alert[])));
      }),
      map((alerts) => {
        this.loading.set(false);
        return alerts;
      }),
    ),
    { initialValue: [] },
  );

  constructor() {
    const severityRank = { critical: 0, warning: 1, ok: 2 };
    this.table.sortingDataAccessor = (a, col) =>
      col === 'severity' ? severityRank[a.severity] : col === 'createdAt' ? new Date(a.createdAt).getTime() : String(a[col as keyof Alert]);
    effect(() => (this.table.data = this.alerts()));
    effect(() => (this.table.sort = this.sort() ?? null));
  }

  componentLabel(alert: Alert): string {
    return COMPONENT_INFO[alert.component].label;
  }

  acknowledge(alert: Alert): void {
    this.api.acknowledgeAlert(alert.id).subscribe(() => {
      this.notify.success('Alert acknowledged');
      this.reload.update((n) => n + 1);
    });
  }
}
