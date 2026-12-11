import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NotificationService } from '../../core/notification.service';
import { MachineForm } from './machine-form';

describe('MachineForm', () => {
  const api = { createMachine: vi.fn() };
  const notify = { success: vi.fn(), error: vi.fn() };

  function create() {
    TestBed.configureTestingModule({
      imports: [MachineForm],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }, { provide: NotificationService, useValue: notify }],
    });
    const fixture = TestBed.createComponent(MachineForm);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    api.createMachine.mockReset();
    notify.success.mockReset();
  });

  it('does not call the API while the form is invalid and shows the errors', async () => {
    const fixture = create();
    fixture.componentInstance.form.setValue({ name: 'AB', line: '', location: 'Hall 1' });
    fixture.componentInstance.submit();
    await fixture.whenStable();

    expect(api.createMachine).not.toHaveBeenCalled();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('At least 3 characters');
    expect(text).toContain('Production line is required');
  });

  it('trims input, saves and opens the new machine', async () => {
    const fixture = create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    api.createMachine.mockReturnValue(of({ id: 12, name: 'Rig E', line: 'Line 3', location: 'Hall 5', createdAt: '' }));

    fixture.componentInstance.form.setValue({ name: '  Rig E ', line: 'Line 3', location: 'Hall 5' });
    fixture.componentInstance.form.markAsDirty();
    fixture.componentInstance.submit();

    expect(api.createMachine).toHaveBeenCalledWith({ name: 'Rig E', line: 'Line 3', location: 'Hall 5' });
    expect(navigate).toHaveBeenCalledWith(['/machines', 12]);
    expect(notify.success).toHaveBeenCalledWith('Rig E added');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('shows a duplicate name from the server on the name field', async () => {
    const fixture = create();
    api.createMachine.mockReturnValue(throwError(() => ({ status: 409, code: 'duplicate_machine', message: 'exists' })));

    fixture.componentInstance.form.setValue({ name: 'Rig A', line: 'Line 1', location: 'Hall 3' });
    fixture.componentInstance.submit();
    fixture.componentInstance.form.controls.name.markAsTouched();
    await fixture.whenStable();

    expect(fixture.componentInstance.form.controls.name.hasError('duplicate')).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('A machine with this name already exists');
  });

  it('reports unsaved changes only after the user typed something', () => {
    const fixture = create();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    fixture.componentInstance.form.controls.name.setValue('Rig');
    fixture.componentInstance.form.markAsDirty();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });
});
