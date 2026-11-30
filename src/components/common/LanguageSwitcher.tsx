import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '@/store/useAppStore';
import type { AppLanguage } from '@/types';
import { cn } from '@/lib/utils';

const LANGUAGES: { code: AppLanguage; label: string; native: string }[] = [
  { code: 'en', label: 'EN', native: 'English' },
  { code: 'hi', label: 'हिं', native: 'हिन्दी' },
  { code: 'kn', label: 'ಕ', native: 'ಕನ್ನಡ' },
];

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { i18n, t } = useTranslation();
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);

  const handleSelect = (code: AppLanguage) => {
    setLanguage(code);
    i18n.changeLanguage(code);
  };

  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-full border border-white/25 bg-white/10 p-0.5 text-xs backdrop-blur-md"
      role="group"
      aria-label={t('app.language')}
    >
      {!compact && <Globe className="ml-2 h-3.5 w-3.5 text-white/75" aria-hidden="true" />}
      {LANGUAGES.map((lang) => (
        <button
          key={lang.code}
          type="button"
          onClick={() => handleSelect(lang.code)}
          title={lang.native}
          aria-pressed={language === lang.code}
          className={cn(
            'min-h-[28px] rounded-full px-2.5 py-1 font-medium transition-colors',
            language === lang.code
              ? 'bg-white text-slate-950 shadow-xs'
              : 'text-white/80 hover:bg-white/15 hover:text-white',
          )}
        >
          {compact ? lang.label : lang.native}
        </button>
      ))}
    </div>
  );
}
