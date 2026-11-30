import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getResourceModeColor } from '@/config/transportColors';
import { useResources } from '@/hooks/useOperations';
import { useZones } from '@/hooks/useZones';
import { cn } from '@/lib/utils';
import type { ResourceType } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { BaseMap } from '@/components/map/BaseMap';
import { HazardZoneLayer } from '@/components/map/HazardZoneLayer';
import { ResourceMarkers } from '@/components/map/ResourceMarkers';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/controls';

const TYPES: ('ALL' | ResourceType)[] = [
  'ALL',
  'boat',
  'helicopter',
  'bus',
  'truck',
  'ambulance',
  'ndrf_team',
];

export function AuthorityResourcesPage() {
  const { t } = useTranslation();
  const [typeFilter, setTypeFilter] = useState<'ALL' | ResourceType>('ALL');

  const resourcesQuery = useResources();
  const zonesQuery = useZones();

  const resources = useMemo(() => resourcesQuery.data ?? [], [resourcesQuery.data]);
  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);

  const filtered = useMemo(
    () => (typeFilter === 'ALL' ? resources : resources.filter((r) => r.type === typeFilter)),
    [resources, typeFilter],
  );

  if (resourcesQuery.isLoading || zonesQuery.isLoading) return <Loader rows={5} />;
  if (resourcesQuery.isError) {
    return (
      <ErrorState message={resourcesQuery.error.message} onRetry={() => resourcesQuery.refetch()} />
    );
  }
  if (zonesQuery.isError) {
    return <ErrorState message={zonesQuery.error.message} onRetry={() => zonesQuery.refetch()} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-xl">
        <h1 className="text-xl font-light tracking-tight text-white">
          {t('authority.resourcesTitle')}
        </h1>
        <div className="flex flex-wrap gap-1.5">
          {TYPES.map((tp) => {
            const active = typeFilter === tp;
            const modeColor = tp !== 'ALL' ? getResourceModeColor(tp) : null;
            return (
              <button
                key={tp}
                type="button"
                onClick={() => setTypeFilter(tp)}
                style={
                  active && modeColor
                    ? {
                        borderColor: modeColor.darkContrastColor,
                        backgroundColor: `${modeColor.darkContrastColor}28`,
                        color: '#FFFFFF',
                        boxShadow: `0 0 10px ${modeColor.darkContrastColor}40`,
                      }
                    : undefined
                }
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium uppercase transition-colors',
                  active && !modeColor
                    ? 'border-white bg-white text-slate-950 font-bold'
                    : !active
                      ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                      : 'font-bold',
                )}
              >
                {modeColor && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: modeColor.darkContrastColor }}
                  />
                )}
                {tp.replace('_', ' ')}
              </button>
            );
          })}
        </div>
      </div>

      <BaseMap
        center={[21.5, 82.0]}
        zoom={5}
        className="h-[340px]"
        isEmpty={filtered.length === 0}
        emptyMessage="No response assets match the selected filter"
        emptyActionLabel={typeFilter !== 'ALL' ? 'Show All Assets' : undefined}
        onEmptyAction={typeFilter !== 'ALL' ? () => setTypeFilter('ALL') : undefined}
      >
        <HazardZoneLayer
          zones={zones.filter((z) => z.riskLevel === 'severe')}
          showIcons={false}
          isLoading={zonesQuery.isLoading}
          isError={zonesQuery.isError}
          onRetry={() => zonesQuery.refetch()}
        />
        <ResourceMarkers
          resources={filtered}
          isLoading={resourcesQuery.isLoading}
          isError={resourcesQuery.isError}
          onRetry={() => resourcesQuery.refetch()}
          emptyMessage={filtered.length === 0 ? 'No matching assets' : undefined}
        />
      </BaseMap>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Fleet & Team Dispatch Roster ({formatIndianNumber(filtered.length)} assets)
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filtered.length === 0 ? (
            <EmptyState
              title="No matching response assets"
              description="Switch the asset type filter above to view deployed boats, buses, or NDRF teams."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-white/15 bg-white/5">
              <table className="w-full border-collapse text-left text-xs text-white">
                <thead>
                  <tr className="border-b border-white/15 bg-white/10 text-white/80">
                    <th className="p-2.5 font-semibold">Asset</th>
                    <th className="p-2.5 font-semibold">Type</th>
                    <th className="p-2.5 font-semibold">District</th>
                    <th className="p-2.5 font-semibold">Cap / Speed</th>
                    <th className="p-2.5 font-semibold">Available</th>
                    <th className="p-2.5 font-semibold">Assigned Zone</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filtered.map((res) => (
                    <tr key={res.id} className="transition-colors hover:bg-white/10">
                      <td className="p-2.5 font-semibold">{res.name}</td>
                      <td className="p-2.5">
                        <Badge
                          variant="outline"
                          className="text-[10px] uppercase font-bold"
                          style={{
                            borderColor: `${getResourceModeColor(res.type).darkContrastColor}80`,
                            backgroundColor: `${getResourceModeColor(res.type).darkContrastColor}20`,
                            color: getResourceModeColor(res.type).darkContrastColor,
                          }}
                        >
                          <span
                            className="mr-1 inline-block h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: getResourceModeColor(res.type).darkContrastColor }}
                          />
                          {res.type.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="p-2.5 text-white/85">{res.district}</td>
                      <td className="p-2.5">
                        {formatIndianNumber(res.capacity)} pax · {res.speedKmph} km/h
                      </td>
                      <td className="p-2.5">
                        <Switch
                          checked={res.available}
                          aria-label={`Toggle availability for ${res.name}`}
                          onCheckedChange={(checked) =>
                            resourcesQuery.updateResource.mutate({
                              id: res.id,
                              patch: { available: checked },
                            })
                          }
                        />
                      </td>
                      <td className="p-2.5">
                        <select
                          aria-label={`Assign ${res.name} to zone`}
                          value={res.assignedZoneId ?? ''}
                          onChange={(e) =>
                            resourcesQuery.updateResource.mutate({
                              id: res.id,
                              patch: {
                                assignedZoneId: e.target.value || null,
                                available: e.target.value ? false : true,
                              },
                            })
                          }
                          className="h-9 rounded-xl border border-white/25 bg-white/10 px-2.5 text-xs text-white backdrop-blur-md"
                        >
                          <option value="">Standby (Unassigned)</option>
                          {zones.map((z) => (
                            <option key={z.id} value={z.id}>
                              {z.name} ({z.district})
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
