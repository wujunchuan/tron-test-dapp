import type { FC } from 'react';
import { type NetworkKey, getTronScanAddressUrl } from '../config';
import { TronShort } from './TronShort';

interface AccountProps {
  account: string;
  network: NetworkKey;
}

/**
 * Account component
 */
export const Account: FC<AccountProps> = ({ account, network, ...props }) => {
  return <TronShort {...props} content={account} tronScanUrl={getTronScanAddressUrl(account, network)} />;
};
