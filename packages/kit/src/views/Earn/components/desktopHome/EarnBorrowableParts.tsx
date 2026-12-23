import { useCallback } from 'react';

import { useIntl } from 'react-intl';

import { SizableText, XStack, getFontSize } from '@onekeyhq/components';
import { useCurrency } from '@onekeyhq/kit/src/components/Currency';
import NumberSizeableTextWrapper from '@onekeyhq/kit/src/components/NumberSizeableTextWrapper';
import useAppNavigation from '@onekeyhq/kit/src/hooks/useAppNavigation';
import { useSettingsValuePersistAtom } from '@onekeyhq/kit-bg/src/states/jotai/atoms';
import type { ETranslations } from '@onekeyhq/shared/src/locale';
import type { IBorrowMarketItem } from '@onekeyhq/shared/types/staking';

import { buildReserveBorrowParams } from '../../../Borrow/pages/ReserveDetails/components/reservePosition.utils';
import { EarnNavigation } from '../../earnUtils';
import { useIsEarnWindowColumns } from '../../hooks/useEarnLayout';

import { ASTERISK_DROP } from './EarnTickingTotal';

import type { IEarnMarketBorrowable } from './earnBorrowable.utils';

/**
 * Borrows in a market the account already supplies in: the Loans window on
 * that market, what is supplied there picked as the collateral. A loan typed
 * alone goes through, with nothing more to supply
 */
export function useEarnOpenBorrowable() {
  const navigation = useAppNavigation();
  const isWindowColumns = useIsEarnWindowColumns();
  return useCallback(
    (
      market: IBorrowMarketItem,
      { collateral, borrow }: IEarnMarketBorrowable,
    ) => {
      EarnNavigation.pushToEarnLoanRouter(
        navigation,
        buildReserveBorrowParams({
          market,
          ...borrow,
          collateral,
          wide: isWindowColumns,
        }),
      );
    },
    [isWindowColumns, navigation],
  );
}

/**
 * A figure of the account's in a market with its name before it: what it
 * supplies, or what it can borrow. The eye hides the amount, its asterisks
 * dropped onto the line the figures fill, as the home's other amounts
 */
export function EarnBorrowableFigure({
  labelId,
  value,
  spread = false,
}: {
  labelId: ETranslations;
  value: number;
  /** The name at one edge and the amount at the other */
  spread?: boolean;
}) {
  const intl = useIntl();
  const { symbol: currency } = useCurrency();
  const [{ hideValue: isHidden }] = useSettingsValuePersistAtom();
  return (
    <XStack
      ai="center"
      gap="$2"
      minWidth={0}
      jc={spread ? 'space-between' : undefined}
    >
      <SizableText
        size="$bodyMd"
        color="$textSubdued"
        numberOfLines={1}
        flexShrink={1}
      >
        {intl.formatMessage({ id: labelId })}
      </SizableText>
      <NumberSizeableTextWrapper
        hideValue
        size="$bodyMdMedium"
        formatter="value"
        formatterOptions={{ currency }}
        numberOfLines={1}
        flexShrink={0}
        fontVariant={['tabular-nums']}
        y={
          isHidden
            ? Math.round(getFontSize('$bodyMdMedium') * ASTERISK_DROP)
            : undefined
        }
      >
        {String(value)}
      </NumberSizeableTextWrapper>
    </XStack>
  );
}
