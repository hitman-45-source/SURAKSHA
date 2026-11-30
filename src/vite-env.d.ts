/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

import type * as LeafletTypes from 'leaflet';

declare module 'leaflet' {
  export interface HeatLayerOptions {
    minOpacity?: number;
    maxZoom?: number;
    max?: number;
    radius?: number;
    blur?: number;
    gradient?: Record<number, string>;
  }

  export type HeatLatLngTuple = [number, number, number];

  export interface HeatLayer extends LeafletTypes.Layer {
    setLatLngs(latlngs: HeatLatLngTuple[]): this;
    addLatLng(latlng: HeatLatLngTuple): this;
    setOptions(options: HeatLayerOptions): this;
    redraw(): this;
  }

  export function heatLayer(latlngs: HeatLatLngTuple[], options?: HeatLayerOptions): HeatLayer;
}

declare module 'leaflet.heat' {
  import 'leaflet';
}
