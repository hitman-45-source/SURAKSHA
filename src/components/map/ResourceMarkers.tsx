import L from 'leaflet';
import { Marker, Popup } from 'react-leaflet';
import type { Resource, ResourceType } from '@/types';

const RESOURCE_BADGE: Record<ResourceType, { short: string; color: string }> = {
  boat: { short: 'BOAT', color: '#0284c7' },
  helicopter: { short: 'HELI', color: '#7c3aed' },
  bus: { short: 'BUS', color: '#0f766e' },
  truck: { short: 'TRK', color: '#475569' },
  ambulance: { short: 'AMB', color: '#dc2626' },
  ndrf_team: { short: 'NDRF', color: '#ea580c' },
};

function createResourceIcon(resource: Resource): L.DivIcon {
  const meta = RESOURCE_BADGE[resource.type];
  const opacity = resource.available ? '1' : '0.55';
  return L.divIcon({
    className: 'suraksha-resource-marker',
    html: `<div style="opacity:${opacity};background:${meta.color};color:#fff;border:1.5px solid #fff;border-radius:4px;padding:1px 5px;font-size:10px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,0.35);white-space:nowrap;">${meta.short}</div>`,
    iconSize: [42, 18],
    iconAnchor: [21, 9],
  });
}

export function ResourceMarkers({
  resources,
  visible = true,
}: {
  resources: Resource[];
  visible?: boolean;
}) {
  if (!visible) return null;

  return (
    <>
      {resources.map((res) => (
        <Marker key={res.id} position={[res.baseLat, res.baseLng]} icon={createResourceIcon(res)}>
          <Popup>
            <div className="space-y-1 text-xs">
              <p className="font-bold text-slate-900">{res.name}</p>
              <p className="text-slate-600">
                Type: {res.type.replace('_', ' ')} · Cap: {res.capacity} · Speed: {res.speedKmph}{' '}
                km/h
              </p>
              <p
                className={
                  res.available ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'
                }
              >
                {res.available
                  ? 'Available for Dispatch'
                  : `Deployed (${res.assignedZoneId ?? 'Active Task'})`}
              </p>
            </div>
          </Popup>
        </Marker>
      ))}
    </>
  );
}
