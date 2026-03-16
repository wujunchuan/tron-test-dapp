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

## Deploy (Quickest)

### Option A: Cloudflare Pages (Recommended for fastest setup)

1. Push this project to your GitHub repository.
2. In Cloudflare dashboard, go to **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**.
3. Select this repo and configure:
   - Build command: `corepack enable && yarn install --immutable && yarn build`
   - Build output directory: `dist`
4. Click deploy.
5. In **Custom domains**, bind your domain (for example `dapp.yourdomain.com`).

This project defaults to `base: '/'`, so it works directly on a custom domain.

### Option B: GitHub Pages (already wired by workflow)

This repo now includes workflow:

- `.github/workflows/deploy-github-pages-simple.yml`

Steps:

1. Push to `main` branch.
2. In GitHub repo settings:
   - **Pages** -> Source: **GitHub Actions**
3. Wait for workflow `Deploy to GitHub Pages (Simple)` to finish.
4. Access URL:
   - `https://<your-user>.github.io/<your-repo>/`

For custom root domain on GitHub Pages:

1. In repo **Settings** -> **Secrets and variables** -> **Actions** -> **Variables**, add:
   - `VITE_BASE_PATH=/`
2. In **Pages** settings, set your custom domain.
3. (Optional) Add `public/CNAME` with your domain and redeploy.

## Notes

- Network scope is Nile-only in v1.
- Includes TronLink Active Requests coverage for `eth_requestAccounts`, `tron_requestAccounts`, `wallet_watchAsset`, `wallet_switchEthereumChain`, and TIP-6963 provider discovery.
- If fixture validation fails, the app surfaces actionable warnings/errors at startup.
- Multi-sig/permission scenario is intentionally sign-only to reduce account-lock risk.
