export class NexusAiError extends Error {
  constructor(params) {
    super(params.message, params.cause ? { cause: params.cause } : undefined);
    this.name = 'NexusAiError';
    this.httpStatus = params.httpStatus;
    this.category = params.category;
    this.retryable = params.retryable;
    this.providerStatus = params.providerStatus;
    this.providerDetail = params.providerDetail;
    this.retryAfterMs = params.retryAfterMs;
  }
}

function extractNumericStatus(err) {
  if (!err || typeof err !== 'object') return undefined;
  if (typeof err.status === 'number' && Number.isFinite(err.status)) {
    return err.status;
  }
  if (typeof err.statusCode === 'number' && Number.isFinite(err.statusCode)) {
    return err.statusCode;
  }
  if (typeof err.code === 'number' && Number.isFinite(err.code)) {
    return err.code;
  }
  if (err.cause) {
    const nested = extractNumericStatus(err.cause);
    if (nested) return nested;
  }
  const msg = err.message ? String(err.message) : '';
  const statusMatch =
    msg.match(/\bstatus["':=\s]+(4\d\d|5\d\d)\b/i) ??
    msg.match(/"code"\s*:\s*(4\d\d|5\d\d)\b/) ??
    msg.match(/^\[(4\d\d|5\d\d)/);
  if (statusMatch) {
    return Number(statusMatch[1]);
  }
  return undefined;
}

function extractErrorCodeString(err) {
  if (!err || typeof err !== 'object') return '';
  const direct = typeof err.code === 'string' ? err.code : '';
  const causeCode = err.cause ? extractErrorCodeString(err.cause) : '';
  return `${direct} ${causeCode}`.trim();
}

function extractRetryAfterMs(rawMsg) {
  const retryDelayMatch = rawMsg.match(/retryDelay["':\s]+(\d+(?:\.\d+)?)s/i);
  if (retryDelayMatch) {
    return Math.ceil(Number(retryDelayMatch[1]) * 1000);
  }
  const retryInMatch = rawMsg.match(/retry in (\d+(?:\.\d+)?)s/i);
  if (retryInMatch) {
    return Math.ceil(Number(retryInMatch[1]) * 1000);
  }
  return undefined;
}

export function isFallbackEligibleError(err) {
  return (
    err.category === 'RATE_LIMITED' ||
    err.category === 'QUOTA_EXHAUSTED' ||
    err.category === 'MODEL_UNAVAILABLE' ||
    err.category === 'PROVIDER_ERROR' ||
    err.category === 'TIMEOUT' ||
    err.category === 'NETWORK_ERROR'
  );
}

export function classifyAiError(err) {
  if (err instanceof NexusAiError) {
    return err;
  }

  const rawMsg = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';
  const providerStatus = extractNumericStatus(err);
  const codeStr = extractErrorCodeString(err);
  const haystack = `${name} ${codeStr} ${rawMsg}`.toLowerCase();

  if (rawMsg.includes('AI_PROVIDER_KEY_MISSING')) {
    return new NexusAiError({
      httpStatus: 503,
      category: 'CONFIGURATION_MISSING',
      message: 'Armx AI service is not yet configured on the server. Please configure the API secret.',
      retryable: false,
      providerStatus: 503,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  if (
    name === 'TimeoutError' ||
    haystack.includes('etimedout') ||
    haystack.includes('deadline_exceeded') ||
    haystack.includes('request_timeout') ||
    providerStatus === 408 ||
    providerStatus === 504
  ) {
    return new NexusAiError({
      httpStatus: 408,
      category: 'TIMEOUT',
      message: 'Armx AI took too long to respond. Please try again.',
      retryable: true,
      providerStatus: providerStatus ?? 408,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  if (
    name === 'AbortError' ||
    haystack.includes('aborterror') ||
    haystack.includes('client_aborted') ||
    haystack.includes('operation was aborted')
  ) {
    return new NexusAiError({
      httpStatus: 499,
      category: 'ABORTED',
      message: 'Generation stopped.',
      retryable: false,
      providerStatus: 499,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  if (
    providerStatus === 401 ||
    haystack.includes('unauthenticated') ||
    haystack.includes('api_key_invalid') ||
    haystack.includes('api key not valid') ||
    haystack.includes('invalid authentication')
  ) {
    return new NexusAiError({
      httpStatus: 401,
      category: 'AUTHENTICATION_FAILED',
      message: 'Armx AI credentials could not be verified. Please check the server configuration.',
      retryable: false,
      providerStatus: providerStatus ?? 401,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  if (providerStatus === 403 || haystack.includes('permission_denied')) {
    return new NexusAiError({
      httpStatus: 403,
      category: 'PERMISSION_DENIED',
      message: 'Armx AI authorization failed. Please verify the server access permissions.',
      retryable: false,
      providerStatus: providerStatus ?? 403,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  if (providerStatus === 404 || haystack.includes('not_found')) {
    return new NexusAiError({
      httpStatus: 404,
      category: 'MODEL_UNAVAILABLE',
      message: 'The selected Armx AI engine is currently unavailable. Try switching model profiles.',
      retryable: false,
      providerStatus: 404,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  if (providerStatus === 429 || haystack.includes('resource_exhausted')) {
    const retryAfterMs = extractRetryAfterMs(rawMsg);
    const isPerMinute =
      haystack.includes('perminute') ||
      haystack.includes('per_minute') ||
      haystack.includes('rpm') ||
      haystack.includes('tpm') ||
      haystack.includes('rate limit');
    const isHardQuota =
      !isPerMinute &&
      (haystack.includes('limit: 0') ||
        haystack.includes('perday') ||
        haystack.includes('per_day') ||
        haystack.includes('requestsperday') ||
        haystack.includes('daily') ||
        haystack.includes('insufficient_quota') ||
        (haystack.includes('quota') && !retryAfterMs));

    return new NexusAiError({
      httpStatus: 429,
      category: isHardQuota ? 'QUOTA_EXHAUSTED' : 'RATE_LIMITED',
      message: isHardQuota
        ? 'Armx AI usage quota has been reached for this workspace secret. Please try again later or upgrade quota.'
        : 'Armx AI is handling high demand right now. Please wait a moment and try again.',
      retryable: !isHardQuota,
      providerStatus: 429,
      providerDetail: rawMsg,
      retryAfterMs,
      cause: err,
    });
  }

  if (providerStatus === 400 || haystack.includes('invalid_argument')) {
    return new NexusAiError({
      httpStatus: 400,
      category: 'BAD_REQUEST',
      message: 'Armx AI could not process this request format or attachment. Please review your input and try again.',
      retryable: false,
      providerStatus: 400,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  if (
    haystack.includes('econnreset') ||
    haystack.includes('econnrefused') ||
    haystack.includes('enotfound') ||
    haystack.includes('eai_again') ||
    haystack.includes('und_err_connect') ||
    haystack.includes('fetch failed') ||
    haystack.includes('socket hang up') ||
    haystack.includes('network')
  ) {
    return new NexusAiError({
      httpStatus: 503,
      category: 'NETWORK_ERROR',
      message: 'Armx AI encountered a temporary connection issue. Please try again.',
      retryable: true,
      providerStatus: providerStatus ?? 503,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  if (
    providerStatus === 503 ||
    providerStatus === 502 ||
    haystack.includes('unavailable') ||
    haystack.includes('overloaded') ||
    haystack.includes('high demand')
  ) {
    return new NexusAiError({
      httpStatus: 503,
      category: 'PROVIDER_ERROR',
      message: 'Armx AI service is temporarily busy. Please try again in a few seconds.',
      retryable: true,
      providerStatus: providerStatus ?? 503,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  if (providerStatus === 500 || haystack.includes('internal')) {
    return new NexusAiError({
      httpStatus: 500,
      category: 'PROVIDER_ERROR',
      message: 'Armx AI encountered a temporary upstream error. Please try again.',
      retryable: true,
      providerStatus: 500,
      providerDetail: rawMsg,
      cause: err,
    });
  }

  return new NexusAiError({
    httpStatus: 500,
    category: 'PROVIDER_ERROR',
    message: 'Armx encountered an issue completing this request. Please try again.',
    retryable: false,
    providerStatus,
    providerDetail: rawMsg,
    cause: err,
  });
}

export function classifyFinishReasonError(finishReason) {
  if (!finishReason || finishReason === 'STOP' || finishReason === 'FINISH_REASON_UNSPECIFIED') {
    return null;
  }

  switch (finishReason) {
    case 'SAFETY':
    case 'BLOCKLIST':
    case 'PROHIBITED_CONTENT':
    case 'SPII':
    case 'IMAGE_SAFETY':
    case 'IMAGE_PROHIBITED_CONTENT':
    case 'MODEL_ARMOR':
    case 'RECITATION':
    case 'IMAGE_RECITATION':
      return new NexusAiError({
        httpStatus: 422,
        category: 'CONTENT_BLOCKED',
        message: 'Armx could not complete this response because the request or generated output triggered safety policies.',
        retryable: false,
        providerStatus: 422,
        providerDetail: `finishReason=${finishReason}`,
      });

    case 'MALFORMED_FUNCTION_CALL':
    case 'UNEXPECTED_TOOL_CALL':
    case 'TOO_MANY_TOOL_CALLS':
    case 'MISSING_THOUGHT_SIGNATURE':
      return new NexusAiError({
        httpStatus: 500,
        category: 'PROVIDER_ERROR',
        message: 'Armx encountered a tool coordination issue while reasoning. Please retry.',
        retryable: true,
        providerStatus: 500,
        providerDetail: `finishReason=${finishReason}`,
      });

    default:
      return null;
  }
}

export async function sleepWithAbort(ms, signal) {
  if (signal?.aborted) {
    throw new NexusAiError({
      httpStatus: 499,
      category: 'ABORTED',
      message: 'Generation stopped.',
      retryable: false,
      providerStatus: 499,
    });
  }

  await new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(
        new NexusAiError({
          httpStatus: 499,
          category: 'ABORTED',
          message: 'Generation stopped.',
          retryable: false,
          providerStatus: 499,
        }),
      );
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function createLinkedTimeoutSignal(params) {
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => {
    controller.abort(params.parentSignal?.reason);
  };

  if (params.parentSignal) {
    if (params.parentSignal.aborted) {
      controller.abort(params.parentSignal.reason);
    } else {
      params.parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    const timeoutErr = new Error('REQUEST_TIMEOUT');
    timeoutErr.name = 'TimeoutError';
    controller.abort(timeoutErr);
  }, params.timeoutMs);

  return {
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      params.parentSignal?.removeEventListener('abort', onParentAbort);
    },
  };
}

export async function withRetryAndTimeout(fn, options = {}) {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 450;
  const timeoutMs = options.timeoutMs ?? 60_000;

  let lastError = null;
  let retryCount = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.parentSignal?.aborted) {
      throw new NexusAiError({
        httpStatus: 499,
        category: 'ABORTED',
        message: 'Generation stopped.',
        retryable: false,
        providerStatus: 499,
      });
    }

    const timeoutScope = createLinkedTimeoutSignal({
      parentSignal: options.parentSignal,
      timeoutMs,
    });

    try {
      const result = await fn({ attempt, signal: timeoutScope.signal });
      timeoutScope.cleanup();
      return { result, retryCount };
    } catch (rawErr) {
      timeoutScope.cleanup();

      const classified = timeoutScope.wasTimedOut()
        ? new NexusAiError({
            httpStatus: 408,
            category: 'TIMEOUT',
            message: 'Armx AI took too long to respond. Please try again.',
            retryable: true,
            providerStatus: 408,
            cause: rawErr,
          })
        : classifyAiError(rawErr);

      lastError = classified;

      if (!classified.retryable || attempt === maxRetries || options.parentSignal?.aborted) {
        throw classified;
      }

      retryCount += 1;
      const exponential = baseDelayMs * Math.pow(2, attempt);
      const jitter = Math.floor(Math.random() * baseDelayMs);
      const suggested = classified.retryAfterMs
        ? Math.min(classified.retryAfterMs + jitter, 6000)
        : exponential + jitter;
      const delayMs = Math.min(suggested, 6000);

      options.onRetry?.({
        attempt: retryCount,
        category: classified.category,
        delayMs,
      });

      await sleepWithAbort(delayMs, options.parentSignal);
    }
  }

  throw lastError ?? new NexusAiError({
    httpStatus: 500,
    category: 'PROVIDER_ERROR',
    message: 'Armx encountered an issue. Please try again.',
    retryable: false,
  });
}
