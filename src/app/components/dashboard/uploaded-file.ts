export type FileCategory = 'PDF' | 'Word' | 'Text';

export interface UploadCandidate {
  file: File;
  category: FileCategory;
}

export interface UploadedFile {
  id: string;
  name: string;
  category: FileCategory;
  embeddingStatus: 0 | 1 | 2 | 3;
}

export function getFileCategory(fileName: string): FileCategory | null {
  const extension = fileName.split('.').pop()?.toLowerCase();

  if (extension === 'pdf') return 'PDF';
  if (extension === 'doc' || extension === 'docx') return 'Word';
  if (extension === 'txt') return 'Text';
  return null;
}
