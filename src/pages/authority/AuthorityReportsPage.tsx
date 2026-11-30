import { Download, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { runGreedyShelterAllocation } from '@/algorithms/allocation';
import { useHabitations } from '@/hooks/useOperations';
import { useShelters } from '@/hooks/useShelters';
import { useZones } from '@/hooks/useZones';
import { downloadCsv, formatCompactIndian, formatIndianNumber } from '@/utils/format';
import { RiskBadge } from '@/components/common/RiskBadge';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function AuthorityReportsPage() {
  const { t } = useTranslation();
  const zonesQuery = useZones();
  const sheltersQuery = useShelters();
  const habsQuery = useHabitations();

  if (zonesQuery.isLoading || sheltersQuery.isLoading || habsQuery.isLoading) {
    return <Loader rows={5} />;
  }
  if (zonesQuery.isError) {
    return <ErrorState message={zonesQuery.error.message} onRetry={() => zonesQuery.refetch()} />;
  }
  if (sheltersQuery.isError) {
    return (
      <ErrorState message={sheltersQuery.error.message} onRetry={() => sheltersQuery.refetch()} />
    );
  }
  if (habsQuery.isError) {
    return <ErrorState message={habsQuery.error.message} onRetry={() => habsQuery.refetch()} />;
  }

  const zones = zonesQuery.data ?? [];
  const shelters = sheltersQuery.data ?? [];
  const habitations = habsQuery.data ?? [];

  const handleExportPriorityCsv = () => {
    const headers = [
      'PriorityRank',
      'ZoneID',
      'ZoneName',
      'District',
      'State',
      'RiskLevel',
      'CompositeScore',
      'PriorityScore',
      'Population',
      'CarryingCapacity',
      'CapacityStatus',
      'RecommendedAction',
    ];
    const rows = zones.map((z) => [
      z.priorityRank,
      z.id,
      z.name,
      z.district,
      z.state,
      z.riskLevel,
      z.compositeRiskScore,
      z.priorityScore ?? '',
      z.population,
      z.carryingCapacity,
      z.capacityStatus,
      z.recommendedAction,
    ]);
    downloadCsv('suraksha-priority-zones.csv', headers, rows);
  };

  const handleExportAllocationCsv = () => {
    const targetZones = zones.filter((z) => z.riskLevel === 'severe' || z.riskLevel === 'high');
    const targetIds = new Set(targetZones.map((z) => z.id));
    const targetHabs = habitations.filter((h) => targetIds.has(h.zoneId));
    const allocations = runGreedyShelterAllocation(targetZones, targetHabs, shelters);

    const headers = [
      'GroupID',
      'Habitation',
      'ZoneID',
      'People',
      'VulnerableFirst',
      'AssignedShelter',
      'DistanceKm',
      'TransportMode',
      'EtaMinutes',
    ];
    const rows = allocations.map((a) => [
      a.groupId,
      a.habitationName ?? a.habitationId,
      a.zoneId ?? '',
      a.people,
      a.vulnerableFirst ? 'Yes' : 'No',
      a.shelterName ?? a.shelterId,
      a.distanceKm,
      a.mode,
      a.etaMinutes,
    ]);
    downloadCsv('suraksha-shelter-allocation.csv', headers, rows);
  };

  return (
    <div className="space-y-4">
      <Card className="no-print">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-xl font-light tracking-tight">
              {t('authority.reportsTitle')}
            </CardTitle>
            <CardDescription>
              Download structured CSV datasets or generate a print-ready PDF situation report.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleExportPriorityCsv}>
              <Download className="h-4 w-4" />
              {t('authority.exportPriorityCsv')}
            </Button>
            <Button variant="outline" onClick={handleExportAllocationCsv}>
              <Download className="h-4 w-4" />
              {t('authority.exportAllocationCsv')}
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              {t('authority.printReport')}
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* Print-Friendly Situation Report Preview */}
      <Card>
        <CardHeader className="border-b border-white/15">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-white/70">
                SURAKSHA Decision-Support Situation Report (SITREP)
              </p>
              <CardTitle className="mt-1 text-lg">
                District Hazard Red-Zone & Carrying Capacity Summary
              </CardTitle>
            </div>
            <p className="text-xs text-white/70">
              Generated: {new Date().toLocaleDateString('en-IN')}
            </p>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto pt-4">
          {zones.length === 0 ? (
            <EmptyState
              title="No hazard zone records to report"
              description="Refresh or check API connectivity to generate SITREP tables."
            />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3 text-xs text-white/80">
                <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1">
                  Total Monitored Pop:{' '}
                  <strong>
                    {formatCompactIndian(zones.reduce((sum, z) => sum + z.population, 0))}
                  </strong>
                </span>
                <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1">
                  Total Safe Capacity:{' '}
                  <strong>
                    {formatCompactIndian(zones.reduce((sum, z) => sum + z.carryingCapacity, 0))}
                  </strong>
                </span>
              </div>
              <div className="overflow-x-auto rounded-2xl border border-white/15 bg-white/5">
                <table className="w-full border-collapse text-left text-xs text-white">
                  <thead>
                    <tr className="border-b border-white/15 bg-white/10 text-white/80">
                      <th className="p-2.5 font-semibold">Rank</th>
                      <th className="p-2.5 font-semibold">Zone</th>
                      <th className="p-2.5 font-semibold">District / State</th>
                      <th className="p-2.5 font-semibold">Risk</th>
                      <th className="p-2.5 font-semibold">Population</th>
                      <th className="p-2.5 font-semibold">Safe Capacity</th>
                      <th className="p-2.5 font-semibold">Recommended Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {zones.map((z) => (
                      <tr key={z.id} className="hover:bg-white/10">
                        <td className="p-2.5 font-bold">#{z.priorityRank}</td>
                        <td className="p-2.5 font-medium">{z.name}</td>
                        <td className="p-2.5 text-white/85">
                          {z.district}, {z.state}
                        </td>
                        <td className="p-2.5">
                          <RiskBadge level={z.riskLevel} score={z.compositeRiskScore} />
                        </td>
                        <td className="p-2.5">{formatIndianNumber(z.population)}</td>
                        <td className="p-2.5">{formatIndianNumber(z.carryingCapacity)}</td>
                        <td className="p-2.5 font-semibold uppercase">
                          {z.recommendedAction.replace(/_/g, ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
