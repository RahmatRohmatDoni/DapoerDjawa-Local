/**
 * Biteship courier company and type mappings.
 * Maps user-facing courier names to Biteship API identifiers.
 */

/** Alias map for normalizing courier company names to Biteship codes. */
export const COURIER_COMPANY_ALIASES: Record<string, string> = {
  'jne': 'jne',
  'jnt': 'jnt',
  'j&t': 'jnt',
  'j & t': 'jnt',
  'j&t express': 'jnt',
  'j&t cargo': 'jnt',
  'sicepat': 'sicepat',
  'si cepat': 'sicepat',
  'sicepat ekspres': 'sicepat',
  'anteraja': 'anteraja',
  'anter aja': 'anteraja',
  'ninja': 'ninja',
  'ninja xpress': 'ninja',
  'ninja express': 'ninja',
  'ninja van': 'ninja',
  'ide': 'ide',
  'id express': 'ide',
  'pos': 'pos',
  'pos indonesia': 'pos',
  'tiki': 'tiki',
  'wahana': 'wahana',
};

const SORTED_ALIAS_KEYS = Object.keys(COURIER_COMPANY_ALIASES).sort((a, b) => b.length - a.length);

/** Courier type codes recognized as direct matches (no further mapping needed). */
export const DIRECT_COURIER_CODES = [
  'reg', 'yes', 'oke', 'ctc', 'sps', 'jtr', 'jtr_150', 'jtr_150_250', 'jtr_250',
  'ez', 'super', 'cargo',
  'best', 'gokil', 'siunt', 'halu',
  'standard', 'express', 'economy',
  'same_day', 'next_day', 'instant', 'instant_car', 'normal',
  'ons', 'sds', 'eko', 'ndp', 'rgp', 'pas', 'ecp', 'hwp',
];

/**
 * Resolve a raw shipping courier string to a Biteship courier company code.
 * Handles hyphenated ("JNE - REG", "JNE-REG"), spaced ("J&T Express", "Si Cepat", "Ninja Xpress"),
 * and hyphenless ("JNE REG", "AnterAja Same Day") formats.
 */
export function getCourierCompany(shippingCourier: string | null): string {
  if (!shippingCourier) return '';
  const normalized = shippingCourier.trim().toLowerCase();
  if (!normalized) return '';

  const beforeHyphen = normalized.split('-')[0].trim();
  if (COURIER_COMPANY_ALIASES[beforeHyphen]) {
    return COURIER_COMPANY_ALIASES[beforeHyphen];
  }

  for (const key of SORTED_ALIAS_KEYS) {
    if (beforeHyphen === key || beforeHyphen.startsWith(`${key} `)) {
      return COURIER_COMPANY_ALIASES[key];
    }
  }

  return beforeHyphen.split(/\s+/)[0].replace(/[^a-z0-9_]/g, '');
}

function extractServicePart(normalized: string): string {
  if (normalized.includes('-')) {
    return normalized.split('-').slice(1).join('-').trim();
  }
  for (const key of SORTED_ALIAS_KEYS) {
    if (normalized === key) {
      return key.includes('cargo') ? 'cargo' : '';
    }
    if (normalized.startsWith(`${key} `)) {
      return normalized.slice(key.length).trim();
    }
  }
  return '';
}

/**
 * Resolve a raw shipping courier string to a Biteship courier type code.
 * Uses direct code matching first, then falls back to courier-specific keyword detection.
 */
export function getCourierType(shippingCourier: string | null): string {
  if (!shippingCourier) return '';
  const normalized = shippingCourier.trim().toLowerCase();
  if (!normalized) return '';

  const company = getCourierCompany(normalized);
  const servicePart = extractServicePart(normalized);
  const serviceNorm = servicePart.replace(/[\s-]+/g, '_');

  if (DIRECT_COURIER_CODES.includes(servicePart)) return servicePart;
  if (DIRECT_COURIER_CODES.includes(serviceNorm)) return serviceNorm;

  const has = (words: string[]) => words.some((w) => servicePart.includes(w));

  if (company === 'jne') {
    if (has(['reguler', 'regular', 'reg'])) return 'reg';
    if (has(['yes', 'yakin esok sampai'])) return 'yes';
    if (has(['oke', 'ongkos kirim ekonomis'])) return 'oke';
    if (has(['ctc', 'city courier'])) return 'ctc';
    if (has(['sps', 'super speed'])) return 'sps';
    if (has(['jtr 150 250', 'jtr>150-<250', 'jtr_150_250'])) return 'jtr_150_250';
    if (has(['jtr 250', 'jtr>250', 'jtr_250'])) return 'jtr_250';
    if (has(['jtr 150', 'jtr<150', 'jtr_150'])) return 'jtr_150';
    if (has(['jtr', 'trucking'])) return 'jtr';
    if (has(['same day', 'same_day', 'sameday'])) return 'same_day';
    if (has(['standard', 'standar'])) return 'standard';
  }

  if (company === 'jnt') {
    if (has(['super'])) return 'super';
    if (has(['cargo'])) return 'cargo';
    if (has(['same day', 'same_day', 'sameday'])) return 'same_day';
    if (has(['ez', 'reguler', 'regular', 'reg', 'standard', 'standar'])) return 'ez';
  }

  if (company === 'sicepat') {
    if (has(['best', 'besok sampai tujuan'])) return 'best';
    if (has(['gokil', 'cargo'])) return 'gokil';
    if (has(['siunt', 'siuntung'])) return 'siunt';
    if (has(['halu', 'harga mulai lima ribu'])) return 'halu';
    if (has(['sds', 'same day', 'sameday'])) return 'sds';
    if (has(['reguler', 'regular', 'reg'])) return 'reg';
    if (has(['standard', 'standar'])) return 'standard';
  }

  if (company === 'anteraja') {
    if (has(['same day', 'same_day', 'sameday'])) return 'same_day';
    if (has(['next day', 'next_day', 'nextday'])) return 'next_day';
    if (has(['economy', 'ekonomi'])) return 'economy';
    if (has(['cargo'])) return 'cargo';
    if (has(['reguler', 'regular', 'reg'])) return 'reg';
    if (has(['standard', 'standar'])) return 'standard';
  }

  if (company === 'ninja') {
    if (has(['next day', 'next_day', 'nextday'])) return 'next_day';
    if (has(['same day', 'same_day', 'sameday'])) return 'same_day';
    if (has(['express', 'ekspres'])) return 'express';
    if (has(['standard', 'standar'])) return 'standard';
    if (has(['reguler', 'regular', 'reg'])) return 'reg';
  }

  if (company === 'ide') {
    if (has(['same day', 'same_day', 'sameday'])) return 'same_day';
    if (has(['standard', 'standar'])) return 'standard';
    if (has(['reguler', 'regular', 'reg'])) return 'reg';
  }

  if (company === 'tiki') {
    if (has(['reguler', 'regular', 'reg'])) return 'reg';
    if (has(['ons', 'over night service'])) return 'ons';
    if (has(['sds', 'same day', 'sameday'])) return 'sds';
    if (has(['eko', 'economy', 'ekonomi'])) return 'eko';
  }

  if (company === 'wahana') return 'normal';

  if (company === 'pos') {
    if (has(['kilat'])) return 'kilat_khusus';
    if (has(['q9'])) return 'q9_same_day';
    if (has(['same day', 'same_day', 'sameday'])) return 'same_day';
    if (has(['next day', 'next_day', 'nextday'])) return 'next_day';
    if (has(['jumbo'])) return 'jumbo_ekonomi';
  }

  return '';
}
