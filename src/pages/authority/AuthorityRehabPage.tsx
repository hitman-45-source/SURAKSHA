import { AlertCircle, CheckCircle2, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useRehabilitation } from '@/hooks/useOperations';
import type { RehabStage } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { cn } from '@/lib/utils';
import { CountUpValue } from '@/components/common/CountUpValue';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const STAGES: { key: RehabStage; label: string }[] = [
  { key: 'evacuated', label: '1. Evacuated' },
  { key: 'in_camp', label: '2. In Relief Camp' },
  { key: 'temporary_housing', label: '3. Temporary Housing' },
  { key: 'permanent_rehabilitation', label: '4. Permanent Rehab' },
];

export function AuthorityRehabPage() {
  const { t } = useTranslation();
  const { data: records, isLoading, isError, error, refetch, updateStage } = useRehabilitation();

  if (isLoading) return <Loader rows={4} />;
  if (isError) return <ErrorState message={error.message} onRetry={() => refetch()} />;

  const list = records ?? [];

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-xl">
        <h1 className="text-xl font-light tracking-tight text-white">
          {t('authority.rehabTitle')}
        </h1>
        <p className="text-sm text-white/75">
          End-to-end community transition tracking from emergency evacuation to permanent housing.
        </p>
      </div>

      {/* Stage Summary Counters */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STAGES.map((st) => {
          const matching = list.filter((r) => r.stage === st.key);
          const pax = matching.reduce((s, r) => s + (r.peopleCount ?? 0), 0);
          return (
            <Card key={st.key}>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-white/70">{st.label}</p>
                <p className="mt-1 text-3xl font-light tracking-tight text-white">
                  <CountUpValue value={matching.length} /> groups
                </p>
                <p className="text-xs text-white/70" title={formatIndianNumber(pax)}>
                  <CountUpValue value={pax} compact /> people
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Community Rehabilitation Cards */}
      {list.length === 0 ? (
        <EmptyState
          title="No communities in relief/rehab tracking"
          description="Rehabilitation records will appear here after camp intake is logged."
        />
      ) : (
        <div className="space-y-3">
          {list.map((rec) => {
            const currentIdx = STAGES.findIndex((s) => s.key === rec.stage);
            return (
              <Card key={rec.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{rec.communityName}</CardTitle>
                      <p className="text-xs text-white/70">
                        {rec.district}, {rec.state} · Camp: {rec.shelterName}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="outline">
                        <Users className="h-3 w-3" />{' '}
                        {rec.peopleCount != null ? `${formatIndianNumber(rec.peopleCount)} people` : 'Headcount unavailable'}
                      </Badge>
                      <Badge variant="secondary">
                        {rec.daysInCamp != null ? `${rec.daysInCamp} days in camp` : 'Camp days unavailable'}
                      </Badge>
                      {rec.missingPersonsCount == null ? (
                        <Badge variant="outline">Missing count unavailable</Badge>
                      ) : rec.missingPersonsCount > 0 ? (
                        <Badge variant="destructive">
                          <AlertCircle className="h-3 w-3" /> {rec.missingPersonsCount} missing
                        </Badge>
                      ) : (
                        <Badge className="border-emerald-400/50 bg-emerald-500/25 text-emerald-100">
                          <CheckCircle2 className="h-3 w-3" /> All accounted
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {/* 4-Stage Pipeline Stepper */}
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {STAGES.map((st, idx) => {
                      const completed = idx <= currentIdx;
                      const active = idx === currentIdx;
                      return (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => updateStage.mutate({ id: rec.id, stage: st.key })}
                          className={cn(
                            'rounded-2xl border px-3 py-2 text-left text-xs font-medium transition-colors',
                            active
                              ? 'border-white bg-white text-slate-950 shadow-sm'
                              : completed
                                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                                : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/15',
                          )}
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Essential Relief Needs */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-white/70">Active Needs:</span>
                    {rec.needs.map((n) => (
                      <Badge key={n} variant="outline" className="capitalize">
                        {n}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
