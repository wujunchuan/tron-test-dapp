/**
 * The default contract address for USDT (TRC-20) on Tron.
 */
// Mainnet: TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t
// Nile testnet: TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf
export const USDT_CONTRACT_ADDRESS = 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf';

/**
 * TRON PRO API Key from environment variables.
 * Leave empty to use public API (rate limited).
 */
export const TRON_PRO_API_KEY = import.meta.env.VITE_TRON_PRO_API_KEY || '';

/**
 * Contract addresses by network.
 */
export const CONTRACT_ADDRESSES = {
  nile: {
    USDT: import.meta.env.VITE_NILE_USDT_ADDRESS || 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf', // Nile testnet USDT
  },
  shasta: {
    // Shasta does not have a canonical USDT address. Keep overrideable.
    USDT: import.meta.env.VITE_SHASTA_USDT_ADDRESS || '',
  },
  mainnet: {
    USDT: import.meta.env.VITE_MAINNET_USDT_ADDRESS || 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', // Mainnet USDT
  },
};

/**
 * The default Tron network configurations.
 */
export const TRON_NETWORKS = {
  nile: {
    fullHost: 'https://nile.trongrid.io',
    name: 'Nile',
    chainId: '0xcd8690dc',
    tronScanBaseUrl: 'https://nile.tronscan.org',
  },
  shasta: {
    fullHost: 'https://api.shasta.trongrid.io',
    name: 'Shasta',
    chainId: '0x94a9059e',
    tronScanBaseUrl: 'https://shasta.tronscan.org',
  },
  mainnet: {
    fullHost: 'https://api.trongrid.io',
    name: 'Main',
    chainId: '0x2b6653dc',
    tronScanBaseUrl: 'https://tronscan.org',
  },
};

export type NetworkKey = keyof typeof TRON_NETWORKS;

/**
 * Get the default network key.
 */
export const getDefaultNetworkKey = (): NetworkKey => {
  return 'nile';
};

/**
 * Get TronWeb configuration for a specific network.
 */
export const getTronWebConfig = (network: NetworkKey = getDefaultNetworkKey()) => {
  const networkConfig = TRON_NETWORKS[network];
  const config: any = {
    fullHost: networkConfig.fullHost,
  };

  // Only add API key headers if key is provided
  if (TRON_PRO_API_KEY) {
    config.headers = {
      'Content-Type': 'application/json',
      'TRON-PRO-API-KEY': TRON_PRO_API_KEY,
    };
  }

  return config;
};

/**
 * Get contract address for a specific network and contract type.
 */
export const getContractAddress = (
  contract: keyof typeof CONTRACT_ADDRESSES.nile,
  network: NetworkKey = getDefaultNetworkKey(),
) => {
  return CONTRACT_ADDRESSES[network][contract];
};

export const getTronScanAddressUrl = (address: string, network: NetworkKey = getDefaultNetworkKey()) => {
  return `${TRON_NETWORKS[network].tronScanBaseUrl}/#/address/${address}`;
};

export const getTronScanTransactionUrl = (txid: string, network: NetworkKey = getDefaultNetworkKey()) => {
  return `${TRON_NETWORKS[network].tronScanBaseUrl}/#/transaction/${txid}`;
};

/**
 * The default network to use in the tests.
 */
export const DEFAULT_NETWORK = TRON_NETWORKS.nile;

/**
 * Default recipient address for testing transactions.
 * Can be overridden with VITE_DEFAULT_RECIPIENT environment variable.
 */
export const DEFAULT_RECIPIENT = import.meta.env.VITE_DEFAULT_RECIPIENT || 'TEcjynxEx7bPfDByW1uwPgsLCBhqynvpQx'; // Known test address

/**
 * Global default spender address for TRC-20 approve flows.
 * Can be overridden with VITE_DEFAULT_SPENDER_ADDRESS environment variable.
 */
export const DEFAULT_SPENDER_ADDRESS = import.meta.env.VITE_DEFAULT_SPENDER_ADDRESS || DEFAULT_RECIPIENT;

/**
 * Global default spender contract for TRC-20 transferFrom flows.
 * Can be overridden with VITE_DEFAULT_SPENDER_CONTRACT environment variable.
 */
export const DEFAULT_SPENDER_CONTRACT = import.meta.env.VITE_DEFAULT_SPENDER_CONTRACT || DEFAULT_RECIPIENT;
