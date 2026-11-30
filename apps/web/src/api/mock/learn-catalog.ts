import type { PodcastTopic } from '@ascend/contracts';
import type { AreaColor, Locale } from '@ascend/domain';

/**
 * The podcast directory of the demo: invented shows, so no real publisher is named and nothing is ever
 * fetched. Each has a few episodes, newest first; texts exist in both languages like the rest of the seed.
 */

type TopicKey = PodcastTopic['key'];
type Text = Record<Locale, string>;

export const TOPICS: readonly PodcastTopic[] = [
  { key: 'self-improvement', name: 'Self-improvement' },
  { key: 'health-fitness', name: 'Health and fitness' },
  { key: 'mental-health', name: 'Mental health' },
  { key: 'business', name: 'Business' },
  { key: 'entrepreneurship', name: 'Entrepreneurship' },
  { key: 'investing', name: 'Investing' },
  { key: 'education', name: 'Education' },
  { key: 'science', name: 'Science' },
  { key: 'technology', name: 'Technology' },
  { key: 'relationships', name: 'Relationships' },
  { key: 'philosophy', name: 'Philosophy' },
  { key: 'spirituality', name: 'Religion and spirituality' },
];

export interface ShowSeed {
  id: string;
  itunesId: number;
  author: string;
  topics: TopicKey[];
  /** Hues of the generated cover. */
  hues: [AreaColor, AreaColor];
  /** Days between episodes. */
  cadence: number;
  title: Text;
  description: Text;
  episodes: Array<{ minutes: number; title: Text }>;
}

const t = (en: string, pt: string): Text => ({ en, 'pt-BR': pt });

export const SHOWS: readonly ShowSeed[] = [
  {
    id: 'show-deliberate-hour',
    itunesId: 900000001,
    author: 'Marina Castell',
    topics: ['self-improvement', 'education'],
    hues: ['teal', 'indigo'],
    cadence: 7,
    title: t('The Deliberate Hour', 'A Hora Deliberada'),
    description: t(
      'One hour a day, used on purpose. Conversations about habits, focus and the slow work of getting better at what matters.',
      'Uma hora por dia, usada de propósito. Conversas sobre hábitos, foco e o trabalho lento de melhorar no que importa.',
    ),
    episodes: [
      {
        minutes: 42,
        title: t(
          'Why streaks work, and when they stop working',
          'Por que sequências funcionam, e quando deixam de funcionar',
        ),
      },
      { minutes: 36, title: t('The two-minute start', 'O começo de dois minutos') },
      {
        minutes: 48,
        title: t(
          'Designing a morning you do not have to think about',
          'Como desenhar uma manhã que não exige pensar',
        ),
      },
      {
        minutes: 31,
        title: t('Goals are bets: how to size them', 'Metas são apostas: como dimensionar cada uma'),
      },
      {
        minutes: 39,
        title: t('What to do the day after a bad day', 'O que fazer no dia seguinte a um dia ruim'),
      },
    ],
  },
  {
    id: 'show-body-of-evidence',
    itunesId: 900000002,
    author: 'Dr. Ian Okafor',
    topics: ['health-fitness', 'science'],
    hues: ['emerald', 'lime'],
    cadence: 5,
    title: t('Body of Evidence', 'Corpo em Evidência'),
    description: t(
      'What the research actually says about sleep, training and food, without the hype and without the jargon.',
      'O que a pesquisa realmente diz sobre sono, treino e alimentação, sem exagero e sem jargão.',
    ),
    episodes: [
      {
        minutes: 28,
        title: t(
          'Zone 2: the boring training that changes everything',
          'Zona 2: o treino sem graça que muda tudo',
        ),
      },
      {
        minutes: 33,
        title: t('Sleep debt is real. Can you pay it back?', 'A dívida de sono existe. Dá para pagar?'),
      },
      { minutes: 25, title: t('Protein, simply', 'Proteína, de um jeito simples') },
      {
        minutes: 44,
        title: t(
          'Your first 10K: a plan for people with jobs',
          'Seus primeiros 10 km: um plano para quem trabalha',
        ),
      },
      {
        minutes: 30,
        title: t('How much water do you need, really?', 'De quanta água você precisa, de verdade?'),
      },
    ],
  },
  {
    id: 'show-quiet-mind',
    itunesId: 900000003,
    author: 'Helena Prado',
    topics: ['mental-health', 'spirituality'],
    hues: ['violet', 'sky'],
    cadence: 4,
    title: t('Quiet Mind Radio', 'Rádio Mente Quieta'),
    description: t(
      'Short, calm episodes on attention, anxiety and rest. Each one ends with a practice you can do before the day starts.',
      'Episódios curtos e calmos sobre atenção, ansiedade e descanso. Cada um termina com uma prática para antes de o dia começar.',
    ),
    episodes: [
      {
        minutes: 18,
        title: t('Ten breaths before the first screen', 'Dez respirações antes da primeira tela'),
      },
      { minutes: 22, title: t('Naming the worry', 'Dar nome à preocupação') },
      { minutes: 16, title: t('Gratitude that is not a chore', 'Gratidão que não vira obrigação') },
      { minutes: 24, title: t('Rest is a skill', 'Descansar é uma habilidade') },
      { minutes: 20, title: t('The evening review', 'A revisão do fim do dia') },
    ],
  },
  {
    id: 'show-small-bets',
    itunesId: 900000004,
    author: 'Tomás Rivera & Ana Luz',
    topics: ['business', 'entrepreneurship'],
    hues: ['orange', 'rose'],
    cadence: 7,
    title: t('Small Bets', 'Pequenas Apostas'),
    description: t(
      'Two founders on shipping small things, charging for them and learning in public. No unicorns, just work that pays.',
      'Dois fundadores falam sobre lançar coisas pequenas, cobrar por elas e aprender em público. Sem unicórnios: trabalho que se paga.',
    ),
    episodes: [
      {
        minutes: 46,
        title: t('Ship the portfolio before it is ready', 'Publique o portfólio antes de estar pronto'),
      },
      { minutes: 38, title: t('Your first ten customers', 'Seus dez primeiros clientes') },
      { minutes: 41, title: t('Pricing is a conversation', 'Preço é uma conversa') },
      { minutes: 35, title: t('Deep work in a noisy week', 'Trabalho focado em uma semana barulhenta') },
      { minutes: 29, title: t('What we would do differently', 'O que faríamos diferente') },
    ],
  },
  {
    id: 'show-compound',
    itunesId: 900000005,
    author: 'Beatriz Nakamura',
    topics: ['investing', 'business'],
    hues: ['amber', 'emerald'],
    cadence: 14,
    title: t('Compound', 'Juros Compostos'),
    description: t(
      'Money for people who would rather think about something else: emergency funds, index investing and patience.',
      'Dinheiro para quem prefere pensar em outra coisa: reserva de emergência, investimento em índices e paciência.',
    ),
    episodes: [
      {
        minutes: 34,
        title: t(
          'Six months of freedom: the emergency fund',
          'Seis meses de liberdade: a reserva de emergência',
        ),
      },
      { minutes: 27, title: t('Automate it and forget it', 'Automatize e esqueça') },
      { minutes: 40, title: t('What a market drop feels like', 'Como é viver uma queda do mercado') },
      {
        minutes: 32,
        title: t('The budget that survives a real month', 'O orçamento que sobrevive a um mês de verdade'),
      },
      { minutes: 26, title: t('Fees: the quiet cost', 'Taxas: o custo silencioso') },
    ],
  },
  {
    id: 'show-old-answers',
    itunesId: 900000006,
    author: 'Rafael Antunes',
    topics: ['philosophy', 'relationships'],
    hues: ['indigo', 'fuchsia'],
    cadence: 10,
    title: t('Old Answers', 'Respostas Antigas'),
    description: t(
      'What the Stoics, the Epicureans and a few grandmothers had to say about friendship, anger and a life well spent.',
      'O que os estoicos, os epicuristas e algumas avós tinham a dizer sobre amizade, raiva e uma vida bem vivida.',
    ),
    episodes: [
      {
        minutes: 37,
        title: t('What is in your control this morning', 'O que está sob o seu controle nesta manhã'),
      },
      { minutes: 43, title: t('Friendship as a practice', 'A amizade como prática') },
      { minutes: 30, title: t('On anger, briefly', 'Sobre a raiva, em poucas palavras') },
      { minutes: 45, title: t('Enough: Epicurus on wanting less', 'O bastante: Epicuro e o querer menos') },
      { minutes: 33, title: t('Listening is the whole conversation', 'Ouvir é a conversa inteira') },
    ],
  },
  {
    id: 'show-signal-path',
    itunesId: 900000007,
    author: 'Signal Path Collective',
    topics: ['technology', 'science', 'education'],
    hues: ['cyan', 'violet'],
    cadence: 7,
    title: t('Signal Path', 'Caminho do Sinal'),
    description: t(
      'How things work, from batteries to language models, explained by the people who build them.',
      'Como as coisas funcionam, de baterias a modelos de linguagem, explicado por quem as constrói.',
    ),
    episodes: [
      {
        minutes: 47,
        title: t('How a language model reads a sentence', 'Como um modelo de linguagem lê uma frase'),
      },
      { minutes: 39, title: t('The battery in your pocket', 'A bateria no seu bolso') },
      {
        minutes: 36,
        title: t(
          'Why your phone is so good at keeping you',
          'Por que o seu celular prende tanto a sua atenção',
        ),
      },
      { minutes: 42, title: t('Learning to code after thirty', 'Aprender a programar depois dos trinta') },
      { minutes: 31, title: t('Undersea cables, explained', 'Cabos submarinos, explicados') },
    ],
  },
];

/** What a demo account starts with: follows (latest first), listening and the queue. */
export const LEARN_SEED = {
  follows: ['show-deliberate-hour', 'show-body-of-evidence', 'show-quiet-mind', 'show-small-bets'],
  /** Share of the episode already heard; 1 is finished. */
  progress: [
    { episode: 'show-deliberate-hour-1', share: 0.46, daysAgo: 1 },
    { episode: 'show-body-of-evidence-1', share: 0.06, daysAgo: 2 },
    { episode: 'show-deliberate-hour-2', share: 1, daysAgo: 6 },
    { episode: 'show-quiet-mind-2', share: 1, daysAgo: 3 },
  ],
  queue: ['show-quiet-mind-1', 'show-small-bets-1', 'show-body-of-evidence-2'],
} as const;

/** Episode ids are the show's id and the episode's place in it, newest first, from 1. */
export const episodeId = (showId: string, index: number): string => `${showId}-${index + 1}`;
