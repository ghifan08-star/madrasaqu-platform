// ========================================================================
// Central Madrasaqu Currency & Localization Formatting Helper & Hook
// Standard currency formatting across all tables, cards, forms, and reports,
// default: Indonesian Rupiah (Rp ) with 'id-ID' locale.
// ========================================================================

import { useAuth } from '../context/AuthContext.js';

export interface CurrencyFormatOptions {
  symbol?: string;
  position?: 'BEFORE' | 'AFTER';
  decimalPlaces?: number;
  locale?: string;
}

/**
 * Format a numeric amount using the specified currency symbol and positioning.
 * Default: Indonesian Rupiah (Rp 1.000.000)
 */
export function formatCurrency(
  amount: number | string | undefined | null,
  symbolOrOptions: string | CurrencyFormatOptions = 'Rp ',
  positionArg: 'BEFORE' | 'AFTER' = 'BEFORE',
  decimalPlacesArg: number = 0,
  localeArg: string = 'id-ID'
): string {
  let symbol = 'Rp ';
  let position: 'BEFORE' | 'AFTER' = 'BEFORE';
  let decimalPlaces = 0;
  let locale = 'id-ID';

  if (typeof symbolOrOptions === 'object' && symbolOrOptions !== null) {
    symbol = symbolOrOptions.symbol ?? 'Rp ';
    position = symbolOrOptions.position ?? 'BEFORE';
    decimalPlaces = symbolOrOptions.decimalPlaces ?? 0;
    locale = symbolOrOptions.locale ?? 'id-ID';
  } else {
    symbol = symbolOrOptions || 'Rp ';
    position = positionArg || 'BEFORE';
    decimalPlaces = typeof decimalPlacesArg === 'number' ? decimalPlacesArg : 0;
    locale = localeArg || 'id-ID';
  }

  const num = Number(amount || 0);
  const safeNum = isNaN(num) ? 0 : num;

  let formattedNumber: string;
  try {
    formattedNumber = safeNum.toLocaleString(locale, {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces,
    });
  } catch {
    formattedNumber = safeNum.toFixed(decimalPlaces);
  }

  const trimmedSymbol = symbol.trim();
  const sep = trimmedSymbol.length > 0 ? '\u00A0' : '';

  return position === 'AFTER'
    ? `${formattedNumber}${sep}${trimmedSymbol}`
    : `${trimmedSymbol}${sep}${formattedNumber}`;
}

/**
 * React hook to access the active school's currency symbol and formatter.
 * Defaults to IDR / Rupiah (Rp ) if not configured.
 */
export function useCurrency() {
  const { userContext } = useAuth();

  const rawCurrency = userContext?.currency;
  const currency = (!rawCurrency || rawCurrency === 'INR') ? 'IDR' : rawCurrency;
  const rawSymbol = userContext?.currency_symbol;
  const symbol = (!rawSymbol || rawSymbol === '₹') ? 'Rp ' : (currency === 'USD' ? '$' : rawSymbol);
  const position = userContext?.currency_position || (currency === 'EUR' ? 'AFTER' : 'BEFORE');
  const decimalPlaces = typeof userContext?.decimal_places === 'number' ? userContext.decimal_places : 0;
  const rawLocale = userContext?.locale;
  const locale = (!rawLocale || rawLocale === 'en-IN') ? 'id-ID' : (currency === 'USD' ? 'en-US' : currency === 'EUR' ? 'de-DE' : rawLocale);

  const format = (
    amount: number | string | undefined | null,
    overrideDecimals?: number
  ): string => {
    return formatCurrency(amount, {
      symbol,
      position,
      decimalPlaces: typeof overrideDecimals === 'number' ? overrideDecimals : decimalPlaces,
      locale,
    });
  };

  const formatAmountOnly = (
    amount: number | string | undefined | null,
    overrideDecimals?: number
  ): string => {
    const num = Number(amount || 0);
    const safeNum = isNaN(num) ? 0 : num;
    const dec = typeof overrideDecimals === 'number' ? overrideDecimals : decimalPlaces;
    try {
      return safeNum.toLocaleString(locale, {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
    } catch {
      return safeNum.toFixed(dec);
    }
  };

  return {
    currency,
    symbol,
    position,
    decimalPlaces,
    locale,
    format,
    formatCurrency: format,
    formatAmountOnly,
  };
}
