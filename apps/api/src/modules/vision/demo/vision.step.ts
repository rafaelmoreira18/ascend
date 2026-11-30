import type { OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Locale } from '@ascend/domain';
import { uuidv7 } from '../../../common/ids';
import type { DemoSeedContext, DemoSeedStep } from '../../demo/demo-seed.types';
import { DemoSeeder } from '../../demo/demo-seeder.service';
import { StoragePort } from '../../storage/storage.port';
import { storageKeyFor } from '../vision.rules';
import { VisionSql } from '../vision.sql';
import type { DemoArtKey } from './demo-art';
import { demoArtworks } from './demo-art';

interface BoardEntry {
  art: DemoArtKey;
  /** Name the goals step leaves in `refs` (`goal:run10k`), when the picture stands for a goal. */
  goal?: string;
  caption: Record<Locale, string>;
}

/** The board in its order: the four goals of the demo first among pictures of the life around them. */
const BOARD: readonly BoardEntry[] = [
  {
    art: 'summit',
    goal: 'goal:run10k',
    caption: {
      en: 'Crossing the finish line of my first 10K',
      'pt-BR': 'Cruzar a linha de chegada dos meus primeiros 10 km',
    },
  },
  {
    art: 'shore',
    caption: {
      en: 'Sunday lunch with everyone at the table',
      'pt-BR': 'Almoço de domingo com todo mundo à mesa',
    },
  },
  {
    art: 'launch',
    goal: 'goal:portfolio',
    caption: {
      en: 'Launch day: the project live, with my name on it',
      'pt-BR': 'Dia do lançamento: o projeto no ar, com o meu nome',
    },
  },
  {
    art: 'harvest',
    goal: 'goal:emergencyFund',
    caption: { en: 'Six months of freedom in the bank', 'pt-BR': 'Seis meses de liberdade guardados' },
  },
  {
    art: 'stillness',
    caption: {
      en: 'Ten quiet minutes before the day begins',
      'pt-BR': 'Dez minutos de silêncio antes de o dia começar',
    },
  },
  {
    art: 'night-study',
    goal: 'goal:read12',
    caption: {
      en: 'Twelve books, twelve new ways of seeing',
      'pt-BR': 'Doze livros, doze novos jeitos de enxergar',
    },
  },
  {
    art: 'bloom',
    caption: { en: 'Being present for the people I love', 'pt-BR': 'Estar presente para quem eu amo' },
  },
  {
    art: 'open-road',
    caption: { en: 'A trip with no schedule', 'pt-BR': 'Uma viagem sem roteiro' },
  },
  {
    art: 'gathering',
    caption: { en: 'Friends around, phones away', 'pt-BR': 'Amigos por perto, celulares longe' },
  },
];

/**
 * A vision board for the demo account: nine pictures drawn in code (`demo-art.ts`, committed in `art/`), four of them linked
 * to the demo goals. The objects are written to the store under the new user's folder, so the demo
 * exercises the same read path as a real upload and is cleaned up by the same sweep when the guest
 * expires.
 */
@Injectable()
export class VisionDemoStep implements DemoSeedStep, OnModuleInit {
  readonly name = 'vision';
  // After the goals (100), whose ids it links to; it writes no habit log.
  readonly order = 450;

  constructor(
    private readonly seeder: DemoSeeder,
    private readonly sql: VisionSql,
    private readonly storage: StoragePort,
  ) {}

  onModuleInit(): void {
    this.seeder.register(this);
  }

  async run(context: DemoSeedContext): Promise<void> {
    const artworks = new Map(demoArtworks().map((art) => [art.key, art]));
    const entries = BOARD.flatMap((entry, position) => {
      const art = artworks.get(entry.art);
      if (!art) return [];
      const fileId = uuidv7();
      return [{ entry, art, position, fileId, key: storageKeyFor(context.userId, fileId) }];
    });

    await Promise.all(entries.map(({ key, art }) => this.storage.put(key, art.body, art.contentType)));
    await this.sql.insertReadyFiles(
      entries.map(({ fileId, key, art }) => ({
        id: fileId,
        storageKey: key,
        contentType: art.contentType,
        sizeBytes: art.body.length,
        width: art.width,
        height: art.height,
      })),
    );
    await this.sql.insertItems(
      entries.map(({ fileId, entry, position }) => ({
        id: uuidv7(),
        fileId,
        goalId: (entry.goal && context.refs.get(entry.goal)) || null,
        caption: entry.caption[context.locale],
        position,
      })),
    );
  }
}
