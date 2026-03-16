import { afterEach, describe, expect, test } from 'vitest';
import { scenarioDefinitions } from './definitions';
import { FALLBACK_NILE_FIXTURES, NILE_CHAIN_ID, NILE_NETWORK_KEY } from './fixtures';
import type { ScenarioExecutionContext } from './types';

const signTypedDataScenario = scenarioDefinitions.find((scenario) => scenario.id === 'signTypedData');

if (!signTypedDataScenario) {
  throw new Error('signTypedData scenario is not registered.');
}

const createContext = (): ScenarioExecutionContext =>
  ({
    tronWeb: {} as any,
    wallet: {} as any,
    walletName: 'MockWallet',
    walletAddress: FALLBACK_NILE_FIXTURES.addresses.defaultRecipient,
    chainId: NILE_CHAIN_ID,
    networkKey: NILE_NETWORK_KEY,
    capabilities: {
      signTransaction: { supported: true },
      signMessage: { supported: true },
      typedDataSign: { supported: true },
      providerRequest: { supported: true },
      tip6963: { supported: true },
      switchChain: { supported: true },
      permissionedSigning: { supported: true },
    },
    fixtures: FALLBACK_NILE_FIXTURES,
  }) satisfies ScenarioExecutionContext;

afterEach(() => {
  const globalWindow = window as any;
  delete globalWindow.tron;
  delete globalWindow.tronLink;
  delete globalWindow.tronWeb;
});

describe('signTypedData scenario', () => {
  test('returns unsupported instead of crashing when injected signer requires private key', async () => {
    const globalWindow = window as any;
    globalWindow.tronWeb = {
      trx: {
        signTypedData: async () => {
          throw new TypeError('n.replace is not a function');
        },
      },
    };

    const result = await signTypedDataScenario.run({
      context: createContext(),
      input: {
        message: 'compatibility-sign',
        nonce: '1',
      },
      mode: 'signOnly',
    });

    expect(result.status).toBe('unsupported');
    expect(result.unsupportedReason).toContain('does not support typed-data');
  });

  test('uses provider request typed-data method when available', async () => {
    const globalWindow = window as any;
    globalWindow.tron = {
      request: async ({
        method,
      }: {
        method: string;
      }): Promise<unknown> => {
        if (method === 'tron_signTypedData_v4') {
          return '0xtyped-signature';
        }

        const error = new Error('method not found') as Error & {
          code?: number;
        };
        error.code = -32601;
        throw error;
      },
    };

    globalWindow.tronWeb = {
      trx: {
        signTypedData: async () => {
          throw new TypeError('n.replace is not a function');
        },
      },
    };

    const result = await signTypedDataScenario.run({
      context: createContext(),
      input: {
        message: 'provider-first',
        nonce: '7',
      },
      mode: 'signOnly',
    });

    expect(result.status).toBe('success');
    expect(result.signature).toBe('0xtyped-signature');
    expect(result.rawResponse).toMatchObject({
      signer: 'tron.request.tron_signTypedData_v4',
    });
  });
});
