import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, Router, UrlTree } from '@angular/router';
import { firstValueFrom, isObservable, of, throwError } from 'rxjs';
import { ApiService } from './api.service';
import { machineExistsGuard, unsavedChangesGuard } from './guards';

describe('machineExistsGuard', () => {
  function run(id: string, machine: (id: number) => unknown) {
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: { machine } }] });
    const route = { paramMap: convertToParamMap({ id }) } as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(() => machineExistsGuard(route, {} as never));
    return isObservable(result) ? firstValueFrom(result) : Promise.resolve(result);
  }

  it('allows an existing machine', async () => {
    expect(await run('1', () => of({ id: 1 }))).toBe(true);
  });

  it('redirects to /not-found when the API answers 404', async () => {
    const result = await run('99', () => throwError(() => ({ status: 404 })));
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/not-found');
  });

  it('redirects an invalid id without calling the API', async () => {
    const machine = vi.fn();
    const result = await run('abc', machine);
    expect(result).toBeInstanceOf(UrlTree);
    expect(machine).not.toHaveBeenCalled();
  });
});

describe('unsavedChangesGuard', () => {
  const call = (dirty: boolean) =>
    TestBed.runInInjectionContext(() => unsavedChangesGuard({ hasUnsavedChanges: () => dirty }, {} as never, {} as never, {} as never));

  it('lets the user leave a clean form without asking', () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    expect(call(false)).toBe(true);
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('asks before leaving a form with changes', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(call(true)).toBe(false);
  });
});
