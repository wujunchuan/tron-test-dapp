/**
 * The default contract address for USDT (TRC-20) on Tron.
 */
// export const USDT_CONTRACT_ADDRESS = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
export const USDT_CONTRACT_ADDRESS = "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf";

/**
 * TRON PRO API Key from environment variables.
 * Leave empty to use public API (rate limited).
 */
export const TRON_PRO_API_KEY = import.meta.env.VITE_TRON_PRO_API_KEY || "";

/**
 * Contract addresses by network.
 */
export const CONTRACT_ADDRESSES = {
  nile: {
    USDT: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf", // Nile testnet USDT
  },
};

/**
 * The default Tron network configurations.
 */
export const TRON_NETWORKS = {
  nile: {
    fullHost: "https://nile.trongrid.io",
    name: "Nile",
    chainId: "0xcd8690dc",
  },
};

/**
 * Get the default network key.
 */
export const getDefaultNetworkKey = (): keyof typeof TRON_NETWORKS => {
  return "nile";
};

/**
 * Get TronWeb configuration for a specific network.
 */
export const getTronWebConfig = (
  network: keyof typeof TRON_NETWORKS = getDefaultNetworkKey(),
) => {
  const networkConfig = TRON_NETWORKS[network];
  const config: any = {
    fullHost: networkConfig.fullHost,
  };

  // Only add API key headers if key is provided
  if (TRON_PRO_API_KEY) {
    config.headers = {
      "Content-Type": "application/json",
      "TRON-PRO-API-KEY": TRON_PRO_API_KEY,
    };
  }

  return config;
};

/**
 * Get contract address for a specific network and contract type.
 */
export const getContractAddress = (
  contract: keyof typeof CONTRACT_ADDRESSES.nile,
  network: keyof typeof TRON_NETWORKS = getDefaultNetworkKey(),
) => {
  return CONTRACT_ADDRESSES[network][contract];
};

/**
 * The default network to use in the tests.
 */
export const DEFAULT_NETWORK = TRON_NETWORKS.nile;

/**
 * Default recipient address for testing transactions.
 * Can be overridden with VITE_DEFAULT_RECIPIENT environment variable.
 */
export const DEFAULT_RECIPIENT =
  import.meta.env.VITE_DEFAULT_RECIPIENT ||
  "TEcjynxEx7bPfDByW1uwPgsLCBhqynvpQx"; // Known test address

/**
 * Global default spender address for TRC-20 approve flows.
 * Can be overridden with VITE_DEFAULT_SPENDER_ADDRESS environment variable.
 */
export const DEFAULT_SPENDER_ADDRESS =
  import.meta.env.VITE_DEFAULT_SPENDER_ADDRESS || DEFAULT_RECIPIENT;

/**
 * Global default spender contract for TRC-20 transferFrom flows.
 * Can be overridden with VITE_DEFAULT_SPENDER_CONTRACT environment variable.
 */
export const DEFAULT_SPENDER_CONTRACT =
  import.meta.env.VITE_DEFAULT_SPENDER_CONTRACT || DEFAULT_RECIPIENT;
