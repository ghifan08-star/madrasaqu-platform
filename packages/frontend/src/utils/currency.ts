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

export interface SchoolCurrencySettings {
  currency?: string | null;
  currency_symbol?: string | null;
  currency_position?: 'BEFORE' | 'AFTER' | null;
  decimal_places?: number | null;
  locale?: string | null;
}

/** Preserve the school's stored currency; only fill missing presentation settings. */
export function resolveSchoolCurrency(settings?: SchoolCurrencySettings | null) {
  const currency = settings?.currency || 'IDR';
  const defaults: Record<string, { symbol: string; locale: string }> = {
    IDR: { symbol: 'Rp ', locale: 'id-ID' },
    INR: { symbol: '₹', locale: 'en-IN' },
    USD: { symbol: '$', locale: 'en-US' },
    EUR: { symbol: '€', locale: 'de-DE' },
  };
  const fallback = defaults[currency] || { symbol: currency, locale: 'id-ID' };
  const legacyIdrSymbol = currency === 'IDR' && settings?.currency_symbol === '₹';
  const legacyIdrLocale = currency === 'IDR' && settings?.locale === 'en-IN';
  return {
    currency,
    symbol: legacyIdrSymbol ? fallback.symbol : (settings?.currency_symbol || fallback.symbol),
    position: settings?.currency_position || (currency === 'EUR' ? 'AFTER' as const : 'BEFORE' as const),
    decimalPlaces: typeof settings?.decimal_places === 'number' ? settings.decimal_places : (currency === 'IDR' ? 0 : 2),
    locale: legacyIdrLocale ? fallback.locale : (settings?.locale || fallback.locale),
  };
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
  const { currency, symbol, position, decimalPlaces, locale } = resolveSchoolCurrency(userContext);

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
