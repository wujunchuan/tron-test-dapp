import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ResultsExport } from './ResultsExport';
import type { ScenarioResult } from '../../scenarios/types';

const baseProps = {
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
  fixtureWarnings: [],
  fixtureErrors: [],
};

const sampleResult: ScenarioResult = {
  scenarioId: 'sendTRX',
  mode: 'signOnly',
  status: 'success',
  startedAt: new Date().toISOString(),
  endedAt: new Date().toISOString(),
  durationMs: 1,
  walletName: 'MockWallet',
  walletAddress: 'TMockAddress',
  chainId: '0xcd8690dc',
  networkKey: 'nile',
  steps: [],
};

describe('ResultsExport', () => {
  const createObjectURL = vi.fn(() => 'blob:test');
  const revokeObjectURL = vi.fn();
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalAnchorClick = HTMLAnchorElement.prototype.click;
  const anchorClick = vi.fn();

  beforeEach(() => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    });
    Object.defineProperty(HTMLAnchorElement.prototype, 'click', {
      configurable: true,
      writable: true,
      value: anchorClick,
    });
  });

  afterEach(() => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: originalCreateObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: originalRevokeObjectURL,
    });
    Object.defineProperty(HTMLAnchorElement.prototype, 'click', {
      configurable: true,
      writable: true,
      value: originalAnchorClick,
    });
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
    anchorClick.mockClear();
    cleanup();
  });

  test('disables export when no results are available', () => {
    render(<ResultsExport {...baseProps} results={[]} />);

    const button = screen.getByTestId('testpage.results.export') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  test('renders payload and triggers download when export is clicked', () => {
    render(<ResultsExport {...baseProps} results={[sampleResult]} />);

    const payloads = screen.getAllByTestId('testpage.results.payload');
    const payload = payloads[payloads.length - 1];
    expect(payload).toBeDefined();
    expect(payload.textContent).toContain('"summary"');

    const button = screen.getByTestId('testpage.results.export');
    fireEvent.click(button);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(anchorClick).toHaveBeenCalledTimes(1);
  });
});
