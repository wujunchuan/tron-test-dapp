import type { TronWeb } from 'tronweb';

export type SignatureVerificationMethod = 'transaction' | 'messageV2' | 'typedData' | 'multiSign';

export interface SignatureVerificationError {
  name?: string;
  message: string;
  code?: string | number;
  raw?: unknown;
}

export interface SignatureVerificationResult {
  method: SignatureVerificationMethod;
  expectedAddress: string | null;
  recoveredAddresses: string[];
  matched: boolean;
  error?: SignatureVerificationError;
  rawRecovered?: unknown;
}

interface TypedDataField {
  name: string;
  type: string;
}

interface VerifyTypedDataParams {
  tronWeb: TronWeb;
  domain: Record<string, unknown>;
  types: Record<string, TypedDataField[]>;
  value: Record<string, unknown>;
  signature: string;
  expectedAddress: string | null;
}

interface VerifyMessageParams {
  tronWeb: TronWeb;
  message: string | Uint8Array | number[];
  signature: string;
  expectedAddress: string | null;
}

interface VerifyTransactionParams {
  tronWeb: TronWeb;
  signedTx: unknown;
  expectedAddress: string | null;
  method?: SignatureVerificationMethod;
}

const HEX_ADDRESS_PATTERN = /^41[0-9a-f]{40}$/iu;
const EVM_HEX_ADDRESS_PATTERN = /^0x[0-9a-f]{40}$/iu;

const toVerificationError = (error: unknown): SignatureVerificationError => {
  if (error instanceof Error) {
    const typedError = error as Error & {
      code?: string | number;
    };
    return {
      name: typedError.name,
      message: typedError.message,
      code: typedError.code,
      raw: error,
    };
  }

  if (typeof error === 'string') {
    return {
      message: error,
      raw: error,
    };
  }

  return {
    message: 'Unknown verification error',
    raw: error,
  };
};

const normalizeAddress = (tronWeb: TronWeb, value: string): string | null => {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  try {
    if (HEX_ADDRESS_PATTERN.test(trimmed)) {
      return tronWeb.address.fromHex(trimmed);
    }

    if (EVM_HEX_ADDRESS_PATTERN.test(trimmed)) {
      return tronWeb.address.fromHex(`41${trimmed.slice(2)}`);
    }
  } catch {
    // Fall back to base58 normalization.
  }

  try {
    const asHex = tronWeb.address.toHex(trimmed);
    if (typeof asHex === 'string' && HEX_ADDRESS_PATTERN.test(asHex)) {
      return tronWeb.address.fromHex(asHex);
    }
  } catch {
    // Ignore invalid address conversion.
  }

  return null;
};

const normalizeExpectedAddress = (tronWeb: TronWeb, expectedAddress: string | null): string | null => {
  if (!expectedAddress) {
    return null;
  }

  return normalizeAddress(tronWeb, expectedAddress) ?? expectedAddress;
};

const normalizeRecoveredAddresses = (tronWeb: TronWeb, recovered: unknown): string[] => {
  const values = Array.isArray(recovered) ? recovered : [recovered];
  const normalized: string[] = [];

  for (const value of values) {
    if (typeof value !== 'string') {
      continue;
    }

    const base58 = normalizeAddress(tronWeb, value) ?? value;
    if (!normalized.includes(base58)) {
      normalized.push(base58);
    }
  }

  return normalized;
};

const buildVerificationResult = ({
  tronWeb,
  method,
  expectedAddress,
  recovered,
}: {
  tronWeb: TronWeb;
  method: SignatureVerificationMethod;
  expectedAddress: string | null;
  recovered: unknown;
}): SignatureVerificationResult => {
  const normalizedExpected = normalizeExpectedAddress(tronWeb, expectedAddress);
  const recoveredAddresses = normalizeRecoveredAddresses(tronWeb, recovered);
  const matched = normalizedExpected
    ? recoveredAddresses.some((address) => address === normalizedExpected)
    : false;

  return {
    method,
    expectedAddress: normalizedExpected,
    recoveredAddresses,
    matched,
    rawRecovered: recovered,
  };
};

export const verifyTransactionSignature = ({
  tronWeb,
  signedTx,
  expectedAddress,
  method = 'transaction',
}: VerifyTransactionParams): SignatureVerificationResult => {
  try {
    const trx = tronWeb.trx as {
      ecRecover?: (transaction: unknown) => unknown;
    };

    if (typeof trx?.ecRecover !== 'function') {
      throw new Error('tronWeb.trx.ecRecover() is unavailable.');
    }

    const recovered = trx.ecRecover(signedTx);

    return buildVerificationResult({
      tronWeb,
      method,
      expectedAddress,
      recovered,
    });
  } catch (error) {
    return {
      method,
      expectedAddress: normalizeExpectedAddress(tronWeb, expectedAddress),
      recoveredAddresses: [],
      matched: false,
      error: toVerificationError(error),
    };
  }
};

export const verifyMessageSignature = async ({
  tronWeb,
  message,
  signature,
  expectedAddress,
}: VerifyMessageParams): Promise<SignatureVerificationResult> => {
  try {
    const trx = tronWeb.trx as {
      verifyMessageV2?: (
        inputMessage: string | Uint8Array | number[],
        inputSignature: string,
      ) => Promise<unknown>;
    };

    if (typeof trx?.verifyMessageV2 !== 'function') {
      throw new Error('tronWeb.trx.verifyMessageV2() is unavailable.');
    }

    const recovered = await trx.verifyMessageV2(message, signature);

    return buildVerificationResult({
      tronWeb,
      method: 'messageV2',
      expectedAddress,
      recovered,
    });
  } catch (error) {
    return {
      method: 'messageV2',
      expectedAddress: normalizeExpectedAddress(tronWeb, expectedAddress),
      recoveredAddresses: [],
      matched: false,
      error: toVerificationError(error),
    };
  }
};

export const verifyTypedDataSignature = ({
  tronWeb,
  domain,
  types,
  value,
  signature,
  expectedAddress,
}: VerifyTypedDataParams): SignatureVerificationResult => {
  try {
    const typedDataUtils = (tronWeb.utils as {
      typedData?: {
        verifyTypedData?: (
          inputDomain: Record<string, unknown>,
          inputTypes: Record<string, TypedDataField[]>,
          inputValue: Record<string, unknown>,
          inputSignature: string,
        ) => unknown;
      };
    }).typedData;

    if (typeof typedDataUtils?.verifyTypedData !== 'function') {
      throw new Error('tronWeb.utils.typedData.verifyTypedData() is unavailable.');
    }

    const recovered = typedDataUtils.verifyTypedData(
      domain,
      types,
      value,
      signature,
    );

    return buildVerificationResult({
      tronWeb,
      method: 'typedData',
      expectedAddress,
      recovered,
    });
  } catch (error) {
    return {
      method: 'typedData',
      expectedAddress: normalizeExpectedAddress(tronWeb, expectedAddress),
      recoveredAddresses: [],
      matched: false,
      error: toVerificationError(error),
    };
  }
};
