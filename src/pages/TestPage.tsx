import { useWallet } from '@tronweb3/tronwallet-adapter-react-hooks';
import { type CSSProperties, type FC, useEffect, useMemo, useState } from 'react';
import { Header } from '../components/Header';
import { ResultsExport } from '../components/scenarios/ResultsExport';
import { ScenarioCard } from '../components/scenarios/ScenarioCard';
import { TRON_NETWORKS } from '../config';
import { useNetwork } from '../contexts/NetworkContext';
import { useTronWeb } from '../hooks/useTronWeb';
import { detectCapabilities } from '../scenarios/capabilities';
import { scenarioDefinitions } from '../scenarios/definitions';
import { getFallbackFixtures, loadFixtures as loadFixturesByNetwork } from '../scenarios/fixtures';
import type { ScenarioExecutionContext, ScenarioId, ScenarioResult } from '../scenarios/types';

const warningStyle: CSSProperties = {
  border: '1px solid #ffcc80',
  background: '#fff8e1',
  color: '#8d6e63',
  borderRadius: '6px',
  padding: '0.75rem',
  textAlign: 'left',
  marginBottom: '1rem',
};

const errorStyle: CSSProperties = {
  border: '1px solid #ef9a9a',
  background: '#ffebee',
  color: '#c62828',
  borderRadius: '6px',
  padding: '0.75rem',
  textAlign: 'left',
  marginBottom: '1rem',
};

export const TestPage: FC = () => {
  const wallet = useWallet();
  const { selectedNetwork } = useNetwork();
  const tronWeb = useTronWeb();

  const [fixtures, setFixtures] = useState(() => getFallbackFixtures(selectedNetwork));
  const [fixturesReady, setFixturesReady] = useState(false);
  const [fixtureWarnings, setFixtureWarnings] = useState<string[]>([]);
  const [fixtureErrors, setFixtureErrors] = useState<string[]>([]);

  const [resultsByScenario, setResultsByScenario] = useState<Partial<Record<ScenarioId, ScenarioResult>>>({});

  useEffect(() => {
    let mounted = true;

    const loadFixtures = async () => {
      const result = await loadFixturesByNetwork(selectedNetwork);

      if (!mounted) {
        return;
      }

      if (result.fixtures) {
        setFixtures(result.fixtures);
        setFixturesReady(result.valid);
      } else {
        setFixtures(getFallbackFixtures(selectedNetwork));
        setFixturesReady(false);
      }

      setFixtureWarnings(result.warnings);
      setFixtureErrors(result.errors);
    };

    void loadFixtures();

    return () => {
      mounted = false;
    };
  }, [selectedNetwork]);

  const capabilities = useMemo(() => detectCapabilities(wallet), [wallet]);

  const chainId = TRON_NETWORKS[selectedNetwork].chainId;
  const walletName = wallet.wallet?.adapter.name ?? 'No Wallet Selected';

  const executionContext = useMemo<ScenarioExecutionContext>(
    () => ({
      tronWeb,
      wallet,
      walletName,
      walletAddress: wallet.address,
      chainId,
      networkKey: selectedNetwork,
      capabilities,
      fixtures,
    }),
    [tronWeb, wallet, walletName, chainId, selectedNetwork, capabilities, fixtures],
  );

  const orderedResults = useMemo(() => {
    return scenarioDefinitions
      .map((scenario) => resultsByScenario[scenario.id])
      .filter((result): result is ScenarioResult => Boolean(result));
  }, [resultsByScenario]);

  return (
    <div style={{ padding: '1rem' }}>
      <div
        style={{
          marginBottom: '2rem',
        }}
      >
        <Header />
      </div>

      {fixtureErrors.length > 0 ? (
        <div style={errorStyle}>
          <strong>Fixture validation failed:</strong>
          <ul style={{ marginTop: '0.5rem', marginBottom: 0 }}>
            {fixtureErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {fixtureWarnings.length > 0 ? (
        <div style={warningStyle}>
          <strong>Fixture warnings:</strong>
          <ul style={{ marginTop: '0.5rem', marginBottom: 0 }}>
            {fixtureWarnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <ResultsExport
        walletName={walletName}
        walletAddress={wallet.address}
        chainId={chainId}
        networkKey={selectedNetwork}
        capabilities={capabilities}
        fixtureWarnings={fixtureWarnings}
        fixtureErrors={fixtureErrors}
        results={orderedResults}
      />

      <div className="grid">
        {scenarioDefinitions.map((definition) => (
          <ScenarioCard
            key={definition.id}
            definition={definition}
            context={executionContext}
            fixturesReady={fixturesReady}
            lastResult={resultsByScenario[definition.id]}
            onResult={(scenarioId, result) => {
              setResultsByScenario((previous) => ({
                ...previous,
                [scenarioId]: result,
              }));
            }}
          />
        ))}
      </div>
    </div>
  );
};
