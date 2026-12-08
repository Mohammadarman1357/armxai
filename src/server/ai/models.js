
import { ThinkingLevel } from '@google/genai';

const MODEL_REGISTRY = {
  'nexus-core': {
    publicId: 'nexus-core',
    providerModel: 'gemini-3.5-flash-lite',
    fallbackProviderModel: null,
    supportsThinking: true,
    supportedThinkingLevels: ['LOW', 'MEDIUM', 'HIGH'],
    defaultThinkingLevel: 'MEDIUM',
    supportsFunctionCalling: true,
    supportsGoogleSearch: false,
    supportsHybridTools: false,
    supportsStructuredJson: true,
    supportsVision: true,
    maxContextMessages: 20,
  },

  'nexus-fast': {
    publicId: 'nexus-fast',
    providerModel: 'gemini-3.5-flash-lite',
    fallbackProviderModel: null,
    supportsThinking: true,
    supportedThinkingLevels: ['LOW', 'MEDIUM', 'HIGH'],
    defaultThinkingLevel: 'LOW',
    supportsFunctionCalling: true,
    supportsGoogleSearch: false,
    supportsHybridTools: false,
    supportsStructuredJson: true,
    supportsVision: true,
    maxContextMessages: 20,
  },
};

export function toPublicModelId(modelId) {
  if (
    modelId === 'nexus-fast' ||
    modelId === 'gemini-3.1-flash-lite' ||
    modelId === 'gemini-3.5-flash-lite'
  ) {
    return 'nexus-fast';
  }

  return 'nexus-core';
}

export function getModelSpec(modelId) {
  return MODEL_REGISTRY[toPublicModelId(modelId)];
}

export function resolveProviderModel(modelId) {
  return getModelSpec(modelId).providerModel;
}

export function getModelCandidates(modelId) {
  const spec = getModelSpec(modelId);

  return spec.fallbackProviderModel &&
    spec.fallbackProviderModel !== spec.providerModel
    ? [spec.providerModel, spec.fallbackProviderModel]
    : [spec.providerModel];
}

export function resolveSafeThinkingLevel(modelId, requested) {
  const spec = getModelSpec(modelId);

  const chosen =
    requested && spec.supportedThinkingLevels.includes(requested)
      ? requested
      : spec.defaultThinkingLevel;

  switch (chosen) {
    case 'LOW':
      return ThinkingLevel.LOW;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    default:
      return ThinkingLevel.MEDIUM;
  }
}

export function listSupportedPublicModels() {
  return Object.keys(MODEL_REGISTRY);
}
