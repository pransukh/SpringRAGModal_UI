export type ApiKeyProvider = 'openai' | 'xai' | 'anthropic' | 'google' | 'other';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatSource {
  id: string;
  name: string;
  excerpt: string;
}

export interface ChatRequest {
  workspaceId: string;
  provider: ApiKeyProvider;
  apiKey: string;
  question: string;
  history: ChatTurn[];
}

export interface ChatResponse {
  answer: string;
  provider: ApiKeyProvider;
  model: string | null;
  sources: ChatSource[];
}
