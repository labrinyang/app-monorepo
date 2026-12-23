import type {
  IBorrowMarketItem,
  IBorrowReserveItem,
} from '@onekeyhq/shared/types/staking';

import { buildReserveBorrowParams } from '../../../Borrow/pages/ReserveDetails/components/reservePosition.utils';
import { buildLoanRoutesForPicks } from '../../pages/EarnLoanRouter/loanRouter.utils';

import {
  listBorrowableMarkets,
  readMarketBorrowable,
} from './earnBorrowable.utils';

import type { IEarnMarketBorrowable } from './earnBorrowable.utils';
import type { IEarnDesktopAccountMarket } from './useEarnDesktopHomeData';

const WETH = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';

const marketOf = (
  name: string,
  overrides: Partial<IBorrowMarketItem> = {},
): IBorrowMarketItem => ({
  provider: 'aave',
  networkId: 'evm--1',
  name,
  logoURI: '',
  marketAddress: `0x${name}`,
  network: { networkId: 'evm--1', name: 'Ethereum', logoURI: '' },
  ...overrides,
});

// A native token's reserve is '' (Aave's gateway rows)
const reserveOf = (symbol: string) => {
  if (symbol === 'ETH') return '';
  return symbol === 'WETH' ? WETH : `0x${symbol.toLowerCase()}`;
};
const assetOf = (symbol: string) => ({
  reserveAddress: reserveOf(symbol),
  token: { symbol, name: symbol, address: reserveOf(symbol), decimals: 18 },
});
const fiat = (value: string) => ({
  number: value,
  fiatValue: value,
  title: { text: value },
  description: { text: '' },
});

type ISupplied = {
  usageAsCollateral?: boolean;
  canBeCollateral?: boolean;
};
type ILent = { apy?: string; canBeBorrowed?: boolean; disabled?: boolean };

const supplied = (symbol: string, value: string, flags: ISupplied = {}) => ({
  ...assetOf(symbol),
  suppliedAmount: fiat(value),
  ...flags,
});
const lent = (
  symbol: string,
  available: string,
  { apy = '4', canBeBorrowed, disabled = false }: ILent = {},
) => ({
  ...assetOf(symbol),
  available: fiat(available),
  apyDetail: { apy },
  canBeBorrowed,
  borrowButton: { type: 'borrow', disabled },
});
const accepted = (...symbols: string[]) =>
  symbols.map((symbol) => ({
    ...assetOf(symbol),
    canBeCollateral: true,
    liquidationLtv: '80',
    apyDetail: { apy: '2' },
  }));

const entryOf = (
  sections: {
    supplied?: ReturnType<typeof supplied>[];
    borrowed?: { symbol: string; value: string }[];
    supply?: ReturnType<typeof accepted>;
    borrow?: ReturnType<typeof lent>[];
  },
  rest: Partial<IEarnDesktopAccountMarket> = {},
): IEarnDesktopAccountMarket => ({
  market: marketOf('core'),
  accountId: 'account',
  accountAddress: '0xowner',
  reserves: {
    supplied: { assets: sections.supplied ?? [] },
    borrowed: {
      assets: (sections.borrowed ?? []).map(({ symbol, value }) => ({
        ...assetOf(symbol),
        borrowedAmount: fiat(value),
      })),
    },
    supply: { assets: sections.supply ?? [] },
    borrow: { assets: sections.borrow ?? [] },
  } as unknown as IBorrowReserveItem,
  ...rest,
});

const pairOf = (entry: IEarnDesktopAccountMarket) => {
  const borrowable = readMarketBorrowable(entry);
  return borrowable
    ? `${borrowable.collateral.symbol}/${borrowable.borrow.symbol}`
    : undefined;
};

describe('readMarketBorrowable', () => {
  // The reported case: a deposit, no loan, and no way in to borrow alone
  it('gives an account that only supplies what it can borrow, and with what', () => {
    expect(
      readMarketBorrowable(
        entryOf({
          supplied: [supplied('ETH', '5000', { usageAsCollateral: true })],
          supply: accepted('ETH', 'USDC'),
          borrow: [lent('USDC', '3990'), lent('WBTC', '4000')],
        }),
      ),
    ).toEqual({
      fiatValue: 4000,
      collateral: { symbol: 'ETH', reserveAddress: '', contractAddress: '' },
      borrow: {
        symbol: 'USDC',
        reserveAddress: '0xusdc',
        contractAddress: '0xusdc',
      },
    });
  });

  it('still counts the room left beside a loan', () => {
    expect(
      readMarketBorrowable(
        entryOf({
          supplied: [supplied('ETH', '5000')],
          borrowed: [{ symbol: 'USDC', value: '1000' }],
          supply: accepted('ETH'),
          borrow: [lent('USDC', '3000')],
        }),
      )?.fiatValue,
    ).toBe(3000);
  });

  it.each([
    [
      'its collateral switch is off',
      { supplied: [supplied('ETH', '5000', { usageAsCollateral: false })] },
    ],
    [
      'the token never counts as collateral',
      { supplied: [supplied('ETH', '5000', { canBeCollateral: false })] },
    ],
    ['nothing is supplied', { supplied: [] }],
    ['the supply is empty', { supplied: [supplied('ETH', '0')] }],
    ['the limit is used up', { borrow: [lent('USDC', '0')] }],
    [
      'the market does not lend the token',
      { borrow: [lent('USDC', '4000', { canBeBorrowed: false })] },
    ],
    [
      'the server has the borrow off',
      { borrow: [lent('USDC', '4000', { disabled: true })] },
    ],
    ['only the collateral itself is lent', { borrow: [lent('WETH', '4000')] }],
  ])('gives nothing while %s', (_, sections) => {
    expect(
      readMarketBorrowable(
        entryOf({
          supplied: [supplied('ETH', '5000')],
          supply: accepted('ETH'),
          borrow: [lent('USDC', '4000')],
          ...sections,
        }),
      ),
    ).toBeUndefined();
  });

  it('promises nothing from a read that failed or is not verified', () => {
    const sections = {
      supplied: [supplied('ETH', '5000')],
      supply: accepted('ETH'),
      borrow: [lent('USDC', '4000')],
    };
    expect(readMarketBorrowable(entryOf(sections))).toBeDefined();
    // A failed read keeps the last figures beside its flag
    expect(
      readMarketBorrowable(entryOf(sections, { accountDataUnavailable: true })),
    ).toBeUndefined();
    expect(
      readMarketBorrowable(
        entryOf(sections, { accountIdentityUnverified: true }),
      ),
    ).toBeUndefined();
    expect(
      readMarketBorrowable({ market: marketOf('core'), accountId: 'account' }),
    ).toBeUndefined();
  });

  it('reads a payload without its sections or figures as nothing', () => {
    expect(
      readMarketBorrowable({
        market: marketOf('core'),
        reserves: {} as IBorrowReserveItem,
      }),
    ).toBeUndefined();
    expect(
      readMarketBorrowable(
        entryOf({
          supplied: [supplied('ETH', '5000')],
          supply: accepted('ETH'),
          borrow: [
            { ...lent('USDC', '0'), available: undefined } as never,
            { ...lent('DAI', '0'), available: fiat('n/a') } as never,
          ],
        }),
      ),
    ).toBeUndefined();
  });

  it('backs the loan with the largest supply that counts', () => {
    expect(
      pairOf(
        entryOf({
          supplied: [
            supplied('DAI', '100'),
            supplied('LINK', '9000', { usageAsCollateral: false }),
            supplied('WBTC', '2000'),
            supplied('ETH', '500'),
          ],
          supply: accepted('DAI', 'LINK', 'WBTC', 'ETH'),
          borrow: [lent('USDC', '1500')],
        }),
      ),
    ).toBe('WBTC/USDC');
  });

  it('skips a supply the window would not list as collateral', () => {
    expect(
      pairOf(
        entryOf({
          supplied: [supplied('JUP', '9000'), supplied('SOL', '500')],
          supply: accepted('SOL'),
          borrow: [lent('USDC', '300')],
        }),
      ),
    ).toBe('SOL/USDC');
  });

  it('borrows a stable token, or ETH against a stable one', () => {
    const borrow = [
      lent('WBTC', '4000', { apy: '1' }),
      lent('ETH', '4000', { apy: '2' }),
      lent('USDT', '4000', { apy: '5' }),
    ];
    expect(
      pairOf(
        entryOf({
          supplied: [supplied('LINK', '5000')],
          supply: accepted('LINK'),
          borrow,
        }),
      ),
    ).toBe('LINK/USDT');
    expect(
      pairOf(
        entryOf({
          supplied: [supplied('USDC', '5000')],
          supply: accepted('USDC'),
          borrow,
        }),
      ),
    ).toBe('USDC/ETH');
  });

  it('takes what the market lends most of where it lends none of that kind', () => {
    expect(
      pairOf(
        entryOf({
          supplied: [supplied('wstETH', '5000')],
          supply: accepted('wstETH'),
          borrow: [lent('cbETH', '10'), lent('ETH', '4500')],
        }),
      ),
    ).toBe('wstETH/ETH');
  });

  it('takes the token it lends most of, and the cheapest of equal ones', () => {
    const pair = (borrow: ReturnType<typeof lent>[]) =>
      pairOf(
        entryOf({
          supplied: [supplied('ETH', '5000')],
          supply: accepted('ETH'),
          borrow,
        }),
      );
    // Hardly any left of the cheapest one
    expect(
      pair([
        lent('GHO', '12', { apy: '1' }),
        lent('USDC', '4000', { apy: '5' }),
      ]),
    ).toBe('ETH/USDC');
    // One limit, a hair apart at each token's price and decimals
    expect(
      pair([
        lent('DAI', '4000.0001', { apy: '6' }),
        lent('USDC', '3999.98', { apy: '4' }),
      ]),
    ).toBe('ETH/USDC');
  });
});

describe('the pair in the Loans window', () => {
  // Aave lists ETH beside WETH, one reserve twice, and the window keeps ETH;
  // off the gateway's networks it keeps WETH, though the account's own
  // position there still reads ETH
  it.each([
    ['ETH', 'evm--1', ['ETH', 'WETH', 'USDC'], 'ETH/USDC'],
    ['WETH', 'evm--1', ['ETH', 'WETH', 'USDC'], 'ETH/USDC'],
    ['WETH', 'evm--1', ['WETH', 'USDC'], 'WETH/USDC'],
    ['ETH', 'evm--10', ['ETH', 'WETH', 'USDC'], 'WETH/USDC'],
    ['USDC', 'evm--1', ['ETH', 'WETH', 'USDC'], 'USDC/ETH'],
  ])(
    'opens on a pair it lists for %s supplied on %s among %s',
    (symbol, networkId, listed, expected) => {
      const entry = entryOf(
        {
          supplied: [supplied(symbol, '5000')],
          supply: accepted(...listed),
          borrow: listed.map((item) => lent(item, '4000')),
        },
        { market: marketOf('core', { networkId }) },
      );
      const { market } = entry;
      expect(pairOf(entry)).toBe(expected);
      const borrowable = readMarketBorrowable(entry) as IEarnMarketBorrowable;
      const params = buildReserveBorrowParams({
        market,
        ...borrowable.borrow,
        collateral: borrowable.collateral,
        wide: true,
      });
      const side = (tokenSymbol: string, contractAddress?: string) => ({
        kind: 'token' as const,
        symbol: tokenSymbol,
        ...(contractAddress ? { networkId, contractAddress } : {}),
      });
      // The wide window hands the row it opened from to its lists, the
      // narrow one doesn't
      [params.routeKey, undefined].forEach((directoryRouteKey) => {
        expect(
          buildLoanRoutesForPicks({
            markets: [entry],
            collateral: side(
              params.collateral,
              params.collateralContractAddress,
            ),
            borrow: side(params.borrow, params.borrowContractAddress),
            stableSymbols: new Set(),
            directoryRouteKey,
          }).map((route) => route.key),
        ).toEqual([params.routeKey]);
      });
    },
  );
});

describe('listBorrowableMarkets', () => {
  const sections = (value: string) => ({
    supplied: [
      supplied('ETH', '5000'),
      // Earns, but backs nothing
      supplied('LINK', '20', { usageAsCollateral: false }),
    ],
    supply: accepted('ETH'),
    borrow: [lent('USDC', value)],
  });

  it('lists the markets supplied in without a loan, the most to borrow first', () => {
    const small = entryOf(sections('100'), { market: marketOf('small') });
    const large = entryOf(sections('4000'), { market: marketOf('large') });
    const owing = entryOf(sections('900'), { market: marketOf('owing') });
    const empty = entryOf({}, { market: marketOf('empty') });
    const failed = entryOf(sections('700'), {
      market: marketOf('failed'),
      accountDataUnavailable: true,
    });
    expect(
      listBorrowableMarkets({
        entries: [small, owing, empty, failed, large],
        loans: [owing],
      }).map(({ market, suppliedFiatValue, borrowable }) => [
        market.name,
        suppliedFiatValue,
        borrowable.fiatValue,
      ]),
    ).toEqual([
      ['large', 5020, 4000],
      ['small', 5020, 100],
    ]);
  });

  it('is empty for an account with nothing supplied', () => {
    expect(listBorrowableMarkets({ entries: [], loans: [] })).toEqual([]);
    expect(
      listBorrowableMarkets({ entries: [entryOf({})], loans: [] }),
    ).toEqual([]);
  });
});
