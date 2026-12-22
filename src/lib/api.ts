import type {
  AssistantMode,
  ExplanationDepth,
  GroundedSource,
  ModelId,
  ThinkingLevel,
} from './types';

export interface OutgoingMessagePayload {
  role: 'user' | 'assistant';
  content: string;
  attachments?: Array<{
    name: string;
    mimeType: string;
    data: string;
  }>;
}

export interface StreamHandlers {
  onText: (chunk: string) => void;
  onThought: (chunk: string) => void;
  onSources: (sources: GroundedSource[]) => void;
  onError: (message: string) => void;
  onDone: () => void;
}

export async function streamChatCompletion(
  params: {
    messages: OutgoingMessagePayload[];
    model: ModelId;
    thinkingLevel: ThinkingLevel;
    useWebSearch: boolean;
    customInstructions: string;
    assistantMode?: AssistantMode;
    depth?: ExplanationDepth;
  },
  handlers: StreamHandlers,
  signal: AbortSignal
): Promise<void> {
  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      handlers.onDone();
      return;
    }
    handlers.onError('Could not reach the server. Please check your connection and try again.');
    return;
  }

  if (!response.ok) {
    let errorMsg = `Request failed (${response.status}).`;
    try {
      const json = (await response.json()) as { error?: string };
      if (json.error) errorMsg = json.error;
    } catch {
      // ignore parse failure
    }
    handlers.onError(errorMsg);
    return;
  }

  if (!response.body) {
    handlers.onError('The response stream was empty.');
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let sawDone = false;
  let sawContent = false;

  const processBlock = (block: string): boolean => {
    const trimmed = block.trim();
    if (!trimmed.startsWith('data:')) return false;
    const jsonText = trimmed.replace(/^data:\s*/, '');
    if (!jsonText) return false;

    let event: Record<string, unknown>;
    try {
      event = JSON.parse(jsonText) as Record<string, unknown>;
    } catch {
      return false;
    }

    if (event.type === 'text' && typeof event.text === 'string') {
      sawContent = true;
      handlers.onText(event.text);
    } else if (event.type === 'thought' && typeof event.text === 'string') {
      sawContent = true;
      handlers.onThought(event.text);
    } else if (event.type === 'sources' && Array.isArray(event.sources)) {
      handlers.onSources(event.sources as GroundedSource[]);
    } else if (event.type === 'error' && typeof event.error === 'string') {
      sawDone = true;
      handlers.onError(event.error);
      return true;
    } else if (event.type === 'done') {
      sawDone = true;
      handlers.onDone();
      return true;
    }
    return false;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() ?? '';

      for (const block of lines) {
        if (processBlock(block)) return;
      }
    }

    if (buffer.trim()) {
      if (processBlock(buffer)) return;
    }

    if (!sawDone) {
      if (!sawContent) {
        handlers.onError('No response was received from the assistant. Please try again.');
      } else {
        handlers.onDone();
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      handlers.onDone();
      return;
    }
    handlers.onError('The connection dropped while generating a response.');
  } finally {
    reader.releaseLock();
  }
}

export async function generateChatTitle(prompt: string): Promise<string> {
  try {
    const res = await fetch('/api/title', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    if (!res.ok) return '';
    const data = (await res.json()) as { title?: string };
    return typeof data.title === 'string' ? data.title.trim() : '';
  } catch {
    return '';
  }
}
