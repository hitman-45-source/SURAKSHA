import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  Home,
  MapPin,
  Plus,
  Radio,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AUTHORITY_REGIONS,
  AUTHORITY_REGION_KEYS,
  isAuthorityRegionKey,
  matchesAuthorityRegion,
  type AuthorityRegionKey,
} from '@/config/regions';
import { useRehabilitation } from '@/hooks/useOperations';
import { useShelters } from '@/hooks/useShelters';
import { useZones } from '@/hooks/useZones';
import { useAppStore } from '@/store/useAppStore';
import type { RehabStage, ReliefNeed } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { cn } from '@/lib/utils';
import { CountUpValue } from '@/components/common/CountUpValue';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const STAGES: { key: RehabStage; label: string; nextAction?: string }[] = [
  { key: 'evacuated', label: '1. Evacuated', nextAction: 'Log Camp Intake' },
  { key: 'in_camp', label: '2. In Relief Camp', nextAction: 'Move to Temp Housing' },
  { key: 'temporary_housing', label: '3. Temporary Housing', nextAction: 'Complete Rehab' },
  { key: 'permanent_rehabilitation', label: '4. Permanent Rehab' },
];

export function AuthorityRehabPage() {
  const { t } = useTranslation();
  const selectedRegion = useAppStore((s) => s.selectedRegion);
  const setSelectedRegion = useAppStore((s) => s.setSelectedRegion);

  const [demoMode, setDemoMode] = useState(false);
  const [showLogForm, setShowLogForm] = useState(false);
  const [formCommunity, setFormCommunity] = useState('');
  const [formDistrict, setFormDistrict] = useState('Kodagu');
  const [formPeople, setFormPeople] = useState('120');
  const [formShelterName, setFormShelterName] = useState('');
  const [formStage, setFormStage] = useState<RehabStage>('evacuated');
  const [formError, setFormError] = useState<string | null>(null);

  const zonesQuery = useZones();
  const sheltersQuery = useShelters();

  const {
    data: records,
    isLoading,
    isError,
    error,
    refetch,
    updateStage,
    createGroup,
  } = useRehabilitation({
    district: selectedRegion,
    includeDemo: demoMode,
  });

  const filteredList = useMemo(() => {
    const raw = records ?? [];
    return raw.filter((r) => matchesAuthorityRegion(r, selectedRegion));
  }, [records, selectedRegion]);

  const activeRegionMeta =
    AUTHORITY_REGIONS[selectedRegion] ?? AUTHORITY_REGIONS.ALL;

  const districtShelters = useMemo(() => {
    const all = sheltersQuery.data ?? [];
    return all.filter((s) => s.district.toLowerCase() === formDistrict.toLowerCase());
  }, [sheltersQuery.data, formDistrict]);

  const handleOpenLogForm = () => {
    if (activeRegionMeta.districtName) {
      setFormDistrict(activeRegionMeta.districtName);
    }
    setFormError(null);
    setShowLogForm((v) => !v);
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCommunity.trim()) {
      setFormError('Please enter a community or hamlet group name.');
      return;
    }
    setFormError(null);
    const zoneMatch = (zonesQuery.data ?? []).find(
      (z) => z.district.toLowerCase() === formDistrict.toLowerCase(),
    );
    const stateMap: Record<string, string> = {
      Kodagu: 'Karnataka',
      Kolhapur: 'Maharashtra',
      Wayanad: 'Kerala',
      Rudraprayag: 'Uttarakhand',
    };
    const shelterMatch = districtShelters[0];
    const parsedPeople = Number.parseInt(formPeople, 10);
    const needs: ReliefNeed[] = ['food', 'water', 'medicine'];

    try {
      await createGroup.mutateAsync({
        communityName: formCommunity.trim(),
        zoneId: zoneMatch?.id ?? formDistrict.toLowerCase(),
        district: formDistrict,
        state: zoneMatch?.state ?? stateMap[formDistrict] ?? 'India',
        peopleCount: Number.isFinite(parsedPeople) && parsedPeople > 0 ? parsedPeople : null,
        shelterId: shelterMatch?.id,
        shelterName: formShelterName.trim() || shelterMatch?.name || `${formDistrict} Relief Camp`,
        stage: formStage,
        needs,
        isDemo: demoMode,
        notes: demoMode
          ? 'Manually added during Demo Simulation'
          : 'Logged manually by District Control Room operator',
      });
      setFormCommunity('');
      setFormShelterName('');
      setShowLogForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to log evacuation group.');
    }
  };

  if (isLoading) return <Loader rows={4} />;
  if (isError) return <ErrorState message={error.message} onRetry={() => refetch()} />;

  const list = filteredList;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-xl lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-light tracking-tight text-white">
              {t('authority.rehabTitle')}
            </h1>
            <Badge variant="outline" className="font-semibold">
              <MapPin className="h-3 w-3" />
              {activeRegionMeta.districtsLabel}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-white/75">
            Cited disaster case studies &amp; live community transition tracking from emergency
            evacuation to permanent housing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter rehabilitation records by region"
            value={selectedRegion}
            onChange={(e) => {
              const val = e.target.value;
              if (isAuthorityRegionKey(val)) {
                setSelectedRegion(val as AuthorityRegionKey);
              }
            }}
            className="h-9 rounded-xl border border-white/25 bg-white/10 px-3 text-xs text-white backdrop-blur-md"
          >
            {AUTHORITY_REGION_KEYS.map((key) => (
              <option key={key} value={key}>
                {AUTHORITY_REGIONS[key].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            role="switch"
            aria-checked={demoMode}
            onClick={() => setDemoMode((prev) => !prev)}
            className={cn(
              'inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors',
              demoMode
                ? 'border-amber-400/70 bg-amber-500/25 text-amber-100 shadow-sm'
                : 'border-white/25 bg-white/10 text-white/80 hover:bg-white/15',
            )}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>Demo scenario</span>
            <span
              className={cn(
                'rounded-md px-1.5 py-0.5 text-[10px] uppercase',
                demoMode ? 'bg-amber-400/30 text-amber-50' : 'bg-white/10 text-white/60',
              )}
            >
              {demoMode ? 'Simulated ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenLogForm}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/35"
          >
            {showLogForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showLogForm ? 'Cancel' : 'Log Live Group'}
          </button>
        </div>
      </div>

      {demoMode && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/50 bg-amber-500/20 px-4 py-2.5 text-xs text-amber-100 backdrop-blur-md"
        >
          <div className="flex items-center gap-2 font-medium">
            <FlaskConical className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              <strong>SIMULATED SCENARIO (DEMO)</strong> — Synthetic training groups are visible
              for presentation walkthroughs and are tagged &ldquo;Simulated&rdquo;. Turn off the
              toggle to show only verified historical &amp; live operational records.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDemoMode(false)}
            className="rounded-lg border border-amber-300/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-500/35"
          >
            Exit Demo Mode
          </button>
        </div>
      )}

      {showLogForm && (
        <Card className="border-emerald-400/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Log New Evacuated / Camp Group</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateGroup} className="grid grid-cols-1 gap-3 md:grid-cols-5">
              <div className="md:col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-white/75">
                  Community / Hamlet Name
                </label>
                <input
                  type="text"
                  value={formCommunity}
                  onChange={(e) => setFormCommunity(e.target.value)}
                  placeholder="e.g. Chooralmala Ward 3 Residents"
                  className="h-9 w-full rounded-xl border border-white/25 bg-white/10 px-3 text-xs text-white placeholder:text-white/40"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-white/75">
                  District
                </label>
                <select
                  value={formDistrict}
                  onChange={(e) => setFormDistrict(e.target.value)}
                  className="h-9 w-full rounded-xl border border-white/25 bg-white/10 px-2.5 text-xs text-white"
                >
                  <option value="Kodagu">Kodagu (Karnataka)</option>
                  <option value="Kolhapur">Kolhapur (Maharashtra)</option>
                  <option value="Wayanad">Wayanad (Kerala)</option>
                  <option value="Rudraprayag">Rudraprayag (Uttarakhand)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-white/75">
                  People Count
                </label>
                <input
                  type="number"
                  min={1}
                  value={formPeople}
                  onChange={(e) => setFormPeople(e.target.value)}
                  className="h-9 w-full rounded-xl border border-white/25 bg-white/10 px-3 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-white/75">
                  Initial Stage
                </label>
                <select
                  value={formStage}
                  onChange={(e) => setFormStage(e.target.value as RehabStage)}
                  className="h-9 w-full rounded-xl border border-white/25 bg-white/10 px-2.5 text-xs text-white"
                >
                  {STAGES.map((st) => (
                    <option key={st.key} value={st.key}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-white/75">
                  Relief Camp / Shelter Site (Optional)
                </label>
                <input
                  type="text"
                  value={formShelterName}
                  onChange={(e) => setFormShelterName(e.target.value)}
                  placeholder={
                    districtShelters[0]?.name
                      ? `Default: ${districtShelters[0].name}`
                      : 'Enter relief shelter or camp name'
                  }
                  className="h-9 w-full rounded-xl border border-white/25 bg-white/10 px-3 text-xs text-white placeholder:text-white/40"
                />
              </div>
              <div className="flex items-end justify-end md:col-span-2">
                <button
                  type="submit"
                  disabled={createGroup.isPending}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-400/60 bg-emerald-500/30 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-500/45 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {createGroup.isPending ? 'Saving...' : 'Create Tracking Group'}
                </button>
              </div>
            </form>
            {formError && <p className="mt-2 text-xs text-rose-300">{formError}</p>}
          </CardContent>
        </Card>
      )}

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
          title="No relief/rehab groups in this region"
          description="Select All India, trigger an evacuation/camp intake, or enable Demo scenario to view simulated tracking groups."
        />
      ) : (
        <div className="space-y-3">
          {list.map((rec) => {
            const currentIdx = STAGES.findIndex((s) => s.key === rec.stage);
            const nextStage = currentIdx >= 0 && currentIdx < STAGES.length - 1 ? STAGES[currentIdx + 1] : null;
            const currentStageMeta = STAGES[currentIdx];

            return (
              <Card
                key={rec.id}
                className={cn(rec.isDemo ? 'border-amber-400/40 bg-amber-500/5' : undefined)}
              >
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-base">{rec.communityName}</CardTitle>
                        {rec.isDemo ? (
                          <Badge className="border-amber-400/60 bg-amber-500/25 text-amber-100">
                            <FlaskConical className="mr-1 h-3 w-3" />
                            Simulated (Demo)
                          </Badge>
                        ) : rec.isHistorical ? (
                          <Badge className="border-sky-400/50 bg-sky-500/20 text-sky-100">
                            <BookOpen className="mr-1 h-3 w-3" />
                            Historical (source)
                          </Badge>
                        ) : (
                          <Badge className="border-emerald-400/60 bg-emerald-500/25 text-emerald-100">
                            <Radio className="mr-1 h-3 w-3" />
                            Live Incident Tracking
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs text-white/75">
                        {rec.district}, {rec.state} · Site: {rec.shelterName}
                      </p>

                      {(rec.event || rec.source) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/70">
                          {rec.event && (
                            <span>
                              Event: <strong className="text-white/90">{rec.event}</strong>
                              {rec.date ? ` (${rec.date})` : ''}
                            </span>
                          )}
                          {rec.source && (
                            <span className="inline-flex items-center gap-1">
                              Source:{' '}
                              {rec.sourceUrl ? (
                                <a
                                  href={rec.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-sky-300 underline decoration-sky-400/40 hover:text-sky-200"
                                >
                                  {rec.source}
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              ) : (
                                <span className="text-white/85">{rec.source}</span>
                              )}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="outline">
                        <Users className="h-3 w-3" />{' '}
                        {rec.peopleCount != null
                          ? `${formatIndianNumber(rec.peopleCount)} people`
                          : 'Headcount unavailable'}
                      </Badge>
                      {rec.familiesCount != null && (
                        <Badge variant="outline">
                          <Home className="h-3 w-3" />{' '}
                          {formatIndianNumber(rec.familiesCount)} families
                        </Badge>
                      )}
                      <Badge variant="secondary">
                        {rec.daysInCamp != null
                          ? `${rec.daysInCamp} days in camp`
                          : 'Camp days N/A'}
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
                  {rec.actionNotes && (
                    <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/80">
                      {rec.actionNotes}
                    </p>
                  )}

                  {/* 4-Stage Pipeline Stepper */}
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {STAGES.map((st, idx) => {
                      const completed = idx <= currentIdx;
                      const active = idx === currentIdx;
                      return (
                        <button
                          key={st.key}
                          type="button"
                          disabled={updateStage.isPending}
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

                  {/* Essential Relief Needs & Stage Advance Action */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-white/70">Active Needs:</span>
                      {rec.needs.length === 0 ? (
                        <span className="text-white/55">None pending (transitioned)</span>
                      ) : (
                        rec.needs.map((n) => (
                          <Badge key={n} variant="outline" className="capitalize">
                            {n}
                          </Badge>
                        ))
                      )}
                    </div>

                    {nextStage && currentStageMeta?.nextAction && (
                      <button
                        type="button"
                        disabled={updateStage.isPending}
                        onClick={() => updateStage.mutate({ id: rec.id, stage: nextStage.key })}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25 disabled:opacity-50"
                      >
                        <span>{currentStageMeta.nextAction}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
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
