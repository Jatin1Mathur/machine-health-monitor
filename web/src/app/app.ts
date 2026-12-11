import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, of, switchMap, timer } from 'rxjs';
import { ApiService } from './core/api.service';
import type { ApiHealth } from './core/models';

/** App shell: toolbar with navigation and a live status of the backend services. */
@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatToolbarModule, MatButtonModule, MatTooltipModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly api = inject(ApiService);

  readonly health = toSignal(
    timer(0, 30_000).pipe(
      switchMap(() => this.api.health().pipe(catchError(() => of<ApiHealth>({ status: 'down', database: false, mlService: false })))),
    ),
  );

  readonly healthText = computed(() => {
    const h = this.health();
    if (!h) return 'Checking…';
    if (h.status === 'ok') return 'All systems running';
    if (h.status === 'degraded') return 'ML service unavailable – cycles stored without prediction';
    return 'Backend unavailable';
  });
}
