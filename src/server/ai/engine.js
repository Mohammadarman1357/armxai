import crypto from 'node:crypto';
import { getAiProviderClient } from './client.js';
import { logGenerationDiagnostic } from './diagnostics.js';
import {
  classifyAiError,
  classifyFinishReasonError,
  isFallbackEligibleError,
  NexusAiError,
  withRetryAndTimeout,
} from './errors.js';
import {
  getModelCandidates,
  getModelSpec,
  resolveSafeThinkingLevel,
  toPublicModelId,
} from './models.js';
import { executeRegisteredTool, TOOL_DECLARATIONS } from './tools.js';

function isNonEmptyPart(part) {
  if (!part || typeof part !== 'object') return false;
  return Boolean(
    (typeof part.text === 'string' && part.text.length > 0) ||
      part.inlineData ||
      part.fileData ||
      part.functionCall ||
      part.functionResponse ||
      part.executableCode ||
      part.codeExecutionResult ||
      part.thoughtSignature,
  );
}

export function sanitizeContents(rawContents) {
  const cleaned = [];
  for (const item of rawContents) {
    const validParts = (item.parts ?? []).filter(isNonEmptyPart);
    if (validParts.length === 0) continue;
    cleaned.push({
      role: item.role === 'model' ? 'model' : 'user',
      parts: validParts,
    });
  }
  return cleaned;
}

export function consolidateModelRoundParts(rawParts, pendingCalls) {
  const merged = [];

  for (const raw of rawParts) {
    if (!isNonEmptyPart(raw)) continue;

    const isSimpleText =
      typeof raw.text === 'string' &&
      !raw.functionCall &&
      !raw.functionResponse &&
      !raw.inlineData &&
      !raw.fileData &&
      !raw.executableCode &&
      !raw.codeExecutionResult &&
      !raw.thoughtSignature;

    if (isSimpleText && merged.length > 0) {
      const prev = merged[merged.length - 1];
      const prevIsCompatibleText =
        typeof prev.text === 'string' &&
        Boolean(prev.thought) === Boolean(raw.thought) &&
        !prev.functionCall &&
        !prev.functionResponse &&
        !prev.inlineData &&
        !prev.fileData &&
        !prev.executableCode &&
        !prev.codeExecutionResult &&
        !prev.thoughtSignature;

      if (prevIsCompatibleText) {
        merged[merged.length - 1] = {
          ...prev,
          text: `${prev.text}${raw.text}`,
        };
        continue;
      }
    }

    merged.push(raw);
  }

  const hasFunctionCallPart = merged.some((p) => Boolean(p.functionCall));
  if (!hasFunctionCallPart && pendingCalls.length > 0) {
    for (const call of pendingCalls) {
      merged.push({
        functionCall: {
          id: call.id,
          name: call.name,
          args: call.args,
        },
      });
    }
  }

  return merged;
}

function extractJsonPayload(rawText) {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }
  const firstBracket = trimmed.search(/[\[{]/);
  const lastBracket = Math.max(trimmed.lastIndexOf(']'), trimmed.lastIndexOf('}'));
  if (firstBracket >= 0 && lastBracket > firstBracket) {
    return trimmed.slice(firstBracket, lastBracket + 1);
  }
  return trimmed;
}

export async function runTextGeneration(params) {
  const requestId = params.requestId || crypto.randomUUID();
  const publicModel = toPublicModelId(params.model);
  const spec = getModelSpec(publicModel);
  const candidates = getModelCandidates(publicModel);
  const startedAt = Date.now();
  let retryCount = 0;
  let activeProviderModel = spec.providerModel;

  try {
    const ai = getAiProviderClient();
    const safeContents =
      typeof params.contents === 'string'
        ? params.contents.trim()
        : sanitizeContents(params.contents);

    if (
      (typeof safeContents === 'string' && !safeContents) ||
      (Array.isArray(safeContents) && safeContents.length === 0)
    ) {
      throw new NexusAiError({
        httpStatus: 400,
        category: 'BAD_REQUEST',
        message: 'Input content cannot be empty.',
        retryable: false,
      });
    }

    let finalText = '';
    let usage = { promptTokens: 0, outputTokens: 0, totalTokens: 0 };
    let lastError = null;

    for (let idx = 0; idx < candidates.length; idx++) {
      const candidateModel = candidates[idx];
      activeProviderModel = candidateModel;
      const hasFallback = idx < candidates.length - 1;
      const candidateSpec = getModelSpec(toPublicModelId(candidateModel));
      try {
        const { result: response, retryCount: retries } = await withRetryAndTimeout(
          ({ signal }) =>
            ai.models.generateContent({
              model: candidateModel,
              contents: safeContents,
              config: {
                ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
                ...(candidateSpec.supportsThinking
                  ? {
                      thinkingConfig: {
                        thinkingLevel: resolveSafeThinkingLevel(
                          toPublicModelId(candidateModel),
                          params.thinkingLevel,
                        ),
                      },
                    }
                  : {}),
                abortSignal: signal,
              },
            }),
          {
            maxRetries: hasFallback ? 0 : 2,
            timeoutMs: params.timeoutMs ?? (hasFallback ? 45_000 : 60_000),
            parentSignal: params.parentSignal,
          },
        );
        retryCount += retries;

        const finishReason = response.candidates?.[0]?.finishReason;
        const text = (response.text ?? '').trim();
        if (!text) {
          const blockedErr = classifyFinishReasonError(finishReason);
          throw (
            blockedErr ??
            new NexusAiError({
              httpStatus: 502,
              category: 'EMPTY_RESPONSE',
              message: 'Armx did not receive output for this request. Please try again.',
              retryable: true,
              providerStatus: 502,
            })
          );
        }

        finalText = text;
        usage = {
          promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
          totalTokens: response.usageMetadata?.totalTokenCount ?? 0,
        };
        lastError = null;
        break;
      } catch (err) {
        const classified = classifyAiError(err);
        lastError = classified;
        if (idx < candidates.length - 1 && isFallbackEligibleError(classified)) {
          retryCount += 1;
          continue;
        }
        throw classified;
      }
    }

    if (lastError) throw lastError;

    const durationMs = Date.now() - startedAt;

    logGenerationDiagnostic({
      requestId,
      endpoint: params.endpoint,
      userId: params.userId,
      publicModel,
      providerModel: activeProviderModel,
      durationMs,
      outcome: 'success',
      httpStatus: 200,
      providerStatus: 200,
      retryCount,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
    });

    return { text: finalText, usage, model: publicModel, latencyMs: durationMs };
  } catch (err) {
    const classified = classifyAiError(err);
    logGenerationDiagnostic({
      requestId,
      endpoint: params.endpoint,
      userId: params.userId,
      publicModel,
      providerModel: activeProviderModel,
      durationMs: Date.now() - startedAt,
      outcome: classified.category === 'ABORTED' ? 'aborted' : 'error',
      httpStatus: classified.httpStatus,
      providerStatus: classified.providerStatus,
      errorCategory: classified.category,
      providerErrorDetail: classified.providerDetail ?? classified.message,
      retryCount,
    });
    throw classified;
  }
}

export async function runStructuredGeneration(params) {
  const requestId = params.requestId || crypto.randomUUID();
  const publicModel = toPublicModelId(params.model);
  const spec = getModelSpec(publicModel);
  const candidates = getModelCandidates(publicModel);
  const startedAt = Date.now();
  let retryCount = 0;
  let activeProviderModel = spec.providerModel;

  try {
    const ai = getAiProviderClient();
    const cleanPrompt = params.prompt.trim();
    if (!cleanPrompt) {
      throw new NexusAiError({
        httpStatus: 400,
        category: 'BAD_REQUEST',
        message: 'Prompt cannot be empty.',
        retryable: false,
      });
    }

    let parsedData = null;
    let usage = { promptTokens: 0, outputTokens: 0, totalTokens: 0 };
    let lastError = null;

    for (let idx = 0; idx < candidates.length; idx++) {
      const candidateModel = candidates[idx];
      activeProviderModel = candidateModel;
      const hasFallback = idx < candidates.length - 1;
      const candidateSpec = getModelSpec(toPublicModelId(candidateModel));
      try {
        const { result: response, retryCount: retries } = await withRetryAndTimeout(
          ({ signal }) =>
            ai.models.generateContent({
              model: candidateModel,
              contents: cleanPrompt,
              config: {
                systemInstruction: params.systemInstruction,
                ...(candidateSpec.supportsThinking
                  ? {
                      thinkingConfig: {
                        thinkingLevel: resolveSafeThinkingLevel(
                          toPublicModelId(candidateModel),
                          params.thinkingLevel ?? 'LOW',
                        ),
                      },
                    }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: params.responseSchema,
                abortSignal: signal,
              },
            }),
          {
            maxRetries: hasFallback ? 0 : 2,
            timeoutMs: params.timeoutMs ?? (hasFallback ? 45_000 : 60_000),
            parentSignal: params.parentSignal,
          },
        );
        retryCount += retries;

        const rawText = (response.text ?? '').trim();
        const finishReason = response.candidates?.[0]?.finishReason;
        if (!rawText) {
          const blockedErr = classifyFinishReasonError(finishReason);
          throw (
            blockedErr ??
            new NexusAiError({
              httpStatus: 502,
              category: 'EMPTY_RESPONSE',
              message: 'Armx could not generate a structured plan. Please try again.',
              retryable: true,
              providerStatus: 502,
            })
          );
        }

        let parsedJson;
        try {
          parsedJson = JSON.parse(extractJsonPayload(rawText));
        } catch (parseErr) {
          throw new NexusAiError({
            httpStatus: 502,
            category: 'INVALID_STRUCTURED_OUTPUT',
            message: 'Armx returned an incomplete structured plan. Please try again.',
            retryable: true,
            providerStatus: 502,
            cause: parseErr,
          });
        }

        const validated = params.validator.safeParse(parsedJson);
        if (!validated.success) {
          throw new NexusAiError({
            httpStatus: 502,
            category: 'INVALID_STRUCTURED_OUTPUT',
            message: 'Armx produced an invalid plan structure. Please try again.',
            retryable: true,
            providerStatus: 502,
          });
        }

        parsedData = validated.data;
        usage = {
          promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
          totalTokens: response.usageMetadata?.totalTokenCount ?? 0,
        };
        lastError = null;
        break;
      } catch (err) {
        const classified = classifyAiError(err);
        lastError = classified;
        if (idx < candidates.length - 1 && isFallbackEligibleError(classified)) {
          retryCount += 1;
          continue;
        }
        throw classified;
      }
    }

    if (lastError || parsedData === null) {
      throw lastError ?? new NexusAiError({
        httpStatus: 500,
        category: 'PROVIDER_ERROR',
        message: 'Armx could not generate a structured plan. Please try again.',
        retryable: true,
      });
    }

    const durationMs = Date.now() - startedAt;

    logGenerationDiagnostic({
      requestId,
      endpoint: params.endpoint,
      userId: params.userId,
      publicModel,
      providerModel: activeProviderModel,
      durationMs,
      outcome: 'success',
      httpStatus: 200,
      providerStatus: 200,
      retryCount,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
    });

    return { data: parsedData, usage, model: publicModel, latencyMs: durationMs };
  } catch (err) {
    const classified = classifyAiError(err);
    logGenerationDiagnostic({
      requestId,
      endpoint: params.endpoint,
      userId: params.userId,
      publicModel,
      providerModel: activeProviderModel,
      durationMs: Date.now() - startedAt,
      outcome: classified.category === 'ABORTED' ? 'aborted' : 'error',
      httpStatus: classified.httpStatus,
      providerStatus: classified.providerStatus,
      errorCategory: classified.category,
      providerErrorDetail: classified.providerDetail ?? classified.message,
      retryCount,
    });
    throw classified;
  }
}

export async function runWritingStream(params) {
  const requestId = params.requestId || crypto.randomUUID();
  const publicModel = toPublicModelId(params.model);
  const spec = getModelSpec(publicModel);
  const candidates = getModelCandidates(publicModel);
  const startedAt = Date.now();
  let retryCount = 0;
  let activeProviderModel = spec.providerModel;

  let fullText = '';
  const usage = { promptTokens: 0, outputTokens: 0, totalTokens: 0 };

  try {
    const ai = getAiProviderClient();
    const cleanPrompt = params.prompt.trim();
    if (!cleanPrompt) {
      throw new NexusAiError({
        httpStatus: 400,
        category: 'BAD_REQUEST',
        message: 'Writing instructions cannot be empty.',
        retryable: false,
      });
    }

    let lastError = null;

    for (let idx = 0; idx < candidates.length; idx++) {
      const candidateModel = candidates[idx];
      activeProviderModel = candidateModel;
      let emittedDeltaThisAttempt = false;

      const hasFallback = idx < candidates.length - 1;
      const candidateSpec = getModelSpec(toPublicModelId(candidateModel));
      try {
        const { result: stream, retryCount: retries } = await withRetryAndTimeout(
          ({ signal }) =>
            ai.models.generateContentStream({
              model: candidateModel,
              contents: cleanPrompt,
              config: {
                systemInstruction: params.systemInstruction,
                ...(candidateSpec.supportsThinking
                  ? {
                      thinkingConfig: {
                        thinkingLevel: resolveSafeThinkingLevel(
                          toPublicModelId(candidateModel),
                          'LOW',
                        ),
                      },
                    }
                  : {}),
                abortSignal: signal,
              },
            }),
          {
            maxRetries: hasFallback ? 0 : (params.maxRetries ?? 2),
            timeoutMs: params.timeoutMs ?? (hasFallback ? 45_000 : 60_000),
            parentSignal: params.abortSignal,
          },
        );
        retryCount += retries;

        let lastFinishReason;
        for await (const chunk of stream) {
          if (params.abortSignal.aborted) break;

          if (chunk.text) {
            emittedDeltaThisAttempt = true;
            fullText += chunk.text;
            params.onDelta(chunk.text);
          }

          const candidateFinish = chunk.candidates?.[0]?.finishReason;
          if (candidateFinish) {
            lastFinishReason = candidateFinish;
          }

          if (chunk.usageMetadata) {
            usage.promptTokens = chunk.usageMetadata.promptTokenCount ?? usage.promptTokens;
            usage.outputTokens = chunk.usageMetadata.candidatesTokenCount ?? usage.outputTokens;
            usage.totalTokens = chunk.usageMetadata.totalTokenCount ?? usage.totalTokens;
          }
        }

        if (!params.abortSignal.aborted && !fullText.trim()) {
          const blockedErr = classifyFinishReasonError(lastFinishReason);
          throw (
            blockedErr ??
            new NexusAiError({
              httpStatus: 502,
              category: 'EMPTY_RESPONSE',
              message: 'Armx did not generate draft content. Please try again.',
              retryable: true,
              providerStatus: 502,
            })
          );
        }

        lastError = null;
        break;
      } catch (err) {
        const classified = classifyAiError(err);
        lastError = classified;
        if (
          !emittedDeltaThisAttempt &&
          idx < candidates.length - 1 &&
          isFallbackEligibleError(classified) &&
          !params.abortSignal.aborted
        ) {
          retryCount += 1;
          continue;
        }
        throw classified;
      }
    }

    if (lastError) throw lastError;

    if (params.abortSignal.aborted) {
      const durationMs = Date.now() - startedAt;
      logGenerationDiagnostic({
        requestId,
        endpoint: 'writing',
        userId: params.userId,
        publicModel,
        providerModel: activeProviderModel,
        durationMs,
        outcome: 'aborted',
        httpStatus: 499,
        retryCount,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
      });
      return { text: fullText, usage, model: publicModel, latencyMs: durationMs, aborted: true };
    }

    const durationMs = Date.now() - startedAt;
    logGenerationDiagnostic({
      requestId,
      endpoint: 'writing',
      userId: params.userId,
      publicModel,
      providerModel: activeProviderModel,
      durationMs,
      outcome: 'success',
      httpStatus: 200,
      providerStatus: 200,
      retryCount,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
    });

    return { text: fullText, usage, model: publicModel, latencyMs: durationMs, aborted: false };
  } catch (err) {
    const classified = classifyAiError(err);
    if (classified.category === 'ABORTED' || params.abortSignal.aborted) {
      logGenerationDiagnostic({
        requestId,
        endpoint: 'writing',
        userId: params.userId,
        publicModel,
        providerModel: activeProviderModel,
        durationMs: Date.now() - startedAt,
        outcome: 'aborted',
        httpStatus: 499,
        retryCount,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
      });
      return {
        text: fullText,
        usage,
        model: publicModel,
        latencyMs: Date.now() - startedAt,
        aborted: true,
      };
    }

    logGenerationDiagnostic({
      requestId,
      endpoint: 'writing',
      userId: params.userId,
      publicModel,
      providerModel: activeProviderModel,
      durationMs: Date.now() - startedAt,
      outcome: 'error',
      httpStatus: classified.httpStatus,
      providerStatus: classified.providerStatus,
      errorCategory: classified.category,
      providerErrorDetail: classified.providerDetail ?? classified.message,
      retryCount,
    });
    throw classified;
  }
}

export async function runChatAgentStream(params) {
  const requestId = params.requestId || crypto.randomUUID();
  const publicModel = toPublicModelId(params.model);
  const spec = getModelSpec(publicModel);
  const candidates = getModelCandidates(publicModel);
  const startedAt = Date.now();
  let totalRetries = 0;
  let activeProviderModel = spec.providerModel;

  let fullAssistantText = '';
  const allToolTraces = [];
  const allGrounding = [];
  const usage = { promptTokens: 0, outputTokens: 0, totalTokens: 0 };

  const computeToolStatus = () => {
    if (allToolTraces.length === 0) return 'none';
    const errs = allToolTraces.filter((t) => t.status === 'error').length;
    if (errs === 0) return 'completed';
    if (errs === allToolTraces.length) return 'failed';
    return 'partial_error';
  };

  try {
    const ai = getAiProviderClient();
    const baseContents = sanitizeContents(params.contents);
    if (baseContents.length === 0) {
      throw new NexusAiError({
        httpStatus: 400,
        category: 'BAD_REQUEST',
        message: 'Conversation payload cannot be empty.',
        retryable: false,
      });
    }

    const allowedToolsSet = Array.isArray(params.allowedTools)
      ? new Set(params.allowedTools)
      : null;
    const filteredDeclarations = allowedToolsSet
      ? TOOL_DECLARATIONS.filter((decl) => allowedToolsSet.has(decl.name))
      : TOOL_DECLARATIONS;
    const searchAllowedByAgent = !allowedToolsSet || allowedToolsSet.has('googleSearch');

    const useSearch = params.enableWebSearch && spec.supportsGoogleSearch && searchAllowedByAgent;
    const useFnTools =
      params.enableTools && spec.supportsFunctionCalling && filteredDeclarations.length > 0;
    const maxRounds = 5;

    let candidateIdx = 0;
    let workingContents = [...baseContents];

    for (let round = 0; round < maxRounds; round++) {
      if (params.abortSignal.aborted) break;

      const candidateModel = candidates[candidateIdx];
      const candidateSpec = getModelSpec(toPublicModelId(candidateModel));
      const hasFallbackAvailable =
        candidateIdx < candidates.length - 1 &&
        fullAssistantText.length === 0 &&
        allToolTraces.length === 0;
      activeProviderModel = candidateModel;

      const allowFunctionsThisRound = useFnTools && round < maxRounds - 1;
      const tools = [];
      if (useSearch && candidateSpec.supportsGoogleSearch) tools.push({ googleSearch: {} });
      if (allowFunctionsThisRound && candidateSpec.supportsFunctionCalling) {
        tools.push({ functionDeclarations: filteredDeclarations });
      }

      const config = {
        systemInstruction: params.systemInstruction,
        ...(candidateSpec.supportsThinking
          ? {
              thinkingConfig: {
                thinkingLevel: resolveSafeThinkingLevel(
                  toPublicModelId(candidateModel),
                  params.thinkingLevel,
                ),
              },
            }
          : {}),
      };

      if (tools.length > 0) {
        config.tools = tools;
        if (useSearch && allowFunctionsThisRound && candidateSpec.supportsHybridTools) {
          config.toolConfig = { includeServerSideToolInvocations: true };
        }
      }

      let roundEmittedOutput = false;

      try {
        const { result: stream, retryCount } = await withRetryAndTimeout(
          ({ signal }) =>
            ai.models.generateContentStream({
              model: candidateModel,
              contents: workingContents,
              config: {
                ...config,
                abortSignal: signal,
              },
            }),
          {
            maxRetries: hasFallbackAvailable ? 0 : (params.maxRetries ?? 2),
            timeoutMs: params.timeoutMs ?? (hasFallbackAvailable ? 45_000 : 60_000),
            parentSignal: params.abortSignal,
          },
        );
        totalRetries += retryCount;

        const rawRoundParts = [];
        const pendingCalls = [];
        const seenCallKeys = new Set();
        const roundUsage = { promptTokens: 0, outputTokens: 0, totalTokens: 0 };
        let lastFinishReason;
        let roundTextAdded = false;

        for await (const chunk of stream) {
          if (params.abortSignal.aborted) break;

          if (chunk.text) {
            roundEmittedOutput = true;
            fullAssistantText += chunk.text;
            roundTextAdded = true;
            params.onDelta(chunk.text);
          }

          const candidate = chunk.candidates?.[0];
          if (candidate?.finishReason) {
            lastFinishReason = candidate.finishReason;
          }

          const candidateParts = candidate?.content?.parts;
          if (candidateParts && candidateParts.length > 0) {
            for (const p of candidateParts) {
              rawRoundParts.push(p);
            }
          }

          if (chunk.functionCalls && chunk.functionCalls.length > 0) {
            for (const fc of chunk.functionCalls) {
              if (!fc.name) continue;
              const safeArgs =
                fc.args && typeof fc.args === 'object' && !Array.isArray(fc.args)
                  ? fc.args
                  : {};
              const callId = fc.id || `${fc.name}_${pendingCalls.length}`;
              const dedupeKey = `${fc.id || ''}:${fc.name}:${JSON.stringify(safeArgs)}`;
              if (!seenCallKeys.has(dedupeKey)) {
                seenCallKeys.add(dedupeKey);
                pendingCalls.push({ id: callId, name: fc.name, args: safeArgs });
              }
            }
          }

          const groundingChunks = candidate?.groundingMetadata?.groundingChunks;
          if (groundingChunks && groundingChunks.length > 0) {
            let added = false;
            for (const gc of groundingChunks) {
              if (gc.web?.uri && !allGrounding.some((g) => g.uri === gc.web.uri)) {
                allGrounding.push({
                  title: gc.web.title || gc.web.uri,
                  uri: gc.web.uri,
                });
                added = true;
              }
            }
            if (added) {
              params.onGrounding([...allGrounding]);
            }
          }

          if (chunk.usageMetadata) {
            roundUsage.promptTokens =
              chunk.usageMetadata.promptTokenCount ?? roundUsage.promptTokens;
            roundUsage.outputTokens =
              chunk.usageMetadata.candidatesTokenCount ?? roundUsage.outputTokens;
            roundUsage.totalTokens =
              chunk.usageMetadata.totalTokenCount ?? roundUsage.totalTokens;
          }
        }

        usage.promptTokens += roundUsage.promptTokens;
        usage.outputTokens += roundUsage.outputTokens;
        usage.totalTokens += roundUsage.totalTokens;

        if (params.abortSignal.aborted) break;

        if (pendingCalls.length === 0) {
          if (!roundTextAdded && !fullAssistantText.trim()) {
            const blockedErr = classifyFinishReasonError(lastFinishReason);
            throw (
              blockedErr ??
              new NexusAiError({
                httpStatus: 502,
                category: 'EMPTY_RESPONSE',
                message: 'Armx did not receive a response for this turn. Please try again.',
                retryable: true,
                providerStatus: 502,
              })
            );
          }
          break;
        }

        // Execute server-validated tool calls
        roundEmittedOutput = true;
        const consolidatedModelParts = consolidateModelRoundParts(rawRoundParts, pendingCalls);
        if (consolidatedModelParts.length > 0) {
          workingContents.push({
            role: 'model',
            parts: consolidatedModelParts,
          });
        }

        const functionResponseParts = [];
        for (const call of pendingCalls) {
          const trace = {
            id: call.id,
            name: call.name,
            args: call.args,
            status: 'completed',
          };
          params.onToolCall(trace);

          let execResult;
          try {
            execResult = await executeRegisteredTool(call.name, call.args, {
              userId: params.userId,
              memoryEnabled: params.memoryEnabled,
            });
          } catch (toolErr) {
            execResult = {
              ok: false,
              output: null,
              error: toolErr instanceof Error ? toolErr.message : 'Unexpected tool execution error.',
            };
          }

          trace.status = execResult.ok ? 'completed' : 'error';
          trace.result = execResult.output;
          trace.error = execResult.error;
          allToolTraces.push(trace);
          params.onToolResult(trace);

          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name: call.name,
              response: execResult.ok
                ? { result: execResult.output }
                : { error: execResult.error || 'Tool execution failed.' },
            },
          });
        }

        workingContents.push({
          role: 'user',
          parts: functionResponseParts,
        });
      } catch (roundErr) {
        const classified = classifyAiError(roundErr);
        const canFallback =
          !roundEmittedOutput &&
          fullAssistantText.length === 0 &&
          allToolTraces.length === 0 &&
          candidateIdx < candidates.length - 1 &&
          isFallbackEligibleError(classified) &&
          !params.abortSignal.aborted;

        if (canFallback) {
          candidateIdx += 1;
          totalRetries += 1;
          workingContents = [...baseContents];
          round = -1; // Retry from round 0 with fallback model
          continue;
        }
        throw classified;
      }
    }

    if (params.abortSignal.aborted) {
      const durationMs = Date.now() - startedAt;
      logGenerationDiagnostic({
        requestId,
        endpoint: 'chat',
        userId: params.userId,
        conversationId: params.conversationId,
        agentMode: params.agentMode,
        publicModel,
        providerModel: activeProviderModel,
        durationMs,
        outcome: 'aborted',
        httpStatus: 499,
        toolStatus: computeToolStatus(),
        toolCallsCount: allToolTraces.length,
        retryCount: totalRetries,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
      });
      return {
        text: fullAssistantText,
        toolCalls: allToolTraces,
        groundingSources: allGrounding,
        usage,
        model: publicModel,
        latencyMs: durationMs,
        aborted: true,
      };
    }

    if (!fullAssistantText.trim() && allToolTraces.length === 0) {
      throw new NexusAiError({
        httpStatus: 502,
        category: 'EMPTY_RESPONSE',
        message: 'Armx did not receive a response. Please try again.',
        retryable: true,
        providerStatus: 502,
      });
    }

    const durationMs = Date.now() - startedAt;
    logGenerationDiagnostic({
      requestId,
      endpoint: 'chat',
      userId: params.userId,
      conversationId: params.conversationId,
      agentMode: params.agentMode,
      publicModel,
      providerModel: activeProviderModel,
      durationMs,
      outcome: 'success',
      httpStatus: 200,
      providerStatus: 200,
      toolStatus: computeToolStatus(),
      toolCallsCount: allToolTraces.length,
      retryCount: totalRetries,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
    });

    return {
      text: fullAssistantText,
      toolCalls: allToolTraces,
      groundingSources: allGrounding,
      usage,
      model: publicModel,
      latencyMs: durationMs,
      aborted: false,
    };
  } catch (err) {
    const classified = classifyAiError(err);
    if (classified.category === 'ABORTED' || params.abortSignal.aborted) {
      const durationMs = Date.now() - startedAt;
      logGenerationDiagnostic({
        requestId,
        endpoint: 'chat',
        userId: params.userId,
        conversationId: params.conversationId,
        agentMode: params.agentMode,
        publicModel,
        providerModel: activeProviderModel,
        durationMs,
        outcome: 'aborted',
        httpStatus: 499,
        toolStatus: computeToolStatus(),
        toolCallsCount: allToolTraces.length,
        retryCount: totalRetries,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
      });
      return {
        text: fullAssistantText,
        toolCalls: allToolTraces,
        groundingSources: allGrounding,
        usage,
        model: publicModel,
        latencyMs: durationMs,
        aborted: true,
      };
    }

    logGenerationDiagnostic({
      requestId,
      endpoint: 'chat',
      userId: params.userId,
      conversationId: params.conversationId,
      agentMode: params.agentMode,
      publicModel,
      providerModel: activeProviderModel,
      durationMs: Date.now() - startedAt,
      outcome: 'error',
      httpStatus: classified.httpStatus,
      providerStatus: classified.providerStatus,
      errorCategory: classified.category,
      providerErrorDetail: classified.providerDetail ?? classified.message,
      toolStatus: computeToolStatus(),
      toolCallsCount: allToolTraces.length,
      retryCount: totalRetries,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
    });
    throw classified;
  }
}
