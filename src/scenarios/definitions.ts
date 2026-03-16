import type { Transaction } from "@tronweb3/tronwallet-abstract-adapter";
import {
  DEFAULT_RECIPIENT,
  DEFAULT_SPENDER_ADDRESS,
  DEFAULT_SPENDER_CONTRACT,
} from "../config";
import { dataTestIds } from "../test";
import {
  createResultBase,
  createUnsupportedResult,
  extractSignature,
  extractTxid,
  markResultError,
  markResultSuccess,
  markStepSkipped,
  runScenarioStep,
} from "./engine";
import { getTypedDataRequestProvider, getTypedDataSigner } from "./capabilities";
import { NILE_CHAIN_ID, NILE_NETWORK_KEY } from "./fixtures";
import {
  getStringField,
  toHexChainIdNumber,
  toIntegerAmount,
  toSun,
} from "./helpers";
import type {
  CapabilityKey,
  ScenarioDefinition,
  ScenarioExecutionContext,
  ScenarioResult,
  ScenarioRunMode,
} from "./types";

const testIds = dataTestIds as any;

const requireCapabilities = (
  required: CapabilityKey[],
  context: ScenarioExecutionContext,
  scenarioId: ScenarioDefinition["id"],
  mode: ScenarioRunMode,
  requestPayload: unknown,
): ScenarioResult | null => {
  for (const key of required) {
    const capability = context.capabilities[key];
    if (!capability.supported) {
      return createUnsupportedResult(
        {
          scenarioId,
          mode,
          context,
          requestPayload,
        },
        capability.reason ??
          `Capability ${key} is not supported by the connected wallet.`,
      );
    }
  }

  if (
    context.networkKey !== NILE_NETWORK_KEY ||
    context.chainId.toLowerCase() !== NILE_CHAIN_ID
  ) {
    return createUnsupportedResult(
      {
        scenarioId,
        mode,
        context,
        requestPayload,
      },
      "This compatibility matrix v1 runs on Nile only. Switch your wallet to Nile (chainId 0xcd8690dc).",
    );
  }

  return null;
};

const requireWalletAddress = (context: ScenarioExecutionContext): string => {
  const address = context.walletAddress;
  if (!address) {
    throw new Error(
      "Wallet address not available. Please connect the wallet first.",
    );
  }
  return address;
};

class TypedDataUnsupportedError extends Error {
  diagnostics?: unknown;

  constructor(message: string, diagnostics?: unknown) {
    super(message);
    this.name = "TypedDataUnsupportedError";
    this.diagnostics = diagnostics;
  }
}

type TypedDataField = {
  name: string;
  type: string;
};

const TYPED_DATA_RPC_METHODS = [
  "tron_signTypedData_v4",
  "eth_signTypedData_v4",
  "tron_signTypedData",
  "eth_signTypedData",
] as const;

const TYPED_DATA_UNSUPPORTED_PATTERNS = [
  "replace is not a function",
  "private key",
  "method not found",
  "does not support",
  "not support",
  "not implemented",
  "unsupported",
];

const toErrorDiagnostic = (error: unknown) => {
  if (error instanceof Error) {
    const typedError = error as Error & {
      code?: string | number;
      data?: unknown;
    };

    return {
      name: typedError.name,
      message: typedError.message,
      code: typedError.code,
      data: typedError.data,
    };
  }

  return {
    message: typeof error === "string" ? error : "Unknown error",
    raw: error,
  };
};

const isUserRejectedError = (error: unknown): boolean => {
  const typedError = error as {
    code?: string | number;
    message?: string;
  };
  const code = typedError?.code;
  const message = String(typedError?.message ?? error ?? "").toLowerCase();

  if (code === 4001 || code === "4001") {
    return true;
  }

  return (
    message.includes("user rejected") ||
    message.includes("user denied") ||
    message.includes("rejected the request") ||
    message.includes("cancel")
  );
};

const isTypedDataUnsupportedError = (error: unknown): boolean => {
  const typedError = error as {
    code?: string | number;
    message?: string;
  };

  if (typedError?.code === -32601 || typedError?.code === "-32601") {
    return true;
  }

  const message = String(typedError?.message ?? error ?? "").toLowerCase();
  return TYPED_DATA_UNSUPPORTED_PATTERNS.some((pattern) =>
    message.includes(pattern),
  );
};

const buildTypedDataRpcPayload = (
  domain: Record<string, unknown>,
  types: Record<string, TypedDataField[]>,
  value: Record<string, unknown>,
) => {
  const primaryType = Object.keys(types)[0] ?? "CompatibilityTest";

  return {
    types: {
      EIP712Domain: [
        { name: "name", type: "string" },
        { name: "version", type: "string" },
        { name: "chainId", type: "uint256" },
        { name: "verifyingContract", type: "address" },
      ],
      ...types,
    },
    primaryType,
    domain,
    message: value,
  };
};

const extractTypedDataSignature = (response: unknown): string | null => {
  if (typeof response === "string" && response.length > 0) {
    return response;
  }

  if (Array.isArray(response) && typeof response[0] === "string") {
    return response[0];
  }

  if (response && typeof response === "object") {
    const candidate = response as {
      result?: unknown;
      signature?: unknown;
      data?: unknown;
      signedData?: unknown;
    };

    if (typeof candidate.signature === "string") {
      return candidate.signature;
    }

    if (typeof candidate.result === "string") {
      return candidate.result;
    }

    if (typeof candidate.data === "string") {
      return candidate.data;
    }

    if (typeof candidate.signedData === "string") {
      return candidate.signedData;
    }
  }

  return null;
};

const runTransactionScenario = async ({
  scenarioId,
  mode,
  context,
  requestPayload,
  prepare,
  parse,
  supportsBroadcast = true,
  sign,
}: {
  scenarioId: ScenarioDefinition["id"];
  mode: ScenarioRunMode;
  context: ScenarioExecutionContext;
  requestPayload: unknown;
  prepare: () => Promise<Transaction>;
  parse?: (args: {
    preparedTx: Transaction;
    signedTx: unknown;
    broadcastResult: unknown;
    confirmedTx: unknown;
  }) => unknown;
  supportsBroadcast?: boolean;
  sign?: (preparedTx: Transaction) => Promise<unknown>;
}): Promise<ScenarioResult> => {
  const unsupported = requireCapabilities(
    ["signTransaction"],
    context,
    scenarioId,
    mode,
    requestPayload,
  );
  if (unsupported) {
    return unsupported;
  }

  const result = createResultBase({
    scenarioId,
    mode,
    context,
    requestPayload,
  });

  try {
    const preparedTx = await runScenarioStep(result, "prepare", async () =>
      prepare(),
    );

    const signedTx = await runScenarioStep(result, "sign", async () => {
      if (sign) {
        return sign(preparedTx);
      }
      return context.wallet.signTransaction(preparedTx);
    });

    result.signature = extractSignature(signedTx);

    let broadcastResult: unknown = null;
    let confirmedTx: unknown = null;
    let txid: string | undefined;

    if (mode === "signAndSend" && supportsBroadcast) {
      broadcastResult = await runScenarioStep(result, "broadcast", async () => {
        return context.tronWeb.trx.sendRawTransaction(signedTx as Transaction);
      });

      txid =
        extractTxid(broadcastResult) ?? (signedTx as { txID?: string }).txID;
      if (!txid) {
        throw new Error("Broadcast response does not contain txid.");
      }

      const broadcastStatus = broadcastResult as {
        result?: boolean;
        code?: string;
        message?: string;
      };
      if (broadcastStatus.result === false) {
        throw new Error(
          `Broadcast failed: ${broadcastStatus.code ?? "UNKNOWN"} ${broadcastStatus.message ?? "No message returned"}`,
        );
      }

      markStepSkipped(result, "confirm", {
        reason: "confirmation skipped; return txid immediately after broadcast",
      });
    } else {
      markStepSkipped(result, "broadcast", {
        reason: supportsBroadcast
          ? "sign-only mode"
          : "broadcast disabled for this scenario",
      });
      markStepSkipped(result, "confirm", {
        reason: supportsBroadcast
          ? "sign-only mode"
          : "broadcast disabled for this scenario",
      });
    }

    const parsed = await runScenarioStep(result, "parse", async () => {
      if (parse) {
        return parse({
          preparedTx,
          signedTx,
          broadcastResult,
          confirmedTx,
        });
      }

      return {
        txType: preparedTx.raw_data?.contract?.[0]?.type,
      };
    });

    markResultSuccess(result, {
      parsed,
      rawResponse: {
        signedTx,
        broadcastResult,
        confirmedTx,
      },
      txid,
    });

    return result;
  } catch (error) {
    markResultError(result, error);
    return result;
  }
};

const runMessageScenario = async ({
  scenarioId,
  mode,
  context,
  requestPayload,
  sign,
  parse,
}: {
  scenarioId: ScenarioDefinition["id"];
  mode: ScenarioRunMode;
  context: ScenarioExecutionContext;
  requestPayload: unknown;
  sign: () => Promise<string>;
  parse?: (signature: string) => unknown;
}): Promise<ScenarioResult> => {
  const unsupported = requireCapabilities(
    ["signMessage"],
    context,
    scenarioId,
    mode,
    requestPayload,
  );
  if (unsupported) {
    return unsupported;
  }

  const result = createResultBase({
    scenarioId,
    mode,
    context,
    requestPayload,
  });

  try {
    await runScenarioStep(result, "prepare", async () => requestPayload);

    const signature = await runScenarioStep(result, "sign", async () => sign());

    markStepSkipped(result, "broadcast", {
      reason: "message signature scenario has no transaction broadcast",
    });
    markStepSkipped(result, "confirm", {
      reason: "message signature scenario has no chain confirmation",
    });

    const parsed = await runScenarioStep(result, "parse", async () => {
      if (parse) {
        return parse(signature);
      }
      return { signatureLength: signature.length };
    });

    markResultSuccess(result, {
      signature,
      parsed,
      rawResponse: { signature },
    });

    return result;
  } catch (error) {
    markResultError(result, error);
    return result;
  }
};

const defaultRecipientFallback = DEFAULT_RECIPIENT;

export const scenarioDefinitions: ScenarioDefinition[] = [
  {
    id: "sendTRX",
    title: "Send TRX",
    description:
      "Native TRX transfer with sign-only and sign-and-send lifecycle diagnostics.",
    requires: ["signTransaction"],
    supportsBroadcast: true,
    cardTestId: testIds.testPage.sendTRX.id,
    signButtonTestId: testIds.testPage.sendTRX.signTransaction,
    sendButtonTestId: testIds.testPage.sendTRX.sendTransaction,
    resultTestId: testIds.testPage.sendTRX.signedTransaction,
    txHashTestId: testIds.testPage.sendTRX.transactionHash,
    fields: [
      {
        key: "toAddress",
        label: "Destination Address",
        type: "text",
        defaultValue: defaultRecipientFallback,
        testId: testIds.testPage.sendTRX.address,
      },
      {
        key: "amount",
        label: "Amount (TRX)",
        type: "number",
        defaultValue: "1",
        min: 0,
        step: 0.000001,
        testId: testIds.testPage.sendTRX.amount,
      },
    ],
    run: async ({ context, input, mode }) => {
      const ownerAddress = requireWalletAddress(context);
      const toAddress = getStringField(
        input.toAddress,
        context.fixtures.addresses.defaultRecipient,
      );
      const amount = getStringField(input.amount, "1");
      const amountInSun = toSun(amount);

      return runTransactionScenario({
        scenarioId: "sendTRX",
        mode,
        context,
        requestPayload: {
          toAddress,
          amount,
          amountInSun,
        },
        prepare: async () => {
          return context.tronWeb.transactionBuilder.sendTrx(
            toAddress,
            amountInSun,
            ownerAddress,
            {},
          );
        },
        parse: ({ preparedTx }) => {
          return {
            txType: preparedTx.raw_data.contract?.[0]?.type,
            amountSun: amountInSun,
            toAddress,
          };
        },
      });
    },
  },
  {
    id: "sendUSDT",
    title: "Send USDT (TRC-20)",
    description:
      "TRC-20 transfer through triggerSmartContract with transaction lifecycle details.",
    requires: ["signTransaction"],
    supportsBroadcast: true,
    cardTestId: testIds.testPage.sendUSDT.id,
    signButtonTestId: testIds.testPage.sendUSDT.signTransaction,
    sendButtonTestId: testIds.testPage.sendUSDT.sendTransaction,
    resultTestId: testIds.testPage.sendUSDT.signedTransaction,
    txHashTestId: testIds.testPage.sendUSDT.transactionHash,
    fields: [
      {
        key: "toAddress",
        label: "Destination Address",
        type: "text",
        defaultValue: defaultRecipientFallback,
        testId: testIds.testPage.sendUSDT.address,
      },
      {
        key: "amount",
        label: "Amount (USDT)",
        type: "number",
        defaultValue: "1",
        min: 0,
        step: 0.000001,
        testId: testIds.testPage.sendUSDT.amount,
      },
      {
        key: "tokenAddress",
        label: "Token Contract",
        type: "text",
        defaultValue: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
        testId: testIds.testPage.scenarios.sendUSDT.tokenAddress,
      },
    ],
    run: async ({ context, input, mode }) => {
      const ownerAddress = requireWalletAddress(context);
      const toAddress = getStringField(
        input.toAddress,
        context.fixtures.addresses.defaultRecipient,
      );
      const amount = getStringField(input.amount, "1");
      const amountInSun = toSun(amount);
      const tokenAddress = getStringField(
        input.tokenAddress,
        context.fixtures.contracts.usdt,
      );

      return runTransactionScenario({
        scenarioId: "sendUSDT",
        mode,
        context,
        requestPayload: {
          tokenAddress,
          toAddress,
          amount,
          amountInSun,
        },
        prepare: async () => {
          const extension =
            await context.tronWeb.transactionBuilder.triggerSmartContract(
              tokenAddress,
              "transfer(address,uint256)",
              {
                feeLimit: 100_000_000,
                callValue: 0,
              },
              [
                { type: "address", value: toAddress },
                { type: "uint256", value: amountInSun.toString() },
              ],
              ownerAddress,
            );

          if (!extension.result?.result || !extension.transaction) {
            throw new Error("Failed to build USDT transfer transaction.");
          }

          return extension.transaction;
        },
        parse: ({ preparedTx }) => {
          return {
            txType: preparedTx.raw_data.contract?.[0]?.type,
            tokenAddress,
            amountInSun,
            toAddress,
          };
        },
      });
    },
  },
  {
    id: "signMessage",
    title: "Sign Message",
    description:
      "Basic wallet message signing for authentication and challenge flows.",
    requires: ["signMessage"],
    supportsBroadcast: false,
    cardTestId: testIds.testPage.signMessage.id,
    signButtonTestId: testIds.testPage.signMessage.signMessage,
    resultTestId: testIds.testPage.signMessage.signedMessage,
    fields: [
      {
        key: "message",
        label: "Message",
        type: "text",
        defaultValue: "Hello, Tron!",
        testId: testIds.testPage.signMessage.message,
      },
    ],
    run: async ({ context, input, mode }) => {
      const message = getStringField(input.message, "Hello, Tron!");

      return runMessageScenario({
        scenarioId: "signMessage",
        mode,
        context,
        requestPayload: { message },
        sign: async () => {
          return context.wallet.signMessage(message);
        },
        parse: (signature) => ({
          message,
          signaturePrefix: signature.slice(0, 16),
        }),
      });
    },
  },
  {
    id: "trc20Approve",
    title: "TRC-20 Approve",
    description:
      "Approve spender allowance to emulate DeFi approval workflows.",
    requires: ["signTransaction"],
    supportsBroadcast: true,
    cardTestId: testIds.testPage.scenarios.trc20Approve.id,
    signButtonTestId: testIds.testPage.scenarios.trc20Approve.sign,
    sendButtonTestId: testIds.testPage.scenarios.trc20Approve.send,
    resultTestId: testIds.testPage.scenarios.trc20Approve.result,
    txHashTestId: testIds.testPage.scenarios.trc20Approve.txHash,
    fields: [
      {
        key: "tokenAddress",
        label: "Token Contract",
        type: "text",
        defaultValue: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
        testId: testIds.testPage.scenarios.trc20Approve.tokenAddress,
      },
      {
        key: "spenderAddress",
        label: "Spender Address",
        type: "text",
        defaultValue: DEFAULT_SPENDER_ADDRESS,
        testId: testIds.testPage.scenarios.trc20Approve.spenderAddress,
      },
      {
        key: "amount",
        label: "Allowance (token units)",
        type: "number",
        defaultValue: "10",
        min: 0,
        step: 0.000001,
        testId: testIds.testPage.scenarios.trc20Approve.amount,
      },
    ],
    run: async ({ context, input, mode }) => {
      const ownerAddress = requireWalletAddress(context);
      const tokenAddress = getStringField(
        input.tokenAddress,
        context.fixtures.contracts.usdt,
      );
      const spenderAddress = getStringField(
        input.spenderAddress,
        context.fixtures.contracts.trc20Spender,
      );
      const amount = getStringField(input.amount, "10");
      const amountInSun = toSun(amount);

      return runTransactionScenario({
        scenarioId: "trc20Approve",
        mode,
        context,
        requestPayload: {
          tokenAddress,
          spenderAddress,
          amount,
          amountInSun,
        },
        prepare: async () => {
          const extension =
            await context.tronWeb.transactionBuilder.triggerSmartContract(
              tokenAddress,
              "approve(address,uint256)",
              {
                feeLimit: 100_000_000,
                callValue: 0,
              },
              [
                { type: "address", value: spenderAddress },
                { type: "uint256", value: amountInSun.toString() },
              ],
              ownerAddress,
            );

          if (!extension.result?.result || !extension.transaction) {
            throw new Error("Failed to build approve transaction.");
          }

          return extension.transaction;
        },
        parse: ({ preparedTx }) => {
          return {
            txType: preparedTx.raw_data.contract?.[0]?.type,
            spenderAddress,
            amountInSun,
          };
        },
      });
    },
  },
  {
    id: "trc20TransferFrom",
    title: "TRC-20 TransferFrom",
    description:
      "Pull token via spender contract to validate allowance + transferFrom flows.",
    requires: ["signTransaction"],
    supportsBroadcast: true,
    cardTestId: testIds.testPage.scenarios.trc20TransferFrom.id,
    signButtonTestId: testIds.testPage.scenarios.trc20TransferFrom.sign,
    sendButtonTestId: testIds.testPage.scenarios.trc20TransferFrom.send,
    resultTestId: testIds.testPage.scenarios.trc20TransferFrom.result,
    txHashTestId: testIds.testPage.scenarios.trc20TransferFrom.txHash,
    fields: [
      {
        key: "tokenAddress",
        label: "Token Contract",
        type: "text",
        defaultValue: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
        testId: testIds.testPage.scenarios.trc20TransferFrom.tokenAddress,
      },
      {
        key: "spenderContract",
        label: "Spender Contract",
        type: "text",
        defaultValue: DEFAULT_SPENDER_CONTRACT,
        testId: testIds.testPage.scenarios.trc20TransferFrom.spenderContract,
      },
      {
        key: "fromAddress",
        label: "From Address",
        type: "text",
        defaultValue: "",
        placeholder: "Defaults to connected wallet",
        testId: testIds.testPage.scenarios.trc20TransferFrom.fromAddress,
      },
      {
        key: "toAddress",
        label: "To Address",
        type: "text",
        defaultValue: defaultRecipientFallback,
        testId: testIds.testPage.scenarios.trc20TransferFrom.toAddress,
      },
      {
        key: "amount",
        label: "Amount (token units)",
        type: "number",
        defaultValue: "1",
        min: 0,
        step: 0.000001,
        testId: testIds.testPage.scenarios.trc20TransferFrom.amount,
      },
    ],
    run: async ({ context, input, mode }) => {
      const signerAddress = requireWalletAddress(context);
      const tokenAddress = getStringField(
        input.tokenAddress,
        context.fixtures.contracts.usdt,
      );
      const spenderContract = getStringField(
        input.spenderContract,
        context.fixtures.contracts.trc20Spender,
      );
      const fromAddress = getStringField(input.fromAddress, signerAddress);
      const toAddress = getStringField(
        input.toAddress,
        context.fixtures.addresses.defaultRecipient,
      );
      const amount = getStringField(input.amount, "1");
      const amountInSun = toSun(amount);

      return runTransactionScenario({
        scenarioId: "trc20TransferFrom",
        mode,
        context,
        requestPayload: {
          tokenAddress,
          spenderContract,
          fromAddress,
          toAddress,
          amount,
          amountInSun,
        },
        prepare: async () => {
          const extension =
            await context.tronWeb.transactionBuilder.triggerSmartContract(
              spenderContract,
              "pullToken(address,address,address,uint256)",
              {
                feeLimit: 120_000_000,
                callValue: 0,
              },
              [
                { type: "address", value: tokenAddress },
                { type: "address", value: fromAddress },
                { type: "address", value: toAddress },
                { type: "uint256", value: amountInSun.toString() },
              ],
              signerAddress,
            );

          if (!extension.result?.result || !extension.transaction) {
            throw new Error("Failed to build transferFrom pull transaction.");
          }

          return extension.transaction;
        },
      });
    },
  },
  {
    id: "dexSwapExactIn",
    title: "DEX Swap Exact In",
    description:
      "Protocol-agnostic router call to emulate swap exact-in workflows.",
    requires: ["signTransaction"],
    supportsBroadcast: true,
    cardTestId: testIds.testPage.scenarios.dexSwapExactIn.id,
    signButtonTestId: testIds.testPage.scenarios.dexSwapExactIn.sign,
    sendButtonTestId: testIds.testPage.scenarios.dexSwapExactIn.send,
    resultTestId: testIds.testPage.scenarios.dexSwapExactIn.result,
    txHashTestId: testIds.testPage.scenarios.dexSwapExactIn.txHash,
    fields: [
      {
        key: "routerAddress",
        label: "Router Contract",
        type: "text",
        defaultValue: defaultRecipientFallback,
        testId: testIds.testPage.scenarios.dexSwapExactIn.routerAddress,
      },
      {
        key: "tokenIn",
        label: "Token In",
        type: "text",
        defaultValue: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
        testId: testIds.testPage.scenarios.dexSwapExactIn.tokenIn,
      },
      {
        key: "tokenOut",
        label: "Token Out",
        type: "text",
        defaultValue: "TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf",
        testId: testIds.testPage.scenarios.dexSwapExactIn.tokenOut,
      },
      {
        key: "amountIn",
        label: "Amount In",
        type: "number",
        defaultValue: "1",
        min: 0,
        step: 0.000001,
        testId: testIds.testPage.scenarios.dexSwapExactIn.amountIn,
      },
      {
        key: "minOut",
        label: "Min Out",
        type: "number",
        defaultValue: "1",
        min: 0,
        step: 0.000001,
        testId: testIds.testPage.scenarios.dexSwapExactIn.minOut,
      },
      {
        key: "toAddress",
        label: "Recipient",
        type: "text",
        defaultValue: defaultRecipientFallback,
        testId: testIds.testPage.scenarios.dexSwapExactIn.toAddress,
      },
    ],
    run: async ({ context, input, mode }) => {
      const ownerAddress = requireWalletAddress(context);
      const routerAddress = getStringField(
        input.routerAddress,
        context.fixtures.contracts.dexRouter,
      );
      const tokenIn = getStringField(
        input.tokenIn,
        context.fixtures.contracts.usdt,
      );
      const tokenOut = getStringField(
        input.tokenOut,
        context.fixtures.contracts.usdt,
      );
      const amountIn = getStringField(input.amountIn, "1");
      const minOut = getStringField(input.minOut, amountIn);
      const toAddress = getStringField(input.toAddress, ownerAddress);
      const amountInSun = toSun(amountIn);
      const minOutSun = toSun(minOut);

      return runTransactionScenario({
        scenarioId: "dexSwapExactIn",
        mode,
        context,
        requestPayload: {
          routerAddress,
          tokenIn,
          tokenOut,
          amountIn,
          minOut,
          toAddress,
          amountInSun,
          minOutSun,
        },
        prepare: async () => {
          const extension =
            await context.tronWeb.transactionBuilder.triggerSmartContract(
              routerAddress,
              "swapExactIn(address,address,uint256,uint256,address)",
              {
                feeLimit: 150_000_000,
                callValue: 0,
              },
              [
                { type: "address", value: tokenIn },
                { type: "address", value: tokenOut },
                { type: "uint256", value: amountInSun.toString() },
                { type: "uint256", value: minOutSun.toString() },
                { type: "address", value: toAddress },
              ],
              ownerAddress,
            );

          if (!extension.result?.result || !extension.transaction) {
            throw new Error("Failed to build swapExactIn transaction.");
          }

          return extension.transaction;
        },
      });
    },
  },
  {
    id: "resourceFreezeUnfreeze",
    title: "Resource Freeze/Unfreeze",
    description:
      "Stake and unstake TRX for ENERGY/BANDWIDTH resource management.",
    requires: ["signTransaction"],
    supportsBroadcast: true,
    cardTestId: testIds.testPage.scenarios.resourceFreezeUnfreeze.id,
    signButtonTestId: testIds.testPage.scenarios.resourceFreezeUnfreeze.sign,
    sendButtonTestId: testIds.testPage.scenarios.resourceFreezeUnfreeze.send,
    resultTestId: testIds.testPage.scenarios.resourceFreezeUnfreeze.result,
    txHashTestId: testIds.testPage.scenarios.resourceFreezeUnfreeze.txHash,
    fields: [
      {
        key: "operation",
        label: "Operation",
        type: "select",
        defaultValue: "freeze",
        options: [
          { label: "Freeze", value: "freeze" },
          { label: "Unfreeze", value: "unfreeze" },
        ],
        testId: testIds.testPage.scenarios.resourceFreezeUnfreeze.operation,
      },
      {
        key: "resource",
        label: "Resource",
        type: "select",
        defaultValue: "ENERGY",
        options: [
          { label: "ENERGY", value: "ENERGY" },
          { label: "BANDWIDTH", value: "BANDWIDTH" },
        ],
        testId: testIds.testPage.scenarios.resourceFreezeUnfreeze.resource,
      },
      {
        key: "amount",
        label: "Amount (TRX)",
        type: "number",
        defaultValue: "1",
        min: 0,
        step: 0.000001,
        testId: testIds.testPage.scenarios.resourceFreezeUnfreeze.amount,
      },
    ],
    run: async ({ context, input, mode }) => {
      const ownerAddress = requireWalletAddress(context);
      const operation = getStringField(input.operation, "freeze");
      const resource = getStringField(input.resource, "ENERGY");
      const amount = getStringField(input.amount, "1");
      const amountInSun = toSun(amount);

      return runTransactionScenario({
        scenarioId: "resourceFreezeUnfreeze",
        mode,
        context,
        requestPayload: {
          operation,
          resource,
          amount,
          amountInSun,
        },
        prepare: async () => {
          if (operation === "unfreeze") {
            return context.tronWeb.transactionBuilder.unfreezeBalanceV2(
              amountInSun,
              resource as "ENERGY" | "BANDWIDTH",
              ownerAddress,
              {},
            );
          }

          return context.tronWeb.transactionBuilder.freezeBalanceV2(
            amountInSun,
            resource as "ENERGY" | "BANDWIDTH",
            ownerAddress,
            {},
          );
        },
      });
    },
  },
  {
    id: "resourceDelegateUndelegate",
    title: "Resource Delegate/Undelegate",
    description:
      "Delegate ENERGY/BANDWIDTH to another account, then undelegate.",
    requires: ["signTransaction"],
    supportsBroadcast: true,
    cardTestId: testIds.testPage.scenarios.resourceDelegateUndelegate.id,
    signButtonTestId:
      testIds.testPage.scenarios.resourceDelegateUndelegate.sign,
    sendButtonTestId:
      testIds.testPage.scenarios.resourceDelegateUndelegate.send,
    resultTestId: testIds.testPage.scenarios.resourceDelegateUndelegate.result,
    txHashTestId: testIds.testPage.scenarios.resourceDelegateUndelegate.txHash,
    fields: [
      {
        key: "operation",
        label: "Operation",
        type: "select",
        defaultValue: "delegate",
        options: [
          { label: "Delegate", value: "delegate" },
          { label: "Undelegate", value: "undelegate" },
        ],
        testId: testIds.testPage.scenarios.resourceDelegateUndelegate.operation,
      },
      {
        key: "resource",
        label: "Resource",
        type: "select",
        defaultValue: "ENERGY",
        options: [
          { label: "ENERGY", value: "ENERGY" },
          { label: "BANDWIDTH", value: "BANDWIDTH" },
        ],
        testId: testIds.testPage.scenarios.resourceDelegateUndelegate.resource,
      },
      {
        key: "receiverAddress",
        label: "Receiver Address",
        type: "text",
        defaultValue: defaultRecipientFallback,
        testId:
          testIds.testPage.scenarios.resourceDelegateUndelegate.receiverAddress,
      },
      {
        key: "amount",
        label: "Amount (TRX)",
        type: "number",
        defaultValue: "1",
        min: 0,
        step: 0.000001,
        testId: testIds.testPage.scenarios.resourceDelegateUndelegate.amount,
      },
    ],
    run: async ({ context, input, mode }) => {
      const ownerAddress = requireWalletAddress(context);
      const operation = getStringField(input.operation, "delegate");
      const resource = getStringField(input.resource, "ENERGY");
      const receiverAddress = getStringField(
        input.receiverAddress,
        context.fixtures.addresses.delegateReceiver,
      );
      const amount = getStringField(input.amount, "1");
      const amountInSun = toSun(amount);

      return runTransactionScenario({
        scenarioId: "resourceDelegateUndelegate",
        mode,
        context,
        requestPayload: {
          operation,
          resource,
          receiverAddress,
          amount,
          amountInSun,
        },
        prepare: async () => {
          if (operation === "undelegate") {
            return context.tronWeb.transactionBuilder.undelegateResource(
              amountInSun,
              receiverAddress,
              resource as "ENERGY" | "BANDWIDTH",
              ownerAddress,
              {},
            );
          }

          return context.tronWeb.transactionBuilder.delegateResource(
            amountInSun,
            receiverAddress,
            resource as "ENERGY" | "BANDWIDTH",
            ownerAddress,
            false,
            0,
            {},
          );
        },
      });
    },
  },
  {
    id: "permissionsAndMultisigSignOnly",
    title: "Permissions + Multi-sig Sign Only",
    description:
      "Build and sign permission-update and permissionId transaction without broadcasting.",
    requires: ["signTransaction", "permissionedSigning"],
    supportsBroadcast: false,
    highRisk: true,
    cardTestId: testIds.testPage.scenarios.permissionsAndMultisigSignOnly.id,
    signButtonTestId:
      testIds.testPage.scenarios.permissionsAndMultisigSignOnly.sign,
    resultTestId:
      testIds.testPage.scenarios.permissionsAndMultisigSignOnly.result,
    fields: [
      {
        key: "coSignerAddress",
        label: "Co-signer Address",
        type: "text",
        defaultValue: defaultRecipientFallback,
        testId:
          testIds.testPage.scenarios.permissionsAndMultisigSignOnly
            .coSignerAddress,
      },
      {
        key: "permissionId",
        label: "Permission ID",
        type: "number",
        defaultValue: "2",
        min: 0,
        step: 1,
        testId:
          testIds.testPage.scenarios.permissionsAndMultisigSignOnly
            .permissionId,
      },
    ],
    run: async ({ context, input, mode }) => {
      const requestPayload = {
        coSignerAddress: getStringField(
          input.coSignerAddress,
          context.fixtures.addresses.permissionCoSigner,
        ),
        permissionId: getStringField(input.permissionId, "2"),
      };

      const unsupported = requireCapabilities(
        ["signTransaction", "permissionedSigning"],
        context,
        "permissionsAndMultisigSignOnly",
        mode,
        requestPayload,
      );
      if (unsupported) {
        return unsupported;
      }

      const result = createResultBase({
        scenarioId: "permissionsAndMultisigSignOnly",
        mode,
        context,
        requestPayload,
      });

      try {
        const ownerAddress = requireWalletAddress(context);
        const coSignerAddress = getStringField(
          input.coSignerAddress,
          context.fixtures.addresses.permissionCoSigner,
        );
        const permissionId = toIntegerAmount(
          getStringField(input.permissionId, "2"),
        );

        const ownerPermission = {
          type: 0,
          permission_name: "owner",
          threshold: 1,
          keys: [{ address: ownerAddress, weight: 1 }],
        };

        const activePermission = {
          type: 2,
          permission_name: "active0",
          threshold: 2,
          operations:
            "7fff1fc0037e0000000000000000000000000000000000000000000000000000",
          keys: [
            { address: ownerAddress, weight: 1 },
            { address: coSignerAddress, weight: 1 },
          ],
        };

        const permissionUpdateTx = await runScenarioStep(
          result,
          "preparePermissionUpdate",
          async () => {
            return context.tronWeb.transactionBuilder.updateAccountPermissions(
              ownerAddress,
              ownerPermission,
              null,
              [activePermission],
              {},
            );
          },
        );

        const signedPermissionUpdate = await runScenarioStep(
          result,
          "signPermissionUpdate",
          async () => {
            return context.wallet.signTransaction(permissionUpdateTx);
          },
        );

        const permissionedTransferTx = await runScenarioStep(
          result,
          "preparePermissionedTransfer",
          async () => {
            return context.tronWeb.transactionBuilder.sendTrx(
              context.fixtures.addresses.defaultRecipient,
              1,
              ownerAddress,
              { permissionId },
            );
          },
        );

        const adapter = context.wallet.wallet?.adapter as {
          multiSign?: (
            transaction: Transaction,
            privateKey?: string | false,
            permissionId?: number,
          ) => Promise<unknown>;
        };

        const signedPermissionedTransfer = await runScenarioStep(
          result,
          "multiSign",
          async () => {
            if (!adapter?.multiSign) {
              throw new Error("Connected adapter does not expose multiSign().");
            }

            return adapter.multiSign(
              permissionedTransferTx,
              false,
              permissionId,
            );
          },
        );

        markStepSkipped(result, "broadcast", {
          reason: "High-risk permission scenario is sign-only by default.",
        });
        markStepSkipped(result, "confirm", {
          reason: "High-risk permission scenario is sign-only by default.",
        });

        const parsed = await runScenarioStep(result, "parse", async () => {
          return {
            permissionId,
            ownerAddress,
            coSignerAddress,
            updateSignature: extractSignature(signedPermissionUpdate),
            multisigSignature: extractSignature(signedPermissionedTransfer),
          };
        });

        markResultSuccess(result, {
          parsed,
          signature:
            extractSignature(signedPermissionedTransfer) ??
            extractSignature(signedPermissionUpdate),
          rawResponse: {
            signedPermissionUpdate,
            signedPermissionedTransfer,
          },
        });

        return result;
      } catch (error) {
        markResultError(result, error);
        return result;
      }
    },
  },
  {
    id: "signTypedData",
    title: "Sign Typed Data",
    description:
      "Attempt Tron typed-data signature with injected signer capability detection.",
    requires: ["typedDataSign"],
    supportsBroadcast: false,
    cardTestId: testIds.testPage.scenarios.signTypedData.id,
    signButtonTestId: testIds.testPage.scenarios.signTypedData.sign,
    resultTestId: testIds.testPage.scenarios.signTypedData.result,
    fields: [
      {
        key: "message",
        label: "Action Message",
        type: "text",
        defaultValue: "compatibility-sign",
        testId: testIds.testPage.scenarios.signTypedData.message,
      },
      {
        key: "nonce",
        label: "Nonce",
        type: "number",
        defaultValue: "1",
        min: 1,
        step: 1,
        testId: testIds.testPage.scenarios.signTypedData.nonce,
      },
    ],
    run: async ({ context, input, mode }) => {
      const ownerAddress = requireWalletAddress(context);
      const message = getStringField(input.message, "compatibility-sign");
      const nonce = toIntegerAmount(getStringField(input.nonce, "1"));
      const requestPayload = { message, nonce };

      const unsupported = requireCapabilities(
        ["typedDataSign"],
        context,
        "signTypedData",
        mode,
        requestPayload,
      );
      if (unsupported) {
        return unsupported;
      }

      const result = createResultBase({
        scenarioId: "signTypedData",
        mode,
        context,
        requestPayload,
      });

      try {
        const requestProvider = getTypedDataRequestProvider();
        const signer = getTypedDataSigner();
        if (!requestProvider && !signer) {
          return createUnsupportedResult(
            {
              scenarioId: "signTypedData",
              mode,
              context,
              requestPayload,
            },
            "No typed-data signer was found on injected provider.request or tronWeb.trx.",
          );
        }

        const domain = {
          name: "TronCompatibilitySuite",
          version: "1",
          chainId: toHexChainIdNumber(context.chainId),
          verifyingContract: context.fixtures.contracts.usdt,
        };

        const types = {
          CompatibilityTest: [
            { name: "wallet", type: "address" },
            { name: "action", type: "string" },
            { name: "nonce", type: "uint256" },
          ],
        };

        const value = {
          wallet: ownerAddress,
          action: message,
          nonce,
        };

        const rpcPayload = buildTypedDataRpcPayload(domain, types, value);
        const rpcPayloadJson = JSON.stringify(rpcPayload);

        await runScenarioStep(result, "prepare", async () => ({
          signerCandidates: [
            requestProvider ? requestProvider.name : null,
            signer ? signer.name : null,
          ].filter(Boolean),
          domain,
          types,
          value,
          rpcPayload,
        }));

        const signOutput = await runScenarioStep(result, "sign", async () => {
          const providerAttempts: Array<{
            source: string;
            method: string;
            params: unknown[];
            response?: unknown;
            error?: ReturnType<typeof toErrorDiagnostic>;
          }> = [];

          let providerNonUnsupportedError: unknown = null;

          if (requestProvider) {
            for (const method of TYPED_DATA_RPC_METHODS) {
              const params = [ownerAddress, rpcPayloadJson];
              try {
                const response = await requestProvider.request({
                  method,
                  params,
                });
                const signature = extractTypedDataSignature(response);
                providerAttempts.push({
                  source: requestProvider.name,
                  method,
                  params,
                  response,
                });

                if (!signature) {
                  throw new Error(
                    `Typed-data RPC ${method} returned a non-signature response.`,
                  );
                }

                return {
                  signature,
                  signer: `${requestProvider.name}.${method}`,
                  providerAttempts,
                  rawSignatureResponse: response,
                };
              } catch (error) {
                if (isUserRejectedError(error)) {
                  throw error;
                }

                providerAttempts.push({
                  source: requestProvider.name,
                  method,
                  params,
                  error: toErrorDiagnostic(error),
                });

                if (!isTypedDataUnsupportedError(error)) {
                  providerNonUnsupportedError = error;
                  break;
                }
              }
            }
          }

          if (signer) {
            try {
              const signature = await signer.signer(domain, types, value);
              return {
                signature,
                signer: signer.name,
                providerAttempts,
                rawSignatureResponse: signature,
              };
            } catch (error) {
              if (!isTypedDataUnsupportedError(error)) {
                throw error;
              }

              if (providerNonUnsupportedError) {
                throw providerNonUnsupportedError;
              }

              throw new TypedDataUnsupportedError(
                "Connected wallet does not support typed-data signing through provider.request or tronWeb.trx signer.",
                {
                  providerAttempts,
                  signerError: toErrorDiagnostic(error),
                },
              );
            }
          }

          if (providerNonUnsupportedError) {
            throw providerNonUnsupportedError;
          }

          throw new TypedDataUnsupportedError(
            "Connected wallet does not support typed-data signing through provider.request.",
            {
              providerAttempts,
            },
          );
        });

        markStepSkipped(result, "broadcast", {
          reason: "typed-data scenario has no transaction broadcast",
        });
        markStepSkipped(result, "confirm", {
          reason: "typed-data scenario has no chain confirmation",
        });

        const parsed = await runScenarioStep(result, "parse", async () => {
          return {
            signer: signOutput.signer,
            signaturePrefix: signOutput.signature.slice(0, 16),
            nonce,
            message,
            providerAttemptCount: signOutput.providerAttempts.length,
          };
        });

        markResultSuccess(result, {
          signature: signOutput.signature,
          parsed,
          rawResponse: {
            signature: signOutput.signature,
            signer: signOutput.signer,
            providerAttempts: signOutput.providerAttempts,
            rawSignatureResponse: signOutput.rawSignatureResponse,
            rpcPayload,
          },
        });

        return result;
      } catch (error) {
        if (error instanceof TypedDataUnsupportedError) {
          return createUnsupportedResult(
            {
              scenarioId: "signTypedData",
              mode,
              context,
              requestPayload,
            },
            error.message,
            {
              rawResponse: {
                diagnostics: error.diagnostics,
              },
            },
          );
        }

        markResultError(result, error);
        return result;
      }
    },
  },
  {
    id: "trc10Transfer",
    title: "TRC-10 Transfer",
    description:
      "TransferAsset transaction path for legacy TRC-10 compatibility.",
    requires: ["signTransaction"],
    supportsBroadcast: true,
    cardTestId: testIds.testPage.scenarios.trc10Transfer.id,
    signButtonTestId: testIds.testPage.scenarios.trc10Transfer.sign,
    sendButtonTestId: testIds.testPage.scenarios.trc10Transfer.send,
    resultTestId: testIds.testPage.scenarios.trc10Transfer.result,
    txHashTestId: testIds.testPage.scenarios.trc10Transfer.txHash,
    fields: [
      {
        key: "tokenId",
        label: "TRC-10 Token ID",
        type: "text",
        defaultValue: "1005416",
        testId: testIds.testPage.scenarios.trc10Transfer.tokenId,
      },
      {
        key: "toAddress",
        label: "Destination Address",
        type: "text",
        defaultValue: defaultRecipientFallback,
        testId: testIds.testPage.scenarios.trc10Transfer.toAddress,
      },
      {
        key: "amount",
        label: "Amount (integer)",
        type: "number",
        defaultValue: "1",
        min: 1,
        step: 1,
        testId: testIds.testPage.scenarios.trc10Transfer.amount,
      },
    ],
    run: async ({ context, input, mode }) => {
      const ownerAddress = requireWalletAddress(context);
      const tokenId = getStringField(
        input.tokenId,
        context.fixtures.tokens.trc10TokenId,
      );
      const toAddress = getStringField(
        input.toAddress,
        context.fixtures.addresses.defaultRecipient,
      );
      const amount = toIntegerAmount(getStringField(input.amount, "1"));

      return runTransactionScenario({
        scenarioId: "trc10Transfer",
        mode,
        context,
        requestPayload: {
          tokenId,
          toAddress,
          amount,
        },
        prepare: async () => {
          return context.tronWeb.transactionBuilder.sendToken(
            toAddress,
            amount,
            tokenId,
            ownerAddress,
            {},
          );
        },
      });
    },
  },
  {
    id: "deployContractAndInitCall",
    title: "Deploy Contract + Init Call",
    description:
      "Deploy fixture contract, then execute initial method call for compatibility checks.",
    requires: ["signTransaction"],
    supportsBroadcast: true,
    cardTestId: testIds.testPage.scenarios.deployContractAndInitCall.id,
    signButtonTestId: testIds.testPage.scenarios.deployContractAndInitCall.sign,
    sendButtonTestId: testIds.testPage.scenarios.deployContractAndInitCall.send,
    resultTestId: testIds.testPage.scenarios.deployContractAndInitCall.result,
    txHashTestId: testIds.testPage.scenarios.deployContractAndInitCall.txHash,
    fields: [
      {
        key: "initialValue",
        label: "Constructor Initial Value",
        type: "number",
        defaultValue: "1",
        min: 0,
        step: 1,
        testId:
          testIds.testPage.scenarios.deployContractAndInitCall.initialValue,
      },
      {
        key: "setValue",
        label: "Post-deploy setValue()",
        type: "number",
        defaultValue: "2",
        min: 0,
        step: 1,
        testId: testIds.testPage.scenarios.deployContractAndInitCall.setValue,
      },
      {
        key: "feeLimit",
        label: "Fee Limit (SUN)",
        type: "number",
        defaultValue: "250000000",
        min: 1,
        step: 1,
        testId: testIds.testPage.scenarios.deployContractAndInitCall.feeLimit,
      },
    ],
    run: async ({ context, input, mode }) => {
      const unsupported = requireCapabilities(
        ["signTransaction"],
        context,
        "deployContractAndInitCall",
        mode,
        input,
      );
      if (unsupported) {
        return unsupported;
      }

      const result = createResultBase({
        scenarioId: "deployContractAndInitCall",
        mode,
        context,
        requestPayload: input,
      });

      try {
        const ownerAddress = requireWalletAddress(context);
        const initialValue = toIntegerAmount(
          getStringField(input.initialValue, "1"),
        );
        const setValue = toIntegerAmount(getStringField(input.setValue, "2"));
        const feeLimit = toIntegerAmount(
          getStringField(input.feeLimit, "250000000"),
        );

        const deployTx = await runScenarioStep(
          result,
          "prepareDeploy",
          async () => {
            return context.tronWeb.transactionBuilder.createSmartContract(
              {
                abi: context.fixtures.contractTemplates.deployTarget.abi as any,
                bytecode:
                  context.fixtures.contractTemplates.deployTarget.bytecode,
                feeLimit,
                callValue: 0,
                userFeePercentage: 100,
                originEnergyLimit: 10_000_000,
                parameters: [initialValue],
                name: `DeployTarget-${Date.now()}`,
              },
              ownerAddress,
            );
          },
        );

        const signedDeployTx = await runScenarioStep(
          result,
          "signDeploy",
          async () => {
            return context.wallet.signTransaction(deployTx);
          },
        );

        let deployBroadcastResult: unknown = null;
        let deployConfirmedTx: unknown = null;
        let deployedContractAddress: string | undefined;

        if (mode === "signAndSend") {
          deployBroadcastResult = await runScenarioStep(
            result,
            "broadcastDeploy",
            async () => {
              return context.tronWeb.trx.sendRawTransaction(
                signedDeployTx as Transaction,
              );
            },
          );

          const deployTxid =
            extractTxid(deployBroadcastResult) ?? deployTx.txID;
          if (!deployTxid) {
            throw new Error("Deploy broadcast did not return txid.");
          }

          markStepSkipped(result, "confirmDeploy", {
            reason:
              "confirmation skipped; return txid immediately after broadcast",
          });

          deployedContractAddress = (deployTx as { contract_address?: string })
            .contract_address;

          if (!deployedContractAddress) {
            throw new Error(
              "Unable to derive deployed contract address without on-chain confirmation.",
            );
          }
          const deployedAddress = deployedContractAddress;

          const setValueExtension = await runScenarioStep(
            result,
            "prepareInitCall",
            async () => {
              return context.tronWeb.transactionBuilder.triggerSmartContract(
                deployedAddress,
                "setValue(uint256)",
                {
                  feeLimit,
                  callValue: 0,
                },
                [{ type: "uint256", value: setValue.toString() }],
                ownerAddress,
              );
            },
          );

          if (
            !setValueExtension.result?.result ||
            !setValueExtension.transaction
          ) {
            throw new Error("Failed to build setValue() transaction.");
          }

          const signedInitTx = await runScenarioStep(
            result,
            "signInitCall",
            async () => {
              return context.wallet.signTransaction(
                setValueExtension.transaction as Transaction,
              );
            },
          );

          const initBroadcastResult = await runScenarioStep(
            result,
            "broadcastInitCall",
            async () => {
              return context.tronWeb.trx.sendRawTransaction(
                signedInitTx as Transaction,
              );
            },
          );

          const initTxid = extractTxid(initBroadcastResult);
          if (initTxid) {
            markStepSkipped(result, "confirmInitCall", {
              reason:
                "confirmation skipped; return txid immediately after broadcast",
            });
            result.txid = initTxid;
          }

          const parsed = await runScenarioStep(result, "parse", async () => {
            return {
              deployedContractAddress,
              initialValue,
              setValue,
              deployTxid,
              initTxid,
            };
          });

          markResultSuccess(result, {
            signature: extractSignature(signedDeployTx),
            parsed,
            rawResponse: {
              signedDeployTx,
              deployBroadcastResult,
              deployConfirmedTx,
              deployedContractAddress,
            },
          });

          return result;
        }

        markStepSkipped(result, "broadcastDeploy", {
          reason: "sign-only mode",
        });
        markStepSkipped(result, "confirmDeploy", { reason: "sign-only mode" });
        markStepSkipped(result, "prepareInitCall", {
          reason: "deploy not broadcast in sign-only mode",
        });
        markStepSkipped(result, "signInitCall", {
          reason: "deploy not broadcast in sign-only mode",
        });
        markStepSkipped(result, "broadcastInitCall", {
          reason: "deploy not broadcast in sign-only mode",
        });
        markStepSkipped(result, "confirmInitCall", {
          reason: "deploy not broadcast in sign-only mode",
        });

        const parsed = await runScenarioStep(result, "parse", async () => {
          return {
            deployTxType: deployTx.raw_data.contract?.[0]?.type,
            expectedContractAddress: (deployTx as { contract_address?: string })
              .contract_address,
            initialValue,
            setValue,
          };
        });

        markResultSuccess(result, {
          signature: extractSignature(signedDeployTx),
          parsed,
          rawResponse: {
            signedDeployTx,
          },
        });

        return result;
      } catch (error) {
        markResultError(result, error);
        return result;
      }
    },
  },
];

for (const definition of scenarioDefinitions) {
  const scenarioTestIds = testIds.testPage.scenarios?.[definition.id];
  if (!scenarioTestIds) {
    continue;
  }

  if (!definition.statusTestId && scenarioTestIds.status) {
    definition.statusTestId = scenarioTestIds.status;
  }
}
