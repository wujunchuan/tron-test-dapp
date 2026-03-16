import { describe, expect, test } from 'vitest';
import { detectCapabilities } from './capabilities';

const buildWalletState = (overrides: Record<string, unknown> = {}) => {
  return {
    wallet: null,
    signTransaction: undefined,
    signMessage: undefined,
    ...overrides,
  } as any;
};

describe('detectCapabilities', () => {
  test('returns unsupported when wallet methods are missing', () => {
    const globalWindow = window as any;
    delete globalWindow.tron;
    delete globalWindow.tronWeb;
    delete globalWindow.tronLink;

    const capabilities = detectCapabilities(buildWalletState());

    expect(capabilities.signTransaction.supported).toBe(false);
    expect(capabilities.signMessage.supported).toBe(false);
    expect(capabilities.typedDataSign.supported).toBe(false);
    expect(capabilities.providerRequest.supported).toBe(false);
    expect(capabilities.tip6963.supported).toBe(true);
    expect(capabilities.permissionedSigning.supported).toBe(false);
    expect(capabilities.switchChain.supported).toBe(false);
  });

  test('detects typed data and permission features from injected wallet + adapter', () => {
    const globalWindow = window as any;
    delete globalWindow.tron;
    globalWindow.tronWeb = {
      trx: {
        signTypedData: async () => '0xsigned',
      },
    };

    const capabilities = detectCapabilities(
      buildWalletState({
        wallet: {
          adapter: {
            multiSign: async () => ({}),
            switchChain: async () => {},
          },
        },
        signTransaction: async () => ({}),
        signMessage: async () => '0xmessage',
      }),
    );

    expect(capabilities.signTransaction.supported).toBe(true);
    expect(capabilities.signMessage.supported).toBe(true);
    expect(capabilities.typedDataSign.supported).toBe(true);
    expect(capabilities.providerRequest.supported).toBe(false);
    expect(capabilities.tip6963.supported).toBe(true);
    expect(capabilities.permissionedSigning.supported).toBe(true);
    expect(capabilities.switchChain.supported).toBe(true);
  });

  test('detects typed data support from TIP-1193 provider request interface', () => {
    const globalWindow = window as any;
    delete globalWindow.tronWeb;
    delete globalWindow.tronLink;
    globalWindow.tron = {
      request: async () => '0xsigned',
    };

    const capabilities = detectCapabilities(buildWalletState());

    expect(capabilities.typedDataSign.supported).toBe(true);
    expect(capabilities.providerRequest.supported).toBe(true);
  });
});
