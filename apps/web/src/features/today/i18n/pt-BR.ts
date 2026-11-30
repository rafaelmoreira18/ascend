import type { TodayDictionary } from './en';

export const ptBR: TodayDictionary = {
  title: 'Hoje',
  hero: {
    label: 'Seu dia',
    ring: '{{done}} de {{total}} hábitos feitos hoje',
    done: 'feitos hoje',
    perfect: 'Dia perfeito',
    nothingScheduled: 'Nada previsto',
    streak_one: 'dia seguido',
    streak_other: 'dias seguidos',
    streakLabel_one: '{{count}} dia perfeito seguido',
    streakLabel_other: '{{count}} dias perfeitos seguidos',
    toNext: '{{value}} para o nível {{next}}',
  },
  morning: {
    title: 'Sessão da manhã',
    body: 'Respirar, agradecer, visualizar o dia.',
    begin: 'Começar',
  },
  sections: {
    habits: 'Hábitos',
    manage: 'Gerenciar',
    notScheduled_one: '{{count}} hábito não previsto para hoje',
    notScheduled_other: '{{count}} hábitos não previstos para hoje',
    tasks: 'Tarefas do dia',
  },
  tasks: {
    empty: 'Nenhuma tarefa para hoje. Elas vêm das suas metas.',
    dueToday: 'Hoje',
    overdue: 'Atrasada',
    overdueSince: 'Desde {{day}}',
  },
  empty: {
    title: 'Seu dia começa aqui',
    body: 'Crie o primeiro hábito e ele aparece aqui em cada dia previsto, pronto para ser marcado.',
    action: 'Criar um hábito',
    restDay: 'Nada previsto para hoje. Um dia de folga não quebra nem aumenta uma sequência.',
  },
  perfectDayToast: 'Dia perfeito. +{{value}} XP',
};
