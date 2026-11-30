import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpDown, HelpCircle, Route as RouteIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RECOMMENDED_ACTION_META } from '@/config/riskLevels';
import { useZones } from '@/hooks/useZones';
import { useAppStore } from '@/store/useAppStore';
import { formatIndianNumber } from '@/utils/format';
import { HazardIcon } from '@/components/common/HazardIcon';
import { RiskBadge } from '@/components/common/RiskBadge';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';

type SortKey = 'priorityRank' | 'compositeRiskScore' | 'population' | 'capacityGap';

export function AuthorityPriorityPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setActiveEvacZoneId = useAppStore((s) => s.setActiveEvacZoneId);
  const setSelectedZoneId = useAppStore((s) => s.setSelectedZoneId);

  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('priorityRank');
  const [sortAsc, setSortAsc] = useState(true);

  const { data: zones, isLoading, isError, error, refetch } = useZones({ search });

  const sortedZones = useMemo(() => {
    const list = [...(zones ?? [])];
    list.sort((a, b) => {
      let diff = 0;
      if (sortKey === 'priorityRank') {
        diff = a.priorityRank - b.priorityRank;
      } else if (sortKey === 'compositeRiskScore') {
        diff = a.compositeRiskScore - b.compositeRiskScore;
      } else if (sortKey === 'population') {
        diff = a.population - b.population;
      } else {
        const gapA = a.population - a.carryingCapacity;
        const gapB = b.population - b.carryingCapacity;
        diff = gapA - gapB;
      }
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [zones, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'priorityRank');
    }
  };

  if (isLoading) return <Loader rows={6} />;
  if (isError) return <ErrorState message={error.message} onRetry={() => refetch()} />;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle className="text-xl font-light tracking-tight">
                {t('authority.priorityTitle')}
              </CardTitle>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Priority scoring formula"
                      className="rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
                    >
                      <HelpCircle className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="font-mono text-[11px]">{t('authority.priorityFormula')}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <CardDescription>{t('authority.priorityFormula')}</CardDescription>
          </div>

          <Input
            placeholder="Search zone, district, or state..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="sm:w-72"
            aria-label="Filter priority table"
          />
        </CardHeader>

        <CardContent>
          {sortedZones.length === 0 ? (
            <EmptyState />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-white/15 bg-white/5">
              <table className="w-full border-collapse text-left text-xs text-white">
                <thead>
                  <tr className="border-b border-white/15 bg-white/10 text-white/80">
                    <th className="p-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('priorityRank')}
                        className="inline-flex items-center gap-1 font-semibold hover:text-white"
                      >
                        Rank <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="p-3 font-semibold">Zone & Hazards</th>
                    <th className="p-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('compositeRiskScore')}
                        className="inline-flex items-center gap-1 font-semibold hover:text-white"
                      >
                        Risk Level <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="p-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('population')}
                        className="inline-flex items-center gap-1 font-semibold hover:text-white"
                      >
                        Population <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="p-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('capacityGap')}
                        className="inline-flex items-center gap-1 font-semibold hover:text-white"
                      >
                        Cap. Gap <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="p-3 font-semibold">{t('authority.whyFactors')}</th>
                    <th className="p-3 font-semibold">Recommended Action</th>
                    <th className="p-3 text-right font-semibold">Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {sortedZones.map((zone) => {
                    const actionMeta = RECOMMENDED_ACTION_META[zone.recommendedAction];
                    const topFactors = [...(zone.priorityFactors ?? [])]
                      .sort((a, b) => b.contribution - a.contribution)
                      .slice(0, 3);
                    const capGap = zone.population - zone.carryingCapacity;

                    return (
                      <tr key={zone.id} className="transition-colors hover:bg-white/10">
                        <td className="p-3 font-bold">
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white">
                            {zone.priorityRank}
                          </span>
                          <p className="mt-1 text-[10px] text-white/65">{zone.priorityScore} pts</p>
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedZoneId(zone.id);
                              navigate('/authority');
                            }}
                            className="text-left font-semibold text-white hover:underline"
                          >
                            {zone.name}
                          </button>
                          <p className="text-[11px] text-white/70">
                            {zone.district}, {zone.state}
                          </p>
                          <div className="mt-1.5 flex items-center gap-1">
                            {zone.hazards.map((hz) => (
                              <HazardIcon key={hz.type} type={hz.type} size="sm" />
                            ))}
                          </div>
                        </td>
                        <td className="p-3">
                          <RiskBadge level={zone.riskLevel} score={zone.compositeRiskScore} />
                        </td>
                        <td className="p-3 font-medium">
                          {formatIndianNumber(zone.population)}
                          <p className="text-[11px] text-white/65">
                            Safe cap: {formatIndianNumber(zone.carryingCapacity)}
                          </p>
                        </td>
                        <td className="p-3">
                          {capGap > 0 ? (
                            <span className="font-semibold text-red-300">
                              +{formatIndianNumber(capGap)} over
                            </span>
                          ) : (
                            <span className="text-emerald-300">
                              {formatIndianNumber(Math.abs(capGap))} buffer
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {topFactors.map((f) => (
                              <span
                                key={f.key}
                                className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/90"
                              >
                                {f.label}: +{f.contribution}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="p-3">
                          <Badge className={actionMeta.badgeClass}>{t(actionMeta.labelKey)}</Badge>
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setActiveEvacZoneId(zone.id);
                              navigate('/authority/evacuation');
                            }}
                          >
                            <RouteIcon className="h-3.5 w-3.5" />
                            Plan
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
