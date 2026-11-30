import { useState } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  ClipboardCheck,
  Database,
  FileBarChart2,
  GitBranch,
  ListOrdered,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Route as RouteIcon,
  Search,
  Shield,
  Truck,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { USE_MOCK } from '@/config/env';
import { formatAuthorityHeaderLocation } from '@/config/regions';
import { useAlerts } from '@/hooks/useAlerts';
import { useLastDataUpdatedAt } from '@/hooks/useLastUpdated';
import { useAppStore } from '@/store/useAppStore';
import { formatTimeStampIndian } from '@/utils/format';
import { cn } from '@/lib/utils';
import type { Alert } from '@/types';
import { AlertToast } from '@/components/common/AlertToast';
import { DataSourcesModal } from '@/components/common/DataSourcesModal';
import { LanguageSwitcher } from '@/components/common/LanguageSwitcher';
import { OfflineBanner } from '@/components/common/OfflineBanner';
import { PageTransition } from '@/components/common/PageTransition';
import { SurakshaBrand } from '@/components/common/SurakshaBrand';
import { ThemeToggle } from '@/components/common/ThemeToggle';
import { GlassAppFrame } from '@/components/layout/GlassShell';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/controls';

const NAV_ITEMS = [
  { to: '/authority/resources', icon: Truck, labelKey: 'nav.resources' },
  { to: '/authority/alerts', icon: Bell, labelKey: 'nav.alertsConsole' },
  { to: '/authority', end: true, icon: MapIcon, labelKey: 'nav.commandMap' },
  { to: '/authority/priority', icon: ListOrdered, labelKey: 'nav.priorityList' },
  { to: '/authority/capacity', icon: Building2, labelKey: 'nav.carryingCapacity' },
  { to: '/authority/allocation', icon: GitBranch, labelKey: 'nav.allocation' },
  { to: '/authority/evacuation', icon: RouteIcon, labelKey: 'nav.evacuation' },
  { to: '/authority/simulator', icon: Activity, labelKey: 'nav.simulator' },
  { to: '/authority/rehab', icon: ClipboardCheck, labelKey: 'nav.rehab' },
  { to: '/authority/reports', icon: FileBarChart2, labelKey: 'nav.reports' },
];

export function AuthorityLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  const officerName = useAppStore((s) => s.officerName);
  const selectedRegion = useAppStore((s) => s.selectedRegion);
  const setRole = useAppStore((s) => s.setRole);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [toastAlert, setToastAlert] = useState<Alert | null>(null);

  const { data: alerts } = useAlerts((incoming) => setToastAlert(incoming));
  const lastUpdatedAt = useLastDataUpdatedAt();
  const severeCount = alerts?.filter((a) => a.severity === 'severe').length ?? 0;
  const headerLocationText = formatAuthorityHeaderLocation(selectedRegion, officerName);
  const dataSourceLabel = USE_MOCK ? t('app.mockBadge') : t('app.liveBackendBadge');
  const lastUpdatedLabel = `${t('app.lastUpdated')}: ${formatTimeStampIndian(lastUpdatedAt)}`;

  const activeNav =
    NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    ) ?? NAV_ITEMS[0];

  const handleSwitchPortal = () => {
    setRole(null);
    navigate('/');
  };

  return (
    <TooltipProvider delayDuration={120}>
      <GlassAppFrame>
        {/* Floating Icon-First Glass Pill Sidebar (Desktop) */}
        <aside
          aria-label="Authority sidebar"
          className="no-print group/sidebar sticky top-4 my-4 ml-4 hidden h-[calc(100vh-4.5rem)] w-[74px] shrink-0 flex-col overflow-hidden rounded-3xl border border-white/20 bg-white/10 text-white backdrop-blur-xl shadow-[0_14px_40px_rgba(0,0,0,0.35)] transition-all duration-300 hover:w-72 lg:flex dark:bg-slate-950/50"
        >
          <div className="flex items-center gap-3 border-b border-white/15 px-4 pt-6 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-red-400/40 bg-red-500/20 text-red-300 shadow-inner">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100">
              <SurakshaBrand size="lg" />
              <p className="mt-1 whitespace-nowrap text-[11px] leading-snug text-white/75">
                NDMA / SDMA Command
              </p>
            </div>
          </div>

          <nav
            className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-4"
            aria-label="Authority navigation"
          >
            <LayoutGroup id="authority-desktop-nav">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <Tooltip key={item.to}>
                    <TooltipTrigger asChild>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) =>
                          cn(
                            'group/nav relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                            isActive
                              ? 'text-white'
                              : 'text-white/75 hover:bg-white/15 hover:text-white',
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            {isActive && (
                              <motion.span
                                layoutId="authority-sidebar-active-pill"
                                transition={
                                  shouldReduceMotion
                                    ? { duration: 0 }
                                    : { type: 'spring', stiffness: 380, damping: 32 }
                                }
                                className="absolute inset-0 -z-10 rounded-2xl bg-white/25 ring-1 ring-white/35 shadow-sm"
                                aria-hidden="true"
                              />
                            )}
                            <span className="inline-flex shrink-0 transition-transform duration-150 group-hover/nav:scale-110 motion-reduce:group-hover/nav:scale-100">
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="truncate opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100">
                              {t(item.labelKey)}
                            </span>
                            {item.to === '/authority/alerts' && severeCount > 0 && (
                              <motion.span
                                animate={
                                  shouldReduceMotion
                                    ? undefined
                                    : { scale: [1, 1.12, 1], opacity: [1, 0.85, 1] }
                                }
                                transition={{
                                  duration: 2.2,
                                  repeat: Infinity,
                                  ease: 'easeInOut',
                                }}
                                className="ml-auto flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white shadow"
                              >
                                {severeCount}
                              </motion.span>
                            )}
                          </>
                        )}
                      </NavLink>
                    </TooltipTrigger>
                    <TooltipContent side="right" className="group-hover/sidebar:hidden">
                      <span>{t(item.labelKey)}</span>
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </LayoutGroup>
          </nav>

          <div className="border-t border-white/15 p-2.5 text-xs text-white/75">
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-3 py-2">
                  <span
                    className={cn(
                      'h-2.5 w-2.5 shrink-0 rounded-full',
                      USE_MOCK
                        ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                        : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]',
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                        USE_MOCK
                          ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
                          : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100',
                      )}
                    >
                      {dataSourceLabel}
                    </span>
                    <p className="mt-1 truncate text-[10px] text-white/70">{lastUpdatedLabel}</p>
                  </div>
                </div>
              </TooltipTrigger>
              <TooltipContent side="right" className="group-hover/sidebar:hidden">
                <span>
                  {dataSourceLabel} · {lastUpdatedLabel}
                </span>
              </TooltipContent>
            </Tooltip>
            <button
              type="button"
              onClick={() => setSourcesOpen(true)}
              title="Data Sources & Provenance"
              className="mt-1.5 flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/15 hover:text-white"
            >
              <Database className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <span className="truncate opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100">
                Data Sources
              </span>
            </button>
            <button
              type="button"
              onClick={handleSwitchPortal}
              title={t('app.switchRole')}
              className="mt-2 flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/15 hover:text-white"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="truncate opacity-0 transition-opacity duration-200 group-hover/sidebar:opacity-100">
                {t('app.switchRole')}
              </span>
            </button>
          </div>
        </aside>

        {/* Mobile Glass Sidebar Drawer */}
        {sidebarOpen && (
          <div className="no-print fixed inset-0 z-[1100] flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 m-3 flex w-72 flex-col rounded-3xl border border-white/25 bg-slate-950/85 text-white backdrop-blur-2xl shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/15 px-4 pt-6 pb-4">
                <div className="flex items-center gap-3 py-0.5">
                  <Shield className="h-5 w-5 shrink-0 text-red-400" />
                  <SurakshaBrand size="lg" />
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-full p-1.5 text-white/75 hover:bg-white/15"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
                <LayoutGroup id="authority-mobile-nav">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        onClick={() => setSidebarOpen(false)}
                        className={({ isActive }) =>
                          cn(
                            'group/nav relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition-colors',
                            isActive
                              ? 'text-white'
                              : 'text-white/75 hover:bg-white/10 hover:text-white',
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            {isActive && (
                              <motion.span
                                layoutId="authority-mobile-active-pill"
                                transition={
                                  shouldReduceMotion
                                    ? { duration: 0 }
                                    : { type: 'spring', stiffness: 380, damping: 32 }
                                }
                                className="absolute inset-0 -z-10 rounded-2xl bg-white/25 ring-1 ring-white/30"
                                aria-hidden="true"
                              />
                            )}
                            <span className="inline-flex shrink-0 transition-transform duration-150 group-hover/nav:scale-110 motion-reduce:group-hover/nav:scale-100">
                              <Icon className="h-4 w-4" />
                            </span>
                            <span className="truncate">{t(item.labelKey)}</span>
                            {item.to === '/authority/alerts' && severeCount > 0 && (
                              <motion.span
                                animate={
                                  shouldReduceMotion
                                    ? undefined
                                    : { scale: [1, 1.12, 1], opacity: [1, 0.85, 1] }
                                }
                                transition={{
                                  duration: 2.2,
                                  repeat: Infinity,
                                  ease: 'easeInOut',
                                }}
                                className="ml-auto rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
                              >
                                {severeCount}
                              </motion.span>
                            )}
                          </>
                        )}
                      </NavLink>
                    );
                  })}
                </LayoutGroup>
              </nav>
              <div className="space-y-2 border-t border-white/15 p-3">
                <div className="rounded-2xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-white/80">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'h-2 w-2 shrink-0 rounded-full',
                        USE_MOCK ? 'bg-amber-400' : 'bg-emerald-400',
                      )}
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-white">{dataSourceLabel}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-white/70">{lastUpdatedLabel}</p>
                </div>
                <button
                  type="button"
                  onClick={handleSwitchPortal}
                  className="flex w-full items-center gap-2 rounded-2xl px-3 py-2 text-xs font-medium text-white/80 hover:bg-white/15 hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                  {t('app.switchRole')}
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Scrollable Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Glass Header Bar */}
          <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/15 bg-slate-950/25 px-4 py-3 backdrop-blur-md lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white hover:bg-white/20 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold tracking-tight text-white sm:text-lg">
                  {t(activeNav.labelKey)}
                </h1>
                <p className="flex items-center gap-1.5 truncate text-xs text-white/70">
                  <MapPin className="h-3 w-3 shrink-0 text-white/70" aria-hidden="true" />
                  <span className="truncate">{headerLocationText}</span>
                </p>
              </div>
            </div>

            {/* Right Round Glass Icon Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/authority/priority')}
                aria-label="Search priority zones"
                title="Search priority zones"
                className="hidden h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20 sm:inline-flex"
              >
                <Search className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/authority/alerts')}
                aria-label="View active alerts"
                title="Active Alerts"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                <Bell className="h-4 w-4" />
                {severeCount > 0 && (
                  <motion.span
                    animate={
                      shouldReduceMotion
                        ? undefined
                        : { scale: [1, 1.14, 1], opacity: [1, 0.85, 1] }
                    }
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white"
                  >
                    {severeCount}
                  </motion.span>
                )}
              </button>
              <LanguageSwitcher compact />
              <ThemeToggle />
            </div>
          </header>

          <OfflineBanner />

          <main className="print-only-full flex-1 overflow-x-hidden p-4 lg:p-6">
            <PageTransition routeKey={location.pathname}>
              <Outlet />
            </PageTransition>
          </main>
        </div>

        <AlertToast alert={toastAlert} onDismiss={() => setToastAlert(null)} />
        <DataSourcesModal open={sourcesOpen} onOpenChange={setSourcesOpen} />
      </GlassAppFrame>
    </TooltipProvider>
  );
}
