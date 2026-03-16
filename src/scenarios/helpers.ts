export const toSun = (value: string, decimals = 6): number => {
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed) || !Number.isFinite(parsed)) {
    throw new Error(`Invalid number value: ${value}`);
  }

  if (parsed <= 0) {
    throw new Error('Amount must be greater than 0.');
  }

  return Math.floor(parsed * 10 ** decimals);
};

export const toIntegerAmount = (value: string): number => {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    throw new Error('Amount must be a positive integer.');
  }
  return parsed;
};

export const toHexChainIdNumber = (chainId: string): number => {
  const normalized = chainId.toLowerCase().startsWith('0x') ? chainId : `0x${chainId}`;
  const parsed = Number.parseInt(normalized, 16);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid chain id: ${chainId}`);
  }
  return parsed;
};

export const normalizeHexString = (value: string): string => {
  return value.toLowerCase().startsWith('0x') ? value.slice(2) : value;
};

export const parseBoolLike = (value: string): boolean => {
  return value === 'true';
};

export const getStringField = (value: string | undefined, fallback: string): string => {
  if (typeof value !== 'string') {
    return fallback;
  }
  return value.trim() === '' ? fallback : value.trim();
};
