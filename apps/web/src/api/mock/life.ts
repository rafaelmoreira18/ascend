import type { LifeArea, WheelAssessment, WheelAssessmentResult, WheelScore } from '@ascend/contracts';
import {
  AREA_COLORS,
  FALLBACK_ICON,
  MAX_ACTIVE_AREAS,
  MIN_ACTIVE_AREAS,
  XP,
  areaKeyFor,
  checkAssessment,
  isDay,
  isWritableDay,
  lowestAreas,
  moveItem,
  wheelAverage,
  type AreaColor,
} from '@ascend/domain';
import { invalid, notFound, ok, problem, text, type Route } from './http';
import { progressOf } from './ledger';
import { uid, type MockAssessment, type MockState } from './state';

/** The Life Wheel: `/life-areas` and `/wheel-assessments`, with the rules of `@ascend/domain` (wheel.ts). */

export const activeAreas = (state: MockState): LifeArea[] =>
  state.areas.filter((area) => !area.archivedAt).sort((a, b) => a.position - b.position);

const archivedAreas = (state: MockState): LifeArea[] =>
  state.areas
    .filter((area) => area.archivedAt)
    .sort((a, b) => (a.archivedAt ?? '').localeCompare(b.archivedAt ?? ''));

/** Positions are dense among the active areas, as the API keeps them. */
function renumber(areas: LifeArea[]): void {
  areas.forEach((area, position) => {
    area.position = position;
  });
}

const isColor = (value: unknown): value is AreaColor => (AREA_COLORS as readonly unknown[]).includes(value);

export function toAssessment(state: MockState, assessment: MockAssessment): WheelAssessment {
  const order = activeAreas(state).map((area) => area.id);
  const rank = (score: WheelScore) => {
    const index = order.indexOf(score.lifeAreaId);
    return index === -1 ? order.length : index;
  };
  const scores = [...assessment.scores].sort((a, b) => rank(a) - rank(b));
  return {
    ...assessment,
    scores,
    average: wheelAverage(scores),
    // Computed on read, so archiving an area changes the suggestion of past assessments too.
    lowest: lowestAreas(scores, order),
  };
}

export const lifeRoute: Route = ({ state, is, query, input, today }) => {
  if (is('GET', /^\/life-areas$/)) {
    const archived = query.get('includeArchived') === 'true' ? archivedAreas(state) : [];
    return ok([...activeAreas(state), ...archived]);
  }

  if (is('POST', /^\/life-areas$/)) {
    const name = text(input.name);
    if (!name) return invalid({ name: ['isNotEmpty'] });
    if (!isColor(input.color)) return invalid({ color: ['isIn'] });
    const active = activeAreas(state);
    if (active.length >= MAX_ACTIVE_AREAS) return problem(409, 'life_area_limit');
    const area: LifeArea = {
      id: uid(),
      key: areaKeyFor(name, new Set(state.areas.map((item) => item.key))),
      name,
      color: input.color,
      icon: text(input.icon) || FALLBACK_ICON,
      position: active.length,
      archivedAt: null,
    };
    state.areas.push(area);
    return ok(area, 201);
  }

  const areaMatch = is('PATCH', /^\/life-areas\/([^/]+)$/);
  if (areaMatch) {
    const area = state.areas.find((item) => item.id === areaMatch[1]);
    if (!area) return notFound();
    if (input.name !== undefined) {
      if (!text(input.name)) return invalid({ name: ['isNotEmpty'] });
      area.name = text(input.name);
    }
    if (input.color !== undefined) {
      if (!isColor(input.color)) return invalid({ color: ['isIn'] });
      area.color = input.color;
    }
    if (text(input.icon)) area.icon = text(input.icon);
    if (typeof input.position === 'number') {
      if (area.archivedAt) return problem(409, 'life_area_archived');
      const active = activeAreas(state);
      renumber(moveItem(active, active.indexOf(area), input.position));
    }
    return ok(area);
  }

  const transition = is('POST', /^\/life-areas\/([^/]+)\/(archive|restore)$/);
  if (transition) {
    const area = state.areas.find((item) => item.id === transition[1]);
    if (!area) return notFound();
    const active = activeAreas(state);
    if (transition[2] === 'archive' && !area.archivedAt) {
      // Fewer than three spokes is not a wheel.
      if (active.length <= MIN_ACTIVE_AREAS) return problem(409, 'life_area_minimum');
      area.archivedAt = new Date().toISOString();
      renumber(activeAreas(state));
    } else if (transition[2] === 'restore' && area.archivedAt) {
      if (active.length >= MAX_ACTIVE_AREAS) return problem(409, 'life_area_limit');
      area.archivedAt = null;
      renumber([...active, area]);
    }
    return ok(area);
  }

  if (is('GET', /^\/wheel-assessments$/)) {
    const newestFirst = [...state.assessments].sort((a, b) => b.day.localeCompare(a.day));
    return ok(newestFirst.map((assessment) => toAssessment(state, assessment)));
  }

  const put = is('PUT', /^\/wheel-assessments\/([^/]+)$/);
  if (put) {
    const day = put[1] ?? '';
    if (!isDay(day) || !isWritableDay(day, today)) return problem(422, 'day_out_of_range');
    const scores = (Array.isArray(input.scores) ? input.scores : []) as WheelScore[];
    const broken = checkAssessment(
      scores,
      activeAreas(state).map((area) => area.id),
    );
    if (broken) return invalid({ scores: [broken] });

    // One assessment per day: a second write replaces the scores and keeps the id (and the XP, once).
    let assessment = state.assessments.find((item) => item.day === day);
    if (!assessment) {
      assessment = { id: uid(), day, note: null, scores: [] };
      state.assessments.push(assessment);
    }
    assessment.scores = scores.map(({ lifeAreaId, score }) => ({ lifeAreaId, score }));
    if (input.note !== undefined) assessment.note = text(input.note) || null;

    const body: WheelAssessmentResult = {
      ...toAssessment(state, assessment),
      xpAwarded: XP.wheel,
      progress: progressOf(state, today),
    };
    return ok(body);
  }

  return null;
};
