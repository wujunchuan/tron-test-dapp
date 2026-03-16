import type { CSSProperties, FC } from 'react';
import { dataTestIds } from '../../test';
import { Button } from '../Button';
import type { CapabilityMap, ScenarioResult } from '../../scenarios/types';

interface ResultsExportProps {
  walletName: string;
  walletAddress: string | null;
  chainId: string;
  networkKey: string;
  capabilities: CapabilityMap;
  fixtureWarnings: string[];
  fixtureErrors: string[];
  results: ScenarioResult[];
}

const exportJsonTestId = dataTestIds.testPage.results.export;
const exportPayloadTestId = dataTestIds.testPage.results.payload;

const preStyle: CSSProperties = {
  border: '2px solid #ccc',
  borderRadius: '4px',
  padding: '10px',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-all',
  maxHeight: '320px',
  overflow: 'auto',
  backgroundColor: '#f8f8f8',
  color: '#222',
};

export const ResultsExport: FC<ResultsExportProps> = ({
  walletName,
  walletAddress,
  chainId,
  networkKey,
  capabilities,
  fixtureWarnings,
  fixtureErrors,
  results,
}) => {
  const payload = {
    exportedAt: new Date().toISOString(),
    summary: {
      totalScenarios: results.length,
      success: results.filter((result) => result.status === 'success').length,
      error: results.filter((result) => result.status === 'error').length,
      unsupported: results.filter((result) => result.status === 'unsupported').length,
    },
    wallet: {
      walletName,
      walletAddress,
      chainId,
      networkKey,
    },
    capabilities,
    fixtures: {
      warnings: fixtureWarnings,
      errors: fixtureErrors,
    },
    results,
  };

  const payloadText = JSON.stringify(payload, null, 2);

  const downloadExport = () => {
    const blob = new Blob([payloadText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const timestamp = new Date().toISOString().replace(/:/gu, '-');

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `tron-compat-results-${timestamp}.json`;
    anchor.click();

    URL.revokeObjectURL(url);
  };

  return (
    <div
      style={{
        border: '1px solid #ccc',
        borderRadius: '8px',
        boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
        textAlign: 'left',
        marginBottom: '1rem',
      }}
    >
      <div
        style={{
          color: '#ffffff',
          backgroundColor: '#263238',
          padding: '0.5rem 1rem',
          borderTopLeftRadius: '8px',
          borderTopRightRadius: '8px',
        }}
      >
        <h3 style={{ margin: 0 }}>Compatibility Results</h3>
      </div>
      <div style={{ padding: '1rem' }}>
        <div style={{ marginBottom: '0.75rem' }}>
          <Button data-testid={exportJsonTestId} onClick={downloadExport} disabled={results.length === 0}>
            Export Results JSON
          </Button>
        </div>

        <pre data-testid={exportPayloadTestId} style={preStyle}>
          {payloadText}
        </pre>
      </div>
    </div>
  );
};
