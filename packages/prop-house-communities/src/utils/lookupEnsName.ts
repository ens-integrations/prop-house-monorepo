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
  'error DNSEncodingFailed(string name)',
  'error HttpError(uint16 status, string message)',
];

/** Reverts that mean the primary name is missing, malformed, or doesn't resolve back to the address */
const NO_PRIMARY_NAME_ERRORS = [
  'ResolverNotFound',
  'ResolverNotContract',
  'UnsupportedResolverProfile',
  'ReverseAddressMismatch',
  'DNSEncodingFailed',
];

/** Errors that report a failed offchain (CCIP-Read) gateway request */
const GATEWAY_ERROR_SELECTORS = [
  '0x01800152', // HttpError(uint16,string)
  '0x08c379a0', // Error(string)
  '0x2fa87250', // UnsafeBatchGatewayResponse(bytes)
];

/** SLIP-44 coin type for Ethereum mainnet */
const ETH_COIN_TYPE = 60;

const isNoPrimaryNameError = ({ errorName, errorArgs }: any) => {
  // A failed gateway request can also come back as the cause of a `ResolverError`
  if (errorName === 'ResolverError')
    return !GATEWAY_ERROR_SELECTORS.includes(errorArgs.errorData.slice(0, 10));
  return NO_PRIMARY_NAME_ERRORS.includes(errorName);
};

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
    if (isNoPrimaryNameError(e)) return null;
    throw e;
  }
};
