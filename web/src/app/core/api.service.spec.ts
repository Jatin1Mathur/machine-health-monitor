import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiService } from './api.service';

describe('ApiService', () => {
  let api: ApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads machines from /api/machines', () => {
    let result: unknown;
    api.machines().subscribe((m) => (result = m));
    http.expectOne({ method: 'GET', url: '/api/machines' }).flush([{ id: 1, name: 'Rig A' }]);
    expect(result).toEqual([{ id: 1, name: 'Rig A' }]);
  });

  it('sends the cycle limit as a query parameter', () => {
    api.cycles(3, 25).subscribe();
    const req = http.expectOne((r) => r.url === '/api/machines/3/cycles');
    expect(req.request.params.get('limit')).toBe('25');
    req.flush([]);
  });

  it('filters alerts by status and machine', () => {
    api.alerts('acknowledged', 7).subscribe();
    const req = http.expectOne((r) => r.url === '/api/alerts');
    expect(req.request.params.get('status')).toBe('acknowledged');
    expect(req.request.params.get('machineId')).toBe('7');
    req.flush([]);
  });

  it('acknowledges an alert with PATCH', () => {
    api.acknowledgeAlert(5).subscribe();
    http.expectOne({ method: 'PATCH', url: '/api/alerts/5/acknowledge' }).flush({});
  });

  it('requests the sensor list only once and shares it', () => {
    api.sensors$.subscribe();
    api.sensors$.subscribe();
    http.expectOne('/api/sensors').flush([]);
  });
});
