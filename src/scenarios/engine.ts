import type { TronWeb } from 'tronweb';
import type {
  ScenarioError,
  ScenarioExecutionContext,
  ScenarioId,
  ScenarioResult,
  ScenarioRunMode,
  ScenarioStepResult,
} from './types';

interface ResultBaseParams {
  scenarioId: ScenarioId;
  mode: ScenarioRunMode;
  context: ScenarioExecutionContext;
  requestPayload?: unknown;
}

interface BroadcastResult {
  txid?: string;
  result?: boolean;
  code?: string;
  message?: string;
  [key: string]: unknown;
}

const nowIso = () => new Date().toISOString();

export const toScenarioError = (error: unknown): ScenarioError => {
  if (error instanceof Error) {
    const typedError = error as Error & {
      code?: string | number;
      cause?: unknown;
    };

    return {
      name: typedError.name,
      message: typedError.message,
      code: typedError.code,
      stack: typedError.stack,
      cause: typedError.cause,
    };
  }

  if (typeof error === 'string') {
    return { message: error };
  }

  return {
    message: 'Unknown error',
    cause: error,
  };
};

export const createResultBase = ({ scenarioId, mode, context, requestPayload }: ResultBaseParams): ScenarioResult => {
  const startedAt = nowIso();

  return {
    scenarioId,
    mode,
    status: 'error',
    startedAt,
    endedAt: startedAt,
    durationMs: 0,
    walletName: context.walletName,
    walletAddress: context.walletAddress,
    chainId: context.chainId,
    networkKey: context.networkKey,
    requestPayload,
    steps: [],
  };
};

const finalize = (result: ScenarioResult) => {
  result.endedAt = nowIso();
  result.durationMs = new Date(result.endedAt).getTime() - new Date(result.startedAt).getTime();
};

export const markResultSuccess = (result: ScenarioResult, patch?: Partial<ScenarioResult>) => {
  result.status = 'success';
  if (patch) {
    Object.assign(result, patch);
  }
  finalize(result);
};

export const markResultError = (result: ScenarioResult, error: unknown, patch?: Partial<ScenarioResult>) => {
  result.status = 'error';
  result.error = toScenarioError(error);
  if (patch) {
    Object.assign(result, patch);
  }
  finalize(result);
};

export const createUnsupportedResult = (
  params: ResultBaseParams,
  reason: string,
  patch?: Partial<ScenarioResult>,
): ScenarioResult => {
  const result = createResultBase(params);
  result.status = 'unsupported';
  result.unsupportedReason = reason;
  if (patch) {
    Object.assign(result, patch);
  }
  finalize(result);
  return result;
};

export const runScenarioStep = async <T>(
  result: ScenarioResult,
  step: string,
  fn: () => Promise<T> | T,
): Promise<T> => {
  const startedAt = nowIso();

  try {
    const data = await fn();
    const endedAt = nowIso();
    const stepResult: ScenarioStepResult = {
      step,
      status: 'success',
      startedAt,
      endedAt,
      durationMs: new Date(endedAt).getTime() - new Date(startedAt).getTime(),
      data,
    };

    result.steps.push(stepResult);
    return data;
  } catch (error) {
    const endedAt = nowIso();
    const stepResult: ScenarioStepResult = {
      step,
      status: 'error',
      startedAt,
      endedAt,
      durationMs: new Date(endedAt).getTime() - new Date(startedAt).getTime(),
      error: toScenarioError(error),
    };

    result.steps.push(stepResult);
    throw error;
  }
};

export const markStepSkipped = (result: ScenarioResult, step: string, data?: unknown) => {
  const startedAt = nowIso();
  const endedAt = nowIso();

  result.steps.push({
    step,
    status: 'skipped',
    startedAt,
    endedAt,
    durationMs: 0,
    data,
  });
};

export const extractTxid = (broadcastResult: unknown): string | undefined => {
  const candidate = broadcastResult as BroadcastResult | undefined;

  if (!candidate || typeof candidate !== 'object') {
    return undefined;
  }

  const txid = candidate.txid;
  if (typeof txid === 'string' && txid.length > 0) {
    return txid;
  }

  const transaction = candidate.transaction as { txID?: string } | undefined;
  if (transaction?.txID) {
    return transaction.txID;
  }

  return undefined;
};

export const extractSignature = (signedTx: unknown): string | undefined => {
  const candidate = signedTx as { signature?: unknown };
  const signature = candidate?.signature;

  if (Array.isArray(signature) && signature.length > 0) {
    const first = signature[0];
    if (typeof first === 'string') {
      return first;
    }
  }

  if (typeof signature === 'string') {
    return signature;
  }

  return undefined;
};

const sleep = async (durationMs: number): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, durationMs);
  });
};

export const waitForTransactionConfirmation = async (
  tronWeb: TronWeb,
  txid: string,
  maxAttempts = 15,
  intervalMs = 1500,
) => {
  let lastResponse: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    // eslint-disable-next-line no-await-in-loop
    const txInfo = await tronWeb.trx.getTransactionInfo(txid);
    lastResponse = txInfo;

    if (txInfo && typeof txInfo === 'object' && Object.keys(txInfo).length > 0) {
      return txInfo;
    }

    if (attempt < maxAttempts) {
      // eslint-disable-next-line no-await-in-loop
      await sleep(intervalMs);
    }
  }

  throw new Error(`Transaction ${txid} was not confirmed within timeout. Last response: ${JSON.stringify(lastResponse)}`);
};
