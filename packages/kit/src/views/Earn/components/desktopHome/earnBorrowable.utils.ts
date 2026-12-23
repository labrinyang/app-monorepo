import BigNumber from 'bignumber.js';

import type {
  IBorrowMarketItem,
  IBorrowReserveItem,
} from '@onekeyhq/shared/types/staking';

import {
  getBorrowAssetByReserveAddress,
  listSuppliedCollateral,
} from '../../../Borrow/components/borrowReserve.utils';
import { getMarketAssets } from '../../pages/EarnLoanRouter/loanRouter.utils';

import { getLoanAssetType, isSameLoanAsset } from './earnDesktopHome.utils';

import type { IEarnDesktopAccountMarket } from './useEarnDesktopHomeData';

type ILentAsset = IBorrowReserveItem['borrow']['assets'][number];
type IMarketAsset = Pick<ILentAsset, 'reserveAddress' | 'token'>;

/** One side of the pair the Loans window opens on */
export type IEarnBorrowableSide = {
  symbol: string;
  reserveAddress: string;
  contractAddress: string;
};

/** What a market lends the account now, and the pair to borrow it with */
export type IEarnMarketBorrowable = {
  /** The most it lends of any one token, in the display currency */
  fiatValue: number;
  collateral: IEarnBorrowableSide;
  borrow: IEarnBorrowableSide;
};

/** A market the account supplies in and owes nothing in */
export type IEarnBorrowableMarket = {
  market: IBorrowMarketItem;
  suppliedFiatValue: number;
  borrowable: IEarnMarketBorrowable;
};

// The built-in list and "USD" in the name, as the Loans quick entry tells
// a stable token
const NO_STABLE_SYMBOLS = new Set<string>();
// The limit is the account's: each token's amount is that limit at its own
// price and decimals, so amounts this close are one amount
const SAME_AMOUNT_RATIO = 0.99;

const toNumber = (value?: string | number) => {
  const parsed = new BigNumber(value ?? 0);
  return parsed.isFinite() ? parsed.toNumber() : 0;
};

const borrowableValueOf = (asset: ILentAsset) =>
  toNumber(asset.available?.fiatValue);

const toSide = ({
  reserveAddress,
  token,
}: IMarketAsset): IEarnBorrowableSide => ({
  symbol: token.symbol,
  reserveAddress,
  contractAddress: token.address,
});

// The kind a loan against the collateral usually is, as the Loans quick
// entry opens: a stable token, or ETH's kind against a stable one. A market
// that lends none of it gives any token. The one it lends most of, and of
// those it lends as much of, the cheapest
function pickLentAsset(options: ILentAsset[], collateralSymbol: string) {
  const typeOf = (symbol: string) =>
    getLoanAssetType(symbol, NO_STABLE_SYMBOLS);
  const kind = typeOf(collateralSymbol) === 'stable' ? 'eth' : 'stable';
  const ofKind = options.filter((asset) => typeOf(asset.token.symbol) === kind);
  const candidates = ofKind.length ? ofKind : options;
  const most = Math.max(...candidates.map(borrowableValueOf));
  return candidates
    .filter((asset) => borrowableValueOf(asset) >= most * SAME_AMOUNT_RATIO)
    .toSorted(
      (a, b) => toNumber(a.apyDetail?.apy) - toNumber(b.apyDetail?.apy),
    )[0];
}

/**
 * What the account can borrow in a market against what it supplies there,
 * with the pair the Loans window opens on: its largest collateral, as a
 * reserve page's Borrow picks it, and a token the market lends against it.
 * None where nothing can be borrowed, or where the account's read failed or
 * isn't verified
 */
export function readMarketBorrowable({
  market,
  reserves,
  accountDataUnavailable,
  accountIdentityUnverified,
}: IEarnDesktopAccountMarket): IEarnMarketBorrowable | undefined {
  if (accountDataUnavailable || accountIdentityUnverified) {
    return undefined;
  }
  // The window's own lists, so it can open on what is picked here
  const { collateral: listed, borrow } = getMarketAssets({ market, reserves });
  const lent = borrow.filter(
    (asset) => !asset.borrowButton?.disabled && borrowableValueOf(asset) > 0,
  );
  // Each supply as the window lists it: of ETH and WETH it keeps one,
  // whichever was supplied. One it doesn't list can't open it
  const supplies: IMarketAsset[] = listSuppliedCollateral(reserves);
  const listedSupplies = supplies.flatMap(
    (supply) =>
      getBorrowAssetByReserveAddress({
        assets: listed,
        reserveAddress: supply.reserveAddress,
      }) ??
      listed.find((asset) =>
        isSameLoanAsset(asset.token.symbol, supply.token.symbol),
      ) ??
      [],
  );
  for (const collateral of listedSupplies.length ? listedSupplies : supplies) {
    // Never a token against itself, as the window pairs them
    const options = lent.filter(
      (asset) =>
        !isSameLoanAsset(asset.token.symbol, collateral.token.symbol) &&
        !(
          asset.reserveAddress &&
          asset.reserveAddress === collateral.reserveAddress
        ),
    );
    if (options.length) {
      return {
        fiatValue: Math.max(...options.map(borrowableValueOf)),
        collateral: toSide(collateral),
        borrow: toSide(pickLentAsset(options, collateral.token.symbol)),
      };
    }
  }
  return undefined;
}

/**
 * The markets the account supplies in without a loan where it can borrow,
 * the one that lends most first. Those with a loan are Your loans'
 */
export function listBorrowableMarkets({
  entries,
  loans,
}: {
  entries: IEarnDesktopAccountMarket[];
  loans: IEarnDesktopAccountMarket[];
}): IEarnBorrowableMarket[] {
  return entries
    .filter((entry) => !loans.includes(entry))
    .flatMap((entry) => {
      const borrowable = readMarketBorrowable(entry);
      return borrowable
        ? [
            {
              market: entry.market,
              suppliedFiatValue: (
                entry.reserves?.supplied?.assets ?? []
              ).reduce(
                (sum, asset) => sum + toNumber(asset.suppliedAmount?.fiatValue),
                0,
              ),
              borrowable,
            },
          ]
        : [];
    })
    .toSorted((a, b) => b.borrowable.fiatValue - a.borrowable.fiatValue);
}
