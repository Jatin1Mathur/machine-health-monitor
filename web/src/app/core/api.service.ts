import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import type {
  Alert,
  AlertFilter,
  ApiHealth,
  Cycle,
  Machine,
  MachineOverview,
  NewMachine,
  Sensor,
} from './models';

/** Base URL of the REST API. '/api' is proxied to Node.js in dev (proxy.conf.json) and by Nginx in Docker. */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', { factory: () => '/api' });

/** Typed access to the Machine Health Monitor REST API. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL);

  /** The sensor list never changes at runtime: request it once and share it. */
  readonly sensors$: Observable<Sensor[]> = this.http
    .get<Sensor[]>(`${this.base}/sensors`)
    .pipe(shareReplay({ bufferSize: 1, refCount: false }));

  health(): Observable<ApiHealth> {
    return this.http.get<ApiHealth>(`${this.base}/health`);
  }

  machines(): Observable<MachineOverview[]> {
    return this.http.get<MachineOverview[]>(`${this.base}/machines`);
  }

  machine(id: number): Observable<Machine> {
    return this.http.get<Machine>(`${this.base}/machines/${id}`);
  }

  createMachine(body: NewMachine): Observable<Machine> {
    return this.http.post<Machine>(`${this.base}/machines`, body);
  }

  cycles(machineId: number, limit = 60): Observable<Cycle[]> {
    const params = new HttpParams().set('limit', limit);
    return this.http.get<Cycle[]>(`${this.base}/machines/${machineId}/cycles`, { params });
  }

  alerts(status: AlertFilter = 'open', machineId?: number): Observable<Alert[]> {
    let params = new HttpParams().set('status', status);
    if (machineId) params = params.set('machineId', machineId);
    return this.http.get<Alert[]>(`${this.base}/alerts`, { params });
  }

  acknowledgeAlert(id: number): Observable<Alert> {
    return this.http.patch<Alert>(`${this.base}/alerts/${id}/acknowledge`, {});
  }
}
