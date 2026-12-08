function sanitizeDetail(raw) {
  if (!raw) return null;
  return raw
    .replace(/AIza[0-9A-Za-z_-]{15,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [REDACTED]')
    .slice(0, 400);
}

export function logGenerationDiagnostic(event) {
  const payload = {
    service: 'armx-ai-engine',
    timestamp: new Date().toISOString(),
    requestId: event.requestId,
    endpoint: event.endpoint,
    userId: event.userId,
    conversationId: event.conversationId ?? null,
    agentMode: event.agentMode ?? null,
    publicModel: event.publicModel,
    providerModel: event.providerModel,
    durationMs: event.durationMs,
    outcome: event.outcome,
    httpStatus: event.httpStatus,
    providerStatus: event.providerStatus ?? null,
    toolStatus: event.toolStatus ?? 'none',
    toolCallsCount: event.toolCallsCount ?? 0,
    retryCount: event.retryCount,
    tokens: {
      prompt: event.promptTokens ?? 0,
      output: event.outputTokens ?? 0,
      total: event.totalTokens ?? 0,
    },
  };

  if (event.outcome === 'error') {
    payload.errorCategory = event.errorCategory ?? 'PROVIDER_ERROR';
    payload.providerErrorDetail = sanitizeDetail(event.providerErrorDetail);
    console.error('[armx-ai-diag]', JSON.stringify(payload));
  } else {
    console.info('[armx-ai-diag]', JSON.stringify(payload));
  }
}
