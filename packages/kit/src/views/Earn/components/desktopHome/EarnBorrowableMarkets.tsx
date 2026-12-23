import { memo, useMemo } from 'react';

import { useIntl } from 'react-intl';
import { useReducedMotion } from 'react-native-reanimated';

import {
  Button,
  SizableText,
  Stack,
  XStack,
  YStack,
  useMedia,
} from '@onekeyhq/components';
import { ETranslations } from '@onekeyhq/shared/src/locale';

import { getBorrowMarketLabel } from '../../../Borrow/borrowMarketDisplayName';
import { buildBorrowMarketKey } from '../../../Borrow/borrowMarketKey';
import { ProtocolImage } from '../../../Staking/components/ProtocolDisplayShared';

import { listBorrowableMarkets } from './earnBorrowable.utils';
import {
  EarnBorrowableFigure,
  useEarnOpenBorrowable,
} from './EarnBorrowableParts';
import { ANIMATE_ONLY_BG_COLOR } from './earnDesktopColorEase';
import {
  buildKeyboardPressProps,
  usePressableSurface,
} from './earnDesktopPressable';
import { EasedSection } from './EarnEasedSection';

import type { IEarnBorrowableMarket } from './earnBorrowable.utils';
import type { IEarnDesktopAccountMarket } from './useEarnDesktopHomeData';

// A wide row's figures end at one edge down the rows, giving way before the
// market's name does
const FIGURE_COLUMN = { flexBasis: 260, flexShrink: 1, minWidth: 0 } as const;
const stopPropagation = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();

function BorrowableRow({
  item,
  isWide,
  onWarm,
}: {
  item: IEarnBorrowableMarket;
  isWide: boolean;
  onWarm: () => void;
}) {
  const intl = useIntl();
  const reduceMotion = useReducedMotion();
  const openBorrowable = useEarnOpenBorrowable();
  const { surface, handlers } = usePressableSurface(true);
  const { market, borrowable, suppliedFiatValue } = item;
  const marketKey = buildBorrowMarketKey(market);
  const open = () => openBorrowable(market, borrowable);
  const name = (
    <XStack flex={1} minWidth={0} ai="center" gap="$3">
      <ProtocolImage
        logoURI={market.logoURI}
        networkLogoURI={market.network.logoURI}
      />
      <SizableText size="$bodyLgMedium" numberOfLines={1} flex={1} minWidth={0}>
        {getBorrowMarketLabel(market)}
      </SizableText>
    </XStack>
  );
  const button = (
    <Button
      testID={`earn-desktop-borrowable-borrow-${marketKey}`}
      size="small"
      variant="secondary"
      flexShrink={0}
      // As a pair's row below: the row is the Tab stop with the same action,
      // and the button's own press stays out of the row's color
      tabIndex={-1}
      transition={reduceMotion ? undefined : 'quick'}
      animateOnly={ANIMATE_ONLY_BG_COLOR}
      onPressIn={stopPropagation}
      onPress={open}
    >
      {intl.formatMessage({ id: ETranslations.global_borrow })}
    </Button>
  );
  const supplied = (
    <EarnBorrowableFigure
      labelId={ETranslations.wallet_defi_asset_type_supplied}
      value={suppliedFiatValue}
      spread={!isWide}
    />
  );
  const lends = (
    <EarnBorrowableFigure
      labelId={ETranslations.defi_available_to_borrow}
      value={borrowable.fiatValue}
      spread={!isWide}
    />
  );
  return (
    <YStack
      testID={`earn-desktop-borrowable-${marketKey}`}
      role="button"
      gap="$3"
      minHeight={64}
      jc="center"
      px="$4"
      py={isWide ? '$2' : '$4'}
      borderRadius="$3"
      borderCurve="continuous"
      bg={surface}
      transition={reduceMotion ? undefined : 'quick'}
      animateOnly={ANIMATE_ONLY_BG_COLOR}
      cursor="pointer"
      userSelect="none"
      onPress={open}
      {...handlers}
      onHoverIn={() => {
        handlers?.onHoverIn();
        onWarm();
      }}
      {...buildKeyboardPressProps(open, 2)}
    >
      {isWide ? (
        <XStack ai="center" gap="$4">
          {name}
          <XStack {...FIGURE_COLUMN} jc="flex-end">
            {supplied}
          </XStack>
          <XStack {...FIGURE_COLUMN} jc="flex-end">
            {lends}
          </XStack>
          {button}
        </XStack>
      ) : (
        <>
          <XStack ai="center" gap="$3">
            {name}
            {button}
          </XStack>
          <Stack gap="$2">
            {supplied}
            {lends}
          </Stack>
        </>
      )}
    </YStack>
  );
}

/**
 * The markets the account supplies in without a loan, over the Loans list:
 * what is supplied, what it can borrow, and Borrow, which opens the Loans
 * window there with nothing more to supply. Your loans above keeps the
 * markets it already borrows in, so none shows twice. Nothing shows without
 * one
 */
function BasicEarnBorrowableMarkets({
  entries,
  loans,
  onWarm,
}: {
  /** The account's markets, and those of them it borrows in */
  entries: IEarnDesktopAccountMarket[];
  loans: IEarnDesktopAccountMarket[];
  /** Loads the Loans window as a row is pointed at, so it opens at once */
  onWarm: () => void;
}) {
  const intl = useIntl();
  // Side by side from 1024 px: narrower, the figures in the longer languages
  // leave the market's name no room
  const isWide = useMedia().gtLg;
  const markets = useMemo(
    () => listBorrowableMarkets({ entries, loans }),
    [entries, loans],
  );
  return (
    // Rows come and go with the room under them, easing the list below
    <EasedSection easeKey={String(markets.length)}>
      {markets.length ? (
        <YStack testID="earn-desktop-borrowable" gap="$3" pb="$8">
          <SizableText size="$headingMd">
            {intl.formatMessage({ id: ETranslations.defi_available_to_borrow })}
          </SizableText>
          <YStack gap="$2">
            {markets.map((item) => (
              <BorrowableRow
                key={buildBorrowMarketKey(item.market)}
                item={item}
                isWide={isWide}
                onWarm={onWarm}
              />
            ))}
          </YStack>
        </YStack>
      ) : null}
    </EasedSection>
  );
}

export const EarnBorrowableMarkets = memo(BasicEarnBorrowableMarkets);
