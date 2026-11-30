import type { VisionItem } from '@ascend/contracts';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Icon, IconButton } from '@/ui';
import { distribute } from '../layout';

interface Props {
  items: readonly VisionItem[];
  /** Arrange mode: tiles show their place and the arrows that move them, and do not open. */
  arranging: boolean;
  onOpen: (index: number) => void;
  onMove: (from: number, to: number) => void;
}

/** The board as a two-column masonry: every image keeps its own proportions. */
export function VisionGrid({ items, arranging, onOpen, onMove }: Props) {
  const columns = distribute(items, 2);
  return (
    <div className="grid grid-cols-2 items-start gap-3">
      {columns.map((column, index) => (
        <ul key={index} className="flex min-w-0 flex-col gap-3">
          {column.map((item) => (
            <Tile
              key={item.id}
              item={item}
              index={items.indexOf(item)}
              total={items.length}
              arranging={arranging}
              onOpen={onOpen}
              onMove={onMove}
            />
          ))}
        </ul>
      ))}
    </div>
  );
}

interface TileProps {
  item: VisionItem;
  index: number;
  total: number;
  arranging: boolean;
  onOpen: (index: number) => void;
  onMove: (from: number, to: number) => void;
}

function Tile({ item, index, total, arranging, onOpen, onMove }: TileProps) {
  const { t } = useTranslation();
  const { width, height } = item.image;
  const picture = (
    <>
      <img
        src={item.image.url}
        alt={item.caption || t('vision:imageAlt')}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="block h-auto w-full"
        style={{ aspectRatio: width > 0 && height > 0 ? `${width} / ${height}` : undefined }}
      />
      {item.caption && !arranging ? (
        <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-scrim to-transparent px-3 pb-2.5 pt-8 text-left text-xs font-medium leading-snug text-ink">
          <span className="line-clamp-2">{item.caption}</span>
        </span>
      ) : null}
      {item.goalId && !arranging ? (
        <span className="glass-dense absolute right-2 top-2 flex size-7 items-center justify-center rounded-full text-ink">
          <Icon name="flag" size={14} />
        </span>
      ) : null}
    </>
  );

  // Captions and markers sit on the photo itself, so they use the dark palette in both themes.
  const frame = 'relative block w-full overflow-hidden rounded-card bg-glass [color-scheme:dark]';

  if (!arranging) {
    return (
      <li className="animate-rise" style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}>
        <button
          type="button"
          aria-label={item.caption || t('vision:open', { position: index + 1 })}
          onClick={() => onOpen(index)}
          className={cn(frame, 'transition-transform duration-180 ease-out active:scale-[0.985]')}
        >
          {picture}
        </button>
      </li>
    );
  }

  return (
    <li>
      <div className={frame}>
        {picture}
        <div className="absolute inset-0 flex flex-col justify-between bg-scrim p-2">
          <span className="num glass-dense flex size-8 items-center justify-center self-start rounded-full text-sm text-ink">
            {index + 1}
          </span>
          <div className="flex justify-between">
            <IconButton
              icon="chevron-left"
              label={t('vision:moveEarlier')}
              className="glass-dense"
              disabled={index === 0}
              onClick={() => onMove(index, index - 1)}
            />
            <IconButton
              icon="chevron-right"
              label={t('vision:moveLater')}
              className="glass-dense"
              disabled={index === total - 1}
              onClick={() => onMove(index, index + 1)}
            />
          </div>
        </div>
      </div>
    </li>
  );
}
