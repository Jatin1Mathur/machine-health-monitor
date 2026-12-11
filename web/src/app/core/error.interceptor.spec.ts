import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { errorInterceptor } from './error.interceptor';
import type { ApiError } from './models';
import { NotificationService } from './notification.service';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  const notify = { error: vi.fn(), success: vi.fn() };

  beforeEach(() => {
    notify.error.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: notify },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  function call(url = '/api/machines'): Promise<ApiError> {
    return new Promise((resolve) => http.get(url).subscribe({ error: resolve }));
  }

  it('passes the API error body through and does not toast 4xx', async () => {
    const result = call();
    backend.expectOne('/api/machines').flush(
      { error: { code: 'duplicate_machine', message: 'exists' } },
      { status: 409, statusText: 'Conflict' },
    );
    expect(await result).toEqual({ status: 409, code: 'duplicate_machine', message: 'exists', details: undefined });
    expect(notify.error).not.toHaveBeenCalled();
  });

  it('shows a message for server errors', async () => {
    const result = call();
    backend.expectOne('/api/machines').flush('boom', { status: 500, statusText: 'Server Error' });
    expect((await result).code).toBe('server_error');
    expect(notify.error).toHaveBeenCalledWith('The server had a problem. Please try again.');
  });

  it('turns a network failure into network_error', async () => {
    const result = call();
    backend.expectOne('/api/machines').error(new ProgressEvent('error'));
    expect((await result).code).toBe('network_error');
    expect(notify.error).toHaveBeenCalled();
  });

  it('stays silent for the background health check', async () => {
    const result = call('/api/health');
    backend.expectOne('/api/health').error(new ProgressEvent('error'));
    await result;
    expect(notify.error).not.toHaveBeenCalled();
  });
});
