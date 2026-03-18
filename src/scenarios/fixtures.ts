import { TronWeb } from 'tronweb';
import { DEFAULT_RECIPIENT, type NetworkKey, TRON_NETWORKS, getContractAddress } from '../config';

export const NILE_CHAIN_ID = '0xcd8690dc';
export const NILE_NETWORK_KEY = 'nile';
export const NILE_FIXTURE_URL = '/fixtures/nile-fixtures.json';
export const getFixtureUrl = (network: NetworkKey): string => `/fixtures/${network}-fixtures.json`;

export interface ContractTemplate {
  abi: unknown[];
  bytecode: string;
}

export interface NileFixtureConfig {
  status: 'template' | 'active';
  version: string;
  network: {
    key: string;
    chainId: string;
    fullHost: string;
  };
  contracts: {
    usdt: string;
    trc20Spender: string;
    dexRouter: string;
  };
  tokens: {
    trc10TokenId: string;
  };
  addresses: {
    defaultRecipient: string;
    delegateReceiver: string;
    permissionCoSigner: string;
  };
  contractTemplates: {
    deployTarget: ContractTemplate;
  };
  metadata: {
    generatedAt: string;
    generatedBy: string;
    notes?: string;
  };
}

export interface FixtureValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  fixtures?: NileFixtureConfig;
}

export interface FixtureLoadResult extends FixtureValidationResult {
  source: 'local-file' | 'missing' | 'invalid-json';
}

const getMissingFixtureWarnings = (network: NetworkKey, fixtureUrl: string, detail?: string): string[] => {
  const baseWarning =
    network === NILE_NETWORK_KEY
      ? 'Run `yarn fixtures:nile` to generate a Nile fixture file.'
      : `Create ${fixtureUrl} with ${network} fixture addresses to run full contract scenarios.`;

  if (!detail) {
    return [baseWarning];
  }

  return [baseWarning, detail];
};

const buildMissingFixtureResult = (network: NetworkKey, fixtureUrl: string, detail?: string): FixtureLoadResult => {
  return {
    valid: false,
    errors: network === NILE_NETWORK_KEY ? [`Fixture file not found at ${fixtureUrl}.`] : [],
    warnings: getMissingFixtureWarnings(network, fixtureUrl, detail),
    source: 'missing',
  };
};

const REQUIRED_ADDRESS_PATHS: Array<keyof NileFixtureConfig['contracts']> = ['usdt', 'trc20Spender', 'dexRouter'];

const REQUIRED_CONTACT_PATHS: Array<keyof NileFixtureConfig['addresses']> = [
  'defaultRecipient',
  'delegateReceiver',
  'permissionCoSigner',
];

const isHexBytecode = (value: unknown): value is string => {
  return typeof value === 'string' && /^[0-9a-f]+$/iu.test(value) && value.length > 0;
};

const isPlaceholder = (value: string): boolean => {
  return value.startsWith('TEMPLATE_');
};

const isLikelyTronAddress = (value: string): boolean => {
  return /^T[1-9A-HJ-NP-Za-km-z]{33}$/u.test(value);
};

const ensureAddress = (value: unknown, path: string, errors: string[], warnings: string[]) => {
  if (typeof value !== 'string') {
    errors.push(`${path} must be a string.`);
    return;
  }

  if (isPlaceholder(value)) {
    warnings.push(`${path} is still a template placeholder.`);
    return;
  }

  if (!TronWeb.isAddress(value) && !isLikelyTronAddress(value)) {
    errors.push(`${path} is not a valid Tron address.`);
  }
};

export const validateFixtures = (
  value: unknown,
  expectedNetwork: NetworkKey = NILE_NETWORK_KEY,
): FixtureValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!value || typeof value !== 'object') {
    return {
      valid: false,
      errors: ['Fixture file must be a JSON object.'],
      warnings,
    };
  }

  const fixtures = value as Partial<NileFixtureConfig>;

  if (fixtures.status !== 'template' && fixtures.status !== 'active') {
    errors.push('status must be either "template" or "active".');
  }

  if (fixtures.status === 'template') {
    warnings.push(
      expectedNetwork === NILE_NETWORK_KEY
        ? 'Template fixture is in use. Run `yarn fixtures:nile` to deploy dedicated contracts.'
        : `Template fixture is in use for ${expectedNetwork}. Provide real contract addresses in ${getFixtureUrl(expectedNetwork)} for full coverage.`,
    );
  }

  if (!fixtures.version || typeof fixtures.version !== 'string') {
    errors.push('version must be a string.');
  }

  if (!fixtures.network || typeof fixtures.network !== 'object') {
    errors.push('network is required.');
  } else {
    if (fixtures.network.key !== expectedNetwork) {
      errors.push(`network.key must be "${expectedNetwork}".`);
    }
    if (fixtures.network.chainId !== TRON_NETWORKS[expectedNetwork].chainId) {
      errors.push(`network.chainId must be "${TRON_NETWORKS[expectedNetwork].chainId}".`);
    }
  }

  if (!fixtures.contracts || typeof fixtures.contracts !== 'object') {
    errors.push('contracts is required.');
  } else {
    for (const key of REQUIRED_ADDRESS_PATHS) {
      ensureAddress(fixtures.contracts[key], `contracts.${key}`, errors, warnings);
    }
  }

  if (!fixtures.addresses || typeof fixtures.addresses !== 'object') {
    errors.push('addresses is required.');
  } else {
    for (const key of REQUIRED_CONTACT_PATHS) {
      ensureAddress(fixtures.addresses[key], `addresses.${key}`, errors, warnings);
    }
  }

  if (!fixtures.tokens || typeof fixtures.tokens !== 'object') {
    errors.push('tokens is required.');
  } else {
    const trc10TokenId = fixtures.tokens.trc10TokenId;
    if (!trc10TokenId || typeof trc10TokenId !== 'string' || !/^\d+$/u.test(trc10TokenId)) {
      errors.push('tokens.trc10TokenId must be a numeric string.');
    }
  }

  if (!fixtures.contractTemplates || typeof fixtures.contractTemplates !== 'object') {
    errors.push('contractTemplates is required.');
  } else {
    const deployTarget = fixtures.contractTemplates.deployTarget;
    if (!deployTarget || typeof deployTarget !== 'object') {
      errors.push('contractTemplates.deployTarget is required.');
    } else {
      if (!Array.isArray(deployTarget.abi)) {
        errors.push('contractTemplates.deployTarget.abi must be an array.');
      }
      if (!isHexBytecode(deployTarget.bytecode)) {
        errors.push('contractTemplates.deployTarget.bytecode must be a non-empty hex string without 0x prefix.');
      }
    }
  }

  if (!fixtures.metadata || typeof fixtures.metadata !== 'object') {
    errors.push('metadata is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    fixtures: errors.length === 0 ? (fixtures as NileFixtureConfig) : undefined,
  };
};

export const validateNileFixtures = (value: unknown): FixtureValidationResult => {
  return validateFixtures(value, NILE_NETWORK_KEY);
};

export const loadFixtures = async (network: NetworkKey = NILE_NETWORK_KEY): Promise<FixtureLoadResult> => {
  const fixtureUrl = getFixtureUrl(network);
  try {
    const response = await fetch(fixtureUrl, {
      cache: 'no-store',
    });

    if (!response.ok) {
      return buildMissingFixtureResult(network, fixtureUrl);
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      const textBody = await response.text();
      const looksLikeHtml = /^\s*<!doctype html/iu.test(textBody) || /^\s*<html/iu.test(textBody);
      const detail = looksLikeHtml
        ? `Received HTML from ${fixtureUrl}. This usually means the fixture file does not exist yet.`
        : `Unexpected response content-type "${contentType || 'unknown'}" from ${fixtureUrl}.`;

      return buildMissingFixtureResult(network, fixtureUrl, detail);
    }

    let rawJson: unknown;
    try {
      rawJson = (await response.json()) as unknown;
    } catch (error) {
      const detail =
        error instanceof Error ? `Failed to parse fixture JSON: ${error.message}` : 'Failed to parse fixture JSON.';
      return buildMissingFixtureResult(network, fixtureUrl, detail);
    }

    const validation = validateFixtures(rawJson, network);

    return {
      ...validation,
      source: validation.valid ? 'local-file' : 'invalid-json',
    };
  } catch (error) {
    return {
      valid: false,
      errors: [network === NILE_NETWORK_KEY && error instanceof Error ? error.message : 'Failed to load fixture file.'],
      warnings: getMissingFixtureWarnings(
        network,
        fixtureUrl,
        error instanceof Error ? error.message : 'Failed to fetch fixture file.',
      ),
      source: 'missing',
    };
  }
};

export const loadNileFixtures = async (): Promise<FixtureLoadResult> => {
  return loadFixtures(NILE_NETWORK_KEY);
};

export const FALLBACK_NILE_FIXTURES: NileFixtureConfig = {
  status: 'template',
  version: '1.0.0',
  network: {
    key: NILE_NETWORK_KEY,
    chainId: NILE_CHAIN_ID,
    fullHost: 'https://nile.trongrid.io',
  },
  contracts: {
    usdt: 'TXLAQ63Xg1NAzckPwKHvzw7CSEmLMEqcdj',
    trc20Spender: 'TEcjynxEx7bPfDByW1uwPgsLCBhqynvpQx',
    dexRouter: 'TEcjynxEx7bPfDByW1uwPgsLCBhqynvpQx',
  },
  tokens: {
    trc10TokenId: '1005416',
  },
  addresses: {
    defaultRecipient: 'TEcjynxEx7bPfDByW1uwPgsLCBhqynvpQx',
    delegateReceiver: 'TEcjynxEx7bPfDByW1uwPgsLCBhqynvpQx',
    permissionCoSigner: 'TEcjynxEx7bPfDByW1uwPgsLCBhqynvpQx',
  },
  contractTemplates: {
    deployTarget: {
      abi: [
        {
          inputs: [{ internalType: 'uint256', name: 'initialValue', type: 'uint256' }],
          stateMutability: 'nonpayable',
          type: 'constructor',
        },
        {
          anonymous: false,
          inputs: [
            {
              indexed: false,
              internalType: 'uint256',
              name: 'newValue',
              type: 'uint256',
            },
          ],
          name: 'ValueChanged',
          type: 'event',
        },
        {
          inputs: [{ internalType: 'uint256', name: 'newValue', type: 'uint256' }],
          name: 'setValue',
          outputs: [],
          stateMutability: 'nonpayable',
          type: 'function',
        },
        {
          inputs: [],
          name: 'value',
          outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
          stateMutability: 'view',
          type: 'function',
        },
      ],
      bytecode:
        '608060405234801561000f575f80fd5b5060405161022338038061022383398181016040528101906100319190610074565b805f819055505061009f565b5f80fd5b5f819050919050565b61005381610041565b811461005d575f80fd5b50565b5f8151905061006e8161004a565b92915050565b5f602082840312156100895761008861003d565b5b5f61009684828501610060565b91505092915050565b610177806100ac5f395ff3fe608060405234801561000f575f80fd5b5060043610610034575f3560e01c80633fa4f245146100385780635524107714610056575b5f80fd5b610040610072565b60405161004d91906100cf565b60405180910390f35b610070600480360381019061006b9190610116565b610077565b005b5f5481565b805f819055507f93fe6d397c74fdf1402a8b72e47b68512f0510d7b98a4bc4cbdf6ac7108b3c59816040516100ac91906100cf565b60405180910390a150565b5f819050919050565b6100c9816100b7565b82525050565b5f6020820190506100e25f8301846100c0565b92915050565b5f80fd5b6100f5816100b7565b81146100ff575f80fd5b50565b5f81359050610110816100ec565b92915050565b5f6020828403121561012b5761012a6100e8565b5b5f61013884828501610102565b9150509291505056fea2646970667358221220378dbc16f6af39817411fcd687e5e22a42c6ecc0a24f728306227937b66320c264736f6c63430008140033',
    },
  },
  metadata: {
    generatedAt: 'template',
    generatedBy: 'fallback',
    notes: 'Fallback fixture for UI bootstrapping. Run yarn fixtures:nile for real contracts.',
  },
};

export const getFallbackFixtures = (network: NetworkKey = NILE_NETWORK_KEY): NileFixtureConfig => {
  if (network === NILE_NETWORK_KEY) {
    return FALLBACK_NILE_FIXTURES;
  }

  const configuredUsdt = getContractAddress('USDT', network);
  const fallbackUsdt = configuredUsdt || DEFAULT_RECIPIENT;

  return {
    ...FALLBACK_NILE_FIXTURES,
    network: {
      key: network,
      chainId: TRON_NETWORKS[network].chainId,
      fullHost: TRON_NETWORKS[network].fullHost,
    },
    contracts: {
      ...FALLBACK_NILE_FIXTURES.contracts,
      usdt: fallbackUsdt,
    },
    metadata: {
      ...FALLBACK_NILE_FIXTURES.metadata,
      notes: `Fallback fixture for ${network}. Create ${getFixtureUrl(network)} for full contract coverage.`,
    },
  };
};
