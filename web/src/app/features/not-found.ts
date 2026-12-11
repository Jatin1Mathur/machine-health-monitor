import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatButtonModule],
  template: `
    <section class="page center-state">
      <span class="material-symbols-outlined" style="font-size: 56px">search_off</span>
      <h1>Page not found</h1>
      <p>The page or machine you are looking for does not exist.</p>
      <a mat-flat-button routerLink="/machines">Back to overview</a>
    </section>
  `,
})
export class NotFound {}
