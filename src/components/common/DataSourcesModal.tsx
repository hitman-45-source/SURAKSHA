import { useQuery } from '@tanstack/react-query';
import { Database, ExternalLink, RefreshCw } from 'lucide-react';
import { getDataSources } from '@/services/dataSourceService';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function DataSourcesModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['data-sources'],
    queryFn: getDataSources,
    enabled: open,
    staleTime: 60_000,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Database className="h-5 w-5 text-sky-300" />
            Data Sources & Provenance
          </DialogTitle>
          <DialogDescription>
            Transparent distinction between live feeds, historical catalogs, and derived estimates.
          </DialogDescription>
        </DialogHeader>

        {isLoading && <p className="py-4 text-xs text-white/75">Loading dataset metadata...</p>}

        {isError && (
          <div className="space-y-2 rounded-xl border border-red-400/40 bg-red-500/15 p-3 text-xs text-red-100">
            <p>Unable to load data sources: {error.message}</p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        )}

        {data && (
          <div className="space-y-2.5">
            {data.map((src) => (
              <div
                key={src.id}
                className="rounded-2xl border border-white/15 bg-white/10 p-3 text-xs text-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{src.name}</span>
                  <div className="flex items-center gap-1.5">
                    {src.isLive && (
                      <Badge className="bg-emerald-500/25 text-emerald-100 border-emerald-400/50 text-[10px]">
                        Live API
                      </Badge>
                    )}
                    {src.category === 'historical' && (
                      <Badge className="bg-sky-500/25 text-sky-100 border-sky-400/50 text-[10px]">
                        Historical Catalog
                      </Badge>
                    )}
                    {src.isEstimated && (
                      <Badge className="bg-amber-500/25 text-amber-100 border-amber-400/50 text-[10px]">
                        Estimated / Derived
                      </Badge>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-white/75">
                  {src.sourceOrg} · Licence: {src.licence} · Records: {src.recordCount}
                </p>
                {src.coverageNotes && (
                  <p className="mt-1 text-[11px] text-white/80">{src.coverageNotes}</p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/60">
                  <span>
                    Updated:{' '}
                    {src.lastUpdated ? new Date(src.lastUpdated).toLocaleString('en-IN') : 'Static'}
                  </span>
                  <a
                    href={src.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sky-300 hover:underline"
                  >
                    Source <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
