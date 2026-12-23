/** @jest-environment jsdom */

import { fireEvent, render, screen } from '@testing-library/react';

import type { IBorrowReserveItem } from '@onekeyhq/shared/types/staking';

import { EarnBorrowableMarkets } from './EarnBorrowableMarkets';

import type { IEarnDesktopAccountMarket } from './useEarnDesktopHomeData';

let mockIsWide = false;
let mockIsWindowColumns = false;
let mockHideValue = false;
const mockNavigation = {};
const mockOpenWindow = jest.fn<void, [unknown, unknown]>();
const mockWarm = jest.fn();

jest.mock('@onekeyhq/components', () => {
  type IBox = {
    children?: React.ReactNode;
    testID?: string;
    role?: string;
    onPress?: () => void;
    onHoverIn?: () => void;
    onKeyDown?: () => void;
  };
  const Box = ({ children, testID, role, ...rest }: IBox) =>
    role === 'button' ? (
      <div
        data-testid={testID}
        role="button"
        tabIndex={0}
        onClick={rest.onPress}
        onKeyDown={rest.onKeyDown}
        onMouseEnter={rest.onHoverIn}
      >
        {children}
      </div>
    ) : (
      <div data-testid={testID}>{children}</div>
    );
  return {
    // The real one stops its press at itself
    Button: ({ children, testID, onPress }: IBox) => (
      <button
        type="button"
        data-testid={testID}
        onClick={(event) => {
          event.stopPropagation();
          onPress?.();
        }}
      >
        {children}
      </button>
    ),
    SizableText: Box,
    Stack: Box,
    XStack: Box,
    YStack: Box,
    getFontSize: () => 14,
    useMedia: () => ({ gtLg: mockIsWide }),
  };
});
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));
jest.mock('react-intl', () => ({
  useIntl: () => ({ formatMessage: ({ id }: { id: string }) => id }),
}));
jest.mock('@onekeyhq/kit/src/components/Currency', () => ({
  useCurrency: () => ({ symbol: '$' }),
}));
// Masks as the real one does: the eye is on and the amount asks to hide
jest.mock('@onekeyhq/kit/src/components/NumberSizeableTextWrapper', () => ({
  __esModule: true,
  default: ({
    hideValue,
    children,
  }: {
    hideValue?: boolean;
    children: string;
  }) => <span>{hideValue && mockHideValue ? '****' : `$${children}`}</span>,
}));
jest.mock('@onekeyhq/kit-bg/src/states/jotai/atoms', () => ({
  useSettingsValuePersistAtom: () => [{ hideValue: mockHideValue }],
}));
jest.mock('@onekeyhq/kit/src/hooks/useAppNavigation', () => ({
  __esModule: true,
  default: () => mockNavigation,
}));
jest.mock('../../../Borrow/borrowMarketDisplayName', () => ({
  getBorrowMarketLabel: (market: { name: string }) => market.name,
}));
jest.mock('../../../Staking/components/ProtocolDisplayShared', () => ({
  ProtocolImage: () => null,
}));
jest.mock('../../earnUtils', () => ({
  EarnNavigation: {
    pushToEarnLoanRouter: (navigation: unknown, params: unknown) =>
      mockOpenWindow(navigation, params),
  },
}));
jest.mock('../../hooks/useEarnLayout', () => ({
  isEarnDesktopDesignPlatform: () => true,
  useIsEarnWindowColumns: () => mockIsWindowColumns,
}));
jest.mock('./EarnTickingTotal', () => ({ ASTERISK_DROP: 0.16 }));
jest.mock('./earnDesktopPressable', () => ({
  buildKeyboardPressProps: (onPress: () => void) => ({ onKeyDown: onPress }),
  usePressableSurface: () => ({ surface: '$bg', handlers: undefined }),
}));
jest.mock('./EarnEasedSection', () => ({
  EasedSection: ({ children }: { children: React.ReactNode }) => children,
}));

const fiat = (value: string) => ({ number: value, fiatValue: value });
const asset = (symbol: string) => ({
  reserveAddress: `0x${symbol.toLowerCase()}`,
  token: { symbol, address: `0x${symbol.toLowerCase()}` },
});
// Supplies 5000 of LINK and may borrow 4000 of USDC against it
const makeEntry = (
  name: string,
  {
    borrowed = [],
    available = '4000',
    ...rest
  }: {
    borrowed?: unknown[];
    available?: string;
  } & Partial<IEarnDesktopAccountMarket> = {},
): IEarnDesktopAccountMarket => ({
  market: {
    name,
    provider: 'aave',
    networkId: 'evm--1',
    marketAddress: `0x${name}`,
    logoURI: '',
    network: { networkId: 'evm--1', name: 'Ethereum', logoURI: '' },
  },
  reserves: {
    supplied: {
      assets: [
        {
          ...asset('LINK'),
          suppliedAmount: fiat('5000'),
          usageAsCollateral: true,
        },
      ],
    },
    borrowed: { assets: borrowed },
    supply: {
      assets: [
        { ...asset('LINK'), canBeCollateral: true, liquidationLtv: '80' },
      ],
    },
    borrow: { assets: [{ ...asset('USDC'), available: fiat(available) }] },
  } as unknown as IBorrowReserveItem,
  ...rest,
});
const renderBlock = (
  entries: IEarnDesktopAccountMarket[],
  loans: IEarnDesktopAccountMarket[] = [],
) =>
  render(
    <EarnBorrowableMarkets entries={entries} loans={loans} onWarm={mockWarm} />,
  );
const marketNames = () =>
  screen
    .queryAllByTestId(/^earn-desktop-borrowable-aave/)
    .map((row) => row.firstChild?.textContent);
const borrowButtons = () =>
  screen.queryAllByTestId(/^earn-desktop-borrowable-borrow-/);

beforeEach(() => {
  mockIsWide = false;
  mockIsWindowColumns = false;
  mockHideValue = false;
  mockOpenWindow.mockClear();
  mockWarm.mockClear();
});

// The reported case: a deposit without a loan showed nowhere on this tab
it.each([false, true])(
  'lists a market that is only supplied in, with a way to borrow there (wide: %s)',
  (isWide) => {
    mockIsWide = isWide;
    mockIsWindowColumns = isWide;
    renderBlock([makeEntry('Aave')]);
    const block = screen.getByTestId('earn-desktop-borrowable');
    expect(block.textContent).toContain('Aave');
    expect(block.textContent).toContain('wallet.defi_asset_type_supplied$5000');
    expect(block.textContent).toContain('defi.available_to_borrow$4000');
    expect(borrowButtons()).toHaveLength(1);
    expect(borrowButtons()[0].textContent).toBe('global.borrow');

    fireEvent.click(borrowButtons()[0]);
    // The Loans window on this market, the supply already its collateral
    expect(mockOpenWindow.mock.calls).toEqual([
      [
        mockNavigation,
        {
          collateral: 'LINK',
          collateralContractAddress: '0xlink',
          borrow: 'USDC',
          borrowContractAddress: '0xusdc',
          networkId: 'evm--1',
          routeKey: expect.stringMatching(/\|0xlink\|0xusdc$/),
          wide: isWide,
        },
      ],
    ]);
  },
);

it('opens the same window from anywhere on the row, by press or by key, loaded as it is pointed at', () => {
  renderBlock([makeEntry('Aave')]);
  fireEvent.click(borrowButtons()[0]);
  const row = screen.getByTestId(/^earn-desktop-borrowable-aave/);
  fireEvent.mouseEnter(row);
  expect(mockWarm).toHaveBeenCalledTimes(1);
  fireEvent.click(row);
  fireEvent.keyDown(row);
  const [fromButton, ...fromRow] = mockOpenWindow.mock.calls;
  expect(fromRow).toEqual([fromButton, fromButton]);
});

it('leaves the markets with a loan to Your loans', () => {
  const owing = makeEntry('Owing', {
    borrowed: [{ ...asset('USDC'), borrowedAmount: fiat('1000') }],
  });
  const view = renderBlock([owing, makeEntry('Aave')], [owing]);
  expect(borrowButtons()).toHaveLength(1);
  expect(screen.queryByText('Owing')).toBeNull();
  view.rerender(
    <EarnBorrowableMarkets
      entries={[owing]}
      loans={[owing]}
      onWarm={mockWarm}
    />,
  );
  expect(screen.queryByTestId('earn-desktop-borrowable')).toBeNull();
});

it.each([
  ['nothing is supplied', []],
  ['nothing can be borrowed', [makeEntry('Aave', { available: '0' })]],
  [
    'the read failed',
    [makeEntry('Aave', { accountDataUnavailable: true as const })],
  ],
  [
    "the account isn't verified",
    [makeEntry('Aave', { accountIdentityUnverified: true as const })],
  ],
])('shows neither title nor row while %s', (_, entries) => {
  const { container } = renderBlock(entries);
  expect(container.textContent).toBe('');
});

it('puts the market that lends the most first', () => {
  renderBlock([
    makeEntry('Small', { available: '10' }),
    makeEntry('Large', { available: '900' }),
  ]);
  expect(marketNames()[0]).toContain('Large');
  expect(marketNames()[1]).toContain('Small');
});

it('hides both amounts with the eye', () => {
  mockHideValue = true;
  renderBlock([makeEntry('Aave')]);
  expect(screen.getAllByText('****')).toHaveLength(2);
  expect(screen.queryByText('$5000')).toBeNull();
  expect(screen.queryByText('$4000')).toBeNull();
  expect(borrowButtons()).toHaveLength(1);
});
