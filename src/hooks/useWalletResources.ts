import { useWallet } from '@tronweb3/tronwallet-adapter-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { useTronWeb } from './useTronWeb';

interface ResourceSnapshot {
  trxBalance: number;
  energyUsed: number;
  energyLimit: number;
  energyAvailable: number;
  bandwidthUsed: number;
  bandwidthLimit: number;
  bandwidthAvailable: number;
}

interface UseWalletResourcesResult {
  resources: ResourceSnapshot | null;
  loading: boolean;
  error: string | null;
  lastUpdatedAt: number | null;
}

const POLL_INTERVAL_MS = 15_000;

const normalizeError = (value: unknown): string => {
  if (value instanceof Error && value.message) {
    return value.message;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return value;
  }
  return 'Failed to load wallet balance/resources.';
};

export const useWalletResources = (): UseWalletResourcesResult => {
  const { address, connected } = useWallet();
  const tronWeb = useTronWeb();

  const [resources, setResources] = useState<ResourceSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!connected || !address) {
      setResources(null);
      setError(null);
      setLoading(false);
      setLastUpdatedAt(null);
      return;
    }

    let mounted = true;

    const load = async () => {
      if (!mounted) {
        return;
      }

      setLoading(true);
      try {
        const [balanceInSun, accountResources, bandwidthAvailable] = await Promise.all([
          tronWeb.trx.getBalance(address),
          tronWeb.trx.getAccountResources(address),
          tronWeb.trx.getBandwidth(address),
        ]);

        if (!mounted) {
          return;
        }

        const energyUsed = accountResources.EnergyUsed ?? 0;
        const energyLimit = accountResources.EnergyLimit ?? 0;
        const energyAvailable = Math.max(energyLimit - energyUsed, 0);

        const bandwidthUsed = (accountResources.NetUsed ?? 0) + (accountResources.freeNetUsed ?? 0);
        const bandwidthLimit = (accountResources.NetLimit ?? 0) + (accountResources.freeNetLimit ?? 0);
        const bandwidthAvailableByAccount = Math.max(bandwidthLimit - bandwidthUsed, 0);
        const safeBandwidthAvailable =
          Number.isFinite(bandwidthAvailable) && bandwidthAvailable >= 0
            ? bandwidthAvailable
            : bandwidthAvailableByAccount;

        setResources({
          trxBalance: balanceInSun / 1_000_000,
          energyUsed,
          energyLimit,
          energyAvailable,
          bandwidthUsed,
          bandwidthLimit,
          bandwidthAvailable: safeBandwidthAvailable,
        });
        setError(null);
        setLastUpdatedAt(Date.now());
      } catch (reason) {
        if (!mounted) {
          return;
        }
        setError(normalizeError(reason));
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void load();
    const timer = window.setInterval(() => {
      void load();
    }, POLL_INTERVAL_MS);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [address, connected, tronWeb]);

  return useMemo(
    () => ({
      resources,
      loading,
      error,
      lastUpdatedAt,
    }),
    [resources, loading, error, lastUpdatedAt],
  );
};
