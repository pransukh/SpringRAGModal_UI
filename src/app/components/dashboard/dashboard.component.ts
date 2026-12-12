import { CommonModule } from '@angular/common';
import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, HostListener, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { EMPTY, catchError, concatMap, finalize, from, tap } from 'rxjs';
import { AuthenticatedUser, AuthService } from '../../app-config/auth.service';
import { ApiKeyProvider, ChatSource, ChatTurn } from './chat';
import { DocumentApiService } from './document-api.service';
import { FileCategory, UploadCandidate, UploadedFile, getFileCategory } from './uploaded-file';

interface ChatDisplayMessage extends ChatTurn {
role: any;
content: any;
  sources?: ChatSource[];
}

interface FileLane {
  category: FileCategory;
  description: string;
  accent: string;
}

interface UploadTask {
  id: string;
  candidate: UploadCandidate;
  progress: number;
  status: 'queued' | 'uploading' | 'complete' | 'failed';
  error?: string;
}

@Component({
  standalone: true,
  selector: 'ht-dashboard',
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  @ViewChild('profileMenu') private profileMenu?: ElementRef<HTMLDetailsElement>;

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
    this.loadDocuments();
  }

  logout(event?: MouseEvent): void {
    event?.stopPropagation();
    if (this.profileMenu) {
      this.profileMenu.nativeElement.open = false;
    }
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

  @HostListener('document:click', ['$event'])
  closeProfileMenuOnOutsideClick(event: MouseEvent): void {
    const menu = this.profileMenu?.nativeElement;
    if (menu && event.target instanceof Node && !menu.contains(event.target)) {
      menu.open = false;
    }
  }

  private readonly documentApi = inject(DocumentApiService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly workspaceId = this.getOrCreateWorkspaceId();

  readonly lanes: readonly FileLane[] = [
    { category: 'PDF', description: 'PDF documents', accent: 'bg-rose-50 text-rose-600' },
    { category: 'Word', description: 'Word documents', accent: 'bg-blue-50 text-blue-600' },
    { category: 'Text', description: 'Plain text files', accent: 'bg-emerald-50 text-emerald-600' }
  ];

  uploadTasks: UploadTask[] = [];
  uploadedFiles: UploadedFile[] = [];
  deletingDocumentIds = new Set<string>();
  isDragging = false;
  readonly isUploading = signal(false);
  readonly isEmbedding = signal(false);
  embeddingTotal = 0;
  embeddingCompleted = 0;
  embeddingError = '';
  successMessage = '';
  errorMessage = '';
  apiProvider: ApiKeyProvider | '' = '';
  apiKey = '';
  chatQuestion = '';
  chatMessages: ChatDisplayMessage[] = [];
  chatError = '';
  isSendingMessage = false;

  get totalUploaded(): number {
    return this.uploadedFiles.length;
  }

  get pendingUploadCount(): number {
    return this.uploadTasks.filter((task) => task.status === 'queued' || task.status === 'failed').length;
  }

  get embeddableFiles(): UploadedFile[] {
    return this.uploadedFiles.filter((file) => file.embeddingStatus === 0 || file.embeddingStatus === 3);
  }

  get hasEmbeddingInProgress(): boolean {
    return this.uploadedFiles.some((file) => file.embeddingStatus === 2);
  }

  get embeddingProgressPercent(): number {
    return this.embeddingTotal === 0
      ? 0
      : Math.round((this.embeddingCompleted / this.embeddingTotal) * 100);
  }

  get canSendMessage(): boolean {
    return this.totalUploaded > 0
      && this.apiProvider !== ''
      && this.apiKey.trim().length > 0
      && !this.isSendingMessage;
  }

  private loadDocuments(): void {
    this.documentApi.getDocuments(this.workspaceId).subscribe({
      next: (files) => {
        this.uploadedFiles = files;
        this.changeDetectorRef.markForCheck();
      },
      error: (error: unknown) => {
        this.errorMessage = this.getErrorMessage(error, 'Could not load documents. Check that the backend is running.');
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  countFor(category: FileCategory): number {
    return this.uploadedFiles.filter((file) => file.category === category).length;
  }

  filesFor(category: FileCategory): UploadedFile[] {
    return this.uploadedFiles.filter((file) => file.category === category);
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(input.files);
    input.value = '';
  }

  onMobileFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(input.files);
    input.value = '';
    if (this.pendingUploadCount > 0) {
      this.uploadSelectedFiles(this.errorMessage);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging = false;
    this.addFiles(event.dataTransfer?.files ?? null);
  }

  removeSelectedFile(index: number): void {
    if (this.isUploading()) return;
    this.uploadTasks = this.uploadTasks.filter((_, fileIndex) => fileIndex !== index);
  }

  deleteUploadedFile(file: UploadedFile): void {
    if (this.deletingDocumentIds.has(file.id) || file.embeddingStatus === 2) return;

    this.errorMessage = '';
    this.successMessage = '';
    this.deletingDocumentIds.add(file.id);

    this.documentApi.deleteDocument(this.workspaceId, file.id)
      .pipe(finalize(() => {
        this.deletingDocumentIds.delete(file.id);
        this.changeDetectorRef.markForCheck();
      }))
      .subscribe({
        next: () => {
          this.uploadedFiles = this.uploadedFiles.filter((uploadedFile) => uploadedFile.id !== file.id);
          this.successMessage = `${file.name} deleted successfully.`;
          this.changeDetectorRef.markForCheck();
        },
        error: (error: unknown) => {
          this.errorMessage = this.getErrorMessage(error, `Could not delete ${file.name}.`);
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  uploadSelectedFiles(existingError = ''): void {
    const tasks = this.uploadTasks.filter((task) => task.status === 'queued' || task.status === 'failed');
    if (tasks.length === 0 || this.isUploading()) return;

    this.isUploading.set(true);
    this.successMessage = '';
    this.errorMessage = existingError;
    let completedUploads = 0;

    from(tasks)
      .pipe(
        concatMap((task) => {
          task.status = 'uploading';
          task.progress = 0;
          task.error = undefined;
          this.changeDetectorRef.markForCheck();

          return this.documentApi.uploadFile(this.workspaceId, task.candidate).pipe(
            tap((event) => {
              if (event.type === HttpEventType.UploadProgress) {
                const total = event.total ?? task.candidate.file.size;
                task.progress = Math.min(100, Math.round((event.loaded / total) * 100));
              } else if (event.type === HttpEventType.Response) {
                const documents = event.body;
                if (!documents || documents.length !== 1) {
                  throw new Error('The upload response did not contain exactly one document.');
                }
                task.status = 'complete';
                task.progress = 100;
                this.uploadedFiles = [documents[0], ...this.uploadedFiles];
                completedUploads += 1;
              }
              this.changeDetectorRef.markForCheck();
            }),
            catchError((error: unknown) => {
              task.status = 'failed';
              task.error = this.getErrorMessage(error, `Could not upload ${task.candidate.file.name}.`);
              this.errorMessage = task.error;
              this.changeDetectorRef.markForCheck();
              return EMPTY;
            }),
          );
        }),
        finalize(() => {
          this.isUploading.set(false);
          this.uploadTasks = this.uploadTasks.filter((task) => task.status !== 'complete');
          if (completedUploads > 0) {
            this.successMessage = completedUploads === 1
              ? 'File uploaded successfully.'
              : `${completedUploads} files uploaded successfully.`;
          }
          this.changeDetectorRef.markForCheck();
        }),
      )
      .subscribe();
  }

  embedDocuments(): void {
    const documents = this.embeddableFiles;
    if (
      documents.length === 0
      || this.isEmbedding()
      || this.isUploading()
      || this.hasEmbeddingInProgress
    ) {
      return;
    }

    this.isEmbedding.set(true);
    this.embeddingError = '';
    this.embeddingTotal = documents.length;
    this.embeddingCompleted = 0;

    from(documents)
      .pipe(
        concatMap((file) => {
          this.setEmbeddingStatus(file.id, 2);
          this.changeDetectorRef.markForCheck();

          return this.documentApi.embedDocument(this.workspaceId, file.id).pipe(
            tap((embeddedFile) => {
              this.replaceUploadedFile(embeddedFile);
              this.embeddingCompleted += 1;
              this.changeDetectorRef.markForCheck();
            }),
            catchError((error: unknown) => {
              this.setEmbeddingStatus(file.id, 3);
              this.embeddingCompleted += 1;
              this.embeddingError = this.getErrorMessage(error, `Could not embed ${file.name}.`);
              this.changeDetectorRef.markForCheck();
              return EMPTY;
            }),
          );
        }),
        finalize(() => {
          this.isEmbedding.set(false);
          this.loadDocuments();
          this.changeDetectorRef.markForCheck();
        }),
      )
      .subscribe();
  }

  private replaceUploadedFile(updatedFile: UploadedFile): void {
    this.uploadedFiles = this.uploadedFiles.map((file) =>
      file.id === updatedFile.id ? updatedFile : file);
  }

  private setEmbeddingStatus(documentId: string, embeddingStatus: UploadedFile['embeddingStatus']): void {
    this.uploadedFiles = this.uploadedFiles.map((file) =>
      file.id === documentId ? { ...file, embeddingStatus } : file);
  }

  sendMessage(): void {
    const question = this.chatQuestion.trim();
    if (!question || !this.canSendMessage || this.apiProvider === '') return;

    const history: ChatTurn[] = this.chatMessages.slice(-24).map(({ role, content }) => ({ role, content }));
    this.chatMessages = [...this.chatMessages, { role: 'user', content: question }];
    this.chatError = '';
    this.isSendingMessage = true;

    this.documentApi.chat({
      workspaceId: this.workspaceId,
      provider: this.apiProvider,
      apiKey: this.apiKey,
      question,
      history
    })
      .pipe(finalize(() => {
        this.isSendingMessage = false;
        this.changeDetectorRef.markForCheck();
      }))
      .subscribe({
        next: (response) => {
          this.chatMessages = [...this.chatMessages, {
            role: 'assistant',
            content: response.answer,
            sources: response.sources
          }];
          this.chatQuestion = '';
          this.changeDetectorRef.markForCheck();
        },
        error: (error: unknown) => {
          this.chatMessages = this.chatMessages.slice(0, -1);
          this.chatError = this.getErrorMessage(error, 'Could not get an answer. Check your API key and try again.');
          this.changeDetectorRef.markForCheck();
        }
      });
  }

  private addFiles(fileList: FileList | null): void {
    if (!fileList?.length) return;

    const validFiles: UploadCandidate[] = [];
    const unsupportedNames: string[] = [];

    for (const file of Array.from(fileList)) {
      const category = getFileCategory(file.name);
      if (category) {
        validFiles.push({ file, category });
      } else {
        unsupportedNames.push(file.name);
      }
    }

    this.uploadTasks = [
      ...this.uploadTasks,
      ...validFiles.map((candidate) => ({
        id: crypto.randomUUID(),
        candidate,
        progress: 0,
        status: 'queued' as const,
      })),
    ];
    this.successMessage = '';
    this.errorMessage = unsupportedNames.length
      ? `Unsupported file${unsupportedNames.length === 1 ? '' : 's'}: ${unsupportedNames.join(', ')}. Choose PDF, Word, or TXT files.`
      : '';
  }

  private getOrCreateWorkspaceId(): string {
    const storageKey = 'rag-online-workspace-id';
    const storedId = window.localStorage.getItem(storageKey);
    if (storedId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storedId)) {
      return storedId;
    }

    const workspaceId = crypto.randomUUID();
    window.localStorage.setItem(storageKey, workspaceId);
    return workspaceId;
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { error?: unknown } | null;
      if (body && typeof body.error === 'string') return body.error;
      if (error.status === 0) return 'Could not connect to the backend. Start the Spring Boot server and try again.';
    }
    return fallback;
  }
}
