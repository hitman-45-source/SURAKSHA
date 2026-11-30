import type { LucideIcon } from 'lucide-react';
import { Activity, Flame, Mountain, Sun, Tornado, Waves, AlertTriangle } from 'lucide-react';
import type { HazardType } from '@/types';

export interface HazardMeta {
  type: HazardType;
  labelKey: string;
  icon: LucideIcon;
  color: string; // Hex for map badges / SVG
  bgClass: string;
  textClass: string;
  ringClass: string;
  isTsunamiVariant?: boolean;
  checklistKeys: string[];
}

export const HAZARDS: Record<HazardType, HazardMeta> = {
  flood: {
    type: 'flood',
    labelKey: 'hazards.flood',
    icon: Waves,
    color: '#2563eb', // blue
    bgClass: 'bg-blue-600',
    textClass: 'text-blue-700 dark:text-blue-400',
    ringClass: 'ring-blue-500/30',
    checklistKeys: [
      'checklist.flood.1',
      'checklist.flood.2',
      'checklist.flood.3',
      'checklist.flood.4',
    ],
  },
  landslide: {
    type: 'landslide',
    labelKey: 'hazards.landslide',
    icon: Mountain,
    color: '#92400e', // brown
    bgClass: 'bg-amber-800',
    textClass: 'text-amber-800 dark:text-amber-400',
    ringClass: 'ring-amber-700/30',
    checklistKeys: [
      'checklist.landslide.1',
      'checklist.landslide.2',
      'checklist.landslide.3',
      'checklist.landslide.4',
    ],
  },
  earthquake: {
    type: 'earthquake',
    labelKey: 'hazards.earthquake',
    icon: Activity,
    color: '#7c3aed', // purple
    bgClass: 'bg-violet-600',
    textClass: 'text-violet-700 dark:text-violet-400',
    ringClass: 'ring-violet-500/30',
    checklistKeys: [
      'checklist.earthquake.1',
      'checklist.earthquake.2',
      'checklist.earthquake.3',
      'checklist.earthquake.4',
    ],
  },
  cyclone: {
    type: 'cyclone',
    labelKey: 'hazards.cyclone',
    icon: Tornado,
    color: '#0d9488', // teal
    bgClass: 'bg-teal-600',
    textClass: 'text-teal-700 dark:text-teal-400',
    ringClass: 'ring-teal-500/30',
    checklistKeys: [
      'checklist.cyclone.1',
      'checklist.cyclone.2',
      'checklist.cyclone.3',
      'checklist.cyclone.4',
    ],
  },
  forest_fire: {
    type: 'forest_fire',
    labelKey: 'hazards.forest_fire',
    icon: Flame,
    color: '#ea580c', // orange-red
    bgClass: 'bg-orange-600',
    textClass: 'text-orange-700 dark:text-orange-400',
    ringClass: 'ring-orange-500/30',
    checklistKeys: [
      'checklist.forest_fire.1',
      'checklist.forest_fire.2',
      'checklist.forest_fire.3',
      'checklist.forest_fire.4',
    ],
  },
  heatwave: {
    type: 'heatwave',
    labelKey: 'hazards.heatwave',
    icon: Sun,
    color: '#d97706', // amber
    bgClass: 'bg-amber-500',
    textClass: 'text-amber-700 dark:text-amber-400',
    ringClass: 'ring-amber-500/30',
    checklistKeys: [
      'checklist.heatwave.1',
      'checklist.heatwave.2',
      'checklist.heatwave.3',
      'checklist.heatwave.4',
    ],
  },
  tsunami: {
    type: 'tsunami',
    labelKey: 'hazards.tsunami',
    icon: Waves,
    color: '#1e3a8a', // navy
    bgClass: 'bg-blue-900',
    textClass: 'text-blue-900 dark:text-blue-300',
    ringClass: 'ring-blue-900/30',
    isTsunamiVariant: true,
    checklistKeys: [
      'checklist.tsunami.1',
      'checklist.tsunami.2',
      'checklist.tsunami.3',
      'checklist.tsunami.4',
    ],
  },
};

export const ALL_HAZARD_TYPES: HazardType[] = [
  'flood',
  'landslide',
  'earthquake',
  'cyclone',
  'forest_fire',
  'heatwave',
  'tsunami',
];

export const FALLBACK_HAZARD_ICON = AlertTriangle;
