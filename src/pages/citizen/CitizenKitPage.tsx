import { useEffect, useState } from 'react';
import { CheckSquare, Phone, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const KIT_KEYS = ['kit.1', 'kit.2', 'kit.3', 'kit.4', 'kit.5', 'kit.6'];

const HELPLINES = [
  { number: '112', descKey: 'helplines.112', urgent: true },
  { number: '1078', descKey: 'helplines.1078', urgent: false },
  { number: '108', descKey: 'helplines.108', urgent: true },
  { number: '101', descKey: 'helplines.101', urgent: false },
  { number: '1070', descKey: 'helplines.1070', urgent: false },
];

const KIT_STORAGE_KEY = 'suraksha_citizen_kit';

export function CitizenKitPage() {
  const { t } = useTranslation();
  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(KIT_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(KIT_STORAGE_KEY, JSON.stringify(checked));
    } catch {
      // ignore storage errors
    }
  }, [checked]);

  const toggle = (key: string) => setChecked((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('citizen.kitTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {KIT_KEYS.map((key) => {
            const isDone = Boolean(checked[key]);
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggle(key)}
                className="flex min-h-[44px] w-full items-start gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-left text-xs text-white transition-colors hover:bg-white/20"
              >
                {isDone ? (
                  <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <Square className="mt-0.5 h-4 w-4 shrink-0 text-white/60" />
                )}
                <span className={isDone ? 'line-through text-white/55' : ''}>{t(key)}</span>
              </button>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('citizen.helplinesTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {HELPLINES.map((item) => (
            <a
              key={item.number}
              href={`tel:${item.number}`}
              className="flex min-h-[52px] items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/10 p-3.5 text-white transition-colors hover:bg-white/20"
            >
              <div>
                <p className="text-lg font-light tracking-tight text-white">{item.number}</p>
                <p className="text-xs text-white/75">{t(item.descKey)}</p>
              </div>
              <span
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow ${
                  item.urgent
                    ? 'border border-red-400/60 bg-red-600/85'
                    : 'border border-white/25 bg-white/15'
                }`}
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
              </span>
            </a>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
