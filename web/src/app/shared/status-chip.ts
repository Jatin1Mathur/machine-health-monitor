import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { MachineStatus } from '../core/models';

const LABELS: Record<MachineStatus, { text: string; icon: string }> = {
  ok: { text: 'OK', icon: 'check_circle' },
  warning: { text: 'Warning', icon: 'warning' },
  critical: { text: 'Critical', icon: 'error' },
  unknown: { text: 'No data', icon: 'help' },
};

/** Coloured status badge. Uses icon + text, not colour alone, so it stays readable for colour-blind users. */
@Component({
  selector: 'app-status-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="chip" [class]="'chip ' + status()" [attr.data-status]="status()">
      <span class="material-symbols-outlined" aria-hidden="true">{{ label().icon }}</span>
      {{ label().text }}
    </span>
  `,
  styles: `
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 10px 2px 6px;
      border-radius: 999px;
      font: var(--mat-sys-label-large);
      white-space: nowrap;
    }
    .chip .material-symbols-outlined { font-size: 18px; }
    .ok { color: var(--status-ok); background: var(--status-ok-bg); }
    .warning { color: var(--status-warning); background: var(--status-warning-bg); }
    .critical { color: var(--status-critical); background: var(--status-critical-bg); }
    .unknown { color: var(--status-unknown); background: var(--status-unknown-bg); }
  `,
})
export class StatusChip {
  readonly status = input.required<MachineStatus>();
  readonly label = computed(() => LABELS[this.status()]);
}
