import type { FC } from 'react';
import { type NetworkKey, getTronScanTransactionUrl } from '../config';

interface TransactionHashProps {
  hash: string;
  testId: string;
  network: NetworkKey;
}

export const TransactionHash: FC<TransactionHashProps> = ({ hash, testId, network }) => {
  return (
    <>
      <h3>Transaction Hash</h3>
      <pre data-testid={testId} className="signedTransactions">
        {hash}
      </pre>
      <a href={getTronScanTransactionUrl(hash, network)} target="_blank" rel="noopener noreferrer">
        View on TronScan
      </a>
    </>
  );
};
