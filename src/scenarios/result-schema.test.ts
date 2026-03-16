import { describe, expect, test } from 'vitest';
import { createResultBase, createUnsupportedResult, markResultError, markResultSuccess } from './engine';

const context = {
  tronWeb: {} as any,
  wallet: {} as any,
  walletName: 'MockWallet',
  walletAddress: 'TMockAddress',
  chainId: '0xcd8690dc',
  networkKey: 'nile',
  capabilities: {} as any,
  fixtures: {} as any,
};

describe('scenario result schema', () => {
  test('success result includes metadata and duration', () => {
    const result = createResultBase({
      scenarioId: 'sendTRX',
      mode: 'signOnly',
      context,
      requestPayload: { amount: '1' },
    });

    markResultSuccess(result, {
      parsed: { ok: true },
    });

    expect(result.status).toBe('success');
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(result.walletName).toBe('MockWallet');
    expect(result.parsed).toEqual({ ok: true });
  });

  test('error result preserves error details', () => {
    const result = createResultBase({
      scenarioId: 'sendUSDT',
      mode: 'signAndSend',
      context,
    });

    markResultError(result, new Error('boom'));

    expect(result.status).toBe('error');
    expect(result.error?.message).toBe('boom');
  });

  test('unsupported result has explicit reason', () => {
    const result = createUnsupportedResult(
      {
        scenarioId: 'signTypedData',
        mode: 'signOnly',
        context,
      },
      'typed-data is unavailable',
    );

    expect(result.status).toBe('unsupported');
    expect(result.unsupportedReason).toContain('typed-data');
  });
});
