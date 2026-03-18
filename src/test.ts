type Pathify<T, Prefix extends string = ''> = {
  [K in keyof T]: T[K] extends true
    ? `${Prefix extends '' ? '' : `${Prefix}.`}${Extract<K, string>}`
    : T[K] extends object
      ? Pathify<T[K], `${Prefix extends '' ? '' : `${Prefix}.`}${Extract<K, string>}`>
      : never;
};

function pathifyObject<T>(obj: T): Pathify<T> {
  function inner(obj: any, path = ''): any {
    const result: any = {};
    for (const key in obj) {
      const fullPath = (path ? `${path}.${key}` : key).toLowerCase();
      if (obj[key] === true) {
        result[key] = fullPath;
      } else if (typeof obj[key] === 'object' && obj[key] !== null) {
        result[key] = inner(obj[key], fullPath);
      } else {
        result[key] = obj[key];
      }
    }
    return result;
  }

  return inner(obj) as Pathify<T>;
}

/**
 * The list of test ids to access elements in the e2e2 tests.
 */
export const dataTestIds = pathifyObject({
  testPage: {
    header: {
      id: true,
      endpoint: true,
      updateEndpoint: true,
      connect: true,
      disconnect: true,
      account: true,
      connectionStatus: true,
      balance: true,
      energy: true,
      bandwidth: true,
    },
    signMessage: {
      id: true,
      message: true,
      signMessage: true,
      signedMessage: true,
    },
    sendUSDT: {
      id: true,
      address: true,
      signTransaction: true,
      sendTransaction: true,
      signedTransaction: true,
      transactionHash: true,
      amount: true,
    },
    sendTRX: {
      id: true,
      address: true,
      signTransaction: true,
      sendTransaction: true,
      signedTransaction: true,
      transactionHash: true,
      amount: true,
    },
    scenarios: {
      tip1193RequestAccounts: {
        id: true,
        status: true,
        sign: true,
        result: true,
      },
      legacyRequestAccounts: {
        id: true,
        status: true,
        sign: true,
        result: true,
      },
      tip6963ProviderDiscovery: {
        id: true,
        status: true,
        sign: true,
        result: true,
        waitMs: true,
      },
      sendTRX: {
        id: true,
        status: true,
        tokenAddress: true,
      },
      sendUSDT: {
        id: true,
        status: true,
        tokenAddress: true,
      },
      signMessage: {
        id: true,
        status: true,
      },
      watchAssetTRC10: {
        id: true,
        status: true,
        sign: true,
        result: true,
        tokenId: true,
        symbol: true,
        decimals: true,
        image: true,
      },
      watchAssetTRC20: {
        id: true,
        status: true,
        sign: true,
        result: true,
        tokenAddress: true,
        symbol: true,
        decimals: true,
        image: true,
      },
      watchAssetTRC721: {
        id: true,
        status: true,
        sign: true,
        result: true,
        tokenAddress: true,
        symbol: true,
        image: true,
      },
      switchChainRequest: {
        id: true,
        status: true,
        sign: true,
        result: true,
        chainId: true,
      },
      trc20Approve: {
        id: true,
        status: true,
        sign: true,
        send: true,
        result: true,
        txHash: true,
        tokenAddress: true,
        spenderAddress: true,
        amount: true,
      },
      trc20TransferFrom: {
        id: true,
        status: true,
        sign: true,
        send: true,
        result: true,
        txHash: true,
        tokenAddress: true,
        spenderContract: true,
        fromAddress: true,
        toAddress: true,
        amount: true,
      },
      dexSwapExactIn: {
        id: true,
        status: true,
        sign: true,
        send: true,
        result: true,
        txHash: true,
        routerAddress: true,
        tokenIn: true,
        tokenOut: true,
        amountIn: true,
        minOut: true,
        toAddress: true,
      },
      resourceFreezeUnfreeze: {
        id: true,
        status: true,
        sign: true,
        send: true,
        result: true,
        txHash: true,
        operation: true,
        resource: true,
        amount: true,
      },
      resourceDelegateUndelegate: {
        id: true,
        status: true,
        sign: true,
        send: true,
        result: true,
        txHash: true,
        operation: true,
        resource: true,
        receiverAddress: true,
        amount: true,
      },
      permissionsAndMultisigSignOnly: {
        id: true,
        status: true,
        sign: true,
        result: true,
        coSignerAddress: true,
        permissionId: true,
      },
      signTypedData: {
        id: true,
        status: true,
        sign: true,
        result: true,
        message: true,
        nonce: true,
      },
      trc10Transfer: {
        id: true,
        status: true,
        sign: true,
        send: true,
        result: true,
        txHash: true,
        tokenId: true,
        toAddress: true,
        amount: true,
      },
      deployContractAndInitCall: {
        id: true,
        status: true,
        sign: true,
        send: true,
        result: true,
        txHash: true,
        initialValue: true,
        setValue: true,
        feeLimit: true,
      },
    },
    results: {
      export: true,
      payload: true,
    },
  },
} as const);
