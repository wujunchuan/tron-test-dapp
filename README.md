# Tron Test DApp Compatibility Matrix (Nile)

A wallet-compatibility test dapp focused on real Tron DApp interaction patterns.

This v1 release is Nile-only and ships a 19-scenario matrix with standardized diagnostics and JSON export.

## Features

- Unified scenario engine (`prepare -> sign -> optional broadcast -> confirm -> parse`)
- Capability detection and explicit unsupported states
- Structured results (wallet, chain, payload, raw response, txid/signature, errors, timing)
- Global JSON export for compatibility snapshots
- Legacy test IDs preserved for existing `sendTRX`, `sendUSDT`, and `signMessage` consumers

### Scenario Matrix (19)

1. `tip1193RequestAccounts`
2. `legacyRequestAccounts`
3. `tip6963ProviderDiscovery`
4. `sendTRX`
5. `sendUSDT`
6. `signMessage`
7. `watchAssetTRC10`
8. `watchAssetTRC20`
9. `watchAssetTRC721`
10. `switchChainRequest`
11. `trc20Approve`
12. `trc20TransferFrom`
13. `dexSwapExactIn`
14. `resourceFreezeUnfreeze`
15. `resourceDelegateUndelegate`
16. `permissionsAndMultisigSignOnly` (sign-only by default)
17. `signTypedData`
18. `trc10Transfer`
19. `deployContractAndInitCall`

## Prerequisites

- Node.js 18+
- Yarn 4+

## Setup

```bash
yarn install
cp .env.example .env
```

Optional `.env` values:

```env
VITE_TRON_PRO_API_KEY=
VITE_DEFAULT_RECIPIENT=
VITE_DEFAULT_SPENDER_ADDRESS=
VITE_DEFAULT_SPENDER_CONTRACT=
```

## Nile Fixture Pipeline

Fixture file path:

- `public/fixtures/nile-fixtures.json`

Generate template fixture (no deployment):

```bash
yarn fixtures:nile:template
```

Deploy fixture contracts to Nile and regenerate addresses:

```bash
NILE_DEPLOYER_PRIVATE_KEY=your_private_key yarn fixtures:nile
```

Optional deploy env vars:

- `NILE_USDT_ADDRESS` (default: Nile USDT)
- `NILE_TRC10_TOKEN_ID`
- `NILE_DELEGATE_RECEIVER`
- `NILE_PERMISSION_COSIGNER`
- `VITE_TRON_PRO_API_KEY`

## Development

```bash
yarn dev
```

App URL: `http://localhost:8081`

## Build

```bash
yarn build
```

## Testing

```bash
yarn test --run
```

## Notes

- Network scope is Nile-only in v1.
- Includes TronLink Active Requests coverage for `eth_requestAccounts`, `tron_requestAccounts`, `wallet_watchAsset`, `wallet_switchEthereumChain`, and TIP-6963 provider discovery.
- If fixture validation fails, the app surfaces actionable warnings/errors at startup.
- Multi-sig/permission scenario is intentionally sign-only to reduce account-lock risk.
