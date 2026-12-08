let memoryAccessToken = null;

export function setInMemoryAuthToken(token) {
  memoryAccessToken = token;
}

export function getInMemoryAuthToken() {
  return memoryAccessToken;
}

export function buildAuthHeaders(extra) {
  const headers = {
    'X-Requested-With': 'NexusAI',
    ...extra,
  };
  if (memoryAccessToken) {
    headers.Authorization = `Bearer ${memoryAccessToken}`;
  }
  return headers;
}

export async function apiFetch(url, init = {}) {
  const isFormData = init.body instanceof FormData;
  const headers = buildAuthHeaders(
    isFormData ? undefined : { 'Content-Type': 'application/json' },
  );

  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      ...headers,
      ...init.headers,
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      typeof data?.error === 'string' ? data.error : `Request failed (${response.status})`;
    throw new Error(errMsg);
  }
  return data;
}

function parseSseBlock(block) {
  const lines = block.split('\n');
  const dataLines = [];
  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).replace(/^ /, ''));
    }
  }
  if (dataLines.length === 0) return null;
  const jsonStr = dataLines.join('\n').trim();
  if (!jsonStr) return null;
  try {
    return JSON.parse(jsonStr);
  } catch {
    return null;
  }
}

export async function streamSse(url, body, onEvent, signal) {
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    }),
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : `Streaming request failed (${response.status}).`,
    );
  }

  if (!response.body) {
    throw new Error('Streaming response body unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let receivedTerminal = false;

  const dispatchBlock = (block) => {
    if (!block.trim()) return;
    const evt = parseSseBlock(block);
    if (!evt) return;
    if (evt.type === 'done' || evt.type === 'error') {
      receivedTerminal = true;
    }
    onEvent(evt);
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunkText = decoder
        .decode(value, { stream: true })
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n');
      buffer += chunkText;

      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        dispatchBlock(block);
      }
    }

    const tail = decoder
      .decode()
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n');
    buffer += tail;

    if (buffer.trim()) {
      for (const block of buffer.split('\n\n')) {
        dispatchBlock(block);
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!receivedTerminal && !signal?.aborted) {
    throw new Error(
      'Armx connection was interrupted before completing the response. Please retry.',
    );
  }
}
