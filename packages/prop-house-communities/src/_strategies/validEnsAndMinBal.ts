import { ethers } from 'ethers';
import { StrategyFactory, _Strategy } from '../types/_Strategy';
import { BaseArgs } from '../actions/execStrategy';
import { lookupEnsName } from '../utils/lookupEnsName';

export interface validEnsAndMinBalStratArgs extends BaseArgs {
  minEthBal: number;
}

/**
 * Checks for valid ENS reverse resolution + minimum balance
 */
export const validEnsAndMinBal: StrategyFactory<validEnsAndMinBalStratArgs> = (
  params: validEnsAndMinBalStratArgs,
): _Strategy => {
  return async () => {
    const { account, provider, minEthBal } = params;

    const ens = await lookupEnsName(account, provider);
    if (!ens) return 0;

    const balance = await provider.getBalance(account);
    const balanceInEth = ethers.utils.formatEther(balance);
    if (parseFloat(balanceInEth) < minEthBal) return 0;

    return 1;
  };
};
