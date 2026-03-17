import { describe, expect, test } from 'vitest';
import {
  verifyMessageSignature,
  verifyTransactionSignature,
  verifyTypedDataSignature,
} from './signature-verification';

const HEX_ADDRESS_A = '41aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const EVM_ADDRESS_A = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const BASE58_ADDRESS_A = 'TRecoveredAddress111111111111111111111';

const createMockTronWeb = (overrides?: Partial<any>) => {
  const tronWeb = {
    address: {
      fromHex: (address: string) => {
        if (address.toLowerCase() === HEX_ADDRESS_A) {
          return BASE58_ADDRESS_A;
        }
        throw new Error(`Unknown hex address: ${address}`);
      },
      toHex: (address: string) => {
        if (address === BASE58_ADDRESS_A) {
          return HEX_ADDRESS_A;
        }
        throw new Error(`Unknown base58 address: ${address}`);
      },
    },
    trx: {
      ecRecover: () => HEX_ADDRESS_A,
      verifyMessageV2: async () => BASE58_ADDRESS_A,
    },
    utils: {
      typedData: {
        verifyTypedData: () => EVM_ADDRESS_A,
      },
    },
  };

  return {
    ...tronWeb,
    ...overrides,
  };
};

describe('signature verification helpers', () => {
  test('verifies transaction signatures and matches expected address', () => {
    const result = verifyTransactionSignature({
      tronWeb: createMockTronWeb() as any,
      signedTx: { txID: '0x1', signature: ['0xsig'] },
      expectedAddress: BASE58_ADDRESS_A,
    });

    expect(result.matched).toBe(true);
    expect(result.recoveredAddresses).toEqual([BASE58_ADDRESS_A]);
    expect(result.error).toBeUndefined();
  });

  test('verifies message signatures via verifyMessageV2', async () => {
    const result = await verifyMessageSignature({
      tronWeb: createMockTronWeb() as any,
      message: 'hello tron',
      signature: '0xsignature',
      expectedAddress: BASE58_ADDRESS_A,
    });

    expect(result.method).toBe('messageV2');
    expect(result.matched).toBe(true);
    expect(result.recoveredAddresses).toEqual([BASE58_ADDRESS_A]);
  });

  test('verifies typed-data signatures and converts evm address', () => {
    const result = verifyTypedDataSignature({
      tronWeb: createMockTronWeb() as any,
      domain: { name: 'test', version: '1', chainId: 1 },
      types: {
        CompatibilityTest: [{ name: 'value', type: 'uint256' }],
      },
      value: { value: 1 },
      signature: '0xsignature',
      expectedAddress: BASE58_ADDRESS_A,
    });

    expect(result.method).toBe('typedData');
    expect(result.matched).toBe(true);
    expect(result.recoveredAddresses).toEqual([BASE58_ADDRESS_A]);
  });

  test('returns structured error when transaction recovery fails', () => {
    const result = verifyTransactionSignature({
      tronWeb: createMockTronWeb({
        trx: {
          ecRecover: () => {
            throw new Error('ecRecover unavailable');
          },
        },
      }) as any,
      signedTx: { txID: '0x1' },
      expectedAddress: BASE58_ADDRESS_A,
    });

    expect(result.matched).toBe(false);
    expect(result.recoveredAddresses).toEqual([]);
    expect(result.error?.message).toContain('ecRecover unavailable');
  });
});
