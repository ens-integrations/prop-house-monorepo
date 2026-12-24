import { Chain, PublicClient, mainnet } from 'wagmi';
import { BaseError, ContractFunctionRevertedError, parseAbi } from 'viem';

/**
 * The ENS DAO-owned Universal Resolver proxy, which resolves both ENSv1 and ENSv2 names.
 * https://docs.ens.domains/resolvers/universal
 */
const ENS_UNIVERSAL_RESOLVER = '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe';

const universalResolverAbi = parseAbi([
  'function reverse(bytes lookupAddress, uint256 coinType) view returns (string name, address resolver, address reverseResolver)',
]);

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
      // The resolver reverts if the primary name is missing or doesn't resolve back to the address
      if (
        error instanceof BaseError &&
        error.walk(e => e instanceof ContractFunctionRevertedError) instanceof
          ContractFunctionRevertedError
      )
        return null;
      throw error;
    }
  };
  return Object.assign(client, { getEnsName });
};
