import type { WalletContextState } from '@tronweb3/tronwallet-adapter-react-hooks';
import type { TronWeb } from 'tronweb';
import type { NileFixtureConfig } from './fixtures';

export const SCENARIO_IDS = [
  'tip1193RequestAccounts',
  'legacyRequestAccounts',
  'tip6963ProviderDiscovery',
  'sendTRX',
  'sendUSDT',
  'signMessage',
  'watchAssetTRC10',
  'watchAssetTRC20',
  'watchAssetTRC721',
  'switchChainRequest',
  'trc20Approve',
  'trc20TransferFrom',
  'dexSwapExactIn',
  'resourceFreezeUnfreeze',
  'resourceDelegateUndelegate',
  'permissionsAndMultisigSignOnly',
  'signTypedData',
  'trc10Transfer',
  'deployContractAndInitCall',
] as const;

export type ScenarioId = (typeof SCENARIO_IDS)[number];

export const CAPABILITY_KEYS = [
  'signTransaction',
  'signMessage',
  'typedDataSign',
  'providerRequest',
  'tip6963',
  'switchChain',
  'permissionedSigning',
] as const;

export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];

export type ScenarioRunMode = 'signOnly' | 'signAndSend';

export type ScenarioStatus = 'success' | 'error' | 'unsupported';

export type ScenarioStepStatus = 'success' | 'error' | 'skipped';

export interface ScenarioError {
  name?: string;
  message: string;
  code?: string | number;
  stack?: string;
  cause?: unknown;
}

export interface ScenarioStepResult {
  step: string;
  status: ScenarioStepStatus;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  data?: unknown;
  error?: ScenarioError;
}

export interface ScenarioResult {
  scenarioId: ScenarioId;
  mode: ScenarioRunMode;
  status: ScenarioStatus;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  walletName: string;
  walletAddress: string | null;
  chainId: string;
  networkKey: string;
  requestPayload?: unknown;
  rawResponse?: unknown;
  parsed?: unknown;
  signatureVerification?: unknown;
  txid?: string;
  signature?: string;
  error?: ScenarioError;
  unsupportedReason?: string;
  steps: ScenarioStepResult[];
}

export interface CapabilitySupport {
  supported: boolean;
  reason?: string;
}

export type CapabilityMap = Record<CapabilityKey, CapabilitySupport>;

export interface ScenarioFieldOption {
  label: string;
  value: string;
}

export type ScenarioFieldType = 'text' | 'number' | 'textarea' | 'select';

export interface ScenarioField {
  key: string;
  label: string;
  type: ScenarioFieldType;
  defaultValue: string;
  placeholder?: string;
  min?: number;
  step?: number;
  options?: ScenarioFieldOption[];
  testId?: string;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  title: string;
  description: string;
  requires: CapabilityKey[];
  requiresConnection?: boolean;
  supportsBroadcast: boolean;
  highRisk?: boolean;
  fields: ScenarioField[];
  cardTestId: string;
  signButtonTestId: string;
  sendButtonTestId?: string;
  resultTestId: string;
  statusTestId?: string;
  txHashTestId?: string;
  run: (params: {
    context: ScenarioExecutionContext;
    input: ScenarioInputValues;
    mode: ScenarioRunMode;
  }) => Promise<ScenarioResult>;
}

export type ScenarioInputValues = Record<string, string>;

export interface ScenarioExecutionContext {
  tronWeb: TronWeb;
  wallet: WalletContextState;
  walletName: string;
  walletAddress: string | null;
  chainId: string;
  networkKey: string;
  capabilities: CapabilityMap;
  fixtures: NileFixtureConfig;
}

export interface ScenarioRuntimeSnapshot {
  capabilities: CapabilityMap;
  fixturesReady: boolean;
  fixtureErrors: string[];
  fixtureWarnings: string[];
}
