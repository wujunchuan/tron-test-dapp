import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { ScenarioCard } from './ScenarioCard';
import type { ScenarioDefinition, ScenarioExecutionContext, ScenarioResult } from '../../scenarios/types';

const context: ScenarioExecutionContext = {
  tronWeb: {} as any,
  wallet: {
    connected: true,
  } as any,
  walletName: 'MockWallet',
  walletAddress: 'TMockAddress',
  chainId: '0xcd8690dc',
  networkKey: 'nile',
  capabilities: {
    signTransaction: { supported: true },
    signMessage: { supported: true },
    typedDataSign: { supported: true },
    providerRequest: { supported: true },
    tip6963: { supported: true },
    switchChain: { supported: true },
    permissionedSigning: { supported: true },
  },
  fixtures: {} as any,
};

const definition: ScenarioDefinition = {
  id: 'sendTRX',
  title: 'Mock Scenario',
  description: 'Mock description',
  requires: ['signTransaction'],
  supportsBroadcast: true,
  cardTestId: 'mock.card',
  signButtonTestId: 'mock.sign',
  sendButtonTestId: 'mock.send',
  resultTestId: 'mock.result',
  fields: [
    {
      key: 'amount',
      label: 'Amount',
      type: 'number',
      defaultValue: '1',
      testId: 'mock.amount',
    },
  ],
  run: async ({ mode }) => {
    return {
      scenarioId: 'sendTRX',
      mode,
      status: 'success',
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      durationMs: 1,
      walletName: 'MockWallet',
      walletAddress: 'TMockAddress',
      chainId: '0xcd8690dc',
      networkKey: 'nile',
      requestPayload: { amount: '1' },
      parsed: { ok: true },
      signatureVerification: {
        method: 'transaction',
        expectedAddress: 'TMockAddress',
        recoveredAddresses: ['TMockAddress'],
        matched: true,
      },
      steps: [],
    } satisfies ScenarioResult;
  },
};

const Wrapper = ({ onResult }: { onResult: ReturnType<typeof vi.fn> }) => {
  const [lastResult, setLastResult] = useState<ScenarioResult | undefined>(undefined);

  return (
    <ScenarioCard
      definition={definition}
      context={context}
      fixturesReady={true}
      lastResult={lastResult}
      onResult={(scenarioId, result) => {
        setLastResult(result);
        onResult(scenarioId, result);
      }}
    />
  );
};

describe('ScenarioCard', () => {
  test('renders fields and runs scenario on sign click', async () => {
    const onResult = vi.fn();
    render(<Wrapper onResult={onResult} />);

    expect(screen.getByTestId('mock.card')).toBeDefined();
    expect(screen.getByTestId('mock.amount')).toBeDefined();

    fireEvent.click(screen.getByTestId('mock.sign'));

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('mock.result').textContent).toContain('"status": "success"');
    });

    fireEvent.click(screen.getByTestId('testpage.scenarios.sendtrx.vertify'));

    await waitFor(() => {
      expect(screen.getByTestId('testpage.scenarios.sendtrx.vertify.result').textContent).toContain('TMockAddress');
    });
  });
});
