import { Provider } from '@ethersproject/providers';
import { Contract } from 'ethers';

/**
 * The ENS DAO-owned Universal Resolver proxy, which resolves both ENSv1 and ENSv2 names.
 * https://docs.ens.domains/resolvers/universal
 */
const ENS_UNIVERSAL_RESOLVER = '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe';

const UniversalResolverABI = [
  'function reverse(bytes lookupAddress, uint256 coinType) view returns (string name, address resolver, address reverseResolver)',
];

/** SLIP-44 coin type for Ethereum mainnet */
const ETH_COIN_TYPE = 60;

/**
 * Returns the primary ENS name of `account`, or null if it has none. Used in place of the ethers v5
 * `provider.lookupAddress`, which only reads the ENSv1 registry.
 */
export const lookupEnsName = async (
  account: string,
  provider: Provider,
): Promise<string | null> => {
  const universalResolver = new Contract(ENS_UNIVERSAL_RESOLVER, UniversalResolverABI, provider);
  try {
    const { name } = await universalResolver.reverse(account, ETH_COIN_TYPE, {
      ccipReadEnabled: true,
    });
    return name || null;
  } catch (e: any) {
    // The resolver reverts if the primary name is missing or doesn't resolve back to the address
    if (e.code === 'CALL_EXCEPTION') return null;
    throw e;
  }
};
