import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import type { ChartConfiguration } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import type { Cycle, HealthStatus, Sensor } from '../../core/models';

const STATUS_COLOR: Record<HealthStatus | 'none', string> = {
  ok: '#1e7d32',
  warning: '#e8a317',
  critical: '#b3261e',
  none: '#9aa0a6',
};

/**
 * Trend of one sensor over the recent cycles: mean as a line, min-max as a
 * shaded band, each point coloured by the predicted machine status.
 */
@Component({
  selector: 'app-sensor-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BaseChartDirective, MatFormFieldModule, MatSelectModule],
  template: `
    <div class="chart-head">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Sensor</mat-label>
        <mat-select [value]="selected()" (selectionChange)="selected.set($event.value)" data-testid="sensor-select">
          @for (s of sensors(); track s.name) {
            <mat-option [value]="s.name">{{ s.name }} · {{ s.label }} ({{ s.unit }})</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <div class="legend" aria-hidden="true">
        <span><i class="dot ok"></i>OK</span>
        <span><i class="dot warning"></i>Warning</span>
        <span><i class="dot critical"></i>Critical</span>
      </div>
    </div>
    @if (chartData().labels?.length) {
      <div class="canvas-wrap">
        <canvas baseChart type="line" [data]="chartData()" [options]="options()" role="img" [attr.aria-label]="ariaLabel()"></canvas>
      </div>
    } @else {
      <p class="muted">No cycles recorded yet.</p>
    }
  `,
  styles: `
    .chart-head { margin-top: 12px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 8px; }
    mat-form-field { min-width: 280px; }
    .legend { display: flex; gap: 14px; font: var(--mat-sys-label-medium); color: var(--mat-sys-on-surface-variant); }
    .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 6px; }
    .dot.ok { background: #1e7d32; } .dot.warning { background: #e8a317; } .dot.critical { background: #b3261e; }
    .canvas-wrap { position: relative; height: 300px; }
  `,
})
export class SensorChart {
  readonly cycles = input.required<Cycle[]>();
  readonly sensors = input.required<Sensor[]>();
  /** Sensor shown first; the user can switch, and a new default resets the choice. */
  readonly initialSensor = input('PS1');
  readonly selected = linkedSignal(() => this.initialSensor());

  private readonly sensor = computed(() => this.sensors().find((s) => s.name === this.selected()));

  /** Oldest cycle first, so time runs left to right. */
  private readonly ordered = computed(() => [...this.cycles()].reverse());

  readonly ariaLabel = computed(() => `Trend of ${this.sensor()?.label ?? this.selected()} over the last ${this.cycles().length} cycles`);

  readonly chartData = computed<ChartConfiguration<'line'>['data']>(() => {
    const name = this.selected();
    const cycles = this.ordered();
    const pointColors = cycles.map((c) => STATUS_COLOR[c.prediction?.overallStatus ?? 'none']);
    return {
      labels: cycles.map((c) => `#${c.cycleNo}`),
      datasets: [
        {
          label: 'Max',
          data: cycles.map((c) => c.sensors[name]?.max ?? null),
          borderWidth: 0,
          pointRadius: 0,
          backgroundColor: 'rgba(66, 133, 244, 0.12)',
          fill: '+1',
        },
        {
          label: 'Min',
          data: cycles.map((c) => c.sensors[name]?.min ?? null),
          borderWidth: 0,
          pointRadius: 0,
          fill: false,
        },
        {
          label: 'Mean',
          data: cycles.map((c) => c.sensors[name]?.mean ?? null),
          borderColor: '#1a73e8',
          borderWidth: 2,
          tension: 0.25,
          pointRadius: 3,
          pointBackgroundColor: pointColors,
          pointBorderColor: pointColors,
          fill: false,
        },
      ],
    };
  });

  readonly options = computed<ChartConfiguration<'line'>['options']>(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y} ${this.sensor()?.unit ?? ''}`,
        },
      },
    },
    scales: {
      x: { title: { display: true, text: 'Cycle' }, ticks: { maxTicksLimit: 12 } },
      y: { title: { display: true, text: this.sensor()?.unit ?? '' } },
    },
  }));
}
