import {msg} from './i18n';

/**
 * What a book is about, read off its subject codes.
 *
 * The codes are Thema's, the subject list EDItEUR publishes for the book trade (https://www.editeur.org/151/Thema),
 * and the server sends them as it was given them. A code is read by its beginning: `FF` is crime and mystery and
 * `FFC` the classic ones under it, so a shelf name that lists `FF` takes both. The names here are the shelf's own,
 * each for the codes it gathers; they are not the list's headings.
 */
export interface SubjectGroup {
  key: string;
  label: string;
  /** The beginnings of the codes gathered under the name. */
  codes: readonly string[];
}

/** What kind of book it is, and how it is written: the names a reader looks for a book under. */
export const GENRES: readonly SubjectGroup[] = [
  {key: 'adventure', label: msg('Adventure'), codes: ['FJ', 'YFC']},
  {key: 'crime', label: msg('Crime & mystery'), codes: ['FF', 'YFCF', 'YFCG']},
  {key: 'thriller', label: msg('Thrillers'), codes: ['FH', 'YFCB']},
  {key: 'horror', label: msg('Horror & ghost stories'), codes: ['FK', 'YFD']},
  {key: 'science-fiction', label: msg('Science fiction'), codes: ['FL', 'FDB', 'FDK', 'YFG', 'YFE']},
  {key: 'fantasy', label: msg('Fantasy'), codes: ['FM', 'YFH', 'YFF']},
  {key: 'tales', label: msg('Fairy tales & myths'), codes: ['FN', 'YFJ']},
  {key: 'romance', label: msg('Romance'), codes: ['FR', 'YFMR']},
  {key: 'historical', label: msg('Historical'), codes: ['FV', 'FJH', 'FFH', 'FRH', 'FMH', 'YFT', 'YFHH']},
  {key: 'humour', label: msg('Humour & satire'), codes: ['FU', 'FFK', 'FMK', 'FRB', 'YFQ', 'YFHK', 'DDL']},
  {key: 'family', label: msg('Family stories'), codes: ['FS', 'FT', 'YFN']},
  {key: 'war', label: msg('War stories'), codes: ['FJM', 'YFCW']},
  {key: 'sea', label: msg('Sea stories'), codes: ['FJN']},
  {key: 'philosophical', label: msg('Philosophical'), codes: ['FDV']},
  {key: 'biographical', label: msg('Biographical'), codes: ['FC', 'YFX']},
  {key: 'literary', label: msg('Literary fiction'), codes: ['FB']},
  {key: 'children', label: msg('For children'), codes: ['Y']},
  {key: 'poetry', label: msg('Poetry'), codes: ['DC', 'YDP', 'FYE', 'YFV']},
  {key: 'plays', label: msg('Plays'), codes: ['DD']},
  {key: 'ancient', label: msg('Ancient & medieval'), codes: ['DB']},
  {key: 'memoirs', label: msg('Memoirs & essays'), codes: ['DN']},
  {key: 'short-stories', label: msg('Short stories'), codes: ['FYB', 'YFU']},
  {key: 'novellas', label: msg('Novellas'), codes: ['FYC']},
  {key: 'letters', label: msg('Letters & diaries'), codes: ['FYD', 'YFZD']},
  {key: 'gothic', label: msg('Gothic'), codes: ['FYL']},
  {key: 'true-events', label: msg('Based on real events'), codes: ['FYP', 'YFY']},
];

/** What a story turns on. */
export const THEMES: readonly SubjectGroup[] = [
  {key: 'love', label: msg('Love'), codes: ['FXD']},
  {key: 'society', label: msg('Society'), codes: ['FXS', 'FXT']},
  {key: 'inner-life', label: msg('Inner life'), codes: ['FXM']},
  {key: 'coming-of-age', label: msg('Growing up'), codes: ['FXB']},
  {key: 'death', label: msg('Death & grief'), codes: ['FXL']},
  {key: 'identity', label: msg('Identity'), codes: ['FXN']},
  {key: 'politics', label: msg('Politics & money'), codes: ['FXP']},
  {key: 'war', label: msg('War'), codes: ['FXF']},
  {key: 'journeys', label: msg('Journeys'), codes: ['FXV']},
  {key: 'nature', label: msg('Nature & animals'), codes: ['FXE']},
  {key: 'place', label: msg('A sense of place'), codes: ['FXR']},
  {key: 'exile', label: msg('Exile & migration'), codes: ['FXQ']},
  {key: 'school', label: msg('School'), codes: ['FXH', 'YFS']},
  {key: 'illness', label: msg('Health & illness'), codes: ['FXK']},
  {key: 'science', label: msg('Science'), codes: ['FXJ']},
  {key: 'books', label: msg('Books'), codes: ['FXC']},
  {key: 'food', label: msg('Food'), codes: ['FXG']},
];

/** When a story is set, by century. */
export const PERIODS: readonly SubjectGroup[] = [
  {key: 'before-1500', label: msg('Before 1500'), codes: ['3B', '3C', '3K']},
  {key: '16th', label: msg('16th century'), codes: ['3MD']},
  {key: '17th', label: msg('17th century'), codes: ['3MG']},
  {key: '18th', label: msg('18th century'), codes: ['3ML']},
  {key: '19th', label: msg('19th century'), codes: ['3MN']},
  {key: '20th', label: msg('20th century'), codes: ['3MP']},
  {key: 'future', label: msg('The future'), codes: ['3MR', '3P']},
];

/**
 * The place codes that are countries, with the country's ISO code. A place inside a country carries that code in
 * its own (`1DDU-GB-ESL` is London); the country itself, given alone, does not, and is looked up here.
 */
const COUNTRIES: Readonly<Record<string, string>> = {
  '1DDB': 'BE', '1DDF': 'FR', '1DDN': 'NL', '1DDR': 'IE', '1DDU': 'GB', '1DFA': 'AT', '1DFG': 'DE', '1DFH': 'CH',
  '1DNC': 'IS', '1DND': 'DK', '1DNDF': 'FO', '1DNF': 'FI', '1DNN': 'NO', '1DNS': 'SE', '1DSE': 'ES', '1DSM': 'MT',
  '1DSP': 'PT', '1DST': 'IT', '1DTA': 'RU', '1DTB': 'BY', '1DTD': 'LV', '1DTE': 'EE', '1DTF': 'LT', '1DTG': 'GE',
  '1DTH': 'HU', '1DTJ': 'CZ', '1DTK': 'SK', '1DTN': 'UA', '1DTP': 'PL', '1DTT': 'TR', '1DTV': 'AM', '1DTX': 'AZ',
  '1DXA': 'AL', '1DXB': 'BG', '1DXC': 'HR', '1DXD': 'MK', '1DXG': 'GR', '1DXH': 'BA', '1DXN': 'ME', '1DXR': 'RO',
  '1DXS': 'RS', '1DXV': 'SI', '1DXY': 'CY', '1FBH': 'IL', '1FBJ': 'JO', '1FBL': 'LB', '1FBN': 'IR', '1FBP': 'PS',
  '1FBQ': 'IQ', '1FBS': 'SY', '1FBXS': 'SA', '1FBXU': 'AE', '1FCA': 'AF', '1FCK': 'KG', '1FKA': 'IN', '1FKB': 'BD',
  '1FKN': 'NP', '1FKP': 'PK', '1FKS': 'LK', '1FMC': 'KH', '1FMM': 'MY', '1FMN': 'ID', '1FMP': 'PH', '1FMT': 'TH',
  '1FMV': 'VN', '1FPC': 'CN', '1FPJ': 'JP', '1FPKS': 'KR', '1HBA': 'DZ', '1HBE': 'EG', '1HBL': 'LY', '1HBM': 'MA',
  '1HBS': 'SD', '1HBT': 'TN', '1HFDH': 'GH', '1HFDL': 'LR', '1HFDM': 'ML', '1HFDN': 'NG', '1HFDS': 'SN',
  '1HFDU': 'GN', '1HFDY': 'CI', '1HFGA': 'ET', '1HFGK': 'KE', '1HFGR': 'RW', '1HFGT': 'TZ', '1HFGU': 'UG',
  '1HFJC': 'CG', '1HFJZ': 'CD', '1HFMB': 'BW', '1HFMQ': 'MZ', '1HFMS': 'ZA', '1HFMW': 'ZW', '1HFMZ': 'ZM',
  '1HSU': 'MU', '1KBB': 'US', '1KBC': 'CA', '1KJC': 'CU', '1KJD': 'DO', '1KJH': 'HT', '1KJP': 'PR', '1KJWB': 'BS',
  '1KJWJ': 'JM', '1KJWWT': 'TT', '1KLCG': 'GT', '1KLCH': 'HN', '1KLCM': 'MX', '1KLCN': 'NI', '1KLCP': 'PA',
  '1KLCR': 'CR', '1KLCS': 'SV', '1KLSA': 'AR', '1KLSB': 'BR', '1KLSC': 'CO', '1KLSE': 'EC', '1KLSG': 'GY',
  '1KLSH': 'CL', '1KLSL': 'BO', '1KLSP': 'PY', '1KLSR': 'PE', '1KLSS': 'SR', '1KLSU': 'UY', '1KLSV': 'VE',
  '1MBF': 'AU', '1MBN': 'NZ', '1MTNG': 'GL', '1MTS': 'AQ',
};

/**
 * Europe's rivers, mountains and coasts (`1DZ…`) lie across countries, and the list gives one a country only where
 * a national group named a stretch of its own: `1DZT-DE-E` is the Rhineland, added by Germany's. There the part
 * after the dash is the country. Elsewhere it is not relied on: it says who added the code, and Martinique is
 * under France's.
 */
const NAMED_BY_ITS_COUNTRY = /^1DZ[A-Z]*-([A-Z]{2})-/;
/** Codes of groups that are not one country, and the one that is not written as the country is. */
const GROUPS: Readonly<Record<string, string | null>> = {XA: null, AA: null, UK: 'GB'};

/** A story set off the Earth is found under one name: no country has it. */
export const SPACE = 'space';

/**
 * Where a place code is: a country's ISO code, `space`, or null for a place no country holds (a sea, a continent,
 * a state that is gone).
 */
export function placeOf(code: string): string | null {
  if (!code.startsWith('1')) return null;
  if (code.startsWith('1Z')) return SPACE;
  const [base] = code.split('-');
  for (let length = base.length; length >= 4; length--) {
    const country = COUNTRIES[base.slice(0, length)];
    if (country) return country;
  }
  const named = NAMED_BY_ITS_COUNTRY.exec(code)?.[1];
  if (named) return named in GROUPS ? GROUPS[named] : named;
  return null;
}

export function inGroup(subjects: readonly string[] | undefined, group: SubjectGroup): boolean {
  return !!subjects?.some(code => group.codes.some(start => code.startsWith(start)));
}

// Hermes lacks Intl.DisplayNames. Keep region labels beside the shelf's code mapping.
const names: Record<string, string> = {
  AE: msg("United Arab Emirates"),
  AF: msg("Afghanistan"),
  AL: msg("Albania"),
  AM: msg("Armenia"),
  AQ: msg("Antarctica"),
  AR: msg("Argentina"),
  AT: msg("Austria"),
  AU: msg("Australia"),
  AZ: msg("Azerbaijan"),
  BA: msg("Bosnia & Herzegovina"),
  BD: msg("Bangladesh"),
  BE: msg("Belgium"),
  BG: msg("Bulgaria"),
  BO: msg("Bolivia"),
  BR: msg("Brazil"),
  BS: msg("Bahamas"),
  BW: msg("Botswana"),
  BY: msg("Belarus"),
  CA: msg("Canada"),
  CD: msg("Congo - Kinshasa"),
  CG: msg("Congo - Brazzaville"),
  CH: msg("Switzerland"),
  CI: msg("Côte d’Ivoire"),
  CL: msg("Chile"),
  CN: msg("China"),
  CO: msg("Colombia"),
  CR: msg("Costa Rica"),
  CU: msg("Cuba"),
  CY: msg("Cyprus"),
  CZ: msg("Czechia"),
  DE: msg("Germany"),
  DK: msg("Denmark"),
  DO: msg("Dominican Republic"),
  DZ: msg("Algeria"),
  EC: msg("Ecuador"),
  EE: msg("Estonia"),
  EG: msg("Egypt"),
  ES: msg("Spain"),
  ET: msg("Ethiopia"),
  FI: msg("Finland"),
  FO: msg("Faroe Islands"),
  FR: msg("France"),
  GB: msg("United Kingdom"),
  GE: msg("Georgia"),
  GH: msg("Ghana"),
  GL: msg("Greenland"),
  GN: msg("Guinea"),
  GR: msg("Greece"),
  GT: msg("Guatemala"),
  GY: msg("Guyana"),
  HN: msg("Honduras"),
  HR: msg("Croatia"),
  HT: msg("Haiti"),
  HU: msg("Hungary"),
  ID: msg("Indonesia"),
  IE: msg("Ireland"),
  IL: msg("Israel"),
  IN: msg("India"),
  IQ: msg("Iraq"),
  IR: msg("Iran"),
  IS: msg("Iceland"),
  IT: msg("Italy"),
  JM: msg("Jamaica"),
  JO: msg("Jordan"),
  JP: msg("Japan"),
  KE: msg("Kenya"),
  KG: msg("Kyrgyzstan"),
  KH: msg("Cambodia"),
  KR: msg("South Korea"),
  LB: msg("Lebanon"),
  LK: msg("Sri Lanka"),
  LR: msg("Liberia"),
  LT: msg("Lithuania"),
  LV: msg("Latvia"),
  LY: msg("Libya"),
  MA: msg("Morocco"),
  ME: msg("Montenegro"),
  MK: msg("North Macedonia"),
  ML: msg("Mali"),
  MT: msg("Malta"),
  MU: msg("Mauritius"),
  MX: msg("Mexico"),
  MY: msg("Malaysia"),
  MZ: msg("Mozambique"),
  NG: msg("Nigeria"),
  NI: msg("Nicaragua"),
  NL: msg("Netherlands"),
  NO: msg("Norway"),
  NP: msg("Nepal"),
  NZ: msg("New Zealand"),
  PA: msg("Panama"),
  PE: msg("Peru"),
  PH: msg("Philippines"),
  PK: msg("Pakistan"),
  PL: msg("Poland"),
  PR: msg("Puerto Rico"),
  PS: msg("Palestinian Territories"),
  PT: msg("Portugal"),
  PY: msg("Paraguay"),
  RO: msg("Romania"),
  RS: msg("Serbia"),
  RU: msg("Russia"),
  RW: msg("Rwanda"),
  SA: msg("Saudi Arabia"),
  SD: msg("Sudan"),
  SE: msg("Sweden"),
  SI: msg("Slovenia"),
  SK: msg("Slovakia"),
  SN: msg("Senegal"),
  SR: msg("Suriname"),
  SV: msg("El Salvador"),
  SY: msg("Syria"),
  TH: msg("Thailand"),
  TN: msg("Tunisia"),
  TR: msg("Türkiye"),
  TT: msg("Trinidad & Tobago"),
  TZ: msg("Tanzania"),
  UA: msg("Ukraine"),
  UG: msg("Uganda"),
  US: msg("United States"),
  UY: msg("Uruguay"),
  VE: msg("Venezuela"),
  VN: msg("Vietnam"),
  ZA: msg("South Africa"),
  ZM: msg("Zambia"),
  ZW: msg("Zimbabwe"),
};

export function placeName(key: string) {
  return key === SPACE ? msg('Outer space') : names[key] ?? key;
}
