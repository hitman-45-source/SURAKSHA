import { useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { RISK_LEVELS } from '@/config/riskLevels';
import type { RegionSearchItem } from '@/types';
import { cn } from '@/lib/utils';

export function RegionSearchBox({
  items,
  onSelect,
}: {
  items: RegionSearchItem[];
  onSelect: (item: RegionSearchItem) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const prefixMatches: RegionSearchItem[] = [];
    const partialMatches: RegionSearchItem[] = [];

    for (const item of items) {
      const nameLower = item.name.toLowerCase();
      const districtLower = item.district.toLowerCase();
      const stateLower = item.state.toLowerCase();
      if (nameLower.startsWith(q)) {
        prefixMatches.push(item);
      } else if (nameLower.includes(q) || districtLower.includes(q) || stateLower.includes(q)) {
        partialMatches.push(item);
      }
      if (prefixMatches.length + partialMatches.length >= 20) break;
    }

    return [...prefixMatches, ...partialMatches].slice(0, 10);
  }, [items, query]);

  const handleSelect = (item: RegionSearchItem) => {
    setQuery(`${item.name}, ${item.state}`);
    setOpen(false);
    setActiveIndex(0);
    onSelect(item);
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-sm">
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3 h-4 w-4 text-white/70"
          aria-hidden="true"
        />
        <input
          type="search"
          role="combobox"
          aria-expanded={open && matches.length > 0}
          aria-label="Search any district or village"
          placeholder="Search any district or village in India..."
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 160);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((prev) => Math.min(matches.length - 1, prev + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((prev) => Math.max(0, prev - 1));
            } else if (e.key === 'Enter' && matches[activeIndex]) {
              e.preventDefault();
              handleSelect(matches[activeIndex]);
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          className="h-9 w-full rounded-full border border-white/25 bg-white/15 pl-9 pr-8 text-xs text-white placeholder:text-white/60 backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setOpen(false);
            }}
            aria-label="Clear search"
            className="absolute right-2.5 rounded-full p-0.5 text-white/70 hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-11 z-[600] max-h-72 overflow-y-auto rounded-2xl border border-white/25 bg-slate-950/92 p-1.5 text-xs text-white shadow-2xl backdrop-blur-2xl"
        >
          {matches.length === 0 ? (
            <p className="px-3 py-2 text-white/65">
              No districts or villages matched &ldquo;{query}&rdquo;
            </p>
          ) : (
            matches.map((item, idx) => {
              const riskColor = RISK_LEVELS[item.riskLevel].color;
              return (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  role="option"
                  aria-selected={idx === activeIndex}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(item);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors',
                    idx === activeIndex ? 'bg-white/20 text-white' : 'hover:bg-white/10',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-white/65" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{item.name}</p>
                      <p className="truncate text-[10px] text-white/65">
                        {item.district}, {item.state}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] uppercase text-white/80">
                      {item.kind}
                    </span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: riskColor }}
                      title={`${item.riskLevel.toUpperCase()} (${item.riskScore}/100)`}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
