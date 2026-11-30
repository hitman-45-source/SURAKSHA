export type AuthorityRegionKey =
  'ALL' | 'Kerala' | 'Assam' | 'Odisha' | 'Uttarakhand' | 'Karnataka';

export interface AuthorityRegionMeta {
  key: AuthorityRegionKey;
  label: string;
  shortLabel: string;
  stateLabel: string;
  districtsLabel: string;
  headerText: string;
  center: [number, number];
  zoom: number;
}

export const AUTHORITY_REGION_KEYS: AuthorityRegionKey[] = [
  'ALL',
  'Kerala',
  'Assam',
  'Odisha',
  'Uttarakhand',
  'Karnataka',
];

export const AUTHORITY_REGIONS: Record<AuthorityRegionKey, AuthorityRegionMeta> = {
  ALL: {
    key: 'ALL',
    label: 'All India',
    shortLabel: 'All India',
    stateLabel: 'All 5 Pilot States',
    districtsLabel: 'Wayanad, Dhemaji, Majuli, Puri, Chamoli, Kodagu',
    headerText: 'National Command · NDMA',
    center: [21.5, 82.0],
    zoom: 5,
  },
  Kerala: {
    key: 'Kerala',
    label: 'Kerala (Wayanad)',
    shortLabel: 'Wayanad (KL)',
    stateLabel: 'Kerala',
    districtsLabel: 'Wayanad',
    headerText: 'Wayanad DDMA · Kerala',
    center: [11.61, 76.11],
    zoom: 10,
  },
  Assam: {
    key: 'Assam',
    label: 'Assam (Brahmaputra)',
    shortLabel: 'Brahmaputra (AS)',
    stateLabel: 'Assam',
    districtsLabel: 'Dhemaji, Majuli, Golaghat, Barpeta, Jorhat, Dibrugarh',
    headerText: 'Dhemaji & Majuli DDMA · Assam',
    center: [26.95, 93.1],
    zoom: 7,
  },
  Odisha: {
    key: 'Odisha',
    label: 'Odisha (Puri / Ganjam)',
    shortLabel: 'Puri / Chilika (OD)',
    stateLabel: 'Odisha',
    districtsLabel: 'Puri, Khordha, Ganjam, Jagatsinghpur',
    headerText: 'Puri & Ganjam OSDMA · Odisha',
    center: [19.86, 85.82],
    zoom: 9,
  },
  Uttarakhand: {
    key: 'Uttarakhand',
    label: 'Uttarakhand (Chamoli)',
    shortLabel: 'Joshimath (UK)',
    stateLabel: 'Uttarakhand',
    districtsLabel: 'Chamoli, Rudraprayag, Tehri Garhwal, Uttarkashi',
    headerText: 'Chamoli USDMA · Uttarakhand',
    center: [30.45, 79.05],
    zoom: 9,
  },
  Karnataka: {
    key: 'Karnataka',
    label: 'Karnataka (Kodagu)',
    shortLabel: 'Kodagu (KA)',
    stateLabel: 'Karnataka',
    districtsLabel: 'Kodagu, Dakshina Kannada',
    headerText: 'Kodagu KSDMA · Karnataka',
    center: [12.42, 75.55],
    zoom: 9,
  },
};

export function isAuthorityRegionKey(value: string): value is AuthorityRegionKey {
  return value in AUTHORITY_REGIONS;
}

export function formatAuthorityHeaderLocation(
  selectedRegion: AuthorityRegionKey,
  officerName: string,
): string {
  if (selectedRegion === 'ALL') {
    return AUTHORITY_REGIONS.ALL.headerText;
  }
  const meta = AUTHORITY_REGIONS[selectedRegion];
  const baseOfficer = officerName.split('·')[0].trim();
  if (!baseOfficer || baseOfficer === 'District Disaster Officer') {
    return `${meta.headerText} · District Disaster Officer`;
  }
  return `${baseOfficer} · ${meta.headerText}`;
}
