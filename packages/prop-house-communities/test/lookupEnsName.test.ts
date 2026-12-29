import { expect } from 'chai';
import { providers, utils } from 'ethers';
import { lookupEnsName } from '../src/utils/lookupEnsName';

/** Answers every `eth_call` with `respond` instead of sending it to a node */
class MockProvider extends providers.StaticJsonRpcProvider {
  constructor(private readonly respond: () => string) {
    super('http://localhost', 1);
  }

  async send(method: string): Promise<any> {
    if (method !== 'eth_call') throw new Error(`Unexpected method ${method}`);
    return this.respond();
  }
}

const errors = new utils.Interface([
  'error ResolverNotFound(bytes name)',
  'error ReverseAddressMismatch(string primary, bytes primaryAddress)',
  'error HttpError(uint16 status, string message)',
]);

const encodeError = (name: string, args: any[]) =>
  utils.hexConcat([
    errors.getSighash(errors.getError(name)),
    utils.defaultAbiCoder.encode(errors.getError(name).inputs, args),
  ]);

describe('lookupEnsName', () => {
  const account = '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';

  const lookup = (respond: () => string) => lookupEnsName(account, new MockProvider(respond));
  const lookupError = (respond: () => string) =>
    lookup(respond).then(
      name => expect.fail(`Expected an error, got ${name}`),
      e => e,
    );

  const encodeName = (name: string) =>
    utils.defaultAbiCoder.encode(['string', 'address', 'address'], [name, account, account]);

  it('returns the primary name', async () => {
    expect(await lookup(() => encodeName('vitalik.eth'))).to.equal('vitalik.eth');
  });

  it('returns null if there is no valid primary name', async () => {
    expect(await lookup(() => encodeName(''))).to.equal(null);
    expect(await lookup(() => encodeError('ResolverNotFound', ['0x00']))).to.equal(null);
    expect(
      await lookup(() => encodeError('ReverseAddressMismatch', ['vitalik.eth', '0x00'])),
    ).to.equal(null);
  });

  it('throws if the request fails', async () => {
    const e = await lookupError(() => {
      throw Object.assign(new Error('missing response'), { code: 'SERVER_ERROR' });
    });
    expect(e.code).to.equal('CALL_EXCEPTION');
  });

  it('throws if the offchain gateway fails', async () => {
    const e = await lookupError(() => encodeError('HttpError', [503, 'unavailable']));
    expect(e.errorName).to.equal('HttpError');
  });

  it('throws if the chain has no ENS', async () => {
    const e = await lookupError(() => '0x');
    expect(e.code).to.equal('CALL_EXCEPTION');
  });
});
