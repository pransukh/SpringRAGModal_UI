import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthenticatedUser, AuthService } from '../../app-config/auth.service';

@Component({
  standalone: true,
  selector: 'ht-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly user = signal<AuthenticatedUser | null>(null);
  readonly error = signal('');
  readonly loggingOut = signal(false);
  readonly logoutError = signal('');

  ngOnInit(): void {
    this.auth.getCurrentUser().subscribe({
      next: (user) => this.user.set(user),
      error: () => {
        this.error.set('Could not load your Google profile. Please sign in again.');
      },
    });
  }

  logout(): void {
    this.loggingOut.set(true);
    this.logoutError.set('');

    this.auth.logout().subscribe({
      next: () => {
        void this.router.navigate(['/']);
      },
      error: () => {
        this.loggingOut.set(false);
        this.logoutError.set('Could not sign out. Please try again.');
      },
    });
  }
}
