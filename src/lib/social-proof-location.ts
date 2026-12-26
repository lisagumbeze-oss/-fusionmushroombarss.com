/**
 * Market-aware, anonymized location resolver with k-anonymity broadening.
 * Never returns street addresses, postal/ZIP codes, or unverified raw strings.
 */

const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri',
  MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio',
  OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  DC: 'Washington, D.C.',
};

const CA_PROVINCES: Record<string, string> = {
  AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick',
  NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', NT: 'Northwest Territories',
  NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec',
  SK: 'Saskatchewan', YT: 'Yukon',
};

const AU_STATES: Record<string, string> = {
  NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia',
  SA: 'South Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory',
  NT: 'Northern Territory',
};

const UK_CITIES_AND_REGIONS = new Set([
  'London', 'Manchester', 'Birmingham', 'Leeds', 'Glasgow', 'Liverpool',
  'Bristol', 'Edinburgh', 'Sheffield', 'Newcastle', 'Cardiff', 'Belfast',
  'Nottingham', 'Brighton', 'Oxford', 'Cambridge',
  'England', 'Scotland', 'Wales', 'Northern Ireland',
]);

const NG_STATES_AND_CITIES = new Set([
  'Lagos', 'Abuja', 'Rivers', 'Port Harcourt', 'Kano', 'Oyo', 'Ibadan',
  'Ogun', 'Enugu', 'Delta', 'Kaduna', 'Anambra', 'Edo', 'Benin City',
]);

const EU_EEA_COUNTRIES = new Set([
  'Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Cyprus', 'Czechia', 'Czech Republic',
  'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary',
  'Iceland', 'Ireland', 'Italy', 'Latvia', 'Liechtenstein', 'Lithuania',
  'Luxembourg', 'Malta', 'Netherlands', 'Norway', 'Poland', 'Portugal',
  'Romania', 'Slovakia', 'Slovenia', 'Spain', 'Sweden', 'Switzerland',
]);

const COUNTRY_ALIASES: Record<string, { code: string; name: string }> = {
  'united states': { code: 'US', name: 'the United States' },
  'usa': { code: 'US', name: 'the United States' },
  'us': { code: 'US', name: 'the United States' },
  'united kingdom': { code: 'GB', name: 'the United Kingdom' },
  'uk': { code: 'GB', name: 'the United Kingdom' },
  'gb': { code: 'GB', name: 'the United Kingdom' },
  'canada': { code: 'CA', name: 'Canada' },
  'ca': { code: 'CA', name: 'Canada' },
  'australia': { code: 'AU', name: 'Australia' },
  'au': { code: 'AU', name: 'Australia' },
  'nigeria': { code: 'NG', name: 'Nigeria' },
  'ng': { code: 'NG', name: 'Nigeria' },
};

export interface ParsedLocation {
  countryCode: string;
  countryName: string;
  regionName: string | null;
  cityName: string | null;
}

function matchFromMap(raw: string, map: Record<string, string>): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase();
  if (map[upper]) return map[upper];
  const lower = trimmed.toLowerCase();
  for (const val of Object.values(map)) {
    if (val.toLowerCase() === lower) return val;
  }
  return null;
}

function matchFromSet(raw: string, set: Set<string>): string | null {
  const lower = raw.trim().toLowerCase();
  if (!lower) return null;
  for (const item of set) {
    if (item.toLowerCase() === lower) return item;
  }
  return null;
}

/**
 * Parses our CheckoutForm shippingAddress format:
 *   `${street}, ${city}, ${state} ${zip}, ${country}`
 * Strictly extracts only coarse validated country / region / city.
 */
export function parseShippingLocation(shippingAddress: string): ParsedLocation | null {
  if (!shippingAddress || typeof shippingAddress !== 'string') return null;

  const parts = shippingAddress
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length < 2) return null;

  const rawCountry = parts[parts.length - 1];
  const lowerCountry = rawCountry.toLowerCase();

  let countryCode = 'OTHER';
  let countryName: string | null = null;

  if (COUNTRY_ALIASES[lowerCountry]) {
    countryCode = COUNTRY_ALIASES[lowerCountry].code;
    countryName = COUNTRY_ALIASES[lowerCountry].name;
  } else {
    const euMatch = matchFromSet(rawCountry, EU_EEA_COUNTRIES);
    if (euMatch) {
      countryCode = 'EU';
      countryName = euMatch === 'Czech Republic' ? 'Czechia' : euMatch;
    }
  }

  if (!countryName) {
    return null;
  }

  // State/Region part is typically second-to-last (e.g., "CA 90056" or "ON M5V 2T6")
  const stateZipPart = parts.length >= 3 ? parts[parts.length - 2] : '';
  const stateToken = stateZipPart.replace(/\b[A-Z0-9-]{3,10}\b$/i, '').trim() || stateZipPart.split(/\s+/)[0] || '';
  const rawCity = parts.length >= 4 ? parts[parts.length - 3] : '';

  let regionName: string | null = null;
  let cityName: string | null = null;

  if (countryCode === 'US') {
    regionName = matchFromMap(stateToken, US_STATES) || matchFromMap(stateZipPart.split(/\s+/)[0] || '', US_STATES);
  } else if (countryCode === 'CA') {
    regionName = matchFromMap(stateToken, CA_PROVINCES) || matchFromMap(stateZipPart.split(/\s+/)[0] || '', CA_PROVINCES);
  } else if (countryCode === 'AU') {
    regionName = matchFromMap(stateToken, AU_STATES) || matchFromMap(stateZipPart.split(/\s+/)[0] || '', AU_STATES);
  } else if (countryCode === 'GB') {
    cityName = matchFromSet(rawCity, UK_CITIES_AND_REGIONS);
    regionName = matchFromSet(stateToken, UK_CITIES_AND_REGIONS);
  } else if (countryCode === 'NG') {
    cityName = matchFromSet(rawCity, NG_STATES_AND_CITIES);
    regionName = matchFromSet(stateToken, NG_STATES_AND_CITIES);
  }

  return {
    countryCode,
    countryName,
    regionName,
    cityName,
  };
}

/**
 * Applies market-aware granularity + k-anonymity broadening (city -> region -> country).
 */
export function resolveAnonymizedLocation(
  parsed: ParsedLocation | null,
  areaCounts: Map<string, number>,
  kThreshold: number
): string | null {
  if (!parsed) return null;

  const candidates: string[] = [];

  if (parsed.countryCode === 'US') {
    if (parsed.regionName) candidates.push(parsed.regionName);
    candidates.push(parsed.countryName);
  } else if (parsed.countryCode === 'GB') {
    if (parsed.cityName) candidates.push(parsed.cityName);
    if (parsed.regionName) candidates.push(parsed.regionName);
    candidates.push(parsed.countryName);
  } else if (parsed.countryCode === 'CA' || parsed.countryCode === 'AU') {
    if (parsed.regionName) candidates.push(parsed.regionName);
    candidates.push(parsed.countryName);
  } else if (parsed.countryCode === 'NG') {
    if (parsed.cityName) candidates.push(parsed.cityName);
    if (parsed.regionName) candidates.push(parsed.regionName);
    candidates.push(parsed.countryName);
  } else {
    // EU/EEA and other countries: country-level only
    candidates.push(parsed.countryName);
  }

  for (const label of candidates) {
    if ((areaCounts.get(label) || 0) >= kThreshold) {
      return label;
    }
  }

  // Country-level fallback if even country is below kThreshold
  return parsed.countryName;
}

export function incrementLocationCounts(
  parsed: ParsedLocation | null,
  areaCounts: Map<string, number>
): void {
  if (!parsed) return;
  const keys = new Set<string>([parsed.countryName]);
  if (parsed.regionName) keys.add(parsed.regionName);
  if (parsed.cityName) keys.add(parsed.cityName);
  for (const k of keys) {
    areaCounts.set(k, (areaCounts.get(k) || 0) + 1);
  }
}
