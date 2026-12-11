import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { MachineOverview } from '../../core/models';
import { MachineList } from './machine-list';

const machine = (id: number, name: string, status: MachineOverview['status'], line = 'Line 1', openAlerts = 0): MachineOverview => ({
  id, name, line, location: 'Hall', createdAt: '', status, lastCycleAt: null, cycleCount: 10, openAlerts,
});

describe('MachineList', () => {
  async function create(machines: MachineOverview[]) {
    TestBed.configureTestingModule({
      imports: [MachineList],
      providers: [provideRouter([]), { provide: ApiService, useValue: { machines: () => of(machines) } }],
    });
    const fixture = TestBed.createComponent(MachineList);
    await fixture.whenStable();
    return fixture;
  }

  it('puts critical machines first', async () => {
    const fixture = await create([machine(1, 'Rig A', 'ok'), machine(2, 'Rig B', 'critical'), machine(3, 'Rig C', 'warning')]);
    expect(fixture.componentInstance.visible().map((m) => m.name)).toEqual(['Rig B', 'Rig C', 'Rig A']);
  });

  it('counts machines per status and all open alerts', async () => {
    const fixture = await create([machine(1, 'A', 'ok'), machine(2, 'B', 'critical', 'Line 1', 3), machine(3, 'C', 'critical', 'Line 2', 2)]);
    expect(fixture.componentInstance.summary()).toEqual({ total: 3, ok: 1, warning: 0, critical: 2, openAlerts: 5 });
  });

  it('filters by production line', async () => {
    const fixture = await create([machine(1, 'A', 'ok', 'Line 1'), machine(2, 'B', 'ok', 'Line 2')]);
    fixture.componentInstance.lineFilter.set('Line 2');
    expect(fixture.componentInstance.visible().map((m) => m.name)).toEqual(['B']);
  });

  it('renders one card per machine', async () => {
    const fixture = await create([machine(1, 'A', 'ok'), machine(2, 'B', 'warning')]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[data-testid="machine-card"]').length).toBe(2);
  });

  it('shows an empty state when there are no machines', async () => {
    const fixture = await create([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No machines yet');
  });
});
