import { USE_MOCK } from './env';

export type AuthorityRegionKey =
  | 'ALL'
  | 'ka-kodagu'
  | 'mh-kolhapur'
  | 'kl-wayanad'
  | 'uk-rudraprayag'
  | 'Kodagu'
  | 'Kolhapur'
  | 'Wayanad'
  | 'Rudraprayag'
  | 'Assam'
  | 'Odisha';

export interface AuthorityRegionMeta {
  key: AuthorityRegionKey;
  backendId: string;
  label: string;
  shortLabel: string;
  stateLabel: string;
  districtName?: string;
  districtsLabel: string;
  headerText: string;
  center: [number, number];
  zoom: number;
  isSampleOnly?: boolean;
}

export const BACKEND_DISTRICT_MAP: Record<string, string> = {
  kodagu: 'ka-kodagu',
  coorg: 'ka-kodagu',
  'ka-kodagu': 'ka-kodagu',
  'dist-kar-233': 'ka-kodagu',
  '577': 'ka-kodagu',
  '576': 'ka-kodagu',
  '233': 'ka-kodagu',
  kolhapur: 'mh-kolhapur',
  'mh-kolhapur': 'mh-kolhapur',
  'dist-mah-321': 'mh-kolhapur',
  '530': 'mh-kolhapur',
  '321': 'mh-kolhapur',
  wayanad: 'kl-wayanad',
  wynad: 'kl-wayanad',
  'kl-wayanad': 'kl-wayanad',
  'dist-ker-256': 'kl-wayanad',
  '589': 'kl-wayanad',
  '590': 'kl-wayanad',
  '256': 'kl-wayanad',
  rudraprayag: 'uk-rudraprayag',
  'uk-rudraprayag': 'uk-rudraprayag',
  'dist-utt-572': 'uk-rudraprayag',
  '572': 'uk-rudraprayag',
  '58': 'uk-rudraprayag',
};

export function normalizeDistrictName(name?: string | null): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/[–—_/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getBackendDistrictId(nameOrKey?: string | null, fallbackId?: string | null): string {
  if (!nameOrKey && !fallbackId) return '';
  const val = (nameOrKey || fallbackId || '').trim();
  const norm = normalizeDistrictName(val);
  if (norm === 'all') return 'ALL';

  for (const [pattern, id] of Object.entries(BACKEND_DISTRICT_MAP)) {
    if (norm === pattern || norm.includes(pattern)) return id;
  }

  if (fallbackId && fallbackId !== nameOrKey) {
    const normFallback = normalizeDistrictName(fallbackId);
    for (const [pattern, id] of Object.entries(BACKEND_DISTRICT_MAP)) {
      if (normFallback === pattern || normFallback.includes(pattern)) return id;
    }
  }

  if (val.startsWith('DIST-') && nameOrKey && !nameOrKey.startsWith('DIST-')) {
    return nameOrKey.trim();
  }
  return val;
}

const REGION_KODAGU: AuthorityRegionMeta = {
  key: 'ka-kodagu',
  backendId: 'ka-kodagu',
  label: 'Kodagu (KA) — Landslides & Flash Floods',
  shortLabel: 'Kodagu (KA)',
  stateLabel: 'Karnataka',
  districtName: 'Kodagu',
  districtsLabel: 'Kodagu',
  headerText: 'Kodagu KSDMA · Karnataka',
  center: [12.324, 75.803],
  zoom: 9,
};

const REGION_KOLHAPUR: AuthorityRegionMeta = {
  key: 'mh-kolhapur',
  backendId: 'mh-kolhapur',
  label: 'Kolhapur (MH) — Panchganga/Krishna Floods',
  shortLabel: 'Kolhapur (MH)',
  stateLabel: 'Maharashtra',
  districtName: 'Kolhapur',
  districtsLabel: 'Kolhapur',
  headerText: 'Kolhapur DDMA · Maharashtra',
  center: [16.47, 74.16],
  zoom: 9,
};

const REGION_WAYANAD: AuthorityRegionMeta = {
  key: 'kl-wayanad',
  backendId: 'kl-wayanad',
  label: 'Wayanad (KL) — Landslides & Heavy Rain',
  shortLabel: 'Wayanad (KL)',
  stateLabel: 'Kerala',
  districtName: 'Wayanad',
  districtsLabel: 'Wayanad',
  headerText: 'Wayanad DDMA · Kerala',
  center: [11.711, 76.098],
  zoom: 10,
};

const REGION_RUDRAPRAYAG: AuthorityRegionMeta = {
  key: 'uk-rudraprayag',
  backendId: 'uk-rudraprayag',
  label: 'Rudraprayag (UK) — Cloudbursts & Landslides',
  shortLabel: 'Rudraprayag (UK)',
  stateLabel: 'Uttarakhand',
  districtName: 'Rudraprayag',
  districtsLabel: 'Rudraprayag',
  headerText: 'Rudraprayag USDMA · Uttarakhand',
  center: [30.53, 79.059],
  zoom: 10,
};

export const PRIMARY_FOCUS_REGION_KEYS: AuthorityRegionKey[] = [
  'ALL',
  'ka-kodagu',
  'mh-kolhapur',
  'kl-wayanad',
  'uk-rudraprayag',
];

export const AUTHORITY_REGION_KEYS: AuthorityRegionKey[] = USE_MOCK
  ? ['ALL', 'ka-kodagu', 'mh-kolhapur', 'kl-wayanad', 'uk-rudraprayag', 'Assam', 'Odisha']
  : PRIMARY_FOCUS_REGION_KEYS;

export const AUTHORITY_REGIONS: Record<AuthorityRegionKey, AuthorityRegionMeta> = {
  ALL: {
    key: 'ALL',
    backendId: 'ALL',
    label: 'All India (4 Focus Districts)',
    shortLabel: 'All India',
    stateLabel: '4 Primary Focus Districts',
    districtsLabel: 'Kodagu (KA), Kolhapur (MH), Wayanad (KL), Rudraprayag (UK)',
    headerText: 'National Command · NDMA',
    center: [20.5, 77.5],
    zoom: 5,
  },
  'ka-kodagu': REGION_KODAGU,
  'mh-kolhapur': REGION_KOLHAPUR,
  'kl-wayanad': REGION_WAYANAD,
  'uk-rudraprayag': REGION_RUDRAPRAYAG,
  Kodagu: { ...REGION_KODAGU, key: 'Kodagu' },
  Kolhapur: { ...REGION_KOLHAPUR, key: 'Kolhapur' },
  Wayanad: { ...REGION_WAYANAD, key: 'Wayanad' },
  Rudraprayag: { ...REGION_RUDRAPRAYAG, key: 'Rudraprayag' },
  Assam: {
    key: 'Assam',
    backendId: 'Assam',
    label: 'Assam (Brahmaputra) — Sample data',
    shortLabel: 'Assam (Sample)',
    stateLabel: 'Assam',
    districtsLabel: 'Dhemaji, Majuli, Golaghat, Barpeta, Jorhat, Dibrugarh',
    headerText: 'Dhemaji & Majuli DDMA · Assam (Sample data)',
    center: [26.95, 93.1],
    zoom: 7,
    isSampleOnly: true,
  },
  Odisha: {
    key: 'Odisha',
    backendId: 'Odisha',
    label: 'Odisha (Puri / Ganjam) — Sample data',
    shortLabel: 'Odisha (Sample)',
    stateLabel: 'Odisha',
    districtsLabel: 'Puri, Khordha, Ganjam, Jagatsinghpur',
    headerText: 'Puri & Ganjam OSDMA · Odisha (Sample data)',
    center: [19.86, 85.82],
    zoom: 9,
    isSampleOnly: true,
  },
};

export function isAuthorityRegionKey(value: unknown): value is AuthorityRegionKey {
  if (typeof value !== 'string') return false;
  return value in AUTHORITY_REGIONS;
}

export function matchesAuthorityRegion(
  item: { district?: string | null; state?: string | null; zoneId?: string | null; id?: string | null },
  region?: AuthorityRegionKey | string | null,
): boolean {
  if (!region || region === 'ALL' || region.toLowerCase() === 'all') return true;
  const canonicalId = getBackendDistrictId(region);
  const meta = isAuthorityRegionKey(region)
    ? AUTHORITY_REGIONS[region]
    : isAuthorityRegionKey(canonicalId)
      ? AUTHORITY_REGIONS[canonicalId]
      : undefined;
  if (!meta) return false;

  if (item.zoneId && getBackendDistrictId(item.zoneId) === canonicalId) return true;
  if (item.id && getBackendDistrictId(item.id) === canonicalId) return true;

  if (meta.districtName) {
    if (item.district) {
      return (
        item.district.toLowerCase() === meta.districtName.toLowerCase() ||
        getBackendDistrictId(item.district) === canonicalId
      );
    }
    return false;
  }
  if (meta.stateLabel && item.state) {
    return item.state.toLowerCase() === meta.stateLabel.toLowerCase();
  }
  return false;
}

export function formatAuthorityHeaderLocation(
  selectedRegion?: AuthorityRegionKey | string | null,
  officerName?: string,
): string {
  const fallback = AUTHORITY_REGIONS.ALL?.headerText ?? 'National Command · NDMA';
  if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
    return fallback;
  }
  const canonicalId = getBackendDistrictId(selectedRegion);
  const meta = isAuthorityRegionKey(selectedRegion)
    ? AUTHORITY_REGIONS[selectedRegion]
    : isAuthorityRegionKey(canonicalId)
      ? AUTHORITY_REGIONS[canonicalId]
      : undefined;
  if (!meta) {
    return fallback;
  }
  const baseOfficer = (officerName ?? '').split('·')[0].trim();
  if (!baseOfficer || baseOfficer === 'District Disaster Officer') {
    return `${meta.headerText} · District Disaster Officer`;
  }
  return `${baseOfficer} · ${meta.headerText}`;
}
