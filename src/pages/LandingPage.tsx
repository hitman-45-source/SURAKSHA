import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  MapPin,
  Route as RouteIcon,
  Shield,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { USE_MOCK } from '@/config/env';
import {
  AUTHORITY_REGIONS,
  AUTHORITY_REGION_KEYS,
  isAuthorityRegionKey,
  type AuthorityRegionKey,
} from '@/config/regions';
import { useAppStore } from '@/store/useAppStore';
import { LanguageSwitcher } from '@/components/common/LanguageSwitcher';
import { PageTransition } from '@/components/common/PageTransition';
import { SurakshaBrand } from '@/components/common/SurakshaBrand';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { GlassAppFrame } from '@/components/layout/GlassShell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

export function LandingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setRole = useAppStore((s) => s.setRole);
  const setSelectedRegion = useAppStore((s) => s.setSelectedRegion);
  const storedOfficer = useAppStore((s) => s.officerName);
  const storedRegion = useAppStore((s) => s.selectedRegion);

  const [loginOpen, setLoginOpen] = useState(false);
  const [officerInput, setOfficerInput] = useState(storedOfficer || 'District Disaster Officer');
  const [jurisdiction, setJurisdiction] = useState<AuthorityRegionKey>(
    isAuthorityRegionKey(storedRegion) ? storedRegion : 'ALL',
  );

  const handleCitizen = () => {
    setRole('citizen');
    navigate('/citizen');
  };

  const handleAuthoritySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedRegion(jurisdiction);
    setRole('authority', officerInput.trim() || 'District Disaster Officer');
    setLoginOpen(false);
    navigate('/authority');
  };

  return (
    <GlassAppFrame className="flex-col">
      {/* Glass Top Bar */}
      <header className="border-b border-white/15 bg-slate-950/30 px-4 py-3 text-white backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-red-400/40 bg-red-500/20 text-red-300">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-3">
              <SurakshaBrand size="lg" />
              <span className="hidden rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] text-white/80 sm:inline">
                {USE_MOCK ? t('app.mockBadge') : t('app.liveBackendBadge')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <PageTransition routeKey="landing">
        <section className="px-4 py-10 text-white sm:px-6 md:py-14">
          <div className="mx-auto max-w-6xl">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-xs font-medium text-white/90 backdrop-blur-md">
                <Activity className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                {t('landing.badge')}
              </span>
              <h1 className="mt-4 text-3xl font-light tracking-tight text-white sm:text-5xl md:text-6xl">
                {t('landing.heroTitle')}
              </h1>
              <p className="mt-4 text-base leading-relaxed text-white/80 md:text-lg">
                {t('landing.heroDesc')}
              </p>
            </div>

            {/* Two Big Glass Action Cards */}
            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
              <button
                type="button"
                onClick={handleCitizen}
                className="group flex min-h-[140px] flex-col justify-between rounded-3xl border border-white/25 bg-white/15 p-6 text-left text-white shadow-xl backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-white/50 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-300/40 bg-sky-500/25 text-sky-200">
                    <MapPin className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <ArrowRight className="h-5 w-5 text-white/60 transition-transform group-hover:translate-x-1 group-hover:text-white" />
                </div>
                <div className="mt-4">
                  <h2 className="text-xl font-semibold text-white">{t('landing.citizenBtn')}</h2>
                  <p className="mt-1 text-sm text-white/75">{t('landing.citizenDesc')}</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="group flex min-h-[140px] flex-col justify-between rounded-3xl border border-white/25 bg-slate-950/55 p-6 text-left text-white shadow-xl backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-amber-300/60 hover:bg-slate-950/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-red-400/40 bg-red-500/25 text-red-200">
                    <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <ArrowRight className="h-5 w-5 text-white/60 transition-transform group-hover:translate-x-1 group-hover:text-amber-300" />
                </div>
                <div className="mt-4">
                  <h2 className="text-xl font-semibold text-white">{t('landing.authorityBtn')}</h2>
                  <p className="mt-1 text-sm text-white/75">{t('landing.authorityDesc')}</p>
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* Core Pillars */}
        <section className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-white/75">
            {t('landing.pillarsTitle')}
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-red-400/40 bg-red-500/20 text-red-200">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <CardTitle>{t('landing.pillar1Title')}</CardTitle>
                <CardDescription>{t('landing.pillar1Desc')}</CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/20 text-amber-200">
                  <Building2 className="h-5 w-5" />
                </div>
                <CardTitle>{t('landing.pillar2Title')}</CardTitle>
                <CardDescription>{t('landing.pillar2Desc')}</CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/20 text-sky-200">
                  <RouteIcon className="h-5 w-5" />
                </div>
                <CardTitle>{t('landing.pillar3Title')}</CardTitle>
                <CardDescription>{t('landing.pillar3Desc')}</CardDescription>
              </CardHeader>
            </Card>
          </div>

          <Card className="mt-6 border-dashed border-white/25 bg-white/5">
            <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4 text-xs text-white/75">
              <span>
                Pilot Coverage: Kerala (Wayanad) · Assam (Brahmaputra) · Odisha (Puri/Ganjam) ·
                Uttarakhand (Joshimath) · Karnataka (Kodagu)
              </span>
              <span>25 Zones · 80 Habitations · 30 Shelters · 40 Response Assets</span>
            </CardContent>
          </Card>
        </section>
      </PageTransition>

      {/* Authority Mock Login Modal */}
      <Dialog open={loginOpen} onOpenChange={setLoginOpen}>
        <DialogContent>
          <DialogHeader>
            <div className="mb-1">
              <SurakshaBrand size="md" />
            </div>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-white" />
              {t('landing.loginModalTitle')}
            </DialogTitle>
            <DialogDescription>{t('landing.loginModalDesc')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAuthoritySubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="officer-name" className="text-xs font-medium text-white/85">
                {t('landing.officerNameLabel')}
              </label>
              <Input
                id="officer-name"
                value={officerInput}
                onChange={(e) => setOfficerInput(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="jurisdiction" className="text-xs font-medium text-white/85">
                {t('landing.districtLabel')}
              </label>
              <select
                id="jurisdiction"
                value={jurisdiction}
                onChange={(e) => setJurisdiction(e.target.value as AuthorityRegionKey)}
                className="flex h-10 w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-sm text-white backdrop-blur-md"
              >
                {AUTHORITY_REGION_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {AUTHORITY_REGIONS[key].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setLoginOpen(false)}>
                {t('landing.cancel')}
              </Button>
              <Button type="submit">{t('landing.enterDashboard')}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </GlassAppFrame>
  );
}
