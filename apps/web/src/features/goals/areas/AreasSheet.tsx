import { useState } from 'react';
import type { AreaColor, LifeArea } from '@ascend/contracts';
import { AREA_COLORS, MAX_ACTIVE_AREAS, MIN_ACTIVE_AREAS } from '@ascend/domain';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button, Field, Icon, IconButton, Sheet } from '@/ui';
import { useArchiveArea, useCreateArea, useUpdateArea } from '../api';
import { areaColor } from '../group';

type Editing = { id: string | 'new'; name: string; color: AreaColor } | null;

/** The colour the next area gets by default: the first one of the palette that no active area uses. */
function freeColor(areas: readonly LifeArea[]): AreaColor {
  const used = new Set(areas.map((area) => area.color));
  return AREA_COLORS.find((color) => !used.has(color)) ?? AREA_COLORS[0];
}

/**
 * Manage the spokes of the wheel: rename, recolour, reorder, archive and restore. Archiving keeps the
 * goals, habits and past scores of an area; it only leaves the wheel and the next assessments.
 */
export function AreasSheet({
  open,
  onClose,
  areas,
}: {
  open: boolean;
  onClose: () => void;
  areas: LifeArea[];
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<Editing>(null);
  const create = useCreateArea();
  const update = useUpdateArea();
  const archive = useArchiveArea();
  const active = areas.filter((area) => !area.archivedAt);
  const archived = areas.filter((area) => area.archivedAt);
  const busy = create.isPending || update.isPending || archive.isPending;
  const full = active.length >= MAX_ACTIVE_AREAS;

  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setEditing(null);
  }

  const save = () => {
    if (!editing || !editing.name.trim()) return;
    const input = { name: editing.name.trim(), color: editing.color };
    const done = { onSuccess: () => setEditing(null) };
    if (editing.id === 'new') create.mutate(input, done);
    else update.mutate({ id: editing.id, patch: input }, done);
  };

  const editor = editing ? (
    <form
      className="flex flex-col gap-4 px-3 pb-3 pt-1"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Field
        label={t('goals:areas.name')}
        value={editing.name}
        maxLength={60}
        data-autofocus=""
        onChange={(event) => setEditing({ ...editing, name: event.target.value })}
      />
      <div>
        <p className="mb-2 text-sm font-medium text-dim">{t('goals:areas.color')}</p>
        <div role="radiogroup" aria-label={t('goals:areas.color')} className="flex flex-wrap gap-1">
          {AREA_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={editing.color === color}
              aria-label={t(`goals:areas.colors.${color}`)}
              onClick={() => setEditing({ ...editing, color })}
              className="flex size-11 items-center justify-center rounded-full"
            >
              <span
                className={cn(
                  'flex size-8 items-center justify-center rounded-full text-on-accent transition-transform duration-180',
                  editing.color === color && 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-bg',
                )}
                style={{ backgroundColor: areaColor(color) }}
              >
                {editing.color === color ? <Icon name="check" size={16} strokeWidth={2.5} /> : null}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        {editing.id !== 'new' ? (
          <Button
            variant="danger"
            icon="archive"
            disabled={busy || active.length <= MIN_ACTIVE_AREAS}
            onClick={() =>
              archive.mutate({ id: editing.id, archived: true }, { onSuccess: () => setEditing(null) })
            }
          >
            {t('goals:areas.archive')}
          </Button>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          block
          loading={create.isPending || update.isPending}
          disabled={!editing.name.trim()}
        >
          {editing.id === 'new' ? t('goals:areas.add') : t('common:actions.save')}
        </Button>
      </div>
      {editing.id !== 'new' && active.length <= MIN_ACTIVE_AREAS ? (
        <p className="text-xs text-faint">{t('goals:areas.minimum', { count: MIN_ACTIVE_AREAS })}</p>
      ) : null}
    </form>
  ) : null;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('goals:areas.title')}
      description={t('goals:areas.subtitle')}
      closeLabel={t('common:actions.close')}
    >
      <ul className="flex flex-col gap-2 pt-1">
        {active.map((area, index) => {
          const open = editing?.id === area.id;
          const color = areaColor(open ? editing.color : area.color);
          return (
            <li key={area.id} className={cn('glass rounded-card', open && 'border-accent/30')}>
              <div className="flex min-h-14 items-center gap-1 pl-2 pr-1">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() =>
                    setEditing(open ? null : { id: area.id, name: area.name, color: area.color })
                  }
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-control px-1 text-left"
                >
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-control"
                    style={{ color, backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)` }}
                    aria-hidden="true"
                  >
                    <Icon name={area.icon} size={18} />
                  </span>
                  <span className="truncate font-medium text-ink">{area.name}</span>
                </button>
                <IconButton
                  icon="arrow-up"
                  variant="ghost"
                  label={t('goals:areas.moveUp', { name: area.name })}
                  disabled={busy || index === 0}
                  onClick={() => update.mutate({ id: area.id, patch: { position: index - 1 } })}
                />
                <IconButton
                  icon="arrow-up"
                  variant="ghost"
                  className="rotate-180"
                  label={t('goals:areas.moveDown', { name: area.name })}
                  disabled={busy || index === active.length - 1}
                  onClick={() => update.mutate({ id: area.id, patch: { position: index + 1 } })}
                />
              </div>
              {open ? editor : null}
            </li>
          );
        })}
      </ul>

      <div className="mt-3">
        {editing?.id === 'new' ? (
          <div className="glass rounded-card border-accent/30 pt-3">{editor}</div>
        ) : (
          <Button
            icon="plus"
            block
            disabled={full}
            onClick={() => setEditing({ id: 'new', name: '', color: freeColor(active) })}
          >
            {t('goals:areas.addArea')}
          </Button>
        )}
        {full ? (
          <p className="mt-2 text-xs text-faint">{t('goals:areas.limit', { count: MAX_ACTIVE_AREAS })}</p>
        ) : null}
      </div>

      {archived.length > 0 ? (
        <section className="mt-6" aria-labelledby="areas-archived">
          <h3 id="areas-archived" className="eyebrow mb-2 px-1">
            {t('goals:areas.archived')}
          </h3>
          <ul className="flex flex-col gap-2">
            {archived.map((area) => (
              <li
                key={area.id}
                className="glass flex min-h-14 items-center gap-3 rounded-card pl-3 pr-2 opacity-80"
              >
                <span className="text-faint" aria-hidden="true">
                  <Icon name={area.icon} size={18} />
                </span>
                <span className="min-w-0 flex-1 truncate text-dim">{area.name}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="restore"
                  disabled={busy || full}
                  onClick={() => archive.mutate({ id: area.id, archived: false })}
                >
                  {t('goals:areas.restore')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Sheet>
  );
}
