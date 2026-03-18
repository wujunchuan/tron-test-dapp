import { useWallet } from '@tronweb3/tronwallet-adapter-react-hooks';
import { WalletActionButton } from '@tronweb3/tronwallet-adapter-react-ui';
import { type FC, useCallback, useMemo } from 'react';
import { TRON_NETWORKS } from '../config';
import { useNetwork } from '../contexts/NetworkContext';
import { useWalletResources } from '../hooks/useWalletResources';
import { dataTestIds } from '../test';
import { Account } from './Account';

type HeaderProps = {};

/**
 * Header component
 */
export const Header: FC<HeaderProps> = () => {
  const { address, connected } = useWallet();
  const { selectedNetwork, switchChain } = useNetwork();
  const { resources, loading: resourcesLoading, error: resourcesError, lastUpdatedAt } = useWalletResources();

  const handleNetworkChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      const network = event.target.value as keyof typeof TRON_NETWORKS;
      void switchChain(network);
    },
    [switchChain],
  );

  const formattedUpdatedAt = useMemo(() => {
    if (!lastUpdatedAt) {
      return null;
    }
    return new Date(lastUpdatedAt).toLocaleTimeString();
  }, [lastUpdatedAt]);

  return (
    <div
      data-testid={dataTestIds.testPage.header.id}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: '1rem',
        marginBottom: '1rem',
        alignItems: 'start',
      }}
    >
      <div style={{ wordWrap: 'break-word' }}>
        <strong>Network:</strong>
        <select
          data-testid={dataTestIds.testPage.header.endpoint}
          value={selectedNetwork}
          onChange={handleNetworkChange}
          style={{
            width: '100%',
            padding: '0.5rem',
            marginTop: '0.5rem',
            border: '1px solid #ccc',
            borderRadius: '4px',
          }}
        >
          {Object.entries(TRON_NETWORKS).map(([key, network]) => (
            <option key={key} value={key}>
              {network.name}
            </option>
          ))}
        </select>
      </div>
      <div style={{ wordWrap: 'break-word' }}>
        <strong>Status:</strong>
        <div data-testid={dataTestIds.testPage.header.connectionStatus}>
          {connected ? 'Connected' : 'Not connected'}
        </div>
      </div>
      <div style={{ wordWrap: 'break-word' }}>
        <strong>Wallet:</strong>
        <div data-testid={dataTestIds.testPage.header.account}>
          {address ? <Account account={address} network={selectedNetwork} /> : 'N/A'}
        </div>
      </div>
      <div style={{ wordWrap: 'break-word' }}>
        <strong>Resources:</strong>
        {connected ? (
          <div style={{ marginTop: '0.5rem', fontSize: '0.9rem', textAlign: 'left' }}>
            <div data-testid={dataTestIds.testPage.header.balance}>
              Balance:{' '}
              {resources
                ? `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(resources.trxBalance)} TRX`
                : '-'}
            </div>
            <div data-testid={dataTestIds.testPage.header.energy}>
              Energy:{' '}
              {resources
                ? `${new Intl.NumberFormat().format(resources.energyAvailable)} / ${new Intl.NumberFormat().format(resources.energyLimit)}`
                : '-'}
            </div>
            <div data-testid={dataTestIds.testPage.header.bandwidth}>
              Bandwidth:{' '}
              {resources
                ? `${new Intl.NumberFormat().format(resources.bandwidthAvailable)} / ${new Intl.NumberFormat().format(resources.bandwidthLimit)}`
                : '-'}
            </div>
            {resourcesLoading ? <div style={{ color: '#666' }}>Refreshing...</div> : null}
            {resourcesError ? <div style={{ color: '#c62828' }}>{resourcesError}</div> : null}
            {formattedUpdatedAt ? <div style={{ color: '#666' }}>Updated: {formattedUpdatedAt}</div> : null}
          </div>
        ) : (
          <div style={{ marginTop: '0.5rem' }}>Connect wallet to view balance/resources.</div>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <WalletActionButton
          data-testid={connected ? dataTestIds.testPage.header.disconnect : dataTestIds.testPage.header.connect}
          style={{
            backgroundColor: '#512da8',
            borderColor: '#512da8',
            color: 'white',
          }}
        />
      </div>
    </div>
  );
};
