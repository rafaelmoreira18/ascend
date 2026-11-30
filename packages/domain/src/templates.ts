import type { HabitKind } from './habits.js';
import type { IconName } from './icons.js';
import type { Locale } from './locale.js';
import { DEFAULT_HABIT_XP } from './xp.js';

interface TemplateText {
  name: string;
  detail: string;
  unit?: string;
}

interface TemplateDefinition {
  key: string;
  kind: HabitKind;
  icon: IconName;
  areaKey: string;
  target?: number;
  text: Record<Locale, TemplateText>;
}

const MINUTES = 'min';

/**
 * The catalog. Generic on purpose: a starting point the user edits, never somebody's personal list.
 * Kept as a table, one line per locale: the formatter would stretch it to three times the length.
 */
// prettier-ignore
const DEFINITIONS: readonly TemplateDefinition[] = [
  {
    key: 'drinkWater', kind: 'count', icon: 'droplet', areaKey: 'health', target: 8,
    text: {
      en: { name: 'Drink water', detail: 'Eight glasses spread through the day.', unit: 'glasses' },
      'pt-BR': { name: 'Beber água', detail: 'Oito copos distribuídos ao longo do dia.', unit: 'copos' },
    },
  },
  {
    key: 'moveBody', kind: 'timed', icon: 'activity', areaKey: 'health', target: 30,
    text: {
      en: { name: 'Move for 30 minutes', detail: 'Walk, run, ride or dance: anything that raises your heart rate.', unit: MINUTES },
      'pt-BR': { name: 'Movimentar o corpo', detail: 'Caminhar, correr, pedalar ou dançar: o que acelerar o coração.', unit: MINUTES },
    },
  },
  {
    key: 'strengthTraining', kind: 'weekly', icon: 'dumbbell', areaKey: 'health', target: 3,
    text: {
      en: { name: 'Strength training', detail: 'Three sessions a week, on the days that fit.' },
      'pt-BR': { name: 'Treino de força', detail: 'Três sessões por semana, nos dias que couberem.' },
    },
  },
  {
    key: 'sleepOnTime', kind: 'build', icon: 'bed', areaKey: 'health',
    text: {
      en: { name: 'In bed on time', detail: 'Lights out at the time you chose, phone away from the bed.' },
      'pt-BR': { name: 'Dormir na hora', detail: 'Luz apagada no horário combinado, celular longe da cama.' },
    },
  },
  {
    key: 'eatVegetables', kind: 'count', icon: 'apple', areaKey: 'health', target: 3,
    text: {
      en: { name: 'Eat vegetables', detail: 'Three servings of vegetables or fruit.', unit: 'servings' },
      'pt-BR': { name: 'Comer vegetais', detail: 'Três porções de legumes, verduras ou frutas.', unit: 'porções' },
    },
  },
  {
    key: 'noSugar', kind: 'quit', icon: 'candy-off', areaKey: 'health',
    text: {
      en: { name: 'No added sugar', detail: 'No sweets, no sugary drinks, no sugar in the coffee.' },
      'pt-BR': { name: 'Sem açúcar adicionado', detail: 'Sem doces, sem bebidas açucaradas, sem açúcar no café.' },
    },
  },
  {
    key: 'noAlcohol', kind: 'quit', icon: 'wine-off', areaKey: 'health',
    text: {
      en: { name: 'No alcohol', detail: 'A clear head tonight and tomorrow morning.' },
      'pt-BR': { name: 'Sem álcool', detail: 'Cabeça limpa hoje à noite e amanhã cedo.' },
    },
  },
  {
    key: 'meditate', kind: 'timed', icon: 'lotus', areaKey: 'emotional', target: 10,
    text: {
      en: { name: 'Meditate', detail: 'Sit, breathe and come back every time the mind wanders.', unit: MINUTES },
      'pt-BR': { name: 'Meditar', detail: 'Sentar, respirar e voltar toda vez que a mente se distrair.', unit: MINUTES },
    },
  },
  {
    key: 'journal', kind: 'build', icon: 'pen', areaKey: 'emotional',
    text: {
      en: { name: 'Write three lines', detail: 'How the day went and what you felt. Three lines are enough.' },
      'pt-BR': { name: 'Escrever três linhas', detail: 'Como foi o dia e o que você sentiu. Três linhas bastam.' },
    },
  },
  {
    key: 'noDoomscrolling', kind: 'quit', icon: 'phone-off', areaKey: 'emotional',
    text: {
      en: { name: 'No aimless scrolling', detail: 'Open the app for a reason, do it, close it.' },
      'pt-BR': { name: 'Sem rolagem sem propósito', detail: 'Abrir o aplicativo por um motivo, resolver e fechar.' },
    },
  },
  {
    key: 'readPages', kind: 'count', icon: 'book', areaKey: 'intellectual', target: 20,
    text: {
      en: { name: 'Read', detail: 'Twenty pages of a book that makes you better.', unit: 'pages' },
      'pt-BR': { name: 'Ler', detail: 'Vinte páginas de um livro que faz você crescer.', unit: 'páginas' },
    },
  },
  {
    key: 'study', kind: 'timed', icon: 'graduation', areaKey: 'intellectual', target: 30,
    text: {
      en: { name: 'Study session', detail: 'One focused block on the skill you are building.', unit: MINUTES },
      'pt-BR': { name: 'Sessão de estudo', detail: 'Um bloco de foco na habilidade que você está construindo.', unit: MINUTES },
    },
  },
  {
    key: 'practiceLanguage', kind: 'timed', icon: 'globe', areaKey: 'intellectual', target: 15,
    text: {
      en: { name: 'Practice a language', detail: 'Listen, speak or review vocabulary.', unit: MINUTES },
      'pt-BR': { name: 'Praticar um idioma', detail: 'Ouvir, falar ou revisar vocabulário.', unit: MINUTES },
    },
  },
  {
    key: 'deepWork', kind: 'timed', icon: 'target', areaKey: 'career', target: 90,
    text: {
      en: { name: 'Deep work', detail: 'One block without notifications on the task that matters most.', unit: MINUTES },
      'pt-BR': { name: 'Trabalho focado', detail: 'Um bloco sem notificações na tarefa que mais importa.', unit: MINUTES },
    },
  },
  {
    key: 'planTheDay', kind: 'build', icon: 'calendar', areaKey: 'career',
    text: {
      en: { name: 'Plan the day', detail: 'Choose the three outcomes that would make today a win.' },
      'pt-BR': { name: 'Planejar o dia', detail: 'Escolher os três resultados que fariam o dia valer.' },
    },
  },
  {
    key: 'weeklyReview', kind: 'weekly', icon: 'compass', areaKey: 'career', target: 1,
    text: {
      en: { name: 'Weekly review', detail: 'Look at the week that ended and choose the focus of the next one.' },
      'pt-BR': { name: 'Revisão semanal', detail: 'Olhar a semana que terminou e escolher o foco da próxima.' },
    },
  },
  {
    key: 'trackSpending', kind: 'build', icon: 'wallet', areaKey: 'financial',
    text: {
      en: { name: 'Track spending', detail: 'Write down everything you spent today.' },
      'pt-BR': { name: 'Registrar os gastos', detail: 'Anotar tudo o que você gastou hoje.' },
    },
  },
  {
    key: 'noImpulseBuys', kind: 'quit', icon: 'shield', areaKey: 'financial',
    text: {
      en: { name: 'No impulse buys', detail: 'Wait 24 hours before buying anything that was not planned.' },
      'pt-BR': { name: 'Sem compras por impulso', detail: 'Esperar 24 horas antes de comprar o que não estava planejado.' },
    },
  },
  {
    key: 'reviewBudget', kind: 'weekly', icon: 'coins', areaKey: 'financial', target: 1,
    text: {
      en: { name: 'Review the budget', detail: 'Compare what was planned with what happened.' },
      'pt-BR': { name: 'Revisar o orçamento', detail: 'Comparar o planejado com o que aconteceu.' },
    },
  },
  {
    key: 'familyMeal', kind: 'build', icon: 'utensils', areaKey: 'family',
    text: {
      en: { name: 'A meal with no screens', detail: 'One meal at the table, everyone present.' },
      'pt-BR': { name: 'Refeição sem telas', detail: 'Uma refeição à mesa, com todos presentes.' },
    },
  },
  {
    key: 'callFamily', kind: 'weekly', icon: 'message', areaKey: 'family', target: 1,
    text: {
      en: { name: 'Call a relative', detail: 'A real conversation with someone you have not heard in a while.' },
      'pt-BR': { name: 'Ligar para um familiar', detail: 'Uma conversa de verdade com quem você não ouve há um tempo.' },
    },
  },
  {
    key: 'appreciation', kind: 'build', icon: 'hand-heart', areaKey: 'relationship',
    text: {
      en: { name: 'Say one appreciation', detail: 'Tell your partner one specific thing you value in them.' },
      'pt-BR': { name: 'Dizer um reconhecimento', detail: 'Contar à pessoa que você ama algo específico que você valoriza nela.' },
    },
  },
  {
    key: 'timeForTwo', kind: 'weekly', icon: 'heart', areaKey: 'relationship', target: 1,
    text: {
      en: { name: 'Time for two', detail: 'One evening a week reserved for the two of you.' },
      'pt-BR': { name: 'Tempo a dois', detail: 'Uma noite por semana reservada para vocês dois.' },
    },
  },
  {
    key: 'reachOut', kind: 'weekly', icon: 'users', areaKey: 'social', target: 2,
    text: {
      en: { name: 'Reach out to a friend', detail: 'A message, a call or a coffee, twice a week.' },
      'pt-BR': { name: 'Procurar um amigo', detail: 'Uma mensagem, uma ligação ou um café, duas vezes por semana.' },
    },
  },
  {
    key: 'quietTime', kind: 'timed', icon: 'sunrise', areaKey: 'spiritual', target: 10,
    text: {
      en: { name: 'Quiet time', detail: 'Prayer, reflection or silence before the day starts.', unit: MINUTES },
      'pt-BR': { name: 'Tempo de silêncio', detail: 'Oração, reflexão ou silêncio antes de o dia começar.', unit: MINUTES },
    },
  },
  {
    key: 'gratitude', kind: 'count', icon: 'sparkles', areaKey: 'spiritual', target: 3,
    text: {
      en: { name: 'Three gratitudes', detail: 'Name three things you are grateful for today.', unit: 'things' },
      'pt-BR': { name: 'Três gratidões', detail: 'Citar três motivos de gratidão hoje.', unit: 'motivos' },
    },
  },
  {
    key: 'actOfKindness', kind: 'build', icon: 'gift', areaKey: 'contribution',
    text: {
      en: { name: 'One act of kindness', detail: 'Do something for someone without expecting anything back.' },
      'pt-BR': { name: 'Um ato de gentileza', detail: 'Fazer algo por alguém sem esperar nada em troca.' },
    },
  },
  {
    key: 'giveTime', kind: 'weekly', icon: 'star', areaKey: 'contribution', target: 1,
    text: {
      en: { name: 'Give time to a cause', detail: 'Volunteer, mentor or help someone who is starting out.' },
      'pt-BR': { name: 'Doar tempo a uma causa', detail: 'Voluntariar, orientar ou ajudar quem está começando.' },
    },
  },
  {
    key: 'hobbyTime', kind: 'timed', icon: 'palette', areaKey: 'leisure', target: 30,
    text: {
      en: { name: 'Time for a hobby', detail: 'Play, draw, cook or build something just for the joy of it.', unit: MINUTES },
      'pt-BR': { name: 'Tempo para um hobby', detail: 'Tocar, desenhar, cozinhar ou construir algo só pelo prazer.', unit: MINUTES },
    },
  },
  {
    key: 'outdoors', kind: 'weekly', icon: 'mountain', areaKey: 'leisure', target: 2,
    text: {
      en: { name: 'Time outdoors', detail: 'A park, a trail or the beach, twice a week.' },
      'pt-BR': { name: 'Tempo ao ar livre', detail: 'Um parque, uma trilha ou a praia, duas vezes por semana.' },
    },
  },
];

export interface HabitTemplate {
  key: string;
  kind: HabitKind;
  /** i18n keys: `habitTemplates.<key>.name` and `.detail`, resolved from `HABIT_TEMPLATE_TEXT`. */
  nameKey: string;
  detailKey: string;
  icon: IconName;
  target: number;
  /** English unit, a fallback for `habitTemplates.<key>.unit`. */
  unit: string | null;
  areaKey: string;
  xp: number;
}

/** i18n namespace of the template texts. */
export const HABIT_TEMPLATE_NAMESPACE = 'habitTemplates';

export const HABIT_TEMPLATES: readonly HabitTemplate[] = DEFINITIONS.map((definition) => ({
  key: definition.key,
  kind: definition.kind,
  nameKey: `${HABIT_TEMPLATE_NAMESPACE}.${definition.key}.name`,
  detailKey: `${HABIT_TEMPLATE_NAMESPACE}.${definition.key}.detail`,
  icon: definition.icon,
  target: definition.target ?? 1,
  unit: definition.text.en.unit ?? null,
  areaKey: definition.areaKey,
  xp: DEFAULT_HABIT_XP[definition.kind],
}));

function textFor(locale: Locale): Record<string, TemplateText> {
  return Object.fromEntries(DEFINITIONS.map((definition) => [definition.key, definition.text[locale]]));
}

/**
 * Texts of the catalog per locale, shaped to be mounted under the `habitTemplates` key of a dictionary:
 * `{ habitTemplates: HABIT_TEMPLATE_TEXT[locale] }` makes `habitTemplates.drinkWater.name` resolve.
 */
export const HABIT_TEMPLATE_TEXT: Record<Locale, Record<string, TemplateText>> = {
  en: textFor('en'),
  'pt-BR': textFor('pt-BR'),
};
