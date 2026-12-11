import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import type { ApiError } from './models';
import { NotificationService } from './notification.service';

/**
 * Turns every failed HTTP call into one ApiError shape and shows a message
 * for problems the user cannot fix in a form (network down, server error).
 * 4xx errors are left to the component, e.g. to show them next to a form field.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notify = inject(NotificationService);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse)) return throwError(() => err);

      const apiError = toApiError(err);
      // The health check polls in the background; its failures are shown in the toolbar instead.
      const silent = req.url.endsWith('/health');
      if (!silent && (err.status === 0 || err.status >= 500)) {
        notify.error(apiError.message);
      }
      return throwError(() => apiError);
    }),
  );
};

export function toApiError(err: HttpErrorResponse): ApiError {
  if (err.status === 0) {
    return { status: 0, code: 'network_error', message: 'Cannot reach the server. Check your connection.' };
  }
  const body = err.error?.error;
  if (body?.code && body?.message) {
    return { status: err.status, code: body.code, message: body.message, details: body.details };
  }
  return {
    status: err.status,
    code: err.status >= 500 ? 'server_error' : 'http_error',
    message: err.status >= 500 ? 'The server had a problem. Please try again.' : `Request failed (${err.status})`,
  };
}
