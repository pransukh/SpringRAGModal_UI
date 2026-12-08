import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  map,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { environment } from '../../environment/environment';

export interface AuthenticatedUser {
  name: string;
  email: string;
  picture?: string;
}

interface CsrfTokenResponse {
  token: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private currentUserRequest?: Observable<AuthenticatedUser>;
  currentUser: AuthenticatedUser | null = null;

  signInWithGoogle(): void {
    window.location.assign(`${environment.apiBaseUrl}/oauth2/authorization/google`);
  }

  logout(): Observable<void> {
    return this.http
      .get<CsrfTokenResponse>(`${environment.apiBaseUrl}/csrf`, { withCredentials: true })
      .pipe(
        switchMap(({ token }) =>
          this.http.post<void>(`${environment.apiBaseUrl}/logout`, null, {
            withCredentials: true,
            headers: { 'X-XSRF-TOKEN': token },
          }),
        ),
        tap(() => {
          this.currentUser = null;
          this.currentUserRequest = undefined;
        }),
      );
  }

  getCurrentUser(forceRefresh = false): Observable<AuthenticatedUser> {
    if (forceRefresh || !this.currentUserRequest) {
      this.currentUserRequest = this.http
        .get<unknown>(`${environment.apiBaseUrl}/user`, { withCredentials: true })
        .pipe(
          map((response) => this.toAuthenticatedUser(response)),
          tap((user) => (this.currentUser = user)),
          catchError((error: unknown) => {
            this.currentUser = null;
            this.currentUserRequest = undefined;
            return throwError(() => error);
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
    }

    return this.currentUserRequest;
  }

  private toAuthenticatedUser(response: unknown): AuthenticatedUser {
    if (!response || typeof response !== 'object') {
      throw new Error('The profile endpoint returned an invalid user.');
    }

    const profile = response as Record<string, unknown>;
    const attributes =
      profile['attributes'] && typeof profile['attributes'] === 'object'
        ? (profile['attributes'] as Record<string, unknown>)
        : profile;
    const name = attributes['name'];
    const email = attributes['email'];
    const picture = attributes['picture'];

    if (typeof name !== 'string' || typeof email !== 'string') {
      throw new Error('The profile response must include the Google name and email.');
    }

    return {
      name,
      email,
      ...(typeof picture === 'string' ? { picture } : {}),
    };
  }
}
