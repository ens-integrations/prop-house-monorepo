import { Provider } from '@ethersproject/providers';
import { Contract } from 'ethers';

/**
 * The ENS DAO-owned Universal Resolver proxy, which resolves both ENSv1 and ENSv2 names.
 * https://docs.ens.domains/resolvers/universal
 */
const ENS_UNIVERSAL_RESOLVER = '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe';

const UniversalResolverABI = [
  'function reverse(bytes lookupAddress, uint256 coinType) view returns (string name, address resolver, address reverseResolver)',
  'error ResolverNotFound(bytes name)',
  'error ResolverNotContract(bytes name, address resolver)',
  'error UnsupportedResolverProfile(bytes4 selector)',
  'error ResolverError(bytes errorData)',
  'error ReverseAddressMismatch(string primary, bytes primaryAddress)',
  'error HttpError(uint16 status, string message)',
];

/** Reverts that mean the primary name is missing or doesn't resolve back to the address */
const NO_PRIMARY_NAME_ERRORS = [
  'ResolverNotFound',
  'ResolverNotContract',
  'UnsupportedResolverProfile',
  'ResolverError',
  'ReverseAddressMismatch',
];

/** SLIP-44 coin type for Ethereum mainnet */
const ETH_COIN_TYPE = 60;

/**
 * Returns the primary ENS name of `account`, or null if it has none. Used in place of the ethers v5
 * `provider.lookupAddress`, which only reads the ENSv1 registry. Throws if the lookup itself fails, or
 * if the provider's chain has no ENS.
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
    // ethers v5 also reports failed requests as `CALL_EXCEPTION`, so check which error was returned
    if (NO_PRIMARY_NAME_ERRORS.includes(e.errorName)) return null;
    throw e;
  }
};
