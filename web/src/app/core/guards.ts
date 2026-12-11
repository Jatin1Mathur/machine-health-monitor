import { inject } from '@angular/core';
import { CanActivateFn, CanDeactivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ApiService } from './api.service';

/**
 * Only opens /machines/:id for a machine that exists; otherwise redirects to
 * the not-found page instead of showing an empty detail page.
 */
export const machineExistsGuard: CanActivateFn = (route) => {
  const api = inject(ApiService);
  const router = inject(Router);
  const id = Number(route.paramMap.get('id'));

  if (!Number.isInteger(id) || id < 1) return router.parseUrl('/not-found');
  return api.machine(id).pipe(
    map(() => true),
    catchError(() => of(router.parseUrl('/not-found'))),
  );
};

/** A page with a form implements this so the guard can ask before unsaved input is lost. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  !component.hasUnsavedChanges() || confirm('You have unsaved changes. Leave this page?');
