import { Chain, PublicClient, mainnet } from 'wagmi';
import { BaseError, ContractFunctionRevertedError, parseAbi } from 'viem';

/**
 * The ENS DAO-owned Universal Resolver proxy, which resolves both ENSv1 and ENSv2 names.
 * https://docs.ens.domains/resolvers/universal
 */
const ENS_UNIVERSAL_RESOLVER = '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe';

const universalResolverAbi = parseAbi([
  'function reverse(bytes lookupAddress, uint256 coinType) view returns (string name, address resolver, address reverseResolver)',
  'error ResolverNotFound(bytes name)',
  'error ResolverNotContract(bytes name, address resolver)',
  'error UnsupportedResolverProfile(bytes4 selector)',
  'error ResolverError(bytes errorData)',
  'error ReverseAddressMismatch(string primary, bytes primaryAddress)',
  'error DNSEncodingFailed(string name)',
]);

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
const ETH_COIN_TYPE = BigInt(60);

/** Mainnet, with ENS lookups pointed at the ENSv2-ready Universal Resolver. */
export const mainnetWithEns: Chain = {
  ...mainnet,
  contracts: {
    ...mainnet.contracts,
    ensUniversalResolver: { address: ENS_UNIVERSAL_RESOLVER },
  },
};

const isNoPrimaryNameError = (error: unknown) => {
  if (!(error instanceof BaseError)) return false;
  const revert = error.walk(e => e instanceof ContractFunctionRevertedError);
  if (!(revert instanceof ContractFunctionRevertedError) || !revert.data) return false;

  const { errorName, args } = revert.data;
  // A failed gateway request can also come back as the cause of a `ResolverError`
  if (errorName === 'ResolverError')
    return !GATEWAY_ERROR_SELECTORS.includes(String(args?.[0]).slice(0, 10));
  return NO_PRIMARY_NAME_ERRORS.includes(errorName);
};

/**
 * viem v1 encodes `getEnsName` for the previous Universal Resolver, whose `reverse` function has a
 * different signature. Replaces it so that every `useEnsName` works with the current one.
 * Can be removed, along with `mainnetWithEns`, after upgrading to viem >= 2.35.0.
 */
export const withEnsName = <T extends PublicClient>(client: T): T => {
  const getEnsName: PublicClient['getEnsName'] = async ({ address, blockNumber, blockTag }) => {
    const block = blockNumber !== undefined ? { blockNumber } : { blockTag };
    try {
      const [name] = await client.readContract({
        address: ENS_UNIVERSAL_RESOLVER,
        abi: universalResolverAbi,
        functionName: 'reverse',
        args: [address, ETH_COIN_TYPE],
        ...block,
      });
      return name || null;
    } catch (error) {
      if (isNoPrimaryNameError(error)) return null;
      throw error;
    }
  };
  return Object.assign(client, { getEnsName });
};
