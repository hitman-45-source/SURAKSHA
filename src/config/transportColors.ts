import type { ResourceType, TransportMode } from '@/types';

/**
 * Single source of truth for evacuation transport mode colors.
 * Indian flag palette:
 * - Land (road/bus): Saffron #FF9933
 * - Water (boat): Navy Blue #000080 (Ashoka Chakra), lightened to #3B5BDB on dark backgrounds
 * - Air (helicopter): India Green #138808
 * - Outline/glow: Pure White #FFFFFF around route lines for maximum contrast on all map tiles
 */

export interface TransportModeColorConfig {
  mode: TransportMode;
  label: string;
  color: string;
  darkContrastColor: string;
  outlineColor: string;
  dashArray?: string;
  weight: number;
  flowClass: string;
  badgeBorder: string;
  badgeBg: string;
  badgeText: string;
}

export const ROUTE_OUTLINE_COLOR = '#FFFFFF';

export const TRANSPORT_COLORS: Record<TransportMode, TransportModeColorConfig> = {
  land: {
    mode: 'land',
    label: 'Land (Road/Bus)',
    color: '#FF9933', // Saffron
    darkContrastColor: '#FF9933',
    outlineColor: ROUTE_OUTLINE_COLOR,
    dashArray: undefined,
    weight: 4,
    flowClass: 'route-flow-land',
    badgeBorder: 'border-[#FF9933]/60',
    badgeBg: 'bg-[#FF9933]/20',
    badgeText: 'text-[#FF9933]',
  },
  water: {
    mode: 'water',
    label: 'Water (Boat)',
    color: '#000080', // Navy Blue (Ashoka Chakra)
    darkContrastColor: '#3B5BDB', // Lightened Navy Blue for dark background readability
    outlineColor: ROUTE_OUTLINE_COLOR,
    dashArray: '8 6',
    weight: 3.5,
    flowClass: 'route-flow-water',
    badgeBorder: 'border-[#3B5BDB]/60',
    badgeBg: 'bg-[#3B5BDB]/25',
    badgeText: 'text-[#5C7CFA]',
  },
  air: {
    mode: 'air',
    label: 'Air (Helicopter)',
    color: '#138808', // India Green
    darkContrastColor: '#138808',
    outlineColor: ROUTE_OUTLINE_COLOR,
    dashArray: '2 6',
    weight: 3.5,
    flowClass: 'route-flow-air',
    badgeBorder: 'border-[#138808]/60',
    badgeBg: 'bg-[#138808]/25',
    badgeText: 'text-[#40C057]',
  },
};

/**
 * Maps a resource type to its primary transport evacuation mode.
 */
export function resourceTypeToMode(type: ResourceType): TransportMode {
  switch (type) {
    case 'boat':
      return 'water';
    case 'helicopter':
      return 'air';
    case 'bus':
    case 'truck':
    case 'ambulance':
    case 'ndrf_team':
    default:
      return 'land';
  }
}

/**
 * Returns the mode color configuration for a resource type.
 */
export function getResourceModeColor(type: ResourceType): TransportModeColorConfig {
  return TRANSPORT_COLORS[resourceTypeToMode(type)];
}
