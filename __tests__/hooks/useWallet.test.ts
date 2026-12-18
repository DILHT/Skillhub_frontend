// __tests__/hooks/useWallet.test.ts
// The wallet cache key contract + the "money moved → bust both" rule.

import { createQueryHarness } from '../helpers/testWrappers';
import { WALLET_QUERY_KEYS, invalidateWallet } from '../../src/hooks/useWallet';

describe('wallet query keys', () => {
  test('keys match what the screens use', () => {
    expect(WALLET_QUERY_KEYS).toEqual({
      all: ['wallet'],
      balance: ['wallet-balance'],
      transactions: ['wallet-transactions'],
    });
  });

  test('invalidateWallet busts the balance AND the ledger', () => {
    const { queryClient } = createQueryHarness();
    const spy = jest.spyOn(queryClient, 'invalidateQueries');
    invalidateWallet(queryClient);
    expect(spy).toHaveBeenCalledWith({ queryKey: ['wallet-balance'] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ['wallet-transactions'] });
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
