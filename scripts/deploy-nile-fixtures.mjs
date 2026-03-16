#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TronWeb } from "tronweb";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const NILE_FULL_HOST = "https://nile.trongrid.io";
const NILE_CHAIN_ID = "0xcd8690dc";
const DEFAULT_USDT = "TXLAQ63Xg1NAzckPwKHvzw7CSEmLMEqcdj";
const DEFAULT_RECIPIENT = "TEcjynxEx7bPfDByW1uwPgsLCBhqynvpQx";

const readArtifact = async (name) => {
  const filePath = path.join(
    repoRoot,
    "scripts",
    "fixtures-artifacts",
    `${name}.json`,
  );
  const raw = await fs.readFile(filePath, "utf8");
  return JSON.parse(raw);
};

const sleep = async (durationMs) => {
  await new Promise((resolve) => {
    setTimeout(resolve, durationMs);
  });
};

const waitForTxInfo = async (
  tronWeb,
  txid,
  maxAttempts = 20,
  intervalMs = 1500,
) => {
  let lastInfo = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    // eslint-disable-next-line no-await-in-loop
    const txInfo = await tronWeb.trx.getTransactionInfo(txid);
    lastInfo = txInfo;

    if (txInfo && Object.keys(txInfo).length > 0) {
      return txInfo;
    }

    if (attempt < maxAttempts) {
      // eslint-disable-next-line no-await-in-loop
      await sleep(intervalMs);
    }
  }

  throw new Error(
    `Timed out waiting for transaction confirmation for ${txid}. Last info: ${JSON.stringify(lastInfo)}`,
  );
};

const deployContract = async ({
  tronWeb,
  ownerAddress,
  privateKey,
  name,
  artifact,
}) => {
  console.log(`Deploying ${name}...`);

  const unsignedTx = await tronWeb.transactionBuilder.createSmartContract(
    {
      abi: artifact.abi,
      bytecode: artifact.bytecode,
      feeLimit: 600_000_000,
      callValue: 0,
      userFeePercentage: 100,
      originEnergyLimit: 10_000_000,
      name: `${name}-${Date.now()}`,
      parameters: [],
    },
    ownerAddress,
  );

  const signedTx = await tronWeb.trx.sign(unsignedTx, privateKey);
  const broadcast = await tronWeb.trx.sendRawTransaction(signedTx);
  if (!broadcast.result) {
    throw new Error(
      `Failed to broadcast ${name} deployment: ${broadcast.code ?? "UNKNOWN"} ${broadcast.message ?? ""}`,
    );
  }

  const txid = broadcast.txid || broadcast.transaction?.txID || unsignedTx.txID;
  if (!txid) {
    throw new Error(`Deployment broadcast for ${name} did not return txid.`);
  }

  const txInfo = await waitForTxInfo(tronWeb, txid);
  const contractAddressHex =
    txInfo.contract_address || unsignedTx.contract_address;
  if (!contractAddressHex) {
    throw new Error(
      `Unable to determine deployed contract address for ${name}.`,
    );
  }

  const contractAddress = tronWeb.address.fromHex(contractAddressHex);
  console.log(`${name} deployed at ${contractAddress} (txid: ${txid})`);

  return {
    name,
    txid,
    address: contractAddress,
  };
};

const buildFixturePayload = ({
  status,
  ownerAddress,
  usdt,
  spenderAddress,
  routerAddress,
  deployTargetArtifact,
}) => {
  return {
    status,
    version: "1.0.0",
    network: {
      key: "nile",
      chainId: NILE_CHAIN_ID,
      fullHost: NILE_FULL_HOST,
    },
    contracts: {
      usdt,
      trc20Spender: spenderAddress,
      dexRouter: routerAddress,
    },
    tokens: {
      trc10TokenId: process.env.NILE_TRC10_TOKEN_ID || "1005416",
    },
    addresses: {
      defaultRecipient: process.env.VITE_DEFAULT_RECIPIENT || DEFAULT_RECIPIENT,
      delegateReceiver: process.env.NILE_DELEGATE_RECEIVER || ownerAddress,
      permissionCoSigner: process.env.NILE_PERMISSION_COSIGNER || ownerAddress,
    },
    contractTemplates: {
      deployTarget: {
        abi: deployTargetArtifact.abi,
        bytecode: deployTargetArtifact.bytecode,
      },
    },
    metadata: {
      generatedAt: new Date().toISOString(),
      generatedBy: "scripts/deploy-nile-fixtures.mjs",
      notes:
        status === "active"
          ? "Contracts deployed on Nile and fixture refreshed."
          : "Template fixture only. Set NILE_DEPLOYER_PRIVATE_KEY to deploy dedicated contracts.",
    },
  };
};

const writeFixtureFile = async (payload) => {
  const fixturePath = path.join(
    repoRoot,
    "public",
    "fixtures",
    "nile-fixtures.json",
  );
  await fs.mkdir(path.dirname(fixturePath), { recursive: true });
  await fs.writeFile(
    fixturePath,
    `${JSON.stringify(payload, null, 2)}\n`,
    "utf8",
  );
  console.log(`Fixture file written: ${fixturePath}`);
};

const main = async () => {
  const templateOnly = process.env.NILE_TEMPLATE_ONLY === "true";
  const privateKey = process.env.NILE_DEPLOYER_PRIVATE_KEY || "";
  const tronProApiKey = process.env.VITE_TRON_PRO_API_KEY || "";
  const usdt = process.env.NILE_USDT_ADDRESS || DEFAULT_USDT;

  const deployTargetArtifact = await readArtifact("DeployTarget");

  if (templateOnly || !privateKey) {
    const payload = buildFixturePayload({
      status: "template",
      ownerAddress: process.env.NILE_TEMPLATE_OWNER || DEFAULT_RECIPIENT,
      usdt,
      spenderAddress: process.env.NILE_SPENDER_ADDRESS || DEFAULT_RECIPIENT,
      routerAddress: process.env.NILE_ROUTER_ADDRESS || DEFAULT_RECIPIENT,
      deployTargetArtifact,
    });

    await writeFixtureFile(payload);

    console.log("Template fixture generated.");
    console.log(
      "To deploy real fixture contracts set NILE_DEPLOYER_PRIVATE_KEY and re-run yarn fixtures:nile.",
    );
    return;
  }

  const headers = tronProApiKey
    ? {
        "TRON-PRO-API-KEY": tronProApiKey,
      }
    : undefined;

  const tronWeb = new TronWeb({
    fullHost: NILE_FULL_HOST,
    privateKey,
    headers,
  });

  const ownerAddress = tronWeb.address.fromPrivateKey(privateKey);
  if (!ownerAddress) {
    throw new Error(
      "Failed to derive owner address from NILE_DEPLOYER_PRIVATE_KEY.",
    );
  }

  console.log(`Deployer address: ${ownerAddress}`);

  const spenderArtifact = await readArtifact("TestSpender");
  const routerArtifact = await readArtifact("TestRouter");

  const spenderDeployment = await deployContract({
    tronWeb,
    ownerAddress,
    privateKey,
    name: "TestSpender",
    artifact: spenderArtifact,
  });

  const routerDeployment = await deployContract({
    tronWeb,
    ownerAddress,
    privateKey,
    name: "TestRouter",
    artifact: routerArtifact,
  });

  const payload = buildFixturePayload({
    status: "active",
    ownerAddress,
    usdt,
    spenderAddress: spenderDeployment.address,
    routerAddress: routerDeployment.address,
    deployTargetArtifact,
  });

  await writeFixtureFile(payload);

  console.log("Nile fixture deployment completed successfully.");
  console.log(`USDT: ${payload.contracts.usdt}`);
  console.log(`Spender: ${payload.contracts.trc20Spender}`);
  console.log(`Router: ${payload.contracts.dexRouter}`);
};

main().catch((error) => {
  console.error("Failed to generate Nile fixtures:");
  console.error(error);
  process.exit(1);
});
