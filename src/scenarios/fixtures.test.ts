import { describe, expect, test } from 'vitest';
import { FALLBACK_NILE_FIXTURES, NILE_CHAIN_ID, getFallbackFixtures, validateFixtures, validateNileFixtures } from './fixtures';

describe('validateNileFixtures', () => {
  test('accepts fallback fixture shape', () => {
    const result = validateNileFixtures(FALLBACK_NILE_FIXTURES);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  test('rejects wrong chain id', () => {
    const invalid = {
      ...FALLBACK_NILE_FIXTURES,
      network: {
        ...FALLBACK_NILE_FIXTURES.network,
        chainId: '0x0',
      },
    };

    const result = validateNileFixtures(invalid);
    expect(result.valid).toBe(false);
    expect(result.errors.join(' ')).toContain(NILE_CHAIN_ID);
  });

  test('rejects invalid token id', () => {
    const invalid = {
      ...FALLBACK_NILE_FIXTURES,
      tokens: {
        trc10TokenId: 'not-a-number',
      },
    };

    const result = validateNileFixtures(invalid);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('tokens.trc10TokenId must be a numeric string.');
  });

  test('supports non-nile fixture validation by selected network', () => {
    const shastaFixtures = getFallbackFixtures('shasta');
    const result = validateFixtures(shastaFixtures, 'shasta');

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});
