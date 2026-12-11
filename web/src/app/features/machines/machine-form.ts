import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ApiService } from '../../core/api.service';
import type { HasUnsavedChanges } from '../../core/guards';
import type { ApiError } from '../../core/models';
import { NotificationService } from '../../core/notification.service';

/** Reactive form to register a machine. Rules match the API's Zod schema. */
@Component({
  selector: 'app-machine-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MatCardModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './machine-form.html',
  styleUrl: './machine-form.scss',
})
export class MachineForm implements HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(60)]],
    line: ['', [Validators.required, Validators.maxLength(40)]],
    location: ['', [Validators.required, Validators.maxLength(60)]],
  });

  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  private saved = false;

  hasUnsavedChanges(): boolean {
    return this.form.dirty && !this.saved;
  }

  submit(): void {
    this.formError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const value = this.form.getRawValue();
    this.api
      .createMachine({ name: value.name.trim(), line: value.line.trim(), location: value.location.trim() })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (machine) => {
          this.saved = true;
          this.notify.success(`${machine.name} added`);
          this.router.navigate(['/machines', machine.id]);
        },
        error: (err: ApiError) => this.showServerError(err),
      });
  }

  /** Puts server-side errors next to the field they belong to. */
  private showServerError(err: ApiError): void {
    if (err.code === 'duplicate_machine') {
      this.form.controls.name.setErrors({ duplicate: true });
      return;
    }
    if (err.code === 'validation_failed' && err.details?.length) {
      for (const d of err.details) {
        const control = this.form.get(d.path);
        if (control) control.setErrors({ server: d.message });
      }
      return;
    }
    if (err.status > 0 && err.status < 500) this.formError.set(err.message);
  }
}
