/** @jest-environment jsdom */

import type { ReactNode } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import type { IBorrowMarketItem } from '@onekeyhq/shared/types/staking';

import {
  LendingCardScope,
  LendingHealthLine,
  PortfolioLendingActionsProvider,
} from './EarnLendingActions';

import type { IPortfolioLendingActions } from './EarnLendingActions';
import type { IEarnLendingMarketRef } from './mobile/earnLendingPositions';

const mockCalls: unknown[][] = [];

jest.mock('react-intl', () => ({
  useIntl: () => ({ formatMessage: ({ id }: { id: string }) => id }),
}));
jest.mock('@onekeyhq/components', () => {
  const Box = ({
    children,
    testID,
  }: {
    children?: ReactNode;
    testID?: string;
  }) => <div data-testid={testID}>{children}</div>;
  return {
    Button: ({
      children,
      testID,
      onPress,
    }: {
      children: ReactNode;
      testID?: string;
      onPress?: () => void;
    }) => (
      <button type="button" data-testid={testID} onClick={onPress}>
        {children}
      </button>
    ),
    Icon: () => null,
    SizableText: Box,
    Stack: Box,
    XStack: Box,
    YStack: Box,
  };
});
jest.mock('@onekeyhq/kit/src/hooks/useAppNavigation', () => ({}));
jest.mock('@onekeyhq/kit/src/views/Borrow/borrowMarketDisplayName', () => ({}));
jest.mock('@onekeyhq/kit/src/views/Borrow/borrowUtils', () => ({}));
jest.mock(
  '@onekeyhq/kit/src/views/Borrow/components/BorrowBonusTooltip',
  () => ({}),
);
jest.mock(
  '@onekeyhq/kit/src/views/Borrow/components/borrowOverview.utils',
  () => ({}),
);
jest.mock(
  '@onekeyhq/kit/src/views/Borrow/components/BorrowTableList/CollateralBadge',
  () => ({}),
);
jest.mock(
  '@onekeyhq/kit/src/views/Borrow/components/CollateralSwitchCell',
  () => ({}),
);
jest.mock('@onekeyhq/kit/src/views/Borrow/hooks/useBorrowEModeStatus', () => ({
  useBorrowEModeStatus: () => ({
    eModeStatus: null,
    isError: false,
    refresh: async () => undefined,
  }),
}));
jest.mock('@onekeyhq/kit/src/views/Borrow/hooks/useBorrowRewards', () => ({
  useBorrowRewards: () => ({
    borrowRewards: null,
    isError: false,
    refresh: async () => undefined,
  }),
}));
jest.mock(
  '@onekeyhq/kit/src/views/Borrow/hooks/useBorrowRewardsClaimDialog',
  () => ({}),
);
jest.mock(
  '@onekeyhq/kit/src/views/Staking/components/ProtocolDetails/EarnText',
  () => ({}),
);
jest.mock(
  '@onekeyhq/kit/src/views/Staking/pages/ManagePosition/hooks/useManagePage',
  () => ({ EManagePositionType: {} }),
);
jest.mock('@onekeyhq/shared/src/platformEnv', () => ({
  __esModule: true,
  default: { isNative: false },
}));
jest.mock('../../components/desktopHome/EarnAccountMarketsError', () => ({}));
jest.mock('../../components/desktopHome/EarnBorrowableParts', () => ({
  EarnBorrowableFigure: ({
    labelId,
    value,
  }: {
    labelId: string;
    value: number;
  }) => <span>{`${labelId} ${value}`}</span>,
  useEarnOpenBorrowable:
    () =>
    (...params: unknown[]) =>
      mockCalls.push(['open', ...params]),
}));
jest.mock('../../components/desktopHome/earnDesktopPressable', () => ({}));
jest.mock('./EarnPositionHealthFactorRow', () => ({}));
jest.mock('./mobile/earnLendingPositions', () => ({}));
jest.mock('./mobile/myPortfolio.utils', () => ({}));

const borrowable = {
  fiatValue: 4000,
  collateral: { symbol: 'ETH', reserveAddress: '', contractAddress: '' },
  borrow: {
    symbol: 'USDC',
    reserveAddress: '0xusdc',
    contractAddress: '0xusdc',
  },
};
const market: IEarnLendingMarketRef = {
  market: {
    networkId: 'evm--1',
    provider: 'aave',
    marketAddress: '0xmarket',
  } as IBorrowMarketItem,
  accountId: 'acc',
  summary: { hasHistory: true, alerts: [], borrowable },
};
const actions: IPortfolioLendingActions = {
  pendingTxs: [],
  isPendingHistoryAvailable: () => true,
  refresh: async () => undefined,
  settledCount: 0,
  onOpenWindow: () => mockCalls.push(['window opened']),
};

const renderLine = ({
  stacked,
  readOnly,
  card = market,
}: {
  stacked?: boolean;
  readOnly?: boolean;
  card?: IEarnLendingMarketRef;
}) =>
  render(
    <PortfolioLendingActionsProvider value={actions}>
      <LendingCardScope market={card} readOnly={readOnly}>
        <LendingHealthLine stacked={stacked} />
      </LendingCardScope>
    </PortfolioLendingActionsProvider>,
  );

beforeEach(() => {
  mockCalls.length = 0;
});

// The reported case: a card with a deposit and no loan had no way to borrow
it.each([false, true])(
  'says what a deposit can borrow and borrows it, with no loan yet (stacked: %s)',
  (stacked) => {
    renderLine({ stacked });
    expect(
      screen.getByTestId('earn-portfolio-lending-borrowable').textContent,
    ).toBe('defi.available_to_borrow 4000global.borrow');
    fireEvent.click(screen.getByTestId('earn-portfolio-lending-borrow'));
    // The page hears first, so it reads the markets again once it is back
    expect(mockCalls).toEqual([
      ['window opened'],
      ['open', market.market, borrowable],
    ]);
  },
);

it.each([false, true])(
  'offers no loan where nothing can be borrowed, or on an earlier read (stacked: %s)',
  (stacked) => {
    const none = renderLine({
      stacked,
      card: { ...market, summary: { hasHistory: true, alerts: [] } },
    });
    expect(none.container.textContent).toBe('');
    none.unmount();
    // A market that failed keeps its last figures, read-only
    const { container } = renderLine({ stacked, readOnly: true });
    expect(container.textContent).toBe('');
  },
);
