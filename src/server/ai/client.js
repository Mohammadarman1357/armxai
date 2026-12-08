import { GoogleGenAI } from '@google/genai';
import { classifyAiError, withRetryAndTimeout } from './errors.js';
import {
  getModelSpec,
  resolveProviderModel,
  resolveSafeThinkingLevel,
  toPublicModelId,
} from './models.js';

let cachedClient = null;
let cachedApiKey = null;

export {
  getModelSpec,
  resolveProviderModel,
  resolveSafeThinkingLevel,
  toPublicModelId,
};

export function getConfiguredApiKey() {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return key;
}

export function isAiProviderConfigured() {
  return Boolean(getConfiguredApiKey());
}

export function getAiProviderClient() {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    throw new Error('AI_PROVIDER_KEY_MISSING');
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

export function mapThinkingLevel(level, modelId = 'nexus-core') {
  return resolveSafeThinkingLevel(modelId, level);
}

export function formatAiError(err) {
  const classified = classifyAiError(err);
  return {
    status: classified.httpStatus,
    message: classified.message,
    category: classified.category,
    retryable: classified.retryable,
  };
}

export async function withRetry(fn, maxRetries = 2, parentSignal) {
  const { result } = await withRetryAndTimeout(() => fn(), {
    maxRetries,
    parentSignal,
  });
  return result;
}
