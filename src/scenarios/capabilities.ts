import type { WalletContextState } from '@tronweb3/tronwallet-adapter-react-hooks';
import { NILE_CHAIN_ID } from './fixtures';
import type { CapabilityMap, CapabilitySupport } from './types';

interface TronRequestArguments {
  method: string;
  params?: unknown[] | Record<string, unknown>;
}

interface TronInjectedObject {
  request?: (args: TronRequestArguments) => Promise<unknown>;
  tronWeb?: {
    trx?: TronInjectedTrx;
  };
}

interface TronInjectedTrx {
  signTypedData?: (...args: unknown[]) => Promise<string>;
  _signTypedData?: (...args: unknown[]) => Promise<string>;
}

interface TronInjectedWindow {
  tron?: TronInjectedObject;
  tronLink?: TronInjectedObject;
  tronWeb?: TronInjectedObject['tronWeb'] & {
    request?: (args: TronRequestArguments) => Promise<unknown>;
  };
}

export interface RequestProvider {
  name: 'tron.request' | 'tronLink.request' | 'tronWeb.request';
  request: (args: TronRequestArguments) => Promise<unknown>;
}

const getInjectedTrx = (): TronInjectedTrx | undefined => {
  const globalWindow = window as Window & TronInjectedWindow;

  return globalWindow.tron?.tronWeb?.trx ?? globalWindow.tronLink?.tronWeb?.trx ?? globalWindow.tronWeb?.trx;
};

const support = (supported: boolean, reason?: string): CapabilitySupport => ({
  supported,
  reason: supported ? undefined : reason,
});

export const getRequestProviders = (): RequestProvider[] => {
  const globalWindow = window as Window & TronInjectedWindow;
  const providers: RequestProvider[] = [];

  if (typeof globalWindow.tron?.request === 'function') {
    providers.push({
      name: 'tron.request',
      request: globalWindow.tron.request.bind(globalWindow.tron),
    });
  }

  if (typeof globalWindow.tronLink?.request === 'function') {
    providers.push({
      name: 'tronLink.request',
      request: globalWindow.tronLink.request.bind(globalWindow.tronLink),
    });
  }

  if (typeof globalWindow.tronWeb?.request === 'function') {
    providers.push({
      name: 'tronWeb.request',
      request: globalWindow.tronWeb.request.bind(globalWindow.tronWeb),
    });
  }

  const uniqueProviders: RequestProvider[] = [];
  const seenRequests = new Set<unknown>();
  for (const provider of providers) {
    if (seenRequests.has(provider.request)) {
      continue;
    }
    seenRequests.add(provider.request);
    uniqueProviders.push(provider);
  }

  return uniqueProviders;
};

export const getTypedDataRequestProvider = (): RequestProvider | null => {
  return getRequestProviders()[0] ?? null;
};

export const detectCapabilities = (wallet: WalletContextState): CapabilityMap => {
  const adapter = wallet.wallet?.adapter as {
    multiSign?: (...args: unknown[]) => Promise<unknown>;
    switchChain?: (chainId: string) => Promise<void>;
  } | null;

  const typedDataSupported = Boolean(getTypedDataRequestProvider() ?? getTypedDataSigner());
  const providerRequestSupported = getRequestProviders().length > 0;
  const tip6963Supported =
    typeof window.addEventListener === 'function' &&
    typeof window.dispatchEvent === 'function' &&
    typeof window.CustomEvent === 'function';

  return {
    signTransaction: support(
      typeof wallet.signTransaction === 'function',
      'Wallet adapter does not expose signTransaction().',
    ),
    signMessage: support(typeof wallet.signMessage === 'function', 'Wallet adapter does not expose signMessage().'),
    typedDataSign: support(
      typedDataSupported,
      'Injected wallet does not expose provider.request or trx.signTypedData/_signTypedData for Tron typed-data signing.',
    ),
    providerRequest: support(
      providerRequestSupported,
      'Injected wallet does not expose TIP-1193/TIP-1102 request() interface.',
    ),
    tip6963: support(
      tip6963Supported,
      'Current browser environment does not expose TIP-6963 announce/request event APIs.',
    ),
    switchChain: support(typeof adapter?.switchChain === 'function', 'Wallet adapter does not expose switchChain().'),
    permissionedSigning: support(
      typeof adapter?.multiSign === 'function',
      'Wallet adapter does not expose multiSign() for permissioned transactions.',
    ),
  };
};

export const getTypedDataSigner = () => {
  const trx = getInjectedTrx();
  if (trx?.signTypedData) {
    return {
      name: 'signTypedData',
      signer: trx.signTypedData.bind(trx),
    };
  }

  if (trx?._signTypedData) {
    return {
      name: '_signTypedData',
      signer: trx._signTypedData.bind(trx),
    };
  }

  return null;
};

export const isNileChain = (chainId: string | undefined): boolean => {
  if (!chainId) {
    return false;
  }

  return chainId.toLowerCase() === NILE_CHAIN_ID;
};
