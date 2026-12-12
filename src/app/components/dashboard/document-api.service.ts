import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, switchMap } from 'rxjs';
import { ChatRequest, ChatResponse } from './chat';
import { UploadCandidate, UploadedFile } from './uploaded-file';
import { environment } from '../../../environment/environment';

interface CsrfTokenResponse {
  token: string;
}

@Injectable({ providedIn: 'root' })
export class DocumentApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/api`;

  uploadFile(workspaceId: string, candidate: UploadCandidate): Observable<HttpEvent<UploadedFile[]>> {
    const formData = new FormData();
    formData.append('files', candidate.file, candidate.file.name);

    const params = new HttpParams().set('workspaceId', workspaceId);
    return this.withCsrfToken((token) =>
      this.http.post<UploadedFile[]>(`${this.apiUrl}/documents`, formData, {
        params,
        withCredentials: true,
        headers: { 'X-XSRF-TOKEN': token },
        reportProgress: true,
        observe: 'events',
      }),
    );
  }

  embedDocument(workspaceId: string, documentId: string): Observable<UploadedFile> {
    const params = new HttpParams().set('workspaceId', workspaceId);
    return this.withCsrfToken((token) =>
      this.http.post<UploadedFile>(
        `${this.apiUrl}/documents/${encodeURIComponent(documentId)}/embed`,
        null,
        {
          params,
          withCredentials: true,
          headers: { 'X-XSRF-TOKEN': token },
        },
      ),
    );
  }

  getDocuments(workspaceId: string): Observable<UploadedFile[]> {
    return this.http.get<UploadedFile[]>(`${this.apiUrl}/documents`, {
      params: new HttpParams().set('workspaceId', workspaceId),
      withCredentials: true,
    });
  }

  deleteDocument(workspaceId: string, documentId: string): Observable<void> {
    const params = new HttpParams().set('workspaceId', workspaceId);
    return this.withCsrfToken((token) =>
      this.http.delete<void>(`${this.apiUrl}/documents/${encodeURIComponent(documentId)}`, {
        params,
        withCredentials: true,
        headers: { 'X-XSRF-TOKEN': token },
      }),
    );
  }

  chat(request: ChatRequest): Observable<ChatResponse> {
    return this.withCsrfToken((token) =>
      this.http.post<ChatResponse>(`${this.apiUrl}/chat`, request, {
        withCredentials: true,
        headers: { 'X-XSRF-TOKEN': token },
      }),
    );
  }

  private withCsrfToken<T>(request: (token: string) => Observable<T>): Observable<T> {
    return this.http
      .get<CsrfTokenResponse>(`${environment.apiBaseUrl}/csrf`, { withCredentials: true })
      .pipe(switchMap(({ token }) => request(token)));
  }
}
