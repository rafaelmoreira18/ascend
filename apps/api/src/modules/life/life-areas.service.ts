import { Injectable } from '@nestjs/common';
import type { Locale } from '@ascend/domain';
import {
  DEFAULT_LIFE_AREAS,
  FALLBACK_ICON,
  MAX_ACTIVE_AREAS,
  MIN_ACTIVE_AREAS,
  areaKeyFor,
  moveItem,
} from '@ascend/domain';
import { conflict, notFound } from '../../common/app-error';
import { uuidv7 } from '../../common/ids';
import type { LifeAreaDto, LifeAreaInputDto, LifeAreaPatchDto } from './dto/life-area.dto';
import type { LifeAreaRow } from './life.sql';
import { LifeSql } from './life.sql';

/** The user's life areas: the spokes of the wheel and what goals and habits are grouped by. */
@Injectable()
export class LifeAreasService {
  constructor(private readonly sql: LifeSql) {}

  /** Gives a new account the default areas, named in the user's language. Returns area id by key. */
  async provisionDefaults(locale: Locale): Promise<Map<string, string>> {
    const rows = DEFAULT_LIFE_AREAS.map((area, position) => ({
      id: uuidv7(),
      key: area.key,
      name: area.name[locale],
      color: area.color,
      icon: area.icon,
      position,
    }));
    await this.sql.insertAreas(rows);
    return new Map(rows.map((row) => [row.key, row.id]));
  }

  /** True once the user has assessed the wheel at least once, which is what ends onboarding. */
  hasAssessment(): Promise<boolean> {
    return this.sql.hasAssessment();
  }

  async list(includeArchived: boolean): Promise<LifeAreaDto[]> {
    return (await this.sql.areas(includeArchived)).map(toLifeArea);
  }

  async create(input: LifeAreaInputDto): Promise<LifeAreaDto> {
    const all = await this.sql.lockAreas();
    const active = all.filter((area) => !area.archived_at);
    this.assertRoom(active.length);
    const id = uuidv7();
    await this.sql.insertAreas([
      {
        id,
        key: areaKeyFor(input.name, new Set(all.map((area) => area.key))),
        name: input.name,
        color: input.color,
        icon: input.icon ?? FALLBACK_ICON,
        position: active.length,
      },
    ]);
    return this.present(id);
  }

  async update(id: string, patch: LifeAreaPatchDto): Promise<LifeAreaDto> {
    const all = await this.sql.lockAreas();
    const current = all.find((area) => area.id === id);
    if (!current) throw notFound('Life area');

    await this.sql.updateArea(id, {
      name: patch.name ?? current.name,
      color: patch.color ?? current.color,
      icon: patch.icon ?? current.icon,
    });
    if (patch.position !== undefined && patch.position !== null) {
      if (current.archived_at) {
        throw conflict('life_area_archived', 'Restore the area before moving it around the wheel');
      }
      const active = all.filter((area) => !area.archived_at).map((area) => area.id);
      await this.sql.setPositions(moveItem(active, active.indexOf(id), patch.position));
    }
    return this.present(id);
  }

  /**
   * Archiving takes the area out of the wheel and of new assessments; its goals, habits and past scores
   * stay. Repeating either request changes nothing.
   */
  async setArchived(id: string, archived: boolean): Promise<LifeAreaDto> {
    const all = await this.sql.lockAreas();
    const current = all.find((area) => area.id === id);
    if (!current) throw notFound('Life area');
    if (Boolean(current.archived_at) === archived) return toLifeArea(current);

    const active = all.filter((area) => !area.archived_at);
    if (archived) {
      if (active.length <= MIN_ACTIVE_AREAS) {
        throw conflict('life_area_minimum', `The wheel needs at least ${MIN_ACTIVE_AREAS} areas`);
      }
      await this.sql.setArchived(id, true, current.position);
      // Close the gap the area leaves in the wheel.
      await this.sql.setPositions(active.filter((area) => area.id !== id).map((area) => area.id));
    } else {
      this.assertRoom(active.length);
      await this.sql.setArchived(id, false, active.length);
    }
    return this.present(id);
  }

  private assertRoom(activeCount: number): void {
    if (activeCount >= MAX_ACTIVE_AREAS) {
      throw conflict('life_area_limit', `The wheel holds at most ${MAX_ACTIVE_AREAS} areas`);
    }
  }

  private async present(id: string): Promise<LifeAreaDto> {
    const row = (await this.sql.areas(true)).find((area) => area.id === id);
    return toLifeArea(row as LifeAreaRow);
  }
}

function toLifeArea(row: LifeAreaRow): LifeAreaDto {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    color: row.color,
    icon: row.icon,
    position: row.position,
    archivedAt: row.archived_at?.toISOString() ?? null,
  };
}
