import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HabitKind, HabitTemplate } from '@/api/types';
import { CATALOG_NS, registerCatalog } from '@/i18n/catalog';
import { Chip, Icon, Segmented, Skeleton, type SegmentedOption } from '@/ui';
import { useHabitTemplates } from '../api';
import { KINDS, KIND_ICONS } from '../kinds';

export interface TemplateText {
  name: string;
  detail: string;
  unit: string;
}

/** Resolves the texts of a template (`habitTemplates.<key>.name`...) from the shared catalog dictionary. */
function useTemplateText(): (template: HabitTemplate) => TemplateText {
  registerCatalog();
  const { t } = useTranslation();
  return (template) => ({
    name: t(template.nameKey, { ns: CATALOG_NS, defaultValue: template.key }),
    detail: t(template.detailKey, { ns: CATALOG_NS, defaultValue: '' }),
    unit: t(`habitTemplates.${template.key}.unit`, { ns: CATALOG_NS, defaultValue: template.unit ?? '' }),
  });
}

/** The template library: a generic catalog, filtered by kind. Picking one pre-fills the form. */
export function TemplateList({ onPick }: { onPick: (template: HabitTemplate, text: TemplateText) => void }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<HabitKind | 'all'>('all');
  const templates = useHabitTemplates(true);
  const text = useTemplateText();

  const options: SegmentedOption<HabitKind | 'all'>[] = [
    { value: 'all', label: t('habits:filter.all') },
    ...KINDS.map((value) => ({ value, label: t(`habits:kinds.${value}.name`), icon: KIND_ICONS[value] })),
  ];
  const visible = (templates.data ?? []).filter((template) => kind === 'all' || template.kind === kind);

  return (
    <div className="flex flex-col gap-3">
      <Segmented
        value={kind}
        options={options}
        onChange={setKind}
        label={t('habits:filter.label')}
        scrollable
        size="sm"
      />
      {templates.isPending ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-[68px] rounded-card" />
          ))}
        </div>
      ) : templates.isError ? (
        <p role="alert" className="py-6 text-center text-sm text-dim">
          {t('habits:form.templatesError')}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((template) => {
            const resolved = text(template);
            return (
              <li key={template.key}>
                <button
                  type="button"
                  onClick={() => onPick(template, resolved)}
                  className="glass flex min-h-[68px] w-full items-center gap-3 rounded-card px-3 py-2.5 text-left transition-[transform,background-color] duration-180 ease-out hover:bg-glass-hover active:scale-[0.985]"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-glass-hover text-dim">
                    <Icon name={template.icon} size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{resolved.name}</span>
                    <span className="line-clamp-2 text-sm text-dim">{resolved.detail}</span>
                  </span>
                  <Chip icon={KIND_ICONS[template.kind]}>{t(`habits:kinds.${template.kind}.name`)}</Chip>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
