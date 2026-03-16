import type { WalletContextState } from '@tronweb3/tronwallet-adapter-react-hooks';
import { NILE_CHAIN_ID } from './fixtures';
import type { CapabilityMap, CapabilitySupport } from './types';

interface TronInjectedObject {
  tronWeb?: {
    trx?: TronInjectedTrx;
  };
}

interface TronInjectedTrx {
  signTypedData?: (...args: unknown[]) => Promise<string>;
  _signTypedData?: (...args: unknown[]) => Promise<string>;
}

const getInjectedTrx = (): TronInjectedTrx | undefined => {
  const globalWindow = window as Window & {
    tronLink?: TronInjectedObject;
    tronWeb?: TronInjectedObject['tronWeb'];
  };

  return globalWindow.tronLink?.tronWeb?.trx ?? globalWindow.tronWeb?.trx;
};

const support = (supported: boolean, reason?: string): CapabilitySupport => ({
  supported,
  reason: supported ? undefined : reason,
});

export const detectCapabilities = (wallet: WalletContextState): CapabilityMap => {
  const adapter = wallet.wallet?.adapter as {
    multiSign?: (...args: unknown[]) => Promise<unknown>;
    switchChain?: (chainId: string) => Promise<void>;
  } | null;

  const typedDataSigner = getInjectedTrx();
  const typedDataSupported =
    typeof typedDataSigner?.signTypedData === 'function' || typeof typedDataSigner?._signTypedData === 'function';

  return {
    signTransaction: support(
      typeof wallet.signTransaction === 'function',
      'Wallet adapter does not expose signTransaction().',
    ),
    signMessage: support(typeof wallet.signMessage === 'function', 'Wallet adapter does not expose signMessage().'),
    typedDataSign: support(
      typedDataSupported,
      'Injected wallet does not expose trx.signTypedData/_signTypedData for Tron typed-data signing.',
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
