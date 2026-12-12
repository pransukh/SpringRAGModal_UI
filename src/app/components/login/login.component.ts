import { Component, inject } from '@angular/core';
import { AuthService } from '../../app-config/auth.service';

@Component({
  standalone: true,
  selector: 'ht-login',
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly auth = inject(AuthService);

  signIn(): void {
    this.auth.signInWithGoogle();
  }
}
